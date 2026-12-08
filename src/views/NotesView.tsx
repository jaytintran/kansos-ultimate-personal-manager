import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlignLeft,
  Archive,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowUpRight,
  BookOpen,
  CalendarDays,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Clock,
  Columns3,
  Eye,
  EyeOff,
  FileText,
  FolderOpen,
  FolderPlus,
  GitBranch,
  GripVertical,
  LayoutGrid,
  LayoutTemplate,
  Library,
  Link2,
  ListChecks,
  Lock,
  MoreHorizontal,
  MoreVertical,
  Network,
  PanelLeftOpen,
  Pencil,
  Pin,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  StickyNote,
  Table2,
  Tag,
  Trash2,
  WrapText,
  X,
} from "lucide-react";
import { DynamicIcon, NotePageIcon } from "../components/IconLibrary";
import { IconPicker, IconPickerPopover } from "../components/IconPicker";
import { TruncatedNoteTitle } from "../components/notes/TruncatedNoteTitle";
import { BookCover } from "../components/library/BookCover";
import {
  NoteBranchActionPrompt,
  NoteDeleteBranchModal,
} from "../components/notes/NoteDeleteBranchModal";
import {
  ConnectionMapMode,
  NotesConnectionMap,
} from "../components/notes/NotesConnectionMap";
import {
  DEFAULT_NOTES_SIDEBAR_WIDTH,
  MAX_NOTES_SIDEBAR_WIDTH,
  MIN_NOTES_SIDEBAR_WIDTH,
  NotesLeftSidebar,
  NotesScope,
  NotesWorkspaceTab,
} from "../components/notes/NotesLeftSidebar";
import {
  isScopeTabKey,
  makeNotebookTabKey,
  makeSmartViewTabKey,
  NotesTabStrip,
  parseNotebookTabKey,
  parseSmartViewTabKey,
  type SmartViewKind,
} from "../components/notes/NotesTabStrip";
import { NotesQuickSwitcherModal } from "../components/notes/NotesQuickSwitcherModal";
import { TimelineNotesCanvas } from "../components/notes/TimelineNotesCanvas";
import { NoteTabEditor } from "../components/notes/NoteTabEditor";
import { NoteTemplateModal } from "../components/notes/NoteTemplateModal";
import type { TimestampFieldFocus } from "../components/TimestampsModal";
import { RichContent } from "../components/RichContent";
import type { NoteTemplateDef } from "../utils/noteTemplates";
import { useWorkspace } from "../context/WorkspaceContext";
import {
  buildNotebookChildrenMap,
  getNoteAncestorChain,
  getNoteDescendantIds,
  getNotebookAncestorChain,
  getNotebookDescendantIds,
  wouldCreateNotebookCycle,
  wouldCreateParentCycle,
} from "../lib/noteGraphUtils";
import {
  BookNoteLink,
  BookRecord,
  ContextMenuRecord,
  Entry,
  ListCollection,
  ListItem,
  NoteJumpRequest,
  NoteNotebook,
} from "../types";
import {
  countWordsFromHtml,
  formatCompactDayHeading,
  isVisibleOnTimeline,
  toLocalDateKey,
} from "../utils/date";
import { BACK_PRIORITY, useBackHandler } from "../utils/androidBackNav";
import { VIEW_PREFERENCE_SYNC_EVENT } from "../utils/viewPreferences";
import {
  getEffectiveEntryContent,
  useContactBodiesSearchCache,
  useListItemBodiesSearchCache,
  useNoteBodiesSearchCache,
} from "../lib/bodyStore";
import type { CrossViewBacklink } from "../lib/crossViewBacklinks";

type NoteSort =
  | "custom"
  | "pinned"
  | "updated"
  | "created"
  | "title"
  | "context"
  | "tags"
  | "words";
type NoteSortDir = "asc" | "desc";
type NotesViewMode = "grid" | "list";
type NoteGroupBy = "none" | "date" | "notebook" | "tag";
type TableColumnKey = "title" | "context" | "tags" | "words" | "updated";
type NoteVisiblePropertyKey =
  | "icon"
  | "wrapTitle"
  | "context"
  | "tags"
  | "words"
  | "updated"
  | "preview";

interface NoteVisibleProperties {
  icon: boolean;
  wrapTitle: boolean;
  context: boolean;
  tags: boolean;
  words: boolean;
  updated: boolean;
  preview: boolean;
}

const DEFAULT_VISIBLE_PROPS: NoteVisibleProperties = {
  icon: true,
  wrapTitle: true,
  context: true,
  tags: true,
  words: true,
  updated: true,
  preview: true,
};

const SORT_STORAGE_KEY = "kanso_notes_sort_v1";
const SORT_DIR_STORAGE_KEY = "kanso_notes_sort_dir_v1";
const VIEW_MODE_BY_SCOPE_STORAGE_KEY = "kanso_notes_view_mode_by_scope_v1";
const VISIBLE_PROPS_STORAGE_KEY = "kanso_notes_visible_props_v1";
const LEGACY_PROPS_BY_SCOPE_STORAGE_KEY = "kanso_notes_props_by_scope_v1";
const GROUP_BY_BY_SCOPE_STORAGE_KEY = "kanso_notes_group_by_scope_v1";
const ALL_NOTES_SHELF_COLLAPSED_KEY = "kanso_notes_all_shelf_collapsed_v1";
const NOTEBOOK_INCLUDE_NESTED_KEY = "kanso_notes_include_nested_v1";
const SIDEBAR_WIDTH_KEY = "kanso_notes_sidebar_width_v1";
const SIDEBAR_COLLAPSED_KEY = "kanso_notes_sidebar_collapsed_v1";
const CONN_OPEN_KEY = "kanso_notes_conn_open_v1";
const CONN_MODE_KEY = "kanso_notes_conn_mode_v1";
const WORKSPACE_STATE_STORAGE_KEY = "kanso_notes_workspace_state_v1";
const NOTES_BATCH_SIZE = 48;

type NotesHistoryEntry =
  | { kind: "scope"; scope: NotesScope }
  | { kind: "note"; noteId: string };

interface PersistedNotesWorkspaceState {
  scope: NotesScope;
  drilledParentId: string | null;
  pinnedScopeKeys: string[];
  pinnedNotebookIds?: string[];
  openTabIds: string[];
  activeTabId: string | null;
  previewTabKey?: string | null;
  previewAnchorKey?: string | null;
}

function isValidNotesScope(raw: unknown): raw is NotesScope {
  if (!raw || typeof raw !== "object") return false;
  const candidate = raw as { kind?: unknown; notebookId?: unknown };
  if (
    candidate.kind === "all" ||
    candidate.kind === "timeline" ||
    candidate.kind === "book_notes" ||
    candidate.kind === "list_notes" ||
    candidate.kind === "unfiled" ||
    candidate.kind === "archive"
  ) {
    return true;
  }
  return (
    candidate.kind === "notebook" &&
    typeof candidate.notebookId === "string" &&
    candidate.notebookId.length > 0
  );
}

function isSameScope(a: NotesScope, b: NotesScope): boolean {
  if (a.kind !== b.kind) return false;
  if (a.kind === "notebook" && b.kind === "notebook") {
    return a.notebookId === b.notebookId;
  }
  return true;
}

function isSameHistoryEntry(a: NotesHistoryEntry, b: NotesHistoryEntry): boolean {
  if (a.kind !== b.kind) return false;
  if (a.kind === "note" && b.kind === "note") return a.noteId === b.noteId;
  if (a.kind === "scope" && b.kind === "scope") return isSameScope(a.scope, b.scope);
  return false;
}

