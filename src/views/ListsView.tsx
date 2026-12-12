import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Calendar,
  Check,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  Circle,
  Clock,
  Columns3,
  Eye,
  EyeOff,
  FileText,
  FolderPlus,
  GripVertical,
  Hash,
  Inbox,
  LayoutGrid,
  Leaf,
  Link2,
  List as ListIcon,
  Lock,
  MoreHorizontal,
  MoreVertical,
  PanelLeftOpen,
  PanelRight,
  PauseCircle,
  Pencil,
  Pin,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Table2,
  Tag,
  Trash2,
  X,
  XCircle,
} from "lucide-react";
import {
  ListIcon as CollectionIcon,
} from "../components/IconLibrary";
import { IconPicker, IconPickerPopover } from "../components/IconPicker";
import { ListsCaptureBar } from "../components/lists/ListsCaptureBar";
import {
  DEFAULT_LISTS_ITEM_VISIBILITY,
  GridListCard,
  KanbanListCard,
  ListsItemVisibility,
  StackedListRow,
  TableListRow,
} from "../components/lists/ListItemVisuals";
import {
  ListsCardStyle,
  ListsCardStylePicker,
  normalizeListsCardStyle,
} from "../components/lists/ListsCardStylePicker";
import {
  SublistFilterValue,
  SublistTabStrip,
} from "../components/lists/SublistTabStrip";
import { RichContent } from "../components/RichContent";
import {
  getEffectiveEntryContent,
  useListItemBodiesSearchCache,
} from "../lib/bodyStore";
import { ListItemInspector } from "../components/lists/ListItemInspector";
import { ListItemTabEditor } from "../components/lists/ListItemTabEditor";
import { ListsQuickSwitcherModal } from "../components/lists/ListsQuickSwitcherModal";
import {
  isListsScopeTabKey,
  ListsTabStrip,
  makeListTabKey,
  makeSmartStatusTabKey,
  parseListTabKey,
  parseSmartStatusTabKey,
} from "../components/lists/ListsTabStrip";
import { TargetListPickerModal } from "../components/lists/TargetListPickerModal";
import { DeleteListItemsConfirmModal } from "../components/lists/DeleteListItemsConfirmModal";
import {
  buildKanbanColumnsForList,
  buildKanbanColumnsForSmartTab,
  buildKanbanColumnsForSublists,
  buildKanbanColumnsForTags,
  KanbanColumnDef,
  ListKanbanBoard,
} from "../components/lists/ListKanbanBoard";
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
  ListsWorkspaceTab,
  MAX_LISTS_SIDEBAR_WIDTH,
  MIN_LISTS_SIDEBAR_WIDTH,
} from "../components/lists/ListsLeftSidebar";
import {
  AttachLinkedEntriesModal,
  DeleteListConfirmModal,
  ListsGroupBy,
  ListsSortMode,
  ListsViewMode,
  MobileListsFilterSheet,
} from "../components/lists/ListsModals";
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
  ListItemStatus,
} from "../types";
import { BACK_PRIORITY, useBackHandler } from "../utils/androidBackNav";
import {
  formatCompactDayHeading,
  getEntryDayKey,
  getTodayKey,
  toLocalDateKey,
} from "../utils/date";
import {
  removeListItemBookLinks,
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
import type { ViewTabSessionBridge } from "../types/workspaceTabs";

type ListsSubTab = "items" | "notes" | "events";
type ContextPaneTab = "notes" | "events";
type RightPaneMode = "inspector" | "linked";

type ListsScope =
  | { kind: "list"; listId: string }
  | { kind: "smart"; status: ListItemStatus };

function serializeListsScopeKey(scope: ListsScope): string {
  return scope.kind === "list"
    ? `list:${scope.listId}`
    : `smart:${scope.status}`;
}

function parseListsScopeKey(
  raw: string | null | undefined,
): ListsScope | null {
  if (!raw) return null;
  if (raw.startsWith("list:")) {
    const listId = raw.slice("list:".length);
    return listId ? { kind: "list", listId } : null;
  }
  if (raw.startsWith("smart:")) {
    const status = raw.slice("smart:".length) as ListItemStatus;
    if (status in STATUS_META) {
      return { kind: "smart", status };
    }
  }
  return null;
}

interface LayoutConfig {
  viewMode: ListsViewMode;
  cardStyle?: ListsCardStyle;
  groupBy: ListsGroupBy;
  thenBy: ListsGroupBy;
  sortBy: ListsSortMode;
}

interface ListsWorkspaceState {
  scope: ListsScope;
  statusFilter: ListItemStatus | "all";
  tagFilter: string;
  subTab: ListsSubTab;
  contextTab: ContextPaneTab;
  rightPaneMode: RightPaneMode;
  selectedItemId: string | null;
  pinnedScopeKeys: string[];
  openTabIds: string[];
  activeTabKey: string | null;
  splitItemId: string | null;
  collapsedGroups: Record<string, boolean>;
  droppedCollapsed: boolean;
  perListLayout: Record<string, LayoutConfig>;
  sidebarWidth: number;
  sidebarCollapsedDesktop: boolean;
  sidebarSectionsCollapsed: { smart: boolean; lists: boolean };
  expandedListIds: Record<string, boolean>;
  boardByByScope: Record<string, "status" | "sublist">;
}

const PREFS_KEY = "kanso_lists_prefs_v1";
// Intentionally excluded from viewPreferences.ts & GitHub Gist sync (device-local workspace memory)
const LOCAL_WORKSPACE_KEY = "kanso_lists_workspace_state_v1";

const LIST_COLORS = [
  "#4f46e5",
  "#b45309",
  "#059669",
  "#0284c7",
  "#e11d48",
  "#9333ea",
  "#d97706",
];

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
  return scope.kind === "smart" ? `smart:${scope.status}` : `list:${scope.listId}`;
}

function normalizeListsViewMode(mode: unknown): ListsViewMode {
  if (mode === "grid" || mode === "board") return mode;
  if (mode === "compact" || mode === "table") return "table";
  return "stacked";
}

function normalizeVisibilityRecord(
  raw?: Partial<ListsItemVisibility> | null,
): ListsItemVisibility {
  return {
    ...DEFAULT_LISTS_ITEM_VISIBILITY,
    ...(raw || {}),
  };
}

const ALL_SHOWN_ITEM_VISIBILITY: ListsItemVisibility = {
  checkbox: true,
  dragHandle: true,
  status: true,
  subtitle: true,
  dueDate: true,
  tags: true,
  link: true,
  cover: true,
  resourceBadge: true,
  moreActions: true,
  hideGridFooter: false,
};

type ListsTableColumnKey = "title" | "status" | "dueDate";

function loadGlobalPrefs(): LayoutConfig & {
  splitOpen: boolean;
  inspectorEnabled: boolean;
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
        itemVisibility: normalizeVisibilityRecord(parsed?.itemVisibility),
        perListVisibility,
      };
    }
  } catch {
    // Ignore storage errors
  }
  return {
    viewMode: "stacked",
    cardStyle: "editorial",
    groupBy: "status",
    thenBy: "none",
    sortBy: "custom",
    splitOpen: true,
    inspectorEnabled: true,
    itemVisibility: { ...DEFAULT_LISTS_ITEM_VISIBILITY },
    perListVisibility: {},
  };
}

