import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Brain,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  Code2,
  Columns2,
  Cpu,
  Download,
  ExternalLink,
  Eye,
  FileText,
  FolderInput,
  FolderPlus,
  GripVertical,
  Hash,
  Inbox,
  Layers,
  LayoutGrid,
  List,
  MessageSquareText,
  MoreHorizontal,
  Plus,
  Search,
  Settings2,
  SlidersHorizontal,
  Sparkles,
  Square,
  Star,
  Tag,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { useWorkspace } from "../context/WorkspaceContext";
import { aiVaultDb, AI_VAULT_BODY_CHANGE_EVENT } from "../lib/db";
import { emitSyncBodyDirty } from "../lib/bodyStore";
import {
  consumePendingDomainJump,
  DOMAIN_JUMP_EVENT,
  type DomainJumpPayload,
} from "../lib/crossViewBacklinks";
import { focusAndPulseSearchTarget } from "../lib/searchDomHighlight";
import {
  buildNoteHtmlFromAiTurns,
  buildSearchFieldsForChat,
  exportAiChatToMarkdown,
} from "../lib/aiVaultParser";
import type {
  AiChatBodyRecord,
  AiChatFolder,
  AiChatRecord,
  AiConversationTurn,
  AiPlatform,
  AiVaultContextHandlers,
  AiVaultJumpRequest,
  AiVaultScope,
} from "../types/aiVault";
import type { BookNoteLink, ContextMenuRecord } from "../types";
import {
  AiVaultSidebar,
  AiVaultWorkspaceTree,
  isSameAiVaultScope,
  serializeAiVaultScope,
} from "../components/ai-vault/AiVaultSidebar";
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
import { AiVaultQuickSwitcherModal } from "../components/ai-vault/AiVaultQuickSwitcherModal";
import { AiVaultReader } from "../components/ai-vault/AiVaultReader";
import type { VaultTagOption } from "../components/ai-vault/AiVaultPropertiesCard";
import {
  AiVaultSmartHubPane,
  type AiVaultHubEntry,
  type AiVaultHubKind,
} from "../components/ai-vault/AiVaultSmartHubPane";
import { AiVaultMoveDestinationModal } from "../components/ai-vault/AiVaultMoveDestinationModal";
import { AiVaultMobileActionSheet } from "../components/ai-vault/AiVaultMobileActionSheet";
import { AiVaultGlobalDisplayModal } from "../components/ai-vault/AiVaultGlobalDisplayModal";
import { TruncatedNoteTitle } from "../components/notes/TruncatedNoteTitle";
import {
  AI_VAULT_DISPLAY_PREFS_SYNC_EVENT,
  loadAiVaultDisplayPrefs,
  migrateLegacyAiDisplayPrefs,
  saveAiVaultDisplayPrefs,
  type ReaderDisplayPrefs,
} from "../utils/readerDisplayPrefs";
import {
  AiVaultImportModal,
  type ImportedAiChatPayload,
} from "../components/ai-vault/AiVaultImportModal";
import { AiTurnRenderer } from "../components/ai-vault/AiTurnRenderer";
import type { AiOutlineMode } from "../components/ai-vault/AiVaultOutline";
import type { AiInspectorTab } from "../components/ai-vault/AiVaultInspector";
import type { AiConnectionMode } from "../components/ai-vault/AiVaultConnectionsPanel";
import {
  AI_PLATFORM_LIST,
  AI_PLATFORM_META,
  formatAiChatDate,
  getAiFolderBreadcrumb,
  getAiFolderDescendantIds,
} from "../components/ai-vault/aiVaultUiUtils";
import { NotePageIcon, SHARED_ICON_CATALOG } from "../components/IconLibrary";
import { BACK_PRIORITY, useBackHandler } from "../utils/androidBackNav";
import { addDaysToKey, getTodayKey, toLocalDateKey } from "../utils/date";

const AI_VAULT_PREFS_KEY = "kanso_ai_vault_prefs_v1";
const AI_VAULT_SINGLE_TABS_KEY = "kanso_ai_vault_single_tabs_v2";
const CHAT_DRAG_MIME = "application/x-kanso-ai-chat-id";
const CHAT_MULTI_DRAG_MIME = "application/x-kanso-ai-chat-ids";

type AiVaultDisplayMode = "grid" | "table" | "split";
type AiVaultSortKey = "updated" | "chatDate" | "turns" | "title" | "custom";
type AiVaultSortDir = "asc" | "desc";
type AiVaultSearchScope = "all" | "prompts" | "replies";
type AiVaultGroupBy =
  | "none"
  | "date"
  | "folder"
  | "platform"
  | "model"
  | "topic"
  | "tag"
  | "favorites";

const AI_VAULT_GROUP_OPTIONS: Array<{ value: AiVaultGroupBy; label: string }> = [
  { value: "none", label: "None" },
  { value: "folder", label: "Folder" },
  { value: "platform", label: "Platform" },
  { value: "model", label: "Model" },
  { value: "topic", label: "Topic" },
  { value: "tag", label: "Tag" },
  { value: "date", label: "Date" },
  { value: "favorites", label: "Favorites" },
];

const VALID_GROUP_BY = new Set<AiVaultGroupBy>(
  AI_VAULT_GROUP_OPTIONS.map((o) => o.value),
);

function sanitizeGroupBy(raw: unknown): AiVaultGroupBy {
  return typeof raw === "string" && VALID_GROUP_BY.has(raw as AiVaultGroupBy)
    ? (raw as AiVaultGroupBy)
    : "none";
}

function getGroupByLabel(field: AiVaultGroupBy): string {
  return AI_VAULT_GROUP_OPTIONS.find((o) => o.value === field)?.label || field;
}

export type AiVaultVisiblePropKey =
  | "model"
  | "turns"
  | "folder"
  | "tags"
  | "chatDate"
  | "updatedAt"
  | "snippet"
  | "wrapTitle";

type AiVaultVisibleProps = Record<AiVaultVisiblePropKey, boolean>;

const DEFAULT_AI_VISIBLE_PROPS: AiVaultVisibleProps = {
  model: true,
  turns: true,
  folder: true,
  tags: true,
  chatDate: true,
  updatedAt: false,
  snippet: true,
  wrapTitle: false,
};

interface AiVaultPrefs {
  sidebarWidth: number;
  sidebarCollapsedDesktop: boolean;
  displayMode: AiVaultDisplayMode;
  sortKey: AiVaultSortKey;
  sortDir: AiVaultSortDir;
  groupBy: AiVaultGroupBy;
  thenBy: AiVaultGroupBy;
  collapsedGroupKeys: Record<string, boolean>;
  folderIncludeNested: boolean;
  visibleProps: AiVaultVisibleProps;
  displayPrefs: ReaderDisplayPrefs;
  outlineMode: AiOutlineMode;
  inspectorOpenDesktop: boolean;
  inspectorTab: AiInspectorTab;
  connMode: AiConnectionMode;
  expandedFolders: Record<string, boolean>;
}

const DEFAULT_PREFS: AiVaultPrefs = {
  sidebarWidth: 256,
  sidebarCollapsedDesktop: false,
  displayMode: "grid",
  sortKey: "updated",
  sortDir: "desc",
  groupBy: "none",
  thenBy: "none",
  collapsedGroupKeys: {},
  folderIncludeNested: true,
  visibleProps: { ...DEFAULT_AI_VISIBLE_PROPS },
  displayPrefs: loadAiVaultDisplayPrefs(),
  outlineMode: "full",
  inspectorOpenDesktop: false,
  inspectorTab: "outline",
  connMode: "tree",
  expandedFolders: {},
};

