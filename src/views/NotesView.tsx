import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MobileNavDrawerTrigger } from "../components/MobileNavContext";
import { ThemedSelect } from "../components/ui/ThemedSelect";
import { matchesActionShortcut } from "../lib/keyboardShortcuts";
import { CustomSmartViewsModal } from "../components/workspace/CustomSmartViewsModal";
import {
  matchesCustomSmartViewNote,
  useCustomSmartViews,
} from "../lib/customSmartViews";
import {
  AlignLeft,
  Archive,
  ArrowDown,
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
  Columns2,
  Columns3,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  FolderInput,
  FolderOpen,
  FolderPlus,
  FolderTree,
  GripVertical,
  Home,
  LayoutGrid,
  LayoutTemplate,
  Library,
  Link2,
  ListChecks,
  Lock,
  MoreHorizontal,
  MoreVertical,
  Network,
  PanelRight,
  Pencil,
  Pin,
  Plus,
  Search,
  SlidersHorizontal,
  Sparkles,
  StickyNote,
  Table2,
  Tag,
  Trash2,
  WrapText,
  X,
} from "lucide-react";
import {
  applyBulkTagUpdate,
  TagChipEditor,
  type TagChipMode,
} from "../components/shared/TagChipEditor";
import {
  BulkBarButton,
  BulkEditFieldRow,
  UnifiedBulkBar,
  UnifiedBulkEditModal,
  UnifiedBulkTagPopover,
} from "../components/shared/UnifiedBulkBar";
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
import type { NotesInspectorTab } from "../components/notes/NotesReaderInspector";
import {
  DEFAULT_NOTES_SIDEBAR_WIDTH,
  MAX_NOTES_SIDEBAR_WIDTH,
  MIN_NOTES_SIDEBAR_WIDTH,
  NotesLeftSidebar,
  NotesScope,
  NotesWorkspaceTree,
} from "../components/notes/NotesLeftSidebar";
import {
  SingleTabStrip,
  type SingleTabDisplayItem,
} from "../components/workspace/SingleTabStrip";
import {
  NewTabHubModal,
  type NewTabHubItem,
  type NewTabHubQuickAction,
} from "../components/workspace/NewTabHubModal";
import { MobileTreeDrawer } from "../components/workspace/MobileTreeDrawer";
import {
  EmptyTabsPickerPage,
  type EmptyPickerFolderCard,
  type EmptyPickerQuickAction,
  type EmptyPickerRecentCard,
} from "../components/workspace/EmptyTabsPickerPage";
import {
  canTabGoBack,
  canTabGoForward,
  createSingleTab,
  generateSingleTabId,
  getActiveDestination,
  pushDestinationToTab,
  reorderSingleTabs,
  stepTabHistory,
  type SingleTabRecord,
} from "../components/workspace/singleTabTypes";
import { NotesQuickSwitcherModal } from "../components/notes/NotesQuickSwitcherModal";
import { NotebooksSmartCanvas } from "../components/notes/NotebooksSmartCanvas";
import { NoteSpaceCanvas } from "../components/notes/NoteSpaceCanvas";
import {
  NoteSpaceModal,
  type NoteSpaceDraftSubmit,
} from "../components/notes/NoteSpaceModal";
import {
  DEFAULT_LIST_COLOR,
  LIST_COLOR_SWATCHES,
  normalizeHexColor,
} from "../lib/listSpaceUtils";
import type { NoteSearchHighlightRequest } from "../components/notes/searchHighlightExtension";
import { TimelineNotesCanvas } from "../components/notes/TimelineNotesCanvas";
import { NoteGridCard } from "../components/notes/NoteGridCard";
import {
  NoteListRow,
  type NoteRowBookColInfo,
  type NoteRowListColInfo,
  type TableSecondColMode,
} from "../components/notes/NoteListRow";
import { NoteTabEditor } from "../components/notes/NoteTabEditor";
import { NotebookSplitWorkspace } from "../components/notes/NotebookSplitWorkspace";
import { NotesGlobalDisplayModal } from "../components/notes/NotesGlobalDisplayModal";
import { NotesMobileActionSheet } from "../components/notes/NotesMobileActionSheet";
import { NoteMoveDestinationModal } from "../components/notes/NoteMoveDestinationModal";
import { NoteTemplateModal } from "../components/notes/NoteTemplateModal";
import {
  DisplayDotButton,
  ExpandableRowSearch,
  UnifiedHeaderBreadcrumbRow,
  UnifiedViewHeaderBlock,
} from "../components/workspace/UnifiedWorkspaceChrome";
import { BottomSheet } from "../components/ui/BottomSheet";
import { ResponsivePopoverSheet } from "../components/ui/ResponsivePopoverSheet";
import type { TimestampFieldFocus } from "../components/TimestampsModal";
import type { NoteTemplateDef } from "../utils/noteTemplates";
import { useWorkspace } from "../context/WorkspaceContext";
import {
  buildNotebookChildrenMap,
  extractAllNoteEdges,
  getNoteAncestorChain,
  getNoteDescendantIds,
  getNotebookAncestorChain,
  getNotebookDescendantIds,
  wouldCreateNotebookCycle,
  wouldCreateParentCycle,
} from "../lib/noteGraphUtils";
import {
  resolveNoteSpace,
  resolveSpaceOrNotebookIcon,
} from "../lib/noteSpaceUtils";
import {
  BookNoteLink,
  BookRecord,
  ContextMenuRecord,
  Entry,
  ListCollection,
  ListItem,
  NoteJumpRequest,
  NoteNotebook,
  NoteSpace,
  NoteStatus,
} from "../types";
import {
  formatCompactDayHeading,
  isVisibleOnTimeline,
  toLocalDateKey,
} from "../utils/date";
import { BACK_PRIORITY, useBackHandler } from "../utils/androidBackNav";
import { VIEW_PREFERENCE_SYNC_EVENT } from "../utils/viewPreferences";
import { clearNoteWidthOverrides } from "../utils/readerDisplayPrefs";
import {
  useContactBodiesSearchCache,
  useListItemBodiesSearchCache,
  useNoteBodiesSearchCache,
} from "../lib/bodyStore";
import {
  getCachedNoteWordCount,
  getNoteEffectiveMeta,
} from "../lib/notePreviewCache";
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
type NotesViewMode = "grid" | "list" | "split";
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

const SPACE_STATUS_LABELS: Record<NoteStatus, string> = {
  inbox: "Inbox",
  draft: "Draft",
  active: "Active",
  evergreen: "Evergreen",
  archived: "Archived",
};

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
const DEFAULT_VIEW_MODE_STORAGE_KEY = "kanso_notes_default_view_mode_v1";
const VISIBLE_PROPS_STORAGE_KEY = "kanso_notes_visible_props_v1";
const LEGACY_PROPS_BY_SCOPE_STORAGE_KEY = "kanso_notes_props_by_scope_v1";
const GROUP_BY_BY_SCOPE_STORAGE_KEY = "kanso_notes_group_by_scope_v1";
const ALL_NOTES_SHELF_COLLAPSED_KEY = "kanso_notes_all_shelf_collapsed_v1";
const NOTEBOOK_INCLUDE_NESTED_KEY = "kanso_notes_include_nested_v1";
const SUB_NB_CARD_SIZE_KEY = "kanso_notes_sub_nb_card_size_v1";
const SUB_NB_WRAP_TITLE_KEY = "kanso_notes_sub_nb_wrap_title_v1";
const SIDEBAR_WIDTH_KEY = "kanso_notes_sidebar_width_v1";
const SIDEBAR_COLLAPSED_KEY = "kanso_notes_sidebar_collapsed_v1";
const CONN_OPEN_KEY = "kanso_notes_conn_open_v1";
const CONN_MODE_KEY = "kanso_notes_conn_mode_v1";

type SubNotebookCardSize = "default" | "large" | "xl";
const INSPECTOR_TAB_KEY = "kanso_notes_inspector_tab_v1";
const WORKSPACE_STATE_STORAGE_KEY = "kanso_notes_workspace_state_v1";
const SINGLE_TABS_STORAGE_KEY = "kanso_notes_single_tabs_v2";
const NOTES_BATCH_SIZE = 48;

type NotesDestination =
  | { kind: "scope"; scope: NotesScope; drilledParentId?: string | null }
  | { kind: "note"; noteId: string };

interface PersistedNotesSingleTabState {
  tabs: SingleTabRecord<NotesDestination>[];
  activeTabId: string | null;
  overviewScope: NotesScope;
  overviewDrilledParentId: string | null;
}