function loadLocalWorkspaceState(
  fallbackListId: string,
): ListsWorkspaceState {
  const defaults: ListsWorkspaceState = {
    scope: fallbackListId
      ? { kind: "list", listId: fallbackListId }
      : { kind: "smart", status: "inbox" },
    statusFilter: "all",
    tagFilter: "all",
    subTab: "items",
    contextTab: "notes",
    rightPaneMode: "inspector",
    selectedItemId: null,
    pinnedScopeKeys: [],
    openTabIds: [],
    activeTabKey: null,
    splitItemId: null,
    collapsedGroups: {},
    droppedCollapsed: false,
    perListLayout: {},
    sidebarWidth: DEFAULT_LISTS_SIDEBAR_WIDTH,
    sidebarCollapsedDesktop: false,
    sidebarSectionsCollapsed: { smart: false, lists: false },
    expandedListIds: {},
    boardByByScope: {},
  };

  if (typeof localStorage === "undefined") return defaults;
  try {
    const raw = localStorage.getItem(LOCAL_WORKSPACE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<ListsWorkspaceState> & {
      activeTabId?: string | null;
    };
    const validScope =
      parsed.scope &&
      ((parsed.scope.kind === "list" && typeof parsed.scope.listId === "string") ||
        (parsed.scope.kind === "smart" &&
          STATUS_ORDER.includes(parsed.scope.status)))
        ? parsed.scope
        : defaults.scope;

    const rawWidth =
      typeof parsed.sidebarWidth === "number" &&
      Number.isFinite(parsed.sidebarWidth)
        ? Math.min(
            MAX_LISTS_SIDEBAR_WIDTH,
            Math.max(MIN_LISTS_SIDEBAR_WIDTH, parsed.sidebarWidth),
          )
        : DEFAULT_LISTS_SIDEBAR_WIDTH;

    const pinnedScopeKeys = Array.isArray(parsed.pinnedScopeKeys)
      ? Array.from(
          new Set(
            parsed.pinnedScopeKeys.filter(
              (key): key is string =>
                typeof key === "string" && isListsScopeTabKey(key),
            ),
          ),
        )
      : [];

    const openTabIds = Array.isArray(parsed.openTabIds)
      ? Array.from(
          new Set(
            parsed.openTabIds.filter(
              (id): id is string => typeof id === "string" && id.length > 0,
            ),
          ),
        )
      : [];

    const candidateTabKey =
      typeof parsed.activeTabKey === "string"
        ? parsed.activeTabKey
        : typeof parsed.activeTabId === "string"
          ? parsed.activeTabId
          : null;

    const activeTabKey =
      candidateTabKey &&
      (openTabIds.includes(candidateTabKey) ||
        pinnedScopeKeys.includes(candidateTabKey))
        ? candidateTabKey
        : null;

    const splitItemId =
      typeof parsed.splitItemId === "string" &&
      openTabIds.includes(parsed.splitItemId) &&
      parsed.splitItemId !== activeTabKey
        ? parsed.splitItemId
        : null;

    return {
      ...defaults,
      ...parsed,
      scope: validScope,
      pinnedScopeKeys,
      openTabIds,
      activeTabKey,
      splitItemId,
      sidebarWidth: rawWidth,
      sidebarCollapsedDesktop: Boolean(parsed.sidebarCollapsedDesktop),
      sidebarSectionsCollapsed:
        parsed.sidebarSectionsCollapsed &&
        typeof parsed.sidebarSectionsCollapsed === "object"
          ? {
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
  tabSession?: ViewTabSessionBridge;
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
  tabSession,
}) => {
  const {
    workspace,
    pushToast,
    addList,
    updateList,
    deleteList,
    reorderLists,
    addListItem,
    updateListItem,
    deleteListItem,
    deleteListItems,
    reorderListItems,
    updateEntry,
  } = useWorkspace();

  const activeLists = useMemo(() => workspace.lists, [workspace.lists]);
  const listById = useMemo(
    () => new Map(activeLists.map((l) => [l.id, l])),
    [activeLists],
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
      itemVisibility: ListsItemVisibility;
      perListVisibility: Record<string, ListsItemVisibility>;
    }
  >(loadGlobalPrefs);

  const isTabActive = tabSession ? tabSession.isActive : true;
  const tabSessionRef = useRef(tabSession);
  tabSessionRef.current = tabSession;
  const initialTabListsState = tabSession?.initialViewState?.lists;

  // Device-local Lists workspace state (NEVER synced via Gist)
  const [localState, setLocalState] = useState<ListsWorkspaceState>(() => {
    const base = loadLocalWorkspaceState(activeLists[0]?.id || "");
    if (!initialTabListsState) return base;
    const validScope =
      initialTabListsState.scope &&
      ((initialTabListsState.scope.kind === "list" &&
        typeof initialTabListsState.scope.listId === "string") ||
        (initialTabListsState.scope.kind === "smart" &&
          STATUS_ORDER.includes(initialTabListsState.scope.status as ListItemStatus)))
        ? (initialTabListsState.scope as ListsScope)
        : base.scope;
    return {
      ...base,
      scope: validScope,
      statusFilter:
        (initialTabListsState.statusFilter as ListItemStatus | "all") ??
        base.statusFilter,
      tagFilter: initialTabListsState.tagFilter ?? base.tagFilter,
      subTab: (initialTabListsState.subTab as ListsSubTab) ?? base.subTab,
      selectedItemId:
        initialTabListsState.selectedItemId !== undefined
          ? initialTabListsState.selectedItemId
          : base.selectedItemId,
      pinnedScopeKeys: Array.isArray(initialTabListsState.pinnedScopeKeys)
        ? initialTabListsState.pinnedScopeKeys
        : base.pinnedScopeKeys,
      openTabIds: Array.isArray(initialTabListsState.openTabIds)
        ? initialTabListsState.openTabIds
        : base.openTabIds,
      activeTabKey:
        initialTabListsState.activeTabKey !== undefined
          ? initialTabListsState.activeTabKey
          : base.activeTabKey,
      splitItemId:
        initialTabListsState.splitItemId !== undefined
          ? initialTabListsState.splitItemId
          : base.splitItemId,
      collapsedGroups:
        initialTabListsState.collapsedGroups ?? base.collapsedGroups,
    };
  });

  const mainScrollRef = useRef<HTMLElement | null>(null);
  const mainScrollTopRef = useRef<number>(
    initialTabListsState?.mainScrollTop ?? 0,
  );

  const [search, setSearch] = useState(() => initialTabListsState?.search ?? "");
  const [sublistFilter, setSublistFilter] = useState<SublistFilterValue>(
    () => (initialTabListsState?.sublistFilter as SublistFilterValue) ?? "all",
  );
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
  const [displayMenuOpen, setDisplayMenuOpen] = useState(false);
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
  const [isWorkspaceTab, setIsWorkspaceTab] = useState(false);
  const [targetListPickerOpen, setTargetListPickerOpen] = useState(false);

  const [navHistory, setNavHistory] = useState<
    { scope: ListsScope; tabKey: string | null }[]
  >(() => [{ scope: localState.scope, tabKey: localState.activeTabKey }]);
  const [navHistoryIndex, setNavHistoryIndex] = useState(0);
  const isRestoringHistoryRef = useRef(false);

  const [smartAddTargetListId, setSmartAddTargetListId] = useState<string>(
    () => activeLists[0]?.id || "",
  );
  const [captureStatusByScope, setCaptureStatusByScope] = useState<
    Record<string, ListItemStatus>
  >({});

  // Multi-select bulk action state
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [bulkTagInput, setBulkTagInput] = useState("");
  const [bulkTagOpen, setBulkTagOpen] = useState(false);

  // Modals: Safe delete, Attach linked entries, List Create/Edit
  const [deleteTargetList, setDeleteTargetList] =
    useState<ListCollection | null>(null);
  const [pendingBulkDeleteIds, setPendingBulkDeleteIds] = useState<string[] | null>(
    null,
  );
  const [attachModalKind, setAttachModalKind] = useState<
    "notes" | "events" | null
  >(null);
  const [listAddTargetByScope, setListAddTargetByScope] = useState<
    Record<string, string>
  >({});

  const [listModal, setListModal] = useState<{
    mode: "create" | "edit";
    list?: ListCollection;
    title: string;
    icon: string;
    color: string;
    listType: ListCollectionType;
    parentId: string | null;
  } | null>(null);

  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window !== "undefined" ? window.innerWidth >= 1024 : true,
  );

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(min-width: 1024px)");
    const update = () => {
      setIsDesktop(mq.matches);
      if (mq.matches) {
        setIsWorkspaceTab(false);
      }
    };
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  const lastConsumedItemJumpNonceRef = useRef<number | null>(null);
  useEffect(() => {
    if (!listItemJumpRequest) return;
    if (lastConsumedItemJumpNonceRef.current === listItemJumpRequest.nonce) {
      return;
    }
    lastConsumedItemJumpNonceRef.current = listItemJumpRequest.nonce;
    const targetItem = workspace.listItems.find(
      (it) => it.id === listItemJumpRequest.listItemId,
    );
    if (!targetItem) {
      pushToast("Linked list item no longer exists", "neutral");
      return;
    }

    setLocalState((prev) => ({
      ...prev,
      openTabIds: prev.openTabIds.includes(targetItem.id)
        ? prev.openTabIds
        : [...prev.openTabIds, targetItem.id],
      activeTabKey: targetItem.id,
    }));
    setIsWorkspaceTab(false);
  }, [listItemJumpRequest, workspace.listItems, pushToast]);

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

  const activeListIdForVisibility =
    localState.scope.kind === "list" ? localState.scope.listId : null;

  const activeItemVisibility: ListsItemVisibility = useMemo(() => {
    if (activeListIdForVisibility) {
      return normalizeVisibilityRecord(
        prefs.perListVisibility?.[activeListIdForVisibility],
      );
    }
    return normalizeVisibilityRecord(prefs.itemVisibility);
  }, [activeListIdForVisibility, prefs.perListVisibility, prefs.itemVisibility]);

  const toggleItemVisibility = useCallback(
    (key: keyof ListsItemVisibility) => {
      setPrefs((prev) => {
        if (activeListIdForVisibility) {
          const current = normalizeVisibilityRecord(
            prev.perListVisibility?.[activeListIdForVisibility],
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
    [activeListIdForVisibility],
  );

  const resetItemVisibility = useCallback(() => {
    setPrefs((prev) => {
      if (activeListIdForVisibility) {
        return {
          ...prev,
          perListVisibility: {
            ...(prev.perListVisibility || {}),
            [activeListIdForVisibility]: { ...ALL_SHOWN_ITEM_VISIBILITY },
          },
        };
      }
      return {
        ...prev,
        itemVisibility: { ...ALL_SHOWN_ITEM_VISIBILITY },
      };
    });
  }, [activeListIdForVisibility]);

  // Persist local workspace state on device only
  useEffect(() => {
    if (tabSessionRef.current) {
      tabSessionRef.current.onSyncViewState({
        lists: {
          scope: localState.scope,
          statusFilter: localState.statusFilter,
          tagFilter: localState.tagFilter,
          subTab: localState.subTab,
          selectedItemId: localState.selectedItemId,
          pinnedScopeKeys: localState.pinnedScopeKeys,
          openTabIds: localState.openTabIds,
          activeTabKey: localState.activeTabKey,
          splitItemId: localState.splitItemId,
          collapsedGroups: localState.collapsedGroups,
          search,
          sublistFilter,
          mainScrollTop: mainScrollTopRef.current,
        },
      });
      return;
    }
    try {
      localStorage.setItem(LOCAL_WORKSPACE_KEY, JSON.stringify(localState));
    } catch {
      // Ignore
    }
  }, [localState, search, sublistFilter]);

  useLayoutEffect(() => {
    if (!isTabActive) return;
    const saved = mainScrollTopRef.current;
    if (saved <= 0) return;
    const raf = requestAnimationFrame(() => {
      if (mainScrollRef.current) {
        mainScrollRef.current.scrollTop = saved;
      }
    });
    return () => cancelAnimationFrame(raf);
  }, [isTabActive]);

  // Reconcile list scope & smartAddTargetListId if lists change
  useEffect(() => {
    const activeScope = localState.scope;
    if (
      activeScope.kind === "list" &&
      !activeLists.some((l) => l.id === activeScope.listId)
    ) {
      setLocalState((prev) => ({
        ...prev,
        scope: activeLists[0]
          ? { kind: "list", listId: activeLists[0].id }
          : { kind: "smart", status: "inbox" },
      }));
    }
    if (!activeLists.some((l) => l.id === smartAddTargetListId)) {
      setSmartAddTargetListId(activeLists[0]?.id || "");
    }
  }, [activeLists, localState.scope, smartAddTargetListId]);

  // Reconcile selectedItemId, pinned scopes, and open tabs if items or lists are deleted
  useEffect(() => {
    const existingItems = new Set(workspace.listItems.map((i) => i.id));
    const existingLists = new Set(activeLists.map((l) => l.id));
    setLocalState((prev) => {
      const nextSelected =
        prev.selectedItemId && !existingItems.has(prev.selectedItemId)
          ? null
          : prev.selectedItemId;
      const filteredPinned = prev.pinnedScopeKeys.filter((k) => {
        const lid = parseListTabKey(k);
        if (lid) return existingLists.has(lid);
        return Boolean(parseSmartStatusTabKey(k));
      });
      const filteredTabs = prev.openTabIds.filter((id) => existingItems.has(id));
      let nextActive = prev.activeTabKey;
      if (nextActive) {
        if (isListsScopeTabKey(nextActive)) {
          if (!filteredPinned.includes(nextActive)) {
            nextActive = null;
          }
        } else if (!existingItems.has(nextActive)) {
          const prevIdx = prev.openTabIds.indexOf(nextActive);
          nextActive = filteredTabs[prevIdx] ?? filteredTabs[prevIdx - 1] ?? null;
        }
      }
      const nextSplit =
        prev.splitItemId &&
        existingItems.has(prev.splitItemId) &&
        filteredTabs.includes(prev.splitItemId) &&
        prev.splitItemId !== nextActive
          ? prev.splitItemId
          : null;

      if (
        nextSelected === prev.selectedItemId &&
        filteredPinned.length === prev.pinnedScopeKeys.length &&
        filteredTabs.length === prev.openTabIds.length &&
        nextActive === prev.activeTabKey &&
        nextSplit === prev.splitItemId
      ) {
        return prev;
      }
      return {
        ...prev,
        selectedItemId: nextSelected,
        pinnedScopeKeys: filteredPinned,
        openTabIds: filteredTabs,
        activeTabKey: nextActive,
        splitItemId: nextSplit,
      };
    });
  }, [workspace.listItems, activeLists]);

  // Prune stale selectedIds when items disappear
  useEffect(() => {
    if (selectedIds.size === 0) return;
    const existing = new Set(workspace.listItems.map((i) => i.id));
    let changed = false;
    const next = new Set<string>();
    selectedIds.forEach((id) => {
      if (existing.has(id)) next.add(id);
      else changed = true;
    });
    if (changed) setSelectedIds(next);
  }, [workspace.listItems, selectedIds]);

  const listItemById = useMemo(
    () => new Map(workspace.listItems.map((i) => [i.id, i])),
    [workspace.listItems],
  );

  const openTabItems = useMemo(
    () =>
      localState.openTabIds
        .map((id) => listItemById.get(id))
        .filter((it): it is ListItem => Boolean(it)),
    [localState.openTabIds, listItemById],
  );

  const activeTabItem = useMemo(
    () =>
      localState.activeTabKey && !isListsScopeTabKey(localState.activeTabKey)
        ? listItemById.get(localState.activeTabKey) ?? null
        : null,
    [localState.activeTabKey, listItemById],
  );

  const currentScopeKey = serializeListsScopeKey(localState.scope);
  const currentScopeTitle = useMemo(() => {
    if (localState.scope.kind === "list") {
      return listById.get(localState.scope.listId)?.title?.trim() || "Lists";
    }
    return STATUS_META[localState.scope.status]?.label || "Lists";
  }, [localState.scope, listById]);

  const lastReportedScopeKeyRef = useRef<string | null>(null);
  const suppressNextTabReportRef = useRef(false);
  const hasReportedInitialTabRef = useRef(false);
  useEffect(() => {
    const session = tabSessionRef.current;
    if (!session) return;
    const scopeChanged =
      lastReportedScopeKeyRef.current !== null &&
      lastReportedScopeKeyRef.current !== currentScopeKey;
    const shouldPush =
      hasReportedInitialTabRef.current &&
      !suppressNextTabReportRef.current &&
      scopeChanged;
    hasReportedInitialTabRef.current = true;
    suppressNextTabReportRef.current = false;
    lastReportedScopeKeyRef.current = currentScopeKey;

    session.onReportActiveEntity({
      entityId: activeTabItem?.id ?? null,
      scopeKey: currentScopeKey,
      title: currentScopeTitle,
      icon: { kind: "view", view: "lists" },
      pushHistory: shouldPush,
    });
  }, [currentScopeKey, currentScopeTitle, activeTabItem?.id]);

  const splitTabItem = useMemo(
    () =>
      localState.splitItemId &&
      activeTabItem &&
      localState.splitItemId !== activeTabItem.id
        ? listItemById.get(localState.splitItemId) ?? null
        : null,
    [localState.splitItemId, activeTabItem, listItemById],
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

  // Auto-expand ancestor lists in the sidebar whenever an individual item tab becomes active
  useEffect(() => {
    if (!activeTabItem) return;
    const ancestors = getListAncestors(activeTabItem.listId, listTreeIndex.byId);
    if (ancestors.length <= 1) return;
    setLocalState((prev) => {
      let changed = false;
      const nextExpanded = { ...prev.expandedListIds };
      for (let i = 0; i < ancestors.length - 1; i++) {
        if (!nextExpanded[ancestors[i].id]) {
          nextExpanded[ancestors[i].id] = true;
          changed = true;
        }
      }
      return changed ? { ...prev, expandedListIds: nextExpanded } : prev;
    });
  }, [activeTabItem, listTreeIndex.byId]);

  const scope = localState.scope;
  const isSmartScope = scope.kind === "smart";
  const currentList =
    scope.kind === "list"
      ? activeLists.find((l) => l.id === scope.listId) || null
      : null;
  const linkedContextList = activeTabItem ? activeTabItemList : currentList;
  const scopeKey = getScopeStorageKey(scope);
  const isScopeActiveOnCanvas = !activeTabItem;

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

  const isResourcesScope = !isSmartScope && currentList?.listType === "resources";

  const activeLayout: LayoutConfig = useMemo(() => {
    const saved = localState.perListLayout[scopeKey];
    const defaultGroup: ListsGroupBy = isSmartScope
      ? "none"
      : hasSublists
        ? "sublist"
        : isResourcesScope
          ? "none"
          : prefs.groupBy;
    if (!saved) {
      return {
        viewMode: normalizeListsViewMode(prefs.viewMode),
        cardStyle: normalizeListsCardStyle(prefs.cardStyle),
        groupBy: defaultGroup,
        thenBy: isSmartScope || isResourcesScope ? "none" : prefs.thenBy,
        sortBy: prefs.sortBy,
      };
    }
    return {
      viewMode: normalizeListsViewMode(saved.viewMode),
      cardStyle: normalizeListsCardStyle(saved.cardStyle ?? prefs.cardStyle),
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
    prefs,
  ]);

  const activeCardStyle = normalizeListsCardStyle(
    activeLayout.cardStyle ?? prefs.cardStyle,
  );

  const rawEffectiveGroupBy: ListsGroupBy =
    activeLayout.groupBy === "sublist" && !effectiveHasSublists
      ? isResourcesScope
        ? "none"
        : "status"
      : activeLayout.groupBy;
  const effectiveGroupBy: ListsGroupBy =
    isResourcesScope && rawEffectiveGroupBy === "status"
      ? effectiveHasSublists
        ? "sublist"
        : "none"
      : rawEffectiveGroupBy;
  const rawEffectiveThenBy: ListsGroupBy =
    activeLayout.thenBy === "sublist" && !effectiveHasSublists
      ? "none"
      : activeLayout.thenBy !== "none" &&
          activeLayout.thenBy !== effectiveGroupBy
        ? activeLayout.thenBy
        : "none";
  const effectiveThenBy: ListsGroupBy =
    isResourcesScope && rawEffectiveThenBy === "status"
      ? "none"
      : rawEffectiveThenBy;

  const effectiveBoardBy: "status" | "sublist" =
    currentList && effectiveHasSublists
      ? isResourcesScope
        ? "sublist"
        : localState.boardByByScope[scopeKey] || "sublist"
      : "status";

  const updateActiveLayout = useCallback(
    (patch: Partial<LayoutConfig>) => {
      if (patch.cardStyle) {
        const nextStyle = normalizeListsCardStyle(patch.cardStyle);
        setPrefs((prev) =>
          prev.cardStyle === nextStyle ? prev : { ...prev, cardStyle: nextStyle },
        );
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

  // Drag & drop state
  const activeDragItemIdRef = useRef<string | null>(null);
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

  const clearAllDragStates = useCallback(() => {
    activeDragItemIdRef.current = null;
    setDraggingItemId(null);
    setItemDropTarget(null);
    setStatusGroupDropTarget(null);
    setSublistGroupDropTarget(null);
  }, []);

  useEffect(() => {
    window.addEventListener("dragend", clearAllDragStates);
    window.addEventListener("drop", clearAllDragStates);
    return () => {
      window.removeEventListener("dragend", clearAllDragStates);
      window.removeEventListener("drop", clearAllDragStates);
    };
  }, [clearAllDragStates]);

  const inspectorEnabled = prefs.inspectorEnabled ?? true;

  // Dedicated right pane mode: Item Inspector on home canvas; Linked Notes & Events when viewing an open item tab
  const effectiveRightPaneMode: RightPaneMode = activeTabItem
    ? "linked"
    : "inspector";

  const splitVisible =
    effectiveRightPaneMode === "linked"
      ? isDesktop && prefs.splitOpen
      : isDesktop && inspectorEnabled && prefs.splitOpen;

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
      if (
        item.status === "inbox" &&
        listById.get(item.listId)?.listType === "resources"
      ) {
        return;
      }
      counts[item.status] = (counts[item.status] || 0) + 1;
    });
    return counts;
  }, [workspace.listItems, listById]);

  const scopedListIdSet = useMemo(() => {
    if (scope.kind !== "list") return null;
    return new Set(getDescendantListIds(scope.listId, listTreeIndex.childrenMap));
  }, [scope, listTreeIndex.childrenMap]);

  const scopeItemsAll = useMemo(() => {
    if (scope.kind === "smart") {
      return workspace.listItems.filter((i) => {
        if (
          scope.status === "inbox" &&
          listById.get(i.listId)?.listType === "resources"
        ) {
          return false;
        }
        return i.status === scope.status;
      });
    }
    if (!scopedListIdSet) return [];
    return workspace.listItems.filter((i) => scopedListIdSet.has(i.listId));
  }, [workspace.listItems, scope, scopedListIdSet, listById]);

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

  const { sublistFilterCounts, directSublistCount } = useMemo(() => {
    const counts = new Map<string, number>();
    let direct = 0;
    if (!isSmartScope && effectiveBaseList && effectiveHasSublists) {
      for (const item of scopeItemsAll) {
        const branch = getDirectChildBranchId(
          item.listId,
          effectiveBaseList.id,
          listTreeIndex.byId,
        );
        if (branch === "__direct__") {
          direct++;
        } else if (branch) {
          counts.set(branch, (counts.get(branch) || 0) + 1);
        }
      }
    }
    return { sublistFilterCounts: counts, directSublistCount: direct };
  }, [
    isSmartScope,
    effectiveBaseList,
    effectiveHasSublists,
    scopeItemsAll,
    listTreeIndex.byId,
  ]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return scopeItemsAll
      .filter((item) => {
        if (
          !isSmartScope &&
          effectiveBaseList &&
          effectiveHasSublists &&
          sublistFilter !== "all"
        ) {
          const branch = getDirectChildBranchId(
            item.listId,
            effectiveBaseList.id,
            listTreeIndex.byId,
          );
          if (sublistFilter === "direct") {
            if (branch !== "__direct__") return false;
          } else if (branch !== sublistFilter) {
            return false;
          }
        }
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
          (item.subtitle || "").toLowerCase().includes(q) ||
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
  }, [
    scopeItemsAll,
    isSmartScope,
    isResourcesScope,
    effectiveBaseList,
    effectiveHasSublists,
    sublistFilter,
    listTreeIndex.byId,
    localState.statusFilter,
    localState.tagFilter,
    search,
    listItemBodiesMap,
    listById,
    activeLayout.sortBy,
    customListItemCompare,
  ]);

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
      if (by === "sublist" && effectiveBaseList) {
        const directBucket: ListItem[] = [];
        const childBuckets = new Map<string, ListItem[]>();

        for (const item of items) {
          const branch = getDirectChildBranchId(
            item.listId,
            effectiveBaseList.id,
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
            key: `sublist:__direct__:${effectiveBaseList.id}`,
            label: `Direct · ${effectiveBaseList.title}`,
            listId: effectiveBaseList.id,
            color: effectiveBaseList.color || "#4f46e5",
            icon: effectiveBaseList.icon,
            isDirect: true,
            items: directBucket,
          });
        }

        for (const sub of effectiveBaseDirectSublists) {
          const arr = childBuckets.get(sub.id) || [];
          if (arr.length > 0) {
            groups.push({
              key: `sublist:${sub.id}`,
              label: sub.title,
              listId: sub.id,
              color: sub.color || effectiveBaseList.color || "#4f46e5",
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
    [effectiveBaseList, effectiveBaseDirectSublists, listTreeIndex.byId],
  );

  const groupedTree = useMemo(() => {
    const primary = groupItems(filteredItems, effectiveGroupBy);
    return primary.map((g) => ({
      ...g,
      subGroups: groupItems(g.items, effectiveThenBy),
      hasSubGroups: effectiveThenBy !== "none",
    }));
  }, [filteredItems, effectiveGroupBy, effectiveThenBy, groupItems]);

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
      const created = addListItem(targetListId, rawText, status);
      if (!created) return null;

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
          if (!created.subtitle?.trim() && meta.channel) {
            patch.subtitle = meta.channel;
          }
          if (Object.keys(patch).length > 0) {
            updateListItem(created.id, patch);
          }
        });
      }
      return created;
    },
    [addListItem, updateListItem],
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

  const isSingleColumnForElement = useCallback(
    (el: HTMLElement | null) => {
      if (activeLayout.viewMode === "board") return true;
      if (activeLayout.viewMode !== "grid") return true;
      const parent = el?.parentElement;
      if (parent) {
        const cols = getComputedStyle(parent)
          .gridTemplateColumns.split(" ")
          .filter(Boolean).length;
        if (cols > 0) return cols === 1;
      }
      return typeof window !== "undefined" ? window.innerWidth < 640 : false;
    },
    [activeLayout.viewMode],
  );

  const handleMoveItemToList = useCallback(
    (itemId: string, targetListId: string) => {
      const item = workspace.listItems.find((i) => i.id === itemId);
      if (!item || item.listId === targetListId) return;
      const targetList = activeLists.find((l) => l.id === targetListId);
      if (!targetList) return;
      updateListItem(itemId, { listId: targetListId });
      pushToast(`Moved to "${targetList.title}"`, "success");
    },
    [workspace.listItems, activeLists, updateListItem, pushToast],
  );

  const handleChangeItemStatus = useCallback(
    (itemId: string, targetStatus: ListItemStatus) => {
      const item = workspace.listItems.find((i) => i.id === itemId);
      if (!item || item.status === targetStatus) return;
      updateListItem(itemId, { status: targetStatus });
      pushToast(`Moved to ${STATUS_META[targetStatus].label}`, "success");
    },
    [workspace.listItems, updateListItem, pushToast],
  );

  const handleDropItemOnItem = useCallback(
    (draggedId: string, targetItemId: string, position: "before" | "after") => {
      if (!draggedId || !targetItemId || draggedId === targetItemId) return;
      const draggedItem = scopeItemsAll.find((i) => i.id === draggedId);
      const targetItem = scopeItemsAll.find((i) => i.id === targetItemId);
      if (!draggedItem || !targetItem) return;

      // Cross-list drop on Kanban Smart Tab or Sublists Board/Grouping
      const isSublistCrossMove =
        !isSmartScope &&
        ((activeLayout.viewMode === "board" && effectiveBoardBy === "sublist") ||
          (activeLayout.viewMode !== "board" && effectiveGroupBy === "sublist")) &&
        draggedItem.listId !== targetItem.listId;
      if (
        (isSmartScope && draggedItem.listId !== targetItem.listId) ||
        isSublistCrossMove
      ) {
        handleMoveItemToList(draggedId, targetItem.listId);
        return;
      }

      const shouldChangeStatus =
        !isSmartScope &&
        ((activeLayout.viewMode === "board" && effectiveBoardBy === "status") ||
          (activeLayout.viewMode !== "board" && effectiveGroupBy === "status")) &&
        draggedItem.status !== targetItem.status;

      if (!isCustomSort) {
        if (shouldChangeStatus) {
          handleChangeItemStatus(draggedId, targetItem.status);
        }
        return;
      }

      const visibleIds = renderedItemOrder.map((i) => i.id);
      if (
        !visibleIds.includes(draggedId) ||
        !visibleIds.includes(targetItemId)
      ) {
        if (shouldChangeStatus) {
          handleChangeItemStatus(draggedId, targetItem.status);
        }
        return;
      }

      const remainingVisible = visibleIds.filter((id) => id !== draggedId);
      const targetIndex = remainingVisible.indexOf(targetItemId);
      if (targetIndex === -1) return;

      const insertIndex = position === "before" ? targetIndex : targetIndex + 1;
      const nextVisibleIds = [
        ...remainingVisible.slice(0, insertIndex),
        draggedId,
        ...remainingVisible.slice(insertIndex),
      ];

      const orderChanged = !nextVisibleIds.every(
        (id, idx) => id === visibleIds[idx],
      );
      if (!orderChanged && !shouldChangeStatus) return;

      const visibleSet = new Set(visibleIds);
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

      reorderListItems(
        sortOrderById,
        shouldChangeStatus
          ? { id: draggedId, status: targetItem.status }
          : undefined,
      );
      if (shouldChangeStatus) {
        pushToast(`Moved to ${STATUS_META[targetItem.status].label}`, "success");
      }
    },
    [
      scopeItemsAll,
      isSmartScope,
      handleMoveItemToList,
      effectiveGroupBy,
      effectiveBoardBy,
      activeLayout.viewMode,
      isCustomSort,
      renderedItemOrder,
      customListItemCompare,
      reorderListItems,
      handleChangeItemStatus,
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

  // Navigation History + Tab & Pinning Handlers
  const pushNavHistory = useCallback(
    (nextScope: ListsScope, nextTabKey: string | null) => {
      if (isRestoringHistoryRef.current) return;
      setNavHistory((prev) => {
        const cur = prev[navHistoryIndex];
        if (
          cur &&
          cur.tabKey === nextTabKey &&
          cur.scope.kind === nextScope.kind &&
          (cur.scope.kind === "smart" && nextScope.kind === "smart"
            ? cur.scope.status === nextScope.status
            : cur.scope.kind === "list" && nextScope.kind === "list"
              ? cur.scope.listId === nextScope.listId
              : false)
        ) {
          return prev;
        }
        const trimmed = prev.slice(0, navHistoryIndex + 1);
        const updated = [
          ...trimmed,
          { scope: nextScope, tabKey: nextTabKey },
        ].slice(-30);
        setNavHistoryIndex(updated.length - 1);
        return updated;
      });
    },
    [navHistoryIndex],
  );

  const canGoBack = navHistoryIndex > 0;
  const canGoForward = navHistoryIndex < navHistory.length - 1;

  const applyNavEntry = useCallback(
    (entry: { scope: ListsScope; tabKey: string | null }) => {
      isRestoringHistoryRef.current = true;
      setLocalState((prev) => {
        const nextOpenTabs =
          entry.tabKey &&
          !isListsScopeTabKey(entry.tabKey) &&
          listItemById.has(entry.tabKey) &&
          !prev.openTabIds.includes(entry.tabKey)
            ? [...prev.openTabIds, entry.tabKey]
            : prev.openTabIds;
        return {
          ...prev,
          scope: entry.scope,
          activeTabKey: entry.tabKey,
          openTabIds: nextOpenTabs,
        };
      });
      setIsWorkspaceTab(false);
      window.setTimeout(() => {
        isRestoringHistoryRef.current = false;
      }, 0);
    },
    [listItemById],
  );

  const handleGoBack = useCallback(() => {
    if (!canGoBack) return;
    const nextIdx = navHistoryIndex - 1;
    setNavHistoryIndex(nextIdx);
    applyNavEntry(navHistory[nextIdx]);
  }, [canGoBack, navHistoryIndex, navHistory, applyNavEntry]);

  const handleGoForward = useCallback(() => {
    if (!canGoForward) return;
    const nextIdx = navHistoryIndex + 1;
    setNavHistoryIndex(nextIdx);
    applyNavEntry(navHistory[nextIdx]);
  }, [canGoForward, navHistoryIndex, navHistory, applyNavEntry]);

  useBackHandler(isTabActive && headerMenuOpen, BACK_PRIORITY.POPOVER, () => {
    setHeaderMenuOpen(false);
  });
  useBackHandler(isTabActive && headerIconPickerOpen, BACK_PRIORITY.POPOVER, () => {
    setHeaderIconPickerOpen(false);
  });
  useBackHandler(isTabActive && statusDropdownOpen, BACK_PRIORITY.POPOVER, () => {
    setStatusDropdownOpen(false);
  });
  useBackHandler(isTabActive && tagDropdownOpen, BACK_PRIORITY.POPOVER, () => {
    setTagDropdownOpen(false);
  });
  useBackHandler(isTabActive && displayMenuOpen, BACK_PRIORITY.POPOVER, () => {
    setDisplayMenuOpen(false);
  });
  useBackHandler(
    isTabActive && Boolean(openTableColMenu || openTablePropsMenuKey),
    BACK_PRIORITY.POPOVER,
    () => {
      setOpenTableColMenu(null);
      setOpenTablePropsMenuKey(null);
    },
  );
  useBackHandler(isTabActive && Boolean(statusPickerItemId), BACK_PRIORITY.POPOVER, () => {
    setStatusPickerItemId(null);
  });
  useBackHandler(isTabActive && bulkTagOpen, BACK_PRIORITY.POPOVER, () => {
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

  useBackHandler(isTabActive && Boolean(deleteTargetList), BACK_PRIORITY.CONFIRM, () => {
    setDeleteTargetList(null);
  });
  useBackHandler(isTabActive && Boolean(pendingBulkDeleteIds), BACK_PRIORITY.CONFIRM, () => {
    setPendingBulkDeleteIds(null);
  });

  useBackHandler(isTabActive && Boolean(listModal), BACK_PRIORITY.MODAL, () => {
    setListModal(null);
  });
  useBackHandler(isTabActive && Boolean(attachModalKind), BACK_PRIORITY.MODAL, () => {
    setAttachModalKind(null);
  });
  useBackHandler(isTabActive && quickSwitcherOpen, BACK_PRIORITY.MODAL, () => {
    setQuickSwitcherOpen(false);
  });
  useBackHandler(isTabActive && targetListPickerOpen, BACK_PRIORITY.MODAL, () => {
    setTargetListPickerOpen(false);
  });

  useBackHandler(isTabActive && mobileFilterOpen, BACK_PRIORITY.SHEET, () => {
    setMobileFilterOpen(false);
  });

  useBackHandler(isTabActive && selectionMode, BACK_PRIORITY.SUBSCREEN, () => {
    setSelectionMode(false);
    setSelectedIds(new Set());
  });
  useBackHandler(isTabActive && isWorkspaceTab, BACK_PRIORITY.SUBSCREEN, () => {
    setIsWorkspaceTab(false);
  });
  useBackHandler(
    isTabActive && Boolean(localState.activeTabKey),
    BACK_PRIORITY.SUBSCREEN,
    () => {
      setLocalState((prev) => ({ ...prev, activeTabKey: null }));
    },
  );
  useBackHandler(
    isTabActive && !localState.activeTabKey && canGoBack,
    BACK_PRIORITY.SUBSCREEN,
    () => {
      handleGoBack();
    },
  );

  const handlePinScopeTab = useCallback(
    (tabKey: string) => {
      const listId = parseListTabKey(tabKey);
      const smartSt = parseSmartStatusTabKey(tabKey);
      if (!listId && !smartSt) return;
      const targetScope: ListsScope = listId
        ? { kind: "list", listId }
        : { kind: "smart", status: smartSt! };

      setLocalState((prev) => ({
        ...prev,
        pinnedScopeKeys: prev.pinnedScopeKeys.includes(tabKey)
          ? prev.pinnedScopeKeys
          : [...prev.pinnedScopeKeys, tabKey],
        scope: targetScope,
        activeTabKey: tabKey,
      }));
      setIsWorkspaceTab(false);
      pushNavHistory(targetScope, tabKey);
    },
    [pushNavHistory],
  );

  const handleOpenItemTab = useCallback(
    (
      itemId: string,
      options?: { newTab?: boolean; activate?: boolean; fromExternalJump?: boolean },
    ) => {
      const targetItem = listItemById.get(itemId);
      if (!targetItem) return;

      const session = tabSessionRef.current;
      const wantsNewTab = options?.activate === false || Boolean(options?.newTab);
      if (
        session &&
        !options?.fromExternalJump &&
        (wantsNewTab || session.isPinned)
      ) {
        const targetScope: ListsScope = targetItem.listId
          ? { kind: "list", listId: targetItem.listId }
          : { kind: "smart", status: targetItem.status || "inbox" };
        const targetTitle =
          targetScope.kind === "list"
            ? listById.get(targetScope.listId)?.title?.trim() || "Lists"
            : STATUS_META[targetScope.status]?.label || "Lists";
        const intercepted = session.onInterceptOpenLink({
          view: "lists",
          entityId: itemId,
          scopeKey: serializeListsScopeKey(targetScope),
          title: targetTitle,
          icon: { kind: "view", view: "lists" },
          newTab: wantsNewTab,
          activate: options?.activate,
        });
        if (intercepted) return;
      }

      const activate = options?.activate ?? true;
      setLocalState((prev) => ({
        ...prev,
        openTabIds: prev.openTabIds.includes(itemId)
          ? prev.openTabIds
          : [...prev.openTabIds, itemId],
        activeTabKey: activate ? itemId : prev.activeTabKey,
        splitItemId:
          activate && prev.splitItemId === itemId ? null : prev.splitItemId,
      }));
      if (activate) {
        setIsWorkspaceTab(false);
        pushNavHistory(localState.scope, itemId);
      }
    },
    [listItemById, listById, localState.scope, pushNavHistory],
  );

  const lastConsumedSessionJumpNonceRef = useRef<number | null>(null);
  useEffect(() => {
    const req = tabSession?.externalJumpRequest;
    if (!req || req.view !== "lists") return;
    if (lastConsumedSessionJumpNonceRef.current === req.nonce) return;
    lastConsumedSessionJumpNonceRef.current = req.nonce;

    suppressNextTabReportRef.current = true;
    if (req.returnToRoot) {
      setLocalState((prev) => ({
        ...prev,
        activeTabKey: null,
        selectedItemId: null,
        splitItemId: null,
      }));
      setIsWorkspaceTab(false);
      return;
    }

    const parsedScope = parseListsScopeKey(req.scopeKey);
    if (parsedScope) {
      setLocalState((prev) => ({
        ...prev,
        scope: parsedScope,
        activeTabKey: req.entityId ? prev.activeTabKey : null,
        selectedItemId: null,
        splitItemId: null,
      }));
      setIsWorkspaceTab(false);
    }

    if (req.entityId && listItemById.has(req.entityId)) {
      handleOpenItemTab(req.entityId, {
        activate: true,
        fromExternalJump: true,
      });
    } else {
      setLocalState((prev) => ({
        ...prev,
        activeTabKey: null,
        selectedItemId: null,
      }));
    }
  }, [tabSession?.externalJumpRequest, listItemById, handleOpenItemTab]);

  const handleSelectTabKey = useCallback(
    (tabKey: string) => {
      const listId = parseListTabKey(tabKey);
      const smartSt = parseSmartStatusTabKey(tabKey);
      if (listId || smartSt) {
        const nextScope: ListsScope = listId
          ? { kind: "list", listId }
          : { kind: "smart", status: smartSt! };
        setLocalState((prev) => ({
          ...prev,
          scope: nextScope,
          activeTabKey: tabKey,
          splitItemId: null,
        }));
        setIsWorkspaceTab(false);
        pushNavHistory(nextScope, tabKey);
      } else {
        handleOpenItemTab(tabKey, { activate: true });
      }
    },
    [handleOpenItemTab, pushNavHistory],
  );

  const handleToggleSplitItem = useCallback(
    (itemId: string) => {
      if (!listItemById.has(itemId)) return;
      setLocalState((prev) => {
        if (prev.splitItemId === itemId) {
          return { ...prev, splitItemId: null };
        }
        const nextOpenTabs = prev.openTabIds.includes(itemId)
          ? prev.openTabIds
          : [...prev.openTabIds, itemId];
        if (!prev.activeTabKey || isListsScopeTabKey(prev.activeTabKey)) {
          return {
            ...prev,
            openTabIds: nextOpenTabs,
            activeTabKey: itemId,
            splitItemId: null,
          };
        }
        if (prev.activeTabKey === itemId) {
          const other = nextOpenTabs.find((id) => id !== itemId) ?? null;
          return {
            ...prev,
            openTabIds: nextOpenTabs,
            splitItemId: other,
          };
        }
        return {
          ...prev,
          openTabIds: nextOpenTabs,
          splitItemId: itemId,
        };
      });
      setIsWorkspaceTab(false);
    },
    [listItemById],
  );

  const handlePlayYouTubeItem = useCallback(
    (itemId: string) => {
      if (!listItemById.has(itemId)) return;
      studyPlayNonceRef.current += 1;
      setStudyPlayLaunchRequest({
        itemId,
        nonce: studyPlayNonceRef.current,
      });
      handleOpenItemTab(itemId);
    },
    [listItemById, handleOpenItemTab],
  );

  const handleCloseTabKey = useCallback((tabKey: string) => {
    if (isListsScopeTabKey(tabKey)) {
      setLocalState((prev) => {
        const nextPinned = prev.pinnedScopeKeys.filter((k) => k !== tabKey);
        const nextActive = prev.activeTabKey === tabKey ? null : prev.activeTabKey;
        return {
          ...prev,
          pinnedScopeKeys: nextPinned,
          activeTabKey: nextActive,
        };
      });
      setIsWorkspaceTab(false);
      return;
    }

    setLocalState((prev) => {
      const idx = prev.openTabIds.indexOf(tabKey);
      if (idx === -1) return prev;
      const nextTabs = prev.openTabIds.filter((id) => id !== tabKey);
      let nextActive = prev.activeTabKey;
      if (prev.activeTabKey === tabKey) {
        nextActive = nextTabs[idx] ?? nextTabs[idx - 1] ?? null;
      }
      const nextSplit =
        prev.splitItemId === tabKey || prev.splitItemId === nextActive
          ? null
          : prev.splitItemId;
      return {
        ...prev,
        openTabIds: nextTabs,
        activeTabKey: nextActive,
        splitItemId: nextSplit,
      };
    });
    setIsWorkspaceTab(false);
  }, []);

  const handleCloseOtherItemTabs = useCallback((keepItemId: string) => {
    setLocalState((prev) => ({
      ...prev,
      openTabIds: prev.openTabIds.includes(keepItemId) ? [keepItemId] : [],
      activeTabKey: prev.openTabIds.includes(keepItemId) ? keepItemId : null,
      splitItemId: null,
    }));
    setIsWorkspaceTab(false);
  }, []);

  const handleCloseAllItemTabs = useCallback(() => {
    setLocalState((prev) => ({
      ...prev,
      openTabIds: [],
      activeTabKey:
        prev.activeTabKey && isListsScopeTabKey(prev.activeTabKey)
          ? prev.activeTabKey
          : null,
      splitItemId: null,
    }));
    setIsWorkspaceTab(false);
  }, []);

  const handleReorderItemTabs = useCallback(
    (draggedId: string, targetId: string, position: "before" | "after") => {
      if (!draggedId || !targetId || draggedId === targetId) return;
      setLocalState((prev) => {
        if (
          !prev.openTabIds.includes(draggedId) ||
          !prev.openTabIds.includes(targetId)
        ) {
          return prev;
        }
        const remaining = prev.openTabIds.filter((id) => id !== draggedId);
        const targetIndex = remaining.indexOf(targetId);
        if (targetIndex === -1) return prev;
        const insertIndex =
          position === "before" ? targetIndex : targetIndex + 1;
        return {
          ...prev,
          openTabIds: [
            ...remaining.slice(0, insertIndex),
            draggedId,
            ...remaining.slice(insertIndex),
          ],
        };
      });
    },
    [],
  );

  const handleCreateItemTabInList = useCallback(
    (targetListId: string, rawTitle?: string) => {
      const targetList = listById.get(targetListId);
      const defaultStatus: ListItemStatus =
        targetList?.listType === "resources"
          ? "evergreen"
          : scope.kind === "smart"
            ? scope.status
            : "inbox";
      const created = addListItem(
        targetListId,
        rawTitle?.trim() || "Untitled Item",
        defaultStatus,
      );
      if (!created) return;
      setTargetListPickerOpen(false);
      setLocalState((prev) => ({
        ...prev,
        openTabIds: [...prev.openTabIds, created.id],
        activeTabKey: created.id,
        splitItemId: null,
      }));
      setIsWorkspaceTab(false);
    },
    [addListItem, listById, scope],
  );

  useEffect(() => {
    if (openTabHandlerRef) {
      openTabHandlerRef.current = handleOpenItemTab;
    }
    return () => {
      if (openTabHandlerRef) openTabHandlerRef.current = null;
    };
  }, [openTabHandlerRef, handleOpenItemTab]);

  // Item click handler (Desktop: Inspector when enabled, else full tab; Mobile: open as tab)
  const handleOpenItem = useCallback(
    (item: ListItem) => {
      if (draggingItemId) return;
      if (selectionMode || selectedIds.size > 0) {
        setSelectedIds((prev) => {
          const next = new Set(prev);
          if (next.has(item.id)) next.delete(item.id);
          else next.add(item.id);
          return next;
        });
        return;
      }

      const session = tabSessionRef.current;
      if (session?.isPinned) {
        const targetScope: ListsScope = item.listId
          ? { kind: "list", listId: item.listId }
          : { kind: "smart", status: item.status || "inbox" };
        const targetTitle =
          targetScope.kind === "list"
            ? listById.get(targetScope.listId)?.title?.trim() || "Lists"
            : STATUS_META[targetScope.status]?.label || "Lists";
        const intercepted = session.onInterceptOpenLink({
          view: "lists",
          entityId: item.id,
          scopeKey: serializeListsScopeKey(targetScope),
          title: targetTitle,
          icon: { kind: "view", view: "lists" },
          newTab: false,
          activate: true,
        });
        if (intercepted) return;
      }

      if (isDesktop && inspectorEnabled) {
        setLocalState((prev) => ({
          ...prev,
          selectedItemId: item.id,
          rightPaneMode: "inspector",
        }));
        setPrefs((p) => (p.splitOpen ? p : { ...p, splitOpen: true }));
      } else {
        handleOpenItemTab(item.id);
      }
    },
    [
      draggingItemId,
      selectionMode,
      selectedIds.size,
      isDesktop,
      inspectorEnabled,
      listById,
      handleOpenItemTab,
    ],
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
    if (listModal.mode === "create") {
      const created = addList(
        listModal.title.trim(),
        listModal.icon,
        listModal.color,
        listModal.listType,
        targetParentId,
      );
      setLocalState((prev) => {
        const nextExpanded = { ...prev.expandedListIds };
        let ancCursor = targetParentId;
        const seen = new Set<string>();
        while (ancCursor && !seen.has(ancCursor)) {
          seen.add(ancCursor);
          nextExpanded[ancCursor] = true;
          ancCursor = listTreeIndex.byId.get(ancCursor)?.parentId ?? null;
        }
        return {
          ...prev,
          expandedListIds: nextExpanded,
          scope: { kind: "list", listId: created.id },
          statusFilter: "all",
          tagFilter: "all",
          activeTabKey: null,
        };
      });
      setIsWorkspaceTab(false);
    } else if (listModal.list) {
      updateList(listModal.list.id, {
        title: listModal.title.trim(),
        icon: listModal.icon,
        color: listModal.color,
        listType: listModal.listType,
        parentId: targetParentId,
      });
      if (targetParentId) {
        setLocalState((prev) => {
          const nextExpanded = { ...prev.expandedListIds };
          let ancCursor: string | null | undefined = targetParentId;
          const seen = new Set<string>();
          while (ancCursor && !seen.has(ancCursor)) {
            seen.add(ancCursor);
            nextExpanded[ancCursor] = true;
            ancCursor = listTreeIndex.byId.get(ancCursor)?.parentId ?? null;
          }
          return { ...prev, expandedListIds: nextExpanded };
        });
      }
    }
    setListModal(null);
  };

  const openCreateListModal = () =>
    setListModal({
      mode: "create",
      title: "",
      icon: "ListChecks",
      color: LIST_COLORS[activeLists.length % LIST_COLORS.length],
      listType: "custom",
      parentId: null,
    });

  const openCreateSublistModal = (parentList: ListCollection) =>
    setListModal({
      mode: "create",
      title: "",
      icon: parentList.icon || "FolderKanban",
      color: parentList.color || LIST_COLORS[activeLists.length % LIST_COLORS.length],
      listType: parentList.listType || "custom",
      parentId: parentList.id,
    });

  const handleSelectContextTab = (tab: ListsSubTab) => {
    setLocalState((prev) => ({ ...prev, subTab: tab }));
  };

  // Kanban columns & callbacks
  const kanbanColumns = useMemo<KanbanColumnDef[]>(() => {
    if (scope.kind === "smart") {
      return buildKanbanColumnsForSmartTab(
        filteredItems,
        flattenedLists.map((n) => n.list),
      );
    }
    if (
      effectiveBoardBy === "sublist" &&
      effectiveBaseList &&
      effectiveHasSublists
    ) {
      return buildKanbanColumnsForSublists(
        filteredItems,
        effectiveBaseList,
        effectiveBaseDirectSublists,
        (itemListId, baseId) =>
          getDirectChildBranchId(itemListId, baseId, listTreeIndex.byId),
      );
    }
    if (isResourcesScope) {
      return buildKanbanColumnsForTags(
        filteredItems,
        currentList?.color || "#10b981",
      );
    }
    return buildKanbanColumnsForList(filteredItems, STATUS_META, STATUS_ORDER);
  }, [
    scope.kind,
    filteredItems,
    flattenedLists,
    effectiveBoardBy,
    effectiveBaseList,
    effectiveHasSublists,
    effectiveBaseDirectSublists,
    listTreeIndex.byId,
    isResourcesScope,
    currentList?.color,
  ]);

  const handleDropOnKanbanColumn = useCallback(
    (itemId: string, col: KanbanColumnDef) => {
      if (col.status) {
        handleChangeItemStatus(itemId, col.status);
      } else if (col.listId) {
        handleMoveItemToList(itemId, col.listId);
      } else if (col.tag) {
        const item = workspace.listItems.find((i) => i.id === itemId);
        if (!item) return;
        const existing = item.tags || [];
        if (existing[0] === col.tag) return;
        const nextTags = [col.tag, ...existing.filter((t) => t !== col.tag)];
        updateListItem(itemId, { tags: nextTags });
        pushToast(`Tagged #${col.tag}`, "neutral");
      }
    },
    [
      handleChangeItemStatus,
      handleMoveItemToList,
      workspace.listItems,
      updateListItem,
      pushToast,
    ],
  );

  const handleInlineAddInKanbanColumn = useCallback(
    (col: KanbanColumnDef, rawText: string) => {
      if (scope.kind === "smart") {
        const targetListId =
          col.listId || smartAddTargetListId || activeLists[0]?.id;
        if (!targetListId) return;
        handleQuickAddListItem(targetListId, rawText, scope.status);
      } else {
        const targetListId = col.listId || scope.listId;
        const targetList = listById.get(targetListId);
        const targetStatus: ListItemStatus =
          targetList?.listType === "resources"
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
    const nextEnabled = !inspectorEnabled;
    setPrefs((p) => ({
      ...p,
      inspectorEnabled: nextEnabled,
      splitOpen: nextEnabled ? true : p.splitOpen,
    }));
    pushToast(
      nextEnabled
        ? "Item Inspector enabled across Lists View"
        : "Item Inspector disabled — clicking items opens tabs",
      "neutral",
    );
  }, [inspectorEnabled, pushToast]);

  const renderInspectorHeaderControl = () => {
    if (!inspectorEnabled) {
      return (
        <button
          type="button"
          onClick={handleToggleInspectorEnabled}
          className="hidden lg:inline-flex h-8 px-2.5 rounded-lg border text-xs font-medium items-center gap-1.5 transition-colors hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-muted)",
          }}
          title="Item Inspector is disabled across Lists View (clicking items opens tabs). Click to enable."
          aria-label="Enable Item Inspector across Lists View"
          aria-pressed={false}
        >
          <EyeOff className="w-3.5 h-3.5" />
          <span>Inspector Off</span>
        </button>
      );
    }

    return (
      <div
        className="hidden lg:inline-flex items-center h-8 rounded-lg border overflow-hidden"
        style={{
          backgroundColor: prefs.splitOpen
            ? "var(--accent-soft)"
            : "var(--bg-surface)",
          borderColor: prefs.splitOpen
            ? "var(--accent)"
            : "var(--border-subtle)",
        }}
      >
        <button
          type="button"
          onClick={() => setPrefs((p) => ({ ...p, splitOpen: !p.splitOpen }))}
          className="h-full px-2.5 text-xs font-medium inline-flex items-center gap-1.5 transition-colors hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
          style={{
            color: prefs.splitOpen ? "var(--accent)" : "var(--text-secondary)",
          }}
          title={prefs.splitOpen ? "Hide item inspector" : "Show item inspector"}
          aria-pressed={prefs.splitOpen}
        >
          <PanelRight className="w-3.5 h-3.5" />
          <span>Inspector</span>
        </button>
        <button
          type="button"
          onClick={handleToggleInspectorEnabled}
          className="h-full w-7 border-l inline-flex items-center justify-center transition-colors hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
          style={{
            borderColor: prefs.splitOpen
              ? "var(--accent)"
              : "var(--border-subtle)",
            color: "var(--text-muted)",
          }}
          title="Disable Inspector across Lists View (clicking items opens tabs)"
          aria-label="Disable Item Inspector across Lists View"
        >
          <EyeOff className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  };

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
              className="fixed inset-0 z-20"
              onClick={(e) => {
                e.stopPropagation();
                setStatusPickerItemId(null);
              }}
            />
            <div
              className="absolute left-0 top-7 z-30 w-40 rounded-xl border p-1 space-y-0.5"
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
      e.dataTransfer.setData("application/x-kanso-list-item-id", item.id);
      e.dataTransfer.effectAllowed = "move";
      activeDragItemIdRef.current = item.id;
      setDraggingItemId(item.id);
    },
    onDragEnd: clearAllDragStates,
    onDragOver: (e: React.DragEvent<HTMLDivElement>) => {
      if (!e.dataTransfer.types.includes("application/x-kanso-list-item-id")) {
        return;
      }
      const draggedId = activeDragItemIdRef.current;
      if (!draggedId || draggedId === item.id) return;
      const draggedItem = scopeItemsAll.find((i) => i.id === draggedId);
      const crossStatus =
        !isSmartScope &&
        ((activeLayout.viewMode === "board" && effectiveBoardBy === "status") ||
          (activeLayout.viewMode !== "board" && effectiveGroupBy === "status")) &&
        draggedItem &&
        draggedItem.status !== item.status;
      const crossList =
        draggedItem &&
        draggedItem.listId !== item.listId &&
        ((isSmartScope && activeLayout.viewMode === "board") ||
          (!isSmartScope &&
            ((activeLayout.viewMode === "board" &&
              effectiveBoardBy === "sublist") ||
              (activeLayout.viewMode !== "board" &&
                effectiveGroupBy === "sublist"))));
      if (!isCustomSort && !crossStatus && !crossList) return;

      e.preventDefault();
      e.dataTransfer.dropEffect = "move";
      setStatusGroupDropTarget(null);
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
      if (!e.dataTransfer.types.includes("application/x-kanso-list-item-id")) {
        return;
      }
      const draggedId =
        e.dataTransfer.getData("application/x-kanso-list-item-id") ||
        activeDragItemIdRef.current;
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
      if (!draggedId || draggedId === item.id) return;
      e.preventDefault();
      e.stopPropagation();
      handleDropItemOnItem(draggedId, item.id, position);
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
      isDesktop &&
      inspectorEnabled &&
      prefs.splitOpen &&
      localState.selectedItemId === item.id;
    const isChecked = selectedIds.has(item.id);
    const itemList = listById.get(item.listId);
    const ytCourseInfo = item.url ? parseYouTubeCourseUrl(item.url) : null;
    const resumeLabel = ytCourseInfo
      ? formatCourseResumeLabel(courseProgressMap[item.id], item.status)
      : null;
    const bookLink =
      itemList?.listType === "books" ? bookLinksMap[item.id] ?? null : null;
    const linkedBookRecord = bookLink
      ? workspace.books.find((b) => b.id === bookLink.bookId) || null
      : null;
    const el = itemElRefs.current.get(item.id) ?? null;
    const singleCol = inBoard ? true : isSingleColumnForElement(el);
    const statusMeta = STATUS_META[item.status] || STATUS_META.inbox;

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
        isChecked={isChecked}
        selectionActive={selectionMode || selectedIds.size > 0}
        visibility={activeItemVisibility}
        cardStyle={activeCardStyle}
        snippet={getItemSnippet(item)}
        linkedNotesCount={linkedNotesCountByItemId.get(item.id) || 0}
        resumeLabel={resumeLabel}
        bookLink={bookLink}
        linkedBookTitle={linkedBookRecord?.title || null}
        statusMeta={statusMeta}
        renderStatusButton={() => renderStatusButton(item)}
        dragHandle={makeDragHandle(item)}
        dragBindings={makeCommonDragHandlers(item)}
        onOpenInspector={() => handleOpenItem(item)}
        onOpenTab={(activate = true) =>
          handleOpenItemTab(item.id, { activate })
        }
        onToggleSelection={() => toggleItemSelection(item.id)}
        onOpenContextMenu={(e) =>
          onOpenContextMenu({ kind: "list_item", item }, e)
        }
        onPlayYouTube={() => handlePlayYouTubeItem(item.id)}
        onJumpToBook={onJumpToBookLocation}
      />
    );
  };

  // Stacked Rows / Table Row Renderer
  const renderItemRow = (item: ListItem) => {
    if (activeLayout.viewMode === "grid") {
      return renderCard(item, false);
    }

    const rowIdx = renderedItemOrder.findIndex((i) => i.id === item.id);
    const isKeyboardFocused =
      focusedRowIndex >= 0 && rowIdx === focusedRowIndex;
    const isBeingDragged = draggingItemId === item.id;
    const isDropTarget = itemDropTarget?.itemId === item.id;
    const isSelectedForEdit =
      isDesktop &&
      inspectorEnabled &&
      prefs.splitOpen &&
      localState.selectedItemId === item.id;
    const isChecked = selectedIds.has(item.id);
    const itemList = listById.get(item.listId);
    const ytCourseInfo = item.url ? parseYouTubeCourseUrl(item.url) : null;
    const resumeLabel = ytCourseInfo
      ? formatCourseResumeLabel(courseProgressMap[item.id], item.status)
      : null;
    const bookLink =
      itemList?.listType === "books" ? bookLinksMap[item.id] ?? null : null;
    const linkedBookRecord = bookLink
      ? workspace.books.find((b) => b.id === bookLink.bookId) || null
      : null;
    const statusMeta = STATUS_META[item.status] || STATUS_META.inbox;

    const RowComp =
      activeLayout.viewMode === "table" ? TableListRow : StackedListRow;

    return (
      <RowComp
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
        isChecked={isChecked}
        selectionActive={selectionMode || selectedIds.size > 0}
        visibility={activeItemVisibility}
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
        onOpenTab={(activate = true) =>
          handleOpenItemTab(item.id, { activate })
        }
        onToggleSelection={() => toggleItemSelection(item.id)}
        onOpenContextMenu={(e) =>
          onOpenContextMenu({ kind: "list_item", item }, e)
        }
        onPlayYouTube={() => handlePlayYouTubeItem(item.id)}
        onJumpToBook={onJumpToBookLocation}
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

  const handleInlineAddInGroup = useCallback(
    (
      group: { key: string; label: string; listId?: string },
      rawText: string,
    ) => {
      const trimmed = rawText.trim();
      if (!trimmed) return;
      const targetListId =
        group.listId ||
        (sublistFilter !== "all" && sublistFilter !== "direct"
          ? sublistFilter
          : currentList?.id) ||
        smartAddTargetListId ||
        activeLists[0]?.id;
      if (!targetListId) return;

      const targetList = listById.get(targetListId);
      let targetStatus: ListItemStatus =
        targetList?.listType === "resources"
          ? "evergreen"
          : scope.kind === "smart"
            ? scope.status
            : localState.statusFilter === "all"
              ? "inbox"
              : localState.statusFilter;

      if (
        targetList?.listType !== "resources" &&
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
      sublistFilter,
      currentList?.id,
      smartAddTargetListId,
      activeLists,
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
          className="rounded-xl border border-dashed py-10 px-4 text-center text-xs space-y-2.5"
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
          className="rounded-xl border border-dashed py-10 px-4 text-center text-xs space-y-2.5"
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

  const activeSmartMeta =
    scope.kind === "smart" ? STATUS_META[scope.status] : null;
  const SmartHeaderIcon = activeSmartMeta?.icon;

  const handleSelectScope = useCallback(
    (nextScope: ListsScope) => {
      setLocalState((prev) => {
        let nextExpanded = prev.expandedListIds;
        if (nextScope.kind === "list") {
          const ancestors = getListAncestors(
            nextScope.listId,
            listTreeIndex.byId,
          );
          if (ancestors.length > 1) {
            nextExpanded = { ...prev.expandedListIds };
            for (let i = 0; i < ancestors.length - 1; i++) {
              nextExpanded[ancestors[i].id] = true;
            }
          }
        }
        return {
          ...prev,
          expandedListIds: nextExpanded,
          scope: nextScope,
          activeTabKey: null,
          splitItemId: null,
          statusFilter: nextScope.kind === "list" ? "all" : prev.statusFilter,
          tagFilter: "all",
          subTab: nextScope.kind === "smart" ? "items" : prev.subTab,
        };
      });
      setSublistFilter("all");
      setAddingGroupKey(null);
      setGroupDraftText("");
      setSelectedIds(new Set());
      setSelectionMode(false);
      setIsWorkspaceTab(false);
      setFocusedRowIndex(-1);
      pushNavHistory(nextScope, null);
    },
    [listTreeIndex.byId, pushNavHistory],
  );

  // Global Ctrl+K Quick Switcher & Stacked-row Keyboard Navigation
  useEffect(() => {
    if (!isTabActive) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setQuickSwitcherOpen((o) => !o);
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
        listModal ||
        deleteTargetList ||
        pendingBulkDeleteIds ||
        attachModalKind ||
        targetListPickerOpen ||
        isWorkspaceTab ||
        activeTabItem ||
        (activeLayout.viewMode !== "stacked" &&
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
        if (item) {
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
    isTabActive,
    quickSwitcherOpen,
    listModal,
    deleteTargetList,
    pendingBulkDeleteIds,
    attachModalKind,
    targetListPickerOpen,
    isWorkspaceTab,
    activeTabItem,
    activeLayout.viewMode,
    renderedItemOrder,
  ]);

  const filteredDropdownTags = useMemo(() => {
    const q = tagDropdownQuery.trim().toLowerCase();
    if (!q) return scopeUniqueTags;
    return scopeUniqueTags.filter((t) => t.toLowerCase().includes(q));
  }, [scopeUniqueTags, tagDropdownQuery]);

  const hasActiveFilters = Boolean(
    search.trim() ||
      (!isSmartScope && !isResourcesScope && localState.statusFilter !== "all") ||
      localState.tagFilter !== "all" ||
      sublistFilter !== "all",
  );

  const handleResetAllFilters = useCallback(() => {
    setSearch("");
    setSublistFilter("all");
    setLocalState((prev) => ({
      ...prev,
      statusFilter: "all",
      tagFilter: "all",
    }));
  }, []);

  const resolvedCaptureTargetListId = useMemo(() => {
    const savedListTarget = listAddTargetByScope[scopeKey];
    if (scope.kind === "smart") {
      return smartAddTargetListId && listById.has(smartAddTargetListId)
        ? smartAddTargetListId
        : activeLists[0]?.id || "";
    }
    if (savedListTarget && listById.has(savedListTarget)) {
      return savedListTarget;
    }
    if (
      sublistFilter !== "all" &&
      sublistFilter !== "direct" &&
      listById.has(sublistFilter)
    ) {
      return sublistFilter;
    }
    return currentList?.id || activeLists[0]?.id || "";
  }, [
    listAddTargetByScope,
    scopeKey,
    scope.kind,
    smartAddTargetListId,
    listById,
    activeLists,
    sublistFilter,
    currentList?.id,
  ]);

  const resolvedCaptureTargetIsResources =
    listById.get(resolvedCaptureTargetListId)?.listType === "resources";

  const resolvedCaptureStatus: ListItemStatus = resolvedCaptureTargetIsResources
    ? "evergreen"
    : captureStatusByScope[scopeKey] ??
      (scope.kind === "smart"
        ? scope.status
        : localState.statusFilter === "all"
          ? "inbox"
          : localState.statusFilter);

  const renderCaptureComposer = (
    previewPosition: "top" | "bottom",
    elevated = false,
  ) => (
    <ListsCaptureBar
      lists={activeLists}
      targetListId={resolvedCaptureTargetListId}
      onTargetListChange={(nextId) => {
        if (scope.kind === "smart") {
          setSmartAddTargetListId(nextId);
        } else {
          setListAddTargetByScope((prev) => ({
            ...prev,
            [scopeKey]: nextId,
          }));
        }
      }}
      status={resolvedCaptureStatus}
      onStatusChange={(nextStatus) =>
        setCaptureStatusByScope((prev) => ({
          ...prev,
          [scopeKey]: nextStatus,
        }))
      }
      availableTags={scopeUniqueTags}
      onSubmitItem={(targetId, raw, chosenStatus) => {
        const created = handleQuickAddListItem(targetId, raw, chosenStatus);
        if (!created) return false;
        if (scope.kind === "list" && !scopedListIdSet?.has(targetId)) {
          const targetTitle = listById.get(targetId)?.title || "target list";
          pushToast(`Added to ${targetTitle}`, "neutral");
        } else if (scope.kind === "smart" && chosenStatus !== scope.status) {
          pushToast(
            `Added to ${STATUS_META[chosenStatus].label}`,
            "neutral",
          );
        }
        return true;
      }}
      previewPosition={previewPosition}
      compact
      elevated={elevated}
    />
  );

  return (
    <div
      className={`h-full flex-1 min-h-0 ${tabSession ? "" : "lg:h-dvh"} flex overflow-hidden overscroll-none`}
      style={{ backgroundColor: "var(--bg-canvas)" }}
    >
      {/* Desktop Resizable/Collapsible Left Sidebar */}
      <ListsLeftSidebar
        lists={activeLists}
        listItemCounts={listItemCountsByCollection}
        directListItemCounts={directListItemCountsByCollection}
        globalStatusCounts={globalStatusCounts}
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
        onToggleSection={(section) =>
          setLocalState((prev) => ({
            ...prev,
            sidebarSectionsCollapsed: {
              ...prev.sidebarSectionsCollapsed,
              [section]: !prev.sidebarSectionsCollapsed[section],
            },
          }))
        }
        onCollapseDesktop={() =>
          setLocalState((prev) => ({
            ...prev,
            sidebarCollapsedDesktop: true,
          }))
        }
        onSidebarWidthChange={(w) =>
          setLocalState((prev) => ({ ...prev, sidebarWidth: w }))
        }
        onSelectScope={handleSelectScope}
        onPinScopeTab={handlePinScopeTab}
        onCreateList={openCreateListModal}
        onCreateSublist={openCreateSublistModal}
        listColors={LIST_COLORS}
        onRenameList={(listId, title) => updateList(listId, { title })}
        onUpdateListAppearance={(listId, patch) => updateList(listId, patch)}
        onEditList={(list) =>
          setListModal({
            mode: "edit",
            list,
            title: list.title,
            icon: list.icon,
            color: list.color || LIST_COLORS[0],
            listType: list.listType || "custom",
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
      <ListsTabStrip
        pinnedScopeKeys={localState.pinnedScopeKeys}
        openItems={openTabItems}
        listsById={listById}
        statusMeta={STATUS_META}
        activeTabKey={localState.activeTabKey}
        splitItemId={splitTabItem?.id ?? null}
        isWorkspaceActive={isWorkspaceTab}
        onSelectWorkspace={() => setIsWorkspaceTab(true)}
        onSelectTab={handleSelectTabKey}
        onCloseTab={handleCloseTabKey}
        onCloseOtherTabs={handleCloseOtherItemTabs}
        onCloseAllTabs={handleCloseAllItemTabs}
        onReorderTabs={handleReorderItemTabs}
        onOpenTargetListPicker={() => setTargetListPickerOpen(true)}
        onToggleSplitItem={handleToggleSplitItem}
      />

      {/* ================= PINNED TWO-TIER TOP CHROME + STICKY COMPOSER ================= */}
      {!isWorkspaceTab && !activeTabItem && (
        <div className="shrink-0 relative z-20">
          {/* Tier 1: Title Bar + Canvas Sub-Tabs + Pin / Inspector / Overflow */}
          <header
            className="flex flex-wrap items-center justify-between gap-2.5 px-4 sm:px-6 pt-3 pb-2.5 border-b"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            {currentList ? (
              <>
                <div className="flex items-center gap-2 min-w-0">
                  {localState.sidebarCollapsedDesktop && (
                    <button
                      type="button"
                      onClick={() =>
                        setLocalState((prev) => ({
                          ...prev,
                          sidebarCollapsedDesktop: false,
                        }))
                      }
                      title="Show lists sidebar"
                      aria-label="Show lists sidebar"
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

                  <div className="hidden sm:flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      disabled={!canGoBack}
                      onClick={handleGoBack}
                      title="Back"
                      aria-label="Go back"
                      className="h-7 w-7 flex items-center justify-center rounded-md transition-colors hover:bg-[var(--bg-surface-subtle)] disabled:opacity-30 cursor-pointer"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={!canGoForward}
                      onClick={handleGoForward}
                      title="Forward"
                      aria-label="Go forward"
                      className="h-7 w-7 flex items-center justify-center rounded-md transition-colors hover:bg-[var(--bg-surface-subtle)] disabled:opacity-30 cursor-pointer"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="relative shrink-0">
                    <button
                      type="button"
                      onClick={() => setHeaderIconPickerOpen((o) => !o)}
                      aria-label="Change list icon and color"
                      title="Change icon & color"
                      className="h-8 w-8 rounded-lg flex items-center justify-center transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
                      style={{
                        backgroundColor: headerIconPickerOpen
                          ? "var(--bg-surface-hover)"
                          : "transparent",
                        color: currentList.color || "#4f46e5",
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
                      accentColor={currentList.color || LIST_COLORS[0]}
                      colorOptions={LIST_COLORS}
                      selectedColor={currentList.color || LIST_COLORS[0]}
                      onColorChange={(nextColor) =>
                        updateList(currentList.id, { color: nextColor })
                      }
                      title="List Icon"
                    />
                  </div>

                  <div className="min-w-0 flex-1">
                    {currentAncestors.length > 1 && (
                      <nav
                        aria-label="List hierarchy breadcrumb"
                        className="flex items-center gap-1 text-[11px] min-w-0 mb-0.5"
                        style={{ color: "var(--text-muted)" }}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            handleSelectScope({ kind: "smart", status: "inbox" })
                          }
                          className="hover:underline cursor-pointer shrink-0"
                        >
                          Lists
                        </button>
                        {currentAncestors.slice(0, -1).map((anc) => (
                          <React.Fragment key={anc.id}>
                            <ChevronRight className="w-3 h-3 shrink-0 opacity-60" />
                            <button
                              type="button"
                              onClick={() =>
                                handleSelectScope({
                                  kind: "list",
                                  listId: anc.id,
                                })
                              }
                              className="hover:underline truncate max-w-[140px] cursor-pointer"
                              style={{ color: "var(--text-secondary)" }}
                              title={`Open ${anc.title}`}
                            >
                              {anc.title}
                            </button>
                          </React.Fragment>
                        ))}
                      </nav>
                    )}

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
                    </div>
                  </div>
                </div>

                {/* Right: Canvas Sub-tabs (Items | Notes | Events) + Pin + Inspector + Overflow */}
                <div className="flex items-center gap-2 shrink-0 flex-wrap justify-end">
                  <div
                    role="tablist"
                    aria-label="List canvas sections"
                    className="inline-flex items-center p-0.5 rounded-lg border"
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
                      className="h-7 px-2.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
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
                      <span className="font-mono tabular-nums text-[11px] opacity-75">
                        {scopeItemsAll.length}
                      </span>
                    </button>

                    <button
                      type="button"
                      role="tab"
                      aria-selected={localState.subTab === "notes"}
                      onClick={() => handleSelectContextTab("notes")}
                      className="h-7 px-2.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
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
                      <FileText className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Notes</span>
                      <span className="font-mono tabular-nums text-[11px] opacity-75">
                        {linkedNotes.length}
                      </span>
                    </button>

                    <button
                      type="button"
                      role="tab"
                      aria-selected={localState.subTab === "events"}
                      onClick={() => handleSelectContextTab("events")}
                      className="h-7 px-2.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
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
                      <Calendar className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Events</span>
                      <span className="font-mono tabular-nums text-[11px] opacity-75">
                        {linkedEvents.length}
                      </span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      handlePinScopeTab(makeListTabKey(currentList.id))
                    }
                    title="Pin list as tab"
                    aria-label="Pin list as tab"
                    className="h-8 w-8 rounded-lg border inline-flex items-center justify-center transition-colors hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                    style={{
                      backgroundColor: localState.pinnedScopeKeys.includes(
                        makeListTabKey(currentList.id),
                      )
                        ? "var(--accent-soft)"
                        : "var(--bg-surface)",
                      borderColor: localState.pinnedScopeKeys.includes(
                        makeListTabKey(currentList.id),
                      )
                        ? "var(--accent)"
                        : "var(--border-subtle)",
                      color: localState.pinnedScopeKeys.includes(
                        makeListTabKey(currentList.id),
                      )
                        ? "var(--accent)"
                        : "var(--text-secondary)",
                    }}
                  >
                    <Pin className="w-3.5 h-3.5" />
                  </button>

                  {renderInspectorHeaderControl()}

                  {/* Overflow Menu: New Sub-list, Edit List, Delete List */}
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setHeaderMenuOpen((o) => !o)}
                      aria-expanded={headerMenuOpen}
                      aria-haspopup="menu"
                      title="List actions"
                      aria-label="List actions"
                      className="h-8 w-8 rounded-lg border inline-flex items-center justify-center transition-colors hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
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

                    {headerMenuOpen && (
                      <>
                        <div
                          className="fixed inset-0 z-30"
                          onClick={() => setHeaderMenuOpen(false)}
                        />
                        <div
                          role="menu"
                          className="absolute right-0 top-9 z-40 w-44 rounded-xl border p-1 space-y-0.5"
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
                              setHeaderMenuOpen(false);
                              openCreateSublistModal(currentList);
                            }}
                            className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-left hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                            style={{ color: "var(--text-primary)" }}
                          >
                            <FolderPlus className="w-3.5 h-3.5 opacity-75" />
                            <span>New Sub-list</span>
                          </button>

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
                                color: currentList.color || LIST_COLORS[0],
                                listType: currentList.listType || "custom",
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
                        </div>
                      </>
                    )}
                  </div>
                </div>
              </>
            ) : activeSmartMeta && SmartHeaderIcon ? (
              <>
                <div className="flex items-center gap-2 min-w-0">
                  {localState.sidebarCollapsedDesktop && (
                    <button
                      type="button"
                      onClick={() =>
                        setLocalState((prev) => ({
                          ...prev,
                          sidebarCollapsedDesktop: false,
                        }))
                      }
                      title="Show lists sidebar"
                      aria-label="Show lists sidebar"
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

                  <div className="hidden sm:flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      disabled={!canGoBack}
                      onClick={handleGoBack}
                      title="Back"
                      aria-label="Go back"
                      className="h-7 w-7 flex items-center justify-center rounded-md transition-colors hover:bg-[var(--bg-surface-subtle)] disabled:opacity-30 cursor-pointer"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={!canGoForward}
                      onClick={handleGoForward}
                      title="Forward"
                      aria-label="Go forward"
                      className="h-7 w-7 flex items-center justify-center rounded-md transition-colors hover:bg-[var(--bg-surface-subtle)] disabled:opacity-30 cursor-pointer"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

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
                      All {activeSmartMeta.label}
                    </h1>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {scope.kind === "smart" && (
                    <button
                      type="button"
                      onClick={() =>
                        handlePinScopeTab(makeSmartStatusTabKey(scope.status))
                      }
                      title="Pin smart view as tab"
                      aria-label="Pin smart view as tab"
                      className="h-8 w-8 rounded-lg border inline-flex items-center justify-center transition-colors hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                      style={{
                        backgroundColor: localState.pinnedScopeKeys.includes(
                          makeSmartStatusTabKey(scope.status),
                        )
                          ? "var(--accent-soft)"
                          : "var(--bg-surface)",
                        borderColor: localState.pinnedScopeKeys.includes(
                          makeSmartStatusTabKey(scope.status),
                        )
                          ? "var(--accent)"
                          : "var(--border-subtle)",
                        color: localState.pinnedScopeKeys.includes(
                          makeSmartStatusTabKey(scope.status),
                        )
                          ? "var(--accent)"
                          : "var(--text-secondary)",
                      }}
                    >
                      <Pin className="w-3.5 h-3.5" />
                    </button>
                  )}
                  {renderInspectorHeaderControl()}
                </div>
              </>
            ) : (
              <div className="flex items-center justify-between w-full gap-2">
                <div className="flex items-center gap-2">
                  {localState.sidebarCollapsedDesktop && (
                    <button
                      type="button"
                      onClick={() =>
                        setLocalState((prev) => ({
                          ...prev,
                          sidebarCollapsedDesktop: false,
                        }))
                      }
                      title="Show lists sidebar"
                      aria-label="Show lists sidebar"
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
                  <h1 className="font-display text-lg sm:text-[20px] font-semibold tracking-tight leading-tight">
                    Lists
                  </h1>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setQuickSwitcherOpen(true)}
                    title="Quick Switcher (Ctrl+K)"
                    aria-label="Quick Switcher"
                    className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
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
            )}
          </header>

          {/* Tier 2: Unified Search + Status Dropdown + Searchable Tags Dropdown + Inline View Mode + Display Popover */}
          {(currentList || isSmartScope) && localState.subTab === "items" && (
            <div
              className="px-4 sm:px-6 py-2 border-b bg-[var(--bg-canvas)]"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <div className="flex flex-wrap items-center gap-2">
                {/* Unified Search & Quick Switcher Command Bar */}
                <div
                  className="flex items-center gap-1.5 h-9 lg:h-8 px-2.5 rounded-xl lg:rounded-lg border flex-1 min-w-[175px]"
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
                    placeholder="Filter items or jump…"
                    className="flex-1 min-w-0 bg-transparent text-xs outline-none"
                    style={{ color: "var(--text-primary)" }}
                  />
                  {search && (
                    <button
                      type="button"
                      onClick={() => setSearch("")}
                      aria-label="Clear search"
                      className="opacity-70 hover:opacity-100 cursor-pointer shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setQuickSwitcherOpen(true)}
                    title="Open Quick Switcher (Ctrl+K)"
                    className="h-5 px-1.5 rounded border text-[10px] font-mono inline-flex items-center gap-1 transition-colors hover:bg-[var(--bg-surface-subtle)] cursor-pointer shrink-0"
                    style={{
                      backgroundColor: "var(--bg-surface-subtle)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-muted)",
                    }}
                  >
                    <span>Ctrl+K</span>
                  </button>
                </div>

                {/* Single Status Dropdown Filter (Concrete Lists excluding Resources) */}
                {currentList && !isResourcesScope && (
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => {
                        setStatusDropdownOpen((o) => !o);
                        setTagDropdownOpen(false);
                        setDisplayMenuOpen(false);
                      }}
                      aria-expanded={statusDropdownOpen}
                      aria-haspopup="listbox"
                      className="h-9 lg:h-8 px-2.5 rounded-xl lg:rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                      style={{
                        backgroundColor:
                          localState.statusFilter !== "all"
                            ? "var(--accent-soft)"
                            : "var(--bg-surface)",
                        borderColor:
                          localState.statusFilter !== "all"
                            ? "var(--accent)"
                            : "var(--border-subtle)",
                        color:
                          localState.statusFilter !== "all"
                            ? "var(--accent)"
                            : "var(--text-secondary)",
                      }}
                    >
                      <span>
                        {localState.statusFilter === "all"
                          ? "Status: All"
                          : STATUS_META[localState.statusFilter].chipLabel}
                      </span>
                      <ChevronDown className="w-3 h-3 opacity-65" />
                    </button>

                    {statusDropdownOpen && (
                      <>
                        <div
                          className="fixed inset-0 z-30"
                          onClick={() => setStatusDropdownOpen(false)}
                        />
                        <div
                          role="listbox"
                          aria-label="Filter by status"
                          className="absolute left-0 top-9 z-40 w-48 rounded-xl border p-1 space-y-0.5"
                          style={{
                            backgroundColor: "var(--bg-elevated)",
                            borderColor: "var(--border-strong)",
                            boxShadow: "var(--shadow-popover)",
                          }}
                        >
                          <button
                            type="button"
                            role="option"
                            aria-selected={localState.statusFilter === "all"}
                            onClick={() => {
                              setLocalState((prev) => ({
                                ...prev,
                                statusFilter: "all",
                              }));
                              setStatusDropdownOpen(false);
                            }}
                            className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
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
                            <span>All statuses</span>
                            <span className="tabular-nums text-[11px] opacity-70">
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
                                role="option"
                                aria-selected={active}
                                onClick={() => {
                                  setLocalState((prev) => ({
                                    ...prev,
                                    statusFilter: st,
                                  }));
                                  setStatusDropdownOpen(false);
                                }}
                                className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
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
                                <span className="tabular-nums text-[11px] opacity-70">
                                  {scopeStatusCounts[st]}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </>
                    )}
                  </div>
                )}

                {/* Filterable Tag Dropdown Menu */}
                {scopeUniqueTags.length > 0 && (
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => {
                        setTagDropdownOpen((o) => !o);
                        setTagDropdownQuery("");
                        setStatusDropdownOpen(false);
                        setDisplayMenuOpen(false);
                      }}
                      aria-expanded={tagDropdownOpen}
                      aria-haspopup="listbox"
                      className="h-9 lg:h-8 px-2.5 rounded-xl lg:rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                      style={{
                        backgroundColor:
                          localState.tagFilter !== "all"
                            ? "var(--accent-soft)"
                            : "var(--bg-surface)",
                        borderColor:
                          localState.tagFilter !== "all"
                            ? "var(--accent)"
                            : "var(--border-subtle)",
                        color:
                          localState.tagFilter !== "all"
                            ? "var(--accent)"
                            : "var(--text-secondary)",
                      }}
                    >
                      <Hash className="w-3 h-3" />
                      <span className="max-w-[110px] truncate">
                        {localState.tagFilter === "all"
                          ? "Tags"
                          : localState.tagFilter}
                      </span>
                      <ChevronDown className="w-3 h-3 opacity-65" />
                    </button>

                    {tagDropdownOpen && (
                      <>
                        <div
                          className="fixed inset-0 z-30"
                          onClick={() => setTagDropdownOpen(false)}
                        />
                        <div
                          role="listbox"
                          aria-label="Filter by tag"
                          className="absolute right-0 sm:left-0 sm:right-auto top-9 z-40 w-56 rounded-xl border p-1.5 space-y-1.5"
                          style={{
                            backgroundColor: "var(--bg-elevated)",
                            borderColor: "var(--border-strong)",
                            boxShadow: "var(--shadow-popover)",
                          }}
                        >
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
                              onChange={(e) =>
                                setTagDropdownQuery(e.target.value)
                              }
                              placeholder="Search tags..."
                              autoFocus
                              className="flex-1 min-w-0 bg-transparent text-xs outline-none"
                              style={{ color: "var(--text-primary)" }}
                            />
                          </div>

                          <div className="max-h-52 overflow-y-auto space-y-0.5">
                            <button
                              type="button"
                              role="option"
                              aria-selected={localState.tagFilter === "all"}
                              onClick={() => {
                                setLocalState((prev) => ({
                                  ...prev,
                                  tagFilter: "all",
                                }));
                                setTagDropdownOpen(false);
                              }}
                              className="w-full flex items-center justify-between px-2 py-1.5 rounded-lg text-xs font-medium hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                              style={{
                                backgroundColor:
                                  localState.tagFilter === "all"
                                    ? "var(--accent-soft)"
                                    : "transparent",
                                color:
                                  localState.tagFilter === "all"
                                    ? "var(--accent)"
                                    : "var(--text-primary)",
                              }}
                            >
                              <span>All tags</span>
                              <span className="tabular-nums text-[11px] opacity-70">
                                {scopeUniqueTags.length}
                              </span>
                            </button>

                            {filteredDropdownTags.length === 0 ? (
                              <div
                                className="px-2 py-2 text-xs text-center"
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
                                    role="option"
                                    aria-selected={active}
                                    onClick={() => {
                                      setLocalState((prev) => ({
                                        ...prev,
                                        tagFilter:
                                          prev.tagFilter === t ? "all" : t,
                                      }));
                                      setTagDropdownOpen(false);
                                    }}
                                    className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-xs font-mono hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                                    style={{
                                      backgroundColor: active
                                        ? "var(--accent-soft)"
                                        : "transparent",
                                      color: active
                                        ? "var(--accent)"
                                        : "var(--text-primary)",
                                    }}
                                  >
                                    <span className="truncate">#{t}</span>
                                    {active && (
                                      <Check className="w-3 h-3 shrink-0" />
                                    )}
                                  </button>
                                );
                              })
                            )}
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                )}

                {/* Mobile Filters Sheet Trigger */}
                <button
                  type="button"
                  onClick={() => setMobileFilterOpen(true)}
                  className="lg:hidden h-9 px-2.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                  style={{
                    backgroundColor:
                      activeMobileFilterCount > 0
                        ? "var(--accent-soft)"
                        : "var(--bg-surface)",
                    borderColor:
                      activeMobileFilterCount > 0
                        ? "var(--accent)"
                        : "var(--border-subtle)",
                    color:
                      activeMobileFilterCount > 0
                        ? "var(--accent)"
                        : "var(--text-secondary)",
                  }}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>Display</span>
                  {activeMobileFilterCount > 0 && (
                    <span className="tabular-nums text-[11px]">
                      {activeMobileFilterCount}
                    </span>
                  )}
                </button>

                {/* Desktop Compact Display Popover (Layout, Card Design, Group By, Then By, Sort, Board Columns, Custom Order, Show on Items) */}
                <div className="hidden lg:block relative">
                  <button
                    type="button"
                    onClick={() => {
                      setDisplayMenuOpen((o) => !o);
                      setStatusDropdownOpen(false);
                      setTagDropdownOpen(false);
                    }}
                    aria-expanded={displayMenuOpen}
                    aria-haspopup="dialog"
                    className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                    style={{
                      backgroundColor: displayMenuOpen
                        ? "var(--accent-soft)"
                        : "var(--bg-surface)",
                      borderColor: displayMenuOpen
                        ? "var(--accent)"
                        : "var(--border-subtle)",
                      color: displayMenuOpen
                        ? "var(--accent)"
                        : "var(--text-secondary)",
                    }}
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    <span>Display</span>
                    <ChevronDown className="w-3 h-3 opacity-65" />
                  </button>

                  {displayMenuOpen && (
                    <>
                      <div
                        className="fixed inset-0 z-30"
                        onClick={() => setDisplayMenuOpen(false)}
                      />
                      <div
                        role="dialog"
                        aria-label="Display options"
                        className="absolute right-0 top-9 z-40 w-72 rounded-2xl border p-3 space-y-3 max-h-[75dvh] overflow-y-auto"
                        style={{
                          backgroundColor: "var(--bg-elevated)",
                          borderColor: "var(--border-strong)",
                          boxShadow: "var(--shadow-popover)",
                        }}
                      >
                        {/* Layout Switcher: Rows | Grid | Table | Kanban */}
                        <div className="space-y-1.5">
                          <span
                            className="text-xs font-semibold block"
                            style={{ color: "var(--text-primary)" }}
                          >
                            Layout
                          </span>
                          <div className="grid grid-cols-4 gap-1">
                            {(
                              [
                                { id: "stacked", icon: ListIcon, label: "Rows" },
                                { id: "grid", icon: LayoutGrid, label: "Grid" },
                                { id: "table", icon: Table2, label: "Table" },
                                { id: "board", icon: Columns3, label: "Kanban" },
                              ] as {
                                id: ListsViewMode;
                                icon: React.ComponentType<{
                                  className?: string;
                                }>;
                                label: string;
                              }[]
                            ).map((vm) => {
                              const Icon = vm.icon;
                              const active = activeLayout.viewMode === vm.id;
                              return (
                                <button
                                  key={vm.id}
                                  type="button"
                                  onClick={() =>
                                    updateActiveLayout({ viewMode: vm.id })
                                  }
                                  aria-pressed={active}
                                  className="h-11 px-1 rounded-lg border flex flex-col items-center justify-center gap-1 transition-colors hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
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
                                  <Icon className="w-3.5 h-3.5 shrink-0" />
                                  <span className="text-[11px] font-medium leading-none">
                                    {vm.label}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div
                          className="pt-2.5 border-t space-y-1.5"
                          style={{ borderColor: "var(--border-subtle)" }}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className="text-xs font-semibold"
                              style={{ color: "var(--text-primary)" }}
                            >
                              Card Design
                            </span>
                            {activeLayout.viewMode !== "grid" && (
                              <span
                                className="text-[11px]"
                                style={{ color: "var(--text-muted)" }}
                              >
                                Switches to Grid
                              </span>
                            )}
                          </div>
                          <ListsCardStylePicker
                            value={activeCardStyle}
                            compact
                            onChange={(cs) =>
                              updateActiveLayout({
                                cardStyle: cs,
                                viewMode: "grid",
                              })
                            }
                          />
                        </div>

                        {activeLayout.viewMode === "board" &&
                        currentList &&
                        effectiveHasSublists &&
                        !isResourcesScope ? (
                          <div
                            className="pt-2.5 border-t space-y-1"
                            style={{ borderColor: "var(--border-subtle)" }}
                          >
                            <label
                              className="text-[11px] font-medium"
                              style={{ color: "var(--text-muted)" }}
                            >
                              Board Columns
                            </label>
                            <select
                              value={effectiveBoardBy}
                              onChange={(e) =>
                                setLocalState((prev) => ({
                                  ...prev,
                                  boardByByScope: {
                                    ...prev.boardByByScope,
                                    [scopeKey]: e.target.value as
                                      | "status"
                                      | "sublist",
                                  },
                                }))
                              }
                              aria-label="Board columns"
                              className="w-full h-8 px-2.5 rounded-lg border text-xs outline-none cursor-pointer"
                              style={{
                                backgroundColor: "var(--bg-surface)",
                                borderColor: "var(--border-subtle)",
                                color: "var(--text-primary)",
                              }}
                            >
                              <option value="sublist">Sublists</option>
                              <option value="status">Status</option>
                            </select>
                          </div>
                        ) : (
                          activeLayout.viewMode !== "board" && (
                            <div
                              className="pt-2.5 border-t space-y-2.5"
                              style={{ borderColor: "var(--border-subtle)" }}
                            >
                              <div className="space-y-1">
                                <label
                                  className="text-[11px] font-medium"
                                  style={{ color: "var(--text-muted)" }}
                                >
                                  Group By
                                </label>
                                <select
                                  value={effectiveGroupBy}
                                  onChange={(e) =>
                                    updateActiveLayout({
                                      groupBy: e.target.value as ListsGroupBy,
                                    })
                                  }
                                  aria-label="Group by"
                                  className="w-full h-8 px-2.5 rounded-lg border text-xs outline-none cursor-pointer"
                                  style={{
                                    backgroundColor: "var(--bg-surface)",
                                    borderColor: "var(--border-subtle)",
                                    color: "var(--text-primary)",
                                  }}
                                >
                                  {effectiveHasSublists && (
                                    <option value="sublist">Sublist</option>
                                  )}
                                  {!isResourcesScope && (
                                    <option value="status">Status</option>
                                  )}
                                  <option value="date">Due / Updated</option>
                                  <option value="tag">Tag</option>
                                  <option value="none">None</option>
                                </select>
                              </div>

                              {effectiveGroupBy !== "none" && (
                                <div className="space-y-1">
                                  <label
                                    className="text-[11px] font-medium"
                                    style={{ color: "var(--text-muted)" }}
                                  >
                                    Then By
                                  </label>
                                  <select
                                    value={effectiveThenBy}
                                    onChange={(e) =>
                                      updateActiveLayout({
                                        thenBy: e.target.value as ListsGroupBy,
                                      })
                                    }
                                    aria-label="Then by"
                                    className="w-full h-8 px-2.5 rounded-lg border text-xs outline-none cursor-pointer"
                                    style={{
                                      backgroundColor: "var(--bg-surface)",
                                      borderColor: "var(--border-subtle)",
                                      color: "var(--text-primary)",
                                    }}
                                  >
                                    <option value="none">None</option>
                                    {effectiveHasSublists &&
                                      effectiveGroupBy !== "sublist" && (
                                        <option value="sublist">Sublist</option>
                                      )}
                                    {effectiveGroupBy !== "tag" && (
                                      <option value="tag">Tag</option>
                                    )}
                                    {effectiveGroupBy !== "date" && (
                                      <option value="date">Due / Updated</option>
                                    )}
                                    {!isResourcesScope &&
                                      effectiveGroupBy !== "status" && (
                                        <option value="status">Status</option>
                                      )}
                                  </select>
                                </div>
                              )}
                            </div>
                          )
                        )}

                        <div className="space-y-1">
                          <label
                            className="text-[11px] font-medium"
                            style={{ color: "var(--text-muted)" }}
                          >
                            Sort Order
                          </label>
                          <select
                            value={activeLayout.sortBy}
                            onChange={(e) =>
                              updateActiveLayout({
                                sortBy: e.target.value as ListsSortMode,
                              })
                            }
                            aria-label="Sort items"
                            className="w-full h-8 px-2.5 rounded-lg border text-xs outline-none cursor-pointer"
                            style={{
                              backgroundColor: "var(--bg-surface)",
                              borderColor: "var(--border-subtle)",
                              color: "var(--text-primary)",
                            }}
                          >
                            <option value="custom">Custom Drag Order</option>
                            <option value="newest">Recently Added</option>
                            <option value="oldest">Oldest First</option>
                            <option value="title">Title A–Z</option>
                            <option value="title-desc">Title Z–A</option>
                            {!isResourcesScope && (
                              <>
                                <option value="status">Status</option>
                                <option value="status-desc">
                                  Status (Reversed)
                                </option>
                              </>
                            )}
                            <option value="dueDate">Due Date (Soonest)</option>
                            <option value="dueDate-desc">
                              Due Date (Latest)
                            </option>
                          </select>
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            updateActiveLayout({
                              sortBy: isCustomSort ? "newest" : "custom",
                            })
                          }
                          aria-pressed={isCustomSort}
                          className="w-full h-8 px-2.5 rounded-lg border text-xs font-medium flex items-center justify-between transition-colors cursor-pointer"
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
                          <span className="inline-flex items-center gap-1.5">
                            <GripVertical className="w-3.5 h-3.5" />
                            <span>Drag-to-reorder</span>
                          </span>
                          <span className="font-mono text-[10px]">
                            {isCustomSort ? "On" : "Off"}
                          </span>
                        </button>

                        <div
                          className="pt-2.5 border-t space-y-1.5"
                          style={{ borderColor: "var(--border-subtle)" }}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className="text-xs font-semibold"
                              style={{ color: "var(--text-primary)" }}
                            >
                              Show on Items
                            </span>
                            {Object.entries(activeItemVisibility).some(
                              ([k, v]) =>
                                k === "hideGridFooter"
                                  ? v === true
                                  : v === false,
                            ) && (
                              <button
                                type="button"
                                onClick={resetItemVisibility}
                                className="text-[11px] font-medium hover:underline cursor-pointer"
                                style={{ color: "var(--accent)" }}
                              >
                                Show all
                              </button>
                            )}
                          </div>

                          <div className="grid grid-cols-2 gap-1">
                            {(
                              [
                                { key: "checkbox", label: "Checkbox" },
                                { key: "dragHandle", label: "Drag handle" },
                                { key: "status", label: "Status" },
                                { key: "subtitle", label: "Subtitle" },
                                { key: "cover", label: "Cover" },
                                { key: "dueDate", label: "Due date" },
                                { key: "tags", label: "Tags" },
                                { key: "link", label: "Links" },
                                { key: "resourceBadge", label: "Type label" },
                                { key: "moreActions", label: "More actions" },
                              ] as {
                                key: keyof ListsItemVisibility;
                                label: string;
                              }[]
                            ).map(({ key, label }) => {
                              const shown = activeItemVisibility[key];
                              return (
                                <button
                                  key={key}
                                  type="button"
                                  onClick={() => toggleItemVisibility(key)}
                                  aria-pressed={shown}
                                  className="h-7 px-2 rounded-lg border text-[11px] font-medium flex items-center justify-between gap-1 transition-colors hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                                  style={{
                                    backgroundColor: "var(--bg-surface)",
                                    borderColor: "var(--border-subtle)",
                                    color: shown
                                      ? "var(--text-primary)"
                                      : "var(--text-muted)",
                                  }}
                                >
                                  <span className="truncate">{label}</span>
                                  {shown ? (
                                    <Eye
                                      className="w-3 h-3 shrink-0"
                                      style={{ color: "var(--accent)" }}
                                    />
                                  ) : (
                                    <EyeOff
                                      className="w-3 h-3 shrink-0 opacity-55"
                                      style={{ color: "var(--text-muted)" }}
                                    />
                                  )}
                                </button>
                              );
                            })}
                          </div>

                          {activeLayout.viewMode === "grid" && (
                            <button
                              type="button"
                              onClick={() =>
                                toggleItemVisibility("hideGridFooter")
                              }
                              aria-pressed={activeItemVisibility.hideGridFooter}
                              className="w-full h-7 px-2.5 rounded-lg border text-[11px] font-medium flex items-center justify-between gap-2 transition-colors hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                              style={{
                                backgroundColor:
                                  activeItemVisibility.hideGridFooter
                                    ? "var(--accent-soft)"
                                    : "var(--bg-surface)",
                                borderColor:
                                  activeItemVisibility.hideGridFooter
                                    ? "var(--accent)"
                                    : "var(--border-subtle)",
                                color: activeItemVisibility.hideGridFooter
                                  ? "var(--accent)"
                                  : "var(--text-secondary)",
                              }}
                            >
                              <span>Hide card footer</span>
                              <span className="font-mono text-[10px]">
                                {activeItemVisibility.hideGridFooter
                                  ? "On"
                                  : "Off"}
                              </span>
                            </button>
                          )}
                        </div>
                      </div>
                    </>
                  )}
                </div>

                {/* Multi-select Toggle Button */}
                <button
                  type="button"
                  onClick={() => {
                    if (selectionMode || selectedIds.size > 0) {
                      setSelectionMode(false);
                      setSelectedIds(new Set());
                      setBulkTagOpen(false);
                    } else {
                      setSelectionMode(true);
                    }
                  }}
                  title="Select multiple items for bulk actions"
                  aria-label="Toggle multi-select mode"
                  aria-pressed={selectionMode || selectedIds.size > 0}
                  className="h-9 lg:h-8 px-2.5 rounded-xl lg:rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
                  style={{
                    backgroundColor:
                      selectionMode || selectedIds.size > 0
                        ? "var(--accent-soft)"
                        : "var(--bg-surface)",
                    borderColor:
                      selectionMode || selectedIds.size > 0
                        ? "var(--accent)"
                        : "var(--border-subtle)",
                    color:
                      selectionMode || selectedIds.size > 0
                        ? "var(--accent)"
                        : "var(--text-secondary)",
                  }}
                >
                  <CheckSquare className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Select</span>
                </button>
              </div>
            </div>
          )}

          {/* Sticky Top Quick-Capture Composer (Desktop & Tablet md+) */}
          {(currentList || isSmartScope) && localState.subTab === "items" && (
            <div
              className="hidden md:block px-4 sm:px-6 py-2 border-b bg-[var(--bg-canvas)]"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              {renderCaptureComposer("bottom", false)}
            </div>
          )}
        </div>
      )}

      {/* ================= FULL-HEIGHT SPLIT BODY ================= */}
      {isWorkspaceTab ? (
        <ListsWorkspaceTab
          lists={activeLists}
          listItemCounts={listItemCountsByCollection}
          directListItemCounts={directListItemCountsByCollection}
          globalStatusCounts={globalStatusCounts}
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
          onToggleSection={(section) =>
            setLocalState((prev) => ({
              ...prev,
              sidebarSectionsCollapsed: {
                ...prev.sidebarSectionsCollapsed,
                [section]: !prev.sidebarSectionsCollapsed[section],
              },
            }))
          }
          onSelectScope={handleSelectScope}
          onPinScopeTab={handlePinScopeTab}
          onCreateList={openCreateListModal}
          onCreateSublist={openCreateSublistModal}
          listColors={LIST_COLORS}
          onRenameList={(listId, title) => updateList(listId, { title })}
          onUpdateListAppearance={(listId, patch) => updateList(listId, patch)}
          onEditList={(list) =>
            setListModal({
              mode: "edit",
              list,
              title: list.title,
              icon: list.icon,
              color: list.color || LIST_COLORS[0],
              listType: list.listType || "custom",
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
      ) : activeTabItem ? (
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
              sidebarCollapsedDesktop={localState.sidebarCollapsedDesktop}
              linkedPaneOpenDesktop={prefs.splitOpen}
              isSplitView={Boolean(splitTabItem)}
              canSplit={openTabItems.length > 1 || Boolean(splitTabItem)}
              canGoBack={canGoBack}
              canGoForward={canGoForward}
              onGoBack={handleGoBack}
              onGoForward={handleGoForward}
              onOpenQuickSwitcher={() => setQuickSwitcherOpen(true)}
              onToggleSplit={() => {
                if (splitTabItem) {
                  setLocalState((prev) => ({ ...prev, splitItemId: null }));
                } else {
                  const other = openTabItems.find(
                    (it) => it.id !== activeTabItem.id,
                  );
                  if (other) {
                    setLocalState((prev) => ({ ...prev, splitItemId: other.id }));
                  }
                }
              }}
              onExpandDesktopSidebar={() =>
                setLocalState((prev) => ({
                  ...prev,
                  sidebarCollapsedDesktop: false,
                }))
              }
              onToggleDesktopLinkedPane={() =>
                setPrefs((p) => ({ ...p, splitOpen: !p.splitOpen }))
              }
              onSelectParentListHome={(targetListId) =>
                handleSelectScope({ kind: "list", listId: targetListId })
              }
              playLaunchRequest={studyPlayLaunchRequest}
              onJumpToBookLocation={onJumpToBookLocation}
              onJumpToNote={onJumpToNote}
              onItemDeleted={handleCloseTabKey}
            />

            {splitTabItem && (
              <ListItemTabEditor
                key={`split:${splitTabItem.id}`}
                item={splitTabItem}
                lists={activeLists}
                sidebarCollapsedDesktop={false}
                linkedPaneOpenDesktop={prefs.splitOpen}
                isSplitView
                isSecondaryPane
                onCloseSplitPane={() =>
                  setLocalState((prev) => ({ ...prev, splitItemId: null }))
                }
                onExpandDesktopSidebar={() => {}}
                onToggleDesktopLinkedPane={() =>
                  setPrefs((p) => ({ ...p, splitOpen: !p.splitOpen }))
                }
                onSelectParentListHome={(targetListId) =>
                  handleSelectScope({ kind: "list", listId: targetListId })
                }
                playLaunchRequest={studyPlayLaunchRequest}
                onJumpToBookLocation={onJumpToBookLocation}
                onJumpToNote={onJumpToNote}
                onItemDeleted={handleCloseTabKey}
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
      ) : !currentList && !isSmartScope ? (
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
              Create your first list collection
            </p>
            <p className="text-xs">
              Organize reading lists, projects, courses, or custom queues with
              instant #tag grouping.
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
          {/* FULL-BLEED MAIN CANVAS COLUMN */}
          <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden relative">
            {localState.subTab === "items" &&
            activeLayout.viewMode === "board" ? (
              <div className="flex-1 min-h-0 flex flex-col overflow-hidden px-4 sm:px-6 pt-3 pb-2 gap-3">
                {/* Compact Horizontal Sub-list Filter Tab Strip */}
                {currentList && effectiveHasSublists && (
                  <SublistTabStrip
                    parentList={currentList}
                    sublists={effectiveBaseDirectSublists}
                    activeFilter={sublistFilter}
                    allCount={scopeItemsAll.length}
                    directCount={directSublistCount}
                    sublistCounts={sublistFilterCounts}
                    onSelectFilter={setSublistFilter}
                    onFocusSublist={(subId) =>
                      handleSelectScope({ kind: "list", listId: subId })
                    }
                    onCreateSublist={() => openCreateSublistModal(currentList)}
                    onDropItemOnList={handleMoveItemToList}
                    activeDragItemIdRef={activeDragItemIdRef}
                    onClearAllDragStates={clearAllDragStates}
                  />
                )}

                <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
                  <ListKanbanBoard
                    columns={kanbanColumns}
                    droppedCollapsed={localState.droppedCollapsed}
                    onToggleDroppedCollapsed={() =>
                      setLocalState((prev) => ({
                        ...prev,
                        droppedCollapsed: !prev.droppedCollapsed,
                      }))
                    }
                    draggingItemId={draggingItemId}
                    itemDropTarget={itemDropTarget}
                    onClearDragStates={clearAllDragStates}
                    onDropOnColumn={handleDropOnKanbanColumn}
                    onDropOnItem={handleDropItemOnItem}
                    onInlineAddInColumn={handleInlineAddInKanbanColumn}
                    renderCard={(item) => renderCard(item, true)}
                  />
                </div>
              </div>
            ) : (
              <section
                ref={mainScrollRef}
                onScroll={(e) => {
                  mainScrollTopRef.current = e.currentTarget.scrollTop;
                }}
                className={`flex-1 min-w-0 overflow-y-auto overscroll-none px-4 sm:px-6 py-4 space-y-4 ${
                  selectionMode || selectedIds.size > 0 ? "pb-24" : ""
                }`}
              >
                {/* TRACKED ITEMS */}
                {localState.subTab === "items" && (
                  <>
                    {/* Compact Horizontal Sub-list Filter Tab Strip */}
                    {currentList && effectiveHasSublists && (
                      <SublistTabStrip
                        parentList={currentList}
                        sublists={effectiveBaseDirectSublists}
                        activeFilter={sublistFilter}
                        allCount={scopeItemsAll.length}
                        directCount={directSublistCount}
                        sublistCounts={sublistFilterCounts}
                        onSelectFilter={setSublistFilter}
                        onFocusSublist={(subId) =>
                          handleSelectScope({ kind: "list", listId: subId })
                        }
                        onCreateSublist={() =>
                          openCreateSublistModal(currentList)
                        }
                        onDropItemOnList={handleMoveItemToList}
                        activeDragItemIdRef={activeDragItemIdRef}
                        onClearAllDragStates={clearAllDragStates}
                      />
                    )}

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
                            : "This list is empty. Capture your first item above."}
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
                      <div className="space-y-4 pb-2">
                        {groupedTree.map((group) => {
                          const groupKey = `${scopeKey}:${group.key}`;
                          const collapsed = Boolean(
                            localState.collapsedGroups[groupKey],
                          );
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
                          const isGroupDropHover =
                            isStatusDropHover || isSublistDropHover;

                          const gridClassName =
                            activeCardStyle === "bento"
                              ? splitVisible
                                ? "grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3"
                                : "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-3"
                              : splitVisible
                                ? "grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5"
                                : "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5";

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
                            const hiddenPropsCount = (
                              [
                                "checkbox",
                                "dragHandle",
                                "status",
                                "subtitle",
                                "dueDate",
                                "moreActions",
                              ] as (keyof ListsItemVisibility)[]
                            ).filter((k) => !activeItemVisibility[k]).length;
                            const hasAnyHidden = Object.entries(
                              activeItemVisibility,
                            ).some(([k, v]) =>
                              k === "hideGridFooter" ? v === true : v === false,
                            );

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
                                className="h-8 px-3 rounded-t-[11px] border-b flex items-center gap-3 text-[11px] font-medium select-none"
                                style={{
                                  backgroundColor: "var(--bg-surface-subtle)",
                                  borderColor: "var(--border-subtle)",
                                  color: "var(--text-muted)",
                                }}
                              >
                                {renderSortableCol(
                                  "title",
                                  "Item",
                                  "flex-1 min-w-0",
                                  "left",
                                )}
                                {showStatusCol &&
                                  renderSortableCol(
                                    "status",
                                    isResourcesScope ? "Type" : "Status",
                                    "hidden md:flex items-center w-[124px] shrink-0",
                                    "left",
                                  )}
                                {activeItemVisibility.dueDate &&
                                  renderSortableCol(
                                    "dueDate",
                                    "Due Date",
                                    "hidden sm:flex items-center justify-end w-[108px] shrink-0",
                                    "right",
                                  )}
                                <div
                                  data-lists-table-menu
                                  className="relative w-[56px] shrink-0 flex items-center justify-end"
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
                                            Show all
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
                                              key: "dueDate",
                                              label: "Due date",
                                              icon: Calendar,
                                            },
                                            {
                                              key: "moreActions",
                                              label: "More actions",
                                              icon: MoreVertical,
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
                                              key: "subtitle",
                                              label: "Subtitle",
                                              icon: FileText,
                                            },
                                            {
                                              key: "resourceBadge",
                                              label: "Type label",
                                              icon: Tag,
                                            },
                                            {
                                              key: "tags",
                                              label: "Tags",
                                              icon: Hash,
                                              hint: "Rows / Grid",
                                            },
                                            {
                                              key: "link",
                                              label: "Links",
                                              icon: Link2,
                                              hint: "Rows / Grid",
                                            },
                                            {
                                              key: "cover",
                                              label: "Cover",
                                              icon: LayoutGrid,
                                              hint: "Rows / Grid",
                                            },
                                          ] as Array<{
                                            key: keyof ListsItemVisibility;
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
                          ) => {
                            if (activeLayout.viewMode === "grid") {
                              return (
                                <div className={gridClassName}>
                                  {groupItems.map(renderItemRow)}
                                </div>
                              );
                            }
                            if (activeLayout.viewMode === "table") {
                              return (
                                <div
                                  className="rounded-xl border"
                                  style={{
                                    backgroundColor: "var(--bg-surface)",
                                    borderColor: "var(--border-subtle)",
                                  }}
                                >
                                  {renderTableHeader(tableKeyOverride || groupKey)}
                                  <div className="divide-y divide-[var(--border-subtle)] [&>*:last-child]:rounded-b-[11px]">
                                    {groupItems.map(renderItemRow)}
                                  </div>
                                </div>
                              );
                            }
                            return (
                              <div
                                className="rounded-xl border divide-y divide-[var(--border-subtle)] overflow-hidden"
                                style={{
                                  backgroundColor: "var(--bg-surface)",
                                  borderColor: "var(--border-subtle)",
                                }}
                              >
                                {groupItems.map(renderItemRow)}
                              </div>
                            );
                          };

                          return (
                            <section
                              key={group.key}
                              className={`group/panel space-y-2.5 transition-colors rounded-2xl ${
                                isGroupDropHover
                                  ? "p-2.5 ring-2 ring-[var(--accent)]"
                                  : ""
                              }`}
                              style={{
                                backgroundColor: isGroupDropHover
                                  ? "var(--accent-soft)"
                                  : "transparent",
                              }}
                            >
                              {group.label && (
                                <div
                                  className="flex items-center justify-between gap-2 pb-1.5 border-b"
                                  style={{ borderColor: "var(--border-subtle)" }}
                                >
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
                                    onDragOver={(e) => {
                                      if (
                                        !e.dataTransfer.types.includes(
                                          "application/x-kanso-list-item-id",
                                        )
                                      ) {
                                        return;
                                      }
                                      if (isStatusGroup && statusKey) {
                                        e.preventDefault();
                                        e.dataTransfer.dropEffect = "move";
                                        setItemDropTarget(null);
                                        setStatusGroupDropTarget(statusKey);
                                      } else if (
                                        isSublistGroup &&
                                        sublistGroupId
                                      ) {
                                        e.preventDefault();
                                        e.dataTransfer.dropEffect = "move";
                                        setItemDropTarget(null);
                                        setSublistGroupDropTarget(
                                          sublistGroupId,
                                        );
                                      }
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
                                            prev === sublistGroupId
                                              ? null
                                              : prev,
                                          );
                                        }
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
                                      if (isStatusGroup && statusKey) {
                                        e.preventDefault();
                                        handleChangeItemStatus(
                                          itemId,
                                          statusKey,
                                        );
                                      } else if (
                                        isSublistGroup &&
                                        sublistGroupId
                                      ) {
                                        e.preventDefault();
                                        handleMoveItemToList(
                                          itemId,
                                          sublistGroupId,
                                        );
                                      }
                                    }}
                                    onClick={() =>
                                      setLocalState((prev) => ({
                                        ...prev,
                                        collapsedGroups: {
                                          ...prev.collapsedGroups,
                                          [groupKey]:
                                            !prev.collapsedGroups[groupKey],
                                        },
                                      }))
                                    }
                                    className="flex items-center gap-2 text-xs font-semibold py-1 px-1.5 -mx-1.5 rounded-lg transition-colors cursor-pointer"
                                    style={{
                                      color: isGroupDropHover
                                        ? "var(--accent)"
                                        : "var(--text-primary)",
                                    }}
                                  >
                                    {collapsed ? (
                                      <ChevronRight className="w-3.5 h-3.5 opacity-70" />
                                    ) : (
                                      <ChevronDown className="w-3.5 h-3.5 opacity-70" />
                                    )}
                                    {isSublistGroup && group.icon && (
                                      <CollectionIcon
                                        name={group.icon}
                                        className="w-3.5 h-3.5 shrink-0"
                                        style={{
                                          color: group.color || "#4f46e5",
                                        }}
                                      />
                                    )}
                                    <span>{group.label}</span>
                                    <span
                                      className="font-mono tabular-nums text-[11px] font-normal"
                                      style={{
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
                                      className={`h-7 px-2 rounded-lg text-xs font-medium inline-flex items-center gap-1 transition-opacity hover:bg-[var(--bg-surface-subtle)] cursor-pointer ${
                                        isAddingHere
                                          ? "opacity-100"
                                          : "opacity-100 sm:opacity-0 sm:group-hover/panel:opacity-100 focus:opacity-100"
                                      }`}
                                      style={{
                                        color: isAddingHere
                                          ? "var(--accent)"
                                          : "var(--text-muted)",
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
                                          className="text-[11px] font-medium px-2 py-1 rounded-lg hover:bg-[var(--bg-surface-subtle)] cursor-pointer shrink-0"
                                          style={{ color: "var(--text-muted)" }}
                                          title={`Open ${group.label}`}
                                        >
                                          Open
                                        </button>
                                      )}
                                  </div>
                                </div>
                              )}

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
                                  className="flex items-center gap-2 p-2 rounded-xl border"
                                  style={{
                                    backgroundColor: "var(--bg-surface)",
                                    borderColor: "var(--accent)",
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
                                    className="h-7 px-2.5 rounded-lg text-xs font-semibold disabled:opacity-40 cursor-pointer"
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
                                    className="h-7 w-7 flex items-center justify-center rounded-lg hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                                    style={{ color: "var(--text-muted)" }}
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                </form>
                              )}

                              {!collapsed &&
                                (group.hasSubGroups ? (
                                  <div className="space-y-3 pt-0.5">
                                    {group.subGroups.map((sub) => (
                                      <div key={sub.key} className="space-y-1.5">
                                        <div
                                          className="text-[11px] font-mono tabular-nums font-medium pt-0.5"
                                          style={{ color: "var(--text-muted)" }}
                                        >
                                          {sub.label} · {sub.items.length}
                                        </div>
                                        {renderItemsContainer(
                                          sub.items,
                                          `${groupKey}:${sub.key}`,
                                        )}
                                      </div>
                                    ))}
                                  </div>
                                ) : (
                                  renderItemsContainer(group.items)
                                ))}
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
                                      handleChangeItemStatus(itemId, st);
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

                        {/* Subtle Keyboard Navigation Shortcut Hint (Stacked Mode) */}
                        {activeLayout.viewMode === "stacked" && (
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
                      <select
                        value=""
                        disabled={selectedIds.size === 0}
                        onChange={(e) => {
                          if (e.target.value) {
                            handleBulkStatus(e.target.value as ListItemStatus);
                          }
                        }}
                        aria-label="Bulk set status"
                        className="h-8 px-2 rounded-lg border text-xs outline-none disabled:opacity-45 cursor-pointer"
                        style={{
                          backgroundColor: "var(--bg-surface)",
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-primary)",
                        }}
                      >
                        <option value="">Set status…</option>
                        {STATUS_ORDER.map((st) => (
                          <option key={st} value={st}>
                            {STATUS_META[st].label}
                          </option>
                        ))}
                      </select>
                    )}

                    {activeLists.length > 1 && (
                      <select
                        value=""
                        disabled={selectedIds.size === 0}
                        onChange={(e) => {
                          if (e.target.value) {
                            handleBulkMoveList(e.target.value);
                          }
                        }}
                        aria-label="Bulk move to list"
                        className="h-8 px-2 rounded-lg border text-xs outline-none disabled:opacity-45 cursor-pointer"
                        style={{
                          backgroundColor: "var(--bg-surface)",
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-primary)",
                        }}
                      >
                        <option value="">Move to list…</option>
                        {flattenedLists.map((node) => (
                          <option key={node.list.id} value={node.list.id}>
                            {formatIndentedListOptionLabel(node)}
                          </option>
                        ))}
                      </select>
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

            {/* Mobile Clean Bottom Capture Bar (< md) */}
            {(currentList || isSmartScope) &&
              localState.subTab === "items" &&
              !(selectionMode || selectedIds.size > 0) && (
                <div className="md:hidden shrink-0 border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2">
                  {renderCaptureComposer("top", true)}
                </div>
              )}
          </div>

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
                    setPrefs((p) => ({ ...p, splitOpen: false }));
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

      {/* Quick Switcher (Ctrl+K) */}
      <ListsQuickSwitcherModal
        open={quickSwitcherOpen}
        onClose={() => setQuickSwitcherOpen(false)}
        lists={activeLists}
        items={workspace.listItems}
        statusOrder={STATUS_ORDER}
        statusMeta={STATUS_META}
        globalStatusCounts={globalStatusCounts}
        listItemCounts={listItemCountsByCollection}
        onSelectScope={handleSelectScope}
        onPinScopeTab={(targetScope) =>
          handlePinScopeTab(
            targetScope.kind === "list"
              ? makeListTabKey(targetScope.listId)
              : makeSmartStatusTabKey(targetScope.status),
          )
        }
        onOpenItemTab={handleOpenItemTab}
      />

      {/* Mobile Slide-Up Filter & Layout Sheet */}
      <MobileListsFilterSheet
        open={mobileFilterOpen}
        onClose={() => setMobileFilterOpen(false)}
        isSmartScope={isSmartScope}
        hideStatusControls={isResourcesScope}
        hasSublists={effectiveHasSublists}
        viewMode={activeLayout.viewMode}
        cardStyle={activeCardStyle}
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
        onChangeViewMode={(vm) => updateActiveLayout({ viewMode: vm })}
        onChangeCardStyle={(cs) =>
          updateActiveLayout({ cardStyle: cs, viewMode: "grid" })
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
        onResetVisibility={resetItemVisibility}
        onResetFilters={() => {
          setLocalState((prev) => ({
            ...prev,
            statusFilter: "all",
            tagFilter: "all",
          }));
          updateActiveLayout({
            groupBy: isSmartScope
              ? "none"
              : hasSublists
                ? "sublist"
                : isResourcesScope
                  ? "none"
                  : "status",
            thenBy: "none",
            sortBy: "custom",
          });
        }}
      />

      {/* Create / Edit List Modal */}
      {listModal && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 overscroll-none"
          role="dialog"
          aria-modal="true"
        >
          <div
            className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
            onClick={() => setListModal(null)}
          />
          <form
            onSubmit={handleSaveListModal}
            className="relative z-10 w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl border-t border-x sm:border p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:pb-5 space-y-4 max-h-[88dvh] overflow-y-auto animate-folio-sheet-up sm:animate-none"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-strong)",
              boxShadow: "var(--shadow-popover)",
            }}
          >
            <div className="sm:hidden -mt-2 pb-1 flex justify-center">
              <div className="w-10 h-1 rounded-full bg-[var(--border-strong)]" />
            </div>
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-bold">
                {listModal.mode === "create"
                  ? listModal.parentId
                    ? "New Sublist"
                    : "New List Collection"
                  : "Edit List Collection"}
              </h3>
              <button
                type="button"
                onClick={() => setListModal(null)}
                className="h-9 w-9 sm:h-7 sm:w-7 flex items-center justify-center rounded-md cursor-pointer"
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
                    ? "e.g. Philosophy, Systems, Fiction..."
                    : "e.g. Books to Read, Ship Roadmap..."
                }
                autoFocus
                className="w-full h-9 px-3 rounded-lg border text-sm outline-none"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              />
            </div>

            {activeLists.length > 0 && (
              <div className="space-y-1.5">
                <label
                  htmlFor="kanso-list-parent-select"
                  className="text-xs font-medium"
                  style={{ color: "var(--text-secondary)" }}
                >
                  Parent List
                </label>
                <select
                  id="kanso-list-parent-select"
                  value={listModal.parentId || ""}
                  onChange={(e) =>
                    setListModal({
                      ...listModal,
                      parentId: e.target.value || null,
                    })
                  }
                  className="w-full h-9 px-2.5 rounded-lg border text-xs font-medium outline-none cursor-pointer"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }}
                >
                  <option value="">None (Top-level list)</option>
                  {flattenListTree(
                    activeLists,
                    listModal.mode === "edit" ? listModal.list?.id : undefined,
                  ).map((node) => (
                    <option key={node.list.id} value={node.list.id}>
                      {formatIndentedListOptionLabel(node)}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="space-y-1.5">
              <label
                className="text-xs font-medium"
                style={{ color: "var(--text-secondary)" }}
              >
                List Type (tailors item fields)
              </label>
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
                {(
                  [
                    "projects",
                    "books",
                    "courses",
                    "resources",
                    "custom",
                  ] as ListCollectionType[]
                ).map((lt) => (
                  <button
                    key={lt}
                    type="button"
                    onClick={() => setListModal({ ...listModal, listType: lt })}
                    className="h-8 rounded-lg border text-xs capitalize font-medium cursor-pointer"
                    style={{
                      backgroundColor:
                        listModal.listType === lt
                          ? "var(--accent-soft)"
                          : "var(--bg-surface)",
                      borderColor:
                        listModal.listType === lt
                          ? "var(--accent)"
                          : "var(--border-subtle)",
                      color:
                        listModal.listType === lt
                          ? "var(--accent)"
                          : "var(--text-secondary)",
                    }}
                  >
                    {lt}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                className="text-xs font-medium"
                style={{ color: "var(--text-secondary)" }}
              >
                Accent Color
              </label>
              <div className="flex items-center gap-2">
                {LIST_COLORS.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => setListModal({ ...listModal, color: hex })}
                    className="w-7 h-7 rounded-full flex items-center justify-center cursor-pointer"
                    style={{ backgroundColor: hex }}
                  >
                    {listModal.color === hex && (
                      <Check className="w-3.5 h-3.5 text-white" />
                    )}
                  </button>
                ))}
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
                    style={{ color: listModal.color }}
                  />
                  <span>{listModal.icon}</span>
                </span>
              </div>
              <IconPicker
                value={listModal.icon}
                accentColor={listModal.color}
                onChange={(key) => setListModal({ ...listModal, icon: key })}
              />
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setListModal(null)}
                className="h-8 px-3 rounded-lg border text-xs font-medium cursor-pointer"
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
                className="h-8 px-3.5 rounded-lg text-xs font-semibold disabled:opacity-40 cursor-pointer"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-fg)",
                }}
              >
                {listModal.mode === "create" ? "Create List" : "Save"}
              </button>
            </div>
          </form>
        </div>
      )}
      </div>
    </div>
  );
};