function loadPrefs(): AiVaultPrefs {
  try {
    const raw = localStorage.getItem(AI_VAULT_PREFS_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<AiVaultPrefs> & {
      connOpenDesktop?: boolean;
      readerFont?: "sans" | "serif" | "mono";
      readerWidth?: "normal" | "wide";
    };
    const migratedDisplay = loadAiVaultDisplayPrefs(
      migrateLegacyAiDisplayPrefs(parsed),
    );
    const sortDir: AiVaultSortDir =
      parsed.sortDir === "asc" || parsed.sortDir === "desc"
        ? parsed.sortDir
        : parsed.sortKey === "title" || parsed.sortKey === "custom"
          ? "asc"
          : "desc";
    return {
      ...DEFAULT_PREFS,
      ...parsed,
      sortDir,
      folderIncludeNested:
        typeof parsed.folderIncludeNested === "boolean"
          ? parsed.folderIncludeNested
          : true,
      visibleProps: {
        ...DEFAULT_AI_VISIBLE_PROPS,
        ...(parsed.visibleProps && typeof parsed.visibleProps === "object"
          ? parsed.visibleProps
          : {}),
      },
      displayPrefs: migratedDisplay,
      groupBy: sanitizeGroupBy(parsed.groupBy),
      thenBy: sanitizeGroupBy(parsed.thenBy),
      collapsedGroupKeys:
        parsed.collapsedGroupKeys && typeof parsed.collapsedGroupKeys === "object"
          ? parsed.collapsedGroupKeys
          : {},
      expandedFolders:
        parsed.expandedFolders && typeof parsed.expandedFolders === "object"
          ? parsed.expandedFolders
          : {},
      inspectorOpenDesktop:
        typeof parsed.inspectorOpenDesktop === "boolean"
          ? parsed.inspectorOpenDesktop
          : typeof parsed.connOpenDesktop === "boolean"
            ? parsed.connOpenDesktop
            : DEFAULT_PREFS.inspectorOpenDesktop,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

type AiVaultDestination =
  | { kind: "scope"; scope: AiVaultScope }
  | { kind: "chat"; chatId: string };

interface PersistedAiSingleTabState {
  tabs: SingleTabRecord<AiVaultDestination>[];
  activeTabId: string | null;
  overviewScope: AiVaultScope;
}

function isValidAiVaultScope(raw: unknown): raw is AiVaultScope {
  if (!raw || typeof raw !== "object") return false;
  const c = raw as Record<string, unknown>;
  if (
    c.kind === "all" ||
    c.kind === "favorites" ||
    c.kind === "unfiled" ||
    c.kind === "topics_hub" ||
    c.kind === "tags_hub" ||
    c.kind === "models_hub"
  ) {
    return true;
  }
  if (c.kind === "folder" && typeof c.folderId === "string" && c.folderId) {
    return true;
  }
  if (
    c.kind === "model" &&
    typeof c.platform === "string" &&
    typeof c.modelName === "string"
  ) {
    return true;
  }
  if (c.kind === "topic" && typeof c.topic === "string") {
    return true;
  }
  if (c.kind === "tag" && typeof c.tag === "string") {
    return true;
  }
  return false;
}

function isValidAiDestination(raw: unknown): raw is AiVaultDestination {
  if (!raw || typeof raw !== "object") return false;
  const c = raw as { kind?: unknown; scope?: unknown; chatId?: unknown };
  if (c.kind === "chat") {
    return typeof c.chatId === "string" && c.chatId.length > 0;
  }
  if (c.kind === "scope") {
    return isValidAiVaultScope(c.scope);
  }
  return false;
}

function isSameAiDestination(a: AiVaultDestination, b: AiVaultDestination): boolean {
  if (a.kind !== b.kind) return false;
  if (a.kind === "chat" && b.kind === "chat") {
    return a.chatId === b.chatId;
  }
  if (a.kind === "scope" && b.kind === "scope") {
    return isSameAiVaultScope(a.scope, b.scope);
  }
  return false;
}

function parseLegacyAiVaultScopeTabKey(rawKey: string): AiVaultScope | null {
  if (!rawKey.startsWith("scope:")) return null;
  const rest = rawKey.slice("scope:".length);
  if (rest === "all" || rest === "favorites" || rest === "unfiled") {
    return { kind: rest };
  }
  if (rest.startsWith("folder:")) {
    const folderId = rest.slice("folder:".length);
    return folderId ? { kind: "folder", folderId } : null;
  }
  if (rest.startsWith("topic:")) {
    const topic = rest.slice("topic:".length);
    return topic ? { kind: "topic", topic } : null;
  }
  if (rest.startsWith("tag:")) {
    const tag = rest.slice("tag:".length);
    return tag ? { kind: "tag", tag } : null;
  }
  if (rest.startsWith("model:")) {
    const body = rest.slice("model:".length);
    const sepIdx = body.indexOf("::");
    if (sepIdx > 0) {
      return {
        kind: "model",
        platform: body.slice(0, sepIdx) as AiPlatform,
        modelName: body.slice(sepIdx + 2),
      };
    }
  }
  return null;
}

function loadPersistedAiSingleTabState(): PersistedAiSingleTabState {
  const defaultTab = createSingleTab<AiVaultDestination>({
    kind: "scope",
    scope: { kind: "all" },
  });
  const fallback: PersistedAiSingleTabState = {
    tabs: [defaultTab],
    activeTabId: defaultTab.id,
    overviewScope: { kind: "all" },
  };

  try {
    const rawV2 = localStorage.getItem(AI_VAULT_SINGLE_TABS_KEY);
    if (rawV2) {
      const parsed = JSON.parse(rawV2) as Partial<PersistedAiSingleTabState>;
      const validTabs: SingleTabRecord<AiVaultDestination>[] = Array.isArray(
        parsed?.tabs,
      )
        ? parsed.tabs
            .map((t): SingleTabRecord<AiVaultDestination> | null => {
              if (!t || typeof t !== "object" || typeof t.id !== "string" || !t.id) {
                return null;
              }
              const history = Array.isArray(t.history)
                ? t.history.filter(isValidAiDestination)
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
            .filter((t): t is SingleTabRecord<AiVaultDestination> => Boolean(t))
        : [];
      const overviewScope = isValidAiVaultScope(parsed?.overviewScope)
        ? parsed.overviewScope
        : { kind: "all" as const };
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

    // One-time migration from legacy v1 prefs
    const rawLegacy = localStorage.getItem(AI_VAULT_PREFS_KEY);
    if (rawLegacy) {
      const parsed = JSON.parse(rawLegacy) as {
        pinnedScopeKeys?: unknown;
        openTabIds?: unknown;
        activeTabKey?: unknown;
        activeTabId?: unknown;
      };
      const migratedTabs: SingleTabRecord<AiVaultDestination>[] = [];
      let migratedActiveId: string | null = null;
      const legacyActive =
        typeof parsed?.activeTabKey === "string"
          ? parsed.activeTabKey
          : typeof parsed?.activeTabId === "string"
            ? parsed.activeTabId
            : null;

      if (Array.isArray(parsed?.pinnedScopeKeys)) {
        for (const key of parsed.pinnedScopeKeys) {
          if (typeof key !== "string") continue;
          const sc = parseLegacyAiVaultScopeTabKey(key);
          if (!sc) continue;
          const tab = createSingleTab<AiVaultDestination>({
            kind: "scope",
            scope: sc,
          });
          migratedTabs.push(tab);
          if (legacyActive === key) migratedActiveId = tab.id;
        }
      }
      if (Array.isArray(parsed?.openTabIds)) {
        for (const id of parsed.openTabIds) {
          if (typeof id !== "string" || !id) continue;
          const tab = createSingleTab<AiVaultDestination>({
            kind: "chat",
            chatId: id,
          });
          migratedTabs.push(tab);
          if (legacyActive === id) migratedActiveId = tab.id;
        }
      }

      if (migratedTabs.length > 0) {
        return {
          tabs: migratedTabs,
          activeTabId: migratedActiveId ?? migratedTabs[0]?.id ?? null,
          overviewScope: { kind: "all" },
        };
      }
    }

    return fallback;
  } catch {
    return fallback;
  }
}

function getScopeLabel(scope: AiVaultScope, folders: AiChatFolder[]): string {
  switch (scope.kind) {
    case "all":
      return "All AI Chats";
    case "favorites":
      return "Favorites";
    case "unfiled":
      return "Unfiled";
    case "folder":
      return folders.find((f) => f.id === scope.folderId)?.name || "Folder";
    case "model":
      return scope.modelName;
    case "topic":
      return `# ${scope.topic}`;
    case "tag":
      return `#${scope.tag}`;
    case "topics_hub":
      return "Topics";
    case "tags_hub":
      return "Tags";
    case "models_hub":
      return "Models";
  }
}

function extractSearchSnippet(
  body: AiChatBodyRecord | undefined,
  query: string,
  searchScope: AiVaultSearchScope,
): string | null {
  const q = query.trim().toLowerCase();
  if (!q || !body) return null;

  const sourceText =
    searchScope === "prompts"
      ? body.searchPromptText || ""
      : searchScope === "replies"
        ? body.searchReplyText || ""
        : body.searchText || "";

  if (!sourceText) return null;
  const idx = sourceText.toLowerCase().indexOf(q);
  if (idx === -1) return null;

  const start = Math.max(0, idx - 42);
  const end = Math.min(sourceText.length, idx + q.length + 78);
  let slice = sourceText.slice(start, end).replace(/\s+/g, " ").trim();
  if (start > 0) slice = `...${slice}`;
  if (end < sourceText.length) slice = `${slice}...`;
  return slice;
}

const HighlightedSnippet: React.FC<{ text: string; query: string }> = ({
  text,
  query,
}) => {
  const q = query.trim();
  if (!q) return <>{text}</>;
  const lower = text.toLowerCase();
  const qLower = q.toLowerCase();
  const idx = lower.indexOf(qLower);
  if (idx === -1) return <>{text}</>;

  const before = text.slice(0, idx);
  const match = text.slice(idx, idx + q.length);
  const after = text.slice(idx + q.length);

  return (
    <>
      {before}
      <mark
        className="rounded px-0.5 font-medium"
        style={{
          backgroundColor: "var(--accent-soft)",
          color: "var(--accent)",
        }}
      >
        {match}
      </mark>
      {after}
    </>
  );
};

interface AiVaultViewProps {
  onJumpToNote?: (noteId: string) => void;
  onJumpToBookLocation?: (bookLink: BookNoteLink) => void;
  aiVaultJumpRequest?: AiVaultJumpRequest | null;
  onOpenContextMenu: (record: ContextMenuRecord, e: React.MouseEvent) => void;
  contextHandlersRef?: React.MutableRefObject<AiVaultContextHandlers | null>;
}

export const AiVaultView: React.FC<AiVaultViewProps> = ({
  onJumpToNote,
  onJumpToBookLocation,
  aiVaultJumpRequest,
  onOpenContextMenu,
  contextHandlersRef,
}) => {
  const {
    workspace,
    pushToast,
    addNotePage,
    addAiChat,
    updateAiChat,
    bulkUpdateAiChats,
    reorderAiChats,
    deleteAiChat,
    addAiChatFolder,
    updateAiChatFolder,
    deleteAiChatFolder,
    reorderAiChatFolders,
    toggleAiChatNoteLink,
    toggleAiChatBookLink,
  } = useWorkspace();

  const chats = useMemo(() => workspace.aiChats ?? [], [workspace.aiChats]);
  const folders = useMemo(
    () => workspace.aiChatFolders ?? [],
    [workspace.aiChatFolders],
  );
  const allNotes = useMemo(
    () => workspace.entries.filter((e) => e.type === "note"),
    [workspace.entries],
  );
  const allBooks = useMemo(() => workspace.books || [], [workspace.books]);

  const [prefs, setPrefs] = useState<AiVaultPrefs>(loadPrefs);
  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;

  const initialTabState = useMemo(loadPersistedAiSingleTabState, []);
  const [tabs, setTabs] = useState<SingleTabRecord<AiVaultDestination>[]>(
    initialTabState.tabs,
  );
  const [activeTabId, setActiveTabId] = useState<string | null>(
    initialTabState.activeTabId,
  );
  const [overviewScope, setOverviewScope] = useState<AiVaultScope>(
    initialTabState.overviewScope,
  );
  const [splitChatId, setSplitChatId] = useState<string | null>(null);
  const [mobileTreeDrawerOpen, setMobileTreeDrawerOpen] = useState(false);
  const [mobileRootPickerOpen, setMobileRootPickerOpen] = useState(false);
  const [newTabHubOpen, setNewTabHubOpen] = useState(false);

  const tabsRef = useRef(tabs);
  tabsRef.current = tabs;
  const activeTabIdRef = useRef(activeTabId);
  activeTabIdRef.current = activeTabId;
  const overviewScopeRef = useRef(overviewScope);
  overviewScopeRef.current = overviewScope;

  const [searchQuery, setSearchQuery] = useState("");
  const [searchScope, setSearchScope] = useState<AiVaultSearchScope>("all");
  const [platformFilter, setPlatformFilter] = useState<AiPlatform | "all">("all");
  const [onlyWithCode, setOnlyWithCode] = useState(false);
  const [onlyAnnotated, setOnlyAnnotated] = useState(false);
  const [viewPopoverOpen, setViewPopoverOpen] = useState(false);
  const viewPopoverRef = useRef<HTMLDivElement | null>(null);

  // Smart Hub (Topics / Tags / Models) split-pane navigation state
  const [hubSearch, setHubSearch] = useState("");
  const [selectedHubTopic, setSelectedHubTopic] = useState<string | null>(null);
  const [selectedHubTag, setSelectedHubTag] = useState<string | null>(null);
  const [selectedHubModelKey, setSelectedHubModelKey] = useState<string | null>(
    null,
  );
  const [hubMobileShowList, setHubMobileShowList] = useState(false);

  const [quickSwitcherOpen, setQuickSwitcherOpen] = useState(false);
  const [focusedRowIndex, setFocusedRowIndex] = useState(-1);

  // Multi-select bulk actions
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const lastSelectedIdRef = useRef<string | null>(null);
  const [bulkAddTagOpen, setBulkAddTagOpen] = useState(false);
  const [bulkTagDraft, setBulkTagDraft] = useState("");

  // Move modal, mobile action sheet & global display modal
  const [moveModalChatIds, setMoveModalChatIds] = useState<string[] | null>(null);
  const [mobileActionChat, setMobileActionChat] = useState<AiChatRecord | null>(null);
  const [globalDisplayOpen, setGlobalDisplayOpen] = useState(false);

  // Drag-to-file folder shelf & sibling reorder drag state
  const [dropTargetFolderId, setDropTargetFolderId] = useState<string | null>(
    null,
  );
  const activeDragChatIdsRef = useRef<string[]>([]);
  const [draggingChatIds, setDraggingChatIds] = useState<Set<string>>(() => new Set());
  const [chatSiblingDropTarget, setChatSiblingDropTarget] = useState<{
    chatId: string;
    position: "before" | "after";
  } | null>(null);
  const [touchGripDragState, setTouchGripDragState] = useState<{
    chatIds: string[];
    label: string;
    clientX: number;
    clientY: number;
    hoverFolderId: string | null;
    hoverSibling: { chatId: string; position: "before" | "after" } | null;
  } | null>(null);
  const touchLongPressTimerRef = useRef<number | null>(null);
  const touchLongPressStartRef = useRef<{ x: number; y: number } | null>(null);

  // Local IndexedDB bodies cache for full-text search & split preview
  const [bodiesById, setBodiesById] = useState<Map<string, AiChatBodyRecord>>(
    () => new Map(),
  );

  // Split preview selection
  const [previewChatId, setPreviewChatId] = useState<string | null>(null);
  const [previewBody, setPreviewBody] = useState<AiChatBodyRecord | null>(null);

  const turnHandlersRef = useRef<Partial<AiVaultContextHandlers> | null>(null);

  // Importer / Append / Reimport state
  const [importModalState, setImportModalState] = useState<{
    open: boolean;
    mode?: "paste" | "file";
    pasteText?: string;
    files?: File[];
  }>({ open: false });
  const [reimportChat, setReimportChat] = useState<AiChatRecord | null>(null);
  const [appendChat, setAppendChat] = useState<AiChatRecord | null>(null);
  const [homeFileDragActive, setHomeFileDragActive] = useState(false);

  const [folderModal, setFolderModal] = useState<{
    mode: "create" | "edit";
    parentId: string | null;
    folder?: AiChatFolder;
    name: string;
    icon: string;
  } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<
    | { kind: "chat"; chat: AiChatRecord }
    | { kind: "folder"; folder: AiChatFolder }
    | { kind: "bulk_chats"; chatIds: string[] }
    | null
  >(null);

  const updatePrefs = useCallback(
    (patch: Partial<AiVaultPrefs> | ((prev: AiVaultPrefs) => AiVaultPrefs)) => {
      setPrefs((prev) => {
        const next =
          typeof patch === "function" ? patch(prev) : { ...prev, ...patch };
        try {
          localStorage.setItem(AI_VAULT_PREFS_KEY, JSON.stringify(next));
        } catch {
          // ignore storage quota errors
        }
        return next;
      });
    },
    [],
  );

  // Persist single tabs state
  useEffect(() => {
    try {
      const payload: PersistedAiSingleTabState = {
        tabs,
        activeTabId,
        overviewScope,
      };
      localStorage.setItem(AI_VAULT_SINGLE_TABS_KEY, JSON.stringify(payload));
    } catch {
      // ignore storage quota errors
    }
  }, [tabs, activeTabId, overviewScope]);

  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window !== "undefined" ? window.innerWidth >= 1024 : true,
  );

  // Close mobile tree drawer if viewport grows to desktop
  useEffect(() => {
    if (
      typeof window === "undefined" ||
      typeof window.matchMedia !== "function"
    ) {
      return;
    }
    const mq = window.matchMedia("(min-width: 1024px)");
    const handleChange = () => {
      setIsDesktop(mq.matches);
      if (mq.matches) {
        setMobileTreeDrawerOpen(false);
        setMobileRootPickerOpen(false);
      }
    };
    handleChange();
    mq.addEventListener("change", handleChange);
    return () => mq.removeEventListener("change", handleChange);
  }, []);

  const refreshBodiesCache = useCallback(async () => {
    const all = await aiVaultDb.getAllBodies();
    const map = new Map<string, AiChatBodyRecord>();
    for (const b of all) map.set(b.chatId, b);
    setBodiesById(map);
  }, []);

  useEffect(() => {
    if (searchQuery.trim() || prefs.displayMode === "split") {
      void refreshBodiesCache();
    }
  }, [searchQuery, prefs.displayMode, refreshBodiesCache]);

  useEffect(() => {
    const onBodyChange = () => {
      if (searchQuery.trim() || prefs.displayMode === "split") {
        void refreshBodiesCache();
      }
    };
    window.addEventListener(AI_VAULT_BODY_CHANGE_EVENT, onBodyChange);
    return () =>
      window.removeEventListener(AI_VAULT_BODY_CHANGE_EVENT, onBodyChange);
  }, [searchQuery, prefs.displayMode, refreshBodiesCache]);

  // Sync global Reader Display modal changes with prefs.displayPrefs
  useEffect(() => {
    const onDisplaySync = (e: Event) => {
      const detail = (e as CustomEvent<ReaderDisplayPrefs>).detail;
      if (detail) {
        updatePrefs({ displayPrefs: detail });
      }
    };
    window.addEventListener(AI_VAULT_DISPLAY_PREFS_SYNC_EVENT, onDisplaySync);
    return () =>
      window.removeEventListener(
        AI_VAULT_DISPLAY_PREFS_SYNC_EVENT,
        onDisplaySync,
      );
  }, [updatePrefs]);

  // Dismiss unified view popover on outside click / Escape
  useEffect(() => {
    if (!viewPopoverOpen) return;
    const onDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node;
      if (
        viewPopoverRef.current &&
        !viewPopoverRef.current.contains(target)
      ) {
        setViewPopoverOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setViewPopoverOpen(false);
      }
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("touchstart", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("touchstart", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [viewPopoverOpen]);

  const chatById = useMemo(() => new Map(chats.map((c) => [c.id, c])), [chats]);
  const folderById = useMemo(
    () => new Map(folders.map((f) => [f.id, f])),
    [folders],
  );

  // Reconcile single tabs & split pane with live chats/folders
  useEffect(() => {
    const isDestValid = (dest: AiVaultDestination): boolean => {
      if (dest.kind === "chat") return chatById.has(dest.chatId);
      if (dest.scope.kind === "folder") {
        return folderById.has(dest.scope.folderId);
      }
      return true;
    };

    if (
      overviewScope.kind === "folder" &&
      !folderById.has(overviewScope.folderId)
    ) {
      setOverviewScope({ kind: "all" });
    }

    setTabs((prev) => {
      let changed = false;
      const next: SingleTabRecord<AiVaultDestination>[] = [];
      for (const tab of prev) {
        const filteredHistory: AiVaultDestination[] = [];
        let removedBeforeOrAtIdx = 0;
        tab.history.forEach((entry, idx) => {
          if (isDestValid(entry)) {
            filteredHistory.push(entry);
          } else {
            changed = true;
            if (idx <= tab.historyIndex) removedBeforeOrAtIdx += 1;
          }
        });
        if (filteredHistory.length === 0) {
          changed = true;
          continue;
        }
        const nextIdx = Math.max(
          0,
          Math.min(
            tab.historyIndex - removedBeforeOrAtIdx,
            filteredHistory.length - 1,
          ),
        );
        if (nextIdx !== tab.historyIndex) changed = true;
        next.push({
          ...tab,
          history: filteredHistory,
          historyIndex: nextIdx,
        });
      }
      return changed ? next : prev;
    });
  }, [chatById, folderById, overviewScope]);

  useEffect(() => {
    if (tabs.length === 0) {
      if (activeTabId !== null) setActiveTabId(null);
      return;
    }
    if (!activeTabId || !tabs.some((t) => t.id === activeTabId)) {
      setActiveTabId(tabs[tabs.length - 1].id);
    }
  }, [tabs, activeTabId]);

  const activeTab = useMemo(() => {
    if (tabs.length === 0) return null;
    return tabs.find((t) => t.id === activeTabId) ?? tabs[0] ?? null;
  }, [tabs, activeTabId]);

  const activeDest = useMemo(
    () => getActiveDestination(activeTab),
    [activeTab],
  );

  const activeChat = useMemo(() => {
    if (!activeDest || activeDest.kind !== "chat") return null;
    return chatById.get(activeDest.chatId) ?? null;
  }, [activeDest, chatById]);

  const splitChat = useMemo(() => {
    if (!activeChat || !splitChatId || splitChatId === activeChat.id) {
      return null;
    }
    return chatById.get(splitChatId) ?? null;
  }, [activeChat, splitChatId, chatById]);

  useEffect(() => {
    if (splitChatId && !chatById.has(splitChatId)) {
      setSplitChatId(null);
    }
  }, [splitChatId, chatById]);

  const hasOpenTabs = tabs.length > 0;
  const showMobileRootPicker = !isDesktop && hasOpenTabs && mobileRootPickerOpen;
  const showEmptyPicker = !hasOpenTabs || showMobileRootPicker;

  const displayScope = useMemo<AiVaultScope>(() => {
    if (activeDest?.kind === "scope") {
      if (
        activeDest.scope.kind === "folder" &&
        !folderById.has(activeDest.scope.folderId)
      ) {
        return { kind: "all" };
      }
      return activeDest.scope;
    }
    if (activeTab === null) {
      if (
        overviewScope.kind === "folder" &&
        !folderById.has(overviewScope.folderId)
      ) {
        return { kind: "all" };
      }
      return overviewScope;
    }
    if (activeChat?.folderId && folderById.has(activeChat.folderId)) {
      return { kind: "folder", folderId: activeChat.folderId };
    }
    return { kind: "all" };
  }, [activeDest, activeTab, overviewScope, activeChat, folderById]);

  const canGoBack = canTabGoBack(activeTab);
  const canGoForward = canTabGoForward(activeTab);

  const handleGoBack = useCallback(() => {
    if (!activeTab || !canTabGoBack(activeTab)) return;
    setTabs((prev) =>
      prev.map((t) => (t.id === activeTab.id ? stepTabHistory(t, -1) : t)),
    );
  }, [activeTab]);

  const handleGoForward = useCallback(() => {
    if (!activeTab || !canTabGoForward(activeTab)) return;
    setTabs((prev) =>
      prev.map((t) => (t.id === activeTab.id ? stepTabHistory(t, 1) : t)),
    );
  }, [activeTab]);

  // Auto-expand ancestor folders when active conversation tab changes
  useEffect(() => {
    if (!activeChat?.folderId) return;
    const ancestors = getAiFolderBreadcrumb(folders, activeChat.folderId);
    if (ancestors.length === 0) return;
    updatePrefs((prev) => {
      let changed = false;
      const nextExpanded = { ...prev.expandedFolders };
      for (const f of ancestors) {
        if (nextExpanded[f.id] === false) {
          nextExpanded[f.id] = true;
          changed = true;
        }
      }
      return changed ? { ...prev, expandedFolders: nextExpanded } : prev;
    });
  }, [activeChat?.id, activeChat?.folderId, folders, updatePrefs]);

  // Reset multi-select when changing canvas scope
  useEffect(() => {
    setSelectionMode(false);
    setSelectedIds(new Set());
    lastSelectedIdRef.current = null;
    setFocusedRowIndex(-1);
  }, [displayScope]);

  // Global Ctrl+K / Cmd+K Quick Switcher and Ctrl+T / Cmd+T New Tab Hub shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setQuickSwitcherOpen((o) => !o);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "t") {
        e.preventDefault();
        setNewTabHubOpen(true);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const navigateAiTab = useCallback(
    (
      destination: AiVaultDestination,
      options?: { newTab?: boolean; activate?: boolean },
    ) => {
      if (destination.kind === "scope") {
        setSplitChatId((prev) =>
          options?.newTab && !(options?.activate ?? true) ? prev : null,
        );
      }

      const currTabs = tabsRef.current;
      const currActiveId = activeTabIdRef.current;

      if (options?.newTab) {
        const nextTab = createSingleTab(destination);
        const shouldActivate = options.activate ?? true;
        setTabs((prev) => [...prev, nextTab]);
        if (shouldActivate) {
          setMobileRootPickerOpen(false);
          setActiveTabId(nextTab.id);
          if (destination.kind === "scope") {
            setSplitChatId(null);
          }
        } else {
          pushToast("Opened in background tab", "neutral");
        }
        return;
      }

      if (currTabs.length === 0) {
        const firstTab = createSingleTab(destination);
        setMobileRootPickerOpen(false);
        setTabs([firstTab]);
        setActiveTabId(firstTab.id);
        if (destination.kind === "scope") {
          setSplitChatId(null);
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
            ? pushDestinationToTab(tab, destination, isSameAiDestination)
            : tab,
        ),
      );
      setMobileRootPickerOpen(false);
      setActiveTabId(targetTabId);
      if (destination.kind === "scope") {
        setSplitChatId(null);
      }
    },
    [pushToast],
  );

  const openChatTab = useCallback(
    (chatId: string, options?: { newTab?: boolean; activate?: boolean }) => {
      if (!chatById.has(chatId)) return;
      navigateAiTab(
        { kind: "chat", chatId },
        {
          newTab: options?.newTab,
          activate: options?.newTab ? (options.activate ?? false) : true,
        },
      );
    },
    [chatById, navigateAiTab],
  );

  const handleSelectScope = useCallback(
    (nextScope: AiVaultScope, options?: { newTab?: boolean; activate?: boolean }) => {
      navigateAiTab(
        { kind: "scope", scope: nextScope },
        {
          newTab: options?.newTab,
          activate: options?.activate ?? true,
        },
      );
    },
    [navigateAiTab],
  );

  useBackHandler(viewPopoverOpen, BACK_PRIORITY.POPOVER, () => {
    setViewPopoverOpen(false);
  });
  useBackHandler(Boolean(mobileActionChat), BACK_PRIORITY.POPOVER, () => {
    setMobileActionChat(null);
  });
  useBackHandler(Boolean(moveModalChatIds), BACK_PRIORITY.MODAL, () => {
    setMoveModalChatIds(null);
  });
  useBackHandler(globalDisplayOpen, BACK_PRIORITY.MODAL, () => {
    setGlobalDisplayOpen(false);
  });
  useBackHandler(Boolean(confirmDelete), BACK_PRIORITY.CONFIRM, () => {
    setConfirmDelete(null);
  });
  useBackHandler(importModalState.open, BACK_PRIORITY.MODAL, () => {
    setImportModalState({ open: false });
  });
  useBackHandler(Boolean(reimportChat), BACK_PRIORITY.MODAL, () => {
    setReimportChat(null);
  });
  useBackHandler(Boolean(appendChat), BACK_PRIORITY.MODAL, () => {
    setAppendChat(null);
  });
  useBackHandler(Boolean(folderModal), BACK_PRIORITY.MODAL, () => {
    setFolderModal(null);
  });
  useBackHandler(quickSwitcherOpen, BACK_PRIORITY.MODAL, () => {
    setQuickSwitcherOpen(false);
  });
  useBackHandler(newTabHubOpen, BACK_PRIORITY.MODAL, () => {
    setNewTabHubOpen(false);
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

  const handleCloseTab = useCallback((tabId: string) => {
    const closingTab = tabsRef.current.find((t) => t.id === tabId);
    const closingDest = getActiveDestination(closingTab);
    if (closingDest?.kind === "chat") {
      setSplitChatId((prev) => (prev === closingDest.chatId ? null : prev));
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
        if (!fallback) {
          setSplitChatId(null);
        }
      }
      return next;
    });
  }, []);

  const handleCloseOtherTabs = useCallback((keepTabId: string) => {
    setSplitChatId(null);
    setTabs((prev) => prev.filter((t) => t.id === keepTabId));
    setActiveTabId(keepTabId);
  }, []);

  const handleCloseAllTabs = useCallback(() => {
    setSplitChatId(null);
    setMobileRootPickerOpen(false);
    setTabs([]);
    setActiveTabId(null);
    setOverviewScope({ kind: "all" });
  }, []);

  const handleDuplicateTab = useCallback((tabId: string) => {
    setTabs((prev) => {
      const idx = prev.findIndex((t) => t.id === tabId);
      if (idx === -1) return prev;
      const src = prev[idx];
      const copy: SingleTabRecord<AiVaultDestination> = {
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

  const handleSelectSplitChat = useCallback(
    (targetChatId: string) => {
      if (!chatById.has(targetChatId)) return;
      if (activeChat?.id === targetChatId) {
        pushToast("Pick a different conversation for the right split pane", "neutral");
        return;
      }
      setSplitChatId(targetChatId);
    },
    [chatById, activeChat?.id, pushToast],
  );

  const handleToggleSplitTab = useCallback(
    (tabId: string) => {
      const targetTab = tabsRef.current.find((t) => t.id === tabId);
      const dest = getActiveDestination(targetTab);
      if (!dest || dest.kind !== "chat") {
        pushToast("Select a conversation tab to compare side by side", "neutral");
        return;
      }
      if (splitChatId === dest.chatId) {
        setSplitChatId(null);
        return;
      }
      if (!activeChat) {
        setActiveTabId(tabId);
        setSplitChatId(null);
        return;
      }
      if (dest.chatId === activeChat.id) {
        setSplitChatId(null);
        return;
      }
      setSplitChatId(dest.chatId);
    },
    [splitChatId, activeChat, pushToast],
  );

  const handleToggleSplitChat = useCallback(
    (targetChatId?: string) => {
      if (!targetChatId) {
        setSplitChatId(null);
        return;
      }
      if (splitChatId === targetChatId) {
        setSplitChatId(null);
        return;
      }
      if (activeChat && activeChat.id !== targetChatId) {
        setSplitChatId(targetChatId);
        return;
      }
      openChatTab(targetChatId, { newTab: false, activate: true });
    },
    [splitChatId, activeChat, openChatTab],
  );

  useEffect(() => {
    if (!aiVaultJumpRequest) return;
    if (chatById.has(aiVaultJumpRequest.chatId)) {
      openChatTab(aiVaultJumpRequest.chatId, {
        newTab: tabsRef.current.length > 0,
        activate: true,
      });
      if (aiVaultJumpRequest.turnId) {
        focusAndPulseSearchTarget(
          aiVaultJumpRequest.turnId,
          "data-ai-turn-id",
        );
      }
    }
  }, [aiVaultJumpRequest, chatById, openChatTab]);

  useEffect(() => {
    const applyJump = (payload: DomainJumpPayload | null) => {
      if (!payload || payload.viewId !== "ai-vault") return;
      if (payload.sourceKind === "ai_folder") {
        handleSelectScope({
          kind: "folder",
          folderId: payload.folderId || payload.sourceId,
        });
      }
    };
    applyJump(consumePendingDomainJump("ai-vault"));
    const onJump = () => applyJump(consumePendingDomainJump("ai-vault"));
    window.addEventListener(DOMAIN_JUMP_EVENT, onJump);
    return () => window.removeEventListener(DOMAIN_JUMP_EVENT, onJump);
  }, [handleSelectScope]);

  // Global Cmd/Ctrl+V clipboard paste on AI Vault Home -> open importer pre-populated
  useEffect(() => {
    if (
      activeChat ||
      importModalState.open ||
      folderModal ||
      confirmDelete ||
      quickSwitcherOpen
    ) {
      return;
    }
    const handleGlobalPaste = (e: ClipboardEvent) => {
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
      const files = e.clipboardData?.files
        ? (Array.from(e.clipboardData.files) as File[]).filter((f) =>
            /\.(md|markdown|txt|json)$/i.test(f.name),
          )
        : [];
      if (files.length > 0) {
        e.preventDefault();
        setReimportChat(null);
        setAppendChat(null);
        setImportModalState({ open: true, mode: "file", files });
        return;
      }
      const text = e.clipboardData?.getData("text/plain")?.trim() || "";
      if (text.length >= 4) {
        e.preventDefault();
        setReimportChat(null);
        setAppendChat(null);
        setImportModalState({ open: true, mode: "paste", pasteText: text });
      }
    };
    window.addEventListener("paste", handleGlobalPaste);
    return () => window.removeEventListener("paste", handleGlobalPaste);
  }, [
    activeChat,
    importModalState.open,
    folderModal,
    confirmDelete,
    quickSwitcherOpen,
  ]);

  // Zero-friction blank draft thread creation
  const handleCreateBlankChatInFolder = useCallback(
    async (explicitFolderId?: string | null) => {
      const today = new Date().toISOString().slice(0, 10);
      const targetFolderId =
        explicitFolderId !== undefined
          ? explicitFolderId
          : displayScope.kind === "folder"
            ? displayScope.folderId
            : null;
      let prefillPlatform: AiPlatform = "chatgpt";
      let prefillModel = "";
      let prefillTopic = displayScope.kind === "topic" ? displayScope.topic : "";
      let prefillTags: string[] =
        displayScope.kind === "tag" ? [displayScope.tag] : [];

      if (displayScope.kind === "topics_hub" && selectedHubTopic) {
        prefillTopic = selectedHubTopic;
      } else if (displayScope.kind === "tags_hub" && selectedHubTag) {
        prefillTags = [selectedHubTag];
      } else if (displayScope.kind === "models_hub" && selectedHubModelKey) {
        const sep = selectedHubModelKey.indexOf("::");
        if (sep > 0) {
          prefillPlatform = selectedHubModelKey.slice(0, sep) as AiPlatform;
          prefillModel = selectedHubModelKey.slice(sep + 2);
        }
      } else if (displayScope.kind === "model") {
        prefillPlatform = displayScope.platform;
        prefillModel = displayScope.modelName;
      }

      const created = addAiChat({
        title: "Untitled AI Chat",
        platform: prefillPlatform,
        model: prefillModel,
        topic: prefillTopic,
        folderId: targetFolderId,
        tags: prefillTags,
        favorite: displayScope.kind === "favorites",
        sourceUrl: "",
        chatDate: today,
        turnCount: 0,
        annotationCount: 0,
        hasCode: false,
        previewPrompt: "",
        linkedNoteIds: [],
        linkedBookIds: [],
      });
      await aiVaultDb.saveBody({
        chatId: created.id,
        turns: [],
        annotations: [],
        searchText: "",
        searchPromptText: "",
        searchReplyText: "",
        updatedAt: created.updatedAt,
      });
      emitSyncBodyDirty("ai", created.id);
      openChatTab(created.id, { activate: true });
    },
    [
      addAiChat,
      displayScope,
      openChatTab,
      selectedHubTopic,
      selectedHubTag,
      selectedHubModelKey,
    ],
  );

  const handleCreateBlankChat = useCallback(
    () => handleCreateBlankChatInFolder(),
    [handleCreateBlankChatInFolder],
  );

  const openImportModal = useCallback(
    (opts?: {
      mode?: "paste" | "file";
      pasteText?: string;
      files?: File[];
    }) => {
      setReimportChat(null);
      setAppendChat(null);
      setImportModalState({
        open: true,
        mode: opts?.mode ?? "paste",
        pasteText: opts?.pasteText,
        files: opts?.files,
      });
    },
    [],
  );

  const scopeTitle = useMemo(
    () => getScopeLabel(displayScope, folders),
    [displayScope, folders],
  );

  const scopeFolderBreadcrumb = useMemo(() => {
    if (displayScope.kind !== "folder") return [];
    return getAiFolderBreadcrumb(folders, displayScope.folderId);
  }, [displayScope, folders]);

  // Folder Cards Shelf stats & matching folders
  const folderStatsById = useMemo(() => {
    const map = new Map<
      string,
      { recursiveCount: number; directCount: number; subfolderCount: number; latestDate: string | null }
    >();
    const childCounts = new Map<string, number>();
    for (const f of folders) {
      if (f.parentId) {
        childCounts.set(f.parentId, (childCounts.get(f.parentId) || 0) + 1);
      }
    }
    for (const f of folders) {
      const descIds = getAiFolderDescendantIds(folders, f.id);
      let recursiveCount = 0;
      let directCount = 0;
      let latest: string | null = null;
      for (const c of chats) {
        if (c.folderId && descIds.has(c.folderId)) {
          recursiveCount += 1;
          if (c.folderId === f.id) directCount += 1;
          const d = c.updatedAt || c.chatDate || c.createdAt;
          if (!latest || d > latest) latest = d;
        }
      }
      map.set(f.id, {
        recursiveCount,
        directCount,
        subfolderCount: childCounts.get(f.id) || 0,
        latestDate: latest,
      });
    }
    return map;
  }, [folders, chats]);

  const folderShelfItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const sortFolders = (arr: AiChatFolder[]) =>
      [...arr].sort(
        (a, b) =>
          (a.sortOrder ?? 0) - (b.sortOrder ?? 0) ||
          a.name.localeCompare(b.name),
      );

    if (q) {
      return sortFolders(
        folders.filter((f) => {
          const crumb = getAiFolderBreadcrumb(folders, f.id)
            .map((x) => x.name)
            .join(" / ")
            .toLowerCase();
          return f.name.toLowerCase().includes(q) || crumb.includes(q);
        }),
      );
    }

    if (displayScope.kind === "all") {
      return sortFolders(folders.filter((f) => !f.parentId));
    }

    if (displayScope.kind === "folder") {
      return sortFolders(
        folders.filter((f) => f.parentId === displayScope.folderId),
      );
    }

    return [];
  }, [folders, displayScope, searchQuery]);

  const allVaultTags = useMemo<VaultTagOption[]>(() => {
    const map = new Map<string, number>();
    for (const c of chats) {
      for (const raw of c.tags || []) {
        const tag = raw.trim();
        if (!tag) continue;
        map.set(tag, (map.get(tag) || 0) + 1);
      }
    }
    return Array.from(map.entries())
      .map(([tag, count]) => ({ tag, count }))
      .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
  }, [chats]);

  const hubTopics = useMemo<AiVaultHubEntry[]>(() => {
    const map = new Map<string, { count: number; turnCount: number }>();
    for (const c of chats) {
      const topic = (c.topic || "").trim();
      if (!topic) continue;
      const cur = map.get(topic);
      if (cur) {
        cur.count += 1;
        cur.turnCount += c.turnCount || 0;
      } else {
        map.set(topic, { count: 1, turnCount: c.turnCount || 0 });
      }
    }
    return Array.from(map.entries())
      .map(([topic, stats]) => ({
        key: topic,
        label: topic,
        count: stats.count,
        turnCount: stats.turnCount,
      }))
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
  }, [chats]);

  const hubTags = useMemo<AiVaultHubEntry[]>(() => {
    const map = new Map<string, { count: number; turnCount: number }>();
    for (const c of chats) {
      for (const raw of c.tags || []) {
        const tag = raw.trim();
        if (!tag) continue;
        const cur = map.get(tag);
        if (cur) {
          cur.count += 1;
          cur.turnCount += c.turnCount || 0;
        } else {
          map.set(tag, { count: 1, turnCount: c.turnCount || 0 });
        }
      }
    }
    return Array.from(map.entries())
      .map(([tag, stats]) => ({
        key: tag,
        label: tag,
        count: stats.count,
        turnCount: stats.turnCount,
      }))
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
  }, [chats]);

  const hubModels = useMemo<AiVaultHubEntry[]>(() => {
    const map = new Map<
      string,
      {
        platform: AiPlatform;
        modelName: string;
        count: number;
        turnCount: number;
      }
    >();
    for (const c of chats) {
      const modelName =
        (c.model || "").trim() || AI_PLATFORM_META[c.platform].label;
      const key = `${c.platform}::${modelName}`;
      const cur = map.get(key);
      if (cur) {
        cur.count += 1;
        cur.turnCount += c.turnCount || 0;
      } else {
        map.set(key, {
          platform: c.platform,
          modelName,
          count: 1,
          turnCount: c.turnCount || 0,
        });
      }
    }
    return Array.from(map.entries())
      .map(([key, info]) => ({
        key,
        label: info.modelName,
        count: info.count,
        turnCount: info.turnCount,
        platform: info.platform,
        platformLabel: AI_PLATFORM_META[info.platform].label,
      }))
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
  }, [chats]);

  const activeHubKind: AiVaultHubKind | null =
    displayScope.kind === "topics_hub"
      ? "topics"
      : displayScope.kind === "tags_hub"
        ? "tags"
        : displayScope.kind === "models_hub"
          ? "models"
          : null;
  const isHubScope = activeHubKind !== null;

  const activeHubEntries = useMemo(() => {
    if (activeHubKind === "topics") return hubTopics;
    if (activeHubKind === "tags") return hubTags;
    if (activeHubKind === "models") return hubModels;
    return [];
  }, [activeHubKind, hubTopics, hubTags, hubModels]);

  const activeHubSelectedKey =
    activeHubKind === "topics"
      ? selectedHubTopic
      : activeHubKind === "tags"
        ? selectedHubTag
        : activeHubKind === "models"
          ? selectedHubModelKey
          : null;

  const activeHubSelectedEntry = useMemo(
    () =>
      activeHubSelectedKey
        ? activeHubEntries.find((e) => e.key === activeHubSelectedKey) ?? null
        : null,
    [activeHubEntries, activeHubSelectedKey],
  );

  const hubTotalChatsCount = useMemo(() => {
    if (activeHubKind === "topics") {
      return chats.filter((c) => Boolean((c.topic || "").trim())).length;
    }
    if (activeHubKind === "tags") {
      return chats.filter((c) => (c.tags || []).some((t) => Boolean(t.trim()))).length;
    }
    return chats.length;
  }, [activeHubKind, chats]);

  // Reset hub mobile drill-down and search when switching smart hub kind
  useEffect(() => {
    setHubSearch("");
    setHubMobileShowList(false);
  }, [activeHubKind]);

  // Auto-clear selected hub entry if it no longer exists
  useEffect(() => {
    if (selectedHubTopic && !hubTopics.some((e) => e.key === selectedHubTopic)) {
      setSelectedHubTopic(null);
    }
  }, [selectedHubTopic, hubTopics]);

  useEffect(() => {
    if (selectedHubTag && !hubTags.some((e) => e.key === selectedHubTag)) {
      setSelectedHubTag(null);
    }
  }, [selectedHubTag, hubTags]);

  useEffect(() => {
    if (
      selectedHubModelKey &&
      !hubModels.some((e) => e.key === selectedHubModelKey)
    ) {
      setSelectedHubModelKey(null);
    }
  }, [selectedHubModelKey, hubModels]);

  const handleSelectHubEntry = useCallback(
    (key: string | null) => {
      if (activeHubKind === "topics") setSelectedHubTopic(key);
      else if (activeHubKind === "tags") setSelectedHubTag(key);
      else if (activeHubKind === "models") setSelectedHubModelKey(key);
      setHubMobileShowList(true);
    },
    [activeHubKind],
  );

  const filteredChats = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const folderIdsInScope =
      displayScope.kind === "folder"
        ? prefs.folderIncludeNested
          ? getAiFolderDescendantIds(folders, displayScope.folderId)
          : new Set([displayScope.folderId])
        : null;

    const list = chats.filter((chat) => {
      if (displayScope.kind === "favorites" && !chat.favorite) return false;
      if (displayScope.kind === "unfiled" && chat.folderId) return false;
      if (
        displayScope.kind === "folder" &&
        folderIdsInScope &&
        (!chat.folderId || !folderIdsInScope.has(chat.folderId))
      ) {
        return false;
      }
      if (displayScope.kind === "model") {
        const chatModel =
          (chat.model || "").trim() || AI_PLATFORM_META[chat.platform].label;
        if (
          chat.platform !== displayScope.platform ||
          chatModel !== displayScope.modelName
        ) {
          return false;
        }
      }
      if (
        displayScope.kind === "topic" &&
        (chat.topic || "").trim() !== displayScope.topic
      ) {
        return false;
      }
      if (
        displayScope.kind === "tag" &&
        !(chat.tags || []).includes(displayScope.tag)
      ) {
        return false;
      }
      if (displayScope.kind === "topics_hub") {
        const topic = (chat.topic || "").trim();
        if (selectedHubTopic) {
          if (topic !== selectedHubTopic) return false;
        } else if (!topic) {
          return false;
        }
      }
      if (displayScope.kind === "tags_hub") {
        const cleanTags = (chat.tags || []).map((t) => t.trim()).filter(Boolean);
        if (selectedHubTag) {
          if (!cleanTags.includes(selectedHubTag)) return false;
        } else if (cleanTags.length === 0) {
          return false;
        }
      }
      if (displayScope.kind === "models_hub" && selectedHubModelKey) {
        const chatModel =
          (chat.model || "").trim() || AI_PLATFORM_META[chat.platform].label;
        const chatModelKey = `${chat.platform}::${chatModel}`;
        if (chatModelKey !== selectedHubModelKey) return false;
      }

      if (platformFilter !== "all" && chat.platform !== platformFilter) {
        return false;
      }
      if (onlyWithCode && !chat.hasCode) return false;
      if (onlyAnnotated && chat.annotationCount === 0) return false;

      if (q) {
        const body = bodiesById.get(chat.id);
        const metaMatch = [
          chat.title,
          chat.model,
          chat.topic || "",
          chat.tags.join(" "),
          chat.previewPrompt || "",
        ]
          .join(" ")
          .toLowerCase()
          .includes(q);

        if (searchScope === "prompts") {
          const promptHit = body?.searchPromptText?.includes(q);
          if (!promptHit && !metaMatch) return false;
        } else if (searchScope === "replies") {
          const replyHit = body?.searchReplyText?.includes(q);
          if (!replyHit && !metaMatch) return false;
        } else {
          const bodyHit = body?.searchText?.includes(q);
          if (!bodyHit && !metaMatch) return false;
        }
      }

      return true;
    });

    const sorted = [...list];
    const dirMul = prefs.sortDir === "asc" ? 1 : -1;
    sorted.sort((a, b) => {
      if (prefs.sortKey === "custom") {
        const aHas = typeof a.sortOrder === "number";
        const bHas = typeof b.sortOrder === "number";
        if (aHas && bHas && a.sortOrder !== b.sortOrder) {
          return ((a.sortOrder as number) - (b.sortOrder as number)) * dirMul;
        }
        if (aHas !== bHas) return aHas ? -1 : 1;
        return (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt);
      }
      if (prefs.sortKey === "title") {
        return (a.title || "").localeCompare(b.title || "") * dirMul;
      }
      if (prefs.sortKey === "turns") {
        return ((a.turnCount || 0) - (b.turnCount || 0)) * dirMul;
      }
      if (prefs.sortKey === "chatDate") {
        return (
          (a.chatDate || a.createdAt).localeCompare(b.chatDate || b.createdAt) *
          dirMul
        );
      }
      return (
        (a.updatedAt || a.createdAt).localeCompare(b.updatedAt || b.createdAt) *
        dirMul
      );
    });
    return sorted;
  }, [
    chats,
    folders,
    displayScope,
    selectedHubTopic,
    selectedHubTag,
    selectedHubModelKey,
    prefs.folderIncludeNested,
    platformFilter,
    onlyWithCode,
    onlyAnnotated,
    searchQuery,
    searchScope,
    bodiesById,
    prefs.sortKey,
    prefs.sortDir,
  ]);

  // Double Grouping (1st-tier -> 2nd-tier nested elevated cards) for Grid & Quiet Ledger views
  const nestedGroupedChats = useMemo(() => {
    if (prefs.groupBy === "none") return null;
    const todayKey = getTodayKey();
    const yesterdayKey = addDaysToKey(todayKey, -1);
    const weekAgoKey = addDaysToKey(todayKey, -7);

    const resolveBucket = (
      field: AiVaultGroupBy,
      c: AiChatRecord,
    ): { key: string; label: string; isMissing: boolean } => {
      switch (field) {
        case "date": {
          const dk = toLocalDateKey(c.chatDate || c.createdAt);
          if (dk >= todayKey) return { key: "date:today", label: "Today", isMissing: false };
          if (dk >= yesterdayKey) return { key: "date:yesterday", label: "Yesterday", isMissing: false };
          if (dk >= weekAgoKey) return { key: "date:week", label: "Last 7 Days", isMissing: false };
          return { key: "date:earlier", label: "Earlier", isMissing: false };
        }
        case "folder": {
          if (!c.folderId) {
            return { key: "folder:__unfiled__", label: "Unfiled", isMissing: true };
          }
          const fname =
            getAiFolderBreadcrumb(folders, c.folderId)
              .map((f) => f.name)
              .join(" / ") || "Unfiled";
          return {
            key: `folder:${c.folderId}`,
            label: fname,
            isMissing: fname === "Unfiled",
          };
        }
        case "platform": {
          const pLabel = AI_PLATFORM_META[c.platform]?.label || "Other";
          return { key: `platform:${c.platform}`, label: pLabel, isMissing: false };
        }
        case "model": {
          const rawModel = (c.model || "").trim();
          if (!rawModel) {
            const pLabel = AI_PLATFORM_META[c.platform]?.label || "Other";
            return { key: `model:__unspecified__`, label: pLabel, isMissing: true };
          }
          return { key: `model:${rawModel.toLowerCase()}`, label: rawModel, isMissing: false };
        }
        case "topic": {
          const topic = (c.topic || "").trim();
          if (!topic) return { key: "topic:__none__", label: "No Topic", isMissing: true };
          return { key: `topic:${topic.toLowerCase()}`, label: topic, isMissing: false };
        }
        case "tag": {
          const primary = c.tags?.[0]?.trim();
          if (!primary) return { key: "tag:__none__", label: "Untagged", isMissing: true };
          return { key: `tag:${primary.toLowerCase()}`, label: `#${primary}`, isMissing: false };
        }
        case "favorites": {
          return c.favorite
            ? { key: "fav:yes", label: "Favorites", isMissing: false }
            : { key: "fav:no", label: "Regular", isMissing: false };
        }
        default:
          return { key: "none", label: "All", isMissing: true };
      }
    };

    const effectiveThenBy =
      prefs.thenBy !== "none" && prefs.thenBy !== prefs.groupBy
        ? prefs.thenBy
        : "none";

    const outerMap = new Map<
      string,
      { key: string; label: string; items: AiChatRecord[] }
    >();

    for (const c of filteredChats) {
      const outer = resolveBucket(prefs.groupBy, c);
      const existing = outerMap.get(outer.key);
      if (existing) {
        existing.items.push(c);
      } else {
        outerMap.set(outer.key, {
          key: outer.key,
          label: outer.label,
          items: [c],
        });
      }
    }

    return Array.from(outerMap.values()).map((outer) => {
      if (effectiveThenBy === "none") {
        return {
          key: outer.key,
          label: outer.label,
          items: outer.items,
          directItems: outer.items,
          subGroups: [] as Array<{
            fullKey: string;
            key: string;
            label: string;
            items: AiChatRecord[];
          }>,
        };
      }

      const directItems: AiChatRecord[] = [];
      const subMap = new Map<
        string,
        { key: string; label: string; items: AiChatRecord[] }
      >();

      for (const c of outer.items) {
        const inner = resolveBucket(effectiveThenBy, c);
        if (inner.isMissing) {
          // User preference: render chats missing 2nd-tier value directly inside the 1st-tier card
          directItems.push(c);
          continue;
        }
        const cur = subMap.get(inner.key);
        if (cur) {
          cur.items.push(c);
        } else {
          subMap.set(inner.key, {
            key: inner.key,
            label: inner.label,
            items: [c],
          });
        }
      }

      const subGroups = Array.from(subMap.values()).map((sub) => ({
        fullKey: `${outer.key}>>${sub.key}`,
        key: sub.key,
        label: sub.label,
        items: sub.items,
      }));

      return {
        key: outer.key,
        label: outer.label,
        items: outer.items,
        directItems,
        subGroups,
      };
    });
  }, [filteredChats, prefs.groupBy, prefs.thenBy, folders]);

  const allGroupKeys = useMemo(() => {
    if (!nestedGroupedChats) return [];
    const keys: string[] = [];
    for (const g of nestedGroupedChats) {
      keys.push(g.key);
      for (const sg of g.subGroups) {
        keys.push(sg.fullKey);
      }
    }
    return keys;
  }, [nestedGroupedChats]);

  const allGroupsCollapsed =
    allGroupKeys.length > 0 &&
    allGroupKeys.every((k) => Boolean(prefs.collapsedGroupKeys[k]));

  const toggleGroupCollapsed = useCallback(
    (groupKey: string) => {
      updatePrefs((prev) => ({
        ...prev,
        collapsedGroupKeys: {
          ...prev.collapsedGroupKeys,
          [groupKey]: !prev.collapsedGroupKeys[groupKey],
        },
      }));
    },
    [updatePrefs],
  );

  const toggleAllGroupsCollapsed = useCallback(() => {
    if (allGroupKeys.length === 0) return;
    if (allGroupsCollapsed) {
      updatePrefs((prev) => {
        const next = { ...prev.collapsedGroupKeys };
        for (const k of allGroupKeys) delete next[k];
        return { ...prev, collapsedGroupKeys: next };
      });
    } else {
      updatePrefs((prev) => {
        const next = { ...prev.collapsedGroupKeys };
        for (const k of allGroupKeys) next[k] = true;
        return { ...prev, collapsedGroupKeys: next };
      });
    }
  }, [allGroupKeys, allGroupsCollapsed, updatePrefs]);

  // Flat row order matching rendered Quiet Ledger list for Arrow/Enter navigation
  const ledgerRenderSections = useMemo(() => {
    if (nestedGroupedChats) {
      return nestedGroupedChats.map((g) => ({
        header: g.label,
        items: [...g.directItems, ...g.subGroups.flatMap((sg) => sg.items)],
        isStarredHeader: false,
      }));
    }
    const starred = filteredChats.filter((c) => c.favorite);
    const regular = filteredChats.filter((c) => !c.favorite);
    if (starred.length > 0 && regular.length > 0) {
      return [
        { header: "Starred", items: starred, isStarredHeader: true },
        { header: "All Threads", items: regular, isStarredHeader: false },
      ];
    }
    return [{ header: null as string | null, items: filteredChats, isStarredHeader: false }];
  }, [nestedGroupedChats, filteredChats]);

  const orderedVisibleChats = useMemo(
    () => ledgerRenderSections.flatMap((s) => s.items),
    [ledgerRenderSections],
  );

  // Keyboard navigation in Quiet Ledger mode
  useEffect(() => {
    if (
      activeChat ||
      prefs.displayMode !== "table" ||
      quickSwitcherOpen ||
      newTabHubOpen ||
      importModalState.open ||
      folderModal ||
      confirmDelete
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
      if (orderedVisibleChats.length === 0) return;

      if (e.key === "ArrowDown") {
        e.preventDefault();
        setFocusedRowIndex((prev) =>
          prev < orderedVisibleChats.length - 1 ? prev + 1 : 0,
        );
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setFocusedRowIndex((prev) =>
          prev > 0 ? prev - 1 : orderedVisibleChats.length - 1,
        );
      } else if (e.key === "Enter" && focusedRowIndex >= 0) {
        const picked = orderedVisibleChats[focusedRowIndex];
        if (picked) {
          e.preventDefault();
          const wantNewTab = e.ctrlKey || e.metaKey;
          openChatTab(picked.id, {
            newTab: wantNewTab,
            activate: !wantNewTab,
          });
        }
      } else if (e.key === "Escape" && focusedRowIndex >= 0) {
        setFocusedRowIndex(-1);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    activeChat,
    prefs.displayMode,
    quickSwitcherOpen,
    newTabHubOpen,
    importModalState.open,
    folderModal,
    confirmDelete,
    orderedVisibleChats,
    focusedRowIndex,
    openChatTab,
  ]);

  // Multi-select helpers
  const toggleChatSelection = useCallback(
    (chatId: string, shiftKey: boolean) => {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        if (shiftKey && lastSelectedIdRef.current) {
          const idxA = orderedVisibleChats.findIndex(
            (c) => c.id === lastSelectedIdRef.current,
          );
          const idxB = orderedVisibleChats.findIndex((c) => c.id === chatId);
          if (idxA !== -1 && idxB !== -1) {
            const [lo, hi] = idxA <= idxB ? [idxA, idxB] : [idxB, idxA];
            for (let i = lo; i <= hi; i += 1) {
              next.add(orderedVisibleChats[i].id);
            }
            return next;
          }
        }
        if (next.has(chatId)) next.delete(chatId);
        else next.add(chatId);
        return next;
      });
      lastSelectedIdRef.current = chatId;
    },
    [orderedVisibleChats],
  );

  // Keep split preview selection synchronized
  const effectivePreviewChat = useMemo(() => {
    if (prefs.displayMode !== "split" || filteredChats.length === 0) return null;
    if (previewChatId) {
      const found = filteredChats.find((c) => c.id === previewChatId);
      if (found) return found;
    }
    return filteredChats[0] ?? null;
  }, [prefs.displayMode, filteredChats, previewChatId]);

  useEffect(() => {
    let active = true;
    if (!effectivePreviewChat) {
      setPreviewBody(null);
      return;
    }
    const cached = bodiesById.get(effectivePreviewChat.id);
    if (cached) {
      setPreviewBody(cached);
    } else {
      void aiVaultDb.getBody(effectivePreviewChat.id).then((loaded) => {
        if (!active) return;
        setPreviewBody(loaded || null);
      });
    }
    return () => {
      active = false;
    };
  }, [effectivePreviewChat, bodiesById]);

  const handleSaveImportedChats = async (items: ImportedAiChatPayload[]) => {
    if (reimportChat && items.length === 1) {
      const item = items[0];
      const now = new Date().toISOString();
      const stats = buildSearchFieldsForChat(item.turns, item.annotations);
      await aiVaultDb.saveBody({
        chatId: reimportChat.id,
        turns: item.turns,
        annotations: item.annotations,
        searchText: stats.searchText,
        searchPromptText: stats.searchPromptText,
        searchReplyText: stats.searchReplyText,
        updatedAt: now,
      });
      emitSyncBodyDirty("ai", reimportChat.id);
      updateAiChat(reimportChat.id, {
        title: item.title || reimportChat.title,
        platform: item.platform,
        model: item.model,
        topic: item.topic || "",
        folderId: item.folderId,
        tags: item.tags,
        sourceUrl: item.sourceUrl || "",
        chatDate: item.chatDate || null,
        turnCount: item.turns.length,
        annotationCount: item.annotations.length,
        hasCode: stats.hasCode,
        previewPrompt: stats.previewPrompt,
      });
      setReimportChat(null);
      openChatTab(reimportChat.id, { activate: true });
      void refreshBodiesCache();
      pushToast("Transcript updated", "success");
      return;
    }

    let lastCreatedId: string | null = null;
    for (const item of items) {
      const stats = buildSearchFieldsForChat(item.turns, item.annotations);
      const created = addAiChat({
        title: item.title,
        platform: item.platform,
        model: item.model,
        topic: item.topic || "",
        folderId: item.folderId,
        tags: item.tags,
        favorite: false,
        sourceUrl: item.sourceUrl || "",
        chatDate: item.chatDate || null,
        turnCount: item.turns.length,
        annotationCount: item.annotations.length,
        hasCode: stats.hasCode,
        previewPrompt: stats.previewPrompt,
        linkedNoteIds: [],
        linkedBookIds: [],
      });
      await aiVaultDb.saveBody({
        chatId: created.id,
        turns: item.turns,
        annotations: item.annotations,
        searchText: stats.searchText,
        searchPromptText: stats.searchPromptText,
        searchReplyText: stats.searchReplyText,
        updatedAt: created.updatedAt,
      });
      emitSyncBodyDirty("ai", created.id);
      lastCreatedId = created.id;
    }

    void refreshBodiesCache();
    if (items.length === 1 && lastCreatedId) {
      openChatTab(lastCreatedId, { activate: true });
      pushToast("Saved AI conversation", "success");
    } else if (items.length > 1) {
      pushToast(`Imported ${items.length} AI conversations`, "success");
    }
  };

  const handleAppendTurns = useCallback(
    async (chatId: string, newTurns: AiConversationTurn[]) => {
      if (newTurns.length === 0) return;
      const existing = await aiVaultDb.getBody(chatId);
      const prevTurns = existing?.turns || [];
      const prevAnnotations = existing?.annotations || [];
      const mergedTurns = [...prevTurns, ...newTurns];
      const stats = buildSearchFieldsForChat(mergedTurns, prevAnnotations);
      const now = new Date().toISOString();

      await aiVaultDb.saveBody({
        chatId,
        turns: mergedTurns,
        annotations: prevAnnotations,
        searchText: stats.searchText,
        searchPromptText: stats.searchPromptText,
        searchReplyText: stats.searchReplyText,
        updatedAt: now,
      });
      emitSyncBodyDirty("ai", chatId);
      updateAiChat(chatId, {
        turnCount: mergedTurns.length,
        annotationCount: prevAnnotations.length,
        hasCode: stats.hasCode,
        previewPrompt: stats.previewPrompt,
      });
      setAppendChat(null);
      void refreshBodiesCache();
      pushToast(
        `Appended ${newTurns.length} turn${newTurns.length === 1 ? "" : "s"}`,
        "success",
      );
    },
    [updateAiChat, refreshBodiesCache, pushToast],
  );

  const handleReaderUpdateChatMeta = useCallback(
    (chatId: string, patch: Partial<AiChatRecord>) => {
      updateAiChat(chatId, patch);
    },
    [updateAiChat],
  );

  const handleReaderToggleNoteLink = useCallback(
    (chatId: string, noteId: string) => {
      toggleAiChatNoteLink(chatId, noteId);
    },
    [toggleAiChatNoteLink],
  );

  const handleReaderToggleBookLink = useCallback(
    (chatId: string, bookId: string) => {
      toggleAiChatBookLink(chatId, bookId);
    },
    [toggleAiChatBookLink],
  );

  const handleSendToNote = useCallback(
    (
      chat: AiChatRecord,
      turnsToExport: AiConversationTurn[],
      customTitle?: string,
      customHtml?: string,
    ) => {
      const noteTitle =
        (customTitle || "").trim() ||
        chat.title.trim() ||
        "AI Conversation Note";
      const html =
        customHtml ?? buildNoteHtmlFromAiTurns(chat, turnsToExport);
      const createdNote = addNotePage({
        title: noteTitle,
        content: html,
        tags: chat.tags,
      });
      toggleAiChatNoteLink(chat.id, createdNote.id);
      pushToast("Saved to Notes and linked", "success");
    },
    [addNotePage, toggleAiChatNoteLink, pushToast],
  );

  const handleSendChatToNoteFromHome = useCallback(
    async (chat: AiChatRecord) => {
      const body = bodiesById.get(chat.id) || (await aiVaultDb.getBody(chat.id));
      const turns = body?.turns || [];
      if (turns.length === 0) {
        pushToast("No turns in this thread yet", "neutral");
        return;
      }
      handleSendToNote(chat, turns);
    },
    [bodiesById, handleSendToNote, pushToast],
  );

  const handleExportChatMarkdownFromHome = useCallback(
    async (chat: AiChatRecord) => {
      const body = bodiesById.get(chat.id) || (await aiVaultDb.getBody(chat.id));
      const turns = body?.turns || [];
      const annotations = body?.annotations || [];
      const md = exportAiChatToMarkdown(chat, turns, annotations);
      const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${(chat.title || "ai-chat").replace(/[^\w.-]+/g, "_")}.md`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      pushToast("Exported Markdown", "success");
    },
    [bodiesById, pushToast],
  );

  const handleBulkExportMarkdown = useCallback(async () => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    const sections: string[] = [];
    for (const id of ids) {
      const chat = chatById.get(id);
      if (!chat) continue;
      const body = bodiesById.get(id) || (await aiVaultDb.getBody(id));
      const turns = body?.turns || [];
      const annotations = body?.annotations || [];
      sections.push(exportAiChatToMarkdown(chat, turns, annotations));
    }
    if (sections.length === 0) return;
    const blob = new Blob([sections.join("\n\n---\n\n")], {
      type: "text/markdown;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `kanso-ai-vault-export-${new Date().toISOString().slice(0, 10)}.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    pushToast(
      `Exported ${sections.length} conversation${sections.length === 1 ? "" : "s"}`,
      "success",
    );
  }, [selectedIds, chatById, bodiesById, pushToast]);

  const handleCopyChatMarkdownFromHome = useCallback(
    async (chat: AiChatRecord) => {
      const body = bodiesById.get(chat.id) || (await aiVaultDb.getBody(chat.id));
      const turns = body?.turns || [];
      const annotations = body?.annotations || [];
      const md = exportAiChatToMarkdown(chat, turns, annotations);
      if (typeof navigator !== "undefined" && navigator.clipboard) {
        await navigator.clipboard.writeText(md);
        pushToast("Copied conversation as Markdown", "success");
      }
    },
    [bodiesById, pushToast],
  );

  const handleRenameTopic = useCallback(
    (oldTopic: string, newTopic: string) => {
      const clean = newTopic.trim();
      if (!clean || clean === oldTopic) return;
      for (const chat of chats) {
        if ((chat.topic || "").trim() === oldTopic) {
          updateAiChat(chat.id, { topic: clean });
        }
      }
      setTabs((prev) =>
        prev.map((tab) => ({
          ...tab,
          history: tab.history.map((d) =>
            d.kind === "scope" &&
            d.scope.kind === "topic" &&
            d.scope.topic === oldTopic
              ? { kind: "scope", scope: { kind: "topic", topic: clean } }
              : d,
          ),
        })),
      );
      if (overviewScope.kind === "topic" && overviewScope.topic === oldTopic) {
        setOverviewScope({ kind: "topic", topic: clean });
      }
      if (selectedHubTopic === oldTopic) {
        setSelectedHubTopic(clean);
      }
      pushToast(`Renamed topic to "${clean}"`, "success");
    },
    [chats, updateAiChat, overviewScope, selectedHubTopic, pushToast],
  );

  const handleRemoveTopic = useCallback(
    (topic: string) => {
      for (const chat of chats) {
        if ((chat.topic || "").trim() === topic) {
          updateAiChat(chat.id, { topic: "" });
        }
      }
      setTabs((prev) =>
        prev.map((tab) => ({
          ...tab,
          history: tab.history.map((d) =>
            d.kind === "scope" &&
            d.scope.kind === "topic" &&
            d.scope.topic === topic
              ? { kind: "scope", scope: { kind: "all" } }
              : d,
          ),
        })),
      );
      if (overviewScope.kind === "topic" && overviewScope.topic === topic) {
        setOverviewScope({ kind: "all" });
      }
      if (selectedHubTopic === topic) {
        setSelectedHubTopic(null);
      }
      pushToast(`Removed topic "${topic}"`, "neutral");
    },
    [chats, updateAiChat, overviewScope, selectedHubTopic, pushToast],
  );

  const handleRenameTag = useCallback(
    (oldTag: string, newTag: string) => {
      const clean = newTag.trim().replace(/^#/, "").toLowerCase();
      if (!clean || clean === oldTag) return;
      for (const chat of chats) {
        if ((chat.tags || []).includes(oldTag)) {
          const next = Array.from(
            new Set(chat.tags.map((t) => (t === oldTag ? clean : t))),
          );
          updateAiChat(chat.id, { tags: next });
        }
      }
      setTabs((prev) =>
        prev.map((tab) => ({
          ...tab,
          history: tab.history.map((d) =>
            d.kind === "scope" &&
            d.scope.kind === "tag" &&
            d.scope.tag === oldTag
              ? { kind: "scope", scope: { kind: "tag", tag: clean } }
              : d,
          ),
        })),
      );
      if (overviewScope.kind === "tag" && overviewScope.tag === oldTag) {
        setOverviewScope({ kind: "tag", tag: clean });
      }
      if (selectedHubTag === oldTag) {
        setSelectedHubTag(clean);
      }
      pushToast(`Renamed #${oldTag} to #${clean}`, "success");
    },
    [chats, updateAiChat, overviewScope, selectedHubTag, pushToast],
  );

  const handleRemoveTagGlobally = useCallback(
    (tag: string) => {
      for (const chat of chats) {
        if ((chat.tags || []).includes(tag)) {
          updateAiChat(chat.id, {
            tags: chat.tags.filter((t) => t !== tag),
          });
        }
      }
      setTabs((prev) =>
        prev.map((tab) => ({
          ...tab,
          history: tab.history.map((d) =>
            d.kind === "scope" &&
            d.scope.kind === "tag" &&
            d.scope.tag === tag
              ? { kind: "scope", scope: { kind: "all" } }
              : d,
          ),
        })),
      );
      if (overviewScope.kind === "tag" && overviewScope.tag === tag) {
        setOverviewScope({ kind: "all" });
      }
      if (selectedHubTag === tag) {
        setSelectedHubTag(null);
      }
      pushToast(`Removed #${tag} from all chats`, "neutral");
    },
    [chats, updateAiChat, overviewScope, selectedHubTag, pushToast],
  );

  useEffect(() => {
    if (!contextHandlersRef) return;
    contextHandlersRef.current = {
      openChatTab: (chatId, options) => openChatTab(chatId, options),
      toggleSplitChat: (chatId) => handleToggleSplitChat(chatId),
      appendMarkdown: (chat) => {
        setReimportChat(null);
        setAppendChat(chat);
        setImportModalState({ open: true, mode: "paste" });
      },
      sendChatToNote: (chat) => {
        void handleSendChatToNoteFromHome(chat);
      },
      exportChatMarkdown: (chat) => {
        void handleExportChatMarkdownFromHome(chat);
      },
      copyChatMarkdown: (chat) => {
        void handleCopyChatMarkdownFromHome(chat);
      },
      requestMoveChat: (chat) => {
        setMoveModalChatIds([chat.id]);
      },
      requestDeleteChat: (chat) => {
        setConfirmDelete({ kind: "chat", chat });
      },
      selectScope: handleSelectScope,
      createFolder: (parentId) => {
        setFolderModal({
          mode: "create",
          parentId,
          name: "",
          icon: "Folder",
        });
      },
      editFolder: (folder) => {
        setFolderModal({
          mode: "edit",
          parentId: folder.parentId ?? null,
          folder,
          name: folder.name,
          icon: folder.icon || "Folder",
        });
      },
      deleteFolder: (folder) => {
        setConfirmDelete({ kind: "folder", folder });
      },
      createBlankChatInFolder: (folderId) => {
        void handleCreateBlankChatInFolder(folderId);
      },
      renameTopic: handleRenameTopic,
      removeTopic: handleRemoveTopic,
      renameTag: handleRenameTag,
      removeTagGlobally: handleRemoveTagGlobally,
      copyTurnMarkdown: (turn) => turnHandlersRef.current?.copyTurnMarkdown?.(turn),
      toggleEditTurn: (turnId) => turnHandlersRef.current?.toggleEditTurn?.(turnId),
      toggleCollapseTurn: (turnId) =>
        turnHandlersRef.current?.toggleCollapseTurn?.(turnId),
      sendTurnToNote: (chat, turn) =>
        turnHandlersRef.current?.sendTurnToNote?.(chat, turn),
      splitTurn: (turnId) => turnHandlersRef.current?.splitTurn?.(turnId),
      mergeWithNextTurn: (turnId) =>
        turnHandlersRef.current?.mergeWithNextTurn?.(turnId),
      insertNoteBelowTurn: (turnId) =>
        turnHandlersRef.current?.insertNoteBelowTurn?.(turnId),
      moveTurn: (turnId, dir) => turnHandlersRef.current?.moveTurn?.(turnId, dir),
      deleteTurn: (turnId) => turnHandlersRef.current?.deleteTurn?.(turnId),
    };
    return () => {
      contextHandlersRef.current = null;
    };
  }, [
    contextHandlersRef,
    openChatTab,
    handleToggleSplitChat,
    handleSelectScope,
    handleSendChatToNoteFromHome,
    handleExportChatMarkdownFromHome,
    handleCopyChatMarkdownFromHome,
    handleCreateBlankChatInFolder,
    handleRenameTopic,
    handleRemoveTopic,
    handleRenameTag,
    handleRemoveTagGlobally,
  ]);

  const handleExportVaultBackup = async () => {
    const bodies = await aiVaultDb.getAllBodies();
    const bodyMap = new Map(bodies.map((b) => [b.chatId, b]));
    const payload = {
      format: "kanso-ai-vault-v1",
      exportedAt: new Date().toISOString(),
      folders,
      items: chats.map((meta) => ({
        meta,
        body: bodyMap.get(meta.id) || {
          chatId: meta.id,
          turns: [],
          annotations: [],
          searchText: "",
          updatedAt: meta.updatedAt,
        },
      })),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `kanso-ai-vault-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    pushToast("Exported AI Vault backup JSON", "success");
  };

  const iconChoices = useMemo(
    () => SHARED_ICON_CATALOG.slice(0, 14).map((i) => i.key),
    [],
  );

  const hiddenPropsCount = (
    [
      "model",
      "turns",
      "folder",
      "tags",
      "chatDate",
      "updatedAt",
      "snippet",
      "wrapTitle",
    ] as AiVaultVisiblePropKey[]
  ).filter((k) => visiblePropsDefaultDiff(prefs.visibleProps, k)).length;

  function visiblePropsDefaultDiff(
    vp: AiVaultVisibleProps,
    key: AiVaultVisiblePropKey,
  ): boolean {
    return vp[key] !== DEFAULT_AI_VISIBLE_PROPS[key];
  }

  const toggleVisibleProp = useCallback(
    (key: AiVaultVisiblePropKey) => {
      updatePrefs((prev) => ({
        ...prev,
        visibleProps: {
          ...prev.visibleProps,
          [key]: !prev.visibleProps[key],
        },
      }));
    },
    [updatePrefs],
  );

  const resetVisibleProps = useCallback(() => {
    updatePrefs({ visibleProps: { ...DEFAULT_AI_VISIBLE_PROPS } });
  }, [updatePrefs]);

  const activeFilterCount =
    (platformFilter !== "all" ? 1 : 0) +
    (onlyWithCode ? 1 : 0) +
    (onlyAnnotated ? 1 : 0) +
    (prefs.groupBy !== "none" ? 1 : 0) +
    (prefs.groupBy !== "none" && prefs.thenBy !== "none" && prefs.thenBy !== prefs.groupBy
      ? 1
      : 0);

  const viewBadgeCount = activeFilterCount + hiddenPropsCount;

  const isMultiSelectActive = selectionMode || selectedIds.size > 0;
  const allSelectedStarred =
    selectedIds.size > 0 &&
    Array.from(selectedIds).every((id) => chatById.get(id)?.favorite);

  const handleMoveChatsToFolder = useCallback(
    (chatIds: string | string[], targetFolderId: string | null) => {
      const ids = Array.isArray(chatIds) ? chatIds : [chatIds];
      const cleanIds = Array.from(new Set(ids)).filter((id) => chatById.has(id));
      if (cleanIds.length === 0) return;
      if (cleanIds.length === 1) {
        updateAiChat(cleanIds[0], { folderId: targetFolderId });
      } else {
        bulkUpdateAiChats(cleanIds, { folderId: targetFolderId });
      }
      const targetName = targetFolderId
        ? folderById.get(targetFolderId)?.name || "folder"
        : "Unfiled";
      pushToast(
        cleanIds.length === 1
          ? `Moved to "${targetName}"`
          : `Moved ${cleanIds.length} chats to "${targetName}"`,
        "success",
      );
      if (selectedIds.size > 0 && cleanIds.every((id) => selectedIds.has(id))) {
        setSelectedIds(new Set());
        setSelectionMode(false);
      }
    },
    [chatById, folderById, updateAiChat, bulkUpdateAiChats, pushToast, selectedIds],
  );

  const resolveDraggedChatIds = useCallback(
    (primaryChatId: string): string[] => {
      if (selectedIds.has(primaryChatId) && selectedIds.size > 1) {
        const ordered = orderedVisibleChats
          .filter((c) => selectedIds.has(c.id))
          .map((c) => c.id);
        return ordered.length > 0 ? ordered : Array.from(selectedIds);
      }
      return [primaryChatId];
    },
    [selectedIds, orderedVisibleChats],
  );

  const clearChatDragState = useCallback(() => {
    activeDragChatIdsRef.current = [];
    setDraggingChatIds(new Set());
    setChatSiblingDropTarget(null);
    setDropTargetFolderId(null);
  }, []);

  useEffect(() => {
    window.addEventListener("dragend", clearChatDragState);
    window.addEventListener("drop", clearChatDragState);
    return () => {
      window.removeEventListener("dragend", clearChatDragState);
      window.removeEventListener("drop", clearChatDragState);
    };
  }, [clearChatDragState]);

  const handleReorderSiblingChats = useCallback(
    (draggedIds: string[], targetChatId: string, position: "before" | "after") => {
      const dragSet = new Set(draggedIds);
      if (dragSet.size === 0 || dragSet.has(targetChatId)) return;
      const baseList = filteredChats;
      const draggedItems = baseList.filter((c) => dragSet.has(c.id));
      if (draggedItems.length === 0) return;
      const remaining = baseList.filter((c) => !dragSet.has(c.id));
      const targetIdx = remaining.findIndex((c) => c.id === targetChatId);
      if (targetIdx === -1) return;
      const insertIdx = position === "before" ? targetIdx : targetIdx + 1;
      const nextList = [
        ...remaining.slice(0, insertIdx),
        ...draggedItems,
        ...remaining.slice(insertIdx),
      ];
      const sortOrderById: Record<string, number> = {};
      nextList.forEach((c, idx) => {
        sortOrderById[c.id] = idx * 10;
      });
      reorderAiChats(sortOrderById);
      if (prefsRef.current.sortKey !== "custom" || prefsRef.current.sortDir !== "asc") {
        updatePrefs({ sortKey: "custom", sortDir: "asc" });
        pushToast("Switched to Custom order", "neutral");
      }
    },
    [filteredChats, reorderAiChats, updatePrefs, pushToast],
  );

  const extractDroppedChatIds = useCallback((dt: DataTransfer): string[] => {
    const rawMulti = dt.getData(CHAT_MULTI_DRAG_MIME);
    if (rawMulti) {
      try {
        const parsed = JSON.parse(rawMulti);
        if (Array.isArray(parsed)) {
          const clean = parsed.filter(
            (id): id is string => typeof id === "string" && id.length > 0,
          );
          if (clean.length > 0) return clean;
        }
      } catch {
        // fall through
      }
    }
    const single = dt.getData(CHAT_DRAG_MIME);
    if (single) return [single];
    return activeDragChatIdsRef.current;
  }, []);

  const handleChatDragStart = useCallback(
    (e: React.DragEvent, chat: AiChatRecord) => {
      const ids = resolveDraggedChatIds(chat.id);
      activeDragChatIdsRef.current = ids;
      setDraggingChatIds(new Set(ids));
      e.dataTransfer.setData(CHAT_DRAG_MIME, chat.id);
      e.dataTransfer.setData(CHAT_MULTI_DRAG_MIME, JSON.stringify(ids));
      e.dataTransfer.effectAllowed = "move";

      if (ids.length > 1 && typeof document !== "undefined") {
        const ghost = document.createElement("div");
        ghost.textContent = `Moving ${ids.length} chats`;
        ghost.style.position = "fixed";
        ghost.style.top = "-9999px";
        ghost.style.left = "-9999px";
        ghost.style.padding = "6px 12px";
        ghost.style.borderRadius = "999px";
        ghost.style.fontSize = "12px";
        ghost.style.fontWeight = "600";
        ghost.style.backgroundColor = "var(--accent)";
        ghost.style.color = "var(--accent-fg)";
        ghost.style.boxShadow = "0 8px 20px rgba(0,0,0,0.22)";
        document.body.appendChild(ghost);
        e.dataTransfer.setDragImage(ghost, 18, 16);
        window.setTimeout(() => {
          ghost.remove();
        }, 0);
      }
    },
    [resolveDraggedChatIds],
  );

  const cancelTouchLongPress = useCallback(() => {
    if (touchLongPressTimerRef.current !== null) {
      window.clearTimeout(touchLongPressTimerRef.current);
      touchLongPressTimerRef.current = null;
    }
    touchLongPressStartRef.current = null;
  }, []);

  const handleCardTouchStart = useCallback(
    (chat: AiChatRecord, e: React.TouchEvent) => {
      if (e.touches.length !== 1) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest("button, input, select, a, [data-grip-handle='true']")) {
        return;
      }
      cancelTouchLongPress();
      const touch = e.touches[0];
      touchLongPressStartRef.current = { x: touch.clientX, y: touch.clientY };
      touchLongPressTimerRef.current = window.setTimeout(() => {
        touchLongPressTimerRef.current = null;
        if (typeof navigator !== "undefined" && "vibrate" in navigator) {
          try {
            navigator.vibrate(14);
          } catch {
            // ignore
          }
        }
        setMobileActionChat(chat);
      }, 450);
    },
    [cancelTouchLongPress],
  );

  const handleCardTouchMove = useCallback(
    (e: React.TouchEvent) => {
      if (!touchLongPressStartRef.current || e.touches.length !== 1) return;
      const t = e.touches[0];
      const dx = t.clientX - touchLongPressStartRef.current.x;
      const dy = t.clientY - touchLongPressStartRef.current.y;
      if (Math.hypot(dx, dy) > 10) {
        cancelTouchLongPress();
      }
    },
    [cancelTouchLongPress],
  );

  const handleGripPointerDown = useCallback(
    (e: React.PointerEvent<HTMLElement>, chat: AiChatRecord) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      cancelTouchLongPress();

      const dragIds = resolveDraggedChatIds(chat.id);
      const dragSet = new Set(dragIds);
      const label =
        dragIds.length > 1
          ? `${dragIds.length} chats`
          : chat.title || "Untitled AI Chat";

      activeDragChatIdsRef.current = dragIds;
      setDraggingChatIds(dragSet);

      const resolveDropAt = (clientX: number, clientY: number) => {
        if (typeof document === "undefined") {
          return {
            hoverFolderId: null,
            hoverSibling: null,
          };
        }
        const els = document.elementsFromPoint(clientX, clientY);
        for (const el of els) {
          const folderAttr = el.getAttribute("data-ai-folder-drop-id");
          if (folderAttr) {
            return {
              hoverFolderId: folderAttr,
              hoverSibling: null,
            };
          }
          const siblingId = el.getAttribute("data-ai-chat-id");
          if (siblingId && !dragSet.has(siblingId)) {
            const rect = el.getBoundingClientRect();
            const isRow = el.getAttribute("data-ai-chat-layout") === "row";
            const pos: "before" | "after" = isRow
              ? clientY < rect.top + rect.height / 2
                ? "before"
                : "after"
              : clientX < rect.left + rect.width / 2
                ? "before"
                : "after";
            return {
              hoverFolderId: null,
              hoverSibling: { chatId: siblingId, position: pos },
            };
          }
        }
        return { hoverFolderId: null, hoverSibling: null };
      };

      const initialHit = resolveDropAt(e.clientX, e.clientY);
      setTouchGripDragState({
        chatIds: dragIds,
        label,
        clientX: e.clientX,
        clientY: e.clientY,
        ...initialHit,
      });
      setDropTargetFolderId(initialHit.hoverFolderId);
      setChatSiblingDropTarget(initialHit.hoverSibling);

      const onMove = (ev: PointerEvent) => {
        const hit = resolveDropAt(ev.clientX, ev.clientY);
        setTouchGripDragState({
          chatIds: dragIds,
          label,
          clientX: ev.clientX,
          clientY: ev.clientY,
          ...hit,
        });
        setDropTargetFolderId(hit.hoverFolderId);
        setChatSiblingDropTarget(hit.hoverSibling);
      };

      const onUp = (ev: PointerEvent) => {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        window.removeEventListener("pointercancel", onUp);
        const hit = resolveDropAt(ev.clientX, ev.clientY);
        setTouchGripDragState(null);
        clearChatDragState();

        if (hit.hoverFolderId) {
          const targetFolderId =
            hit.hoverFolderId === "__unfiled__" ? null : hit.hoverFolderId;
          handleMoveChatsToFolder(dragIds, targetFolderId);
        } else if (hit.hoverSibling) {
          handleReorderSiblingChats(
            dragIds,
            hit.hoverSibling.chatId,
            hit.hoverSibling.position,
          );
        }
      };

      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
      window.addEventListener("pointercancel", onUp);
    },
    [
      cancelTouchLongPress,
      resolveDraggedChatIds,
      clearChatDragState,
      handleMoveChatsToFolder,
      handleReorderSiblingChats,
    ],
  );

  const handleLedgerSortColumn = useCallback(
    (colKey: AiVaultSortKey) => {
      updatePrefs((prev) => {
        if (prev.sortKey === colKey) {
          return {
            ...prev,
            sortDir: prev.sortDir === "asc" ? "desc" : "asc",
          };
        }
        return {
          ...prev,
          sortKey: colKey,
          sortDir: colKey === "title" || colKey === "custom" ? "asc" : "desc",
        };
      });
    },
    [updatePrefs],
  );

  const handleBulkAddTag = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      const clean = bulkTagDraft.trim().replace(/^#/, "");
      if (!clean || selectedIds.size === 0) return;
      selectedIds.forEach((id) => {
        const chat = chatById.get(id);
        if (!chat) return;
        if (!(chat.tags || []).includes(clean)) {
          updateAiChat(id, { tags: [...(chat.tags || []), clean] });
        }
      });
      pushToast(`Added #${clean} to ${selectedIds.size} chats`, "success");
      setBulkTagDraft("");
      setBulkAddTagOpen(false);
    },
    [bulkTagDraft, selectedIds, chatById, updateAiChat, pushToast],
  );

  const handleBulkSendToNote = useCallback(async () => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    let sentCount = 0;
    for (const id of ids) {
      const chat = chatById.get(id);
      if (!chat) continue;
      const body = bodiesById.get(id) || (await aiVaultDb.getBody(id));
      const turns = body?.turns || [];
      if (turns.length === 0) continue;
      const html = buildNoteHtmlFromAiTurns(chat, turns);
      const createdNote = addNotePage({
        title: chat.title.trim() || "AI Conversation Note",
        content: html,
        tags: chat.tags,
      });
      toggleAiChatNoteLink(chat.id, createdNote.id);
      sentCount += 1;
    }
    if (sentCount > 0) {
      pushToast(
        `Sent ${sentCount} conversation${sentCount === 1 ? "" : "s"} to Notes`,
        "success",
      );
      setSelectedIds(new Set());
      setSelectionMode(false);
    } else {
      pushToast("Selected chats have no turns to send yet", "neutral");
    }
  }, [selectedIds, chatById, bodiesById, addNotePage, toggleAiChatNoteLink, pushToast]);

  // Horizontal scrollable Folder Cards Shelf
  const renderFoldersShelf = () => {
    if (folderShelfItems.length === 0) return null;
    const isSearching = Boolean(searchQuery.trim());
    const heading = isSearching
      ? "Matching Folders"
      : displayScope.kind === "folder"
        ? "Subfolders"
        : "Folders";

    return (
      <section className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h2
              className="text-[11px] font-semibold uppercase tracking-wider"
              style={{ color: "var(--text-muted)" }}
            >
              {heading}
            </h2>
            <span
              className="text-[11px] font-mono tabular-nums"
              style={{ color: "var(--text-muted)" }}
            >
              {folderShelfItems.length}
            </span>
          </div>
          <button
            type="button"
            onClick={() =>
              setFolderModal({
                mode: "create",
                parentId:
                  displayScope.kind === "folder" ? displayScope.folderId : null,
                name: "",
                icon: "Folder",
              })
            }
            className="text-[11px] font-medium hover:underline cursor-pointer inline-flex items-center gap-1"
            style={{ color: "var(--accent)" }}
          >
            <Plus className="w-3 h-3" />
            <span>New Folder</span>
          </button>
        </div>

        <div className="flex items-stretch gap-2.5 overflow-x-auto pb-1 no-scrollbar">
          {folderShelfItems.map((folder) => {
            const stats = folderStatsById.get(folder.id) ?? {
              recursiveCount: 0,
              directCount: 0,
              subfolderCount: 0,
              latestDate: null,
            };
            const crumb = getAiFolderBreadcrumb(folders, folder.id);
            const ancestorPath =
              crumb.length > 1
                ? crumb
                    .slice(0, -1)
                    .map((f) => f.name)
                    .join(" / ")
                : null;
            const isDropTarget = dropTargetFolderId === folder.id;

            return (
              <div
                key={folder.id}
                role="button"
                tabIndex={0}
                data-no-preview-promote="true"
                data-ai-folder-drop-id={folder.id}
                onClick={(e) => {
                  const wantNewTab = e.ctrlKey || e.metaKey;
                  handleSelectScope(
                    { kind: "folder", folderId: folder.id },
                    { newTab: wantNewTab, activate: !wantNewTab },
                  );
                }}
                onAuxClick={(e) => {
                  if (e.button === 1) {
                    e.preventDefault();
                    handleSelectScope(
                      { kind: "folder", folderId: folder.id },
                      { newTab: true, activate: false },
                    );
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    handleSelectScope({ kind: "folder", folderId: folder.id });
                  }
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onOpenContextMenu({ kind: "ai_chat_folder", folder }, e);
                }}
                onDragOver={(e) => {
                  if (
                    e.dataTransfer.types.includes(CHAT_DRAG_MIME) ||
                    e.dataTransfer.types.includes(CHAT_MULTI_DRAG_MIME)
                  ) {
                    e.preventDefault();
                    setDropTargetFolderId(folder.id);
                  }
                }}
                onDragLeave={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                    setDropTargetFolderId((prev) =>
                      prev === folder.id ? null : prev,
                    );
                  }
                }}
                onDrop={(e) => {
                  const droppedIds = extractDroppedChatIds(e.dataTransfer);
                  clearChatDragState();
                  if (droppedIds.length === 0) return;
                  e.preventDefault();
                  handleMoveChatsToFolder(droppedIds, folder.id);
                }}
                title={`${folder.name} (Click to open · Ctrl+Click to pin tab · Drop thread to file)`}
                className="group w-[204px] shrink-0 rounded-xl border px-3 py-2.5 flex flex-col justify-between gap-2 transition-colors hover:border-[var(--accent)] cursor-pointer text-left"
                style={{
                  backgroundColor: isDropTarget
                    ? "var(--accent-soft)"
                    : "var(--bg-surface)",
                  borderColor: isDropTarget
                    ? "var(--accent)"
                    : "var(--border-subtle)",
                }}
              >
                <div className="flex items-start justify-between gap-2 min-w-0">
                  <div className="flex items-center gap-2 min-w-0">
                    <NotePageIcon
                      icon={folder.icon}
                      fallback="Folder"
                      className="w-4 h-4 shrink-0"
                      style={{ color: "var(--accent)" }}
                    />
                    <TruncatedNoteTitle
                      as="span"
                      title={folder.name}
                      className="text-xs font-semibold group-hover:text-[var(--accent)] transition-colors"
                    />
                  </div>
                  <span
                    className="text-[11px] font-mono tabular-nums shrink-0"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {stats.recursiveCount}
                  </span>
                </div>

                <div
                  className="flex items-center justify-between gap-2 text-[11px] truncate"
                  style={{ color: "var(--text-muted)" }}
                >
                  <span className="truncate">
                    {isSearching && ancestorPath
                      ? ancestorPath
                      : stats.subfolderCount > 0
                        ? `${stats.subfolderCount} subfolder${stats.subfolderCount === 1 ? "" : "s"}`
                        : "Folder"}
                  </span>
                  {stats.latestDate && (
                    <span className="font-mono tabular-nums shrink-0">
                      {formatAiChatDate(stats.latestDate)}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    );
  };

  // Grid Card renderer
  const renderGridCard = (chat: AiChatRecord) => {
    const pInfo = AI_PLATFORM_META[chat.platform] || AI_PLATFORM_META.other;
    const folderName = chat.folderId ? folderById.get(chat.folderId)?.name : null;
    const snippet = searchQuery.trim()
      ? extractSearchSnippet(bodiesById.get(chat.id), searchQuery, searchScope)
      : null;
    const isSelected = selectedIds.has(chat.id);
    const isDraggingThis = draggingChatIds.has(chat.id);
    const dropSide =
      chatSiblingDropTarget?.chatId === chat.id
        ? chatSiblingDropTarget.position
        : null;
    const vp = prefs.visibleProps;
    const footerTokens: string[] = [];
    if (chat.topic) footerTokens.push(chat.topic);
    if (vp.folder && folderName) footerTokens.push(folderName);
    if (vp.tags) {
      footerTokens.push(...chat.tags.slice(0, 3).map((t) => `#${t}`));
    }
    const footerDateText = vp.updatedAt
      ? `Upd ${formatAiChatDate(chat.updatedAt)}`
      : vp.chatDate
        ? formatAiChatDate(chat.chatDate || chat.createdAt)
        : "";

    return (
      <div
        key={chat.id}
        data-no-preview-promote="true"
        data-ai-chat-id={chat.id}
        data-ai-chat-layout="card"
        draggable
        onDragStart={(e) => handleChatDragStart(e, chat)}
        onDragEnd={clearChatDragState}
        onDragOver={(e) => {
          if (
            !e.dataTransfer.types.includes(CHAT_DRAG_MIME) &&
            !e.dataTransfer.types.includes(CHAT_MULTI_DRAG_MIME)
          ) {
            return;
          }
          if (activeDragChatIdsRef.current.includes(chat.id)) return;
          e.preventDefault();
          const rect = e.currentTarget.getBoundingClientRect();
          const pos: "before" | "after" =
            e.clientX < rect.left + rect.width / 2 ? "before" : "after";
          setChatSiblingDropTarget({ chatId: chat.id, position: pos });
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node)) {
            setChatSiblingDropTarget((prev) =>
              prev?.chatId === chat.id ? null : prev,
            );
          }
        }}
        onDrop={(e) => {
          const droppedIds = extractDroppedChatIds(e.dataTransfer);
          if (droppedIds.length === 0 || droppedIds.includes(chat.id)) {
            clearChatDragState();
            return;
          }
          e.preventDefault();
          const rect = e.currentTarget.getBoundingClientRect();
          const pos: "before" | "after" =
            e.clientX < rect.left + rect.width / 2 ? "before" : "after";
          clearChatDragState();
          handleReorderSiblingChats(droppedIds, chat.id, pos);
        }}
        onTouchStart={(e) => handleCardTouchStart(chat, e)}
        onTouchMove={handleCardTouchMove}
        onTouchEnd={cancelTouchLongPress}
        onTouchCancel={cancelTouchLongPress}
        onClick={(e) => {
          if (isMultiSelectActive || e.shiftKey) {
            e.preventDefault();
            toggleChatSelection(chat.id, e.shiftKey);
            return;
          }
          const wantNewTab = e.ctrlKey || e.metaKey;
          openChatTab(chat.id, {
            newTab: wantNewTab,
            activate: !wantNewTab,
          });
        }}
        onAuxClick={(e) => {
          if (e.button === 1) {
            e.preventDefault();
            openChatTab(chat.id, { newTab: true, activate: false });
          }
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onOpenContextMenu({ kind: "ai_chat", chat }, e);
        }}
        className="relative group rounded-xl border p-4 flex flex-col justify-between gap-3 transition-colors hover:border-[var(--accent)] cursor-pointer select-none"
        style={{
          backgroundColor: isSelected
            ? "color-mix(in srgb, var(--accent-soft) 55%, var(--bg-surface))"
            : "var(--bg-surface)",
          borderColor: isSelected ? "var(--accent)" : "var(--border-subtle)",
          opacity: isDraggingThis ? 0.5 : 1,
        }}
      >
        {dropSide === "before" && (
          <div
            className="absolute -left-1.5 top-2 bottom-2 w-1 rounded-full pointer-events-none z-20"
            style={{ backgroundColor: "var(--accent)" }}
          />
        )}
        {dropSide === "after" && (
          <div
            className="absolute -right-1.5 top-2 bottom-2 w-1 rounded-full pointer-events-none z-20"
            style={{ backgroundColor: "var(--accent)" }}
          />
        )}

        <div className="space-y-2">
          {/* Unboxed Metadata Row */}
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span
              className="inline-flex items-center gap-1.5 font-medium truncate"
              style={{ color: "var(--text-secondary)" }}
            >
              <button
                type="button"
                data-grip-handle="true"
                onPointerDown={(e) => handleGripPointerDown(e, chat)}
                onClick={(e) => e.stopPropagation()}
                aria-label="Drag to reorder or move chat"
                title="Drag to reorder or move"
                className="lg:hidden -ml-1 h-6 w-5 flex items-center justify-center rounded touch-none cursor-grab active:cursor-grabbing shrink-0"
                style={{ color: "var(--text-muted)" }}
              >
                <GripVertical className="w-3.5 h-3.5" />
              </button>
              {isMultiSelectActive && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleChatSelection(chat.id, e.shiftKey);
                  }}
                  aria-label={isSelected ? "Deselect thread" : "Select thread"}
                  className="mr-0.5 cursor-pointer"
                  style={{
                    color: isSelected ? "var(--accent)" : "var(--text-muted)",
                  }}
                >
                  {isSelected ? (
                    <CheckSquare className="w-3.5 h-3.5" />
                  ) : (
                    <Square className="w-3.5 h-3.5" />
                  )}
                </button>
              )}
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: pInfo.dotColor }}
              />
              {vp.model && (
                <span className="truncate">{chat.model || pInfo.label}</span>
              )}
              {vp.model && vp.turns && (
                <span style={{ color: "var(--text-muted)" }}>·</span>
              )}
              {vp.turns && (
                <span
                  className="font-mono tabular-nums shrink-0"
                  style={{ color: "var(--text-muted)" }}
                >
                  {chat.turnCount} turns
                </span>
              )}
            </span>

            <div className="flex items-center gap-0.5 shrink-0">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  updateAiChat(chat.id, { favorite: !chat.favorite });
                }}
                aria-label="Toggle favorite"
                className="h-6 w-6 flex items-center justify-center rounded-md hover:bg-[var(--bg-surface-hover)] cursor-pointer"
              >
                <Star
                  className={`w-3.5 h-3.5 ${
                    chat.favorite
                      ? "fill-amber-400 text-amber-400"
                      : "opacity-35 group-hover:opacity-100"
                  }`}
                />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (
                    typeof window !== "undefined" &&
                    window.innerWidth < 1024
                  ) {
                    setMobileActionChat(chat);
                    return;
                  }
                  onOpenContextMenu({ kind: "ai_chat", chat }, e);
                }}
                aria-label="Conversation actions"
                className="h-6 w-6 flex items-center justify-center rounded-md opacity-70 lg:opacity-60 lg:group-hover:opacity-100 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                style={{ color: "var(--text-muted)" }}
              >
                <MoreHorizontal className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {vp.wrapTitle ? (
            <h3 className="font-display text-[15px] font-semibold leading-snug break-words group-hover:text-[var(--accent)] transition-colors">
              {chat.title || "Untitled AI Chat"}
            </h3>
          ) : (
            <TruncatedNoteTitle
              as="h3"
              title={chat.title || "Untitled AI Chat"}
              className="font-display text-[15px] font-semibold leading-snug group-hover:text-[var(--accent)] transition-colors"
            />
          )}

          {vp.snippet &&
            (snippet ? (
              <p
                className="text-xs leading-relaxed line-clamp-3"
                style={{ color: "var(--text-secondary)" }}
              >
                <HighlightedSnippet text={snippet} query={searchQuery} />
              </p>
            ) : chat.previewPrompt ? (
              <p
                className="text-xs leading-relaxed line-clamp-3"
                style={{ color: "var(--text-secondary)" }}
              >
                {chat.previewPrompt}
              </p>
            ) : (
              <p
                className="text-xs italic"
                style={{ color: "var(--text-muted)" }}
              >
                Blank draft — click to write or paste turns
              </p>
            ))}
        </div>

        {(footerTokens.length > 0 || footerDateText) && (
          <div
            className="pt-2 border-t flex items-center justify-between gap-2 text-[11px]"
            style={{
              borderColor: "var(--border-subtle)",
              color: "var(--text-muted)",
            }}
          >
            <span className="truncate font-mono">
              {footerTokens.join(" · ")}
            </span>

            {footerDateText && (
              <span className="font-mono tabular-nums shrink-0">
                {footerDateText}
              </span>
            )}
          </div>
        )}
      </div>
    );
  };

  // Clickable Column Header for Quiet Ledger table
  const renderLedgerTableHeader = () => {
    const sortIcon = (key: AiVaultSortKey) => {
      if (prefs.sortKey !== key) return null;
      return prefs.sortDir === "asc" ? (
        <ArrowUp className="w-3 h-3 inline ml-0.5" style={{ color: "var(--accent)" }} />
      ) : (
        <ArrowDown className="w-3 h-3 inline ml-0.5" style={{ color: "var(--accent)" }} />
      );
    };

    const dateColumnKey: AiVaultSortKey = prefs.visibleProps.updatedAt
      ? "updated"
      : "chatDate";
    const dateColumnLabel = prefs.visibleProps.updatedAt ? "Updated" : "Date";

    return (
      <div
        className="h-8 px-3 border-b flex items-center justify-between gap-3 text-[11px] font-medium select-none"
        style={{
          borderColor: "var(--border-subtle)",
          color: "var(--text-muted)",
          backgroundColor: "var(--bg-surface-subtle)",
        }}
      >
        <button
          type="button"
          onClick={() => handleLedgerSortColumn("title")}
          className="flex items-center gap-1 hover:text-[var(--text-primary)] cursor-pointer text-left"
          style={{
            color:
              prefs.sortKey === "title"
                ? "var(--accent)"
                : "var(--text-muted)",
          }}
        >
          <span>Title</span>
          {sortIcon("title")}
        </button>

        <div className="flex items-center gap-3 shrink-0">
          {prefs.visibleProps.folder && (
            <span className="hidden md:inline w-[120px] truncate text-right">
              Folder
            </span>
          )}
          {prefs.visibleProps.turns && (
            <button
              type="button"
              onClick={() => handleLedgerSortColumn("turns")}
              className="w-[46px] text-right hover:text-[var(--text-primary)] cursor-pointer shrink-0"
              style={{
                color:
                  prefs.sortKey === "turns"
                    ? "var(--accent)"
                    : "var(--text-muted)",
              }}
            >
              <span>Turns</span>
              {sortIcon("turns")}
            </button>
          )}
          {(prefs.visibleProps.chatDate || prefs.visibleProps.updatedAt) && (
            <button
              type="button"
              onClick={() => handleLedgerSortColumn(dateColumnKey)}
              className="hidden sm:inline-block w-[78px] text-right hover:text-[var(--text-primary)] cursor-pointer shrink-0"
              style={{
                color:
                  prefs.sortKey === dateColumnKey
                    ? "var(--accent)"
                    : "var(--text-muted)",
              }}
            >
              <span>{dateColumnLabel}</span>
              {sortIcon(dateColumnKey)}
            </button>
          )}
        </div>
      </div>
    );
  };

  // Compact 38px Quiet Ledger Row
  const renderQuietLedgerRow = (chat: AiChatRecord, flatIndex: number) => {
    const pInfo = AI_PLATFORM_META[chat.platform] || AI_PLATFORM_META.other;
    const folderName = chat.folderId ? folderById.get(chat.folderId)?.name : null;
    const isKeyboardFocused = focusedRowIndex === flatIndex;
    const isSelected = selectedIds.has(chat.id);
    const isDraggingThis = draggingChatIds.has(chat.id);
    const dropSide =
      chatSiblingDropTarget?.chatId === chat.id
        ? chatSiblingDropTarget.position
        : null;
    const snippet = searchQuery.trim()
      ? extractSearchSnippet(bodiesById.get(chat.id), searchQuery, searchScope)
      : null;
    const vp = prefs.visibleProps;
    const dateValue = vp.updatedAt
      ? formatAiChatDate(chat.updatedAt)
      : vp.chatDate
        ? formatAiChatDate(chat.chatDate || chat.createdAt)
        : "";

    return (
      <div
        key={chat.id}
        role="button"
        tabIndex={0}
        data-no-preview-promote="true"
        data-ai-chat-id={chat.id}
        data-ai-chat-layout="row"
        draggable
        onDragStart={(e) => handleChatDragStart(e, chat)}
        onDragEnd={clearChatDragState}
        onDragOver={(e) => {
          if (
            !e.dataTransfer.types.includes(CHAT_DRAG_MIME) &&
            !e.dataTransfer.types.includes(CHAT_MULTI_DRAG_MIME)
          ) {
            return;
          }
          if (activeDragChatIdsRef.current.includes(chat.id)) return;
          e.preventDefault();
          const rect = e.currentTarget.getBoundingClientRect();
          const pos: "before" | "after" =
            e.clientY < rect.top + rect.height / 2 ? "before" : "after";
          setChatSiblingDropTarget({ chatId: chat.id, position: pos });
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node)) {
            setChatSiblingDropTarget((prev) =>
              prev?.chatId === chat.id ? null : prev,
            );
          }
        }}
        onDrop={(e) => {
          const droppedIds = extractDroppedChatIds(e.dataTransfer);
          if (droppedIds.length === 0 || droppedIds.includes(chat.id)) {
            clearChatDragState();
            return;
          }
          e.preventDefault();
          const rect = e.currentTarget.getBoundingClientRect();
          const pos: "before" | "after" =
            e.clientY < rect.top + rect.height / 2 ? "before" : "after";
          clearChatDragState();
          handleReorderSiblingChats(droppedIds, chat.id, pos);
        }}
        onTouchStart={(e) => handleCardTouchStart(chat, e)}
        onTouchMove={handleCardTouchMove}
        onTouchEnd={cancelTouchLongPress}
        onTouchCancel={cancelTouchLongPress}
        onClick={(e) => {
          if (isMultiSelectActive || e.shiftKey) {
            e.preventDefault();
            toggleChatSelection(chat.id, e.shiftKey);
            return;
          }
          const wantNewTab = e.ctrlKey || e.metaKey;
          openChatTab(chat.id, {
            newTab: wantNewTab,
            activate: !wantNewTab,
          });
        }}
        onAuxClick={(e) => {
          if (e.button === 1) {
            e.preventDefault();
            openChatTab(chat.id, { newTab: true, activate: false });
          }
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            const wantNewTab = e.ctrlKey || e.metaKey;
            openChatTab(chat.id, {
              newTab: wantNewTab,
              activate: !wantNewTab,
            });
          }
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onOpenContextMenu({ kind: "ai_chat", chat }, e);
        }}
        title={snippet ? `${chat.title}\n${snippet}` : chat.title || "Untitled AI Chat"}
        className={`relative group ${
          vp.wrapTitle ? "min-h-[38px] py-2" : "h-[38px]"
        } px-3 flex items-center justify-between gap-3 transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer select-none`}
        style={{
          backgroundColor: isSelected
            ? "color-mix(in srgb, var(--accent-soft) 65%, transparent)"
            : isKeyboardFocused
              ? "var(--bg-surface-subtle)"
              : "transparent",
          outline: isKeyboardFocused ? "1px solid var(--accent)" : undefined,
          opacity: isDraggingThis ? 0.5 : 1,
        }}
      >
        {dropSide === "before" && (
          <div
            className="absolute left-2 right-2 top-0 h-0.5 rounded-full pointer-events-none z-20"
            style={{ backgroundColor: "var(--accent)" }}
          />
        )}
        {dropSide === "after" && (
          <div
            className="absolute left-2 right-2 bottom-0 h-0.5 rounded-full pointer-events-none z-20"
            style={{ backgroundColor: "var(--accent)" }}
          />
        )}

        <div className="flex items-center gap-2 min-w-0 flex-1">
          <button
            type="button"
            data-grip-handle="true"
            onPointerDown={(e) => handleGripPointerDown(e, chat)}
            onClick={(e) => e.stopPropagation()}
            aria-label="Drag to reorder or move chat"
            title="Drag to reorder or move"
            className="lg:hidden -ml-1 h-7 w-5 flex items-center justify-center rounded touch-none cursor-grab active:cursor-grabbing shrink-0"
            style={{ color: "var(--text-muted)" }}
          >
            <GripVertical className="w-3.5 h-3.5" />
          </button>
          {isMultiSelectActive && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                toggleChatSelection(chat.id, e.shiftKey);
              }}
              aria-label={isSelected ? "Deselect thread" : "Select thread"}
              className="shrink-0 cursor-pointer"
              style={{
                color: isSelected ? "var(--accent)" : "var(--text-muted)",
              }}
            >
              {isSelected ? (
                <CheckSquare className="w-3.5 h-3.5" />
              ) : (
                <Square className="w-3.5 h-3.5" />
              )}
            </button>
          )}
          <span
            className="w-2 h-2 rounded-full shrink-0"
            style={{ backgroundColor: pInfo.dotColor }}
            title={chat.model || pInfo.label}
          />
          {vp.wrapTitle ? (
            <span className="text-[13px] font-medium leading-snug break-words">
              {chat.title || "Untitled AI Chat"}
            </span>
          ) : (
            <TruncatedNoteTitle
              as="span"
              title={chat.title || "Untitled AI Chat"}
              className="text-[13px] font-medium"
            />
          )}
          {vp.model && chat.model && (
            <span
              className="hidden xl:inline text-[11px] truncate max-w-[120px] shrink-0"
              style={{ color: "var(--text-muted)" }}
            >
              {chat.model}
            </span>
          )}
          {vp.tags && chat.tags.length > 0 && (
            <span
              className="hidden lg:inline font-mono text-[10.5px] truncate max-w-[140px] shrink-0"
              style={{ color: "var(--accent)" }}
            >
              {chat.tags
                .slice(0, 2)
                .map((t) => `#${t}`)
                .join(" ")}
            </span>
          )}
          {chat.sourceUrl && (
            <ExternalLink
              className="w-3 h-3 shrink-0 opacity-40"
              aria-hidden="true"
            />
          )}
        </div>

        <div
          className="flex items-center gap-3 text-[11px] shrink-0"
          style={{ color: "var(--text-muted)" }}
        >
          {vp.folder && (
            <span className="hidden md:inline truncate w-[120px] text-right">
              {folderName || "—"}
            </span>
          )}
          {vp.turns && (
            <span className="font-mono tabular-nums w-[46px] text-right shrink-0">
              {chat.turnCount}t
            </span>
          )}
          {dateValue && (
            <span className="hidden sm:inline font-mono tabular-nums w-[78px] text-right shrink-0">
              {dateValue}
            </span>
          )}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setMobileActionChat(chat);
            }}
            aria-label="Conversation actions"
            className="lg:hidden h-7 w-7 -mr-1 flex items-center justify-center rounded-md hover:bg-[var(--bg-surface)] cursor-pointer shrink-0"
            style={{ color: "var(--text-muted)" }}
          >
            <MoreHorizontal className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    );
  };

  const singleTabDisplayItems = useMemo<SingleTabDisplayItem[]>(() => {
    type Bucket = { count: number; lines: string[] };
    const pushBucket = (b: Bucket, title: string) => {
      b.count += 1;
      if (b.lines.length < 3 && title) b.lines.push(title);
    };
    const folderBuckets = new Map<string, Bucket>();
    const modelBuckets = new Map<string, Bucket>();
    const topicBuckets = new Map<string, Bucket>();
    const tagBuckets = new Map<string, Bucket>();
    const allBucket: Bucket = { count: 0, lines: [] };
    const favBucket: Bucket = { count: 0, lines: [] };
    const unfiledBucket: Bucket = { count: 0, lines: [] };
    const hasScopeTab = tabs.some((t) => getActiveDestination(t)?.kind === "scope");
    if (hasScopeTab) {
      for (const c of chatById.values()) {
        const label = c.title?.trim() || "Untitled AI Chat";
        pushBucket(allBucket, label);
        if (c.favorite) pushBucket(favBucket, label);
        if (c.folderId) {
          let fb = folderBuckets.get(c.folderId);
          if (!fb) {
            fb = { count: 0, lines: [] };
            folderBuckets.set(c.folderId, fb);
          }
          pushBucket(fb, label);
        } else {
          pushBucket(unfiledBucket, label);
        }
        if (c.model) {
          const mk = `${c.platform}::${c.model}`;
          let mb = modelBuckets.get(mk);
          if (!mb) {
            mb = { count: 0, lines: [] };
            modelBuckets.set(mk, mb);
          }
          pushBucket(mb, label);
        }
        if (c.topic) {
          let tb = topicBuckets.get(c.topic);
          if (!tb) {
            tb = { count: 0, lines: [] };
            topicBuckets.set(c.topic, tb);
          }
          pushBucket(tb, label);
        }
        for (const t of c.tags || []) {
          let gb = tagBuckets.get(t);
          if (!gb) {
            gb = { count: 0, lines: [] };
            tagBuckets.set(t, gb);
          }
          pushBucket(gb, label);
        }
      }
    }
    const formatChatCount = (count: number) =>
      `${count} ${count === 1 ? "chat" : "chats"}`;

    return tabs.map((tab): SingleTabDisplayItem => {
      const dest = getActiveDestination(tab);
      if (!dest) {
        return {
          tabId: tab.id,
          title: "All AI Chats",
          icon: <Brain className="w-3.5 h-3.5 opacity-85" />,
          previewLines: allBucket.lines,
          previewBadge: allBucket.count > 0 ? formatChatCount(allBucket.count) : undefined,
        };
      }
      if (dest.kind === "chat") {
        const c = chatById.get(dest.chatId);
        const pInfo = c
          ? AI_PLATFORM_META[c.platform] || AI_PLATFORM_META.other
          : AI_PLATFORM_META.other;
        const folderName = c?.folderId ? folderById.get(c.folderId)?.name : null;
        const turnsLabel =
          c && c.turnCount > 0
            ? `${c.turnCount} ${c.turnCount === 1 ? "turn" : "turns"}`
            : undefined;
        return {
          tabId: tab.id,
          title: c?.title?.trim() || "Untitled AI Chat",
          subtitle: folderName || c?.model || pInfo.label,
          icon: (
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{ backgroundColor: pInfo.dotColor }}
            />
          ),
          previewText: c?.previewPrompt?.trim() || undefined,
          previewBadge: turnsLabel
            ? c && c.annotationCount > 0
              ? `${turnsLabel} · ${c.annotationCount}`
              : turnsLabel
            : c && c.annotationCount > 0
              ? `${c.annotationCount} ${c.annotationCount === 1 ? "note" : "notes"}`
              : pInfo.label,
          isSplitPartner: Boolean(
            splitChat && c && splitChat.id === c.id && activeChat?.id !== c.id,
          ),
        };
      }

      const sc = dest.scope;
      if (sc.kind === "folder") {
        const folder = folderById.get(sc.folderId);
        const bucket = folderBuckets.get(sc.folderId);
        return {
          tabId: tab.id,
          title: folder?.name || "Folder",
          subtitle: "Folder",
          icon: (
            <NotePageIcon
              icon={folder?.icon || "Folder"}
              className="w-3.5 h-3.5"
              style={{ color: "var(--accent)" }}
            />
          ),
          previewLines: bucket?.lines,
          previewBadge: bucket ? formatChatCount(bucket.count) : undefined,
          dropTarget: {
            acceptsMimeTypes: [CHAT_DRAG_MIME, CHAT_MULTI_DRAG_MIME],
            onDropDataTransfer: (dt) => {
              const ids = extractDroppedChatIds(dt);
              clearChatDragState();
              if (ids.length > 0) {
                handleMoveChatsToFolder(ids, sc.folderId);
              }
            },
          },
        };
      }
      if (sc.kind === "favorites") {
        return {
          tabId: tab.id,
          title: "Favorites",
          icon: <Star className="w-3.5 h-3.5 opacity-85" />,
          previewLines: favBucket.lines,
          previewBadge: formatChatCount(favBucket.count),
        };
      }
      if (sc.kind === "unfiled") {
        return {
          tabId: tab.id,
          title: "Unfiled",
          icon: <Inbox className="w-3.5 h-3.5 opacity-85" />,
          previewLines: unfiledBucket.lines,
          previewBadge: formatChatCount(unfiledBucket.count),
          dropTarget: {
            acceptsMimeTypes: [CHAT_DRAG_MIME, CHAT_MULTI_DRAG_MIME],
            onDropDataTransfer: (dt) => {
              const ids = extractDroppedChatIds(dt);
              clearChatDragState();
              if (ids.length > 0) {
                handleMoveChatsToFolder(ids, null);
              }
            },
          },
        };
      }
      if (sc.kind === "model") {
        const bucket = modelBuckets.get(`${sc.platform}::${sc.modelName}`);
        return {
          tabId: tab.id,
          title: sc.modelName,
          subtitle: AI_PLATFORM_META[sc.platform]?.label,
          icon: <Cpu className="w-3.5 h-3.5 opacity-85" />,
          previewLines: bucket?.lines,
          previewBadge: bucket ? formatChatCount(bucket.count) : undefined,
        };
      }
      if (sc.kind === "topic") {
        const bucket = topicBuckets.get(sc.topic);
        return {
          tabId: tab.id,
          title: `# ${sc.topic}`,
          subtitle: "Topic",
          icon: <Hash className="w-3.5 h-3.5 opacity-85" />,
          previewLines: bucket?.lines,
          previewBadge: bucket ? formatChatCount(bucket.count) : undefined,
        };
      }
      if (sc.kind === "tag") {
        const bucket = tagBuckets.get(sc.tag);
        return {
          tabId: tab.id,
          title: `#${sc.tag}`,
          subtitle: "Tag",
          icon: <Tag className="w-3.5 h-3.5 opacity-85" />,
          previewLines: bucket?.lines,
          previewBadge: bucket ? formatChatCount(bucket.count) : undefined,
        };
      }
      return {
        tabId: tab.id,
        title: "All AI Chats",
        icon: <Layers className="w-3.5 h-3.5 opacity-85" />,
        previewLines: allBucket.lines,
        previewBadge: formatChatCount(allBucket.count),
      };
    });
  }, [
    tabs,
    chatById,
    folderById,
    splitChat,
    activeChat?.id,
    clearChatDragState,
    handleMoveChatsToFolder,
  ]);

  const splitPickerOpenTabs = useMemo<SplitPickerCandidate[]>(() => {
    const list: SplitPickerCandidate[] = [];
    const seen = new Set<string>();
    for (const tab of tabs) {
      if (tab.id === activeTab?.id) continue;
      const dest = getActiveDestination(tab);
      if (!dest || dest.kind !== "chat") continue;
      if (dest.chatId === activeChat?.id || seen.has(dest.chatId)) continue;
      const c = chatById.get(dest.chatId);
      if (!c) continue;
      seen.add(c.id);
      const pInfo = AI_PLATFORM_META[c.platform] || AI_PLATFORM_META.other;
      const fName = c.folderId ? folderById.get(c.folderId)?.name : null;
      list.push({
        id: c.id,
        title: c.title?.trim() || "Untitled AI Chat",
        subtitle: fName || c.model || pInfo.label,
        icon: (
          <span
            className="w-2 h-2 rounded-full shrink-0"
            style={{ backgroundColor: pInfo.dotColor }}
          />
        ),
      });
    }
    return list;
  }, [tabs, activeTab?.id, activeChat?.id, chatById, folderById]);

  const splitPickerWorkspaceChats = useMemo<SplitPickerCandidate[]>(() => {
    return [...chats]
      .filter((c) => c.id !== activeChat?.id)
      .sort((a, b) =>
        (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt),
      )
      .map((c) => {
        const pInfo = AI_PLATFORM_META[c.platform] || AI_PLATFORM_META.other;
        const fName = c.folderId ? folderById.get(c.folderId)?.name : null;
        return {
          id: c.id,
          title: c.title?.trim() || "Untitled AI Chat",
          subtitle: fName || c.model || pInfo.label,
          icon: (
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{ backgroundColor: pInfo.dotColor }}
            />
          ),
        };
      });
  }, [chats, activeChat?.id, folderById]);

  const newTabHubQuickActions = useMemo<NewTabHubQuickAction[]>(
    () => [
      {
        id: "new-ai-chat",
        label: "New AI Chat",
        icon: <Plus className="w-3.5 h-3.5" />,
        accent: true,
        onTrigger: () => void handleCreateBlankChat(),
      },
      {
        id: "import-transcript",
        label: "Import Transcript",
        icon: <Upload className="w-3.5 h-3.5" />,
        onTrigger: () => openImportModal({ mode: "paste" }),
      },
      {
        id: "new-folder",
        label: "New Folder",
        icon: <FolderPlus className="w-3.5 h-3.5" />,
        onTrigger: () =>
          setFolderModal({
            mode: "create",
            parentId:
              displayScope.kind === "folder" ? displayScope.folderId : null,
            name: "",
            icon: "Folder",
          }),
      },
    ],
    [handleCreateBlankChat, openImportModal, displayScope],
  );

  const newTabHubSmartViews = useMemo<NewTabHubItem<AiVaultDestination>[]>(
    () => [
      {
        key: "ai-sv-all",
        title: "All AI Chats",
        subtitle: `${chats.length} conversations`,
        icon: <Layers className="w-4 h-4" />,
        destination: { kind: "scope", scope: { kind: "all" } },
      },
      {
        key: "ai-sv-fav",
        title: "Favorites",
        subtitle: `${chats.filter((c) => c.favorite).length} starred`,
        icon: <Star className="w-4 h-4" />,
        destination: { kind: "scope", scope: { kind: "favorites" } },
      },
      {
        key: "ai-sv-unfiled",
        title: "Unfiled",
        subtitle: `${chats.filter((c) => !c.folderId).length} conversations`,
        icon: <Inbox className="w-4 h-4" />,
        destination: { kind: "scope", scope: { kind: "unfiled" } },
      },
    ],
    [chats],
  );

  const newTabHubContainers = useMemo<NewTabHubItem<AiVaultDestination>[]>(() => {
    return folders.map((f) => {
      const count = folderStatsById.get(f.id)?.recursiveCount ?? 0;
      return {
        key: `ai-folder-${f.id}`,
        title: f.name,
        subtitle: `${count} ${count === 1 ? "chat" : "chats"}`,
        icon: <NotePageIcon icon={f.icon || "Folder"} className="w-4 h-4" />,
        destination: {
          kind: "scope",
          scope: { kind: "folder", folderId: f.id },
        },
      };
    });
  }, [folders, folderStatsById]);

  const newTabHubRecentChats = useMemo<NewTabHubItem<AiVaultDestination>[]>(() => {
    return [...chats]
      .sort((a, b) =>
        (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt),
      )
      .map((c) => {
        const pInfo = AI_PLATFORM_META[c.platform] || AI_PLATFORM_META.other;
        const fName = c.folderId ? folderById.get(c.folderId)?.name : null;
        return {
          key: `ai-chat-${c.id}`,
          title: c.title?.trim() || "Untitled AI Chat",
          subtitle: fName || c.model || pInfo.label,
          meta: `${c.turnCount}t`,
          icon: (
            <span
              className="w-2.5 h-2.5 rounded-full shrink-0"
              style={{ backgroundColor: pInfo.dotColor }}
            />
          ),
          destination: { kind: "chat", chatId: c.id },
        };
      });
  }, [chats, folderById]);

  const sortedFoldersList = useMemo(
    () =>
      [...folders].sort(
        (a, b) =>
          (a.sortOrder ?? 0) - (b.sortOrder ?? 0) ||
          a.name.localeCompare(b.name),
      ),
    [folders],
  );

  const emptyPickerQuickActions = useMemo<EmptyPickerQuickAction[]>(
    () => [
      {
        id: "ai-picker-new-chat",
        label: "New AI Chat",
        description: "Start a blank thread",
        icon: <Plus className="w-4 h-4" />,
        accent: true,
        onClick: () => void handleCreateBlankChatInFolder(null),
      },
      {
        id: "ai-picker-import",
        label: "Import Transcript",
        description: "Markdown, text, or JSON",
        icon: <Upload className="w-4 h-4" />,
        onClick: () => openImportModal({ mode: "paste" }),
      },
      {
        id: "ai-picker-new-folder",
        label: "New Folder",
        description: "Group conversations",
        icon: <FolderPlus className="w-4 h-4" />,
        onClick: () =>
          setFolderModal({
            mode: "create",
            parentId: null,
            name: "",
            icon: "Folder",
          }),
      },
      {
        id: "ai-picker-all-chats",
        label: "All AI Chats",
        description: `${chats.length} ${chats.length === 1 ? "chat" : "chats"}`,
        icon: <Layers className="w-4 h-4" />,
        onClick: () =>
          handleSelectScope({ kind: "all" }, { newTab: true, activate: true }),
      },
    ],
    [handleCreateBlankChatInFolder, openImportModal, chats.length, handleSelectScope],
  );

  const emptyPickerFolders = useMemo<EmptyPickerFolderCard[]>(() => {
    return sortedFoldersList.map((f) => {
      const count = folderStatsById.get(f.id)?.recursiveCount ?? 0;
      const parentName = f.parentId ? folderById.get(f.parentId)?.name : undefined;
      return {
        id: f.id,
        title: f.name,
        subtitle: parentName,
        meta: `${count} ${count === 1 ? "chat" : "chats"}`,
        icon: <NotePageIcon icon={f.icon || "Folder"} className="w-4 h-4" />,
        onClick: () => {
          setSearchQuery("");
          handleSelectScope(
            { kind: "folder", folderId: f.id },
            { newTab: true, activate: true },
          );
        },
      };
    });
  }, [sortedFoldersList, folderStatsById, folderById, handleSelectScope]);

  const emptyPickerRecents = useMemo<EmptyPickerRecentCard[]>(() => {
    return [...chats]
      .sort((a, b) =>
        (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt),
      )
      .slice(0, 12)
      .map((c) => {
        const pInfo = AI_PLATFORM_META[c.platform] || AI_PLATFORM_META.other;
        const fName = c.folderId ? folderById.get(c.folderId)?.name : null;
        return {
          id: c.id,
          title: c.title?.trim() || "Untitled AI Chat",
          subtitle: fName || c.model || pInfo.label,
          meta: `${c.turnCount}t · ${formatAiChatDate(c.chatDate || c.createdAt)}`,
          icon: (
            <span
              className="w-2.5 h-2.5 rounded-full shrink-0"
              style={{ backgroundColor: pInfo.dotColor }}
            />
          ),
          badge: c.favorite ? (
            <Star className="w-3 h-3 shrink-0 fill-amber-400 text-amber-400" />
          ) : undefined,
          onClick: () => openChatTab(c.id, { newTab: true, activate: true }),
        };
      });
  }, [chats, folderById, openChatTab]);

  const pickerSearchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q || !showEmptyPicker) return { folders: [] as AiChatFolder[], chats: [] as AiChatRecord[] };
    const matchedFolders = sortedFoldersList.filter((f) => {
      const crumb = getAiFolderBreadcrumb(folders, f.id)
        .map((x) => x.name)
        .join(" / ")
        .toLowerCase();
      return f.name.toLowerCase().includes(q) || crumb.includes(q);
    });
    const matchedChats = [...chats]
      .filter((chat) => {
        const body = bodiesById.get(chat.id);
        const metaMatch = [
          chat.title,
          chat.model,
          chat.topic || "",
          chat.tags.join(" "),
          chat.previewPrompt || "",
        ]
          .join(" ")
          .toLowerCase()
          .includes(q);
        if (searchScope === "prompts") {
          return Boolean(body?.searchPromptText?.includes(q) || metaMatch);
        }
        if (searchScope === "replies") {
          return Boolean(body?.searchReplyText?.includes(q) || metaMatch);
        }
        return Boolean(body?.searchText?.includes(q) || metaMatch);
      })
      .sort((a, b) =>
        (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt),
      )
      .slice(0, 32);
    return { folders: matchedFolders, chats: matchedChats };
  }, [
    searchQuery,
    showEmptyPicker,
    sortedFoldersList,
    folders,
    chats,
    bodiesById,
    searchScope,
  ]);

  return (
    <div
      className="flex-1 min-h-0 h-full lg:h-dvh flex overflow-hidden"
      style={{ backgroundColor: "var(--bg-canvas)" }}
    >
      <AiVaultSidebar
        chats={chats}
        folders={folders}
        scope={displayScope}
        isScopeActiveOnCanvas={!showEmptyPicker && hasOpenTabs && !activeChat}
        width={prefs.sidebarWidth}
        isCollapsedDesktop={prefs.sidebarCollapsedDesktop}
        expandedFolders={prefs.expandedFolders}
        onToggleExpandFolder={(folderId) =>
          updatePrefs((prev) => ({
            ...prev,
            expandedFolders: {
              ...prev.expandedFolders,
              [folderId]: !(prev.expandedFolders[folderId] ?? true),
            },
          }))
        }
        onWidthChange={(w) => updatePrefs({ sidebarWidth: w })}
        onSelectScope={handleSelectScope}
        onCreateFolder={(parentId) =>
          setFolderModal({
            mode: "create",
            parentId,
            name: "",
            icon: "Folder",
          })
        }
        onEditFolder={(folder) =>
          setFolderModal({
            mode: "edit",
            parentId: folder.parentId ?? null,
            folder,
            name: folder.name,
            icon: folder.icon || "Folder",
          })
        }
        onDeleteFolder={(folder) =>
          setConfirmDelete({ kind: "folder", folder })
        }
        onReorderFolder={reorderAiChatFolders}
        onMoveChatToFolder={handleMoveChatsToFolder}
        onOpenContextMenu={onOpenContextMenu}
        onOpenChat={(chatId, opts) => openChatTab(chatId, opts)}
        onNewChat={() => void handleCreateBlankChat()}
        onOpenImport={() => openImportModal({ mode: "paste" })}
        onOpenDisplaySettings={() => setGlobalDisplayOpen(true)}
      />

      <div className="flex-1 min-w-0 h-full flex flex-col overflow-hidden">
        <SingleTabStrip
          ariaLabel="Open AI Vault tabs"
          tabs={singleTabDisplayItems}
          activeTabId={activeTab?.id ?? null}
          desktopSidebarCollapsed={prefs.sidebarCollapsedDesktop}
          onToggleDesktopSidebar={() =>
            updatePrefs((p) => ({
              ...p,
              sidebarCollapsedDesktop: !p.sidebarCollapsedDesktop,
            }))
          }
          mobileTitle={
            showEmptyPicker
              ? "AI Vault"
              : activeChat
                ? activeChat.title || "Untitled AI Chat"
                : scopeTitle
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
          }}
          onCloseTab={handleCloseTab}
          onCloseOtherTabs={handleCloseOtherTabs}
          onCloseAllTabs={handleCloseAllTabs}
          onDuplicateTab={handleDuplicateTab}
          onReorderTabs={handleReorderSingleTabs}
          onOpenNewTabHub={() => setNewTabHubOpen(true)}
          onToggleSplitTab={handleToggleSplitTab}
          tabSheetTitle="Open AI Vault Tabs"
        />

        {!showEmptyPicker && activeChat ? (
          <div
            className={`flex-1 min-h-0 flex ${
              splitChat ? "lg:grid lg:grid-cols-2 lg:divide-x lg:divide-[var(--border-subtle)]" : ""
            } overflow-hidden`}
          >
            <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden">
              <AiVaultReader
                key={activeChat.id}
                chat={activeChat}
                folders={folders}
                allVaultTags={allVaultTags}
                allNotes={allNotes}
                allBooks={allBooks}
                inspectorOpenDesktop={prefs.inspectorOpenDesktop}
                inspectorTab={prefs.inspectorTab}
                connMode={prefs.connMode}
                outlineMode={prefs.outlineMode}
                displayPrefs={prefs.displayPrefs}
                isSplitView={Boolean(splitChat)}
                splitPickerOpenTabs={splitPickerOpenTabs}
                splitPickerWorkspaceChats={splitPickerWorkspaceChats}
                onSelectSplitChat={handleSelectSplitChat}
                onCloseSplitPane={() => setSplitChatId(null)}
                onOpenQuickSwitcher={() => setQuickSwitcherOpen(true)}
                onSelectScope={(nextScope) => handleSelectScope(nextScope)}
                onToggleInspectorDesktop={() =>
                  updatePrefs((p) => ({
                    ...p,
                    inspectorOpenDesktop: !p.inspectorOpenDesktop,
                  }))
                }
                onInspectorTabChange={(inspectorTab) =>
                  updatePrefs({ inspectorTab, inspectorOpenDesktop: true })
                }
                onConnModeChange={(connMode) => updatePrefs({ connMode })}
                onToggleOutlineMode={() =>
                  updatePrefs((p) => ({
                    ...p,
                    outlineMode: p.outlineMode === "full" ? "compact" : "full",
                  }))
                }
                onDisplayPrefsChange={(displayPrefs) => {
                  const saved = saveAiVaultDisplayPrefs(displayPrefs);
                  updatePrefs({ displayPrefs: saved });
                }}
                onUpdateChatMeta={handleReaderUpdateChatMeta}
                onToggleNoteLink={(noteId) =>
                  handleReaderToggleNoteLink(activeChat.id, noteId)
                }
                onToggleBookLink={(bookId) =>
                  handleReaderToggleBookLink(activeChat.id, bookId)
                }
                onSendToNote={handleSendToNote}
                onDeleteChat={(c) => setConfirmDelete({ kind: "chat", chat: c })}
                onRequestMoveChat={(c) => setMoveModalChatIds([c.id])}
                onRequestRepopulate={(c) => {
                  setAppendChat(null);
                  setReimportChat(c);
                  setImportModalState({ open: true, mode: "paste" });
                }}
                onRequestAppendModal={(c) => {
                  setReimportChat(null);
                  setAppendChat(c);
                  setImportModalState({ open: true, mode: "paste" });
                }}
                onJumpToNote={onJumpToNote}
                onJumpToBookLocation={onJumpToBookLocation}
                onOpenContextMenu={onOpenContextMenu}
                turnHandlersRef={turnHandlersRef}
                onNotify={pushToast}
              />
            </div>

            {splitChat && (
              <div className="hidden lg:flex min-w-0 min-h-0 flex-col overflow-hidden">
                <AiVaultReader
                  key={`split-${splitChat.id}`}
                  chat={splitChat}
                  folders={folders}
                  allVaultTags={allVaultTags}
                  allNotes={allNotes}
                  allBooks={allBooks}
                  inspectorOpenDesktop={false}
                  inspectorTab={prefs.inspectorTab}
                  connMode={prefs.connMode}
                  outlineMode={prefs.outlineMode}
                  displayPrefs={prefs.displayPrefs}
                  isSplitView={true}
                  isSecondaryPane={true}
                  onSelectScope={(nextScope) => handleSelectScope(nextScope)}
                  onCloseSplitPane={() => setSplitChatId(null)}
                  onToggleInspectorDesktop={() => {}}
                  onInspectorTabChange={(inspectorTab) =>
                    updatePrefs({ inspectorTab })
                  }
                  onConnModeChange={(connMode) => updatePrefs({ connMode })}
                  onToggleOutlineMode={() =>
                    updatePrefs((p) => ({
                      ...p,
                      outlineMode: p.outlineMode === "full" ? "compact" : "full",
                    }))
                  }
                  onDisplayPrefsChange={(displayPrefs) => {
                    const saved = saveAiVaultDisplayPrefs(displayPrefs);
                    updatePrefs({ displayPrefs: saved });
                  }}
                  onUpdateChatMeta={handleReaderUpdateChatMeta}
                  onToggleNoteLink={(noteId) =>
                    handleReaderToggleNoteLink(splitChat.id, noteId)
                  }
                  onToggleBookLink={(bookId) =>
                    handleReaderToggleBookLink(splitChat.id, bookId)
                  }
                  onSendToNote={handleSendToNote}
                  onDeleteChat={(c) =>
                    setConfirmDelete({ kind: "chat", chat: c })
                  }
                  onRequestMoveChat={(c) => setMoveModalChatIds([c.id])}
                  onRequestRepopulate={(c) => {
                    setAppendChat(null);
                    setReimportChat(c);
                    setImportModalState({ open: true, mode: "paste" });
                  }}
                  onRequestAppendModal={(c) => {
                    setReimportChat(null);
                    setAppendChat(c);
                    setImportModalState({ open: true, mode: "paste" });
                  }}
                  onJumpToNote={onJumpToNote}
                  onJumpToBookLocation={onJumpToBookLocation}
                  onOpenContextMenu={onOpenContextMenu}
                  turnHandlersRef={turnHandlersRef}
                  onNotify={pushToast}
                />
              </div>
            )}
          </div>
        ) : showEmptyPicker ? (
          <EmptyTabsPickerPage
            title="AI Vault"
            subtitle={`${folders.length} ${
              folders.length === 1 ? "folder" : "folders"
            } · ${chats.length} ${chats.length === 1 ? "conversation" : "conversations"}`}
            icon={<Brain className="w-5 h-5" />}
            searchSlot={
              <div className="flex flex-wrap items-center gap-2">
                <div
                  className="flex-1 min-w-[220px] h-11 pl-3 pr-1.5 rounded-xl border flex items-center gap-2"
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
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search folders, titles, prompts, replies, code, tags..."
                    className="flex-1 min-w-0 bg-transparent text-xs sm:text-sm outline-none"
                    style={{ color: "var(--text-primary)" }}
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery("")}
                      aria-label="Clear search"
                      className="h-7 w-7 flex items-center justify-center rounded-md hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
                      style={{ color: "var(--text-muted)" }}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <div
                    className="h-4 w-px shrink-0"
                    style={{ backgroundColor: "var(--border-subtle)" }}
                  />
                  <select
                    value={searchScope}
                    onChange={(e) =>
                      setSearchScope(e.target.value as AiVaultSearchScope)
                    }
                    aria-label="Search scope"
                    className="h-7 px-1.5 rounded text-xs font-medium bg-transparent outline-none cursor-pointer shrink-0"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    <option value="all">All text</option>
                    <option value="prompts">Prompts</option>
                    <option value="replies">Replies</option>
                  </select>
                </div>

                <button
                  type="button"
                  onClick={() => setQuickSwitcherOpen(true)}
                  title="Quick Switcher (Ctrl+K)"
                  className="hidden md:inline-flex h-11 px-3 rounded-xl border text-xs font-medium items-center gap-1.5 hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-secondary)",
                  }}
                >
                  <Search className="w-3.5 h-3.5" />
                  <kbd className="text-[11px] font-mono">⌘K</kbd>
                </button>
              </div>
            }
            isSearching={Boolean(searchQuery.trim())}
            searchResultsContent={
              <div className="space-y-5">
                {pickerSearchResults.folders.length > 0 && (
                  <section aria-label="Matching folders" className="space-y-2">
                    <h2
                      className="text-[11px] font-semibold uppercase tracking-wider px-0.5"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Folders ({pickerSearchResults.folders.length})
                    </h2>
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
                      {pickerSearchResults.folders.map((f) => {
                        const count =
                          folderStatsById.get(f.id)?.recursiveCount ?? 0;
                        return (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() => {
                              setSearchQuery("");
                              handleSelectScope(
                                { kind: "folder", folderId: f.id },
                                { newTab: true, activate: true },
                              );
                            }}
                            className="rounded-xl border p-3 text-left transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer flex items-center gap-2.5 min-w-0"
                            style={{
                              backgroundColor: "var(--bg-surface)",
                              borderColor: "var(--border-subtle)",
                            }}
                          >
                            <NotePageIcon
                              icon={f.icon || "Folder"}
                              className="w-4 h-4 shrink-0"
                              style={{ color: "var(--accent)" }}
                            />
                            <div className="min-w-0">
                              <div className="text-xs font-semibold truncate">
                                {f.name}
                              </div>
                              <div
                                className="text-[11px] font-mono tabular-nums"
                                style={{ color: "var(--text-muted)" }}
                              >
                                {count} {count === 1 ? "chat" : "chats"}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </section>
                )}

                <section aria-label="Matching conversations" className="space-y-2">
                  <h2
                    className="text-[11px] font-semibold uppercase tracking-wider px-0.5"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Conversations ({pickerSearchResults.chats.length})
                  </h2>
                  {pickerSearchResults.chats.length === 0 ? (
                    <div
                      className="rounded-xl border border-dashed px-4 py-10 text-center text-xs"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-muted)",
                      }}
                    >
                      No conversations match &ldquo;{searchQuery.trim()}&rdquo;.
                    </div>
                  ) : (
                    <div
                      className="rounded-xl border overflow-hidden divide-y divide-[var(--border-subtle)]"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                      }}
                    >
                      {pickerSearchResults.chats.map((chat) => {
                        const pInfo =
                          AI_PLATFORM_META[chat.platform] ||
                          AI_PLATFORM_META.other;
                        const folderLabel = chat.folderId
                          ? folderById.get(chat.folderId)?.name || "Folder"
                          : "Unfiled";
                        const snippet = extractSearchSnippet(
                          bodiesById.get(chat.id),
                          searchQuery,
                          searchScope,
                        );
                        return (
                          <button
                            key={chat.id}
                            type="button"
                            onClick={() =>
                              openChatTab(chat.id, {
                                newTab: true,
                                activate: true,
                              })
                            }
                            className="w-full px-3.5 py-2.5 text-left hover:bg-[var(--bg-surface-hover)] cursor-pointer transition-colors space-y-1"
                          >
                            <div className="flex items-center justify-between gap-2 min-w-0">
                              <div className="flex items-center gap-2 min-w-0">
                                <span
                                  className="w-2.5 h-2.5 rounded-full shrink-0"
                                  style={{ backgroundColor: pInfo.dotColor }}
                                />
                                <span
                                  className="text-xs font-semibold truncate"
                                  style={{ color: "var(--text-primary)" }}
                                >
                                  {chat.title?.trim() || "Untitled AI Chat"}
                                </span>
                              </div>
                              <span
                                className="text-[11px] font-mono tabular-nums shrink-0"
                                style={{ color: "var(--text-muted)" }}
                              >
                                {folderLabel} · {chat.turnCount}t ·{" "}
                                {formatAiChatDate(
                                  chat.chatDate || chat.createdAt,
                                )}
                              </span>
                            </div>
                            {snippet && (
                              <p
                                className="text-[11.5px] leading-relaxed line-clamp-2 pl-4.5"
                                style={{ color: "var(--text-secondary)" }}
                              >
                                <HighlightedSnippet
                                  text={snippet}
                                  query={searchQuery}
                                />
                              </p>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </section>
              </div>
            }
            quickActions={emptyPickerQuickActions}
            foldersSectionTitle="Folders"
            folders={emptyPickerFolders}
            foldersEmptyMessage="No folders yet. Create one to organize your AI conversations."
            recentsSectionTitle="Recent Conversations"
            recents={emptyPickerRecents}
            recentsEmptyMessage="No AI conversations saved yet."
          />
        ) : (
          <div className="relative flex-1 min-h-0 flex overflow-hidden">
            {isHubScope && activeHubKind && (
              <AiVaultSmartHubPane
                hubKind={activeHubKind}
                entries={activeHubEntries}
                totalChatsCount={hubTotalChatsCount}
                selectedKey={activeHubSelectedKey}
                searchQuery={hubSearch}
                onSearchChange={setHubSearch}
                onSelectEntry={handleSelectHubEntry}
                onOpenContextMenu={onOpenContextMenu}
                className={
                  hubMobileShowList
                    ? "hidden md:flex md:w-[250px] lg:w-[276px] shrink-0"
                    : "flex w-full md:w-[250px] lg:w-[276px] shrink-0"
                }
              />
            )}
            <div
              className={`relative flex-1 min-w-0 min-h-0 flex-col overflow-hidden ${
                isHubScope && !hubMobileShowList ? "hidden md:flex" : "flex"
              }`}
            onDragOver={(e) => {
              if (e.dataTransfer.types.includes("Files")) {
                e.preventDefault();
                setHomeFileDragActive(true);
              }
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                setHomeFileDragActive(false);
              }
            }}
            onDrop={(e) => {
              setHomeFileDragActive(false);
              const files = Array.from(e.dataTransfer.files || []).filter((f) =>
                /\.(md|markdown|txt|json)$/i.test(f.name),
              );
              if (files.length > 0) {
                e.preventDefault();
                openImportModal({ mode: "file", files });
              }
            }}
          >
            {/* Global File Drop Overlay */}
            {homeFileDragActive && (
              <div
                className="absolute inset-3 z-40 rounded-2xl border-2 border-dashed flex flex-col items-center justify-center gap-2 pointer-events-none backdrop-blur-[2px]"
                style={{
                  backgroundColor:
                    "color-mix(in srgb, var(--bg-canvas) 88%, transparent)",
                  borderColor: "var(--accent)",
                }}
              >
                <Upload className="w-8 h-8" style={{ color: "var(--accent)" }} />
                <p className="font-display text-sm font-semibold">
                  Drop Markdown, Text, or JSON to import
                </p>
                <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                  Supports single files, batch `.md` notes, and ChatGPT/Claude JSON exports
                </p>
              </div>
            )}

            {/* Top Header & Streamlined Controls */}
            <div
              className="shrink-0 px-4 sm:px-6 lg:px-8 pt-4 pb-3 border-b space-y-2.5"
              style={{
                backgroundColor: "var(--bg-canvas)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <header className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <div className="min-w-0 flex-1 space-y-0.5">
                    {/* Interactive Horizontally Scrollable Non-Truncated Breadcrumb Trail */}
                    {displayScope.kind !== "all" && (
                      <nav
                        aria-label="Scope breadcrumb"
                        className="flex items-center gap-1 text-[11px] overflow-x-auto no-scrollbar touch-pan-x whitespace-nowrap pb-0.5"
                        style={{ color: "var(--text-muted)" }}
                      >
                        <button
                          type="button"
                          onClick={() => handleSelectScope({ kind: "all" })}
                          className="hover:underline cursor-pointer shrink-0 whitespace-nowrap"
                        >
                          All AI Chats
                        </button>
                        {displayScope.kind === "folder" &&
                          scopeFolderBreadcrumb.slice(0, -1).map((f) => (
                            <React.Fragment key={f.id}>
                              <ChevronRight className="w-3 h-3 shrink-0 opacity-60" />
                              <button
                                type="button"
                                onClick={() =>
                                  handleSelectScope({
                                    kind: "folder",
                                    folderId: f.id,
                                  })
                                }
                                className="hover:underline cursor-pointer shrink-0 whitespace-nowrap"
                              >
                                {f.name}
                              </button>
                            </React.Fragment>
                          ))}
                        <ChevronRight className="w-3 h-3 shrink-0 opacity-60" />
                        <span
                          className="font-medium shrink-0 whitespace-nowrap"
                          style={{ color: "var(--text-secondary)" }}
                        >
                          {scopeTitle}
                        </span>
                      </nav>
                    )}

                    <div className="flex items-center gap-2 min-w-0">
                      {isHubScope && (
                        <button
                          type="button"
                          onClick={() => setHubMobileShowList(false)}
                          aria-label={`Back to ${scopeTitle}`}
                          className="md:hidden h-7 px-2 rounded-lg border text-xs font-medium inline-flex items-center gap-1 hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
                          style={{
                            backgroundColor: "var(--bg-surface)",
                            borderColor: "var(--border-subtle)",
                            color: "var(--text-secondary)",
                          }}
                        >
                          <ArrowLeft className="w-3.5 h-3.5" />
                          <span>{scopeTitle}</span>
                        </button>
                      )}
                      {isHubScope && activeHubSelectedEntry?.platform && (
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{
                            backgroundColor: (
                              AI_PLATFORM_META[activeHubSelectedEntry.platform] ||
                              AI_PLATFORM_META.other
                            ).dotColor,
                          }}
                        />
                      )}
                      <h1 className="font-display text-lg sm:text-[20px] font-semibold tracking-tight truncate">
                        {isHubScope
                          ? activeHubSelectedEntry
                            ? activeHubKind === "tags"
                              ? `#${activeHubSelectedEntry.label}`
                              : activeHubSelectedEntry.label
                            : `All ${scopeTitle}`
                          : scopeTitle}
                      </h1>
                      <span
                        className="text-xs font-mono tabular-nums shrink-0"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {filteredChats.length}
                      </span>
                      {displayScope.kind === "folder" && (
                        <button
                          type="button"
                          role="switch"
                          aria-checked={prefs.folderIncludeNested}
                          onClick={() =>
                            updatePrefs((prev) => ({
                              ...prev,
                              folderIncludeNested: !prev.folderIncludeNested,
                            }))
                          }
                          title={
                            prefs.folderIncludeNested
                              ? "Showing direct chats and nested sub-folders"
                              : "Showing direct folder chats only"
                          }
                          className="ml-1 h-6 px-2 rounded-md border text-[11px] font-medium inline-flex items-center gap-1.5 hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0 whitespace-nowrap"
                          style={{
                            backgroundColor: prefs.folderIncludeNested
                              ? "var(--accent-soft)"
                              : "var(--bg-surface)",
                            borderColor: prefs.folderIncludeNested
                              ? "var(--accent)"
                              : "var(--border-subtle)",
                            color: prefs.folderIncludeNested
                              ? "var(--accent)"
                              : "var(--text-secondary)",
                          }}
                        >
                          <span>Include Nested</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {chats.length > 0 && (
                    <button
                      type="button"
                      onClick={() => void handleExportVaultBackup()}
                      title="Export full AI Vault JSON backup"
                      className="hidden sm:inline-flex h-8 px-2.5 rounded-lg border text-xs font-medium items-center gap-1.5 hover:bg-[var(--bg-surface-hover)] cursor-pointer whitespace-nowrap shrink-0"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-secondary)",
                      }}
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Backup</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => openImportModal({ mode: "paste" })}
                    className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[var(--bg-surface-hover)] cursor-pointer whitespace-nowrap shrink-0"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-primary)",
                    }}
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Import</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleCreateBlankChat()}
                    className="h-8 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                    style={{
                      backgroundColor: "var(--accent)",
                      color: "var(--accent-fg)",
                    }}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>New AI Chat</span>
                  </button>
                </div>
              </header>

              {/* Streamlined Search Bar + Quick Switcher + Display Properties + Filter/Sort + Select + Display Switcher */}
              <div className="flex flex-wrap items-center gap-2">
                <div
                  className="flex-1 min-w-[220px] h-8 pl-2.5 pr-1 rounded-lg border flex items-center gap-2"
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
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search folders, titles, prompts, replies, code, tags..."
                    className="flex-1 min-w-0 bg-transparent text-xs outline-none"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery("")}
                      aria-label="Clear search"
                      className="h-5 w-5 flex items-center justify-center rounded hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
                      style={{ color: "var(--text-muted)" }}
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                  <div
                    className="h-4 w-px shrink-0"
                    style={{ backgroundColor: "var(--border-subtle)" }}
                  />
                  <select
                    value={searchScope}
                    onChange={(e) =>
                      setSearchScope(e.target.value as AiVaultSearchScope)
                    }
                    aria-label="Search scope"
                    className="h-6 px-1.5 rounded text-[11px] font-medium bg-transparent outline-none cursor-pointer shrink-0"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    <option value="all">All text</option>
                    <option value="prompts">Prompts</option>
                    <option value="replies">Replies</option>
                  </select>
                </div>

                {/* Quick Switcher Button */}
                <button
                  type="button"
                  data-no-preview-promote="true"
                  onClick={() => setQuickSwitcherOpen(true)}
                  title="Quick Switcher (Ctrl+K)"
                  className="hidden md:inline-flex h-8 px-2.5 rounded-lg border text-xs font-medium items-center gap-1.5 hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-secondary)",
                  }}
                >
                  <Search className="w-3.5 h-3.5" />
                  <kbd className="text-[10px] font-mono">⌘K</kbd>
                </button>

                {/* Multi-select Toggle Button */}
                {prefs.displayMode !== "split" && filteredChats.length > 0 && (
                  <button
                    type="button"
                    data-no-preview-promote="true"
                    onClick={() => {
                      if (isMultiSelectActive) {
                        setSelectionMode(false);
                        setSelectedIds(new Set());
                        lastSelectedIdRef.current = null;
                      } else {
                        setSelectionMode(true);
                      }
                    }}
                    title={
                      isMultiSelectActive
                        ? "Exit multi-select"
                        : "Select multiple threads"
                    }
                    className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[var(--bg-surface-hover)] cursor-pointer whitespace-nowrap shrink-0"
                    style={{
                      backgroundColor: isMultiSelectActive
                        ? "var(--accent-soft)"
                        : "var(--bg-surface)",
                      borderColor: isMultiSelectActive
                        ? "var(--accent)"
                        : "var(--border-subtle)",
                      color: isMultiSelectActive
                        ? "var(--accent)"
                        : "var(--text-secondary)",
                    }}
                  >
                    <CheckSquare className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Select</span>
                  </button>
                )}

                {/* Unified View Popover (Layout | Filters | Double Grouping | Sort | Properties) */}
                <div className="relative" ref={viewPopoverRef}>
                  <button
                    type="button"
                    data-no-preview-promote="true"
                    onClick={() => setViewPopoverOpen((v) => !v)}
                    aria-expanded={viewPopoverOpen}
                    title="Layout, filters, grouping, sort, and display properties"
                    className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[var(--bg-surface-hover)] cursor-pointer whitespace-nowrap shrink-0"
                    style={{
                      backgroundColor:
                        viewBadgeCount > 0 || viewPopoverOpen
                          ? "var(--accent-soft)"
                          : "var(--bg-surface)",
                      borderColor:
                        viewBadgeCount > 0 || viewPopoverOpen
                          ? "var(--accent)"
                          : "var(--border-subtle)",
                      color:
                        viewBadgeCount > 0 || viewPopoverOpen
                          ? "var(--accent)"
                          : "var(--text-secondary)",
                    }}
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    <span>View</span>
                    {viewBadgeCount > 0 && (
                      <span
                        className="inline-flex items-center justify-center min-w-[16px] h-4 px-1 rounded-full text-[10px] font-mono font-semibold tabular-nums"
                        style={{
                          backgroundColor: "var(--accent)",
                          color: "var(--accent-fg)",
                        }}
                      >
                        {viewBadgeCount}
                      </span>
                    )}
                  </button>

                  {viewPopoverOpen && (
                    <div
                      data-no-preview-promote="true"
                      className="absolute right-0 top-full mt-1.5 z-40 w-[292px] max-h-[75vh] overflow-y-auto rounded-xl border p-3.5 space-y-3.5"
                      style={{
                        backgroundColor: "var(--bg-elevated)",
                        borderColor: "var(--border-strong)",
                        boxShadow: "var(--shadow-popover)",
                      }}
                    >
                      {/* Layout Mode Switcher */}
                      <div className="space-y-1.5">
                        <span
                          className="block text-[10.5px] font-semibold uppercase tracking-wider"
                          style={{ color: "var(--text-muted)" }}
                        >
                          Layout
                        </span>
                        <div
                          className="grid grid-cols-3 p-0.5 rounded-lg border"
                          style={{
                            backgroundColor: "var(--bg-surface-subtle)",
                            borderColor: "var(--border-subtle)",
                          }}
                        >
                          {(
                            [
                              { id: "grid", label: "Cards", Icon: LayoutGrid },
                              { id: "table", label: "Quiet", Icon: List },
                              { id: "split", label: "Split", Icon: Columns2 },
                            ] as const
                          ).map(({ id, label, Icon }) => {
                            const active = prefs.displayMode === id;
                            return (
                              <button
                                key={id}
                                type="button"
                                onClick={() => updatePrefs({ displayMode: id })}
                                className="h-7 px-2 flex items-center justify-center gap-1.5 rounded-md text-[11.5px] font-medium cursor-pointer transition-colors"
                                style={{
                                  backgroundColor: active
                                    ? "var(--bg-surface)"
                                    : "transparent",
                                  color: active
                                    ? "var(--accent)"
                                    : "var(--text-muted)",
                                }}
                              >
                                <Icon className="w-3.5 h-3.5" />
                                <span>{label}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Double Grouping */}
                      <div
                        className="pt-2.5 border-t space-y-2"
                        style={{ borderColor: "var(--border-subtle)" }}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className="text-[10.5px] font-semibold uppercase tracking-wider"
                            style={{ color: "var(--text-muted)" }}
                          >
                            Grouping
                          </span>
                          {nestedGroupedChats && allGroupKeys.length > 0 && (
                            <button
                              type="button"
                              onClick={toggleAllGroupsCollapsed}
                              className="text-[11px] font-medium hover:underline cursor-pointer"
                              style={{ color: "var(--accent)" }}
                            >
                              {allGroupsCollapsed ? "Expand all" : "Collapse all"}
                            </button>
                          )}
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <label className="space-y-1">
                            <span
                              className="block text-[10.5px]"
                              style={{ color: "var(--text-muted)" }}
                            >
                              Group by
                            </span>
                            <select
                              value={prefs.groupBy}
                              onChange={(e) => {
                                const nextGroup = e.target.value as AiVaultGroupBy;
                                updatePrefs((prev) => ({
                                  ...prev,
                                  groupBy: nextGroup,
                                  thenBy:
                                    nextGroup === "none" ||
                                    prev.thenBy === nextGroup
                                      ? "none"
                                      : prev.thenBy,
                                }));
                              }}
                              className="w-full h-8 px-2 rounded-lg border text-xs outline-none cursor-pointer"
                              style={{
                                backgroundColor: "var(--bg-canvas)",
                                borderColor: "var(--border-subtle)",
                              }}
                            >
                              {AI_VAULT_GROUP_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                          </label>
                          <label className="space-y-1">
                            <span
                              className="block text-[10.5px]"
                              style={{ color: "var(--text-muted)" }}
                            >
                              Then by
                            </span>
                            <select
                              value={
                                prefs.groupBy === "none" ? "none" : prefs.thenBy
                              }
                              disabled={prefs.groupBy === "none"}
                              onChange={(e) =>
                                updatePrefs({
                                  thenBy: e.target.value as AiVaultGroupBy,
                                })
                              }
                              className="w-full h-8 px-2 rounded-lg border text-xs outline-none cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                              style={{
                                backgroundColor: "var(--bg-canvas)",
                                borderColor: "var(--border-subtle)",
                              }}
                            >
                              {AI_VAULT_GROUP_OPTIONS.filter(
                                (opt) =>
                                  opt.value === "none" ||
                                  opt.value !== prefs.groupBy,
                              ).map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                          </label>
                        </div>
                      </div>

                      {/* Sort By */}
                      <div className="space-y-1">
                        <label
                          className="block text-[10.5px] font-semibold uppercase tracking-wider"
                          style={{ color: "var(--text-muted)" }}
                        >
                          Sort By
                        </label>
                        <div className="flex items-center gap-1.5">
                          <select
                            value={prefs.sortKey}
                            onChange={(e) => {
                              const nextKey = e.target.value as AiVaultSortKey;
                              updatePrefs({
                                sortKey: nextKey,
                                sortDir:
                                  nextKey === "title" || nextKey === "custom"
                                    ? "asc"
                                    : "desc",
                              });
                            }}
                            className="flex-1 min-w-0 h-8 px-2 rounded-lg border text-xs outline-none cursor-pointer"
                            style={{
                              backgroundColor: "var(--bg-canvas)",
                              borderColor: "var(--border-subtle)",
                            }}
                          >
                            <option value="updated">Recently Updated</option>
                            <option value="chatDate">Chat Date</option>
                            <option value="turns">Turn Count</option>
                            <option value="title">Title</option>
                            <option value="custom">Custom Order</option>
                          </select>
                          <button
                            type="button"
                            onClick={() =>
                              updatePrefs((prev) => ({
                                ...prev,
                                sortDir: prev.sortDir === "asc" ? "desc" : "asc",
                              }))
                            }
                            title={
                              prefs.sortDir === "asc"
                                ? "Ascending (click to reverse)"
                                : "Descending (click to reverse)"
                            }
                            className="h-8 w-8 rounded-lg border flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
                            style={{
                              backgroundColor: "var(--bg-canvas)",
                              borderColor: "var(--border-subtle)",
                              color: "var(--text-secondary)",
                            }}
                          >
                            {prefs.sortDir === "asc" ? (
                              <ArrowUp className="w-3.5 h-3.5" />
                            ) : (
                              <ArrowDown className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      </div>

                      {/* Filters */}
                      <div
                        className="pt-2.5 border-t space-y-2"
                        style={{ borderColor: "var(--border-subtle)" }}
                      >
                        <span
                          className="block text-[10.5px] font-semibold uppercase tracking-wider"
                          style={{ color: "var(--text-muted)" }}
                        >
                          Filters
                        </span>
                        <select
                          value={platformFilter}
                          onChange={(e) =>
                            setPlatformFilter(e.target.value as AiPlatform | "all")
                          }
                          aria-label="Filter by platform"
                          className="w-full h-8 px-2 rounded-lg border text-xs outline-none cursor-pointer"
                          style={{
                            backgroundColor: "var(--bg-canvas)",
                            borderColor: "var(--border-subtle)",
                          }}
                        >
                          <option value="all">All Platforms</option>
                          {AI_PLATFORM_LIST.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.label}
                            </option>
                          ))}
                        </select>
                        <div className="space-y-1">
                          <button
                            type="button"
                            onClick={() => setOnlyWithCode((v) => !v)}
                            className="w-full h-8 px-2.5 rounded-lg border text-xs font-medium flex items-center justify-between cursor-pointer"
                            style={{
                              backgroundColor: onlyWithCode
                                ? "var(--accent-soft)"
                                : "var(--bg-canvas)",
                              borderColor: onlyWithCode
                                ? "var(--accent)"
                                : "var(--border-subtle)",
                              color: onlyWithCode
                                ? "var(--accent)"
                                : "var(--text-secondary)",
                            }}
                          >
                            <span className="inline-flex items-center gap-1.5">
                              <Code2 className="w-3.5 h-3.5" />
                              <span>Contains code blocks</span>
                            </span>
                            {onlyWithCode && <Check className="w-3.5 h-3.5" />}
                          </button>

                          <button
                            type="button"
                            onClick={() => setOnlyAnnotated((v) => !v)}
                            className="w-full h-8 px-2.5 rounded-lg border text-xs font-medium flex items-center justify-between cursor-pointer"
                            style={{
                              backgroundColor: onlyAnnotated
                                ? "var(--accent-soft)"
                                : "var(--bg-canvas)",
                              borderColor: onlyAnnotated
                                ? "var(--accent)"
                                : "var(--border-subtle)",
                              color: onlyAnnotated
                                ? "var(--accent)"
                                : "var(--text-secondary)",
                            }}
                          >
                            <span className="inline-flex items-center gap-1.5">
                              <MessageSquareText className="w-3.5 h-3.5" />
                              <span>Has highlights or notes</span>
                            </span>
                            {onlyAnnotated && <Check className="w-3.5 h-3.5" />}
                          </button>
                        </div>
                      </div>

                      {/* Card & Row Properties */}
                      <div
                        className="pt-2.5 border-t space-y-1.5"
                        style={{ borderColor: "var(--border-subtle)" }}
                      >
                        <div className="flex items-center justify-between">
                          <span
                            className="text-[10.5px] font-semibold uppercase tracking-wider"
                            style={{ color: "var(--text-muted)" }}
                          >
                            Show on Items
                          </span>
                          {hiddenPropsCount > 0 && (
                            <button
                              type="button"
                              onClick={resetVisibleProps}
                              className="text-[11px] hover:underline cursor-pointer"
                              style={{ color: "var(--accent)" }}
                            >
                              Reset
                            </button>
                          )}
                        </div>
                        <div className="space-y-0.5">
                          {(
                            [
                              { key: "model", label: "Model badge" },
                              { key: "turns", label: "Turn count" },
                              { key: "folder", label: "Folder" },
                              { key: "tags", label: "Tags" },
                              { key: "chatDate", label: "Chat date" },
                              { key: "updatedAt", label: "Show Updated time" },
                              { key: "snippet", label: "Snippet preview (Cards)" },
                              { key: "wrapTitle", label: "Wrap long titles" },
                            ] as Array<{ key: AiVaultVisiblePropKey; label: string }>
                          ).map((prop) => {
                            const on = prefs.visibleProps[prop.key];
                            return (
                              <button
                                key={prop.key}
                                type="button"
                                onClick={() => toggleVisibleProp(prop.key)}
                                className="w-full h-7 px-2 rounded-lg flex items-center justify-between text-xs hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                                style={{
                                  color: on
                                    ? "var(--text-primary)"
                                    : "var(--text-muted)",
                                }}
                              >
                                <span>{prop.label}</span>
                                {on && (
                                  <Check
                                    className="w-3.5 h-3.5"
                                    style={{ color: "var(--accent)" }}
                                  />
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {viewBadgeCount > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setPlatformFilter("all");
                            setOnlyWithCode(false);
                            setOnlyAnnotated(false);
                            updatePrefs({
                              groupBy: "none",
                              thenBy: "none",
                              visibleProps: { ...DEFAULT_AI_VISIBLE_PROPS },
                            });
                          }}
                          className="w-full h-7 rounded-lg border text-[11px] font-medium hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                          style={{
                            borderColor: "var(--border-subtle)",
                            color: "var(--text-secondary)",
                          }}
                        >
                          Reset all filters, grouping &amp; display
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Active Filter Indicators (only shown when active) */}
              {activeFilterCount > 0 && (
                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  <span style={{ color: "var(--text-muted)" }}>Active:</span>
                  {platformFilter !== "all" && (
                    <button
                      type="button"
                      onClick={() => setPlatformFilter("all")}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                      style={{
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-secondary)",
                      }}
                    >
                      <span>{AI_PLATFORM_META[platformFilter].label}</span>
                      <X className="w-3 h-3" />
                    </button>
                  )}
                  {onlyWithCode && (
                    <button
                      type="button"
                      onClick={() => setOnlyWithCode(false)}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                      style={{
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-secondary)",
                      }}
                    >
                      <span>Code</span>
                      <X className="w-3 h-3" />
                    </button>
                  )}
                  {onlyAnnotated && (
                    <button
                      type="button"
                      onClick={() => setOnlyAnnotated(false)}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                      style={{
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-secondary)",
                      }}
                    >
                      <span>Highlights</span>
                      <X className="w-3 h-3" />
                    </button>
                  )}
                  {prefs.groupBy !== "none" && (
                    <button
                      type="button"
                      onClick={() => updatePrefs({ groupBy: "none", thenBy: "none" })}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                      style={{
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-secondary)",
                      }}
                    >
                      <span>
                        Group: {getGroupByLabel(prefs.groupBy)}
                        {prefs.thenBy !== "none" && prefs.thenBy !== prefs.groupBy
                          ? ` → ${getGroupByLabel(prefs.thenBy)}`
                          : ""}
                      </span>
                      <X className="w-3 h-3" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setPlatformFilter("all");
                      setOnlyWithCode(false);
                      setOnlyAnnotated(false);
                      updatePrefs({ groupBy: "none", thenBy: "none" });
                    }}
                    className="text-[11px] hover:underline cursor-pointer"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Clear all
                  </button>
                </div>
              )}
            </div>

            {/* Body: Split Preview vs Scrollable Cards/Quiet Ledger */}
            {filteredChats.length === 0 && folderShelfItems.length === 0 ? (
              <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 lg:px-8 py-8">
                <div
                  className="max-w-lg mx-auto my-8 rounded-2xl border p-8 text-center space-y-4"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <Brain
                    className="w-8 h-8 mx-auto opacity-75"
                    style={{ color: "var(--accent)" }}
                  />
                  <div className="space-y-1.5">
                    <h2 className="font-display text-base font-semibold">
                      {chats.length === 0
                        ? "Capture and organize your AI threads"
                        : "No matching AI conversations"}
                    </h2>
                    <p
                      className="text-xs leading-relaxed"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {chats.length === 0
                        ? "Start a blank thread to write or paste turns directly, drop .md / .txt / .json files anywhere here, or press ⌘V / Ctrl+V on this page to import a Markdown transcript."
                        : "Try clearing a filter or broadening your search terms."}
                    </p>
                  </div>
                  {chats.length === 0 && (
                    <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => void handleCreateBlankChat()}
                        className="h-8 px-4 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        style={{
                          backgroundColor: "var(--accent)",
                          color: "var(--accent-fg)",
                        }}
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>New AI Chat</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openImportModal({ mode: "file" })}
                        className="h-8 px-3.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                        style={{
                          backgroundColor: "var(--bg-canvas)",
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-primary)",
                        }}
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>Import Markdown / JSON</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ) : prefs.displayMode === "split" ? (
              <div className="flex-1 min-h-0 flex overflow-hidden">
                {/* Left Thread List */}
                <div
                  className="w-full md:w-[320px] xl:w-[360px] shrink-0 border-r overflow-y-auto divide-y divide-[var(--border-subtle)]"
                  style={{
                    backgroundColor: "var(--bg-canvas)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  {filteredChats.map((chat) => {
                    const pInfo =
                      AI_PLATFORM_META[chat.platform] || AI_PLATFORM_META.other;
                    const isSelected = effectivePreviewChat?.id === chat.id;
                    const snippet = searchQuery.trim()
                      ? extractSearchSnippet(
                          bodiesById.get(chat.id),
                          searchQuery,
                          searchScope,
                        )
                      : null;

                    return (
                      <div
                        key={chat.id}
                        data-no-preview-promote="true"
                        onTouchStart={(e) => handleCardTouchStart(chat, e)}
                        onTouchMove={handleCardTouchMove}
                        onTouchEnd={cancelTouchLongPress}
                        onTouchCancel={cancelTouchLongPress}
                        onClick={() => setPreviewChatId(chat.id)}
                        onDoubleClick={() =>
                          openChatTab(chat.id, { activate: true })
                        }
                        onContextMenu={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          onOpenContextMenu({ kind: "ai_chat", chat }, e);
                        }}
                        className="group px-4 py-3 cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)] select-none"
                        style={{
                          backgroundColor: isSelected
                            ? "var(--bg-surface)"
                            : "transparent",
                        }}
                      >
                        <div
                          className="flex items-center justify-between gap-2 text-[11px] mb-1"
                          style={{ color: "var(--text-muted)" }}
                        >
                          <span className="inline-flex items-center gap-1.5 truncate">
                            <span
                              className="w-1.5 h-1.5 rounded-full shrink-0"
                              style={{ backgroundColor: pInfo.dotColor }}
                            />
                            <span className="truncate font-medium">
                              {chat.model || pInfo.label}
                            </span>
                          </span>
                          <span className="font-mono tabular-nums shrink-0">
                            {chat.turnCount} turns ·{" "}
                            {formatAiChatDate(chat.chatDate || chat.createdAt)}
                          </span>
                        </div>

                        <div className="flex items-start justify-between gap-2">
                          <TruncatedNoteTitle
                            as="h3"
                            title={chat.title || "Untitled AI Chat"}
                            className="text-xs font-semibold leading-snug"
                            style={{
                              color: isSelected
                                ? "var(--accent)"
                                : "var(--text-primary)",
                            }}
                          />
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                if (
                                  typeof window !== "undefined" &&
                                  window.innerWidth < 1024
                                ) {
                                  setMobileActionChat(chat);
                                  return;
                                }
                                onOpenContextMenu({ kind: "ai_chat", chat }, e);
                              }}
                              aria-label="Conversation actions"
                              title="More actions"
                              className="h-5 w-5 flex items-center justify-center rounded opacity-70 sm:opacity-0 sm:group-hover:opacity-100 hover:bg-[var(--bg-surface)] cursor-pointer"
                              style={{ color: "var(--text-muted)" }}
                            >
                              <MoreHorizontal className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openChatTab(chat.id, {
                                  activate: true,
                                });
                              }}
                              title="Open in tab"
                              className="md:hidden text-[11px] font-medium shrink-0"
                              style={{ color: "var(--accent)" }}
                            >
                              Open
                            </button>
                          </div>
                        </div>

                        {snippet ? (
                          <p
                            className="mt-1 text-[11.5px] leading-relaxed line-clamp-2"
                            style={{ color: "var(--text-secondary)" }}
                          >
                            <HighlightedSnippet text={snippet} query={searchQuery} />
                          </p>
                        ) : chat.previewPrompt ? (
                          <p
                            className="mt-1 text-[11.5px] leading-relaxed line-clamp-2"
                            style={{ color: "var(--text-secondary)" }}
                          >
                            {chat.previewPrompt}
                          </p>
                        ) : null}
                      </div>
                    );
                  })}
                </div>

                {/* Right Live Transcript Preview */}
                {effectivePreviewChat && (
                  <div
                    className="hidden md:flex flex-1 min-w-0 flex-col overflow-hidden"
                    style={{ backgroundColor: "var(--bg-canvas)" }}
                  >
                    <div
                      onContextMenu={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        onOpenContextMenu(
                          { kind: "ai_chat", chat: effectivePreviewChat },
                          e,
                        );
                      }}
                      className="shrink-0 px-6 py-3.5 border-b flex items-start justify-between gap-4"
                      style={{ borderColor: "var(--border-subtle)" }}
                    >
                      <div className="min-w-0 space-y-0.5">
                        <h2 className="font-display text-base font-semibold leading-snug break-words">
                          {effectivePreviewChat.title || "Untitled AI Chat"}
                        </h2>
                        <div
                          className="text-[11px] flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums"
                          style={{ color: "var(--text-muted)" }}
                        >
                          <span>
                            {effectivePreviewChat.model ||
                              AI_PLATFORM_META[effectivePreviewChat.platform]
                                .label}
                          </span>
                          <span>·</span>
                          <span>{effectivePreviewChat.turnCount} turns</span>
                          {effectivePreviewChat.chatDate && (
                            <>
                              <span>·</span>
                              <span>
                                {formatAiChatDate(effectivePreviewChat.chatDate)}
                              </span>
                            </>
                          )}
                          {effectivePreviewChat.folderId &&
                            folderById.get(effectivePreviewChat.folderId) && (
                              <>
                                <span>·</span>
                                <span>
                                  {getAiFolderBreadcrumb(
                                    folders,
                                    effectivePreviewChat.folderId,
                                  )
                                    .map((f) => f.name)
                                    .join(" / ")}
                                </span>
                              </>
                            )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            void handleSendChatToNoteFromHome(
                              effectivePreviewChat,
                            )
                          }
                          className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[var(--bg-surface-hover)] cursor-pointer whitespace-nowrap"
                          style={{
                            backgroundColor: "var(--bg-surface)",
                            borderColor: "var(--border-subtle)",
                            color: "var(--text-secondary)",
                          }}
                        >
                          <FileText className="w-3.5 h-3.5" />
                          <span>Send to Note</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setReimportChat(null);
                            setAppendChat(effectivePreviewChat);
                            setImportModalState({ open: true, mode: "paste" });
                          }}
                          className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[var(--bg-surface-hover)] cursor-pointer whitespace-nowrap"
                          style={{
                            backgroundColor: "var(--bg-surface)",
                            borderColor: "var(--border-subtle)",
                            color: "var(--text-secondary)",
                          }}
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Append</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            openChatTab(effectivePreviewChat.id, {
                              activate: true,
                            })
                          }
                          className="h-8 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                          style={{
                            backgroundColor: "var(--accent)",
                            color: "var(--accent-fg)",
                          }}
                        >
                          <span>Open in Tab</span>
                          <ExternalLink className="w-3 h-3" />
                        </button>
                      </div>
                    </div>

                    <div className="flex-1 min-h-0 overflow-y-auto px-6 py-5">
                      {!previewBody || previewBody.turns.length === 0 ? (
                        <div className="max-w-md mx-auto my-12 text-center space-y-3">
                          <p
                            className="text-xs"
                            style={{ color: "var(--text-muted)" }}
                          >
                            This thread has no turns yet.
                          </p>
                          <button
                            type="button"
                            onClick={() =>
                              openChatTab(effectivePreviewChat.id, {
                                activate: true,
                              })
                            }
                            className="h-8 px-3.5 rounded-lg text-xs font-semibold cursor-pointer"
                            style={{
                              backgroundColor: "var(--accent)",
                              color: "var(--accent-fg)",
                            }}
                          >
                            Open Thread to Write or Paste
                          </button>
                        </div>
                      ) : (
                        <div className="max-w-[740px] mx-auto space-y-5 pb-12">
                          {previewBody.turns.map((turn, idx) => {
                            const isUser = turn.role === "user";
                            const isNote = turn.role === "note";
                            return (
                              <div
                                key={turn.id}
                                className={
                                  isUser
                                    ? "rounded-xl border px-4 py-3.5"
                                    : isNote
                                      ? "rounded-xl border px-4 py-3.5"
                                      : "px-1 py-1"
                                }
                                style={{
                                  backgroundColor: isUser
                                    ? "var(--bg-surface-subtle)"
                                    : isNote
                                      ? "color-mix(in srgb, var(--accent-soft) 55%, var(--bg-surface))"
                                      : "transparent",
                                  borderColor: isUser
                                    ? "var(--border-subtle)"
                                    : isNote
                                      ? "color-mix(in srgb, var(--accent) 30%, var(--border-subtle))"
                                      : "transparent",
                                }}
                              >
                                <div
                                  className="text-[11px] font-medium mb-1.5 flex items-center gap-2 tabular-nums"
                                  style={{ color: "var(--text-muted)" }}
                                >
                                  <span
                                    style={{
                                      color: isUser
                                        ? "var(--text-primary)"
                                        : isNote
                                          ? "var(--accent)"
                                          : "var(--text-secondary)",
                                    }}
                                  >
                                    {isUser
                                      ? "You"
                                      : isNote
                                        ? "Personal Note"
                                        : effectivePreviewChat.model ||
                                          AI_PLATFORM_META[
                                            effectivePreviewChat.platform
                                          ].label}
                                  </span>
                                  <span>·</span>
                                  <span>Turn {idx + 1}</span>
                                </div>
                                <AiTurnRenderer
                                  turnId={turn.id}
                                  html={turn.contentHtml}
                                  activeAnnotationId={null}
                                />
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 lg:px-8 py-4 space-y-5">
                {/* Quick Drop / Paste Strip */}
                <div
                  className="rounded-xl border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                  style={{
                    backgroundColor: "var(--bg-surface-subtle)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <span style={{ color: "var(--text-secondary)" }}>
                    Drop <span className="font-mono">.md</span> /{" "}
                    <span className="font-mono">.txt</span> /{" "}
                    <span className="font-mono">.json</span> files anywhere or press{" "}
                    <kbd className="px-1.5 py-0.5 rounded border text-[10px] font-mono bg-[var(--bg-surface)] border-[var(--border-subtle)]">
                      ⌘V
                    </kbd>{" "}
                    to import a transcript
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => openImportModal({ mode: "paste" })}
                      className="text-[11px] font-medium hover:underline cursor-pointer"
                      style={{ color: "var(--accent)" }}
                    >
                      Paste Markdown
                    </button>
                    <span style={{ color: "var(--text-muted)" }}>·</span>
                    <button
                      type="button"
                      onClick={() => openImportModal({ mode: "file" })}
                      className="text-[11px] font-medium hover:underline cursor-pointer"
                      style={{ color: "var(--accent)" }}
                    >
                      Browse Files
                    </button>
                  </div>
                </div>

                {/* Horizontal Folder Cards Shelf */}
                {renderFoldersShelf()}

                {filteredChats.length === 0 ? (
                  <div
                    className="rounded-xl border px-4 py-6 text-center text-xs"
                    style={{
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-muted)",
                    }}
                  >
                    No conversations match this view yet.
                  </div>
                ) : prefs.displayMode === "grid" ? (
                  nestedGroupedChats ? (
                    <div className="space-y-3.5 pb-12">
                      {nestedGroupedChats.map((group) => {
                        const isOuterCollapsed = Boolean(
                          prefs.collapsedGroupKeys[group.key],
                        );
                        return (
                          <section
                            key={group.key}
                            className="rounded-lg border overflow-hidden shadow-sm"
                            style={{
                              backgroundColor: "var(--bg-elevated)",
                              borderColor: "var(--border-strong)",
                            }}
                          >
                            <button
                              type="button"
                              onClick={() => toggleGroupCollapsed(group.key)}
                              className={`w-full flex items-center gap-2 px-3 py-2 text-left hover:bg-[var(--bg-surface-hover)] cursor-pointer transition-colors ${
                                !isOuterCollapsed ? "border-b" : ""
                              }`}
                              style={{ borderColor: "var(--border-subtle)" }}
                            >
                              {isOuterCollapsed ? (
                                <ChevronRight
                                  className="w-3.5 h-3.5 shrink-0"
                                  style={{ color: "var(--text-muted)" }}
                                />
                              ) : (
                                <ChevronDown
                                  className="w-3.5 h-3.5 shrink-0"
                                  style={{ color: "var(--text-muted)" }}
                                />
                              )}
                              <h3
                                className="text-[13px] font-semibold tracking-tight truncate"
                                style={{ color: "var(--text-primary)" }}
                              >
                                {group.label}
                              </h3>
                              <span
                                className="ml-auto text-[11px] font-mono tabular-nums shrink-0"
                                style={{ color: "var(--text-muted)" }}
                              >
                                {group.items.length}
                              </span>
                            </button>

                            {!isOuterCollapsed && (
                              <div className="p-2.5 space-y-2.5">
                                {group.directItems.length > 0 && (
                                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2.5">
                                    {group.directItems.map(renderGridCard)}
                                  </div>
                                )}
                                {group.subGroups.map((sub) => {
                                  const isInnerCollapsed = Boolean(
                                    prefs.collapsedGroupKeys[sub.fullKey],
                                  );
                                  return (
                                    <div
                                      key={sub.fullKey}
                                      className="rounded-lg border overflow-hidden shadow-xs"
                                      style={{
                                        backgroundColor: "var(--bg-surface)",
                                        borderColor: "var(--border-subtle)",
                                      }}
                                    >
                                      <button
                                        type="button"
                                        onClick={() =>
                                          toggleGroupCollapsed(sub.fullKey)
                                        }
                                        className={`w-full flex items-center gap-2 px-3 py-2 text-left hover:bg-[var(--bg-surface-hover)] cursor-pointer transition-colors ${
                                          !isInnerCollapsed ? "border-b" : ""
                                        }`}
                                        style={{
                                          borderColor: "var(--border-subtle)",
                                        }}
                                      >
                                        {isInnerCollapsed ? (
                                          <ChevronRight
                                            className="w-3.5 h-3.5 shrink-0"
                                            style={{ color: "var(--text-muted)" }}
                                          />
                                        ) : (
                                          <ChevronDown
                                            className="w-3.5 h-3.5 shrink-0"
                                            style={{ color: "var(--text-muted)" }}
                                          />
                                        )}
                                        <h4
                                          className="text-[13px] font-semibold tracking-tight truncate"
                                          style={{ color: "var(--text-primary)" }}
                                        >
                                          {sub.label}
                                        </h4>
                                        <span
                                          className="ml-auto text-[11px] font-mono tabular-nums shrink-0"
                                          style={{ color: "var(--text-muted)" }}
                                        >
                                          {sub.items.length}
                                        </span>
                                      </button>
                                      {!isInnerCollapsed && (
                                        <div className="p-2.5 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2.5">
                                          {sub.items.map(renderGridCard)}
                                        </div>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </section>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3.5 pb-12">
                      {filteredChats.map(renderGridCard)}
                    </div>
                  )
                ) : nestedGroupedChats ? (
                  /* Quiet Ledger Mode — Collapsible Nested Elevated Cards */
                  <div className="space-y-3.5 pb-12">
                    {(() => {
                      let runningFlatIdx = 0;
                      return nestedGroupedChats.map((group) => {
                        const isOuterCollapsed = Boolean(
                          prefs.collapsedGroupKeys[group.key],
                        );
                        return (
                          <section
                            key={group.key}
                            className="rounded-lg border overflow-hidden shadow-sm"
                            style={{
                              backgroundColor: "var(--bg-elevated)",
                              borderColor: "var(--border-strong)",
                            }}
                          >
                            <button
                              type="button"
                              onClick={() => toggleGroupCollapsed(group.key)}
                              className={`w-full flex items-center gap-2 px-3 py-2 text-left hover:bg-[var(--bg-surface-hover)] cursor-pointer transition-colors ${
                                !isOuterCollapsed ? "border-b" : ""
                              }`}
                              style={{ borderColor: "var(--border-subtle)" }}
                            >
                              {isOuterCollapsed ? (
                                <ChevronRight
                                  className="w-3.5 h-3.5 shrink-0"
                                  style={{ color: "var(--text-muted)" }}
                                />
                              ) : (
                                <ChevronDown
                                  className="w-3.5 h-3.5 shrink-0"
                                  style={{ color: "var(--text-muted)" }}
                                />
                              )}
                              <h3
                                className="text-[13px] font-semibold tracking-tight truncate"
                                style={{ color: "var(--text-primary)" }}
                              >
                                {group.label}
                              </h3>
                              <span
                                className="ml-auto text-[11px] font-mono tabular-nums shrink-0"
                                style={{ color: "var(--text-muted)" }}
                              >
                                {group.items.length}
                              </span>
                            </button>

                            {!isOuterCollapsed && (
                              <div className="p-2.5 space-y-2.5">
                                {group.directItems.length > 0 && (
                                  <div
                                    className="rounded-lg overflow-hidden"
                                    style={{ backgroundColor: "var(--bg-canvas)" }}
                                  >
                                    {renderLedgerTableHeader()}
                                    <div className="divide-y divide-[var(--border-subtle)]">
                                      {group.directItems.map((chat) => {
                                        const idx = runningFlatIdx;
                                        runningFlatIdx += 1;
                                        return renderQuietLedgerRow(chat, idx);
                                      })}
                                    </div>
                                  </div>
                                )}
                                {group.subGroups.map((sub) => {
                                  const isInnerCollapsed = Boolean(
                                    prefs.collapsedGroupKeys[sub.fullKey],
                                  );
                                  const startIdx = runningFlatIdx;
                                  runningFlatIdx += sub.items.length;
                                  return (
                                    <div
                                      key={sub.fullKey}
                                      className="rounded-lg border overflow-hidden shadow-xs"
                                      style={{
                                        backgroundColor: "var(--bg-surface)",
                                        borderColor: "var(--border-subtle)",
                                      }}
                                    >
                                      <button
                                        type="button"
                                        onClick={() =>
                                          toggleGroupCollapsed(sub.fullKey)
                                        }
                                        className={`w-full flex items-center gap-2 px-3 py-2 text-left hover:bg-[var(--bg-surface-hover)] cursor-pointer transition-colors ${
                                          !isInnerCollapsed ? "border-b" : ""
                                        }`}
                                        style={{
                                          borderColor: "var(--border-subtle)",
                                        }}
                                      >
                                        {isInnerCollapsed ? (
                                          <ChevronRight
                                            className="w-3.5 h-3.5 shrink-0"
                                            style={{ color: "var(--text-muted)" }}
                                          />
                                        ) : (
                                          <ChevronDown
                                            className="w-3.5 h-3.5 shrink-0"
                                            style={{ color: "var(--text-muted)" }}
                                          />
                                        )}
                                        <h4
                                          className="text-[13px] font-semibold tracking-tight truncate"
                                          style={{ color: "var(--text-primary)" }}
                                        >
                                          {sub.label}
                                        </h4>
                                        <span
                                          className="ml-auto text-[11px] font-mono tabular-nums shrink-0"
                                          style={{ color: "var(--text-muted)" }}
                                        >
                                          {sub.items.length}
                                        </span>
                                      </button>
                                      {!isInnerCollapsed && (
                                        <div>
                                          {renderLedgerTableHeader()}
                                          <div className="divide-y divide-[var(--border-subtle)]">
                                            {sub.items.map((chat, localIdx) =>
                                              renderQuietLedgerRow(
                                                chat,
                                                startIdx + localIdx,
                                              ),
                                            )}
                                          </div>
                                        </div>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </section>
                        );
                      });
                    })()}
                  </div>
                ) : (
                  /* Quiet Ledger Mode — Ungrouped */
                  <div className="space-y-5 pb-12">
                    {(() => {
                      let runningFlatIdx = 0;
                      return ledgerRenderSections.map((section, sIdx) => (
                        <section
                          key={section.header ?? `section-${sIdx}`}
                          className="space-y-1.5"
                        >
                          {section.header && (
                            <div className="flex items-center gap-2 px-1">
                              {section.isStarredHeader && (
                                <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                              )}
                              <h3
                                className="text-[11px] font-semibold uppercase tracking-wider"
                                style={{ color: "var(--text-muted)" }}
                              >
                                {section.header}
                              </h3>
                              <span
                                className="text-[11px] font-mono tabular-nums"
                                style={{ color: "var(--text-muted)" }}
                              >
                                {section.items.length}
                              </span>
                            </div>
                          )}
                          <div
                            className="border rounded-xl overflow-hidden"
                            style={{
                              borderColor: "var(--border-subtle)",
                              backgroundColor: "var(--bg-canvas)",
                            }}
                          >
                            {renderLedgerTableHeader()}
                            <div className="divide-y divide-[var(--border-subtle)]">
                              {section.items.map((chat) => {
                                const idx = runningFlatIdx;
                                runningFlatIdx += 1;
                                return renderQuietLedgerRow(chat, idx);
                              })}
                            </div>
                          </div>
                        </section>
                      ));
                    })()}
                  </div>
                )}

                {/* Floating Sticky Bottom Bulk Action Bar */}
                {isMultiSelectActive && (
                  <div
                    data-no-preview-promote="true"
                    className="sticky bottom-3 z-30 mx-auto max-w-4xl rounded-xl border px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
                    style={{
                      backgroundColor: "var(--bg-elevated)",
                      borderColor: "var(--border-strong)",
                      boxShadow: "var(--shadow-popover)",
                    }}
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="font-semibold tabular-nums">
                        {selectedIds.size} selected
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedIds(
                            new Set(orderedVisibleChats.map((c) => c.id)),
                          )
                        }
                        className="text-[11px] font-medium hover:underline cursor-pointer"
                        style={{ color: "var(--accent)" }}
                      >
                        Select all ({orderedVisibleChats.length})
                      </button>
                      {selectedIds.size > 0 && (
                        <button
                          type="button"
                          onClick={() => setSelectedIds(new Set())}
                          className="text-[11px] hover:underline cursor-pointer"
                          style={{ color: "var(--text-muted)" }}
                        >
                          Clear
                        </button>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {bulkAddTagOpen ? (
                        <form
                          onSubmit={handleBulkAddTag}
                          className="inline-flex items-center gap-1"
                        >
                          <input
                            type="text"
                            value={bulkTagDraft}
                            onChange={(e) => setBulkTagDraft(e.target.value)}
                            placeholder="tag name..."
                            autoFocus
                            className="h-7 w-28 px-2 rounded-lg border text-[11px] outline-none focus:border-[var(--accent)]"
                            style={{
                              backgroundColor: "var(--bg-canvas)",
                              borderColor: "var(--border-subtle)",
                            }}
                          />
                          <button
                            type="submit"
                            disabled={!bulkTagDraft.trim() || selectedIds.size === 0}
                            className="h-7 px-2 rounded-lg text-[11px] font-semibold disabled:opacity-40 cursor-pointer"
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
                              setBulkAddTagOpen(false);
                              setBulkTagDraft("");
                            }}
                            className="h-7 w-6 flex items-center justify-center rounded-lg hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                            style={{ color: "var(--text-muted)" }}
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </form>
                      ) : (
                        <button
                          type="button"
                          disabled={selectedIds.size === 0}
                          onClick={() => setBulkAddTagOpen(true)}
                          className="h-7 px-2.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1 hover:bg-[var(--bg-surface-hover)] disabled:opacity-40 cursor-pointer"
                          style={{
                            backgroundColor: "var(--bg-canvas)",
                            borderColor: "var(--border-subtle)",
                          }}
                        >
                          <Tag className="w-3 h-3" />
                          <span>+ Tag</span>
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={selectedIds.size === 0}
                        onClick={() => void handleBulkSendToNote()}
                        className="h-7 px-2.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1 hover:bg-[var(--bg-surface-hover)] disabled:opacity-40 cursor-pointer"
                        style={{
                          backgroundColor: "var(--bg-canvas)",
                          borderColor: "var(--border-subtle)",
                        }}
                      >
                        <FileText className="w-3 h-3" />
                        <span>Send to Note</span>
                      </button>

                      <button
                        type="button"
                        disabled={selectedIds.size === 0}
                        onClick={() => {
                          const nextFav = !allSelectedStarred;
                          bulkUpdateAiChats(Array.from(selectedIds), {
                            favorite: nextFav,
                          });
                          pushToast(
                            nextFav
                              ? `Starred ${selectedIds.size} threads`
                              : `Unstarred ${selectedIds.size} threads`,
                            "success",
                          );
                        }}
                        className="h-7 px-2.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1 hover:bg-[var(--bg-surface-hover)] disabled:opacity-40 cursor-pointer"
                        style={{
                          backgroundColor: "var(--bg-canvas)",
                          borderColor: "var(--border-subtle)",
                        }}
                      >
                        <Star
                          className={`w-3 h-3 ${
                            allSelectedStarred ? "fill-amber-400 text-amber-400" : ""
                          }`}
                        />
                        <span>{allSelectedStarred ? "Unstar" : "Star"}</span>
                      </button>

                      <button
                        type="button"
                        disabled={selectedIds.size === 0}
                        onClick={() => setMoveModalChatIds(Array.from(selectedIds))}
                        className="h-7 px-2.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1 hover:bg-[var(--bg-surface-hover)] disabled:opacity-40 cursor-pointer"
                        style={{
                          backgroundColor: "var(--bg-canvas)",
                          borderColor: "var(--border-subtle)",
                        }}
                      >
                        <FolderInput className="w-3 h-3" style={{ color: "var(--accent)" }} />
                        <span>Move</span>
                      </button>

                      <button
                        type="button"
                        disabled={selectedIds.size === 0}
                        onClick={() => void handleBulkExportMarkdown()}
                        className="h-7 px-2.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1 hover:bg-[var(--bg-surface-hover)] disabled:opacity-40 cursor-pointer"
                        style={{
                          backgroundColor: "var(--bg-canvas)",
                          borderColor: "var(--border-subtle)",
                        }}
                      >
                        <Download className="w-3 h-3" />
                        <span>Export .md</span>
                      </button>

                      <button
                        type="button"
                        disabled={selectedIds.size === 0}
                        onClick={() =>
                          setConfirmDelete({
                            kind: "bulk_chats",
                            chatIds: Array.from(selectedIds),
                          })
                        }
                        className="h-7 px-2.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1 hover:bg-[var(--bg-surface-hover)] disabled:opacity-40 cursor-pointer"
                        style={{
                          backgroundColor: "var(--bg-canvas)",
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
                          lastSelectedIdRef.current = null;
                          setBulkAddTagOpen(false);
                          setBulkTagDraft("");
                        }}
                        aria-label="Exit selection mode"
                        className="h-7 w-7 flex items-center justify-center rounded-lg hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                        style={{ color: "var(--text-muted)" }}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
            </div>
          </div>
        )}
      </div>

      <AiVaultQuickSwitcherModal
        open={quickSwitcherOpen}
        onClose={() => setQuickSwitcherOpen(false)}
        chats={chats}
        folders={folders}
        onSelectScope={handleSelectScope}
        onOpenChatTab={openChatTab}
      />

      {importModalState.open && (
        <AiVaultImportModal
          open={importModalState.open}
          folders={folders}
          defaultFolderId={
            displayScope.kind === "folder" ? displayScope.folderId : null
          }
          initialMode={importModalState.mode}
          initialPasteText={importModalState.pasteText}
          initialFiles={importModalState.files}
          reimportTarget={
            reimportChat
              ? {
                  id: reimportChat.id,
                  title: reimportChat.title,
                  platform: reimportChat.platform,
                  model: reimportChat.model,
                  topic: reimportChat.topic,
                  folderId: reimportChat.folderId,
                  tags: reimportChat.tags,
                  sourceUrl: reimportChat.sourceUrl,
                  chatDate: reimportChat.chatDate,
                }
              : null
          }
          appendTarget={
            appendChat
              ? {
                  id: appendChat.id,
                  title: appendChat.title,
                }
              : null
          }
          onClose={() => {
            setImportModalState({ open: false });
            setReimportChat(null);
            setAppendChat(null);
          }}
          onSaveConversations={(items) => void handleSaveImportedChats(items)}
          onAppendTurns={(chatId, newTurns) =>
            void handleAppendTurns(chatId, newTurns)
          }
        />
      )}

      {folderModal && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div
            className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
            onClick={() => setFolderModal(null)}
          />
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const cleanName = folderModal.name.trim();
              if (!cleanName) return;
              if (folderModal.mode === "create") {
                addAiChatFolder(
                  cleanName,
                  folderModal.parentId,
                  folderModal.icon,
                );
                pushToast("Folder created", "success");
              } else if (folderModal.folder) {
                updateAiChatFolder(folderModal.folder.id, {
                  name: cleanName,
                  icon: folderModal.icon,
                });
                pushToast("Folder updated", "success");
              }
              setFolderModal(null);
            }}
            className="relative z-10 w-full max-w-sm rounded-t-2xl sm:rounded-2xl border p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] sm:pb-5 space-y-4 max-h-[90dvh] overflow-y-auto animate-in slide-in-from-bottom-4 sm:fade-in sm:zoom-in-95 duration-200"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-strong)",
              boxShadow: "var(--shadow-popover)",
            }}
          >
            <div className="sm:hidden flex justify-center -mt-2 mb-1">
              <div
                className="w-10 h-1 rounded-full"
                style={{ backgroundColor: "var(--border-strong)" }}
              />
            </div>
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold">
                {folderModal.mode === "create"
                  ? "New AI Vault Folder"
                  : "Edit Folder"}
              </h2>
              <button
                type="button"
                onClick={() => setFolderModal(null)}
                className="h-9 w-9 sm:h-7 sm:w-7 flex items-center justify-center rounded-md hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                style={{ color: "var(--text-muted)" }}
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              <label
                className="block text-xs font-medium"
                style={{ color: "var(--text-muted)" }}
              >
                Folder Name
              </label>
              <input
                type="text"
                value={folderModal.name}
                onChange={(e) =>
                  setFolderModal({ ...folderModal, name: e.target.value })
                }
                placeholder="e.g. Architecture, Coding Prompts, Research"
                autoFocus
                className="w-full h-10 sm:h-9 px-3 rounded-lg border text-xs outline-none focus:border-[var(--accent)]"
                style={{
                  backgroundColor: "var(--bg-canvas)",
                  borderColor: "var(--border-subtle)",
                }}
              />
            </div>

            <div className="space-y-1.5">
              <label
                className="block text-xs font-medium"
                style={{ color: "var(--text-muted)" }}
              >
                Icon
              </label>
              <div className="grid grid-cols-7 gap-1.5">
                {iconChoices.map((ic) => (
                  <button
                    key={ic}
                    type="button"
                    onClick={() => setFolderModal({ ...folderModal, icon: ic })}
                    className="h-9 sm:h-8 rounded-lg border flex items-center justify-center cursor-pointer"
                    style={{
                      backgroundColor:
                        folderModal.icon === ic
                          ? "var(--accent-soft)"
                          : "var(--bg-canvas)",
                      borderColor:
                        folderModal.icon === ic
                          ? "var(--accent)"
                          : "var(--border-subtle)",
                      color:
                        folderModal.icon === ic
                          ? "var(--accent)"
                          : "var(--text-secondary)",
                    }}
                  >
                    <NotePageIcon icon={ic} className="w-4 h-4" />
                  </button>
                ))}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setFolderModal(null)}
                className="h-9 sm:h-8 px-3.5 sm:px-3 rounded-lg border text-xs font-medium cursor-pointer"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="h-9 sm:h-8 px-4 rounded-lg text-xs font-semibold cursor-pointer"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-fg)",
                }}
              >
                Save
              </button>
            </div>
          </form>
        </div>
      )}

      {confirmDelete && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div
            className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
            onClick={() => setConfirmDelete(null)}
          />
          <div
            className="relative z-10 w-full max-w-sm rounded-t-2xl sm:rounded-2xl border p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] sm:pb-5 space-y-4 animate-in slide-in-from-bottom-4 sm:fade-in sm:zoom-in-95 duration-200"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-strong)",
              boxShadow: "var(--shadow-popover)",
            }}
          >
            <div className="sm:hidden flex justify-center -mt-2 mb-1">
              <div
                className="w-10 h-1 rounded-full"
                style={{ backgroundColor: "var(--border-strong)" }}
              />
            </div>
            <h2 className="text-sm font-semibold">
              {confirmDelete.kind === "chat"
                ? "Delete AI Conversation?"
                : confirmDelete.kind === "bulk_chats"
                  ? `Delete ${confirmDelete.chatIds.length} Conversations?`
                  : "Delete Folder?"}
            </h2>
            <p
              className="text-xs leading-relaxed"
              style={{ color: "var(--text-secondary)" }}
            >
              {confirmDelete.kind === "chat"
                ? `"${confirmDelete.chat.title || "Untitled AI Chat"}" and its transcript will be permanently removed.`
                : confirmDelete.kind === "bulk_chats"
                  ? `These ${confirmDelete.chatIds.length} selected conversations and their transcripts will be permanently removed.`
                  : `Folder "${confirmDelete.folder.name}" will be removed. Conversations inside it will become Unfiled.`}
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="h-9 sm:h-8 px-3.5 sm:px-3 rounded-lg border text-xs font-medium cursor-pointer"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  if (confirmDelete.kind === "chat") {
                    const deletedId = confirmDelete.chat.id;
                    deleteAiChat(deletedId);
                    if (splitChatId === deletedId) setSplitChatId(null);
                  } else if (confirmDelete.kind === "bulk_chats") {
                    const deletedSet = new Set(confirmDelete.chatIds);
                    confirmDelete.chatIds.forEach((id) => deleteAiChat(id));
                    if (splitChatId && deletedSet.has(splitChatId)) {
                      setSplitChatId(null);
                    }
                    setSelectedIds(new Set());
                    setSelectionMode(false);
                    pushToast(
                      `Deleted ${confirmDelete.chatIds.length} conversations`,
                      "neutral",
                    );
                  } else {
                    const folderId = confirmDelete.folder.id;
                    deleteAiChatFolder(folderId);
                    if (
                      overviewScope.kind === "folder" &&
                      overviewScope.folderId === folderId
                    ) {
                      setOverviewScope({ kind: "all" });
                    }
                    pushToast("Folder deleted");
                  }
                  setConfirmDelete(null);
                }}
                className="h-8 px-4 rounded-lg text-xs font-semibold text-white cursor-pointer"
                style={{ backgroundColor: "var(--danger)" }}
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
      <AiVaultMoveDestinationModal
        open={Boolean(moveModalChatIds && moveModalChatIds.length > 0)}
        chatIds={moveModalChatIds ?? []}
        chats={chats}
        folders={folders}
        onClose={() => setMoveModalChatIds(null)}
        onMoveToFolder={(ids, targetFolderId) =>
          handleMoveChatsToFolder(ids, targetFolderId)
        }
        onCreateFolder={(name, parentId, icon) =>
          addAiChatFolder(name, parentId ?? null, icon || "Folder")
        }
      />

      <AiVaultMobileActionSheet
        chat={mobileActionChat}
        folderName={
          mobileActionChat?.folderId
            ? folderById.get(mobileActionChat.folderId)?.name ?? null
            : null
        }
        isSelected={
          mobileActionChat ? selectedIds.has(mobileActionChat.id) : false
        }
        onClose={() => setMobileActionChat(null)}
        onOpenChat={(chat) =>
          openChatTab(chat.id, { newTab: false, activate: true })
        }
        onOpenInNewTab={(chat) =>
          openChatTab(chat.id, { newTab: true, activate: true })
        }
        onOpenInSplit={(chat) => handleToggleSplitChat(chat.id)}
        onToggleStar={(chat) =>
          updateAiChat(chat.id, { favorite: !chat.favorite })
        }
        onMoveChat={(chat) => setMoveModalChatIds([chat.id])}
        onSendToNote={(chat) => void handleSendChatToNoteFromHome(chat)}
        onExportMarkdown={(chat) => void handleExportChatMarkdownFromHome(chat)}
        onToggleSelect={(chat) => {
          setSelectionMode(true);
          toggleChatSelection(chat.id, false);
        }}
        onDeleteChat={(chat) =>
          setConfirmDelete({ kind: "chat", chat })
        }
      />

      <AiVaultGlobalDisplayModal
        open={globalDisplayOpen}
        onClose={() => setGlobalDisplayOpen(false)}
        initialDisplayPrefs={prefs.displayPrefs}
        onUpdateDisplayPrefs={(next) => updatePrefs({ displayPrefs: next })}
      />

      {/* Mobile Workspace Tree Drawer (≡ Button on < lg) */}
      <MobileTreeDrawer
        isOpen={mobileTreeDrawerOpen}
        onClose={() => setMobileTreeDrawerOpen(false)}
        title="AI Vault Workspace"
        subtitle={`${folders.length} folders · ${chats.length} chats`}
        headerActions={
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                setMobileTreeDrawerOpen(false);
                setGlobalDisplayOpen(true);
              }}
              title="Global Reader Display settings"
              aria-label="Global Reader Display settings"
              className="h-8 w-8 flex items-center justify-center rounded-lg hover:bg-[var(--bg-surface-hover)] cursor-pointer"
              style={{ color: "var(--text-secondary)" }}
            >
              <Settings2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileTreeDrawerOpen(false);
                openImportModal({ mode: "paste" });
              }}
              title="Import Markdown / JSON transcript"
              aria-label="Import transcript"
              className="h-8 w-8 flex items-center justify-center rounded-lg hover:bg-[var(--bg-surface-hover)] cursor-pointer"
              style={{ color: "var(--text-secondary)" }}
            >
              <Upload className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileTreeDrawerOpen(false);
                void handleCreateBlankChat();
              }}
              title="New blank AI thread"
              aria-label="New AI thread"
              className="h-8 w-8 flex items-center justify-center rounded-lg hover:bg-[var(--bg-surface-hover)] cursor-pointer"
              style={{ color: "var(--text-secondary)" }}
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        }
      >
        <AiVaultWorkspaceTree
          isMobile
          chats={chats}
          folders={folders}
          scope={displayScope}
          isScopeActiveOnCanvas={!showEmptyPicker && hasOpenTabs && !activeChat}
          expandedFolders={prefs.expandedFolders}
          onToggleExpandFolder={(folderId) =>
            updatePrefs((prev) => ({
              ...prev,
              expandedFolders: {
                ...prev.expandedFolders,
                [folderId]: !(prev.expandedFolders[folderId] ?? true),
              },
            }))
          }
          onSelectScope={(nextScope, opts) => {
            setMobileTreeDrawerOpen(false);
            handleSelectScope(nextScope, opts);
          }}
          onCreateFolder={(parentId) => {
            setMobileTreeDrawerOpen(false);
            setFolderModal({
              mode: "create",
              parentId,
              name: "",
              icon: "Folder",
            });
          }}
          onEditFolder={(folder) => {
            setMobileTreeDrawerOpen(false);
            setFolderModal({
              mode: "edit",
              parentId: folder.parentId ?? null,
              folder,
              name: folder.name,
              icon: folder.icon || "Folder",
            });
          }}
          onDeleteFolder={(folder) => {
            setMobileTreeDrawerOpen(false);
            setConfirmDelete({ kind: "folder", folder });
          }}
          onReorderFolder={reorderAiChatFolders}
          onMoveChatToFolder={handleMoveChatsToFolder}
          onOpenContextMenu={onOpenContextMenu}
          onOpenChat={(chatId, opts) => {
            setMobileTreeDrawerOpen(false);
            openChatTab(chatId, opts);
          }}
          onNewChat={() => {
            setMobileTreeDrawerOpen(false);
            void handleCreateBlankChat();
          }}
          onOpenImport={() => {
            setMobileTreeDrawerOpen(false);
            openImportModal({ mode: "paste" });
          }}
          onOpenDisplaySettings={() => {
            setMobileTreeDrawerOpen(false);
            setGlobalDisplayOpen(true);
          }}
        />
      </MobileTreeDrawer>

      {/* New Tab Hub Modal (+ Button) */}
      <NewTabHubModal<AiVaultDestination>
        isOpen={newTabHubOpen}
        onClose={() => setNewTabHubOpen(false)}
        title="Open in New AI Vault Tab"
        searchPlaceholder="Search chats, folders, models, topics, or views..."
        quickActions={newTabHubQuickActions}
        smartViews={newTabHubSmartViews}
        containers={newTabHubContainers}
        containerSectionLabel="Folders"
        recentItems={newTabHubRecentChats}
        recentSectionLabel="Recent Conversations"
        onSelectDestination={(dest) =>
          navigateAiTab(dest, { newTab: true, activate: true })
        }
      />

      {touchGripDragState && (
        <div
          className="fixed z-[100] pointer-events-none px-3 py-1.5 rounded-full text-xs font-semibold shadow-lg -translate-x-1/2 -translate-y-full"
          style={{
            left: `${touchGripDragState.clientX}px`,
            top: `${Math.max(36, touchGripDragState.clientY - 12)}px`,
            backgroundColor: "var(--accent)",
            color: "var(--accent-fg)",
          }}
        >
          {touchGripDragState.label}
        </div>
      )}
    </div>
  );
};