function isValidNotesScope(raw: unknown): raw is NotesScope {
  if (!raw || typeof raw !== "object") return false;
  const candidate = raw as {
    kind?: unknown;
    notebookId?: unknown;
    spaceId?: unknown;
  };
  if (
    candidate.kind === "all" ||
    candidate.kind === "notebooks" ||
    candidate.kind === "timeline" ||
    candidate.kind === "book_notes" ||
    candidate.kind === "list_notes" ||
    candidate.kind === "unfiled" ||
    candidate.kind === "archive"
  ) {
    return true;
  }
  if (
    candidate.kind === "space" &&
    typeof candidate.spaceId === "string" &&
    candidate.spaceId.length > 0
  ) {
    return true;
  }
  if (
    candidate.kind === "custom_smart" &&
    typeof (candidate as { smartViewId?: unknown }).smartViewId === "string" &&
    ((candidate as { smartViewId: string }).smartViewId.length > 0)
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
  if (a.kind === "space" && b.kind === "space") {
    return a.spaceId === b.spaceId;
  }
  return true;
}

function isValidNotesDestination(raw: unknown): raw is NotesDestination {
  if (!raw || typeof raw !== "object") return false;
  const cand = raw as {
    kind?: unknown;
    scope?: unknown;
    drilledParentId?: unknown;
    noteId?: unknown;
  };
  if (cand.kind === "note") {
    return typeof cand.noteId === "string" && cand.noteId.length > 0;
  }
  if (cand.kind === "scope") {
    return isValidNotesScope(cand.scope);
  }
  return false;
}

function isSameNotesDestination(a: NotesDestination, b: NotesDestination): boolean {
  if (a.kind !== b.kind) return false;
  if (a.kind === "note" && b.kind === "note") {
    return a.noteId === b.noteId;
  }
  if (a.kind === "scope" && b.kind === "scope") {
    return (
      isSameScope(a.scope, b.scope) &&
      (a.drilledParentId ?? null) === (b.drilledParentId ?? null)
    );
  }
  return false;
}

function loadPersistedNotesSingleTabState(): PersistedNotesSingleTabState {
  const defaultTab = createSingleTab<NotesDestination>({
    kind: "scope",
    scope: { kind: "all" },
  });
  const freshFallback: PersistedNotesSingleTabState = {
    tabs: [defaultTab],
    activeTabId: defaultTab.id,
    overviewScope: { kind: "all" },
    overviewDrilledParentId: null,
  };

  try {
    const rawV2 = localStorage.getItem(SINGLE_TABS_STORAGE_KEY);
    if (rawV2) {
      const parsed = JSON.parse(rawV2) as Partial<PersistedNotesSingleTabState>;
      const validTabs: SingleTabRecord<NotesDestination>[] = Array.isArray(parsed?.tabs)
        ? parsed.tabs
            .map((t): SingleTabRecord<NotesDestination> | null => {
              if (!t || typeof t !== "object" || typeof t.id !== "string" || !t.id) {
                return null;
              }
              const history = Array.isArray(t.history)
                ? t.history.filter(isValidNotesDestination)
                : [];
              if (history.length === 0) return null;
              const rawIdx =
                typeof t.historyIndex === "number" && Number.isFinite(t.historyIndex)
                  ? Math.floor(t.historyIndex)
                  : history.length - 1;
              return {
                id: t.id,
                history,
                historyIndex: Math.max(0, Math.min(rawIdx, history.length - 1)),
              };
            })
            .filter((t): t is SingleTabRecord<NotesDestination> => Boolean(t))
        : [];
      const overviewScope = isValidNotesScope(parsed?.overviewScope)
        ? parsed.overviewScope
        : { kind: "all" as const };
      const overviewDrilledParentId =
        typeof parsed?.overviewDrilledParentId === "string" &&
        parsed.overviewDrilledParentId
          ? parsed.overviewDrilledParentId
          : null;
      const activeTabId =
        typeof parsed?.activeTabId === "string" &&
        validTabs.some((t) => t.id === parsed.activeTabId)
          ? parsed.activeTabId
          : validTabs[0]?.id ?? null;
      return {
        tabs: validTabs,
        activeTabId,
        overviewScope,
        overviewDrilledParentId,
      };
    }

    // One-time migration from legacy v1 workspace state
    const rawLegacy = localStorage.getItem(WORKSPACE_STATE_STORAGE_KEY);
    if (rawLegacy) {
      const parsed = JSON.parse(rawLegacy) as {
        scope?: unknown;
        drilledParentId?: unknown;
        pinnedScopeKeys?: unknown;
        openTabIds?: unknown;
        activeTabId?: unknown;
      };
      const overviewScope: NotesScope = isValidNotesScope(parsed?.scope)
        ? parsed.scope
        : { kind: "all" };
      const overviewDrilledParentId =
        typeof parsed?.drilledParentId === "string" && parsed.drilledParentId
          ? parsed.drilledParentId
          : null;

      const migratedTabs: SingleTabRecord<NotesDestination>[] = [];
      let migratedActiveId: string | null = null;
      const legacyActive =
        typeof parsed?.activeTabId === "string" ? parsed.activeTabId : null;

      if (Array.isArray(parsed?.pinnedScopeKeys)) {
        for (const key of parsed.pinnedScopeKeys) {
          if (typeof key !== "string") continue;
          if (key.startsWith("nb:")) {
            const nbId = key.slice(3);
            if (nbId) {
              const tab = createSingleTab<NotesDestination>({
                kind: "scope",
                scope: { kind: "notebook", notebookId: nbId },
              });
              migratedTabs.push(tab);
              if (legacyActive === key) migratedActiveId = tab.id;
            }
          } else if (key.startsWith("sp:")) {
            const spId = key.slice(3);
            if (spId) {
              const tab = createSingleTab<NotesDestination>({
                kind: "scope",
                scope: { kind: "space", spaceId: spId },
              });
              migratedTabs.push(tab);
              if (legacyActive === key) migratedActiveId = tab.id;
            }
          }
        }
      }

      if (Array.isArray(parsed?.openTabIds)) {
        for (const id of parsed.openTabIds) {
          if (typeof id !== "string" || !id) continue;
          const tab = createSingleTab<NotesDestination>({
            kind: "note",
            noteId: id,
          });
          migratedTabs.push(tab);
          if (legacyActive === id) migratedActiveId = tab.id;
        }
      }

      if (migratedTabs.length === 0) {
        const initTab = createSingleTab<NotesDestination>({
          kind: "scope",
          scope: overviewScope,
          drilledParentId: overviewDrilledParentId,
        });
        return {
          tabs: [initTab],
          activeTabId: initTab.id,
          overviewScope,
          overviewDrilledParentId,
        };
      }

      return {
        tabs: migratedTabs,
        activeTabId: migratedActiveId ?? migratedTabs[0]?.id ?? null,
        overviewScope,
        overviewDrilledParentId,
      };
    }

    return freshFallback;
  } catch {
    return freshFallback;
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

function hasNotesDragMime(types: readonly string[]): boolean {
  return (
    types.includes("application/x-kanso-note-id") ||
    types.includes("application/x-kanso-note-ids")
  );
}

function extractNotesDragIds(
  e: React.DragEvent,
  fallbackId?: string | null,
  fallbackIds?: string[],
): string[] {
  const rawMulti = e.dataTransfer.getData("application/x-kanso-note-ids");
  if (rawMulti) {
    try {
      const parsed = JSON.parse(rawMulti);
      if (Array.isArray(parsed)) {
        const cleaned = parsed.filter(
          (id): id is string => typeof id === "string" && id.length > 0,
        );
        if (cleaned.length > 0) return cleaned;
      }
    } catch {
      // Ignore malformed JSON
    }
  }
  const single = e.dataTransfer.getData("application/x-kanso-note-id") || fallbackId;
  if (single) {
    if (fallbackIds && fallbackIds.length > 1 && fallbackIds.includes(single)) {
      return fallbackIds;
    }
    return [single];
  }
  return [];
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
  moveNoteHandlerRef?: React.MutableRefObject<((noteId: string) => void) | null>;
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
  moveNoteHandlerRef,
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
    addNoteSpace,
    updateNoteSpace,
    deleteNoteSpace,
    reorderNoteSpaces,
    addItemToNoteSpace,
    reorderNoteEntries,
    toggleAiChatNoteLink,
  } = useWorkspace();

  const notebooks = useMemo(
    () => workspace.noteNotebooks || [],
    [workspace.noteNotebooks],
  );
  const spaces = useMemo(
    () => workspace.noteSpaces || [],
    [workspace.noteSpaces],
  );

  const initialTabState = useMemo(loadPersistedNotesSingleTabState, []);

  const [tabs, setTabs] = useState<SingleTabRecord<NotesDestination>[]>(
    initialTabState.tabs,
  );
  const [activeTabId, setActiveTabId] = useState<string | null>(
    initialTabState.activeTabId,
  );
  const [overviewScope, setOverviewScope] = useState<NotesScope>(
    initialTabState.overviewScope,
  );
  const [overviewDrilledParentId, setOverviewDrilledParentId] = useState<
    string | null
  >(initialTabState.overviewDrilledParentId);
  const [mobileTreeDrawerOpen, setMobileTreeDrawerOpen] = useState(false);
  const [mobileRootPickerOpen, setMobileRootPickerOpen] = useState(false);
  const [newTabHubOpen, setNewTabHubOpen] = useState(false);
  const [focusedNoteId, setFocusedNoteId] = useState<string | null>(() => {
    const initTab =
      initialTabState.tabs.find((t) => t.id === initialTabState.activeTabId) ??
      initialTabState.tabs[0];
    const dest = getActiveDestination(initTab);
    return dest?.kind === "note" ? dest.noteId : null;
  });

  const tabsRef = useRef(tabs);
  tabsRef.current = tabs;
  const activeTabIdRef = useRef(activeTabId);
  activeTabIdRef.current = activeTabId;
  const overviewScopeRef = useRef(overviewScope);
  overviewScopeRef.current = overviewScope;
  const overviewDrilledParentIdRef = useRef(overviewDrilledParentId);
  overviewDrilledParentIdRef.current = overviewDrilledParentId;
  const searchHighlightNonceRef = useRef(1);
  const [searchHighlightRequest, setSearchHighlightRequest] =
    useState<NoteSearchHighlightRequest | null>(null);
  const handleClearSearchHighlight = useCallback((nonce: number) => {
    setSearchHighlightRequest((prev) =>
      prev && prev.nonce === nonce ? null : prev,
    );
  }, []);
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
  const [defaultViewMode, setDefaultViewMode] = useState<NotesViewMode>(() => {
    try {
      const saved = localStorage.getItem(DEFAULT_VIEW_MODE_STORAGE_KEY);
      if (saved === "list" || saved === "split" || saved === "grid") {
        return saved;
      }
    } catch {
      // Ignore
    }
    return "grid";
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
  const [subNotebookCardSize, setSubNotebookCardSize] =
    useState<SubNotebookCardSize>(() => {
      try {
        const raw = localStorage.getItem(SUB_NB_CARD_SIZE_KEY);
        if (raw === "large" || raw === "xl" || raw === "default") return raw;
      } catch {
        // Ignore
      }
      return "default";
    });
  const [subNotebookWrapTitle, setSubNotebookWrapTitle] = useState<boolean>(
    () => {
      try {
        return localStorage.getItem(SUB_NB_WRAP_TITLE_KEY) === "1";
      } catch {
        return false;
      }
    },
  );
  const updateSubNotebookCardSize = useCallback((next: SubNotebookCardSize) => {
    setSubNotebookCardSize(next);
    try {
      localStorage.setItem(SUB_NB_CARD_SIZE_KEY, next);
    } catch {
      // Ignore
    }
  }, []);
  const toggleSubNotebookWrapTitle = useCallback(() => {
    setSubNotebookWrapTitle((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SUB_NB_WRAP_TITLE_KEY, next ? "1" : "0");
      } catch {
        // Ignore
      }
      return next;
    });
  }, []);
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
  const mainScrollRef = useRef<HTMLDivElement | null>(null);
  const loadMoreSentinelRef = useRef<HTMLDivElement | null>(null);
  const [notebookLinkedFilter, setNotebookLinkedFilter] = useState<
    "all" | "books" | "lists"
  >("all");
  const [displayPopoverOpen, setDisplayPopoverOpen] = useState(false);
  const [headerMoreOpen, setHeaderMoreOpen] = useState(false);
  const [spaceNewNotePickerOpen, setSpaceNewNotePickerOpen] = useState(false);
  const [newNoteMenuOpen, setNewNoteMenuOpen] = useState(false);
  const [openColumnMenu, setOpenColumnMenu] = useState<{
    tableKey: string;
    col: TableColumnKey;
  } | null>(null);
  const [openTablePropsMenuKey, setOpenTablePropsMenuKey] = useState<
    string | null
  >(null);
  const displayPopoverRef = useRef<HTMLDivElement | null>(null);
  const headerMoreRef = useRef<HTMLDivElement | null>(null);
  const spaceNewNotePickerRef = useRef<HTMLDivElement | null>(null);
  const newNoteMenuRef = useRef<HTMLDivElement | null>(null);

  // Extra UX states: Quick Switcher, Multi-select Bulk Actions, Keyboard Nav, Back/Forward History, Notebook Card Menu
  const [quickSwitcherOpen, setQuickSwitcherOpen] = useState(false);
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedNoteIds, setSelectedNoteIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [bulkTagOpen, setBulkTagOpen] = useState(false);
  const [bulkEditOpen, setBulkEditOpen] = useState(false);
  const [bulkEditState, setBulkEditState] = useState<{
    applyTags: boolean;
    tags: string[];
    tagsMode: TagChipMode;
    applyPin: boolean;
    pinned: boolean;
    applyArchive: boolean;
    archive: boolean;
  }>({
    applyTags: false,
    tags: [],
    tagsMode: "add",
    applyPin: false,
    pinned: true,
    applyArchive: false,
    archive: true,
  });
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

  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window !== "undefined" ? window.innerWidth >= 1024 : true,
  );

  useEffect(() => {
    if (
      typeof window === "undefined" ||
      typeof window.matchMedia !== "function"
    ) {
      return;
    }
    const mq = window.matchMedia("(min-width: 1024px)");
    const handleViewportChange = () => {
      setIsDesktop(mq.matches);
      if (mq.matches) {
        setMobileTreeDrawerOpen(false);
        setMobileRootPickerOpen(false);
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
  const [inspectorTab, setInspectorTab] = useState<NotesInspectorTab>(() => {
    try {
      const saved = localStorage.getItem(INSPECTOR_TAB_KEY);
      return saved === "connections" || saved === "subpages" || saved === "outline"
        ? saved
        : "outline";
    } catch {
      return "outline";
    }
  });
  const [splitPreviewNoteId, setSplitPreviewNoteId] = useState<string | null>(
    null,
  );

  const [branchPrompt, setBranchPrompt] =
    useState<NoteBranchActionPrompt | null>(null);

  const [notebookModal, setNotebookModal] = useState<{
    mode: "create" | "edit";
    notebook?: NoteNotebook;
    name: string;
    icon: string;
    color?: string;
    parentId: string | null;
  } | null>(null);
  const [notebookColorHexDraft, setNotebookColorHexDraft] = useState("");
  const [spaceModal, setSpaceModal] = useState<{
    mode: "create" | "edit";
    space?: NoteSpace;
  } | null>(null);

  const [iconPickerTarget, setIconPickerTarget] = useState<{
    noteId: string;
    anchorKey: string;
  } | null>(null);
  const [templateModalOpen, setTemplateModalOpen] = useState(false);
  const [globalDisplayOpen, setGlobalDisplayOpen] = useState(false);
  const [moveModalNoteIds, setMoveModalNoteIds] = useState<string[] | null>(null);
  const [mobileActionNoteId, setMobileActionNoteId] = useState<string | null>(null);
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
  const activeDragNoteIdsRef = useRef<string[]>([]);
  const activeDragNotebookIdRef = useRef<string | null>(null);
  const noteElRefs = useRef<Map<string, HTMLElement>>(new Map());
  const notebookTabRefs = useRef<Map<string, HTMLElement>>(new Map());
  const gridRef = useRef<HTMLDivElement>(null);

  const [draggingNoteId, setDraggingNoteId] = useState<string | null>(null);
  const [noteDropTarget, setNoteDropTarget] = useState<{
    noteId: string;
    position: "before" | "after" | "nest";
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
    activeDragNoteIdsRef.current = [];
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
      localStorage.setItem(DEFAULT_VIEW_MODE_STORAGE_KEY, defaultViewMode);
    } catch {
      // Ignore
    }
  }, [defaultViewMode]);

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
    try {
      localStorage.setItem(INSPECTOR_TAB_KEY, inspectorTab);
    } catch {
      // Ignore
    }
  }, [inspectorTab]);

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

  // Reset deleted notebook or space references across overviewScope
  useEffect(() => {
    if (
      overviewScope.kind === "notebook" &&
      !notebooks.some((nb) => nb.id === overviewScope.notebookId)
    ) {
      setOverviewScope({ kind: "all" });
      setOverviewDrilledParentId(null);
    }
    if (
      overviewScope.kind === "space" &&
      !spaces.some((sp) => sp.id === overviewScope.spaceId)
    ) {
      setOverviewScope({ kind: "all" });
      setOverviewDrilledParentId(null);
    }
  }, [notebooks, spaces, overviewScope]);

  const notebookMap = useMemo(() => {
    const map = new Map<string, NoteNotebook>();
    notebooks.forEach((nb) => map.set(nb.id, nb));
    return map;
  }, [notebooks]);

  const spaceMap = useMemo(() => {
    const map = new Map<string, NoteSpace>();
    spaces.forEach((sp) => map.set(sp.id, sp));
    return map;
  }, [spaces]);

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

  // Reconcile single tabs & split pane with live notes/notebooks/spaces
  useEffect(() => {
    const isDestValid = (dest: NotesDestination): boolean => {
      if (dest.kind === "note") return anyNoteById.has(dest.noteId);
      if (dest.scope.kind === "notebook") {
        return notebookMap.has(dest.scope.notebookId);
      }
      if (dest.scope.kind === "space") {
        return spaceMap.has(dest.scope.spaceId);
      }
      return true;
    };

    if (overviewDrilledParentId && !noteById.has(overviewDrilledParentId)) {
      setOverviewDrilledParentId(null);
    }

    setTabs((prev) => {
      let changed = false;
      const nextTabs: SingleTabRecord<NotesDestination>[] = [];

      for (const tab of prev) {
        const mappedHistory: NotesDestination[] = [];
        let newIdx = tab.historyIndex;

        for (let i = 0; i < tab.history.length; i++) {
          const item = tab.history[i];
          if (isDestValid(item)) {
            if (
              item.kind === "scope" &&
              item.drilledParentId &&
              !noteById.has(item.drilledParentId)
            ) {
              changed = true;
              mappedHistory.push({ kind: "scope", scope: item.scope });
            } else {
              mappedHistory.push(item);
            }
          } else {
            changed = true;
            if (i <= tab.historyIndex) {
              newIdx -= 1;
            }
          }
        }

        if (mappedHistory.length === 0) {
          changed = true;
          continue;
        }

        const clampedIdx = Math.max(0, Math.min(newIdx, mappedHistory.length - 1));
        if (clampedIdx !== tab.historyIndex || mappedHistory.length !== tab.history.length) {
          changed = true;
        }
        nextTabs.push({
          ...tab,
          history: mappedHistory,
          historyIndex: clampedIdx,
        });
      }

      if (!changed) return prev;
      return nextTabs;
    });
  }, [anyNoteById, noteById, notebookMap, spaceMap, overviewDrilledParentId]);

  const activeTab = useMemo(() => {
    if (tabs.length === 0) return null;
    return (activeTabId ? tabs.find((t) => t.id === activeTabId) : null) ?? tabs[0];
  }, [tabs, activeTabId]);

  useEffect(() => {
    if (tabs.length === 0) {
      if (activeTabId !== null) setActiveTabId(null);
      return;
    }
    if (!activeTabId || !tabs.some((t) => t.id === activeTabId)) {
      setActiveTabId(tabs[0].id);
    }
  }, [tabs, activeTabId]);

  const activeDest = useMemo(() => getActiveDestination(activeTab), [activeTab]);

  const activeTabNote = useMemo(
    () =>
      activeDest?.kind === "note"
        ? anyNoteById.get(activeDest.noteId) ?? null
        : null,
    [activeDest, anyNoteById],
  );

  // Keep focused note in sync with active canvas note tab (for connection map)
  useEffect(() => {
    if (activeTabNote) {
      setFocusedNoteId(activeTabNote.id);
    }
  }, [activeTabNote]);

  // Persist local-only single-tab state (NOT synced via GitHub Gist)
  useEffect(() => {
    try {
      const payload: PersistedNotesSingleTabState = {
        tabs,
        activeTabId,
        overviewScope,
        overviewDrilledParentId,
      };
      localStorage.setItem(SINGLE_TABS_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage failures
    }
  }, [tabs, activeTabId, overviewScope, overviewDrilledParentId]);

  const openNoteIdsSet = useMemo(() => {
    const set = new Set<string>();
    for (const tab of tabs) {
      const dest = getActiveDestination(tab);
      if (dest?.kind === "note") set.add(dest.noteId);
    }
    return set;
  }, [tabs]);

  const openTabIds = useMemo(() => Array.from(openNoteIdsSet), [openNoteIdsSet]);

  // Strict canvas-only active markers for left sidebar & mobile drawer
  const hasOpenTabs = tabs.length > 0;
  const showMobileRootPicker = !isDesktop && hasOpenTabs && mobileRootPickerOpen;
  const showEmptyPicker = !hasOpenTabs || showMobileRootPicker;
  const activeCanvasNoteId = !showEmptyPicker && activeTabNote ? activeTabNote.id : null;
  const isScopeActiveOnCanvas = !showEmptyPicker && hasOpenTabs && !activeTabNote;

  const effectiveScope: NotesScope = useMemo(() => {
    if (activeDest?.kind === "scope") return activeDest.scope;
    if (!activeTab) return overviewScope;
    return { kind: "all" };
  }, [activeDest, activeTab, overviewScope]);

  const drilledParentId: string | null = useMemo(() => {
    if (activeDest?.kind === "scope") return activeDest.drilledParentId ?? null;
    if (!activeTab) return overviewDrilledParentId;
    return null;
  }, [activeDest, activeTab, overviewDrilledParentId]);

  const { views: customSmartViews } = useCustomSmartViews("notes");
  const [customSmartViewsModalState, setCustomSmartViewsModalState] = useState<{
    open: boolean;
    editId?: string | null;
  }>({ open: false, editId: null });
  const activeCustomSmartView = useMemo(
    () =>
      effectiveScope.kind === "custom_smart"
        ? customSmartViews.find((v) => v.id === effectiveScope.smartViewId) || null
        : null,
    [effectiveScope, customSmartViews],
  );

  const currentViewScopeKey = drilledParentId
    ? `page:${drilledParentId}`
    : effectiveScope.kind === "notebook"
      ? `nb:${effectiveScope.notebookId}`
      : effectiveScope.kind === "space"
        ? `sp:${effectiveScope.spaceId}`
        : effectiveScope.kind === "custom_smart"
          ? `csv:${effectiveScope.smartViewId}`
          : `sv:${effectiveScope.kind}`;

  const rawSavedViewMode =
    viewModeByScope[currentViewScopeKey] ?? defaultViewMode;
  const viewMode: NotesViewMode =
    rawSavedViewMode === "list"
      ? "list"
      : rawSavedViewMode === "split"
        ? "split"
        : "grid";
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
    if (effectiveScope.kind === "notebooks" || effectiveScope.kind === "space")
      return [];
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
    if (effectiveScope.kind === "custom_smart") {
      if (!activeCustomSmartView) return [];
      return [...nonTimelineNotes, ...archivedNotes].filter((n) =>
        matchesCustomSmartViewNote(activeCustomSmartView, n, notebookMap),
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
    activeCustomSmartView,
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
    activeTabNote || connOpenDesktop || mobileConnOpen,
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
          const aWords = getCachedNoteWordCount(a, noteBodiesMap);
          const bWords = getCachedNoteWordCount(b, noteBodiesMap);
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

  const handleUpdateNoteContentById = useCallback(
    (noteId: string, nextHtml: string, targetTitle: string) => {
      updateEntry(noteId, { content: nextHtml });
      pushToast(`Linked "${targetTitle}"`, "success");
    },
    [updateEntry, pushToast],
  );

  const effectiveViewMode: NotesViewMode =
    !isDesktop && viewMode === "split" ? "grid" : viewMode;

  const isSplitNotesViewActive =
    isDesktop &&
    viewMode === "split" &&
    effectiveScope.kind !== "notebooks" &&
    effectiveScope.kind !== "space" &&
    effectiveScope.kind !== "timeline" &&
    (filteredNotes.length > 0 ||
      effectiveScope.kind === "notebook" ||
      effectiveScope.kind === "all");

  const effectiveSplitPreviewNote = useMemo(() => {
    if (!isSplitNotesViewActive || filteredNotes.length === 0) return null;
    if (splitPreviewNoteId) {
      const match = filteredNotes.find((n) => n.id === splitPreviewNoteId);
      if (match) return match;
    }
    return filteredNotes[0];
  }, [isSplitNotesViewActive, filteredNotes, splitPreviewNoteId]);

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

  const navigateNotesTab = useCallback(
    (
      destination: NotesDestination,
      options?: { newTab?: boolean; activate?: boolean },
    ) => {
      const currTabs = tabsRef.current;
      const currActiveId = activeTabIdRef.current;

      if (options?.newTab) {
        const nextTab = createSingleTab(destination);
        const shouldActivate = options.activate ?? true;
        setTabs((prev) => [...prev, nextTab]);
        if (shouldActivate) {
          setMobileRootPickerOpen(false);
          setActiveTabId(nextTab.id);
          if (destination.kind === "note") {
            setFocusedNoteId(destination.noteId);
          } else {
            setFocusedRowIndex(-1);
          }
        }
        return;
      }

      if (currTabs.length === 0) {
        const firstTab = createSingleTab(destination);
        setMobileRootPickerOpen(false);
        setTabs([firstTab]);
        setActiveTabId(firstTab.id);
        if (destination.kind === "note") {
          setFocusedNoteId(destination.noteId);
        } else {
          setFocusedRowIndex(-1);
        }
        return;
      }

      const targetTabId =
        currActiveId && currTabs.some((t) => t.id === currActiveId)
          ? currActiveId
          : currTabs[0].id;

      setTabs((prev) =>
        prev.map((tab) =>
          tab.id === targetTabId
            ? pushDestinationToTab(tab, destination, isSameNotesDestination)
            : tab,
        ),
      );
      setMobileRootPickerOpen(false);
      setActiveTabId(targetTabId);
      if (destination.kind === "note") {
        setFocusedNoteId(destination.noteId);
      } else {
        setFocusedRowIndex(-1);
      }
    },
    [],
  );

  const handleSelectScope = useCallback(
    (
      nextScope: NotesScope,
      options?: { preview?: boolean; newTab?: boolean; activate?: boolean },
    ) => {
      navigateNotesTab(
        { kind: "scope", scope: nextScope, drilledParentId: null },
        {
          newTab: options?.newTab,
          activate: options?.activate ?? true,
        },
      );
    },
    [navigateNotesTab],
  );

  const handleJumpToBrowserScope = useCallback(
    (
      targetScope: NotesScope,
      options?: { newTab?: boolean; preview?: boolean },
    ) => {
      navigateNotesTab(
        { kind: "scope", scope: targetScope, drilledParentId: null },
        {
          newTab: options?.newTab,
          activate: true,
        },
      );
    },
    [navigateNotesTab],
  );

  const handleOpenNoteById = useCallback(
    (
      noteId: string,
      options?: {
        newTab?: boolean;
        activate?: boolean;
        preview?: boolean;
        preserveSearchHighlight?: boolean;
      },
    ) => {
      if (!anyNoteById.has(noteId)) return;
      if (!options?.preserveSearchHighlight) {
        setSearchHighlightRequest(null);
      }
      navigateNotesTab(
        { kind: "note", noteId },
        {
          newTab: options?.newTab,
          activate: options?.newTab ? (options.activate ?? false) : true,
        },
      );
    },
    [anyNoteById, navigateNotesTab],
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

    if (noteJumpRequest.scope) {
      handleSelectScope(noteJumpRequest.scope, {
        newTab: noteJumpRequest.newTab,
        activate: true,
      });
      return;
    }

    const targetNoteId = noteJumpRequest.noteId;
    if (!targetNoteId || !anyNoteById.has(targetNoteId)) {
      pushToast("Linked note no longer exists", "neutral");
      return;
    }

    const hasSearchHighlight = Boolean(
      noteJumpRequest.searchHighlight?.query.trim(),
    );
    if (hasSearchHighlight && noteJumpRequest.searchHighlight) {
      const nextNonce = searchHighlightNonceRef.current++;
      setSearchHighlightRequest({
        noteId: targetNoteId,
        query: noteJumpRequest.searchHighlight.query,
        targetMatchIndex: noteJumpRequest.searchHighlight.targetMatchIndex,
        targetSnippetText: noteJumpRequest.searchHighlight.targetSnippetText,
        targetSnippetOrdinal:
          noteJumpRequest.searchHighlight.targetSnippetOrdinal,
        nonce: nextNonce,
      });
    } else {
      setSearchHighlightRequest(null);
    }

    handleOpenNoteById(targetNoteId, {
      newTab: noteJumpRequest.newTab ?? tabsRef.current.length > 0,
      activate: true,
      preserveSearchHighlight: hasSearchHighlight,
    });
  }, [
    noteJumpRequest,
    anyNoteById,
    pushToast,
    handleOpenNoteById,
    handleSelectScope,
  ]);

  const handleCloseTab = useCallback((tabId: string) => {
    const closingTab = tabsRef.current.find((t) => t.id === tabId);
    const closingDest = getActiveDestination(closingTab);
    if (closingDest?.kind === "note") {
      setSearchHighlightRequest((prev) =>
        prev && prev.noteId === closingDest.noteId ? null : prev,
      );
    }
    setTabs((prev) => {
      const idx = prev.findIndex((t) => t.id === tabId);
      if (idx === -1) return prev;
      const next = prev.filter((t) => t.id !== tabId);
      if (next.length === 0) {
        setMobileRootPickerOpen(false);
      }
      if (activeTabIdRef.current === tabId) {
        const fallback = next[idx] ?? next[idx - 1] ?? null;
        setActiveTabId(fallback?.id ?? null);
      }
      return next;
    });
  }, []);

  const handleCloseOtherTabs = useCallback((keepTabId: string) => {
    setTabs((prev) => prev.filter((t) => t.id === keepTabId));
    setActiveTabId(keepTabId);
  }, []);

  const handleCloseAllTabs = useCallback(() => {
    setMobileRootPickerOpen(false);
    setTabs([]);
    setActiveTabId(null);
    setOverviewScope({ kind: "all" });
    setOverviewDrilledParentId(null);
  }, []);

  const handleDuplicateTab = useCallback((tabId: string) => {
    setTabs((prev) => {
      const idx = prev.findIndex((t) => t.id === tabId);
      if (idx === -1) return prev;
      const src = prev[idx];
      const copy: SingleTabRecord<NotesDestination> = {
        id: generateSingleTabId(),
        history: [...src.history],
        historyIndex: src.historyIndex,
      };
      setMobileRootPickerOpen(false);
      setActiveTabId(copy.id);
      return [...prev.slice(0, idx + 1), copy, ...prev.slice(idx + 1)];
    });
  }, []);

  const canGoBack = canTabGoBack(activeTab);
  const canGoForward = canTabGoForward(activeTab);

  const handleGoBack = useCallback(() => {
    const currTab = activeTab;
    if (!currTab || !canTabGoBack(currTab)) return;
    setTabs((prev) =>
      prev.map((t) => (t.id === currTab.id ? stepTabHistory(t, -1) : t)),
    );
  }, [activeTab]);

  const handleGoForward = useCallback(() => {
    const currTab = activeTab;
    if (!currTab || !canTabGoForward(currTab)) return;
    setTabs((prev) =>
      prev.map((t) => (t.id === currTab.id ? stepTabHistory(t, 1) : t)),
    );
  }, [activeTab]);

  useBackHandler(Boolean(notebookCardMenu), BACK_PRIORITY.POPOVER, () => {
    setNotebookCardMenu(null);
  });
  useBackHandler(displayPopoverOpen, BACK_PRIORITY.POPOVER, () => {
    setDisplayPopoverOpen(false);
  });
  useBackHandler(headerMoreOpen, BACK_PRIORITY.POPOVER, () => {
    setHeaderMoreOpen(false);
  });
  useBackHandler(spaceNewNotePickerOpen, BACK_PRIORITY.POPOVER, () => {
    setSpaceNewNotePickerOpen(false);
  });
  useBackHandler(newNoteMenuOpen, BACK_PRIORITY.POPOVER, () => {
    setNewNoteMenuOpen(false);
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
  useBackHandler(Boolean(spaceModal), BACK_PRIORITY.MODAL, () => {
    setSpaceModal(null);
  });
  useBackHandler(templateModalOpen, BACK_PRIORITY.MODAL, () => {
    setTemplateModalOpen(false);
  });
  useBackHandler(globalDisplayOpen, BACK_PRIORITY.MODAL, () => {
    setGlobalDisplayOpen(false);
  });
  useBackHandler(quickSwitcherOpen, BACK_PRIORITY.MODAL, () => {
    setQuickSwitcherOpen(false);
  });
  useBackHandler(Boolean(moveModalNoteIds), BACK_PRIORITY.MODAL, () => {
    setMoveModalNoteIds(null);
  });

  useBackHandler(mobileConnOpen, BACK_PRIORITY.SHEET, () => {
    setMobileConnOpen(false);
  });
  useBackHandler(Boolean(mobileActionNoteId), BACK_PRIORITY.SHEET, () => {
    setMobileActionNoteId(null);
  });

  useBackHandler(selectionMode, BACK_PRIORITY.SUBSCREEN, () => {
    setSelectionMode(false);
    setSelectedNoteIds(new Set());
  });
  useBackHandler(
    hasOpenTabs && !showMobileRootPicker,
    BACK_PRIORITY.SUBSCREEN,
    () => {
      if (canGoBack) {
        handleGoBack();
        return true;
      }
      setMobileRootPickerOpen(true);
      return true;
    },
  );

  const handleReorderSingleTabs = useCallback(
    (draggedId: string, targetId: string, position: "before" | "after") => {
      setTabs((prev) => reorderSingleTabs(prev, draggedId, targetId, position));
    },
    [],
  );

  const handleCreateNoteDirect = useCallback(
    (options?: {
      notebookId?: string | null;
      parentId?: string | null;
      title?: string;
      syncToTimeline?: boolean;
      newTab?: boolean;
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
      navigateNotesTab(
        { kind: "note", noteId: created.id },
        { newTab: options?.newTab ?? false, activate: true },
      );
      return created;
    },
    [addNotePage, workspace.settings.defaultNoteTimelineSync, navigateNotesTab],
  );

  const handleDuplicateNote = useCallback(
    (note: Entry) => {
      const copy = duplicateNotePage(note.id);
      if (copy) {
        setFocusedNoteId(copy.id);
        navigateNotesTab(
          { kind: "note", noteId: copy.id },
          { newTab: true, activate: true },
        );
      }
    },
    [duplicateNotePage, navigateNotesTab],
  );

  const handleNestNoteUnderParent = useCallback(
    (draggedNoteIdsInput: string | string[], newParentId: string | null) => {
      const requestedIds = Array.from(
        new Set(
          Array.isArray(draggedNoteIdsInput)
            ? draggedNoteIdsInput
            : [draggedNoteIdsInput],
        ),
      ).filter(Boolean);
      if (requestedIds.length === 0) return;

      const validRoots = requestedIds.filter(
        (id) => !newParentId || !wouldCreateParentCycle(id, newParentId, allNotes),
      );
      if (validRoots.length === 0) {
        pushToast("Cannot move a note inside its own sub-page", "neutral");
        return;
      }

      const parentNote = newParentId ? noteById.get(newParentId) : null;
      const targetNotebookPatch = parentNote
        ? { notebookId: parentNote.notebookId ?? null }
        : {};

      const allDescendantIds = new Set<string>();
      for (const rootId of validRoots) {
        for (const descId of getNoteDescendantIds(rootId, allNotes)) {
          if (!validRoots.includes(descId)) {
            allDescendantIds.add(descId);
          }
        }
      }

      validRoots.forEach((id) => {
        updateEntry(id, {
          parentId: newParentId,
          ...targetNotebookPatch,
        });
      });

      if (parentNote) {
        allDescendantIds.forEach((descId) => {
          updateEntry(descId, targetNotebookPatch);
        });
      }

      if (validRoots.length === 1) {
        pushToast(
          parentNote
            ? `Nested under "${parentNote.title || "Untitled Note"}"`
            : "Moved to top level",
          "success",
        );
      } else {
        pushToast(
          parentNote
            ? `Nested ${validRoots.length} notes under "${parentNote.title || "Untitled Note"}"`
            : `Moved ${validRoots.length} notes to top level`,
          "success",
        );
      }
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
      noteIdsInput: string | string[],
      targetNotebookId: string | null,
      options?: { clearParent?: boolean },
    ) => {
      const requestedIds = Array.from(
        new Set(Array.isArray(noteIdsInput) ? noteIdsInput : [noteIdsInput]),
      ).filter(Boolean);
      if (requestedIds.length === 0) return;

      const rootNotes = requestedIds
        .map((id) => anyNoteById.get(id))
        .filter((n): n is Entry => Boolean(n));
      if (rootNotes.length === 0) return;

      const movedSubtreeIds = new Set<string>();
      for (const root of rootNotes) {
        movedSubtreeIds.add(root.id);
        for (const descId of getNoteDescendantIds(root.id, allNotes)) {
          movedSubtreeIds.add(descId);
        }
      }

      let updatedSubPagesCount = 0;
      for (const noteId of movedSubtreeIds) {
        const note = anyNoteById.get(noteId);
        if (!note) continue;
        const parentAlsoMoved = Boolean(
          note.parentId && movedSubtreeIds.has(note.parentId),
        );
        const patch: Partial<Entry> = { notebookId: targetNotebookId };
        if (!parentAlsoMoved) {
          if (options?.clearParent) {
            patch.parentId = null;
          } else if (note.parentId) {
            const parent = noteById.get(note.parentId);
            if (!parent || (parent.notebookId ?? null) !== targetNotebookId) {
              patch.parentId = null;
            }
          }
        } else {
          updatedSubPagesCount += 1;
        }
        updateEntry(noteId, patch);
      }

      const targetLabel =
        targetNotebookId === null
          ? "Unfiled"
          : notebookMap.get(targetNotebookId)?.name || "notebook";
      if (rootNotes.length === 1) {
        const subSuffix =
          updatedSubPagesCount > 0
            ? ` (with ${updatedSubPagesCount} sub-page${updatedSubPagesCount === 1 ? "" : "s"})`
            : "";
        pushToast(
          targetNotebookId === null
            ? `Moved note to Unfiled${subSuffix}`
            : `Moved to "${targetLabel}"${subSuffix}`,
          "success",
        );
      } else {
        pushToast(
          targetNotebookId === null
            ? `Moved ${rootNotes.length} notes to Unfiled`
            : `Moved ${rootNotes.length} notes to "${targetLabel}"`,
          "success",
        );
      }
    },
    [allNotes, anyNoteById, noteById, notebookMap, updateEntry, pushToast],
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
        pushToast("Switched to Manual order", "neutral");
      }
    },
    [filteredNotes, allNotes, customNoteOrderCompare, reorderNoteEntries, sortBy, pushToast],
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
      noteTarget: { noteId: string; position: "before" | "after" | "nest" } | null;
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
      const selectedSet = selectedNoteIdsRef.current;
      const dragIds =
        selectedSet.has(activeNoteId) && selectedSet.size > 1
          ? Array.from(selectedSet)
          : [activeNoteId];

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
          const canNest =
            !note.archived &&
            dragIds.every(
              (id) =>
                id !== note.id && !wouldCreateParentCycle(id, note.id, allNotes),
            );
          const ratio = singleCol
            ? (clientY - rect.top) / Math.max(rect.height, 1)
            : (clientX - rect.left) / Math.max(rect.width, 1);
          const position: "before" | "after" | "nest" =
            canNest && ratio >= 0.28 && ratio <= 0.72
              ? "nest"
              : ratio < 0.5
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
    [filteredNotes, isSingleColumnGrid, allNotes],
  );

  const activeNotebook =
    effectiveScope.kind === "notebook"
      ? notebookMap.get(effectiveScope.notebookId) || null
      : null;

  const activeSpace =
    effectiveScope.kind === "space"
      ? spaceMap.get(effectiveScope.spaceId) || null
      : null;

  const activeSpaceResolved = useMemo(() => {
    if (!activeSpace) return null;
    return resolveNoteSpace({
      space: activeSpace,
      notebooks,
      notebookMap,
      allNotes,
    });
  }, [activeSpace, notebooks, notebookMap, allNotes]);

  const activeSpaceOrderedNotebooks = useMemo(() => {
    if (!activeSpaceResolved) return [];
    const ordered: Array<{ nb: NoteNotebook; depth: number }> = [];
    const seen = new Set<string>();
    const walk = (list: NoteNotebook[], depth: number) => {
      for (const nb of list) {
        if (
          seen.has(nb.id) ||
          !activeSpaceResolved.includedNotebookIds.has(nb.id)
        ) {
          continue;
        }
        seen.add(nb.id);
        ordered.push({ nb, depth });
        const children = (notebookChildrenMap.get(nb.id) || []).filter((c) =>
          activeSpaceResolved.includedNotebookIds.has(c.id),
        );
        walk(children, depth + 1);
      }
    };
    walk(activeSpaceResolved.entryNotebooks, 0);
    return ordered;
  }, [activeSpaceResolved, notebookChildrenMap]);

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
      navigateNotesTab(
        { kind: "note", noteId: created.id },
        { newTab: false, activate: true },
      );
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
    const normalizedColor = notebookModal.color
      ? normalizeHexColor(notebookModal.color) || undefined
      : undefined;
    if (notebookModal.mode === "create") {
      const created = addNoteNotebook(
        notebookModal.name.trim(),
        notebookModal.icon,
        notebookModal.parentId ?? null,
        normalizedColor,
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
        color: normalizedColor,
        parentId: notebookModal.parentId ?? null,
      });
    }
    setNotebookModal(null);
  };

  const handleDeleteNotebook = (nb: NoteNotebook) => {
    deleteNoteNotebook(nb.id);
    if (effectiveScope.kind === "notebook" && effectiveScope.notebookId === nb.id) {
      handleSelectScope({ kind: "all" });
    }
  };

  const handleSaveSpaceModal = (draft: NoteSpaceDraftSubmit) => {
    if (!spaceModal) return;
    if (spaceModal.mode === "create") {
      const created = addNoteSpace(draft);
      handleSelectScope({ kind: "space", spaceId: created.id });
    } else if (spaceModal.space) {
      updateNoteSpace(spaceModal.space.id, draft);
    }
    setSpaceModal(null);
  };

  const handleDeleteSpace = (sp: NoteSpace) => {
    deleteNoteSpace(sp.id);
    if (effectiveScope.kind === "space" && effectiveScope.spaceId === sp.id) {
      handleSelectScope({ kind: "all" });
    }
  };

  const handleAddItemToSpace = useCallback(
    (spaceId: string, payload: { notebookId?: string; noteIds?: string[] }) => {
      const target = spaceMap.get(spaceId);
      addItemToNoteSpace(spaceId, payload);
      if (target) {
        if (payload.notebookId) {
          const nb = notebookMap.get(payload.notebookId);
          pushToast(
            `Added "${nb?.name || "Notebook"}" to ${target.name}`,
            "success",
          );
        } else if (payload.noteIds && payload.noteIds.length > 0) {
          pushToast(
            payload.noteIds.length === 1
              ? `Pinned page to ${target.name}`
              : `Pinned ${payload.noteIds.length} pages to ${target.name}`,
            "success",
          );
        }
      }
    },
    [spaceMap, notebookMap, addItemToNoteSpace, pushToast],
  );

  const handleUnpinNoteFromSpace = useCallback(
    (spaceId: string, noteId: string) => {
      const target = spaceMap.get(spaceId);
      if (!target) return;
      updateNoteSpace(spaceId, {
        pinnedNoteIds: (target.pinnedNoteIds || []).filter(
          (id) => id !== noteId,
        ),
      });
    },
    [spaceMap, updateNoteSpace],
  );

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
    setBulkTagOpen(false);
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
    if (moveNoteHandlerRef) {
      moveNoteHandlerRef.current = (noteId: string) => {
        setMoveModalNoteIds([noteId]);
      };
    }
    return () => {
      if (selectNoteHandlerRef) selectNoteHandlerRef.current = null;
      if (isSelectedNoteRef) isSelectedNoteRef.current = null;
      if (moveNoteHandlerRef) moveNoteHandlerRef.current = null;
    };
  }, [selectNoteHandlerRef, isSelectedNoteRef, moveNoteHandlerRef, selectedNoteIds]);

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

  const handleBulkApplyTags = useCallback(
    (nextTags: string[], mode: TagChipMode) => {
      const ids = Array.from(selectedNoteIds);
      if (ids.length === 0) return;
      if (mode !== "replace" && nextTags.length === 0) return;
      ids.forEach((id) => {
        const note = anyNoteById.get(id);
        if (!note) return;
        const updated = applyBulkTagUpdate(note.tags, nextTags, mode);
        updateEntry(id, { tags: updated });
      });
      const verb =
        mode === "add"
          ? `Added ${nextTags.length} tag${nextTags.length === 1 ? "" : "s"}`
          : mode === "remove"
            ? `Removed ${nextTags.length} tag${nextTags.length === 1 ? "" : "s"}`
            : nextTags.length === 0
              ? "Cleared tags"
              : "Replaced tags";
      pushToast(`${verb} on ${ids.length} notes`, "success");
      setBulkTagOpen(false);
    },
    [selectedNoteIds, anyNoteById, updateEntry, pushToast],
  );

  const handleBulkTogglePin = useCallback(() => {
    const ids = Array.from(selectedNoteIds);
    if (ids.length === 0) return;
    const allPinned = ids.every((id) => Boolean(anyNoteById.get(id)?.pinned));
    const nextPinned = !allPinned;
    ids.forEach((id) => updateEntry(id, { pinned: nextPinned }));
    pushToast(
      `${nextPinned ? "Pinned" : "Unpinned"} ${ids.length} notes`,
      "success",
    );
  }, [selectedNoteIds, anyNoteById, updateEntry, pushToast]);

  const handleApplyBulkEdit = useCallback(() => {
    const ids = Array.from(selectedNoteIds);
    if (ids.length === 0) return;
    ids.forEach((id) => {
      const note = anyNoteById.get(id);
      if (!note) return;
      const patch: Partial<{ tags: string[]; pinned: boolean }> = {};
      if (bulkEditState.applyTags) {
        patch.tags = applyBulkTagUpdate(
          note.tags,
          bulkEditState.tags,
          bulkEditState.tagsMode,
        );
      }
      if (bulkEditState.applyPin) {
        patch.pinned = bulkEditState.pinned;
      }
      if (Object.keys(patch).length > 0) {
        updateEntry(id, patch);
      }
      if (bulkEditState.applyArchive) {
        archiveNotePage(id, bulkEditState.archive, "promote");
      }
    });
    pushToast(`Updated ${ids.length} notes`, "success");
    setBulkEditOpen(false);
    clearSelection();
  }, [
    selectedNoteIds,
    anyNoteById,
    bulkEditState,
    updateEntry,
    archiveNotePage,
    pushToast,
    clearSelection,
  ]);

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

  const expandedTotalNotesCount = useMemo(() => {
    if (effectiveScope.kind === "list_notes") {
      return groupedListNotes.reduce(
        (sum, group) =>
          collapsedGroups[`list:${group.key}`] ? sum : sum + group.notes.length,
        0,
      );
    }
    if (effectiveScope.kind === "book_notes") {
      return groupedBookNotes.reduce(
        (sum, group) =>
          collapsedGroups[`book:${group.key}`] ? sum : sum + group.notes.length,
        0,
      );
    }
    let total = noteSections.reduce((sum, sec) => {
      const isCollapsed = Boolean(sec.label) && Boolean(collapsedGroups[sec.key]);
      return isCollapsed ? sum : sum + sec.notes.length;
    }, 0);
    if (isNotebookSplitMode) {
      if (
        notebookLinkedFilter !== "lists" &&
        !collapsedGroups["nb:book-notes"]
      ) {
        total += notebookBookNotes.length;
      }
      if (
        notebookLinkedFilter !== "books" &&
        !collapsedGroups["nb:list-notes"]
      ) {
        total += notebookListNotes.length;
      }
    }
    return total;
  }, [
    effectiveScope.kind,
    groupedListNotes,
    groupedBookNotes,
    noteSections,
    collapsedGroups,
    isNotebookSplitMode,
    notebookLinkedFilter,
    notebookBookNotes.length,
    notebookListNotes.length,
  ]);

  const hasMoreVisibleNotes = visibleLimit < expandedTotalNotesCount;
  const expandedTotalNotesCountRef = useRef(expandedTotalNotesCount);
  expandedTotalNotesCountRef.current = expandedTotalNotesCount;
  const hasMoreVisibleNotesRef = useRef(hasMoreVisibleNotes);
  hasMoreVisibleNotesRef.current = hasMoreVisibleNotes;

  useEffect(() => {
    if (!hasMoreVisibleNotes || activeTabNote) return;
    const sentinel = loadMoreSentinelRef.current;
    if (!sentinel || typeof IntersectionObserver === "undefined") return;
    const root = mainScrollRef.current;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisibleLimit((prev) =>
            prev < expandedTotalNotesCountRef.current
              ? prev + NOTES_BATCH_SIZE
              : prev,
          );
        }
      },
      { root, rootMargin: "420px 0px" },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [
    hasMoreVisibleNotes,
    expandedTotalNotesCount,
    activeTabNote,
  ]);

  const handleMainScroll = useCallback((e: React.UIEvent<HTMLDivElement>) => {
    if (!hasMoreVisibleNotesRef.current) return;
    const el = e.currentTarget;
    if (el.scrollHeight - el.scrollTop - el.clientHeight < 520) {
      setVisibleLimit((prev) =>
        prev < expandedTotalNotesCountRef.current
          ? prev + NOTES_BATCH_SIZE
          : prev,
      );
    }
  }, []);

  const noteLinkMetaMap = useMemo(() => {
    const wikiNeighbors = new Map<string, Set<string>>();
    const wikiEdges = extractAllNoteEdges(allNotes, {
      wikilink: true,
      hierarchy: false,
      tag: false,
    });
    for (const edge of wikiEdges) {
      let srcSet = wikiNeighbors.get(edge.source);
      if (!srcSet) {
        srcSet = new Set();
        wikiNeighbors.set(edge.source, srcSet);
      }
      srcSet.add(edge.target);

      let tgtSet = wikiNeighbors.get(edge.target);
      if (!tgtSet) {
        tgtSet = new Set();
        wikiNeighbors.set(edge.target, tgtSet);
      }
      tgtSet.add(edge.source);
    }

    const result = new Map<
      string,
      {
        totalLinksCount: number;
        linkSummaryTooltip?: string;
        bookColInfo: NoteRowBookColInfo | null;
        listColInfo: NoteRowListColInfo | null;
      }
    >();

    const allWithArchived = [...allNotes, ...archivedNotes];
    for (const note of allWithArchived) {
      const wikiCount = wikiNeighbors.get(note.id)?.size ?? 0;
      const bookCount = note.bookLink ? 1 : 0;
      const listLinks = note.listItemLinks || [];
      const listCount = listLinks.length;
      const totalLinksCount = wikiCount + bookCount + listCount;

      const summaryParts: string[] = [];
      if (wikiCount > 0) {
        summaryParts.push(
          `${wikiCount} ${wikiCount === 1 ? "note link" : "note links"}`,
        );
      }
      if (bookCount > 0) {
        summaryParts.push("1 book link");
      }
      if (listCount > 0) {
        summaryParts.push(
          `${listCount} ${listCount === 1 ? "list link" : "list links"}`,
        );
      }

      let bookColInfo: NoteRowBookColInfo | null = null;
      if (note.bookLink) {
        const liveBook = note.bookLink.bookId
          ? bookById.get(note.bookLink.bookId) ?? null
          : null;
        bookColInfo = {
          bookTitle:
            liveBook?.title || note.bookLink.bookTitle || "Untitled Book",
          locationLabel: note.bookLink.locationLabel || "",
          canJump: Boolean(liveBook),
          jumpPayload: liveBook
            ? {
                bookId: liveBook.id,
                bookTitle: liveBook.title,
                bookAuthor: liveBook.author,
                bookFormat: liveBook.format,
                unitIndex: note.bookLink.unitIndex,
                scrollRatio: note.bookLink.scrollRatio,
                locationLabel: note.bookLink.locationLabel,
              }
            : undefined,
        };
      }

      let listColInfo: NoteRowListColInfo | null = null;
      if (listLinks.length > 0) {
        const firstLink = listLinks[0];
        const liveItem = firstLink.listItemId
          ? listItemById.get(firstLink.listItemId) ?? null
          : null;
        const liveList = liveItem
          ? listById.get(liveItem.listId) ?? null
          : firstLink.listId
            ? listById.get(firstLink.listId) ?? null
            : null;
        listColInfo = {
          itemTitle:
            liveItem?.title || firstLink.itemTitle || "Untitled Item",
          listTitle: liveList?.title || firstLink.listTitle,
          extraCount: Math.max(0, listLinks.length - 1),
          jumpItemId: liveItem?.id,
        };
      }

      result.set(note.id, {
        totalLinksCount,
        linkSummaryTooltip:
          summaryParts.length > 0 ? summaryParts.join(" · ") : undefined,
        bookColInfo,
        listColInfo,
      });
    }

    return result;
  }, [allNotes, archivedNotes, bookById, listItemById, listById]);

  // Stable refs for memoized NoteGridCard & NoteListRow callbacks
  const allNotesRef = useRef(allNotes);
  allNotesRef.current = allNotes;
  const anyNoteByIdRef = useRef(anyNoteById);
  anyNoteByIdRef.current = anyNoteById;
  const selectionModeRef = useRef(selectionMode);
  selectionModeRef.current = selectionMode;
  const selectedNoteIdsRef = useRef(selectedNoteIds);
  selectedNoteIdsRef.current = selectedNoteIds;
  const isSingleColumnGridRef = useRef(isSingleColumnGrid);
  isSingleColumnGridRef.current = isSingleColumnGrid;
  const handleReorderNotesRef = useRef(handleReorderNotes);
  handleReorderNotesRef.current = handleReorderNotes;
  const handleNestNoteUnderParentRef = useRef(handleNestNoteUnderParent);
  handleNestNoteUnderParentRef.current = handleNestNoteUnderParent;
  const handleOpenNoteByIdRef = useRef(handleOpenNoteById);
  handleOpenNoteByIdRef.current = handleOpenNoteById;
  const handleSelectScopeRef = useRef(handleSelectScope);
  handleSelectScopeRef.current = handleSelectScope;
  const handleMoveNoteToNotebookRef = useRef(handleMoveNoteToNotebook);
  handleMoveNoteToNotebookRef.current = handleMoveNoteToNotebook;
  const resolveTouchDropRef = useRef(resolveTouchDrop);
  resolveTouchDropRef.current = resolveTouchDrop;

  const computeDropPositionForTarget = useCallback(
    (
      targetNoteId: string,
      dragIds: string[],
      rect: DOMRect,
      clientX: number,
      clientY: number,
      verticalAxis: boolean,
    ): "before" | "after" | "nest" => {
      const targetNote = anyNoteByIdRef.current.get(targetNoteId);
      const canNest =
        Boolean(targetNote && !targetNote.archived) &&
        dragIds.length > 0 &&
        dragIds.every(
          (id) =>
            id !== targetNoteId &&
            !wouldCreateParentCycle(id, targetNoteId, allNotesRef.current),
        );
      const ratio = verticalAxis
        ? (clientY - rect.top) / Math.max(rect.height, 1)
        : (clientX - rect.left) / Math.max(rect.width, 1);
      if (canNest && ratio >= 0.28 && ratio <= 0.72) {
        return "nest";
      }
      return ratio < 0.5 ? "before" : "after";
    },
    [],
  );

  const gripTouchDragRef = useRef<{
    noteId: string;
    pointerId: number;
    startX: number;
    startY: number;
    active: boolean;
  } | null>(null);

  const handleRegisterNoteEl = useCallback(
    (noteId: string, el: HTMLElement | null) => {
      if (el) {
        noteElRefs.current.set(noteId, el);
      } else {
        noteElRefs.current.delete(noteId);
      }
    },
    [],
  );

  const handleItemDragStart = useCallback(
    (noteId: string, e: React.DragEvent) => {
      const note = anyNoteByIdRef.current.get(noteId);
      if (note?.archived) return;
      const selectedSet = selectedNoteIdsRef.current;
      const dragIds =
        selectedSet.has(noteId) && selectedSet.size > 1
          ? Array.from(selectedSet)
          : [noteId];
      activeDragNoteIdRef.current = noteId;
      activeDragNoteIdsRef.current = dragIds;
      setDraggingNoteId(noteId);
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("application/x-kanso-note-id", noteId);
      e.dataTransfer.setData("text/plain", noteId);
      if (dragIds.length > 1) {
        e.dataTransfer.setData(
          "application/x-kanso-note-ids",
          JSON.stringify(dragIds),
        );
      }
    },
    [],
  );

  const handleGridCardDragOver = useCallback(
    (noteId: string, e: React.DragEvent<HTMLElement>) => {
      const draggedId = activeDragNoteIdRef.current;
      if (!draggedId || draggedId === noteId) return;
      const dragIds =
        activeDragNoteIdsRef.current.length > 0
          ? activeDragNoteIdsRef.current
          : [draggedId];
      if (dragIds.includes(noteId)) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = "move";
      const rect = e.currentTarget.getBoundingClientRect();
      const singleCol = isSingleColumnGridRef.current();
      const position = computeDropPositionForTarget(
        noteId,
        dragIds,
        rect,
        e.clientX,
        e.clientY,
        singleCol,
      );
      setNoteDropTarget((prev) =>
        prev?.noteId === noteId && prev.position === position
          ? prev
          : { noteId, position },
      );
    },
    [computeDropPositionForTarget],
  );

  const handleListRowDragOver = useCallback(
    (noteId: string, e: React.DragEvent<HTMLDivElement>) => {
      const draggedId = activeDragNoteIdRef.current;
      if (!draggedId || draggedId === noteId) return;
      const dragIds =
        activeDragNoteIdsRef.current.length > 0
          ? activeDragNoteIdsRef.current
          : [draggedId];
      if (dragIds.includes(noteId)) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = "move";
      const rect = e.currentTarget.getBoundingClientRect();
      const position = computeDropPositionForTarget(
        noteId,
        dragIds,
        rect,
        e.clientX,
        e.clientY,
        true,
      );
      setNoteDropTarget((prev) =>
        prev?.noteId === noteId && prev.position === position
          ? prev
          : { noteId, position },
      );
    },
    [computeDropPositionForTarget],
  );

  const handleItemDragLeave = useCallback(
    (noteId: string, e: React.DragEvent<HTMLElement>) => {
      if (!e.currentTarget.contains(e.relatedTarget as Node)) {
        setNoteDropTarget((prev) => (prev?.noteId === noteId ? null : prev));
      }
    },
    [],
  );

  const handleGridCardDrop = useCallback(
    (noteId: string, e: React.DragEvent<HTMLElement>) => {
      e.preventDefault();
      const draggedId =
        activeDragNoteIdRef.current || e.dataTransfer.getData("text/plain");
      if (!draggedId || draggedId === noteId) {
        clearAllDragStates();
        return;
      }
      let dragIds = activeDragNoteIdsRef.current;
      if (dragIds.length === 0) {
        const rawMulti = e.dataTransfer.getData("application/x-kanso-note-ids");
        if (rawMulti) {
          try {
            const parsed = JSON.parse(rawMulti);
            if (Array.isArray(parsed)) {
              dragIds = parsed.filter((id): id is string => typeof id === "string");
            }
          } catch {
            // ignore
          }
        }
        if (dragIds.length === 0) dragIds = [draggedId];
      }
      if (dragIds.includes(noteId)) {
        clearAllDragStates();
        return;
      }
      const rect = e.currentTarget.getBoundingClientRect();
      const singleCol = isSingleColumnGridRef.current();
      const position = computeDropPositionForTarget(
        noteId,
        dragIds,
        rect,
        e.clientX,
        e.clientY,
        singleCol,
      );
      if (position === "nest") {
        handleNestNoteUnderParentRef.current(dragIds, noteId);
      } else {
        handleReorderNotesRef.current(draggedId, noteId, position);
      }
      clearAllDragStates();
    },
    [clearAllDragStates, computeDropPositionForTarget],
  );

  const handleListRowDrop = useCallback(
    (noteId: string, e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      const draggedId =
        activeDragNoteIdRef.current || e.dataTransfer.getData("text/plain");
      if (!draggedId || draggedId === noteId) {
        clearAllDragStates();
        return;
      }
      let dragIds = activeDragNoteIdsRef.current;
      if (dragIds.length === 0) {
        const rawMulti = e.dataTransfer.getData("application/x-kanso-note-ids");
        if (rawMulti) {
          try {
            const parsed = JSON.parse(rawMulti);
            if (Array.isArray(parsed)) {
              dragIds = parsed.filter((id): id is string => typeof id === "string");
            }
          } catch {
            // ignore
          }
        }
        if (dragIds.length === 0) dragIds = [draggedId];
      }
      if (dragIds.includes(noteId)) {
        clearAllDragStates();
        return;
      }
      const rect = e.currentTarget.getBoundingClientRect();
      const position = computeDropPositionForTarget(
        noteId,
        dragIds,
        rect,
        e.clientX,
        e.clientY,
        true,
      );
      if (position === "nest") {
        handleNestNoteUnderParentRef.current(dragIds, noteId);
      } else {
        handleReorderNotesRef.current(draggedId, noteId, position);
      }
      clearAllDragStates();
    },
    [clearAllDragStates, computeDropPositionForTarget],
  );

  const handleItemClick = useCallback(
    (noteId: string, e: React.MouseEvent) => {
      if (selectionModeRef.current || e.shiftKey) {
        e.preventDefault();
        toggleNoteSelection(noteId);
        return;
      }
      handleOpenNoteByIdRef.current(noteId, {
        newTab: e.ctrlKey || e.metaKey,
      });
    },
    [toggleNoteSelection],
  );

  const handleItemDoubleClick = useCallback(
    (noteId: string, e: React.MouseEvent) => {
      if (selectionModeRef.current || e.shiftKey) return;
      e.stopPropagation();
      handleOpenNoteByIdRef.current(noteId, { preview: false });
    },
    [],
  );

  const handleItemContextMenu = useCallback(
    (note: Entry, e: React.MouseEvent) => {
      e.preventDefault();
      setFocusedNoteId(note.id);
      onOpenContextMenu({ kind: "entry", entry: note }, e);
    },
    [onOpenContextMenu],
  );

  const handleOpenMobileNoteSheet = useCallback((note: Entry) => {
    setFocusedNoteId(note.id);
    setMobileActionNoteId(note.id);
  }, []);

  const handleToggleItemIconPicker = useCallback(
    (noteId: string, anchorKey: string) => {
      setIconPickerTarget((prev) =>
        prev?.noteId === noteId && prev.anchorKey === anchorKey
          ? null
          : { noteId, anchorKey },
      );
    },
    [],
  );

  const handleCloseItemIconPicker = useCallback(() => {
    setIconPickerTarget(null);
  }, []);

  const handleSetDrilledParent = useCallback(
    (noteId: string | null) => {
      if (tabsRef.current.length === 0) {
        setOverviewDrilledParentId(noteId);
        return;
      }
      navigateNotesTab({
        kind: "scope",
        scope: effectiveScope,
        drilledParentId: noteId,
      });
    },
    [effectiveScope, navigateNotesTab],
  );

  const handleDrillParentNote = useCallback(
    (noteId: string) => {
      handleSetDrilledParent(noteId);
    },
    [handleSetDrilledParent],
  );

  const handleRestoreArchivedNote = useCallback(
    (noteId: string) => {
      archiveNotePage(noteId, false, "promote");
    },
    [archiveNotePage],
  );

  const handleDeleteArchivedNote = useCallback(
    (noteId: string) => {
      deleteNotePage(noteId, "promote");
    },
    [deleteNotePage],
  );

  const handleGripPointerDown = useCallback(
    (noteId: string, e: React.PointerEvent<HTMLDivElement>) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      e.stopPropagation();
      gripTouchDragRef.current = {
        noteId,
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        active: false,
      };
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if capture unsupported
      }
    },
    [],
  );

  const handleGripPointerMove = useCallback(
    (noteId: string, e: React.PointerEvent<HTMLDivElement>) => {
      const state = gripTouchDragRef.current;
      if (!state || state.noteId !== noteId || state.pointerId !== e.pointerId) {
        return;
      }
      const dx = e.clientX - state.startX;
      const dy = e.clientY - state.startY;
      if (!state.active) {
        if (Math.hypot(dx, dy) < 6) return;
        state.active = true;
        activeDragNoteIdRef.current = noteId;
        setDraggingNoteId(noteId);
      }
      const resolved = resolveTouchDropRef.current(
        e.clientX,
        e.clientY,
        noteId,
      );
      setNoteDropTarget(resolved.noteTarget);
      setNoteFileDropTargetId(resolved.notebookTargetId);
    },
    [],
  );

  const handleGripPointerUp = useCallback(
    (noteId: string, e: React.PointerEvent<HTMLDivElement>) => {
      const state = gripTouchDragRef.current;
      if (!state || state.noteId !== noteId || state.pointerId !== e.pointerId) {
        return;
      }
      const wasActive = state.active;
      gripTouchDragRef.current = null;
      if (wasActive) {
        const resolved = resolveTouchDropRef.current(
          e.clientX,
          e.clientY,
          noteId,
        );
        if (resolved.notebookTargetId) {
          const selectedSet = selectedNoteIdsRef.current;
          const targetNotes =
            selectedSet.has(noteId) && selectedSet.size > 1
              ? Array.from(selectedSet)
              : noteId;
          handleMoveNoteToNotebookRef.current(
            targetNotes,
            resolved.notebookTargetId === "__unfiled__"
              ? null
              : resolved.notebookTargetId,
            { clearParent: true },
          );
        } else if (resolved.noteTarget) {
          if (resolved.noteTarget.position === "nest") {
            const selectedSet = selectedNoteIdsRef.current;
            const targetNotes =
              selectedSet.has(noteId) && selectedSet.size > 1
                ? Array.from(selectedSet)
                : [noteId];
            handleNestNoteUnderParentRef.current(
              targetNotes,
              resolved.noteTarget.noteId,
            );
          } else {
            handleReorderNotesRef.current(
              noteId,
              resolved.noteTarget.noteId,
              resolved.noteTarget.position,
            );
          }
        }
      }
      clearAllDragStates();
    },
    [clearAllDragStates],
  );

  const handleSelectNotebookFromRow = useCallback(
    (notebookId: string, _preview: boolean) => {
      handleSelectScopeRef.current({ kind: "notebook", notebookId });
    },
    [],
  );

  const handleToggleTagFromRow = useCallback((tag: string) => {
    setSelectedTag((prev) => (prev === tag ? "all" : tag));
  }, []);

  const handleTogglePinFromRow = useCallback(
    (noteId: string, pinned: boolean) => {
      updateEntry(noteId, { pinned });
    },
    [updateEntry],
  );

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
      if (matchesActionShortcut(e, "viewQuickSwitcher")) {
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
      mobileTreeDrawerOpen ||
      newTabHubOpen ||
      quickSwitcherOpen ||
      notebookModal ||
      spaceModal ||
      templateModalOpen ||
      globalDisplayOpen ||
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
    mobileTreeDrawerOpen,
    newTabHubOpen,
    quickSwitcherOpen,
    notebookModal,
    spaceModal,
    templateModalOpen,
    globalDisplayOpen,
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
      !spaceNewNotePickerOpen &&
      !newNoteMenuOpen &&
      !openColumnMenu &&
      !openTablePropsMenuKey
    ) {
      return;
    }
    const onDown = (e: MouseEvent) => {
      const target = e.target as Element | null;
      if (
        isDesktop &&
        displayPopoverOpen &&
        !displayPopoverRef.current?.contains(target)
      ) {
        setDisplayPopoverOpen(false);
      }
      if (headerMoreOpen && !headerMoreRef.current?.contains(target)) {
        setHeaderMoreOpen(false);
      }
      if (
        spaceNewNotePickerOpen &&
        !spaceNewNotePickerRef.current?.contains(target)
      ) {
        setSpaceNewNotePickerOpen(false);
      }
      if (newNoteMenuOpen && !newNoteMenuRef.current?.contains(target)) {
        setNewNoteMenuOpen(false);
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
        setSpaceNewNotePickerOpen(false);
        setNewNoteMenuOpen(false);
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
    isDesktop,
    displayPopoverOpen,
    headerMoreOpen,
    spaceNewNotePickerOpen,
    newNoteMenuOpen,
    openColumnMenu,
    openTablePropsMenuKey,
  ]);

  useEffect(() => {
    setOpenColumnMenu(null);
    setOpenTablePropsMenuKey(null);
    setEditingHeaderNotebookId(null);
    setEditingHeaderTitle("");
    setHeaderIconPickerOpen(false);
    setSpaceNewNotePickerOpen(false);
    setNewNoteMenuOpen(false);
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

  const scopeTitle = activeSpace
    ? activeSpace.name
    : activeNotebook
      ? activeNotebook.name
      : effectiveScope.kind === "notebooks"
        ? "Notebooks"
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
                  : effectiveScope.kind === "custom_smart"
                    ? activeCustomSmartView?.name || "Smart View"
                    : "All Notes";

  const singleTabDisplayItems = useMemo<SingleTabDisplayItem[]>(() => {
    const parseDroppedIds = (dt: DataTransfer): string[] => {
      const rawMulti = dt.getData("application/x-kanso-note-ids");
      if (rawMulti) {
        try {
          const parsed = JSON.parse(rawMulti);
          if (Array.isArray(parsed)) {
            const cleaned = parsed.filter(
              (id): id is string => typeof id === "string" && id.length > 0,
            );
            if (cleaned.length > 0) return cleaned;
          }
        } catch {
          // Ignore malformed JSON
        }
      }
      const single =
        dt.getData("application/x-kanso-note-id") || activeDragNoteIdRef.current;
      if (single) {
        const multi = activeDragNoteIdsRef.current;
        if (multi.length > 1 && multi.includes(single)) return multi;
        return [single];
      }
      return [];
    };

    const stripNotePreview = (raw?: string): string | undefined => {
      if (!raw) return undefined;
      const cleaned = raw
        .replace(/<[^>]+>/g, " ")
        .replace(/[#*_`>~]+/g, " ")
        .replace(/\s+/g, " ")
        .trim();
      return cleaned ? cleaned.slice(0, 180) : undefined;
    };

    type Bucket = { count: number; lines: string[] };
    const pushBucket = (b: Bucket, title: string) => {
      b.count += 1;
      if (b.lines.length < 3 && title) b.lines.push(title);
    };
    const notebookBuckets = new Map<string, Bucket>();
    const allBucket: Bucket = { count: 0, lines: [] };
    const unfiledBucket: Bucket = { count: 0, lines: [] };
    const bookBucket: Bucket = { count: 0, lines: [] };
    const listBucket: Bucket = { count: 0, lines: [] };
    const timelineBucket: Bucket = { count: 0, lines: [] };
    const archiveBucket: Bucket = { count: 0, lines: [] };
    const hasScopeTab = tabs.some((t) => getActiveDestination(t)?.kind === "scope");
    if (hasScopeTab) {
      for (const note of anyNoteById.values()) {
        const label = note.title?.trim() || "Untitled Note";
        if (note.archived) {
          pushBucket(archiveBucket, label);
          continue;
        }
        pushBucket(allBucket, label);
        if (note.notebookId) {
          let nbBucket = notebookBuckets.get(note.notebookId);
          if (!nbBucket) {
            nbBucket = { count: 0, lines: [] };
            notebookBuckets.set(note.notebookId, nbBucket);
          }
          pushBucket(nbBucket, label);
        } else {
          pushBucket(unfiledBucket, label);
        }
        if (note.bookLink) pushBucket(bookBucket, label);
        if (note.listItemLinks && note.listItemLinks.length > 0) {
          pushBucket(listBucket, label);
        }
        if (note.syncToTimeline) pushBucket(timelineBucket, label);
      }
    }
    const formatNoteCount = (count: number) =>
      `${count} ${count === 1 ? "note" : "notes"}`;

    return tabs.map((tab): SingleTabDisplayItem => {
      const dest = getActiveDestination(tab);
      if (!dest) {
        return {
          tabId: tab.id,
          title: "All Notes",
          icon: <BookOpen className="w-3.5 h-3.5 opacity-80" />,
          previewLines: allBucket.lines,
          previewBadge: allBucket.count > 0 ? formatNoteCount(allBucket.count) : undefined,
        };
      }
      if (dest.kind === "note") {
        const n = anyNoteById.get(dest.noteId);
        const nb = n?.notebookId ? notebookMap.get(n.notebookId) : null;
        const parent = n?.parentId ? noteById.get(n.parentId) : null;
        return {
          tabId: tab.id,
          title: n?.title?.trim() || "Untitled Note",
          subtitle: parent
            ? parent.title || "Untitled Note"
            : nb?.name || (n?.archived ? "Archived" : undefined),
          icon: n?.icon ? (
            <NotePageIcon icon={n.icon} className="w-3.5 h-3.5" />
          ) : (
            <FileText className="w-3.5 h-3.5 opacity-80" />
          ),
          strikethrough: Boolean(n?.archived),
          previewText:
            n?.contentPreview?.trim() || stripNotePreview(n?.content),
          previewBadge:
            n?.wordCount && n.wordCount > 0 ? `${n.wordCount} words` : undefined,
        };
      }

      const drilled = dest.drilledParentId
        ? noteById.get(dest.drilledParentId)
        : null;
      const sc = dest.scope;
      if (sc.kind === "notebook") {
        const nb = notebookMap.get(sc.notebookId);
        const bucket = notebookBuckets.get(sc.notebookId);
        return {
          tabId: tab.id,
          title: nb?.name || "Notebook",
          subtitle: drilled ? drilled.title || "Untitled Note" : "Notebook",
          icon: (
            <DynamicIcon
              name={resolveNotebookIconName(nb?.icon)}
              className="w-3.5 h-3.5"
              style={{ color: "var(--accent)" }}
            />
          ),
          previewLines: bucket?.lines,
          previewBadge: bucket ? formatNoteCount(bucket.count) : undefined,
          dropTarget: {
            acceptsMimeTypes: [
              "application/x-kanso-note-id",
              "application/x-kanso-note-ids",
            ],
            onDropDataTransfer: (dt) => {
              const ids = parseDroppedIds(dt);
              clearAllDragStates();
              if (ids.length > 0) {
                handleMoveNoteToNotebook(ids.length === 1 ? ids[0] : ids, sc.notebookId, {
                  clearParent: true,
                });
              }
            },
          },
        };
      }
      if (sc.kind === "space") {
        const sp = spaceMap.get(sc.spaceId);
        return {
          tabId: tab.id,
          title: sp?.name || "Space",
          subtitle: "Space",
          icon: (
            <DynamicIcon
              name={resolveSpaceOrNotebookIcon(sp?.icon, "LayoutGrid")}
              className="w-3.5 h-3.5"
              style={{ color: "var(--accent)" }}
            />
          ),
          previewText: sp?.description?.trim() || undefined,
          dropTarget: {
            acceptsMimeTypes: [
              "application/x-kanso-note-id",
              "application/x-kanso-note-ids",
            ],
            onDropDataTransfer: (dt) => {
              const ids = parseDroppedIds(dt);
              clearAllDragStates();
              if (ids.length > 0) {
                handleAddItemToSpace(sc.spaceId, { noteIds: ids });
              }
            },
          },
        };
      }
      if (sc.kind === "unfiled") {
        return {
          tabId: tab.id,
          title: "Unfiled",
          subtitle: drilled ? drilled.title || "Untitled Note" : undefined,
          icon: <FolderOpen className="w-3.5 h-3.5 opacity-80" />,
          previewLines: unfiledBucket.lines,
          previewBadge: formatNoteCount(unfiledBucket.count),
          dropTarget: {
            acceptsMimeTypes: [
              "application/x-kanso-note-id",
              "application/x-kanso-note-ids",
            ],
            onDropDataTransfer: (dt) => {
              const ids = parseDroppedIds(dt);
              clearAllDragStates();
              if (ids.length > 0) {
                handleMoveNoteToNotebook(ids.length === 1 ? ids[0] : ids, null, {
                  clearParent: true,
                });
              }
            },
          },
        };
      }
      if (sc.kind === "notebooks") {
        return {
          tabId: tab.id,
          title: "Notebooks",
          icon: <FolderTree className="w-3.5 h-3.5 opacity-80" />,
          previewLines: Array.from(notebookMap.values())
            .slice(0, 3)
            .map((nb) => nb.name),
          previewBadge: `${notebookMap.size} ${notebookMap.size === 1 ? "notebook" : "notebooks"}`,
        };
      }
      if (sc.kind === "timeline") {
        return {
          tabId: tab.id,
          title: "Timeline",
          subtitle: drilled ? drilled.title || "Untitled Note" : undefined,
          icon: <CalendarDays className="w-3.5 h-3.5 opacity-80" />,
          previewLines: timelineBucket.lines,
          previewBadge: formatNoteCount(timelineBucket.count),
        };
      }
      if (sc.kind === "book_notes") {
        return {
          tabId: tab.id,
          title: "Book Notes",
          icon: <Library className="w-3.5 h-3.5 opacity-80" />,
          previewLines: bookBucket.lines,
          previewBadge: formatNoteCount(bookBucket.count),
        };
      }
      if (sc.kind === "list_notes") {
        return {
          tabId: tab.id,
          title: "From Lists",
          icon: <ListChecks className="w-3.5 h-3.5 opacity-80" />,
          previewLines: listBucket.lines,
          previewBadge: formatNoteCount(listBucket.count),
        };
      }
      if (sc.kind === "archive") {
        return {
          tabId: tab.id,
          title: "Archive",
          icon: <Archive className="w-3.5 h-3.5 opacity-80" />,
          previewLines: archiveBucket.lines,
          previewBadge: formatNoteCount(archiveBucket.count),
        };
      }
      if (sc.kind === "custom_smart") {
        const cv = customSmartViews.find((v) => v.id === sc.smartViewId);
        return {
          tabId: tab.id,
          title: cv?.name || "Smart View",
          icon: (
            <DynamicIcon
              name={cv?.icon || "FileText"}
              className="w-3.5 h-3.5 opacity-80"
            />
          ),
          previewLines: [],
          previewBadge: undefined,
        };
      }
      return {
        tabId: tab.id,
        title: "All Notes",
        subtitle: drilled ? drilled.title || "Untitled Note" : undefined,
        icon: <BookOpen className="w-3.5 h-3.5 opacity-80" />,
        previewLines: allBucket.lines,
        previewBadge: formatNoteCount(allBucket.count),
      };
    });
  }, [
    tabs,
    anyNoteById,
    notebookMap,
    noteById,
    spaceMap,
    clearAllDragStates,
    handleMoveNoteToNotebook,
    handleAddItemToSpace,
    customSmartViews,
  ]);

  const newTabHubQuickActions = useMemo<NewTabHubQuickAction[]>(
    () => [
      {
        id: "new-note",
        label: "New Note",
        icon: <Plus className="w-3.5 h-3.5" />,
        accent: true,
        onTrigger: () =>
          handleCreateNoteDirect({
            newTab: true,
            notebookId: activeNotebook ? activeNotebook.id : null,
            parentId: drilledParentNote ? drilledParentNote.id : null,
          }),
      },
      {
        id: "new-notebook",
        label: "New Notebook",
        icon: <FolderPlus className="w-3.5 h-3.5" />,
        onTrigger: () => {
          setNotebookColorHexDraft("");
          setNotebookModal({
            mode: "create",
            name: "",
            icon: "BookOpen",
            color: undefined,
            parentId: null,
          });
        },
      },
      {
        id: "new-template",
        label: "From Template",
        icon: <LayoutTemplate className="w-3.5 h-3.5" />,
        onTrigger: () => setTemplateModalOpen(true),
      },
    ],
    [handleCreateNoteDirect, activeNotebook, drilledParentNote],
  );

  const newTabHubSmartViews = useMemo<NewTabHubItem<NotesDestination>[]>(
    () => [
      {
        key: "sv-all",
        title: "All Notes",
        subtitle: `${nonTimelineNotes.length} notes`,
        icon: <BookOpen className="w-4 h-4" />,
        destination: { kind: "scope", scope: { kind: "all" } },
      },
      {
        key: "sv-notebooks",
        title: "Notebooks",
        subtitle: `${notebooks.length} notebooks`,
        icon: <FolderTree className="w-4 h-4" />,
        destination: { kind: "scope", scope: { kind: "notebooks" } },
      },
      {
        key: "sv-timeline",
        title: "Timeline Notes",
        subtitle: `${timelineNotes.length} notes`,
        icon: <CalendarDays className="w-4 h-4" />,
        destination: { kind: "scope", scope: { kind: "timeline" } },
      },
      {
        key: "sv-books",
        title: "Book Notes",
        subtitle: `${bookNotes.length} notes`,
        icon: <Library className="w-4 h-4" />,
        destination: { kind: "scope", scope: { kind: "book_notes" } },
      },
      {
        key: "sv-lists",
        title: "From Lists",
        subtitle: `${listNotes.length} notes`,
        icon: <ListChecks className="w-4 h-4" />,
        destination: { kind: "scope", scope: { kind: "list_notes" } },
      },
      {
        key: "sv-unfiled",
        title: "Unfiled",
        subtitle: `${notebookCounts.unfiled} notes`,
        icon: <FolderOpen className="w-4 h-4" />,
        destination: { kind: "scope", scope: { kind: "unfiled" } },
      },
      {
        key: "sv-archive",
        title: "Archive",
        subtitle: `${archivedNotes.length} archived`,
        icon: <Archive className="w-4 h-4" />,
        destination: { kind: "scope", scope: { kind: "archive" } },
      },
    ],
    [
      nonTimelineNotes.length,
      notebooks.length,
      timelineNotes.length,
      bookNotes.length,
      listNotes.length,
      notebookCounts.unfiled,
      archivedNotes.length,
    ],
  );

  const newTabHubContainers = useMemo<NewTabHubItem<NotesDestination>[]>(() => {
    const items: NewTabHubItem<NotesDestination>[] = [];
    for (const sp of spaces) {
      items.push({
        key: `sp-${sp.id}`,
        title: sp.name,
        subtitle: "Space",
        icon: (
          <DynamicIcon
            name={resolveSpaceOrNotebookIcon(sp.icon, "LayoutGrid")}
            className="w-4 h-4"
          />
        ),
        destination: { kind: "scope", scope: { kind: "space", spaceId: sp.id } },
      });
    }
    for (const nb of notebooks) {
      const count = notebookCounts.counts.get(nb.id) || 0;
      items.push({
        key: `nb-${nb.id}`,
        title: nb.name,
        subtitle: `${count} ${count === 1 ? "note" : "notes"}`,
        icon: (
          <DynamicIcon
            name={resolveNotebookIconName(nb.icon)}
            className="w-4 h-4"
          />
        ),
        destination: {
          kind: "scope",
          scope: { kind: "notebook", notebookId: nb.id },
        },
      });
    }
    return items;
  }, [spaces, notebooks, notebookCounts.counts]);

  const newTabHubRecentNotes = useMemo<NewTabHubItem<NotesDestination>[]>(() => {
    return [...allNotes]
      .sort(
        (a, b) =>
          new Date(b.updatedAt || b.createdAt).getTime() -
          new Date(a.updatedAt || a.createdAt).getTime(),
      )
      .map((n) => {
        const nb = n.notebookId ? notebookMap.get(n.notebookId) : null;
        return {
          key: `note-${n.id}`,
          title: n.title?.trim() || "Untitled Note",
          subtitle: nb?.name || "Unfiled",
          icon: n.icon ? (
            <NotePageIcon icon={n.icon} className="w-3.5 h-3.5" />
          ) : (
            <FileText className="w-3.5 h-3.5" />
          ),
          destination: { kind: "note", noteId: n.id },
        };
      });
  }, [allNotes, notebookMap]);

  const emptyPickerQuickActions = useMemo<EmptyPickerQuickAction[]>(
    () => [
      {
        id: "picker-new-note",
        label: "New Page",
        description: "Start writing in a new tab",
        icon: <Plus className="w-4 h-4" />,
        accent: true,
        onClick: () =>
          handleCreateNoteDirect({
            newTab: true,
            notebookId: null,
            parentId: null,
          }),
      },
      {
        id: "picker-template",
        label: "From Template",
        description: "Meeting, daily, or study",
        icon: <LayoutTemplate className="w-4 h-4" />,
        onClick: () => setTemplateModalOpen(true),
      },
      {
        id: "picker-new-notebook",
        label: "New Notebook",
        description: "Create a folder collection",
        icon: <FolderPlus className="w-4 h-4" />,
        onClick: () => {
          setNotebookColorHexDraft("");
          setNotebookModal({
            mode: "create",
            name: "",
            icon: "BookOpen",
            color: undefined,
            parentId: null,
          });
        },
      },
      {
        id: "picker-all-notes",
        label: "All Notes",
        description: `${nonTimelineNotes.length} pages`,
        icon: <BookOpen className="w-4 h-4" />,
        onClick: () =>
          handleSelectScope({ kind: "all" }, { newTab: true, activate: true }),
      },
    ],
    [handleCreateNoteDirect, nonTimelineNotes.length, handleSelectScope],
  );

  const emptyPickerFolders = useMemo<EmptyPickerFolderCard[]>(() => {
    const cards: EmptyPickerFolderCard[] = [];
    for (const sp of spaces) {
      cards.push({
        id: `space:${sp.id}`,
        title: sp.name,
        subtitle: "Space",
        icon: (
          <DynamicIcon
            name={resolveSpaceOrNotebookIcon(sp.icon, "LayoutGrid")}
            className="w-4 h-4"
          />
        ),
        onClick: () =>
          handleSelectScope(
            { kind: "space", spaceId: sp.id },
            { newTab: true, activate: true },
          ),
      });
    }
    for (const nb of notebooks) {
      const count = notebookCounts.counts.get(nb.id) || 0;
      const parentName = nb.parentId
        ? notebookMap.get(nb.parentId)?.name
        : undefined;
      cards.push({
        id: `nb:${nb.id}`,
        title: nb.name,
        subtitle: parentName,
        meta: `${count} ${count === 1 ? "page" : "pages"}`,
        icon: (
          <DynamicIcon
            name={resolveNotebookIconName(nb.icon)}
            className="w-4 h-4"
          />
        ),
        onClick: () =>
          handleSelectScope(
            { kind: "notebook", notebookId: nb.id },
            { newTab: true, activate: true },
          ),
      });
    }
    return cards;
  }, [spaces, notebooks, notebookCounts.counts, notebookMap, handleSelectScope]);

  const emptyPickerRecents = useMemo<EmptyPickerRecentCard[]>(() => {
    return [...allNotes]
      .sort(
        (a, b) =>
          new Date(b.updatedAt || b.createdAt).getTime() -
          new Date(a.updatedAt || a.createdAt).getTime(),
      )
      .slice(0, 12)
      .map((n) => {
        const nb = n.notebookId ? notebookMap.get(n.notebookId) : null;
        const dateLabel = formatCompactDayHeading(
          toLocalDateKey(n.updatedAt || n.createdAt),
        );
        return {
          id: n.id,
          title: n.title?.trim() || "Untitled Note",
          subtitle: nb?.name || "Unfiled",
          meta: dateLabel,
          icon: n.icon ? (
            <NotePageIcon
              icon={n.icon}
              className="w-4 h-4"
              style={{ color: "var(--accent)" }}
            />
          ) : (
            <FileText
              className="w-4 h-4"
              style={{ color: "var(--text-muted)" }}
            />
          ),
          badge: n.pinned ? (
            <Pin className="w-3 h-3 shrink-0" style={{ color: "var(--accent)" }} />
          ) : undefined,
          onClick: () =>
            handleOpenNoteById(n.id, { newTab: true, activate: true }),
        };
      });
  }, [allNotes, notebookMap, handleOpenNoteById]);

  return (
    <div className="h-full flex-1 min-h-0 lg:h-dvh flex overflow-hidden">
      {/* Desktop Resizable/Collapsible Left Sidebar */}
      <NotesLeftSidebar
        allNotes={allNotes}
        archivedNotesCount={archivedNotes.length}
        bookNotesCount={bookNotes.length}
        listNotesCount={listNotes.length}
        customSmartViews={customSmartViews}
        onOpenCustomSmartViewsModal={(editId) =>
          setCustomSmartViewsModalState({ open: true, editId: editId ?? null })
        }
        notebooks={notebooks}
        spaces={spaces}
        scope={effectiveScope}
        isScopeActiveOnCanvas={isScopeActiveOnCanvas}
        activeCanvasNoteId={activeCanvasNoteId}
        openTabIds={openTabIds}
        sidebarWidth={sidebarWidth}
        isCollapsedDesktop={sidebarCollapsedDesktop}
        onSidebarWidthChange={setSidebarWidth}
        onSelectScope={handleSelectScope}
        onOpenNote={handleOpenNoteById}
        onOpenQuickSwitcher={() => setQuickSwitcherOpen(true)}
        onCreateNote={handleCreateNoteDirect}
        onOpenTemplateModal={(nbId) => {
          setTemplateModalNotebookId(nbId);
          setTemplateModalOpen(true);
        }}
        onOpenGlobalDisplay={() => setGlobalDisplayOpen(true)}
        onRenameNote={(noteId, newTitle) => updateEntry(noteId, { title: newTitle })}
        onUpdateNoteIcon={(noteId, icon) => updateEntry(noteId, { icon })}
        onDuplicateNote={handleDuplicateNote}
        onTogglePinNote={(note) => {
          updateEntry(note.id, { pinned: !note.pinned });
          pushToast(note.pinned ? "Note unpinned" : "Note pinned", "success");
        }}
        onDeleteNote={(note) => requestDeleteOrArchiveNote(note, "delete")}
        onCreateNotebook={(parentId = null) => {
          setNotebookColorHexDraft("");
          setNotebookModal({
            mode: "create",
            name: "",
            icon: "BookOpen",
            color: undefined,
            parentId,
          });
        }}
        onEditNotebook={(nb) => {
          setNotebookColorHexDraft(nb.color || "");
          setNotebookModal({
            mode: "edit",
            notebook: nb,
            name: nb.name,
            icon: resolveNotebookIconName(nb.icon),
            color: nb.color,
            parentId: nb.parentId ?? null,
          });
        }}
        onRenameNotebook={(nbId, name) => updateNoteNotebook(nbId, { name })}
        onUpdateNotebookIcon={(nbId, icon) => updateNoteNotebook(nbId, { icon })}
        onDeleteNotebook={handleDeleteNotebook}
        externalDraggedNoteId={draggingNoteId}
        onRequestMoveNote={(noteId) => setMoveModalNoteIds([noteId])}
        onNestNotebookUnderParent={handleNestNotebookUnderParent}
        onNestNoteUnderParent={handleNestNoteUnderParent}
        onMoveNoteToNotebook={handleMoveNoteToNotebook}
        onReorderNotebook={reorderNoteNotebooks}
        onReorderNoteSibling={handleReorderNoteSibling}
        onCreateSpace={() => setSpaceModal({ mode: "create" })}
        onEditSpace={(sp) => setSpaceModal({ mode: "edit", space: sp })}
        onDeleteSpace={handleDeleteSpace}
        onReorderSpace={reorderNoteSpaces}
        onAddItemToSpace={handleAddItemToSpace}
      />

      {/* Center Notes Studio Canvas */}
      <div className="flex-1 min-w-0 h-full flex flex-col overflow-hidden relative">
        <SingleTabStrip
          ariaLabel="Open notes tabs"
          tabs={singleTabDisplayItems}
          activeTabId={activeTab?.id ?? null}
          desktopSidebarCollapsed={sidebarCollapsedDesktop}
          onToggleDesktopSidebar={() => setSidebarCollapsedDesktop((c) => !c)}
          mobileTitle={
            showEmptyPicker
              ? "Notes"
              : activeTabNote
                ? activeTabNote.title?.trim() || "Untitled Note"
                : drilledParentNote
                  ? drilledParentNote.title?.trim() || "Untitled Note"
                  : scopeTitle
          }
          onOpenMobileTreeDrawer={() => setMobileTreeDrawerOpen(true)}
          onOpenSearch={() => setQuickSwitcherOpen(true)}
          scopeSearchValue={search}
          onScopeSearchChange={setSearch}
          scopeSearchPlaceholder="Search notes..."
          scopeSearchAriaLabel="Search Current View"
          mobileCanGoBack={!showEmptyPicker && hasOpenTabs}
          onMobileGoBack={() => {
            if (canGoBack) {
              handleGoBack();
            } else {
              setMobileRootPickerOpen(true);
            }
          }}
          canGoBack={canGoBack}
          canGoForward={canGoForward}
          onGoBack={handleGoBack}
          onGoForward={handleGoForward}
          onSelectTab={(tabId) => {
            setMobileRootPickerOpen(false);
            setActiveTabId(tabId);
            const target = tabs.find((t) => t.id === tabId);
            const dest = getActiveDestination(target);
            if (dest?.kind === "note") {
              setFocusedNoteId(dest.noteId);
            }
          }}
          onCloseTab={handleCloseTab}
          onCloseOtherTabs={handleCloseOtherTabs}
          onCloseAllTabs={handleCloseAllTabs}
          onDuplicateTab={handleDuplicateTab}
          onReorderTabs={handleReorderSingleTabs}
          onOpenNewTabHub={() => setNewTabHubOpen(true)}
          tabSheetTitle="Notes Tabs"
        />

        {!showEmptyPicker && activeTabNote ? (
          <NoteTabEditor
            key={activeTabNote.id}
            note={activeTabNote}
            allActiveNotes={allNotes}
            entryBodyMap={noteBodiesMap}
            listItemBodyMap={listItemBodiesMap}
            contactBodyMap={contactBodiesMap}
            sidebarCollapsedDesktop={sidebarCollapsedDesktop}
            connOpenDesktop={connOpenDesktop}
            connOpenMobile={false}
            connMode={connMode}
            onConnModeChange={setConnMode}
            inspectorTab={inspectorTab}
            onInspectorTabChange={setInspectorTab}
            focusedNoteId={focusedNoteId}
            onFocusNote={setFocusedNoteId}
            onUpdateNoteContentById={handleUpdateNoteContentById}
            aiChats={workspace.aiChats || []}
            onToggleAiChatLink={toggleAiChatNoteLink}
            onJumpToAiChat={onJumpToAiChat}
            onRequestMoveNote={(n) => setMoveModalNoteIds([n.id])}
            onNestSubPage={(childId, parentId) =>
              handleNestNoteUnderParent(childId, parentId)
            }
            onUnnestSubPage={(childId) =>
              handleNestNoteUnderParent(childId, null)
            }
            onDeleteSubPage={(subPageId) => {
              deleteNotePage(subPageId, "cascade");
            }}
            onExpandDesktopSidebar={() => setSidebarCollapsedDesktop(false)}
            onToggleDesktopConnections={() => setConnOpenDesktop((v) => !v)}
            onOpenMobileConnections={undefined}
            onCloseDesktopConnections={() => setConnOpenDesktop(false)}
            onCloseMobileConnections={() => setMobileConnOpen(false)}
            onOpenNoteTab={handleOpenNoteById}
            onJumpToBrowserScope={handleJumpToBrowserScope}
            onCreateNoteTab={handleCreateNoteDirect}
            onOpenTimestamps={onOpenTimestamps}
            onJumpToBookLocation={onJumpToBookLocation}
            onJumpToListItem={onJumpToListItem}
            onJumpToCrossViewBacklink={onJumpToCrossViewBacklink}
            onRequestArchive={(n) => requestDeleteOrArchiveNote(n, "archive")}
            onRequestDelete={(n) => requestDeleteOrArchiveNote(n, "delete")}
            onRestoreNote={(noteId) => {
              archiveNotePage(noteId, false, "promote");
              pushToast("Note restored", "success");
            }}
            onOpenGlobalDisplay={() => setGlobalDisplayOpen(true)}
            searchHighlightRequest={searchHighlightRequest}
            onClearSearchHighlight={handleClearSearchHighlight}
          />
        ) : showEmptyPicker ? (
          <EmptyTabsPickerPage
            title="Notes"
            subtitle={`${notebooks.length} ${
              notebooks.length === 1 ? "notebook" : "notebooks"
            } · ${allNotes.length} ${allNotes.length === 1 ? "page" : "pages"}`}
            icon={<BookOpen className="w-5 h-5" />}
            searchSlot={
              <button
                type="button"
                onClick={() => setQuickSwitcherOpen(true)}
                className="w-full h-11 px-3.5 rounded-xl border flex items-center justify-between gap-3 text-left transition-colors hover:bg-[var(--bg-surface-hover)] hover:border-[var(--border-strong)] cursor-pointer"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Search
                    className="w-4 h-4 shrink-0"
                    style={{ color: "var(--accent)" }}
                  />
                  <span
                    className="text-xs sm:text-sm truncate"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Master Search: find exact words across pages, titles, notebooks...
                  </span>
                </span>
                <kbd
                  className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded border text-[10px] font-mono shrink-0"
                  style={{
                    backgroundColor: "var(--bg-canvas)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-muted)",
                  }}
                >
                  Ctrl+K
                </kbd>
              </button>
            }
            quickActions={emptyPickerQuickActions}
            foldersSectionTitle="Notebooks & Spaces"
            folders={emptyPickerFolders}
            foldersEmptyMessage="No notebooks yet. Create a notebook to group related pages."
            recentsSectionTitle="Recent Pages"
            recents={emptyPickerRecents}
            recentsEmptyMessage="No pages yet. Create a new page above to get started."
          />
        ) : (
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
          {/* Pinned Elevated Header Block (single 1px bottom border) */}
          <UnifiedViewHeaderBlock>
            {/* Header */}
            <header
              className={`flex flex-wrap justify-between gap-3 py-2.5 ${
                activeSpace ? "items-start sm:items-center" : "items-center"
              }`}
            >
            <div
              className={`flex gap-2 min-w-0 ${
                activeSpace ? "items-start" : "items-center"
              }`}
            >
              <div
                className={`flex gap-2 min-w-0 ${
                  activeSpace ? "items-start" : "items-center"
                }`}
              >
                <MobileNavDrawerTrigger />
                {(() => {
                  let parentLabel: string | null = null;
                  let onGoParent: (() => void) | null = null;

                  if (drilledParentNote) {
                    const nextParentId =
                      drilledParentNote.parentId &&
                      noteById.has(drilledParentNote.parentId)
                        ? drilledParentNote.parentId
                        : null;
                    const nextParentNote = nextParentId
                      ? noteById.get(nextParentId) || null
                      : null;
                    parentLabel = nextParentNote
                      ? nextParentNote.title?.trim() || "Untitled Note"
                      : activeNotebook
                        ? activeNotebook.name
                        : scopeTitle;
                    onGoParent = () => handleSetDrilledParent(nextParentId);
                  } else if (activeNotebook) {
                    const parentNb =
                      activeNotebook.parentId &&
                      notebookMap.has(activeNotebook.parentId)
                        ? notebookMap.get(activeNotebook.parentId) || null
                        : null;
                    if (parentNb) {
                      parentLabel = parentNb.name;
                      onGoParent = () =>
                        handleSelectScope({
                          kind: "notebook",
                          notebookId: parentNb.id,
                        });
                    } else {
                      parentLabel = "Notebooks";
                      onGoParent = () =>
                        handleSelectScope({ kind: "notebooks" });
                    }
                  } else if (activeSpace) {
                    parentLabel = "Notebooks";
                    onGoParent = () => handleSelectScope({ kind: "notebooks" });
                  } else if (effectiveScope.kind !== "all") {
                    parentLabel = "All Notes";
                    onGoParent = () => handleSelectScope({ kind: "all" });
                  }

                  if (!onGoParent || !parentLabel) return null;

                  return (
                    <button
                      type="button"
                      onClick={onGoParent}
                      title={`Back to ${parentLabel}`}
                      aria-label={`Back to ${parentLabel}`}
                      className={`h-8 w-8 rounded-lg flex items-center justify-center transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0 ${
                        activeSpace ? "mt-0.5" : ""
                      }`}
                      style={{ color: "var(--text-secondary)" }}
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                  );
                })()}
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
                ) : activeSpace && activeSpaceResolved ? (
                  <>
                    <span
                      aria-hidden="true"
                      className="h-8 w-8 rounded-lg border flex items-center justify-center shrink-0 mt-0.5"
                      style={{
                        backgroundColor: "var(--bg-surface-subtle)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--accent)",
                      }}
                    >
                      <DynamicIcon
                        name={resolveSpaceOrNotebookIcon(
                          activeSpace.icon,
                          "LayoutGrid",
                        )}
                        className="w-[17px] h-[17px]"
                      />
                    </span>
                    <div className="min-w-0 space-y-0.5">
                      <h1 className="font-display text-lg sm:text-[20px] font-semibold tracking-tight leading-tight truncate">
                        {scopeTitle}
                      </h1>
                      <div
                        className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11.5px] leading-snug"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {activeSpace.description && (
                          <>
                            <span
                              className="truncate max-w-[260px] sm:max-w-md"
                              style={{ color: "var(--text-secondary)" }}
                              title={activeSpace.description}
                            >
                              {activeSpace.description}
                            </span>
                            <span aria-hidden="true">·</span>
                          </>
                        )}
                        <span className="font-mono tabular-nums whitespace-nowrap">
                          {activeSpaceResolved.includedNotebooks.length}{" "}
                          {activeSpaceResolved.includedNotebooks.length === 1
                            ? "notebook"
                            : "notebooks"}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums whitespace-nowrap">
                          {activeSpaceResolved.allMatchedNotes.length}{" "}
                          {activeSpaceResolved.allMatchedNotes.length === 1
                            ? "page"
                            : "pages"}
                        </span>
                        {activeSpaceResolved.pinnedStripNotes.length > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums whitespace-nowrap">
                              {activeSpaceResolved.pinnedStripNotes.length} pinned
                            </span>
                          </>
                        )}
                        {activeSpaceResolved.hasDynamicRules && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span
                              className="inline-flex items-center gap-1 whitespace-nowrap"
                              style={{ color: "var(--accent)" }}
                            >
                              <Sparkles className="w-3 h-3 shrink-0" />
                              <span>
                                {[
                                  ...(activeSpace.filterStatuses || []).map(
                                    (s) => SPACE_STATUS_LABELS[s] || s,
                                  ),
                                  ...(activeSpace.filterTags || []).map(
                                    (t) => `#${t}`,
                                  ),
                                ].join(", ")}
                              </span>
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    {(() => {
                      const SmartHeaderIcon =
                        effectiveScope.kind === "notebooks"
                          ? FolderTree
                          : effectiveScope.kind === "timeline"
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

            <div className="flex flex-wrap sm:flex-nowrap items-center gap-1.5 shrink-0">
              {/* Unified Display & Filters Popover (All modes including Split) */}
              {effectiveScope.kind !== "notebooks" &&
                effectiveScope.kind !== "space" &&
                (() => {
                  const defaultGroup =
                    effectiveScope.kind === "all" ? "date" : "none";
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
                      <DisplayDotButton
                        label="Display"
                        isOpen={displayPopoverOpen}
                        hasChanges={activeFilterCount > 0}
                        onClick={() => setDisplayPopoverOpen((v) => !v)}
                        ariaLabel="Display and Filters"
                      />

                      <ResponsivePopoverSheet
                        isOpen={displayPopoverOpen}
                        onClose={() => setDisplayPopoverOpen(false)}
                        isMobile={!isDesktop}
                        title="Display & Filters"
                        ariaLabel="Display and filters"
                        desktopClassName="absolute right-0 top-full mt-1.5 w-[312px] max-h-[75dvh] overflow-y-auto rounded-xl border p-3 space-y-3 z-50"
                        desktopStyle={{
                          backgroundColor: "var(--bg-elevated)",
                          borderColor: "var(--border-strong)",
                          boxShadow: "var(--shadow-popover)",
                        }}
                      >
                        <div className="space-y-3">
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

                          {/* Layout Switcher (Grid | Table | Split) */}
                          <div className="space-y-1">
                            <span
                              className="text-[11px] font-medium"
                              style={{ color: "var(--text-secondary)" }}
                            >
                              Layout
                            </span>
                            <div
                              className={`grid ${isDesktop ? "grid-cols-3" : "grid-cols-2"} p-0.5 rounded-lg border`}
                              style={{
                                backgroundColor: "var(--bg-canvas)",
                                borderColor: "var(--border-subtle)",
                              }}
                            >
                              <button
                                type="button"
                                onClick={() => setViewMode("grid")}
                                aria-pressed={effectiveViewMode === "grid"}
                                className="h-7 rounded-md text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                                style={{
                                  backgroundColor:
                                    effectiveViewMode === "grid"
                                      ? "var(--accent-soft)"
                                      : "transparent",
                                  color:
                                    effectiveViewMode === "grid"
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
                                aria-pressed={effectiveViewMode === "list"}
                                className="h-7 rounded-md text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                                style={{
                                  backgroundColor:
                                    effectiveViewMode === "list"
                                      ? "var(--accent-soft)"
                                      : "transparent",
                                  color:
                                    effectiveViewMode === "list"
                                      ? "var(--accent)"
                                      : "var(--text-secondary)",
                                }}
                              >
                                <Table2 className="w-3.5 h-3.5" />
                                <span>Table</span>
                              </button>
                              {isDesktop && (
                                <button
                                  type="button"
                                  onClick={() => setViewMode("split")}
                                  aria-pressed={effectiveViewMode === "split"}
                                  className="h-7 rounded-md text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                                  style={{
                                    backgroundColor:
                                      effectiveViewMode === "split"
                                        ? "var(--accent-soft)"
                                        : "transparent",
                                    color:
                                      effectiveViewMode === "split"
                                        ? "var(--accent)"
                                        : "var(--text-secondary)",
                                  }}
                                >
                                  <Columns2 className="w-3.5 h-3.5" />
                                  <span>Split</span>
                                </button>
                              )}
                            </div>
                          </div>

                          {/* Notebook Scope (Root only | All nested) */}
                          {effectiveScope.kind === "notebook" &&
                            !drilledParentNote &&
                            !hasActiveSearchOrTag && (
                              <div className="space-y-1">
                                <span
                                  className="text-[11px] font-medium"
                                  style={{ color: "var(--text-secondary)" }}
                                >
                                  Notebook scope
                                </span>
                                <div
                                  role="group"
                                  aria-label="Notebook scope"
                                  className="grid grid-cols-2 p-0.5 rounded-lg border"
                                  style={{
                                    backgroundColor: "var(--bg-canvas)",
                                    borderColor: "var(--border-subtle)",
                                  }}
                                >
                                  <button
                                    type="button"
                                    onClick={() => setNotebookIncludeNested(false)}
                                    aria-pressed={!notebookIncludeNested}
                                    className="h-7 rounded-md text-xs font-medium transition-colors cursor-pointer"
                                    style={{
                                      backgroundColor: !notebookIncludeNested
                                        ? "var(--accent-soft)"
                                        : "transparent",
                                      color: !notebookIncludeNested
                                        ? "var(--accent)"
                                        : "var(--text-secondary)",
                                    }}
                                  >
                                    Root only
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setNotebookIncludeNested(true)}
                                    aria-pressed={notebookIncludeNested}
                                    className="h-7 rounded-md text-xs font-medium transition-colors cursor-pointer"
                                    style={{
                                      backgroundColor: notebookIncludeNested
                                        ? "var(--accent-soft)"
                                        : "transparent",
                                      color: notebookIncludeNested
                                        ? "var(--accent)"
                                        : "var(--text-secondary)",
                                    }}
                                  >
                                    All nested
                                  </button>
                                </div>
                              </div>
                            )}

                          {/* Tag Filter */}
                          <div className="space-y-1">
                            <label
                              htmlFor="notes-filter-tag"
                              className="text-[11px] font-medium block"
                              style={{ color: "var(--text-secondary)" }}
                            >
                              Tag
                            </label>
                            <ThemedSelect
                              value={selectedTag}
                              onChange={setSelectedTag}
                              options={[
                                { value: "all", label: "All Tags" },
                                ...scopeTags.map((t) => ({
                                  value: t,
                                  label: `#${t}`,
                                })),
                              ]}
                              ariaLabel="Filter by tag"
                              menuTitle="Filter by Tag"
                              fullWidth
                            />
                          </div>

                          {/* Group By */}
                          {effectiveScope.kind !== "book_notes" &&
                            effectiveScope.kind !== "list_notes" && (
                              <div className="space-y-1">
                                <label
                                  className="text-[11px] font-medium block"
                                  style={{ color: "var(--text-secondary)" }}
                                >
                                  Group by
                                </label>
                                <ThemedSelect
                                  value={groupBy}
                                  onChange={(v) => setGroupBy(v as NoteGroupBy)}
                                  options={[
                                    { value: "none", label: "None" },
                                    { value: "date", label: "Date" },
                                    { value: "notebook", label: "Notebook" },
                                    { value: "tag", label: "Tag" },
                                  ]}
                                  ariaLabel="Group by"
                                  menuTitle="Group By"
                                  fullWidth
                                />
                              </div>
                            )}

                          {/* Sort By + Direction + Drag Order Toggle */}
                          <div className="space-y-1">
                            <label
                              className="text-[11px] font-medium block"
                              style={{ color: "var(--text-secondary)" }}
                            >
                              Sort by
                            </label>
                            <div className="flex items-center gap-1.5">
                              <div className="flex-1 min-w-0">
                                <ThemedSelect
                                  value={sortBy}
                                  onChange={(v) => {
                                    const next = v as NoteSort;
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
                                  options={[
                                    { value: "custom", label: "Custom Order" },
                                    { value: "pinned", label: "Pinned First" },
                                    { value: "updated", label: "Updated Date" },
                                    { value: "created", label: "Created Date" },
                                    { value: "title", label: "Page Title" },
                                    { value: "context", label: "Notebook / Context" },
                                    { value: "tags", label: "Tags" },
                                    { value: "words", label: "Word Count" },
                                  ]}
                                  ariaLabel="Sort by"
                                  menuTitle="Sort By"
                                  fullWidth
                                />
                              </div>
                              {sortBy !== "custom" && sortBy !== "pinned" && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setSortDir((d) =>
                                      d === "asc" ? "desc" : "asc",
                                    )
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
                                  icon: React.ComponentType<{
                                    className?: string;
                                  }>;
                                  hint?: string;
                                  isToggle?: boolean;
                                }>
                              ).map(
                                ({
                                  key,
                                  label,
                                  icon: PropIcon,
                                  hint,
                                  isToggle,
                                }) => {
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
                                            style={{
                                              color: "var(--text-muted)",
                                            }}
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
                                },
                              )}
                            </div>
                          </div>

                          {/* Sub-notebooks Shelf Controls */}
                          <div
                            className="pt-2 border-t space-y-2"
                            style={{ borderColor: "var(--border-subtle)" }}
                          >
                            <div
                              className="text-[11px] font-medium"
                              style={{ color: "var(--text-muted)" }}
                            >
                              Sub-notebooks
                            </div>
                            <div
                              className="grid grid-cols-3 gap-1 p-0.5 rounded-lg border"
                              style={{
                                backgroundColor: "var(--bg-canvas)",
                                borderColor: "var(--border-subtle)",
                              }}
                              role="group"
                              aria-label="Sub-notebook card size"
                            >
                              {(
                                [
                                  { value: "default", label: "Default" },
                                  { value: "large", label: "Large" },
                                  { value: "xl", label: "XL" },
                                ] as Array<{
                                  value: SubNotebookCardSize;
                                  label: string;
                                }>
                              ).map((opt) => {
                                const active = subNotebookCardSize === opt.value;
                                return (
                                  <button
                                    key={opt.value}
                                    type="button"
                                    onClick={() =>
                                      updateSubNotebookCardSize(opt.value)
                                    }
                                    aria-pressed={active}
                                    className="h-7 rounded-md text-[11px] font-medium cursor-pointer transition-colors"
                                    style={{
                                      backgroundColor: active
                                        ? "var(--accent-soft)"
                                        : "transparent",
                                      color: active
                                        ? "var(--accent)"
                                        : "var(--text-muted)",
                                    }}
                                  >
                                    {opt.label}
                                  </button>
                                );
                              })}
                            </div>
                            <button
                              type="button"
                              onClick={toggleSubNotebookWrapTitle}
                              aria-pressed={subNotebookWrapTitle}
                              className="w-full h-7 px-2 rounded-md flex items-center justify-between gap-2 text-xs transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                              style={{
                                color: subNotebookWrapTitle
                                  ? "var(--text-primary)"
                                  : "var(--text-muted)",
                              }}
                            >
                              <span className="inline-flex items-center gap-2 min-w-0">
                                <WrapText className="w-3.5 h-3.5 shrink-0" />
                                <span className="truncate">Wrap title</span>
                              </span>
                              <span
                                aria-hidden="true"
                                className="w-7 h-4 rounded-full p-0.5 inline-flex items-center transition-colors shrink-0"
                                style={{
                                  backgroundColor: subNotebookWrapTitle
                                    ? "var(--accent)"
                                    : "var(--border-strong)",
                                  justifyContent: subNotebookWrapTitle
                                    ? "flex-end"
                                    : "flex-start",
                                }}
                              >
                                <span
                                  className="w-3 h-3 rounded-full"
                                  style={{
                                    backgroundColor: subNotebookWrapTitle
                                      ? "var(--accent-fg)"
                                      : "var(--bg-canvas)",
                                  }}
                                />
                              </span>
                            </button>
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
                                  {areAllGroupsCollapsed
                                    ? "Expand all"
                                    : "Collapse all"}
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
                                aria-pressed={
                                  selectionMode || selectedNoteIds.size > 0
                                }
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
                      </ResponsivePopoverSheet>
                    </div>
                  );
                })()}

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
                <span className={activeSpace ? "hidden xl:inline" : ""}>
                  Connections
                </span>
              </button>

              {/* Space-specific header actions merged into single top bar */}
              {effectiveScope.kind === "space" && activeSpace && (
                <button
                  type="button"
                  onClick={() =>
                    setSpaceModal({ mode: "edit", space: activeSpace })
                  }
                  aria-label={`Edit ${activeSpace.name} Space`}
                  title="Edit Space"
                  className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer whitespace-nowrap shrink-0"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-secondary)",
                  }}
                >
                  <Pencil className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden sm:inline">Edit Space</span>
                </button>
              )}

              {/* Unified Header Actions Menu (Desktop only; hidden on mobile) */}
              <div ref={headerMoreRef} className="hidden lg:block relative">
                <button
                  type="button"
                  onClick={() => setHeaderMoreOpen((v) => !v)}
                  aria-expanded={headerMoreOpen}
                  aria-label="More actions"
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
                    className="absolute right-0 top-full mt-1.5 w-52 rounded-xl border p-1 z-50"
                    style={{
                      backgroundColor: "var(--bg-elevated)",
                      borderColor: "var(--border-strong)",
                      boxShadow: "var(--shadow-popover)",
                    }}
                  >
                    {activeNotebook && (
                      <div
                        className="px-2.5 pt-1 pb-0.5 text-[10px] font-semibold uppercase tracking-[0.06em]"
                        style={{ color: "var(--text-muted)" }}
                      >
                        Workspace
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setHeaderMoreOpen(false);
                        setNotebookColorHexDraft("");
                        setNotebookModal({
                          mode: "create",
                          name: "",
                          icon: "BookOpen",
                          color: undefined,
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
                    <button
                      type="button"
                      onClick={() => {
                        setHeaderMoreOpen(false);
                        setSpaceModal({ mode: "create" });
                      }}
                      className="w-full px-2.5 py-1.5 rounded-lg text-xs flex items-center gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer text-left"
                      style={{ color: "var(--text-primary)" }}
                    >
                      <LayoutGrid
                        className="w-3.5 h-3.5"
                        style={{ color: "var(--text-muted)" }}
                      />
                      <span>New Space</span>
                    </button>
                    {activeNotebook && (
                      <>
                        <div
                          className="my-1 border-t"
                          style={{ borderColor: "var(--border-subtle)" }}
                        />
                        <div
                          className="px-2.5 pt-1 pb-0.5 text-[10px] font-semibold uppercase tracking-[0.06em]"
                          style={{ color: "var(--text-muted)" }}
                        >
                          Notebook
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setHeaderMoreOpen(false);
                            setNotebookColorHexDraft("");
                            setNotebookModal({
                              mode: "create",
                              name: "",
                              icon: "BookOpen",
                              color: undefined,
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
                            setHeaderMoreOpen(false);
                            setNotebookColorHexDraft(activeNotebook.color || "");
                            setNotebookModal({
                              mode: "edit",
                              notebook: activeNotebook,
                              name: activeNotebook.name,
                              icon: resolveNotebookIconName(activeNotebook.icon),
                              color: activeNotebook.color,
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
                        <button
                          type="button"
                          onClick={() => {
                            setHeaderMoreOpen(false);
                            handleDeleteNotebook(activeNotebook);
                          }}
                          className="w-full px-2.5 py-1.5 rounded-lg text-xs flex items-center gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer text-left"
                          style={{ color: "var(--danger)" }}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete Notebook</span>
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>

              {effectiveScope.kind === "notebooks" ? (
                <button
                  type="button"
                  onClick={() => {
                    setNotebookColorHexDraft("");
                    setNotebookModal({
                      mode: "create",
                      name: "",
                      icon: "BookOpen",
                      color: undefined,
                      parentId: null,
                    });
                  }}
                  className="h-8 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                  style={{
                    backgroundColor: "var(--accent)",
                    color: "var(--accent-fg)",
                  }}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Notebook</span>
                </button>
              ) : effectiveScope.kind === "space" && activeSpace ? (
                <div ref={spaceNewNotePickerRef} className="relative shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      if (activeSpaceOrderedNotebooks.length === 0) {
                        handleCreateNoteDirect({
                          notebookId: null,
                          parentId: null,
                        });
                      } else if (activeSpaceOrderedNotebooks.length === 1) {
                        handleCreateNoteDirect({
                          notebookId: activeSpaceOrderedNotebooks[0].nb.id,
                          parentId: null,
                        });
                      } else {
                        setSpaceNewNotePickerOpen((v) => !v);
                      }
                    }}
                    aria-expanded={spaceNewNotePickerOpen}
                    className="h-8 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                    style={{
                      backgroundColor: "var(--accent)",
                      color: "var(--accent-fg)",
                    }}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Note</span>
                    <ChevronDown className="w-3 h-3 opacity-85" />
                  </button>

                  {spaceNewNotePickerOpen && (
                    <div
                      className="absolute right-0 top-full mt-1.5 w-64 rounded-xl border p-1.5 z-40 space-y-0.5 max-h-72 overflow-y-auto"
                      style={{
                        backgroundColor: "var(--bg-elevated)",
                        borderColor: "var(--border-strong)",
                        boxShadow: "var(--shadow-popover)",
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setSpaceNewNotePickerOpen(false);
                          setTemplateModalOpen(true);
                        }}
                        className="w-full px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer text-left"
                        style={{ color: "var(--text-primary)" }}
                      >
                        <LayoutTemplate
                          className="w-3.5 h-3.5 shrink-0"
                          style={{ color: "var(--accent)" }}
                        />
                        <span>New from Template</span>
                      </button>
                      <div
                        className="my-1 border-t"
                        style={{ borderColor: "var(--border-subtle)" }}
                      />
                      <div
                        className="px-2 py-1 text-[10.5px] font-semibold uppercase tracking-wider"
                        style={{ color: "var(--text-muted)" }}
                      >
                        Save note in notebook
                      </div>
                      {activeSpaceOrderedNotebooks.map(({ nb, depth }) => (
                        <button
                          key={nb.id}
                          type="button"
                          onClick={() => {
                            setSpaceNewNotePickerOpen(false);
                            handleCreateNoteDirect({
                              notebookId: nb.id,
                              parentId: null,
                            });
                          }}
                          className="w-full py-1.5 pr-2.5 rounded-lg text-xs flex items-center gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer text-left"
                          style={{
                            paddingLeft: `${depth * 14 + 10}px`,
                            color: "var(--text-primary)",
                          }}
                        >
                          <DynamicIcon
                            name={resolveSpaceOrNotebookIcon(nb.icon, "BookOpen")}
                            className="w-3.5 h-3.5 shrink-0"
                            style={{ color: "var(--accent)" }}
                          />
                          <span className="truncate font-medium">
                            {nb.name}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                effectiveScope.kind !== "archive" &&
                (drilledParentNote ? (
                  <button
                    type="button"
                    onClick={() =>
                      handleCreateNoteDirect({
                        notebookId: activeNotebook ? activeNotebook.id : null,
                        parentId: drilledParentNote.id,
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
                    <span>Sub-page</span>
                  </button>
                ) : (
                  <div ref={newNoteMenuRef} className="relative">
                    <button
                      type="button"
                      onClick={() => setNewNoteMenuOpen((v) => !v)}
                      aria-expanded={newNoteMenuOpen}
                      aria-haspopup="menu"
                      className="h-8 px-2.5 sm:px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                      style={{
                        backgroundColor: "var(--accent)",
                        color: "var(--accent-fg)",
                      }}
                    >
                      <Plus className="w-3.5 h-3.5 shrink-0" />
                      <span>Note</span>
                      <ChevronDown className="w-3 h-3 opacity-85 shrink-0" />
                    </button>
                    {newNoteMenuOpen && (
                      <div
                        role="menu"
                        aria-label="Create note options"
                        className="absolute right-0 top-full mt-1.5 w-52 rounded-xl border p-1 z-50 space-y-0.5"
                        style={{
                          backgroundColor: "var(--bg-elevated)",
                          borderColor: "var(--border-strong)",
                          boxShadow: "var(--shadow-popover)",
                        }}
                      >
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setNewNoteMenuOpen(false);
                            handleCreateNoteDirect({
                              notebookId: activeNotebook ? activeNotebook.id : null,
                              parentId: null,
                              syncToTimeline:
                                effectiveScope.kind === "timeline"
                                  ? true
                                  : undefined,
                            });
                          }}
                          className="w-full px-2.5 py-2 rounded-lg text-xs font-medium flex items-center gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer text-left"
                          style={{ color: "var(--text-primary)" }}
                        >
                          <Plus
                            className="w-3.5 h-3.5 shrink-0"
                            style={{ color: "var(--accent)" }}
                          />
                          <span>New Empty Note</span>
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setNewNoteMenuOpen(false);
                            setTemplateModalOpen(true);
                          }}
                          className="w-full px-2.5 py-2 rounded-lg text-xs font-medium flex items-center gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer text-left"
                          style={{ color: "var(--text-primary)" }}
                        >
                          <LayoutTemplate
                            className="w-3.5 h-3.5 shrink-0"
                            style={{ color: "var(--text-muted)" }}
                          />
                          <span>New from Template</span>
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </header>

          {/* Unified Breadcrumb + Compact Search Row (Grid & Table only; hidden in Split Mode) */}
          {!isSplitNotesViewActive &&
            effectiveScope.kind !== "notebooks" &&
            effectiveScope.kind !== "space" && (
              <div className="hidden lg:block">
              <UnifiedHeaderBreadcrumbRow
                ariaLabel="Notes Breadcrumb"
                search={
                  <ExpandableRowSearch
                    value={search}
                    onChange={setSearch}
                    placeholder="Search notes..."
                    ariaLabel="Search Current View"
                  />
                }
              >
                  <button
                    type="button"
                    data-no-preview-promote="true"
                    onClick={() => handleSelectScope({ kind: "all" })}
                    aria-label="All Notes"
                    title="All Notes"
                    className={`inline-flex items-center justify-center cursor-pointer shrink-0 transition-colors ${
                      effectiveScope.kind === "all" && !drilledParentNote
                        ? "text-[var(--text-primary)]"
                        : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    <Home className="w-3.5 h-3.5 shrink-0" />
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
                            title={anc.name}
                            className="truncate max-w-[260px] md:max-w-[320px] lg:max-w-[380px] cursor-pointer transition-colors text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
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
                        onClick={() => handleSetDrilledParent(null)}
                        title={activeNotebook.name}
                        className={`truncate max-w-[260px] md:max-w-[340px] lg:max-w-[420px] cursor-pointer transition-colors ${
                          !drilledParentNote
                            ? "font-semibold text-[var(--text-primary)]"
                            : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                        }`}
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
                        onClick={() => handleSetDrilledParent(null)}
                        title={scopeTitle}
                        className={`truncate max-w-[260px] md:max-w-[340px] cursor-pointer transition-colors ${
                          !drilledParentNote
                            ? "font-semibold text-[var(--text-primary)]"
                            : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                        }`}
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
                                : handleSetDrilledParent(anc.id)
                            }
                            title={anc.title || "Untitled Note"}
                            className={`truncate max-w-[260px] md:max-w-[320px] cursor-pointer transition-colors ${
                              isLast
                                ? "font-semibold text-[var(--text-primary)]"
                                : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                            }`}
                          >
                            {anc.title || "Untitled Note"}
                          </button>
                        </React.Fragment>
                      );
                    })}

                  {drilledParentNote && !hasActiveSearchOrTag && (
                    <button
                      type="button"
                      data-no-preview-promote="true"
                      onClick={(e) =>
                        handleOpenNoteById(drilledParentNote.id, {
                          newTab: e.ctrlKey || e.metaKey,
                        })
                      }
                      className="ml-2 text-[11px] font-medium inline-flex items-center gap-0.5 shrink-0 cursor-pointer whitespace-nowrap transition-opacity hover:opacity-80"
                      style={{ color: "var(--accent)" }}
                    >
                      <span>Open Parent</span>
                      <ArrowUpRight className="w-3 h-3" />
                    </button>
                  )}

                  {selectedTag !== "all" && (
                    <button
                      type="button"
                      onClick={() => setSelectedTag("all")}
                      title="Clear active tag filter"
                      className="ml-2 hidden sm:inline-flex h-5 px-2 rounded-md border text-[11px] font-medium items-center gap-1 cursor-pointer shrink-0"
                      style={{
                        backgroundColor: "var(--accent-soft)",
                        borderColor: "var(--accent)",
                        color: "var(--accent)",
                      }}
                    >
                      <span>#{selectedTag}</span>
                      <X className="w-2.5 h-2.5" />
                    </button>
                  )}
              </UnifiedHeaderBreadcrumbRow>
              </div>
            )}
          </UnifiedViewHeaderBlock>

          {/* Scrollable Notes Content */}
          <div
            ref={mainScrollRef}
            onScroll={
              isSplitNotesViewActive || effectiveScope.kind === "notebooks"
                ? undefined
                : handleMainScroll
            }
            className={
              isSplitNotesViewActive || effectiveScope.kind === "notebooks"
                ? "flex-1 min-h-0 flex flex-col overflow-hidden p-0"
                : "flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 lg:px-8 pt-4 pb-20 space-y-4"
            }
          >
          {(() => {
            const singleCol = isSingleColumnGrid();
            const showContextName = effectiveScope.kind === "all";
            const focusedRowNoteId =
              viewMode === "list" && focusedRowIndex >= 0
                ? orderedListNoteIds[focusedRowIndex] ?? null
                : null;
            const bulkSelectedSize = selectedNoteIds.size;

            const renderGridCard = (
              note: Entry,
              _compactBookLocationOnly = false,
              listGroupContext?: { itemId?: string; quote?: string },
              anchorPrefix = "grid",
            ) => {
              const anchorKey = `${anchorPrefix}:${note.id}${listGroupContext?.itemId ? `:${listGroupContext.itemId}` : ""}`;
              const meta = getNoteEffectiveMeta(note, noteBodiesMap);
              const noteNotebook = note.notebookId
                ? notebookMap.get(note.notebookId)
                : null;
              const parentNote = note.parentId ? noteById.get(note.parentId) : null;
              const linkMeta = noteLinkMetaMap.get(note.id);
              const isSelected = selectedNoteIds.has(note.id);

              return (
                <NoteGridCard
                  key={note.id}
                  note={note}
                  anchorKey={anchorKey}
                  cachedHtml={meta.html}
                  wordCount={meta.wordCount}
                  updatedDay={meta.updatedDay}
                  notebookName={noteNotebook?.name ?? null}
                  parentTitle={parentNote ? parentNote.title || "Untitled Note" : null}
                  subCount={directChildCounts.get(note.id) || 0}
                  totalLinksCount={linkMeta?.totalLinksCount ?? 0}
                  linkSummaryTooltip={linkMeta?.linkSummaryTooltip}
                  showContextName={showContextName}
                  showParentSubtitle={hasActiveSearchOrTag}
                  quote={listGroupContext?.quote}
                  visibleProps={visibleProps}
                  isSelected={isSelected}
                  showCheckbox={selectionMode || isSelected}
                  isBeingDragged={draggingNoteId === note.id}
                  dropPosition={
                    noteDropTarget?.noteId === note.id
                      ? noteDropTarget.position
                      : null
                  }
                  singleCol={singleCol}
                  isIconPickerOpen={
                    iconPickerTarget?.noteId === note.id &&
                    iconPickerTarget.anchorKey === anchorKey
                  }
                  bulkIconCount={isSelected && bulkSelectedSize > 1 ? bulkSelectedSize : 0}
                  onRegisterRef={handleRegisterNoteEl}
                  onDragStartNote={handleItemDragStart}
                  onDragEndNote={clearAllDragStates}
                  onDragOverNote={handleGridCardDragOver}
                  onDragLeaveNote={handleItemDragLeave}
                  onDropNote={handleGridCardDrop}
                  onClickNote={handleItemClick}
                  onDoubleClickNote={handleItemDoubleClick}
                  onContextMenuNote={handleItemContextMenu}
                  onLongPressNote={handleOpenMobileNoteSheet}
                  onGripPointerDown={handleGripPointerDown}
                  onGripPointerMove={handleGripPointerMove}
                  onGripPointerUp={handleGripPointerUp}
                  onGripPointerCancel={clearAllDragStates}
                  onToggleSelect={toggleNoteSelection}
                  onToggleIconPicker={handleToggleItemIconPicker}
                  onCloseIconPicker={handleCloseItemIconPicker}
                  onApplyNoteIcon={handleApplyNoteIcon}
                  onDrillParent={handleDrillParentNote}
                  onRestoreNote={handleRestoreArchivedNote}
                  onDeleteNotePermanently={handleDeleteArchivedNote}
                />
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

                        {/* Sub-notebooks Shelf Controls */}
                        <div
                          className="pt-2 border-t space-y-2"
                          style={{ borderColor: "var(--border-subtle)" }}
                        >
                          <div
                            className="text-[11px] font-medium"
                            style={{ color: "var(--text-muted)" }}
                          >
                            Sub-notebooks
                          </div>
                          <div
                            className="grid grid-cols-3 gap-1 p-0.5 rounded-lg border"
                            style={{
                              backgroundColor: "var(--bg-canvas)",
                              borderColor: "var(--border-subtle)",
                            }}
                            role="group"
                            aria-label="Sub-notebook card size"
                          >
                            {(
                              [
                                { value: "default", label: "Default" },
                                { value: "large", label: "Large" },
                                { value: "xl", label: "XL" },
                              ] as Array<{
                                value: SubNotebookCardSize;
                                label: string;
                              }>
                            ).map((opt) => {
                              const active = subNotebookCardSize === opt.value;
                              return (
                                <button
                                  key={opt.value}
                                  type="button"
                                  onClick={() =>
                                    updateSubNotebookCardSize(opt.value)
                                  }
                                  aria-pressed={active}
                                  className="h-7 rounded-md text-[11px] font-medium cursor-pointer transition-colors"
                                  style={{
                                    backgroundColor: active
                                      ? "var(--accent-soft)"
                                      : "transparent",
                                    color: active
                                      ? "var(--accent)"
                                      : "var(--text-muted)",
                                  }}
                                >
                                  {opt.label}
                                </button>
                              );
                            })}
                          </div>
                          <button
                            type="button"
                            onClick={toggleSubNotebookWrapTitle}
                            aria-pressed={subNotebookWrapTitle}
                            className="w-full h-7 px-2 rounded-md flex items-center justify-between gap-2 text-xs transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                            style={{
                              color: subNotebookWrapTitle
                                ? "var(--text-primary)"
                                : "var(--text-muted)",
                            }}
                          >
                            <span className="inline-flex items-center gap-2 min-w-0">
                              <WrapText className="w-3.5 h-3.5 shrink-0" />
                              <span className="truncate">Wrap title</span>
                            </span>
                            <span
                              aria-hidden="true"
                              className="w-7 h-4 rounded-full p-0.5 inline-flex items-center transition-colors shrink-0"
                              style={{
                                backgroundColor: subNotebookWrapTitle
                                  ? "var(--accent)"
                                  : "var(--border-strong)",
                                justifyContent: subNotebookWrapTitle
                                  ? "flex-end"
                                  : "flex-start",
                              }}
                            >
                              <span
                                className="w-3 h-3 rounded-full"
                                style={{
                                  backgroundColor: subNotebookWrapTitle
                                    ? "var(--accent-fg)"
                                    : "var(--bg-canvas)",
                                }}
                              />
                            </span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            };

            const showRowParentSubtitle =
              hasActiveSearchOrTag ||
              (effectiveScope.kind === "notebook" && notebookIncludeNested);

            const renderListRow = (
              note: Entry,
              secondCol: boolean | TableSecondColMode = false,
              listGroupContext?: { itemId?: string; quote?: string },
              anchorPrefix = "table",
            ) => {
              const anchorKey = `${anchorPrefix}:${note.id}${listGroupContext?.itemId ? `:${listGroupContext.itemId}` : ""}`;
              const secondColMode: TableSecondColMode =
                typeof secondCol === "string"
                  ? secondCol
                  : secondCol
                    ? "book_location"
                    : "notebook";
              const meta = getNoteEffectiveMeta(note, noteBodiesMap);
              const noteNotebook = note.notebookId
                ? notebookMap.get(note.notebookId)
                : null;
              const parentNote = note.parentId
                ? noteById.get(note.parentId)
                : null;
              const linkMeta = noteLinkMetaMap.get(note.id);
              const isSelected = selectedNoteIds.has(note.id);

              return (
                <NoteListRow
                  key={note.id}
                  note={note}
                  anchorKey={anchorKey}
                  secondColMode={secondColMode}
                  wordCount={meta.wordCount}
                  updatedDay={meta.updatedDay}
                  notebookId={noteNotebook?.id ?? null}
                  notebookName={noteNotebook?.name ?? null}
                  notebookIcon={noteNotebook?.icon ?? null}
                  parentTitle={
                    parentNote ? parentNote.title || "Untitled Note" : null
                  }
                  showParentSubtitle={showRowParentSubtitle}
                  subCount={directChildCounts.get(note.id) || 0}
                  quote={listGroupContext?.quote}
                  bookColInfo={linkMeta?.bookColInfo ?? null}
                  listColInfo={linkMeta?.listColInfo ?? null}
                  visibleProps={visibleProps}
                  selectedTag={selectedTag}
                  isSelected={isSelected}
                  showCheckbox={selectionMode || isSelected}
                  isBeingDragged={draggingNoteId === note.id}
                  dropPosition={
                    noteDropTarget?.noteId === note.id
                      ? noteDropTarget.position
                      : null
                  }
                  isKeyboardFocused={focusedRowNoteId === note.id}
                  isIconPickerOpen={
                    iconPickerTarget?.noteId === note.id &&
                    iconPickerTarget.anchorKey === anchorKey
                  }
                  bulkIconCount={
                    isSelected && bulkSelectedSize > 1 ? bulkSelectedSize : 0
                  }
                  onRegisterRef={handleRegisterNoteEl}
                  onDragStartNote={handleItemDragStart}
                  onDragEndNote={clearAllDragStates}
                  onDragOverRow={handleListRowDragOver}
                  onDragLeaveNote={handleItemDragLeave}
                  onDropRow={handleListRowDrop}
                  onClickNote={handleItemClick}
                  onDoubleClickNote={handleItemDoubleClick}
                  onContextMenuNote={handleItemContextMenu}
                  onLongPressNote={handleOpenMobileNoteSheet}
                  onToggleSelect={toggleNoteSelection}
                  onGripPointerDown={handleGripPointerDown}
                  onGripPointerMove={handleGripPointerMove}
                  onGripPointerUp={handleGripPointerUp}
                  onGripPointerCancel={clearAllDragStates}
                  onToggleIconPicker={handleToggleItemIconPicker}
                  onCloseIconPicker={handleCloseItemIconPicker}
                  onApplyNoteIcon={handleApplyNoteIcon}
                  onDrillParent={handleDrillParentNote}
                  onSelectNotebookScope={handleSelectNotebookFromRow}
                  onJumpToBookLocation={onJumpToBookLocation}
                  onJumpToListItem={onJumpToListItem}
                  onToggleTagFilter={handleToggleTagFromRow}
                  onTogglePinNote={handleTogglePinFromRow}
                  onRestoreNote={handleRestoreArchivedNote}
                  onDeleteNotePermanently={handleDeleteArchivedNote}
                />
              );
            };

            const renderNotebooksShelf = (options?: {
              parentNotebookId?: string | null;
              items?: NoteNotebook[];
              onSelectNotebook?: (
                nb: NoteNotebook,
                opts?: { newTab?: boolean },
              ) => void;
            }) => {
              const targetItems =
                options?.items !== undefined
                  ? options.items
                  : notebooksShelfItems;
              if (targetItems.length === 0) return null;
              const targetParentId =
                options?.parentNotebookId !== undefined
                  ? options.parentNotebookId
                  : effectiveScope.kind === "notebook" && activeNotebook
                    ? activeNotebook.id
                    : null;
              const isSubNbMode = Boolean(targetParentId);
              const subNbCollapseKey =
                options?.parentNotebookId !== undefined && targetParentId
                  ? `shelf:subnotebooks:${targetParentId}`
                  : "shelf:subnotebooks";
              const isShelfCollapsed = isSubNbMode
                ? Boolean(collapsedGroups[subNbCollapseKey])
                : effectiveScope.kind === "all"
                  ? allNotesShelfCollapsed
                  : Boolean(collapsedGroups["shelf:notebooks"]);

              const handleToggleShelfCollapse = () => {
                if (isSubNbMode) {
                  toggleGroupCollapsed(subNbCollapseKey);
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
                        {targetItems.length}
                      </span>
                    </button>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setNotebookColorHexDraft("");
                          setNotebookModal({
                            mode: "create",
                            name: "",
                            icon: "BookOpen",
                            color: undefined,
                            parentId: targetParentId,
                          });
                        }}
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
                      {targetItems.map((nb) => {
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
                            onClick={(e) => {
                              const newTab = e.metaKey || e.ctrlKey;
                              if (options?.onSelectNotebook) {
                                options.onSelectNotebook(nb, { newTab });
                                return;
                              }
                              handleSelectScope(
                                {
                                  kind: "notebook",
                                  notebookId: nb.id,
                                },
                                newTab
                                  ? { newTab: true, activate: true }
                                  : undefined,
                              );
                            }}
                            onAuxClick={(e) => {
                              if (e.button === 1 && options?.onSelectNotebook) {
                                e.preventDefault();
                                options.onSelectNotebook(nb, { newTab: true });
                              }
                            }}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" || e.key === " ") {
                                e.preventDefault();
                                if (options?.onSelectNotebook) {
                                  options.onSelectNotebook(nb);
                                  return;
                                }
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
                              if (hasNotesDragMime(types)) {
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
                              if (hasNotesDragMime(types)) {
                                const noteIds = extractNotesDragIds(
                                  e,
                                  activeDragNoteIdRef.current,
                                  activeDragNoteIdsRef.current,
                                );
                                clearAllDragStates();
                                if (noteIds.length === 0) return;
                                e.preventDefault();
                                handleMoveNoteToNotebook(
                                  noteIds.length === 1 ? noteIds[0] : noteIds,
                                  nb.id,
                                  { clearParent: true },
                                );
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
                            className={`group relative shrink-0 snap-start rounded-xl border flex flex-col justify-between transition-colors cursor-grab active:cursor-grabbing select-none hover:border-[var(--border-strong)] hover:bg-[var(--bg-surface-subtle)] ${
                              subNotebookCardSize === "xl"
                                ? "w-[340px] min-h-[154px] p-5 gap-4"
                                : subNotebookCardSize === "large"
                                  ? "w-[280px] min-h-[126px] p-4 gap-3.5"
                                  : "w-[228px] p-3 gap-2.5"
                            } ${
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
                            <div
                              className={`min-w-0 ${
                                subNotebookCardSize === "default"
                                  ? "space-y-1.5"
                                  : "space-y-2.5"
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2 min-w-0">
                                  {subNotebookCardSize === "xl" ? (
                                    <span
                                      className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0"
                                      style={{
                                        backgroundColor: "var(--accent-soft)",
                                      }}
                                    >
                                      <DynamicIcon
                                        name={iconName}
                                        className="w-5 h-5"
                                        style={{ color: "var(--accent)" }}
                                      />
                                    </span>
                                  ) : (
                                    <DynamicIcon
                                      name={iconName}
                                      className={
                                        subNotebookCardSize === "large"
                                          ? "w-5 h-5 shrink-0"
                                          : "w-4 h-4 shrink-0"
                                      }
                                      style={{ color: "var(--accent)" }}
                                    />
                                  )}
                                  <span
                                    className={`truncate ${
                                      subNotebookCardSize === "xl"
                                        ? "text-xs"
                                        : "text-[11px]"
                                    }`}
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
                                className={`font-display font-semibold leading-snug ${
                                  subNotebookCardSize === "xl"
                                    ? "text-[17px]"
                                    : subNotebookCardSize === "large"
                                      ? "text-[15px]"
                                      : "text-[13.5px]"
                                } ${
                                  subNotebookWrapTitle
                                    ? "whitespace-normal break-words"
                                    : "truncate"
                                }`}
                                style={{ color: "var(--text-primary)" }}
                              >
                                {nb.name}
                              </div>
                            </div>

                            <div
                              className={`border-t flex items-center justify-between gap-2 font-mono tabular-nums ${
                                subNotebookCardSize === "xl"
                                  ? "pt-3 text-xs"
                                  : subNotebookCardSize === "large"
                                    ? "pt-2.5 text-[11.5px]"
                                    : "pt-2 text-[11px]"
                              }`}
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

            if (effectiveScope.kind === "space" && activeSpace) {
              return (
                <NoteSpaceCanvas
                  space={activeSpace}
                  notebooks={notebooks}
                  notebookMap={notebookMap}
                  allNotes={allNotes}
                  noteBodiesMap={noteBodiesMap}
                  onEditSpace={(sp) => setSpaceModal({ mode: "edit", space: sp })}
                  onUpdateSpace={updateNoteSpace}
                  onUnpinNoteFromSpace={handleUnpinNoteFromSpace}
                  onOpenNote={handleOpenNoteById}
                  onOpenNotebook={(notebookId) =>
                    handleSelectScope({ kind: "notebook", notebookId })
                  }
                  onCreateNote={handleCreateNoteDirect}
                  onMoveNoteToNotebook={handleMoveNoteToNotebook}
                  onRequestMoveNote={(note) => setMoveModalNoteIds([note.id])}
                />
              );
            }

            if (effectiveScope.kind === "notebooks") {
              return (
                <NotebooksSmartCanvas
                  notebooks={notebooks}
                  notebookMap={notebookMap}
                  notebookChildrenMap={notebookChildrenMap}
                  directNoteCounts={notebookCounts.counts}
                  notebookStatsMap={notebookStatsMap}
                  allNotes={allNotes}
                  noteBodiesMap={noteBodiesMap}
                  onOpenNote={handleOpenNoteById}
                  onCreateNoteInNotebook={(nbId) =>
                    handleCreateNoteDirect({ notebookId: nbId })
                  }
                  onRequestMoveNote={(note) => setMoveModalNoteIds([note.id])}
                  onOpenNotebook={(notebookId) =>
                    handleSelectScope({ kind: "notebook", notebookId })
                  }
                  onCreateNotebook={(parentId) => {
                    setNotebookColorHexDraft("");
                    setNotebookModal({
                      mode: "create",
                      name: "",
                      icon: "BookOpen",
                      color: undefined,
                      parentId,
                    });
                  }}
                  onEditNotebook={(nb) => {
                    setNotebookColorHexDraft(nb.color || "");
                    setNotebookModal({
                      mode: "edit",
                      notebook: nb,
                      name: nb.name,
                      icon: resolveNotebookIconName(nb.icon),
                      color: nb.color,
                      parentId: nb.parentId ?? null,
                    });
                  }}
                  onDeleteNotebook={handleDeleteNotebook}
                  onNestNotebook={handleNestNotebookUnderParent}
                />
              );
            }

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
                  noteBodiesMap={noteBodiesMap}
                  scrollContainerRef={mainScrollRef}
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

            if (isSplitNotesViewActive) {
              return (
                <NotebookSplitWorkspace
                  scopeKind={effectiveScope.kind}
                  activeNotebookId={activeNotebook?.id ?? null}
                  activeNotebook={activeNotebook ?? null}
                  notebooks={notebooks}
                  notebookMap={notebookMap}
                  notebookChildrenMap={notebookChildrenMap}
                  notebookStatsMap={notebookStatsMap}
                  spaces={spaces}
                  notes={filteredNotes}
                  allActiveNotes={allNotes}
                  noteBodiesMap={noteBodiesMap}
                  selectedNoteId={
                    effectiveSplitPreviewNote?.id ?? splitPreviewNoteId
                  }
                  includeNested={notebookIncludeNested}
                  onToggleIncludeNested={setNotebookIncludeNested}
                  showIcon={visibleProps.icon}
                  wrapTitle={visibleProps.wrapTitle}
                  subNotebookWrapTitle={subNotebookWrapTitle}
                  connectionsOpen={connOpenDesktop}
                  draggingNoteId={draggingNoteId}
                  activeDragNoteIdRef={activeDragNoteIdRef}
                  onSelectNote={(id) => {
                    setSplitPreviewNoteId(id);
                    setFocusedNoteId(id);
                  }}
                  onOpenNote={handleOpenNoteById}
                  onSwitchNotebookScope={(nbId) => {
                    const targetKey = nbId ? `nb:${nbId}` : "sv:all";
                    setViewModeByScope((prev) => ({
                      ...prev,
                      [targetKey]: "split",
                    }));
                    handleSelectScope(
                      nbId
                        ? { kind: "notebook", notebookId: nbId }
                        : { kind: "all" },
                    );
                  }}
                  onOpenNotebookInTab={(notebookId) =>
                    handleSelectScope(
                      { kind: "notebook", notebookId },
                      { newTab: true, activate: true },
                    )
                  }
                  onCreateNote={(options) => {
                    const created = addNotePage({
                      title: "",
                      content: "",
                      notebookId:
                        options?.notebookId ?? activeNotebook?.id ?? null,
                      parentId: options?.parentId ?? null,
                      tags: options?.tags,
                      pinned: options?.pinned,
                      syncToTimeline:
                        workspace.settings.defaultNoteTimelineSync ?? false,
                    });
                    setSplitPreviewNoteId(created.id);
                    setFocusedNoteId(created.id);
                  }}
                  onCreateSubNotebook={(parentId) => {
                    setNotebookColorHexDraft("");
                    setNotebookModal({
                      mode: "create",
                      name: "",
                      icon: "BookOpen",
                      color: undefined,
                      parentId,
                    });
                  }}
                  onEditNotebook={(nb) => {
                    setNotebookColorHexDraft(nb.color || "");
                    setNotebookModal({
                      mode: "edit",
                      notebook: nb,
                      name: nb.name,
                      icon: resolveNotebookIconName(nb.icon),
                      color: nb.color,
                      parentId: nb.parentId ?? null,
                    });
                  }}
                  onDeleteNotebook={handleDeleteNotebook}
                  onNoteContextMenu={handleItemContextMenu}
                  onOpenMobileNoteSheet={handleOpenMobileNoteSheet}
                  onTogglePin={(targetNote) => {
                    updateEntry(targetNote.id, {
                      pinned: !targetNote.pinned,
                    });
                    pushToast(
                      targetNote.pinned ? "Note unpinned" : "Note pinned",
                      "success",
                    );
                  }}
                  onRequestMoveNote={(targetNote) =>
                    setMoveModalNoteIds([targetNote.id])
                  }
                  onToggleConnections={(noteId) => {
                    setFocusedNoteId(noteId);
                    setConnOpenDesktop((v) => !v);
                  }}
                  onNotebookContextMenu={(nb, e) =>
                    setNotebookCardMenu({
                      notebook: nb,
                      x: e.clientX,
                      y: e.clientY,
                    })
                  }
                  onDropNotesOnNotebook={(ids, targetNbId) => {
                    handleMoveNoteToNotebook(ids, targetNbId);
                  }}
                  onDropNotesOnTag={(ids, tag) => {
                    ids.forEach((id) => {
                      const n = anyNoteById.get(id);
                      if (!n) return;
                      if (tag === null) {
                        if (!n.tags || n.tags.length === 0) return;
                        updateEntry(id, { tags: [] });
                        return;
                      }
                      const existing = n.tags || [];
                      if (
                        existing.some(
                          (t) => t.toLowerCase() === tag.toLowerCase(),
                        )
                      ) {
                        return;
                      }
                      updateEntry(id, { tags: [tag, ...existing] });
                    });
                    pushToast(
                      tag === null ? "Cleared tags" : `Tagged #${tag}`,
                      "success",
                    );
                  }}
                  onDropNotesOnPinned={(ids, pinned) => {
                    ids.forEach((id) => updateEntry(id, { pinned }));
                    pushToast(
                      pinned ? "Note pinned" : "Note unpinned",
                      "success",
                    );
                  }}
                  onClearDragStates={clearAllDragStates}
                  renderNoteCard={(note) =>
                    renderGridCard(note, false, undefined, "splitgrid")
                  }
                  renderNoteTableHeader={(tableKey) =>
                    renderTableHeader("Notebook", tableKey)
                  }
                  renderNoteTableRow={(note) =>
                    renderListRow(note, false, undefined, "splittable")
                  }
                  renderNotebooksShelfForParent={(
                    parentNotebookId,
                    onSelectNotebook,
                  ) => {
                    const items =
                      parentNotebookId ===
                      (effectiveScope.kind === "notebook" && activeNotebook
                        ? activeNotebook.id
                        : null)
                        ? notebooksShelfItems
                        : parentNotebookId
                          ? (notebookChildrenMap.get(parentNotebookId) ?? [])
                          : notebooksShelfItems;
                    return renderNotebooksShelf({
                      parentNotebookId,
                      items,
                      onSelectNotebook,
                    });
                  }}
                />
              );
            }

            if (filteredNotes.length === 0) {
              return (
                <div className="space-y-6">
                  {shelfSection}
                  <div
                    className="rounded-2xl border border-dashed py-14 px-4 text-center space-y-2"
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

              const listBatches = groupedListNotes.map((group) => {
                const groupKey = `list:${group.key}`;
                const isCollapsed = Boolean(collapsedGroups[groupKey]);
                if (isCollapsed) {
                  return { group, groupKey, isCollapsed, slice: [] as typeof group.notes };
                }
                const take = Math.max(0, remainingBudget);
                const slice = group.notes.slice(0, take);
                remainingBudget = Math.max(0, remainingBudget - slice.length);
                return { group, groupKey, isCollapsed, slice };
              });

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
                          (effectiveViewMode === "grid" ? (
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

                  {hasMoreVisibleNotes && (
                    <div
                      ref={loadMoreSentinelRef}
                      className="h-4 w-full"
                      aria-hidden="true"
                    />
                  )}
                </div>
              );
            }

            if (effectiveScope.kind === "book_notes") {
              let remainingBudget = visibleLimit;

              const bookBatches = groupedBookNotes.map((group) => {
                const groupKey = `book:${group.key}`;
                const isCollapsed = Boolean(collapsedGroups[groupKey]);
                if (isCollapsed) {
                  return { group, groupKey, isCollapsed, slice: [] as Entry[] };
                }
                const take = Math.max(0, remainingBudget);
                const slice = group.notes.slice(0, take);
                remainingBudget = Math.max(0, remainingBudget - slice.length);
                return { group, groupKey, isCollapsed, slice };
              });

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
                          (effectiveViewMode === "grid" ? (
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

                  {hasMoreVisibleNotes && (
                    <div
                      ref={loadMoreSentinelRef}
                      className="h-4 w-full"
                      aria-hidden="true"
                    />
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

            const renderedSections = noteSections.map((sec) => {
              const isCollapsible = Boolean(sec.label);
              const isCollapsed = isCollapsible && Boolean(collapsedGroups[sec.key]);
              if (isCollapsed) {
                return { sec, isCollapsible, isCollapsed, slice: [] as Entry[] };
              }
              const take = Math.max(0, remainingBudget);
              const slice = sec.notes.slice(0, take);
              remainingBudget = Math.max(0, remainingBudget - slice.length);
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
              const take = Math.max(0, remainingBudget);
              nbBookSlice = notebookBookNotes.slice(0, take);
              remainingBudget = Math.max(0, remainingBudget - nbBookSlice.length);
            }

            const isNbListCollapsed = Boolean(collapsedGroups["nb:list-notes"]);
            let nbListSlice: Entry[] = [];
            if (showNotebookLists && !isNbListCollapsed) {
              const take = Math.max(0, remainingBudget);
              nbListSlice = notebookListNotes.slice(0, take);
              remainingBudget = Math.max(0, remainingBudget - nbListSlice.length);
            }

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
                          (effectiveViewMode === "grid" ? (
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
                              (effectiveViewMode === "grid" ? (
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
                              (effectiveViewMode === "grid" ? (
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

                  {hasMoreVisibleNotes && (
                    <div
                      ref={loadMoreSentinelRef}
                      className="h-4 w-full"
                      aria-hidden="true"
                    />
                  )}
                </div>
              </div>
            );
          })()}
          </div>

          {/* Unified Floating Multi-Select Bulk Actions Bar */}
          {selectedNoteIds.size > 0 && (() => {
            const noteTagDirectory = (() => {
              const map = new Map<string, { label: string; count: number }>();
              for (const n of allNotes) {
                for (const t of n.tags || []) {
                  const k = t.trim().toLowerCase();
                  if (!k) continue;
                  const prev = map.get(k);
                  if (prev) prev.count += 1;
                  else map.set(k, { label: t.trim(), count: 1 });
                }
              }
              return Array.from(map.entries())
                .map(([key, v]) => ({ key, label: v.label, count: v.count }))
                .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
            })();
            const selectedNoteTags = (() => {
              const map = new Map<string, { label: string; count: number }>();
              selectedNoteIds.forEach((id) => {
                const n = anyNoteById.get(id);
                if (!n) return;
                for (const t of n.tags || []) {
                  const k = t.trim().toLowerCase();
                  if (!k) continue;
                  const prev = map.get(k);
                  if (prev) prev.count += 1;
                  else map.set(k, { label: t.trim(), count: 1 });
                }
              });
              return Array.from(map.entries())
                .map(([key, v]) => ({ key, label: v.label, count: v.count }))
                .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
            })();
            const allPinned = Array.from(selectedNoteIds).every((id) =>
              Boolean(anyNoteById.get(id)?.pinned),
            );
            const editChangeCount =
              (bulkEditState.applyTags ? 1 : 0) +
              (bulkEditState.applyPin ? 1 : 0) +
              (bulkEditState.applyArchive ? 1 : 0);

            return (
              <>
                <UnifiedBulkBar
                  positionMode="absolute"
                  bottomClassName="bottom-3"
                  maxWidthClassName="max-w-4xl"
                  selectedCount={selectedNoteIds.size}
                  totalVisibleCount={filteredNotes.length}
                  itemLabel={selectedNoteIds.size === 1 ? "note" : "notes"}
                  onSelectAll={() =>
                    setSelectedNoteIds(new Set(filteredNotes.map((n) => n.id)))
                  }
                  onClearSelection={() => setSelectedNoteIds(new Set())}
                  onInvertSelection={() => {
                    const next = new Set<string>();
                    for (const n of filteredNotes) {
                      if (!selectedNoteIds.has(n.id)) next.add(n.id);
                    }
                    setSelectedNoteIds(next);
                  }}
                  onExitMode={() => {
                    setBulkTagOpen(false);
                    setBulkEditOpen(false);
                    clearSelection();
                  }}
                  popover={
                    bulkTagOpen ? (
                      <UnifiedBulkTagPopover
                        selectedCount={selectedNoteIds.size}
                        suggestions={noteTagDirectory}
                        quickSuggestions={selectedNoteTags}
                        onApply={handleBulkApplyTags}
                        onClose={() => setBulkTagOpen(false)}
                      />
                    ) : undefined
                  }
                  actions={
                    <>
                      <BulkBarButton
                        icon={
                          <FolderInput
                            className="w-3.5 h-3.5"
                            style={{ color: "var(--accent)" }}
                          />
                        }
                        onClick={() =>
                          setMoveModalNoteIds(Array.from(selectedNoteIds))
                        }
                        aria-label="Move selected notes to notebook"
                      >
                        Move
                      </BulkBarButton>

                      <BulkBarButton
                        variant={bulkTagOpen ? "active" : "default"}
                        icon={<Tag className="w-3.5 h-3.5" />}
                        onClick={() => setBulkTagOpen((v) => !v)}
                      >
                        Tags
                      </BulkBarButton>

                      <BulkBarButton
                        variant={allPinned ? "active" : "default"}
                        icon={<Pin className="w-3.5 h-3.5" />}
                        onClick={handleBulkTogglePin}
                      >
                        {allPinned ? "Unpin" : "Pin"}
                      </BulkBarButton>

                      <BulkBarButton
                        icon={<SlidersHorizontal className="w-3.5 h-3.5" />}
                        onClick={() => {
                          setBulkTagOpen(false);
                          setBulkEditState({
                            applyTags: false,
                            tags: [],
                            tagsMode: "add",
                            applyPin: false,
                            pinned: true,
                            applyArchive: false,
                            archive: true,
                          });
                          setBulkEditOpen(true);
                        }}
                      >
                        Edit All
                      </BulkBarButton>

                      <BulkBarButton
                        icon={<Archive className="w-3.5 h-3.5" />}
                        onClick={handleBulkArchive}
                      >
                        Archive
                      </BulkBarButton>

                      <BulkBarButton
                        variant="danger"
                        icon={<Trash2 className="w-3.5 h-3.5" />}
                        onClick={handleBulkDelete}
                      >
                        Delete
                      </BulkBarButton>
                    </>
                  }
                />

                <UnifiedBulkEditModal
                  open={bulkEditOpen}
                  title="Bulk Edit Notes"
                  selectedCount={selectedNoteIds.size}
                  changeCount={editChangeCount}
                  onClose={() => setBulkEditOpen(false)}
                  onApply={handleApplyBulkEdit}
                >
                  <BulkEditFieldRow
                    label="Tags"
                    enabled={bulkEditState.applyTags}
                    onToggle={(v) =>
                      setBulkEditState((s) => ({ ...s, applyTags: v }))
                    }
                  >
                    <TagChipEditor
                      kind="tags"
                      values={bulkEditState.tags}
                      onChange={(tags) =>
                        setBulkEditState((s) => ({ ...s, tags }))
                      }
                      suggestions={noteTagDirectory}
                      quickSuggestions={selectedNoteTags}
                      quickSuggestionsLabel="On selected notes"
                      bulkMode={bulkEditState.tagsMode}
                      onBulkModeChange={(tagsMode) =>
                        setBulkEditState((s) => ({ ...s, tagsMode }))
                      }
                      compact
                    />
                  </BulkEditFieldRow>

                  <BulkEditFieldRow
                    label="Pinned"
                    enabled={bulkEditState.applyPin}
                    onToggle={(v) =>
                      setBulkEditState((s) => ({ ...s, applyPin: v }))
                    }
                  >
                    <div className="inline-flex gap-1.5">
                      {[
                        { val: true, label: "Pin notes" },
                        { val: false, label: "Unpin notes" },
                      ].map((opt) => (
                        <button
                          key={String(opt.val)}
                          type="button"
                          onClick={() =>
                            setBulkEditState((s) => ({ ...s, pinned: opt.val }))
                          }
                          className="h-7 px-3 rounded-lg border text-xs font-medium cursor-pointer"
                          style={{
                            backgroundColor:
                              bulkEditState.pinned === opt.val
                                ? "var(--accent-soft)"
                                : "var(--bg-surface-subtle)",
                            borderColor:
                              bulkEditState.pinned === opt.val
                                ? "var(--accent)"
                                : "var(--border-subtle)",
                            color:
                              bulkEditState.pinned === opt.val
                                ? "var(--accent)"
                                : "var(--text-secondary)",
                          }}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </BulkEditFieldRow>

                  <BulkEditFieldRow
                    label="Archive Status"
                    enabled={bulkEditState.applyArchive}
                    onToggle={(v) =>
                      setBulkEditState((s) => ({ ...s, applyArchive: v }))
                    }
                  >
                    <div className="inline-flex gap-1.5">
                      {[
                        { val: true, label: "Archive notes" },
                        { val: false, label: "Unarchive notes" },
                      ].map((opt) => (
                        <button
                          key={String(opt.val)}
                          type="button"
                          onClick={() =>
                            setBulkEditState((s) => ({ ...s, archive: opt.val }))
                          }
                          className="h-7 px-3 rounded-lg border text-xs font-medium cursor-pointer"
                          style={{
                            backgroundColor:
                              bulkEditState.archive === opt.val
                                ? "var(--accent-soft)"
                                : "var(--bg-surface-subtle)",
                            borderColor:
                              bulkEditState.archive === opt.val
                                ? "var(--accent)"
                                : "var(--border-subtle)",
                            color:
                              bulkEditState.archive === opt.val
                                ? "var(--accent)"
                                : "var(--text-secondary)",
                          }}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </BulkEditFieldRow>
                </UnifiedBulkEditModal>
              </>
            );
          })()}
        </div>
        )}
      </div>

      {/* Right Docked Connection Map (Tree & Anytype Graph — browser views only; active tabs use NotesReaderInspector) */}
      {!showEmptyPicker && !activeTabNote && (
        <NotesConnectionMap
          allNotes={allNotes}
          notebooks={notebooks}
          focusedNoteId={activeCanvasNoteId ?? focusedNoteId}
          isOpenDesktop={connOpenDesktop}
          isOpenMobile={false}
          mode={connMode}
          onModeChange={setConnMode}
          onFocusNote={setFocusedNoteId}
          onOpenNote={handleOpenNoteById}
          onUpdateNoteContent={handleUpdateNoteContentById}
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
      )}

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
      <BottomSheet
        isOpen={Boolean(notebookModal)}
        onClose={() => setNotebookModal(null)}
        responsiveModal
        maxWidthClass="sm:max-w-md"
        maxHeightClass="max-h-[90dvh]"
        title={
          notebookModal
            ? notebookModal.mode === "create"
              ? "New Notebook"
              : "Edit Notebook"
            : ""
        }
        ariaLabel={
          notebookModal
            ? notebookModal.mode === "create"
              ? "New Notebook"
              : "Edit Notebook"
            : "Notebook"
        }
      >
        {notebookModal && (
          <form onSubmit={handleSaveNotebookModal} className="p-5 space-y-4">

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
                className="w-full h-10 sm:h-9 px-3 rounded-lg border text-sm outline-none"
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
              <ThemedSelect
                value={notebookModal.parentId ?? ""}
                onChange={(v) =>
                  setNotebookModal({
                    ...notebookModal,
                    parentId: v || null,
                  })
                }
                options={[
                  { value: "", label: "None (Top-level notebook)" },
                  ...notebooks
                    .filter((nb) => {
                      if (
                        notebookModal.mode === "edit" &&
                        notebookModal.notebook
                      ) {
                        return !wouldCreateNotebookCycle(
                          notebookModal.notebook.id,
                          nb.id,
                          notebooks,
                        );
                      }
                      return true;
                    })
                    .map((nb) => {
                      const path = [
                        ...getNotebookAncestorChain(nb.id, notebookMap),
                        nb,
                      ]
                        .map((x) => x.name)
                        .join(" / ");
                      return { value: nb.id, label: path };
                    }),
                ]}
                ariaLabel="Parent notebook"
                menuTitle="Parent Notebook"
                fullWidth
                size="md"
              />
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
                    style={{ color: notebookModal.color || "var(--accent)" }}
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

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label
                  className="text-xs font-medium"
                  style={{ color: "var(--text-secondary)" }}
                >
                  Color
                </label>
                <div className="flex items-center gap-2">
                  {notebookModal.color && (
                    <button
                      type="button"
                      onClick={() => {
                        setNotebookModal({ ...notebookModal, color: undefined });
                        setNotebookColorHexDraft("");
                      }}
                      className="text-[11px] hover:underline cursor-pointer"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Use default accent
                    </button>
                  )}
                  <span
                    className="text-[11px] font-mono tabular-nums uppercase"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {notebookModal.color || "Default"}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {LIST_COLOR_SWATCHES.map((hex) => {
                  const selected =
                    (notebookModal.color || "").toLowerCase() ===
                    hex.toLowerCase();
                  return (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => {
                        setNotebookModal({ ...notebookModal, color: hex });
                        setNotebookColorHexDraft(hex);
                      }}
                      aria-label={`Select color ${hex}`}
                      aria-pressed={selected}
                      className={`w-7 h-7 sm:w-6 sm:h-6 rounded-full flex items-center justify-center transition-transform cursor-pointer shrink-0 ${
                        selected
                          ? "ring-2 ring-offset-2 ring-[var(--accent)] ring-offset-[var(--bg-elevated)] scale-110"
                          : "hover:scale-105"
                      }`}
                      style={{ backgroundColor: hex }}
                    >
                      {selected && (
                        <Check className="w-3.5 h-3.5 sm:w-3 sm:h-3 text-white" />
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2 pt-0.5">
                <label
                  className="relative w-9 h-9 sm:w-8 sm:h-8 rounded-lg border overflow-hidden shrink-0 cursor-pointer"
                  title="Pick custom color"
                  style={{
                    borderColor: "var(--border-subtle)",
                    backgroundColor: notebookModal.color || "var(--accent)",
                  }}
                >
                  <input
                    type="color"
                    aria-label="Custom color picker"
                    value={
                      normalizeHexColor(notebookModal.color || "") ||
                      DEFAULT_LIST_COLOR
                    }
                    onChange={(e) => {
                      const next = e.target.value.toLowerCase();
                      setNotebookModal({ ...notebookModal, color: next });
                      setNotebookColorHexDraft(next);
                    }}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                  />
                </label>
                <input
                  type="text"
                  value={notebookColorHexDraft}
                  onChange={(e) => {
                    const nextRaw = e.target.value;
                    setNotebookColorHexDraft(nextRaw);
                    if (!nextRaw.trim()) {
                      setNotebookModal({ ...notebookModal, color: undefined });
                      return;
                    }
                    const trimmed = nextRaw.trim();
                    const withHash = trimmed.startsWith("#")
                      ? trimmed
                      : `#${trimmed}`;
                    if (/^#[0-9a-fA-F]{6}$/.test(withHash)) {
                      setNotebookModal({
                        ...notebookModal,
                        color: withHash.toLowerCase(),
                      });
                    }
                  }}
                  onBlur={() => {
                    if (!notebookColorHexDraft.trim()) {
                      setNotebookModal({ ...notebookModal, color: undefined });
                      setNotebookColorHexDraft("");
                      return;
                    }
                    const normalized = normalizeHexColor(notebookColorHexDraft);
                    if (normalized) {
                      setNotebookModal({
                        ...notebookModal,
                        color: normalized,
                      });
                      setNotebookColorHexDraft(normalized);
                    } else {
                      setNotebookColorHexDraft(notebookModal.color || "");
                    }
                  }}
                  placeholder="Default accent (or #4f46e5)"
                  maxLength={7}
                  aria-label="Custom hex color"
                  className="flex-1 min-w-0 h-9 sm:h-8 px-2.5 rounded-lg border text-xs font-mono outline-none focus:border-[var(--accent)]"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }}
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setNotebookModal(null)}
                className="h-9 sm:h-8 px-3.5 sm:px-3 rounded-lg border text-xs font-medium"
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
                className="h-9 sm:h-8 px-4 sm:px-3.5 rounded-lg text-xs font-semibold disabled:opacity-40"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-fg)",
                }}
              >
                {notebookModal.mode === "create" ? "Create Notebook" : "Save"}
              </button>
            </div>
          </form>
        )}
      </BottomSheet>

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
              handleSelectScope(
                { kind: "notebook", notebookId: notebookCardMenu.notebook.id },
                { newTab: true, activate: true },
              );
              setNotebookCardMenu(null);
            }}
            className="w-full px-2.5 py-1.5 rounded-lg text-left flex items-center gap-2 hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
          >
            <ExternalLink className="w-3.5 h-3.5 opacity-75" />
            <span>Open in New Tab</span>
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
              setNotebookColorHexDraft("");
              setNotebookModal({
                mode: "create",
                name: "",
                icon: "BookOpen",
                color: undefined,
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
              setNotebookColorHexDraft(nb.color || "");
              setNotebookModal({
                mode: "edit",
                notebook: nb,
                name: nb.name,
                icon: resolveNotebookIconName(nb.icon),
                color: nb.color,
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

      <NoteSpaceModal
        open={Boolean(spaceModal)}
        mode={spaceModal?.mode ?? "create"}
        initialSpace={spaceModal?.space}
        notebooks={notebooks}
        allNotes={allNotes}
        allWorkspaceTags={allWorkspaceTags}
        onClose={() => setSpaceModal(null)}
        onSave={handleSaveSpaceModal}
      />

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
        spaces={spaces}
        onSelectScope={handleSelectScope}
        onOpenNote={(noteId, opts) => {
          if (opts?.searchHighlight?.query.trim()) {
            const nextNonce = searchHighlightNonceRef.current++;
            setSearchHighlightRequest({
              noteId,
              query: opts.searchHighlight.query,
              targetMatchIndex: opts.searchHighlight.targetMatchIndex,
              targetSnippetText: opts.searchHighlight.targetSnippetText,
              targetSnippetOrdinal: opts.searchHighlight.targetSnippetOrdinal,
              nonce: nextNonce,
            });
          } else {
            setSearchHighlightRequest(null);
          }
          handleOpenNoteById(noteId, {
            newTab: opts?.newTab,
            activate: opts?.newTab ? false : true,
            preview: opts?.preview,
            preserveSearchHighlight: Boolean(opts?.searchHighlight?.query.trim()),
          });
        }}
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

      <NotesGlobalDisplayModal
        open={globalDisplayOpen}
        onClose={() => setGlobalDisplayOpen(false)}
        isDesktop={isDesktop}
        defaultViewMode={defaultViewMode}
        onChangeDefaultViewMode={(mode) => setDefaultViewMode(mode)}
        onApplyToAll={() => {
          clearNoteWidthOverrides();
          setViewModeByScope({});
          pushToast("Applied defaults to all notes and scopes", "success");
        }}
      />

      <NoteMoveDestinationModal
        open={Boolean(moveModalNoteIds && moveModalNoteIds.length > 0)}
        noteIds={moveModalNoteIds || []}
        notes={[...allNotes, ...archivedNotes]}
        notebooks={notebooks}
        onClose={() => setMoveModalNoteIds(null)}
        onMoveToNotebook={(ids, targetNotebookId) => {
          handleMoveNoteToNotebook(
            ids.length === 1 ? ids[0] : ids,
            targetNotebookId,
          );
          if (selectedNoteIds.size > 0 && ids.some((id) => selectedNoteIds.has(id))) {
            clearSelection();
          }
        }}
        onMoveToParentPage={(ids, targetParentId) => {
          handleNestNoteUnderParent(ids, targetParentId);
          if (selectedNoteIds.size > 0 && ids.some((id) => selectedNoteIds.has(id))) {
            clearSelection();
          }
        }}
        onCreateNotebook={(name, icon, parentId) =>
          addNoteNotebook(name, icon || "BookOpen", parentId ?? null)
        }
      />

      {(() => {
        const mobileNote = mobileActionNoteId
          ? anyNoteById.get(mobileActionNoteId) || null
          : null;
        if (!mobileNote) return null;
        const meta = getNoteEffectiveMeta(mobileNote, noteBodiesMap);
        const mobileNb = mobileNote.notebookId
          ? notebookMap.get(mobileNote.notebookId)
          : null;
        const mobileParent = mobileNote.parentId
          ? noteById.get(mobileNote.parentId)
          : null;
        return (
          <NotesMobileActionSheet
            note={mobileNote}
            notebookName={mobileNb?.name ?? null}
            parentTitle={mobileParent ? mobileParent.title || "Untitled Note" : null}
            updatedDay={meta.updatedDay}
            wordCount={meta.wordCount}
            subCount={directChildCounts.get(mobileNote.id) || 0}
            isSelected={selectedNoteIds.has(mobileNote.id)}
            onClose={() => setMobileActionNoteId(null)}
            onOpenNote={(n) => handleOpenNoteById(n.id, { preview: false })}
            onOpenInNewTab={(n) => {
              handleOpenNoteById(n.id, { newTab: true, activate: false });
              pushToast("Opened in background tab", "success");
            }}
            onTogglePin={(n) => {
              updateEntry(n.id, { pinned: !n.pinned });
              pushToast(n.pinned ? "Note unpinned" : "Note pinned", "success");
            }}
            onMoveNote={(n) => setMoveModalNoteIds([n.id])}
            onDuplicateNote={(n) => handleDuplicateNote(n)}
            onToggleSelect={(n) => {
              setSelectionMode(true);
              toggleNoteSelection(n.id);
            }}
            onArchiveOrRestoreNote={(n) => {
              if (n.archived) {
                archiveNotePage(n.id, false, "promote");
              } else {
                requestDeleteOrArchiveNote(n, "archive");
              }
            }}
            onDeleteNote={(n) => requestDeleteOrArchiveNote(n, "delete")}
          />
        );
      })()}

      {/* Mobile Workspace Tree Drawer (≡ Button on < lg) */}
      <MobileTreeDrawer
        isOpen={mobileTreeDrawerOpen}
        onClose={() => setMobileTreeDrawerOpen(false)}
        title="Notes Workspace"
        subtitle={`${notebooks.length} notebooks · ${allNotes.length} notes`}
      >
        <NotesWorkspaceTree
          variant="tab"
          allNotes={allNotes}
          archivedNotesCount={archivedNotes.length}
          bookNotesCount={bookNotes.length}
          listNotesCount={listNotes.length}
          customSmartViews={customSmartViews}
          onOpenCustomSmartViewsModal={(editId) =>
            setCustomSmartViewsModalState({ open: true, editId: editId ?? null })
          }
          notebooks={notebooks}
          spaces={spaces}
          scope={effectiveScope}
          isScopeActiveOnCanvas={isScopeActiveOnCanvas}
          activeCanvasNoteId={activeCanvasNoteId}
          openTabIds={openTabIds}
          onSelectScope={(nextScope, opts) => {
            setMobileTreeDrawerOpen(false);
            handleSelectScope(nextScope, opts);
          }}
          onOpenNote={(noteId, opts) => {
            setMobileTreeDrawerOpen(false);
            handleOpenNoteById(noteId, opts);
          }}
          onOpenQuickSwitcher={() => {
            setMobileTreeDrawerOpen(false);
            setQuickSwitcherOpen(true);
          }}
          onCreateNote={(opts) => {
            setMobileTreeDrawerOpen(false);
            return handleCreateNoteDirect(opts);
          }}
          onOpenTemplateModal={(nbId) => {
            setMobileTreeDrawerOpen(false);
            setTemplateModalNotebookId(nbId);
            setTemplateModalOpen(true);
          }}
          onOpenGlobalDisplay={() => {
            setMobileTreeDrawerOpen(false);
            setGlobalDisplayOpen(true);
          }}
          onRenameNote={(noteId, newTitle) => updateEntry(noteId, { title: newTitle })}
          onUpdateNoteIcon={(noteId, icon) => updateEntry(noteId, { icon })}
          onDuplicateNote={(n) => {
            setMobileTreeDrawerOpen(false);
            handleDuplicateNote(n);
          }}
          onTogglePinNote={(note) => {
            updateEntry(note.id, { pinned: !note.pinned });
            pushToast(note.pinned ? "Note unpinned" : "Note pinned", "success");
          }}
          onDeleteNote={(note) => {
            setMobileTreeDrawerOpen(false);
            requestDeleteOrArchiveNote(note, "delete");
          }}
          onCreateNotebook={(parentId = null) => {
            setMobileTreeDrawerOpen(false);
            setNotebookColorHexDraft("");
            setNotebookModal({
              mode: "create",
              name: "",
              icon: "BookOpen",
              color: undefined,
              parentId,
            });
          }}
          onEditNotebook={(nb) => {
            setMobileTreeDrawerOpen(false);
            setNotebookColorHexDraft(nb.color || "");
            setNotebookModal({
              mode: "edit",
              notebook: nb,
              name: nb.name,
              icon: resolveNotebookIconName(nb.icon),
              color: nb.color,
              parentId: nb.parentId ?? null,
            });
          }}
          onRenameNotebook={(nbId, name) => updateNoteNotebook(nbId, { name })}
          onUpdateNotebookIcon={(nbId, icon) => updateNoteNotebook(nbId, { icon })}
          onDeleteNotebook={(nb) => {
            setMobileTreeDrawerOpen(false);
            handleDeleteNotebook(nb);
          }}
          externalDraggedNoteId={draggingNoteId}
          onRequestMoveNote={(noteId) => {
            setMobileTreeDrawerOpen(false);
            setMoveModalNoteIds([noteId]);
          }}
          onNestNotebookUnderParent={handleNestNotebookUnderParent}
          onNestNoteUnderParent={handleNestNoteUnderParent}
          onMoveNoteToNotebook={handleMoveNoteToNotebook}
          onReorderNotebook={reorderNoteNotebooks}
          onReorderNoteSibling={handleReorderNoteSibling}
          onCreateSpace={() => {
            setMobileTreeDrawerOpen(false);
            setSpaceModal({ mode: "create" });
          }}
          onEditSpace={(sp) => {
            setMobileTreeDrawerOpen(false);
            setSpaceModal({ mode: "edit", space: sp });
          }}
          onDeleteSpace={handleDeleteSpace}
          onReorderSpace={reorderNoteSpaces}
          onAddItemToSpace={handleAddItemToSpace}
        />
      </MobileTreeDrawer>

      {/* New Tab Hub Modal (+ Button) */}
      <NewTabHubModal<NotesDestination>
        isOpen={newTabHubOpen}
        onClose={() => setNewTabHubOpen(false)}
        title="Open in New Notes Tab"
        searchPlaceholder="Search notes, notebooks, spaces, or views..."
        quickActions={newTabHubQuickActions}
        smartViews={newTabHubSmartViews}
        containers={newTabHubContainers}
        containerSectionLabel="Spaces & Notebooks"
        recentItems={newTabHubRecentNotes}
        recentSectionLabel="Recent Notes"
        onSelectDestination={(dest) =>
          navigateNotesTab(dest, { newTab: true, activate: true })
        }
      />

      <CustomSmartViewsModal
        open={customSmartViewsModalState.open}
        initialTarget="notes"
        initialEditId={customSmartViewsModalState.editId}
        onClose={() => setCustomSmartViewsModalState({ open: false, editId: null })}
        onSelectCreated={(_target, smartViewId) => {
          handleSelectScope({ kind: "custom_smart", smartViewId });
          setCustomSmartViewsModalState({ open: false, editId: null });
        }}
      />
    </div>
  );
};
