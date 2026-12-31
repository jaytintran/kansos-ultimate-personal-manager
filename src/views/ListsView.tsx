import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MobileNavDrawerTrigger } from "../components/MobileNavContext";
import { ThemedSelect } from "../components/ui/ThemedSelect";
import { matchesActionShortcut } from "../lib/keyboardShortcuts";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  Bookmark,
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Circle,
  Clock,
  Columns2,
  Columns3,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  FolderPlus,
  Globe,
  GripVertical,
  Hash,
  Inbox,
  LayoutGrid,
  Layers,
  Leaf,
  Link2,
  List as ListIcon,
  ListFilter,
  Lock,
  MoreHorizontal,
  MoreVertical,
  Palette,
  PanelRight,
  PauseCircle,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Table2,
  Tag,
  Trash2,
  UserRound,
  X,
  XCircle,
} from "lucide-react";
import {
  DynamicIcon,
  ListIcon as CollectionIcon,
} from "../components/IconLibrary";
import { IconPicker, IconPickerPopover } from "../components/IconPicker";
import {
  BOOKMARK_LIST_ITEM_VISIBILITY,
  countVisibleItemProperties,
  DEFAULT_LISTS_ITEM_VISIBILITY,
  getCleanUrlDomain,
  GridListCard,
  KanbanListCard,
  LISTS_URL_DISPLAY_OPTIONS,
  LISTS_VISIBILITY_GROUPS,
  ListsItemBooleanVisibilityKey,
  ListsItemVisibility,
  normalizeListsItemVisibility,
  normalizeSafeHttpUrl,
  TABLE_LIST_COL_WIDTHS,
  TableListRow,
} from "../components/lists/ListItemVisuals";
import {
  ListsCardStyle,
  ListsCardStylePicker,
  normalizeListsCardStyle,
} from "../components/lists/ListsCardStylePicker";
import { RichContent } from "../components/RichContent";
import {
  getEffectiveEntryContent,
  useListItemBodiesSearchCache,
} from "../lib/bodyStore";
import { ListItemInspector } from "../components/lists/ListItemInspector";
import { ListItemTabEditor } from "../components/lists/ListItemTabEditor";
import { ListSpaceCanvas } from "../components/lists/ListSpaceCanvas";
import {
  ListSpaceModal,
  type ListSpaceDraftSubmit,
} from "../components/lists/ListSpaceModal";
import { ListsMobileActionSheet } from "../components/lists/ListsMobileActionSheet";
import { ListsQuickSwitcherModal } from "../components/lists/ListsQuickSwitcherModal";
import {
  DEFAULT_LIST_COLOR,
  isBookmarkList,
  isReferenceList,
  LIST_COLOR_SWATCHES,
  normalizeHexColor,
  normalizeListCollectionType,
  resolveListSpace,
  resolveSpaceOrListIcon,
} from "../lib/listSpaceUtils";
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
import type { SplitPickerCandidate } from "../components/workspace/SplitPanePicker";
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
import { TargetListPickerModal } from "../components/lists/TargetListPickerModal";
import { DeleteListItemsConfirmModal } from "../components/lists/DeleteListItemsConfirmModal";
import { ListItemQuickEditModal } from "../components/lists/ListItemQuickEditModal";
import {
  buildKanbanColumnsForList,
  buildKanbanColumnsForSmartTab,
  buildKanbanColumnsForSublists,
  buildKanbanColumnsForTags,
  KanbanColumnDef,
  ListKanbanBoard,
} from "../components/lists/ListKanbanBoard";
import { ListsSplitWorkspace } from "../components/lists/ListsSplitWorkspace";
import {
  DisplayDotButton,
  ExpandableRowSearch,
  UnifiedHeaderBreadcrumbRow,
  UnifiedViewHeaderBlock,
} from "../components/workspace/UnifiedWorkspaceChrome";
import { BottomSheet } from "../components/ui/BottomSheet";
import { ResponsivePopoverSheet } from "../components/ui/ResponsivePopoverSheet";
import {
  buildListTreeIndex,
  computeRecursiveListCounts,
  flattenListTree,
  formatIndentedListOptionLabel,
  getDescendantListIds,
  getDirectChildBranchId,
  getListAncestors,
} from "../lib/listTree";
import {
  DEFAULT_LISTS_SIDEBAR_WIDTH,
  ListsLeftSidebar,
  type ListsSelectOptions,
  type ListsSmartHubKind,
  ListsWorkspaceTree,
  MAX_LISTS_SIDEBAR_WIDTH,
  MIN_LISTS_SIDEBAR_WIDTH,
} from "../components/lists/ListsLeftSidebar";
import {
  ListsSmartHubPane,
  type ListsSmartHubEntry,
} from "../components/lists/ListsSmartHubPane";
import {
  buildProviderDirectory,
  buildTagsDirectory,
  buildTopicsDirectory,
  getListItemProvider,
  getListItemTags,
  getListItemTopics,
} from "../utils/listTaxonomy";
import {
  AttachLinkedEntriesModal,
  DeleteListConfirmModal,
  ListsGroupBy,
  ListsSortMode,
  ListsViewMode,
  MobileListsFilterSheet,
} from "../components/lists/ListsModals";
import { ListsDisplayTabsPanel } from "../components/lists/ListsDisplayTabsPanel";
import {
  OrganizeGroupsModal,
  type OrganizeGroupEntry,
} from "../components/lists/OrganizeGroupsModal";
import {
  applyCustomGroupOrder,
  getCollapsedGroupSet,
  getHiddenGroupSet,
  getSavedGroupOrder,
  isGroupOrderKind,
  moveKeyInArray,
  resetGroupOrder,
  setGroupOrder,
  showAllGroupKeys,
  toggleGroupCollapsedKey,
  toggleGroupHiddenKey,
} from "../lib/listGroupOrder";
import {
  ImportLibraryBooksModal,
  isBookTrackingListTitle,
} from "../components/lists/ImportLibraryBooksModal";
import { BookListCard } from "../components/lists/BookListCard";
import {
  ListItemComposer,
  type ListItemComposerSubmitPayload,
} from "../components/lists/ListItemComposer";
import {
  loadListItemComposerPrefs,
  subscribeListItemComposerPrefs,
  type ListItemComposerPreferences,
} from "../lib/listItemComposerPrefs";
import { buildBookNoteLink } from "../components/library/BookLinkPicker";
import { ListsGlobalDisplayModal } from "../components/lists/ListsGlobalDisplayModal";
import { useWorkspace } from "../context/WorkspaceContext";
import {
  BookNoteLink,
  ContextMenuRecord,
  DetailSheetTarget,
  Entry,
  ListCollection,
  ListCollectionType,
  ListItem,
  ListItemJumpRequest,
  ListItemUrlDisplay,
  ListItemStatus,
  ListsGroupOrderKind,
  ListSpace,
} from "../types";
import { BACK_PRIORITY, useBackHandler } from "../utils/androidBackNav";
import {
  formatCompactDayHeading,
  getEntryDayKey,
  getTodayKey,
  addDaysToKey,
  toLocalDateKey,
} from "../utils/date";
import {
  removeListItemBookLinks,
  setListItemBookLink,
  useListItemBookLinks,
} from "../utils/listBookLinks";
import {
  formatCourseResumeLabel,
  removeCoursePlaybackProgress,
  useCoursePlaybackProgress,
} from "../utils/coursePlaybackProgress";
import { countLinkedNotesForListItems } from "../utils/listItemLinks";
import { extractUrlFromListInput } from "../utils/nlp";
import { VIEW_PREFERENCE_SYNC_EVENT } from "../utils/viewPreferences";
import {
  fetchYouTubeCourseMetadata,
  parseYouTubeCourseUrl,
} from "../utils/youtube";

type ListsSubTab = "items" | "notes" | "events";
type ContextPaneTab = "notes" | "events";
type RightPaneMode = "inspector" | "linked";

type ListsScope =
  | { kind: "list"; listId: string }
  | { kind: "smart"; status: ListItemStatus }
  | { kind: "smart_hub"; hub: ListsSmartHubKind; selected?: string | null }
  | { kind: "space"; spaceId: string };

type ListsDestination =
  | { kind: "scope"; scope: ListsScope }
  | { kind: "item"; itemId: string };

interface PersistedListsSingleTabState {
  tabs: SingleTabRecord<ListsDestination>[];
  activeTabId: string | null;
  overviewScope: ListsScope;
}

interface LayoutConfig {
  viewMode: ListsViewMode;
  cardStyle?: ListsCardStyle;
  gridColumns?: number;
  colorCardsByStatus?: boolean;
  groupBy: ListsGroupBy;
  thenBy: ListsGroupBy;
  sortBy: ListsSortMode;
}

const VALID_LISTS_GRID_COLUMNS = new Set([1, 2, 3, 4, 5, 6]);

function normalizeListsGridColumns(value: unknown): number | undefined {
  if (typeof value !== "number" || !Number.isFinite(value)) return undefined;
  const rounded = Math.round(value);
  return VALID_LISTS_GRID_COLUMNS.has(rounded) ? rounded : undefined;
}

function resolveListsGridClassName(
  gridColumns: number | undefined,
  isBookList: boolean,
  narrowContainer: boolean,
  cardStyle: ListsCardStyle,
): string {
  const gapClass = isBookList
    ? "gap-x-3.5 sm:gap-x-5 gap-y-6 sm:gap-y-7"
    : cardStyle === "bento"
      ? "gap-3"
      : "gap-3.5";

  if (gridColumns === 1) return `grid grid-cols-1 ${gapClass}`;
  if (gridColumns === 2) return `grid grid-cols-2 ${gapClass}`;
  if (gridColumns === 3) return `grid grid-cols-2 sm:grid-cols-3 ${gapClass}`;
  if (gridColumns === 4) {
    return `grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 ${gapClass}`;
  }
  if (gridColumns === 5) {
    return `grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 ${gapClass}`;
  }
  if (gridColumns === 6) {
    return `grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 ${gapClass}`;
  }

  if (isBookList) {
    return narrowContainer
      ? `grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 ${gapClass}`
      : `grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 ${gapClass}`;
  }

  if (cardStyle === "bento") {
    return narrowContainer
      ? "grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3"
      : "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-3";
  }
  return narrowContainer
    ? "grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5"
    : "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5";
}

interface ListsWorkspaceState {
  statusFilter: ListItemStatus | "all";
  tagFilter: string;
  subTab: ListsSubTab;
  contextTab: ContextPaneTab;
  rightPaneMode: RightPaneMode;
  selectedItemId: string | null;
  collapsedGroups: Record<string, boolean>;
  droppedCollapsed: boolean;
  perListLayout: Record<string, LayoutConfig>;
  sidebarWidth: number;
  sidebarCollapsedDesktop: boolean;
  sidebarSectionsCollapsed: { spaces: boolean; smart: boolean; lists: boolean };
  expandedListIds: Record<string, boolean>;
  boardByByScope: Record<string, "status" | "sublist">;
  includeNestedByScope: Record<string, boolean>;
  sublistShelfCollapsedByListId: Record<string, boolean>;
}

const PREFS_KEY = "kanso_lists_prefs_v1";
// Intentionally excluded from viewPreferences.ts & GitHub Gist sync (device-local workspace memory)
const LOCAL_WORKSPACE_KEY = "kanso_lists_workspace_state_v1";
const SINGLE_TABS_STORAGE_KEY = "kanso_lists_single_tabs_v2";

const STATUS_META: Record<
  ListItemStatus,
  {
    label: string;
    chipLabel: string;
    color: string;
    icon: React.ComponentType<{
      className?: string;
      style?: React.CSSProperties;
    }>;
  }
> = {
  inbox: {
    label: "Inbox",
    chipLabel: "Inbox",
    color: "var(--text-secondary)",
    icon: Inbox,
  },
  processing: {
    label: "In Progress",
    chipLabel: "Active",
    color: "var(--accent)",
    icon: Clock,
  },
  done: {
    label: "Completed",
    chipLabel: "Done",
    color: "var(--success)",
    icon: CheckCircle2,
  },
  evergreen: {
    label: "Evergreen",
    chipLabel: "Evergreen",
    color: "var(--evergreen)",
    icon: Leaf,
  },
  "maybe-later": {
    label: "Maybe Later",
    chipLabel: "Later",
    color: "var(--text-muted)",
    icon: PauseCircle,
  },
  dropped: {
    label: "Dropped",
    chipLabel: "Dropped",
    color: "var(--danger)",
    icon: XCircle,
  },
};

const STATUS_ORDER: ListItemStatus[] = [
  "inbox",
  "processing",
  "done",
  "evergreen",
  "maybe-later",
  "dropped",
];

function getScopeStorageKey(scope: ListsScope): string {
  if (scope.kind === "smart") return `smart:${scope.status}`;
  if (scope.kind === "smart_hub") {
    return `smart_hub:${scope.hub}:${encodeURIComponent(scope.selected ?? "")}`;
  }
  if (scope.kind === "space") return `space:${scope.spaceId}`;
  return `list:${scope.listId}`;
}

function normalizeListsViewMode(mode: unknown): ListsViewMode {
  if (mode === "grid" || mode === "board" || mode === "split") return mode;
  if (mode === "compact" || mode === "table") return "table";
  return "grid";
}

function normalizeVisibilityRecord(
  raw?: (Partial<ListsItemVisibility> & { link?: boolean }) | null,
  fallback: ListsItemVisibility = DEFAULT_LISTS_ITEM_VISIBILITY,
): ListsItemVisibility {
  return normalizeListsItemVisibility(raw, fallback);
}

const ALL_SHOWN_ITEM_VISIBILITY: ListsItemVisibility = {
  checkbox: true,
  dragHandle: true,
  status: true,
  moreActions: true,
  cover: true,
  content: true,
  urlDisplay: "domain",
  hideGridFooter: false,
  subtitle: true,
  resourceBadge: true,
  tags: true,
  topics: true,
  linkedNotes: true,
  dueDate: true,
  createdDate: true,
};

type ListsTableColumnKey = "title" | "status" | "dueDate";

function loadGlobalPrefs(): LayoutConfig & {
  splitOpen: boolean;
  inspectorEnabled: boolean;
  itemOpenMode: "modal" | "inspector";
  truncateTitles: boolean;
  itemVisibility: ListsItemVisibility;
  perListVisibility: Record<string, ListsItemVisibility>;
} {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      const rawPerList =
        parsed?.perListVisibility &&
        typeof parsed.perListVisibility === "object"
          ? (parsed.perListVisibility as Record<
              string,
              Partial<ListsItemVisibility>
            >)
          : {};
      const perListVisibility: Record<string, ListsItemVisibility> = {};
      for (const [lid, vis] of Object.entries(rawPerList)) {
        if (vis && typeof vis === "object") {
          perListVisibility[lid] = normalizeVisibilityRecord(vis);
        }
      }
      return {
        groupBy: "status",
        thenBy: "none",
        sortBy: "custom",
        splitOpen: true,
        inspectorEnabled: true,
        ...parsed,
        viewMode: normalizeListsViewMode(parsed?.viewMode),
        cardStyle: normalizeListsCardStyle(parsed?.cardStyle),
        itemOpenMode:
          parsed?.itemOpenMode === "inspector" ? "inspector" : "modal",
        gridColumns: normalizeListsGridColumns(parsed?.gridColumns),
        colorCardsByStatus: Boolean(parsed?.colorCardsByStatus),
        truncateTitles:
          parsed?.truncateTitles !== undefined
            ? Boolean(parsed.truncateTitles)
            : true,
        itemVisibility: normalizeVisibilityRecord(parsed?.itemVisibility),
        perListVisibility,
      };
    }
  } catch {
    // Ignore storage errors
  }
  return {
    viewMode: "grid",
    cardStyle: "editorial",
    colorCardsByStatus: false,
    truncateTitles: true,
    groupBy: "status",
    thenBy: "none",
    sortBy: "custom",
    splitOpen: true,
    inspectorEnabled: true,
    itemOpenMode: "modal",
    itemVisibility: { ...DEFAULT_LISTS_ITEM_VISIBILITY },
    perListVisibility: {},
  };
}

function isValidListsScope(raw: unknown): raw is ListsScope {
  if (!raw || typeof raw !== "object") return false;
  const cand = raw as {
    kind?: unknown;
    listId?: unknown;
    status?: unknown;
    spaceId?: unknown;
  };
  if (cand.kind === "list") {
    return typeof cand.listId === "string" && cand.listId.length > 0;
  }
  if (cand.kind === "space") {
    return typeof cand.spaceId === "string" && cand.spaceId.length > 0;
  }
  if (cand.kind === "smart") {
    return (
      typeof cand.status === "string" &&
      STATUS_ORDER.includes(cand.status as ListItemStatus)
    );
  }
  return false;
}

function isSameListsScope(a: ListsScope, b: ListsScope): boolean {
  if (a.kind !== b.kind) return false;
  if (a.kind === "list" && b.kind === "list") return a.listId === b.listId;
  if (a.kind === "space" && b.kind === "space") return a.spaceId === b.spaceId;
  if (a.kind === "smart" && b.kind === "smart") return a.status === b.status;
  return false;
}

function isValidListsDestination(raw: unknown): raw is ListsDestination {
  if (!raw || typeof raw !== "object") return false;
  const cand = raw as { kind?: unknown; scope?: unknown; itemId?: unknown };
  if (cand.kind === "item") {
    return typeof cand.itemId === "string" && cand.itemId.length > 0;
  }
  if (cand.kind === "scope") {
    return isValidListsScope(cand.scope);
  }
  return false;
}

function isSameListsDestination(
  a: ListsDestination,
  b: ListsDestination,
): boolean {
  if (a.kind !== b.kind) return false;
  if (a.kind === "item" && b.kind === "item") return a.itemId === b.itemId;
  if (a.kind === "scope" && b.kind === "scope") {
    return isSameListsScope(a.scope, b.scope);
  }
  return false;
}

function parseLegacyScopeTabKey(key: string): ListsScope | null {
  if (key.startsWith("list:")) {
    const listId = key.slice("list:".length);
    return listId ? { kind: "list", listId } : null;
  }
  if (key.startsWith("space:")) {
    const spaceId = key.slice("space:".length);
    return spaceId ? { kind: "space", spaceId } : null;
  }
  if (key.startsWith("smart_hub:")) {
    const rest = key.slice("smart_hub:".length);
    const sep = rest.indexOf(":");
    const hub = (sep >= 0 ? rest.slice(0, sep) : rest) as ListsSmartHubKind;
    if (hub === "status" || hub === "topics" || hub === "tags" || hub === "provider") {
      const rawSel = sep >= 0 ? rest.slice(sep + 1) : "";
      const selected = rawSel ? decodeURIComponent(rawSel) : null;
      return { kind: "smart_hub", hub, selected };
    }
    return null;
  }
  if (key.startsWith("smart:")) {
    const st = key.slice("smart:".length) as ListItemStatus;
    return STATUS_ORDER.includes(st) ? { kind: "smart", status: st } : null;
  }
  return null;
}

function loadPersistedListsSingleTabState(
  fallbackListId: string,
): PersistedListsSingleTabState {
  const defaultScope: ListsScope = fallbackListId
    ? { kind: "list", listId: fallbackListId }
    : { kind: "smart", status: "inbox" };
  const defaultTab = createSingleTab<ListsDestination>({
    kind: "scope",
    scope: defaultScope,
  });
  const freshFallback: PersistedListsSingleTabState = {
    tabs: [defaultTab],
    activeTabId: defaultTab.id,
    overviewScope: defaultScope,
  };

  if (typeof localStorage === "undefined") return freshFallback;
  try {
    const rawV2 = localStorage.getItem(SINGLE_TABS_STORAGE_KEY);
    if (rawV2) {
      const parsed = JSON.parse(rawV2) as Partial<PersistedListsSingleTabState>;
      const validTabs: SingleTabRecord<ListsDestination>[] = Array.isArray(
        parsed?.tabs,
      )
        ? parsed.tabs
            .map((t): SingleTabRecord<ListsDestination> | null => {
              if (
                !t ||
                typeof t !== "object" ||
                typeof t.id !== "string" ||
                !t.id
              ) {
                return null;
              }
              const history = Array.isArray(t.history)
                ? t.history.filter(isValidListsDestination)
                : [];
              if (history.length === 0) return null;
              const rawIdx =
                typeof t.historyIndex === "number" &&
                Number.isFinite(t.historyIndex)
                  ? Math.floor(t.historyIndex)
                  : history.length - 1;
              return {
                id: t.id,
                history,
                historyIndex: Math.max(0, Math.min(rawIdx, history.length - 1)),
              };
            })
            .filter((t): t is SingleTabRecord<ListsDestination> => Boolean(t))
        : [];
      const overviewScope = isValidListsScope(parsed?.overviewScope)
        ? parsed.overviewScope
        : defaultScope;
      const activeTabId =
        typeof parsed?.activeTabId === "string" &&
        validTabs.some((t) => t.id === parsed.activeTabId)
          ? parsed.activeTabId
          : validTabs[0]?.id ?? null;
      return {
        tabs: validTabs,
        activeTabId,
        overviewScope,
      };
    }

    // One-time migration from legacy v1 workspace state
    const rawLegacy = localStorage.getItem(LOCAL_WORKSPACE_KEY);
    if (rawLegacy) {
      const parsed = JSON.parse(rawLegacy) as {
        scope?: unknown;
        pinnedScopeKeys?: unknown;
        openTabIds?: unknown;
        activeTabKey?: unknown;
        activeTabId?: unknown;
      };
      const overviewScope: ListsScope = isValidListsScope(parsed?.scope)
        ? parsed.scope
        : defaultScope;
      const legacyActive =
        typeof parsed?.activeTabKey === "string"
          ? parsed.activeTabKey
          : typeof parsed?.activeTabId === "string"
            ? parsed.activeTabId
            : null;
      const migratedTabs: SingleTabRecord<ListsDestination>[] = [];
      let migratedActiveId: string | null = null;

      if (Array.isArray(parsed?.pinnedScopeKeys)) {
        for (const key of parsed.pinnedScopeKeys) {
          if (typeof key !== "string") continue;
          const sc = parseLegacyScopeTabKey(key);
          if (!sc) continue;
          const tab = createSingleTab<ListsDestination>({
            kind: "scope",
            scope: sc,
          });
          migratedTabs.push(tab);
          if (legacyActive === key) migratedActiveId = tab.id;
        }
      }

      if (Array.isArray(parsed?.openTabIds)) {
        for (const itemId of parsed.openTabIds) {
          if (typeof itemId !== "string" || !itemId) continue;
          const tab = createSingleTab<ListsDestination>({
            kind: "item",
            itemId,
          });
          migratedTabs.push(tab);
          if (legacyActive === itemId) migratedActiveId = tab.id;
        }
      }

      if (migratedTabs.length === 0) {
        const initTab = createSingleTab<ListsDestination>({
          kind: "scope",
          scope: overviewScope,
        });
        return {
          tabs: [initTab],
          activeTabId: initTab.id,
          overviewScope,
        };
      }

      return {
        tabs: migratedTabs,
        activeTabId: migratedActiveId ?? migratedTabs[0]?.id ?? null,
        overviewScope,
      };
    }

    return freshFallback;
  } catch {
    return freshFallback;
  }
}

function loadLocalWorkspaceState(): ListsWorkspaceState {
  const defaults: ListsWorkspaceState = {
    statusFilter: "all",
    tagFilter: "all",
    subTab: "items",
    contextTab: "notes",
    rightPaneMode: "inspector",
    selectedItemId: null,
    collapsedGroups: {},
    droppedCollapsed: false,
    perListLayout: {},
    sidebarWidth: DEFAULT_LISTS_SIDEBAR_WIDTH,
    sidebarCollapsedDesktop: false,
    sidebarSectionsCollapsed: { spaces: false, smart: false, lists: false },
    expandedListIds: {},
    boardByByScope: {},
    includeNestedByScope: {},
    sublistShelfCollapsedByListId: {},
  };

  if (typeof localStorage === "undefined") return defaults;
  try {
    const raw = localStorage.getItem(LOCAL_WORKSPACE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<ListsWorkspaceState> & {
      sidebarSectionsCollapsed?: {
        spaces?: boolean;
        smart?: boolean;
        lists?: boolean;
      };
    };

    const rawWidth =
      typeof parsed.sidebarWidth === "number" &&
      Number.isFinite(parsed.sidebarWidth)
        ? Math.min(
            MAX_LISTS_SIDEBAR_WIDTH,
            Math.max(MIN_LISTS_SIDEBAR_WIDTH, parsed.sidebarWidth),
          )
        : DEFAULT_LISTS_SIDEBAR_WIDTH;

    return {
      ...defaults,
      statusFilter:
        parsed.statusFilter === "all" ||
        (typeof parsed.statusFilter === "string" &&
          STATUS_ORDER.includes(parsed.statusFilter as ListItemStatus))
          ? parsed.statusFilter
          : "all",
      tagFilter:
        typeof parsed.tagFilter === "string" ? parsed.tagFilter : "all",
      subTab:
        parsed.subTab === "notes" || parsed.subTab === "events"
          ? parsed.subTab
          : "items",
      contextTab: parsed.contextTab === "events" ? "events" : "notes",
      rightPaneMode:
        parsed.rightPaneMode === "linked" ? "linked" : "inspector",
      selectedItemId:
        typeof parsed.selectedItemId === "string"
          ? parsed.selectedItemId
          : null,
      droppedCollapsed: Boolean(parsed.droppedCollapsed),
      sidebarWidth: rawWidth,
      sidebarCollapsedDesktop: Boolean(parsed.sidebarCollapsedDesktop),
      sidebarSectionsCollapsed:
        parsed.sidebarSectionsCollapsed &&
        typeof parsed.sidebarSectionsCollapsed === "object"
          ? {
              spaces: Boolean(parsed.sidebarSectionsCollapsed.spaces),
              smart: Boolean(parsed.sidebarSectionsCollapsed.smart),
              lists: Boolean(parsed.sidebarSectionsCollapsed.lists),
            }
          : defaults.sidebarSectionsCollapsed,
      collapsedGroups:
        parsed.collapsedGroups && typeof parsed.collapsedGroups === "object"
          ? parsed.collapsedGroups
          : {},
      perListLayout:
        parsed.perListLayout && typeof parsed.perListLayout === "object"
          ? parsed.perListLayout
          : {},
      expandedListIds:
        parsed.expandedListIds && typeof parsed.expandedListIds === "object"
          ? parsed.expandedListIds
          : {},
      boardByByScope:
        parsed.boardByByScope && typeof parsed.boardByByScope === "object"
          ? parsed.boardByByScope
          : {},
      includeNestedByScope:
        parsed.includeNestedByScope &&
        typeof parsed.includeNestedByScope === "object"
          ? parsed.includeNestedByScope
          : {},
      sublistShelfCollapsedByListId:
        parsed.sublistShelfCollapsedByListId &&
        typeof parsed.sublistShelfCollapsedByListId === "object"
          ? parsed.sublistShelfCollapsedByListId
          : {},
    };
  } catch {
    return defaults;
  }
}

interface ListsViewProps {
  onOpenDetail: (target: DetailSheetTarget) => void;
  onOpenContextMenu: (record: ContextMenuRecord, e: React.MouseEvent) => void;
  onJumpToBookLocation?: (bookLink: BookNoteLink) => void;
  onJumpToNote?: (noteId: string) => void;
  listItemJumpRequest?: ListItemJumpRequest | null;
  selectItemHandlerRef?: React.MutableRefObject<((itemId: string) => void) | null>;
  isSelectedItemRef?: React.MutableRefObject<((itemId: string) => boolean) | null>;
  openTabHandlerRef?: React.MutableRefObject<((itemId: string) => void) | null>;
}

export const ListsView: React.FC<ListsViewProps> = ({
  onOpenDetail,
  onOpenContextMenu,
  onJumpToBookLocation,
  onJumpToNote,
  listItemJumpRequest,
  selectItemHandlerRef,
  isSelectedItemRef,
  openTabHandlerRef,
}) => {
  const {
    workspace,
    pushToast,
    addList,
    updateList,
    deleteList,
    reorderLists,
    reorderSublistSiblings,
    updateListGroupPrefs,
    addListItem,
    updateListItem,
    deleteListItem,
    deleteListItems,
    reorderListItems,
    addListSpace,
    updateListSpace,
    deleteListSpace,
    reorderListSpaces,
    addItemToListSpace,
    updateEntry,
    batchMutateListTaxonomy,
  } = useWorkspace();
  const [hubSearchQuery, setHubSearchQuery] = useState("");
  const [mobileHubDrawerOpen, setMobileHubDrawerOpen] = useState(false);

  const activeLists = useMemo(() => workspace.lists, [workspace.lists]);
  const listById = useMemo(
    () => new Map(activeLists.map((l) => [l.id, l])),
    [activeLists],
  );
  const activeSpaces = useMemo(
    () => workspace.listSpaces || [],
    [workspace.listSpaces],
  );
  const spaceById = useMemo(
    () => new Map(activeSpaces.map((sp) => [sp.id, sp])),
    [activeSpaces],
  );
  const bookLinksMap = useListItemBookLinks();
  const courseProgressMap = useCoursePlaybackProgress();

  // Study Tab auto-play launch handshake when Play is clicked from Lists View
  const studyPlayNonceRef = useRef(0);
  const [studyPlayLaunchRequest, setStudyPlayLaunchRequest] = useState<{
    itemId: string;
    nonce: number;
  } | null>(null);

  // Global synced fallback defaults
  const [prefs, setPrefs] = useState<
    LayoutConfig & {
      splitOpen: boolean;
      inspectorEnabled: boolean;
      itemOpenMode: "modal" | "inspector";
      truncateTitles: boolean;
      itemVisibility: ListsItemVisibility;
      perListVisibility: Record<string, ListsItemVisibility>;
    }
  >(loadGlobalPrefs);

  // Unified single-tab state (migrated from legacy v1 workspace state; local-only)
  const initialSingleTabState = useMemo(
    () => loadPersistedListsSingleTabState(activeLists[0]?.id || ""),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  const [tabs, setTabs] = useState<SingleTabRecord<ListsDestination>[]>(
    initialSingleTabState.tabs,
  );
  const [activeTabId, setActiveTabId] = useState<string | null>(
    initialSingleTabState.activeTabId,
  );
  const [overviewScope, setOverviewScope] = useState<ListsScope>(
    initialSingleTabState.overviewScope,
  );
  const [splitItemId, setSplitItemId] = useState<string | null>(null);
  const [mobileTreeDrawerOpen, setMobileTreeDrawerOpen] = useState(false);
  const [mobileRootPickerOpen, setMobileRootPickerOpen] = useState(false);
  const [newTabHubOpen, setNewTabHubOpen] = useState(false);

  const tabsRef = useRef(tabs);
  tabsRef.current = tabs;
  const activeTabIdRef = useRef(activeTabId);
  activeTabIdRef.current = activeTabId;

  // Device-local Lists workspace state (NEVER synced via Gist)
  const [localState, setLocalState] = useState<ListsWorkspaceState>(
    loadLocalWorkspaceState,
  );

  const [search, setSearch] = useState("");
  const [sublistRowDropTargetId, setSublistRowDropTargetId] = useState<
    string | null
  >(null);
  const sublistShelfRef = useRef<HTMLDivElement | null>(null);
  const [canScrollShelfLeft, setCanScrollShelfLeft] = useState(false);
  const [canScrollShelfRight, setCanScrollShelfRight] = useState(false);
  const [statusPickerItemId, setStatusPickerItemId] = useState<string | null>(
    null,
  );
  const [headerMenuOpen, setHeaderMenuOpen] = useState(false);
  const [headerIconPickerOpen, setHeaderIconPickerOpen] = useState(false);
  const [editingHeaderListId, setEditingHeaderListId] = useState<string | null>(
    null,
  );
  const [editingHeaderTitle, setEditingHeaderTitle] = useState("");
  const [statusDropdownOpen, setStatusDropdownOpen] = useState(false);
  const [tagDropdownOpen, setTagDropdownOpen] = useState(false);
  const [tagDropdownQuery, setTagDropdownQuery] = useState("");
  const [filterMenuOpen, setFilterMenuOpen] = useState(false);
  const [splitModeInspectorOpen, setSplitModeInspectorOpen] = useState(false);
  const [displayMenuOpen, setDisplayMenuOpen] = useState(false);
  const [organizeGroupsOpen, setOrganizeGroupsOpen] = useState(false);
  const [draggingGroupKey, setDraggingGroupKey] = useState<string | null>(null);
  const [groupDropTarget, setGroupDropTarget] = useState<{
    key: string;
    position: "before" | "after";
  } | null>(null);
  const activeDragGroupKeyRef = useRef<string | null>(null);
  const preGroupDragCollapsedRef = useRef<Record<string, boolean> | null>(null);
  const groupScrollContainerRef = useRef<HTMLElement | null>(null);
  const [openTableColMenu, setOpenTableColMenu] = useState<{
    tableKey: string;
    col: ListsTableColumnKey;
  } | null>(null);
  const [openTablePropsMenuKey, setOpenTablePropsMenuKey] = useState<
    string | null
  >(null);
  const [addingGroupKey, setAddingGroupKey] = useState<string | null>(null);
  const [groupDraftText, setGroupDraftText] = useState("");

  const [quickSwitcherOpen, setQuickSwitcherOpen] = useState(false);
  const [focusedRowIndex, setFocusedRowIndex] = useState(-1);
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);
  const [targetListPickerOpen, setTargetListPickerOpen] = useState(false);
  const [moveTargetItem, setMoveTargetItem] = useState<ListItem | null>(null);
  const [mobileActionItem, setMobileActionItem] = useState<ListItem | null>(
    null,
  );
  const [highlightedItemId, setHighlightedItemId] = useState<string | null>(
    null,
  );
  const highlightTimerRef = useRef<number | null>(null);

  const [smartAddTargetListId, setSmartAddTargetListId] = useState<string>(
    () => activeLists[0]?.id || "",
  );

  // Multi-select bulk action state
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [bulkTagInput, setBulkTagInput] = useState("");
  const [bulkTagOpen, setBulkTagOpen] = useState(false);

  // Modals: Safe delete, Attach linked entries, List Create/Edit, Space Create/Edit
  const [deleteTargetList, setDeleteTargetList] =
    useState<ListCollection | null>(null);
  const [importBooksTargetList, setImportBooksTargetList] =
    useState<ListCollection | null>(null);
  const [itemComposerPrefs, setItemComposerPrefs] =
    useState<ListItemComposerPreferences>(loadListItemComposerPrefs);
  const [itemComposerRequest, setItemComposerRequest] = useState<{
    listId: string;
    status: ListItemStatus;
  } | null>(null);
  const [pendingBulkDeleteIds, setPendingBulkDeleteIds] = useState<string[] | null>(
    null,
  );
  const [attachModalKind, setAttachModalKind] = useState<
    "notes" | "events" | null
  >(null);
  const [quickEditItemId, setQuickEditItemId] = useState<string | null>(null);
  const [quickEditAutoPlay, setQuickEditAutoPlay] = useState(false);

  useEffect(() => {
    return subscribeListItemComposerPrefs(setItemComposerPrefs);
  }, []);

  useBackHandler(
    Boolean(itemComposerRequest),
    BACK_PRIORITY.MODAL,
    () => {
      setItemComposerRequest(null);
    },
  );

  const linkedBookIdsInTargetList = useMemo(() => {
    const result = new Set<string>();
    if (!importBooksTargetList) return result;
    const listItemIds = new Set(
      workspace.listItems
        .filter((it) => it.listId === importBooksTargetList.id)
        .map((it) => it.id),
    );
    for (const [itemId, link] of Object.entries(bookLinksMap)) {
      if (link?.bookId && listItemIds.has(itemId)) {
        result.add(link.bookId);
      }
    }
    return result;
  }, [importBooksTargetList, workspace.listItems, bookLinksMap]);

  useBackHandler(
    Boolean(importBooksTargetList),
    BACK_PRIORITY.MODAL,
    () => {
      setImportBooksTargetList(null);
    },
  );

  const [spaceModal, setSpaceModal] = useState<{
    mode: "create" | "edit";
    space?: ListSpace;
  } | null>(null);

  const [listModal, setListModal] = useState<{
    mode: "create" | "edit";
    list?: ListCollection;
    title: string;
    icon: string;
    color: string;
    listType: ListCollectionType;
    parentId: string | null;
  } | null>(null);
  const [listColorHexDraft, setListColorHexDraft] =
    useState<string>(DEFAULT_LIST_COLOR);

  const isListModalOpen = Boolean(listModal);
  useEffect(() => {
    if (!listModal) return;
    setListColorHexDraft(listModal.color || DEFAULT_LIST_COLOR);
  }, [isListModalOpen, listModal?.mode, listModal?.list?.id, listModal?.parentId]);

  const [globalDisplayOpen, setGlobalDisplayOpen] = useState(false);
  const [globalDefaults, setGlobalDefaults] = useState<{
    includeNestedDefault: boolean;
    droppedCollapsedDefault: boolean;
  }>(() => {
    try {
      const raw = localStorage.getItem("kanso_lists_global_defaults_v1");
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<{
          includeNestedDefault: boolean;
          droppedCollapsedDefault: boolean;
        }>;
        return {
          includeNestedDefault: Boolean(parsed?.includeNestedDefault),
          droppedCollapsedDefault: Boolean(parsed?.droppedCollapsedDefault),
        };
      }
    } catch {
      // Ignore storage errors
    }
    return {
      includeNestedDefault: false,
      droppedCollapsedDefault: false,
    };
  });
  useEffect(() => {
    try {
      localStorage.setItem(
        "kanso_lists_global_defaults_v1",
        JSON.stringify(globalDefaults),
      );
    } catch {
      // Ignore storage errors
    }
  }, [globalDefaults]);

  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window !== "undefined" ? window.innerWidth >= 1024 : true,
  );

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(min-width: 1024px)");
    const update = () => {
      setIsDesktop(mq.matches);
      if (mq.matches) {
        setMobileTreeDrawerOpen(false);
        setMobileRootPickerOpen(false);
      }
    };
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  // Persist prefs (global fallback + splitOpen)
  useEffect(() => {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    } catch {
      // Ignore
    }
  }, [prefs]);

  useEffect(() => {
    const onSynced = () => setPrefs(loadGlobalPrefs());
    window.addEventListener(VIEW_PREFERENCE_SYNC_EVENT, onSynced);
    return () => {
      window.removeEventListener(VIEW_PREFERENCE_SYNC_EVENT, onSynced);
    };
  }, []);

  const listItemById = useMemo(
    () => new Map(workspace.listItems.map((i) => [i.id, i])),
    [workspace.listItems],
  );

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

  const activeTabItem = useMemo(
    () =>
      activeDest?.kind === "item"
        ? listItemById.get(activeDest.itemId) ?? null
        : null,
    [activeDest, listItemById],
  );

  const scope: ListsScope = useMemo(() => {
    if (activeDest?.kind === "scope") return activeDest.scope;
    return overviewScope;
  }, [activeDest, overviewScope]);

  const activeListIdForVisibility =
    scope.kind === "list" ? scope.listId : null;

  const activeItemVisibility: ListsItemVisibility = useMemo(() => {
    const activeList = activeListIdForVisibility
      ? listById.get(activeListIdForVisibility)
      : null;
    const baseDefault = isBookmarkList(activeList)
      ? BOOKMARK_LIST_ITEM_VISIBILITY
      : normalizeVisibilityRecord(prefs.itemVisibility);
    if (activeListIdForVisibility) {
      const override = prefs.perListVisibility?.[activeListIdForVisibility];
      if (override) {
        return normalizeVisibilityRecord(override, baseDefault);
      }
      return baseDefault;
    }
    return normalizeVisibilityRecord(prefs.itemVisibility);
  }, [activeListIdForVisibility, listById, prefs.perListVisibility, prefs.itemVisibility]);

  const [duplicateUrlNotice, setDuplicateUrlNotice] = useState<{
    existingItemId: string;
    existingTitle: string;
    domain: string;
  } | null>(null);

  useEffect(() => {
    if (!duplicateUrlNotice) return;
    const timer = window.setTimeout(() => setDuplicateUrlNotice(null), 9000);
    return () => window.clearTimeout(timer);
  }, [duplicateUrlNotice]);

  // Persist local workspace state on device only
  useEffect(() => {
    try {
      localStorage.setItem(LOCAL_WORKSPACE_KEY, JSON.stringify(localState));
    } catch {
      // Ignore
    }
  }, [localState]);

  // Persist local single-tab state on device only
  useEffect(() => {
    try {
      const payload: PersistedListsSingleTabState = {
        tabs,
        activeTabId,
        overviewScope,
      };
      localStorage.setItem(SINGLE_TABS_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore
    }
  }, [tabs, activeTabId, overviewScope]);

  // Reconcile overviewScope & smartAddTargetListId if lists or spaces change
  useEffect(() => {
    if (overviewScope.kind === "list" && !listById.has(overviewScope.listId)) {
      setOverviewScope(
        activeLists[0]
          ? { kind: "list", listId: activeLists[0].id }
          : { kind: "smart", status: "inbox" },
      );
    } else if (
      overviewScope.kind === "space" &&
      !spaceById.has(overviewScope.spaceId)
    ) {
      setOverviewScope(
        activeLists[0]
          ? { kind: "list", listId: activeLists[0].id }
          : { kind: "smart", status: "inbox" },
      );
    }
    if (!activeLists.some((l) => l.id === smartAddTargetListId)) {
      setSmartAddTargetListId(activeLists[0]?.id || "");
    }
  }, [activeLists, listById, spaceById, overviewScope, smartAddTargetListId]);

  // Reconcile tabs & selectedItemId when items, lists, or spaces are deleted
  useEffect(() => {
    setLocalState((prev) => {
      if (prev.selectedItemId && !listItemById.has(prev.selectedItemId)) {
        return { ...prev, selectedItemId: null };
      }
      return prev;
    });

    const isDestValid = (dest: ListsDestination): boolean => {
      if (dest.kind === "item") return listItemById.has(dest.itemId);
      if (dest.scope.kind === "list") return listById.has(dest.scope.listId);
      if (dest.scope.kind === "space") return spaceById.has(dest.scope.spaceId);
      return true;
    };

    setTabs((prev) => {
      let changed = false;
      const nextTabs: SingleTabRecord<ListsDestination>[] = [];
      for (const tab of prev) {
        const mappedHistory: ListsDestination[] = [];
        let newIdx = tab.historyIndex;
        for (let i = 0; i < tab.history.length; i++) {
          const item = tab.history[i];
          if (isDestValid(item)) {
            mappedHistory.push(item);
          } else {
            changed = true;
            if (i <= tab.historyIndex) newIdx -= 1;
          }
        }
        if (mappedHistory.length === 0) {
          changed = true;
          continue;
        }
        const clampedIdx = Math.max(
          0,
          Math.min(newIdx, mappedHistory.length - 1),
        );
        if (
          clampedIdx !== tab.historyIndex ||
          mappedHistory.length !== tab.history.length
        ) {
          changed = true;
        }
        nextTabs.push({
          ...tab,
          history: mappedHistory,
          historyIndex: clampedIdx,
        });
      }
      return changed ? nextTabs : prev;
    });
  }, [listItemById, listById, spaceById]);

  useEffect(() => {
    if (
      splitItemId &&
      (!activeTabItem ||
        !listItemById.has(splitItemId) ||
        splitItemId === activeTabItem.id)
    ) {
      setSplitItemId(null);
    }
  }, [splitItemId, activeTabItem, listItemById]);

  // Prune stale selectedIds when items disappear
  useEffect(() => {
    if (selectedIds.size === 0) return;
    let changed = false;
    const next = new Set<string>();
    selectedIds.forEach((id) => {
      if (listItemById.has(id)) next.add(id);
      else changed = true;
    });
    if (changed) setSelectedIds(next);
  }, [listItemById, selectedIds]);

  const splitTabItem = useMemo(
    () =>
      splitItemId &&
      activeTabItem &&
      splitItemId !== activeTabItem.id
        ? listItemById.get(splitItemId) ?? null
        : null,
    [splitItemId, activeTabItem, listItemById],
  );

  const activeTabItemList = useMemo(
    () =>
      activeTabItem ? listById.get(activeTabItem.listId) ?? null : null,
    [activeTabItem, listById],
  );

  const listTreeIndex = useMemo(
    () => buildListTreeIndex(activeLists),
    [activeLists],
  );
  const flattenedLists = useMemo(
    () => flattenListTree(activeLists),
    [activeLists],
  );
  const listCounts = useMemo(
    () => computeRecursiveListCounts(activeLists, workspace.listItems),
    [activeLists, workspace.listItems],
  );

  const isSmartHubScope = scope.kind === "smart_hub";
  const activeSmartHub: ListsSmartHubKind | null =
    scope.kind === "smart_hub"
      ? scope.hub
      : scope.kind === "smart"
        ? "status"
        : null;
  const activeSmartHubSelected: string | null =
    scope.kind === "smart_hub"
      ? scope.selected ?? null
      : scope.kind === "smart"
        ? scope.status
        : null;
  const isSmartScope = scope.kind === "smart" || scope.kind === "smart_hub";
  const isSpaceScope = scope.kind === "space";
  const currentList =
    scope.kind === "list"
      ? activeLists.find((l) => l.id === scope.listId) || null
      : null;

  const providerDirectory = useMemo(
    () => buildProviderDirectory(workspace.listItems),
    [workspace.listItems],
  );
  const topicsDirectory = useMemo(
    () => buildTopicsDirectory(workspace.listItems),
    [workspace.listItems],
  );
  const tagsDirectory = useMemo(
    () => buildTagsDirectory(workspace.listItems),
    [workspace.listItems],
  );
  const domainDirectory = useMemo(() => {
    const map = new Map<string, { key: string; label: string; count: number }>();
    for (const item of workspace.listItems) {
      const domain = getCleanUrlDomain(item.url);
      if (!domain) continue;
      const existing = map.get(domain);
      if (existing) existing.count += 1;
      else map.set(domain, { key: domain, label: domain, count: 1 });
    }
    return Array.from(map.values()).sort(
      (a, b) => b.count - a.count || a.label.localeCompare(b.label),
    );
  }, [workspace.listItems]);
  const smartHubCounts = useMemo(
    () => ({
      status: workspace.listItems.filter(
        (i) => !isReferenceList(listById.get(i.listId)),
      ).length,
      topics: topicsDirectory.length,
      tags: tagsDirectory.length,
      provider: providerDirectory.length,
      domain: domainDirectory.length,
    }),
    [
      workspace.listItems,
      listById,
      topicsDirectory.length,
      tagsDirectory.length,
      providerDirectory.length,
      domainDirectory.length,
    ],
  );
  const currentSpace =
    scope.kind === "space"
      ? activeSpaces.find((sp) => sp.id === scope.spaceId) || null
      : null;
  const linkedContextList = activeTabItem ? activeTabItemList : currentList;
  const hasOpenTabs = tabs.length > 0;
  const showMobileRootPicker = !isDesktop && hasOpenTabs && mobileRootPickerOpen;
  const showEmptyPicker = !hasOpenTabs || showMobileRootPicker;
  const scopeKey = getScopeStorageKey(scope);
  const isScopeActiveOnCanvas = !showEmptyPicker && hasOpenTabs && !activeTabItem;

  const spaceMatchedCountMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const sp of activeSpaces) {
      const resolved = resolveListSpace({
        space: sp,
        lists: activeLists,
        listMap: listTreeIndex.byId,
        allItems: workspace.listItems,
      });
      map.set(sp.id, resolved.allMatchedItems.length);
    }
    return map;
  }, [activeSpaces, activeLists, listTreeIndex.byId, workspace.listItems]);

  useEffect(() => {
    setEditingHeaderListId(null);
    setHeaderIconPickerOpen(false);
  }, [currentList?.id]);

  const commitHeaderListRename = useCallback(
    (list: ListCollection) => {
      const nextTitle = editingHeaderTitle.trim() || "Untitled";
      setEditingHeaderListId(null);
      if (nextTitle !== list.title) {
        updateList(list.id, { title: nextTitle });
      }
    },
    [editingHeaderTitle, updateList],
  );

  const currentAncestors = useMemo(
    () =>
      currentList
        ? getListAncestors(currentList.id, listTreeIndex.byId)
        : [],
    [currentList, listTreeIndex.byId],
  );

  const directSublists = useMemo(
    () =>
      currentList ? listTreeIndex.childrenMap.get(currentList.id) || [] : [],
    [currentList, listTreeIndex.childrenMap],
  );
  const hasSublists = directSublists.length > 0;

  const effectiveBaseList = currentList;
  const effectiveBaseDirectSublists = directSublists;
  const effectiveHasSublists = hasSublists;

  // Root Only (false) vs All Nested (true) for concrete lists with sublists
  const includeNested =
    localState.includeNestedByScope[scopeKey] ??
    globalDefaults.includeNestedDefault;
  const setIncludeNestedForScope = useCallback(
    (nextVal: boolean) => {
      setLocalState((prev) => ({
        ...prev,
        includeNestedByScope: {
          ...prev.includeNestedByScope,
          [scopeKey]: nextVal,
        },
      }));
    },
    [scopeKey],
  );

  const isResourcesScope =
    !isSmartScope && !isSpaceScope && isReferenceList(currentList);
  const isBookTrackingScope =
    !isSmartScope && !isSpaceScope && isBookTrackingListTitle(currentList?.title);

  const activeLayout: LayoutConfig = useMemo(() => {
    const saved = localState.perListLayout[scopeKey];
    const defaultGroup: ListsGroupBy = isSmartScope
      ? "none"
      : hasSublists && includeNested
        ? "sublist"
        : isResourcesScope
          ? "none"
          : prefs.groupBy;
    if (!saved) {
      return {
        viewMode: normalizeListsViewMode(prefs.viewMode),
        cardStyle: normalizeListsCardStyle(prefs.cardStyle),
        gridColumns: normalizeListsGridColumns(prefs.gridColumns),
        colorCardsByStatus: Boolean(prefs.colorCardsByStatus),
        groupBy: defaultGroup,
        thenBy: isSmartScope || isResourcesScope ? "none" : prefs.thenBy,
        sortBy: prefs.sortBy,
      };
    }
    return {
      viewMode: normalizeListsViewMode(saved.viewMode),
      cardStyle: normalizeListsCardStyle(saved.cardStyle ?? prefs.cardStyle),
      gridColumns: normalizeListsGridColumns(
        saved.gridColumns ?? prefs.gridColumns,
      ),
      colorCardsByStatus:
        saved.colorCardsByStatus ?? Boolean(prefs.colorCardsByStatus),
      groupBy: saved.groupBy || defaultGroup,
      thenBy: saved.thenBy || "none",
      sortBy: saved.sortBy || "custom",
    };
  }, [
    localState.perListLayout,
    scopeKey,
    isSmartScope,
    isResourcesScope,
    hasSublists,
    includeNested,
    prefs,
  ]);

  const activeCardStyle = normalizeListsCardStyle(
    activeLayout.cardStyle ?? prefs.cardStyle,
  );

  const rawEffectiveGroupBy: ListsGroupBy =
    activeLayout.groupBy === "sublist" &&
    (!effectiveHasSublists || !includeNested)
      ? isResourcesScope
        ? "none"
        : "status"
      : activeLayout.groupBy;
  const effectiveGroupBy: ListsGroupBy =
    isResourcesScope && rawEffectiveGroupBy === "status"
      ? effectiveHasSublists && includeNested
        ? "sublist"
        : "none"
      : rawEffectiveGroupBy;
  const rawEffectiveThenBy: ListsGroupBy =
    activeLayout.thenBy === "sublist" &&
    (!effectiveHasSublists || !includeNested)
      ? "none"
      : activeLayout.thenBy !== "none" &&
          (activeLayout.thenBy !== effectiveGroupBy ||
            activeLayout.thenBy === "sublist")
        ? activeLayout.thenBy
        : "none";
  const effectiveThenBy: ListsGroupBy =
    isResourcesScope && rawEffectiveThenBy === "status"
      ? "none"
      : rawEffectiveThenBy;

  const effectiveBoardBy: "status" | "sublist" =
    currentList && effectiveHasSublists && includeNested
      ? isResourcesScope
        ? "sublist"
        : localState.boardByByScope[scopeKey] || "sublist"
      : "status";

  const updateActiveLayout = useCallback(
    (patch: Partial<LayoutConfig>) => {
      if (
        patch.cardStyle ||
        patch.colorCardsByStatus !== undefined ||
        "gridColumns" in patch
      ) {
        setPrefs((prev) => {
          const nextStyle = patch.cardStyle
            ? normalizeListsCardStyle(patch.cardStyle)
            : prev.cardStyle;
          const nextColor =
            patch.colorCardsByStatus !== undefined
              ? Boolean(patch.colorCardsByStatus)
              : prev.colorCardsByStatus;
          const nextCols =
            "gridColumns" in patch
              ? normalizeListsGridColumns(patch.gridColumns)
              : prev.gridColumns;
          if (
            nextStyle === prev.cardStyle &&
            nextColor === prev.colorCardsByStatus &&
            nextCols === prev.gridColumns
          ) {
            return prev;
          }
          return {
            ...prev,
            cardStyle: nextStyle,
            colorCardsByStatus: nextColor,
            gridColumns: nextCols,
          };
        });
      }
      setLocalState((prev) => {
        const defaultGroup: ListsGroupBy = isSmartScope
          ? "none"
          : hasSublists
            ? "sublist"
            : isResourcesScope
              ? "none"
              : prefs.groupBy;
        const current = prev.perListLayout[scopeKey] || {
          viewMode: prefs.viewMode,
          cardStyle: normalizeListsCardStyle(prefs.cardStyle),
          gridColumns: normalizeListsGridColumns(prefs.gridColumns),
          colorCardsByStatus: Boolean(prefs.colorCardsByStatus),
          groupBy: defaultGroup,
          thenBy: isSmartScope || isResourcesScope ? "none" : prefs.thenBy,
          sortBy: prefs.sortBy,
        };
        return {
          ...prev,
          perListLayout: {
            ...prev.perListLayout,
            [scopeKey]: { ...current, ...patch },
          },
        };
      });
    },
    [scopeKey, isSmartScope, isResourcesScope, hasSublists, prefs],
  );

  const toggleItemVisibility = useCallback(
    (key: ListsItemBooleanVisibilityKey) => {
      if (key === "dragHandle" && !activeItemVisibility.dragHandle) {
        updateActiveLayout({ sortBy: "custom" });
      }
      setPrefs((prev) => {
        if (activeListIdForVisibility) {
          const activeList = listById.get(activeListIdForVisibility);
          const fallback = isBookmarkList(activeList)
            ? BOOKMARK_LIST_ITEM_VISIBILITY
            : normalizeVisibilityRecord(prev.itemVisibility);
          const current = normalizeVisibilityRecord(
            prev.perListVisibility?.[activeListIdForVisibility],
            fallback,
          );
          return {
            ...prev,
            perListVisibility: {
              ...(prev.perListVisibility || {}),
              [activeListIdForVisibility]: {
                ...current,
                [key]: !current[key],
              },
            },
          };
        }
        return {
          ...prev,
          itemVisibility: {
            ...prev.itemVisibility,
            [key]: !prev.itemVisibility[key],
          },
        };
      });
    },
    [
      activeListIdForVisibility,
      activeItemVisibility.dragHandle,
      listById,
      updateActiveLayout,
    ],
  );

  const setItemUrlDisplay = useCallback(
    (mode: ListItemUrlDisplay) => {
      setPrefs((prev) => {
        if (activeListIdForVisibility) {
          const activeList = listById.get(activeListIdForVisibility);
          const fallback = isBookmarkList(activeList)
            ? BOOKMARK_LIST_ITEM_VISIBILITY
            : normalizeVisibilityRecord(prev.itemVisibility);
          const current = normalizeVisibilityRecord(
            prev.perListVisibility?.[activeListIdForVisibility],
            fallback,
          );
          return {
            ...prev,
            perListVisibility: {
              ...(prev.perListVisibility || {}),
              [activeListIdForVisibility]: {
                ...current,
                urlDisplay: mode,
              },
            },
          };
        }
        return {
          ...prev,
          itemVisibility: {
            ...prev.itemVisibility,
            urlDisplay: mode,
          },
        };
      });
    },
    [activeListIdForVisibility, listById],
  );

  const resetItemVisibility = useCallback(() => {
    setPrefs((prev) => {
      if (activeListIdForVisibility) {
        const nextPerList = { ...(prev.perListVisibility || {}) };
        delete nextPerList[activeListIdForVisibility];
        return {
          ...prev,
          perListVisibility: nextPerList,
        };
      }
      return {
        ...prev,
        itemVisibility: { ...DEFAULT_LISTS_ITEM_VISIBILITY },
      };
    });
  }, [activeListIdForVisibility]);

  const handleCopyUrl = useCallback(
    (url: string) => {
      const safe = normalizeSafeHttpUrl(url);
      if (!safe) return;
      void navigator.clipboard?.writeText(safe);
      pushToast("Copied URL", "success");
    },
    [pushToast],
  );

  // Drag & drop state
  const activeDragItemIdRef = useRef<string | null>(null);
  const activeDragItemIdsRef = useRef<string[]>([]);
  const splitRightItemOrderRef = useRef<string[]>([]);
  const itemElRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const statusDropZoneRefs = useRef<Map<ListItemStatus, HTMLElement>>(
    new Map(),
  );

  const [draggingItemId, setDraggingItemId] = useState<string | null>(null);
  const [itemDropTarget, setItemDropTarget] = useState<{
    itemId: string;
    position: "before" | "after";
  } | null>(null);
  const [statusGroupDropTarget, setStatusGroupDropTarget] =
    useState<ListItemStatus | null>(null);
  const [sublistGroupDropTarget, setSublistGroupDropTarget] =
    useState<string | null>(null);
  const [itemGroupDropTarget, setItemGroupDropTarget] = useState<{
    kind: ListsGroupOrderKind;
    key: string;
  } | null>(null);

  const clearAllDragStates = useCallback(() => {
    activeDragItemIdRef.current = null;
    activeDragItemIdsRef.current = [];
    setDraggingItemId(null);
    setItemDropTarget(null);
    setStatusGroupDropTarget(null);
    setSublistGroupDropTarget(null);
    setItemGroupDropTarget(null);
    setSublistRowDropTargetId(null);
  }, []);

  useEffect(() => {
    window.addEventListener("dragend", clearAllDragStates);
    window.addEventListener("drop", clearAllDragStates);
    return () => {
      window.removeEventListener("dragend", clearAllDragStates);
      window.removeEventListener("drop", clearAllDragStates);
    };
  }, [clearAllDragStates]);

  const itemOpenMode: "modal" | "inspector" =
    prefs.itemOpenMode === "inspector" ? "inspector" : "modal";
  const inspectorEnabled = prefs.inspectorEnabled ?? true;
  const inspectorModeActive =
    isDesktop && itemOpenMode === "inspector" && inspectorEnabled;

  // Dedicated right pane mode: Item Inspector on home canvas (opt-in); Linked Notes & Events when viewing an open item tab
  const effectiveRightPaneMode: RightPaneMode = activeTabItem
    ? "linked"
    : "inspector";

  const isItemsSplitView =
    isDesktop &&
    !activeTabItem &&
    localState.subTab === "items" &&
    activeLayout.viewMode === "split";
  const effectiveDisplayMode: ListsViewMode =
    !isDesktop && activeLayout.viewMode === "split"
      ? "grid"
      : activeLayout.viewMode;
  const splitVisible =
    effectiveRightPaneMode === "linked"
      ? isDesktop && prefs.splitOpen
      : isItemsSplitView
        ? inspectorModeActive && splitModeInspectorOpen
        : inspectorModeActive && prefs.splitOpen;

  const listItemCountsByCollection = listCounts.totalCounts;
  const directListItemCountsByCollection = listCounts.directCounts;

  const globalStatusCounts = useMemo(() => {
    const counts: Record<ListItemStatus, number> = {
      inbox: 0,
      processing: 0,
      done: 0,
      evergreen: 0,
      "maybe-later": 0,
      dropped: 0,
    };
    workspace.listItems.forEach((item) => {
      if (isReferenceList(listById.get(item.listId))) {
        return;
      }
      counts[item.status] = (counts[item.status] || 0) + 1;
    });
    return counts;
  }, [workspace.listItems, listById]);

  const scopedListIdSet = useMemo(() => {
    if (scope.kind !== "list") return null;
    if (includeNested) {
      return new Set(
        getDescendantListIds(scope.listId, listTreeIndex.childrenMap),
      );
    }
    return new Set([scope.listId]);
  }, [scope, includeNested, listTreeIndex.childrenMap]);

  const scopeItemsAll = useMemo(() => {
    if (scope.kind === "smart") {
      return workspace.listItems.filter((i) => {
        if (isReferenceList(listById.get(i.listId))) {
          return false;
        }
        return i.status === scope.status;
      });
    }
    if (scope.kind === "smart_hub") {
      const sel = (scope.selected ?? "").trim().toLowerCase();
      if (scope.hub === "status") {
        return workspace.listItems.filter((i) => {
          if (isReferenceList(listById.get(i.listId))) return false;
          if (!sel || sel === "all") return true;
          return i.status === sel;
        });
      }
      if (scope.hub === "topics") {
        return workspace.listItems.filter((i) => {
          const itemTopics = getListItemTopics(i);
          if (!sel) return itemTopics.length > 0;
          return itemTopics.some((t) => t.toLowerCase() === sel);
        });
      }
      if (scope.hub === "tags") {
        return workspace.listItems.filter((i) => {
          const itemTags = getListItemTags(i);
          if (!sel) return itemTags.length > 0;
          return itemTags.some((t) => t.toLowerCase() === sel);
        });
      }
      if (scope.hub === "provider") {
        return workspace.listItems.filter((i) => {
          const prov = getListItemProvider(i);
          if (!sel) return Boolean(prov);
          return prov.toLowerCase() === sel;
        });
      }
      if (scope.hub === "domain") {
        return workspace.listItems.filter((i) => {
          const domain = getCleanUrlDomain(i.url);
          if (!sel) return Boolean(domain);
          return domain === sel;
        });
      }
    }
    if (!scopedListIdSet) return [];
    return workspace.listItems.filter((i) => scopedListIdSet.has(i.listId));
  }, [workspace.listItems, scope, scopedListIdSet, listById]);

  const scopeItemsWithDescendants = useMemo(() => {
    if (scope.kind !== "list" || includeNested) return scopeItemsAll;
    const allIds = new Set(
      getDescendantListIds(scope.listId, listTreeIndex.childrenMap),
    );
    return workspace.listItems.filter((i) => allIds.has(i.listId));
  }, [
    scope,
    includeNested,
    scopeItemsAll,
    listTreeIndex.childrenMap,
    workspace.listItems,
  ]);

  const scopeStatusCounts = useMemo(() => {
    const counts: Record<ListItemStatus, number> = {
      inbox: 0,
      processing: 0,
      done: 0,
      evergreen: 0,
      "maybe-later": 0,
      dropped: 0,
    };
    scopeItemsAll.forEach((item) => {
      counts[item.status] = (counts[item.status] || 0) + 1;
    });
    return counts;
  }, [scopeItemsAll]);

  const scopeUniqueTags = useMemo(() => {
    const set = new Set<string>();
    scopeItemsAll.forEach((item) =>
      (item.tags || []).forEach((t) => set.add(t)),
    );
    return Array.from(set).sort();
  }, [scopeItemsAll]);

  const isCustomSort = activeLayout.sortBy === "custom";

  const customListItemCompare = useCallback((a: ListItem, b: ListItem) => {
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
    return (
      new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime() ||
      a.id.localeCompare(b.id)
    );
  }, []);

  const listItemBodiesMap = useListItemBodiesSearchCache(
    Boolean(search.trim()),
  );

  const sublistStatsMap = useMemo(() => {
    const stats = new Map<
      string,
      { totalItems: number; nestedSublists: number; latestUpdatedMs: number }
    >();
    if (!currentList || effectiveBaseDirectSublists.length === 0) return stats;

    for (const sub of effectiveBaseDirectSublists) {
      const branchIds = getDescendantListIds(sub.id, listTreeIndex.childrenMap);
      const branchSet = new Set(branchIds);
      let latestMs = new Date(sub.updatedAt || sub.createdAt).getTime();
      let count = 0;
      for (const item of workspace.listItems) {
        if (!branchSet.has(item.listId)) continue;
        count++;
        const itemMs = new Date(item.updatedAt || item.createdAt).getTime();
        if (itemMs > latestMs) latestMs = itemMs;
      }
      stats.set(sub.id, {
        totalItems: count,
        nestedSublists: Math.max(0, branchIds.length - 1),
        latestUpdatedMs: latestMs,
      });
    }
    return stats;
  }, [
    currentList,
    effectiveBaseDirectSublists,
    listTreeIndex.childrenMap,
    workspace.listItems,
  ]);

  const updateShelfScrollState = useCallback(() => {
    const el = sublistShelfRef.current;
    if (!el) {
      setCanScrollShelfLeft(false);
      setCanScrollShelfRight(false);
      return;
    }
    setCanScrollShelfLeft(el.scrollLeft > 4);
    setCanScrollShelfRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(updateShelfScrollState, 30);
    return () => window.clearTimeout(timer);
  }, [
    updateShelfScrollState,
    effectiveBaseDirectSublists.length,
    currentList?.id,
    splitVisible,
    localState.sidebarCollapsedDesktop,
  ]);

  const filterAndSortListItems = useCallback(
    (source: ListItem[]) => {
      const q = search.trim().toLowerCase();
      return source
        .filter((item) => {
          if (
            !isSmartScope &&
            !isResourcesScope &&
            localState.statusFilter !== "all" &&
            item.status !== localState.statusFilter
          ) {
            return false;
          }
          if (
            localState.tagFilter !== "all" &&
            !(item.tags || []).includes(localState.tagFilter)
          ) {
            return false;
          }
          if (!q) return true;
          const listTitle = listById.get(item.listId)?.title.toLowerCase() || "";
          const bodyHay =
            listItemBodiesMap.get(item.id)?.searchText ??
            (item.content ? item.content : item.contentPreview || "");
          return (
            item.title.toLowerCase().includes(q) ||
            getListItemProvider(item).toLowerCase().includes(q) ||
            getListItemTopics(item).some((t) => t.toLowerCase().includes(q)) ||
            (item.url || "").toLowerCase().includes(q) ||
            bodyHay.toLowerCase().includes(q) ||
            listTitle.includes(q) ||
            (item.tags || []).some((t) => t.toLowerCase().includes(q))
          );
        })
        .sort((a, b) => {
          if (activeLayout.sortBy === "custom") return customListItemCompare(a, b);
          if (activeLayout.sortBy === "oldest") {
            return (
              new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
            );
          }
          if (activeLayout.sortBy === "title") {
            return a.title.localeCompare(b.title);
          }
          if (activeLayout.sortBy === "title-desc") {
            return b.title.localeCompare(a.title);
          }
          if (
            activeLayout.sortBy === "status" ||
            activeLayout.sortBy === "status-desc"
          ) {
            const dir = activeLayout.sortBy === "status-desc" ? -1 : 1;
            if (isResourcesScope) {
              const ta = (a.resourceType || "").trim();
              const tb = (b.resourceType || "").trim();
              if (ta !== tb) return ta.localeCompare(tb) * dir;
              return a.title.localeCompare(b.title);
            }
            const ia = STATUS_ORDER.indexOf(a.status);
            const ib = STATUS_ORDER.indexOf(b.status);
            if (ia !== ib) return (ia - ib) * dir;
            return a.title.localeCompare(b.title);
          }
          if (
            activeLayout.sortBy === "dueDate" ||
            activeLayout.sortBy === "dueDate-desc"
          ) {
            const da = a.scheduledAt ? a.scheduledAt.slice(0, 10) : "";
            const db = b.scheduledAt ? b.scheduledAt.slice(0, 10) : "";
            if (!da && !db) return a.title.localeCompare(b.title);
            if (!da) return 1;
            if (!db) return -1;
            if (da !== db) {
              return activeLayout.sortBy === "dueDate-desc"
                ? db.localeCompare(da)
                : da.localeCompare(db);
            }
            return a.title.localeCompare(b.title);
          }
          return (
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
          );
        });
    },
    [
      isSmartScope,
      isResourcesScope,
      localState.statusFilter,
      localState.tagFilter,
      search,
      listItemBodiesMap,
      listById,
      activeLayout.sortBy,
      customListItemCompare,
    ],
  );

  const filteredItems = useMemo(
    () => filterAndSortListItems(scopeItemsAll),
    [filterAndSortListItems, scopeItemsAll],
  );

  const splitAllSubtreeItems = useMemo(
    () =>
      scope.kind === "list" && !includeNested
        ? filterAndSortListItems(scopeItemsWithDescendants)
        : filteredItems,
    [
      scope.kind,
      includeNested,
      filterAndSortListItems,
      scopeItemsWithDescendants,
      filteredItems,
    ],
  );

  const linkedNotesCountByItemId = useMemo(() => {
    const counts = new Map<string, number>();
    for (const entry of workspace.entries) {
      if (entry.type !== "note" || entry.archived) continue;
      const links = entry.listItemLinks;
      if (!links || links.length === 0) continue;
      for (const link of links) {
        if (link.listItemId && !link.itemRemoved) {
          counts.set(link.listItemId, (counts.get(link.listItemId) || 0) + 1);
        }
      }
    }
    return counts;
  }, [workspace.entries]);

  const getItemSnippet = useCallback(
    (item: ListItem): string | null => {
      const preview = item.contentPreview?.trim();
      if (preview) return preview;
      const cached = listItemBodiesMap.get(item.id)?.searchText?.trim();
      if (cached) return cached;
      if (item.content) {
        const plain = item.content
          .replace(/<[^>]+>/g, " ")
          .replace(/\s+/g, " ")
          .trim();
        if (plain) return plain;
      }
      return null;
    },
    [listItemBodiesMap],
  );

  // Linked Notes & Events for current/active list (archived notes excluded!)
  const linkedNotes = useMemo(() => {
    if (!linkedContextList) return [];
    return workspace.entries.filter(
      (e) =>
        e.type === "note" &&
        !e.archived &&
        (e.listIds || []).includes(linkedContextList.id),
    );
  }, [workspace.entries, linkedContextList]);

  const linkedEvents = useMemo(() => {
    if (!linkedContextList) return [];
    return workspace.entries.filter(
      (e) =>
        e.type === "event" &&
        (e.listIds || []).includes(linkedContextList.id),
    );
  }, [workspace.entries, linkedContextList]);

  const attachModalCandidates = useMemo(() => {
    if (!attachModalKind) return [];
    if (attachModalKind === "notes") {
      return workspace.entries.filter((e) => e.type === "note" && !e.archived);
    }
    return workspace.entries.filter((e) => e.type === "event");
  }, [attachModalKind, workspace.entries]);

  const handleToggleLinkedEntry = useCallback(
    (entry: Entry) => {
      if (!linkedContextList) return;
      const existing = entry.listIds || [];
      const isLinked = existing.includes(linkedContextList.id);
      const next = isLinked
        ? existing.filter((id) => id !== linkedContextList.id)
        : [...existing, linkedContextList.id];
      updateEntry(entry.id, { listIds: next });
    },
    [linkedContextList, updateEntry],
  );

  // Two-level grouping helper
  const groupItems = useCallback(
    (
      items: ListItem[],
      by: ListsGroupBy,
      parentListOverride?: {
        id: string;
        title: string;
        color?: string;
        icon?: string;
      },
    ): {
      key: string;
      label: string;
      listId?: string;
      color?: string;
      icon?: string;
      isDirect?: boolean;
      items: ListItem[];
    }[] => {
      if (by === "none") {
        return [{ key: "all", label: "", items }];
      }
      if (by === "status") {
        return STATUS_ORDER.map((st) => ({
          key: st,
          label: STATUS_META[st].label,
          items: items.filter((i) => i.status === st),
        })).filter((g) => g.items.length > 0);
      }
      if (by === "sublist" && (parentListOverride || effectiveBaseList)) {
        const baseList = parentListOverride || effectiveBaseList!;
        const baseChildren = parentListOverride
          ? listTreeIndex.childrenMap.get(parentListOverride.id) || []
          : effectiveBaseDirectSublists;
        const directBucket: ListItem[] = [];
        const childBuckets = new Map<string, ListItem[]>();

        for (const item of items) {
          const branch = getDirectChildBranchId(
            item.listId,
            baseList.id,
            listTreeIndex.byId,
          );
          if (branch === "__direct__") {
            directBucket.push(item);
          } else if (branch) {
            const arr = childBuckets.get(branch) || [];
            arr.push(item);
            childBuckets.set(branch, arr);
          }
        }

        const groups: {
          key: string;
          label: string;
          listId?: string;
          color?: string;
          icon?: string;
          isDirect?: boolean;
          items: ListItem[];
        }[] = [];

        if (directBucket.length > 0) {
          groups.push({
            key: `sublist:__direct__:${baseList.id}`,
            label: `Direct · ${baseList.title}`,
            listId: baseList.id,
            color: baseList.color || "#4f46e5",
            icon: baseList.icon,
            isDirect: true,
            items: directBucket,
          });
        }

        for (const sub of baseChildren) {
          const arr = childBuckets.get(sub.id) || [];
          if (arr.length > 0) {
            groups.push({
              key: `sublist:${sub.id}`,
              label: sub.title,
              listId: sub.id,
              color: sub.color || baseList.color || "#4f46e5",
              icon: sub.icon,
              items: arr,
            });
          }
        }
        return groups;
      }
      if (by === "date") {
        const map = new Map<string, ListItem[]>();
        for (const item of items) {
          const dayKey = toLocalDateKey(
            item.scheduledAt || item.updatedAt || item.createdAt,
          );
          const arr = map.get(dayKey) || [];
          arr.push(item);
          map.set(dayKey, arr);
        }
        return Array.from(map.entries())
          .sort(([a], [b]) => b.localeCompare(a))
          .map(([dayKey, arr]) => ({
            key: `date:${dayKey}`,
            label: formatCompactDayHeading(dayKey),
            items: arr,
          }));
      }
      // by === 'tag'
      const map = new Map<string, ListItem[]>();
      for (const item of items) {
        const primary =
          item.tags && item.tags.length > 0 ? `#${item.tags[0]}` : "Untagged";
        const arr = map.get(primary) || [];
        arr.push(item);
        map.set(primary, arr);
      }
      return Array.from(map.entries())
        .sort(([a], [b]) =>
          a === "Untagged" ? 1 : b === "Untagged" ? -1 : a.localeCompare(b),
        )
        .map(([label, arr]) => ({ key: label, label, items: arr }));
    },
    [
      effectiveBaseList,
      effectiveBaseDirectSublists,
      listTreeIndex.byId,
      listTreeIndex.childrenMap,
    ],
  );

  const scopeGroupPrefs = workspace.listGroupPrefs?.[scopeKey];

  const allPrimaryGroups = useMemo(() => {
    const raw = groupItems(filteredItems, effectiveGroupBy);
    if (!isGroupOrderKind(effectiveGroupBy)) return raw;
    return applyCustomGroupOrder(
      raw,
      getSavedGroupOrder(scopeGroupPrefs, effectiveGroupBy),
    );
  }, [filteredItems, effectiveGroupBy, groupItems, scopeGroupPrefs]);

  const groupedTree = useMemo(() => {
    const hiddenSet = isGroupOrderKind(effectiveGroupBy)
      ? getHiddenGroupSet(scopeGroupPrefs, effectiveGroupBy)
      : new Set<string>();
    const primary = allPrimaryGroups.filter((g) => !hiddenSet.has(g.key));
    return primary.map((g) => {
      if (effectiveThenBy === "none") {
        return {
          ...g,
          subGroups: [] as ReturnType<typeof groupItems>,
          hasSubGroups: false,
        };
      }
      if (effectiveGroupBy === "sublist" && effectiveThenBy === "sublist") {
        if (g.isDirect || !g.listId) {
          return {
            ...g,
            subGroups: [] as ReturnType<typeof groupItems>,
            hasSubGroups: false,
          };
        }
        const childSublists = listTreeIndex.childrenMap.get(g.listId) || [];
        if (childSublists.length === 0) {
          return {
            ...g,
            subGroups: [] as ReturnType<typeof groupItems>,
            hasSubGroups: false,
          };
        }
        const nestedGroups = groupItems(g.items, "sublist", {
          id: g.listId,
          title: g.label,
          color: g.color,
          icon: g.icon,
        });
        const hasRealChildGroup = nestedGroups.some((sg) => !sg.isDirect);
        if (!hasRealChildGroup) {
          return {
            ...g,
            subGroups: [] as ReturnType<typeof groupItems>,
            hasSubGroups: false,
          };
        }
        return {
          ...g,
          subGroups: nestedGroups,
          hasSubGroups: nestedGroups.length > 0,
        };
      }
      const rawSubGroups = groupItems(g.items, effectiveThenBy);
      const subGroups = isGroupOrderKind(effectiveThenBy)
        ? applyCustomGroupOrder(
            rawSubGroups,
            getSavedGroupOrder(scopeGroupPrefs, effectiveThenBy),
          )
        : rawSubGroups;
      return {
        ...g,
        subGroups,
        hasSubGroups: subGroups.length > 0,
      };
    });
  }, [
    allPrimaryGroups,
    effectiveGroupBy,
    effectiveThenBy,
    groupItems,
    listTreeIndex.childrenMap,
    scopeGroupPrefs,
  ]);

  const renderedItemOrder = useMemo(() => {
    const out: ListItem[] = [];
    for (const group of groupedTree) {
      if (group.hasSubGroups) {
        for (const sub of group.subGroups) {
          out.push(...sub.items);
        }
      } else {
        out.push(...group.items);
      }
    }
    return out;
  }, [groupedTree]);

  const handleQuickAddListItem = useCallback(
    (
      targetListId: string,
      rawText: string,
      status: ListItemStatus = "inbox",
    ): ListItem | null => {
      const { url, strippedText, fallbackTitle } =
        extractUrlFromListInput(rawText.trim());
      const normalizedIncomingUrl = normalizeSafeHttpUrl(url || "")
        .replace(/\/$/, "")
        .toLowerCase();
      const duplicateItem = normalizedIncomingUrl
        ? workspace.listItems.find((it) => {
            const existingNorm = normalizeSafeHttpUrl(it.url)
              .replace(/\/$/, "")
              .toLowerCase();
            return existingNorm === normalizedIncomingUrl;
          })
        : null;

      const created = addListItem(targetListId, rawText, status);
      if (!created) return null;

      if (duplicateItem && duplicateItem.id !== created.id) {
        setDuplicateUrlNotice({
          existingItemId: duplicateItem.id,
          existingTitle: duplicateItem.title || "Existing item",
          domain: getCleanUrlDomain(duplicateItem.url) || "link",
        });
      }

      if (created.url && parseYouTubeCourseUrl(created.url)) {
        const hadCustomTitle =
          Boolean(strippedText) &&
          Boolean(fallbackTitle) &&
          created.title !== fallbackTitle;
        void fetchYouTubeCourseMetadata(created.url).then((meta) => {
          if (!meta || !meta.fetchedOnline) return;
          const patch: Partial<ListItem> = {};
          if (!hadCustomTitle && meta.title) {
            patch.title = meta.title;
          }
          if (!getListItemProvider(created) && meta.channel) {
            patch.provider = meta.channel;
            patch.subtitle = undefined;
          }
          if (Object.keys(patch).length > 0) {
            updateListItem(created.id, patch);
          }
        });
      } else if (created.url && normalizeSafeHttpUrl(created.url)) {
        const safeUrl = normalizeSafeHttpUrl(created.url);
        const hadCustomTitle =
          Boolean(strippedText) &&
          Boolean(fallbackTitle) &&
          created.title !== fallbackTitle;
        void fetch("/api/fetch-url-meta", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url: safeUrl }),
        })
          .then((res) => (res.ok ? res.json() : null))
          .then(
            (
              meta: {
                title?: string;
                description?: string;
                domain?: string;
                coverImageUrl?: string;
                coverDataUrl?: string;
                faviconUrl?: string;
                faviconDataUrl?: string;
              } | null,
            ) => {
              if (!meta) return;
              const patch: Partial<ListItem> = {};
              if (!hadCustomTitle && meta.title?.trim()) {
                patch.title = meta.title.trim();
              }
              if (!created.contentPreview && meta.description?.trim()) {
                patch.contentPreview = meta.description.trim();
                if (!created.content?.trim()) {
                  patch.content = meta.description.trim();
                }
              }
              if (!created.coverUrl && (meta.coverDataUrl || meta.coverImageUrl)) {
                patch.coverUrl = meta.coverDataUrl || meta.coverImageUrl;
              }
              if (!created.faviconUrl && (meta.faviconDataUrl || meta.faviconUrl)) {
                patch.faviconUrl = meta.faviconDataUrl || meta.faviconUrl;
              }
              if (!getListItemProvider(created) && meta.domain?.trim()) {
                patch.provider = meta.domain.trim();
              }
              if (Object.keys(patch).length > 0) {
                updateListItem(created.id, patch);
              }
            },
          )
          .catch(() => {
            // Silently ignore unreachable metadata fetch
          });
      }
      return created;
    },
    [addListItem, updateListItem, workspace.listItems],
  );

  const emptyStatusesForDrag = useMemo(() => {
    if (
      !draggingItemId ||
      isSmartScope ||
      activeLayout.viewMode === "board" ||
      effectiveGroupBy !== "status" ||
      localState.statusFilter !== "all"
    ) {
      return [];
    }
    const present = new Set(groupedTree.map((g) => g.key));
    return STATUS_ORDER.filter((st) => !present.has(st));
  }, [
    draggingItemId,
    isSmartScope,
    activeLayout.viewMode,
    effectiveGroupBy,
    localState.statusFilter,
    groupedTree,
  ]);

  const emptySublistsForDrag = useMemo(() => {
    if (
      !draggingItemId ||
      isSmartScope ||
      activeLayout.viewMode === "board" ||
      effectiveGroupBy !== "sublist" ||
      !effectiveBaseList
    ) {
      return [];
    }
    const presentListIds = new Set(
      groupedTree.map((g) => g.listId).filter((id): id is string => Boolean(id)),
    );
    return effectiveBaseDirectSublists.filter((s) => !presentListIds.has(s.id));
  }, [
    draggingItemId,
    isSmartScope,
    activeLayout.viewMode,
    effectiveGroupBy,
    effectiveBaseList,
    groupedTree,
    effectiveBaseDirectSublists,
  ]);

  const hasDraggedListItem = useCallback((e: React.DragEvent): boolean => {
    return (
      e.dataTransfer.types.includes("application/x-kanso-list-item-id") ||
      e.dataTransfer.types.includes("application/x-kanso-list-item-ids") ||
      Boolean(activeDragItemIdRef.current)
    );
  }, []);

  const getDraggedItemIds = useCallback((e: React.DragEvent): string[] => {
    const multiRaw = e.dataTransfer.getData("application/x-kanso-list-item-ids");
    if (multiRaw) {
      try {
        const parsed = JSON.parse(multiRaw);
        if (Array.isArray(parsed)) {
          const clean = Array.from(
            new Set(parsed.filter((x): x is string => typeof x === "string" && x.length > 0)),
          );
          if (clean.length > 0) return clean;
        }
      } catch {
        // ignore invalid json
      }
    }
    if (activeDragItemIdsRef.current.length > 0) {
      return Array.from(new Set(activeDragItemIdsRef.current));
    }
    const single =
      e.dataTransfer.getData("application/x-kanso-list-item-id") ||
      activeDragItemIdRef.current;
    return single ? [single] : [];
  }, []);

  const isSingleColumnForElement = useCallback(
    (el: HTMLElement | null) => {
      if (activeLayout.viewMode === "board") return true;
      if (activeLayout.viewMode === "table") return true;
      if (el) {
        let node: HTMLElement | null = el.parentElement;
        while (node) {
          const style = getComputedStyle(node);
          if (style.display === "grid") {
            const cols = style.gridTemplateColumns
              .trim()
              .split(/\s+/)
              .filter(Boolean).length;
            if (cols > 0) return cols === 1;
            break;
          }
          if (node.dataset.listsScrollContainer === "true") break;
          node = node.parentElement;
        }
        if (activeLayout.viewMode === "split") return true;
      }
      return typeof window !== "undefined" ? window.innerWidth < 640 : false;
    },
    [activeLayout.viewMode],
  );

  const appendItemsToGroupEnd = useCallback(
    (itemIds: string[], groupItemIds: string[]) => {
      if (!isCustomSort || itemIds.length === 0) return;
      const draggedSet = new Set(itemIds);
      const globalSorted = [...scopeItemsAll].sort(customListItemCompare);
      const draggedItems = globalSorted.filter((i) => draggedSet.has(i.id));
      if (draggedItems.length === 0) return;
      const remaining = globalSorted.filter((i) => !draggedSet.has(i.id));
      const groupSet = new Set(groupItemIds);
      let insertAt = remaining.length;
      if (groupSet.size > 0) {
        let lastIdx = -1;
        for (let i = 0; i < remaining.length; i += 1) {
          if (groupSet.has(remaining[i].id)) lastIdx = i;
        }
        if (lastIdx >= 0) insertAt = lastIdx + 1;
      }
      const nextGlobal = [
        ...remaining.slice(0, insertAt),
        ...draggedItems,
        ...remaining.slice(insertAt),
      ];
      const sortOrderById: Record<string, number> = {};
      let changed = false;
      nextGlobal.forEach((item, idx) => {
        sortOrderById[item.id] = idx;
        if (item.sortOrder !== idx) changed = true;
      });
      if (changed) {
        reorderListItems(sortOrderById);
      }
    },
    [isCustomSort, scopeItemsAll, customListItemCompare, reorderListItems],
  );

  const handleMoveItemsToList = useCallback(
    (itemIds: string[], targetListId: string, groupItemIds?: string[]) => {
      const targetList = activeLists.find((l) => l.id === targetListId);
      if (!targetList) return;
      const uniqueIds = Array.from(new Set(itemIds));
      let moved = 0;
      for (const id of uniqueIds) {
        const item = workspace.listItems.find((i) => i.id === id);
        if (!item || item.listId === targetListId) continue;
        updateListItem(id, { listId: targetListId });
        moved += 1;
      }
      if (groupItemIds) {
        appendItemsToGroupEnd(uniqueIds, groupItemIds);
      }
      if (moved > 0) {
        pushToast(
          moved === 1
            ? `Moved to "${targetList.title}"`
            : `Moved ${moved} items to "${targetList.title}"`,
          "success",
        );
      }
    },
    [
      workspace.listItems,
      activeLists,
      updateListItem,
      appendItemsToGroupEnd,
      pushToast,
    ],
  );

  const handleMoveItemToList = useCallback(
    (itemId: string, targetListId: string) => {
      handleMoveItemsToList([itemId], targetListId);
    },
    [handleMoveItemsToList],
  );

  const handleChangeItemsStatus = useCallback(
    (
      itemIds: string[],
      targetStatus: ListItemStatus,
      groupItemIds?: string[],
    ) => {
      const uniqueIds = Array.from(new Set(itemIds));
      let moved = 0;
      for (const id of uniqueIds) {
        const item = workspace.listItems.find((i) => i.id === id);
        if (!item || item.status === targetStatus) continue;
        updateListItem(id, { status: targetStatus });
        moved += 1;
      }
      if (groupItemIds) {
        appendItemsToGroupEnd(uniqueIds, groupItemIds);
      }
      if (moved > 0) {
        pushToast(
          moved === 1
            ? `Moved to ${STATUS_META[targetStatus].label}`
            : `Moved ${moved} items to ${STATUS_META[targetStatus].label}`,
          "success",
        );
      }
    },
    [workspace.listItems, updateListItem, appendItemsToGroupEnd, pushToast],
  );

  const handleChangeItemStatus = useCallback(
    (itemId: string, targetStatus: ListItemStatus) => {
      handleChangeItemsStatus([itemId], targetStatus);
    },
    [handleChangeItemsStatus],
  );

  const handleChangeItemsTag = useCallback(
    (itemIds: string[], targetTag: string | null, groupItemIds?: string[]) => {
      const uniqueIds = Array.from(new Set(itemIds));
      let changed = 0;
      for (const id of uniqueIds) {
        const item = workspace.listItems.find((i) => i.id === id);
        if (!item) continue;
        const existing = item.tags || [];
        if (targetTag === null) {
          if (existing.length === 0) continue;
          updateListItem(id, { tags: [] });
          changed += 1;
        } else {
          if (existing[0]?.toLowerCase() === targetTag.toLowerCase()) continue;
          const nextTags = [
            targetTag,
            ...existing.filter(
              (t) => t.toLowerCase() !== targetTag.toLowerCase(),
            ),
          ];
          updateListItem(id, { tags: nextTags });
          changed += 1;
        }
      }
      if (groupItemIds) {
        appendItemsToGroupEnd(uniqueIds, groupItemIds);
      }
      if (changed > 0) {
        pushToast(
          targetTag === null
            ? changed === 1
              ? "Cleared tags"
              : `Cleared tags on ${changed} items`
            : changed === 1
              ? `Tagged #${targetTag}`
              : `Tagged ${changed} items #${targetTag}`,
          "success",
        );
      }
    },
    [workspace.listItems, updateListItem, appendItemsToGroupEnd, pushToast],
  );

  const handleChangeItemTag = useCallback(
    (itemId: string, targetTag: string | null) => {
      handleChangeItemsTag([itemId], targetTag);
    },
    [handleChangeItemsTag],
  );

  const handleChangeItemsDate = useCallback(
    (
      itemIds: string[],
      dateBucketOrKey: string,
      groupItemIds?: string[],
    ) => {
      const today = getTodayKey();
      let resolvedKey = dateBucketOrKey;
      if (dateBucketOrKey === "today") resolvedKey = today;
      else if (dateBucketOrKey === "yesterday")
        resolvedKey = addDaysToKey(today, -1);
      else if (dateBucketOrKey === "week") resolvedKey = addDaysToKey(today, -3);
      else if (dateBucketOrKey === "month")
        resolvedKey = addDaysToKey(today, -14);
      else if (dateBucketOrKey === "older")
        resolvedKey = addDaysToKey(today, -45);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(resolvedKey)) return;

      const scheduledAt = new Date(`${resolvedKey}T12:00:00`).toISOString();
      const uniqueIds = Array.from(new Set(itemIds));
      let changed = 0;
      for (const id of uniqueIds) {
        const item = workspace.listItems.find((i) => i.id === id);
        if (!item) continue;
        if (item.scheduledAt?.slice(0, 10) === resolvedKey) continue;
        updateListItem(id, { scheduledAt });
        changed += 1;
      }
      if (groupItemIds) {
        appendItemsToGroupEnd(uniqueIds, groupItemIds);
      }
      if (changed > 0) {
        const label = formatCompactDayHeading(resolvedKey);
        pushToast(
          changed === 1
            ? `Scheduled for ${label}`
            : `Scheduled ${changed} items for ${label}`,
          "success",
        );
      }
    },
    [workspace.listItems, updateListItem, appendItemsToGroupEnd, pushToast],
  );

  const handleChangeItemsProvider = useCallback(
    (
      itemIds: string[],
      provider: string | null,
      groupItemIds?: string[],
    ) => {
      const nextVal = provider && provider.trim() ? provider.trim() : undefined;
      const uniqueIds = Array.from(new Set(itemIds));
      let changed = 0;
      for (const id of uniqueIds) {
        const item = workspace.listItems.find((i) => i.id === id);
        if (!item) continue;
        const current = getListItemProvider(item);
        if ((nextVal ?? "") === current) continue;
        updateListItem(id, { provider: nextVal, subtitle: undefined });
        changed += 1;
      }
      if (groupItemIds) {
        appendItemsToGroupEnd(uniqueIds, groupItemIds);
      }
      if (changed > 0) {
        pushToast(
          nextVal
            ? changed === 1
              ? `Set provider to ${nextVal}`
              : `Updated provider on ${changed} items`
            : changed === 1
              ? "Cleared provider"
              : `Cleared provider on ${changed} items`,
          "success",
        );
      }
    },
    [workspace.listItems, updateListItem, appendItemsToGroupEnd, pushToast],
  );

  const handleDropItemOnItem = useCallback(
    (
      draggedInput: string | string[],
      targetItemId: string,
      position: "before" | "after",
      visibleOrderOverride?: string[],
    ) => {
      const rawIds = Array.isArray(draggedInput)
        ? draggedInput
        : [draggedInput];
      const draggedIds = Array.from(
        new Set(rawIds.filter((id) => Boolean(id) && id !== targetItemId)),
      );
      if (draggedIds.length === 0 || !targetItemId) return;
      const targetItem = scopeItemsAll.find((i) => i.id === targetItemId);
      if (!targetItem) return;
      const draggedItems = draggedIds
        .map((id) => scopeItemsAll.find((i) => i.id === id))
        .filter((i): i is ListItem => Boolean(i));
      if (draggedItems.length === 0) return;

      // Cross-list drop on Kanban Smart Tab or Sublists Board/Grouping
      const isSublistCrossMove =
        !isSmartScope &&
        ((activeLayout.viewMode === "board" && effectiveBoardBy === "sublist") ||
          (activeLayout.viewMode !== "board" &&
            activeLayout.viewMode !== "split" &&
            effectiveGroupBy === "sublist"));
      if (
        (isSmartScope && draggedItems.some((i) => i.listId !== targetItem.listId)) ||
        (isSublistCrossMove && draggedItems.some((i) => i.listId !== targetItem.listId))
      ) {
        handleMoveItemsToList(draggedIds, targetItem.listId);
        return;
      }

      const isStatusGroupingActive =
        !isSmartScope &&
        ((activeLayout.viewMode === "board" && effectiveBoardBy === "status") ||
          (activeLayout.viewMode !== "board" &&
            activeLayout.viewMode !== "split" &&
            effectiveGroupBy === "status"));
      const shouldChangeStatus =
        isStatusGroupingActive &&
        draggedItems.some((i) => i.status !== targetItem.status);

      if (!isCustomSort) {
        if (shouldChangeStatus) {
          handleChangeItemsStatus(draggedIds, targetItem.status);
        }
        return;
      }

      const visibleIds =
        visibleOrderOverride ??
        (activeLayout.viewMode === "split" &&
        splitRightItemOrderRef.current.length > 0
          ? splitRightItemOrderRef.current
          : renderedItemOrder.map((i) => i.id));
      const visibleSet = new Set(visibleIds);
      const orderedDraggedIds = visibleIds.filter((id) =>
        draggedIds.includes(id),
      );
      if (orderedDraggedIds.length === 0 || !visibleSet.has(targetItemId)) {
        if (shouldChangeStatus) {
          handleChangeItemsStatus(draggedIds, targetItem.status);
        }
        return;
      }

      const draggedSet = new Set(orderedDraggedIds);
      const remainingVisible = visibleIds.filter((id) => !draggedSet.has(id));
      const targetIndex = remainingVisible.indexOf(targetItemId);
      if (targetIndex === -1) return;

      const insertIndex = position === "before" ? targetIndex : targetIndex + 1;
      const nextVisibleIds = [
        ...remainingVisible.slice(0, insertIndex),
        ...orderedDraggedIds,
        ...remainingVisible.slice(insertIndex),
      ];

      const orderChanged = !nextVisibleIds.every(
        (id, idx) => id === visibleIds[idx],
      );
      if (!orderChanged && !shouldChangeStatus) return;

      const globalSorted = [...scopeItemsAll].sort(customListItemCompare);
      const byId = new Map(scopeItemsAll.map((i) => [i.id, i]));
      let visibleCursor = 0;
      const reorderedGlobal: ListItem[] = [];

      for (const item of globalSorted) {
        if (visibleSet.has(item.id)) {
          const nextId = nextVisibleIds[visibleCursor++];
          const nextItem = nextId ? byId.get(nextId) : undefined;
          if (nextItem) reorderedGlobal.push(nextItem);
        } else {
          reorderedGlobal.push(item);
        }
      }
      while (visibleCursor < nextVisibleIds.length) {
        const nextItem = byId.get(nextVisibleIds[visibleCursor++]);
        if (nextItem) reorderedGlobal.push(nextItem);
      }

      const sortOrderById: Record<string, number> = {};
      reorderedGlobal.forEach((item, idx) => {
        sortOrderById[item.id] = idx;
      });

      if (orderedDraggedIds.length === 1) {
        reorderListItems(
          sortOrderById,
          shouldChangeStatus
            ? { id: orderedDraggedIds[0], status: targetItem.status }
            : undefined,
        );
        if (shouldChangeStatus) {
          pushToast(
            `Moved to ${STATUS_META[targetItem.status].label}`,
            "success",
          );
        }
      } else {
        reorderListItems(sortOrderById);
        if (shouldChangeStatus) {
          handleChangeItemsStatus(orderedDraggedIds, targetItem.status);
        }
      }
    },
    [
      scopeItemsAll,
      isSmartScope,
      handleMoveItemsToList,
      effectiveGroupBy,
      effectiveBoardBy,
      activeLayout.viewMode,
      isCustomSort,
      renderedItemOrder,
      customListItemCompare,
      reorderListItems,
      handleChangeItemsStatus,
      pushToast,
    ],
  );

  const resolveTouchDrop = useCallback(
    (
      clientX: number,
      clientY: number,
      activeItemId: string,
    ): {
      itemTarget: { itemId: string; position: "before" | "after" } | null;
      statusTarget: ListItemStatus | null;
    } => {
      for (const item of renderedItemOrder) {
        if (item.id === activeItemId) continue;
        const el = itemElRefs.current.get(item.id);
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        if (
          clientX >= rect.left &&
          clientX <= rect.right &&
          clientY >= rect.top &&
          clientY <= rect.bottom
        ) {
          const singleCol = isSingleColumnForElement(el);
          const position: "before" | "after" = singleCol
            ? clientY < rect.top + rect.height / 2
              ? "before"
              : "after"
            : clientX < rect.left + rect.width / 2
              ? "before"
              : "after";
          return {
            itemTarget: { itemId: item.id, position },
            statusTarget: null,
          };
        }
      }

      if (!isSmartScope && effectiveGroupBy === "status") {
        for (const [st, el] of statusDropZoneRefs.current.entries()) {
          const rect = el.getBoundingClientRect();
          if (
            clientX >= rect.left &&
            clientX <= rect.right &&
            clientY >= rect.top &&
            clientY <= rect.bottom
          ) {
            return {
              itemTarget: null,
              statusTarget: st,
            };
          }
        }
      }

      return { itemTarget: null, statusTarget: null };
    },
    [renderedItemOrder, isSingleColumnForElement, isSmartScope, effectiveGroupBy],
  );

  const clearSearchHighlight = useCallback(() => {
    if (highlightTimerRef.current !== null) {
      window.clearTimeout(highlightTimerRef.current);
      highlightTimerRef.current = null;
    }
    setHighlightedItemId(null);
  }, []);

  useEffect(() => {
    return () => {
      if (highlightTimerRef.current !== null) {
        window.clearTimeout(highlightTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!highlightedItemId || activeTabItem || scope.kind !== "list") return;
    let rafId = 0;
    const timer = window.setTimeout(() => {
      rafId = window.requestAnimationFrame(() => {
        const escaped =
          typeof CSS !== "undefined" && typeof CSS.escape === "function"
            ? CSS.escape(highlightedItemId)
            : highlightedItemId;
        const el = document.querySelector(
          `[data-list-item-id="${escaped}"]`,
        ) as HTMLElement | null;
        if (el) {
          el.scrollIntoView({ behavior: "smooth", block: "center" });
        }
      });
    }, 60);
    return () => {
      window.clearTimeout(timer);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [highlightedItemId, activeTabItem, scope.kind, activeLayout.viewMode]);

  // Unified Single-Tab Navigation Handlers (never auto-expand sidebar tree)
  const navigateListsTab = useCallback(
    (
      destination: ListsDestination,
      options?: { newTab?: boolean; activate?: boolean },
    ) => {
      const shouldActivate = options?.activate ?? true;
      if (destination.kind === "scope" && (!options?.newTab || shouldActivate)) {
        setSplitItemId(null);
        setOverviewScope(destination.scope);
        setAddingGroupKey(null);
        setGroupDraftText("");
        setSelectedIds(new Set());
        setSelectionMode(false);
        setFocusedRowIndex(-1);
        if (destination.scope.kind === "list") {
          setLocalState((prev) => ({
            ...prev,
            statusFilter: "all",
            tagFilter: "all",
          }));
        } else {
          setLocalState((prev) => ({
            ...prev,
            tagFilter: "all",
            subTab: "items",
          }));
        }
      }

      const currTabs = tabsRef.current;
      const currActiveId = activeTabIdRef.current;

      if (options?.newTab) {
        const nextTab = createSingleTab(destination);
        setTabs((prev) => [...prev, nextTab]);
        if (shouldActivate) {
          setMobileRootPickerOpen(false);
          setActiveTabId(nextTab.id);
          if (destination.kind === "scope") {
            setSplitItemId(null);
          } else {
            setSplitItemId((prev) =>
              prev === destination.itemId ? null : prev,
            );
          }
        }
        return;
      }

      if (currTabs.length === 0) {
        const firstTab = createSingleTab(destination);
        setMobileRootPickerOpen(false);
        setTabs([firstTab]);
        setActiveTabId(firstTab.id);
        return;
      }

      const targetTabId =
        currActiveId && currTabs.some((t) => t.id === currActiveId)
          ? currActiveId
          : currTabs[0].id;

      setTabs((prev) =>
        prev.map((tab) =>
          tab.id === targetTabId
            ? pushDestinationToTab(tab, destination, isSameListsDestination)
            : tab,
        ),
      );
      setMobileRootPickerOpen(false);
      setActiveTabId(targetTabId);
      if (destination.kind === "item") {
        setSplitItemId((prev) => (prev === destination.itemId ? null : prev));
      } else {
        setSplitItemId(null);
      }
    },
    [],
  );

  const handleSelectScope = useCallback(
    (nextScope: ListsScope, options?: ListsSelectOptions) => {
      clearSearchHighlight();
      navigateListsTab(
        { kind: "scope", scope: nextScope },
        { newTab: options?.newTab, activate: options?.activate ?? true },
      );
    },
    [clearSearchHighlight, navigateListsTab],
  );

  const handleOpenItemTab = useCallback(
    (
      itemId: string,
      options?: { newTab?: boolean; activate?: boolean },
    ) => {
      if (!listItemById.has(itemId)) return;
      if (highlightedItemId === itemId) {
        clearSearchHighlight();
      }
      navigateListsTab(
        { kind: "item", itemId },
        {
          newTab: options?.newTab,
          activate: options?.newTab ? (options.activate ?? true) : true,
        },
      );
    },
    [listItemById, highlightedItemId, clearSearchHighlight, navigateListsTab],
  );

  const handleRevealItemInList = useCallback(
    (item: ListItem, options?: { newTab?: boolean }) => {
      if (!listById.has(item.listId)) {
        handleOpenItemTab(item.id, { newTab: options?.newTab, activate: true });
        return;
      }
      clearSearchHighlight();
      setSearch("");
      setLocalState((prev) => ({
        ...prev,
        statusFilter: "all",
        tagFilter: "all",
        subTab: "items",
      }));
      navigateListsTab(
        { kind: "scope", scope: { kind: "list", listId: item.listId } },
        { newTab: options?.newTab, activate: true },
      );
      setHighlightedItemId(item.id);
      highlightTimerRef.current = window.setTimeout(() => {
        highlightTimerRef.current = null;
        setHighlightedItemId(null);
      }, 5000);
    },
    [listById, handleOpenItemTab, clearSearchHighlight, navigateListsTab],
  );

  const lastConsumedItemJumpNonceRef = useRef<number | null>(null);
  useEffect(() => {
    if (!listItemJumpRequest) return;
    if (lastConsumedItemJumpNonceRef.current === listItemJumpRequest.nonce) {
      return;
    }
    lastConsumedItemJumpNonceRef.current = listItemJumpRequest.nonce;

    if (listItemJumpRequest.scope) {
      handleSelectScope(listItemJumpRequest.scope, {
        newTab: listItemJumpRequest.newTab,
        activate: true,
      });
      return;
    }

    const targetItemId = listItemJumpRequest.listItemId;
    const item = targetItemId ? listItemById.get(targetItemId) : undefined;
    if (!targetItemId || !item) {
      pushToast("Linked list item no longer exists", "neutral");
      return;
    }

    if (listItemJumpRequest.revealInList) {
      handleRevealItemInList(item, {
        newTab: listItemJumpRequest.newTab,
      });
      return;
    }

    handleOpenItemTab(targetItemId, {
      newTab: listItemJumpRequest.newTab ?? tabsRef.current.length > 0,
      activate: true,
    });
  }, [
    listItemJumpRequest,
    listItemById,
    pushToast,
    handleOpenItemTab,
    handleRevealItemInList,
    handleSelectScope,
  ]);

  const handleCloseTab = useCallback((tabId: string) => {
    const closingTab = tabsRef.current.find((t) => t.id === tabId);
    const closingDest = getActiveDestination(closingTab);
    if (closingDest?.kind === "item") {
      setSplitItemId((prev) => (prev === closingDest.itemId ? null : prev));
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
        if (!fallback) setSplitItemId(null);
      }
      return next;
    });
  }, []);

  const handleCloseOtherTabs = useCallback((keepTabId: string) => {
    setSplitItemId(null);
    setTabs((prev) => prev.filter((t) => t.id === keepTabId));
    setActiveTabId(keepTabId);
  }, []);

  const handleCloseAllTabs = useCallback(() => {
    setSplitItemId(null);
    setMobileRootPickerOpen(false);
    setTabs([]);
    setActiveTabId(null);
  }, []);

  const handleDuplicateTab = useCallback((tabId: string) => {
    setTabs((prev) => {
      const idx = prev.findIndex((t) => t.id === tabId);
      if (idx === -1) return prev;
      const src = prev[idx];
      const copy: SingleTabRecord<ListsDestination> = {
        id: generateSingleTabId(),
        history: [...src.history],
        historyIndex: src.historyIndex,
      };
      setMobileRootPickerOpen(false);
      setActiveTabId(copy.id);
      return [...prev.slice(0, idx + 1), copy, ...prev.slice(idx + 1)];
    });
  }, []);

  const handleReorderSingleTabs = useCallback(
    (draggedId: string, targetId: string, position: "before" | "after") => {
      setTabs((prev) => reorderSingleTabs(prev, draggedId, targetId, position));
    },
    [],
  );

  const handleSelectSplitItem = useCallback(
    (targetItemId: string) => {
      if (!listItemById.has(targetItemId)) return;
      if (activeTabItem?.id === targetItemId) {
        pushToast("Pick a different item for the right split pane", "neutral");
        return;
      }
      setSplitItemId(targetItemId);
    },
    [listItemById, activeTabItem?.id, pushToast],
  );

  const handleToggleSplitTab = useCallback(
    (tabId: string) => {
      const targetTab = tabsRef.current.find((t) => t.id === tabId);
      const dest = getActiveDestination(targetTab);
      if (!dest || dest.kind !== "item") {
        pushToast("Select an item tab to compare side by side", "neutral");
        return;
      }
      if (splitItemId === dest.itemId) {
        setSplitItemId(null);
        return;
      }
      if (!activeTabItem) {
        setActiveTabId(tabId);
        setSplitItemId(null);
        return;
      }
      if (dest.itemId === activeTabItem.id) {
        setSplitItemId(null);
        return;
      }
      setSplitItemId(dest.itemId);
    },
    [splitItemId, activeTabItem, pushToast],
  );

  const handlePlayYouTubeItem = useCallback(
    (itemId: string) => {
      if (!listItemById.has(itemId)) return;
      setQuickEditAutoPlay(true);
      setQuickEditItemId(itemId);
    },
    [listItemById],
  );

  const handleCreateItemTabInList = useCallback(
    (targetListId: string, rawTitle?: string) => {
      const targetList = listById.get(targetListId);
      const defaultStatus: ListItemStatus = isReferenceList(targetList)
        ? "evergreen"
        : scope.kind === "smart"
          ? scope.status
          : scope.kind === "smart_hub" &&
              scope.hub === "status" &&
              scope.selected &&
              STATUS_ORDER.includes(scope.selected as ListItemStatus)
            ? (scope.selected as ListItemStatus)
            : "inbox";
      const created = addListItem(
        targetListId,
        rawTitle?.trim() || "Untitled Item",
        defaultStatus,
      );
      if (!created) return;
      setTargetListPickerOpen(false);
      navigateListsTab(
        { kind: "item", itemId: created.id },
        { newTab: true, activate: true },
      );
    },
    [addListItem, listById, scope, navigateListsTab],
  );

  const handleCreateItemInListForSpace = useCallback(
    (targetListId: string) => {
      const targetList = listById.get(targetListId);
      if (!targetList) return;
      const defaultStatus: ListItemStatus = isReferenceList(targetList)
        ? "evergreen"
        : "inbox";
      const created = addListItem(targetListId, "Untitled Item", defaultStatus);
      if (!created) return;
      if (isDesktop && inspectorEnabled) {
        setLocalState((prev) => ({
          ...prev,
          selectedItemId: created.id,
          rightPaneMode: "inspector",
        }));
        setPrefs((p) => (p.splitOpen ? p : { ...p, splitOpen: true }));
      } else {
        navigateListsTab(
          { kind: "item", itemId: created.id },
          { activate: true },
        );
      }
    },
    [addListItem, listById, isDesktop, inspectorEnabled, navigateListsTab],
  );

  useEffect(() => {
    if (openTabHandlerRef) {
      openTabHandlerRef.current = (itemId: string) =>
        handleOpenItemTab(itemId, { newTab: true, activate: true });
    }
    return () => {
      if (openTabHandlerRef) openTabHandlerRef.current = null;
    };
  }, [openTabHandlerRef, handleOpenItemTab]);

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

  useBackHandler(headerMenuOpen, BACK_PRIORITY.POPOVER, () => {
    setHeaderMenuOpen(false);
  });
  useBackHandler(headerIconPickerOpen, BACK_PRIORITY.POPOVER, () => {
    setHeaderIconPickerOpen(false);
  });
  useBackHandler(statusDropdownOpen, BACK_PRIORITY.POPOVER, () => {
    setStatusDropdownOpen(false);
  });
  useBackHandler(tagDropdownOpen, BACK_PRIORITY.POPOVER, () => {
    setTagDropdownOpen(false);
  });
  useBackHandler(displayMenuOpen, BACK_PRIORITY.POPOVER, () => {
    setDisplayMenuOpen(false);
  });
  useBackHandler(
    Boolean(openTableColMenu || openTablePropsMenuKey),
    BACK_PRIORITY.POPOVER,
    () => {
      setOpenTableColMenu(null);
      setOpenTablePropsMenuKey(null);
    },
  );
  useBackHandler(Boolean(statusPickerItemId), BACK_PRIORITY.POPOVER, () => {
    setStatusPickerItemId(null);
  });
  useBackHandler(bulkTagOpen, BACK_PRIORITY.POPOVER, () => {
    setBulkTagOpen(false);
  });

  useEffect(() => {
    if (!openTableColMenu && !openTablePropsMenuKey) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target?.closest("[data-lists-table-menu]")) {
        setOpenTableColMenu(null);
        setOpenTablePropsMenuKey(null);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [openTableColMenu, openTablePropsMenuKey]);

  useEffect(() => {
    setOpenTableColMenu(null);
    setOpenTablePropsMenuKey(null);
  }, [scopeKey, activeLayout.viewMode]);

  useBackHandler(Boolean(deleteTargetList), BACK_PRIORITY.CONFIRM, () => {
    setDeleteTargetList(null);
  });
  useBackHandler(Boolean(pendingBulkDeleteIds), BACK_PRIORITY.CONFIRM, () => {
    setPendingBulkDeleteIds(null);
  });

  useBackHandler(Boolean(listModal), BACK_PRIORITY.MODAL, () => {
    setListModal(null);
  });
  useBackHandler(Boolean(spaceModal), BACK_PRIORITY.MODAL, () => {
    setSpaceModal(null);
  });
  useBackHandler(Boolean(attachModalKind), BACK_PRIORITY.MODAL, () => {
    setAttachModalKind(null);
  });
  useBackHandler(quickSwitcherOpen, BACK_PRIORITY.MODAL, () => {
    setQuickSwitcherOpen(false);
  });
  useBackHandler(globalDisplayOpen, BACK_PRIORITY.MODAL, () => {
    setGlobalDisplayOpen(false);
  });
  useBackHandler(targetListPickerOpen, BACK_PRIORITY.MODAL, () => {
    setTargetListPickerOpen(false);
  });
  useBackHandler(Boolean(moveTargetItem), BACK_PRIORITY.MODAL, () => {
    setMoveTargetItem(null);
  });
  useBackHandler(Boolean(mobileActionItem), BACK_PRIORITY.SHEET, () => {
    setMobileActionItem(null);
  });

  useBackHandler(mobileFilterOpen, BACK_PRIORITY.SHEET, () => {
    setMobileFilterOpen(false);
  });

  useBackHandler(selectionMode, BACK_PRIORITY.SUBSCREEN, () => {
    setSelectionMode(false);
    setSelectedIds(new Set());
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

  useBackHandler(Boolean(quickEditItemId), BACK_PRIORITY.MODAL, () => {
    setQuickEditItemId(null);
    setQuickEditAutoPlay(false);
  });

  // Item click handler: Centered Quick-Edit Modal by default across all views; Right Inspector when opted in on desktop
  const handleOpenItem = useCallback(
    (item: ListItem) => {
      if (draggingItemId) return;
      if (highlightedItemId === item.id) {
        clearSearchHighlight();
      }
      if (selectionMode || selectedIds.size > 0) {
        setSelectedIds((prev) => {
          const next = new Set(prev);
          if (next.has(item.id)) next.delete(item.id);
          else next.add(item.id);
          return next;
        });
        return;
      }

      if (inspectorModeActive) {
        setLocalState((prev) => ({
          ...prev,
          selectedItemId: item.id,
          rightPaneMode: "inspector",
        }));
        setPrefs((p) => (p.splitOpen ? p : { ...p, splitOpen: true }));
      } else {
        setQuickEditAutoPlay(Boolean(item.url && parseYouTubeCourseUrl(item.url)));
        setQuickEditItemId(item.id);
      }
    },
    [
      draggingItemId,
      highlightedItemId,
      clearSearchHighlight,
      selectionMode,
      selectedIds.size,
      inspectorModeActive,
    ],
  );

  const quickEditItem = useMemo(
    () => (quickEditItemId ? listItemById.get(quickEditItemId) ?? null : null),
    [quickEditItemId, listItemById],
  );

  const handleDuplicateQuickEditItem = useCallback(
    (source: ListItem) => {
      const created = addListItem(
        source.listId,
        `${source.title || "Untitled Item"} (Copy)`,
        source.status,
      );
      if (!created) return;
      updateListItem(created.id, {
        provider: source.provider,
        resourceType: source.resourceType,
        topics: source.topics,
        tags: source.tags,
        content: source.content,
        url: source.url,
        coverUrl: source.coverUrl,
        scheduledAt: source.scheduledAt,
        favorite: source.favorite,
        priority: source.priority,
        rating: source.rating,
      });
      setQuickEditItemId(created.id);
      pushToast("Item duplicated", "success");
    },
    [addListItem, updateListItem, pushToast],
  );

  const toggleItemSelection = useCallback((itemId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(itemId)) next.delete(itemId);
      else next.add(itemId);
      return next;
    });
  }, []);

  useEffect(() => {
    if (selectItemHandlerRef) {
      selectItemHandlerRef.current = (itemId: string) => {
        setSelectionMode(true);
        setSelectedIds((prev) => {
          const next = new Set(prev);
          if (next.has(itemId)) next.delete(itemId);
          else next.add(itemId);
          return next;
        });
      };
    }
    if (isSelectedItemRef) {
      isSelectedItemRef.current = (itemId: string) => selectedIds.has(itemId);
    }
    return () => {
      if (selectItemHandlerRef) selectItemHandlerRef.current = null;
      if (isSelectedItemRef) isSelectedItemRef.current = null;
    };
  }, [selectItemHandlerRef, isSelectedItemRef, selectedIds]);

  // Bulk Actions
  const handleBulkStatus = (nextStatus: ListItemStatus) => {
    if (selectedIds.size === 0) return;
    selectedIds.forEach((id) => updateListItem(id, { status: nextStatus }));
    pushToast(
      `Updated ${selectedIds.size} ${selectedIds.size === 1 ? "item" : "items"} to ${STATUS_META[nextStatus].label}`,
      "success",
    );
    setSelectedIds(new Set());
    setSelectionMode(false);
  };

  const handleBulkMoveList = (targetListId: string) => {
    if (selectedIds.size === 0 || !targetListId) return;
    const target = listById.get(targetListId);
    selectedIds.forEach((id) => updateListItem(id, { listId: targetListId }));
    pushToast(
      `Moved ${selectedIds.size} ${selectedIds.size === 1 ? "item" : "items"}${target ? ` to "${target.title}"` : ""}`,
      "success",
    );
    setSelectedIds(new Set());
    setSelectionMode(false);
  };

  const handleBulkAddTag = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = bulkTagInput.trim().replace(/^#/, "").toLowerCase();
    if (!clean || selectedIds.size === 0) return;
    selectedIds.forEach((id) => {
      const item = workspace.listItems.find((i) => i.id === id);
      if (!item) return;
      const existing = item.tags || [];
      if (!existing.includes(clean)) {
        updateListItem(id, { tags: [...existing, clean] });
      }
    });
    pushToast(`Added #${clean} to ${selectedIds.size} items`, "success");
    setBulkTagInput("");
    setBulkTagOpen(false);
  };

  const commitBulkDelete = (
    ids: string[],
    linkedNotesBehavior: "keep" | "delete",
  ) => {
    const count = ids.length;
    removeListItemBookLinks(ids);
    removeCoursePlaybackProgress(ids);
    deleteListItems(ids, linkedNotesBehavior);
    pushToast(
      linkedNotesBehavior === "delete"
        ? `Deleted ${count} ${count === 1 ? "item" : "items"} & linked notes`
        : `Deleted ${count} ${count === 1 ? "item" : "items"}`,
    );
    setSelectedIds(new Set());
    setSelectionMode(false);
    setPendingBulkDeleteIds(null);
  };

  const handleBulkDelete = () => {
    if (selectedIds.size === 0) return;
    const ids = Array.from(selectedIds);
    const counts = countLinkedNotesForListItems(workspace.entries, ids);
    if (counts.totalAffectedNotes > 0) {
      setPendingBulkDeleteIds(ids);
      return;
    }
    commitBulkDelete(ids, "keep");
  };

  const handleSaveListModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!listModal || !listModal.title.trim()) return;
    const targetParentId = listModal.parentId ?? null;
    const normalizedType = normalizeListCollectionType(listModal.listType);
    const chosenColor =
      normalizeHexColor(listModal.color) || DEFAULT_LIST_COLOR;
    if (listModal.mode === "create") {
      const created = addList(
        listModal.title.trim(),
        listModal.icon,
        chosenColor,
        normalizedType,
        targetParentId,
      );
      setLocalState((prev) => ({
        ...prev,
        statusFilter: "all",
        tagFilter: "all",
      }));
      handleSelectScope({ kind: "list", listId: created.id });
    } else if (listModal.list) {
      updateList(listModal.list.id, {
        title: listModal.title.trim(),
        icon: listModal.icon,
        color: chosenColor,
        listType: normalizedType,
      });
    }
    setListModal(null);
  };

  const openCreateListModal = useCallback(
    () =>
      setListModal({
        mode: "create",
        title: "",
        icon: "ListChecks",
        color: DEFAULT_LIST_COLOR,
        listType: "checklist",
        parentId: null,
      }),
    [],
  );

  const openCreateSublistModal = useCallback(
    (parentList: ListCollection) =>
      setListModal({
        mode: "create",
        title: "",
        icon: parentList.icon || "FolderKanban",
        color: parentList.color || DEFAULT_LIST_COLOR,
        listType: normalizeListCollectionType(parentList.listType),
        parentId: parentList.id,
      }),
    [],
  );

  const handleCreateDirectItem = useCallback(() => {
    const targetListId = currentList
      ? currentList.id
      : isSpaceScope && currentSpace
        ? currentSpace.listIds.find((id) => listById.has(id)) ||
          activeLists[0]?.id ||
          ""
        : smartAddTargetListId && listById.has(smartAddTargetListId)
          ? smartAddTargetListId
          : activeLists[0]?.id || "";

    if (!targetListId) {
      openCreateListModal();
      return;
    }

    const targetList = listById.get(targetListId);
    const initialStatus: ListItemStatus = isReferenceList(targetList)
      ? "evergreen"
      : isSmartScope && scope.kind === "smart"
        ? scope.status
        : isSmartHubScope &&
            scope.kind === "smart_hub" &&
            scope.hub === "status" &&
            scope.selected &&
            STATUS_ORDER.includes(scope.selected as ListItemStatus)
          ? (scope.selected as ListItemStatus)
          : localState.statusFilter !== "all"
            ? localState.statusFilter
            : "inbox";

    const activeComposerMode = isDesktop
      ? itemComposerPrefs.desktopMode
      : itemComposerPrefs.mobileMode;

    if (activeComposerMode !== "instant") {
      setItemComposerRequest({
        listId: targetListId,
        status: initialStatus,
      });
      return;
    }

    const created = addListItem(targetListId, "Untitled Item", initialStatus);
    if (!created) return;

    if (isDesktop && inspectorEnabled) {
      setLocalState((prev) => ({
        ...prev,
        subTab: "items",
        selectedItemId: created.id,
        rightPaneMode: "inspector",
      }));
      setPrefs((p) => (p.splitOpen ? p : { ...p, splitOpen: true }));
    } else {
      handleOpenItemTab(created.id, { activate: true });
    }
  }, [
    currentList,
    isSpaceScope,
    currentSpace,
    listById,
    activeLists,
    smartAddTargetListId,
    isSmartScope,
    scope,
    localState.statusFilter,
    itemComposerPrefs.desktopMode,
    itemComposerPrefs.mobileMode,
    addListItem,
    isDesktop,
    inspectorEnabled,
    handleOpenItemTab,
  ]);

  const handleSubmitComposerItem = useCallback(
    (payload: ListItemComposerSubmitPayload) => {
      const created = addListItem(
        payload.listId,
        payload.title,
        payload.status,
      );
      if (!created) return;
      const patch: Partial<ListItem> = {};
      if (payload.url) patch.url = payload.url;
      if (payload.provider) patch.provider = payload.provider;
      if (payload.coverUrl) patch.coverUrl = payload.coverUrl;
      if (payload.faviconUrl) patch.faviconUrl = payload.faviconUrl;
      if (payload.tags.length > 0) patch.tags = payload.tags;
      if (payload.topics.length > 0) patch.topics = payload.topics;
      if (payload.dueDate) {
        patch.scheduledAt = new Date(
          `${payload.dueDate}T12:00:00`,
        ).toISOString();
      }
      if (payload.content) {
        patch.content = payload.content;
        patch.contentPreview = payload.content.slice(0, 220);
      }
      if (Object.keys(patch).length > 0) {
        updateListItem(created.id, patch);
      }
      if (payload.linkedBook) {
        setListItemBookLink(created.id, buildBookNoteLink(payload.linkedBook));
      }
      if (payload.keepOpen) {
        pushToast(`Added “${payload.title}”`, "success");
        return;
      }
      if (isDesktop && inspectorEnabled) {
        setLocalState((prev) => ({
          ...prev,
          subTab: "items",
          selectedItemId: created.id,
          rightPaneMode: "inspector",
        }));
      }
    },
    [addListItem, updateListItem, pushToast, isDesktop, inspectorEnabled],
  );

  const handleExpandAllLists = useCallback(() => {
    const nextExpanded: Record<string, boolean> = {};
    for (const l of activeLists) {
      if ((listTreeIndex.childrenMap.get(l.id) || []).length > 0) {
        nextExpanded[l.id] = true;
      }
    }
    setLocalState((prev) => ({ ...prev, expandedListIds: nextExpanded }));
  }, [activeLists, listTreeIndex.childrenMap]);

  const handleCollapseAllLists = useCallback(() => {
    setLocalState((prev) => ({ ...prev, expandedListIds: {} }));
  }, []);

  const handleSaveSpaceModal = useCallback(
    (draft: ListSpaceDraftSubmit) => {
      if (spaceModal?.mode === "edit" && spaceModal.space) {
        updateListSpace(spaceModal.space.id, draft);
        pushToast(`Updated space "${draft.name}"`, "success");
      } else {
        const created = addListSpace(draft);
        handleSelectScope({ kind: "space", spaceId: created.id });
        pushToast(`Created space "${created.name}"`, "success");
      }
      setSpaceModal(null);
    },
    [spaceModal, updateListSpace, addListSpace, handleSelectScope, pushToast],
  );

  const handleDeleteSpace = useCallback(
    (space: ListSpace) => {
      deleteListSpace(space.id);
      pushToast(`Deleted space "${space.name}"`, "neutral");
      if (overviewScope.kind === "space" && overviewScope.spaceId === space.id) {
        setOverviewScope(
          activeLists[0]
            ? { kind: "list", listId: activeLists[0].id }
            : { kind: "smart", status: "inbox" },
        );
      }
    },
    [deleteListSpace, pushToast, overviewScope, activeLists],
  );

  const handleAddItemToSpace = useCallback(
    (
      spaceId: string,
      payload: { listId?: string; itemIds?: string[] },
    ) => {
      addItemToListSpace(spaceId, payload);
      const sp = spaceById.get(spaceId);
      pushToast(
        `Added to space${sp ? ` "${sp.name}"` : ""}`,
        "success",
      );
    },
    [addItemToListSpace, spaceById, pushToast],
  );

  const handleUnpinItemFromSpace = useCallback(
    (spaceId: string, itemId: string) => {
      const sp = spaceById.get(spaceId);
      if (!sp) return;
      updateListSpace(spaceId, {
        pinnedItemIds: sp.pinnedItemIds.filter((id) => id !== itemId),
      });
    },
    [spaceById, updateListSpace],
  );

  const handleSelectContextTab = (tab: ListsSubTab) => {
    setLocalState((prev) => ({ ...prev, subTab: tab }));
  };

  const getKanbanCanonicalKey = useCallback((col: KanbanColumnDef): string => {
    if (col.status) return col.status;
    if (col.id.startsWith("sublist:")) return col.id;
    if (col.tag) return `#${col.tag}`;
    if (col.id === "tag:__untagged__") return "Untagged";
    return col.id;
  }, []);

  const kanbanOrderKind = useMemo<ListsGroupOrderKind | null>(() => {
    if (isSmartScope) return null;
    if (
      effectiveBoardBy === "sublist" &&
      effectiveBaseList &&
      effectiveHasSublists
    ) {
      return "sublist";
    }
    if (isResourcesScope) return "tag";
    return "status";
  }, [isSmartScope, effectiveBoardBy, effectiveBaseList, effectiveHasSublists, isResourcesScope]);

  // Kanban columns & callbacks
  const allKanbanColumns = useMemo<KanbanColumnDef[]>(() => {
    let raw: KanbanColumnDef[];
    if (isSmartScope) {
      raw = buildKanbanColumnsForSmartTab(
        filteredItems,
        flattenedLists.map((n) => n.list),
      );
    } else if (
      effectiveBoardBy === "sublist" &&
      effectiveBaseList &&
      effectiveHasSublists
    ) {
      raw = buildKanbanColumnsForSublists(
        filteredItems,
        effectiveBaseList,
        effectiveBaseDirectSublists,
        (itemListId, baseId) =>
          getDirectChildBranchId(itemListId, baseId, listTreeIndex.byId),
      );
    } else if (isResourcesScope) {
      raw = buildKanbanColumnsForTags(
        filteredItems,
        currentList?.color || "#10b981",
      );
    } else {
      raw = buildKanbanColumnsForList(filteredItems, STATUS_META, STATUS_ORDER);
    }
    if (!kanbanOrderKind) return raw;
    return applyCustomGroupOrder(
      raw.map((col) => ({ ...col, key: getKanbanCanonicalKey(col), colId: col.id })),
      getSavedGroupOrder(scopeGroupPrefs, kanbanOrderKind),
    ).map(({ colId, key: _k, ...rest }) => ({ ...rest, id: colId }));
  }, [
    isSmartScope,
    filteredItems,
    flattenedLists,
    effectiveBoardBy,
    effectiveBaseList,
    effectiveHasSublists,
    effectiveBaseDirectSublists,
    listTreeIndex.byId,
    isResourcesScope,
    currentList?.color,
    kanbanOrderKind,
    scopeGroupPrefs,
    getKanbanCanonicalKey,
  ]);

  const kanbanColumns = useMemo<KanbanColumnDef[]>(() => {
    if (!kanbanOrderKind) return allKanbanColumns;
    const hiddenSet = getHiddenGroupSet(scopeGroupPrefs, kanbanOrderKind);
    return allKanbanColumns.filter(
      (col) => !hiddenSet.has(getKanbanCanonicalKey(col)),
    );
  }, [allKanbanColumns, kanbanOrderKind, scopeGroupPrefs, getKanbanCanonicalKey]);

  const activeOrganizeKind = useMemo<ListsGroupOrderKind | null>(() => {
    if (activeLayout.viewMode === "board") {
      return kanbanOrderKind;
    }
    if (isGroupOrderKind(effectiveGroupBy)) {
      return effectiveGroupBy;
    }
    return null;
  }, [activeLayout.viewMode, kanbanOrderKind, effectiveGroupBy]);

  const handleReorderGroups = useCallback(
    (kind: ListsGroupOrderKind, orderedKeys: string[]) => {
      updateListGroupPrefs(scopeKey, (prev) =>
        setGroupOrder(prev, kind, orderedKeys),
      );
      if (kind === "sublist") {
        const orderedSublistIds = orderedKeys
          .filter(
            (k) => k.startsWith("sublist:") && !k.startsWith("sublist:__direct__:"),
          )
          .map((k) => k.slice("sublist:".length))
          .filter(Boolean);
        if (orderedSublistIds.length >= 2) {
          reorderSublistSiblings(orderedSublistIds);
        }
      }
    },
    [scopeKey, updateListGroupPrefs, reorderSublistSiblings],
  );

  const handleToggleGroupHidden = useCallback(
    (kind: ListsGroupOrderKind, key: string) => {
      updateListGroupPrefs(scopeKey, (prev) =>
        toggleGroupHiddenKey(prev, kind, key),
      );
    },
    [scopeKey, updateListGroupPrefs],
  );

  const handleToggleGroupCollapsed = useCallback(
    (kind: ListsGroupOrderKind, key: string) => {
      const nextCollapsed = !getCollapsedGroupSet(scopeGroupPrefs, kind).has(key);
      updateListGroupPrefs(scopeKey, (prev) =>
        toggleGroupCollapsedKey(prev, kind, key),
      );
      if (kind === "status" && key === "dropped") {
        setLocalState((prev) => ({ ...prev, droppedCollapsed: nextCollapsed }));
      }
      setLocalState((prev) => {
        const fullKey = `${scopeKey}:${key}`;
        const nextMap = { ...prev.collapsedGroups };
        if (nextCollapsed) nextMap[fullKey] = true;
        else delete nextMap[fullKey];
        return { ...prev, collapsedGroups: nextMap };
      });
    },
    [scopeKey, scopeGroupPrefs, updateListGroupPrefs],
  );

  const handleResetGroupOrder = useCallback(
    (kind: ListsGroupOrderKind) => {
      updateListGroupPrefs(scopeKey, (prev) => resetGroupOrder(prev, kind));
    },
    [scopeKey, updateListGroupPrefs],
  );

  const handleShowAllGroups = useCallback(
    (kind: ListsGroupOrderKind) => {
      updateListGroupPrefs(scopeKey, (prev) => showAllGroupKeys(prev, kind));
    },
    [scopeKey, updateListGroupPrefs],
  );

  const handleReorderKanbanColumns = useCallback(
    (orderedColIds: string[]) => {
      if (!kanbanOrderKind) return;
      const colById = new Map(allKanbanColumns.map((c) => [c.id, c]));
      const visibleKeys = orderedColIds
        .map((id) => colById.get(id))
        .filter((c): c is KanbanColumnDef => Boolean(c))
        .map(getKanbanCanonicalKey);
      const visibleSet = new Set(visibleKeys);
      const remainingKeys = allKanbanColumns
        .map(getKanbanCanonicalKey)
        .filter((k) => !visibleSet.has(k));
      handleReorderGroups(kanbanOrderKind, [...visibleKeys, ...remainingKeys]);
    },
    [kanbanOrderKind, allKanbanColumns, getKanbanCanonicalKey, handleReorderGroups],
  );

  const organizeEntries = useMemo<OrganizeGroupEntry[]>(() => {
    if (!activeOrganizeKind) return [];
    const hiddenSet = getHiddenGroupSet(scopeGroupPrefs, activeOrganizeKind);
    const collapsedSet = getCollapsedGroupSet(scopeGroupPrefs, activeOrganizeKind);
    if (activeLayout.viewMode === "board") {
      return allKanbanColumns.map((col) => {
        const key = getKanbanCanonicalKey(col);
        return {
          key,
          label: col.label,
          color: col.color,
          count: col.items.length,
          listId: col.listId,
          isDirect: col.id.startsWith("sublist:__direct__:"),
          hidden: hiddenSet.has(key),
          collapsed:
            activeOrganizeKind === "status" && key === "dropped"
              ? localState.droppedCollapsed || collapsedSet.has(key)
              : collapsedSet.has(key),
        };
      });
    }
    return allPrimaryGroups
      .filter((g) => Boolean(g.label))
      .map((g) => ({
        key: g.key,
        label: g.label,
        color:
          g.color ||
          (activeOrganizeKind === "status" && STATUS_META[g.key as ListItemStatus]
            ? STATUS_META[g.key as ListItemStatus].color
            : undefined),
        count: g.items.length,
        listId: g.listId,
        isDirect: g.isDirect,
        hidden: hiddenSet.has(g.key),
        collapsed:
          localState.collapsedGroups[`${scopeKey}:${g.key}`] ??
          collapsedSet.has(g.key),
      }));
  }, [
    activeOrganizeKind,
    activeLayout.viewMode,
    allKanbanColumns,
    allPrimaryGroups,
    scopeGroupPrefs,
    getKanbanCanonicalKey,
    localState.droppedCollapsed,
    localState.collapsedGroups,
    scopeKey,
  ]);

  const handleResetLayout = useCallback(() => {
    updateActiveLayout({
      viewMode: prefs.viewMode,
      cardStyle: normalizeListsCardStyle(prefs.cardStyle),
      gridColumns: normalizeListsGridColumns(prefs.gridColumns),
      colorCardsByStatus: Boolean(prefs.colorCardsByStatus),
    });
    setPrefs((prev) => ({ ...prev, truncateTitles: true }));
  }, [updateActiveLayout, prefs.viewMode, prefs.cardStyle, prefs.gridColumns, prefs.colorCardsByStatus]);

  const handleResetOrganize = useCallback(() => {
    updateActiveLayout({
      groupBy: isSmartScope
        ? "none"
        : hasSublists && includeNested
          ? "sublist"
          : isResourcesScope
            ? "none"
            : "status",
      thenBy: "none",
      sortBy: "custom",
    });
    if (activeOrganizeKind) {
      updateListGroupPrefs(scopeKey, (prev) =>
        showAllGroupKeys(resetGroupOrder(prev, activeOrganizeKind), activeOrganizeKind),
      );
    }
  }, [
    updateActiveLayout,
    isSmartScope,
    hasSublists,
    includeNested,
    isResourcesScope,
    activeOrganizeKind,
    updateListGroupPrefs,
    scopeKey,
  ]);

  const handleResetDisplayAll = useCallback(() => {
    handleResetLayout();
    handleResetOrganize();
    setLocalState((prev) => ({
      ...prev,
      statusFilter: "all",
      tagFilter: "all",
    }));
    resetItemVisibility();
  }, [handleResetLayout, handleResetOrganize, resetItemVisibility]);

  const clearGroupHeaderDrag = useCallback(() => {
    if (preGroupDragCollapsedRef.current) {
      const restored = preGroupDragCollapsedRef.current;
      preGroupDragCollapsedRef.current = null;
      setLocalState((prev) => ({ ...prev, collapsedGroups: restored }));
    }
    activeDragGroupKeyRef.current = null;
    setDraggingGroupKey(null);
    setGroupDropTarget(null);
  }, []);

  const handleGroupHeaderDragStart = useCallback(
    (e: React.DragEvent<HTMLElement>, groupKeyValue: string) => {
      if (!isGroupOrderKind(effectiveGroupBy) || groupedTree.length < 2) return;
      e.stopPropagation();
      activeDragGroupKeyRef.current = groupKeyValue;
      setDraggingGroupKey(groupKeyValue);
      setGroupDropTarget(null);
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("application/x-kanso-list-group-key", groupKeyValue);
      // Snapshot current collapsed state & temporarily collapse all groups for easy reordering
      preGroupDragCollapsedRef.current = { ...localState.collapsedGroups };
      window.setTimeout(() => {
        if (activeDragGroupKeyRef.current !== groupKeyValue) return;
        setLocalState((prev) => {
          const allCollapsed: Record<string, boolean> = { ...prev.collapsedGroups };
          for (const g of groupedTree) {
            if (g.label) {
              allCollapsed[`${scopeKey}:${g.key}`] = true;
            }
          }
          return { ...prev, collapsedGroups: allCollapsed };
        });
      }, 0);
    },
    [effectiveGroupBy, groupedTree, localState.collapsedGroups, scopeKey],
  );

  const handleGroupContainerDragOver = useCallback(
    (e: React.DragEvent<HTMLElement>) => {
      const isGroupDrag =
        Boolean(activeDragGroupKeyRef.current) ||
        e.dataTransfer.types.includes("application/x-kanso-list-group-key");
      const isItemDrag = hasDraggedListItem(e);
      if (!isGroupDrag && !isItemDrag) {
        return;
      }
      const container = groupScrollContainerRef.current;
      if (!container) return;
      const rect = container.getBoundingClientRect();
      const edge = 64;
      if (e.clientY < rect.top + edge) {
        container.scrollTop -= 14;
      } else if (e.clientY > rect.bottom - edge) {
        container.scrollTop += 14;
      }
    },
    [hasDraggedListItem],
  );

  const handleGroupSectionDragOver = useCallback(
    (e: React.DragEvent<HTMLElement>, targetGroupKey: string) => {
      if (!isGroupOrderKind(effectiveGroupBy)) return;
      const isGroupDrag =
        Boolean(activeDragGroupKeyRef.current) ||
        e.dataTransfer.types.includes("application/x-kanso-list-group-key");
      if (!isGroupDrag) return;
      const draggedKey = activeDragGroupKeyRef.current || draggingGroupKey;
      if (!draggedKey || draggedKey === targetGroupKey) return;
      e.preventDefault();
      e.stopPropagation();
      e.dataTransfer.dropEffect = "move";
      const rect = e.currentTarget.getBoundingClientRect();
      const position: "before" | "after" =
        e.clientY < rect.top + rect.height / 2 ? "before" : "after";
      setGroupDropTarget((prev) =>
        prev?.key === targetGroupKey && prev.position === position
          ? prev
          : { key: targetGroupKey, position },
      );
    },
    [effectiveGroupBy, draggingGroupKey],
  );

  const handleGroupSectionDrop = useCallback(
    (e: React.DragEvent<HTMLElement>, targetGroupKey: string) => {
      if (!isGroupOrderKind(effectiveGroupBy)) return;
      const isGroupDrag =
        Boolean(activeDragGroupKeyRef.current) ||
        e.dataTransfer.types.includes("application/x-kanso-list-group-key");
      if (!isGroupDrag) return;
      const draggedKey =
        e.dataTransfer.getData("application/x-kanso-list-group-key") ||
        activeDragGroupKeyRef.current;
      const rect = e.currentTarget.getBoundingClientRect();
      const position: "before" | "after" =
        e.clientY < rect.top + rect.height / 2 ? "before" : "after";
      clearGroupHeaderDrag();
      if (!draggedKey || draggedKey === targetGroupKey) return;
      e.preventDefault();
      e.stopPropagation();
      const visibleKeys = groupedTree.map((g) => g.key);
      const nextVisibleKeys = moveKeyInArray(
        visibleKeys,
        draggedKey,
        targetGroupKey,
        position,
      );
      const visibleSet = new Set(nextVisibleKeys);
      const hiddenKeys = allPrimaryGroups
        .map((g) => g.key)
        .filter((k) => !visibleSet.has(k));
      handleReorderGroups(effectiveGroupBy, [...nextVisibleKeys, ...hiddenKeys]);
    },
    [
      effectiveGroupBy,
      groupedTree,
      allPrimaryGroups,
      clearGroupHeaderDrag,
      handleReorderGroups,
    ],
  );

  const handleDropItemsOnKanbanColumn = useCallback(
    (itemIds: string[], col: KanbanColumnDef) => {
      const groupItemIds = col.items.map((i) => i.id);
      if (col.status) {
        handleChangeItemsStatus(itemIds, col.status, groupItemIds);
      } else if (col.listId) {
        handleMoveItemsToList(itemIds, col.listId, groupItemIds);
      } else if (col.tag !== undefined) {
        handleChangeItemsTag(itemIds, col.tag || null, groupItemIds);
      }
    },
    [handleChangeItemsStatus, handleMoveItemsToList, handleChangeItemsTag],
  );

  const handleDropOnKanbanColumn = useCallback(
    (itemId: string, col: KanbanColumnDef) => {
      handleDropItemsOnKanbanColumn([itemId], col);
    },
    [handleDropItemsOnKanbanColumn],
  );

  const handleInlineAddInKanbanColumn = useCallback(
    (col: KanbanColumnDef, rawText: string) => {
      if (isSmartScope) {
        const targetListId =
          col.listId || smartAddTargetListId || activeLists[0]?.id;
        if (!targetListId) return;
        const targetStatus: ListItemStatus =
          scope.kind === "smart"
            ? scope.status
            : scope.kind === "smart_hub" &&
                scope.hub === "status" &&
                scope.selected &&
                STATUS_ORDER.includes(scope.selected as ListItemStatus)
              ? (scope.selected as ListItemStatus)
              : "inbox";
        handleQuickAddListItem(targetListId, rawText, targetStatus);
      } else {
        const targetListId = col.listId || (scope.kind === "list" ? scope.listId : "");
        const targetList = listById.get(targetListId);
        const targetStatus: ListItemStatus = isReferenceList(targetList)
          ? "evergreen"
          : col.status ||
            (localState.statusFilter === "all"
              ? "inbox"
              : localState.statusFilter);
        const formattedRaw =
          col.tag && !rawText.toLowerCase().includes(`#${col.tag.toLowerCase()}`)
            ? `${rawText.trim()} #${col.tag}`
            : rawText;
        handleQuickAddListItem(targetListId, formattedRaw, targetStatus);
      }
    },
    [
      scope,
      smartAddTargetListId,
      activeLists,
      listById,
      handleQuickAddListItem,
      localState.statusFilter,
    ],
  );

  const selectedInspectorItem = useMemo(
    () =>
      localState.selectedItemId
        ? workspace.listItems.find((i) => i.id === localState.selectedItemId) ||
          null
        : null,
    [localState.selectedItemId, workspace.listItems],
  );

  const handleToggleInspectorEnabled = useCallback(() => {
    const nextInspectorMode = itemOpenMode !== "inspector";
    setPrefs((p) => ({
      ...p,
      itemOpenMode: nextInspectorMode ? "inspector" : "modal",
      inspectorEnabled: nextInspectorMode,
      splitOpen: nextInspectorMode ? true : p.splitOpen,
    }));
    if (nextInspectorMode) {
      setQuickEditItemId(null);
    }
    pushToast(
      nextInspectorMode
        ? "Right Inspector enabled — click items to inspect on the right"
        : "Quick-Edit Modal enabled — click items to edit in a centered modal",
      "neutral",
    );
  }, [itemOpenMode, pushToast]);

  const renderInspectorHeaderControl = () => {
    const isActive =
      inspectorModeActive &&
      (isItemsSplitView ? splitModeInspectorOpen : prefs.splitOpen);
    return (
      <button
        type="button"
        onClick={() => {
          handleToggleInspectorEnabled();
          if (isItemsSplitView && itemOpenMode !== "inspector") {
            setSplitModeInspectorOpen(true);
          }
        }}
        className="hidden lg:inline-flex h-8 px-2.5 rounded-lg border text-xs font-medium items-center gap-1.5 transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer whitespace-nowrap shrink-0"
        style={{
          backgroundColor: isActive
            ? "var(--accent-soft)"
            : "var(--bg-surface)",
          borderColor: isActive ? "var(--accent)" : "var(--border-subtle)",
          color: isActive ? "var(--accent)" : "var(--text-secondary)",
        }}
        title={
          isActive
            ? "Switch back to Quick-Edit Modal (default)"
            : "Use optional Right Inspector pane instead of Quick-Edit Modal"
        }
        aria-label="Toggle Right Inspector"
        aria-pressed={isActive}
      >
        <PanelRight className="w-3.5 h-3.5 shrink-0" />
        <span>Inspector</span>
      </button>
    );
  };

  const listsFilterHasChanges =
    (Boolean(currentList) && localState.subTab !== "items") ||
    (Boolean(currentList) &&
      !isResourcesScope &&
      localState.statusFilter !== "all") ||
    localState.tagFilter !== "all" ||
    (Boolean(currentList && effectiveHasSublists) && !includeNested);

  const listsDisplayHasChanges =
    Boolean(activeLayout.colorCardsByStatus) ||
    activeLayout.gridColumns !== undefined ||
    activeLayout.sortBy !== prefs.sortBy ||
    effectiveGroupBy !==
      (isSmartScope
        ? "none"
        : effectiveHasSublists
          ? "sublist"
          : isResourcesScope
            ? "none"
            : prefs.groupBy) ||
    effectiveThenBy !== "none" ||
    Object.entries(activeItemVisibility).some(([k, v]) =>
      k === "hideGridFooter" ? v === true : v === false,
    );

  const activeMobileFilterCount = useMemo(() => {
    let count = 0;
    if (!isSmartScope && !isResourcesScope && localState.statusFilter !== "all") {
      count++;
    }
    if (localState.tagFilter !== "all") count++;
    const defaultGb: ListsGroupBy = isSmartScope
      ? "none"
      : hasSublists
        ? "sublist"
        : isResourcesScope
          ? "none"
          : "status";
    if (effectiveGroupBy !== defaultGb) count++;
    if (activeLayout.sortBy !== "custom") count++;
    return count;
  }, [
    isSmartScope,
    isResourcesScope,
    hasSublists,
    localState.statusFilter,
    localState.tagFilter,
    effectiveGroupBy,
    activeLayout.sortBy,
  ]);

  const todayKey = getTodayKey();

  const renderStatusButton = (item: ListItem) => {
    const meta = STATUS_META[item.status] || STATUS_META.inbox;
    const StatusIcon = meta.icon;
    const pickerOpen = statusPickerItemId === item.id;

    return (
      <div className="relative shrink-0">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setStatusPickerItemId(pickerOpen ? null : item.id);
          }}
          className="h-6 w-6 flex items-center justify-center rounded-md transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
          style={{ color: meta.color }}
          title={`Status: ${meta.label} (click to change)`}
          aria-label={`Change status (${meta.label})`}
        >
          <StatusIcon className="w-4 h-4" />
        </button>

        {pickerOpen && (
          <>
            <div
              className="fixed inset-0 z-40"
              onClick={(e) => {
                e.stopPropagation();
                setStatusPickerItemId(null);
              }}
            />
            <div
              className="absolute left-0 top-7 z-50 w-40 rounded-xl border p-1 space-y-0.5"
              onClick={(e) => e.stopPropagation()}
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-strong)",
                boxShadow: "var(--shadow-popover)",
              }}
            >
              {STATUS_ORDER.map((st) => {
                const sm = STATUS_META[st];
                const Icon = sm.icon;
                const active = item.status === st;
                return (
                  <button
                    key={st}
                    type="button"
                    onClick={() => {
                      updateListItem(item.id, { status: st });
                      setStatusPickerItemId(null);
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium text-left hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                    style={{
                      backgroundColor: active
                        ? "var(--accent-soft)"
                        : "transparent",
                      color: active ? "var(--accent)" : "var(--text-primary)",
                    }}
                  >
                    <Icon className="w-3.5 h-3.5" style={{ color: sm.color }} />
                    <span>{sm.label}</span>
                  </button>
                );
              })}
            </div>
          </>
        )}
      </div>
    );
  };

  const makeCommonDragHandlers = (item: ListItem) => ({
    ref: (node: HTMLDivElement | null) => {
      if (node) itemElRefs.current.set(item.id, node);
      else itemElRefs.current.delete(item.id);
    },
    draggable: true,
    onDragStart: (e: React.DragEvent<HTMLDivElement>) => {
      const dragIds =
        selectedIds.has(item.id) && selectedIds.size > 1
          ? Array.from(selectedIds)
          : [item.id];
      e.dataTransfer.setData("application/x-kanso-list-item-id", item.id);
      if (dragIds.length > 1) {
        e.dataTransfer.setData(
          "application/x-kanso-list-item-ids",
          JSON.stringify(dragIds),
        );
      }
      e.dataTransfer.effectAllowed = "move";
      activeDragItemIdRef.current = item.id;
      activeDragItemIdsRef.current = dragIds;
      setDraggingItemId(item.id);
    },
    onDragEnd: clearAllDragStates,
    onDragOver: (e: React.DragEvent<HTMLDivElement>) => {
      if (!hasDraggedListItem(e)) {
        return;
      }
      const draggedIds =
        activeDragItemIdsRef.current.length > 0
          ? activeDragItemIdsRef.current
          : activeDragItemIdRef.current
            ? [activeDragItemIdRef.current]
            : [];
      if (draggedIds.length === 0 || draggedIds.includes(item.id)) return;
      const draggedItems = draggedIds
        .map((id) => scopeItemsAll.find((i) => i.id === id))
        .filter((i): i is ListItem => Boolean(i));
      const crossStatus =
        !isSmartScope &&
        ((activeLayout.viewMode === "board" && effectiveBoardBy === "status") ||
          (activeLayout.viewMode !== "board" &&
            activeLayout.viewMode !== "split" &&
            effectiveGroupBy === "status")) &&
        draggedItems.some((i) => i.status !== item.status);
      const crossList =
        draggedItems.some((i) => i.listId !== item.listId) &&
        ((isSmartScope && activeLayout.viewMode === "board") ||
          (!isSmartScope &&
            ((activeLayout.viewMode === "board" &&
              effectiveBoardBy === "sublist") ||
              (activeLayout.viewMode !== "board" &&
                activeLayout.viewMode !== "split" &&
                effectiveGroupBy === "sublist"))));
      if (!isCustomSort && !crossStatus && !crossList) return;

      e.preventDefault();
      e.dataTransfer.dropEffect = "move";
      setStatusGroupDropTarget(null);
      setSublistGroupDropTarget(null);
      setItemGroupDropTarget(null);
      const rect = e.currentTarget.getBoundingClientRect();
      const isRowSingle = isSingleColumnForElement(e.currentTarget);
      const position: "before" | "after" = isRowSingle
        ? e.clientY < rect.top + rect.height / 2
          ? "before"
          : "after"
        : e.clientX < rect.left + rect.width / 2
          ? "before"
          : "after";
      setItemDropTarget((prev) =>
        prev?.itemId === item.id && prev.position === position
          ? prev
          : { itemId: item.id, position },
      );
    },
    onDragLeave: (e: React.DragEvent<HTMLDivElement>) => {
      if (!e.currentTarget.contains(e.relatedTarget as Node)) {
        setItemDropTarget((prev) => (prev?.itemId === item.id ? null : prev));
      }
    },
    onDrop: (e: React.DragEvent<HTMLDivElement>) => {
      if (!hasDraggedListItem(e)) {
        return;
      }
      const draggedIds = getDraggedItemIds(e);
      const rect = e.currentTarget.getBoundingClientRect();
      const isRowSingle = isSingleColumnForElement(e.currentTarget);
      const position: "before" | "after" = isRowSingle
        ? e.clientY < rect.top + rect.height / 2
          ? "before"
          : "after"
        : e.clientX < rect.left + rect.width / 2
          ? "before"
          : "after";
      clearAllDragStates();
      if (draggedIds.length === 0 || draggedIds.includes(item.id)) return;
      e.preventDefault();
      e.stopPropagation();
      handleDropItemOnItem(draggedIds, item.id, position);
    },
  });

  const makeDragHandle = (item: ListItem) =>
    isCustomSort && activeItemVisibility.dragHandle ? (
      <div
        role="button"
        tabIndex={0}
        aria-label={`Reorder ${item.title}`}
        title="Drag to reorder"
        onClick={(e) => e.stopPropagation()}
        onPointerDown={(e) => {
          if (e.pointerType === "mouse") return;
          e.stopPropagation();
          e.currentTarget.setPointerCapture(e.pointerId);
          activeDragItemIdRef.current = item.id;
          setDraggingItemId(item.id);
          setItemDropTarget(null);
          setStatusGroupDropTarget(null);
        }}
        onPointerMove={(e) => {
          if (e.pointerType === "mouse" || draggingItemId !== item.id) return;
          const resolved = resolveTouchDrop(e.clientX, e.clientY, item.id);
          setItemDropTarget(resolved.itemTarget);
          setStatusGroupDropTarget(resolved.statusTarget);
        }}
        onPointerUp={(e) => {
          if (e.pointerType === "mouse") return;
          e.stopPropagation();
          if (draggingItemId === item.id) {
            const resolved = resolveTouchDrop(e.clientX, e.clientY, item.id);
            const statusTarget = resolved.statusTarget ?? statusGroupDropTarget;
            const targetItem = resolved.itemTarget ?? itemDropTarget;
            clearAllDragStates();
            if (statusTarget) {
              handleChangeItemStatus(item.id, statusTarget);
            } else if (targetItem && targetItem.itemId !== item.id) {
              handleDropItemOnItem(
                item.id,
                targetItem.itemId,
                targetItem.position,
              );
            }
          } else {
            clearAllDragStates();
          }
        }}
        onPointerCancel={clearAllDragStates}
        className="touch-none select-none w-5 h-6 -ml-1 flex items-center justify-center rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-grab active:cursor-grabbing shrink-0"
      >
        <GripVertical className="w-3.5 h-3.5" />
      </div>
    ) : null;

  // Grid / Kanban Card Renderer
  const renderCard = (item: ListItem, inBoard = false) => {
    const isBeingDragged = draggingItemId === item.id;
    const isDropTarget = itemDropTarget?.itemId === item.id;
    const isSelectedForEdit =
      (inspectorModeActive &&
        prefs.splitOpen &&
        localState.selectedItemId === item.id) ||
      quickEditItemId === item.id;
    const isChecked = selectedIds.has(item.id);
    const itemList = listById.get(item.listId);
    const ytCourseInfo = item.url ? parseYouTubeCourseUrl(item.url) : null;
    const resumeLabel = ytCourseInfo
      ? formatCourseResumeLabel(courseProgressMap[item.id], item.status)
      : null;
    const bookLink = bookLinksMap[item.id] ?? null;
    const linkedBookRecord = bookLink
      ? workspace.books.find((b) => b.id === bookLink.bookId) || null
      : null;
    const el = itemElRefs.current.get(item.id) ?? null;
    const singleCol = inBoard ? true : isSingleColumnForElement(el);
    const statusMeta = STATUS_META[item.status] || STATUS_META.inbox;

    if (!inBoard && isBookTrackingScope) {
      return (
        <BookListCard
          key={item.id}
          item={item}
          itemList={itemList}
          todayKey={todayKey}
          isCustomSort={isCustomSort}
          isDragging={isBeingDragged}
          isDropTarget={isDropTarget}
          dropPosition={itemDropTarget?.position}
          isSingleCol={singleCol}
          isSelectedForEdit={isSelectedForEdit}
          isSearchHighlighted={highlightedItemId === item.id}
          isChecked={isChecked}
          selectionActive={selectionMode || selectedIds.size > 0}
          visibility={activeItemVisibility}
          cardStyle={activeCardStyle}
          colorCardsByStatus={Boolean(activeLayout.colorCardsByStatus)}
          truncateTitles={prefs.truncateTitles}
          snippet={getItemSnippet(item)}
          linkedNotesCount={linkedNotesCountByItemId.get(item.id) || 0}
          resumeLabel={resumeLabel}
          bookLink={bookLink}
          linkedBook={linkedBookRecord}
          linkedBookTitle={linkedBookRecord?.title || null}
          statusMeta={statusMeta}
          isStatusMenuOpen={statusPickerItemId === item.id}
          renderStatusButton={() => renderStatusButton(item)}
          dragHandle={makeDragHandle(item)}
          dragBindings={makeCommonDragHandlers(item)}
          onOpenInspector={() => handleOpenItem(item)}
          onOpenTab={(activate = true) => {
            if (selectionMode || selectedIds.size > 0) {
              toggleItemSelection(item.id);
              return;
            }
            handleOpenItemTab(item.id, { activate });
          }}
          onToggleSelection={() => toggleItemSelection(item.id)}
          onOpenContextMenu={(e) =>
            onOpenContextMenu({ kind: "list_item", item }, e)
          }
          onOpenMobileActionSheet={(it) => setMobileActionItem(it)}
          onPlayYouTube={() => handlePlayYouTubeItem(item.id)}
          onJumpToBook={onJumpToBookLocation}
          onCopyUrl={handleCopyUrl}
        />
      );
    }

    const CardComp = inBoard ? KanbanListCard : GridListCard;
    return (
      <CardComp
        key={item.id}
        item={item}
        itemList={itemList}
        todayKey={todayKey}
        isCustomSort={isCustomSort}
        isDragging={isBeingDragged}
        isDropTarget={isDropTarget}
        dropPosition={itemDropTarget?.position}
        isSingleCol={singleCol}
        isSelectedForEdit={isSelectedForEdit}
        isSearchHighlighted={highlightedItemId === item.id}
        isChecked={isChecked}
        selectionActive={selectionMode || selectedIds.size > 0}
        visibility={activeItemVisibility}
        cardStyle={activeCardStyle}
        colorCardsByStatus={Boolean(activeLayout.colorCardsByStatus)}
        truncateTitles={prefs.truncateTitles}
        snippet={getItemSnippet(item)}
        linkedNotesCount={linkedNotesCountByItemId.get(item.id) || 0}
        resumeLabel={resumeLabel}
        bookLink={bookLink}
        linkedBookTitle={linkedBookRecord?.title || null}
        statusMeta={statusMeta}
        isStatusMenuOpen={statusPickerItemId === item.id}
        renderStatusButton={() => renderStatusButton(item)}
        dragHandle={makeDragHandle(item)}
        dragBindings={makeCommonDragHandlers(item)}
        onOpenInspector={() => handleOpenItem(item)}
        onOpenTab={(activate = true) => {
          if (selectionMode || selectedIds.size > 0) {
            toggleItemSelection(item.id);
            return;
          }
          handleOpenItemTab(item.id, { activate });
        }}
        onToggleSelection={() => toggleItemSelection(item.id)}
        onOpenContextMenu={(e) =>
          onOpenContextMenu({ kind: "list_item", item }, e)
        }
        onOpenMobileActionSheet={(it) => setMobileActionItem(it)}
        onPlayYouTube={() => handlePlayYouTubeItem(item.id)}
        onJumpToBook={onJumpToBookLocation}
        onCopyUrl={handleCopyUrl}
      />
    );
  };

  // Grid / Table Row Renderer
  const renderItemRowImpl = (item: ListItem, forceTable = false) => {
    if (!forceTable && activeLayout.viewMode !== "table") {
      return renderCard(item, false);
    }

    const rowIdx = renderedItemOrder.findIndex((i) => i.id === item.id);
    const isKeyboardFocused =
      focusedRowIndex >= 0 && rowIdx === focusedRowIndex;
    const isBeingDragged = draggingItemId === item.id;
    const isDropTarget = itemDropTarget?.itemId === item.id;
    const isSelectedForEdit =
      (inspectorModeActive &&
        prefs.splitOpen &&
        localState.selectedItemId === item.id) ||
      quickEditItemId === item.id;
    const isChecked = selectedIds.has(item.id);
    const itemList = listById.get(item.listId);
    const ytCourseInfo = item.url ? parseYouTubeCourseUrl(item.url) : null;
    const resumeLabel = ytCourseInfo
      ? formatCourseResumeLabel(courseProgressMap[item.id], item.status)
      : null;
    const bookLink = bookLinksMap[item.id] ?? null;
    const linkedBookRecord = bookLink
      ? workspace.books.find((b) => b.id === bookLink.bookId) || null
      : null;
    const statusMeta = STATUS_META[item.status] || STATUS_META.inbox;

    return (
      <TableListRow
        key={item.id}
        item={item}
        itemList={itemList}
        todayKey={todayKey}
        isCustomSort={isCustomSort}
        isDragging={isBeingDragged}
        isDropTarget={isDropTarget}
        dropPosition={itemDropTarget?.position}
        isSingleCol
        isSelectedForEdit={isSelectedForEdit}
        isKeyboardFocused={isKeyboardFocused}
        isSearchHighlighted={highlightedItemId === item.id}
        isChecked={isChecked}
        selectionActive={selectionMode || selectedIds.size > 0}
        visibility={activeItemVisibility}
        truncateTitles={prefs.truncateTitles}
        snippet={getItemSnippet(item)}
        linkedNotesCount={linkedNotesCountByItemId.get(item.id) || 0}
        resumeLabel={resumeLabel}
        bookLink={bookLink}
        linkedBookTitle={linkedBookRecord?.title || null}
        statusMeta={statusMeta}
        renderStatusButton={() => renderStatusButton(item)}
        dragHandle={makeDragHandle(item)}
        dragBindings={makeCommonDragHandlers(item)}
        onOpenInspector={() => {
          setFocusedRowIndex(rowIdx);
          handleOpenItem(item);
        }}
        onOpenTab={(activate = true) => {
          if (selectionMode || selectedIds.size > 0) {
            toggleItemSelection(item.id);
            return;
          }
          handleOpenItemTab(item.id, { activate });
        }}
        onToggleSelection={() => toggleItemSelection(item.id)}
        onOpenContextMenu={(e) =>
          onOpenContextMenu({ kind: "list_item", item }, e)
        }
        onOpenMobileActionSheet={(it) => setMobileActionItem(it)}
        onPlayYouTube={() => handlePlayYouTubeItem(item.id)}
        onJumpToBook={onJumpToBookLocation}
        onCopyUrl={handleCopyUrl}
        onInlineUpdateTitle={(nextTitle) =>
          updateListItem(item.id, { title: nextTitle })
        }
        onInlineUpdateDueDate={(nextDateKey) =>
          updateListItem(item.id, {
            scheduledAt: nextDateKey
              ? new Date(`${nextDateKey}T12:00:00`).toISOString()
              : null,
          })
        }
      />
    );
  };
  const renderItemRow = (item: ListItem) => renderItemRowImpl(item, false);

  const handleInlineAddInGroup = useCallback(
    (
      group: { key: string; label: string; listId?: string },
      rawText: string,
    ) => {
      const trimmed = rawText.trim();
      if (!trimmed) return;
      const targetListId =
        group.listId ||
        currentList?.id ||
        smartAddTargetListId ||
        activeLists[0]?.id;
      if (!targetListId) return;

      const targetList = listById.get(targetListId);
      let targetStatus: ListItemStatus = isReferenceList(targetList)
        ? "evergreen"
        : scope.kind === "smart"
          ? scope.status
          : scope.kind === "smart_hub" &&
              scope.hub === "status" &&
              scope.selected &&
              STATUS_ORDER.includes(scope.selected as ListItemStatus)
            ? (scope.selected as ListItemStatus)
            : localState.statusFilter === "all"
              ? "inbox"
              : localState.statusFilter;

      if (
        !isReferenceList(targetList) &&
        !isSmartScope &&
        effectiveGroupBy === "status" &&
        STATUS_ORDER.includes(group.key as ListItemStatus)
      ) {
        targetStatus = group.key as ListItemStatus;
      }

      let finalRaw = trimmed;
      if (effectiveGroupBy === "tag" && group.label.startsWith("#")) {
        const tagToken = group.label.slice(1).toLowerCase();
        if (!finalRaw.toLowerCase().includes(`#${tagToken}`)) {
          finalRaw = `${finalRaw} #${tagToken}`;
        }
      }

      const created = handleQuickAddListItem(targetListId, finalRaw, targetStatus);
      if (created && effectiveGroupBy === "date" && group.key.startsWith("date:")) {
        const dateKey = group.key.slice("date:".length);
        if (dateKey && !created.scheduledAt) {
          updateListItem(created.id, {
            scheduledAt: new Date(`${dateKey}T12:00:00`).toISOString(),
          });
        }
      }
      setAddingGroupKey(null);
      setGroupDraftText("");
    },
    [
      currentList?.id,
      smartAddTargetListId,
      activeLists,
      listById,
      scope,
      localState.statusFilter,
      isSmartScope,
      effectiveGroupBy,
      handleQuickAddListItem,
      updateListItem,
    ],
  );

  const renderLinkedNotesContent = (compactPane: boolean) => {
    if (!linkedContextList) return null;
    if (linkedNotes.length === 0) {
      return (
        <div
          className="rounded-2xl border border-dashed py-14 px-4 text-center text-xs space-y-2.5"
          style={{
            borderColor: "var(--border-subtle)",
            color: "var(--text-muted)",
          }}
        >
          <FileText className="w-5 h-5 mx-auto opacity-50" />
          <p>No notes linked to {linkedContextList.title} yet.</p>
          <button
            type="button"
            onClick={() => setAttachModalKind("notes")}
            className="h-7 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
          >
            <Link2 className="w-3 h-3" />
            <span>Attach existing note</span>
          </button>
        </div>
      );
    }
    return (
      <div
        className={
          compactPane ? "space-y-2.5" : "grid grid-cols-1 sm:grid-cols-2 gap-3"
        }
      >
        {linkedNotes.map((note) => (
          <article
            key={note.id}
            onClick={() => onOpenDetail({ mode: "note", id: note.id })}
            onContextMenu={(e) => {
              e.preventDefault();
              onOpenContextMenu({ kind: "entry", entry: note }, e);
            }}
            className="group rounded-xl border p-3.5 space-y-1.5 cursor-pointer transition-colors hover:border-[var(--border-strong)]"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <FileText
                  className="w-3.5 h-3.5 shrink-0"
                  style={{ color: "var(--color-entity-violet)" }}
                />
                <h3 className="font-display text-sm font-semibold truncate">
                  {note.title || "Untitled Note"}
                </h3>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <span
                  className="text-[11px] font-mono tabular-nums"
                  style={{ color: "var(--text-muted)" }}
                >
                  {formatCompactDayHeading(
                    toLocalDateKey(note.updatedAt || note.createdAt),
                  )}
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleToggleLinkedEntry(note);
                  }}
                  title="Unlink from list"
                  aria-label="Unlink note from list"
                  className="h-5 w-5 hidden group-hover:flex items-center justify-center rounded hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                  style={{ color: "var(--text-muted)" }}
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            </div>
            {(() => {
              const cachedHtml = getEffectiveEntryContent(note);
              if (cachedHtml) {
                return (
                  <RichContent
                    html={cachedHtml}
                    className="kanso-timeline-preview kanso-timeline-preview-faded line-clamp-3 text-xs"
                    fade
                  />
                );
              }
              if (note.contentPreview) {
                return (
                  <p
                    className="line-clamp-3 text-xs leading-relaxed"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    {note.contentPreview}
                  </p>
                );
              }
              return null;
            })()}
          </article>
        ))}
      </div>
    );
  };

  const renderLinkedEventsContent = () => {
    if (!linkedContextList) return null;
    if (linkedEvents.length === 0) {
      return (
        <div
          className="rounded-2xl border border-dashed py-14 px-4 text-center text-xs space-y-2.5"
          style={{
            borderColor: "var(--border-subtle)",
            color: "var(--text-muted)",
          }}
        >
          <Calendar className="w-5 h-5 mx-auto opacity-50" />
          <p>No events linked to {linkedContextList.title} yet.</p>
          <button
            type="button"
            onClick={() => setAttachModalKind("events")}
            className="h-7 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
          >
            <Link2 className="w-3 h-3" />
            <span>Attach existing event</span>
          </button>
        </div>
      );
    }
    return (
      <div
        className="divide-y border-y"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        {linkedEvents.map((ev) => (
          <div
            key={ev.id}
            onClick={() => onOpenDetail({ mode: "event", id: ev.id })}
            onContextMenu={(e) => {
              e.preventDefault();
              onOpenContextMenu({ kind: "entry", entry: ev }, e);
            }}
            className="group py-2.5 px-2 -mx-2 rounded-lg flex items-center justify-between gap-3 cursor-pointer transition-colors hover:bg-[var(--bg-surface-subtle)]/75"
          >
            <div className="flex items-center gap-2 min-w-0">
              <Calendar
                className="w-3.5 h-3.5 shrink-0"
                style={{ color: "var(--color-entity-blue)" }}
              />
              <span className="text-sm font-medium truncate">{ev.title}</span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <span
                className="text-[11px] font-mono tabular-nums"
                style={{ color: "var(--text-muted)" }}
              >
                {formatCompactDayHeading(getEntryDayKey(ev))}
              </span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleToggleLinkedEntry(ev);
                }}
                title="Unlink from list"
                aria-label="Unlink event from list"
                className="h-5 w-5 hidden group-hover:flex items-center justify-center rounded hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                style={{ color: "var(--text-muted)" }}
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          </div>
        ))}
      </div>
    );
  };

  const activeSmartHubEntries = useMemo<ListsSmartHubEntry[]>(() => {
    if (!activeSmartHub) return [];
    if (activeSmartHub === "status") {
      return STATUS_ORDER.map((st) => ({
        key: st,
        label: STATUS_META[st].label,
        count: globalStatusCounts[st] || 0,
        color: STATUS_META[st].color,
        icon: STATUS_META[st].icon,
      }));
    }
    if (activeSmartHub === "topics") {
      return topicsDirectory.map((t) => ({
        key: t.key,
        label: t.label,
        count: t.count,
        icon: Layers,
      }));
    }
    if (activeSmartHub === "tags") {
      return tagsDirectory.map((t) => ({
        key: t.key,
        label: t.label,
        count: t.count,
        icon: Hash,
      }));
    }
    if (activeSmartHub === "domain") {
      return domainDirectory.map((d) => ({
        key: d.key,
        label: d.label,
        count: d.count,
        icon: Globe,
      }));
    }
    return providerDirectory.map((p) => ({
      key: p.key,
      label: p.label,
      count: p.count,
      icon: UserRound,
    }));
  }, [
    activeSmartHub,
    globalStatusCounts,
    topicsDirectory,
    tagsDirectory,
    providerDirectory,
    domainDirectory,
  ]);

  const activeSmartHubTotalCount = useMemo(() => {
    if (!activeSmartHub) return 0;
    if (activeSmartHub === "status") return smartHubCounts.status;
    if (activeSmartHub === "topics") {
      return workspace.listItems.filter((i) => getListItemTopics(i).length > 0).length;
    }
    if (activeSmartHub === "tags") {
      return workspace.listItems.filter((i) => getListItemTags(i).length > 0).length;
    }
    if (activeSmartHub === "domain") {
      return workspace.listItems.filter((i) => Boolean(getCleanUrlDomain(i.url))).length;
    }
    return workspace.listItems.filter((i) => Boolean(getListItemProvider(i))).length;
  }, [activeSmartHub, smartHubCounts.status, workspace.listItems]);

  const activeSmartMeta = useMemo(() => {
    if (scope.kind === "smart") {
      const m = STATUS_META[scope.status];
      return { label: m.label, color: m.color, icon: m.icon };
    }
    if (scope.kind === "smart_hub") {
      if (scope.hub === "status") {
        const sel = scope.selected as ListItemStatus | null;
        if (sel && STATUS_META[sel]) {
          return {
            label: STATUS_META[sel].label,
            color: STATUS_META[sel].color,
            icon: STATUS_META[sel].icon,
          };
        }
        return { label: "Status · All", color: "var(--accent)", icon: CheckCircle2 };
      }
      const selectedLower = scope.selected ? scope.selected.toLowerCase() : null;
      if (scope.hub === "topics") {
        const match = selectedLower
          ? topicsDirectory.find((t) => t.key === selectedLower)
          : null;
        return {
          label: match ? `Topic: ${match.label}` : "Topics · All",
          color: "var(--accent)",
          icon: Layers,
        };
      }
      if (scope.hub === "tags") {
        const match = selectedLower
          ? tagsDirectory.find((t) => t.key === selectedLower)
          : null;
        return {
          label: match ? `#${match.label}` : "Tags · All",
          color: "var(--accent)",
          icon: Hash,
        };
      }
      if (scope.hub === "domain") {
        const match = selectedLower
          ? domainDirectory.find((d) => d.key === selectedLower)
          : null;
        return {
          label: match ? match.label : "Domains · All",
          color: "var(--accent)",
          icon: Globe,
        };
      }
      const match = selectedLower
        ? providerDirectory.find((p) => p.key === selectedLower)
        : null;
      return {
        label: match ? match.label : "Providers · All",
        color: "var(--accent)",
        icon: UserRound,
      };
    }
    return null;
  }, [scope, topicsDirectory, tagsDirectory, providerDirectory, domainDirectory]);
  const SmartHeaderIcon = activeSmartMeta?.icon;

  // Global Ctrl+K Quick Switcher, Cmd/Ctrl+T New Tab Hub & Stacked-row Keyboard Navigation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (matchesActionShortcut(e, "viewQuickSwitcher")) {
        e.preventDefault();
        setQuickSwitcherOpen((o) => !o);
        return;
      }

      if (matchesActionShortcut(e, "newTab")) {
        e.preventDefault();
        setNewTabHubOpen(true);
        return;
      }

      if (e.key === "Escape") {
        setHeaderMenuOpen(false);
        setStatusDropdownOpen(false);
        setTagDropdownOpen(false);
        setDisplayMenuOpen(false);
        setOpenTableColMenu(null);
        setOpenTablePropsMenuKey(null);
      }

      if (
        quickSwitcherOpen ||
        newTabHubOpen ||
        mobileTreeDrawerOpen ||
        listModal ||
        spaceModal ||
        deleteTargetList ||
        importBooksTargetList ||
        itemComposerRequest ||
        pendingBulkDeleteIds ||
        attachModalKind ||
        quickEditItemId ||
        targetListPickerOpen ||
        moveTargetItem ||
        activeTabItem ||
        (activeLayout.viewMode !== "grid" &&
          activeLayout.viewMode !== "table") ||
        renderedItemOrder.length === 0
      ) {
        return;
      }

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

      if (e.key === "ArrowDown" || e.key === "j") {
        e.preventDefault();
        setFocusedRowIndex((idx) =>
          Math.min(renderedItemOrder.length - 1, idx + 1),
        );
      } else if (e.key === "ArrowUp" || e.key === "k") {
        e.preventDefault();
        setFocusedRowIndex((idx) => Math.max(0, idx - 1));
      } else if (e.key === "Enter" && focusedRowIndex >= 0) {
        const item = renderedItemOrder[focusedRowIndex];
        if (item) {
          e.preventDefault();
          handleOpenItem(item);
        }
      } else if (e.key === " " && focusedRowIndex >= 0) {
        const item = renderedItemOrder[focusedRowIndex];
        if (item && !isReferenceList(listById.get(item.listId))) {
          e.preventDefault();
          const curIdx = STATUS_ORDER.indexOf(item.status);
          const nextStatus =
            STATUS_ORDER[(curIdx + 1) % STATUS_ORDER.length] || "inbox";
          handleChangeItemStatus(item.id, nextStatus);
        }
      } else if (e.key.toLowerCase() === "x" && focusedRowIndex >= 0) {
        const item = renderedItemOrder[focusedRowIndex];
        if (item) {
          e.preventDefault();
          toggleItemSelection(item.id);
        }
      } else if (e.key === "Escape" && focusedRowIndex >= 0) {
        setFocusedRowIndex(-1);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    quickSwitcherOpen,
    newTabHubOpen,
    mobileTreeDrawerOpen,
    listModal,
    spaceModal,
    deleteTargetList,
    importBooksTargetList,
    itemComposerRequest,
    pendingBulkDeleteIds,
    attachModalKind,
    quickEditItemId,
    targetListPickerOpen,
    moveTargetItem,
    activeTabItem,
    activeLayout.viewMode,
    renderedItemOrder,
    focusedRowIndex,
    listById,
    handleOpenItem,
    handleChangeItemStatus,
    toggleItemSelection,
  ]);

  const filteredDropdownTags = useMemo(() => {
    const q = tagDropdownQuery.trim().toLowerCase();
    if (!q) return scopeUniqueTags;
    return scopeUniqueTags.filter((t) => t.toLowerCase().includes(q));
  }, [scopeUniqueTags, tagDropdownQuery]);

  const hasActiveFilters = Boolean(
    search.trim() ||
      (!isSmartScope &&
        !isSpaceScope &&
        !isResourcesScope &&
        localState.statusFilter !== "all") ||
      localState.tagFilter !== "all",
  );

  const handleResetAllFilters = useCallback(() => {
    setSearch("");
    setLocalState((prev) => ({
      ...prev,
      statusFilter: "all",
      tagFilter: "all",
    }));
  }, []);

  const listsScopeTitle = currentSpace
    ? currentSpace.name
    : currentList
      ? currentList.title
      : activeSmartMeta
        ? `All ${activeSmartMeta.label}`
        : "Lists";

  const singleTabDisplayItems = useMemo<SingleTabDisplayItem[]>(() => {
    const parseDroppedItemId = (dt: DataTransfer): string | null =>
      dt.getData("application/x-kanso-list-item-id") ||
      activeDragItemIdRef.current ||
      null;

    type Bucket = { count: number; lines: string[] };
    const pushBucket = (b: Bucket, title: string) => {
      b.count += 1;
      if (b.lines.length < 3 && title) b.lines.push(title);
    };
    const listBuckets = new Map<string, Bucket>();
    const statusBuckets = new Map<ListItemStatus, Bucket>();
    const hasScopeTab = tabs.some((t) => getActiveDestination(t)?.kind === "scope");
    if (hasScopeTab) {
      for (const item of listItemById.values()) {
        const label = item.title?.trim() || "Untitled Item";
        let lb = listBuckets.get(item.listId);
        if (!lb) {
          lb = { count: 0, lines: [] };
          listBuckets.set(item.listId, lb);
        }
        pushBucket(lb, label);
        let sb = statusBuckets.get(item.status);
        if (!sb) {
          sb = { count: 0, lines: [] };
          statusBuckets.set(item.status, sb);
        }
        pushBucket(sb, label);
      }
    }
    const formatItemCount = (count: number) =>
      `${count} ${count === 1 ? "item" : "items"}`;

    return tabs.map((tab): SingleTabDisplayItem => {
      const dest = getActiveDestination(tab);
      if (!dest) {
        return {
          tabId: tab.id,
          title: "Lists",
          icon: <ListIcon className="w-3.5 h-3.5 opacity-80" />,
          previewBadge: `${listById.size} ${listById.size === 1 ? "list" : "lists"}`,
        };
      }
      if (dest.kind === "item") {
        const item = listItemById.get(dest.itemId);
        const itemList = item ? listById.get(item.listId) : null;
        return {
          tabId: tab.id,
          title: item?.title?.trim() || "Untitled Item",
          subtitle:
            itemList?.title ||
            (item ? STATUS_META[item.status]?.label : undefined),
          icon: itemList ? (
            <CollectionIcon
              name={itemList.icon}
              className="w-3.5 h-3.5"
              style={{ color: itemList.color || "var(--accent)" }}
            />
          ) : (
            <FileText className="w-3.5 h-3.5 opacity-80" />
          ),
          previewText:
            (item ? getListItemProvider(item) : "") ||
            item?.contentPreview?.trim() ||
            item?.url ||
            undefined,
          previewBadge: item ? STATUS_META[item.status]?.label : undefined,
          isSplitPartner: Boolean(
            splitTabItem &&
              item &&
              splitTabItem.id === item.id &&
              activeTabItem?.id !== item.id,
          ),
          strikethrough: Boolean(
            item &&
              !isReferenceList(itemList) &&
              (item.status === "done" || item.status === "dropped"),
          ),
        };
      }

      const sc = dest.scope;
      if (sc.kind === "space") {
        const sp = spaceById.get(sc.spaceId);
        return {
          tabId: tab.id,
          title: sp?.name || "Space",
          subtitle: "Space",
          icon: (
            <DynamicIcon
              name={resolveSpaceOrListIcon(sp?.icon, "LayoutGrid")}
              className="w-3.5 h-3.5"
              style={{ color: "var(--accent)" }}
            />
          ),
          previewText: sp?.description?.trim() || undefined,
          previewBadge:
            sp?.listIds && sp.listIds.length > 0
              ? `${sp.listIds.length} ${sp.listIds.length === 1 ? "list" : "lists"}`
              : undefined,
          dropTarget: sp
            ? {
                acceptsMimeTypes: ["application/x-kanso-list-item-id"],
                onDropDataTransfer: (dt) => {
                  const itemId = parseDroppedItemId(dt);
                  clearAllDragStates();
                  if (itemId) {
                    handleAddItemToSpace(sp.id, { itemIds: [itemId] });
                  }
                },
              }
            : undefined,
        };
      }

      if (sc.kind === "list") {
        const list = listById.get(sc.listId);
        const bucket = listBuckets.get(sc.listId);
        return {
          tabId: tab.id,
          title: list?.title || "List",
          subtitle: "List",
          icon: (
            <CollectionIcon
              name={list?.icon || "ListChecks"}
              className="w-3.5 h-3.5"
              style={{ color: list?.color || DEFAULT_LIST_COLOR }}
            />
          ),
          previewLines: bucket?.lines,
          previewBadge: bucket ? formatItemCount(bucket.count) : undefined,
          dropTarget: list
            ? {
                acceptsMimeTypes: ["application/x-kanso-list-item-id"],
                onDropDataTransfer: (dt) => {
                  const itemId = parseDroppedItemId(dt);
                  clearAllDragStates();
                  if (itemId) handleMoveItemToList(itemId, list.id);
                },
              }
            : undefined,
        };
      }

      if (sc.kind === "smart_hub") {
        if (sc.hub === "status") {
          const sel = sc.selected as ListItemStatus | null | undefined;
          if (sel && STATUS_META[sel]) {
            const sm = STATUS_META[sel];
            const StIcon = sm.icon;
            const bucket = statusBuckets.get(sel);
            return {
              tabId: tab.id,
              title: sm.label,
              subtitle: "Status",
              icon: <StIcon className="w-3.5 h-3.5" style={{ color: sm.color }} />,
              previewLines: bucket?.lines,
              previewBadge: bucket ? formatItemCount(bucket.count) : undefined,
              dropTarget: {
                acceptsMimeTypes: ["application/x-kanso-list-item-id"],
                onDropDataTransfer: (dt) => {
                  const itemId = parseDroppedItemId(dt);
                  clearAllDragStates();
                  if (itemId) handleChangeItemStatus(itemId, sel);
                },
              },
            };
          }
          return {
            tabId: tab.id,
            title: "Status",
            subtitle: "Smart view",
            icon: <CheckCircle2 className="w-3.5 h-3.5" style={{ color: "var(--accent)" }} />,
          };
        }
        const hubLabel =
          sc.hub === "topics" ? "Topics" : sc.hub === "tags" ? "Tags" : "Providers";
        const HubIcon =
          sc.hub === "topics" ? Layers : sc.hub === "tags" ? Hash : UserRound;
        const selectedLabel = sc.selected
          ? sc.hub === "tags"
            ? `#${sc.selected}`
            : sc.selected
          : hubLabel;
        return {
          tabId: tab.id,
          title: selectedLabel,
          subtitle: hubLabel,
          icon: <HubIcon className="w-3.5 h-3.5" style={{ color: "var(--accent)" }} />,
        };
      }

      const sm = STATUS_META[sc.status];
      const StIcon = sm.icon;
      const bucket = statusBuckets.get(sc.status);
      return {
        tabId: tab.id,
        title: `All ${sm.label}`,
        subtitle: "Smart view",
        icon: <StIcon className="w-3.5 h-3.5" style={{ color: sm.color }} />,
        previewLines: bucket?.lines,
        previewBadge: bucket ? formatItemCount(bucket.count) : undefined,
        dropTarget: {
          acceptsMimeTypes: ["application/x-kanso-list-item-id"],
          onDropDataTransfer: (dt) => {
            const itemId = parseDroppedItemId(dt);
            clearAllDragStates();
            if (itemId) handleChangeItemStatus(itemId, sc.status);
          },
        },
      };
    });
  }, [
    tabs,
    listItemById,
    listById,
    spaceById,
    splitTabItem,
    activeTabItem?.id,
    clearAllDragStates,
    handleMoveItemToList,
    handleChangeItemStatus,
    handleAddItemToSpace,
  ]);

  const allWorkspaceTags = useMemo(() => {
    const set = new Set<string>();
    workspace.listItems.forEach((item) =>
      (item.tags || []).forEach((t) => set.add(t)),
    );
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [workspace.listItems]);

  const currentSpaceResolved = useMemo(
    () =>
      currentSpace
        ? resolveListSpace({
            space: currentSpace,
            lists: activeLists,
            listMap: listTreeIndex.byId,
            allItems: workspace.listItems,
          })
        : null,
    [currentSpace, activeLists, listTreeIndex.byId, workspace.listItems],
  );

  const collapsibleGroupKeys = useMemo(
    () =>
      groupedTree
        .filter((g) => Boolean(g.label))
        .map((g) => `${scopeKey}:${g.key}`),
    [groupedTree, scopeKey],
  );

  const areAllGroupsCollapsed =
    collapsibleGroupKeys.length > 0 &&
    collapsibleGroupKeys.every((k) => Boolean(localState.collapsedGroups[k]));

  const handleToggleCollapseAllGroups = useCallback(() => {
    if (collapsibleGroupKeys.length === 0) return;
    setLocalState((prev) => {
      const next = { ...prev.collapsedGroups };
      if (areAllGroupsCollapsed) {
        collapsibleGroupKeys.forEach((k) => {
          delete next[k];
        });
      } else {
        collapsibleGroupKeys.forEach((k) => {
          next[k] = true;
        });
      }
      return { ...prev, collapsedGroups: next };
    });
  }, [collapsibleGroupKeys, areAllGroupsCollapsed]);

  const splitPickerOpenTabs = useMemo<SplitPickerCandidate[]>(() => {
    const candidates: SplitPickerCandidate[] = [];
    const seen = new Set<string>();
    for (const tab of tabs) {
      if (tab.id === activeTab?.id) continue;
      const dest = getActiveDestination(tab);
      if (!dest || dest.kind !== "item") continue;
      if (dest.itemId === activeTabItem?.id || seen.has(dest.itemId)) continue;
      const item = listItemById.get(dest.itemId);
      if (!item) continue;
      seen.add(item.id);
      const itemList = listById.get(item.listId);
      candidates.push({
        id: item.id,
        title: item.title?.trim() || "Untitled Item",
        subtitle: itemList?.title || STATUS_META[item.status]?.label,
        icon: itemList ? (
          <CollectionIcon
            name={itemList.icon}
            className="w-3.5 h-3.5"
            style={{ color: itemList.color || DEFAULT_LIST_COLOR }}
          />
        ) : (
          <FileText className="w-3.5 h-3.5 opacity-75" />
        ),
      });
    }
    return candidates;
  }, [tabs, activeTab?.id, activeTabItem?.id, listItemById, listById]);

  const splitPickerWorkspaceItems = useMemo<SplitPickerCandidate[]>(() => {
    return [...workspace.listItems]
      .filter((it) => it.id !== activeTabItem?.id)
      .sort(
        (a, b) =>
          new Date(b.updatedAt || b.createdAt).getTime() -
          new Date(a.updatedAt || a.createdAt).getTime(),
      )
      .map((item) => {
        const itemList = listById.get(item.listId);
        return {
          id: item.id,
          title: item.title?.trim() || "Untitled Item",
          subtitle: itemList?.title || STATUS_META[item.status]?.label,
          icon: itemList ? (
            <CollectionIcon
              name={itemList.icon}
              className="w-3.5 h-3.5"
              style={{ color: itemList.color || DEFAULT_LIST_COLOR }}
            />
          ) : (
            <FileText className="w-3.5 h-3.5 opacity-75" />
          ),
        };
      });
  }, [workspace.listItems, activeTabItem?.id, listById]);

  const newTabHubQuickActions = useMemo<NewTabHubQuickAction[]>(
    () => [
      {
        id: "new-list-item",
        label: "New Item",
        icon: <Plus className="w-3.5 h-3.5" />,
        accent: true,
        onTrigger: () => setTargetListPickerOpen(true),
      },
      {
        id: "new-list-collection",
        label: "New List",
        icon: <FolderPlus className="w-3.5 h-3.5" />,
        onTrigger: openCreateListModal,
      },
      {
        id: "new-list-space",
        label: "New Space",
        icon: <LayoutGrid className="w-3.5 h-3.5" />,
        onTrigger: () => setSpaceModal({ mode: "create" }),
      },
    ],
    [openCreateListModal],
  );

  const newTabHubSmartViews = useMemo<NewTabHubItem<ListsDestination>[]>(
    () => [
      {
        key: "hub-status",
        title: "Status",
        subtitle: `${smartHubCounts.status} items`,
        icon: <CheckCircle2 className="w-4 h-4" style={{ color: "var(--accent)" }} />,
        destination: {
          kind: "scope",
          scope: { kind: "smart_hub", hub: "status", selected: null },
        },
      },
      {
        key: "hub-topics",
        title: "Topics",
        subtitle: `${smartHubCounts.topics} topics`,
        icon: <Layers className="w-4 h-4" style={{ color: "var(--accent)" }} />,
        destination: {
          kind: "scope",
          scope: { kind: "smart_hub", hub: "topics", selected: null },
        },
      },
      {
        key: "hub-tags",
        title: "Tags",
        subtitle: `${smartHubCounts.tags} tags`,
        icon: <Hash className="w-4 h-4" style={{ color: "var(--accent)" }} />,
        destination: {
          kind: "scope",
          scope: { kind: "smart_hub", hub: "tags", selected: null },
        },
      },
      {
        key: "hub-provider",
        title: "Provider",
        subtitle: `${smartHubCounts.provider} providers`,
        icon: <UserRound className="w-4 h-4" style={{ color: "var(--accent)" }} />,
        destination: {
          kind: "scope",
          scope: { kind: "smart_hub", hub: "provider", selected: null },
        },
      },
      {
        key: "hub-domain",
        title: "Domains",
        subtitle: `${smartHubCounts.domain} domains`,
        icon: <Globe className="w-4 h-4" style={{ color: "var(--accent)" }} />,
        destination: {
          kind: "scope",
          scope: { kind: "smart_hub", hub: "domain", selected: null },
        },
      },
    ],
    [smartHubCounts],
  );

  const newTabHubContainers = useMemo<NewTabHubItem<ListsDestination>[]>(() => {
    const items: NewTabHubItem<ListsDestination>[] = [];
    for (const sp of activeSpaces) {
      const count = spaceMatchedCountMap.get(sp.id) || 0;
      items.push({
        key: `space-${sp.id}`,
        title: sp.name,
        subtitle: `Space · ${count} ${count === 1 ? "item" : "items"}`,
        icon: (
          <DynamicIcon
            name={resolveSpaceOrListIcon(sp.icon, "LayoutGrid")}
            className="w-4 h-4"
            style={{ color: "var(--accent)" }}
          />
        ),
        destination: { kind: "scope", scope: { kind: "space", spaceId: sp.id } },
      });
    }
    for (const { list, depth } of flattenedLists) {
      const count = listItemCountsByCollection.get(list.id) || 0;
      const parentTitle =
        depth > 0 && list.parentId
          ? listById.get(list.parentId)?.title
          : undefined;
      items.push({
        key: `list-${list.id}`,
        title: list.title,
        subtitle: parentTitle
          ? `${parentTitle} · ${count}`
          : `${count} ${count === 1 ? "item" : "items"}`,
        icon: (
          <CollectionIcon
            name={list.icon}
            className="w-4 h-4"
            style={{ color: list.color || DEFAULT_LIST_COLOR }}
          />
        ),
        destination: { kind: "scope", scope: { kind: "list", listId: list.id } },
      });
    }
    return items;
  }, [
    activeSpaces,
    spaceMatchedCountMap,
    flattenedLists,
    listItemCountsByCollection,
    listById,
  ]);

  const newTabHubRecentItems = useMemo<NewTabHubItem<ListsDestination>[]>(
    () =>
      [...workspace.listItems]
        .sort(
          (a, b) =>
            new Date(b.updatedAt || b.createdAt).getTime() -
            new Date(a.updatedAt || a.createdAt).getTime(),
        )
        .map((item) => {
          const itemList = listById.get(item.listId);
          return {
            key: `item-${item.id}`,
            title: item.title?.trim() || "Untitled Item",
            subtitle: itemList?.title || STATUS_META[item.status]?.label,
            icon: itemList ? (
              <CollectionIcon
                name={itemList.icon}
                className="w-3.5 h-3.5"
                style={{ color: itemList.color || DEFAULT_LIST_COLOR }}
              />
            ) : (
              <FileText className="w-3.5 h-3.5" />
            ),
            destination: { kind: "item", itemId: item.id },
          };
        }),
    [workspace.listItems, listById],
  );

  const emptyPickerQuickActions = useMemo<EmptyPickerQuickAction[]>(
    () => [
      {
        id: "lists-picker-new-item",
        label: "New Item",
        description: "Pick a list & add item",
        icon: <Plus className="w-4 h-4" />,
        accent: true,
        onClick: () => setTargetListPickerOpen(true),
      },
      {
        id: "lists-picker-new-list",
        label: "New List",
        description: "Create a list collection",
        icon: <FolderPlus className="w-4 h-4" />,
        onClick: openCreateListModal,
      },
      {
        id: "lists-picker-new-space",
        label: "New Space",
        description: "Group lists & rules into a hub",
        icon: <LayoutGrid className="w-4 h-4" />,
        onClick: () => setSpaceModal({ mode: "create" }),
      },
      {
        id: "lists-picker-inbox",
        label: "All Inbox",
        description: `${globalStatusCounts.inbox || 0} items`,
        icon: <Inbox className="w-4 h-4" />,
        onClick: () =>
          handleSelectScope(
            { kind: "smart", status: "inbox" },
            { newTab: true, activate: true },
          ),
      },
    ],
    [globalStatusCounts.inbox, handleSelectScope, openCreateListModal],
  );

  const emptyPickerFolders = useMemo<EmptyPickerFolderCard[]>(() => {
    const cards: EmptyPickerFolderCard[] = [];
    for (const sp of activeSpaces) {
      const count = spaceMatchedCountMap.get(sp.id) || 0;
      cards.push({
        id: `space:${sp.id}`,
        title: sp.name,
        subtitle: "Space",
        meta: `${count} ${count === 1 ? "item" : "items"}`,
        accentColor: DEFAULT_LIST_COLOR,
        icon: (
          <DynamicIcon
            name={resolveSpaceOrListIcon(sp.icon, "LayoutGrid")}
            className="w-4 h-4"
          />
        ),
        onClick: () => {
          setSearch("");
          handleSelectScope(
            { kind: "space", spaceId: sp.id },
            { newTab: true, activate: true },
          );
        },
      });
    }
    for (const { list, depth } of flattenedLists) {
      const count = listItemCountsByCollection.get(list.id) || 0;
      const parentTitle =
        depth > 0 && list.parentId
          ? listById.get(list.parentId)?.title
          : undefined;
      cards.push({
        id: list.id,
        title: list.title,
        subtitle: parentTitle,
        meta: `${count} ${count === 1 ? "item" : "items"}`,
        accentColor: list.color || DEFAULT_LIST_COLOR,
        icon: <CollectionIcon name={list.icon} className="w-4 h-4" />,
        onClick: () => {
          setSearch("");
          handleSelectScope(
            { kind: "list", listId: list.id },
            { newTab: true, activate: true },
          );
        },
      });
    }
    return cards;
  }, [
    activeSpaces,
    spaceMatchedCountMap,
    flattenedLists,
    listItemCountsByCollection,
    listById,
    handleSelectScope,
  ]);

  const emptyPickerRecents = useMemo<EmptyPickerRecentCard[]>(() => {
    return [...workspace.listItems]
      .sort(
        (a, b) =>
          new Date(b.updatedAt || b.createdAt).getTime() -
          new Date(a.updatedAt || a.createdAt).getTime(),
      )
      .slice(0, 12)
      .map((item) => {
        const itemList = listById.get(item.listId);
        const refList = isReferenceList(itemList);
        const stMeta = STATUS_META[item.status] || STATUS_META.inbox;
        const StIcon = refList ? FileText : stMeta.icon;
        return {
          id: item.id,
          title: item.title?.trim() || "Untitled Item",
          subtitle: itemList?.title || stMeta.label,
          meta: refList ? "Reference" : stMeta.chipLabel,
          icon: (
            <StIcon
              className="w-4 h-4"
              style={{ color: refList ? "var(--text-muted)" : stMeta.color }}
            />
          ),
          onClick: () =>
            handleOpenItemTab(item.id, { newTab: true, activate: true }),
        };
      });
  }, [workspace.listItems, listById, handleOpenItemTab]);

  const pickerSearchResults = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q || !showEmptyPicker) {
      return {
        spaces: [] as ListSpace[],
        lists: [] as ListCollection[],
        items: [] as ListItem[],
      };
    }
    const matchedSpaces = activeSpaces.filter(
      (sp) =>
        sp.name.toLowerCase().includes(q) ||
        (sp.description || "").toLowerCase().includes(q),
    );
    const matchedLists = flattenedLists
      .filter(({ list }) => {
        const ancestors = getListAncestors(list.id, listTreeIndex.byId)
          .map((l) => l.title)
          .join(" ")
          .toLowerCase();
        return list.title.toLowerCase().includes(q) || ancestors.includes(q);
      })
      .map(({ list }) => list);
    const matchedItems = [...workspace.listItems]
      .filter((item) => {
        const listTitle = listById.get(item.listId)?.title.toLowerCase() || "";
        const bodyHay =
          listItemBodiesMap.get(item.id)?.searchText ??
          (item.content ? item.content : item.contentPreview || "");
        return (
          item.title.toLowerCase().includes(q) ||
          getListItemProvider(item).toLowerCase().includes(q) ||
          getListItemTopics(item).some((t) => t.toLowerCase().includes(q)) ||
          (item.url || "").toLowerCase().includes(q) ||
          bodyHay.toLowerCase().includes(q) ||
          listTitle.includes(q) ||
          (item.tags || []).some((t) => t.toLowerCase().includes(q))
        );
      })
      .sort(
        (a, b) =>
          new Date(b.updatedAt || b.createdAt).getTime() -
          new Date(a.updatedAt || a.createdAt).getTime(),
      )
      .slice(0, 32);
    return { spaces: matchedSpaces, lists: matchedLists, items: matchedItems };
  }, [
    search,
    showEmptyPicker,
    activeSpaces,
    flattenedLists,
    listTreeIndex.byId,
    workspace.listItems,
    listById,
    listItemBodiesMap,
  ]);

  const renderInlineSublistsSection = () => {
    if (!currentList || !effectiveHasSublists) return null;
    const isShelfCollapsed = Boolean(
      localState.sublistShelfCollapsedByListId[currentList.id],
    );
    const toggleShelfCollapsed = () => {
      setLocalState((prev) => ({
        ...prev,
        sublistShelfCollapsedByListId: {
          ...prev.sublistShelfCollapsedByListId,
          [currentList.id]: !prev.sublistShelfCollapsedByListId[currentList.id],
        },
      }));
    };

    return (
      <section aria-label="Sublists" className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={toggleShelfCollapsed}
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
              className="text-[11px] font-semibold uppercase tracking-[0.06em] group-hover/shelf:text-[var(--text-primary)] transition-colors whitespace-nowrap"
              style={{ color: "var(--text-muted)" }}
            >
              Sublists
            </h2>
            <span
              className="text-[11px] font-mono tabular-nums"
              style={{ color: "var(--text-muted)" }}
            >
              {effectiveBaseDirectSublists.length}
            </span>
          </button>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => openCreateSublistModal(currentList)}
              className="h-6 px-2 rounded-md text-[11px] font-medium inline-flex items-center gap-1 transition-colors hover:bg-[var(--bg-surface-subtle)] cursor-pointer whitespace-nowrap shrink-0"
              style={{ color: "var(--text-secondary)" }}
            >
              <Plus className="w-3 h-3" />
              <span>New Sublist</span>
            </button>

            {!isShelfCollapsed && (canScrollShelfLeft || canScrollShelfRight) && (
              <div className="inline-flex items-center gap-0.5 ml-1">
                <button
                  type="button"
                  onClick={() =>
                    sublistShelfRef.current?.scrollBy({
                      left: -260,
                      behavior: "smooth",
                    })
                  }
                  disabled={!canScrollShelfLeft}
                  aria-label="Scroll sublists left"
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
                    sublistShelfRef.current?.scrollBy({
                      left: 260,
                      behavior: "smooth",
                    })
                  }
                  disabled={!canScrollShelfRight}
                  aria-label="Scroll sublists right"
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
            ref={sublistShelfRef}
            onScroll={updateShelfScrollState}
            className="flex gap-3 overflow-x-auto no-scrollbar scroll-smooth pb-1 snap-x"
          >
            {effectiveBaseDirectSublists.map((sub) => {
              const stats = sublistStatsMap.get(sub.id) || {
                totalItems: listItemCountsByCollection.get(sub.id) || 0,
                nestedSublists: 0,
                latestUpdatedMs: new Date(
                  sub.updatedAt || sub.createdAt,
                ).getTime(),
              };
              const updatedLabel = formatCompactDayHeading(
                toLocalDateKey(new Date(stats.latestUpdatedMs).toISOString()),
              );
              const isDropHover = sublistRowDropTargetId === sub.id;

              return (
                <div
                  key={sub.id}
                  role="button"
                  tabIndex={0}
                  onClick={(e) =>
                    handleSelectScope(
                      { kind: "list", listId: sub.id },
                      {
                        newTab: e.metaKey || e.ctrlKey,
                        activate: true,
                      },
                    )
                  }
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      handleSelectScope({ kind: "list", listId: sub.id });
                    }
                  }}
                  onMouseDown={(e) => {
                    if (e.button === 1) e.preventDefault();
                  }}
                  onAuxClick={(e) => {
                    if (e.button === 1) {
                      e.preventDefault();
                      handleSelectScope(
                        { kind: "list", listId: sub.id },
                        { newTab: true, activate: true },
                      );
                    }
                  }}
                  onDragOver={(e) => {
                    if (
                      !e.dataTransfer.types.includes(
                        "application/x-kanso-list-item-id",
                      )
                    ) {
                      return;
                    }
                    e.preventDefault();
                    e.dataTransfer.dropEffect = "move";
                    setSublistRowDropTargetId(sub.id);
                  }}
                  onDragLeave={(e) => {
                    if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                      setSublistRowDropTargetId((prev) =>
                        prev === sub.id ? null : prev,
                      );
                    }
                  }}
                  onDrop={(e) => {
                    if (
                      !e.dataTransfer.types.includes(
                        "application/x-kanso-list-item-id",
                      )
                    ) {
                      return;
                    }
                    const draggedId =
                      e.dataTransfer.getData(
                        "application/x-kanso-list-item-id",
                      ) || activeDragItemIdRef.current;
                    clearAllDragStates();
                    if (!draggedId) return;
                    e.preventDefault();
                    e.stopPropagation();
                    handleMoveItemToList(draggedId, sub.id);
                  }}
                  className={`group relative w-[228px] shrink-0 snap-start rounded-xl border p-3 flex flex-col justify-between gap-2.5 transition-colors cursor-pointer select-none hover:border-[var(--border-strong)] hover:bg-[var(--bg-surface-subtle)] ${
                    isDropHover ? "ring-2 ring-[var(--accent)]" : ""
                  }`}
                  style={{
                    backgroundColor: isDropHover
                      ? "var(--accent-soft)"
                      : "var(--bg-surface)",
                    borderColor: isDropHover
                      ? "var(--accent)"
                      : "var(--border-subtle)",
                  }}
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <CollectionIcon
                          name={sub.icon}
                          className="w-4 h-4 shrink-0"
                          style={{ color: sub.color || DEFAULT_LIST_COLOR }}
                        />
                        <span
                          className="text-[11px] truncate"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {isBookmarkList(sub)
                            ? "Bookmark"
                            : isReferenceList(sub)
                              ? "Reference"
                              : "Sublist"}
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
                      {sub.title}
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
                      {stats.totalItems}{" "}
                      {stats.totalItems === 1 ? "item" : "items"}
                      {stats.nestedSublists > 0
                        ? ` · ${stats.nestedSublists} sub`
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

  const renderFiltersPopover = () => (
    <ResponsivePopoverSheet
      isOpen={filterMenuOpen}
      onClose={() => setFilterMenuOpen(false)}
      isMobile={!isDesktop}
      title="Filters"
      ariaLabel="Filter items"
      desktopBackdrop
      desktopBackdropClassName="fixed inset-0 z-30"
      desktopClassName="absolute right-0 top-full mt-1.5 z-40 w-[320px] max-w-[calc(100vw-2rem)] rounded-2xl border p-3.5 space-y-3 max-h-[78dvh] overflow-y-auto"
      desktopStyle={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-strong)",
        boxShadow: "var(--shadow-popover)",
      }}
    >
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span
            className="text-xs font-semibold"
            style={{ color: "var(--text-primary)" }}
          >
            Filters
          </span>
          {listsFilterHasChanges && (
            <button
              type="button"
              onClick={() => {
                setLocalState((prev) => ({
                  ...prev,
                  subTab: "items",
                  statusFilter: "all",
                  tagFilter: "all",
                }));
                if (currentList && effectiveHasSublists) {
                  setIncludeNestedForScope(true);
                }
              }}
              className="text-[11px] font-medium hover:underline cursor-pointer"
              style={{ color: "var(--accent)" }}
            >
              Reset All
            </button>
          )}
        </div>

        {/* Items | Notes | Events section switch */}
        {currentList && (
          <div className="space-y-1.5">
            <span
              className="text-[11px] font-medium block"
              style={{ color: "var(--text-muted)" }}
            >
              Section
            </span>
            <div
              role="tablist"
              aria-label="List canvas sections"
              className="grid grid-cols-3 p-0.5 rounded-lg border"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <button
                type="button"
                role="tab"
                aria-selected={localState.subTab === "items"}
                onClick={() => handleSelectContextTab("items")}
                className="h-7 px-1.5 rounded-md text-[11px] font-medium inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
                style={{
                  backgroundColor:
                    localState.subTab === "items"
                      ? "var(--accent-soft)"
                      : "transparent",
                  color:
                    localState.subTab === "items"
                      ? "var(--accent)"
                      : "var(--text-secondary)",
                }}
              >
                <span>Items</span>
                <span className="font-mono tabular-nums text-[10px] opacity-75">
                  {scopeItemsAll.length}
                </span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={localState.subTab === "notes"}
                onClick={() => handleSelectContextTab("notes")}
                className="h-7 px-1.5 rounded-md text-[11px] font-medium inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
                style={{
                  backgroundColor:
                    localState.subTab === "notes"
                      ? "var(--accent-soft)"
                      : "transparent",
                  color:
                    localState.subTab === "notes"
                      ? "var(--accent)"
                      : "var(--text-secondary)",
                }}
              >
                <span>Notes</span>
                <span className="font-mono tabular-nums text-[10px] opacity-75">
                  {linkedNotes.length}
                </span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={localState.subTab === "events"}
                onClick={() => handleSelectContextTab("events")}
                className="h-7 px-1.5 rounded-md text-[11px] font-medium inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
                style={{
                  backgroundColor:
                    localState.subTab === "events"
                      ? "var(--accent-soft)"
                      : "transparent",
                  color:
                    localState.subTab === "events"
                      ? "var(--accent)"
                      : "var(--text-secondary)",
                }}
              >
                <span>Events</span>
                <span className="font-mono tabular-nums text-[10px] opacity-75">
                  {linkedEvents.length}
                </span>
              </button>
            </div>
          </div>
        )}

        {/* Root Only | All Nested */}
        {currentList && effectiveHasSublists && (
          <div
            className="pt-2.5 border-t space-y-1.5"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <span
              className="text-[11px] font-medium block"
              style={{ color: "var(--text-muted)" }}
            >
              Sublist Scope
            </span>
            <div className="grid grid-cols-2 gap-1">
              <button
                type="button"
                onClick={() => setIncludeNestedForScope(false)}
                aria-pressed={!includeNested}
                className="h-7 px-2 rounded-lg border text-[11px] font-medium cursor-pointer"
                style={{
                  backgroundColor: !includeNested
                    ? "var(--accent-soft)"
                    : "var(--bg-surface)",
                  borderColor: !includeNested
                    ? "var(--accent)"
                    : "var(--border-subtle)",
                  color: !includeNested
                    ? "var(--accent)"
                    : "var(--text-secondary)",
                }}
              >
                Root Only
              </button>
              <button
                type="button"
                onClick={() => setIncludeNestedForScope(true)}
                aria-pressed={includeNested}
                className="h-7 px-2 rounded-lg border text-[11px] font-medium cursor-pointer"
                style={{
                  backgroundColor: includeNested
                    ? "var(--accent-soft)"
                    : "var(--bg-surface)",
                  borderColor: includeNested
                    ? "var(--accent)"
                    : "var(--border-subtle)",
                  color: includeNested
                    ? "var(--accent)"
                    : "var(--text-secondary)",
                }}
              >
                All Nested
              </button>
            </div>
          </div>
        )}

        {/* Status Filter */}
        {currentList && !isResourcesScope && (
          <div
            className="pt-2.5 border-t space-y-1"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <span
              className="text-[11px] font-medium block"
              style={{ color: "var(--text-muted)" }}
            >
              Status
            </span>
            <div className="space-y-0.5">
              <button
                type="button"
                onClick={() =>
                  setLocalState((prev) => ({
                    ...prev,
                    statusFilter: "all",
                  }))
                }
                className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-xs font-medium hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                style={{
                  backgroundColor:
                    localState.statusFilter === "all"
                      ? "var(--accent-soft)"
                      : "transparent",
                  color:
                    localState.statusFilter === "all"
                      ? "var(--accent)"
                      : "var(--text-primary)",
                }}
              >
                <span>All Statuses</span>
                <span className="font-mono tabular-nums text-[11px] opacity-70">
                  {scopeItemsAll.length}
                </span>
              </button>
              {STATUS_ORDER.map((st) => {
                const sm = STATUS_META[st];
                const Icon = sm.icon;
                const active = localState.statusFilter === st;
                return (
                  <button
                    key={st}
                    type="button"
                    onClick={() =>
                      setLocalState((prev) => ({
                        ...prev,
                        statusFilter:
                          prev.statusFilter === st ? "all" : st,
                      }))
                    }
                    className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-xs font-medium hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                    style={{
                      backgroundColor: active
                        ? "var(--accent-soft)"
                        : "transparent",
                      color: active
                        ? "var(--accent)"
                        : "var(--text-primary)",
                    }}
                  >
                    <span className="inline-flex items-center gap-2 min-w-0">
                      <Icon
                        className="w-3.5 h-3.5 shrink-0"
                        style={{ color: sm.color }}
                      />
                      <span className="truncate">{sm.label}</span>
                    </span>
                    <span className="font-mono tabular-nums text-[11px] opacity-70">
                      {scopeStatusCounts[st]}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Tags Filter */}
        {scopeUniqueTags.length > 0 && (
          <div
            className="pt-2.5 border-t space-y-1.5"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <div className="flex items-center justify-between gap-2">
              <span
                className="text-[11px] font-medium"
                style={{ color: "var(--text-muted)" }}
              >
                Tags
              </span>
              {localState.tagFilter !== "all" && (
                <button
                  type="button"
                  onClick={() =>
                    setLocalState((prev) => ({
                      ...prev,
                      tagFilter: "all",
                    }))
                  }
                  className="text-[11px] font-medium hover:underline cursor-pointer"
                  style={{ color: "var(--accent)" }}
                >
                  Clear Tag
                </button>
              )}
            </div>
            <div
              className="flex items-center gap-1.5 h-7 px-2 rounded-lg border"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <Search
                className="w-3 h-3 shrink-0"
                style={{ color: "var(--text-muted)" }}
              />
              <input
                type="text"
                value={tagDropdownQuery}
                onChange={(e) => setTagDropdownQuery(e.target.value)}
                placeholder="Search Tags..."
                className="flex-1 min-w-0 bg-transparent text-xs outline-none"
                style={{ color: "var(--text-primary)" }}
              />
            </div>
            <div className="max-h-40 overflow-y-auto flex flex-wrap gap-1">
              {filteredDropdownTags.length === 0 ? (
                <div
                  className="px-2 py-1 text-[11px]"
                  style={{ color: "var(--text-muted)" }}
                >
                  No matching tags
                </div>
              ) : (
                filteredDropdownTags.map((t) => {
                  const active = localState.tagFilter === t;
                  return (
                    <button
                      key={t}
                      type="button"
                      onClick={() =>
                        setLocalState((prev) => ({
                          ...prev,
                          tagFilter: prev.tagFilter === t ? "all" : t,
                        }))
                      }
                      className="h-6 px-2 rounded-md border text-[11px] font-mono inline-flex items-center gap-1 cursor-pointer"
                      style={{
                        backgroundColor: active
                          ? "var(--accent-soft)"
                          : "var(--bg-surface)",
                        borderColor: active
                          ? "var(--accent)"
                          : "var(--border-subtle)",
                        color: active
                          ? "var(--accent)"
                          : "var(--text-secondary)",
                      }}
                    >
                      <span>#{t}</span>
                      {active && <Check className="w-2.5 h-2.5" />}
                    </button>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>
    </ResponsivePopoverSheet>
  );

  const renderDisplayPopover = () => (
    <ResponsivePopoverSheet
      isOpen={displayMenuOpen}
      onClose={() => setDisplayMenuOpen(false)}
      isMobile={!isDesktop}
      title="Display"
      ariaLabel="Display options"
      desktopBackdrop
      desktopBackdropClassName="fixed inset-0 z-30"
      desktopClassName="absolute right-0 top-full mt-1.5 z-40 w-[344px] max-w-[calc(100vw-2rem)] rounded-2xl border p-2.5 max-h-[76dvh] overflow-y-auto"
      desktopStyle={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-strong)",
        boxShadow: "var(--shadow-popover)",
      }}
    >
      <ListsDisplayTabsPanel
        isDesktop={isDesktop}
        isSmartScope={isSmartScope}
        hideStatusControls={isResourcesScope}
        isBookTrackingList={isBookTrackingScope}
        hasSublists={effectiveHasSublists}
        includeNested={includeNested}
        onChangeIncludeNested={setIncludeNestedForScope}
        viewMode={effectiveDisplayMode}
        boardBy={effectiveBoardBy}
        onChangeBoardBy={(mode) =>
          setLocalState((prev) => ({
            ...prev,
            boardByByScope: {
              ...prev.boardByByScope,
              [scopeKey]: mode,
            },
          }))
        }
        cardStyle={activeCardStyle}
        gridColumns={activeLayout.gridColumns}
        colorCardsByStatus={Boolean(activeLayout.colorCardsByStatus)}
        truncateTitles={prefs.truncateTitles}
        groupBy={effectiveGroupBy}
        thenBy={effectiveThenBy}
        sortBy={activeLayout.sortBy}
        statusFilter={localState.statusFilter}
        tagFilter={localState.tagFilter}
        uniqueTags={scopeUniqueTags}
        statusOptions={STATUS_ORDER.map((st) => ({
          id: st,
          label: STATUS_META[st].label,
          count: scopeStatusCounts[st],
        }))}
        visibility={activeItemVisibility}
        canOrganizeGroups={
          Boolean(activeOrganizeKind) && organizeEntries.length > 0
        }
        onOpenOrganizeGroups={() => {
          setDisplayMenuOpen(false);
          setOrganizeGroupsOpen(true);
        }}
        collapsibleGroupCount={collapsibleGroupKeys.length}
        areAllGroupsCollapsed={areAllGroupsCollapsed}
        onToggleCollapseAllGroups={handleToggleCollapseAllGroups}
        onChangeViewMode={(vm) => updateActiveLayout({ viewMode: vm })}
        onChangeCardStyle={(cs) => updateActiveLayout({ cardStyle: cs })}
        onChangeGridColumns={(cols) =>
          updateActiveLayout({ gridColumns: cols })
        }
        onToggleColorCardsByStatus={() =>
          updateActiveLayout({
            colorCardsByStatus: !activeLayout.colorCardsByStatus,
          })
        }
        onChangeTruncateTitles={(truncate) =>
          setPrefs((prev) => ({ ...prev, truncateTitles: truncate }))
        }
        onChangeGroupBy={(gb) => updateActiveLayout({ groupBy: gb })}
        onChangeThenBy={(tb) => updateActiveLayout({ thenBy: tb })}
        onChangeSortBy={(sb) => updateActiveLayout({ sortBy: sb })}
        onChangeStatusFilter={(st) =>
          setLocalState((prev) => ({ ...prev, statusFilter: st }))
        }
        onChangeTagFilter={(tag) =>
          setLocalState((prev) => ({ ...prev, tagFilter: tag }))
        }
        onToggleVisibility={toggleItemVisibility}
        onChangeUrlDisplay={setItemUrlDisplay}
        onResetVisibility={resetItemVisibility}
        onResetLayout={handleResetLayout}
        onResetOrganize={handleResetOrganize}
        onResetFilters={() =>
          setLocalState((prev) => ({
            ...prev,
            statusFilter: "all",
            tagFilter: "all",
          }))
        }
        onResetAll={handleResetDisplayAll}
      />
    </ResponsivePopoverSheet>
  );

  return (
    <div
      className="h-full flex-1 min-h-0 lg:h-dvh flex overflow-hidden overscroll-none"
      style={{ backgroundColor: "var(--bg-canvas)" }}
    >
      {/* Desktop Resizable/Collapsible Left Sidebar */}
      <ListsLeftSidebar
        lists={activeLists}
        spaces={activeSpaces}
        listItemCounts={listItemCountsByCollection}
        directListItemCounts={directListItemCountsByCollection}
        spaceMatchedCountMap={spaceMatchedCountMap}
        globalStatusCounts={globalStatusCounts}
        smartHubCounts={smartHubCounts}
        statusOrder={STATUS_ORDER}
        statusMeta={STATUS_META}
        scope={scope}
        isScopeActiveOnCanvas={isScopeActiveOnCanvas}
        sidebarWidth={localState.sidebarWidth}
        isCollapsedDesktop={localState.sidebarCollapsedDesktop}
        sectionsCollapsed={localState.sidebarSectionsCollapsed}
        expandedListIds={localState.expandedListIds}
        onToggleExpandList={(listId) =>
          setLocalState((prev) => ({
            ...prev,
            expandedListIds: {
              ...prev.expandedListIds,
              [listId]: !prev.expandedListIds[listId],
            },
          }))
        }
        onExpandAllLists={handleExpandAllLists}
        onCollapseAllLists={handleCollapseAllLists}
        onToggleSection={(section) =>
          setLocalState((prev) => ({
            ...prev,
            sidebarSectionsCollapsed: {
              ...prev.sidebarSectionsCollapsed,
              [section]: !prev.sidebarSectionsCollapsed[section],
            },
          }))
        }
        onOpenQuickSwitcher={() => setQuickSwitcherOpen(true)}
        onOpenSettings={() => {
          setDisplayMenuOpen(false);
          setGlobalDisplayOpen(true);
        }}
        onOpenDisplayGrid={() => {
          if (typeof window !== "undefined" && window.innerWidth < 1024) {
            setMobileFilterOpen(true);
            return;
          }
          if (localState.subTab !== "items") handleSelectContextTab("items");
          setFilterMenuOpen(false);
          setDisplayMenuOpen((o) => !o);
        }}
        onSidebarWidthChange={(w) =>
          setLocalState((prev) => ({ ...prev, sidebarWidth: w }))
        }
        onSelectScope={handleSelectScope}
        onCreateList={openCreateListModal}
        onCreateSublist={openCreateSublistModal}
        onRenameList={(listId, title) => updateList(listId, { title })}
        onUpdateListAppearance={(listId, patch) => updateList(listId, patch)}
        onEditList={(list) =>
          setListModal({
            mode: "edit",
            list,
            title: list.title,
            icon: list.icon,
            color: list.color || DEFAULT_LIST_COLOR,
            listType: normalizeListCollectionType(list.listType),
            parentId: list.parentId ?? null,
          })
        }
        onDeleteList={(list) => setDeleteTargetList(list)}
        onReorderList={reorderLists}
        onCreateSpace={() => setSpaceModal({ mode: "create" })}
        onEditSpace={(sp) => setSpaceModal({ mode: "edit", space: sp })}
        onDeleteSpace={handleDeleteSpace}
        onReorderSpace={reorderListSpaces}
        onAddItemToSpace={handleAddItemToSpace}
        onMoveItemToList={handleMoveItemToList}
        onChangeItemStatus={handleChangeItemStatus}
        activeDragItemIdRef={activeDragItemIdRef}
        onClearAllDragStates={clearAllDragStates}
      />

      {/* Main Lists Workspace Column */}
      <div className="flex-1 min-w-0 h-full flex flex-col overflow-hidden">
      <SingleTabStrip
        ariaLabel="Open lists tabs"
        tabs={singleTabDisplayItems}
        activeTabId={activeTab?.id ?? null}
        desktopSidebarCollapsed={localState.sidebarCollapsedDesktop}
        onToggleDesktopSidebar={() =>
          setLocalState((prev) => ({
            ...prev,
            sidebarCollapsedDesktop: !prev.sidebarCollapsedDesktop,
          }))
        }
        mobileTitle={
          showEmptyPicker
            ? "Lists"
            : activeTabItem
              ? activeTabItem.title?.trim() || "Untitled Item"
              : listsScopeTitle
        }
        onOpenMobileTreeDrawer={() => setMobileTreeDrawerOpen(true)}
        onOpenSearch={() => setQuickSwitcherOpen(true)}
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
          if (dest?.kind === "scope") {
            setOverviewScope(dest.scope);
            setSplitItemId(null);
          }
        }}
        onCloseTab={handleCloseTab}
        onCloseOtherTabs={handleCloseOtherTabs}
        onCloseAllTabs={handleCloseAllTabs}
        onDuplicateTab={handleDuplicateTab}
        onReorderTabs={handleReorderSingleTabs}
        onOpenNewTabHub={() => setNewTabHubOpen(true)}
        onToggleSplitTab={handleToggleSplitTab}
        tabSheetTitle="Lists Tabs"
      />

      {/* ================= UNIFIED ELEVATED HEADER BLOCK ================= */}
      {!showEmptyPicker && !activeTabItem && (
        <UnifiedViewHeaderBlock>
          {/* Row 1: Title + Mode Switcher | Display | Filter | Inspector | Overflow | Primary CTA */}
          <header className="flex flex-wrap items-center justify-between gap-2 py-2.5">
            {currentSpace && currentSpaceResolved ? (
              <>
                <div className="flex items-start gap-2.5 min-w-0 flex-1">
                  <MobileNavDrawerTrigger />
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
                      name={resolveSpaceOrListIcon(
                        currentSpace.icon,
                        "LayoutGrid",
                      )}
                      className="w-[17px] h-[17px]"
                    />
                  </span>
                  <div className="min-w-0 space-y-0.5">
                    <h1 className="font-display text-lg sm:text-[20px] font-semibold tracking-tight leading-tight truncate">
                      {currentSpace.name}
                    </h1>
                    <div
                      className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11.5px] leading-snug"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {currentSpace.description && (
                        <>
                          <span
                            className="truncate max-w-[260px] sm:max-w-md"
                            style={{ color: "var(--text-secondary)" }}
                            title={currentSpace.description}
                          >
                            {currentSpace.description}
                          </span>
                          <span aria-hidden="true">·</span>
                        </>
                      )}
                      <span className="font-mono tabular-nums whitespace-nowrap">
                        {currentSpaceResolved.includedLists.length}{" "}
                        {currentSpaceResolved.includedLists.length === 1
                          ? "list"
                          : "lists"}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums whitespace-nowrap">
                        {currentSpaceResolved.allMatchedItems.length}{" "}
                        {currentSpaceResolved.allMatchedItems.length === 1
                          ? "item"
                          : "items"}
                      </span>
                      {currentSpaceResolved.pinnedStripItems.length > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums whitespace-nowrap">
                            {currentSpaceResolved.pinnedStripItems.length} pinned
                          </span>
                        </>
                      )}
                      {currentSpaceResolved.hasDynamicRules && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span
                            className="inline-flex items-center gap-1 whitespace-nowrap"
                            style={{ color: "var(--accent)" }}
                          >
                            <Sparkles className="w-3 h-3 shrink-0" />
                            <span>
                              {[
                                ...(currentSpace.filterStatuses || []).map(
                                  (s) => STATUS_META[s]?.chipLabel || s,
                                ),
                                ...(currentSpace.filterTags || []).map(
                                  (t) => `#${t}`,
                                ),
                              ].join(", ")}
                            </span>
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0 flex-wrap justify-end">
                  <button
                    type="button"
                    onClick={() =>
                      setSpaceModal({ mode: "edit", space: currentSpace })
                    }
                    aria-label={`Edit ${currentSpace.name} Space`}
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

                  {renderInspectorHeaderControl()}

                  <button
                    type="button"
                    onClick={handleCreateDirectItem}
                    className="h-8 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                    style={{
                      backgroundColor: "var(--accent)",
                      color: "var(--accent-fg)",
                    }}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>New Item</span>
                  </button>
                </div>
              </>
            ) : currentList ? (
              <>
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <MobileNavDrawerTrigger />
                  <div className="relative shrink-0">
                    <button
                      type="button"
                      onClick={() => setHeaderIconPickerOpen((o) => !o)}
                      aria-label="Change list icon"
                      title="Change icon"
                      className="h-8 w-8 rounded-lg flex items-center justify-center transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
                      style={{
                        backgroundColor: headerIconPickerOpen
                          ? "var(--bg-surface-hover)"
                          : "transparent",
                        color: currentList.color || DEFAULT_LIST_COLOR,
                      }}
                    >
                      <CollectionIcon
                        name={currentList.icon}
                        className="w-4.5 h-4.5"
                      />
                    </button>
                    <IconPickerPopover
                      open={headerIconPickerOpen}
                      value={currentList.icon}
                      onChange={(nextIcon) =>
                        updateList(currentList.id, { icon: nextIcon })
                      }
                      onClose={() => setHeaderIconPickerOpen(false)}
                      accentColor={currentList.color || DEFAULT_LIST_COLOR}
                      title="List Icon"
                    />
                  </div>

                  <div className="min-w-0 flex-1">

                    <div className="flex items-center gap-2 min-w-0">
                      {editingHeaderListId === currentList.id ? (
                        <span className="relative inline-grid items-center min-w-0 max-w-full font-display text-lg sm:text-[20px] font-semibold tracking-tight leading-tight">
                          <span
                            aria-hidden="true"
                            className="min-w-0 whitespace-pre invisible pointer-events-none select-none overflow-hidden"
                          >
                            {editingHeaderTitle || "Untitled"}
                          </span>
                          <input
                            type="text"
                            value={editingHeaderTitle}
                            autoFocus
                            onFocus={(e) => e.currentTarget.select()}
                            onChange={(e) =>
                              setEditingHeaderTitle(e.target.value)
                            }
                            onBlur={() => commitHeaderListRename(currentList)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                commitHeaderListRename(currentList);
                              } else if (e.key === "Escape") {
                                e.preventDefault();
                                e.stopPropagation();
                                setEditingHeaderListId(null);
                              }
                            }}
                            placeholder="Untitled"
                            aria-label="List title"
                            className="absolute inset-0 w-full h-full appearance-none font-display text-lg sm:text-[20px] font-semibold tracking-tight leading-tight bg-transparent border-0 ring-0 focus:ring-0 focus:outline-none focus-visible:outline-none outline-none p-0 m-0"
                            style={{ color: "var(--text-primary)" }}
                          />
                        </span>
                      ) : (
                        <h1
                          onClick={() => {
                            setEditingHeaderListId(currentList.id);
                            setEditingHeaderTitle(currentList.title);
                          }}
                          title="Click to rename list"
                          className="font-display text-lg sm:text-[20px] font-semibold tracking-tight leading-tight truncate cursor-text"
                        >
                          {currentList.title}
                        </h1>
                      )}
                      {isResourcesScope && (
                        <span
                          className="text-[11px] font-medium whitespace-nowrap shrink-0"
                          style={{ color: "var(--text-muted)" }}
                        >
                          · Reference
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Right: Mode Switcher + Display + Filter + Inspector + Overflow + + New Item */}
                <div className="flex items-center gap-1.5 shrink-0 flex-wrap justify-end">
                  {/* Mobile Display Trigger */}
                  <DisplayDotButton
                    label="Display"
                    isOpen={mobileFilterOpen}
                    hasChanges={false}
                    onClick={() => setMobileFilterOpen(true)}
                    className="lg:hidden"
                  />

                  {/* Desktop Display Trigger */}
                  <div className="hidden lg:block relative">
                    <DisplayDotButton
                      label="Display"
                      isOpen={displayMenuOpen}
                      hasChanges={false}
                      onClick={() => {
                        setDisplayMenuOpen((o) => !o);
                        setFilterMenuOpen(false);
                        setStatusDropdownOpen(false);
                        setTagDropdownOpen(false);
                      }}
                    />
                    {renderDisplayPopover()}
                  </div>

                  {/* Unified Filter Popover (Items|Notes|Events + Sublist Scope + Status + Tags) */}
                  <div className="relative">
                    <DisplayDotButton
                      label="Filters"
                      icon={ListFilter}
                      isOpen={filterMenuOpen}
                      hasChanges={listsFilterHasChanges}
                      onClick={() => {
                        setFilterMenuOpen((o) => !o);
                        setDisplayMenuOpen(false);
                        setTagDropdownQuery("");
                      }}
                    />
                    {renderFiltersPopover()}
                  </div>

                  {renderInspectorHeaderControl()}

                  {/* Overflow Menu: New Sublist, Edit List, Delete List */}
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setHeaderMenuOpen((o) => !o)}
                      aria-expanded={headerMenuOpen}
                      aria-haspopup="menu"
                      title="List actions"
                      aria-label="List actions"
                      className="h-8 w-8 rounded-lg border inline-flex items-center justify-center transition-colors hover:bg-[var(--bg-surface-subtle)] cursor-pointer shrink-0"
                      style={{
                        backgroundColor: headerMenuOpen
                          ? "var(--bg-surface-subtle)"
                          : "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-secondary)",
                      }}
                    >
                      <MoreHorizontal className="w-4 h-4" />
                    </button>

                    <ResponsivePopoverSheet
                      isOpen={headerMenuOpen}
                      onClose={() => setHeaderMenuOpen(false)}
                      isMobile={!isDesktop}
                      title="List Actions"
                      ariaLabel="List actions"
                      desktopRole="menu"
                      desktopBackdrop
                      desktopBackdropClassName="fixed inset-0 z-30"
                      desktopClassName="absolute right-0 top-9 z-40 w-48 rounded-xl border p-1 space-y-0.5"
                      desktopStyle={{
                        backgroundColor: "var(--bg-elevated)",
                        borderColor: "var(--border-strong)",
                        boxShadow: "var(--shadow-popover)",
                      }}
                    >
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setHeaderMenuOpen(false);
                              openCreateSublistModal(currentList);
                            }}
                            className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-left hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                            style={{ color: "var(--text-primary)" }}
                          >
                            <FolderPlus className="w-3.5 h-3.5 opacity-75" />
                            <span>New Sublist</span>
                          </button>

                          {isBookTrackingListTitle(currentList.title) && (
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setHeaderMenuOpen(false);
                                setImportBooksTargetList(currentList);
                              }}
                              className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-left hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                              style={{ color: "var(--text-primary)" }}
                            >
                              <BookOpen className="w-3.5 h-3.5 opacity-75" />
                              <span>Import from Library</span>
                            </button>
                          )}

                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setHeaderMenuOpen(false);
                              setListModal({
                                mode: "edit",
                                list: currentList,
                                title: currentList.title,
                                icon: currentList.icon,
                                color: currentList.color || DEFAULT_LIST_COLOR,
                                listType: normalizeListCollectionType(
                                  currentList.listType,
                                ),
                                parentId: currentList.parentId ?? null,
                              });
                            }}
                            className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-left hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                            style={{ color: "var(--text-primary)" }}
                          >
                            <Pencil className="w-3.5 h-3.5 opacity-75" />
                            <span>Edit List</span>
                          </button>

                          <div
                            className="my-1 border-t"
                            style={{ borderColor: "var(--border-subtle)" }}
                          />

                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setHeaderMenuOpen(false);
                              setDeleteTargetList(currentList);
                            }}
                            className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-left hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                            style={{ color: "var(--danger)" }}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Delete List</span>
                          </button>
                    </ResponsivePopoverSheet>
                  </div>

                  <button
                    type="button"
                    onClick={handleCreateDirectItem}
                    className="h-8 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                    style={{
                      backgroundColor: "var(--accent)",
                      color: "var(--accent-fg)",
                    }}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>New Item</span>
                  </button>
                </div>
              </>
            ) : activeSmartMeta && SmartHeaderIcon ? (
              <>
                <div className="flex items-center gap-2 min-w-0">
                  <MobileNavDrawerTrigger />
                  <span
                    className="h-8 w-8 rounded-xl flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: "var(--bg-surface-subtle)",
                      color: activeSmartMeta.color,
                    }}
                  >
                    <SmartHeaderIcon className="w-4 h-4" />
                  </span>
                  <div className="flex items-baseline gap-2 min-w-0">
                    <h1 className="font-display text-lg sm:text-[20px] font-semibold tracking-tight leading-tight truncate">
                      {activeSmartMeta.label}
                    </h1>
                    {activeSmartHub && (
                      <button
                        type="button"
                        onClick={() => setMobileHubDrawerOpen((v) => !v)}
                        className="lg:hidden h-6 px-2 rounded-md border text-[11px] font-medium cursor-pointer shrink-0"
                        style={{
                          backgroundColor: mobileHubDrawerOpen
                            ? "var(--accent-soft)"
                            : "var(--bg-surface)",
                          borderColor: mobileHubDrawerOpen
                            ? "var(--accent)"
                            : "var(--border-subtle)",
                          color: mobileHubDrawerOpen
                            ? "var(--accent)"
                            : "var(--text-secondary)",
                        }}
                      >
                        Browse
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0 flex-wrap justify-end">
                  <DisplayDotButton
                    label="Display"
                    isOpen={mobileFilterOpen}
                    hasChanges={false}
                    onClick={() => setMobileFilterOpen(true)}
                    className="lg:hidden"
                  />
                  <div className="hidden lg:block relative">
                    <DisplayDotButton
                      label="Display"
                      isOpen={displayMenuOpen}
                      hasChanges={false}
                      onClick={() => {
                        setDisplayMenuOpen((o) => !o);
                        setFilterMenuOpen(false);
                      }}
                    />
                    {renderDisplayPopover()}
                  </div>
                  <div className="relative">
                    <DisplayDotButton
                      label="Filters"
                      icon={ListFilter}
                      isOpen={filterMenuOpen}
                      hasChanges={listsFilterHasChanges}
                      onClick={() => {
                        setFilterMenuOpen((o) => !o);
                        setDisplayMenuOpen(false);
                        setTagDropdownQuery("");
                      }}
                    />
                    {renderFiltersPopover()}
                  </div>
                  {renderInspectorHeaderControl()}
                  <button
                    type="button"
                    onClick={handleCreateDirectItem}
                    className="h-8 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                    style={{
                      backgroundColor: "var(--accent)",
                      color: "var(--accent-fg)",
                    }}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>New Item</span>
                  </button>
                </div>
              </>
            ) : (
              <div className="flex items-center justify-between w-full gap-2">
                <div className="flex items-center gap-2">
                  <MobileNavDrawerTrigger />
                  <h1 className="font-display text-lg sm:text-[20px] font-semibold tracking-tight leading-tight">
                    Lists
                  </h1>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setQuickSwitcherOpen(true)}
                    title="Master Search (Ctrl+K)"
                    aria-label="Master Search"
                    className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors hover:bg-[var(--bg-surface-subtle)] cursor-pointer whitespace-nowrap shrink-0"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-secondary)",
                    }}
                  >
                    <Search className="w-3.5 h-3.5" />
                    <span className="font-mono text-[10px] opacity-75">
                      Ctrl+K
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={openCreateListModal}
                    className="h-8 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                    style={{
                      backgroundColor: "var(--accent)",
                      color: "var(--accent-fg)",
                    }}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>New List</span>
                  </button>
                </div>
              </div>
            )}
          </header>

          {/* Row 2: Unified Breadcrumb Trail (left) + Compact Search (right) — hidden in Split Mode */}
          {!isItemsSplitView && (currentList || isSmartScope || currentSpace) && (
            <UnifiedHeaderBreadcrumbRow
              ariaLabel="Lists Breadcrumb"
              search={
                currentList || isSmartScope ? (
                  <ExpandableRowSearch
                    value={search}
                    onChange={setSearch}
                    placeholder="Search lists..."
                    ariaLabel="Search items in view"
                  />
                ) : undefined
              }
            >
              {currentSpace ? (
                <>
                  <span
                    className="font-medium shrink-0"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    Spaces
                  </span>
                  <ChevronRight
                    className="w-3.5 h-3.5 shrink-0 opacity-60"
                    style={{ color: "var(--text-muted)" }}
                  />
                  <span
                    className="font-semibold truncate max-w-[320px] sm:max-w-[460px]"
                    style={{ color: "var(--text-primary)" }}
                  >
                    {currentSpace.name}
                  </span>
                </>
              ) : currentList ? (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      handleSelectScope({ kind: "smart", status: "inbox" })
                    }
                    className="font-medium hover:underline cursor-pointer shrink-0"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    Lists
                  </button>
                  {currentAncestors.map((anc, idx) => {
                    const isLast =
                      idx === currentAncestors.length - 1 &&
                      localState.subTab === "items";
                    return (
                      <React.Fragment key={anc.id}>
                        <ChevronRight
                          className="w-3.5 h-3.5 shrink-0 opacity-60"
                          style={{ color: "var(--text-muted)" }}
                        />
                        {isLast ? (
                          <span
                            className="font-semibold truncate max-w-[260px] sm:max-w-[420px]"
                            style={{ color: "var(--text-primary)" }}
                            title={anc.title}
                          >
                            {anc.title}
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              handleSelectScope({
                                kind: "list",
                                listId: anc.id,
                              })
                            }
                            className="hover:underline cursor-pointer truncate max-w-[200px] sm:max-w-[280px]"
                            style={{ color: "var(--text-secondary)" }}
                            title={anc.title}
                          >
                            {anc.title}
                          </button>
                        )}
                      </React.Fragment>
                    );
                  })}
                  {localState.subTab !== "items" && (
                    <>
                      <ChevronRight
                        className="w-3.5 h-3.5 shrink-0 opacity-60"
                        style={{ color: "var(--text-muted)" }}
                      />
                      <span
                        className="font-semibold capitalize"
                        style={{ color: "var(--text-primary)" }}
                      >
                        {localState.subTab}
                      </span>
                    </>
                  )}
                </>
              ) : activeSmartMeta ? (
                <>
                  <span
                    className="font-medium shrink-0"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    Smart Views
                  </span>
                  <ChevronRight
                    className="w-3.5 h-3.5 shrink-0 opacity-60"
                    style={{ color: "var(--text-muted)" }}
                  />
                  <span
                    className="font-semibold truncate max-w-[280px] sm:max-w-[420px]"
                    style={{ color: "var(--text-primary)" }}
                  >
                    {activeSmartMeta.label}
                  </span>
                </>
              ) : null}
            </UnifiedHeaderBreadcrumbRow>
          )}


        </UnifiedViewHeaderBlock>
      )}

      {/* ================= FULL-HEIGHT SPLIT BODY ================= */}
      {!showEmptyPicker && activeTabItem ? (
        <div className="flex-1 min-h-0 flex overflow-hidden">
          <div
            className={`flex-1 min-w-0 min-h-0 flex overflow-hidden ${
              splitTabItem
                ? "grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-[var(--border-subtle)]"
                : ""
            }`}
          >
            <ListItemTabEditor
              key={activeTabItem.id}
              item={activeTabItem}
              lists={activeLists}
              linkedPaneOpenDesktop={prefs.splitOpen}
              isSplitView={Boolean(splitTabItem)}
              splitPickerOpenTabs={splitPickerOpenTabs}
              splitPickerWorkspaceItems={splitPickerWorkspaceItems}
              onSelectSplitTarget={handleSelectSplitItem}
              onCloseSplitPane={() => setSplitItemId(null)}
              onOpenQuickSwitcher={() => setQuickSwitcherOpen(true)}
              onToggleDesktopLinkedPane={() =>
                setPrefs((p) => ({ ...p, splitOpen: !p.splitOpen }))
              }
              onSelectParentListHome={(targetListId) =>
                handleSelectScope({ kind: "list", listId: targetListId })
              }
              playLaunchRequest={studyPlayLaunchRequest}
              onJumpToBookLocation={onJumpToBookLocation}
              onJumpToNote={onJumpToNote}
              onItemDeleted={(deletedId) =>
                setSplitItemId((p) => (p === deletedId ? null : p))
              }
            />

            {splitTabItem && (
              <ListItemTabEditor
                key={`split:${splitTabItem.id}`}
                item={splitTabItem}
                lists={activeLists}
                linkedPaneOpenDesktop={prefs.splitOpen}
                isSplitView
                isSecondaryPane
                onCloseSplitPane={() => setSplitItemId(null)}
                onToggleDesktopLinkedPane={() =>
                  setPrefs((p) => ({ ...p, splitOpen: !p.splitOpen }))
                }
                onSelectParentListHome={(targetListId) =>
                  handleSelectScope({ kind: "list", listId: targetListId })
                }
                playLaunchRequest={studyPlayLaunchRequest}
                onJumpToBookLocation={onJumpToBookLocation}
                onJumpToNote={onJumpToNote}
                onItemDeleted={(deletedId) =>
                  setSplitItemId((p) => (p === deletedId ? null : p))
                }
              />
            )}
          </div>

          {/* DESKTOP RIGHT SPLIT PANE (Item Tab Active: Inspector hidden, Linked Notes & Events toggleable) */}
          {splitVisible && linkedContextList && (
            <aside
              aria-label="Linked notes and events"
              className="hidden lg:flex lg:flex-col w-80 xl:w-[400px] shrink-0 border-l overflow-hidden"
              style={{
                borderColor: "var(--border-subtle)",
                backgroundColor: "var(--bg-canvas)",
              }}
            >
              <div
                className="shrink-0 flex items-center justify-between gap-2 px-4 py-2 border-b"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <span
                  className="text-xs font-semibold truncate"
                  style={{ color: "var(--text-primary)" }}
                >
                  Linked · {linkedContextList.title}
                </span>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => setAttachModalKind(localState.contextTab)}
                    title="Attach existing note or event"
                    className="h-7 px-2 rounded-lg border text-xs font-medium inline-flex items-center gap-1 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-secondary)",
                    }}
                  >
                    <Link2 className="w-3 h-3" />
                    <span>Attach</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      localState.contextTab === "notes"
                        ? onOpenDetail({
                            mode: "note",
                            draft: {
                              type: "note",
                              title: "",
                              listIds: [linkedContextList.id],
                            },
                          })
                        : onOpenDetail({
                            mode: "event",
                            draft: {
                              type: "event",
                              title: "",
                              listIds: [linkedContextList.id],
                            },
                          })
                    }
                    className="h-7 px-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                    style={{
                      backgroundColor: "var(--accent)",
                      color: "var(--accent-fg)",
                    }}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>
                      {localState.contextTab === "notes" ? "Note" : "Event"}
                    </span>
                  </button>
                </div>
              </div>

              <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
                <div
                  className="px-4 py-2 border-b flex items-center gap-1.5 shrink-0"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <button
                    type="button"
                    onClick={() =>
                      setLocalState((prev) => ({
                        ...prev,
                        contextTab: "notes",
                      }))
                    }
                    className="h-7 px-2.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                    style={{
                      backgroundColor:
                        localState.contextTab === "notes"
                          ? "var(--accent-soft)"
                          : "transparent",
                      color:
                        localState.contextTab === "notes"
                          ? "var(--accent)"
                          : "var(--text-secondary)",
                    }}
                  >
                    <span>Notes</span>
                    <span className="tabular-nums text-[11px] opacity-75">
                      {linkedNotes.length}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setLocalState((prev) => ({
                        ...prev,
                        contextTab: "events",
                      }))
                    }
                    className="h-7 px-2.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                    style={{
                      backgroundColor:
                        localState.contextTab === "events"
                          ? "var(--accent-soft)"
                          : "transparent",
                      color:
                        localState.contextTab === "events"
                          ? "var(--accent)"
                          : "var(--text-secondary)",
                    }}
                  >
                    <span>Events</span>
                    <span className="tabular-nums text-[11px] opacity-75">
                      {linkedEvents.length}
                    </span>
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto px-4 py-3.5">
                  {localState.contextTab === "notes"
                    ? renderLinkedNotesContent(true)
                    : renderLinkedEventsContent()}
                </div>
              </div>
            </aside>
          )}
        </div>
      ) : showEmptyPicker ? (
        <EmptyTabsPickerPage
          title="Lists"
          subtitle={`${activeLists.length} ${
            activeLists.length === 1 ? "list" : "lists"
          } · ${workspace.listItems.length} ${
            workspace.listItems.length === 1 ? "item" : "items"
          }`}
          icon={<ListIcon className="w-5 h-5" />}
          searchSlot={
            <div
              className="flex items-center gap-2 h-11 px-3 rounded-xl border w-full"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <Search
                className="w-4 h-4 shrink-0"
                style={{ color: "var(--accent)" }}
              />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search spaces, lists, tags, or items..."
                className="flex-1 min-w-0 bg-transparent text-xs sm:text-sm outline-none"
                style={{ color: "var(--text-primary)" }}
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  aria-label="Clear search"
                  className="h-7 w-7 flex items-center justify-center rounded-md hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
                  style={{ color: "var(--text-muted)" }}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setQuickSwitcherOpen(true)}
                title="Master Search (Ctrl+K)"
                className="hidden sm:inline-flex h-6 px-2 rounded border text-[11px] font-mono items-center gap-1 transition-colors hover:bg-[var(--bg-surface-subtle)] cursor-pointer shrink-0"
                style={{
                  backgroundColor: "var(--bg-canvas)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-muted)",
                }}
              >
                <span>Ctrl+K</span>
              </button>
            </div>
          }
          isSearching={Boolean(search.trim())}
          searchResultsContent={
            <div className="space-y-5">
              {pickerSearchResults.spaces.length > 0 && (
                <section aria-label="Matching spaces" className="space-y-2">
                  <h2
                    className="text-[11px] font-semibold uppercase tracking-wider px-0.5"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Spaces ({pickerSearchResults.spaces.length})
                  </h2>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
                    {pickerSearchResults.spaces.map((sp) => {
                      const count = spaceMatchedCountMap.get(sp.id) || 0;
                      return (
                        <button
                          key={sp.id}
                          type="button"
                          onClick={() => {
                            setSearch("");
                            handleSelectScope(
                              { kind: "space", spaceId: sp.id },
                              { newTab: true, activate: true },
                            );
                          }}
                          className="rounded-xl border p-3 text-left transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer flex items-center gap-2.5 min-w-0"
                          style={{
                            backgroundColor: "var(--bg-surface)",
                            borderColor: "var(--border-subtle)",
                          }}
                        >
                          <DynamicIcon
                            name={resolveSpaceOrListIcon(sp.icon, "LayoutGrid")}
                            className="w-4 h-4 shrink-0"
                            style={{ color: "var(--accent)" }}
                          />
                          <div className="min-w-0">
                            <div className="text-xs font-semibold truncate">
                              {sp.name}
                            </div>
                            <div
                              className="text-[11px] font-mono tabular-nums"
                              style={{ color: "var(--text-muted)" }}
                            >
                              {count} {count === 1 ? "item" : "items"}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}

              {pickerSearchResults.lists.length > 0 && (
                <section aria-label="Matching lists" className="space-y-2">
                  <h2
                    className="text-[11px] font-semibold uppercase tracking-wider px-0.5"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Lists ({pickerSearchResults.lists.length})
                  </h2>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
                    {pickerSearchResults.lists.map((list) => {
                      const count = listItemCountsByCollection.get(list.id) || 0;
                      return (
                        <button
                          key={list.id}
                          type="button"
                          onClick={() => {
                            setSearch("");
                            handleSelectScope(
                              { kind: "list", listId: list.id },
                              { newTab: true, activate: true },
                            );
                          }}
                          className="rounded-xl border p-3 text-left transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer flex items-center gap-2.5 min-w-0"
                          style={{
                            backgroundColor: "var(--bg-surface)",
                            borderColor: "var(--border-subtle)",
                          }}
                        >
                          <CollectionIcon
                            name={list.icon}
                            className="w-4 h-4 shrink-0"
                            style={{ color: list.color || DEFAULT_LIST_COLOR }}
                          />
                          <div className="min-w-0">
                            <div className="text-xs font-semibold truncate">
                              {list.title}
                            </div>
                            <div
                              className="text-[11px] font-mono tabular-nums"
                              style={{ color: "var(--text-muted)" }}
                            >
                              {count} {count === 1 ? "item" : "items"}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}

              <section aria-label="Matching items" className="space-y-2">
                <h2
                  className="text-[11px] font-semibold uppercase tracking-wider px-0.5"
                  style={{ color: "var(--text-muted)" }}
                >
                  Items ({pickerSearchResults.items.length})
                </h2>
                {pickerSearchResults.items.length === 0 ? (
                  <div
                    className="rounded-2xl border border-dashed px-4 py-14 text-center text-xs"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-muted)",
                    }}
                  >
                    No items match &ldquo;{search.trim()}&rdquo;.
                  </div>
                ) : (
                  <div
                    className="rounded-xl border overflow-hidden divide-y divide-[var(--border-subtle)]"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    {pickerSearchResults.items.map((item) => {
                      const itemList = listById.get(item.listId);
                      const isRef = isReferenceList(itemList);
                      const stMeta =
                        STATUS_META[item.status] || STATUS_META.inbox;
                      const StIcon = isRef ? FileText : stMeta.icon;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() =>
                            handleOpenItemTab(item.id, {
                              newTab: true,
                              activate: true,
                            })
                          }
                          className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2.5 text-left hover:bg-[var(--bg-surface-hover)] cursor-pointer transition-colors min-w-0"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <StIcon
                              className="w-4 h-4 shrink-0"
                              style={{
                                color: isRef
                                  ? "var(--text-muted)"
                                  : stMeta.color,
                              }}
                            />
                            <div className="min-w-0">
                              <div
                                className="text-xs font-medium truncate"
                                style={{ color: "var(--text-primary)" }}
                              >
                                {item.title?.trim() || "Untitled Item"}
                              </div>
                              {(getListItemProvider(item) || item.url) && (
                                <div
                                  className="text-[11px] truncate"
                                  style={{ color: "var(--text-muted)" }}
                                >
                                  {getListItemProvider(item) || item.url}
                                </div>
                              )}
                            </div>
                          </div>
                          <span
                            className="text-[11px] font-mono shrink-0"
                            style={{ color: "var(--text-muted)" }}
                          >
                            {itemList?.title ||
                              (isRef ? "Reference" : stMeta.chipLabel)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          }
          quickActions={emptyPickerQuickActions}
          foldersSectionTitle="Spaces & Lists"
          folders={emptyPickerFolders}
          foldersEmptyMessage="No spaces or lists yet. Create a list to organize items, links, or checklists."
          recentsSectionTitle="Recent Items"
          recents={emptyPickerRecents}
          recentsEmptyMessage="No list items yet."
        />
      ) : !currentList && !isSmartScope && !currentSpace ? (
        <div className="flex-1 flex items-center justify-center p-6">
          <div
            className="max-w-sm w-full rounded-2xl border border-dashed py-14 px-6 text-center space-y-3"
            style={{
              borderColor: "var(--border-subtle)",
              color: "var(--text-muted)",
            }}
          >
            <Circle className="w-7 h-7 mx-auto opacity-50" />
            <p
              className="text-sm font-medium"
              style={{ color: "var(--text-primary)" }}
            >
              Create your first list
            </p>
            <p className="text-xs">
              Organize completable checklists or persistent reference collections
              with instant #tag grouping.
            </p>
            <button
              type="button"
              onClick={openCreateListModal}
              className="h-8 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-fg)",
              }}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New List</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="flex-1 min-h-0 flex overflow-hidden">
          {activeSmartHub && !currentSpace && (
            <>
              <ListsSmartHubPane
                hubKind={activeSmartHub}
                entries={activeSmartHubEntries}
                totalItemsCount={activeSmartHubTotalCount}
                selectedKey={activeSmartHubSelected}
                searchQuery={hubSearchQuery}
                onSearchChange={setHubSearchQuery}
                onSelectEntry={(nextKey) => {
                  setMobileHubDrawerOpen(false);
                  handleSelectScope({
                    kind: "smart_hub",
                    hub: activeSmartHub,
                    selected: nextKey,
                  });
                }}
                onChangeItemStatus={handleChangeItemStatus}
                onMutateTaxonomy={(kind, action, sourceValue, targetValue) => {
                  batchMutateListTaxonomy(kind, action, sourceValue, targetValue);
                }}
                className="hidden lg:flex w-60 xl:w-64 shrink-0"
              />
              {mobileHubDrawerOpen && (
                <div
                  className="lg:hidden fixed inset-0 z-[65] bg-black/45 flex"
                  onClick={() => setMobileHubDrawerOpen(false)}
                >
                  <div
                    className="w-72 max-w-[85vw] h-full flex flex-col"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <ListsSmartHubPane
                      hubKind={activeSmartHub}
                      entries={activeSmartHubEntries}
                      totalItemsCount={activeSmartHubTotalCount}
                      selectedKey={activeSmartHubSelected}
                      searchQuery={hubSearchQuery}
                      onSearchChange={setHubSearchQuery}
                      onSelectEntry={(nextKey) => {
                        setMobileHubDrawerOpen(false);
                        handleSelectScope({
                          kind: "smart_hub",
                          hub: activeSmartHub,
                          selected: nextKey,
                        });
                      }}
                      onChangeItemStatus={handleChangeItemStatus}
                      onMutateTaxonomy={(kind, action, sourceValue, targetValue) => {
                        batchMutateListTaxonomy(kind, action, sourceValue, targetValue);
                      }}
                      className="flex-1 w-full"
                    />
                  </div>
                </div>
              )}
            </>
          )}
          {currentSpace && currentSpaceResolved ? (
            <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden relative">
              <section className="flex-1 min-w-0 overflow-y-auto overscroll-none px-4 sm:px-6 py-4">
                <ListSpaceCanvas
                  space={currentSpace}
                  lists={activeLists}
                  allItems={workspace.listItems}
                  onEditSpace={(sp) =>
                    setSpaceModal({ mode: "edit", space: sp })
                  }
                  onUpdateSpace={updateListSpace}
                  onUnpinItemFromSpace={handleUnpinItemFromSpace}
                  onOpenItem={(itemId, opts) => {
                    const target = listItemById.get(itemId);
                    if (!target) return;
                    if (selectionMode || selectedIds.size > 0) {
                      toggleItemSelection(itemId);
                      return;
                    }
                    if (opts?.newTab) {
                      handleOpenItemTab(itemId, {
                        newTab: true,
                        activate: true,
                      });
                    } else {
                      handleOpenItem(target);
                    }
                  }}
                  onOpenList={(listId) =>
                    handleSelectScope({ kind: "list", listId })
                  }
                  onCreateItem={handleCreateItemInListForSpace}
                  onToggleItemComplete={(item) => {
                    if (isReferenceList(listById.get(item.listId))) return;
                    handleChangeItemStatus(
                      item.id,
                      item.status === "done" ? "inbox" : "done",
                    );
                  }}
                  onMoveItemToList={handleMoveItemToList}
                  onJumpToBookLocation={onJumpToBookLocation}
                  onJumpToNote={onJumpToNote}
                />
              </section>
            </div>
          ) : (
            <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden relative">
            {localState.subTab === "items" && isItemsSplitView ? (
              <ListsSplitWorkspace
                scopeLabel={
                  currentList?.title ||
                  activeSmartMeta?.label ||
                  currentSpace?.name ||
                  "Items"
                }
                currentList={currentList}
                directSublists={effectiveBaseDirectSublists}
                sublistStatsMap={sublistStatsMap}
                listTreeById={listTreeIndex.byId}
                listTreeChildrenMap={listTreeIndex.childrenMap}
                items={filteredItems}
                allSubtreeItems={splitAllSubtreeItems}
                listItemBodiesMap={listItemBodiesMap}
                groupBy={effectiveGroupBy}
                thenBy={effectiveThenBy}
                includeNested={includeNested}
                isResourcesScope={isResourcesScope}
                isSmartScope={isSmartScope}
                statusOrder={STATUS_ORDER}
                statusMeta={STATUS_META}
                draggingItemId={draggingItemId}
                activeDragItemIdRef={activeDragItemIdRef}
                gridClassName={resolveListsGridClassName(
                  activeLayout.gridColumns,
                  isBookTrackingScope,
                  true,
                  activeCardStyle,
                )}
                groupPrefs={scopeGroupPrefs}
                onChangeGroupBy={(nextGroup) =>
                  updateActiveLayout({ groupBy: nextGroup })
                }
                onChangeThenBy={(nextThen) =>
                  updateActiveLayout({ thenBy: nextThen })
                }
                onToggleIncludeNested={setIncludeNestedForScope}
                onNavigateToSublist={(listId) => {
                  const targetScopeKey = `list:${listId}`;
                  setLocalState((prev) => {
                    const existing = prev.perListLayout[targetScopeKey];
                    const nextLayout: LayoutConfig = existing
                      ? { ...existing, viewMode: "split" }
                      : {
                          ...activeLayout,
                          viewMode: "split",
                        };
                    return {
                      ...prev,
                      perListLayout: {
                        ...prev.perListLayout,
                        [targetScopeKey]: nextLayout,
                      },
                    };
                  });
                  handleSelectScope({ kind: "list", listId });
                }}
                onOpenSublistInTab={(listId) =>
                  handleSelectScope(
                    { kind: "list", listId },
                    { newTab: true, activate: true },
                  )
                }
                onCreateSublist={
                  currentList
                    ? () => openCreateSublistModal(currentList)
                    : undefined
                }
                onCreateSublistFor={(parent) => openCreateSublistModal(parent)}
                onEditSublist={(sub) =>
                  setListModal({
                    mode: "edit",
                    list: sub,
                    title: sub.title,
                    icon: sub.icon,
                    color: sub.color || DEFAULT_LIST_COLOR,
                    listType: normalizeListCollectionType(sub.listType),
                    parentId: sub.parentId ?? null,
                  })
                }
                onDeleteSublist={(sub) => setDeleteTargetList(sub)}
                onOpenItemInTab={(itemId) =>
                  handleOpenItemTab(itemId, { activate: true })
                }
                onQuickAddItem={(rawText, hints) => {
                  const targetListId =
                    hints.listId ||
                    currentList?.id ||
                    smartAddTargetListId ||
                    activeLists[0]?.id;
                  if (!targetListId) return;
                  const targetList = listById.get(targetListId);
                  let targetStatus: ListItemStatus = isReferenceList(targetList)
                    ? "evergreen"
                    : hints.status ||
                      (scope.kind === "smart"
                        ? scope.status
                        : localState.statusFilter === "all"
                          ? "inbox"
                          : localState.statusFilter);
                  let finalRaw = rawText.trim();
                  if (hints.tag) {
                    const tagLower = hints.tag.toLowerCase();
                    if (!finalRaw.toLowerCase().includes(`#${tagLower}`)) {
                      finalRaw = `${finalRaw} #${hints.tag}`;
                    }
                  }
                  const created = handleQuickAddListItem(
                    targetListId,
                    finalRaw,
                    targetStatus,
                  );
                  if (created && hints.dateKey && !created.scheduledAt) {
                    updateListItem(created.id, {
                      scheduledAt: new Date(
                        `${hints.dateKey}T12:00:00`,
                      ).toISOString(),
                    });
                  }
                }}
                onDropItemOnSublist={handleMoveItemToList}
                onDropItemOnStatus={handleChangeItemStatus}
                onDropItemOnTag={handleChangeItemTag}
                onDropItemsOnSublist={handleMoveItemsToList}
                onDropItemsOnStatus={handleChangeItemsStatus}
                onDropItemsOnTag={handleChangeItemsTag}
                onDropItemsOnDate={handleChangeItemsDate}
                onDropItemsOnProvider={handleChangeItemsProvider}
                onRightItemOrderChange={(ids) => {
                  splitRightItemOrderRef.current = ids;
                }}
                onClearDragStates={clearAllDragStates}
                renderCard={(item) => renderCard(item, false)}
                renderTableRow={(item) => renderItemRowImpl(item, true)}
                renderItemEditor={(item, controls) => (
                  <ListItemTabEditor
                    key={`lists-split-editor:${item.id}`}
                    item={item}
                    lists={activeLists}
                    isEmbeddedSplit
                    linkedPaneOpenDesktop={prefs.splitOpen}
                    onOpenQuickSwitcher={() => setQuickSwitcherOpen(true)}
                    onOpenItemInTab={(itemId) =>
                      handleOpenItemTab(itemId, { activate: true })
                    }
                    onRequestMoveItem={(target) => setMoveTargetItem(target)}
                    onCloseEditor={controls.onCloseEditor}
                    breadcrumbBar={controls.breadcrumbBar}
                    onToggleDesktopLinkedPane={() =>
                      setPrefs((p) => ({ ...p, splitOpen: !p.splitOpen }))
                    }
                    onSelectParentListHome={(targetListId) =>
                      handleSelectScope({ kind: "list", listId: targetListId })
                    }
                    playLaunchRequest={studyPlayLaunchRequest}
                    onJumpToBookLocation={onJumpToBookLocation}
                    onJumpToNote={onJumpToNote}
                    onItemDeleted={(deletedId) => {
                      setSplitItemId((p) => (p === deletedId ? null : p));
                      controls.onCloseEditor();
                    }}
                  />
                )}
              />
            ) : localState.subTab === "items" &&
            activeLayout.viewMode === "board" ? (
              <div className="flex-1 min-h-0 flex flex-col overflow-hidden px-4 sm:px-6 pt-3 pb-2 gap-3">
                {/* Inline Sublist Links (Notion sub-pages style) */}
                {renderInlineSublistsSection()}

                <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
                  <ListKanbanBoard
                    columns={kanbanColumns}
                    droppedCollapsed={
                      localState.droppedCollapsed ||
                      getCollapsedGroupSet(scopeGroupPrefs, "status").has("dropped")
                    }
                    onToggleDroppedCollapsed={() => {
                      const next = !(
                        localState.droppedCollapsed ||
                        getCollapsedGroupSet(scopeGroupPrefs, "status").has("dropped")
                      );
                      setLocalState((prev) => ({
                        ...prev,
                        droppedCollapsed: next,
                      }));
                      updateListGroupPrefs(scopeKey, (prev) => {
                        const curr = new Set(prev.collapsed?.status ?? []);
                        if (next) curr.add("dropped");
                        else curr.delete("dropped");
                        return {
                          ...prev,
                          collapsed: {
                            ...(prev.collapsed ?? {}),
                            status: Array.from(curr),
                          },
                        };
                      });
                    }}
                    draggingItemId={draggingItemId}
                    itemDropTarget={itemDropTarget}
                    onClearDragStates={clearAllDragStates}
                    onDropOnColumn={handleDropOnKanbanColumn}
                    onDropItemsOnColumn={handleDropItemsOnKanbanColumn}
                    onDropOnItem={handleDropItemOnItem}
                    onInlineAddInColumn={handleInlineAddInKanbanColumn}
                    onReorderColumns={
                      kanbanOrderKind ? handleReorderKanbanColumns : undefined
                    }
                    renderCard={(item) => renderCard(item, true)}
                  />
                </div>
              </div>
            ) : (
              <section
                ref={groupScrollContainerRef}
                data-lists-scroll-container="true"
                onDragOver={handleGroupContainerDragOver}
                className={`flex-1 min-w-0 overflow-y-auto overscroll-none px-4 sm:px-6 py-4 space-y-4 ${
                  selectionMode || selectedIds.size > 0 ? "pb-24" : ""
                }`}
              >
                {/* TRACKED ITEMS */}
                {localState.subTab === "items" && (
                  <>
                    {/* Inline Sublist Links (Notion sub-pages style) */}
                    {renderInlineSublistsSection()}

                    {/* Minimal Empty State with One-Click Reset */}
                    {filteredItems.length === 0 ? (
                      <div
                        className="rounded-2xl border border-dashed py-12 px-4 text-center space-y-2.5"
                        style={{
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-muted)",
                        }}
                      >
                        <p className="text-xs">
                          {hasActiveFilters
                            ? "No items match your active filters."
                            : "This list is empty. Click New Item to add an entry."}
                        </p>
                        {hasActiveFilters && (
                          <button
                            type="button"
                            onClick={handleResetAllFilters}
                            className="h-8 px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                            style={{
                              backgroundColor: "var(--bg-surface)",
                              borderColor: "var(--border-subtle)",
                              color: "var(--text-primary)",
                            }}
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Reset filters</span>
                          </button>
                        )}
                      </div>
                    ) : (
                      <div className="space-y-5 pb-2">
                        {groupedTree.map((group) => {
                          const groupKey = `${scopeKey}:${group.key}`;
                          const collapsed =
                            localState.collapsedGroups[groupKey] ??
                            (isGroupOrderKind(effectiveGroupBy) &&
                              getCollapsedGroupSet(
                                scopeGroupPrefs,
                                effectiveGroupBy,
                              ).has(group.key));
                          const isStatusGroup =
                            !isSmartScope && effectiveGroupBy === "status";
                          const statusKey = isStatusGroup
                            ? (group.key as ListItemStatus)
                            : null;
                          const isStatusDropHover =
                            isStatusGroup &&
                            statusKey !== null &&
                            statusGroupDropTarget === statusKey;

                          const isSublistGroup =
                            !isSmartScope &&
                            effectiveGroupBy === "sublist" &&
                            Boolean(group.listId);
                          const sublistGroupId = isSublistGroup
                            ? group.listId || null
                            : null;
                          const isSublistDropHover =
                            isSublistGroup &&
                            sublistGroupId !== null &&
                            sublistGroupDropTarget === sublistGroupId;
                          const isTagGroup =
                            !isSmartScope && effectiveGroupBy === "tag";
                          const isDateGroup =
                            !isSmartScope &&
                            effectiveGroupBy === "date" &&
                            group.key.startsWith("date:");
                          const canAcceptItemGroupDrop =
                            isStatusGroup ||
                            isSublistGroup ||
                            isTagGroup ||
                            isDateGroup;
                          const isGenericGroupDropHover =
                            isGroupOrderKind(effectiveGroupBy) &&
                            itemGroupDropTarget?.kind === effectiveGroupBy &&
                            itemGroupDropTarget?.key === group.key;
                          const isGroupDropHover =
                            isStatusDropHover ||
                            isSublistDropHover ||
                            isGenericGroupDropHover;
                          const handleGroupItemDragOver = (
                            e: React.DragEvent<HTMLElement>,
                          ) => {
                            if (
                              !canAcceptItemGroupDrop ||
                              !hasDraggedListItem(e)
                            ) {
                              return;
                            }
                            if (
                              (e.target as HTMLElement)?.closest?.(
                                "[data-list-item-id]",
                              )
                            ) {
                              return;
                            }
                            e.preventDefault();
                            e.dataTransfer.dropEffect = "move";
                            setItemDropTarget(null);
                            if (isStatusGroup && statusKey) {
                              setStatusGroupDropTarget(statusKey);
                            } else if (isSublistGroup && sublistGroupId) {
                              setSublistGroupDropTarget(sublistGroupId);
                            }
                            if (isGroupOrderKind(effectiveGroupBy)) {
                              setItemGroupDropTarget((prev) =>
                                prev?.kind === effectiveGroupBy &&
                                prev.key === group.key
                                  ? prev
                                  : {
                                      kind: effectiveGroupBy,
                                      key: group.key,
                                    },
                              );
                            }
                          };
                          const handleGroupItemDrop = (
                            e: React.DragEvent<HTMLElement>,
                          ) => {
                            if (
                              !canAcceptItemGroupDrop ||
                              !hasDraggedListItem(e)
                            ) {
                              return;
                            }
                            const itemIds = getDraggedItemIds(e);
                            clearAllDragStates();
                            if (itemIds.length === 0) return;
                            const targetGroupItemIds = group.items.map(
                              (i) => i.id,
                            );
                            if (isStatusGroup && statusKey) {
                              e.preventDefault();
                              handleChangeItemsStatus(
                                itemIds,
                                statusKey,
                                targetGroupItemIds,
                              );
                            } else if (isSublistGroup && sublistGroupId) {
                              e.preventDefault();
                              handleMoveItemsToList(
                                itemIds,
                                sublistGroupId,
                                targetGroupItemIds,
                              );
                            } else if (isTagGroup) {
                              e.preventDefault();
                              const nextTag =
                                group.key === "Untagged"
                                  ? null
                                  : group.key.startsWith("#")
                                    ? group.key.slice(1)
                                    : group.key;
                              handleChangeItemsTag(
                                itemIds,
                                nextTag,
                                targetGroupItemIds,
                              );
                            } else if (isDateGroup) {
                              e.preventDefault();
                              handleChangeItemsDate(
                                itemIds,
                                group.key.slice("date:".length),
                                targetGroupItemIds,
                              );
                            }
                          };

                          const gridClassName = resolveListsGridClassName(
                            activeLayout.gridColumns,
                            isBookTrackingScope,
                            splitVisible,
                            activeCardStyle,
                          );

                          const isAddingHere = addingGroupKey === group.key;

                          const renderTableHeader = (tableKey: string) => {
                            const getColSortDir = (
                              colKey: ListsTableColumnKey,
                            ): "asc" | "desc" | null => {
                              if (colKey === "title") {
                                if (activeLayout.sortBy === "title") return "asc";
                                if (activeLayout.sortBy === "title-desc")
                                  return "desc";
                                return null;
                              }
                              if (colKey === "status") {
                                if (activeLayout.sortBy === "status")
                                  return "asc";
                                if (activeLayout.sortBy === "status-desc")
                                  return "desc";
                                return null;
                              }
                              if (colKey === "dueDate") {
                                if (activeLayout.sortBy === "dueDate")
                                  return "asc";
                                if (activeLayout.sortBy === "dueDate-desc")
                                  return "desc";
                                return null;
                              }
                              return null;
                            };

                            const setColSort = (
                              colKey: ListsTableColumnKey,
                              dir: "asc" | "desc",
                            ) => {
                              const modeMap: Record<
                                ListsTableColumnKey,
                                { asc: ListsSortMode; desc: ListsSortMode }
                              > = {
                                title: { asc: "title", desc: "title-desc" },
                                status: { asc: "status", desc: "status-desc" },
                                dueDate: {
                                  asc: "dueDate",
                                  desc: "dueDate-desc",
                                },
                              };
                              updateActiveLayout({
                                sortBy: modeMap[colKey][dir],
                              });
                            };

                            const cycleColSort = (
                              colKey: ListsTableColumnKey,
                            ) => {
                              const cur = getColSortDir(colKey);
                              if (cur === "asc") setColSort(colKey, "desc");
                              else if (cur === "desc")
                                updateActiveLayout({ sortBy: "custom" });
                              else setColSort(colKey, "asc");
                            };

                            const showStatusCol = isResourcesScope
                              ? activeItemVisibility.resourceBadge
                              : activeItemVisibility.status;
                            const showUrlCol =
                              activeItemVisibility.urlDisplay !== "off";
                            const urlColWidth =
                              activeItemVisibility.urlDisplay === "full"
                                ? TABLE_LIST_COL_WIDTHS.urlFull
                                : activeItemVisibility.urlDisplay === "icon"
                                  ? TABLE_LIST_COL_WIDTHS.urlIcon
                                  : TABLE_LIST_COL_WIDTHS.urlDomain;
                            const propCountMeta = countVisibleItemProperties(
                              activeItemVisibility,
                              { hideStatusControls: isResourcesScope },
                            );
                            const hiddenPropsCount =
                              propCountMeta.total - propCountMeta.visible;
                            const hasAnyHidden = hiddenPropsCount > 0;

                            const renderSortableCol = (
                              colKey: ListsTableColumnKey,
                              label: string,
                              wrapperClass: string,
                              align: "left" | "right" = "left",
                            ) => {
                              const colDir = getColSortDir(colKey);
                              const isSorted = colDir !== null;
                              const isMenuOpen =
                                openTableColMenu?.tableKey === tableKey &&
                                openTableColMenu.col === colKey;
                              const hideable = colKey !== "title";

                              return (
                                <div
                                  data-lists-table-menu
                                  className={`relative ${wrapperClass}`}
                                >
                                  <div
                                    className={`inline-flex items-center gap-1 max-w-full ${
                                      align === "right"
                                        ? "justify-end w-full"
                                        : ""
                                    }`}
                                  >
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenTablePropsMenuKey(null);
                                        setOpenTableColMenu((prev) =>
                                          prev?.tableKey === tableKey &&
                                          prev.col === colKey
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
                                          cycleColSort(colKey);
                                        }}
                                        title="Click to cycle sort (Asc → Desc → Custom)"
                                        aria-label={`Cycle sort for ${label}`}
                                        className="h-4 w-4 inline-flex items-center justify-center rounded hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
                                        style={{ color: "var(--accent)" }}
                                      >
                                        {colDir === "asc" ? (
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
                                        align === "right"
                                          ? "right-0"
                                          : "left-0"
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
                                          setColSort(colKey, "asc");
                                          setOpenTableColMenu(null);
                                        }}
                                        className="w-full px-2.5 py-1.5 rounded-lg text-xs flex items-center justify-between gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer text-left"
                                        style={{
                                          color:
                                            colDir === "asc"
                                              ? "var(--accent)"
                                              : "var(--text-primary)",
                                        }}
                                      >
                                        <span className="inline-flex items-center gap-2">
                                          <ArrowUp className="w-3.5 h-3.5" />
                                          <span>Sort ascending</span>
                                        </span>
                                        {colDir === "asc" && (
                                          <Check className="w-3.5 h-3.5" />
                                        )}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setColSort(colKey, "desc");
                                          setOpenTableColMenu(null);
                                        }}
                                        className="w-full px-2.5 py-1.5 rounded-lg text-xs flex items-center justify-between gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer text-left"
                                        style={{
                                          color:
                                            colDir === "desc"
                                              ? "var(--accent)"
                                              : "var(--text-primary)",
                                        }}
                                      >
                                        <span className="inline-flex items-center gap-2">
                                          <ArrowDown className="w-3.5 h-3.5" />
                                          <span>Sort descending</span>
                                        </span>
                                        {colDir === "desc" && (
                                          <Check className="w-3.5 h-3.5" />
                                        )}
                                      </button>
                                      {isSorted && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            updateActiveLayout({
                                              sortBy: "custom",
                                            });
                                            setOpenTableColMenu(null);
                                          }}
                                          className="w-full px-2.5 py-1.5 rounded-lg text-xs flex items-center gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer text-left"
                                          style={{
                                            color: "var(--text-secondary)",
                                          }}
                                        >
                                          <GripVertical className="w-3.5 h-3.5" />
                                          <span>Reset to Custom Order</span>
                                        </button>
                                      )}
                                      {hideable && (
                                        <>
                                          <div
                                            className="my-1 border-t"
                                            style={{
                                              borderColor:
                                                "var(--border-subtle)",
                                            }}
                                          />
                                          <button
                                            type="button"
                                            onClick={() => {
                                              toggleItemVisibility(
                                                colKey === "status" &&
                                                  isResourcesScope
                                                  ? "resourceBadge"
                                                  : colKey === "status"
                                                    ? "status"
                                                    : "dueDate",
                                              );
                                              setOpenTableColMenu(null);
                                            }}
                                            className="w-full px-2.5 py-1.5 rounded-lg text-xs flex items-center gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer text-left"
                                            style={{
                                              color: "var(--text-secondary)",
                                            }}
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

                            const isPropsMenuOpen =
                              openTablePropsMenuKey === tableKey;

                            return (
                              <div
                                className="h-8 px-3 rounded-t-[11px] border-b flex items-center gap-3 text-[11px] font-medium select-none min-w-max"
                                style={{
                                  backgroundColor: "var(--bg-surface-subtle)",
                                  borderColor: "var(--border-subtle)",
                                  color: "var(--text-muted)",
                                }}
                              >
                                {renderSortableCol(
                                  "title",
                                  "Item",
                                  "flex-1 min-w-[240px]",
                                  "left",
                                )}
                                {showUrlCol && (
                                  <div
                                    className="flex items-center shrink-0 truncate"
                                    style={{ width: urlColWidth }}
                                  >
                                    {activeItemVisibility.urlDisplay === "icon"
                                      ? "URL"
                                      : activeItemVisibility.urlDisplay === "full"
                                        ? "URL"
                                        : "Domain"}
                                  </div>
                                )}
                                {showStatusCol &&
                                  renderSortableCol(
                                    "status",
                                    isResourcesScope ? "Type" : "Status",
                                    "flex items-center shrink-0 w-[112px]",
                                    "left",
                                  )}
                                {activeItemVisibility.tags && (
                                  <div
                                    className="flex items-center shrink-0 truncate"
                                    style={{ width: TABLE_LIST_COL_WIDTHS.tags }}
                                  >
                                    Tags
                                  </div>
                                )}
                                {activeItemVisibility.topics && (
                                  <div
                                    className="flex items-center shrink-0 truncate"
                                    style={{ width: TABLE_LIST_COL_WIDTHS.topics }}
                                  >
                                    Topics
                                  </div>
                                )}
                                {activeItemVisibility.linkedNotes && (
                                  <div
                                    className="flex items-center justify-end shrink-0 truncate"
                                    style={{
                                      width: TABLE_LIST_COL_WIDTHS.linkedNotes,
                                    }}
                                  >
                                    Notes
                                  </div>
                                )}
                                {activeItemVisibility.dueDate &&
                                  renderSortableCol(
                                    "dueDate",
                                    "Due Date",
                                    "flex items-center justify-end shrink-0 w-[96px]",
                                    "right",
                                  )}
                                {activeItemVisibility.createdDate && (
                                  <div
                                    className="flex items-center justify-end shrink-0 truncate"
                                    style={{
                                      width: TABLE_LIST_COL_WIDTHS.createdDate,
                                    }}
                                  >
                                    Created
                                  </div>
                                )}
                                <div
                                  data-lists-table-menu
                                  className="relative shrink-0 flex items-center justify-end"
                                  style={{ width: TABLE_LIST_COL_WIDTHS.actions }}
                                >
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOpenTableColMenu(null);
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
                                        {hasAnyHidden && (
                                          <button
                                            type="button"
                                            onClick={resetItemVisibility}
                                            className="text-[11px] font-medium hover:underline cursor-pointer"
                                            style={{ color: "var(--accent)" }}
                                          >
                                            Show All
                                          </button>
                                        )}
                                      </div>
                                      <div className="space-y-0.5 max-h-72 overflow-y-auto">
                                        <div
                                          className="h-7 px-2 rounded-md flex items-center justify-between gap-2 text-xs opacity-65 select-none"
                                          style={{
                                            color: "var(--text-secondary)",
                                          }}
                                        >
                                          <span className="inline-flex items-center gap-2 min-w-0">
                                            <FileText className="w-3.5 h-3.5 shrink-0" />
                                            <span className="truncate">
                                              Item Title
                                            </span>
                                          </span>
                                          <Lock
                                            className="w-3 h-3 shrink-0"
                                            style={{
                                              color: "var(--text-muted)",
                                            }}
                                          />
                                        </div>
                                        {(
                                          [
                                            {
                                              key: "status",
                                              label: "Status",
                                              icon: CheckCircle2,
                                            },
                                            {
                                              key: "tags",
                                              label: "Tags",
                                              icon: Hash,
                                            },
                                            {
                                              key: "topics",
                                              label: "Topics",
                                              icon: Layers,
                                            },
                                            {
                                              key: "linkedNotes",
                                              label: "Linked notes",
                                              icon: FileText,
                                            },
                                            {
                                              key: "dueDate",
                                              label: "Due date",
                                              icon: Calendar,
                                            },
                                            {
                                              key: "createdDate",
                                              label: "Created date",
                                              icon: Clock,
                                            },
                                            {
                                              key: "cover",
                                              label: "Thumbnail",
                                              icon: LayoutGrid,
                                            },
                                            {
                                              key: "content",
                                              label: "Snippet",
                                              icon: FileText,
                                            },
                                            {
                                              key: "subtitle",
                                              label: "Provider",
                                              icon: UserRound,
                                            },
                                            {
                                              key: "resourceBadge",
                                              label: "Type label",
                                              icon: Tag,
                                            },
                                            {
                                              key: "checkbox",
                                              label: "Checkbox",
                                              icon: CheckSquare,
                                            },
                                            {
                                              key: "dragHandle",
                                              label: "Drag handle",
                                              icon: GripVertical,
                                            },
                                            {
                                              key: "moreActions",
                                              label: "More actions",
                                              icon: MoreVertical,
                                            },
                                          ] as Array<{
                                            key: ListsItemBooleanVisibilityKey;
                                            label: string;
                                            icon: React.ComponentType<{
                                              className?: string;
                                            }>;
                                            hint?: string;
                                          }>
                                        ).map(
                                          ({
                                            key,
                                            label,
                                            icon: PropIcon,
                                            hint,
                                          }) => {
                                            const isShown =
                                              activeItemVisibility[key];
                                            return (
                                              <button
                                                key={key}
                                                type="button"
                                                onClick={() =>
                                                  toggleItemVisibility(key)
                                                }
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
                                                  <span className="truncate">
                                                    {label}
                                                  </span>
                                                  {hint && (
                                                    <span
                                                      className="text-[10px] shrink-0"
                                                      style={{
                                                        color:
                                                          "var(--text-muted)",
                                                      }}
                                                    >
                                                      {hint}
                                                    </span>
                                                  )}
                                                </span>
                                                {isShown ? (
                                                  <Eye
                                                    className="w-3.5 h-3.5 shrink-0"
                                                    style={{
                                                      color: "var(--accent)",
                                                    }}
                                                  />
                                                ) : (
                                                  <EyeOff
                                                    className="w-3.5 h-3.5 shrink-0 opacity-55"
                                                    style={{
                                                      color:
                                                        "var(--text-muted)",
                                                    }}
                                                  />
                                                )}
                                              </button>
                                            );
                                          },
                                        )}
                                        <div
                                          className="pt-1.5 mt-1 border-t space-y-1 px-1"
                                          style={{
                                            borderColor: "var(--border-subtle)",
                                          }}
                                        >
                                          <div
                                            className="text-[10px] font-semibold uppercase tracking-wider"
                                            style={{
                                              color: "var(--text-muted)",
                                            }}
                                          >
                                            URL
                                          </div>
                                          <div className="grid grid-cols-4 gap-1">
                                            {LISTS_URL_DISPLAY_OPTIONS.map(
                                              (opt) => {
                                                const active =
                                                  activeItemVisibility.urlDisplay ===
                                                  opt.id;
                                                return (
                                                  <button
                                                    key={opt.id}
                                                    type="button"
                                                    onClick={() =>
                                                      setItemUrlDisplay(opt.id)
                                                    }
                                                    aria-pressed={active}
                                                    className="h-6 rounded border text-[10.5px] font-medium cursor-pointer"
                                                    style={{
                                                      backgroundColor: active
                                                        ? "var(--accent-soft)"
                                                        : "var(--bg-surface)",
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
                                              },
                                            )}
                                          </div>
                                        </div>
                                      </div>
                                    </div>
                                  )}
                                </div>
                              </div>
                            );
                          };

                          const renderItemsContainer = (
                            groupItems: ListItem[],
                            tableKeyOverride?: string,
                            flushInCard = false,
                          ) => {
                            if (activeLayout.viewMode === "grid") {
                              return (
                                <div
                                  className={
                                    flushInCard
                                      ? `p-2 ${gridClassName}`
                                      : gridClassName
                                  }
                                >
                                  {groupItems.map(renderItemRow)}
                                </div>
                              );
                            }
                            if (activeLayout.viewMode === "table") {
                              return (
                                <div
                                  className={
                                    flushInCard
                                      ? "w-full overflow-x-auto"
                                      : "rounded-lg border overflow-x-auto"
                                  }
                                  style={
                                    flushInCard
                                      ? undefined
                                      : {
                                          backgroundColor: "var(--bg-surface)",
                                          borderColor: "var(--border-subtle)",
                                        }
                                  }
                                >
                                  <div className="min-w-max w-full">
                                    {renderTableHeader(tableKeyOverride || groupKey)}
                                    <div
                                      className={`divide-y divide-[var(--border-subtle)] ${
                                        flushInCard
                                          ? ""
                                          : "[&>*:last-child]:rounded-b-[7px]"
                                      }`}
                                    >
                                      {groupItems.map(renderItemRow)}
                                    </div>
                                  </div>
                                </div>
                              );
                            }
                            return (
                              <div
                                className={
                                  flushInCard
                                    ? "divide-y divide-[var(--border-subtle)]"
                                    : "rounded-lg border divide-y divide-[var(--border-subtle)] overflow-hidden"
                                }
                                style={
                                  flushInCard
                                    ? undefined
                                    : {
                                        backgroundColor: "var(--bg-surface)",
                                        borderColor: "var(--border-subtle)",
                                      }
                                }
                              >
                                {groupItems.map(renderItemRow)}
                              </div>
                            );
                          };

                          const hasCardFrame = Boolean(group.label);
                          const showOuterBody =
                            !hasCardFrame || !collapsed || isAddingHere;

                          const canDragGroupHeader =
                            isGroupOrderKind(effectiveGroupBy) &&
                            Boolean(group.label) &&
                            groupedTree.length >= 2;
                          const isGroupDragging = draggingGroupKey === group.key;
                          const isGroupReorderBefore =
                            groupDropTarget?.key === group.key &&
                            groupDropTarget.position === "before";
                          const isGroupReorderAfter =
                            groupDropTarget?.key === group.key &&
                            groupDropTarget.position === "after";

                          return (
                            <section
                              key={group.key}
                              onDragOver={(e) => {
                                if (
                                  activeDragGroupKeyRef.current ||
                                  e.dataTransfer.types.includes(
                                    "application/x-kanso-list-group-key",
                                  )
                                ) {
                                  handleGroupSectionDragOver(e, group.key);
                                  return;
                                }
                                handleGroupItemDragOver(e);
                              }}
                              onDragLeave={(e) => {
                                if (
                                  !e.currentTarget.contains(
                                    e.relatedTarget as Node,
                                  )
                                ) {
                                  if (statusKey) {
                                    setStatusGroupDropTarget((prev) =>
                                      prev === statusKey ? null : prev,
                                    );
                                  }
                                  if (sublistGroupId) {
                                    setSublistGroupDropTarget((prev) =>
                                      prev === sublistGroupId ? null : prev,
                                    );
                                  }
                                  setItemGroupDropTarget((prev) =>
                                    prev?.kind === effectiveGroupBy &&
                                    prev.key === group.key
                                      ? null
                                      : prev,
                                  );
                                }
                              }}
                              onDrop={(e) => {
                                if (
                                  activeDragGroupKeyRef.current ||
                                  e.dataTransfer.types.includes(
                                    "application/x-kanso-list-group-key",
                                  )
                                ) {
                                  handleGroupSectionDrop(e, group.key);
                                  return;
                                }
                                handleGroupItemDrop(e);
                              }}
                              className={`relative group/panel transition-all ${
                                isGroupDragging ? "opacity-45" : ""
                              } ${
                                hasCardFrame
                                  ? `rounded-lg border overflow-hidden shadow-sm ${
                                      isGroupDropHover
                                        ? "ring-1 ring-[var(--accent)]/60"
                                        : ""
                                    }`
                                  : `space-y-2.5 rounded-lg ${
                                      isGroupDropHover
                                        ? "p-2 ring-1 ring-[var(--accent)]/60"
                                        : ""
                                    }`
                              }`}
                              style={
                                hasCardFrame
                                  ? {
                                      backgroundColor: isGroupDropHover
                                        ? "var(--accent-soft)"
                                        : "var(--bg-elevated)",
                                      borderColor: isGroupDropHover
                                        ? "var(--accent)"
                                        : "var(--border-strong)",
                                    }
                                  : {
                                      backgroundColor: isGroupDropHover
                                        ? "var(--accent-soft)"
                                        : "transparent",
                                    }
                              }
                            >
                              {isGroupReorderBefore && (
                                <div
                                  className="absolute -top-1 left-2 right-2 h-0.5 rounded-full pointer-events-none z-20"
                                  style={{ backgroundColor: "var(--accent)" }}
                                />
                              )}
                              {isGroupReorderAfter && (
                                <div
                                  className="absolute -bottom-1 left-2 right-2 h-0.5 rounded-full pointer-events-none z-20"
                                  style={{ backgroundColor: "var(--accent)" }}
                                />
                              )}
                              {group.label &&
                                (() => {
                                  const TierStatusIcon =
                                    isStatusGroup && statusKey
                                      ? STATUS_META[statusKey].icon
                                      : null;
                                  const hasBorderBottom =
                                    !collapsed || isAddingHere;
                                  return (
                                    <div
                                      draggable={canDragGroupHeader}
                                      onDragStart={(e) =>
                                        handleGroupHeaderDragStart(e, group.key)
                                      }
                                      onDragEnd={clearGroupHeaderDrag}
                                      className={`flex items-center justify-between gap-2 px-3 py-2 transition-colors ${
                                        canDragGroupHeader
                                          ? "cursor-grab active:cursor-grabbing"
                                          : ""
                                      } ${hasBorderBottom ? "border-b" : ""}`}
                                      style={{
                                        borderColor: "var(--border-subtle)",
                                        backgroundColor: isGroupDropHover
                                          ? "var(--accent-soft)"
                                          : "var(--bg-elevated)",
                                      }}
                                    >
                                      {canDragGroupHeader && (
                                        <span
                                          className="shrink-0 opacity-40 group-hover/panel:opacity-80 transition-opacity"
                                          style={{ color: "var(--text-muted)" }}
                                          title="Drag to reorder group"
                                        >
                                          <GripVertical className="w-3.5 h-3.5" />
                                        </span>
                                      )}
                                      <button
                                        ref={(el) => {
                                          if (!statusKey) return;
                                          if (el)
                                            statusDropZoneRefs.current.set(
                                              statusKey,
                                              el,
                                            );
                                          else
                                            statusDropZoneRefs.current.delete(
                                              statusKey,
                                            );
                                        }}
                                        type="button"
                                        onDragOver={handleGroupItemDragOver}
                                        onDragLeave={(e) => {
                                          if (
                                            !e.currentTarget.contains(
                                              e.relatedTarget as Node,
                                            )
                                          ) {
                                            if (statusKey) {
                                              setStatusGroupDropTarget((prev) =>
                                                prev === statusKey
                                                  ? null
                                                  : prev,
                                              );
                                            }
                                            if (sublistGroupId) {
                                              setSublistGroupDropTarget(
                                                (prev) =>
                                                  prev === sublistGroupId
                                                    ? null
                                                    : prev,
                                              );
                                            }
                                            setItemGroupDropTarget((prev) =>
                                              prev?.kind === effectiveGroupBy &&
                                              prev.key === group.key
                                                ? null
                                                : prev,
                                            );
                                          }
                                        }}
                                        onDrop={handleGroupItemDrop}
                                        aria-expanded={!collapsed}
                                        onClick={() => {
                                          const nextCollapsed = !collapsed;
                                          setLocalState((prev) => ({
                                            ...prev,
                                            collapsedGroups: {
                                              ...prev.collapsedGroups,
                                              [groupKey]: nextCollapsed,
                                            },
                                          }));
                                          if (isGroupOrderKind(effectiveGroupBy)) {
                                            updateListGroupPrefs(
                                              scopeKey,
                                              (prev) => {
                                                const curr = new Set(
                                                  prev.collapsed?.[effectiveGroupBy] ??
                                                    [],
                                                );
                                                if (nextCollapsed)
                                                  curr.add(group.key);
                                                else curr.delete(group.key);
                                                return {
                                                  ...prev,
                                                  collapsed: {
                                                    ...(prev.collapsed ?? {}),
                                                    [effectiveGroupBy]:
                                                      Array.from(curr),
                                                  },
                                                };
                                              },
                                            );
                                          }
                                        }}
                                        className="flex-1 min-w-0 flex items-center gap-2 text-[13px] font-semibold tracking-tight py-0.5 rounded-md transition-colors cursor-pointer text-left"
                                        style={{
                                          color: isGroupDropHover
                                            ? "var(--accent)"
                                            : "var(--text-primary)",
                                        }}
                                      >
                                        {collapsed ? (
                                          <ChevronRight
                                            className="w-3.5 h-3.5 shrink-0"
                                            style={{
                                              color: "var(--text-muted)",
                                            }}
                                          />
                                        ) : (
                                          <ChevronDown
                                            className="w-3.5 h-3.5 shrink-0"
                                            style={{
                                              color: "var(--text-muted)",
                                            }}
                                          />
                                        )}
                                        {isSublistGroup && group.icon ? (
                                          <CollectionIcon
                                            name={group.icon}
                                            className="w-3.5 h-3.5 shrink-0"
                                            style={{
                                              color: "var(--text-secondary)",
                                            }}
                                          />
                                        ) : TierStatusIcon ? (
                                          <TierStatusIcon
                                            className="w-3.5 h-3.5 shrink-0"
                                            style={{
                                              color: "var(--text-secondary)",
                                            }}
                                          />
                                        ) : null}
                                        <span className="truncate">
                                          {group.label}
                                        </span>
                                        <span
                                          className="font-mono tabular-nums text-[11px] font-medium px-1.5 py-0.5 rounded shrink-0"
                                          style={{
                                            backgroundColor:
                                              "var(--bg-surface)",
                                            color: isGroupDropHover
                                              ? "var(--accent)"
                                              : "var(--text-muted)",
                                          }}
                                        >
                                          {group.items.length}
                                        </span>
                                      </button>

                                      <div className="flex items-center gap-1 shrink-0">
                                        <button
                                          type="button"
                                          onClick={() => {
                                            if (isAddingHere) {
                                              setAddingGroupKey(null);
                                              setGroupDraftText("");
                                            } else {
                                              setAddingGroupKey(group.key);
                                              setGroupDraftText("");
                                            }
                                          }}
                                          title={`Add item to ${group.label}`}
                                          aria-label={`Add item to ${group.label}`}
                                          className={`h-6 px-2 rounded-md text-xs font-medium inline-flex items-center gap-1 transition-opacity hover:bg-[var(--bg-surface-hover)] cursor-pointer ${
                                            isAddingHere
                                              ? "opacity-100"
                                              : "opacity-100 sm:opacity-70 sm:hover:opacity-100 focus:opacity-100"
                                          }`}
                                          style={{
                                            color: isAddingHere
                                              ? "var(--accent)"
                                              : "var(--text-secondary)",
                                          }}
                                        >
                                          <Plus className="w-3.5 h-3.5" />
                                          <span className="hidden sm:inline">
                                            Add
                                          </span>
                                        </button>

                                        {isSublistGroup &&
                                          sublistGroupId &&
                                          !group.isDirect && (
                                            <button
                                              type="button"
                                              onClick={() =>
                                                handleSelectScope({
                                                  kind: "list",
                                                  listId: sublistGroupId,
                                                })
                                              }
                                              className="text-[11px] font-medium h-6 px-2 rounded-md hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
                                              style={{
                                                color: "var(--text-secondary)",
                                              }}
                                              title={`Open ${group.label}`}
                                            >
                                              Open
                                            </button>
                                          )}
                                      </div>
                                    </div>
                                  );
                                })()}

                              {showOuterBody && (
                                <div
                                  className={
                                    hasCardFrame && isAddingHere
                                      ? "divide-y divide-[var(--border-subtle)]"
                                      : ""
                                  }
                                >
                                  {/* Inline Group Quick-Add Composer */}
                                  {isAddingHere && (
                                    <form
                                      onSubmit={(e) => {
                                        e.preventDefault();
                                        handleInlineAddInGroup(
                                          group,
                                          groupDraftText,
                                        );
                                      }}
                                      className={`flex items-center gap-2 p-2 ${
                                        hasCardFrame
                                          ? ""
                                          : "rounded-lg border mb-2"
                                      }`}
                                      style={{
                                        backgroundColor: "var(--bg-surface)",
                                        borderColor: hasCardFrame
                                          ? undefined
                                          : "var(--accent)",
                                      }}
                                    >
                                      <input
                                        type="text"
                                        value={groupDraftText}
                                        onChange={(e) =>
                                          setGroupDraftText(e.target.value)
                                        }
                                        onKeyDown={(e) => {
                                          if (e.key === "Escape") {
                                            setAddingGroupKey(null);
                                            setGroupDraftText("");
                                          }
                                        }}
                                        placeholder={`Add to ${group.label}...`}
                                        autoFocus
                                        className="flex-1 min-w-0 bg-transparent text-xs outline-none px-1"
                                        style={{ color: "var(--text-primary)" }}
                                      />
                                      <button
                                        type="submit"
                                        disabled={!groupDraftText.trim()}
                                        className="h-9 sm:h-7 px-3 sm:px-2.5 rounded-md text-xs font-semibold disabled:opacity-40 cursor-pointer"
                                        style={{
                                          backgroundColor: "var(--accent)",
                                          color: "var(--accent-fg)",
                                        }}
                                      >
                                        Add
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setAddingGroupKey(null);
                                          setGroupDraftText("");
                                        }}
                                        aria-label="Cancel inline add"
                                        className="h-9 w-9 sm:h-7 sm:w-7 flex items-center justify-center rounded-md hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                                        style={{ color: "var(--text-muted)" }}
                                      >
                                        <X className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                                      </button>
                                    </form>
                                  )}

                                  {!collapsed &&
                                    (group.hasSubGroups ? (
                                      <div
                                        className={
                                          hasCardFrame
                                            ? "p-2 space-y-2"
                                            : "space-y-2"
                                        }
                                      >
                                        {group.subGroups.map((sub) => {
                                          const subGroupKey = `${groupKey}:${sub.key}`;
                                          const subCollapsed = Boolean(
                                            localState.collapsedGroups[
                                              subGroupKey
                                            ],
                                          );
                                          const isSubSublist =
                                            !isSmartScope &&
                                            effectiveThenBy === "sublist" &&
                                            Boolean(sub.listId);
                                          const isSubStatus =
                                            !isSmartScope &&
                                            effectiveThenBy === "status";
                                          const subStatusKey = isSubStatus
                                            ? (sub.key as ListItemStatus)
                                            : null;
                                          const SubStatusIcon =
                                            isSubStatus && subStatusKey
                                              ? STATUS_META[subStatusKey].icon
                                              : null;
                                          return (
                                            <div
                                              key={sub.key}
                                              className="rounded-lg border overflow-hidden shadow-xs"
                                              style={{
                                                backgroundColor:
                                                  "var(--bg-surface)",
                                                borderColor:
                                                  "var(--border-subtle)",
                                              }}
                                            >
                                              <button
                                                type="button"
                                                aria-expanded={!subCollapsed}
                                                onClick={() =>
                                                  setLocalState((prev) => ({
                                                    ...prev,
                                                    collapsedGroups: {
                                                      ...prev.collapsedGroups,
                                                      [subGroupKey]:
                                                        !prev.collapsedGroups[
                                                          subGroupKey
                                                        ],
                                                    },
                                                  }))
                                                }
                                                className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer text-left ${
                                                  !subCollapsed
                                                    ? "border-b"
                                                    : ""
                                                }`}
                                                style={{
                                                  borderColor:
                                                    "var(--border-subtle)",
                                                  backgroundColor:
                                                    "var(--bg-surface)",
                                                }}
                                              >
                                                <span
                                                  className="min-w-0 flex items-center gap-2 text-[13px] font-semibold tracking-tight"
                                                  style={{
                                                    color:
                                                      "var(--text-primary)",
                                                  }}
                                                >
                                                  {subCollapsed ? (
                                                    <ChevronRight
                                                      className="w-3.5 h-3.5 shrink-0"
                                                      style={{
                                                        color:
                                                          "var(--text-muted)",
                                                      }}
                                                    />
                                                  ) : (
                                                    <ChevronDown
                                                      className="w-3.5 h-3.5 shrink-0"
                                                      style={{
                                                        color:
                                                          "var(--text-muted)",
                                                      }}
                                                    />
                                                  )}
                                                  {isSubSublist && sub.icon ? (
                                                    <CollectionIcon
                                                      name={sub.icon}
                                                      className="w-3.5 h-3.5 shrink-0"
                                                      style={{
                                                        color:
                                                          "var(--text-secondary)",
                                                      }}
                                                    />
                                                  ) : SubStatusIcon ? (
                                                    <SubStatusIcon
                                                      className="w-3.5 h-3.5 shrink-0"
                                                      style={{
                                                        color:
                                                          "var(--text-secondary)",
                                                      }}
                                                    />
                                                  ) : null}
                                                  <span className="truncate">
                                                    {sub.label}
                                                  </span>
                                                  <span
                                                    className="font-mono tabular-nums text-[11px] font-medium px-1.5 py-0.5 rounded shrink-0"
                                                    style={{
                                                      backgroundColor:
                                                        "var(--bg-elevated)",
                                                      color:
                                                        "var(--text-muted)",
                                                    }}
                                                  >
                                                    {sub.items.length}
                                                  </span>
                                                </span>
                                              </button>
                                              {!subCollapsed &&
                                                renderItemsContainer(
                                                  sub.items,
                                                  subGroupKey,
                                                  true,
                                                )}
                                            </div>
                                          );
                                        })}
                                      </div>
                                    ) : (
                                      renderItemsContainer(
                                        group.items,
                                        undefined,
                                        hasCardFrame,
                                      )
                                    ))}
                                </div>
                              )}
                            </section>
                          );
                        })}

                        {/* Quick Drop Targets for Empty Status Groups While Dragging */}
                        {emptyStatusesForDrag.length > 0 && (
                          <div className="pt-1 space-y-1.5">
                            <div
                              className="text-[11px] font-medium"
                              style={{ color: "var(--text-muted)" }}
                            >
                              Drop to change status
                            </div>
                            <div className="flex flex-wrap gap-2">
                              {emptyStatusesForDrag.map((st) => {
                                const sm = STATUS_META[st];
                                const Icon = sm.icon;
                                const isHover = statusGroupDropTarget === st;
                                return (
                                  <div
                                    key={st}
                                    ref={(el) => {
                                      if (el)
                                        statusDropZoneRefs.current.set(st, el);
                                      else
                                        statusDropZoneRefs.current.delete(st);
                                    }}
                                    onDragOver={(e) => {
                                      if (!hasDraggedListItem(e)) {
                                        return;
                                      }
                                      e.preventDefault();
                                      e.dataTransfer.dropEffect = "move";
                                      setItemDropTarget(null);
                                      setStatusGroupDropTarget(st);
                                    }}
                                    onDragLeave={(e) => {
                                      if (
                                        !e.currentTarget.contains(
                                          e.relatedTarget as Node,
                                        )
                                      ) {
                                        setStatusGroupDropTarget((prev) =>
                                          prev === st ? null : prev,
                                        );
                                      }
                                    }}
                                    onDrop={(e) => {
                                      if (!hasDraggedListItem(e)) {
                                        return;
                                      }
                                      const itemIds = getDraggedItemIds(e);
                                      clearAllDragStates();
                                      if (itemIds.length === 0) return;
                                      e.preventDefault();
                                      handleChangeItemsStatus(itemIds, st);
                                    }}
                                    className="h-9 px-3 rounded-xl border border-dashed inline-flex items-center gap-1.5 text-xs font-medium transition-colors"
                                    style={{
                                      borderColor: isHover
                                        ? "var(--accent)"
                                        : "var(--border-strong)",
                                      backgroundColor: isHover
                                        ? "var(--accent-soft)"
                                        : "var(--bg-surface)",
                                      color: isHover
                                        ? "var(--accent)"
                                        : "var(--text-secondary)",
                                    }}
                                  >
                                    <Icon
                                      className="w-3.5 h-3.5"
                                      style={{ color: sm.color }}
                                    />
                                    <span>{sm.label}</span>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {/* Quick Drop Targets for Empty Sublists While Dragging */}
                        {emptySublistsForDrag.length > 0 && (
                          <div className="pt-1 space-y-1.5">
                            <div
                              className="text-[11px] font-medium"
                              style={{ color: "var(--text-muted)" }}
                            >
                              Drop to move to sublist
                            </div>
                            <div className="flex flex-wrap gap-2">
                              {emptySublistsForDrag.map((sub) => {
                                const isHover =
                                  sublistGroupDropTarget === sub.id;
                                const subColor =
                                  sub.color ||
                                  effectiveBaseList?.color ||
                                  "#4f46e5";
                                return (
                                  <div
                                    key={sub.id}
                                    onDragOver={(e) => {
                                      if (
                                        !e.dataTransfer.types.includes(
                                          "application/x-kanso-list-item-id",
                                        )
                                      ) {
                                        return;
                                      }
                                      e.preventDefault();
                                      e.dataTransfer.dropEffect = "move";
                                      setItemDropTarget(null);
                                      setSublistGroupDropTarget(sub.id);
                                    }}
                                    onDragLeave={(e) => {
                                      if (
                                        !e.currentTarget.contains(
                                          e.relatedTarget as Node,
                                        )
                                      ) {
                                        setSublistGroupDropTarget((prev) =>
                                          prev === sub.id ? null : prev,
                                        );
                                      }
                                    }}
                                    onDrop={(e) => {
                                      if (
                                        !e.dataTransfer.types.includes(
                                          "application/x-kanso-list-item-id",
                                        )
                                      ) {
                                        return;
                                      }
                                      const itemId =
                                        e.dataTransfer.getData(
                                          "application/x-kanso-list-item-id",
                                        ) || activeDragItemIdRef.current;
                                      clearAllDragStates();
                                      if (!itemId) return;
                                      e.preventDefault();
                                      handleMoveItemToList(itemId, sub.id);
                                    }}
                                    className="h-9 px-3 rounded-xl border border-dashed inline-flex items-center gap-1.5 text-xs font-medium transition-colors"
                                    style={{
                                      borderColor: isHover
                                        ? "var(--accent)"
                                        : "var(--border-strong)",
                                      backgroundColor: isHover
                                        ? "var(--accent-soft)"
                                        : "var(--bg-surface)",
                                      color: isHover
                                        ? "var(--accent)"
                                        : "var(--text-secondary)",
                                    }}
                                  >
                                    <CollectionIcon
                                      name={sub.icon}
                                      className="w-3.5 h-3.5"
                                      style={{ color: subColor }}
                                    />
                                    <span>{sub.title}</span>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {/* Subtle Keyboard Navigation Shortcut Hint (Table Mode) */}
                        {activeLayout.viewMode === "table" && (
                          <div
                            className="hidden lg:flex items-center justify-center gap-3 pt-1 text-[11px] font-mono"
                            style={{ color: "var(--text-muted)" }}
                          >
                            <span>↑↓ navigate</span>
                            <span>·</span>
                            <span>Space cycle status</span>
                            <span>·</span>
                            <span>Enter inspect</span>
                            <span>·</span>
                            <span>X select</span>
                            <span>·</span>
                            <span>Double-click title rename</span>
                          </div>
                        )}
                      </div>
                    )}
                  </>
                )}

                {/* CANVAS TAB: LINKED NOTES (Desktop & Mobile) */}
                {currentList && localState.subTab === "notes" && (
                  <div className="space-y-3 pb-8">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="text-xs font-semibold"
                        style={{ color: "var(--text-secondary)" }}
                      >
                        Linked Notes ({linkedNotes.length})
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setAttachModalKind("notes")}
                          className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1 hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                          style={{
                            backgroundColor: "var(--bg-surface)",
                            borderColor: "var(--border-subtle)",
                            color: "var(--text-secondary)",
                          }}
                        >
                          <Link2 className="w-3.5 h-3.5" />
                          <span>Attach</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onOpenDetail({
                              mode: "note",
                              draft: {
                                type: "note",
                                title: "",
                                listIds: [currentList.id],
                              },
                            })
                          }
                          className="h-8 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                          style={{
                            backgroundColor: "var(--accent)",
                            color: "var(--accent-fg)",
                          }}
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>New Note</span>
                        </button>
                      </div>
                    </div>
                    {renderLinkedNotesContent(false)}
                  </div>
                )}

                {/* CANVAS TAB: LINKED EVENTS (Desktop & Mobile) */}
                {currentList && localState.subTab === "events" && (
                  <div className="space-y-3 pb-8">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="text-xs font-semibold"
                        style={{ color: "var(--text-secondary)" }}
                      >
                        Linked Events ({linkedEvents.length})
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setAttachModalKind("events")}
                          className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1 hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                          style={{
                            backgroundColor: "var(--bg-surface)",
                            borderColor: "var(--border-subtle)",
                            color: "var(--text-secondary)",
                          }}
                        >
                          <Link2 className="w-3.5 h-3.5" />
                          <span>Attach</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onOpenDetail({
                              mode: "event",
                              draft: {
                                type: "event",
                                title: "",
                                listIds: [currentList.id],
                              },
                            })
                          }
                          className="h-8 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                          style={{
                            backgroundColor: "var(--accent)",
                            color: "var(--accent-fg)",
                          }}
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>New Event</span>
                        </button>
                      </div>
                    </div>
                    {renderLinkedEventsContent()}
                  </div>
                )}
              </section>
            )}

            {/* Floating Bottom Bulk Action Dock */}
            {(selectionMode || selectedIds.size > 0) && (
              <div className="pointer-events-none absolute inset-x-0 bottom-3 z-30 flex justify-center px-3">
                <div
                  className="pointer-events-auto rounded-2xl border px-3 py-2 flex flex-wrap items-center justify-between gap-2 w-full max-w-3xl"
                  style={{
                    backgroundColor: "var(--bg-elevated)",
                    borderColor: "var(--accent)",
                    boxShadow: "var(--shadow-popover)",
                  }}
                >
                  <div className="flex items-center gap-2 text-xs">
                    <span
                      className="font-semibold font-mono tabular-nums"
                      style={{ color: "var(--accent)" }}
                    >
                      {selectedIds.size} selected
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        if (
                          selectedIds.size === filteredItems.length &&
                          filteredItems.length > 0
                        ) {
                          setSelectedIds(new Set());
                        } else {
                          setSelectedIds(
                            new Set(filteredItems.map((i) => i.id)),
                          );
                        }
                      }}
                      className="px-2 py-1 rounded-md hover:bg-[var(--bg-surface-subtle)] font-medium cursor-pointer"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      {selectedIds.size === filteredItems.length &&
                      filteredItems.length > 0
                        ? "Clear"
                        : `Select all (${filteredItems.length})`}
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {!isResourcesScope && (
                      <ThemedSelect
                        value=""
                        disabled={selectedIds.size === 0}
                        placeholder="Set status..."
                        onChange={(v) => {
                          if (v) {
                            handleBulkStatus(v as ListItemStatus);
                          }
                        }}
                        options={STATUS_ORDER.map((st) => ({
                          value: st,
                          label: STATUS_META[st].label,
                        }))}
                        ariaLabel="Bulk set status"
                        menuTitle="Set Status"
                      />
                    )}

                    {activeLists.length > 1 && (
                      <ThemedSelect
                        value=""
                        disabled={selectedIds.size === 0}
                        placeholder="Move to list..."
                        onChange={(v) => {
                          if (v) {
                            handleBulkMoveList(v);
                          }
                        }}
                        options={flattenedLists.map((node) => ({
                          value: node.list.id,
                          label: formatIndentedListOptionLabel(node),
                        }))}
                        ariaLabel="Bulk move to list"
                        menuTitle="Move to List"
                      />
                    )}

                    {bulkTagOpen ? (
                      <form
                        onSubmit={handleBulkAddTag}
                        className="inline-flex items-center gap-1"
                      >
                        <input
                          type="text"
                          value={bulkTagInput}
                          onChange={(e) => setBulkTagInput(e.target.value)}
                          placeholder="tag"
                          autoFocus
                          className="h-8 w-24 px-2 rounded-lg border text-xs font-mono outline-none"
                          style={{
                            backgroundColor: "var(--bg-surface)",
                            borderColor: "var(--accent)",
                            color: "var(--text-primary)",
                          }}
                        />
                        <button
                          type="submit"
                          className="h-8 px-2.5 rounded-lg text-xs font-semibold cursor-pointer"
                          style={{
                            backgroundColor: "var(--accent)",
                            color: "var(--accent-fg)",
                          }}
                        >
                          Add
                        </button>
                      </form>
                    ) : (
                      <button
                        type="button"
                        disabled={selectedIds.size === 0}
                        onClick={() => setBulkTagOpen(true)}
                        className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1 disabled:opacity-45 cursor-pointer"
                        style={{
                          backgroundColor: "var(--bg-surface)",
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-secondary)",
                        }}
                      >
                        <Tag className="w-3 h-3" />
                        <span>Tag</span>
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={selectedIds.size === 0}
                      onClick={handleBulkDelete}
                      className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1 disabled:opacity-45 cursor-pointer"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--danger)",
                      }}
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Delete</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setSelectionMode(false);
                        setSelectedIds(new Set());
                        setBulkTagOpen(false);
                      }}
                      className="h-8 w-8 flex items-center justify-center rounded-lg hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                      style={{ color: "var(--text-muted)" }}
                      aria-label="Exit selection mode"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            )}

            </div>
          )}

          {/* DEDICATED DESKTOP ITEM INSPECTOR PANE */}
          {splitVisible && (
            <aside
              aria-label="Item inspector"
              className="hidden lg:flex lg:flex-col w-80 xl:w-[400px] shrink-0 border-l overflow-hidden"
              style={{
                borderColor: "var(--border-subtle)",
                backgroundColor: "var(--bg-canvas)",
              }}
            >
              {selectedInspectorItem ? (
                <ListItemInspector
                  key={selectedInspectorItem.id}
                  item={selectedInspectorItem}
                  lists={activeLists}
                  sameListTags={scopeUniqueTags}
                  onClose={() => {
                    setLocalState((prev) => ({
                      ...prev,
                      selectedItemId: null,
                    }));
                    if (isItemsSplitView) {
                      setSplitModeInspectorOpen(false);
                    } else {
                      setPrefs((p) => ({ ...p, splitOpen: false }));
                    }
                  }}
                  onOpenAsTab={handleOpenItemTab}
                  onJumpToBookLocation={onJumpToBookLocation}
                  onJumpToNote={onJumpToNote}
                  onPlayYouTubeItem={handlePlayYouTubeItem}
                />
              ) : (
                <div className="flex-1 flex flex-col items-center justify-center p-6 text-center space-y-2.5">
                  <ListIcon
                    className="w-6 h-6 opacity-40"
                    style={{ color: "var(--text-muted)" }}
                  />
                  <p
                    className="text-xs font-medium"
                    style={{ color: "var(--text-primary)" }}
                  >
                    Select an item to inspect
                  </p>
                  <p
                    className="text-xs max-w-[230px]"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Click any row or card to edit its details, URL, tags, and
                    rich notes inline.
                  </p>
                </div>
              )}
            </aside>
          )}
        </div>
      )}

      {/* Safe List Delete Confirmation Modal */}
      {(() => {
        const deleteBranchIds = deleteTargetList
          ? getDescendantListIds(deleteTargetList.id, listTreeIndex.childrenMap)
          : [];
        const deleteBranchIdSet = new Set(deleteBranchIds);
        const deleteListItemIds = deleteTargetList
          ? workspace.listItems
              .filter((it) => deleteBranchIdSet.has(it.listId))
              .map((it) => it.id)
          : [];
        const listLinkedStats = countLinkedNotesForListItems(
          workspace.entries,
          deleteListItemIds,
        );
        const otherFlatNodes = deleteTargetList
          ? flattenListTree(activeLists, deleteTargetList.id)
          : [];
        const labelById = new Map(
          otherFlatNodes.map((n) => [
            n.list.id,
            formatIndentedListOptionLabel(n),
          ]),
        );

        return (
          <DeleteListConfirmModal
            list={deleteTargetList}
            itemCount={deleteListItemIds.length}
            descendantCount={Math.max(0, deleteBranchIds.length - 1)}
            linkedNotesCount={listLinkedStats.totalAffectedNotes}
            exclusivelyLinkedNotesCount={
              listLinkedStats.exclusivelyLinkedNotes
            }
            sharedNotesCount={listLinkedStats.sharedNotes}
            otherLists={otherFlatNodes.map((n) => n.list)}
            getOptionLabel={(ol) => labelById.get(ol.id) || ol.title}
            onCancel={() => setDeleteTargetList(null)}
            onDelete={(moveToId, linkedNotesBehavior) => {
              if (!deleteTargetList) return;
              deleteList(deleteTargetList.id, moveToId, linkedNotesBehavior);
              setDeleteTargetList(null);
            }}
          />
        );
      })()}

      {/* Configurable New List Item Composer (Modal / Drawer / Sheet / Quick Bar / Quick Dock / Full Tab) */}
      <ListItemComposer
        open={Boolean(itemComposerRequest)}
        mode={(() => {
          const raw = isDesktop
            ? itemComposerPrefs.desktopMode
            : itemComposerPrefs.mobileMode;
          return raw === "instant" ? (isDesktop ? "modal" : "sheet") : raw;
        })()}
        lists={activeLists}
        defaultListId={itemComposerRequest?.listId || activeLists[0]?.id || ""}
        defaultStatus={itemComposerRequest?.status || "inbox"}
        defaultKeepAdding={itemComposerPrefs.keepAdding}
        existingItems={workspace.listItems}
        books={workspace.books}
        statusOptions={STATUS_ORDER.map((id) => ({
          id,
          label: STATUS_META[id].label,
        }))}
        onClose={() => setItemComposerRequest(null)}
        onSubmit={handleSubmitComposerItem}
        onJumpToExistingItem={(existing) => handleOpenItem(existing)}
      />

      {/* Import Library Books into Books / Audiobooks / Ebooks List */}
      <ImportLibraryBooksModal
        open={Boolean(importBooksTargetList)}
        listTitle={importBooksTargetList?.title || "List"}
        books={workspace.books}
        alreadyLinkedBookIds={linkedBookIdsInTargetList}
        onClose={() => setImportBooksTargetList(null)}
        onImport={(selectedBooks) => {
          if (!importBooksTargetList) return;
          let importedCount = 0;
          for (const book of selectedBooks) {
            if (linkedBookIdsInTargetList.has(book.id)) continue;
            const created = addListItem(
              importBooksTargetList.id,
              book.title?.trim() || "Untitled Book",
              "inbox",
            );
            if (!created) continue;
            const patch: Partial<ListItem> = {};
            if (book.author?.trim()) patch.provider = book.author.trim();
            if (book.coverDataUrl) patch.coverUrl = book.coverDataUrl;
            if (book.tags && book.tags.length > 0) {
              patch.tags = [...book.tags];
            }
            if (Object.keys(patch).length > 0) {
              updateListItem(created.id, patch);
            }
            setListItemBookLink(created.id, buildBookNoteLink(book));
            importedCount += 1;
          }
          setImportBooksTargetList(null);
          if (importedCount > 0) {
            pushToast(
              `Imported ${importedCount} ${importedCount === 1 ? "book" : "books"} into ${importBooksTargetList.title}`,
              "success",
            );
          }
        }}
      />

      {/* Bulk Delete Linked Notes Confirmation Modal */}
      {(() => {
        const bulkCounts = pendingBulkDeleteIds
          ? countLinkedNotesForListItems(workspace.entries, pendingBulkDeleteIds)
          : { exclusivelyLinkedNotes: 0, sharedNotes: 0, totalAffectedNotes: 0 };
        return (
          <DeleteListItemsConfirmModal
            open={Boolean(pendingBulkDeleteIds && pendingBulkDeleteIds.length > 0)}
            itemCount={pendingBulkDeleteIds?.length ?? 0}
            exclusivelyLinkedNotesCount={bulkCounts.exclusivelyLinkedNotes}
            sharedNotesCount={bulkCounts.sharedNotes}
            onCancel={() => setPendingBulkDeleteIds(null)}
            onConfirm={(behavior) => {
              if (pendingBulkDeleteIds) {
                commitBulkDelete(pendingBulkDeleteIds, behavior);
              }
            }}
          />
        );
      })()}

      {/* Attach Existing Notes / Events Modal */}
      <AttachLinkedEntriesModal
        open={Boolean(attachModalKind && linkedContextList)}
        kind={attachModalKind || "notes"}
        list={linkedContextList}
        entries={attachModalCandidates}
        onToggleEntry={handleToggleLinkedEntry}
        onClose={() => setAttachModalKind(null)}
      />

      {/* Target List Picker Modal / BottomSheet for Tab Strip "+" */}
      <TargetListPickerModal
        open={targetListPickerOpen}
        isDesktop={isDesktop}
        lists={activeLists}
        listItemCounts={listItemCountsByCollection}
        defaultListId={currentList?.id ?? activeTabItem?.listId ?? null}
        onClose={() => setTargetListPickerOpen(false)}
        onSelectList={handleCreateItemTabInList}
        onCreateList={openCreateListModal}
      />

      {/* Move Single Item Modal / BottomSheet */}
      <TargetListPickerModal
        open={Boolean(moveTargetItem)}
        isDesktop={isDesktop}
        mode="move"
        itemLabel={moveTargetItem?.title || "Untitled Item"}
        lists={activeLists}
        listItemCounts={listItemCountsByCollection}
        defaultListId={moveTargetItem?.listId ?? null}
        onClose={() => setMoveTargetItem(null)}
        onSelectList={(targetListId) => {
          if (moveTargetItem) {
            handleMoveItemToList(moveTargetItem.id, targetListId);
          }
          setMoveTargetItem(null);
        }}
        onCreateList={() => {
          setMoveTargetItem(null);
          openCreateListModal();
        }}
      />

      {/* Master List Search (Ctrl+K) */}
      <ListsQuickSwitcherModal
        open={quickSwitcherOpen}
        onClose={() => setQuickSwitcherOpen(false)}
        lists={activeLists}
        items={workspace.listItems}
        spaces={activeSpaces}
        statusOrder={STATUS_ORDER}
        statusMeta={STATUS_META}
        globalStatusCounts={globalStatusCounts}
        listItemCounts={listItemCountsByCollection}
        onSelectScope={handleSelectScope}
        onRevealItemInList={handleRevealItemInList}
      />

      {/* Mobile Slide-Up Filter & Layout Sheet */}
      <MobileListsFilterSheet
        open={mobileFilterOpen}
        onClose={() => setMobileFilterOpen(false)}
        isSmartScope={isSmartScope}
        hideStatusControls={isResourcesScope}
        hasSublists={effectiveHasSublists}
        includeNested={includeNested}
        onChangeIncludeNested={setIncludeNestedForScope}
        viewMode={activeLayout.viewMode}
        boardBy={effectiveBoardBy}
        onChangeBoardBy={(mode) =>
          setLocalState((prev) => ({
            ...prev,
            boardByByScope: {
              ...prev.boardByByScope,
              [scopeKey]: mode,
            },
          }))
        }
        cardStyle={activeCardStyle}
        isBookTrackingList={isBookTrackingScope}
        gridColumns={activeLayout.gridColumns}
        colorCardsByStatus={Boolean(activeLayout.colorCardsByStatus)}
        truncateTitles={prefs.truncateTitles}
        groupBy={effectiveGroupBy}
        thenBy={effectiveThenBy}
        sortBy={activeLayout.sortBy}
        statusFilter={localState.statusFilter}
        tagFilter={localState.tagFilter}
        uniqueTags={scopeUniqueTags}
        statusOptions={STATUS_ORDER.map((st) => ({
          id: st,
          label: STATUS_META[st].label,
          count: scopeStatusCounts[st],
        }))}
        visibility={activeItemVisibility}
        canOrganizeGroups={
          Boolean(activeOrganizeKind) && organizeEntries.length > 0
        }
        onOpenOrganizeGroups={() => setOrganizeGroupsOpen(true)}
        collapsibleGroupCount={collapsibleGroupKeys.length}
        areAllGroupsCollapsed={areAllGroupsCollapsed}
        onToggleCollapseAllGroups={handleToggleCollapseAllGroups}
        onChangeViewMode={(vm) => updateActiveLayout({ viewMode: vm })}
        onChangeCardStyle={(cs) => updateActiveLayout({ cardStyle: cs })}
        onChangeGridColumns={(cols) =>
          updateActiveLayout({ gridColumns: cols })
        }
        onToggleColorCardsByStatus={() =>
          updateActiveLayout({
            colorCardsByStatus: !activeLayout.colorCardsByStatus,
          })
        }
        onChangeTruncateTitles={(truncate) =>
          setPrefs((prev) => ({ ...prev, truncateTitles: truncate }))
        }
        onChangeGroupBy={(gb) => updateActiveLayout({ groupBy: gb })}
        onChangeThenBy={(tb) => updateActiveLayout({ thenBy: tb })}
        onChangeSortBy={(sb) => updateActiveLayout({ sortBy: sb })}
        onChangeStatusFilter={(st) =>
          setLocalState((prev) => ({ ...prev, statusFilter: st }))
        }
        onChangeTagFilter={(tag) =>
          setLocalState((prev) => ({ ...prev, tagFilter: tag }))
        }
        onToggleVisibility={toggleItemVisibility}
        onChangeUrlDisplay={setItemUrlDisplay}
        onResetVisibility={resetItemVisibility}
        onResetLayout={handleResetLayout}
        onResetOrganize={handleResetOrganize}
        onResetFilters={() =>
          setLocalState((prev) => ({
            ...prev,
            statusFilter: "all",
            tagFilter: "all",
          }))
        }
        onResetAll={handleResetDisplayAll}
      />

      {activeOrganizeKind && (
        <OrganizeGroupsModal
          open={organizeGroupsOpen}
          onClose={() => setOrganizeGroupsOpen(false)}
          kind={activeOrganizeKind}
          groups={organizeEntries}
          hasCustomOrder={
            getSavedGroupOrder(scopeGroupPrefs, activeOrganizeKind).length > 0
          }
          onReorder={(orderedKeys) =>
            handleReorderGroups(activeOrganizeKind, orderedKeys)
          }
          onToggleHidden={(key) =>
            handleToggleGroupHidden(activeOrganizeKind, key)
          }
          onToggleCollapsed={(key) =>
            handleToggleGroupCollapsed(activeOrganizeKind, key)
          }
          onResetOrder={() => handleResetGroupOrder(activeOrganizeKind)}
          onShowAll={() => handleShowAllGroups(activeOrganizeKind)}
        />
      )}

      {/* Unified Global Lists Settings (anchored popover on desktop, bottom sheet on mobile) */}
      <ListsGlobalDisplayModal
        open={globalDisplayOpen}
        onClose={() => setGlobalDisplayOpen(false)}
        isDesktop={isDesktop}
        defaultViewMode={prefs.viewMode}
        cardStyle={normalizeListsCardStyle(prefs.cardStyle)}
        colorCardsByStatus={Boolean(prefs.colorCardsByStatus)}
        defaultGroupBy={prefs.groupBy}
        defaultSortBy={prefs.sortBy}
        includeNestedDefault={globalDefaults.includeNestedDefault}
        itemVisibility={prefs.itemVisibility}
        droppedCollapsedDefault={globalDefaults.droppedCollapsedDefault}
        onChangeDefaultViewMode={(mode) =>
          setPrefs((prev) => ({ ...prev, viewMode: mode }))
        }
        onChangeCardStyle={(style) =>
          setPrefs((prev) => ({ ...prev, cardStyle: style }))
        }
        onChangeColorCardsByStatus={(enabled) =>
          setPrefs((prev) => ({ ...prev, colorCardsByStatus: enabled }))
        }
        onChangeDefaultGroupBy={(groupBy) =>
          setPrefs((prev) => ({ ...prev, groupBy }))
        }
        onChangeDefaultSortBy={(sortBy) =>
          setPrefs((prev) => ({ ...prev, sortBy }))
        }
        onChangeIncludeNestedDefault={(enabled) =>
          setGlobalDefaults((prev) => ({
            ...prev,
            includeNestedDefault: enabled,
          }))
        }
        onToggleItemVisibility={(key) =>
          setPrefs((prev) => ({
            ...prev,
            itemVisibility: {
              ...prev.itemVisibility,
              [key]: !prev.itemVisibility[key],
            },
          }))
        }
        onChangeUrlDisplay={(mode) =>
          setPrefs((prev) => ({
            ...prev,
            itemVisibility: {
              ...prev.itemVisibility,
              urlDisplay: mode,
            },
          }))
        }
        onResetItemVisibility={() =>
          setPrefs((prev) => ({
            ...prev,
            itemVisibility: { ...DEFAULT_LISTS_ITEM_VISIBILITY },
          }))
        }
        onChangeDroppedCollapsedDefault={(collapsed) => {
          setGlobalDefaults((prev) => ({
            ...prev,
            droppedCollapsedDefault: collapsed,
          }));
          setLocalState((prev) => ({
            ...prev,
            droppedCollapsed: collapsed,
          }));
        }}
        onResetAll={() => {
          setPrefs((prev) => ({
            ...prev,
            viewMode: "grid",
            cardStyle: "editorial",
            colorCardsByStatus: false,
            groupBy: "status",
            thenBy: "none",
            sortBy: "custom",
            itemVisibility: { ...DEFAULT_LISTS_ITEM_VISIBILITY },
          }));
          setGlobalDefaults({
            includeNestedDefault: false,
            droppedCollapsedDefault: false,
          });
          setLocalState((prev) => ({
            ...prev,
            droppedCollapsed: false,
          }));
          pushToast("Reset Global Lists settings", "neutral");
        }}
        onApplyToAll={() => {
          setPrefs((prev) => ({
            ...prev,
            perListVisibility: {},
          }));
          setLocalState((prev) => ({
            ...prev,
            perListLayout: {},
            includeNestedByScope: {},
            droppedCollapsed: globalDefaults.droppedCollapsedDefault,
          }));
          pushToast("Applied defaults to all lists", "success");
        }}
      />

      {duplicateUrlNotice && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-[60] max-w-sm rounded-xl border px-3.5 py-2.5 flex items-center gap-3"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--warning)",
            boxShadow: "var(--shadow-popover)",
          }}
        >
          <div className="min-w-0 flex-1">
            <div
              className="text-xs font-semibold truncate"
              style={{ color: "var(--text-primary)" }}
            >
              Already saved ({duplicateUrlNotice.domain})
            </div>
            <div
              className="text-[11px] truncate"
              style={{ color: "var(--text-muted)" }}
            >
              {duplicateUrlNotice.existingTitle}
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              const existing = listItemById.get(duplicateUrlNotice.existingItemId);
              if (existing) {
                handleRevealItemInList(existing);
              }
              setDuplicateUrlNotice(null);
            }}
            className="text-xs font-semibold px-2.5 py-1 rounded-lg border shrink-0 cursor-pointer hover:bg-[var(--bg-surface-hover)]"
            style={{
              borderColor: "var(--accent)",
              color: "var(--accent)",
            }}
          >
            Open
          </button>
          <button
            type="button"
            onClick={() => setDuplicateUrlNotice(null)}
            aria-label="Dismiss duplicate warning"
            className="h-6 w-6 flex items-center justify-center rounded-md hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
            style={{ color: "var(--text-muted)" }}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Create / Edit List Modal */}
      <BottomSheet
        isOpen={Boolean(listModal)}
        onClose={() => setListModal(null)}
        responsiveModal
        maxWidthClass="sm:max-w-md"
        maxHeightClass="max-h-[90dvh]"
        title={
          listModal
            ? listModal.mode === "create"
              ? listModal.parentId
                ? "New Sublist"
                : "New List"
              : "Edit List"
            : ""
        }
        ariaLabel={
          listModal
            ? listModal.mode === "create"
              ? listModal.parentId
                ? "New Sublist"
                : "New List"
              : "Edit List"
            : "List"
        }
      >
        {listModal && (
          <form
            onSubmit={handleSaveListModal}
            className="px-5 py-4 space-y-4"
          >

            <div className="space-y-1.5">
              <label
                className="text-xs font-medium"
                style={{ color: "var(--text-secondary)" }}
              >
                Name
              </label>
              <input
                type="text"
                value={listModal.title}
                onChange={(e) =>
                  setListModal({ ...listModal, title: e.target.value })
                }
                placeholder={
                  listModal.parentId
                    ? "e.g. Philosophy, Systems, Reading Queue..."
                    : "e.g. Ship Roadmap, Design Tools..."
                }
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
                List Type
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {(
                  [
                    {
                      id: "checklist" as ListCollectionType,
                      label: "Checklist",
                      hint: "Checkboxes & status workflow",
                      icon: CheckSquare,
                    },
                    {
                      id: "reference" as ListCollectionType,
                      label: "Reference",
                      hint: "Evergreen entries without status",
                      icon: FileText,
                    },
                    {
                      id: "bookmark" as ListCollectionType,
                      label: "Bookmark",
                      hint: "Saved web links with auto-previews",
                      icon: Bookmark,
                    },
                  ] as const
                ).map((opt) => {
                  const active =
                    normalizeListCollectionType(listModal.listType) === opt.id;
                  const TypeIcon = opt.icon;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        setListModal({ ...listModal, listType: opt.id })
                      }
                      className="p-2.5 rounded-xl border text-left transition-colors cursor-pointer space-y-1"
                      style={{
                        backgroundColor: active
                          ? "var(--accent-soft)"
                          : "var(--bg-surface)",
                        borderColor: active
                          ? "var(--accent)"
                          : "var(--border-subtle)",
                        color: active
                          ? "var(--accent)"
                          : "var(--text-primary)",
                      }}
                    >
                      <div className="flex items-center gap-1.5 text-xs font-semibold">
                        <TypeIcon className="w-3.5 h-3.5 shrink-0" />
                        <span>{opt.label}</span>
                      </div>
                      <p
                        className="text-[11px] leading-snug"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {opt.hint}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label
                  className="text-xs font-medium"
                  style={{ color: "var(--text-secondary)" }}
                >
                  Color
                </label>
                <span
                  className="text-[11px] font-mono tabular-nums uppercase"
                  style={{ color: "var(--text-muted)" }}
                >
                  {listModal.color || DEFAULT_LIST_COLOR}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {LIST_COLOR_SWATCHES.map((hex) => {
                  const activeColor = (
                    listModal.color || DEFAULT_LIST_COLOR
                  ).toLowerCase();
                  const selected = activeColor === hex.toLowerCase();
                  return (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => {
                        setListModal({ ...listModal, color: hex });
                        setListColorHexDraft(hex);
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
                      {selected && <Check className="w-3.5 h-3.5 sm:w-3 sm:h-3 text-white" />}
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
                    backgroundColor: listModal.color || DEFAULT_LIST_COLOR,
                  }}
                >
                  <input
                    type="color"
                    aria-label="Custom color picker"
                    value={
                      normalizeHexColor(listModal.color) || DEFAULT_LIST_COLOR
                    }
                    onChange={(e) => {
                      const next = e.target.value.toLowerCase();
                      setListModal({ ...listModal, color: next });
                      setListColorHexDraft(next);
                    }}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                  />
                </label>
                <input
                  type="text"
                  value={listColorHexDraft}
                  onChange={(e) => {
                    const nextRaw = e.target.value;
                    setListColorHexDraft(nextRaw);
                    const trimmed = nextRaw.trim();
                    const withHash = trimmed.startsWith("#")
                      ? trimmed
                      : `#${trimmed}`;
                    if (/^#[0-9a-fA-F]{6}$/.test(withHash)) {
                      setListModal({
                        ...listModal,
                        color: withHash.toLowerCase(),
                      });
                    }
                  }}
                  onBlur={() => {
                    const normalized = normalizeHexColor(listColorHexDraft);
                    if (normalized) {
                      setListModal({ ...listModal, color: normalized });
                      setListColorHexDraft(normalized);
                    } else {
                      setListColorHexDraft(
                        listModal.color || DEFAULT_LIST_COLOR,
                      );
                    }
                  }}
                  placeholder="#4f46e5"
                  maxLength={7}
                  aria-label="Custom hex color"
                  className="flex-1 min-w-0 h-9 sm:h-8 px-2.5 rounded-lg border text-xs font-mono uppercase outline-none focus:border-[var(--accent)]"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }}
                />
              </div>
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
                  <CollectionIcon
                    name={listModal.icon}
                    className="w-3.5 h-3.5"
                    style={{ color: listModal.color || DEFAULT_LIST_COLOR }}
                  />
                  <span>{listModal.icon}</span>
                </span>
              </div>
              <IconPicker
                value={listModal.icon}
                accentColor={listModal.color || DEFAULT_LIST_COLOR}
                onChange={(key) => setListModal({ ...listModal, icon: key })}
              />
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setListModal(null)}
                className="h-9 sm:h-8 px-3.5 sm:px-3 rounded-lg border text-xs font-medium cursor-pointer"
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
                disabled={!listModal.title.trim()}
                className="h-9 sm:h-8 px-4 sm:px-3.5 rounded-lg text-xs font-semibold disabled:opacity-40 cursor-pointer"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-fg)",
                }}
              >
                {listModal.mode === "create"
                  ? listModal.parentId
                    ? "Create Sublist"
                    : "Create List"
                  : "Save"}
              </button>
            </div>
          </form>
        )}
      </BottomSheet>

      {/* Create / Edit List Space Modal */}
      <ListSpaceModal
        open={Boolean(spaceModal)}
        mode={spaceModal?.mode || "create"}
        initialSpace={spaceModal?.space ?? null}
        lists={activeLists}
        allItems={workspace.listItems}
        allWorkspaceTags={allWorkspaceTags}
        onClose={() => setSpaceModal(null)}
        onSave={handleSaveSpaceModal}
      />

      {/* Mobile Long-Press Action Sheet */}
      <ListsMobileActionSheet
        item={mobileActionItem}
        parentList={
          mobileActionItem ? listById.get(mobileActionItem.listId) || null : null
        }
        isSelected={
          mobileActionItem ? selectedIds.has(mobileActionItem.id) : false
        }
        onClose={() => setMobileActionItem(null)}
        onOpenItem={(it) => handleOpenItem(it)}
        onOpenInNewTab={(it) =>
          handleOpenItemTab(it.id, { newTab: true, activate: true })
        }
        onChangeStatus={(it, status) => handleChangeItemStatus(it.id, status)}
        onMoveItem={(it) => setMoveTargetItem(it)}
        onToggleSelect={(it) => {
          setSelectionMode(true);
          toggleItemSelection(it.id);
        }}
        onDeleteItem={(it) => {
          const counts = countLinkedNotesForListItems(workspace.entries, [
            it.id,
          ]);
          if (counts.totalAffectedNotes > 0) {
            setPendingBulkDeleteIds([it.id]);
          } else {
            commitBulkDelete([it.id], "keep");
          }
        }}
      />

      {/* Mobile Workspace Tree Drawer (≡ Button on < lg) */}
      <MobileTreeDrawer
        isOpen={mobileTreeDrawerOpen}
        onClose={() => setMobileTreeDrawerOpen(false)}
        title="Lists Workspace"
        subtitle={`${activeSpaces.length} spaces · ${activeLists.length} lists · ${workspace.listItems.length} items`}
        headerActions={
          <button
            type="button"
            onClick={() => {
              setMobileTreeDrawerOpen(false);
              openCreateListModal();
            }}
            className="h-8 px-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-fg)",
            }}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New List</span>
          </button>
        }
      >
        <ListsWorkspaceTree
          variant="tab"
          lists={activeLists}
          spaces={activeSpaces}
          listItemCounts={listItemCountsByCollection}
          directListItemCounts={directListItemCountsByCollection}
          spaceMatchedCountMap={spaceMatchedCountMap}
          globalStatusCounts={globalStatusCounts}
          smartHubCounts={smartHubCounts}
          statusOrder={STATUS_ORDER}
          statusMeta={STATUS_META}
          scope={scope}
          isScopeActiveOnCanvas={isScopeActiveOnCanvas}
          sectionsCollapsed={localState.sidebarSectionsCollapsed}
          expandedListIds={localState.expandedListIds}
          onToggleExpandList={(listId) =>
            setLocalState((prev) => ({
              ...prev,
              expandedListIds: {
                ...prev.expandedListIds,
                [listId]: !prev.expandedListIds[listId],
              },
            }))
          }
          onExpandAllLists={handleExpandAllLists}
          onCollapseAllLists={handleCollapseAllLists}
          onToggleSection={(section) =>
            setLocalState((prev) => ({
              ...prev,
              sidebarSectionsCollapsed: {
                ...prev.sidebarSectionsCollapsed,
                [section]: !prev.sidebarSectionsCollapsed[section],
              },
            }))
          }
          onOpenQuickSwitcher={() => {
            setMobileTreeDrawerOpen(false);
            setQuickSwitcherOpen(true);
          }}
          onSelectScope={(nextScope, opts) => {
            setMobileTreeDrawerOpen(false);
            handleSelectScope(nextScope, opts);
          }}
          onCreateList={() => {
            setMobileTreeDrawerOpen(false);
            openCreateListModal();
          }}
          onCreateSublist={(parent) => {
            setMobileTreeDrawerOpen(false);
            openCreateSublistModal(parent);
          }}
          onRenameList={(listId, title) => updateList(listId, { title })}
          onUpdateListAppearance={(listId, patch) => updateList(listId, patch)}
          onEditList={(list) => {
            setMobileTreeDrawerOpen(false);
            setListModal({
              mode: "edit",
              list,
              title: list.title,
              icon: list.icon,
              color: list.color || DEFAULT_LIST_COLOR,
              listType: normalizeListCollectionType(list.listType),
              parentId: list.parentId ?? null,
            });
          }}
          onDeleteList={(list) => {
            setMobileTreeDrawerOpen(false);
            setDeleteTargetList(list);
          }}
          onReorderList={reorderLists}
          onCreateSpace={() => {
            setMobileTreeDrawerOpen(false);
            setSpaceModal({ mode: "create" });
          }}
          onEditSpace={(sp) => {
            setMobileTreeDrawerOpen(false);
            setSpaceModal({ mode: "edit", space: sp });
          }}
          onDeleteSpace={(sp) => {
            setMobileTreeDrawerOpen(false);
            handleDeleteSpace(sp);
          }}
          onReorderSpace={reorderListSpaces}
          onAddItemToSpace={handleAddItemToSpace}
          onMoveItemToList={handleMoveItemToList}
          onChangeItemStatus={handleChangeItemStatus}
          activeDragItemIdRef={activeDragItemIdRef}
          onClearAllDragStates={clearAllDragStates}
        />
      </MobileTreeDrawer>

      {/* New Tab Hub Modal (+ Button) */}
      <NewTabHubModal<ListsDestination>
        isOpen={newTabHubOpen}
        onClose={() => setNewTabHubOpen(false)}
        title="Open in New Lists Tab"
        searchPlaceholder="Search spaces, lists, items, or statuses..."
        quickActions={newTabHubQuickActions}
        smartViews={newTabHubSmartViews}
        containers={newTabHubContainers}
        containerSectionLabel="Spaces & Lists"
        recentItems={newTabHubRecentItems}
        recentSectionLabel="Recent List Items"
        onSelectDestination={(dest) =>
          navigateListsTab(dest, { newTab: true, activate: true })
        }
      />

      {quickEditItem && (
        <ListItemQuickEditModal
          key={quickEditItem.id}
          item={quickEditItem}
          lists={activeLists}
          sameListTags={scopeUniqueTags}
          courseProgress={courseProgressMap[quickEditItem.id]}
          autoPlayVideo={quickEditAutoPlay}
          onClose={() => {
            setQuickEditItemId(null);
            setQuickEditAutoPlay(false);
          }}
          onOpenAsTab={(itemId, options) => {
            setQuickEditItemId(null);
            setQuickEditAutoPlay(false);
            if (options?.resumeVideo) {
              studyPlayNonceRef.current += 1;
              setStudyPlayLaunchRequest({
                itemId,
                nonce: studyPlayNonceRef.current,
              });
            }
            handleOpenItemTab(itemId, { activate: true });
          }}
          onDuplicateItem={handleDuplicateQuickEditItem}
          onOpenAttachEvents={() => setAttachModalKind("events")}
          onJumpToBookLocation={
            onJumpToBookLocation
              ? (bookLink) => {
                  setQuickEditItemId(null);
                  setQuickEditAutoPlay(false);
                  onJumpToBookLocation(bookLink);
                }
              : undefined
          }
          onJumpToNote={
            onJumpToNote
              ? (noteId) => {
                  setQuickEditItemId(null);
                  setQuickEditAutoPlay(false);
                  onJumpToNote(noteId);
                }
              : undefined
          }
          onJumpToEvent={(ev) => {
            setQuickEditItemId(null);
            setQuickEditAutoPlay(false);
            onOpenDetail({ mode: "event", id: ev.id });
          }}
          onPlayYouTubeItem={(itemId) => {
            setQuickEditAutoPlay(true);
            setQuickEditItemId(itemId);
          }}
        />
      )}
      </div>
    </div>
  );
};