function loadPersistedNotesWorkspaceState(): PersistedNotesWorkspaceState {
  const fallback: PersistedNotesWorkspaceState = {
    scope: { kind: "all" },
    drilledParentId: null,
    pinnedScopeKeys: [],
    openTabIds: [],
    activeTabId: null,
  };
  try {
    const raw = localStorage.getItem(WORKSPACE_STATE_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<PersistedNotesWorkspaceState>;
    const scope: NotesScope = isValidNotesScope(parsed?.scope)
      ? parsed.scope
      : { kind: "all" };
    const drilledParentId =
      typeof parsed?.drilledParentId === "string" && parsed.drilledParentId
        ? parsed.drilledParentId
        : null;

    let pinnedScopeKeys: string[] = [];
    if (Array.isArray(parsed?.pinnedScopeKeys)) {
      pinnedScopeKeys = Array.from(
        new Set(
          parsed.pinnedScopeKeys.filter(
            (key): key is string =>
              typeof key === "string" && isScopeTabKey(key),
          ),
        ),
      );
    } else if (Array.isArray(parsed?.pinnedNotebookIds)) {
      pinnedScopeKeys = Array.from(
        new Set(
          parsed.pinnedNotebookIds
            .filter((id): id is string => typeof id === "string" && id.length > 0)
            .map((id) => makeNotebookTabKey(id)),
        ),
      );
    }

    const openTabIds = Array.isArray(parsed?.openTabIds)
      ? Array.from(
          new Set(
            parsed.openTabIds.filter(
              (id): id is string => typeof id === "string" && id.length > 0,
            ),
          ),
        )
      : [];
    const rawPreview =
      typeof parsed?.previewTabKey === "string" && parsed.previewTabKey
        ? parsed.previewTabKey
        : null;
    let previewTabKey: string | null = null;
    if (rawPreview) {
      if (isScopeTabKey(rawPreview)) {
        previewTabKey = pinnedScopeKeys.includes(rawPreview) ? null : rawPreview;
      } else {
        previewTabKey = openTabIds.includes(rawPreview) ? null : rawPreview;
      }
    }
    const rawAnchor =
      typeof parsed?.previewAnchorKey === "string" && parsed.previewAnchorKey
        ? parsed.previewAnchorKey
        : null;
    const previewAnchorKey =
      previewTabKey &&
      rawAnchor &&
      (pinnedScopeKeys.includes(rawAnchor) || openTabIds.includes(rawAnchor))
        ? rawAnchor
        : null;
    const rawActive =
      typeof parsed?.activeTabId === "string" ? parsed.activeTabId : null;
    let activeTabId: string | null = null;
    if (rawActive) {
      if (isScopeTabKey(rawActive)) {
        activeTabId =
          pinnedScopeKeys.includes(rawActive) || rawActive === previewTabKey
            ? rawActive
            : null;
      } else if (openTabIds.includes(rawActive) || rawActive === previewTabKey) {
        activeTabId = rawActive;
      }
    }
    return {
      scope,
      drilledParentId,
      pinnedScopeKeys,
      openTabIds,
      activeTabId,
      previewTabKey,
      previewAnchorKey,
    };
  } catch {
    return fallback;
  }
}

const LEGACY_EMOJI_ICON_MAP: Record<string, string> = {
  "📚": "BookOpen",
  "🌿": "Leaf",
  "✍️": "PenLine",
  "📓": "NotebookPen",
  "📝": "FileText",
};

function resolveNotebookIconName(rawIcon?: string): string {
  if (!rawIcon) return "BookOpen";
  if (LEGACY_EMOJI_ICON_MAP[rawIcon]) return LEGACY_EMOJI_ICON_MAP[rawIcon];
  return rawIcon;
}

function getDateBucketLabel(isoDate: string): string {
  const dayKey = toLocalDateKey(isoDate);
  const now = new Date();
  const todayKey = toLocalDateKey(now.toISOString());
  if (dayKey === todayKey) return "Today";
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (dayKey === toLocalDateKey(yesterday.toISOString())) return "Yesterday";
  const diffDays = Math.floor(
    (now.getTime() - new Date(isoDate).getTime()) / 86400000,
  );
  if (diffDays <= 7) return "This Week";
  if (diffDays <= 30) return "This Month";
  return "Older";
}

interface NotesViewProps {
  onOpenContextMenu: (record: ContextMenuRecord, e: React.MouseEvent) => void;
  onJumpToBookLocation?: (bookLink: BookNoteLink) => void;
  onJumpToListItem?: (listItemId: string) => void;
  onJumpToAiChat?: (chatId: string) => void;
  onJumpToCrossViewBacklink?: (backlink: CrossViewBacklink) => void;
  noteJumpRequest?: NoteJumpRequest | null;
  onOpenTimestamps?: (entryId: string, focus?: TimestampFieldFocus) => void;
  openTabHandlerRef?: React.MutableRefObject<((noteId: string) => void) | null>;
  selectNoteHandlerRef?: React.MutableRefObject<((noteId: string) => void) | null>;
  isSelectedNoteRef?: React.MutableRefObject<((noteId: string) => boolean) | null>;
}

export const NotesView: React.FC<NotesViewProps> = ({
  onOpenContextMenu,
  onJumpToBookLocation,
  onJumpToListItem,
  onJumpToAiChat,
  onJumpToCrossViewBacklink,
  noteJumpRequest,
  onOpenTimestamps,
  openTabHandlerRef,
  selectNoteHandlerRef,
  isSelectedNoteRef,
}) => {
  const {
    workspace,
    pushToast,
    updateEntry,
    addNotePage,
    duplicateNotePage,
    deleteNotePage,
    archiveNotePage,
    addNoteNotebook,
    updateNoteNotebook,
    deleteNoteNotebook,
    reorderNoteNotebooks,
    reorderNoteEntries,
    toggleAiChatNoteLink,
  } = useWorkspace();

  const notebooks = useMemo(
    () => workspace.noteNotebooks || [],
    [workspace.noteNotebooks],
  );

  const initialWorkspaceState = useMemo(loadPersistedNotesWorkspaceState, []);

  const [scope, setScope] = useState<NotesScope>(initialWorkspaceState.scope);
  const [drilledParentId, setDrilledParentId] = useState<string | null>(
    initialWorkspaceState.drilledParentId,
  );
  const [pinnedScopeKeys, setPinnedScopeKeys] = useState<string[]>(
    initialWorkspaceState.pinnedScopeKeys,
  );
  const [openTabIds, setOpenTabIds] = useState<string[]>(
    initialWorkspaceState.openTabIds,
  );
  const [activeTabId, setActiveTabId] = useState<string | null>(
    initialWorkspaceState.activeTabId,
  );
  const [previewTabKey, setPreviewTabKey] = useState<string | null>(
    initialWorkspaceState.previewTabKey ?? null,
  );
  const [previewAnchorKey, setPreviewAnchorKey] = useState<string | null>(
    initialWorkspaceState.previewAnchorKey ?? null,
  );
  const [isDesktopViewport, setIsDesktopViewport] = useState<boolean>(() =>
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia("(min-width: 1024px)").matches
      : true,
  );
  const isDesktopViewportRef = useRef(isDesktopViewport);
  isDesktopViewportRef.current = isDesktopViewport;
  const [splitNoteId, setSplitNoteId] = useState<string | null>(null);
  const [focusedNoteId, setFocusedNoteId] = useState<string | null>(() => {
    const initActive = initialWorkspaceState.activeTabId;
    return initActive && !isScopeTabKey(initActive) ? initActive : null;
  });
  const pinnedScopeKeysRef = useRef(pinnedScopeKeys);
  pinnedScopeKeysRef.current = pinnedScopeKeys;
  const openTabIdsRef = useRef(openTabIds);
  openTabIdsRef.current = openTabIds;
  const activeTabIdRef = useRef(activeTabId);
  activeTabIdRef.current = activeTabId;
  const previewTabKeyRef = useRef(previewTabKey);
  previewTabKeyRef.current = previewTabKey;
  const previewAnchorKeyRef = useRef(previewAnchorKey);
  previewAnchorKeyRef.current = previewAnchorKey;
  const hasReconciledInitialTabRef = useRef(false);
  const [search, setSearch] = useState("");
  const [selectedTag, setSelectedTag] = useState<string>("all");

  const [sortBy, setSortBy] = useState<NoteSort>(() => {
    try {
      const saved = localStorage.getItem(SORT_STORAGE_KEY) as NoteSort | null;
      return saved || "pinned";
    } catch {
      return "pinned";
    }
  });
  const [sortDir, setSortDir] = useState<NoteSortDir>(() => {
    try {
      const saved = localStorage.getItem(SORT_DIR_STORAGE_KEY);
      if (saved === "asc" || saved === "desc") return saved;
      const savedSort = localStorage.getItem(SORT_STORAGE_KEY);
      return savedSort === "title" ? "asc" : "desc";
    } catch {
      return "desc";
    }
  });
  const [viewModeByScope, setViewModeByScope] = useState<
    Record<string, NotesViewMode>
  >(() => {
    try {
      const raw = localStorage.getItem(VIEW_MODE_BY_SCOPE_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") return parsed;
      }
    } catch {
      // Ignore
    }
    return {};
  });
  const [visibleProps, setVisibleProps] = useState<NoteVisibleProperties>(() => {
    try {
      const raw = localStorage.getItem(VISIBLE_PROPS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<NoteVisibleProperties>;
        if (parsed && typeof parsed === "object") {
          return {
            icon: parsed.icon ?? DEFAULT_VISIBLE_PROPS.icon,
            wrapTitle: parsed.wrapTitle ?? DEFAULT_VISIBLE_PROPS.wrapTitle,
            context: parsed.context ?? DEFAULT_VISIBLE_PROPS.context,
            tags: parsed.tags ?? DEFAULT_VISIBLE_PROPS.tags,
            words: parsed.words ?? DEFAULT_VISIBLE_PROPS.words,
            updated: parsed.updated ?? DEFAULT_VISIBLE_PROPS.updated,
            preview: parsed.preview ?? DEFAULT_VISIBLE_PROPS.preview,
          };
        }
      }
      // Optional one-time fallback from legacy per-scope map if present
      const legacyRaw = localStorage.getItem(LEGACY_PROPS_BY_SCOPE_STORAGE_KEY);
      if (legacyRaw) {
        const legacyParsed = JSON.parse(legacyRaw) as Record<
          string,
          Partial<NoteVisibleProperties>
        >;
        const firstEntry =
          legacyParsed && typeof legacyParsed === "object"
            ? Object.values(legacyParsed)[0]
            : null;
        if (firstEntry && typeof firstEntry === "object") {
          return {
            icon: firstEntry.icon ?? DEFAULT_VISIBLE_PROPS.icon,
            wrapTitle: firstEntry.wrapTitle ?? DEFAULT_VISIBLE_PROPS.wrapTitle,
            context: firstEntry.context ?? DEFAULT_VISIBLE_PROPS.context,
            tags: firstEntry.tags ?? DEFAULT_VISIBLE_PROPS.tags,
            words: firstEntry.words ?? DEFAULT_VISIBLE_PROPS.words,
            updated: firstEntry.updated ?? DEFAULT_VISIBLE_PROPS.updated,
            preview: firstEntry.preview ?? DEFAULT_VISIBLE_PROPS.preview,
          };
        }
      }
    } catch {
      // Ignore
    }
    return { ...DEFAULT_VISIBLE_PROPS };
  });
  const [groupByByScope, setGroupByByScope] = useState<
    Record<string, NoteGroupBy>
  >(() => {
    try {
      const raw = localStorage.getItem(GROUP_BY_BY_SCOPE_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") return parsed;
      }
    } catch {
      // Ignore
    }
    return {};
  });
  const [allNotesShelfCollapsed, setAllNotesShelfCollapsed] = useState<boolean>(
    () => {
      try {
        return localStorage.getItem(ALL_NOTES_SHELF_COLLAPSED_KEY) === "true";
      } catch {
        return false;
      }
    },
  );
  const [notebookIncludeNested, setNotebookIncludeNested] = useState<boolean>(
    () => {
      try {
        return localStorage.getItem(NOTEBOOK_INCLUDE_NESTED_KEY) === "true";
      } catch {
        return false;
      }
    },
  );
  const [collapsedGroups, setCollapsedGroups] = useState<
    Record<string, boolean>
  >({});
  const [visibleLimit, setVisibleLimit] = useState<number>(NOTES_BATCH_SIZE);
  const [notebookLinkedFilter, setNotebookLinkedFilter] = useState<
    "all" | "books" | "lists"
  >("all");
  const [displayPopoverOpen, setDisplayPopoverOpen] = useState(false);
  const [headerMoreOpen, setHeaderMoreOpen] = useState(false);
  const [breadcrumbMoreOpen, setBreadcrumbMoreOpen] = useState(false);
  const [openColumnMenu, setOpenColumnMenu] = useState<{
    tableKey: string;
    col: TableColumnKey;
  } | null>(null);
  const [openTablePropsMenuKey, setOpenTablePropsMenuKey] = useState<
    string | null
  >(null);
  const displayPopoverRef = useRef<HTMLDivElement | null>(null);
  const headerMoreRef = useRef<HTMLDivElement | null>(null);
  const breadcrumbMoreRef = useRef<HTMLDivElement | null>(null);

  // Extra UX states: Quick Switcher, Multi-select Bulk Actions, Keyboard Nav, Back/Forward History, Notebook Card Menu
  const [quickSwitcherOpen, setQuickSwitcherOpen] = useState(false);
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedNoteIds, setSelectedNoteIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [bulkTagInput, setBulkTagInput] = useState("");
  const [focusedRowIndex, setFocusedRowIndex] = useState(-1);
  const [notebookCardMenu, setNotebookCardMenu] = useState<{
    notebook: NoteNotebook;
    x: number;
    y: number;
  } | null>(null);
  const notebookCardMenuRef = useRef<HTMLDivElement | null>(null);
  const notebookShelfRef = useRef<HTMLDivElement | null>(null);
  const [canScrollShelfLeft, setCanScrollShelfLeft] = useState(false);
  const [canScrollShelfRight, setCanScrollShelfRight] = useState(false);

  const [navHistory, setNavHistory] = useState<NotesHistoryEntry[]>(() => {
    const initActive = initialWorkspaceState.activeTabId;
    if (initActive && !isScopeTabKey(initActive)) {
      return [{ kind: "note", noteId: initActive }];
    }
    const initNbId = parseNotebookTabKey(initActive);
    if (initNbId) {
      return [{ kind: "scope", scope: { kind: "notebook", notebookId: initNbId } }];
    }
    const initSv = parseSmartViewTabKey(initActive);
    if (initSv) {
      return [{ kind: "scope", scope: { kind: initSv } }];
    }
    return [{ kind: "scope", scope: initialWorkspaceState.scope }];
  });
  const [navIndex, setNavIndex] = useState(0);
  const navHistoryRef = useRef(navHistory);
  navHistoryRef.current = navHistory;
  const navIndexRef = useRef(navIndex);
  navIndexRef.current = navIndex;
  const suppressHistoryPushRef = useRef(false);

  const pushHistory = useCallback((entry: NotesHistoryEntry) => {
    if (suppressHistoryPushRef.current) return;
    const prev = navHistoryRef.current;
    const idx = navIndexRef.current;
    const current = prev[idx];
    if (current && isSameHistoryEntry(current, entry)) return;
    const sliced = prev.slice(0, idx + 1);
    const next = [...sliced, entry].slice(-50);
    setNavHistory(next);
    setNavIndex(next.length - 1);
  }, []);

  // Left sidebar & right connection map layout preferences
  const [sidebarWidth, setSidebarWidth] = useState<number>(() => {
    try {
      const raw = Number(localStorage.getItem(SIDEBAR_WIDTH_KEY));
      if (Number.isFinite(raw) && raw >= MIN_NOTES_SIDEBAR_WIDTH && raw <= MAX_NOTES_SIDEBAR_WIDTH) {
        return raw;
      }
    } catch {
      // Ignore
    }
    return DEFAULT_NOTES_SIDEBAR_WIDTH;
  });
  const [sidebarCollapsedDesktop, setSidebarCollapsedDesktop] = useState<boolean>(() => {
    try {
      return localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === "true";
    } catch {
      return false;
    }
  });
  const [isWorkspaceTab, setIsWorkspaceTab] = useState(false);

  const mobileShrinkPreviewCleanupRef = useRef<() => void>(() => {});
  useEffect(() => {
    if (
      typeof window === "undefined" ||
      typeof window.matchMedia !== "function"
    ) {
      return;
    }
    const mq = window.matchMedia("(min-width: 1024px)");
    const handleViewportChange = () => {
      setIsDesktopViewport(mq.matches);
      if (mq.matches) {
        setIsWorkspaceTab(false);
      } else {
        mobileShrinkPreviewCleanupRef.current();
      }
    };
    handleViewportChange();
    mq.addEventListener("change", handleViewportChange);
    return () => mq.removeEventListener("change", handleViewportChange);
  }, []);

  const [connOpenDesktop, setConnOpenDesktop] = useState<boolean>(() => {
    try {
      return localStorage.getItem(CONN_OPEN_KEY) === "true";
    } catch {
      return false;
    }
  });
  const [mobileConnOpen, setMobileConnOpen] = useState(false);
  const [connMode, setConnMode] = useState<ConnectionMapMode>(() => {
    try {
      return localStorage.getItem(CONN_MODE_KEY) === "graph" ? "graph" : "tree";
    } catch {
      return "tree";
    }
  });

  const [branchPrompt, setBranchPrompt] =
    useState<NoteBranchActionPrompt | null>(null);

  const [notebookModal, setNotebookModal] = useState<{
    mode: "create" | "edit";
    notebook?: NoteNotebook;
    name: string;
    icon: string;
    parentId: string | null;
  } | null>(null);

  const [iconPickerTarget, setIconPickerTarget] = useState<{
    noteId: string;
    anchorKey: string;
  } | null>(null);
  const [templateModalOpen, setTemplateModalOpen] = useState(false);
  const [templateModalNotebookId, setTemplateModalNotebookId] = useState<
    string | null | undefined
  >(undefined);
  const [headerIconPickerOpen, setHeaderIconPickerOpen] = useState(false);
  const [editingHeaderNotebookId, setEditingHeaderNotebookId] = useState<
    string | null
  >(null);
  const [editingHeaderTitle, setEditingHeaderTitle] = useState("");

  // Drag & drop state (Note reordering, Note -> Notebook filing on mobile tab strip)
  const activeDragNoteIdRef = useRef<string | null>(null);
  const activeDragNotebookIdRef = useRef<string | null>(null);
  const noteElRefs = useRef<Map<string, HTMLElement>>(new Map());
  const notebookTabRefs = useRef<Map<string, HTMLElement>>(new Map());
  const gridRef = useRef<HTMLDivElement>(null);

  const [draggingNoteId, setDraggingNoteId] = useState<string | null>(null);
  const [noteDropTarget, setNoteDropTarget] = useState<{
    noteId: string;
    position: "before" | "after";
  } | null>(null);
  const [noteFileDropTargetId, setNoteFileDropTargetId] = useState<
    string | null
  >(null);

  const [draggingNotebookId, setDraggingNotebookId] = useState<string | null>(
    null,
  );
  const [notebookDropTarget, setNotebookDropTarget] = useState<{
    notebookId: string;
    position: "before" | "after";
  } | null>(null);

  const clearAllDragStates = useCallback(() => {
    activeDragNoteIdRef.current = null;
    activeDragNotebookIdRef.current = null;
    setDraggingNoteId(null);
    setNoteDropTarget(null);
    setNoteFileDropTargetId(null);
    setDraggingNotebookId(null);
    setNotebookDropTarget(null);
  }, []);

  useEffect(() => {
    window.addEventListener("dragend", clearAllDragStates);
    window.addEventListener("drop", clearAllDragStates);
    return () => {
      window.removeEventListener("dragend", clearAllDragStates);
      window.removeEventListener("drop", clearAllDragStates);
    };
  }, [clearAllDragStates]);

  useEffect(() => {
    try {
      localStorage.setItem(SORT_STORAGE_KEY, sortBy);
    } catch {
      // Ignore
    }
  }, [sortBy]);

  useEffect(() => {
    try {
      localStorage.setItem(SORT_DIR_STORAGE_KEY, sortDir);
    } catch {
      // Ignore
    }
  }, [sortDir]);

  useEffect(() => {
    try {
      localStorage.setItem(
        VIEW_MODE_BY_SCOPE_STORAGE_KEY,
        JSON.stringify(viewModeByScope),
      );
    } catch {
      // Ignore
    }
  }, [viewModeByScope]);

  useEffect(() => {
    try {
      localStorage.setItem(
        VISIBLE_PROPS_STORAGE_KEY,
        JSON.stringify(visibleProps),
      );
    } catch {
      // Ignore
    }
  }, [visibleProps]);

  useEffect(() => {
    try {
      localStorage.setItem(
        GROUP_BY_BY_SCOPE_STORAGE_KEY,
        JSON.stringify(groupByByScope),
      );
    } catch {
      // Ignore
    }
  }, [groupByByScope]);

  useEffect(() => {
    try {
      localStorage.setItem(
        ALL_NOTES_SHELF_COLLAPSED_KEY,
        String(allNotesShelfCollapsed),
      );
    } catch {
      // Ignore
    }
  }, [allNotesShelfCollapsed]);

  useEffect(() => {
    try {
      localStorage.setItem(
        NOTEBOOK_INCLUDE_NESTED_KEY,
        String(notebookIncludeNested),
      );
    } catch {
      // Ignore
    }
  }, [notebookIncludeNested]);

  useEffect(() => {
    try {
      localStorage.setItem(SIDEBAR_WIDTH_KEY, String(sidebarWidth));
    } catch {
      // Ignore
    }
  }, [sidebarWidth]);

  useEffect(() => {
    try {
      localStorage.setItem(SIDEBAR_COLLAPSED_KEY, String(sidebarCollapsedDesktop));
    } catch {
      // Ignore
    }
  }, [sidebarCollapsedDesktop]);

  useEffect(() => {
    try {
      localStorage.setItem(CONN_OPEN_KEY, String(connOpenDesktop));
    } catch {
      // Ignore
    }
  }, [connOpenDesktop]);

  useEffect(() => {
    try {
      localStorage.setItem(CONN_MODE_KEY, connMode);
    } catch {
      // Ignore
    }
  }, [connMode]);

  useEffect(() => {
    const onSynced = () => {
      try {
        const savedSort = localStorage.getItem(SORT_STORAGE_KEY) as NoteSort | null;
        setSortBy(savedSort || "pinned");
        const rawProps = localStorage.getItem(VISIBLE_PROPS_STORAGE_KEY);
        if (rawProps) {
          const parsed = JSON.parse(rawProps) as Partial<NoteVisibleProperties>;
          if (parsed && typeof parsed === "object") {
            setVisibleProps({
              icon: parsed.icon ?? DEFAULT_VISIBLE_PROPS.icon,
              wrapTitle: parsed.wrapTitle ?? DEFAULT_VISIBLE_PROPS.wrapTitle,
              context: parsed.context ?? DEFAULT_VISIBLE_PROPS.context,
              tags: parsed.tags ?? DEFAULT_VISIBLE_PROPS.tags,
              words: parsed.words ?? DEFAULT_VISIBLE_PROPS.words,
              updated: parsed.updated ?? DEFAULT_VISIBLE_PROPS.updated,
              preview: parsed.preview ?? DEFAULT_VISIBLE_PROPS.preview,
            });
          }
        }
      } catch {
        // Ignore
      }
    };
    window.addEventListener(VIEW_PREFERENCE_SYNC_EVENT, onSynced);
    return () => {
      window.removeEventListener(VIEW_PREFERENCE_SYNC_EVENT, onSynced);
    };
  }, []);

  // Reset to 'all' if the selected notebook is deleted & drop deleted pinned notebook tabs
  useEffect(() => {
    if (
      scope.kind === "notebook" &&
      !notebooks.some((nb) => nb.id === scope.notebookId)
    ) {
      setScope({ kind: "all" });
      setDrilledParentId(null);
    }
    const validNbIds = new Set(notebooks.map((nb) => nb.id));
    setPinnedScopeKeys((prev) => {
      const next = prev.filter((key) => {
        const nbId = parseNotebookTabKey(key);
        return nbId ? validNbIds.has(nbId) : Boolean(parseSmartViewTabKey(key));
      });
      return next.length === prev.length ? prev : next;
    });
    const activeNbId = parseNotebookTabKey(activeTabId);
    if (activeNbId && !validNbIds.has(activeNbId)) {
      setActiveTabId(null);
    }
    const previewNbId = parseNotebookTabKey(previewTabKey);
    if (previewNbId && !validNbIds.has(previewNbId)) {
      setPreviewTabKey(null);
      setPreviewAnchorKey(null);
    }
    const anchorNbId = parseNotebookTabKey(previewAnchorKey);
    if (anchorNbId && !validNbIds.has(anchorNbId)) {
      setPreviewAnchorKey(null);
    }
  }, [notebooks, scope, activeTabId, previewTabKey, previewAnchorKey]);

  const notebookMap = useMemo(() => {
    const map = new Map<string, NoteNotebook>();
    notebooks.forEach((nb) => map.set(nb.id, nb));
    return map;
  }, [notebooks]);

  const bookById = useMemo(() => {
    const map = new Map<string, BookRecord>();
    (workspace.books || []).forEach((b) => map.set(b.id, b));
    return map;
  }, [workspace.books]);

  const listById = useMemo(() => {
    const map = new Map<string, ListCollection>();
    (workspace.lists || []).forEach((l) => map.set(l.id, l));
    return map;
  }, [workspace.lists]);

  const listItemById = useMemo(() => {
    const map = new Map<string, ListItem>();
    (workspace.listItems || []).forEach((it) => map.set(it.id, it));
    return map;
  }, [workspace.listItems]);

  const allNotes = useMemo(
    () => workspace.entries.filter((e) => e.type === "note" && !e.archived),
    [workspace.entries],
  );

  const archivedNotes = useMemo(
    () => workspace.entries.filter((e) => e.type === "note" && Boolean(e.archived)),
    [workspace.entries],
  );

  const noteById = useMemo(() => new Map(allNotes.map((n) => [n.id, n])), [allNotes]);
  const anyNoteById = useMemo(() => {
    const map = new Map<string, Entry>();
    allNotes.forEach((n) => map.set(n.id, n));
    archivedNotes.forEach((n) => map.set(n.id, n));
    return map;
  }, [allNotes, archivedNotes]);

  const directChildCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const n of allNotes) {
      if (n.parentId && noteById.has(n.parentId) && n.parentId !== n.id) {
        counts.set(n.parentId, (counts.get(n.parentId) || 0) + 1);
      }
    }
    return counts;
  }, [allNotes, noteById]);

  // Clear drill-down if parent note no longer exists
  useEffect(() => {
    if (drilledParentId && !noteById.has(drilledParentId)) {
      setDrilledParentId(null);
    }
  }, [drilledParentId, noteById]);

  // Reconcile open tabs, preview tab, split pane & active tab with live notes (drop deleted notes)
  useEffect(() => {
    const filteredIds = openTabIds.filter((id) => anyNoteById.has(id));
    const isScopeActive = isScopeTabKey(activeTabId);
    const currPreview = previewTabKeyRef.current;
    const isPreviewNoteValid =
      Boolean(currPreview) &&
      !isScopeTabKey(currPreview) &&
      anyNoteById.has(currPreview!);
    const isInitialPass = !hasReconciledInitialTabRef.current;
    hasReconciledInitialTabRef.current = true;

    if (currPreview && !isScopeTabKey(currPreview)) {
      if (!anyNoteById.has(currPreview) || filteredIds.includes(currPreview)) {
        setPreviewTabKey(null);
        setPreviewAnchorKey(null);
      }
    }

    if (
      previewAnchorKeyRef.current &&
      !isScopeTabKey(previewAnchorKeyRef.current) &&
      !filteredIds.includes(previewAnchorKeyRef.current)
    ) {
      setPreviewAnchorKey(null);
    }

    if (filteredIds.length !== openTabIds.length) {
      let nextActive = activeTabId;
      if (
        activeTabId &&
        !isScopeActive &&
        !anyNoteById.has(activeTabId) &&
        !(activeTabId === currPreview && isPreviewNoteValid)
      ) {
        if (isInitialPass) {
          nextActive = null;
        } else {
          const prevIndex = openTabIds.indexOf(activeTabId);
          nextActive =
            filteredIds[prevIndex] ??
            filteredIds[prevIndex - 1] ??
            filteredIds[0] ??
            null;
        }
      }
      setOpenTabIds(filteredIds);
      setActiveTabId(nextActive);
    } else if (
      activeTabId &&
      !isScopeActive &&
      !filteredIds.includes(activeTabId) &&
      !(activeTabId === currPreview && isPreviewNoteValid)
    ) {
      setActiveTabId(null);
    }

    if (splitNoteId && (!filteredIds.includes(splitNoteId) || splitNoteId === activeTabId)) {
      setSplitNoteId(null);
    }
  }, [anyNoteById, openTabIds, activeTabId, splitNoteId]);

  // Keep focused note in sync with active canvas note tab (for connection map)
  useEffect(() => {
    if (activeTabId && !isScopeTabKey(activeTabId)) {
      setFocusedNoteId(activeTabId);
    }
  }, [activeTabId]);

  // Persist local-only workspace state (NOT synced via GitHub Gist)
  useEffect(() => {
    try {
      const payload: PersistedNotesWorkspaceState = {
        scope,
        drilledParentId,
        pinnedScopeKeys,
        openTabIds,
        activeTabId,
        previewTabKey,
        previewAnchorKey,
      };
      localStorage.setItem(
        WORKSPACE_STATE_STORAGE_KEY,
        JSON.stringify(payload),
      );
    } catch {
      // Ignore storage failures
    }
  }, [
    scope,
    drilledParentId,
    pinnedScopeKeys,
    openTabIds,
    activeTabId,
    previewTabKey,
    previewAnchorKey,
  ]);

  const openNotes = useMemo(
    () =>
      openTabIds
        .map((id) => anyNoteById.get(id))
        .filter((n): n is Entry => Boolean(n)),
    [openTabIds, anyNoteById],
  );

  const previewNote = useMemo(
    () =>
      previewTabKey && !isScopeTabKey(previewTabKey)
        ? anyNoteById.get(previewTabKey) ?? null
        : null,
    [previewTabKey, anyNoteById],
  );

  const activePinnedNotebookId = parseNotebookTabKey(activeTabId);
  const activePinnedNotebook = activePinnedNotebookId
    ? notebookMap.get(activePinnedNotebookId) ?? null
    : null;
  const activePinnedSmartKind = parseSmartViewTabKey(activeTabId);

  const activeTabNote = useMemo(
    () =>
      activeTabId && !isScopeTabKey(activeTabId)
        ? anyNoteById.get(activeTabId) ?? null
        : null,
    [activeTabId, anyNoteById],
  );

  const splitTabNote = useMemo(
    () =>
      splitNoteId && activeTabNote && splitNoteId !== activeTabNote.id
        ? anyNoteById.get(splitNoteId) ?? null
        : null,
    [splitNoteId, activeTabNote, anyNoteById],
  );

  // Strict canvas-only active markers for left sidebar & workspace tab
  const activeCanvasNoteId =
    !isWorkspaceTab && activeTabNote ? activeTabNote.id : null;
  const isScopeActiveOnCanvas = !isWorkspaceTab && !activeTabNote;

  const effectiveScope: NotesScope = useMemo(() => {
    if (activePinnedNotebook) {
      return { kind: "notebook", notebookId: activePinnedNotebook.id };
    }
    if (activePinnedSmartKind) {
      return { kind: activePinnedSmartKind };
    }
    return scope;
  }, [activePinnedNotebook, activePinnedSmartKind, scope]);

  const currentViewScopeKey = drilledParentId
    ? `page:${drilledParentId}`
    : effectiveScope.kind === "notebook"
      ? `nb:${effectiveScope.notebookId}`
      : `sv:${effectiveScope.kind}`;

  const viewMode: NotesViewMode =
    viewModeByScope[currentViewScopeKey] === "list" ? "list" : "grid";
  const setViewMode = useCallback(
    (next: NotesViewMode) => {
      setViewModeByScope((prev) => ({
        ...prev,
        [currentViewScopeKey]: next,
      }));
    },
    [currentViewScopeKey],
  );

  const toggleVisibleProp = useCallback(
    (propKey: NoteVisiblePropertyKey) => {
      setVisibleProps((prev) => ({
        ...prev,
        [propKey]: !prev[propKey],
      }));
    },
    [],
  );

  const resetVisibleProps = useCallback(() => {
    setVisibleProps({ ...DEFAULT_VISIBLE_PROPS });
  }, []);

  const hiddenPropsCount = (
    [
      "icon",
      "wrapTitle",
      "context",
      "tags",
      "words",
      "updated",
      "preview",
    ] as NoteVisiblePropertyKey[]
  ).filter((k) => !visibleProps[k]).length;

  const currentGroupScopeKey =
    effectiveScope.kind === "notebook" ? "notebook" : effectiveScope.kind;
  const groupBy: NoteGroupBy =
    groupByByScope[currentGroupScopeKey] ??
    (effectiveScope.kind === "all" ? "date" : "none");
  const setGroupBy = useCallback(
    (next: NoteGroupBy) => {
      setGroupByByScope((prev) => ({
        ...prev,
        [currentGroupScopeKey]: next,
      }));
    },
    [currentGroupScopeKey],
  );

  const timelineNotes = useMemo(
    () => allNotes.filter((n) => isVisibleOnTimeline(n)),
    [allNotes],
  );

  const nonTimelineNotes = useMemo(
    () => allNotes.filter((n) => !isVisibleOnTimeline(n)),
    [allNotes],
  );

  const allWorkspaceTags = useMemo(() => {
    const set = new Set<string>();
    workspace.entries.forEach((e) => {
      if (e.archived) return;
      (e.tags || []).forEach((t) => {
        const clean = t.trim();
        if (clean) set.add(clean);
      });
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [workspace.entries]);

  const bookNotes = useMemo(
    () => allNotes.filter((n) => Boolean(n.bookLink)),
    [allNotes],
  );

  const listNotes = useMemo(
    () => allNotes.filter((n) => (n.listItemLinks || []).length > 0),
    [allNotes],
  );

  const notebookChildrenMap = useMemo(
    () => buildNotebookChildrenMap(notebooks),
    [notebooks],
  );

  const notebookCounts = useMemo(() => {
    const counts = new Map<string, number>();
    let unfiled = 0;
    allNotes.forEach((n) => {
      if (n.notebookId && notebookMap.has(n.notebookId)) {
        counts.set(n.notebookId, (counts.get(n.notebookId) || 0) + 1);
      } else if (!n.bookLink && !isVisibleOnTimeline(n)) {
        unfiled += 1;
      }
    });
    return { counts, unfiled };
  }, [allNotes, notebookMap]);

  // Recursive stats for rich folder-style Notebook cards (direct + descendant counts & latest update)
  const notebookStatsMap = useMemo(() => {
    const directUpdated = new Map<string, number>();
    allNotes.forEach((n) => {
      if (!n.notebookId || !notebookMap.has(n.notebookId)) return;
      const ts = new Date(n.updatedAt || n.createdAt).getTime();
      if (ts > (directUpdated.get(n.notebookId) || 0)) {
        directUpdated.set(n.notebookId, ts);
      }
    });

    const memo = new Map<
      string,
      { totalNotes: number; totalSubNotebooks: number; latestUpdatedMs: number }
    >();

    const visit = (
      nbId: string,
      visiting: Set<string>,
    ): { totalNotes: number; totalSubNotebooks: number; latestUpdatedMs: number } => {
      const cached = memo.get(nbId);
      if (cached) return cached;
      const nb = notebookMap.get(nbId);
      let totalNotes = notebookCounts.counts.get(nbId) || 0;
      let totalSubNotebooks = 0;
      let latestUpdatedMs = Math.max(
        directUpdated.get(nbId) || 0,
        nb ? new Date(nb.updatedAt || nb.createdAt).getTime() : 0,
      );

      if (!visiting.has(nbId)) {
        visiting.add(nbId);
        const kids = notebookChildrenMap.get(nbId) || [];
        for (const child of kids) {
          totalSubNotebooks += 1;
          const childStats = visit(child.id, visiting);
          totalNotes += childStats.totalNotes;
          totalSubNotebooks += childStats.totalSubNotebooks;
          if (childStats.latestUpdatedMs > latestUpdatedMs) {
            latestUpdatedMs = childStats.latestUpdatedMs;
          }
        }
        visiting.delete(nbId);
      }

      const res = { totalNotes, totalSubNotebooks, latestUpdatedMs };
      memo.set(nbId, res);
      return res;
    };

    notebooks.forEach((nb) => visit(nb.id, new Set()));
    return memo;
  }, [allNotes, notebookMap, notebookCounts.counts, notebookChildrenMap, notebooks]);

  const notesInScope = useMemo(() => {
    if (effectiveScope.kind === "archive") return archivedNotes;
    if (effectiveScope.kind === "all") return nonTimelineNotes;
    if (effectiveScope.kind === "timeline") return timelineNotes;
    if (effectiveScope.kind === "book_notes") return bookNotes;
    if (effectiveScope.kind === "list_notes") return listNotes;
    if (effectiveScope.kind === "unfiled") {
      return nonTimelineNotes.filter(
        (n) => (!n.notebookId || !notebookMap.has(n.notebookId)) && !n.bookLink,
      );
    }
    if (search.trim() || notebookIncludeNested) {
      const subIds = getNotebookDescendantIds(effectiveScope.notebookId, notebooks);
      return allNotes.filter(
        (n) =>
          n.notebookId === effectiveScope.notebookId ||
          (n.notebookId ? subIds.has(n.notebookId) : false),
      );
    }
    return allNotes.filter((n) => n.notebookId === effectiveScope.notebookId);
  }, [
    allNotes,
    archivedNotes,
    nonTimelineNotes,
    timelineNotes,
    bookNotes,
    listNotes,
    effectiveScope,
    notebookMap,
    notebooks,
    search,
    notebookIncludeNested,
  ]);

  const scopeTags = useMemo(() => {
    const set = new Set<string>();
    notesInScope.forEach((n) => (n.tags || []).forEach((t) => set.add(t)));
    return Array.from(set).sort();
  }, [notesInScope]);

  useEffect(() => {
    if (selectedTag !== "all" && !scopeTags.includes(selectedTag)) {
      setSelectedTag("all");
    }
  }, [selectedTag, scopeTags]);

  const customNoteOrderCompare = useCallback((a: Entry, b: Entry) => {
    const aOrder =
      typeof a.sortOrder === "number" && Number.isFinite(a.sortOrder)
        ? a.sortOrder
        : null;
    const bOrder =
      typeof b.sortOrder === "number" && Number.isFinite(b.sortOrder)
        ? b.sortOrder
        : null;
    if (aOrder !== null && bOrder !== null) {
      if (aOrder !== bOrder) return aOrder - bOrder;
    } else if (aOrder === null && bOrder !== null) {
      return -1;
    } else if (aOrder !== null && bOrder === null) {
      return 1;
    }
    if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
    const aTime = new Date(a.updatedAt || a.createdAt).getTime();
    const bTime = new Date(b.updatedAt || b.createdAt).getTime();
    return bTime - aTime || a.id.localeCompare(b.id);
  }, []);

  const isCustomSort = sortBy === "custom";
  const hasActiveSearchOrTag = Boolean(search.trim()) || selectedTag !== "all";
  const backlinkCachesActive = Boolean(
    activeTabNote || splitTabNote || connOpenDesktop || mobileConnOpen,
  );
  const noteBodiesMap = useNoteBodiesSearchCache(
    Boolean(search.trim()) || backlinkCachesActive,
  );
  const listItemBodiesMap = useListItemBodiesSearchCache(backlinkCachesActive);
  const contactBodiesMap = useContactBodiesSearchCache(backlinkCachesActive);

  const handleCycleColumnSort = useCallback(
    (col: TableColumnKey) => {
      const targetSort: NoteSort = col;
      if (sortBy !== targetSort) {
        setSortBy(targetSort);
        setSortDir("asc");
      } else if (sortDir === "asc") {
        setSortDir("desc");
      } else {
        setSortBy("pinned");
        setSortDir("desc");
      }
    },
    [sortBy, sortDir],
  );

  const handleSetColumnSort = useCallback(
    (col: TableColumnKey, dir: NoteSortDir) => {
      if (sortBy === col && sortDir === dir) {
        setSortBy("pinned");
        setSortDir("desc");
      } else {
        setSortBy(col);
        setSortDir(dir);
      }
    },
    [sortBy, sortDir],
  );

  const getNoteContextSortLabel = useCallback(
    (note: Entry): string => {
      if (effectiveScope.kind === "book_notes") {
        return note.bookLink?.locationLabel || "";
      }
      if (effectiveScope.kind === "notebook" && note.bookLink) {
        const liveB = note.bookLink.bookId
          ? bookById.get(note.bookLink.bookId) ?? null
          : null;
        const bTitle = liveB?.title || note.bookLink.bookTitle || "";
        return `${bTitle} ${note.bookLink.locationLabel || ""}`.trim();
      }
      if (
        effectiveScope.kind === "notebook" &&
        (note.listItemLinks || []).length > 0
      ) {
        const firstLink = (note.listItemLinks || [])[0];
        const liveItem = firstLink.listItemId
          ? listItemById.get(firstLink.listItemId) ?? null
          : null;
        const liveList = liveItem
          ? listById.get(liveItem.listId) ?? null
          : firstLink.listId
            ? listById.get(firstLink.listId) ?? null
            : null;
        const iTitle = liveItem?.title || firstLink.itemTitle || "";
        const lTitle = liveList?.title || firstLink.listTitle || "";
        return `${iTitle} ${lTitle}`.trim();
      }
      const nb = note.notebookId ? notebookMap.get(note.notebookId) : null;
      return nb ? nb.name : "";
    },
    [effectiveScope.kind, bookById, listItemById, listById, notebookMap],
  );

  const filteredNotes = useMemo(() => {
    const q = search.trim().toLowerCase();
    const scopeIds = new Set(notesInScope.map((n) => n.id));
    const dirMul = sortDir === "asc" ? 1 : -1;

    return notesInScope
      .filter((note) => {
        if (selectedTag !== "all" && !(note.tags || []).includes(selectedTag))
          return false;

        if (q) {
          const matchesListItemLinks = (note.listItemLinks || []).some((l) => {
            const liveItem = l.listItemId
              ? listItemById.get(l.listItemId)
              : undefined;
            const liveList = liveItem
              ? listById.get(liveItem.listId)
              : l.listId
                ? listById.get(l.listId)
                : undefined;
            return (
              l.itemTitle.toLowerCase().includes(q) ||
              Boolean(liveItem?.title.toLowerCase().includes(q)) ||
              Boolean(l.listTitle?.toLowerCase().includes(q)) ||
              Boolean(liveList?.title.toLowerCase().includes(q)) ||
              Boolean(l.quote?.toLowerCase().includes(q))
            );
          });
          const bodyRec = noteBodiesMap.get(note.id);
          const bodyHay =
            bodyRec?.searchText ??
            (note.content ? note.content : note.contentPreview || "");
          return (
            note.title.toLowerCase().includes(q) ||
            bodyHay.toLowerCase().includes(q) ||
            (note.tags || []).some((t) => t.toLowerCase().includes(q)) ||
            Boolean(note.bookLink?.bookTitle.toLowerCase().includes(q)) ||
            Boolean(note.bookLink?.bookAuthor?.toLowerCase().includes(q)) ||
            Boolean(note.bookLink?.locationLabel.toLowerCase().includes(q)) ||
            matchesListItemLinks
          );
        }

        // Hierarchy filtering when not searching/tag-filtering & not in book_notes/list_notes/archive
        if (
          !hasActiveSearchOrTag &&
          effectiveScope.kind !== "book_notes" &&
          effectiveScope.kind !== "list_notes" &&
          effectiveScope.kind !== "archive"
        ) {
          if (drilledParentId) {
            return note.parentId === drilledParentId;
          }
          if (effectiveScope.kind === "notebook" && notebookIncludeNested) {
            return true;
          }
          // Root level within scope
          return !note.parentId || !scopeIds.has(note.parentId) || note.parentId === note.id;
        }

        return true;
      })
      .sort((a, b) => {
        if (sortBy === "custom") return customNoteOrderCompare(a, b);
        if (sortBy === "pinned") {
          if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
          return (
            new Date(b.updatedAt || b.createdAt).getTime() -
            new Date(a.updatedAt || a.createdAt).getTime()
          );
        }
        const aUpdated = new Date(a.updatedAt || a.createdAt).getTime();
        const bUpdated = new Date(b.updatedAt || b.createdAt).getTime();
        if (sortBy === "updated") {
          return (aUpdated - bUpdated) * dirMul || a.id.localeCompare(b.id);
        }
        if (sortBy === "created") {
          const aCreated = new Date(a.createdAt).getTime();
          const bCreated = new Date(b.createdAt).getTime();
          return (aCreated - bCreated) * dirMul || a.id.localeCompare(b.id);
        }
        if (sortBy === "words") {
          const aWords =
            typeof a.wordCount === "number"
              ? a.wordCount
              : countWordsFromHtml(getEffectiveEntryContent(a));
          const bWords =
            typeof b.wordCount === "number"
              ? b.wordCount
              : countWordsFromHtml(getEffectiveEntryContent(b));
          return (aWords - bWords) * dirMul || bUpdated - aUpdated;
        }
        if (sortBy === "context") {
          const aCtx = getNoteContextSortLabel(a);
          const bCtx = getNoteContextSortLabel(b);
          if (!aCtx && bCtx) return 1;
          if (aCtx && !bCtx) return -1;
          const cmp = aCtx.localeCompare(bCtx, undefined, { sensitivity: "base" });
          return cmp !== 0 ? cmp * dirMul : bUpdated - aUpdated;
        }
        if (sortBy === "tags") {
          const aTags = [...(a.tags || [])].sort().join(" ").toLowerCase();
          const bTags = [...(b.tags || [])].sort().join(" ").toLowerCase();
          if (!aTags && bTags) return 1;
          if (aTags && !bTags) return -1;
          const cmp = aTags.localeCompare(bTags, undefined, { sensitivity: "base" });
          return cmp !== 0 ? cmp * dirMul : bUpdated - aUpdated;
        }
        const aTitle = a.title || "Untitled Note";
        const bTitle = b.title || "Untitled Note";
        const titleCmp = aTitle.localeCompare(bTitle, undefined, {
          sensitivity: "base",
        });
        return titleCmp !== 0 ? titleCmp * dirMul : bUpdated - aUpdated;
      });
  }, [
    notesInScope,
    search,
    noteBodiesMap,
    selectedTag,
    hasActiveSearchOrTag,
    effectiveScope.kind,
    drilledParentId,
    notebookIncludeNested,
    sortBy,
    sortDir,
    customNoteOrderCompare,
    getNoteContextSortLabel,
    listItemById,
    listById,
  ]);

  const groupedBookNotes = useMemo(() => {
    if (effectiveScope.kind !== "book_notes") return [];
    const groups = new Map<
      string,
      {
        key: string;
        liveBook: BookRecord | null;
        title: string;
        author?: string;
        notes: Entry[];
      }
    >();

    for (const note of filteredNotes) {
      const link = note.bookLink;
      if (!link) continue;
      const liveBook = link.bookId ? bookById.get(link.bookId) ?? null : null;
      const groupKey = liveBook
        ? `live:${liveBook.id}`
        : `removed:${(link.bookTitle || "Untitled Book").toLowerCase()}`;
      let group = groups.get(groupKey);
      if (!group) {
        group = {
          key: groupKey,
          liveBook,
          title: liveBook?.title || link.bookTitle || "Untitled Book",
          author: liveBook?.author || link.bookAuthor,
          notes: [],
        };
        groups.set(groupKey, group);
      }
      group.notes.push(note);
    }

    return Array.from(groups.values());
  }, [effectiveScope.kind, filteredNotes, bookById]);

  const groupedListNotes = useMemo(() => {
    if (effectiveScope.kind !== "list_notes") return [];
    const groups = new Map<
      string,
      {
        key: string;
        liveItem: ListItem | null;
        liveList: ListCollection | null;
        itemTitle: string;
        listTitle?: string;
        listColor?: string;
        isRemoved: boolean;
        notes: Array<{ note: Entry; quote?: string }>;
        seenNoteIds: Set<string>;
      }
    >();

    for (const note of filteredNotes) {
      for (const link of note.listItemLinks || []) {
        const liveItem = link.listItemId
          ? listItemById.get(link.listItemId) ?? null
          : null;
        const liveList = liveItem
          ? listById.get(liveItem.listId) ?? null
          : link.listId
            ? listById.get(link.listId) ?? null
            : null;
        const isRemoved = !liveItem || Boolean(link.itemRemoved);
        const itemTitle = liveItem?.title || link.itemTitle || "Untitled Item";
        const groupKey = liveItem
          ? `live:${liveItem.id}`
          : `removed:${link.listId || ""}:${itemTitle.toLowerCase()}`;
        let group = groups.get(groupKey);
        if (!group) {
          group = {
            key: groupKey,
            liveItem,
            liveList,
            itemTitle,
            listTitle: liveList?.title || link.listTitle,
            listColor: liveList?.color || link.listColor,
            isRemoved,
            notes: [],
            seenNoteIds: new Set<string>(),
          };
          groups.set(groupKey, group);
        }
        if (!group.seenNoteIds.has(note.id)) {
          group.seenNoteIds.add(note.id);
          group.notes.push({ note, quote: link.quote });
        }
      }
    }

    return Array.from(groups.values());
  }, [effectiveScope.kind, filteredNotes, listItemById, listById]);

  const resolvePreviewAnchor = useCallback((): string | null => {
    const currActive = activeTabIdRef.current;
    const currPreview = previewTabKeyRef.current;
    if (
      currActive &&
      currActive !== currPreview &&
      (pinnedScopeKeysRef.current.includes(currActive) ||
        openTabIdsRef.current.includes(currActive))
    ) {
      return currActive;
    }
    const existingAnchor = previewAnchorKeyRef.current;
    if (
      existingAnchor &&
      (pinnedScopeKeysRef.current.includes(existingAnchor) ||
        openTabIdsRef.current.includes(existingAnchor))
    ) {
      return existingAnchor;
    }
    return null;
  }, []);

  const promoteNotesPreviewTab = useCallback(
    (targetKey?: string | null) => {
      const keyToPromote = targetKey ?? previewTabKeyRef.current;
      if (!keyToPromote || keyToPromote !== previewTabKeyRef.current) return;
      const anchor = previewAnchorKeyRef.current;
      setPreviewTabKey(null);
      setPreviewAnchorKey(null);

      if (isScopeTabKey(keyToPromote)) {
        const nbId = parseNotebookTabKey(keyToPromote);
        const svKind = parseSmartViewTabKey(keyToPromote);
        if (nbId && !notebookMap.has(nbId)) return;
        if (!nbId && !svKind) return;
        setPinnedScopeKeys((prev) =>
          prev.includes(keyToPromote) ? prev : [...prev, keyToPromote],
        );
        return;
      }

      if (!anyNoteById.has(keyToPromote)) return;
      setOpenTabIds((prev) => {
        if (prev.includes(keyToPromote)) return prev;
        const anchorIdx = anchor ? prev.indexOf(anchor) : -1;
        if (anchorIdx >= 0) {
          return [
            ...prev.slice(0, anchorIdx + 1),
            keyToPromote,
            ...prev.slice(anchorIdx + 1),
          ];
        }
        return [...prev, keyToPromote];
      });
    },
    [notebookMap, anyNoteById],
  );

  const promoteBrowserPreviewIfActive = useCallback(() => {
    const currPreview = previewTabKeyRef.current;
    const currActive = activeTabIdRef.current;
    if (currPreview && currActive === currPreview && isScopeTabKey(currPreview)) {
      promoteNotesPreviewTab(currPreview);
    }
  }, [promoteNotesPreviewTab]);

  mobileShrinkPreviewCleanupRef.current = () => {
    const currPreview = previewTabKeyRef.current;
    if (!currPreview) return;
    if (isScopeTabKey(currPreview)) {
      setPreviewTabKey(null);
      setPreviewAnchorKey(null);
      if (activeTabIdRef.current === currPreview) {
        setActiveTabId(null);
      }
    } else {
      promoteNotesPreviewTab(currPreview);
    }
  };

  const handlePinScopeTab = useCallback(
    (tabKey: string) => {
      const nbId = parseNotebookTabKey(tabKey);
      const svKind = parseSmartViewTabKey(tabKey);
      if (nbId) {
        if (!notebookMap.has(nbId)) return;
        pushHistory({ kind: "scope", scope: { kind: "notebook", notebookId: nbId } });
      } else if (svKind) {
        pushHistory({ kind: "scope", scope: { kind: svKind } });
      } else {
        return;
      }
      if (previewTabKeyRef.current === tabKey) {
        setPreviewTabKey(null);
        setPreviewAnchorKey(null);
      }
      setPinnedScopeKeys((prev) =>
        prev.includes(tabKey) ? prev : [...prev, tabKey],
      );
      setDrilledParentId(null);
      setActiveTabId(tabKey);
      setSplitNoteId(null);
      setIsWorkspaceTab(false);
    },
    [notebookMap, pushHistory],
  );

  const handleSelectScope = useCallback(
    (
      nextScope: NotesScope,
      options?: { preview?: boolean; newTab?: boolean },
    ) => {
      const scopeKey =
        nextScope.kind === "notebook"
          ? makeNotebookTabKey(nextScope.notebookId)
          : makeSmartViewTabKey(nextScope.kind as SmartViewKind);

      if (options?.newTab) {
        handlePinScopeTab(scopeKey);
        return;
      }

      if (pinnedScopeKeysRef.current.includes(scopeKey)) {
        setScope(nextScope);
        setDrilledParentId(null);
        setActiveTabId(scopeKey);
        setSplitNoteId(null);
        setIsWorkspaceTab(false);
        setFocusedRowIndex(-1);
        pushHistory({ kind: "scope", scope: nextScope });
        return;
      }

      if (isDesktopViewportRef.current) {
        if (options?.preview === false) {
          handlePinScopeTab(scopeKey);
          return;
        }
        const anchor = resolvePreviewAnchor();
        setPreviewAnchorKey(anchor);
        setPreviewTabKey(scopeKey);
        setScope(nextScope);
        setDrilledParentId(null);
        setActiveTabId(scopeKey);
        setSplitNoteId(null);
        setIsWorkspaceTab(false);
        setFocusedRowIndex(-1);
        pushHistory({ kind: "scope", scope: nextScope });
        return;
      }

      setScope(nextScope);
      setDrilledParentId(null);
      setActiveTabId(null);
      setSplitNoteId(null);
      setIsWorkspaceTab(false);
      setFocusedRowIndex(-1);
      pushHistory({ kind: "scope", scope: nextScope });
    },
    [handlePinScopeTab, pushHistory, resolvePreviewAnchor],
  );

  const handleJumpToBrowserScope = useCallback(
    (
      targetScope: NotesScope,
      options?: { newTab?: boolean; preview?: boolean },
    ) => {
      if (options?.newTab) {
        const key =
          targetScope.kind === "notebook"
            ? makeNotebookTabKey(targetScope.notebookId)
            : makeSmartViewTabKey(targetScope.kind as SmartViewKind);
        handlePinScopeTab(key);
        return;
      }
      handleSelectScope(targetScope, { preview: options?.preview });
    },
    [handlePinScopeTab, handleSelectScope],
  );

  const handleOpenNoteById = useCallback(
    (
      noteId: string,
      options?: { newTab?: boolean; activate?: boolean; preview?: boolean },
    ) => {
      if (!anyNoteById.has(noteId)) return;
      const currOpen = openTabIdsRef.current;
      const currPreview = previewTabKeyRef.current;

      // Ctrl+Click opens in a permanent background tab by default (activate defaults to false when newTab is true)
      if (options?.newTab) {
        const shouldActivate = options.activate ?? false;
        if (currPreview === noteId) {
          setPreviewTabKey(null);
          setPreviewAnchorKey(null);
        }
        if (!currOpen.includes(noteId)) {
          setOpenTabIds((prev) =>
            prev.includes(noteId) ? prev : [...prev, noteId],
          );
        }
        if (shouldActivate) {
          setFocusedNoteId(noteId);
          setActiveTabId(noteId);
          setIsWorkspaceTab(false);
          pushHistory({ kind: "note", noteId });
        }
        return;
      }

      setFocusedNoteId(noteId);
      setIsWorkspaceTab(false);
      pushHistory({ kind: "note", noteId });

      // Already permanent: focus without disturbing any active preview tab
      if (currOpen.includes(noteId)) {
        setActiveTabId(noteId);
        return;
      }

      // Desktop single-click: open / replace shared reusable Preview Tab
      if (isDesktopViewportRef.current && options?.preview !== false) {
        const anchor = resolvePreviewAnchor();
        setPreviewAnchorKey(anchor);
        setPreviewTabKey(noteId);
        setActiveTabId(noteId);
        return;
      }

      // Desktop double-click or mobile: open / promote to a permanent tab
      const anchor = previewAnchorKeyRef.current;
      const wasPreviewing = currPreview === noteId;
      if (wasPreviewing) {
        setPreviewTabKey(null);
        setPreviewAnchorKey(null);
      }

      setOpenTabIds((prev) => {
        if (prev.includes(noteId)) return prev;
        if (wasPreviewing && anchor) {
          const anchorIdx = prev.indexOf(anchor);
          if (anchorIdx >= 0) {
            return [
              ...prev.slice(0, anchorIdx + 1),
              noteId,
              ...prev.slice(anchorIdx + 1),
            ];
          }
        }
        return [...prev, noteId];
      });
      setActiveTabId(noteId);
    },
    [anyNoteById, pushHistory, resolvePreviewAnchor],
  );

  useEffect(() => {
    if (!openTabHandlerRef) return;
    openTabHandlerRef.current = (noteId: string) => {
      handleOpenNoteById(noteId, { newTab: true, activate: true });
    };
    return () => {
      openTabHandlerRef.current = null;
    };
  }, [openTabHandlerRef, handleOpenNoteById]);

  const lastConsumedNoteJumpNonceRef = useRef<number | null>(null);
  useEffect(() => {
    if (!noteJumpRequest) return;
    if (lastConsumedNoteJumpNonceRef.current === noteJumpRequest.nonce) return;
    lastConsumedNoteJumpNonceRef.current = noteJumpRequest.nonce;
    if (!anyNoteById.has(noteJumpRequest.noteId)) {
      pushToast("Linked note no longer exists", "neutral");
      return;
    }
    if (previewTabKeyRef.current === noteJumpRequest.noteId) {
      setPreviewTabKey(null);
      setPreviewAnchorKey(null);
    }
    setFocusedNoteId(noteJumpRequest.noteId);
    setOpenTabIds((prev) =>
      prev.includes(noteJumpRequest.noteId)
        ? prev
        : [...prev, noteJumpRequest.noteId],
    );
    setActiveTabId(noteJumpRequest.noteId);
    setIsWorkspaceTab(false);
    pushHistory({ kind: "note", noteId: noteJumpRequest.noteId });
  }, [noteJumpRequest, anyNoteById, pushToast, pushHistory]);

  const handleCloseTab = useCallback((tabKey: string) => {
    if (previewTabKeyRef.current === tabKey) {
      const permanentTabs = [
        ...pinnedScopeKeysRef.current,
        ...openTabIdsRef.current,
      ];
      const anchor = previewAnchorKeyRef.current;
      const fallback =
        anchor && permanentTabs.includes(anchor)
          ? anchor
          : permanentTabs[permanentTabs.length - 1] ?? null;
      setPreviewTabKey(null);
      setPreviewAnchorKey(null);
      if (activeTabIdRef.current === tabKey) {
        setActiveTabId(fallback);
        setIsWorkspaceTab(false);
      }
      return;
    }

    if (previewAnchorKeyRef.current === tabKey) {
      setPreviewAnchorKey(null);
    }

    if (isScopeTabKey(tabKey)) {
      setPinnedScopeKeys((prev) => prev.filter((k) => k !== tabKey));
      if (activeTabIdRef.current === tabKey) {
        setActiveTabId(null);
        setIsWorkspaceTab(false);
      }
      return;
    }

    setSplitNoteId((prev) => (prev === tabKey ? null : prev));
    setOpenTabIds((prev) => {
      const idx = prev.indexOf(tabKey);
      if (idx === -1) return prev;
      const next = prev.filter((id) => id !== tabKey);
      if (activeTabIdRef.current === tabKey) {
        const fallbackId = next[idx] ?? next[idx - 1] ?? null;
        setActiveTabId(fallbackId);
        setIsWorkspaceTab(false);
      }
      return next;
    });
  }, []);

  const handleCloseOtherNoteTabs = useCallback((keepNoteId: string) => {
    setSplitNoteId(null);
    if (previewTabKeyRef.current === keepNoteId) {
      setPreviewTabKey(null);
      setPreviewAnchorKey(null);
      setOpenTabIds([keepNoteId]);
    } else {
      if (
        previewTabKeyRef.current &&
        !isScopeTabKey(previewTabKeyRef.current)
      ) {
        setPreviewTabKey(null);
        setPreviewAnchorKey(null);
      }
      setOpenTabIds((prev) => (prev.includes(keepNoteId) ? [keepNoteId] : []));
    }
    setActiveTabId(keepNoteId);
    setIsWorkspaceTab(false);
  }, []);

  const handleCloseAllTabs = useCallback(() => {
    setSplitNoteId(null);
    setOpenTabIds([]);
    if (
      previewTabKeyRef.current &&
      !isScopeTabKey(previewTabKeyRef.current)
    ) {
      setPreviewTabKey(null);
      setPreviewAnchorKey(null);
    }
    if (
      activeTabIdRef.current &&
      !isScopeTabKey(activeTabIdRef.current)
    ) {
      setActiveTabId(null);
    }
    setIsWorkspaceTab(false);
  }, []);

  const handleToggleSplitNote = useCallback(
    (noteId: string) => {
      if (splitNoteId === noteId) {
        setSplitNoteId(null);
        return;
      }
      const currOpen = openTabIdsRef.current;
      const currActive = activeTabIdRef.current;
      if (currActive === noteId) {
        const other = currOpen.find((id) => id !== noteId);
        if (!other) {
          pushToast("Open another note tab to compare side by side", "neutral");
          return;
        }
        setSplitNoteId(other);
        return;
      }
      if (!currActive || isScopeTabKey(currActive)) {
        const fallbackPrimary = currOpen.find((id) => id !== noteId);
        if (fallbackPrimary) {
          setActiveTabId(fallbackPrimary);
          setSplitNoteId(noteId);
        } else {
          setActiveTabId(noteId);
          setSplitNoteId(null);
        }
        setIsWorkspaceTab(false);
        return;
      }
      setSplitNoteId(noteId);
    },
    [splitNoteId, pushToast],
  );

  const canGoBack = navIndex > 0;
  const canGoForward = navIndex < navHistory.length - 1;

  const applyHistoryEntry = useCallback(
    (entry: NotesHistoryEntry) => {
      suppressHistoryPushRef.current = true;
      setIsWorkspaceTab(false);
      if (entry.kind === "scope") {
        const nextScope: NotesScope =
          entry.scope.kind === "notebook" &&
          !notebookMap.has(entry.scope.notebookId)
            ? { kind: "all" }
            : entry.scope;
        setScope(nextScope);
        setDrilledParentId(null);
        setSplitNoteId(null);
        const scopeKey =
          nextScope.kind === "notebook"
            ? makeNotebookTabKey(nextScope.notebookId)
            : makeSmartViewTabKey(nextScope.kind as SmartViewKind);
        if (pinnedScopeKeysRef.current.includes(scopeKey)) {
          setActiveTabId(scopeKey);
        } else if (isDesktopViewportRef.current) {
          setPreviewTabKey(scopeKey);
          setActiveTabId(scopeKey);
        } else {
          setActiveTabId(null);
        }
      } else if (anyNoteById.has(entry.noteId)) {
        if (openTabIdsRef.current.includes(entry.noteId)) {
          setActiveTabId(entry.noteId);
        } else if (isDesktopViewportRef.current) {
          setPreviewTabKey(entry.noteId);
          setActiveTabId(entry.noteId);
        } else {
          setOpenTabIds((prev) =>
            prev.includes(entry.noteId) ? prev : [...prev, entry.noteId],
          );
          setActiveTabId(entry.noteId);
        }
        setFocusedNoteId(entry.noteId);
      } else {
        setActiveTabId(null);
      }
      window.setTimeout(() => {
        suppressHistoryPushRef.current = false;
      }, 0);
    },
    [anyNoteById, notebookMap],
  );

  const handleGoBack = useCallback(() => {
    if (navIndexRef.current <= 0) return;
    const nextIdx = navIndexRef.current - 1;
    setNavIndex(nextIdx);
    const target = navHistoryRef.current[nextIdx];
    if (target) applyHistoryEntry(target);
  }, [applyHistoryEntry]);

  const handleGoForward = useCallback(() => {
    if (navIndexRef.current >= navHistoryRef.current.length - 1) return;
    const nextIdx = navIndexRef.current + 1;
    setNavIndex(nextIdx);
    const target = navHistoryRef.current[nextIdx];
    if (target) applyHistoryEntry(target);
  }, [applyHistoryEntry]);

  useBackHandler(Boolean(notebookCardMenu), BACK_PRIORITY.POPOVER, () => {
    setNotebookCardMenu(null);
  });
  useBackHandler(displayPopoverOpen, BACK_PRIORITY.POPOVER, () => {
    setDisplayPopoverOpen(false);
  });
  useBackHandler(headerMoreOpen, BACK_PRIORITY.POPOVER, () => {
    setHeaderMoreOpen(false);
  });
  useBackHandler(breadcrumbMoreOpen, BACK_PRIORITY.POPOVER, () => {
    setBreadcrumbMoreOpen(false);
  });
  useBackHandler(Boolean(openColumnMenu), BACK_PRIORITY.POPOVER, () => {
    setOpenColumnMenu(null);
  });
  useBackHandler(Boolean(openTablePropsMenuKey), BACK_PRIORITY.POPOVER, () => {
    setOpenTablePropsMenuKey(null);
  });
  useBackHandler(Boolean(iconPickerTarget), BACK_PRIORITY.POPOVER, () => {
    setIconPickerTarget(null);
  });
  useBackHandler(headerIconPickerOpen, BACK_PRIORITY.POPOVER, () => {
    setHeaderIconPickerOpen(false);
  });

  useBackHandler(Boolean(branchPrompt), BACK_PRIORITY.CONFIRM, () => {
    setBranchPrompt(null);
  });

  useBackHandler(Boolean(notebookModal), BACK_PRIORITY.MODAL, () => {
    setNotebookModal(null);
  });
  useBackHandler(templateModalOpen, BACK_PRIORITY.MODAL, () => {
    setTemplateModalOpen(false);
  });
  useBackHandler(quickSwitcherOpen, BACK_PRIORITY.MODAL, () => {
    setQuickSwitcherOpen(false);
  });

  useBackHandler(mobileConnOpen, BACK_PRIORITY.SHEET, () => {
    setMobileConnOpen(false);
  });

  useBackHandler(selectionMode, BACK_PRIORITY.SUBSCREEN, () => {
    setSelectionMode(false);
    setSelectedNoteIds(new Set());
  });
  useBackHandler(isWorkspaceTab, BACK_PRIORITY.SUBSCREEN, () => {
    setIsWorkspaceTab(false);
  });
  useBackHandler(Boolean(activeTabId), BACK_PRIORITY.SUBSCREEN, () => {
    setActiveTabId(null);
  });
  useBackHandler(
    !activeTabId && Boolean(drilledParentId),
    BACK_PRIORITY.SUBSCREEN,
    () => {
      setDrilledParentId(null);
    },
  );
  useBackHandler(
    !activeTabId && !drilledParentId && (canGoBack || scope.kind !== "all"),
    BACK_PRIORITY.SUBSCREEN,
    () => {
      if (canGoBack) {
        handleGoBack();
        return true;
      }
      if (scope.kind !== "all") {
        setScope({ kind: "all" });
        return true;
      }
      return false;
    },
  );

  const handleReorderNoteTabs = useCallback(
    (draggedId: string, targetId: string, position: "before" | "after") => {
      if (!draggedId || !targetId || draggedId === targetId) return;
      setOpenTabIds((prev) => {
        if (!prev.includes(draggedId) || !prev.includes(targetId)) return prev;
        const remaining = prev.filter((id) => id !== draggedId);
        const targetIndex = remaining.indexOf(targetId);
        if (targetIndex === -1) return prev;
        const insertIndex =
          position === "before" ? targetIndex : targetIndex + 1;
        return [
          ...remaining.slice(0, insertIndex),
          draggedId,
          ...remaining.slice(insertIndex),
        ];
      });
    },
    [],
  );

  const handleCreateNoteDirect = useCallback(
    (options?: {
      notebookId?: string | null;
      parentId?: string | null;
      title?: string;
      syncToTimeline?: boolean;
    }) => {
      const created = addNotePage({
        title: options?.title ?? "",
        content: "",
        notebookId: options?.notebookId ?? null,
        parentId: options?.parentId ?? null,
        syncToTimeline:
          options?.syncToTimeline ??
          workspace.settings.defaultNoteTimelineSync ??
          false,
      });
      setFocusedNoteId(created.id);
      setOpenTabIds((prev) => [...prev, created.id]);
      setActiveTabId(created.id);
      setIsWorkspaceTab(false);
      return created;
    },
    [addNotePage, workspace.settings.defaultNoteTimelineSync],
  );

  const handleDuplicateNote = useCallback(
    (note: Entry) => {
      const copy = duplicateNotePage(note.id);
      if (copy) {
        setFocusedNoteId(copy.id);
        setOpenTabIds((prev) => [...prev, copy.id]);
        setActiveTabId(copy.id);
        setIsWorkspaceTab(false);
      }
    },
    [duplicateNotePage],
  );

  const handleNestNoteUnderParent = useCallback(
    (draggedNoteId: string, newParentId: string | null) => {
      if (newParentId && wouldCreateParentCycle(draggedNoteId, newParentId, allNotes)) {
        pushToast("Cannot move a note inside its own sub-page", "neutral");
        return;
      }
      const parentNote = newParentId ? noteById.get(newParentId) : null;
      updateEntry(draggedNoteId, {
        parentId: newParentId,
        ...(parentNote ? { notebookId: parentNote.notebookId ?? null } : {}),
      });
      pushToast(
        parentNote
          ? `Nested under "${parentNote.title || "Untitled Note"}"`
          : "Moved to top level",
        "success",
      );
    },
    [allNotes, noteById, updateEntry, pushToast],
  );

  const handleNestNotebookUnderParent = useCallback(
    (draggedNotebookId: string, newParentId: string | null) => {
      if (wouldCreateNotebookCycle(draggedNotebookId, newParentId, notebooks)) {
        pushToast("Cannot move a notebook inside its own sub-notebook", "neutral");
        return;
      }
      const parentNb = newParentId ? notebookMap.get(newParentId) : null;
      updateNoteNotebook(draggedNotebookId, { parentId: newParentId });
      pushToast(
        parentNb
          ? `Moved inside "${parentNb.name}"`
          : "Moved notebook to top level",
        "success",
      );
    },
    [notebooks, notebookMap, updateNoteNotebook, pushToast],
  );

  const handleMoveNoteToNotebook = useCallback(
    (
      noteId: string,
      targetNotebookId: string | null,
      options?: { clearParent?: boolean },
    ) => {
      const note = allNotes.find((n) => n.id === noteId);
      if (!note) return;
      const patch: Partial<Entry> = { notebookId: targetNotebookId };
      if (options?.clearParent) {
        patch.parentId = null;
      } else if (note.parentId) {
        const parent = noteById.get(note.parentId);
        if (!parent || (parent.notebookId ?? null) !== targetNotebookId) {
          patch.parentId = null;
        }
      }
      updateEntry(noteId, patch);
      if (targetNotebookId === null) {
        pushToast("Moved note to Unfiled", "success");
      } else {
        const nb = notebookMap.get(targetNotebookId);
        pushToast(
          nb ? `Moved to "${nb.name}"` : "Moved note to notebook",
          "success",
        );
      }
    },
    [allNotes, noteById, notebookMap, updateEntry, pushToast],
  );

  const handleReorderNotes = useCallback(
    (draggedId: string, targetNoteId: string, position: "before" | "after") => {
      if (!draggedId || !targetNoteId || draggedId === targetNoteId) return;
      const visibleIds = filteredNotes.map((n) => n.id);
      if (!visibleIds.includes(draggedId) || !visibleIds.includes(targetNoteId))
        return;

      const remainingVisible = visibleIds.filter((id) => id !== draggedId);
      const targetIndex = remainingVisible.indexOf(targetNoteId);
      if (targetIndex === -1) return;

      const insertIndex = position === "before" ? targetIndex : targetIndex + 1;
      const nextVisibleIds = [
        ...remainingVisible.slice(0, insertIndex),
        draggedId,
        ...remainingVisible.slice(insertIndex),
      ];

      if (nextVisibleIds.every((id, idx) => id === visibleIds[idx])) return;

      const visibleSet = new Set(visibleIds);
      const globalSorted = [...allNotes].sort(customNoteOrderCompare);
      const byId = new Map(allNotes.map((n) => [n.id, n]));
      let visibleCursor = 0;
      const reorderedGlobal: Entry[] = [];

      for (const note of globalSorted) {
        if (visibleSet.has(note.id)) {
          const nextId = nextVisibleIds[visibleCursor++];
          const nextNote = nextId ? byId.get(nextId) : undefined;
          if (nextNote) reorderedGlobal.push(nextNote);
        } else {
          reorderedGlobal.push(note);
        }
      }
      while (visibleCursor < nextVisibleIds.length) {
        const nextNote = byId.get(nextVisibleIds[visibleCursor++]);
        if (nextNote) reorderedGlobal.push(nextNote);
      }

      const sortOrderById: Record<string, number> = {};
      reorderedGlobal.forEach((n, idx) => {
        sortOrderById[n.id] = idx;
      });
      reorderNoteEntries(sortOrderById);
      if (sortBy !== "custom") {
        setSortBy("custom");
      }
    },
    [filteredNotes, allNotes, customNoteOrderCompare, reorderNoteEntries, sortBy],
  );

  const handleReorderNoteSibling = useCallback(
    (
      draggedId: string,
      targetNoteId: string,
      position: "before" | "after",
    ) => {
      if (!draggedId || !targetNoteId || draggedId === targetNoteId) return;
      const draggedNote = noteById.get(draggedId);
      const targetNote = noteById.get(targetNoteId);
      if (!draggedNote || !targetNote) return;

      const targetParentId = targetNote.parentId ?? null;
      const targetNotebookId = targetNote.notebookId ?? null;
      if (
        targetParentId &&
        wouldCreateParentCycle(draggedId, targetParentId, allNotes)
      ) {
        pushToast("Cannot move a note inside its own sub-page", "neutral");
        return;
      }

      if (
        (draggedNote.parentId ?? null) !== targetParentId ||
        (draggedNote.notebookId ?? null) !== targetNotebookId
      ) {
        updateEntry(draggedId, {
          parentId: targetParentId,
          notebookId: targetNotebookId,
        });
      }

      const globalSorted = [...allNotes].sort(customNoteOrderCompare);
      const remaining = globalSorted.filter((n) => n.id !== draggedId);
      const targetIndex = remaining.findIndex((n) => n.id === targetNoteId);
      if (targetIndex === -1) return;

      const insertIndex = position === "before" ? targetIndex : targetIndex + 1;
      const nextGlobal = [
        ...remaining.slice(0, insertIndex),
        draggedNote,
        ...remaining.slice(insertIndex),
      ];
      const sortOrderById: Record<string, number> = {};
      nextGlobal.forEach((n, idx) => {
        sortOrderById[n.id] = idx;
      });
      reorderNoteEntries(sortOrderById);
    },
    [
      noteById,
      allNotes,
      customNoteOrderCompare,
      updateEntry,
      reorderNoteEntries,
      pushToast,
    ],
  );

  const requestDeleteOrArchiveNote = useCallback(
    (note: Entry, action: "delete" | "archive") => {
      const descendants = getNoteDescendantIds(note.id, allNotes);
      if (!note.archived && descendants.size > 0) {
        setBranchPrompt({
          action,
          noteId: note.id,
          noteTitle: note.title || "Untitled Note",
          directChildCount: directChildCounts.get(note.id) || 0,
          totalDescendantCount: descendants.size,
        });
        return;
      }
      if (action === "archive") {
        archiveNotePage(note.id, true, "promote");
      } else {
        deleteNotePage(note.id, "promote");
        pushToast("Note deleted");
      }
    },
    [allNotes, directChildCounts, archiveNotePage, deleteNotePage, pushToast],
  );

  const isSingleColumnGrid = useCallback(() => {
    if (viewMode === "list") return true;
    const grid = gridRef.current;
    if (grid) {
      const cols = getComputedStyle(grid)
        .gridTemplateColumns.split(" ")
        .filter(Boolean).length;
      if (cols > 0) return cols === 1;
    }
    return typeof window !== "undefined" ? window.innerWidth < 640 : false;
  }, [viewMode]);

  const resolveTouchDrop = useCallback(
    (
      clientX: number,
      clientY: number,
      activeNoteId: string,
    ): {
      noteTarget: { noteId: string; position: "before" | "after" } | null;
      notebookTargetId: string | null;
    } => {
      for (const [tabId, el] of notebookTabRefs.current.entries()) {
        const rect = el.getBoundingClientRect();
        if (
          clientX >= rect.left &&
          clientX <= rect.right &&
          clientY >= rect.top &&
          clientY <= rect.bottom
        ) {
          return { noteTarget: null, notebookTargetId: tabId };
        }
      }

      const singleCol = isSingleColumnGrid();
      for (const note of filteredNotes) {
        if (note.id === activeNoteId) continue;
        const el = noteElRefs.current.get(note.id);
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        if (
          clientX >= rect.left &&
          clientX <= rect.right &&
          clientY >= rect.top &&
          clientY <= rect.bottom
        ) {
          const position: "before" | "after" = singleCol
            ? clientY < rect.top + rect.height / 2
              ? "before"
              : "after"
            : clientX < rect.left + rect.width / 2
              ? "before"
              : "after";
          return {
            noteTarget: { noteId: note.id, position },
            notebookTargetId: null,
          };
        }
      }
      return { noteTarget: null, notebookTargetId: null };
    },
    [filteredNotes, isSingleColumnGrid],
  );

  const activeNotebook =
    effectiveScope.kind === "notebook"
      ? notebookMap.get(effectiveScope.notebookId) || null
      : null;

  const drilledParentNote = drilledParentId
    ? noteById.get(drilledParentId) || null
    : null;
  const drilledAncestors = useMemo(
    () =>
      drilledParentNote
        ? [...getNoteAncestorChain(drilledParentNote.id, noteById), drilledParentNote]
        : [],
    [drilledParentNote, noteById],
  );

  const handleCreateNoteFromTemplate = useCallback(
    (tpl: NoteTemplateDef) => {
      const targetNbId =
        templateModalNotebookId !== undefined
          ? templateModalNotebookId
          : activeNotebook
            ? activeNotebook.id
            : null;
      const targetParentId =
        templateModalNotebookId !== undefined
          ? null
          : drilledParentNote
            ? drilledParentNote.id
            : null;
      const created = addNotePage({
        title: tpl.defaultTitle,
        content: tpl.content,
        notebookId: targetNbId,
        parentId: targetParentId,
        icon: tpl.icon,
        coverPreset: tpl.coverPreset,
        noteStatus: tpl.noteStatus,
        tags: tpl.tags,
        syncToTimeline: workspace.settings.defaultNoteTimelineSync ?? false,
      });
      setFocusedNoteId(created.id);
      setOpenTabIds((prev) => [...prev, created.id]);
      setActiveTabId(created.id);
      setIsWorkspaceTab(false);
      setTemplateModalOpen(false);
      setTemplateModalNotebookId(undefined);
    },
    [
      addNotePage,
      templateModalNotebookId,
      activeNotebook,
      drilledParentNote,
      workspace.settings.defaultNoteTimelineSync,
    ],
  );

  const handleSaveNotebookModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!notebookModal || !notebookModal.name.trim()) return;
    if (notebookModal.mode === "create") {
      const created = addNoteNotebook(
        notebookModal.name.trim(),
        notebookModal.icon,
        notebookModal.parentId ?? null,
      );
      handleSelectScope({ kind: "notebook", notebookId: created.id });
    } else if (notebookModal.notebook) {
      if (
        notebookModal.parentId &&
        wouldCreateNotebookCycle(
          notebookModal.notebook.id,
          notebookModal.parentId,
          notebooks,
        )
      ) {
        pushToast("Cannot nest a notebook inside itself", "neutral");
        return;
      }
      updateNoteNotebook(notebookModal.notebook.id, {
        name: notebookModal.name.trim(),
        icon: notebookModal.icon,
        parentId: notebookModal.parentId ?? null,
      });
    }
    setNotebookModal(null);
  };

  const handleDeleteNotebook = (nb: NoteNotebook) => {
    deleteNoteNotebook(nb.id);
    if (scope.kind === "notebook" && scope.notebookId === nb.id) {
      handleSelectScope({ kind: "all" });
    }
  };

  const toggleNoteSelection = useCallback((noteId: string) => {
    setSelectedNoteIds((prev) => {
      const next = new Set(prev);
      if (next.has(noteId)) next.delete(noteId);
      else next.add(noteId);
      return next;
    });
  }, []);

  const clearSelection = useCallback(() => {
    setSelectedNoteIds(new Set());
    setSelectionMode(false);
    setBulkTagInput("");
  }, []);

  useEffect(() => {
    if (selectNoteHandlerRef) {
      selectNoteHandlerRef.current = (noteId: string) => {
        setSelectionMode(true);
        setSelectedNoteIds((prev) => {
          const next = new Set(prev);
          if (next.has(noteId)) next.delete(noteId);
          else next.add(noteId);
          return next;
        });
      };
    }
    if (isSelectedNoteRef) {
      isSelectedNoteRef.current = (noteId: string) =>
        selectedNoteIds.has(noteId);
    }
    return () => {
      if (selectNoteHandlerRef) selectNoteHandlerRef.current = null;
      if (isSelectedNoteRef) isSelectedNoteRef.current = null;
    };
  }, [selectNoteHandlerRef, isSelectedNoteRef, selectedNoteIds]);

  const isBulkIconTarget = useCallback(
    (noteId: string) =>
      selectedNoteIds.has(noteId) && selectedNoteIds.size > 1,
    [selectedNoteIds],
  );

  const handleApplyNoteIcon = useCallback(
    (noteId: string, nextIcon: string) => {
      if (selectedNoteIds.has(noteId) && selectedNoteIds.size > 1) {
        const ids = Array.from(selectedNoteIds);
        ids.forEach((id) => updateEntry(id, { icon: nextIcon }));
        pushToast(
          nextIcon
            ? `Updated icon for ${ids.length} notes`
            : `Reset icon for ${ids.length} notes`,
          "success",
        );
        return;
      }
      updateEntry(noteId, { icon: nextIcon });
    },
    [selectedNoteIds, updateEntry, pushToast],
  );

  const handleBulkMoveToNotebook = useCallback(
    (targetNotebookId: string | null) => {
      const ids = Array.from(selectedNoteIds);
      if (ids.length === 0) return;
      ids.forEach((id) => {
        const note = anyNoteById.get(id);
        if (!note) return;
        const patch: Partial<Entry> = { notebookId: targetNotebookId };
        if (note.parentId) {
          const parent = noteById.get(note.parentId);
          if (!parent || (parent.notebookId ?? null) !== targetNotebookId) {
            patch.parentId = null;
          }
        }
        updateEntry(id, patch);
      });
      const label = targetNotebookId
        ? notebookMap.get(targetNotebookId)?.name || "notebook"
        : "Unfiled";
      pushToast(`Moved ${ids.length} notes to ${label}`, "success");
      clearSelection();
    },
    [selectedNoteIds, anyNoteById, noteById, notebookMap, updateEntry, pushToast, clearSelection],
  );

  const handleBulkAddTag = useCallback(
    (rawTag: string) => {
      const clean = rawTag.trim().replace(/^#/, "");
      if (!clean) return;
      const ids = Array.from(selectedNoteIds);
      if (ids.length === 0) return;
      ids.forEach((id) => {
        const note = anyNoteById.get(id);
        if (!note) return;
        const nextTags = Array.from(new Set([...(note.tags || []), clean]));
        updateEntry(id, { tags: nextTags });
      });
      pushToast(`Added #${clean} to ${ids.length} notes`, "success");
      setBulkTagInput("");
    },
    [selectedNoteIds, anyNoteById, updateEntry, pushToast],
  );

  const handleBulkArchive = useCallback(() => {
    const ids = Array.from(selectedNoteIds);
    if (ids.length === 0) return;
    ids.forEach((id) => archiveNotePage(id, true, "promote"));
    pushToast(`Archived ${ids.length} notes`, "success");
    clearSelection();
  }, [selectedNoteIds, archiveNotePage, pushToast, clearSelection]);

  const handleBulkDelete = useCallback(() => {
    const ids = Array.from(selectedNoteIds);
    if (ids.length === 0) return;
    ids.forEach((id) => deleteNotePage(id, "promote"));
    pushToast(`Deleted ${ids.length} notes`);
    clearSelection();
  }, [selectedNoteIds, deleteNotePage, pushToast, clearSelection]);

  const activeNotebookAncestors = useMemo(
    () =>
      activeNotebook
        ? getNotebookAncestorChain(activeNotebook.id, notebookMap)
        : [],
    [activeNotebook, notebookMap],
  );

  const notebooksShelfItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (effectiveScope.kind === "all" && !drilledParentNote) {
      if (!q) {
        return notebooks.filter((nb) => !nb.parentId || !notebookMap.has(nb.parentId));
      }
      return notebooks.filter((nb) => {
        const path = [...getNotebookAncestorChain(nb.id, notebookMap), nb]
          .map((item) => item.name)
          .join(" / ")
          .toLowerCase();
        return nb.name.toLowerCase().includes(q) || path.includes(q);
      });
    }
    if (effectiveScope.kind === "notebook" && activeNotebook && !drilledParentNote) {
      if (!q) {
        return notebookChildrenMap.get(activeNotebook.id) || [];
      }
      const descIds = getNotebookDescendantIds(activeNotebook.id, notebooks);
      return notebooks.filter(
        (nb) => descIds.has(nb.id) && nb.name.toLowerCase().includes(q),
      );
    }
    return [];
  }, [
    effectiveScope.kind,
    drilledParentNote,
    activeNotebook,
    notebooks,
    notebookMap,
    notebookChildrenMap,
    search,
  ]);

  const isNotebookSplitMode = useMemo(
    () =>
      effectiveScope.kind === "notebook" &&
      filteredNotes.some(
        (n) => Boolean(n.bookLink) || (n.listItemLinks || []).length > 0,
      ),
    [effectiveScope.kind, filteredNotes],
  );

  const notebookRegularNotes = useMemo(
    () =>
      isNotebookSplitMode
        ? filteredNotes.filter(
            (n) => !n.bookLink && (n.listItemLinks || []).length === 0,
          )
        : [],
    [isNotebookSplitMode, filteredNotes],
  );

  const notebookBookNotes = useMemo(
    () => (isNotebookSplitMode ? filteredNotes.filter((n) => Boolean(n.bookLink)) : []),
    [isNotebookSplitMode, filteredNotes],
  );

  const notebookListNotes = useMemo(
    () =>
      isNotebookSplitMode
        ? filteredNotes.filter((n) => (n.listItemLinks || []).length > 0)
        : [],
    [isNotebookSplitMode, filteredNotes],
  );

  const regularNoteSections = useMemo(() => {
    const sourceNotes = isNotebookSplitMode ? notebookRegularNotes : filteredNotes;
    if (
      effectiveScope.kind === "book_notes" ||
      effectiveScope.kind === "list_notes"
    ) {
      return [];
    }
    if (isNotebookSplitMode && sourceNotes.length === 0) {
      return [];
    }

    if (groupBy === "none") {
      if (effectiveScope.kind !== "archive") {
        const pinned = sourceNotes.filter((n) => Boolean(n.pinned));
        const regular = sourceNotes.filter((n) => !n.pinned);
        if (pinned.length > 0) {
          const secs: Array<{ key: string; label: string; notes: Entry[] }> = [
            { key: "pinned", label: "Pinned", notes: pinned },
          ];
          if (regular.length > 0) {
            secs.push({ key: "notes", label: "Notes", notes: regular });
          }
          return secs;
        }
      }
      return [
        {
          key: isNotebookSplitMode ? "nb-regular:notes" : "all",
          label: isNotebookSplitMode ? "Notes" : "",
          notes: sourceNotes,
        },
      ];
    }

    if (groupBy === "date") {
      const order = ["Today", "Yesterday", "This Week", "This Month", "Older"];
      const map = new Map<string, Entry[]>();
      sourceNotes.forEach((n) => {
        const bucket = getDateBucketLabel(n.updatedAt || n.createdAt);
        const list = map.get(bucket) || [];
        list.push(n);
        map.set(bucket, list);
      });
      return order
        .filter((k) => (map.get(k)?.length || 0) > 0)
        .map((k) => ({ key: `date:${k}`, label: k, notes: map.get(k)! }));
    }

    if (groupBy === "notebook") {
      const map = new Map<string, { label: string; notes: Entry[] }>();
      sourceNotes.forEach((n) => {
        const nb = n.notebookId ? notebookMap.get(n.notebookId) : null;
        const key = nb ? `nb:${nb.id}` : "unfiled";
        const label = nb
          ? [...getNotebookAncestorChain(nb.id, notebookMap), nb]
              .map((x) => x.name)
              .join(" / ")
          : "Unfiled";
        const bucket = map.get(key) || { label, notes: [] };
        bucket.notes.push(n);
        map.set(key, bucket);
      });
      return Array.from(map.entries()).map(([key, val]) => ({
        key,
        label: val.label,
        notes: val.notes,
      }));
    }

    // groupBy === "tag"
    const tagMap = new Map<string, Entry[]>();
    const untagged: Entry[] = [];
    sourceNotes.forEach((n) => {
      if (!n.tags || n.tags.length === 0) {
        untagged.push(n);
        return;
      }
      n.tags.forEach((t) => {
        const list = tagMap.get(t) || [];
        list.push(n);
        tagMap.set(t, list);
      });
    });
    const out = Array.from(tagMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([tag, notes]) => ({
        key: `tag:${tag}`,
        label: `#${tag}`,
        notes,
      }));
    if (untagged.length > 0) {
      out.push({ key: "tag:untagged", label: "Untagged", notes: untagged });
    }
    return out;
  }, [
    isNotebookSplitMode,
    notebookRegularNotes,
    filteredNotes,
    effectiveScope.kind,
    groupBy,
    notebookMap,
  ]);

  const noteSections = regularNoteSections;

  const orderedListNoteIds = useMemo(() => {
    if (effectiveScope.kind === "book_notes") {
      return groupedBookNotes.flatMap((g) => g.notes.map((n) => n.id));
    }
    if (effectiveScope.kind === "list_notes") {
      return groupedListNotes.flatMap((g) => g.notes.map((item) => item.note.id));
    }
    const baseIds = noteSections.flatMap((sec) => sec.notes.map((n) => n.id));
    if (!isNotebookSplitMode) return baseIds;
    const linkedIds: string[] = [];
    if (notebookLinkedFilter !== "lists") {
      notebookBookNotes.forEach((n) => linkedIds.push(n.id));
    }
    if (notebookLinkedFilter !== "books") {
      notebookListNotes.forEach((n) => linkedIds.push(n.id));
    }
    return [...baseIds, ...linkedIds];
  }, [
    effectiveScope.kind,
    groupedBookNotes,
    groupedListNotes,
    noteSections,
    isNotebookSplitMode,
    notebookLinkedFilter,
    notebookBookNotes,
    notebookListNotes,
  ]);

  // Reset keyboard focus row & progressive batch limit when view criteria change
  useEffect(() => {
    setFocusedRowIndex((prev) =>
      prev >= orderedListNoteIds.length ? orderedListNoteIds.length - 1 : -1,
    );
  }, [orderedListNoteIds.length, effectiveScope, search, selectedTag, groupBy]);

  useEffect(() => {
    setNotebookLinkedFilter("all");
  }, [effectiveScope]);

  useEffect(() => {
    setVisibleLimit(NOTES_BATCH_SIZE);
  }, [
    effectiveScope,
    search,
    selectedTag,
    groupBy,
    sortBy,
    drilledParentId,
    notebookIncludeNested,
    notebookLinkedFilter,
  ]);

  const toggleGroupCollapsed = useCallback((groupKey: string) => {
    setCollapsedGroups((prev) => ({
      ...prev,
      [groupKey]: !prev[groupKey],
    }));
  }, []);

  const collapsibleGroupKeys = useMemo(() => {
    if (effectiveScope.kind === "book_notes") {
      return groupedBookNotes.map((g) => `book:${g.key}`);
    }
    if (effectiveScope.kind === "list_notes") {
      return groupedListNotes.map((g) => `list:${g.key}`);
    }
    const keys = noteSections.filter((s) => Boolean(s.label)).map((s) => s.key);
    if (isNotebookSplitMode) {
      if (notebookLinkedFilter !== "lists" && notebookBookNotes.length > 0) {
        keys.push("nb:book-notes");
      }
      if (notebookLinkedFilter !== "books" && notebookListNotes.length > 0) {
        keys.push("nb:list-notes");
      }
    }
    return keys;
  }, [
    effectiveScope.kind,
    groupedBookNotes,
    groupedListNotes,
    noteSections,
    isNotebookSplitMode,
    notebookLinkedFilter,
    notebookBookNotes.length,
    notebookListNotes.length,
  ]);

  const areAllGroupsCollapsed =
    collapsibleGroupKeys.length > 0 &&
    collapsibleGroupKeys.every((k) => Boolean(collapsedGroups[k]));

  const handleToggleCollapseAllGroups = useCallback(() => {
    if (collapsibleGroupKeys.length === 0) return;
    setCollapsedGroups((prev) => {
      const next = { ...prev };
      const shouldExpand = collapsibleGroupKeys.every((k) => Boolean(prev[k]));
      collapsibleGroupKeys.forEach((k) => {
        next[k] = !shouldExpand;
      });
      return next;
    });
  }, [collapsibleGroupKeys]);

  // Global Quick Switcher shortcut (Ctrl+K / Cmd+K) inside NotesView
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setQuickSwitcherOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Keyboard ArrowUp / ArrowDown / Enter navigation in Quiet Lists
  useEffect(() => {
    if (
      viewMode !== "list" ||
      activeTabNote ||
      isWorkspaceTab ||
      quickSwitcherOpen ||
      notebookModal ||
      templateModalOpen ||
      branchPrompt
    ) {
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (orderedListNoteIds.length === 0) return;

      if (e.key === "ArrowDown") {
        e.preventDefault();
        setFocusedRowIndex((prev) => {
          const next = prev < 0 ? 0 : Math.min(prev + 1, orderedListNoteIds.length - 1);
          if (next >= visibleLimit) {
            setVisibleLimit(next + NOTES_BATCH_SIZE);
          }
          const id = orderedListNoteIds[next];
          if (id) {
            requestAnimationFrame(() => {
              noteElRefs.current.get(id)?.scrollIntoView({ block: "nearest" });
            });
          }
          return next;
        });
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setFocusedRowIndex((prev) => {
          const next = prev <= 0 ? 0 : prev - 1;
          if (next >= visibleLimit) {
            setVisibleLimit(next + NOTES_BATCH_SIZE);
          }
          const id = orderedListNoteIds[next];
          if (id) {
            requestAnimationFrame(() => {
              noteElRefs.current.get(id)?.scrollIntoView({ block: "nearest" });
            });
          }
          return next;
        });
      } else if (e.key === "Enter" && focusedRowIndex >= 0) {
        const id = orderedListNoteIds[focusedRowIndex];
        if (id) {
          e.preventDefault();
          handleOpenNoteById(id, { newTab: e.ctrlKey || e.metaKey });
        }
      } else if (e.key === "Escape") {
        if (focusedRowIndex >= 0) {
          setFocusedRowIndex(-1);
        } else if (selectionMode || selectedNoteIds.size > 0) {
          clearSelection();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    viewMode,
    activeTabNote,
    isWorkspaceTab,
    quickSwitcherOpen,
    notebookModal,
    templateModalOpen,
    branchPrompt,
    orderedListNoteIds,
    focusedRowIndex,
    visibleLimit,
    handleOpenNoteById,
    selectionMode,
    selectedNoteIds.size,
    clearSelection,
  ]);

  // Dismiss notebook card context menu on outside click / Escape
  useEffect(() => {
    if (!notebookCardMenu) return;
    const onDown = (e: MouseEvent) => {
      if (notebookCardMenuRef.current?.contains(e.target as Node)) return;
      setNotebookCardMenu(null);
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setNotebookCardMenu(null);
    };
    window.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onEsc);
    return () => {
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onEsc);
    };
  }, [notebookCardMenu]);

  // Dismiss header/breadcrumb/display/table column popovers on outside click / Escape
  useEffect(() => {
    if (
      !displayPopoverOpen &&
      !headerMoreOpen &&
      !breadcrumbMoreOpen &&
      !openColumnMenu &&
      !openTablePropsMenuKey
    ) {
      return;
    }
    const onDown = (e: MouseEvent) => {
      const target = e.target as Element | null;
      if (displayPopoverOpen && !displayPopoverRef.current?.contains(target)) {
        setDisplayPopoverOpen(false);
      }
      if (headerMoreOpen && !headerMoreRef.current?.contains(target)) {
        setHeaderMoreOpen(false);
      }
      if (breadcrumbMoreOpen && !breadcrumbMoreRef.current?.contains(target)) {
        setBreadcrumbMoreOpen(false);
      }
      if (
        (openColumnMenu || openTablePropsMenuKey) &&
        !target?.closest("[data-notes-table-menu]")
      ) {
        setOpenColumnMenu(null);
        setOpenTablePropsMenuKey(null);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setDisplayPopoverOpen(false);
        setHeaderMoreOpen(false);
        setBreadcrumbMoreOpen(false);
        setOpenColumnMenu(null);
        setOpenTablePropsMenuKey(null);
      }
    };
    window.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onEsc);
    return () => {
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onEsc);
    };
  }, [
    displayPopoverOpen,
    headerMoreOpen,
    breadcrumbMoreOpen,
    openColumnMenu,
    openTablePropsMenuKey,
  ]);

  useEffect(() => {
    setOpenColumnMenu(null);
    setOpenTablePropsMenuKey(null);
    setEditingHeaderNotebookId(null);
    setEditingHeaderTitle("");
    setHeaderIconPickerOpen(false);
  }, [currentViewScopeKey, viewMode, activeNotebook?.id]);

  // Track horizontal overflow scroll state for Notebooks shelf
  const updateShelfScrollState = useCallback(() => {
    const el = notebookShelfRef.current;
    if (!el) {
      setCanScrollShelfLeft(false);
      setCanScrollShelfRight(false);
      return;
    }
    const maxScroll = el.scrollWidth - el.clientWidth;
    setCanScrollShelfLeft(el.scrollLeft > 4);
    setCanScrollShelfRight(maxScroll - el.scrollLeft > 4);
  }, []);

  useEffect(() => {
    updateShelfScrollState();
    const el = notebookShelfRef.current;
    if (!el) return;
    let rafId = 0;
    const scheduleUpdate = () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        updateShelfScrollState();
      });
    };
    const ro =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(scheduleUpdate)
        : null;
    ro?.observe(el);
    window.addEventListener("resize", scheduleUpdate);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      ro?.disconnect();
      window.removeEventListener("resize", scheduleUpdate);
    };
  }, [updateShelfScrollState, notebooksShelfItems.length]);

  const scopeTitle = activeNotebook
    ? activeNotebook.name
    : effectiveScope.kind === "timeline"
      ? "Timeline Notes"
      : effectiveScope.kind === "book_notes"
        ? "Book Notes"
        : effectiveScope.kind === "list_notes"
          ? "From Lists"
          : effectiveScope.kind === "unfiled"
            ? "Unfiled Notes"
            : effectiveScope.kind === "archive"
              ? "Archived Notes"
              : "All Notes";

  return (
    <div className="h-full flex-1 min-h-0 lg:h-dvh flex overflow-hidden">
      {/* Desktop Resizable/Collapsible Left Sidebar */}
      <NotesLeftSidebar
        allNotes={allNotes}
        archivedNotesCount={archivedNotes.length}
        bookNotesCount={bookNotes.length}
        listNotesCount={listNotes.length}
        notebooks={notebooks}
        scope={effectiveScope}
        isScopeActiveOnCanvas={isScopeActiveOnCanvas}
        activeCanvasNoteId={activeCanvasNoteId}
        pinnedScopeKeys={pinnedScopeKeys}
        openTabIds={openTabIds}
        previewTabKey={previewTabKey}
        sidebarWidth={sidebarWidth}
        isCollapsedDesktop={sidebarCollapsedDesktop}
        onCollapseDesktop={() => setSidebarCollapsedDesktop(true)}
        onSidebarWidthChange={setSidebarWidth}
        onSelectScope={handleSelectScope}
        onOpenNote={handleOpenNoteById}
        onOpenQuickSwitcher={() => setQuickSwitcherOpen(true)}
        onPinScopeTab={handlePinScopeTab}
        onCreateNote={handleCreateNoteDirect}
        onOpenTemplateModal={(nbId) => {
          setTemplateModalNotebookId(nbId);
          setTemplateModalOpen(true);
        }}
        onRenameNote={(noteId, newTitle) => updateEntry(noteId, { title: newTitle })}
        onUpdateNoteIcon={(noteId, icon) => updateEntry(noteId, { icon })}
        onDuplicateNote={handleDuplicateNote}
        onTogglePinNote={(note) => {
          updateEntry(note.id, { pinned: !note.pinned });
          pushToast(note.pinned ? "Note unpinned" : "Note pinned", "success");
        }}
        onDeleteNote={(note) => requestDeleteOrArchiveNote(note, "delete")}
        onCreateNotebook={(parentId = null) =>
          setNotebookModal({
            mode: "create",
            name: "",
            icon: "BookOpen",
            parentId,
          })
        }
        onEditNotebook={(nb) =>
          setNotebookModal({
            mode: "edit",
            notebook: nb,
            name: nb.name,
            icon: resolveNotebookIconName(nb.icon),
            parentId: nb.parentId ?? null,
          })
        }
        onRenameNotebook={(nbId, name) => updateNoteNotebook(nbId, { name })}
        onUpdateNotebookIcon={(nbId, icon) => updateNoteNotebook(nbId, { icon })}
        onDeleteNotebook={handleDeleteNotebook}
        onNestNotebookUnderParent={handleNestNotebookUnderParent}
        onNestNoteUnderParent={handleNestNoteUnderParent}
        onMoveNoteToNotebook={handleMoveNoteToNotebook}
        onReorderNotebook={reorderNoteNotebooks}
        onReorderNoteSibling={handleReorderNoteSibling}
      />

      {/* Center Notes Studio Canvas */}
      <div className="flex-1 min-w-0 h-full flex flex-col overflow-hidden relative">
        <NotesTabStrip
          pinnedScopeKeys={pinnedScopeKeys}
          notebookMap={notebookMap}
          openNotes={openNotes}
          activeTabKey={activeTabId}
          previewTabKey={previewTabKey}
          previewNote={previewNote}
          previewAnchorKey={previewAnchorKey}
          splitNoteId={splitNoteId}
          isWorkspaceActive={isWorkspaceTab}
          onSelectWorkspace={() => setIsWorkspaceTab(true)}
          onSelectTab={(tabKey) => {
            setIsWorkspaceTab(false);
            setActiveTabId(tabKey);
            const nbId = parseNotebookTabKey(tabKey);
            const svKind = parseSmartViewTabKey(tabKey);
            if (nbId) {
              pushHistory({ kind: "scope", scope: { kind: "notebook", notebookId: nbId } });
            } else if (svKind) {
              pushHistory({ kind: "scope", scope: { kind: svKind } });
            } else {
              pushHistory({ kind: "note", noteId: tabKey });
            }
          }}
          onPromotePreviewTab={promoteNotesPreviewTab}
          onCloseTab={handleCloseTab}
          onCloseOtherNoteTabs={handleCloseOtherNoteTabs}
          onCloseAllTabs={handleCloseAllTabs}
          onReorderNoteTabs={handleReorderNoteTabs}
          onCreateNoteTab={() =>
            handleCreateNoteDirect({
              notebookId: activeNotebook ? activeNotebook.id : null,
              parentId: drilledParentNote ? drilledParentNote.id : null,
            })
          }
          onToggleSplitNote={handleToggleSplitNote}
          onDropNoteToNotebook={(noteId, nbId) =>
            handleMoveNoteToNotebook(noteId, nbId, { clearParent: true })
          }
        />

        {isWorkspaceTab ? (
          <NotesWorkspaceTab
            allNotes={allNotes}
            archivedNotesCount={archivedNotes.length}
            bookNotesCount={bookNotes.length}
            listNotesCount={listNotes.length}
            notebooks={notebooks}
            scope={effectiveScope}
            isScopeActiveOnCanvas={isScopeActiveOnCanvas}
            activeCanvasNoteId={activeCanvasNoteId}
            pinnedScopeKeys={pinnedScopeKeys}
            openTabIds={openTabIds}
            previewTabKey={previewTabKey}
            onSelectScope={handleSelectScope}
            onOpenNote={handleOpenNoteById}
            onOpenQuickSwitcher={() => setQuickSwitcherOpen(true)}
            onPinScopeTab={handlePinScopeTab}
            onCreateNote={handleCreateNoteDirect}
            onOpenTemplateModal={(nbId) => {
              setTemplateModalNotebookId(nbId);
              setTemplateModalOpen(true);
            }}
            onRenameNote={(noteId, newTitle) => updateEntry(noteId, { title: newTitle })}
            onUpdateNoteIcon={(noteId, icon) => updateEntry(noteId, { icon })}
            onDuplicateNote={handleDuplicateNote}
            onTogglePinNote={(note) => {
              updateEntry(note.id, { pinned: !note.pinned });
              pushToast(note.pinned ? "Note unpinned" : "Note pinned", "success");
            }}
            onDeleteNote={(note) => requestDeleteOrArchiveNote(note, "delete")}
            onCreateNotebook={(parentId = null) =>
              setNotebookModal({
                mode: "create",
                name: "",
                icon: "BookOpen",
                parentId,
              })
            }
            onEditNotebook={(nb) =>
              setNotebookModal({
                mode: "edit",
                notebook: nb,
                name: nb.name,
                icon: resolveNotebookIconName(nb.icon),
                parentId: nb.parentId ?? null,
              })
            }
            onRenameNotebook={(nbId, name) => updateNoteNotebook(nbId, { name })}
            onUpdateNotebookIcon={(nbId, icon) => updateNoteNotebook(nbId, { icon })}
            onDeleteNotebook={handleDeleteNotebook}
            onNestNotebookUnderParent={handleNestNotebookUnderParent}
            onNestNoteUnderParent={handleNestNoteUnderParent}
            onMoveNoteToNotebook={handleMoveNoteToNotebook}
            onReorderNotebook={reorderNoteNotebooks}
            onReorderNoteSibling={handleReorderNoteSibling}
          />
        ) : activeTabNote ? (
          splitTabNote ? (
            <div
              className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x overflow-hidden"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <NoteTabEditor
                key={activeTabNote.id}
                note={activeTabNote}
                allActiveNotes={allNotes}
                entryBodyMap={noteBodiesMap}
                listItemBodyMap={listItemBodiesMap}
                contactBodyMap={contactBodiesMap}
                sidebarCollapsedDesktop={sidebarCollapsedDesktop}
                connOpenDesktop={connOpenDesktop}
                isSplitView
                canSplit={openNotes.length > 1}
                canGoBack={canGoBack}
                canGoForward={canGoForward}
                onGoBack={handleGoBack}
                onGoForward={handleGoForward}
                onOpenQuickSwitcher={() => setQuickSwitcherOpen(true)}
                onToggleSplit={() => setSplitNoteId(null)}
                onExpandDesktopSidebar={() => setSidebarCollapsedDesktop(false)}
                onToggleDesktopConnections={() => setConnOpenDesktop((v) => !v)}
                onOpenMobileConnections={() => setMobileConnOpen(true)}
                onOpenNoteTab={handleOpenNoteById}
                onJumpToBrowserScope={handleJumpToBrowserScope}
                onCanvasInteract={() => promoteNotesPreviewTab(activeTabNote.id)}
                onCreateNoteTab={handleCreateNoteDirect}
                onOpenTimestamps={onOpenTimestamps}
                onJumpToBookLocation={onJumpToBookLocation}
                onJumpToListItem={onJumpToListItem}
                onJumpToCrossViewBacklink={onJumpToCrossViewBacklink}
                onRequestArchive={(n) => requestDeleteOrArchiveNote(n, "archive")}
                onRequestDelete={(n) => requestDeleteOrArchiveNote(n, "delete")}
                onDuplicateNote={handleDuplicateNote}
                onRestoreNote={(noteId) => {
                  archiveNotePage(noteId, false, "promote");
                  pushToast("Note restored", "success");
                }}
              />
              <NoteTabEditor
                key={`split-${splitTabNote.id}`}
                note={splitTabNote}
                allActiveNotes={allNotes}
                entryBodyMap={noteBodiesMap}
                listItemBodyMap={listItemBodiesMap}
                contactBodyMap={contactBodiesMap}
                sidebarCollapsedDesktop={sidebarCollapsedDesktop}
                connOpenDesktop={connOpenDesktop}
                isSplitView
                isSecondaryPane
                onCloseSplitPane={() => setSplitNoteId(null)}
                onExpandDesktopSidebar={() => setSidebarCollapsedDesktop(false)}
                onToggleDesktopConnections={() => setConnOpenDesktop((v) => !v)}
                onOpenMobileConnections={() => setMobileConnOpen(true)}
                onOpenNoteTab={handleOpenNoteById}
                onJumpToBrowserScope={handleJumpToBrowserScope}
                onCreateNoteTab={handleCreateNoteDirect}
                onOpenTimestamps={onOpenTimestamps}
                onJumpToBookLocation={onJumpToBookLocation}
                onJumpToListItem={onJumpToListItem}
                onJumpToCrossViewBacklink={onJumpToCrossViewBacklink}
                onRequestArchive={(n) => requestDeleteOrArchiveNote(n, "archive")}
                onRequestDelete={(n) => requestDeleteOrArchiveNote(n, "delete")}
                onDuplicateNote={handleDuplicateNote}
                onRestoreNote={(noteId) => {
                  archiveNotePage(noteId, false, "promote");
                  pushToast("Note restored", "success");
                }}
              />
            </div>
          ) : (
            <NoteTabEditor
              key={activeTabNote.id}
              note={activeTabNote}
              allActiveNotes={allNotes}
              entryBodyMap={noteBodiesMap}
              listItemBodyMap={listItemBodiesMap}
              contactBodyMap={contactBodiesMap}
              sidebarCollapsedDesktop={sidebarCollapsedDesktop}
              connOpenDesktop={connOpenDesktop}
              canSplit={openNotes.length > 1}
              canGoBack={canGoBack}
              canGoForward={canGoForward}
              onGoBack={handleGoBack}
              onGoForward={handleGoForward}
              onOpenQuickSwitcher={() => setQuickSwitcherOpen(true)}
              onToggleSplit={() => handleToggleSplitNote(activeTabNote.id)}
              onExpandDesktopSidebar={() => setSidebarCollapsedDesktop(false)}
              onToggleDesktopConnections={() => setConnOpenDesktop((v) => !v)}
              onOpenMobileConnections={() => setMobileConnOpen(true)}
                onOpenNoteTab={handleOpenNoteById}
                onJumpToBrowserScope={handleJumpToBrowserScope}
                onCanvasInteract={() => promoteNotesPreviewTab(activeTabNote.id)}
                onCreateNoteTab={handleCreateNoteDirect}
                onOpenTimestamps={onOpenTimestamps}
                onJumpToBookLocation={onJumpToBookLocation}
                onJumpToListItem={onJumpToListItem}
                onJumpToCrossViewBacklink={onJumpToCrossViewBacklink}
                onRequestArchive={(n) => requestDeleteOrArchiveNote(n, "archive")}
                onRequestDelete={(n) => requestDeleteOrArchiveNote(n, "delete")}
                onDuplicateNote={handleDuplicateNote}
                onRestoreNote={(noteId) => {
                  archiveNotePage(noteId, false, "promote");
                  pushToast("Note restored", "success");
                }}
              />
            )
          ) : (
        <div
          className="flex-1 min-h-0 flex flex-col overflow-hidden"
          onPointerDown={(e) => {
            const target = e.target as HTMLElement | null;
            if (target?.closest('[data-no-preview-promote="true"]')) return;
            promoteBrowserPreviewIfActive();
          }}
        >
          {/* Pinned Header + Mobile Notebooks Strip + Search/Sort Toolbar */}
          <div
            className="shrink-0 relative z-20 px-4 sm:px-6 lg:px-8 pt-4 sm:pt-5 pb-3 border-b bg-[var(--bg-canvas)] space-y-3"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            {/* Header */}
            <header
              className="flex flex-wrap items-center justify-between gap-3"
              style={{ borderColor: "var(--border-subtle)" }}
            >
            <div className="flex items-center gap-2 min-w-0">
              {/* Desktop collapsed sidebar reopen */}
              {sidebarCollapsedDesktop && (
                <button
                  type="button"
                  onClick={() => setSidebarCollapsedDesktop(false)}
                  title="Show notes sidebar"
                  aria-label="Show notes sidebar"
                  className="hidden lg:flex h-8 w-8 items-center justify-center rounded-lg border transition-colors hover:bg-[var(--bg-surface-subtle)] cursor-pointer shrink-0"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-secondary)",
                  }}
                >
                  <PanelLeftOpen className="w-4 h-4" />
                </button>
              )}

              {/* Back / Forward Navigation History */}
              <div
                data-no-preview-promote="true"
                className="inline-flex items-center gap-0.5 shrink-0"
              >
                <button
                  type="button"
                  onClick={handleGoBack}
                  disabled={!canGoBack}
                  title="Back"
                  aria-label="Navigate back"
                  className="h-7 w-7 flex items-center justify-center rounded-md border transition-colors hover:bg-[var(--bg-surface-subtle)] disabled:opacity-35 disabled:pointer-events-none cursor-pointer"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-secondary)",
                  }}
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleGoForward}
                  disabled={!canGoForward}
                  title="Forward"
                  aria-label="Navigate forward"
                  className="h-7 w-7 flex items-center justify-center rounded-md border transition-colors hover:bg-[var(--bg-surface-subtle)] disabled:opacity-35 disabled:pointer-events-none cursor-pointer"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-secondary)",
                  }}
                >
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="flex items-center gap-2 min-w-0">
                {activeNotebook ? (
                  <>
                    <div className="relative shrink-0">
                      <button
                        type="button"
                        onClick={() => setHeaderIconPickerOpen((prev) => !prev)}
                        title="Change notebook icon"
                        aria-label={`Change icon for ${activeNotebook.name}`}
                        aria-expanded={headerIconPickerOpen}
                        className="h-8 w-8 rounded-lg flex items-center justify-center transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
                        style={{
                          backgroundColor: headerIconPickerOpen
                            ? "var(--bg-surface-hover)"
                            : "transparent",
                          color: "var(--accent)",
                        }}
                      >
                        <DynamicIcon
                          name={resolveNotebookIconName(activeNotebook.icon)}
                          className="w-[17px] h-[17px]"
                        />
                      </button>
                      <IconPickerPopover
                        open={headerIconPickerOpen}
                        onClose={() => setHeaderIconPickerOpen(false)}
                        value={resolveNotebookIconName(activeNotebook.icon)}
                        onChange={(nextIcon) =>
                          updateNoteNotebook(activeNotebook.id, { icon: nextIcon })
                        }
                        title="Notebook Icon"
                        align="left"
                      />
                    </div>

                    {editingHeaderNotebookId === activeNotebook.id ? (
                      <span className="relative inline-grid items-center min-w-0 max-w-full font-display text-lg sm:text-[20px] font-semibold tracking-tight leading-tight">
                        <span
                          aria-hidden="true"
                          className="min-w-0 whitespace-pre invisible pointer-events-none select-none overflow-hidden"
                        >
                          {editingHeaderTitle || "Untitled"}
                        </span>
                        <input
                          type="text"
                          autoFocus
                          value={editingHeaderTitle}
                          onFocus={(e) => e.currentTarget.select()}
                          onChange={(e) => setEditingHeaderTitle(e.target.value)}
                          onBlur={() => {
                            const trimmed = editingHeaderTitle.trim() || "Untitled";
                            if (trimmed !== activeNotebook.name) {
                              updateNoteNotebook(activeNotebook.id, { name: trimmed });
                            }
                            setEditingHeaderNotebookId(null);
                            setEditingHeaderTitle("");
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              const trimmed = editingHeaderTitle.trim() || "Untitled";
                              if (trimmed !== activeNotebook.name) {
                                updateNoteNotebook(activeNotebook.id, { name: trimmed });
                              }
                              setEditingHeaderNotebookId(null);
                              setEditingHeaderTitle("");
                            } else if (e.key === "Escape") {
                              e.preventDefault();
                              e.stopPropagation();
                              setEditingHeaderNotebookId(null);
                              setEditingHeaderTitle("");
                            }
                          }}
                          placeholder="Untitled"
                          aria-label="Notebook title"
                          className="absolute inset-0 w-full h-full appearance-none font-display text-lg sm:text-[20px] font-semibold tracking-tight leading-tight bg-transparent border-0 ring-0 focus:ring-0 focus:outline-none focus-visible:outline-none outline-none p-0 m-0"
                          style={{
                            color: "var(--text-primary)",
                          }}
                        />
                      </span>
                    ) : (
                      <h1
                        onClick={() => {
                          setEditingHeaderNotebookId(activeNotebook.id);
                          setEditingHeaderTitle(activeNotebook.name);
                        }}
                        title="Click to rename notebook"
                        className="font-display text-lg sm:text-[20px] font-semibold tracking-tight leading-tight truncate cursor-text transition-colors"
                      >
                        {scopeTitle}
                      </h1>
                    )}
                  </>
                ) : (
                  <>
                    {(() => {
                      const SmartHeaderIcon =
                        effectiveScope.kind === "timeline"
                          ? CalendarDays
                          : effectiveScope.kind === "book_notes"
                            ? Library
                            : effectiveScope.kind === "list_notes"
                              ? ListChecks
                              : effectiveScope.kind === "unfiled"
                                ? FolderOpen
                                : effectiveScope.kind === "archive"
                                  ? Archive
                                  : BookOpen;
                      return (
                        <span
                          aria-hidden="true"
                          className="h-8 w-8 rounded-lg border flex items-center justify-center shrink-0"
                          style={{
                            backgroundColor: "var(--bg-surface-subtle)",
                            borderColor: "var(--border-subtle)",
                            color: "var(--accent)",
                          }}
                        >
                          <SmartHeaderIcon className="w-[17px] h-[17px]" />
                        </span>
                      );
                    })()}
                    <h1 className="font-display text-lg sm:text-[20px] font-semibold tracking-tight leading-tight truncate">
                      {scopeTitle}
                    </h1>
                  </>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                data-no-preview-promote="true"
                onClick={() => setQuickSwitcherOpen(true)}
                title="Master Search (Ctrl+K)"
                aria-label="Master Search"
                className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors hover:bg-[var(--bg-surface-subtle)] cursor-pointer whitespace-nowrap shrink-0"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-secondary)",
                }}
              >
                <Search className="w-3.5 h-3.5 shrink-0" />
                <span>Master Search</span>
                <kbd
                  className="hidden xl:inline text-[10px] font-mono px-1 rounded border"
                  style={{
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-muted)",
                  }}
                >
                  ⌘K
                </kbd>
              </button>

              {/* Connection Map Toggle (Desktop & Mobile) */}
              <button
                type="button"
                onClick={() => setConnOpenDesktop((v) => !v)}
                aria-pressed={connOpenDesktop}
                title={
                  connOpenDesktop
                    ? "Hide connection map"
                    : "Show connection map (Tree & Graph)"
                }
                className="hidden lg:inline-flex h-8 px-2.5 rounded-lg border text-xs font-medium items-center gap-1.5 transition-colors hover:bg-[var(--bg-surface-subtle)] cursor-pointer whitespace-nowrap shrink-0"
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
                <Network className="w-3.5 h-3.5" />
                <span>Connections</span>
              </button>

              <button
                type="button"
                onClick={() => setMobileConnOpen(true)}
                aria-label="Open connections map"
                title="Connections map"
                className="lg:hidden h-8 w-8 flex items-center justify-center rounded-lg border shrink-0 cursor-pointer"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-secondary)",
                }}
              >
                <Network className="w-4 h-4" />
              </button>

              {/* Secondary Header Menu (Templates, New Notebook) */}
              <div ref={headerMoreRef} className="relative hidden sm:block">
                <button
                  type="button"
                  onClick={() => setHeaderMoreOpen((v) => !v)}
                  aria-expanded={headerMoreOpen}
                  aria-label="More workspace actions"
                  title="More actions"
                  className="h-8 w-8 inline-flex items-center justify-center rounded-lg border transition-colors hover:bg-[var(--bg-surface-subtle)] cursor-pointer shrink-0"
                  style={{
                    backgroundColor: headerMoreOpen
                      ? "var(--bg-surface-subtle)"
                      : "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-secondary)",
                  }}
                >
                  <MoreHorizontal className="w-4 h-4" />
                </button>
                {headerMoreOpen && (
                  <div
                    className="absolute right-0 top-full mt-1.5 w-48 rounded-xl border p-1 z-40"
                    style={{
                      backgroundColor: "var(--bg-elevated)",
                      borderColor: "var(--border-strong)",
                      boxShadow: "var(--shadow-popover)",
                    }}
                  >
                    {effectiveScope.kind !== "archive" && (
                      <button
                        type="button"
                        onClick={() => {
                          setHeaderMoreOpen(false);
                          setTemplateModalOpen(true);
                        }}
                        className="w-full px-2.5 py-1.5 rounded-lg text-xs flex items-center gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer text-left"
                        style={{ color: "var(--text-primary)" }}
                      >
                        <LayoutTemplate
                          className="w-3.5 h-3.5"
                          style={{ color: "var(--text-muted)" }}
                        />
                        <span>New from Template</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setHeaderMoreOpen(false);
                        setNotebookModal({
                          mode: "create",
                          name: "",
                          icon: "BookOpen",
                          parentId: null,
                        });
                      }}
                      className="w-full px-2.5 py-1.5 rounded-lg text-xs flex items-center gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer text-left"
                      style={{ color: "var(--text-primary)" }}
                    >
                      <FolderPlus
                        className="w-3.5 h-3.5"
                        style={{ color: "var(--text-muted)" }}
                      />
                      <span>New Notebook</span>
                    </button>
                  </div>
                )}
              </div>

              {effectiveScope.kind !== "archive" && (
                <button
                  type="button"
                  onClick={() =>
                    handleCreateNoteDirect({
                      notebookId: activeNotebook ? activeNotebook.id : null,
                      parentId: drilledParentNote ? drilledParentNote.id : null,
                      syncToTimeline:
                        effectiveScope.kind === "timeline" ? true : undefined,
                    })
                  }
                  className="h-8 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                  style={{
                    backgroundColor: "var(--accent)",
                    color: "var(--accent-fg)",
                  }}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{drilledParentNote ? "Sub-page" : "New Note"}</span>
                </button>
              )}
            </div>
          </header>

          {/* MOBILE ONLY (< lg): Horizontal Scrolling Notebooks Strip */}
          <nav
            aria-label="Notebooks"
            className="lg:hidden flex items-center gap-1 overflow-x-auto no-scrollbar border-b"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <button
              type="button"
              onClick={(e) =>
                e.ctrlKey || e.metaKey
                  ? handlePinScopeTab(makeSmartViewTabKey("all"))
                  : handleSelectScope({ kind: "all" })
              }
              className="h-10 px-3 inline-flex items-center gap-2 text-xs font-medium shrink-0 border-b-2 transition-colors whitespace-nowrap"
              style={{
                borderColor:
                  effectiveScope.kind === "all" ? "var(--accent)" : "transparent",
                color:
                  effectiveScope.kind === "all"
                    ? "var(--text-primary)"
                    : "var(--text-secondary)",
                backgroundColor:
                  effectiveScope.kind === "all" ? "var(--accent-soft)" : "transparent",
              }}
            >
              <BookOpen
                className="w-3.5 h-3.5 shrink-0"
                style={{
                  color:
                    effectiveScope.kind === "all"
                      ? "var(--accent)"
                      : "var(--text-muted)",
                }}
              />
              <span className={effectiveScope.kind === "all" ? "font-semibold" : ""}>
                All Notes
              </span>
              <span className="font-mono tabular-nums text-[11px] opacity-75">
                {nonTimelineNotes.length}
              </span>
            </button>

            <button
              type="button"
              onClick={(e) =>
                e.ctrlKey || e.metaKey
                  ? handlePinScopeTab(makeSmartViewTabKey("timeline"))
                  : handleSelectScope({ kind: "timeline" })
              }
              className="h-10 px-3 inline-flex items-center gap-2 text-xs font-medium shrink-0 border-b-2 transition-colors whitespace-nowrap"
              style={{
                borderColor:
                  effectiveScope.kind === "timeline" ? "var(--accent)" : "transparent",
                color:
                  effectiveScope.kind === "timeline"
                    ? "var(--text-primary)"
                    : "var(--text-secondary)",
                backgroundColor:
                  effectiveScope.kind === "timeline"
                    ? "var(--accent-soft)"
                    : "transparent",
              }}
            >
              <CalendarDays
                className="w-3.5 h-3.5 shrink-0"
                style={{
                  color:
                    effectiveScope.kind === "timeline"
                      ? "var(--accent)"
                      : "var(--text-muted)",
                }}
              />
              <span className={effectiveScope.kind === "timeline" ? "font-semibold" : ""}>
                Timeline
              </span>
              <span className="font-mono tabular-nums text-[11px] opacity-75">
                {timelineNotes.length}
              </span>
            </button>

            <button
              type="button"
              onClick={(e) =>
                e.ctrlKey || e.metaKey
                  ? handlePinScopeTab(makeSmartViewTabKey("book_notes"))
                  : handleSelectScope({ kind: "book_notes" })
              }
              className="h-10 px-3 inline-flex items-center gap-2 text-xs font-medium shrink-0 border-b-2 transition-colors whitespace-nowrap"
              style={{
                borderColor:
                  effectiveScope.kind === "book_notes" ? "var(--accent)" : "transparent",
                color:
                  effectiveScope.kind === "book_notes"
                    ? "var(--text-primary)"
                    : "var(--text-secondary)",
                backgroundColor:
                  effectiveScope.kind === "book_notes"
                    ? "var(--accent-soft)"
                    : "transparent",
              }}
            >
              <Library
                className="w-3.5 h-3.5 shrink-0"
                style={{
                  color:
                    effectiveScope.kind === "book_notes"
                      ? "var(--accent)"
                      : "var(--text-muted)",
                }}
              />
              <span className={effectiveScope.kind === "book_notes" ? "font-semibold" : ""}>
                Book Notes
              </span>
              <span className="font-mono tabular-nums text-[11px] opacity-75">
                {bookNotes.length}
              </span>
            </button>

            <button
              type="button"
              onClick={(e) =>
                e.ctrlKey || e.metaKey
                  ? handlePinScopeTab(makeSmartViewTabKey("list_notes"))
                  : handleSelectScope({ kind: "list_notes" })
              }
              className="h-10 px-3 inline-flex items-center gap-2 text-xs font-medium shrink-0 border-b-2 transition-colors whitespace-nowrap"
              style={{
                borderColor:
                  effectiveScope.kind === "list_notes" ? "var(--accent)" : "transparent",
                color:
                  effectiveScope.kind === "list_notes"
                    ? "var(--text-primary)"
                    : "var(--text-secondary)",
                backgroundColor:
                  effectiveScope.kind === "list_notes"
                    ? "var(--accent-soft)"
                    : "transparent",
              }}
            >
              <ListChecks
                className="w-3.5 h-3.5 shrink-0"
                style={{
                  color:
                    effectiveScope.kind === "list_notes"
                      ? "var(--accent)"
                      : "var(--text-muted)",
                }}
              />
              <span className={effectiveScope.kind === "list_notes" ? "font-semibold" : ""}>
                From Lists
              </span>
              <span className="font-mono tabular-nums text-[11px] opacity-75">
                {listNotes.length}
              </span>
            </button>

            {notebooks.map((nb) => {
              const active =
                effectiveScope.kind === "notebook" && effectiveScope.notebookId === nb.id;
              const count = notebookCounts.counts.get(nb.id) || 0;
              const iconName = resolveNotebookIconName(nb.icon);
              const isBeingDragged = draggingNotebookId === nb.id;
              const isNoteDropHover = noteFileDropTargetId === nb.id;
              const isNbDropTarget = notebookDropTarget?.notebookId === nb.id;

              return (
                <div
                  key={nb.id}
                  ref={(el) => {
                    if (el) notebookTabRefs.current.set(nb.id, el);
                    else notebookTabRefs.current.delete(nb.id);
                  }}
                  role="button"
                  tabIndex={0}
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData("application/x-kanso-notebook-id", nb.id);
                    e.dataTransfer.effectAllowed = "move";
                    activeDragNotebookIdRef.current = nb.id;
                    setDraggingNotebookId(nb.id);
                  }}
                  onDragEnd={clearAllDragStates}
                  onDragOver={(e) => {
                    const types = e.dataTransfer.types;
                    if (types.includes("application/x-kanso-note-id")) {
                      e.preventDefault();
                      e.dataTransfer.dropEffect = "move";
                      setNoteFileDropTargetId(nb.id);
                      return;
                    }
                    if (types.includes("application/x-kanso-notebook-id")) {
                      if (activeDragNotebookIdRef.current === nb.id) return;
                      e.preventDefault();
                      e.dataTransfer.dropEffect = "move";
                      const rect = e.currentTarget.getBoundingClientRect();
                      const position: "before" | "after" =
                        e.clientX < rect.left + rect.width / 2 ? "before" : "after";
                      setNotebookDropTarget((prev) =>
                        prev?.notebookId === nb.id && prev.position === position
                          ? prev
                          : { notebookId: nb.id, position },
                      );
                    }
                  }}
                  onDragLeave={(e) => {
                    if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                      setNoteFileDropTargetId((prev) =>
                        prev === nb.id ? null : prev,
                      );
                      setNotebookDropTarget((prev) =>
                        prev?.notebookId === nb.id ? null : prev,
                      );
                    }
                  }}
                  onDrop={(e) => {
                    const types = e.dataTransfer.types;
                    if (types.includes("application/x-kanso-note-id")) {
                      const noteId =
                        e.dataTransfer.getData("application/x-kanso-note-id") ||
                        activeDragNoteIdRef.current;
                      clearAllDragStates();
                      if (!noteId) return;
                      e.preventDefault();
                      handleMoveNoteToNotebook(noteId, nb.id);
                      return;
                    }
                    if (types.includes("application/x-kanso-notebook-id")) {
                      const draggedNbId =
                        e.dataTransfer.getData("application/x-kanso-notebook-id") ||
                        activeDragNotebookIdRef.current;
                      const rect = e.currentTarget.getBoundingClientRect();
                      const position: "before" | "after" =
                        e.clientX < rect.left + rect.width / 2 ? "before" : "after";
                      clearAllDragStates();
                      if (!draggedNbId || draggedNbId === nb.id) return;
                      e.preventDefault();
                      reorderNoteNotebooks(draggedNbId, nb.id, position);
                    }
                  }}
                  onClick={(e) =>
                    e.ctrlKey || e.metaKey
                      ? handlePinScopeTab(makeNotebookTabKey(nb.id))
                      : handleSelectScope({ kind: "notebook", notebookId: nb.id })
                  }
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      if (e.ctrlKey || e.metaKey) {
                        handlePinScopeTab(makeNotebookTabKey(nb.id));
                      } else {
                        handleSelectScope({ kind: "notebook", notebookId: nb.id });
                      }
                    }
                  }}
                  className={`relative h-10 px-3 inline-flex items-center gap-2 text-xs font-medium shrink-0 border-b-2 transition-all whitespace-nowrap cursor-pointer ${
                    isBeingDragged ? "opacity-45" : ""
                  } ${
                    isNoteDropHover
                      ? "ring-1 ring-inset ring-[var(--accent)] rounded-t-md"
                      : ""
                  }`}
                  style={{
                    borderColor:
                      isNoteDropHover || active ? "var(--accent)" : "transparent",
                    color:
                      isNoteDropHover || active
                        ? "var(--text-primary)"
                        : "var(--text-secondary)",
                    backgroundColor:
                      isNoteDropHover || active
                        ? "var(--accent-soft)"
                        : "transparent",
                  }}
                >
                  {isNbDropTarget && (
                    <span
                      aria-hidden="true"
                      className={`pointer-events-none absolute top-1.5 bottom-1.5 w-[2.5px] rounded-full bg-[var(--accent)] z-20 ${
                        notebookDropTarget.position === "before"
                          ? "left-0"
                          : "right-0"
                      }`}
                    />
                  )}
                  <DynamicIcon name={iconName} className="w-3.5 h-3.5 shrink-0" />
                  <span className={active ? "font-semibold" : ""}>{nb.name}</span>
                  <span className="font-mono tabular-nums text-[11px] opacity-75">
                    {count}
                  </span>
                </div>
              );
            })}

            {(notebookCounts.unfiled > 0 || draggingNoteId !== null) && (
              <button
                ref={(el) => {
                  if (el) notebookTabRefs.current.set("__unfiled__", el);
                  else notebookTabRefs.current.delete("__unfiled__");
                }}
                type="button"
                onDragOver={(e) => {
                  if (!e.dataTransfer.types.includes("application/x-kanso-note-id")) {
                    return;
                  }
                  e.preventDefault();
                  e.dataTransfer.dropEffect = "move";
                  setNoteFileDropTargetId("__unfiled__");
                }}
                onDragLeave={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                    setNoteFileDropTargetId((prev) =>
                      prev === "__unfiled__" ? null : prev,
                    );
                  }
                }}
                onDrop={(e) => {
                  if (!e.dataTransfer.types.includes("application/x-kanso-note-id")) {
                    return;
                  }
                  const noteId =
                    e.dataTransfer.getData("application/x-kanso-note-id") ||
                    activeDragNoteIdRef.current;
                  clearAllDragStates();
                  if (!noteId) return;
                  e.preventDefault();
                  handleMoveNoteToNotebook(noteId, null, { clearParent: true });
                }}
                onClick={() => handleSelectScope({ kind: "unfiled" })}
                className={`h-10 px-3 inline-flex items-center gap-2 text-xs font-medium shrink-0 border-b-2 transition-all whitespace-nowrap cursor-pointer ${
                  noteFileDropTargetId === "__unfiled__"
                    ? "ring-1 ring-inset ring-[var(--accent)] rounded-t-md"
                    : ""
                }`}
                style={{
                  borderColor:
                    noteFileDropTargetId === "__unfiled__" ||
                    effectiveScope.kind === "unfiled"
                      ? "var(--accent)"
                      : "transparent",
                  color:
                    noteFileDropTargetId === "__unfiled__" ||
                    effectiveScope.kind === "unfiled"
                      ? "var(--text-primary)"
                      : "var(--text-secondary)",
                  backgroundColor:
                    noteFileDropTargetId === "__unfiled__" ||
                    effectiveScope.kind === "unfiled"
                      ? "var(--accent-soft)"
                      : "transparent",
                }}
              >
                <FolderOpen className="w-3.5 h-3.5 shrink-0" />
                <span className={effectiveScope.kind === "unfiled" ? "font-semibold" : ""}>
                  Unfiled
                </span>
                <span className="font-mono tabular-nums text-[11px] opacity-75">
                  {notebookCounts.unfiled}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => handleSelectScope({ kind: "archive" })}
              className="h-10 px-3 inline-flex items-center gap-2 text-xs font-medium shrink-0 border-b-2 transition-all whitespace-nowrap"
              style={{
                borderColor:
                  effectiveScope.kind === "archive" ? "var(--accent)" : "transparent",
                color:
                  effectiveScope.kind === "archive"
                    ? "var(--text-primary)"
                    : "var(--text-secondary)",
                backgroundColor:
                  effectiveScope.kind === "archive" ? "var(--accent-soft)" : "transparent",
              }}
            >
              <Archive className="w-3.5 h-3.5 shrink-0" />
              <span>Archive</span>
              <span className="font-mono tabular-nums text-[11px] opacity-75">
                {archivedNotes.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() =>
                setNotebookModal({
                  mode: "create",
                  name: "",
                  icon: "BookOpen",
                  parentId: null,
                })
              }
              className="h-8 px-2.5 ml-1 my-1 rounded-lg text-xs font-medium inline-flex items-center gap-1 shrink-0 transition-colors hover:bg-[var(--bg-surface-subtle)]"
              style={{ color: "var(--text-muted)" }}
              title="New notebook"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New</span>
            </button>
          </nav>

          {/* Interactive Breadcrumb Bar: Path + Root/Nested + Grid/Table Switcher + Notebook Actions Menu */}
          {(activeNotebook || drilledParentNote) && (
            <div
              className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 rounded-lg border text-xs"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <div className="flex items-center gap-1 flex-wrap min-w-0">
                <button
                  type="button"
                  data-no-preview-promote="true"
                  onClick={() => handleSelectScope({ kind: "all" })}
                  className="hover:underline font-medium cursor-pointer shrink-0"
                  style={{ color: "var(--text-secondary)" }}
                >
                  All Notes
                </button>
                {activeNotebook ? (
                  <>
                    {activeNotebookAncestors.map((anc) => (
                      <React.Fragment key={anc.id}>
                        <ChevronRight
                          className="w-3.5 h-3.5 shrink-0 opacity-60"
                          style={{ color: "var(--text-muted)" }}
                        />
                        <button
                          type="button"
                          data-no-preview-promote="true"
                          onClick={() =>
                            handleSelectScope({
                              kind: "notebook",
                              notebookId: anc.id,
                            })
                          }
                          className="truncate max-w-[160px] hover:underline cursor-pointer"
                          style={{ color: "var(--text-secondary)" }}
                        >
                          {anc.name}
                        </button>
                      </React.Fragment>
                    ))}
                    <ChevronRight
                      className="w-3.5 h-3.5 shrink-0 opacity-60"
                      style={{ color: "var(--text-muted)" }}
                    />
                    <button
                      type="button"
                      onClick={() => setDrilledParentId(null)}
                      className={`truncate max-w-[180px] hover:underline cursor-pointer ${
                        !drilledParentNote ? "font-semibold" : ""
                      }`}
                      style={{
                        color: !drilledParentNote
                          ? "var(--text-primary)"
                          : "var(--text-secondary)",
                      }}
                    >
                      {activeNotebook.name}
                    </button>
                  </>
                ) : effectiveScope.kind !== "all" ? (
                  <>
                    <ChevronRight
                      className="w-3.5 h-3.5 shrink-0 opacity-60"
                      style={{ color: "var(--text-muted)" }}
                    />
                    <button
                      type="button"
                      onClick={() => setDrilledParentId(null)}
                      className={`hover:underline cursor-pointer ${
                        !drilledParentNote ? "font-semibold" : ""
                      }`}
                      style={{
                        color: !drilledParentNote
                          ? "var(--text-primary)"
                          : "var(--text-secondary)",
                      }}
                    >
                      {scopeTitle}
                    </button>
                  </>
                ) : null}

                {!hasActiveSearchOrTag &&
                  drilledAncestors.map((anc, idx) => {
                    const isLast = idx === drilledAncestors.length - 1;
                    return (
                      <React.Fragment key={anc.id}>
                        <ChevronRight
                          className="w-3.5 h-3.5 shrink-0 opacity-60"
                          style={{ color: "var(--text-muted)" }}
                        />
                        <button
                          type="button"
                          data-no-preview-promote="true"
                          onClick={(e) =>
                            isLast
                              ? handleOpenNoteById(anc.id, {
                                  newTab: e.ctrlKey || e.metaKey,
                                })
                              : setDrilledParentId(anc.id)
                          }
                          className={`truncate max-w-[180px] hover:underline cursor-pointer ${
                            isLast ? "font-semibold" : ""
                          }`}
                          style={{
                            color: isLast
                              ? "var(--text-primary)"
                              : "var(--text-secondary)",
                          }}
                        >
                          {anc.title || "Untitled Note"}
                        </button>
                      </React.Fragment>
                    );
                  })}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {effectiveScope.kind === "notebook" &&
                  !drilledParentNote &&
                  !hasActiveSearchOrTag && (
                    <div
                      role="group"
                      aria-label="Notebook scope"
                      className="inline-flex items-center rounded-md border p-0.5 text-[11px] font-medium"
                      style={{
                        backgroundColor: "var(--bg-canvas)",
                        borderColor: "var(--border-subtle)",
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => setNotebookIncludeNested(false)}
                        aria-pressed={!notebookIncludeNested}
                        className="h-5 px-2 rounded transition-colors cursor-pointer whitespace-nowrap"
                        style={{
                          backgroundColor: !notebookIncludeNested
                            ? "var(--bg-surface)"
                            : "transparent",
                          color: !notebookIncludeNested
                            ? "var(--text-primary)"
                            : "var(--text-muted)",
                        }}
                      >
                        Root only
                      </button>
                      <button
                        type="button"
                        onClick={() => setNotebookIncludeNested(true)}
                        aria-pressed={notebookIncludeNested}
                        className="h-5 px-2 rounded transition-colors cursor-pointer whitespace-nowrap"
                        style={{
                          backgroundColor: notebookIncludeNested
                            ? "var(--bg-surface)"
                            : "transparent",
                          color: notebookIncludeNested
                            ? "var(--text-primary)"
                            : "var(--text-muted)",
                        }}
                      >
                        All nested
                      </button>
                    </div>
                  )}

                {drilledParentNote && !hasActiveSearchOrTag && (
                  <button
                    type="button"
                    data-no-preview-promote="true"
                    onClick={(e) =>
                      handleOpenNoteById(drilledParentNote.id, {
                        newTab: e.ctrlKey || e.metaKey,
                      })
                    }
                    className="text-[11px] font-medium inline-flex items-center gap-1 hover:underline shrink-0 cursor-pointer whitespace-nowrap"
                    style={{ color: "var(--accent)" }}
                  >
                    <span>Open Parent</span>
                    <ArrowUpRight className="w-3 h-3" />
                  </button>
                )}

                {/* Grid / Table View Mode Toggle inside Breadcrumb Row (Desktop) */}
                <div
                  role="group"
                  aria-label="View layout"
                  className="hidden md:inline-flex items-center h-6 p-0.5 rounded-md border shrink-0"
                  style={{
                    backgroundColor: "var(--bg-canvas)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <button
                    type="button"
                    onClick={() => setViewMode("grid")}
                    title="Grid view"
                    aria-label="Grid view"
                    aria-pressed={viewMode === "grid"}
                    className="h-5 px-2 inline-flex items-center gap-1 rounded text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap"
                    style={{
                      backgroundColor:
                        viewMode === "grid" ? "var(--accent-soft)" : "transparent",
                      color:
                        viewMode === "grid" ? "var(--accent)" : "var(--text-muted)",
                    }}
                  >
                    <LayoutGrid className="w-3 h-3" />
                    <span>Grid</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode("list")}
                    title="Table view"
                    aria-label="Table view"
                    aria-pressed={viewMode === "list"}
                    className="h-5 px-2 inline-flex items-center gap-1 rounded text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap"
                    style={{
                      backgroundColor:
                        viewMode === "list" ? "var(--accent-soft)" : "transparent",
                      color:
                        viewMode === "list" ? "var(--accent)" : "var(--text-muted)",
                    }}
                  >
                    <Table2 className="w-3 h-3" />
                    <span>Table</span>
                  </button>
                </div>

                {/* Notebook Actions Menu (Sub-nb, Edit, Delete) */}
                {activeNotebook && (
                  <div ref={breadcrumbMoreRef} className="relative">
                    <button
                      type="button"
                      onClick={() => setBreadcrumbMoreOpen((v) => !v)}
                      aria-expanded={breadcrumbMoreOpen}
                      aria-label="Notebook actions"
                      title="Notebook actions"
                      className="h-6 w-6 inline-flex items-center justify-center rounded-md border transition-colors hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                      style={{
                        backgroundColor: breadcrumbMoreOpen
                          ? "var(--bg-surface-subtle)"
                          : "var(--bg-canvas)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-secondary)",
                      }}
                    >
                      <MoreHorizontal className="w-3.5 h-3.5" />
                    </button>

                    {breadcrumbMoreOpen && (
                      <div
                        className="absolute right-0 top-full mt-1.5 w-48 rounded-xl border p-1 z-40"
                        style={{
                          backgroundColor: "var(--bg-elevated)",
                          borderColor: "var(--border-strong)",
                          boxShadow: "var(--shadow-popover)",
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setBreadcrumbMoreOpen(false);
                            setNotebookModal({
                              mode: "create",
                              name: "",
                              icon: "BookOpen",
                              parentId: activeNotebook.id,
                            });
                          }}
                          className="w-full px-2.5 py-1.5 rounded-lg text-xs flex items-center gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer text-left"
                          style={{ color: "var(--text-primary)" }}
                        >
                          <FolderPlus
                            className="w-3.5 h-3.5"
                            style={{ color: "var(--text-muted)" }}
                          />
                          <span>New Sub-notebook</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setBreadcrumbMoreOpen(false);
                            setNotebookModal({
                              mode: "edit",
                              notebook: activeNotebook,
                              name: activeNotebook.name,
                              icon: resolveNotebookIconName(activeNotebook.icon),
                              parentId: activeNotebook.parentId ?? null,
                            });
                          }}
                          className="w-full px-2.5 py-1.5 rounded-lg text-xs flex items-center gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer text-left"
                          style={{ color: "var(--text-primary)" }}
                        >
                          <Pencil
                            className="w-3.5 h-3.5"
                            style={{ color: "var(--text-muted)" }}
                          />
                          <span>Edit Notebook</span>
                        </button>
                        <div
                          className="my-1 border-t"
                          style={{ borderColor: "var(--border-subtle)" }}
                        />
                        <button
                          type="button"
                          onClick={() => {
                            setBreadcrumbMoreOpen(false);
                            handleDeleteNotebook(activeNotebook);
                          }}
                          className="w-full px-2.5 py-1.5 rounded-lg text-xs flex items-center gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer text-left"
                          style={{ color: "var(--danger)" }}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete Notebook</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Streamlined Toolbar: Search + Display/Filter Popover + Grid/Table Switcher (when no breadcrumb row) */}
          <div className="flex items-center gap-2">
            <div
              className="flex items-center gap-1.5 h-8 px-2.5 rounded-lg border flex-1 min-w-[140px]"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <Search
                className="w-3.5 h-3.5 shrink-0"
                style={{ color: "var(--text-muted)" }}
              />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={
                  activeNotebook
                    ? `Search ${activeNotebook.name} & sub-notebooks...`
                    : effectiveScope.kind === "timeline"
                      ? "Search timeline notes & tags..."
                      : effectiveScope.kind === "book_notes"
                        ? "Search book notes, titles, or pages..."
                        : effectiveScope.kind === "list_notes"
                          ? "Search list-linked notes, items, or quotes..."
                          : effectiveScope.kind === "archive"
                            ? "Search archived notes..."
                            : "Search notebooks, sub-notebooks, notes & sub-pages..."
                }
                className="flex-1 min-w-0 bg-transparent text-xs outline-none"
                style={{ color: "var(--text-primary)" }}
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  aria-label="Clear search"
                  className="opacity-70 hover:opacity-100 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {selectedTag !== "all" && (
              <button
                type="button"
                onClick={() => setSelectedTag("all")}
                title="Clear active tag filter"
                className="hidden sm:inline-flex h-8 px-2.5 rounded-lg border text-xs font-medium items-center gap-1 cursor-pointer shrink-0"
                style={{
                  backgroundColor: "var(--accent-soft)",
                  borderColor: "var(--accent)",
                  color: "var(--accent)",
                }}
              >
                <span>#{selectedTag}</span>
                <X className="w-3 h-3" />
              </button>
            )}

            {/* Unified Display & Filters Popover / Mobile Sheet */}
            {(() => {
              const defaultGroup = effectiveScope.kind === "all" ? "date" : "none";
              const activeFilterCount =
                (selectedTag !== "all" ? 1 : 0) +
                (groupBy !== defaultGroup &&
                effectiveScope.kind !== "book_notes" &&
                effectiveScope.kind !== "list_notes"
                  ? 1
                  : 0) +
                (sortBy !== "pinned" ? 1 : 0) +
                (hiddenPropsCount > 0 ? 1 : 0) +
                (selectionMode || selectedNoteIds.size > 0 ? 1 : 0);

              return (
                <div ref={displayPopoverRef} className="relative shrink-0">
                  <button
                    type="button"
                    onClick={() => setDisplayPopoverOpen((v) => !v)}
                    aria-expanded={displayPopoverOpen}
                    aria-label="Display and filters"
                    className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors hover:bg-[var(--bg-surface-subtle)] cursor-pointer whitespace-nowrap"
                    style={{
                      backgroundColor:
                        displayPopoverOpen || activeFilterCount > 0
                          ? "var(--accent-soft)"
                          : "var(--bg-surface)",
                      borderColor:
                        displayPopoverOpen || activeFilterCount > 0
                          ? "var(--accent)"
                          : "var(--border-subtle)",
                      color:
                        displayPopoverOpen || activeFilterCount > 0
                          ? "var(--accent)"
                          : "var(--text-secondary)",
                    }}
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    <span className="sm:hidden">Filter</span>
                    <span className="hidden sm:inline">Display</span>
                    {activeFilterCount > 0 && (
                      <span
                        className="font-mono tabular-nums text-[10px] px-1 rounded"
                        style={{
                          backgroundColor: "var(--accent)",
                          color: "var(--accent-fg)",
                        }}
                      >
                        {activeFilterCount}
                      </span>
                    )}
                  </button>

                  {displayPopoverOpen && (
                    <div
                      className="fixed sm:absolute inset-x-3 sm:inset-x-auto sm:right-0 bottom-3 sm:bottom-auto sm:top-full sm:mt-1.5 sm:w-[312px] max-h-[75dvh] overflow-y-auto rounded-xl border p-3 space-y-3 z-50"
                      style={{
                        backgroundColor: "var(--bg-elevated)",
                        borderColor: "var(--border-strong)",
                        boxShadow: "var(--shadow-popover)",
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className="text-[11px] font-semibold uppercase tracking-[0.06em]"
                          style={{ color: "var(--text-muted)" }}
                        >
                          Display & Filters
                        </span>
                        {activeFilterCount > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedTag("all");
                              setGroupBy(defaultGroup);
                              setSortBy("pinned");
                              setSortDir("desc");
                              resetVisibleProps();
                              clearSelection();
                            }}
                            className="text-[11px] font-medium hover:underline cursor-pointer"
                            style={{ color: "var(--accent)" }}
                          >
                            Reset
                          </button>
                        )}
                      </div>

                      {/* Layout Switcher (Grid | Table) */}
                      <div className="space-y-1">
                        <span
                          className="text-[11px] font-medium"
                          style={{ color: "var(--text-secondary)" }}
                        >
                          Layout
                        </span>
                        <div
                          className="grid grid-cols-2 p-0.5 rounded-lg border"
                          style={{
                            backgroundColor: "var(--bg-canvas)",
                            borderColor: "var(--border-subtle)",
                          }}
                        >
                          <button
                            type="button"
                            onClick={() => setViewMode("grid")}
                            aria-pressed={viewMode === "grid"}
                            className="h-7 rounded-md text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                            style={{
                              backgroundColor:
                                viewMode === "grid"
                                  ? "var(--accent-soft)"
                                  : "transparent",
                              color:
                                viewMode === "grid"
                                  ? "var(--accent)"
                                  : "var(--text-secondary)",
                            }}
                          >
                            <LayoutGrid className="w-3.5 h-3.5" />
                            <span>Grid</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setViewMode("list")}
                            aria-pressed={viewMode === "list"}
                            className="h-7 rounded-md text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                            style={{
                              backgroundColor:
                                viewMode === "list"
                                  ? "var(--accent-soft)"
                                  : "transparent",
                              color:
                                viewMode === "list"
                                  ? "var(--accent)"
                                  : "var(--text-secondary)",
                            }}
                          >
                            <Table2 className="w-3.5 h-3.5" />
                            <span>Table</span>
                          </button>
                        </div>
                      </div>

                      {/* Tag Filter */}
                      <div className="space-y-1">
                        <label
                          htmlFor="notes-filter-tag"
                          className="text-[11px] font-medium block"
                          style={{ color: "var(--text-secondary)" }}
                        >
                          Tag
                        </label>
                        <select
                          id="notes-filter-tag"
                          value={selectedTag}
                          onChange={(e) => setSelectedTag(e.target.value)}
                          className="w-full h-8 px-2.5 rounded-lg border text-xs outline-none cursor-pointer"
                          style={{
                            backgroundColor: "var(--bg-surface)",
                            borderColor: "var(--border-subtle)",
                            color: "var(--text-primary)",
                          }}
                        >
                          <option value="all">All Tags</option>
                          {scopeTags.map((t) => (
                            <option key={t} value={t}>
                              #{t}
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* Group By */}
                      {effectiveScope.kind !== "book_notes" &&
                        effectiveScope.kind !== "list_notes" && (
                          <div className="space-y-1">
                            <label
                              htmlFor="notes-group-by"
                              className="text-[11px] font-medium block"
                              style={{ color: "var(--text-secondary)" }}
                            >
                              Group by
                            </label>
                            <select
                              id="notes-group-by"
                              value={groupBy}
                              onChange={(e) =>
                                setGroupBy(e.target.value as NoteGroupBy)
                              }
                              className="w-full h-8 px-2.5 rounded-lg border text-xs outline-none cursor-pointer"
                              style={{
                                backgroundColor: "var(--bg-surface)",
                                borderColor: "var(--border-subtle)",
                                color: "var(--text-primary)",
                              }}
                            >
                              <option value="none">None</option>
                              <option value="date">Date</option>
                              <option value="notebook">Notebook</option>
                              <option value="tag">Tag</option>
                            </select>
                          </div>
                        )}

                      {/* Sort By + Direction + Drag Order Toggle */}
                      <div className="space-y-1">
                        <label
                          htmlFor="notes-sort-by"
                          className="text-[11px] font-medium block"
                          style={{ color: "var(--text-secondary)" }}
                        >
                          Sort by
                        </label>
                        <div className="flex items-center gap-1.5">
                          <select
                            id="notes-sort-by"
                            value={sortBy}
                            onChange={(e) => {
                              const next = e.target.value as NoteSort;
                              setSortBy(next);
                              if (
                                next === "title" ||
                                next === "context" ||
                                next === "tags"
                              ) {
                                setSortDir("asc");
                              } else if (next !== "custom") {
                                setSortDir("desc");
                              }
                            }}
                            className="flex-1 min-w-0 h-8 px-2.5 rounded-lg border text-xs outline-none cursor-pointer"
                            style={{
                              backgroundColor: "var(--bg-surface)",
                              borderColor: "var(--border-subtle)",
                              color: "var(--text-primary)",
                            }}
                          >
                            <option value="custom">Custom Order</option>
                            <option value="pinned">Pinned First</option>
                            <option value="updated">Updated Date</option>
                            <option value="created">Created Date</option>
                            <option value="title">Page Title</option>
                            <option value="context">Notebook / Context</option>
                            <option value="tags">Tags</option>
                            <option value="words">Word Count</option>
                          </select>
                          {sortBy !== "custom" && sortBy !== "pinned" && (
                            <button
                              type="button"
                              onClick={() =>
                                setSortDir((d) => (d === "asc" ? "desc" : "asc"))
                              }
                              title={
                                sortDir === "asc"
                                  ? "Ascending (click to switch to descending)"
                                  : "Descending (click to switch to ascending)"
                              }
                              aria-label="Toggle sort direction"
                              className="h-8 w-8 inline-flex items-center justify-center rounded-lg border transition-colors hover:bg-[var(--bg-surface-subtle)] cursor-pointer shrink-0"
                              style={{
                                backgroundColor: "var(--accent-soft)",
                                borderColor: "var(--accent)",
                                color: "var(--accent)",
                              }}
                            >
                              {sortDir === "asc" ? (
                                <ArrowUp className="w-3.5 h-3.5" />
                              ) : (
                                <ArrowDown className="w-3.5 h-3.5" />
                              )}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              setSortBy((prev) =>
                                prev === "custom" ? "pinned" : "custom",
                              )
                            }
                            title={
                              isCustomSort
                                ? "Custom order active — drag to rearrange"
                                : "Enable Custom Order (drag & drop)"
                            }
                            aria-label="Toggle custom drag order"
                            aria-pressed={isCustomSort}
                            className="h-8 w-8 inline-flex items-center justify-center rounded-lg border transition-colors cursor-pointer shrink-0"
                            style={{
                              backgroundColor: isCustomSort
                                ? "var(--accent-soft)"
                                : "var(--bg-surface)",
                              borderColor: isCustomSort
                                ? "var(--accent)"
                                : "var(--border-subtle)",
                              color: isCustomSort
                                ? "var(--accent)"
                                : "var(--text-secondary)",
                            }}
                          >
                            <GripVertical className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Properties Hide / Unhide Manager (Unified for Grid & Table) */}
                      <div
                        className="pt-2 border-t space-y-1.5"
                        style={{ borderColor: "var(--border-subtle)" }}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className="text-[11px] font-semibold uppercase tracking-[0.06em]"
                            style={{ color: "var(--text-muted)" }}
                          >
                            Properties
                          </span>
                          {hiddenPropsCount > 0 && (
                            <button
                              type="button"
                              onClick={resetVisibleProps}
                              className="text-[11px] font-medium hover:underline cursor-pointer"
                              style={{ color: "var(--accent)" }}
                            >
                              Show all
                            </button>
                          )}
                        </div>
                        <div className="space-y-0.5">
                          <div
                            className="h-7 px-2 rounded-md flex items-center justify-between gap-2 text-xs opacity-65 select-none"
                            style={{ color: "var(--text-secondary)" }}
                          >
                            <span className="inline-flex items-center gap-2 min-w-0">
                              <FileText className="w-3.5 h-3.5 shrink-0" />
                              <span className="truncate">Page Title</span>
                            </span>
                            <Lock
                              className="w-3 h-3 shrink-0"
                              style={{ color: "var(--text-muted)" }}
                            />
                          </div>
                          {(
                            [
                              {
                                key: "icon",
                                label: "Page icon",
                                icon: StickyNote,
                              },
                              {
                                key: "wrapTitle",
                                label: "Wrap title",
                                icon: WrapText,
                                isToggle: true,
                              },
                              {
                                key: "context",
                                label: "Notebook / Context",
                                icon: FolderOpen,
                              },
                              { key: "tags", label: "Tags", icon: Tag },
                              {
                                key: "words",
                                label: "Word count",
                                icon: FileText,
                              },
                              {
                                key: "updated",
                                label: "Updated date",
                                icon: Clock,
                              },
                              {
                                key: "preview",
                                label: "Card preview",
                                icon: AlignLeft,
                                hint: "Grid",
                              },
                            ] as Array<{
                              key: NoteVisiblePropertyKey;
                              label: string;
                              icon: React.ComponentType<{ className?: string }>;
                              hint?: string;
                              isToggle?: boolean;
                            }>
                          ).map(({ key, label, icon: PropIcon, hint, isToggle }) => {
                            const isShown = visibleProps[key];
                            return (
                              <button
                                key={key}
                                type="button"
                                onClick={() => toggleVisibleProp(key)}
                                aria-pressed={isShown}
                                className="w-full h-7 px-2 rounded-md flex items-center justify-between gap-2 text-xs transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                                style={{
                                  color: isShown
                                    ? "var(--text-primary)"
                                    : "var(--text-muted)",
                                }}
                              >
                                <span className="inline-flex items-center gap-2 min-w-0">
                                  <PropIcon className="w-3.5 h-3.5 shrink-0" />
                                  <span className="truncate">{label}</span>
                                  {hint && (
                                    <span
                                      className="text-[10px] shrink-0"
                                      style={{ color: "var(--text-muted)" }}
                                    >
                                      {hint}
                                    </span>
                                  )}
                                </span>
                                {isToggle ? (
                                  <span
                                    aria-hidden="true"
                                    className="w-7 h-4 rounded-full p-0.5 inline-flex items-center transition-colors shrink-0"
                                    style={{
                                      backgroundColor: isShown
                                        ? "var(--accent)"
                                        : "var(--border-strong)",
                                      justifyContent: isShown
                                        ? "flex-end"
                                        : "flex-start",
                                    }}
                                  >
                                    <span
                                      className="w-3 h-3 rounded-full"
                                      style={{
                                        backgroundColor: isShown
                                          ? "var(--accent-fg)"
                                          : "var(--bg-canvas)",
                                      }}
                                    />
                                  </span>
                                ) : isShown ? (
                                  <Eye
                                    className="w-3.5 h-3.5 shrink-0"
                                    style={{ color: "var(--accent)" }}
                                  />
                                ) : (
                                  <EyeOff
                                    className="w-3.5 h-3.5 shrink-0 opacity-55"
                                    style={{ color: "var(--text-muted)" }}
                                  />
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Quick View Toggles (Collapse All, Multi-select, Mobile Template) */}
                      <div
                        className="pt-2 border-t flex flex-wrap items-center gap-1.5"
                        style={{ borderColor: "var(--border-subtle)" }}
                      >
                        {collapsibleGroupKeys.length > 0 && (
                          <button
                            type="button"
                            onClick={handleToggleCollapseAllGroups}
                            className="h-7 px-2.5 rounded-md border text-[11px] font-medium inline-flex items-center gap-1.5 hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                            style={{
                              backgroundColor: "var(--bg-surface)",
                              borderColor: "var(--border-subtle)",
                              color: "var(--text-secondary)",
                            }}
                          >
                            {areAllGroupsCollapsed ? (
                              <ChevronsUpDown className="w-3 h-3" />
                            ) : (
                              <ChevronsDownUp className="w-3 h-3" />
                            )}
                            <span>
                              {areAllGroupsCollapsed ? "Expand all" : "Collapse all"}
                            </span>
                          </button>
                        )}

                        {effectiveScope.kind !== "archive" && (
                          <button
                            type="button"
                            onClick={() => {
                              if (selectionMode || selectedNoteIds.size > 0) {
                                clearSelection();
                              } else {
                                setSelectionMode(true);
                              }
                            }}
                            aria-pressed={selectionMode || selectedNoteIds.size > 0}
                            className="h-7 px-2.5 rounded-md border text-[11px] font-medium inline-flex items-center gap-1.5 hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                            style={{
                              backgroundColor:
                                selectionMode || selectedNoteIds.size > 0
                                  ? "var(--accent-soft)"
                                  : "var(--bg-surface)",
                              borderColor:
                                selectionMode || selectedNoteIds.size > 0
                                  ? "var(--accent)"
                                  : "var(--border-subtle)",
                              color:
                                selectionMode || selectedNoteIds.size > 0
                                  ? "var(--accent)"
                                  : "var(--text-secondary)",
                            }}
                          >
                            <CheckSquare className="w-3 h-3" />
                            <span>
                              {selectedNoteIds.size > 0
                                ? `${selectedNoteIds.size} Selected`
                                : "Select notes"}
                            </span>
                          </button>
                        )}

                        {effectiveScope.kind !== "archive" && (
                          <button
                            type="button"
                            onClick={() => {
                              setDisplayPopoverOpen(false);
                              setTemplateModalOpen(true);
                            }}
                            className="sm:hidden h-7 px-2.5 rounded-md border text-[11px] font-medium inline-flex items-center gap-1.5 hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                            style={{
                              backgroundColor: "var(--bg-surface)",
                              borderColor: "var(--border-subtle)",
                              color: "var(--text-secondary)",
                            }}
                          >
                            <LayoutTemplate className="w-3 h-3" />
                            <span>Templates</span>
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Segmented Grid | Table Toggle on Toolbar when Breadcrumb Row is Absent */}
            {!activeNotebook && !drilledParentNote && (
              <div
                role="group"
                aria-label="View layout"
                className="hidden md:inline-flex items-center h-8 p-0.5 rounded-lg border shrink-0"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <button
                  type="button"
                  onClick={() => setViewMode("grid")}
                  title="Grid view"
                  aria-label="Grid view"
                  aria-pressed={viewMode === "grid"}
                  className="h-6.5 px-2.5 inline-flex items-center gap-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
                  style={{
                    backgroundColor:
                      viewMode === "grid" ? "var(--accent-soft)" : "transparent",
                    color:
                      viewMode === "grid" ? "var(--accent)" : "var(--text-muted)",
                  }}
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                  <span>Grid</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("list")}
                  title="Table view"
                  aria-label="Table view"
                  aria-pressed={viewMode === "list"}
                  className="h-6.5 px-2.5 inline-flex items-center gap-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
                  style={{
                    backgroundColor:
                      viewMode === "list" ? "var(--accent-soft)" : "transparent",
                    color:
                      viewMode === "list" ? "var(--accent)" : "var(--text-muted)",
                  }}
                >
                  <Table2 className="w-3.5 h-3.5" />
                  <span>Table</span>
                </button>
              </div>
            )}
          </div>
          </div>

          {/* Scrollable Notes Content */}
          <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 lg:px-8 pt-4 pb-20 space-y-4">
          {(() => {
            const renderGridCard = (
              note: Entry,
              _compactBookLocationOnly = false,
              listGroupContext?: { itemId?: string; quote?: string },
              anchorPrefix = "grid",
            ) => {
              const iconAnchorKey = `${anchorPrefix}:${note.id}${listGroupContext?.itemId ? `:${listGroupContext.itemId}` : ""}`;
              const cachedHtml = getEffectiveEntryContent(note);
              const words =
                typeof note.wordCount === "number"
                  ? note.wordCount
                  : countWordsFromHtml(cachedHtml);
              const updatedDay = formatCompactDayHeading(
                toLocalDateKey(note.updatedAt || note.createdAt),
              );
              const noteNotebook = note.notebookId
                ? notebookMap.get(note.notebookId)
                : null;
              const parentNote = note.parentId ? noteById.get(note.parentId) : null;
              const subCount = directChildCounts.get(note.id) || 0;
              const isBeingDragged = draggingNoteId === note.id;
              const isDropTarget = noteDropTarget?.noteId === note.id;
              const singleCol = isSingleColumnGrid();
              const link = note.bookLink ?? null;
              const liveLinkedBook =
                link?.bookId ? bookById.get(link.bookId) ?? null : null;
              const itemLinks = note.listItemLinks || [];
              const totalLinksCount = (link ? 1 : 0) + itemLinks.length;
              const linkSummaryTooltip =
                totalLinksCount > 0
                  ? [
                      ...(link
                        ? [
                            liveLinkedBook
                              ? `${liveLinkedBook.title} · ${link.locationLabel}`
                              : `${link.bookTitle} · ${link.locationLabel}`,
                          ]
                        : []),
                      ...itemLinks.map((itemLink) => {
                        const liveItem = itemLink.listItemId
                          ? listItemById.get(itemLink.listItemId) ?? null
                          : null;
                        return (
                          liveItem?.title ||
                          itemLink.itemTitle ||
                          "Untitled Item"
                        );
                      }),
                    ].join("\n")
                  : undefined;

              const isSelected = selectedNoteIds.has(note.id);
              const showCheckbox = selectionMode || isSelected;

              const footerItems: React.ReactNode[] = [];
              if (visibleProps.updated) {
                footerItems.push(<span key="updated">{updatedDay}</span>);
              }
              if (visibleProps.words) {
                footerItems.push(<span key="words">{words}w</span>);
              }
              if (
                visibleProps.context &&
                effectiveScope.kind === "all" &&
                noteNotebook
              ) {
                footerItems.push(<span key="ctx">{noteNotebook.name}</span>);
              }
              if (visibleProps.tags && note.tags.length > 0) {
                footerItems.push(
                  <span key="tags">
                    {note.tags.map((t) => `#${t}`).join(" ")}
                  </span>,
                );
              }
              const hasQuote = Boolean(listGroupContext?.quote);
              const hasBodySection =
                visibleProps.preview || hasQuote || footerItems.length > 0;
              const hasRightHeaderBadges =
                (subCount > 0 && !note.archived) ||
                totalLinksCount > 0 ||
                note.archived;

              return (
                <article
                  key={note.id}
                  data-no-preview-promote="true"
                  ref={(el) => {
                    if (el) noteElRefs.current.set(note.id, el);
                    else noteElRefs.current.delete(note.id);
                  }}
                  draggable={!note.archived}
                  onDragStart={(e) => {
                    if (note.archived) return;
                    e.dataTransfer.setData("application/x-kanso-note-id", note.id);
                    e.dataTransfer.effectAllowed = "move";
                    activeDragNoteIdRef.current = note.id;
                    setDraggingNoteId(note.id);
                  }}
                  onDragEnd={clearAllDragStates}
                  onDragOver={(e) => {
                    if (note.archived) return;
                    if (
                      !e.dataTransfer.types.includes("application/x-kanso-note-id")
                    ) {
                      return;
                    }
                    if (activeDragNoteIdRef.current === note.id) return;
                    e.preventDefault();
                    e.dataTransfer.dropEffect = "move";
                    const rect = e.currentTarget.getBoundingClientRect();
                    const position: "before" | "after" = singleCol
                      ? e.clientY < rect.top + rect.height / 2
                        ? "before"
                        : "after"
                      : e.clientX < rect.left + rect.width / 2
                        ? "before"
                        : "after";
                    setNoteDropTarget((prev) =>
                      prev?.noteId === note.id && prev.position === position
                        ? prev
                        : { noteId: note.id, position },
                    );
                  }}
                  onDragLeave={(e) => {
                    if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                      setNoteDropTarget((prev) =>
                        prev?.noteId === note.id ? null : prev,
                      );
                    }
                  }}
                  onDrop={(e) => {
                    if (note.archived) return;
                    if (
                      !e.dataTransfer.types.includes("application/x-kanso-note-id")
                    ) {
                      return;
                    }
                    const draggedId =
                      e.dataTransfer.getData("application/x-kanso-note-id") ||
                      activeDragNoteIdRef.current;
                    const rect = e.currentTarget.getBoundingClientRect();
                    const position: "before" | "after" = singleCol
                      ? e.clientY < rect.top + rect.height / 2
                        ? "before"
                        : "after"
                      : e.clientX < rect.left + rect.width / 2
                        ? "before"
                        : "after";
                    clearAllDragStates();
                    if (!draggedId || draggedId === note.id) return;
                    e.preventDefault();
                    handleReorderNotes(draggedId, note.id, position);
                  }}
                  onClick={(e) => {
                    if (draggingNoteId) return;
                    if (e.shiftKey || selectionMode) {
                      e.preventDefault();
                      toggleNoteSelection(note.id);
                      return;
                    }
                    handleOpenNoteById(note.id, {
                      newTab: e.ctrlKey || e.metaKey,
                    });
                  }}
                  onDoubleClick={(e) => {
                    if (draggingNoteId || e.shiftKey || selectionMode) return;
                    e.stopPropagation();
                    handleOpenNoteById(note.id, { preview: false });
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    setFocusedNoteId(note.id);
                    onOpenContextMenu({ kind: "entry", entry: note }, e);
                  }}
                  className={`group relative rounded-xl border flex flex-col cursor-pointer transition-all duration-150 hover:border-[var(--border-strong)] ${
                    visibleProps.preview ? "min-h-[164px]" : ""
                  } ${
                    !note.archived ? "cursor-grab active:cursor-grabbing" : ""
                  } ${isBeingDragged ? "opacity-45 scale-[0.98]" : ""} ${
                    isSelected
                      ? "ring-1 ring-[var(--accent)]/70 ring-offset-1 ring-offset-[var(--bg-canvas)]"
                      : ""
                  }`}
                  style={{
                    backgroundColor: isSelected
                      ? "var(--accent-soft)"
                      : "var(--bg-surface)",
                    borderColor: isSelected
                      ? "var(--accent)"
                      : "var(--border-subtle)",
                  }}
                >
                  {isDropTarget && (
                    <div
                      aria-hidden="true"
                      className={
                        singleCol
                          ? `pointer-events-none absolute inset-x-2 h-[3px] rounded-full bg-[var(--accent)] z-20 ${
                              noteDropTarget.position === "before"
                                ? "-top-1.5"
                                : "-bottom-1.5"
                            }`
                          : `pointer-events-none absolute top-1 bottom-1 w-[3px] rounded-full bg-[var(--accent)] z-20 ${
                              noteDropTarget.position === "before"
                                ? "-left-1.5"
                                : "-right-1.5"
                            }`
                      }
                    />
                  )}

                  {/* Top Card Header Bar: Page Icon + Note Title + Badges/Archive Actions */}
                  <div
                    className={`${
                      hasBodySection
                        ? "rounded-t-[11px] border-b"
                        : "rounded-[11px]"
                    } px-3 py-2 flex items-start justify-between gap-2 shrink-0`}
                    style={{
                      backgroundColor: "var(--bg-surface-subtle)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    <div className="flex items-start gap-1.5 min-w-0 flex-1">
                      {showCheckbox && !note.archived && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleNoteSelection(note.id);
                          }}
                          aria-label={isSelected ? "Deselect note" : "Select note"}
                          className="w-5 h-5 mt-0.5 rounded border flex items-center justify-center mr-0.5 shrink-0 cursor-pointer"
                          style={{
                            backgroundColor: isSelected
                              ? "var(--accent)"
                              : "var(--bg-surface)",
                            borderColor: isSelected
                              ? "var(--accent)"
                              : "var(--border-strong)",
                            color: "var(--accent-fg)",
                          }}
                        >
                          {isSelected && <Check className="w-3 h-3" />}
                        </button>
                      )}

                      {visibleProps.icon && (
                        <div
                          className="relative shrink-0"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setIconPickerTarget((prev) =>
                                prev?.noteId === note.id &&
                                prev.anchorKey === iconAnchorKey
                                  ? null
                                  : { noteId: note.id, anchorKey: iconAnchorKey },
                              );
                            }}
                            title={
                              isBulkIconTarget(note.id)
                                ? `Change icon for ${selectedNoteIds.size} selected notes`
                                : note.icon
                                  ? "Change page icon"
                                  : "Add page icon"
                            }
                            aria-label={
                              note.icon ? "Change page icon" : "Add page icon"
                            }
                            aria-expanded={
                              iconPickerTarget?.noteId === note.id &&
                              iconPickerTarget.anchorKey === iconAnchorKey
                            }
                            className={`w-6 h-6 -ml-1 rounded-md flex items-center justify-center transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer ${
                              iconPickerTarget?.noteId === note.id &&
                              iconPickerTarget.anchorKey === iconAnchorKey
                                ? "bg-[var(--bg-surface-hover)]"
                                : ""
                            }`}
                            style={{
                              color: note.icon
                                ? "var(--accent)"
                                : "var(--text-muted)",
                            }}
                          >
                            <NotePageIcon icon={note.icon} className="w-3.5 h-3.5" />
                          </button>

                          <IconPickerPopover
                            open={
                              iconPickerTarget?.noteId === note.id &&
                              iconPickerTarget.anchorKey === iconAnchorKey
                            }
                            onClose={() => setIconPickerTarget(null)}
                            value={note.icon}
                            onChange={(nextIcon) =>
                              handleApplyNoteIcon(note.id, nextIcon)
                            }
                            onClear={() => handleApplyNoteIcon(note.id, "")}
                            allowClear
                            clearLabel="Default"
                            title={
                              isBulkIconTarget(note.id)
                                ? `Page Icon (${selectedNoteIds.size} selected)`
                                : "Page Icon"
                            }
                            align="left"
                          />
                        </div>
                      )}

                      <div className="min-w-0 flex-1 pt-[2px]">
                        {visibleProps.wrapTitle ? (
                          <h2
                            className="text-sm font-medium leading-snug break-words"
                            style={{ color: "var(--text-primary)" }}
                          >
                            {note.title || "Untitled Note"}
                          </h2>
                        ) : (
                          <TruncatedNoteTitle
                            as="h2"
                            title={note.title || "Untitled Note"}
                            className="text-sm font-medium leading-snug min-w-0"
                            style={{ color: "var(--text-primary)" }}
                          />
                        )}
                        {hasActiveSearchOrTag && parentNote && (
                          <div
                            className="text-[11px] truncate mt-0.5"
                            style={{ color: "var(--text-muted)" }}
                          >
                            in {parentNote.title || "Untitled Note"}
                          </div>
                        )}
                      </div>
                    </div>

                    {hasRightHeaderBadges && (
                      <div className="flex items-center gap-0.5 shrink-0 -mr-1">
                        {subCount > 0 && !note.archived && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSearch("");
                              setSelectedTag("all");
                              setDrilledParentId(note.id);
                            }}
                            className="h-6 px-1 inline-flex items-center gap-1 rounded-md text-[11px] font-mono tabular-nums transition-colors hover:bg-[var(--bg-surface-hover)] hover:text-[var(--accent)] cursor-pointer shrink-0"
                            style={{ color: "var(--text-muted)" }}
                            title={`${subCount} ${subCount === 1 ? "sub-page" : "sub-pages"} (click to open)`}
                            aria-label={`Open ${subCount} ${subCount === 1 ? "sub-page" : "sub-pages"}`}
                          >
                            <span>{subCount}</span>
                            <GitBranch className="w-3 h-3" />
                          </button>
                        )}
                        {totalLinksCount > 0 && (
                          <span
                            className="inline-flex items-center gap-1 px-1 h-6 text-[11px] font-mono tabular-nums shrink-0"
                            style={{ color: "var(--text-muted)" }}
                            title={linkSummaryTooltip}
                            aria-label={`${totalLinksCount} ${totalLinksCount === 1 ? "link" : "links"}`}
                          >
                            <span>{totalLinksCount}</span>
                            <Link2 className="w-3 h-3" />
                          </span>
                        )}
                        {note.archived && (
                          <>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                archiveNotePage(note.id, false, "promote");
                                pushToast("Note restored", "success");
                              }}
                              title="Restore note"
                              aria-label="Restore note"
                              className="h-6 px-1.5 flex items-center gap-1 rounded-md text-[11px] font-medium hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                              style={{ color: "var(--accent)" }}
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>Restore</span>
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                deleteNotePage(note.id, "promote");
                                pushToast("Note permanently deleted");
                              }}
                              title="Delete permanently"
                              aria-label="Delete permanently"
                              className="h-6 w-6 flex items-center justify-center rounded-md hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                              style={{ color: "var(--danger)" }}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    )}
                  </div>

                  {hasBodySection && (
                    <div
                      className={`${
                        visibleProps.preview
                          ? "p-3 pt-2.5 flex-1 flex flex-col justify-between gap-2.5"
                          : "px-3 py-2 flex flex-col gap-1.5"
                      } min-w-0`}
                    >
                      {visibleProps.preview && (
                        <div className="min-w-0">
                          {cachedHtml ? (
                            <RichContent
                              html={cachedHtml}
                              className="line-clamp-6 text-xs"
                            />
                          ) : note.contentPreview ? (
                            <p
                              className="line-clamp-6 text-xs leading-relaxed"
                              style={{ color: "var(--text-secondary)" }}
                            >
                              {note.contentPreview}
                            </p>
                          ) : (
                            <p
                              className="text-xs italic"
                              style={{ color: "var(--text-muted)" }}
                            >
                              Empty note...
                            </p>
                          )}
                        </div>
                      )}

                      {(hasQuote || footerItems.length > 0) && (
                        <div className="space-y-1.5 min-w-0">
                          {hasQuote && (
                            <blockquote
                              className="border-l-2 pl-2 text-[11px] italic line-clamp-2"
                              style={{
                                borderColor: "var(--accent)",
                                color: "var(--text-secondary)",
                              }}
                            >
                              “{listGroupContext?.quote}”
                            </blockquote>
                          )}

                          {footerItems.length > 0 && (
                            <div
                              className={`${
                                visibleProps.preview ? "pt-2 border-t " : ""
                              }text-[11px] font-mono tabular-nums truncate`}
                              style={{
                                borderColor: "var(--border-subtle)",
                                color: "var(--text-muted)",
                              }}
                            >
                              {footerItems.map((item, idx) => (
                                <React.Fragment key={idx}>
                                  {idx > 0 && <span> · </span>}
                                  {item}
                                </React.Fragment>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </article>
              );
            };

            const renderTableHeader = (
              secondColLabel = "Notebook",
              tableKey = "main",
            ) => {
              const renderSortableCol = (
                colKey: TableColumnKey,
                label: string,
                wrapperClass: string,
                align: "left" | "right" = "left",
              ) => {
                const isSorted = sortBy === colKey;
                const isMenuOpen =
                  openColumnMenu?.tableKey === tableKey &&
                  openColumnMenu.col === colKey;
                const hideable = colKey !== "title";

                return (
                  <div
                    data-notes-table-menu
                    className={`relative ${wrapperClass}`}
                  >
                    <div
                      className={`inline-flex items-center gap-1 max-w-full ${
                        align === "right" ? "justify-end w-full" : ""
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setOpenTablePropsMenuKey(null);
                          setOpenColumnMenu((prev) =>
                            prev?.tableKey === tableKey && prev.col === colKey
                              ? null
                              : { tableKey, col: colKey },
                          );
                        }}
                        aria-expanded={isMenuOpen}
                        title={`Sort or manage ${label} column`}
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 -mx-1.5 rounded hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer truncate"
                        style={{
                          color:
                            isSorted || isMenuOpen
                              ? "var(--text-primary)"
                              : "var(--text-muted)",
                        }}
                      >
                        <span className="truncate">{label}</span>
                      </button>
                      {isSorted && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleCycleColumnSort(colKey);
                          }}
                          title="Click to cycle sort (Asc → Desc → Pinned)"
                          aria-label={`Cycle sort for ${label}`}
                          className="h-4 w-4 inline-flex items-center justify-center rounded hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
                          style={{ color: "var(--accent)" }}
                        >
                          {sortDir === "asc" ? (
                            <ArrowUp className="w-3 h-3" />
                          ) : (
                            <ArrowDown className="w-3 h-3" />
                          )}
                        </button>
                      )}
                    </div>

                    {isMenuOpen && (
                      <div
                        className={`absolute top-full mt-1.5 w-48 rounded-xl border p-1 z-40 ${
                          align === "right" ? "right-0" : "left-0"
                        }`}
                        style={{
                          backgroundColor: "var(--bg-elevated)",
                          borderColor: "var(--border-strong)",
                          boxShadow: "var(--shadow-popover)",
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            handleSetColumnSort(colKey, "asc");
                            setOpenColumnMenu(null);
                          }}
                          className="w-full px-2.5 py-1.5 rounded-lg text-xs flex items-center justify-between gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer text-left"
                          style={{
                            color:
                              isSorted && sortDir === "asc"
                                ? "var(--accent)"
                                : "var(--text-primary)",
                          }}
                        >
                          <span className="inline-flex items-center gap-2">
                            <ArrowUp className="w-3.5 h-3.5" />
                            <span>Sort ascending</span>
                          </span>
                          {isSorted && sortDir === "asc" && (
                            <Check className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            handleSetColumnSort(colKey, "desc");
                            setOpenColumnMenu(null);
                          }}
                          className="w-full px-2.5 py-1.5 rounded-lg text-xs flex items-center justify-between gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer text-left"
                          style={{
                            color:
                              isSorted && sortDir === "desc"
                                ? "var(--accent)"
                                : "var(--text-primary)",
                          }}
                        >
                          <span className="inline-flex items-center gap-2">
                            <ArrowDown className="w-3.5 h-3.5" />
                            <span>Sort descending</span>
                          </span>
                          {isSorted && sortDir === "desc" && (
                            <Check className="w-3.5 h-3.5" />
                          )}
                        </button>
                        {isSorted && (
                          <button
                            type="button"
                            onClick={() => {
                              setSortBy("pinned");
                              setSortDir("desc");
                              setOpenColumnMenu(null);
                            }}
                            className="w-full px-2.5 py-1.5 rounded-lg text-xs flex items-center gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer text-left"
                            style={{ color: "var(--text-secondary)" }}
                          >
                            <Pin className="w-3.5 h-3.5" />
                            <span>Reset to Pinned First</span>
                          </button>
                        )}
                        {hideable && (
                          <>
                            <div
                              className="my-1 border-t"
                              style={{ borderColor: "var(--border-subtle)" }}
                            />
                            <button
                              type="button"
                              onClick={() => {
                                toggleVisibleProp(
                                  colKey as NoteVisiblePropertyKey,
                                );
                                setOpenColumnMenu(null);
                              }}
                              className="w-full px-2.5 py-1.5 rounded-lg text-xs flex items-center gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer text-left"
                              style={{ color: "var(--text-secondary)" }}
                            >
                              <EyeOff className="w-3.5 h-3.5" />
                              <span>Hide column</span>
                            </button>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                );
              };

              const isPropsMenuOpen = openTablePropsMenuKey === tableKey;

              return (
                <div
                  className="h-8 px-3 rounded-t-[11px] border-b flex items-center gap-3 text-[11px] font-medium select-none"
                  style={{
                    backgroundColor: "var(--bg-surface-subtle)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-muted)",
                  }}
                >
                  {renderSortableCol("title", "Page", "flex-1 min-w-0", "left")}
                  {visibleProps.context &&
                    renderSortableCol(
                      "context",
                      secondColLabel,
                      "hidden md:flex items-center w-[184px] shrink-0",
                      "left",
                    )}
                  {visibleProps.tags &&
                    renderSortableCol(
                      "tags",
                      "Tags",
                      "hidden lg:flex items-center w-[150px] shrink-0",
                      "left",
                    )}
                  {visibleProps.words &&
                    renderSortableCol(
                      "words",
                      "Words",
                      "hidden xl:flex items-center justify-end w-[72px] shrink-0",
                      "right",
                    )}
                  {visibleProps.updated &&
                    renderSortableCol(
                      "updated",
                      "Updated",
                      "flex items-center justify-end w-[92px] shrink-0",
                      "right",
                    )}
                  <div
                    data-notes-table-menu
                    className="relative w-[56px] shrink-0 flex items-center justify-end"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setOpenColumnMenu(null);
                        setOpenTablePropsMenuKey((prev) =>
                          prev === tableKey ? null : tableKey,
                        );
                      }}
                      aria-expanded={isPropsMenuOpen}
                      aria-label="Manage properties"
                      title="Show or hide properties"
                      className="h-6 w-6 inline-flex items-center justify-center rounded-md hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer"
                      style={{
                        color:
                          isPropsMenuOpen || hiddenPropsCount > 0
                            ? "var(--accent)"
                            : "var(--text-muted)",
                        backgroundColor: isPropsMenuOpen
                          ? "var(--accent-soft)"
                          : "transparent",
                      }}
                    >
                      <Columns3 className="w-3.5 h-3.5" />
                    </button>

                    {isPropsMenuOpen && (
                      <div
                        className="absolute right-0 top-full mt-1.5 w-60 rounded-xl border p-2.5 space-y-1.5 z-40"
                        style={{
                          backgroundColor: "var(--bg-elevated)",
                          borderColor: "var(--border-strong)",
                          boxShadow: "var(--shadow-popover)",
                        }}
                      >
                        <div className="flex items-center justify-between gap-2 px-1">
                          <span
                            className="text-[11px] font-semibold uppercase tracking-[0.06em]"
                            style={{ color: "var(--text-muted)" }}
                          >
                            Properties
                          </span>
                          {hiddenPropsCount > 0 && (
                            <button
                              type="button"
                              onClick={resetVisibleProps}
                              className="text-[11px] font-medium hover:underline cursor-pointer"
                              style={{ color: "var(--accent)" }}
                            >
                              Show all
                            </button>
                          )}
                        </div>
                        <div className="space-y-0.5">
                          <div
                            className="h-7 px-2 rounded-md flex items-center justify-between gap-2 text-xs opacity-65 select-none"
                            style={{ color: "var(--text-secondary)" }}
                          >
                            <span className="inline-flex items-center gap-2 min-w-0">
                              <FileText className="w-3.5 h-3.5 shrink-0" />
                              <span className="truncate">Page Title</span>
                            </span>
                            <Lock
                              className="w-3 h-3 shrink-0"
                              style={{ color: "var(--text-muted)" }}
                            />
                          </div>
                          {(
                            [
                              {
                                key: "icon",
                                label: "Page icon",
                                icon: StickyNote,
                              },
                              {
                                key: "wrapTitle",
                                label: "Wrap title",
                                icon: WrapText,
                                isToggle: true,
                              },
                              {
                                key: "context",
                                label: secondColLabel,
                                icon: FolderOpen,
                              },
                              { key: "tags", label: "Tags", icon: Tag },
                              {
                                key: "words",
                                label: "Word count",
                                icon: FileText,
                              },
                              {
                                key: "updated",
                                label: "Updated date",
                                icon: Clock,
                              },
                              {
                                key: "preview",
                                label: "Card preview",
                                icon: AlignLeft,
                                hint: "Grid",
                              },
                            ] as Array<{
                              key: NoteVisiblePropertyKey;
                              label: string;
                              icon: React.ComponentType<{ className?: string }>;
                              hint?: string;
                              isToggle?: boolean;
                            }>
                          ).map(({ key, label, icon: PropIcon, hint, isToggle }) => {
                            const isShown = visibleProps[key];
                            return (
                              <button
                                key={key}
                                type="button"
                                onClick={() => toggleVisibleProp(key)}
                                aria-pressed={isShown}
                                className="w-full h-7 px-2 rounded-md flex items-center justify-between gap-2 text-xs transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                                style={{
                                  color: isShown
                                    ? "var(--text-primary)"
                                    : "var(--text-muted)",
                                }}
                              >
                                <span className="inline-flex items-center gap-2 min-w-0">
                                  <PropIcon className="w-3.5 h-3.5 shrink-0" />
                                  <span className="truncate">{label}</span>
                                  {hint && (
                                    <span
                                      className="text-[10px] shrink-0"
                                      style={{ color: "var(--text-muted)" }}
                                    >
                                      {hint}
                                    </span>
                                  )}
                                </span>
                                {isToggle ? (
                                  <span
                                    aria-hidden="true"
                                    className="w-7 h-4 rounded-full p-0.5 inline-flex items-center transition-colors shrink-0"
                                    style={{
                                      backgroundColor: isShown
                                        ? "var(--accent)"
                                        : "var(--border-strong)",
                                      justifyContent: isShown
                                        ? "flex-end"
                                        : "flex-start",
                                    }}
                                  >
                                    <span
                                      className="w-3 h-3 rounded-full"
                                      style={{
                                        backgroundColor: isShown
                                          ? "var(--accent-fg)"
                                          : "var(--bg-canvas)",
                                      }}
                                    />
                                  </span>
                                ) : isShown ? (
                                  <Eye
                                    className="w-3.5 h-3.5 shrink-0"
                                    style={{ color: "var(--accent)" }}
                                  />
                                ) : (
                                  <EyeOff
                                    className="w-3.5 h-3.5 shrink-0 opacity-55"
                                    style={{ color: "var(--text-muted)" }}
                                  />
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            };

            type TableSecondColMode =
              | "notebook"
              | "book_location"
              | "book_title_page"
              | "list_item_list";

            const renderListRow = (
              note: Entry,
              secondCol: boolean | TableSecondColMode = false,
              listGroupContext?: { itemId?: string; quote?: string },
              anchorPrefix = "table",
            ) => {
              const iconAnchorKey = `${anchorPrefix}:${note.id}${listGroupContext?.itemId ? `:${listGroupContext.itemId}` : ""}`;
              const secondColMode: TableSecondColMode =
                typeof secondCol === "string"
                  ? secondCol
                  : secondCol
                    ? "book_location"
                    : "notebook";
              const cachedHtml = getEffectiveEntryContent(note);
              const words =
                typeof note.wordCount === "number"
                  ? note.wordCount
                  : countWordsFromHtml(cachedHtml);
              const updatedDay = formatCompactDayHeading(
                toLocalDateKey(note.updatedAt || note.createdAt),
              );
              const noteNotebook = note.notebookId
                ? notebookMap.get(note.notebookId)
                : null;
              const parentNote = note.parentId
                ? noteById.get(note.parentId)
                : null;
              const subCount = directChildCounts.get(note.id) || 0;
              const isBeingDragged = draggingNoteId === note.id;
              const isDropTarget = noteDropTarget?.noteId === note.id;
              const isSelected = selectedNoteIds.has(note.id);
              const showCheckbox = selectionMode || isSelected;
              const isKeyboardFocused =
                viewMode === "list" &&
                focusedRowIndex >= 0 &&
                orderedListNoteIds[focusedRowIndex] === note.id;

              return (
                <div
                  key={note.id}
                  data-no-preview-promote="true"
                  ref={(el) => {
                    if (el) noteElRefs.current.set(note.id, el);
                    else noteElRefs.current.delete(note.id);
                  }}
                  draggable={!note.archived}
                  onDragStart={(e) => {
                    if (note.archived) return;
                    e.dataTransfer.setData("application/x-kanso-note-id", note.id);
                    e.dataTransfer.effectAllowed = "move";
                    activeDragNoteIdRef.current = note.id;
                    setDraggingNoteId(note.id);
                  }}
                  onDragEnd={clearAllDragStates}
                  onDragOver={(e) => {
                    if (note.archived) return;
                    if (
                      !e.dataTransfer.types.includes("application/x-kanso-note-id")
                    ) {
                      return;
                    }
                    if (activeDragNoteIdRef.current === note.id) return;
                    e.preventDefault();
                    e.dataTransfer.dropEffect = "move";
                    const rect = e.currentTarget.getBoundingClientRect();
                    const position: "before" | "after" =
                      e.clientY < rect.top + rect.height / 2 ? "before" : "after";
                    setNoteDropTarget((prev) =>
                      prev?.noteId === note.id && prev.position === position
                        ? prev
                        : { noteId: note.id, position },
                    );
                  }}
                  onDragLeave={(e) => {
                    if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                      setNoteDropTarget((prev) =>
                        prev?.noteId === note.id ? null : prev,
                      );
                    }
                  }}
                  onDrop={(e) => {
                    if (note.archived) return;
                    if (
                      !e.dataTransfer.types.includes("application/x-kanso-note-id")
                    ) {
                      return;
                    }
                    const draggedId =
                      e.dataTransfer.getData("application/x-kanso-note-id") ||
                      activeDragNoteIdRef.current;
                    const rect = e.currentTarget.getBoundingClientRect();
                    const position: "before" | "after" =
                      e.clientY < rect.top + rect.height / 2 ? "before" : "after";
                    clearAllDragStates();
                    if (!draggedId || draggedId === note.id) return;
                    e.preventDefault();
                    handleReorderNotes(draggedId, note.id, position);
                  }}
                  onClick={(e) => {
                    if (draggingNoteId) return;
                    if (e.shiftKey || selectionMode) {
                      e.preventDefault();
                      toggleNoteSelection(note.id);
                      return;
                    }
                    handleOpenNoteById(note.id, {
                      newTab: e.ctrlKey || e.metaKey,
                    });
                  }}
                  onDoubleClick={(e) => {
                    if (draggingNoteId || e.shiftKey || selectionMode) return;
                    e.stopPropagation();
                    handleOpenNoteById(note.id, { preview: false });
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    setFocusedNoteId(note.id);
                    onOpenContextMenu({ kind: "entry", entry: note }, e);
                  }}
                  style={{
                    backgroundColor:
                      isSelected || isKeyboardFocused
                        ? "var(--accent-soft)"
                        : undefined,
                    ...(isDropTarget
                      ? {
                          boxShadow:
                            noteDropTarget.position === "before"
                              ? "inset 0 2px 0 var(--accent)"
                              : "inset 0 -2px 0 var(--accent)",
                        }
                      : undefined),
                  }}
                  className={`group min-h-[38px] px-3 py-1.5 flex ${
                    visibleProps.wrapTitle ? "items-start" : "items-center"
                  } gap-3 cursor-pointer transition-colors hover:bg-[var(--bg-surface-subtle)] ${
                    !note.archived ? "cursor-grab active:cursor-grabbing" : ""
                  } ${isBeingDragged ? "opacity-45 bg-[var(--accent-soft)]" : ""} ${
                    isKeyboardFocused
                      ? "ring-1 ring-inset ring-[var(--accent)]/60"
                      : ""
                  }`}
                >
                  {/* Column 1: Page Title + Context + Sub-pages */}
                  <div
                    className={`flex ${
                      visibleProps.wrapTitle ? "items-start" : "items-center"
                    } gap-2 min-w-0 flex-1`}
                  >
                    {showCheckbox && !note.archived && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleNoteSelection(note.id);
                        }}
                        aria-label={isSelected ? "Deselect note" : "Select note"}
                        className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 cursor-pointer ${
                          visibleProps.wrapTitle ? "mt-1" : ""
                        }`}
                        style={{
                          backgroundColor: isSelected
                            ? "var(--accent)"
                            : "var(--bg-surface)",
                          borderColor: isSelected
                            ? "var(--accent)"
                            : "var(--border-strong)",
                          color: "var(--accent-fg)",
                        }}
                      >
                        {isSelected && <Check className="w-2.5 h-2.5" />}
                      </button>
                    )}

                    {!note.archived && (
                      <div
                        role="button"
                        tabIndex={0}
                        aria-label={`Reorder ${note.title || "Untitled Note"}`}
                        onClick={(e) => e.stopPropagation()}
                        onPointerDown={(e) => {
                          if (e.pointerType === "mouse") return;
                          e.stopPropagation();
                          e.currentTarget.setPointerCapture(e.pointerId);
                          activeDragNoteIdRef.current = note.id;
                          setDraggingNoteId(note.id);
                          setNoteDropTarget(null);
                          setNoteFileDropTargetId(null);
                        }}
                        onPointerMove={(e) => {
                          if (
                            e.pointerType === "mouse" ||
                            draggingNoteId !== note.id
                          ) {
                            return;
                          }
                          const resolved = resolveTouchDrop(
                            e.clientX,
                            e.clientY,
                            note.id,
                          );
                          setNoteDropTarget(resolved.noteTarget);
                          setNoteFileDropTargetId(resolved.notebookTargetId);
                        }}
                        onPointerUp={(e) => {
                          if (e.pointerType === "mouse") return;
                          e.stopPropagation();
                          if (draggingNoteId === note.id) {
                            const resolved = resolveTouchDrop(
                              e.clientX,
                              e.clientY,
                              note.id,
                            );
                            const nbTarget =
                              resolved.notebookTargetId ?? noteFileDropTargetId;
                            const rowTarget = resolved.noteTarget ?? noteDropTarget;
                            clearAllDragStates();
                            if (nbTarget) {
                              handleMoveNoteToNotebook(
                                note.id,
                                nbTarget === "__unfiled__" ? null : nbTarget,
                                { clearParent: true },
                              );
                            } else if (rowTarget && rowTarget.noteId !== note.id) {
                              handleReorderNotes(
                                note.id,
                                rowTarget.noteId,
                                rowTarget.position,
                              );
                            }
                          } else {
                            clearAllDragStates();
                          }
                        }}
                        onPointerCancel={clearAllDragStates}
                        className="touch-none select-none w-5 h-6 -ml-1 flex items-center justify-center rounded text-[var(--text-muted)] cursor-grab active:cursor-grabbing shrink-0"
                      >
                        <GripVertical className="w-3.5 h-3.5" />
                      </div>
                    )}

                    {visibleProps.icon && (
                      <div
                        className="relative shrink-0"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setIconPickerTarget((prev) =>
                              prev?.noteId === note.id &&
                              prev.anchorKey === iconAnchorKey
                                ? null
                                : { noteId: note.id, anchorKey: iconAnchorKey },
                            );
                          }}
                          title={
                            isBulkIconTarget(note.id)
                              ? `Change icon for ${selectedNoteIds.size} selected notes`
                              : note.icon
                                ? "Change page icon"
                                : "Add page icon"
                          }
                          aria-label={
                            note.icon ? "Change page icon" : "Add page icon"
                          }
                          aria-expanded={
                            iconPickerTarget?.noteId === note.id &&
                            iconPickerTarget.anchorKey === iconAnchorKey
                          }
                          className={`w-6 h-6 -ml-1 rounded-md flex items-center justify-center transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer ${
                            iconPickerTarget?.noteId === note.id &&
                            iconPickerTarget.anchorKey === iconAnchorKey
                              ? "bg-[var(--bg-surface-hover)]"
                              : ""
                          }`}
                          style={{
                            color: note.icon
                              ? "var(--accent)"
                              : "var(--text-muted)",
                          }}
                        >
                          <NotePageIcon icon={note.icon} className="w-3.5 h-3.5" />
                        </button>

                        <IconPickerPopover
                          open={
                            iconPickerTarget?.noteId === note.id &&
                            iconPickerTarget.anchorKey === iconAnchorKey
                          }
                          onClose={() => setIconPickerTarget(null)}
                          value={note.icon}
                          onChange={(nextIcon) =>
                            handleApplyNoteIcon(note.id, nextIcon)
                          }
                          onClear={() => handleApplyNoteIcon(note.id, "")}
                          allowClear
                          clearLabel="Default"
                          title={
                            isBulkIconTarget(note.id)
                              ? `Page Icon (${selectedNoteIds.size} selected)`
                              : "Page Icon"
                          }
                          align="left"
                        />
                      </div>
                    )}

                    <div
                      className={`flex ${
                        visibleProps.wrapTitle
                          ? "flex-wrap gap-x-2 gap-y-0.5 pt-[3px]"
                          : "gap-2"
                      } items-baseline min-w-0 flex-1`}
                    >
                      {visibleProps.wrapTitle ? (
                        <span
                          className="text-[13px] font-medium leading-snug break-words"
                          style={{ color: "var(--text-primary)" }}
                        >
                          {note.title || "Untitled Note"}
                        </span>
                      ) : (
                        <TruncatedNoteTitle
                          as="span"
                          title={note.title || "Untitled Note"}
                          className="text-[13px] font-medium leading-snug"
                          style={{ color: "var(--text-primary)" }}
                        />
                      )}
                      {parentNote &&
                        (hasActiveSearchOrTag ||
                          (effectiveScope.kind === "notebook" &&
                            notebookIncludeNested)) && (
                          <span
                            className="hidden sm:inline text-[11px] truncate max-w-[140px] shrink-0"
                            style={{ color: "var(--text-muted)" }}
                          >
                            in {parentNote.title || "Untitled Note"}
                          </span>
                        )}
                      {listGroupContext?.quote && (
                        <span
                          className="hidden xl:inline text-[11px] italic truncate max-w-[200px] shrink-0"
                          style={{ color: "var(--text-muted)" }}
                        >
                          “{listGroupContext.quote}”
                        </span>
                      )}
                    </div>

                    {subCount > 0 && !note.archived && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSearch("");
                          setSelectedTag("all");
                          setDrilledParentId(note.id);
                        }}
                        className={`h-5 px-1.5 inline-flex items-center gap-1 rounded text-[11px] font-mono tabular-nums transition-colors hover:bg-[var(--bg-surface-hover)] hover:text-[var(--accent)] cursor-pointer shrink-0 ${
                          visibleProps.wrapTitle ? "mt-0.5" : ""
                        }`}
                        style={{ color: "var(--text-muted)" }}
                        title={`${subCount} ${subCount === 1 ? "sub-page" : "sub-pages"} (click to open)`}
                        aria-label={`Open ${subCount} ${subCount === 1 ? "sub-page" : "sub-pages"}`}
                      >
                        <span>{subCount}</span>
                        <GitBranch className="w-3 h-3" />
                      </button>
                    )}
                  </div>

                  {/* Column 2: Notebook / Book Location / Book+Page / List Item+List */}
                  {visibleProps.context && (
                  <div
                    className={`hidden md:flex items-center w-[184px] shrink-0 min-w-0 ${
                      visibleProps.wrapTitle ? "min-h-6" : ""
                    }`}
                  >
                    {secondColMode === "book_title_page" && note.bookLink ? (
                      (() => {
                        const bLink = note.bookLink;
                        const liveB = bLink.bookId
                          ? bookById.get(bLink.bookId) ?? null
                          : null;
                        const bTitle = liveB?.title || bLink.bookTitle;
                        const targetUnit =
                          liveB?.currentLocation?.unitIndex ??
                          bLink.unitIndex ??
                          0;
                        return onJumpToBookLocation && liveB ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onJumpToBookLocation({
                                bookId: liveB.id,
                                bookTitle: liveB.title,
                                bookAuthor: liveB.author,
                                bookFormat: liveB.format,
                                unitIndex: targetUnit,
                                scrollRatio: bLink.scrollRatio ?? 0,
                                locationLabel: bLink.locationLabel,
                              });
                            }}
                            className="inline-flex items-center gap-1.5 min-w-0 max-w-full text-xs hover:text-[var(--accent)] transition-colors cursor-pointer text-left"
                            style={{ color: "var(--text-secondary)" }}
                            title={`${bTitle}${bLink.locationLabel ? ` · ${bLink.locationLabel}` : ""}`}
                          >
                            <BookOpen
                              className="w-3 h-3 shrink-0"
                              style={{ color: "var(--text-muted)" }}
                            />
                            <span className="truncate">{bTitle}</span>
                            {bLink.locationLabel && (
                              <span
                                className="text-[11px] font-mono shrink-0"
                                style={{ color: "var(--text-muted)" }}
                              >
                                · {bLink.locationLabel}
                              </span>
                            )}
                          </button>
                        ) : (
                          <span
                            className="inline-flex items-center gap-1.5 min-w-0 max-w-full text-xs"
                            style={{ color: "var(--text-secondary)" }}
                          >
                            <BookOpen
                              className="w-3 h-3 shrink-0"
                              style={{ color: "var(--text-muted)" }}
                            />
                            <span className="truncate">{bTitle}</span>
                            {bLink.locationLabel && (
                              <span
                                className="text-[11px] font-mono shrink-0"
                                style={{ color: "var(--text-muted)" }}
                              >
                                · {bLink.locationLabel}
                              </span>
                            )}
                          </span>
                        );
                      })()
                    ) : secondColMode === "list_item_list" &&
                      (note.listItemLinks || []).length > 0 ? (
                      (() => {
                        const firstLink = (note.listItemLinks || [])[0];
                        const extraCount = (note.listItemLinks || []).length - 1;
                        const liveItem = firstLink.listItemId
                          ? listItemById.get(firstLink.listItemId) ?? null
                          : null;
                        const liveList = liveItem
                          ? listById.get(liveItem.listId) ?? null
                          : firstLink.listId
                            ? listById.get(firstLink.listId) ?? null
                            : null;
                        const iTitle =
                          liveItem?.title || firstLink.itemTitle || "Untitled Item";
                        const lTitle = liveList?.title || firstLink.listTitle;
                        return onJumpToListItem && liveItem ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onJumpToListItem(liveItem.id);
                            }}
                            className="inline-flex items-center gap-1.5 min-w-0 max-w-full text-xs hover:text-[var(--accent)] transition-colors cursor-pointer text-left"
                            style={{ color: "var(--text-secondary)" }}
                            title={`${iTitle}${lTitle ? ` · ${lTitle}` : ""}`}
                          >
                            <ListChecks
                              className="w-3 h-3 shrink-0"
                              style={{ color: "var(--text-muted)" }}
                            />
                            <span className="truncate">{iTitle}</span>
                            {lTitle && (
                              <span
                                className="text-[11px] truncate max-w-[68px] shrink-0"
                                style={{ color: "var(--text-muted)" }}
                              >
                                · {lTitle}
                              </span>
                            )}
                            {extraCount > 0 && (
                              <span
                                className="text-[10px] font-mono shrink-0"
                                style={{ color: "var(--text-muted)" }}
                              >
                                +{extraCount}
                              </span>
                            )}
                          </button>
                        ) : (
                          <span
                            className="inline-flex items-center gap-1.5 min-w-0 max-w-full text-xs"
                            style={{ color: "var(--text-secondary)" }}
                          >
                            <ListChecks
                              className="w-3 h-3 shrink-0"
                              style={{ color: "var(--text-muted)" }}
                            />
                            <span className="truncate">{iTitle}</span>
                            {lTitle && (
                              <span
                                className="text-[11px] truncate max-w-[68px] shrink-0"
                                style={{ color: "var(--text-muted)" }}
                              >
                                · {lTitle}
                              </span>
                            )}
                          </span>
                        );
                      })()
                    ) : secondColMode === "book_location" &&
                      note.bookLink?.locationLabel ? (
                      <span
                        className="text-[11px] font-mono truncate"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {note.bookLink.locationLabel}
                      </span>
                    ) : noteNotebook ? (
                      <button
                        type="button"
                        data-no-preview-promote="true"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleSelectScope({
                            kind: "notebook",
                            notebookId: noteNotebook.id,
                          });
                        }}
                        onDoubleClick={(e) => {
                          e.stopPropagation();
                          handleSelectScope(
                            {
                              kind: "notebook",
                              notebookId: noteNotebook.id,
                            },
                            { preview: false },
                          );
                        }}
                        className="inline-flex items-center gap-1.5 min-w-0 max-w-full text-xs hover:text-[var(--accent)] transition-colors cursor-pointer text-left"
                        style={{ color: "var(--text-secondary)" }}
                        title={`Open ${noteNotebook.name}`}
                      >
                        <DynamicIcon
                          name={resolveNotebookIconName(noteNotebook.icon)}
                          className="w-3 h-3 shrink-0"
                          style={{ color: "var(--text-muted)" }}
                        />
                        <span className="truncate">{noteNotebook.name}</span>
                      </button>
                    ) : (
                      <span
                        className="text-xs opacity-60"
                        style={{ color: "var(--text-muted)" }}
                      >
                        Unfiled
                      </span>
                    )}
                  </div>
                  )}

                  {/* Column 3: Tags (unboxed zero-pill style) */}
                  {visibleProps.tags && (
                  <div
                    className={`hidden lg:flex items-center gap-1.5 w-[150px] shrink-0 overflow-hidden ${
                      visibleProps.wrapTitle ? "min-h-6" : ""
                    }`}
                  >
                    {note.tags && note.tags.length > 0 ? (
                      note.tags.slice(0, 3).map((tag) => (
                        <button
                          key={tag}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedTag((prev) => (prev === tag ? "all" : tag));
                          }}
                          className="text-[11px] truncate hover:underline cursor-pointer"
                          style={{
                            color:
                              selectedTag === tag
                                ? "var(--accent)"
                                : "var(--text-muted)",
                          }}
                        >
                          #{tag}
                        </button>
                      ))
                    ) : (
                      <span
                        className="text-[11px] opacity-40"
                        style={{ color: "var(--text-muted)" }}
                      >
                        —
                      </span>
                    )}
                  </div>
                  )}

                  {/* Column 4: Words */}
                  {visibleProps.words && (
                  <span
                    className={`hidden xl:flex items-center justify-end w-[72px] shrink-0 text-right text-[11px] font-mono tabular-nums ${
                      visibleProps.wrapTitle ? "min-h-6" : ""
                    }`}
                    style={{ color: "var(--text-muted)" }}
                  >
                    {words}w
                  </span>
                  )}

                  {/* Column 5: Updated */}
                  {visibleProps.updated && (
                  <span
                    className={`flex items-center justify-end w-[92px] shrink-0 text-right text-[11px] font-mono tabular-nums ${
                      visibleProps.wrapTitle ? "min-h-6" : ""
                    }`}
                    style={{ color: "var(--text-muted)" }}
                  >
                    {updatedDay}
                  </span>
                  )}

                  {/* Column 6: Quick Row Actions */}
                  <div
                    className="w-[56px] shrink-0 flex items-center justify-end gap-0.5"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {note.archived ? (
                      <>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            archiveNotePage(note.id, false, "promote");
                            pushToast("Note restored", "success");
                          }}
                          title="Restore note"
                          aria-label="Restore note"
                          className="w-6 h-6 flex items-center justify-center rounded hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                          style={{ color: "var(--accent)" }}
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            deleteNotePage(note.id, "promote");
                            pushToast("Note permanently deleted");
                          }}
                          title="Delete permanently"
                          aria-label="Delete permanently"
                          className="w-6 h-6 flex items-center justify-center rounded hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                          style={{ color: "var(--danger)" }}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            updateEntry(note.id, { pinned: !note.pinned });
                          }}
                          title={note.pinned ? "Unpin note" : "Pin note"}
                          aria-label={note.pinned ? "Unpin note" : "Pin note"}
                          aria-pressed={Boolean(note.pinned)}
                          className={`w-6 h-6 flex items-center justify-center rounded transition-opacity hover:bg-[var(--bg-surface-hover)] cursor-pointer ${
                            note.pinned
                              ? "opacity-100"
                              : "opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
                          }`}
                          style={{
                            color: note.pinned
                              ? "var(--accent)"
                              : "var(--text-muted)",
                          }}
                        >
                          <Pin className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setFocusedNoteId(note.id);
                            onOpenContextMenu({ kind: "entry", entry: note }, e);
                          }}
                          aria-label="Note actions"
                          className="w-6 h-6 flex items-center justify-center rounded opacity-60 group-hover:opacity-100 focus-visible:opacity-100 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                          style={{ color: "var(--text-muted)" }}
                        >
                          <MoreVertical className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            };

            const renderNotebooksShelf = () => {
              if (notebooksShelfItems.length === 0) return null;
              const isSubNbMode =
                effectiveScope.kind === "notebook" && Boolean(activeNotebook);
              const isShelfCollapsed = isSubNbMode
                ? Boolean(collapsedGroups["shelf:subnotebooks"])
                : effectiveScope.kind === "all"
                  ? allNotesShelfCollapsed
                  : Boolean(collapsedGroups["shelf:notebooks"]);

              const handleToggleShelfCollapse = () => {
                if (isSubNbMode) {
                  toggleGroupCollapsed("shelf:subnotebooks");
                } else if (effectiveScope.kind === "all") {
                  setAllNotesShelfCollapsed((prev) => !prev);
                } else {
                  toggleGroupCollapsed("shelf:notebooks");
                }
              };

              return (
                <section className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={handleToggleShelfCollapse}
                      aria-expanded={!isShelfCollapsed}
                      className="inline-flex items-center gap-1.5 group/shelf cursor-pointer select-none"
                    >
                      {isShelfCollapsed ? (
                        <ChevronRight
                          className="w-3.5 h-3.5"
                          style={{ color: "var(--text-muted)" }}
                        />
                      ) : (
                        <ChevronDown
                          className="w-3.5 h-3.5"
                          style={{ color: "var(--text-muted)" }}
                        />
                      )}
                      <h2
                        className="text-[11px] font-semibold uppercase tracking-[0.06em] group-hover/shelf:text-[var(--text-primary)] transition-colors"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {isSubNbMode ? "Sub-notebooks" : "Notebooks"}
                      </h2>
                      <span
                        className="text-[11px] font-mono tabular-nums"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {notebooksShelfItems.length}
                      </span>
                    </button>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          setNotebookModal({
                            mode: "create",
                            name: "",
                            icon: "BookOpen",
                            parentId:
                              isSubNbMode && activeNotebook
                                ? activeNotebook.id
                                : null,
                          })
                        }
                        className="h-6 px-2 rounded-md text-[11px] font-medium inline-flex items-center gap-1 transition-colors hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                        style={{ color: "var(--text-secondary)" }}
                      >
                        <Plus className="w-3 h-3" />
                        <span>
                          {isSubNbMode ? "New Sub-notebook" : "New Notebook"}
                        </span>
                      </button>

                      {!isShelfCollapsed &&
                        (canScrollShelfLeft || canScrollShelfRight) && (
                          <div className="inline-flex items-center gap-0.5 ml-1">
                            <button
                              type="button"
                              onClick={() =>
                                notebookShelfRef.current?.scrollBy({
                                  left: -260,
                                  behavior: "smooth",
                                })
                              }
                              disabled={!canScrollShelfLeft}
                              aria-label="Scroll notebooks left"
                              className="h-6 w-6 flex items-center justify-center rounded-md border disabled:opacity-35 cursor-pointer"
                              style={{
                                backgroundColor: "var(--bg-surface)",
                                borderColor: "var(--border-subtle)",
                                color: "var(--text-secondary)",
                              }}
                            >
                              <ChevronLeft className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                notebookShelfRef.current?.scrollBy({
                                  left: 260,
                                  behavior: "smooth",
                                })
                              }
                              disabled={!canScrollShelfRight}
                              aria-label="Scroll notebooks right"
                              className="h-6 w-6 flex items-center justify-center rounded-md border disabled:opacity-35 cursor-pointer"
                              style={{
                                backgroundColor: "var(--bg-surface)",
                                borderColor: "var(--border-subtle)",
                                color: "var(--text-secondary)",
                              }}
                            >
                              <ChevronRight className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                    </div>
                  </div>

                  {!isShelfCollapsed && (
                    <div
                      ref={notebookShelfRef}
                      onScroll={updateShelfScrollState}
                      className="flex gap-3 overflow-x-auto no-scrollbar scroll-smooth pb-1 snap-x"
                    >
                      {notebooksShelfItems.map((nb) => {
                        const stats = notebookStatsMap.get(nb.id) || {
                          totalNotes: 0,
                          totalSubNotebooks: 0,
                          latestUpdatedMs: new Date(
                            nb.updatedAt || nb.createdAt,
                          ).getTime(),
                        };
                        const updatedLabel = formatCompactDayHeading(
                          toLocalDateKey(
                            new Date(stats.latestUpdatedMs).toISOString(),
                          ),
                        );
                        const iconName = resolveNotebookIconName(nb.icon);
                        const isDropHover = noteFileDropTargetId === nb.id;
                        const isNbBeingDragged = draggingNotebookId === nb.id;
                        const isShelfReorderTarget =
                          notebookDropTarget?.notebookId === nb.id;
                        const ancestors = getNotebookAncestorChain(
                          nb.id,
                          notebookMap,
                        );
                        const parentPath =
                          ancestors.length > 0 && search.trim()
                            ? ancestors.map((a) => a.name).join(" / ")
                            : null;

                        return (
                          <div
                            key={nb.id}
                            role="button"
                            tabIndex={0}
                            data-no-preview-promote="true"
                            draggable
                            onDragStart={(e) => {
                              e.dataTransfer.setData(
                                "application/x-kanso-notebook-id",
                                nb.id,
                              );
                              e.dataTransfer.effectAllowed = "move";
                              activeDragNotebookIdRef.current = nb.id;
                              setDraggingNotebookId(nb.id);
                            }}
                            onDragEnd={clearAllDragStates}
                            onClick={(e) =>
                              e.ctrlKey || e.metaKey
                                ? handlePinScopeTab(makeNotebookTabKey(nb.id))
                                : handleSelectScope({
                                    kind: "notebook",
                                    notebookId: nb.id,
                                  })
                            }
                            onDoubleClick={(e) => {
                              e.stopPropagation();
                              handleSelectScope(
                                {
                                  kind: "notebook",
                                  notebookId: nb.id,
                                },
                                { preview: false },
                              );
                            }}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" || e.key === " ") {
                                e.preventDefault();
                                handleSelectScope({
                                  kind: "notebook",
                                  notebookId: nb.id,
                                });
                              }
                            }}
                            onContextMenu={(e) => {
                              e.preventDefault();
                              setNotebookCardMenu({
                                notebook: nb,
                                x: e.clientX,
                                y: e.clientY,
                              });
                            }}
                            onDragOver={(e) => {
                              const types = e.dataTransfer.types;
                              if (types.includes("application/x-kanso-note-id")) {
                                e.preventDefault();
                                e.dataTransfer.dropEffect = "move";
                                setNoteFileDropTargetId(nb.id);
                                return;
                              }
                              if (
                                types.includes("application/x-kanso-notebook-id")
                              ) {
                                if (activeDragNotebookIdRef.current === nb.id)
                                  return;
                                e.preventDefault();
                                e.dataTransfer.dropEffect = "move";
                                const rect =
                                  e.currentTarget.getBoundingClientRect();
                                const position: "before" | "after" =
                                  e.clientX < rect.left + rect.width / 2
                                    ? "before"
                                    : "after";
                                setNotebookDropTarget((prev) =>
                                  prev?.notebookId === nb.id &&
                                  prev.position === position
                                    ? prev
                                    : { notebookId: nb.id, position },
                                );
                              }
                            }}
                            onDragLeave={(e) => {
                              if (
                                !e.currentTarget.contains(
                                  e.relatedTarget as Node,
                                )
                              ) {
                                setNoteFileDropTargetId((prev) =>
                                  prev === nb.id ? null : prev,
                                );
                                setNotebookDropTarget((prev) =>
                                  prev?.notebookId === nb.id ? null : prev,
                                );
                              }
                            }}
                            onDrop={(e) => {
                              const types = e.dataTransfer.types;
                              if (types.includes("application/x-kanso-note-id")) {
                                const noteId =
                                  e.dataTransfer.getData(
                                    "application/x-kanso-note-id",
                                  ) || activeDragNoteIdRef.current;
                                clearAllDragStates();
                                if (!noteId) return;
                                e.preventDefault();
                                handleMoveNoteToNotebook(noteId, nb.id, {
                                  clearParent: true,
                                });
                                return;
                              }
                              if (
                                types.includes("application/x-kanso-notebook-id")
                              ) {
                                const draggedNbId =
                                  e.dataTransfer.getData(
                                    "application/x-kanso-notebook-id",
                                  ) || activeDragNotebookIdRef.current;
                                const rect =
                                  e.currentTarget.getBoundingClientRect();
                                const position: "before" | "after" =
                                  e.clientX < rect.left + rect.width / 2
                                    ? "before"
                                    : "after";
                                clearAllDragStates();
                                if (!draggedNbId || draggedNbId === nb.id) return;
                                e.preventDefault();
                                reorderNoteNotebooks(draggedNbId, nb.id, position);
                              }
                            }}
                            className={`group relative w-[228px] shrink-0 snap-start rounded-xl border p-3 flex flex-col justify-between gap-2.5 transition-colors cursor-grab active:cursor-grabbing select-none hover:border-[var(--border-strong)] hover:bg-[var(--bg-surface-subtle)] ${
                              isNbBeingDragged ? "opacity-45" : ""
                            } ${isDropHover ? "ring-2 ring-[var(--accent)]" : ""}`}
                            style={{
                              backgroundColor: isDropHover
                                ? "var(--accent-soft)"
                                : "var(--bg-surface)",
                              borderColor: isDropHover
                                ? "var(--accent)"
                                : "var(--border-subtle)",
                            }}
                          >
                            {isShelfReorderTarget && (
                              <span
                                aria-hidden="true"
                                className={`pointer-events-none absolute top-2 bottom-2 w-[3px] rounded-full bg-[var(--accent)] z-20 ${
                                  notebookDropTarget.position === "before"
                                    ? "-left-1.5"
                                    : "-right-1.5"
                                }`}
                              />
                            )}
                            <div className="space-y-1.5 min-w-0">
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <DynamicIcon
                                    name={iconName}
                                    className="w-4 h-4 shrink-0"
                                    style={{ color: "var(--accent)" }}
                                  />
                                  <span
                                    className="text-[11px] truncate"
                                    style={{ color: "var(--text-muted)" }}
                                  >
                                    {parentPath ||
                                      (isSubNbMode ? "Sub-notebook" : "Notebook")}
                                  </span>
                                </div>
                                <ArrowUpRight
                                  className="w-3.5 h-3.5 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity"
                                  style={{ color: "var(--text-muted)" }}
                                />
                              </div>

                              <div
                                className="font-display text-[13.5px] font-semibold truncate leading-snug"
                                style={{ color: "var(--text-primary)" }}
                              >
                                {nb.name}
                              </div>
                            </div>

                            <div
                              className="pt-2 border-t flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums"
                              style={{
                                borderColor: "var(--border-subtle)",
                                color: "var(--text-muted)",
                              }}
                            >
                              <span className="truncate">
                                {stats.totalNotes}{" "}
                                {stats.totalNotes === 1 ? "note" : "notes"}
                                {stats.totalSubNotebooks > 0
                                  ? ` · ${stats.totalSubNotebooks} sub`
                                  : ""}
                              </span>
                              <span className="shrink-0">{updatedLabel}</span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>
              );
            };

            if (effectiveScope.kind === "timeline") {
              return (
                <TimelineNotesCanvas
                  notes={filteredNotes}
                  allTimelineNotes={timelineNotes}
                  allWorkspaceTags={allWorkspaceTags}
                  selectedTag={selectedTag}
                  onSelectTag={setSelectedTag}
                  sortDir={sortDir}
                  onToggleSortDir={() =>
                    setSortDir((d) => (d === "asc" ? "desc" : "asc"))
                  }
                  notebookMap={notebookMap}
                  timeFormat={workspace.settings.timeFormat}
                  onOpenNote={handleOpenNoteById}
                  onUpdateNoteTags={(noteId, nextTags) =>
                    updateEntry(noteId, { tags: nextTags })
                  }
                  onOpenContextMenu={(note, e) =>
                    onOpenContextMenu({ kind: "entry", entry: note }, e)
                  }
                  onCreateTimelineNote={() =>
                    handleCreateNoteDirect({ syncToTimeline: true })
                  }
                />
              );
            }

            const shelfSection = renderNotebooksShelf();

            if (filteredNotes.length === 0) {
              return (
                <div className="space-y-6">
                  {shelfSection}
                  <div
                    className="rounded-xl border border-dashed py-14 px-4 text-center space-y-2"
                    style={{
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-muted)",
                    }}
                  >
                    <FileText className="w-6 h-6 mx-auto opacity-50" />
                    <p
                      className="text-sm font-medium"
                      style={{ color: "var(--text-primary)" }}
                    >
                      {drilledParentNote
                        ? `No sub-pages inside ${drilledParentNote.title || "Untitled Note"}`
                        : activeNotebook
                          ? `No notes in ${activeNotebook.name}`
                          : effectiveScope.kind === "archive"
                            ? "Archive is empty"
                            : effectiveScope.kind === "book_notes"
                              ? bookNotes.length === 0
                                ? "No book-linked notes yet"
                                : "No matching book notes"
                              : effectiveScope.kind === "list_notes"
                                ? listNotes.length === 0
                                  ? "No list-linked notes yet"
                                  : "No matching list notes"
                                : effectiveScope.kind === "unfiled" &&
                                    notebookCounts.unfiled === 0
                                  ? "No unfiled notes"
                                  : "No matching notes"}
                    </p>
                    <p className="text-xs max-w-md mx-auto">
                      {effectiveScope.kind === "book_notes" && bookNotes.length === 0
                        ? "Open any book in Library and write notes inside the Study Studio panel, or link any existing note to a book from its Details modal."
                        : effectiveScope.kind === "list_notes" && listNotes.length === 0
                          ? "Open any item in Lists and create or attach notes, or link existing notes to list items from Note Properties."
                          : effectiveScope.kind === "archive"
                            ? "Archived notes appear here so you can restore or remove them anytime."
                            : "Create a fresh note or adjust your notebook, search, and tag filters."}
                    </p>
                    {effectiveScope.kind !== "archive" && (
                      <div className="pt-2 flex flex-wrap items-center justify-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            handleCreateNoteDirect({
                              notebookId: activeNotebook ? activeNotebook.id : null,
                              parentId: drilledParentNote ? drilledParentNote.id : null,
                            })
                          }
                          className="h-8 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                          style={{
                            backgroundColor: "var(--accent)",
                            color: "var(--accent-fg)",
                          }}
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>{drilledParentNote ? "New Sub-page" : "New Note"}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setTemplateModalOpen(true)}
                          className="h-8 px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                          style={{
                            backgroundColor: "var(--bg-surface)",
                            borderColor: "var(--border-subtle)",
                            color: "var(--text-primary)",
                          }}
                        >
                          <LayoutTemplate className="w-3.5 h-3.5" />
                          <span>From Template</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            }

            if (effectiveScope.kind === "list_notes") {
              let remainingBudget = visibleLimit;
              let expandedTotal = 0;
              let expandedShown = 0;

              const listBatches = groupedListNotes.map((group) => {
                const groupKey = `list:${group.key}`;
                const isCollapsed = Boolean(collapsedGroups[groupKey]);
                if (isCollapsed) {
                  return { group, groupKey, isCollapsed, slice: [] as typeof group.notes };
                }
                expandedTotal += group.notes.length;
                const take = Math.max(0, remainingBudget);
                const slice = group.notes.slice(0, take);
                remainingBudget = Math.max(0, remainingBudget - slice.length);
                expandedShown += slice.length;
                return { group, groupKey, isCollapsed, slice };
              });
              const remainingListNotes = Math.max(0, expandedTotal - expandedShown);

              return (
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="text-xs font-mono tabular-nums"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {groupedListNotes.length}{" "}
                      {groupedListNotes.length === 1 ? "list item" : "list items"} ·{" "}
                      {filteredNotes.length}{" "}
                      {filteredNotes.length === 1 ? "note" : "notes"}
                    </span>
                    {groupedListNotes.length > 1 && (
                      <button
                        type="button"
                        onClick={handleToggleCollapseAllGroups}
                        className="h-7 px-2.5 rounded-md border text-[11px] font-medium inline-flex items-center gap-1.5 hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                        style={{
                          backgroundColor: "var(--bg-surface)",
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-secondary)",
                        }}
                      >
                        {areAllGroupsCollapsed ? (
                          <ChevronsUpDown className="w-3 h-3" />
                        ) : (
                          <ChevronsDownUp className="w-3 h-3" />
                        )}
                        <span>
                          {areAllGroupsCollapsed ? "Expand all" : "Collapse all"}
                        </span>
                      </button>
                    )}
                  </div>

                  {listBatches.map(({ group, groupKey, isCollapsed, slice }) => {
                    if (!isCollapsed && slice.length === 0) return null;
                    return (
                      <section
                        key={group.key}
                        className="space-y-3 pb-4 border-b last:border-b-0"
                        style={{ borderColor: "var(--border-subtle)" }}
                      >
                        <div
                          role="button"
                          tabIndex={0}
                          aria-expanded={!isCollapsed}
                          onClick={() => toggleGroupCollapsed(groupKey)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              toggleGroupCollapsed(groupKey);
                            }
                          }}
                          className="flex items-center justify-between gap-3 cursor-pointer select-none group/grp"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            {isCollapsed ? (
                              <ChevronRight
                                className="w-4 h-4 shrink-0"
                                style={{ color: "var(--text-muted)" }}
                              />
                            ) : (
                              <ChevronDown
                                className="w-4 h-4 shrink-0"
                                style={{ color: "var(--text-muted)" }}
                              />
                            )}
                            <div
                              className="w-8 h-8 rounded-lg border flex items-center justify-center shrink-0"
                              style={{
                                backgroundColor: "var(--bg-surface-subtle)",
                                borderColor: "var(--border-subtle)",
                                color: group.isRemoved
                                  ? "var(--text-muted)"
                                  : "var(--accent)",
                              }}
                            >
                              <ListChecks className="w-4 h-4" />
                            </div>

                            <div className="min-w-0">
                              <div className="flex items-baseline gap-2 min-w-0">
                                <h2
                                  className="font-display text-sm font-semibold truncate group-hover/grp:text-[var(--accent)] transition-colors"
                                  style={{ color: "var(--text-primary)" }}
                                >
                                  {group.itemTitle}
                                </h2>
                                <span
                                  className="text-xs font-mono tabular-nums shrink-0"
                                  style={{ color: "var(--text-muted)" }}
                                >
                                  {group.notes.length}{" "}
                                  {group.notes.length === 1 ? "note" : "notes"}
                                </span>
                              </div>
                              <div
                                className="text-xs truncate flex items-center gap-1.5"
                                style={{ color: "var(--text-muted)" }}
                              >
                                {group.listTitle && (
                                  <span className="inline-flex items-center gap-1.5 truncate">
                                    <span
                                      className="w-1.5 h-1.5 rounded-full shrink-0"
                                      style={{
                                        backgroundColor:
                                          group.listColor || "var(--accent)",
                                      }}
                                    />
                                    <span className="truncate">{group.listTitle}</span>
                                  </span>
                                )}
                                {group.isRemoved && (
                                  <>
                                    {group.listTitle && <span aria-hidden="true">·</span>}
                                    <span>Removed from lists</span>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>

                          {!group.isRemoved && group.liveItem && onJumpToListItem && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onJumpToListItem(group.liveItem!.id);
                              }}
                              className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)] whitespace-nowrap shrink-0 cursor-pointer"
                              style={{
                                backgroundColor: "var(--bg-surface)",
                                borderColor: "var(--border-subtle)",
                                color: "var(--text-primary)",
                              }}
                            >
                              <ListChecks className="w-3.5 h-3.5" />
                              <span>Open Item</span>
                            </button>
                          )}
                        </div>

                        {!isCollapsed &&
                          (viewMode === "grid" ? (
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                              {slice.map(({ note, quote }) =>
                                renderGridCard(note, false, {
                                  itemId: group.liveItem?.id,
                                  quote,
                                }),
                              )}
                            </div>
                          ) : (
                            <div
                              className="rounded-xl border"
                              style={{
                                backgroundColor: "var(--bg-surface)",
                                borderColor: "var(--border-subtle)",
                              }}
                            >
                              {renderTableHeader("Notebook", `list:${group.key}`)}
                              <div
                                className="divide-y rounded-b-[11px] overflow-hidden"
                                style={{ borderColor: "var(--border-subtle)" }}
                              >
                                {slice.map(({ note, quote }) =>
                                  renderListRow(note, false, {
                                    itemId: group.liveItem?.id,
                                    quote,
                                  }),
                                )}
                              </div>
                            </div>
                          ))}
                      </section>
                    );
                  })}

                  {remainingListNotes > 0 && (
                    <div
                      className="pt-2 flex flex-wrap items-center justify-between gap-2 text-xs"
                      style={{ color: "var(--text-muted)" }}
                    >
                      <span className="font-mono tabular-nums">
                        Showing {expandedShown} of {expandedTotal} visible notes
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setVisibleLimit((prev) => prev + NOTES_BATCH_SIZE)
                          }
                          className="h-8 px-3 rounded-lg border font-medium hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                          style={{
                            backgroundColor: "var(--bg-surface)",
                            borderColor: "var(--border-subtle)",
                            color: "var(--text-primary)",
                          }}
                        >
                          Show {Math.min(NOTES_BATCH_SIZE, remainingListNotes)} more (
                          {remainingListNotes} remaining)
                        </button>
                        <button
                          type="button"
                          onClick={() => setVisibleLimit(expandedTotal)}
                          className="h-8 px-2.5 rounded-lg text-xs font-medium hover:underline cursor-pointer"
                          style={{ color: "var(--text-secondary)" }}
                        >
                          Show all
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            }

            if (effectiveScope.kind === "book_notes") {
              let remainingBudget = visibleLimit;
              let expandedTotal = 0;
              let expandedShown = 0;

              const bookBatches = groupedBookNotes.map((group) => {
                const groupKey = `book:${group.key}`;
                const isCollapsed = Boolean(collapsedGroups[groupKey]);
                if (isCollapsed) {
                  return { group, groupKey, isCollapsed, slice: [] as Entry[] };
                }
                expandedTotal += group.notes.length;
                const take = Math.max(0, remainingBudget);
                const slice = group.notes.slice(0, take);
                remainingBudget = Math.max(0, remainingBudget - slice.length);
                expandedShown += slice.length;
                return { group, groupKey, isCollapsed, slice };
              });
              const remainingBookNotes = Math.max(0, expandedTotal - expandedShown);

              return (
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="text-xs font-mono tabular-nums"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {groupedBookNotes.length}{" "}
                      {groupedBookNotes.length === 1 ? "book" : "books"} ·{" "}
                      {filteredNotes.length}{" "}
                      {filteredNotes.length === 1 ? "note" : "notes"}
                    </span>
                    {groupedBookNotes.length > 1 && (
                      <button
                        type="button"
                        onClick={handleToggleCollapseAllGroups}
                        className="h-7 px-2.5 rounded-md border text-[11px] font-medium inline-flex items-center gap-1.5 hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                        style={{
                          backgroundColor: "var(--bg-surface)",
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-secondary)",
                        }}
                      >
                        {areAllGroupsCollapsed ? (
                          <ChevronsUpDown className="w-3 h-3" />
                        ) : (
                          <ChevronsDownUp className="w-3 h-3" />
                        )}
                        <span>
                          {areAllGroupsCollapsed ? "Expand all" : "Collapse all"}
                        </span>
                      </button>
                    )}
                  </div>

                  {bookBatches.map(({ group, groupKey, isCollapsed, slice }) => {
                    if (!isCollapsed && slice.length === 0) return null;
                    const firstLink = group.notes[0]?.bookLink;
                    const openTargetBook = group.liveBook;

                    return (
                      <section
                        key={group.key}
                        className="space-y-3 pb-4 border-b last:border-b-0"
                        style={{ borderColor: "var(--border-subtle)" }}
                      >
                        <div
                          role="button"
                          tabIndex={0}
                          aria-expanded={!isCollapsed}
                          onClick={() => toggleGroupCollapsed(groupKey)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              toggleGroupCollapsed(groupKey);
                            }
                          }}
                          className="flex items-center justify-between gap-3 cursor-pointer select-none group/grp"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            {isCollapsed ? (
                              <ChevronRight
                                className="w-4 h-4 shrink-0"
                                style={{ color: "var(--text-muted)" }}
                              />
                            ) : (
                              <ChevronDown
                                className="w-4 h-4 shrink-0"
                                style={{ color: "var(--text-muted)" }}
                              />
                            )}
                            {openTargetBook ? (
                              <div className="w-8 shrink-0">
                                <BookCover
                                  title={openTargetBook.title}
                                  author={openTargetBook.author}
                                  format={openTargetBook.format}
                                  coverDataUrl={openTargetBook.coverDataUrl}
                                  paletteIndex={openTargetBook.coverPaletteIndex}
                                  coverStyle={openTargetBook.coverStyle}
                                  size="sm"
                                />
                              </div>
                            ) : (
                              <div
                                className="w-8 h-11 rounded border flex items-center justify-center shrink-0"
                                style={{
                                  backgroundColor: "var(--bg-surface-subtle)",
                                  borderColor: "var(--border-subtle)",
                                  color: "var(--text-muted)",
                                }}
                              >
                                <BookOpen className="w-4 h-4" />
                              </div>
                            )}

                            <div className="min-w-0">
                              <div className="flex items-baseline gap-2 min-w-0">
                                <h2
                                  className="font-display text-sm font-semibold truncate group-hover/grp:text-[var(--accent)] transition-colors"
                                  style={{ color: "var(--text-primary)" }}
                                >
                                  {group.title}
                                </h2>
                                <span
                                  className="text-xs font-mono tabular-nums shrink-0"
                                  style={{ color: "var(--text-muted)" }}
                                >
                                  {group.notes.length}{" "}
                                  {group.notes.length === 1 ? "note" : "notes"}
                                </span>
                              </div>
                              <div
                                className="text-xs truncate flex items-center gap-1.5"
                                style={{ color: "var(--text-muted)" }}
                              >
                                {group.author && (
                                  <span className="truncate">{group.author}</span>
                                )}
                                {!openTargetBook && (
                                  <>
                                    {group.author && <span aria-hidden="true">·</span>}
                                    <span>Removed from library</span>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>

                          {openTargetBook && onJumpToBookLocation && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onJumpToBookLocation({
                                  bookId: openTargetBook.id,
                                  bookTitle: openTargetBook.title,
                                  bookAuthor: openTargetBook.author,
                                  bookFormat: openTargetBook.format,
                                  unitIndex:
                                    openTargetBook.currentLocation?.unitIndex ??
                                    firstLink?.unitIndex ??
                                    (openTargetBook.format === "pdf" ? 1 : 0),
                                  scrollRatio:
                                    openTargetBook.currentLocation?.scrollRatio ??
                                    firstLink?.scrollRatio ??
                                    0,
                                  locationLabel:
                                    openTargetBook.currentLocation?.label ||
                                    firstLink?.locationLabel ||
                                    "Current Position",
                                });
                              }}
                              className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)] whitespace-nowrap shrink-0 cursor-pointer"
                              style={{
                                backgroundColor: "var(--bg-surface)",
                                borderColor: "var(--border-subtle)",
                                color: "var(--text-primary)",
                              }}
                            >
                              <BookOpen className="w-3.5 h-3.5" />
                              <span>Open Book</span>
                            </button>
                          )}
                        </div>

                        {!isCollapsed &&
                          (viewMode === "grid" ? (
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                              {slice.map((note) => renderGridCard(note, true))}
                            </div>
                          ) : (
                            <div
                              className="rounded-xl border"
                              style={{
                                backgroundColor: "var(--bg-surface)",
                                borderColor: "var(--border-subtle)",
                              }}
                            >
                              {renderTableHeader("Location", `book:${group.key}`)}
                              <div
                                className="divide-y rounded-b-[11px] overflow-hidden"
                                style={{ borderColor: "var(--border-subtle)" }}
                              >
                                {slice.map((note) => renderListRow(note, true))}
                              </div>
                            </div>
                          ))}
                      </section>
                    );
                  })}

                  {remainingBookNotes > 0 && (
                    <div
                      className="pt-2 flex flex-wrap items-center justify-between gap-2 text-xs"
                      style={{ color: "var(--text-muted)" }}
                    >
                      <span className="font-mono tabular-nums">
                        Showing {expandedShown} of {expandedTotal} visible notes
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setVisibleLimit((prev) => prev + NOTES_BATCH_SIZE)
                          }
                          className="h-8 px-3 rounded-lg border font-medium hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                          style={{
                            backgroundColor: "var(--bg-surface)",
                            borderColor: "var(--border-subtle)",
                            color: "var(--text-primary)",
                          }}
                        >
                          Show {Math.min(NOTES_BATCH_SIZE, remainingBookNotes)} more (
                          {remainingBookNotes} remaining)
                        </button>
                        <button
                          type="button"
                          onClick={() => setVisibleLimit(expandedTotal)}
                          className="h-8 px-2.5 rounded-lg text-xs font-medium hover:underline cursor-pointer"
                          style={{ color: "var(--text-secondary)" }}
                        >
                          Show all
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            }

            const pinnedStripNotes =
              effectiveScope.kind === "all" &&
              !drilledParentNote &&
              !hasActiveSearchOrTag &&
              groupBy !== "none"
                ? filteredNotes.filter((n) => Boolean(n.pinned))
                : [];

            let remainingBudget = visibleLimit;
            let expandedTotal = 0;
            let expandedShown = 0;

            const renderedSections = noteSections.map((sec) => {
              const isCollapsible = Boolean(sec.label);
              const isCollapsed = isCollapsible && Boolean(collapsedGroups[sec.key]);
              if (isCollapsed) {
                return { sec, isCollapsible, isCollapsed, slice: [] as Entry[] };
              }
              expandedTotal += sec.notes.length;
              const take = Math.max(0, remainingBudget);
              const slice = sec.notes.slice(0, take);
              remainingBudget = Math.max(0, remainingBudget - slice.length);
              expandedShown += slice.length;
              return { sec, isCollapsible, isCollapsed, slice };
            });

            // Inside Notebooks containing Book Notes and/or List Notes, split them cleanly
            const showNotebookBooks =
              isNotebookSplitMode &&
              notebookLinkedFilter !== "lists" &&
              notebookBookNotes.length > 0;
            const showNotebookLists =
              isNotebookSplitMode &&
              notebookLinkedFilter !== "books" &&
              notebookListNotes.length > 0;

            const isNbBookCollapsed = Boolean(collapsedGroups["nb:book-notes"]);
            let nbBookSlice: Entry[] = [];
            if (showNotebookBooks && !isNbBookCollapsed) {
              expandedTotal += notebookBookNotes.length;
              const take = Math.max(0, remainingBudget);
              nbBookSlice = notebookBookNotes.slice(0, take);
              remainingBudget = Math.max(0, remainingBudget - nbBookSlice.length);
              expandedShown += nbBookSlice.length;
            }

            const isNbListCollapsed = Boolean(collapsedGroups["nb:list-notes"]);
            let nbListSlice: Entry[] = [];
            if (showNotebookLists && !isNbListCollapsed) {
              expandedTotal += notebookListNotes.length;
              const take = Math.max(0, remainingBudget);
              nbListSlice = notebookListNotes.slice(0, take);
              remainingBudget = Math.max(0, remainingBudget - nbListSlice.length);
              expandedShown += nbListSlice.length;
            }

            const remainingSectionNotes = Math.max(0, expandedTotal - expandedShown);

            return (
              <div className="space-y-6">
                {shelfSection}

                {pinnedStripNotes.length > 0 && (
                  <section
                    className="rounded-xl border px-3 py-2.5 space-y-2"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <Pin
                          className="w-3 h-3"
                          style={{ color: "var(--accent)" }}
                        />
                        <h2
                          className="text-[11px] font-semibold uppercase tracking-[0.06em]"
                          style={{ color: "var(--text-muted)" }}
                        >
                          Pinned
                        </h2>
                        <span
                          className="text-[11px] font-mono tabular-nums"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {pinnedStripNotes.length}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {pinnedStripNotes.map((pn) => {
                        const pnNb = pn.notebookId
                          ? notebookMap.get(pn.notebookId)
                          : null;
                        return (
                          <button
                            key={pn.id}
                            type="button"
                            data-no-preview-promote="true"
                            onClick={(e) =>
                              handleOpenNoteById(pn.id, {
                                newTab: e.ctrlKey || e.metaKey,
                              })
                            }
                            onDoubleClick={(e) => {
                              e.stopPropagation();
                              handleOpenNoteById(pn.id, { preview: false });
                            }}
                            onContextMenu={(e) => {
                              e.preventDefault();
                              setFocusedNoteId(pn.id);
                              onOpenContextMenu({ kind: "entry", entry: pn }, e);
                            }}
                            className={`${
                              visibleProps.wrapTitle
                                ? "min-h-7 py-1 items-start max-w-[260px] text-left"
                                : "h-7 items-center max-w-[240px]"
                            } px-2.5 rounded-lg border text-xs inline-flex gap-1.5 transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-surface-subtle)] cursor-pointer`}
                            style={{
                              backgroundColor: "var(--bg-canvas)",
                              borderColor: "var(--border-subtle)",
                              color: "var(--text-primary)",
                            }}
                          >
                            {visibleProps.icon && (
                              <NotePageIcon
                                icon={pn.icon}
                                className={`w-3 h-3 shrink-0 ${
                                  visibleProps.wrapTitle ? "mt-[2px]" : ""
                                }`}
                                style={{
                                  color: pn.icon
                                    ? "var(--accent)"
                                    : "var(--text-muted)",
                                }}
                              />
                            )}
                            {visibleProps.wrapTitle ? (
                              <span className="font-medium leading-snug break-words min-w-0">
                                {pn.title || "Untitled Note"}
                              </span>
                            ) : (
                              <TruncatedNoteTitle
                                as="span"
                                title={pn.title || "Untitled Note"}
                                className="font-medium min-w-0"
                              />
                            )}
                            {pnNb && (
                              <span
                                className={`text-[11px] truncate max-w-[80px] shrink-0 ${
                                  visibleProps.wrapTitle ? "mt-[1px]" : ""
                                }`}
                                style={{ color: "var(--text-muted)" }}
                              >
                                · {pnNb.name}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </section>
                )}

                <div className="space-y-5">
                  {shelfSection &&
                    !isNotebookSplitMode &&
                    groupBy === "none" &&
                    noteSections.length === 1 &&
                    !noteSections[0].label && (
                      <div className="flex items-baseline gap-2">
                        <h2
                          className="text-[11px] font-semibold uppercase tracking-[0.06em]"
                          style={{ color: "var(--text-muted)" }}
                        >
                          Notes
                        </h2>
                        <span
                          className="text-[11px] font-mono tabular-nums"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {filteredNotes.length}
                        </span>
                      </div>
                    )}

                  {renderedSections.map(({ sec, isCollapsible, isCollapsed, slice }) => {
                    if (!isCollapsed && slice.length === 0) return null;
                    return (
                      <section key={sec.key} className="space-y-2">
                        {sec.label && (
                          <button
                            type="button"
                            onClick={() =>
                              isCollapsible && toggleGroupCollapsed(sec.key)
                            }
                            aria-expanded={!isCollapsed}
                            className="flex items-center gap-1.5 cursor-pointer select-none group/sec"
                          >
                            {isCollapsed ? (
                              <ChevronRight
                                className="w-3.5 h-3.5"
                                style={{ color: "var(--text-muted)" }}
                              />
                            ) : (
                              <ChevronDown
                                className="w-3.5 h-3.5"
                                style={{ color: "var(--text-muted)" }}
                              />
                            )}
                            <h2
                              className="text-[11px] font-semibold uppercase tracking-[0.06em] group-hover/sec:text-[var(--text-primary)] transition-colors"
                              style={{ color: "var(--text-muted)" }}
                            >
                              {sec.label}
                            </h2>
                            <span
                              className="text-[11px] font-mono tabular-nums"
                              style={{ color: "var(--text-muted)" }}
                            >
                              {sec.notes.length}
                            </span>
                          </button>
                        )}

                        {!isCollapsed &&
                          (viewMode === "grid" ? (
                            <div
                              ref={gridRef}
                              className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3"
                            >
                              {slice.map((note) => renderGridCard(note, false))}
                            </div>
                          ) : (
                            <div
                              className="rounded-xl border"
                              style={{
                                backgroundColor: "var(--bg-surface)",
                                borderColor: "var(--border-subtle)",
                              }}
                            >
                              {renderTableHeader("Notebook", `main:${sec.key}`)}
                              <div
                                className="divide-y rounded-b-[11px] overflow-hidden"
                                style={{ borderColor: "var(--border-subtle)" }}
                              >
                                {slice.map((note) => renderListRow(note, false))}
                              </div>
                            </div>
                          ))}
                      </section>
                    );
                  })}

                  {/* Separate Linked Notes Area inside Notebooks (Books + Lists) */}
                  {isNotebookSplitMode && (
                    <section
                      className="pt-4 border-t space-y-4"
                      style={{ borderColor: "var(--border-subtle)" }}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Link2
                            className="w-3.5 h-3.5"
                            style={{ color: "var(--accent)" }}
                          />
                          <h2
                            className="text-[11px] font-semibold uppercase tracking-[0.06em]"
                            style={{ color: "var(--text-muted)" }}
                          >
                            Linked Notes
                          </h2>
                          <span
                            className="text-[11px] font-mono tabular-nums"
                            style={{ color: "var(--text-muted)" }}
                          >
                            {
                              new Set([
                                ...notebookBookNotes.map((n) => n.id),
                                ...notebookListNotes.map((n) => n.id),
                              ]).size
                            }
                          </span>
                        </div>

                        {/* 3-State Segmented Control (All | Books | Lists) */}
                        <div
                          role="group"
                          aria-label="Filter linked notes"
                          className="inline-flex items-center h-7 p-0.5 rounded-lg border text-[11px] font-medium"
                          style={{
                            backgroundColor: "var(--bg-surface)",
                            borderColor: "var(--border-subtle)",
                          }}
                        >
                          {(
                            [
                              { id: "all" as const, label: "All" },
                              {
                                id: "books" as const,
                                label: "Books",
                                count: notebookBookNotes.length,
                              },
                              {
                                id: "lists" as const,
                                label: "Lists",
                                count: notebookListNotes.length,
                              },
                            ] as Array<{
                              id: "all" | "books" | "lists";
                              label: string;
                              count?: number;
                            }>
                          ).map((tab) => {
                            const activeTab = notebookLinkedFilter === tab.id;
                            return (
                              <button
                                key={tab.id}
                                type="button"
                                onClick={() => setNotebookLinkedFilter(tab.id)}
                                aria-pressed={activeTab}
                                className="h-5.5 px-2.5 rounded-md inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
                                style={{
                                  backgroundColor: activeTab
                                    ? "var(--accent-soft)"
                                    : "transparent",
                                  color: activeTab
                                    ? "var(--accent)"
                                    : "var(--text-secondary)",
                                }}
                              >
                                <span>{tab.label}</span>
                                {typeof tab.count === "number" && (
                                  <span className="font-mono tabular-nums text-[10px] opacity-75">
                                    {tab.count}
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {notebookLinkedFilter === "books" &&
                        notebookBookNotes.length === 0 && (
                          <p
                            className="text-xs py-3"
                            style={{ color: "var(--text-muted)" }}
                          >
                            No book-linked notes in this view.
                          </p>
                        )}

                      {notebookLinkedFilter === "lists" &&
                        notebookListNotes.length === 0 && (
                          <p
                            className="text-xs py-3"
                            style={{ color: "var(--text-muted)" }}
                          >
                            No list-linked notes in this view.
                          </p>
                        )}

                      {showNotebookBooks &&
                        (isNbBookCollapsed || nbBookSlice.length > 0) && (
                          <div className="space-y-2">
                            <button
                              type="button"
                              onClick={() => toggleGroupCollapsed("nb:book-notes")}
                              aria-expanded={!isNbBookCollapsed}
                              className="flex items-center gap-1.5 cursor-pointer select-none group/nbbook"
                            >
                              {isNbBookCollapsed ? (
                                <ChevronRight
                                  className="w-3.5 h-3.5"
                                  style={{ color: "var(--text-muted)" }}
                                />
                              ) : (
                                <ChevronDown
                                  className="w-3.5 h-3.5"
                                  style={{ color: "var(--text-muted)" }}
                                />
                              )}
                              <Library
                                className="w-3.5 h-3.5"
                                style={{ color: "var(--accent)" }}
                              />
                              <h3
                                className="text-[11px] font-semibold uppercase tracking-[0.06em] group-hover/nbbook:text-[var(--text-primary)] transition-colors"
                                style={{ color: "var(--text-muted)" }}
                              >
                                Book Notes
                              </h3>
                              <span
                                className="text-[11px] font-mono tabular-nums"
                                style={{ color: "var(--text-muted)" }}
                              >
                                {notebookBookNotes.length}
                              </span>
                            </button>

                            {!isNbBookCollapsed &&
                              (viewMode === "grid" ? (
                                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                                  {nbBookSlice.map((note) =>
                                    renderGridCard(note, false, undefined, "nb-book-grid"),
                                  )}
                                </div>
                              ) : (
                                <div
                                  className="rounded-xl border"
                                  style={{
                                    backgroundColor: "var(--bg-surface)",
                                    borderColor: "var(--border-subtle)",
                                  }}
                                >
                                  {renderTableHeader("Book & Page", "nb-book")}
                                  <div
                                    className="divide-y rounded-b-[11px] overflow-hidden"
                                    style={{ borderColor: "var(--border-subtle)" }}
                                  >
                                    {nbBookSlice.map((note) =>
                                      renderListRow(note, "book_title_page", undefined, "nb-book-table"),
                                    )}
                                  </div>
                                </div>
                              ))}
                          </div>
                        )}

                      {showNotebookLists &&
                        (isNbListCollapsed || nbListSlice.length > 0) && (
                          <div className="space-y-2">
                            <button
                              type="button"
                              onClick={() => toggleGroupCollapsed("nb:list-notes")}
                              aria-expanded={!isNbListCollapsed}
                              className="flex items-center gap-1.5 cursor-pointer select-none group/nblist"
                            >
                              {isNbListCollapsed ? (
                                <ChevronRight
                                  className="w-3.5 h-3.5"
                                  style={{ color: "var(--text-muted)" }}
                                />
                              ) : (
                                <ChevronDown
                                  className="w-3.5 h-3.5"
                                  style={{ color: "var(--text-muted)" }}
                                />
                              )}
                              <ListChecks
                                className="w-3.5 h-3.5"
                                style={{ color: "var(--accent)" }}
                              />
                              <h3
                                className="text-[11px] font-semibold uppercase tracking-[0.06em] group-hover/nblist:text-[var(--text-primary)] transition-colors"
                                style={{ color: "var(--text-muted)" }}
                              >
                                List Notes
                              </h3>
                              <span
                                className="text-[11px] font-mono tabular-nums"
                                style={{ color: "var(--text-muted)" }}
                              >
                                {notebookListNotes.length}
                              </span>
                            </button>

                            {!isNbListCollapsed &&
                              (viewMode === "grid" ? (
                                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                                  {nbListSlice.map((note) =>
                                    renderGridCard(note, false, undefined, "nb-list-grid"),
                                  )}
                                </div>
                              ) : (
                                <div
                                  className="rounded-xl border"
                                  style={{
                                    backgroundColor: "var(--bg-surface)",
                                    borderColor: "var(--border-subtle)",
                                  }}
                                >
                                  {renderTableHeader("List Item & List", "nb-list")}
                                  <div
                                    className="divide-y rounded-b-[11px] overflow-hidden"
                                    style={{ borderColor: "var(--border-subtle)" }}
                                  >
                                    {nbListSlice.map((note) =>
                                      renderListRow(note, "list_item_list", undefined, "nb-list-table"),
                                    )}
                                  </div>
                                </div>
                              ))}
                          </div>
                        )}
                    </section>
                  )}

                  {remainingSectionNotes > 0 && (
                    <div
                      className="pt-2 flex flex-wrap items-center justify-between gap-2 text-xs"
                      style={{ color: "var(--text-muted)" }}
                    >
                      <span className="font-mono tabular-nums">
                        Showing {expandedShown} of {expandedTotal} visible notes
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setVisibleLimit((prev) => prev + NOTES_BATCH_SIZE)
                          }
                          className="h-8 px-3 rounded-lg border font-medium hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                          style={{
                            backgroundColor: "var(--bg-surface)",
                            borderColor: "var(--border-subtle)",
                            color: "var(--text-primary)",
                          }}
                        >
                          Show {Math.min(NOTES_BATCH_SIZE, remainingSectionNotes)} more (
                          {remainingSectionNotes} remaining)
                        </button>
                        <button
                          type="button"
                          onClick={() => setVisibleLimit(expandedTotal)}
                          className="h-8 px-2.5 rounded-lg text-xs font-medium hover:underline cursor-pointer"
                          style={{ color: "var(--text-secondary)" }}
                        >
                          Show all
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })()}
          </div>

          {/* Floating Multi-Select Bulk Actions Bar */}
          {selectedNoteIds.size > 0 && (
            <div
              className="sticky bottom-3 z-30 mx-4 sm:mx-6 lg:mx-8 mb-3 rounded-xl border px-3 py-2 flex flex-wrap items-center justify-between gap-2 shadow-lg"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-strong)",
                boxShadow: "var(--shadow-popover)",
              }}
            >
              <div className="flex items-center gap-2 text-xs">
                <span className="font-semibold font-mono tabular-nums">
                  {selectedNoteIds.size} selected
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setSelectedNoteIds(new Set(filteredNotes.map((n) => n.id)))
                  }
                  className="text-[11px] font-medium hover:underline cursor-pointer"
                  style={{ color: "var(--accent)" }}
                >
                  Select all ({filteredNotes.length})
                </button>
                <button
                  type="button"
                  onClick={clearSelection}
                  className="text-[11px] hover:underline cursor-pointer"
                  style={{ color: "var(--text-muted)" }}
                >
                  Clear
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <select
                  defaultValue=""
                  onChange={(e) => {
                    const val = e.target.value;
                    if (!val) return;
                    handleBulkMoveToNotebook(val === "__unfiled__" ? null : val);
                    e.target.value = "";
                  }}
                  aria-label="Move selected notes to notebook"
                  className="h-7 px-2 rounded-md border text-xs outline-none cursor-pointer"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-secondary)",
                  }}
                >
                  <option value="" disabled>
                    Move to notebook...
                  </option>
                  <option value="__unfiled__">Unfiled</option>
                  {notebooks.map((nb) => {
                    const path = [...getNotebookAncestorChain(nb.id, notebookMap), nb]
                      .map((x) => x.name)
                      .join(" / ");
                    return (
                      <option key={nb.id} value={nb.id}>
                        {path}
                      </option>
                    );
                  })}
                </select>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleBulkAddTag(bulkTagInput);
                  }}
                  className="inline-flex items-center h-7 rounded-md border overflow-hidden"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <Tag
                    className="w-3 h-3 ml-2 shrink-0"
                    style={{ color: "var(--text-muted)" }}
                  />
                  <input
                    type="text"
                    value={bulkTagInput}
                    onChange={(e) => setBulkTagInput(e.target.value)}
                    placeholder="Add tag..."
                    className="w-24 px-1.5 bg-transparent text-xs outline-none"
                    style={{ color: "var(--text-primary)" }}
                  />
                  {bulkTagInput.trim() && (
                    <button
                      type="submit"
                      className="h-full px-2 text-[11px] font-medium cursor-pointer"
                      style={{
                        backgroundColor: "var(--accent-soft)",
                        color: "var(--accent)",
                      }}
                    >
                      Add
                    </button>
                  )}
                </form>

                <button
                  type="button"
                  onClick={handleBulkArchive}
                  className="h-7 px-2.5 rounded-md border text-xs font-medium inline-flex items-center gap-1 hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-secondary)",
                  }}
                >
                  <Archive className="w-3 h-3" />
                  <span>Archive</span>
                </button>

                <button
                  type="button"
                  onClick={handleBulkDelete}
                  className="h-7 px-2.5 rounded-md border text-xs font-medium inline-flex items-center gap-1 hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--danger)",
                  }}
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Delete</span>
                </button>
              </div>
            </div>
          )}
        </div>
        )}
      </div>

      {/* Right Docked Connection Map (Tree & Anytype Graph) */}
      <NotesConnectionMap
        allNotes={allNotes}
        notebooks={notebooks}
        focusedNoteId={activeCanvasNoteId ?? focusedNoteId}
        isOpenDesktop={connOpenDesktop}
        isOpenMobile={mobileConnOpen}
        mode={connMode}
        onModeChange={setConnMode}
        onFocusNote={setFocusedNoteId}
        onOpenNote={handleOpenNoteById}
        onUpdateNoteContent={(noteId, nextHtml, targetTitle) => {
          updateEntry(noteId, { content: nextHtml });
          pushToast(`Linked "${targetTitle}"`, "success");
        }}
        aiChats={workspace.aiChats || []}
        onToggleAiChatLink={toggleAiChatNoteLink}
        onJumpToAiChat={onJumpToAiChat}
        entryBodyMap={noteBodiesMap}
        listItemBodyMap={listItemBodiesMap}
        contactBodyMap={contactBodiesMap}
        onJumpToCrossViewBacklink={onJumpToCrossViewBacklink}
        onCloseDesktop={() => setConnOpenDesktop(false)}
        onCloseMobile={() => setMobileConnOpen(false)}
      />

      {/* Safe Branch Delete/Archive Confirmation */}
      <NoteDeleteBranchModal
        prompt={branchPrompt}
        onCancel={() => setBranchPrompt(null)}
        onChoose={(mode) => {
          if (branchPrompt) {
            if (branchPrompt.action === "archive") {
              archiveNotePage(branchPrompt.noteId, true, mode);
            } else {
              deleteNotePage(branchPrompt.noteId, mode);
              pushToast("Note deleted");
            }
          }
          setBranchPrompt(null);
        }}
      />

      {/* Create / Edit Notebook Modal */}
      {notebookModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div
            className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
            onClick={() => setNotebookModal(null)}
          />
          <form
            onSubmit={handleSaveNotebookModal}
            className="relative z-10 w-full max-w-md rounded-2xl border p-5 space-y-4"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-strong)",
              boxShadow: "var(--shadow-popover)",
            }}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-bold">
                {notebookModal.mode === "create"
                  ? "New Notebook"
                  : "Edit Notebook"}
              </h3>
              <button
                type="button"
                onClick={() => setNotebookModal(null)}
                className="h-7 w-7 flex items-center justify-center rounded-md"
                style={{ color: "var(--text-muted)" }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1.5">
              <label
                className="text-xs font-medium"
                style={{ color: "var(--text-secondary)" }}
              >
                Notebook Name
              </label>
              <input
                type="text"
                value={notebookModal.name}
                onChange={(e) =>
                  setNotebookModal({ ...notebookModal, name: e.target.value })
                }
                placeholder="e.g. Learning, Design Notes, Personal Journal..."
                autoFocus
                className="w-full h-9 px-3 rounded-lg border text-sm outline-none"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              />
            </div>

            <div className="space-y-1.5">
              <label
                className="text-xs font-medium"
                style={{ color: "var(--text-secondary)" }}
              >
                Parent Notebook (optional)
              </label>
              <select
                value={notebookModal.parentId ?? ""}
                onChange={(e) =>
                  setNotebookModal({
                    ...notebookModal,
                    parentId: e.target.value || null,
                  })
                }
                className="w-full h-9 px-3 rounded-lg border text-sm outline-none"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              >
                <option value="">None (Top-level notebook)</option>
                {notebooks
                  .filter((nb) => {
                    if (notebookModal.mode === "edit" && notebookModal.notebook) {
                      return !wouldCreateNotebookCycle(
                        notebookModal.notebook.id,
                        nb.id,
                        notebooks,
                      );
                    }
                    return true;
                  })
                  .map((nb) => {
                    const path = [...getNotebookAncestorChain(nb.id, notebookMap), nb]
                      .map((x) => x.name)
                      .join(" / ");
                    return (
                      <option key={nb.id} value={nb.id}>
                        {path}
                      </option>
                    );
                  })}
              </select>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label
                  className="text-xs font-medium"
                  style={{ color: "var(--text-secondary)" }}
                >
                  Icon
                </label>
                <span
                  className="inline-flex items-center gap-1.5 text-[11px] font-mono"
                  style={{ color: "var(--text-muted)" }}
                >
                  <DynamicIcon
                    name={notebookModal.icon}
                    className="w-3.5 h-3.5"
                    style={{ color: "var(--accent)" }}
                  />
                  <span>{notebookModal.icon}</span>
                </span>
              </div>
              <IconPicker
                value={notebookModal.icon}
                onChange={(key) =>
                  setNotebookModal({ ...notebookModal, icon: key })
                }
              />
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setNotebookModal(null)}
                className="h-8 px-3 rounded-lg border text-xs font-medium"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-secondary)",
                }}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!notebookModal.name.trim()}
                className="h-8 px-3.5 rounded-lg text-xs font-semibold disabled:opacity-40"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-fg)",
                }}
              >
                {notebookModal.mode === "create" ? "Create Notebook" : "Save"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Notebook Card Context Menu */}
      {notebookCardMenu && (
        <div
          ref={notebookCardMenuRef}
          className="fixed z-50 min-w-[190px] rounded-xl border p-1 shadow-xl text-xs"
          style={{
            left: Math.min(notebookCardMenu.x, window.innerWidth - 210),
            top: Math.min(notebookCardMenu.y, window.innerHeight - 220),
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-strong)",
            boxShadow: "var(--shadow-popover)",
          }}
        >
          <button
            type="button"
            onClick={() => {
              handlePinScopeTab(makeNotebookTabKey(notebookCardMenu.notebook.id));
              setNotebookCardMenu(null);
            }}
            className="w-full px-2.5 py-1.5 rounded-lg text-left flex items-center gap-2 hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
          >
            <Pin className="w-3.5 h-3.5 opacity-75" />
            <span>Pin Tab</span>
          </button>
          <button
            type="button"
            onClick={() => {
              handleCreateNoteDirect({ notebookId: notebookCardMenu.notebook.id });
              setNotebookCardMenu(null);
            }}
            className="w-full px-2.5 py-1.5 rounded-lg text-left flex items-center gap-2 hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 opacity-75" />
            <span>New Note Here</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setNotebookModal({
                mode: "create",
                name: "",
                icon: "BookOpen",
                parentId: notebookCardMenu.notebook.id,
              });
              setNotebookCardMenu(null);
            }}
            className="w-full px-2.5 py-1.5 rounded-lg text-left flex items-center gap-2 hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
          >
            <FolderPlus className="w-3.5 h-3.5 opacity-75" />
            <span>New Sub-notebook</span>
          </button>
          <button
            type="button"
            onClick={() => {
              const nb = notebookCardMenu.notebook;
              setNotebookModal({
                mode: "edit",
                notebook: nb,
                name: nb.name,
                icon: resolveNotebookIconName(nb.icon),
                parentId: nb.parentId ?? null,
              });
              setNotebookCardMenu(null);
            }}
            className="w-full px-2.5 py-1.5 rounded-lg text-left flex items-center gap-2 hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
          >
            <Pencil className="w-3.5 h-3.5 opacity-75" />
            <span>Edit / Move</span>
          </button>
          <div
            className="my-1 border-t"
            style={{ borderColor: "var(--border-subtle)" }}
          />
          <button
            type="button"
            onClick={() => {
              handleDeleteNotebook(notebookCardMenu.notebook);
              setNotebookCardMenu(null);
            }}
            className="w-full px-2.5 py-1.5 rounded-lg text-left flex items-center gap-2 hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
            style={{ color: "var(--danger)" }}
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Delete Notebook</span>
          </button>
        </div>
      )}

      <NotesQuickSwitcherModal
        open={quickSwitcherOpen}
        onClose={() => setQuickSwitcherOpen(false)}
        allNotes={allNotes}
        nonTimelineCount={nonTimelineNotes.length}
        timelineNotesCount={timelineNotes.length}
        archivedCount={archivedNotes.length}
        bookNotesCount={bookNotes.length}
        listNotesCount={listNotes.length}
        unfiledCount={notebookCounts.unfiled}
        notebooks={notebooks}
        onSelectScope={handleSelectScope}
        onOpenNote={(noteId, opts) =>
          handleOpenNoteById(noteId, {
            newTab: opts?.newTab,
            activate: opts?.newTab ? false : true,
            preview: opts?.preview,
          })
        }
      />

      <NoteTemplateModal
        open={templateModalOpen}
        onClose={() => {
          setTemplateModalOpen(false);
          setTemplateModalNotebookId(undefined);
        }}
        onSelectTemplate={handleCreateNoteFromTemplate}
        contextLabel={
          templateModalNotebookId !== undefined
            ? templateModalNotebookId
              ? notebookMap.get(templateModalNotebookId)?.name ?? null
              : null
            : drilledParentNote
              ? `sub-page of ${drilledParentNote.title || "Untitled Note"}`
              : activeNotebook
                ? activeNotebook.name
                : null
        }
      />
    </div>
  );
};
