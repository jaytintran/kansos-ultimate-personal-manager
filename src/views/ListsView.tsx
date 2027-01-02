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
  Home,
  Inbox,
  LayoutGrid,
  Layers,
  Leaf,
  Link2,
  List as ListIcon,
  ListFilter,
  Lock,
  Monitor,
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
  Star,
  Table2,
  Tag,
  Trash2,
  UserRound,
  X,
  XCircle,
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
import { ListProviderInput } from "../components/lists/ListTaxonomyPicker";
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
import {
  ListsMobileBottomBar,
  type ListsMobileBreadcrumbSegment,
} from "../components/lists/ListsMobileBottomBar";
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
import { MobileTreeDrawer } from "../components/workspace/MobileTreeDrawer";
import { TargetListPickerModal } from "../components/lists/TargetListPickerModal";
import { DeleteListItemsConfirmModal } from "../components/lists/DeleteListItemsConfirmModal";
import { ListItemQuickEditModal } from "../components/lists/ListItemQuickEditModal";
import {
  buildKanbanColumnsForAll,
  buildKanbanColumnsForDates,
  buildKanbanColumnsForList,
  buildKanbanColumnsForPlatforms,
  buildKanbanColumnsForProviders,
  buildKanbanColumnsForSmartTab,
  buildKanbanColumnsForSublists,
  buildKanbanColumnsForTags,
  buildKanbanColumnsForTopics,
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
  buildPlatformDirectory,
  buildProviderDirectory,
  buildTagsDirectory,
  buildTopicsDirectory,
  getListItemPlatform,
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

import { CustomSmartViewsModal } from "../components/workspace/CustomSmartViewsModal";
import {
  type CustomSmartViewPropertyTabMode,
  type CustomSmartViewTabMode,
  evaluateCustomSmartViewListItemRule,
  formatSmartViewRuleLabel,
  loadCustomSmartViewAddedTabModes,
  loadCustomSmartViewTabMode,
  matchesCustomSmartViewListItem,
  saveCustomSmartViewAddedTabModes,
  saveCustomSmartViewTabMode,
  useCustomSmartViews,
} from "../lib/customSmartViews";

type ListsSubTab = "items" | "notes" | "events";
type ContextPaneTab = "notes" | "events";
type RightPaneMode = "inspector" | "linked";

type ListsScope =
  | { kind: "list"; listId: string }
  | { kind: "smart"; status: ListItemStatus }
  | { kind: "smart_hub"; hub: ListsSmartHubKind; selected?: string | null }
  | { kind: "custom_smart"; smartViewId: string; selected?: string | null }
  | { kind: "space"; spaceId: string };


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
  platformFilter?: string;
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

// Bumped to v2/v3 once so messy legacy inspector/split/space prefs reset cleanly to simple defaults
const PREFS_KEY = "kanso_lists_prefs_v2";
// Intentionally excluded from viewPreferences.ts & GitHub Gist sync (device-local workspace memory)
const LOCAL_WORKSPACE_KEY = "kanso_lists_workspace_state_v2";
const LISTS_SCOPE_STORAGE_KEY = "kanso_lists_scope_v1";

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

const VALID_SMART_HUB_KINDS: ReadonlySet<ListsSmartHubKind> = new Set([
  "status",
  "topics",
  "tags",
  "provider",
  "platform",
  "domain",
]);

function getScopeStorageKey(scope: ListsScope): string {
  if (scope.kind === "smart") return `smart:${scope.status}`;
  if (scope.kind === "smart_hub") {
    return `smart_hub:${scope.hub}:${encodeURIComponent(scope.selected ?? "")}`;
  }
  if (scope.kind === "custom_smart") {
    return `custom_smart:${scope.smartViewId}:${encodeURIComponent(scope.selected ?? "")}`;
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
        ...parsed,
        viewMode: normalizeListsViewMode(parsed?.viewMode),
        cardStyle: normalizeListsCardStyle(parsed?.cardStyle),
        itemOpenMode: "modal",
        splitOpen: false,
        inspectorEnabled: false,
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
    splitOpen: false,
    inspectorEnabled: false,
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
    hub?: unknown;
    smartViewId?: unknown;
    selected?: unknown;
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
  if (cand.kind === "smart_hub") {
    return (
      typeof cand.hub === "string" &&
      VALID_SMART_HUB_KINDS.has(cand.hub as ListsSmartHubKind)
    );
  }
  if (cand.kind === "custom_smart") {
    return (
      typeof cand.smartViewId === "string" && cand.smartViewId.length > 0
    );
  }
  return false;
}

function isSameListsScope(a: ListsScope, b: ListsScope): boolean {
  if (a.kind !== b.kind) return false;
  if (a.kind === "list" && b.kind === "list") return a.listId === b.listId;
  if (a.kind === "space" && b.kind === "space") return a.spaceId === b.spaceId;
  if (a.kind === "smart" && b.kind === "smart") return a.status === b.status;
  if (a.kind === "smart_hub" && b.kind === "smart_hub") {
    return a.hub === b.hub && (a.selected ?? null) === (b.selected ?? null);
  }
  if (a.kind === "custom_smart" && b.kind === "custom_smart") {
    return (
      a.smartViewId === b.smartViewId &&
      (a.selected ?? null) === (b.selected ?? null)
    );
  }
  return false;
}

function loadPersistedListsScope(fallbackListId: string): ListsScope {
  const defaultScope: ListsScope = fallbackListId
    ? { kind: "list", listId: fallbackListId }
    : { kind: "smart", status: "inbox" };
  if (typeof localStorage === "undefined") return defaultScope;
  try {
    const raw = localStorage.getItem(LISTS_SCOPE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as unknown;
      if (isValidListsScope(parsed) && parsed.kind !== "space") {
        return parsed;
      }
    }
    const rawLegacyTabs = localStorage.getItem("kanso_lists_single_tabs_v3");
    if (rawLegacyTabs) {
      const parsed = JSON.parse(rawLegacyTabs) as { overviewScope?: unknown };
      if (
        isValidListsScope(parsed?.overviewScope) &&
        parsed.overviewScope.kind !== "space"
      ) {
        return parsed.overviewScope;
      }
    }
    return defaultScope;
  } catch {
    return defaultScope;
  }
}

function loadLocalWorkspaceState(): ListsWorkspaceState {
  const defaults: ListsWorkspaceState = {
    statusFilter: "all",
    tagFilter: "all",
    platformFilter: "all",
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
      platformFilter:
        typeof parsed.platformFilter === "string" ? parsed.platformFilter : "all",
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

  // Simple single-scope + optional Full Page item state (no horizontal tab strip)
  const [overviewScope, setOverviewScope] = useState<ListsScope>(() =>
    loadPersistedListsScope(activeLists[0]?.id || ""),
  );
  const [fullPageItemId, setFullPageItemId] = useState<string | null>(null);
  const [mobileTreeDrawerOpen, setMobileTreeDrawerOpen] = useState(false);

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
  const [groupMenuOpen, setGroupMenuOpen] = useState(false);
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
  const [bulkTagOpen, setBulkTagOpen] = useState(false);
  const [bulkEditOpen, setBulkEditOpen] = useState(false);
  const [bulkEditState, setBulkEditState] = useState<{
    applyStatus: boolean;
    status: ListItemStatus;
    applyList: boolean;
    listId: string;
    applyTags: boolean;
    tags: string[];
    tagsMode: TagChipMode;
    applyTopics: boolean;
    topics: string[];
    topicsMode: TagChipMode;
    applyProvider: boolean;
    provider: string;
    applyPlatform: boolean;
    platform: string;
    applyRating: boolean;
    rating: number;
  }>({
    applyStatus: false,
    status: "inbox",
    applyList: false,
    listId: "",
    applyTags: false,
    tags: [],
    tagsMode: "add",
    applyTopics: false,
    topics: [],
    topicsMode: "add",
    applyProvider: false,
    provider: "",
    applyPlatform: false,
    platform: "",
    applyRating: false,
    rating: 0,
  });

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

  const activeTabItem = useMemo(
    () =>
      fullPageItemId ? listItemById.get(fullPageItemId) ?? null : null,
    [fullPageItemId, listItemById],
  );

  const scope: ListsScope = overviewScope;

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

  // Persist active scope on device only
  useEffect(() => {
    try {
      localStorage.setItem(LISTS_SCOPE_STORAGE_KEY, JSON.stringify(overviewScope));
    } catch {
      // Ignore
    }
  }, [overviewScope]);

  // Reconcile overviewScope if lists change; Spaces are removed so redirect any space scope cleanly
  useEffect(() => {
    if (
      overviewScope.kind === "space" ||
      (overviewScope.kind === "list" && !listById.has(overviewScope.listId))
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
  }, [activeLists, listById, overviewScope, smartAddTargetListId]);

  // Reconcile selectedItemId and fullPageItemId when items are deleted
  useEffect(() => {
    setLocalState((prev) => {
      if (prev.selectedItemId && !listItemById.has(prev.selectedItemId)) {
        return { ...prev, selectedItemId: null };
      }
      return prev;
    });
    setFullPageItemId((prev) => (prev && !listItemById.has(prev) ? null : prev));
  }, [listItemById]);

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
  const { views: customSmartViews } = useCustomSmartViews("lists");
  const [customSmartViewsModalState, setCustomSmartViewsModalState] = useState<{
    open: boolean;
    editId?: string | null;
  }>({ open: false, editId: null });
  const activeCustomSmartView = useMemo(
    () =>
      scope.kind === "custom_smart"
        ? customSmartViews.find((v) => v.id === scope.smartViewId) || null
        : null,
    [scope, customSmartViews],
  );
  const [customSmartTabModes, setCustomSmartTabModes] = useState<
    Record<string, CustomSmartViewTabMode>
  >({});
  const [addedCustomSmartTabModes, setAddedCustomSmartTabModes] = useState<
    CustomSmartViewPropertyTabMode[]
  >(() => loadCustomSmartViewAddedTabModes());
  const activeCustomSmartTabMode: CustomSmartViewTabMode = activeCustomSmartView
    ? (customSmartTabModes[activeCustomSmartView.id] ??
        loadCustomSmartViewTabMode(activeCustomSmartView.id))
    : "root_lists";
  const handleChangeCustomSmartTabMode = useCallback(
    (viewId: string, nextMode: CustomSmartViewTabMode) => {
      saveCustomSmartViewTabMode(viewId, nextMode);
      setCustomSmartTabModes((prev) => ({ ...prev, [viewId]: nextMode }));
      setOverviewScope((prev) =>
        prev.kind === "custom_smart" && prev.smartViewId === viewId
          ? { kind: "custom_smart", smartViewId: viewId, selected: null }
          : prev,
      );
    },
    [],
  );
  const handleAddCustomSmartTabMode = useCallback(
    (mode: CustomSmartViewPropertyTabMode) => {
      setAddedCustomSmartTabModes((prev) => {
        if (prev.includes(mode)) return prev;
        const next = [...prev, mode];
        saveCustomSmartViewAddedTabModes(next);
        return next;
      });
    },
    [],
  );
  const handleRemoveCustomSmartTabMode = useCallback(
    (mode: CustomSmartViewPropertyTabMode) => {
      setAddedCustomSmartTabModes((prev) => {
        const next = prev.filter((m) => m !== mode);
        saveCustomSmartViewAddedTabModes(next);
        return next;
      });
      if (activeCustomSmartView && activeCustomSmartTabMode === mode) {
        handleChangeCustomSmartTabMode(activeCustomSmartView.id, "root_lists");
      }
    },
    [activeCustomSmartView, activeCustomSmartTabMode, handleChangeCustomSmartTabMode],
  );
  const activeCustomSmartSelected: string | null =
    scope.kind === "custom_smart" ? scope.selected ?? null : null;
  const isSmartScope =
    scope.kind === "smart" ||
    scope.kind === "smart_hub" ||
    scope.kind === "custom_smart";
  const isSpaceScope = scope.kind === "space";
  const currentList =
    scope.kind === "list"
      ? activeLists.find((l) => l.id === scope.listId) || null
      : null;

  const providerDirectory = useMemo(
    () => buildProviderDirectory(workspace.listItems),
    [workspace.listItems],
  );
  const platformDirectory = useMemo(
    () => buildPlatformDirectory(workspace.listItems),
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
      platform: platformDirectory.length,
      domain: domainDirectory.length,
    }),
    [
      workspace.listItems,
      listById,
      topicsDirectory.length,
      tagsDirectory.length,
      providerDirectory.length,
      platformDirectory.length,
      domainDirectory.length,
    ],
  );
  const currentSpace =
    scope.kind === "space"
      ? activeSpaces.find((sp) => sp.id === scope.spaceId) || null
      : null;
  const linkedContextList = activeTabItem ? activeTabItemList : currentList;
  const scopeKey = getScopeStorageKey(scope);
  const isScopeActiveOnCanvas = !activeTabItem;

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

  const isSmartAllSelected =
    (scope.kind === "smart_hub" && !scope.selected) ||
    (scope.kind === "custom_smart" && !scope.selected);

  const activeLayout: LayoutConfig = useMemo(() => {
    const saved = localState.perListLayout[scopeKey];
    const defaultGroup: ListsGroupBy = isSmartScope
      ? isSmartAllSelected
        ? "subtab"
        : "none"
      : hasSublists && includeNested
        ? "sublist"
        : isResourcesScope
          ? "none"
          : prefs.groupBy;
    const rawGlobalViewMode = normalizeListsViewMode(prefs.viewMode);
    const defaultViewMode: ListsViewMode =
      isSmartScope && rawGlobalViewMode === "split" ? "grid" : rawGlobalViewMode;
    if (!saved) {
      return {
        viewMode: defaultViewMode,
        cardStyle: normalizeListsCardStyle(prefs.cardStyle),
        gridColumns: normalizeListsGridColumns(prefs.gridColumns),
        colorCardsByStatus: Boolean(prefs.colorCardsByStatus),
        groupBy: defaultGroup,
        thenBy: isSmartScope || isResourcesScope ? "none" : prefs.thenBy,
        sortBy: prefs.sortBy,
      };
    }
    const resolvedViewMode = normalizeListsViewMode(saved.viewMode);
    return {
      viewMode:
        isSmartScope && resolvedViewMode === "split" ? "grid" : resolvedViewMode,
      cardStyle: normalizeListsCardStyle(prefs.cardStyle),
      gridColumns: normalizeListsGridColumns(prefs.gridColumns),
      colorCardsByStatus: Boolean(prefs.colorCardsByStatus),
      groupBy: saved.groupBy || defaultGroup,
      thenBy:
        saved.thenBy ??
        (isSmartScope || isResourcesScope ? "none" : prefs.thenBy),
      sortBy: saved.sortBy || "custom",
    };
  }, [
    localState.perListLayout,
    scopeKey,
    isSmartScope,
    isSmartAllSelected,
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
          ? isSmartAllSelected
            ? "subtab"
            : "none"
          : hasSublists && includeNested
            ? "sublist"
            : isResourcesScope
              ? "none"
              : prefs.groupBy;
        const current = prev.perListLayout[scopeKey] || {
          viewMode:
            isSmartScope && prefs.viewMode === "split" ? "grid" : prefs.viewMode,
          cardStyle: normalizeListsCardStyle(prefs.cardStyle),
          gridColumns: normalizeListsGridColumns(prefs.gridColumns),
          colorCardsByStatus: Boolean(prefs.colorCardsByStatus),
          groupBy: defaultGroup,
          thenBy: isSmartScope || isResourcesScope ? "none" : prefs.thenBy,
          sortBy: prefs.sortBy,
        };
        const nextViewMode = normalizeListsViewMode(
          patch.viewMode ?? current.viewMode,
        );
        const nextGroupBy: ListsGroupBy = patch.groupBy ?? current.groupBy;
        const candidateThenBy: ListsGroupBy =
          patch.thenBy ??
          current.thenBy ??
          (isSmartScope || isResourcesScope ? "none" : prefs.thenBy);
        const nextThenBy: ListsGroupBy =
          nextGroupBy === "none"
            ? "none"
            : candidateThenBy === nextGroupBy && candidateThenBy !== "sublist"
              ? "none"
              : candidateThenBy;
        return {
          ...prev,
          perListLayout: {
            ...prev.perListLayout,
            [scopeKey]: {
              viewMode:
                isSmartScope && nextViewMode === "split" ? "grid" : nextViewMode,
              groupBy: nextGroupBy,
              thenBy: nextThenBy,
              sortBy: patch.sortBy ?? current.sortBy,
            } as LayoutConfig,
          },
        };
      });
    },
    [
      scopeKey,
      isSmartScope,
      isSmartAllSelected,
      isResourcesScope,
      hasSublists,
      includeNested,
      prefs,
    ],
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

  // Right-hand Item Inspector pane permanently removed — Quick-Edit Modal handles all item editing
  const inspectorModeActive = false;

  const effectiveRightPaneMode: RightPaneMode = "linked";

  const isItemsSplitView =
    !isSmartScope &&
    isDesktop &&
    !activeTabItem &&
    localState.subTab === "items" &&
    activeLayout.viewMode === "split";
  const effectiveDisplayMode: ListsViewMode =
    (!isDesktop || isSmartScope) && activeLayout.viewMode === "split"
      ? "grid"
      : activeLayout.viewMode;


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

  const customSmartMatchedItems = useMemo(() => {
    if (!activeCustomSmartView) return [];
    return workspace.listItems.filter((item) =>
      matchesCustomSmartViewListItem(activeCustomSmartView, item, listById),
    );
  }, [activeCustomSmartView, workspace.listItems, listById]);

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
      if (scope.hub === "platform") {
        return workspace.listItems.filter((i) => {
          const plat = getListItemPlatform(i);
          if (!sel) return Boolean(plat);
          return plat.toLowerCase() === sel;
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
    if (scope.kind === "custom_smart") {
      if (!activeCustomSmartView) return [];
      const sel = (scope.selected ?? "").trim();
      if (!sel) return customSmartMatchedItems;
      if (sel.startsWith("root_list:")) {
        const rootListId = sel.slice("root_list:".length);
        return customSmartMatchedItems.filter((item) => {
          const ancestors = getListAncestors(item.listId, listById);
          const itemRootId = ancestors[0]?.id ?? item.listId;
          return itemRootId === rootListId;
        });
      }
      if (sel.startsWith("list:")) {
        const listId = sel.slice("list:".length);
        return customSmartMatchedItems.filter((item) => item.listId === listId);
      }
      if (sel.startsWith("rule:")) {
        const ruleId = sel.slice("rule:".length);
        const rule = activeCustomSmartView.rules.find((r) => r.id === ruleId);
        if (!rule) return customSmartMatchedItems;
        const includeNestedRule = activeCustomSmartView.includeNested !== false;
        return customSmartMatchedItems.filter((item) =>
          evaluateCustomSmartViewListItemRule(
            rule,
            item,
            listById,
            includeNestedRule,
          ),
        );
      }
      if (sel.startsWith("prop:status:")) {
        const st = sel.slice("prop:status:".length);
        return customSmartMatchedItems.filter((item) => item.status === st);
      }
      if (sel.startsWith("prop:topic:")) {
        const key = sel.slice("prop:topic:".length).toLowerCase();
        return customSmartMatchedItems.filter((item) =>
          key === "__none__"
            ? getListItemTopics(item).length === 0
            : getListItemTopics(item).some((t) => t.toLowerCase() === key),
        );
      }
      if (sel.startsWith("prop:tag:")) {
        const key = sel.slice("prop:tag:".length).toLowerCase();
        return customSmartMatchedItems.filter((item) =>
          key === "__none__"
            ? getListItemTags(item).length === 0
            : getListItemTags(item).some((t) => t.toLowerCase() === key),
        );
      }
      if (sel.startsWith("prop:provider:")) {
        const key = sel.slice("prop:provider:".length).toLowerCase();
        return customSmartMatchedItems.filter((item) => {
          const v = getListItemProvider(item).toLowerCase();
          return key === "__none__" ? !v : v === key;
        });
      }
      if (sel.startsWith("prop:platform:")) {
        const key = sel.slice("prop:platform:".length).toLowerCase();
        return customSmartMatchedItems.filter((item) => {
          const v = getListItemPlatform(item).toLowerCase();
          return key === "__none__" ? !v : v === key;
        });
      }
      if (sel.startsWith("prop:date:")) {
        const dayKey = sel.slice("prop:date:".length);
        return customSmartMatchedItems.filter(
          (item) =>
            toLocalDateKey(item.scheduledAt || item.updatedAt || item.createdAt) ===
            dayKey,
        );
      }
      if (sel.startsWith("prop:rating:")) {
        const key = sel.slice("prop:rating:".length);
        return customSmartMatchedItems.filter((item) =>
          key === "__none__"
            ? item.rating == null
            : String(item.rating) === key,
        );
      }
      return customSmartMatchedItems;
    }
    if (!scopedListIdSet) return [];
    return workspace.listItems.filter((i) => scopedListIdSet.has(i.listId));
  }, [
    workspace.listItems,
    scope,
    scopedListIdSet,
    listById,
    activeCustomSmartView,
    customSmartMatchedItems,
  ]);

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
          if (
            localState.platformFilter &&
            localState.platformFilter !== "all" &&
            getListItemPlatform(item).toLowerCase() !==
              localState.platformFilter.toLowerCase()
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
            getListItemPlatform(item).toLowerCase().includes(q) ||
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
      localState.platformFilter,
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
      if (by === "subtab") {
        if (scope.kind === "custom_smart" && activeCustomSmartView && !scope.selected) {
          if (activeCustomSmartTabMode === "rules") {
            const includeNestedRule = activeCustomSmartView.includeNested !== false;
            return activeCustomSmartView.rules
              .map((rule) => ({
                key: `rule:${rule.id}`,
                label: formatSmartViewRuleLabel(rule, "lists"),
                items: items.filter((item) =>
                  evaluateCustomSmartViewListItemRule(
                    rule,
                    item,
                    listTreeIndex.byId,
                    includeNestedRule,
                  ),
                ),
              }))
              .filter((g) => g.items.length > 0);
          }
          if (activeCustomSmartTabMode === "root_lists") {
            const byRootList = new Map<string, ListItem[]>();
            for (const item of items) {
              const ancestors = getListAncestors(item.listId, listTreeIndex.byId);
              const rootId = ancestors[0]?.id ?? item.listId;
              const arr = byRootList.get(rootId) || [];
              arr.push(item);
              byRootList.set(rootId, arr);
            }
            return Array.from(byRootList.entries())
              .map(([rootId, arr]) => {
                const rootList = listTreeIndex.byId.get(rootId);
                return {
                  key: `root_list:${rootId}`,
                  label: rootList?.title.trim() || "Unknown List",
                  listId: rootId,
                  color: rootList?.color || "#4f46e5",
                  icon: rootList?.icon,
                  items: arr,
                };
              })
              .sort(
                (a, b) =>
                  b.items.length - a.items.length ||
                  a.label.localeCompare(b.label),
              );
          }
          if (activeCustomSmartTabMode === "status") {
            return STATUS_ORDER.map((st) => ({
              key: `prop:status:${st}`,
              label: STATUS_META[st].label,
              items: items.filter((i) => i.status === st),
            })).filter((g) => g.items.length > 0);
          }
          if (activeCustomSmartTabMode === "topic") {
            const map = new Map<string, { label: string; items: ListItem[] }>();
            const untagged: ListItem[] = [];
            for (const item of items) {
              const vals = getListItemTopics(item);
              if (vals.length === 0) {
                untagged.push(item);
                continue;
              }
              for (const topic of vals) {
                const key = topic.toLowerCase();
                const curr = map.get(key) || { label: topic, items: [] };
                curr.items.push(item);
                map.set(key, curr);
              }
            }
            const out = Array.from(map.entries())
              .map(([k, v]) => ({ key: `prop:topic:${k}`, label: v.label, items: v.items }))
              .sort((a, b) => b.items.length - a.items.length || a.label.localeCompare(b.label));
            if (untagged.length > 0) out.push({ key: "prop:topic:__none__", label: "No Topic", items: untagged });
            return out;
          }
          if (activeCustomSmartTabMode === "tag") {
            const map = new Map<string, { label: string; items: ListItem[] }>();
            const untagged: ListItem[] = [];
            for (const item of items) {
              const vals = getListItemTags(item);
              if (vals.length === 0) {
                untagged.push(item);
                continue;
              }
              for (const tag of vals) {
                const key = tag.toLowerCase();
                const curr = map.get(key) || { label: tag, items: [] };
                curr.items.push(item);
                map.set(key, curr);
              }
            }
            const out = Array.from(map.entries())
              .map(([k, v]) => ({ key: `prop:tag:${k}`, label: `#${v.label}`, items: v.items }))
              .sort((a, b) => b.items.length - a.items.length || a.label.localeCompare(b.label));
            if (untagged.length > 0) out.push({ key: "prop:tag:__none__", label: "No Tag", items: untagged });
            return out;
          }
          if (activeCustomSmartTabMode === "provider") {
            const map = new Map<string, { label: string; items: ListItem[] }>();
            const empty: ListItem[] = [];
            for (const item of items) {
              const p = getListItemProvider(item).trim();
              if (!p) {
                empty.push(item);
                continue;
              }
              const key = p.toLowerCase();
              const curr = map.get(key) || { label: p, items: [] };
              curr.items.push(item);
              map.set(key, curr);
            }
            const out = Array.from(map.entries())
              .map(([k, v]) => ({ key: `prop:provider:${k}`, label: v.label, items: v.items }))
              .sort((a, b) => b.items.length - a.items.length || a.label.localeCompare(b.label));
            if (empty.length > 0) out.push({ key: "prop:provider:__none__", label: "No Provider", items: empty });
            return out;
          }
          if (activeCustomSmartTabMode === "platform") {
            const map = new Map<string, { label: string; items: ListItem[] }>();
            const empty: ListItem[] = [];
            for (const item of items) {
              const p = getListItemPlatform(item).trim();
              if (!p) {
                empty.push(item);
                continue;
              }
              const key = p.toLowerCase();
              const curr = map.get(key) || { label: p, items: [] };
              curr.items.push(item);
              map.set(key, curr);
            }
            const out = Array.from(map.entries())
              .map(([k, v]) => ({ key: `prop:platform:${k}`, label: v.label, items: v.items }))
              .sort((a, b) => b.items.length - a.items.length || a.label.localeCompare(b.label));
            if (empty.length > 0) out.push({ key: "prop:platform:__none__", label: "No Platform", items: empty });
            return out;
          }
          if (activeCustomSmartTabMode === "date") {
            const map = new Map<string, ListItem[]>();
            const noDate: ListItem[] = [];
            for (const item of items) {
              const d = item.scheduledAt ? item.scheduledAt.slice(0, 10) : "";
              if (!d) {
                noDate.push(item);
                continue;
              }
              const arr = map.get(d) || [];
              arr.push(item);
              map.set(d, arr);
            }
            const out = Array.from(map.entries())
              .sort((a, b) => a[0].localeCompare(b[0]))
              .map(([d, arr]) => ({ key: `prop:date:${d}`, label: d, items: arr }));
            if (noDate.length > 0) out.push({ key: "prop:date:__none__", label: "No Date", items: noDate });
            return out;
          }
          if (activeCustomSmartTabMode === "rating") {
            const out: Array<{ key: string; label: string; items: ListItem[] }> = [];
            for (const r of [5, 4, 3, 2, 1]) {
              const arr = items.filter((i) => i.rating === r);
              if (arr.length > 0) {
                out.push({ key: `prop:rating:${r}`, label: `${r} Star${r > 1 ? "s" : ""}`, items: arr });
              }
            }
            const unrated = items.filter((i) => !i.rating);
            if (unrated.length > 0) out.push({ key: "prop:rating:__none__", label: "Unrated", items: unrated });
            return out;
          }
          const byList = new Map<string, ListItem[]>();
          for (const item of items) {
            const arr = byList.get(item.listId) || [];
            arr.push(item);
            byList.set(item.listId, arr);
          }
          return Array.from(byList.entries())
            .map(([listId, arr]) => {
              const list = listTreeIndex.byId.get(listId);
              const ancestors = getListAncestors(listId, listTreeIndex.byId);
              const pathPrefix = ancestors
                .map((a) => a.title.trim())
                .filter(Boolean)
                .join(" / ");
              const title = list?.title.trim() || "Unknown List";
              return {
                key: `list:${listId}`,
                label: pathPrefix ? `${title} · ${pathPrefix}` : title,
                listId,
                color: list?.color || "#4f46e5",
                icon: list?.icon,
                items: arr,
              };
            })
            .sort(
              (a, b) =>
                b.items.length - a.items.length ||
                a.label.localeCompare(b.label),
            );
        }
        if (scope.kind === "smart_hub" && !scope.selected) {
          if (scope.hub === "status") {
            return STATUS_ORDER.map((st) => ({
              key: st,
              label: STATUS_META[st].label,
              items: items.filter((i) => i.status === st),
            })).filter((g) => g.items.length > 0);
          }
          if (scope.hub === "topics") {
            const map = new Map<string, { label: string; items: ListItem[] }>();
            for (const item of items) {
              for (const topic of getListItemTopics(item)) {
                const key = topic.toLowerCase();
                const curr = map.get(key) || { label: topic, items: [] };
                curr.items.push(item);
                map.set(key, curr);
              }
            }
            return Array.from(map.entries())
              .map(([k, v]) => ({ key: `topic:${k}`, label: v.label, items: v.items }))
              .sort((a, b) => b.items.length - a.items.length || a.label.localeCompare(b.label));
          }
          if (scope.hub === "tags") {
            const map = new Map<string, { label: string; items: ListItem[] }>();
            for (const item of items) {
              for (const tag of getListItemTags(item)) {
                const key = tag.toLowerCase();
                const curr = map.get(key) || { label: `#${tag}`, items: [] };
                curr.items.push(item);
                map.set(key, curr);
              }
            }
            return Array.from(map.entries())
              .map(([k, v]) => ({ key: `tag:${k}`, label: v.label, items: v.items }))
              .sort((a, b) => b.items.length - a.items.length || a.label.localeCompare(b.label));
          }
          if (scope.hub === "provider") {
            const map = new Map<string, { label: string; items: ListItem[] }>();
            for (const item of items) {
              const prov = getListItemProvider(item);
              if (!prov) continue;
              const key = prov.toLowerCase();
              const curr = map.get(key) || { label: prov, items: [] };
              curr.items.push(item);
              map.set(key, curr);
            }
            return Array.from(map.entries())
              .map(([k, v]) => ({ key: `provider:${k}`, label: v.label, items: v.items }))
              .sort((a, b) => b.items.length - a.items.length || a.label.localeCompare(b.label));
          }
          if (scope.hub === "platform") {
            const map = new Map<string, { label: string; items: ListItem[] }>();
            for (const item of items) {
              const plat = getListItemPlatform(item);
              if (!plat) continue;
              const key = plat.toLowerCase();
              const curr = map.get(key) || { label: plat, items: [] };
              curr.items.push(item);
              map.set(key, curr);
            }
            return Array.from(map.entries())
              .map(([k, v]) => ({ key: `platform:${k}`, label: v.label, items: v.items }))
              .sort((a, b) => b.items.length - a.items.length || a.label.localeCompare(b.label));
          }
          if (scope.hub === "domain") {
            const map = new Map<string, ListItem[]>();
            for (const item of items) {
              const dom = getCleanUrlDomain(item.url);
              if (!dom) continue;
              const arr = map.get(dom) || [];
              arr.push(item);
              map.set(dom, arr);
            }
            return Array.from(map.entries())
              .map(([dom, arr]) => ({ key: `domain:${dom}`, label: dom, items: arr }))
              .sort((a, b) => b.items.length - a.items.length || a.label.localeCompare(b.label));
          }
        }
        return [{ key: "all", label: "", items }];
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
      if (by === "topic") {
        const map = new Map<string, { label: string; items: ListItem[] }>();
        const empty: ListItem[] = [];
        for (const item of items) {
          const primary = getListItemTopics(item)[0]?.trim();
          if (!primary) {
            empty.push(item);
          } else {
            const key = primary.toLowerCase();
            const entry = map.get(key) || { label: primary, items: [] };
            entry.items.push(item);
            map.set(key, entry);
          }
        }
        const groups = Array.from(map.entries())
          .sort(([, a], [, b]) => a.label.localeCompare(b.label))
          .map(([key, entry]) => ({
            key: `topic:${key}`,
            label: entry.label,
            items: entry.items,
          }));
        if (empty.length > 0) {
          groups.push({ key: "topic:__none__", label: "No Topic", items: empty });
        }
        return groups;
      }
      if (by === "provider") {
        const map = new Map<string, { label: string; items: ListItem[] }>();
        const empty: ListItem[] = [];
        for (const item of items) {
          const prov = getListItemProvider(item).trim();
          if (!prov) {
            empty.push(item);
          } else {
            const key = prov.toLowerCase();
            const entry = map.get(key) || { label: prov, items: [] };
            entry.items.push(item);
            map.set(key, entry);
          }
        }
        const groups = Array.from(map.entries())
          .sort(([, a], [, b]) => a.label.localeCompare(b.label))
          .map(([key, entry]) => ({
            key: `provider:${key}`,
            label: entry.label,
            items: entry.items,
          }));
        if (empty.length > 0) {
          groups.push({
            key: "provider:__none__",
            label: "No Provider",
            items: empty,
          });
        }
        return groups;
      }
      if (by === "platform") {
        const map = new Map<string, { label: string; items: ListItem[] }>();
        const empty: ListItem[] = [];
        for (const item of items) {
          const plat = getListItemPlatform(item).trim();
          if (!plat) {
            empty.push(item);
          } else {
            const key = plat.toLowerCase();
            const entry = map.get(key) || { label: plat, items: [] };
            entry.items.push(item);
            map.set(key, entry);
          }
        }
        const groups = Array.from(map.entries())
          .sort(([, a], [, b]) => a.label.localeCompare(b.label))
          .map(([key, entry]) => ({
            key: `platform:${key}`,
            label: entry.label,
            items: entry.items,
          }));
        if (empty.length > 0) {
          groups.push({
            key: "platform:__none__",
            label: "No Platform",
            items: empty,
          });
        }
        return groups;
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
      scope,
      activeCustomSmartView,
      activeCustomSmartTabMode,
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

  const handleChangeItemsTopic = useCallback(
    (
      itemIds: string[],
      topic: string | null,
      groupItemIds?: string[],
    ) => {
      const nextTopic = topic && topic.trim() ? topic.trim() : "";
      const uniqueIds = Array.from(new Set(itemIds));
      let changed = 0;
      for (const id of uniqueIds) {
        const item = workspace.listItems.find((i) => i.id === id);
        if (!item) continue;
        const currentTopics = getListItemTopics(item);
        if (!nextTopic) {
          if (currentTopics.length === 0) continue;
          updateListItem(id, { topics: undefined });
          changed += 1;
        } else {
          if (currentTopics[0]?.toLowerCase() === nextTopic.toLowerCase()) continue;
          const rest = currentTopics.filter(
            (t) => t.toLowerCase() !== nextTopic.toLowerCase(),
          );
          updateListItem(id, { topics: [nextTopic, ...rest] });
          changed += 1;
        }
      }
      if (groupItemIds) {
        appendItemsToGroupEnd(uniqueIds, groupItemIds);
      }
      if (changed > 0) {
        pushToast(
          nextTopic
            ? changed === 1
              ? `Set topic to ${nextTopic}`
              : `Updated topic on ${changed} items`
            : changed === 1
              ? "Cleared topic"
              : `Cleared topic on ${changed} items`,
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

  const handleChangeItemsPlatform = useCallback(
    (
      itemIds: string[],
      platform: string | null,
      groupItemIds?: string[],
    ) => {
      const nextVal = platform && platform.trim() ? platform.trim() : undefined;
      const uniqueIds = Array.from(new Set(itemIds));
      let changed = 0;
      for (const id of uniqueIds) {
        const item = workspace.listItems.find((i) => i.id === id);
        if (!item) continue;
        const current = getListItemPlatform(item);
        if ((nextVal ?? "") === current) continue;
        updateListItem(id, { platform: nextVal });
        changed += 1;
      }
      if (groupItemIds) {
        appendItemsToGroupEnd(uniqueIds, groupItemIds);
      }
      if (changed > 0) {
        pushToast(
          nextVal
            ? changed === 1
              ? `Set platform to ${nextVal}`
              : `Updated platform on ${changed} items`
            : changed === 1
              ? "Cleared platform"
              : `Cleared platform on ${changed} items`,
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

  // Simple navigation handlers (no horizontal tab strip)
  const handleSelectScope = useCallback(
    (nextScope: ListsScope, _options?: ListsSelectOptions) => {
      clearSearchHighlight();
      setFullPageItemId(null);
      setOverviewScope(nextScope);
      setAddingGroupKey(null);
      setGroupDraftText("");
      setSelectedIds(new Set());
      setSelectionMode(false);
      setFocusedRowIndex(-1);
      if (nextScope.kind === "list") {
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
    },
    [clearSearchHighlight],
  );

  const handleOpenItemTab = useCallback(
    (
      itemId: string,
      _options?: { newTab?: boolean; activate?: boolean },
    ) => {
      if (!listItemById.has(itemId)) return;
      if (highlightedItemId === itemId) {
        clearSearchHighlight();
      }
      setFullPageItemId(itemId);
    },
    [listItemById, highlightedItemId, clearSearchHighlight],
  );

  const handleRevealItemInList = useCallback(
    (item: ListItem) => {
      if (listById.has(item.listId)) {
        clearSearchHighlight();
        setSearch("");
        setFullPageItemId(null);
        setLocalState((prev) => ({
          ...prev,
          statusFilter: "all",
          tagFilter: "all",
          subTab: "items",
        }));
        setOverviewScope({ kind: "list", listId: item.listId });
      }
      setQuickEditAutoPlay(Boolean(item.url && parseYouTubeCourseUrl(item.url)));
      setQuickEditItemId(item.id);
    },
    [listById, clearSearchHighlight],
  );

  const lastConsumedItemJumpNonceRef = useRef<number | null>(null);
  useEffect(() => {
    if (!listItemJumpRequest) return;
    if (lastConsumedItemJumpNonceRef.current === listItemJumpRequest.nonce) {
      return;
    }
    lastConsumedItemJumpNonceRef.current = listItemJumpRequest.nonce;

    if (listItemJumpRequest.scope) {
      handleSelectScope(listItemJumpRequest.scope);
      return;
    }

    const targetItemId = listItemJumpRequest.listItemId;
    const item = targetItemId ? listItemById.get(targetItemId) : undefined;
    if (!targetItemId || !item) {
      pushToast("Linked list item no longer exists", "neutral");
      return;
    }

    if (listItemJumpRequest.revealInList) {
      handleRevealItemInList(item);
      return;
    }

    handleOpenItemTab(targetItemId);
  }, [
    listItemJumpRequest,
    listItemById,
    pushToast,
    handleOpenItemTab,
    handleRevealItemInList,
    handleSelectScope,
  ]);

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
      setFullPageItemId(created.id);
    },
    [addListItem, listById, scope],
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
      setQuickEditAutoPlay(false);
      setQuickEditItemId(created.id);
    },
    [addListItem, listById],
  );

  useEffect(() => {
    if (openTabHandlerRef) {
      openTabHandlerRef.current = (itemId: string) => handleOpenItemTab(itemId);
    }
    return () => {
      if (openTabHandlerRef) openTabHandlerRef.current = null;
    };
  }, [openTabHandlerRef, handleOpenItemTab]);

  const canGoBack = Boolean(activeTabItem || currentList?.parentId);

  const handleGoBack = useCallback(() => {
    if (activeTabItem) {
      setFullPageItemId(null);
      return;
    }
    if (currentList?.parentId && listById.has(currentList.parentId)) {
      handleSelectScope({ kind: "list", listId: currentList.parentId });
    }
  }, [activeTabItem, currentList?.parentId, listById, handleSelectScope]);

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
    Boolean(activeTabItem),
    BACK_PRIORITY.SUBSCREEN,
    () => {
      setFullPageItemId(null);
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

  const handleBulkApplyTags = (nextTags: string[], mode: TagChipMode) => {
    if (selectedIds.size === 0) return;
    if (mode !== "replace" && nextTags.length === 0) return;
    selectedIds.forEach((id) => {
      const item = workspace.listItems.find((i) => i.id === id);
      if (!item) return;
      const updated = applyBulkTagUpdate(item.tags, nextTags, mode, false);
      updateListItem(id, { tags: updated });
    });
    const label =
      mode === "add"
        ? `Added ${nextTags.length} tag${nextTags.length === 1 ? "" : "s"}`
        : mode === "remove"
          ? `Removed ${nextTags.length} tag${nextTags.length === 1 ? "" : "s"}`
          : nextTags.length === 0
            ? "Cleared tags"
            : "Replaced tags";
    pushToast(`${label} on ${selectedIds.size} items`, "success");
    setBulkTagOpen(false);
  };

  const openBulkEditModal = () => {
    setBulkTagOpen(false);
    setBulkEditState({
      applyStatus: false,
      status: "inbox",
      applyList: false,
      listId: currentList?.id || flattenedLists[0]?.list.id || "",
      applyTags: false,
      tags: [],
      tagsMode: "add",
      applyTopics: false,
      topics: [],
      topicsMode: "add",
      applyProvider: false,
      provider: "",
      applyPlatform: false,
      platform: "",
      applyRating: false,
      rating: 0,
    });
    setBulkEditOpen(true);
  };

  const handleApplyBulkEdit = () => {
    if (selectedIds.size === 0) return;
    selectedIds.forEach((id) => {
      const item = workspace.listItems.find((i) => i.id === id);
      if (!item) return;
      const patch: Partial<ListItem> = {};
      if (bulkEditState.applyStatus && !isResourcesScope) {
        patch.status = bulkEditState.status;
      }
      if (bulkEditState.applyList && bulkEditState.listId) {
        patch.listId = bulkEditState.listId;
      }
      if (bulkEditState.applyTags) {
        patch.tags = applyBulkTagUpdate(
          item.tags,
          bulkEditState.tags,
          bulkEditState.tagsMode,
        );
      }
      if (bulkEditState.applyTopics) {
        patch.topics = applyBulkTagUpdate(
          item.topics,
          bulkEditState.topics,
          bulkEditState.topicsMode,
        );
      }
      if (bulkEditState.applyProvider) {
        patch.provider = bulkEditState.provider.trim();
      }
      if (bulkEditState.applyPlatform) {
        patch.platform = bulkEditState.platform.trim();
      }
      if (bulkEditState.applyRating) {
        patch.rating = bulkEditState.rating > 0 ? bulkEditState.rating : undefined;
      }
      if (Object.keys(patch).length > 0) {
        updateListItem(id, patch);
      }
    });
    pushToast(`Updated ${selectedIds.size} items`, "success");
    setBulkEditOpen(false);
    setSelectedIds(new Set());
    setSelectionMode(false);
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
    const customSmartDefaultListId =
      scope.kind === "custom_smart" && scope.selected?.startsWith("root_list:")
        ? scope.selected.slice("root_list:".length)
        : scope.kind === "custom_smart" && scope.selected?.startsWith("list:")
          ? scope.selected.slice("list:".length)
          : "";
    const targetListId = currentList
      ? currentList.id
      : customSmartDefaultListId && listById.has(customSmartDefaultListId)
        ? customSmartDefaultListId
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
    setQuickEditAutoPlay(false);
    setQuickEditItemId(created.id);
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
    },
    [addListItem, updateListItem, pushToast],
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
    if (col.topic !== undefined) return col.id;
    if (col.provider !== undefined) return col.id;
    if (col.dateKey) return col.id;
    return col.id;
  }, []);

  const kanbanOrderKind = useMemo<ListsGroupOrderKind | null>(() => {
    if (effectiveGroupBy === "subtab" || effectiveGroupBy === "none") {
      return null;
    }
    if (
      effectiveGroupBy === "sublist" &&
      (!effectiveBaseList || !effectiveHasSublists || !includeNested)
    ) {
      return isResourcesScope ? "tag" : "status";
    }
    if (effectiveGroupBy === "status" && isResourcesScope) {
      return null;
    }
    return isGroupOrderKind(effectiveGroupBy) ? effectiveGroupBy : null;
  }, [
    effectiveGroupBy,
    effectiveBaseList,
    effectiveHasSublists,
    includeNested,
    isResourcesScope,
  ]);

  // Kanban columns & callbacks (synced with shared effectiveGroupBy)
  const allKanbanColumns = useMemo<KanbanColumnDef[]>(() => {
    let raw: KanbanColumnDef[];
    const fallbackColor = currentList?.color || "#64748b";
    if (effectiveGroupBy === "none") {
      raw = buildKanbanColumnsForAll(filteredItems, fallbackColor);
    } else if (effectiveGroupBy === "subtab" && isSmartScope) {
      raw = buildKanbanColumnsForSmartTab(
        filteredItems,
        flattenedLists.map((n) => n.list),
      );
    } else if (
      effectiveGroupBy === "sublist" &&
      effectiveBaseList &&
      effectiveHasSublists &&
      includeNested
    ) {
      raw = buildKanbanColumnsForSublists(
        filteredItems,
        effectiveBaseList,
        effectiveBaseDirectSublists,
        (itemListId, baseId) =>
          getDirectChildBranchId(itemListId, baseId, listTreeIndex.byId),
      );
    } else if (effectiveGroupBy === "tag") {
      raw = buildKanbanColumnsForTags(
        filteredItems,
        currentList?.color || "#10b981",
      );
    } else if (effectiveGroupBy === "topic") {
      raw = buildKanbanColumnsForTopics(
        filteredItems,
        getListItemTopics,
        currentList?.color || "#6366f1",
      );
    } else if (effectiveGroupBy === "provider") {
      raw = buildKanbanColumnsForProviders(
        filteredItems,
        getListItemProvider,
        currentList?.color || "#0ea5e9",
      );
    } else if (effectiveGroupBy === "platform") {
      raw = buildKanbanColumnsForPlatforms(
        filteredItems,
        getListItemPlatform,
        currentList?.color || "#06b6d4",
      );
    } else if (effectiveGroupBy === "date") {
      raw = buildKanbanColumnsForDates(
        filteredItems,
        toLocalDateKey,
        formatCompactDayHeading,
        currentList?.color || "#f59e0b",
      );
    } else if (effectiveGroupBy === "status" && !isResourcesScope) {
      raw = buildKanbanColumnsForList(filteredItems, STATUS_META, STATUS_ORDER);
    } else if (isSmartScope) {
      raw = buildKanbanColumnsForSmartTab(
        filteredItems,
        flattenedLists.map((n) => n.list),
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
    effectiveGroupBy,
    isSmartScope,
    filteredItems,
    flattenedLists,
    effectiveBaseList,
    effectiveHasSublists,
    includeNested,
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
        ? isSmartAllSelected
          ? "subtab"
          : "none"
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
    isSmartAllSelected,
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
      } else if (col.topic !== undefined) {
        handleChangeItemsTopic(itemIds, col.topic || null, groupItemIds);
      } else if (col.provider !== undefined) {
        handleChangeItemsProvider(itemIds, col.provider || null, groupItemIds);
      } else if (col.platform !== undefined) {
        handleChangeItemsPlatform(itemIds, col.platform || null, groupItemIds);
      } else if (col.dateKey) {
        handleChangeItemsDate(itemIds, col.dateKey, groupItemIds);
      }
    },
    [
      handleChangeItemsStatus,
      handleMoveItemsToList,
      handleChangeItemsTag,
      handleChangeItemsTopic,
      handleChangeItemsProvider,
      handleChangeItemsPlatform,
      handleChangeItemsDate,
    ],
  );

  const handleDropOnKanbanColumn = useCallback(
    (itemId: string, col: KanbanColumnDef) => {
      handleDropItemsOnKanbanColumn([itemId], col);
    },
    [handleDropItemsOnKanbanColumn],
  );

  const handleInlineAddInKanbanColumn = useCallback(
    (col: KanbanColumnDef, rawText: string) => {
      let created: ListItem | null | undefined;
      if (isSmartScope) {
        const targetListId =
          col.listId || smartAddTargetListId || activeLists[0]?.id;
        if (!targetListId) return;
        const targetStatus: ListItemStatus =
          col.status ||
          (scope.kind === "smart"
            ? scope.status
            : scope.kind === "smart_hub" &&
                scope.hub === "status" &&
                scope.selected &&
                STATUS_ORDER.includes(scope.selected as ListItemStatus)
              ? (scope.selected as ListItemStatus)
              : "inbox");
        const formattedRaw =
          col.tag && !rawText.toLowerCase().includes(`#${col.tag.toLowerCase()}`)
            ? `${rawText.trim()} #${col.tag}`
            : rawText;
        created = handleQuickAddListItem(targetListId, formattedRaw, targetStatus);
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
        created = handleQuickAddListItem(targetListId, formattedRaw, targetStatus);
      }
      if (created) {
        const patch: Partial<ListItem> = {};
        if (col.topic) patch.topics = [col.topic];
        if (col.provider) patch.provider = col.provider;
        if (col.dateKey && !created.scheduledAt) {
          patch.scheduledAt = new Date(`${col.dateKey}T12:00:00`).toISOString();
        }
        if (Object.keys(patch).length > 0) {
          updateListItem(created.id, patch);
        }
      }
    },
    [
      isSmartScope,
      scope,
      smartAddTargetListId,
      activeLists,
      listById,
      handleQuickAddListItem,
      updateListItem,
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

  // Inspector toggle removed — Quick-Edit Modal is the single item editor
  const renderInspectorHeaderControl = () => null;

  const listsFilterHasChanges =
    (Boolean(currentList) && localState.subTab !== "items") ||
    (Boolean(currentList) &&
      !isResourcesScope &&
      localState.statusFilter !== "all") ||
    localState.tagFilter !== "all" ||
    (localState.platformFilter && localState.platformFilter !== "all") ||
    (Boolean(currentList && effectiveHasSublists) && !includeNested);

  const listsDisplayHasChanges =
    Boolean(activeLayout.colorCardsByStatus) ||
    activeLayout.gridColumns !== undefined ||
    activeLayout.sortBy !== prefs.sortBy ||
    effectiveGroupBy !==
      (isSmartScope
        ? isSmartAllSelected
          ? "subtab"
          : "none"
        : effectiveHasSublists && includeNested
          ? "sublist"
          : isResourcesScope
            ? "none"
            : prefs.groupBy) ||
    effectiveThenBy !==
      (isSmartScope || isResourcesScope ? "none" : prefs.thenBy) ||
    Object.entries(activeItemVisibility).some(([k, v]) =>
      k === "hideGridFooter" ? v === true : v === false,
    );

  const activeMobileFilterCount = useMemo(() => {
    let count = 0;
    if (!isSmartScope && !isResourcesScope && localState.statusFilter !== "all") {
      count++;
    }
    if (localState.tagFilter !== "all") count++;
    if (localState.platformFilter && localState.platformFilter !== "all") count++;
    const defaultGb: ListsGroupBy = isSmartScope
      ? isSmartAllSelected
        ? "subtab"
        : "none"
      : hasSublists && includeNested
        ? "sublist"
        : isResourcesScope
          ? "none"
          : prefs.groupBy;
    const defaultTb: ListsGroupBy =
      isSmartScope || isResourcesScope ? "none" : prefs.thenBy;
    if (effectiveGroupBy !== defaultGb) count++;
    if (effectiveThenBy !== defaultTb) count++;
    if (activeLayout.sortBy !== "custom") count++;
    return count;
  }, [
    isSmartScope,
    isSmartAllSelected,
    isResourcesScope,
    hasSublists,
    includeNested,
    prefs.groupBy,
    prefs.thenBy,
    localState.statusFilter,
    localState.tagFilter,
    localState.platformFilter,
    effectiveGroupBy,
    effectiveThenBy,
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
      if (created) {
        const patch: Partial<ListItem> = {};
        if (effectiveGroupBy === "date" && group.key.startsWith("date:")) {
          const dateKey = group.key.slice("date:".length);
          if (dateKey && !created.scheduledAt) {
            patch.scheduledAt = new Date(`${dateKey}T12:00:00`).toISOString();
          }
        }
        if (
          effectiveGroupBy === "topic" &&
          group.key.startsWith("topic:") &&
          group.key !== "topic:__none__"
        ) {
          patch.topics = [group.label];
        }
        if (
          effectiveGroupBy === "provider" &&
          group.key.startsWith("provider:") &&
          group.key !== "provider:__none__"
        ) {
          patch.provider = group.label;
        }
        if (
          effectiveGroupBy === "platform" &&
          group.key.startsWith("platform:") &&
          group.key !== "platform:__none__"
        ) {
          patch.platform = group.label;
        }
        if (Object.keys(patch).length > 0) {
          updateListItem(created.id, patch);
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
    if (scope.kind === "custom_smart" && activeCustomSmartView) {
      if (activeCustomSmartTabMode === "rules") {
        const includeNestedRule = activeCustomSmartView.includeNested !== false;
        return activeCustomSmartView.rules.map((rule) => ({
          key: `rule:${rule.id}`,
          label: formatSmartViewRuleLabel(rule, "lists"),
          count: customSmartMatchedItems.filter((item) =>
            evaluateCustomSmartViewListItemRule(
              rule,
              item,
              listTreeIndex.byId,
              includeNestedRule,
            ),
          ).length,
          color: activeCustomSmartView.color || "var(--accent)",
          icon: ListFilter,
        }));
      }
      if (activeCustomSmartTabMode === "root_lists") {
        const map = new Map<string, number>();
        for (const item of customSmartMatchedItems) {
          const ancestors = getListAncestors(item.listId, listTreeIndex.byId);
          const rootId = ancestors[0]?.id ?? item.listId;
          map.set(rootId, (map.get(rootId) || 0) + 1);
        }
        return Array.from(map.entries())
          .map(([rootId, count]) => {
            const rootList = listTreeIndex.byId.get(rootId);
            return {
              key: `root_list:${rootId}`,
              label: rootList?.title.trim() || "Unknown List",
              count,
              color: rootList?.color || activeCustomSmartView.color,
              iconName: rootList?.icon || "ListChecks",
            };
          })
          .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
      }
      if (activeCustomSmartTabMode === "status") {
        return STATUS_ORDER.map((st) => ({
          key: `prop:status:${st}`,
          label: STATUS_META[st].label,
          count: customSmartMatchedItems.filter((i) => i.status === st).length,
          color: STATUS_META[st].color,
          icon: STATUS_META[st].icon,
        })).filter((e) => e.count > 0);
      }
      if (activeCustomSmartTabMode === "topic") {
        const map = new Map<string, { label: string; count: number }>();
        let empty = 0;
        for (const item of customSmartMatchedItems) {
          const topics = getListItemTopics(item);
          if (topics.length === 0) empty += 1;
          for (const t of topics) {
            const key = t.toLowerCase();
            const cur = map.get(key) || { label: t, count: 0 };
            cur.count += 1;
            map.set(key, cur);
          }
        }
        const out: ListsSmartHubEntry[] = Array.from(map.entries())
          .map(([k, v]) => ({ key: `prop:topic:${k}`, label: v.label, count: v.count, icon: Layers }))
          .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
        if (empty > 0) out.push({ key: "prop:topic:__none__", label: "No Topic", count: empty, icon: Layers });
        return out;
      }
      if (activeCustomSmartTabMode === "tag") {
        const map = new Map<string, { label: string; count: number }>();
        let empty = 0;
        for (const item of customSmartMatchedItems) {
          const tags = getListItemTags(item);
          if (tags.length === 0) empty += 1;
          for (const t of tags) {
            const key = t.toLowerCase();
            const cur = map.get(key) || { label: t, count: 0 };
            cur.count += 1;
            map.set(key, cur);
          }
        }
        const out: ListsSmartHubEntry[] = Array.from(map.entries())
          .map(([k, v]) => ({ key: `prop:tag:${k}`, label: v.label, count: v.count, icon: Hash }))
          .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
        if (empty > 0) out.push({ key: "prop:tag:__none__", label: "Untagged", count: empty, icon: Hash });
        return out;
      }
      if (activeCustomSmartTabMode === "provider") {
        const map = new Map<string, { label: string; count: number }>();
        let empty = 0;
        for (const item of customSmartMatchedItems) {
          const v = getListItemProvider(item);
          if (!v) empty += 1;
          else {
            const key = v.toLowerCase();
            const cur = map.get(key) || { label: v, count: 0 };
            cur.count += 1;
            map.set(key, cur);
          }
        }
        const out: ListsSmartHubEntry[] = Array.from(map.entries())
          .map(([k, v]) => ({ key: `prop:provider:${k}`, label: v.label, count: v.count, icon: UserRound }))
          .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
        if (empty > 0) out.push({ key: "prop:provider:__none__", label: "No Provider", count: empty, icon: UserRound });
        return out;
      }
      if (activeCustomSmartTabMode === "platform") {
        const map = new Map<string, { label: string; count: number }>();
        let empty = 0;
        for (const item of customSmartMatchedItems) {
          const v = getListItemPlatform(item);
          if (!v) empty += 1;
          else {
            const key = v.toLowerCase();
            const cur = map.get(key) || { label: v, count: 0 };
            cur.count += 1;
            map.set(key, cur);
          }
        }
        const out: ListsSmartHubEntry[] = Array.from(map.entries())
          .map(([k, v]) => ({ key: `prop:platform:${k}`, label: v.label, count: v.count, icon: Monitor }))
          .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
        if (empty > 0) out.push({ key: "prop:platform:__none__", label: "No Platform", count: empty, icon: Monitor });
        return out;
      }
      if (activeCustomSmartTabMode === "date") {
        const map = new Map<string, number>();
        for (const item of customSmartMatchedItems) {
          const dk = toLocalDateKey(item.scheduledAt || item.updatedAt || item.createdAt);
          map.set(dk, (map.get(dk) || 0) + 1);
        }
        return Array.from(map.entries())
          .sort(([a], [b]) => b.localeCompare(a))
          .map(([dk, count]) => ({
            key: `prop:date:${dk}`,
            label: formatCompactDayHeading(dk),
            count,
            icon: Calendar,
          }));
      }
      if (activeCustomSmartTabMode === "rating") {
        const map = new Map<string, { label: string; count: number; rank: number }>();
        for (const item of customSmartMatchedItems) {
          if (item.rating == null) {
            const cur = map.get("__none__") || { label: "Unrated", count: 0, rank: -1 };
            cur.count += 1;
            map.set("__none__", cur);
          } else {
            const key = String(item.rating);
            const cur = map.get(key) || { label: `${item.rating} ★`, count: 0, rank: item.rating };
            cur.count += 1;
            map.set(key, cur);
          }
        }
        return Array.from(map.entries())
          .sort(([, a], [, b]) => b.rank - a.rank)
          .map(([k, v]) => ({ key: `prop:rating:${k}`, label: v.label, count: v.count, icon: Star }));
      }
      const map = new Map<string, number>();
      for (const item of customSmartMatchedItems) {
        map.set(item.listId, (map.get(item.listId) || 0) + 1);
      }
      return Array.from(map.entries())
        .map(([listId, count]) => {
          const list = listTreeIndex.byId.get(listId);
          const ancestors = getListAncestors(listId, listTreeIndex.byId);
          const subtitle =
            ancestors.length > 0
              ? ancestors
                  .map((a) => a.title.trim())
                  .filter(Boolean)
                  .join(" / ")
              : undefined;
          return {
            key: `list:${listId}`,
            label: list?.title.trim() || "Unknown List",
            subtitle,
            count,
            color: list?.color || activeCustomSmartView.color,
            iconName: list?.icon || "ListChecks",
          };
        })
        .sort(
          (a, b) =>
            b.count - a.count ||
            (a.subtitle || "").localeCompare(b.subtitle || "") ||
            a.label.localeCompare(b.label),
        );
    }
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
    if (activeSmartHub === "platform") {
      return platformDirectory.map((p) => ({
        key: p.key,
        label: p.label,
        count: p.count,
        icon: Monitor,
      }));
    }
    return providerDirectory.map((p) => ({
      key: p.key,
      label: p.label,
      count: p.count,
      icon: UserRound,
    }));
  }, [
    scope.kind,
    activeCustomSmartView,
    activeCustomSmartTabMode,
    customSmartMatchedItems,
    listTreeIndex.byId,
    activeSmartHub,
    globalStatusCounts,
    topicsDirectory,
    tagsDirectory,
    providerDirectory,
    platformDirectory,
    domainDirectory,
  ]);

  const activeSmartHubTotalCount = useMemo(() => {
    if (scope.kind === "custom_smart" && activeCustomSmartView) {
      return customSmartMatchedItems.length;
    }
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
    if (activeSmartHub === "platform") {
      return workspace.listItems.filter((i) => Boolean(getListItemPlatform(i))).length;
    }
    return workspace.listItems.filter((i) => Boolean(getListItemProvider(i))).length;
  }, [
    scope.kind,
    activeCustomSmartView,
    customSmartMatchedItems.length,
    activeSmartHub,
    smartHubCounts.status,
    workspace.listItems,
  ]);

  const activeSmartMeta = useMemo(() => {
    if (scope.kind === "smart") {
      const m = STATUS_META[scope.status];
      return {
        title: m.label,
        suffix: null as string | null,
        label: m.label,
        color: m.color,
        icon: m.icon,
      };
    }
    if (scope.kind === "smart_hub") {
      if (scope.hub === "status") {
        const sel = scope.selected as ListItemStatus | null;
        if (sel && STATUS_META[sel]) {
          return {
            title: "Status",
            suffix: STATUS_META[sel].label,
            label: STATUS_META[sel].label,
            color: STATUS_META[sel].color,
            icon: STATUS_META[sel].icon,
          };
        }
        return {
          title: "Status",
          suffix: null as string | null,
          label: "Status",
          color: "var(--accent)",
          icon: CheckCircle2,
        };
      }
      const selectedLower = scope.selected ? scope.selected.toLowerCase() : null;
      if (scope.hub === "topics") {
        const match = selectedLower
          ? topicsDirectory.find((t) => t.key === selectedLower)
          : null;
        return {
          title: "Topics",
          suffix: match ? match.label : null,
          label: match ? `Topic: ${match.label}` : "Topics",
          color: "var(--accent)",
          icon: Layers,
        };
      }
      if (scope.hub === "tags") {
        const match = selectedLower
          ? tagsDirectory.find((t) => t.key === selectedLower)
          : null;
        return {
          title: "Tags",
          suffix: match ? `#${match.label}` : null,
          label: match ? `#${match.label}` : "Tags",
          color: "var(--accent)",
          icon: Hash,
        };
      }
      if (scope.hub === "domain") {
        const match = selectedLower
          ? domainDirectory.find((d) => d.key === selectedLower)
          : null;
        return {
          title: "Weblinks",
          suffix: match ? match.label : null,
          label: match ? match.label : "Weblinks",
          color: "var(--accent)",
          icon: Globe,
        };
      }
      if (scope.hub === "platform") {
        const match = selectedLower
          ? platformDirectory.find((p) => p.key === selectedLower)
          : null;
        return {
          title: "Platforms",
          suffix: match ? match.label : null,
          label: match ? match.label : "Platforms",
          color: "var(--accent)",
          icon: Monitor,
        };
      }
      const match = selectedLower
        ? providerDirectory.find((p) => p.key === selectedLower)
        : null;
      return {
        title: "Providers",
        suffix: match ? match.label : null,
        label: match ? match.label : "Providers",
        color: "var(--accent)",
        icon: UserRound,
      };
    }
    if (scope.kind === "custom_smart" && activeCustomSmartView) {
      const sel = scope.selected ?? null;
      if (sel?.startsWith("root_list:")) {
        const rootList = listTreeIndex.byId.get(sel.slice("root_list:".length));
        if (rootList) {
          return {
            title: activeCustomSmartView.name,
            suffix: rootList.title,
            label: `${activeCustomSmartView.name} · ${rootList.title}`,
            color: rootList.color || activeCustomSmartView.color || "var(--accent)",
            icon: Sparkles,
          };
        }
      }
      if (sel?.startsWith("list:")) {
        const list = listTreeIndex.byId.get(sel.slice("list:".length));
        if (list) {
          return {
            title: activeCustomSmartView.name,
            suffix: list.title,
            label: `${activeCustomSmartView.name} · ${list.title}`,
            color: list.color || activeCustomSmartView.color || "var(--accent)",
            icon: Sparkles,
          };
        }
      }
      if (sel?.startsWith("rule:")) {
        const rule = activeCustomSmartView.rules.find(
          (r) => r.id === sel.slice("rule:".length),
        );
        if (rule) {
          const ruleLabel = formatSmartViewRuleLabel(rule, "lists");
          return {
            title: activeCustomSmartView.name,
            suffix: ruleLabel,
            label: `${activeCustomSmartView.name} · ${ruleLabel}`,
            color: activeCustomSmartView.color || "var(--accent)",
            icon: Sparkles,
          };
        }
      }
      if (sel?.startsWith("prop:")) {
        const rest = sel.slice("prop:".length);
        const colonIdx = rest.indexOf(":");
        if (colonIdx > 0) {
          const propKind = rest.slice(0, colonIdx);
          const propVal = rest.slice(colonIdx + 1);
          let suffix = propVal;
          if (propKind === "status" && STATUS_META[propVal as ListItemStatus]) {
            suffix = STATUS_META[propVal as ListItemStatus].label;
          } else if (propKind === "topic") {
            suffix = propVal === "__none__"
              ? "No Topic"
              : topicsDirectory.find((t) => t.key === propVal.toLowerCase())?.label || propVal;
          } else if (propKind === "tag") {
            suffix = propVal === "__none__"
              ? "No Tag"
              : `#${tagsDirectory.find((t) => t.key === propVal.toLowerCase())?.label || propVal}`;
          } else if (propKind === "provider") {
            suffix = propVal === "__none__"
              ? "No Provider"
              : providerDirectory.find((p) => p.key === propVal.toLowerCase())?.label || propVal;
          } else if (propKind === "platform") {
            suffix = propVal === "__none__"
              ? "No Platform"
              : platformDirectory.find((p) => p.key === propVal.toLowerCase())?.label || propVal;
          } else if (propKind === "date") {
            suffix = propVal === "__none__" ? "No Date" : propVal;
          } else if (propKind === "rating") {
            suffix = propVal === "__none__" ? "Unrated" : `${propVal} Star${propVal === "1" ? "" : "s"}`;
          }
          return {
            title: activeCustomSmartView.name,
            suffix,
            label: `${activeCustomSmartView.name} · ${suffix}`,
            color: activeCustomSmartView.color || "var(--accent)",
            icon: Sparkles,
          };
        }
      }
      return {
        title: activeCustomSmartView.name,
        suffix: null as string | null,
        label: activeCustomSmartView.name,
        color: activeCustomSmartView.color || "var(--accent)",
        icon: Sparkles,
      };
    }
    return null;
  }, [
    scope,
    topicsDirectory,
    tagsDirectory,
    providerDirectory,
    platformDirectory,
    domainDirectory,
    activeCustomSmartView,
    listTreeIndex.byId,
  ]);
  const SmartHeaderIcon = activeSmartMeta?.icon;

  // Global Ctrl+K Quick Switcher, Cmd/Ctrl+T New Tab Hub & Stacked-row Keyboard Navigation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (matchesActionShortcut(e, "viewQuickSwitcher")) {
        e.preventDefault();
        setQuickSwitcherOpen((o) => !o);
        return;
      }

      if (
        quickSwitcherOpen ||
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
      localState.tagFilter !== "all" ||
      (localState.platformFilter && localState.platformFilter !== "all"),
  );

  const handleResetAllFilters = useCallback(() => {
    setSearch("");
    setLocalState((prev) => ({
      ...prev,
      statusFilter: "all",
      tagFilter: "all",
      platformFilter: "all",
    }));
  }, []);

  const listsScopeTitle = currentSpace
    ? currentSpace.name
    : currentList
      ? currentList.title
      : activeSmartMeta
        ? `All ${activeSmartMeta.label}`
        : "Lists";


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


  const renderInlineSublistsSection = (options?: {
    parentList?: ListCollection | null;
    sublists?: ListCollection[];
    onSelectSublist?: (sub: ListCollection, opts?: { newTab?: boolean }) => void;
  }) => {
    const targetParent =
      options?.parentList !== undefined ? options.parentList : currentList;
    const targetSublists =
      options?.sublists !== undefined
        ? options.sublists
        : effectiveBaseDirectSublists;
    if (!targetParent || targetSublists.length === 0) return null;
    const isShelfCollapsed = Boolean(
      localState.sublistShelfCollapsedByListId[targetParent.id],
    );
    const toggleShelfCollapsed = () => {
      setLocalState((prev) => ({
        ...prev,
        sublistShelfCollapsedByListId: {
          ...prev.sublistShelfCollapsedByListId,
          [targetParent.id]:
            !prev.sublistShelfCollapsedByListId[targetParent.id],
        },
      }));
    };

    const resolveSublistStats = (sub: ListCollection) => {
      const cached = sublistStatsMap.get(sub.id);
      if (cached) return cached;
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
      return {
        totalItems: count,
        nestedSublists: Math.max(0, branchIds.length - 1),
        latestUpdatedMs: latestMs,
      };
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
              {targetSublists.length}
            </span>
          </button>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => openCreateSublistModal(targetParent)}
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
            {targetSublists.map((sub) => {
              const stats = resolveSublistStats(sub);
              const updatedLabel = formatCompactDayHeading(
                toLocalDateKey(new Date(stats.latestUpdatedMs).toISOString()),
              );
              const isDropHover = sublistRowDropTargetId === sub.id;

              return (
                <div
                  key={sub.id}
                  role="button"
                  tabIndex={0}
                  onClick={(e) => {
                    const newTab = e.metaKey || e.ctrlKey;
                    if (options?.onSelectSublist) {
                      options.onSelectSublist(sub, { newTab });
                      return;
                    }
                    handleSelectScope(
                      { kind: "list", listId: sub.id },
                      {
                        newTab,
                        activate: true,
                      },
                    );
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      if (options?.onSelectSublist) {
                        options.onSelectSublist(sub);
                        return;
                      }
                      handleSelectScope({ kind: "list", listId: sub.id });
                    }
                  }}
                  onMouseDown={(e) => {
                    if (e.button === 1) e.preventDefault();
                  }}
                  onAuxClick={(e) => {
                    if (e.button === 1) {
                      e.preventDefault();
                      if (options?.onSelectSublist) {
                        options.onSelectSublist(sub, { newTab: true });
                        return;
                      }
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
                  platformFilter: "all",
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
        {platformDirectory.length > 0 && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span
                className="text-[10.5px] font-mono uppercase tracking-wider"
                style={{ color: "var(--text-muted)" }}
              >
                Platform
              </span>
              {localState.platformFilter && localState.platformFilter !== "all" && (
                <button
                  type="button"
                  onClick={() =>
                    setLocalState((prev) => ({
                      ...prev,
                      platformFilter: "all",
                    }))
                  }
                  className="text-[10.5px] hover:underline cursor-pointer"
                  style={{ color: "var(--accent)" }}
                >
                  Clear
                </button>
              )}
            </div>
            <div className="max-h-32 overflow-y-auto flex flex-wrap gap-1">
              {platformDirectory.map((p) => {
                const active =
                  (localState.platformFilter || "all").toLowerCase() === p.key;
                return (
                  <button
                    key={p.key}
                    type="button"
                    onClick={() =>
                      setLocalState((prev) => ({
                        ...prev,
                        platformFilter:
                          (prev.platformFilter || "all").toLowerCase() === p.key
                            ? "all"
                            : p.label,
                      }))
                    }
                    className="h-6 px-2 rounded-md border text-[11px] inline-flex items-center gap-1 cursor-pointer"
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
                    <span>{p.label}</span>
                    {active && <Check className="w-2.5 h-2.5" />}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </ResponsivePopoverSheet>
  );

  useEffect(() => {
    if (!groupMenuOpen) return;
    const onMouseDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-lists-group-by-menu="true"]')) return;
      setGroupMenuOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setGroupMenuOpen(false);
    };
    document.addEventListener("mousedown", onMouseDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onMouseDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [groupMenuOpen]);

  const quickGroupByOptions: Array<{ id: ListsGroupBy; label: string }> = [
    { id: "none", label: "None" },
    ...(isSmartScope ? [{ id: "subtab" as ListsGroupBy, label: "Sub-tabs" }] : []),
    ...(!isResourcesScope
      ? [{ id: "status" as ListsGroupBy, label: "Status" }]
      : []),
    ...(effectiveHasSublists && includeNested
      ? [{ id: "sublist" as ListsGroupBy, label: "Sublist" }]
      : []),
    { id: "tag", label: "Tag" },
    { id: "topic", label: "Topic" },
    { id: "date", label: "Date" },
    { id: "provider", label: "Provider" },
    { id: "platform", label: "Platform" },
  ];

  const activeGroupByLabel =
    quickGroupByOptions.find((o) => o.id === effectiveGroupBy)?.label ??
    (effectiveGroupBy === "subtab" ? "Sub-tabs" : "None");

  const renderGroupByDropdown = (align: "left" | "right" = "right") => (
    <div data-lists-group-by-menu="true" className="relative shrink-0">
      <button
        type="button"
        onClick={() => {
          setGroupMenuOpen((v) => !v);
          setDisplayMenuOpen(false);
          setFilterMenuOpen(false);
        }}
        aria-haspopup="menu"
        aria-expanded={groupMenuOpen}
        title="Group items"
        className="h-7 px-2 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer hover:bg-[var(--bg-surface-hover)] whitespace-nowrap"
        style={{
          backgroundColor:
            effectiveGroupBy !== "none"
              ? "var(--accent-soft)"
              : "var(--bg-surface)",
          borderColor:
            effectiveGroupBy !== "none"
              ? "var(--accent)"
              : "var(--border-subtle)",
          color:
            effectiveGroupBy !== "none"
              ? "var(--accent)"
              : "var(--text-secondary)",
        }}
      >
        <Layers className="w-3 h-3 shrink-0" />
        <span>{activeGroupByLabel}</span>
        <ChevronDown className="w-3 h-3 opacity-65 shrink-0" />
      </button>
      {groupMenuOpen && (
        <div
          role="menu"
          className={`absolute ${
            align === "left" ? "left-0" : "right-0"
          } top-[calc(100%+6px)] z-50 w-44 rounded-xl border p-1 space-y-0.5`}
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-strong)",
            boxShadow: "var(--shadow-popover)",
          }}
        >
          {quickGroupByOptions.map((opt) => {
            const active = effectiveGroupBy === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="menuitemradio"
                aria-checked={active}
                onClick={() => {
                  updateActiveLayout({ groupBy: opt.id });
                  setGroupMenuOpen(false);
                }}
                className="w-full px-2 py-1.5 rounded-lg flex items-center justify-between text-xs cursor-pointer hover:bg-[var(--bg-surface-subtle)]"
                style={{
                  backgroundColor: active
                    ? "var(--accent-soft)"
                    : "transparent",
                  color: active ? "var(--accent)" : "var(--text-primary)",
                }}
              >
                <span>{opt.label}</span>
                {active && <Check className="w-3 h-3 shrink-0" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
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
        showSectionSwitch={Boolean(currentList)}
        activeSection={localState.subTab}
        sectionCounts={{
          items: scopeItemsAll.length,
          notes: linkedNotes.length,
          events: linkedEvents.length,
        }}
        onChangeSection={handleSelectContextTab}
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
            subTab: "items",
            statusFilter: "all",
            tagFilter: "all",
          }))
        }
        onResetAll={handleResetDisplayAll}
      />
    </ResponsivePopoverSheet>
  );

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
                : "Weblinks"}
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

  return (
    <div
      className="h-full flex-1 min-h-0 lg:h-dvh flex overflow-hidden overscroll-none"
      style={{ backgroundColor: "var(--bg-canvas)" }}
    >
      {/* Desktop Resizable/Collapsible Left Sidebar */}
      <ListsLeftSidebar
        lists={activeLists}
        spaces={[]}
        listItemCounts={listItemCountsByCollection}
        directListItemCounts={directListItemCountsByCollection}
        spaceMatchedCountMap={spaceMatchedCountMap}
        globalStatusCounts={globalStatusCounts}
        smartHubCounts={smartHubCounts}
        customSmartViews={customSmartViews}
        onOpenCustomSmartViewsModal={(editId) =>
          setCustomSmartViewsModalState({ open: true, editId: editId ?? null })
        }
        statusOrder={STATUS_ORDER}
        statusMeta={STATUS_META}
        scope={scope}
        isScopeActiveOnCanvas={isScopeActiveOnCanvas}
        sidebarWidth={localState.sidebarWidth}
        isCollapsedDesktop={
          localState.sidebarCollapsedDesktop && Boolean(activeTabItem)
        }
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
        onMoveItemToList={handleMoveItemToList}
        onChangeItemStatus={handleChangeItemStatus}
        activeDragItemIdRef={activeDragItemIdRef}
        onClearAllDragStates={clearAllDragStates}
      />

      {/* Main Lists Workspace Column */}
      <div className="flex-1 min-w-0 h-full flex flex-col overflow-hidden">
      {/* ================= UNIFIED ELEVATED HEADER BLOCK ================= */}
      {!activeTabItem && (
        <UnifiedViewHeaderBlock>
          {/* Row 1: Title + Mode Switcher | Display | Filter | Inspector | Overflow | Primary CTA */}
          <header className="flex items-center justify-between gap-1.5 sm:gap-2 py-2.5 flex-nowrap">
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
                    <span>Item</span>
                  </button>
                </div>
              </>
            ) : currentList ? (
              <>
                <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
                  <MobileNavDrawerTrigger />
                  {currentList.parentId && listById.has(currentList.parentId) && (
                    <button
                      type="button"
                      onClick={() =>
                        handleSelectScope({
                          kind: "list",
                          listId: currentList.parentId!,
                        })
                      }
                      title="Back to parent list"
                      aria-label="Back to parent list"
                      className="hidden sm:inline-flex h-8 w-8 rounded-lg border items-center justify-center transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-secondary)",
                      }}
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                  )}
                  <div className="relative shrink-0">
                    <button
                      type="button"
                      onClick={() => setHeaderIconPickerOpen((o) => !o)}
                      aria-label="Change list icon"
                      title="Change icon"
                      className="h-7 w-7 sm:h-8 sm:w-8 rounded-lg flex items-center justify-center transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
                      style={{
                        backgroundColor: headerIconPickerOpen
                          ? "var(--bg-surface-hover)"
                          : "transparent",
                        color: currentList.color || DEFAULT_LIST_COLOR,
                      }}
                    >
                      <CollectionIcon
                        name={currentList.icon}
                        className="w-4 h-4 sm:w-4.5 sm:h-4.5"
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

                {/* Right: Display + Overflow + + Item */}
                <div className="flex items-center gap-1 sm:gap-1.5 shrink-0 flex-nowrap justify-end">
                  {/* Mobile Display Trigger */}
                  <DisplayDotButton
                    label="Display"
                    isOpen={false}
                    hasChanges={false}
                    onClick={() => setMobileFilterOpen(true)}
                    className="lg:hidden"
                    compactOnMobile
                  />

                  {/* Desktop Display Trigger */}
                  <div className="hidden lg:block relative">
                    <DisplayDotButton
                      label="Display"
                      isOpen={false}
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
                    className="h-8 px-2 sm:px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1 sm:gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                    style={{
                      backgroundColor: "var(--accent)",
                      color: "var(--accent-fg)",
                    }}
                  >
                    <Plus className="w-3.5 h-3.5 shrink-0" />
                    <span>Item</span>
                  </button>
                </div>
              </>
            ) : activeSmartMeta && SmartHeaderIcon ? (
              <>
                <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
                  <MobileNavDrawerTrigger />
                  <span
                    className="h-7 w-7 sm:h-8 sm:w-8 rounded-xl flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: "var(--bg-surface-subtle)",
                      color: activeSmartMeta.color,
                    }}
                  >
                    {activeCustomSmartView ? (
                      <DynamicIcon
                        name={activeCustomSmartView.icon || "ListChecks"}
                        className="w-4 h-4"
                      />
                    ) : (
                      <SmartHeaderIcon className="w-4 h-4" />
                    )}
                  </span>
                  <h1 className="font-display text-base sm:text-[20px] font-semibold tracking-tight leading-tight truncate min-w-0">
                    {activeSmartMeta.title}
                  </h1>
                </div>

                <div className="flex items-center gap-1 sm:gap-1.5 shrink-0 flex-nowrap justify-end">
                  <DisplayDotButton
                    label="Display"
                    isOpen={false}
                    hasChanges={false}
                    onClick={() => setMobileFilterOpen(true)}
                    className="lg:hidden"
                    compactOnMobile
                  />
                  <div className="hidden lg:block relative">
                    <DisplayDotButton
                      label="Display"
                      isOpen={false}
                      hasChanges={false}
                      onClick={() => {
                        setDisplayMenuOpen((o) => !o);
                        setFilterMenuOpen(false);
                      }}
                    />
                    {renderDisplayPopover()}
                  </div>
                  {renderInspectorHeaderControl()}
                  <button
                    type="button"
                    onClick={handleCreateDirectItem}
                    className="h-8 px-2 sm:px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1 sm:gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                    style={{
                      backgroundColor: "var(--accent)",
                      color: "var(--accent-fg)",
                    }}
                  >
                    <Plus className="w-3.5 h-3.5 shrink-0" />
                    <span>Item</span>
                  </button>
                </div>
              </>
            ) : (
              <div className="flex items-center justify-between w-full gap-2">
                <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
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
            <div className="hidden lg:block">
            <UnifiedHeaderBreadcrumbRow
              ariaLabel="Lists Breadcrumb"
              search={
                currentList || isSmartScope ? (
                  <div className="flex items-center gap-1.5">
                    {localState.subTab === "items" && renderGroupByDropdown("right")}
                    <ExpandableRowSearch
                      value={search}
                      onChange={setSearch}
                      placeholder="Search lists..."
                      ariaLabel="Search items in view"
                    />
                  </div>
                ) : undefined
              }
            >
              {currentSpace ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      if (!isDesktop) setMobileTreeDrawerOpen(true);
                    }}
                    aria-label="Spaces"
                    title="Spaces"
                    className={`inline-flex items-center justify-center shrink-0 transition-colors text-[var(--text-secondary)] ${
                      !isDesktop
                        ? "hover:text-[var(--text-primary)] cursor-pointer"
                        : "cursor-default"
                    }`}
                  >
                    <Home className="w-3.5 h-3.5 shrink-0" />
                  </button>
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
                    onClick={() => {
                      if (!isDesktop) {
                        setMobileTreeDrawerOpen(true);
                        return;
                      }
                      handleSelectScope({ kind: "smart", status: "inbox" });
                    }}
                    aria-label="Lists"
                    title="Lists"
                    className="inline-flex items-center justify-center shrink-0 cursor-pointer transition-colors text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    <Home className="w-3.5 h-3.5 shrink-0" />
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
                            className="cursor-pointer truncate max-w-[200px] sm:max-w-[280px] transition-colors text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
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
                  <button
                    type="button"
                    onClick={() => {
                      if (!isDesktop) setMobileTreeDrawerOpen(true);
                    }}
                    aria-label="Smart Views"
                    title="Smart Views"
                    className={`inline-flex items-center justify-center shrink-0 transition-colors text-[var(--text-secondary)] ${
                      !isDesktop
                        ? "hover:text-[var(--text-primary)] cursor-pointer"
                        : "cursor-default"
                    }`}
                  >
                    <Home className="w-3.5 h-3.5 shrink-0" />
                  </button>
                  <ChevronRight
                    className="w-3.5 h-3.5 shrink-0 opacity-60"
                    style={{ color: "var(--text-muted)" }}
                  />
                  {activeSmartMeta.suffix ? (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          if (scope.kind === "smart_hub") {
                            handleSelectScope({
                              kind: "smart_hub",
                              hub: scope.hub,
                              selected: null,
                            });
                          } else if (scope.kind === "custom_smart") {
                            handleSelectScope({
                              kind: "custom_smart",
                              smartViewId: scope.smartViewId,
                              selected: null,
                            });
                          }
                        }}
                        className="font-medium cursor-pointer truncate max-w-[180px] sm:max-w-[260px] transition-colors text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      >
                        {activeSmartMeta.title}
                      </button>
                      <ChevronRight
                        className="w-3.5 h-3.5 shrink-0 opacity-60"
                        style={{ color: "var(--text-muted)" }}
                      />
                      <span
                        className="font-semibold truncate max-w-[220px] sm:max-w-[360px]"
                        style={{ color: "var(--text-primary)" }}
                      >
                        {activeSmartMeta.suffix}
                      </span>
                    </>
                  ) : (
                    <span
                      className="font-semibold truncate max-w-[280px] sm:max-w-[420px]"
                      style={{ color: "var(--text-primary)" }}
                    >
                      {activeSmartMeta.title}
                    </span>
                  )}
                </>
              ) : null}
            </UnifiedHeaderBreadcrumbRow>
            </div>
          )}

          {/* Mobile compact sub-toolbar with shared Group By dropdown */}
          {!isItemsSplitView &&
            localState.subTab === "items" &&
            (currentList || isSmartScope) && (
              <div
                className="lg:hidden -mx-4 sm:-mx-5 px-4 sm:px-5 border-t flex items-center justify-between gap-2 min-h-[38px] py-1.5 text-xs"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <span
                  className="text-[11px] font-medium shrink-0"
                  style={{ color: "var(--text-muted)" }}
                >
                  Group by
                </span>
                {renderGroupByDropdown("right")}
              </div>
            )}

        </UnifiedViewHeaderBlock>
      )}

      {/* ================= FULL-PAGE ITEM VIEW OR LIST BODY ================= */}
      {activeTabItem ? (
        <div className="flex-1 min-h-0 flex overflow-hidden">
          <div className="flex-1 min-w-0 min-h-0 flex overflow-hidden">
            <ListItemTabEditor
              key={activeTabItem.id}
              item={activeTabItem}
              lists={activeLists}
              linkedPaneOpenDesktop={false}
              onCloseEditor={() => setFullPageItemId(null)}
              onOpenQuickSwitcher={() => setQuickSwitcherOpen(true)}
              onToggleDesktopLinkedPane={() => {}}
              onSelectParentListHome={(targetListId) =>
                handleSelectScope({ kind: "list", listId: targetListId })
              }
              playLaunchRequest={studyPlayLaunchRequest}
              onJumpToBookLocation={onJumpToBookLocation}
              onJumpToNote={onJumpToNote}
              onItemDeleted={() => setFullPageItemId(null)}
            />
          </div>
        </div>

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
          {(activeSmartHub || activeCustomSmartView) && !currentSpace && (() => {
            const paneHubKind = activeSmartHub ?? "custom";
            const paneSelectedKey = activeSmartHub
              ? activeSmartHubSelected
              : activeCustomSmartSelected;
            const customConfig =
              !activeSmartHub && activeCustomSmartView
                ? {
                    name: activeCustomSmartView.name,
                    iconName: activeCustomSmartView.icon,
                    color: activeCustomSmartView.color,
                    tabMode: activeCustomSmartTabMode,
                    matchMode: activeCustomSmartView.matchMode,
                    ruleCount: activeCustomSmartView.rules.length,
                    addedTabModes: addedCustomSmartTabModes,
                    onAddTabMode: handleAddCustomSmartTabMode,
                    onRemoveTabMode: handleRemoveCustomSmartTabMode,
                    onChangeTabMode: (mode: CustomSmartViewTabMode) =>
                      handleChangeCustomSmartTabMode(activeCustomSmartView.id, mode),
                    onEditView: () =>
                      setCustomSmartViewsModalState({
                        open: true,
                        editId: activeCustomSmartView.id,
                      }),
                  }
                : undefined;
            const handleSelectPaneEntry = (nextKey: string | null) => {
              setMobileHubDrawerOpen(false);
              if (activeSmartHub) {
                handleSelectScope({
                  kind: "smart_hub",
                  hub: activeSmartHub,
                  selected: nextKey,
                });
              } else if (activeCustomSmartView) {
                handleSelectScope({
                  kind: "custom_smart",
                  smartViewId: activeCustomSmartView.id,
                  selected: nextKey,
                });
              }
            };
            return (
              <>
                <ListsSmartHubPane
                  hubKind={paneHubKind}
                  customConfig={customConfig}
                  entries={activeSmartHubEntries}
                  totalItemsCount={activeSmartHubTotalCount}
                  selectedKey={paneSelectedKey}
                  searchQuery={hubSearchQuery}
                  onSearchChange={setHubSearchQuery}
                  onSelectEntry={handleSelectPaneEntry}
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
                        hubKind={paneHubKind}
                        customConfig={customConfig}
                        entries={activeSmartHubEntries}
                        totalItemsCount={activeSmartHubTotalCount}
                        selectedKey={paneSelectedKey}
                        searchQuery={hubSearchQuery}
                        onSearchChange={setHubSearchQuery}
                        onSelectEntry={handleSelectPaneEntry}
                        onChangeItemStatus={handleChangeItemStatus}
                        onMutateTaxonomy={(kind, action, sourceValue, targetValue) => {
                          batchMutateListTaxonomy(kind, action, sourceValue, targetValue);
                        }}
                        onClose={() => setMobileHubDrawerOpen(false)}
                        className="flex-1 w-full"
                      />
                    </div>
                  </div>
                )}
              </>
            );
          })()}
          {false ? null : (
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
                  // Never silently overwrite the sublist's own chosen viewMode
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
                onReorderList={reorderLists}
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
                      (localState.statusFilter === "all"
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
                renderTableHeader={renderTableHeader}
                renderSublistsShelfForParent={(parentList, onSelectSublist) => {
                  const kids =
                    parentList.id === currentList?.id
                      ? effectiveBaseDirectSublists
                      : (listTreeIndex.childrenMap.get(parentList.id) ?? []);
                  return renderInlineSublistsSection({
                    parentList,
                    sublists: kids,
                    onSelectSublist,
                  });
                }}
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
                    onItemDeleted={() => {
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
                            false,
                            activeCardStyle,
                          );

                          const isAddingHere = addingGroupKey === group.key;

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
                          <span>Note</span>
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
                          <span>Event</span>
                        </button>
                      </div>
                    </div>
                    {renderLinkedEventsContent()}
                  </div>
                )}
              </section>
            )}

            {/* Unified Floating Bottom Bulk Action Dock */}
            {(selectionMode || selectedIds.size > 0) && (() => {
              const selectedCommonTags = (() => {
                const counts = new Map<string, { label: string; count: number }>();
                selectedIds.forEach((id) => {
                  const item = workspace.listItems.find((i) => i.id === id);
                  if (!item) return;
                  for (const t of getListItemTags(item)) {
                    const k = t.toLowerCase();
                    const prev = counts.get(k);
                    if (prev) prev.count += 1;
                    else counts.set(k, { label: t, count: 1 });
                  }
                });
                return Array.from(counts.entries())
                  .map(([key, v]) => ({ key, label: v.label, count: v.count }))
                  .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
              })();
              const bulkEditChangeCount =
                (bulkEditState.applyStatus && !isResourcesScope ? 1 : 0) +
                (bulkEditState.applyList ? 1 : 0) +
                (bulkEditState.applyTags ? 1 : 0) +
                (bulkEditState.applyTopics ? 1 : 0) +
                (bulkEditState.applyProvider ? 1 : 0) +
                (bulkEditState.applyPlatform ? 1 : 0) +
                (bulkEditState.applyRating ? 1 : 0);

              return (
                <>
                  <UnifiedBulkBar
                    positionMode="absolute"
                    bottomClassName="bottom-3"
                    maxWidthClassName="max-w-4xl"
                    selectedCount={selectedIds.size}
                    totalVisibleCount={filteredItems.length}
                    itemLabel={selectedIds.size === 1 ? "item" : "items"}
                    onSelectAll={() =>
                      setSelectedIds(new Set(filteredItems.map((i) => i.id)))
                    }
                    onClearSelection={() => setSelectedIds(new Set())}
                    onInvertSelection={() => {
                      const next = new Set<string>();
                      for (const it of filteredItems) {
                        if (!selectedIds.has(it.id)) next.add(it.id);
                      }
                      setSelectedIds(next);
                    }}
                    onExitMode={() => {
                      setSelectionMode(false);
                      setSelectedIds(new Set());
                      setBulkTagOpen(false);
                      setBulkEditOpen(false);
                    }}
                    popover={
                      bulkTagOpen ? (
                        <UnifiedBulkTagPopover
                          selectedCount={selectedIds.size}
                          suggestions={tagsDirectory}
                          quickSuggestions={selectedCommonTags}
                          onApply={handleBulkApplyTags}
                          onClose={() => setBulkTagOpen(false)}
                        />
                      ) : undefined
                    }
                    actions={
                      <>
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

                        <BulkBarButton
                          variant={bulkTagOpen ? "active" : "default"}
                          disabled={selectedIds.size === 0}
                          icon={<Tag className="w-3.5 h-3.5" />}
                          onClick={() => setBulkTagOpen((v) => !v)}
                        >
                          Tags
                        </BulkBarButton>

                        <BulkBarButton
                          disabled={selectedIds.size === 0}
                          icon={<SlidersHorizontal className="w-3.5 h-3.5" />}
                          onClick={openBulkEditModal}
                        >
                          Edit All
                        </BulkBarButton>

                        <BulkBarButton
                          variant="danger"
                          disabled={selectedIds.size === 0}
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
                    title="Bulk Edit List Items"
                    selectedCount={selectedIds.size}
                    changeCount={bulkEditChangeCount}
                    onClose={() => setBulkEditOpen(false)}
                    onApply={handleApplyBulkEdit}
                  >
                    {!isResourcesScope && (
                      <BulkEditFieldRow
                        label="Status"
                        enabled={bulkEditState.applyStatus}
                        onToggle={(v) =>
                          setBulkEditState((s) => ({ ...s, applyStatus: v }))
                        }
                      >
                        <select
                          value={bulkEditState.status}
                          onChange={(e) =>
                            setBulkEditState((s) => ({
                              ...s,
                              status: e.target.value as ListItemStatus,
                            }))
                          }
                          className="w-full h-8 px-2.5 rounded-lg border text-xs outline-none cursor-pointer"
                          style={{
                            backgroundColor: "var(--bg-surface-subtle)",
                            borderColor: "var(--border-subtle)",
                            color: "var(--text-primary)",
                          }}
                        >
                          {STATUS_ORDER.map((st) => (
                            <option key={st} value={st}>
                              {STATUS_META[st].label}
                            </option>
                          ))}
                        </select>
                      </BulkEditFieldRow>
                    )}

                    {activeLists.length > 1 && (
                      <BulkEditFieldRow
                        label="Move to List"
                        enabled={bulkEditState.applyList}
                        onToggle={(v) =>
                          setBulkEditState((s) => ({ ...s, applyList: v }))
                        }
                      >
                        <select
                          value={bulkEditState.listId}
                          onChange={(e) =>
                            setBulkEditState((s) => ({
                              ...s,
                              listId: e.target.value,
                            }))
                          }
                          className="w-full h-8 px-2.5 rounded-lg border text-xs outline-none cursor-pointer"
                          style={{
                            backgroundColor: "var(--bg-surface-subtle)",
                            borderColor: "var(--border-subtle)",
                            color: "var(--text-primary)",
                          }}
                        >
                          {flattenedLists.map((node) => (
                            <option key={node.list.id} value={node.list.id}>
                              {formatIndentedListOptionLabel(node)}
                            </option>
                          ))}
                        </select>
                      </BulkEditFieldRow>
                    )}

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
                        suggestions={tagsDirectory}
                        quickSuggestions={selectedCommonTags}
                        quickSuggestionsLabel="On selected items"
                        bulkMode={bulkEditState.tagsMode}
                        onBulkModeChange={(tagsMode) =>
                          setBulkEditState((s) => ({ ...s, tagsMode }))
                        }
                        compact
                      />
                    </BulkEditFieldRow>

                    <BulkEditFieldRow
                      label="Topics"
                      enabled={bulkEditState.applyTopics}
                      onToggle={(v) =>
                        setBulkEditState((s) => ({ ...s, applyTopics: v }))
                      }
                    >
                      <TagChipEditor
                        kind="topics"
                        values={bulkEditState.topics}
                        onChange={(topics) =>
                          setBulkEditState((s) => ({ ...s, topics }))
                        }
                        suggestions={topicsDirectory}
                        bulkMode={bulkEditState.topicsMode}
                        onBulkModeChange={(topicsMode) =>
                          setBulkEditState((s) => ({ ...s, topicsMode }))
                        }
                        compact
                      />
                    </BulkEditFieldRow>

                    <BulkEditFieldRow
                      label="Provider"
                      enabled={bulkEditState.applyProvider}
                      onToggle={(v) =>
                        setBulkEditState((s) => ({ ...s, applyProvider: v }))
                      }
                    >
                      <ListProviderInput
                        value={bulkEditState.provider}
                        onChange={(provider) =>
                          setBulkEditState((s) => ({ ...s, provider }))
                        }
                        suggestions={providerDirectory}
                        placeholder="Set provider (leave empty to clear)"
                      />
                    </BulkEditFieldRow>

                    <BulkEditFieldRow
                      label="Platform"
                      enabled={bulkEditState.applyPlatform}
                      onToggle={(v) =>
                        setBulkEditState((s) => ({ ...s, applyPlatform: v }))
                      }
                    >
                      <ListProviderInput
                        value={bulkEditState.platform}
                        onChange={(platform) =>
                          setBulkEditState((s) => ({ ...s, platform }))
                        }
                        suggestions={platformDirectory}
                        icon={Monitor}
                        placeholder="Set platform (leave empty to clear)"
                        ariaLabel="Clear platform"
                      />
                    </BulkEditFieldRow>

                    <BulkEditFieldRow
                      label="Rating"
                      enabled={bulkEditState.applyRating}
                      onToggle={(v) =>
                        setBulkEditState((s) => ({ ...s, applyRating: v }))
                      }
                    >
                      <div className="flex items-center gap-1">
                        {[1, 2, 3, 4, 5].map((n) => (
                          <button
                            key={n}
                            type="button"
                            onClick={() =>
                              setBulkEditState((s) => ({
                                ...s,
                                rating: s.rating === n ? 0 : n,
                              }))
                            }
                            className="p-1 rounded-md hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                            aria-label={`${n} stars`}
                          >
                            <Star
                              className="w-4 h-4"
                              style={{
                                color:
                                  n <= bulkEditState.rating
                                    ? "var(--warning)"
                                    : "var(--text-muted)",
                                fill:
                                  n <= bulkEditState.rating
                                    ? "var(--warning)"
                                    : "transparent",
                              }}
                            />
                          </button>
                        ))}
                        {bulkEditState.rating === 0 && (
                          <span
                            className="text-[11px] ml-1"
                            style={{ color: "var(--text-muted)" }}
                          >
                            Clear rating
                          </span>
                        )}
                      </div>
                    </BulkEditFieldRow>
                  </UnifiedBulkEditModal>
                </>
              );
            })()}

            </div>
          )}

          {/* Right-hand Item Inspector pane removed — Quick-Edit Modal handles all editing */}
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
        spaces={[]}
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
        showSectionSwitch={Boolean(currentList)}
        activeSection={localState.subTab}
        sectionCounts={{
          items: scopeItemsAll.length,
          notes: linkedNotes.length,
          events: linkedEvents.length,
        }}
        onChangeSection={handleSelectContextTab}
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
            subTab: "items",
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
        defaultThenBy={prefs.thenBy}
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
        onChangeDefaultThenBy={(thenBy) =>
          setPrefs((prev) => ({ ...prev, thenBy }))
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
        fullScreen
        onClose={() => setMobileTreeDrawerOpen(false)}
        title="Lists Workspace"
        subtitle={`${activeLists.length} lists · ${workspace.listItems.length} items`}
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
          spaces={[]}
          listItemCounts={listItemCountsByCollection}
          directListItemCounts={directListItemCountsByCollection}
          spaceMatchedCountMap={spaceMatchedCountMap}
          globalStatusCounts={globalStatusCounts}
          smartHubCounts={smartHubCounts}
          customSmartViews={customSmartViews}
          onOpenCustomSmartViewsModal={(editId) =>
            setCustomSmartViewsModalState({ open: true, editId: editId ?? null })
          }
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
          onMoveItemToList={handleMoveItemToList}
          onChangeItemStatus={handleChangeItemStatus}
          activeDragItemIdRef={activeDragItemIdRef}
          onClearAllDragStates={clearAllDragStates}
        />
      </MobileTreeDrawer>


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
      <CustomSmartViewsModal
        open={customSmartViewsModalState.open}
        initialTarget="lists"
        initialEditId={customSmartViewsModalState.editId}
        onClose={() => setCustomSmartViewsModalState({ open: false, editId: null })}
        onSelectCreated={(_target, smartViewId) => {
          saveCustomSmartViewTabMode(smartViewId, "root_lists");
          setCustomSmartTabModes((prev) => ({
            ...prev,
            [smartViewId]: "root_lists",
          }));
          handleSelectScope({ kind: "custom_smart", smartViewId, selected: null });
          setCustomSmartViewsModalState({ open: false, editId: null });
        }}
      />
      {!activeTabItem && (() => {
        const mobileSegments: ListsMobileBreadcrumbSegment[] = currentSpace
          ? [
              {
                id: "root",
                label: "Spaces",
                onClick: () => setMobileTreeDrawerOpen(true),
              },
              { id: currentSpace.id, label: currentSpace.name },
            ]
          : currentList
            ? [
                {
                  id: "root",
                  label: "Lists",
                  onClick: () => setMobileTreeDrawerOpen(true),
                },
                ...currentAncestors.map((anc, idx) => ({
                  id: anc.id,
                  label: anc.title,
                  onClick:
                    idx < currentAncestors.length - 1
                      ? () =>
                          handleSelectScope({ kind: "list", listId: anc.id })
                      : undefined,
                })),
              ]
            : activeSmartMeta
              ? [
                  {
                    id: "root",
                    label: "Smart Views",
                    onClick: () => setMobileTreeDrawerOpen(true),
                  },
                  {
                    id: "smart-title",
                    label: activeSmartMeta.title,
                    onClick: activeSmartMeta.suffix
                      ? () => {
                          if (scope.kind === "smart_hub") {
                            handleSelectScope({
                              kind: "smart_hub",
                              hub: scope.hub,
                              selected: null,
                            });
                          } else if (scope.kind === "custom_smart") {
                            handleSelectScope({
                              kind: "custom_smart",
                              smartViewId: scope.smartViewId,
                              selected: null,
                            });
                          }
                        }
                      : undefined,
                  },
                  ...(activeSmartMeta.suffix
                    ? [
                        {
                          id: "smart-suffix",
                          label: activeSmartMeta.suffix,
                        },
                      ]
                    : []),
                ]
              : [
                  {
                    id: "root",
                    label: "Lists",
                    onClick: () => setMobileTreeDrawerOpen(true),
                  },
                ];

        const mobileParentListId =
          currentList?.parentId && listById.has(currentList.parentId)
            ? currentList.parentId
            : null;
        const canGoBackSmartSubtab =
          (scope.kind === "smart_hub" && Boolean(scope.selected)) ||
          (scope.kind === "custom_smart" && Boolean(scope.selected));
        const mobileCanGoBack = Boolean(mobileParentListId || canGoBackSmartSubtab);

        const mobileActiveIcon = currentList ? (
          <CollectionIcon
            name={currentList.icon}
            className="w-3.5 h-3.5 shrink-0"
          />
        ) : activeCustomSmartView ? (
          <DynamicIcon
            name={activeCustomSmartView.icon || "ListChecks"}
            className="w-3.5 h-3.5 shrink-0"
          />
        ) : activeSmartMeta && SmartHeaderIcon ? (
          <SmartHeaderIcon className="w-3.5 h-3.5 shrink-0" />
        ) : currentSpace ? (
          <DynamicIcon
            name={resolveSpaceOrListIcon(currentSpace.icon, "LayoutGrid")}
            className="w-3.5 h-3.5 shrink-0"
          />
        ) : undefined;

        const hasSmartDirectory = Boolean(activeSmartHub || activeCustomSmartView);

        return (
          <ListsMobileBottomBar
            segments={mobileSegments}
            activeIcon={mobileActiveIcon}
            onOpenWorkspace={() => setMobileTreeDrawerOpen(true)}
            canGoBack={mobileCanGoBack}
            onGoBack={() => {
              if (mobileParentListId) {
                handleSelectScope({ kind: "list", listId: mobileParentListId });
              } else if (scope.kind === "smart_hub" && scope.selected) {
                handleSelectScope({
                  kind: "smart_hub",
                  hub: scope.hub,
                  selected: null,
                });
              } else if (scope.kind === "custom_smart" && scope.selected) {
                handleSelectScope({
                  kind: "custom_smart",
                  smartViewId: scope.smartViewId,
                  selected: null,
                });
              }
            }}
            browseCount={hasSmartDirectory ? activeSmartHubEntries.length : undefined}
            browseOpen={hasSmartDirectory ? mobileHubDrawerOpen : false}
            onOpenBrowse={
              hasSmartDirectory
                ? () => setMobileHubDrawerOpen((v) => !v)
                : undefined
            }
            onOpenMasterSearch={() => setQuickSwitcherOpen(true)}
            scopeSearchValue={search}
            onScopeSearchChange={setSearch}
          />
        );
      })()}
      </div>
    </div>
  );
};
