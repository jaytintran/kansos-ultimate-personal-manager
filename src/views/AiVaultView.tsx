import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Brain,
  Check,
  CheckSquare,
  ChevronRight,
  Code2,
  Columns2,
  Download,
  ExternalLink,
  Eye,
  FileText,
  FolderInput,
  GripVertical,
  LayoutGrid,
  List,
  MessageSquareText,
  MoreHorizontal,
  PanelLeftOpen,
  Pin,
  Plus,
  Search,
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
  isSameAiVaultScope,
  serializeAiVaultScope,
} from "../components/ai-vault/AiVaultSidebar";
import {
  AiVaultTabStrip,
  isAiVaultScopeTabKey,
  makeAiVaultScopeTabKey,
  parseAiVaultScopeTabKey,
} from "../components/ai-vault/AiVaultTabStrip";
import { AiVaultQuickSwitcherModal } from "../components/ai-vault/AiVaultQuickSwitcherModal";
import { AiVaultReader } from "../components/ai-vault/AiVaultReader";
import { AiVaultMoveDestinationModal } from "../components/ai-vault/AiVaultMoveDestinationModal";
import { AiVaultMobileActionSheet } from "../components/ai-vault/AiVaultMobileActionSheet";
import { AiVaultGlobalDisplayModal } from "../components/ai-vault/AiVaultGlobalDisplayModal";
import { TruncatedNoteTitle } from "../components/notes/TruncatedNoteTitle";
import {
  AI_VAULT_DISPLAY_PREFS_SYNC_EVENT,
  DEFAULT_AI_VAULT_DISPLAY_PREFS,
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
import type { ViewTabSessionBridge } from "../types/workspaceTabs";

const AI_VAULT_PREFS_KEY = "kanso_ai_vault_prefs_v1";
const CHAT_DRAG_MIME = "application/x-kanso-ai-chat-id";
const CHAT_MULTI_DRAG_MIME = "application/x-kanso-ai-chat-ids";

type AiVaultDisplayMode = "grid" | "table" | "split";
type AiVaultSortKey = "updated" | "chatDate" | "turns" | "title" | "custom";
type AiVaultSortDir = "asc" | "desc";
type AiVaultSearchScope = "all" | "prompts" | "replies";
type AiVaultGroupBy = "none" | "date" | "folder" | "platform" | "topic" | "tag";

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
  folderIncludeNested: boolean;
  visibleProps: AiVaultVisibleProps;
  displayPrefs: ReaderDisplayPrefs;
  outlineMode: AiOutlineMode;
  inspectorOpenDesktop: boolean;
  inspectorTab: AiInspectorTab;
  connMode: AiConnectionMode;
  pinnedScopeKeys: string[];
  openTabIds: string[];
  activeTabKey: string | null;
  previewTabKey: string | null;
  previewAnchorKey: string | null;
  splitChatId: string | null;
  expandedFolders: Record<string, boolean>;
}

const DEFAULT_PREFS: AiVaultPrefs = {
  sidebarWidth: 256,
  sidebarCollapsedDesktop: false,
  displayMode: "grid",
  sortKey: "updated",
  sortDir: "desc",
  groupBy: "none",
  folderIncludeNested: true,
  visibleProps: { ...DEFAULT_AI_VISIBLE_PROPS },
  displayPrefs: loadAiVaultDisplayPrefs(),
  outlineMode: "full",
  inspectorOpenDesktop: false,
  inspectorTab: "outline",
  connMode: "tree",
  pinnedScopeKeys: [],
  openTabIds: [],
  activeTabKey: null,
  previewTabKey: null,
  previewAnchorKey: null,
  splitChatId: null,
  expandedFolders: {},
};

function loadPrefs(): AiVaultPrefs {
  try {
    const raw = localStorage.getItem(AI_VAULT_PREFS_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<AiVaultPrefs> & {
      connOpenDesktop?: boolean;
      activeTabId?: string | null;
      readerFont?: "sans" | "serif" | "mono";
      readerWidth?: "normal" | "wide";
    };
    const pinnedScopeKeys = Array.isArray(parsed.pinnedScopeKeys)
      ? parsed.pinnedScopeKeys
      : [];
    const openTabIds = Array.isArray(parsed.openTabIds)
      ? parsed.openTabIds
      : [];
    const rawPreview =
      typeof parsed.previewTabKey === "string" && parsed.previewTabKey
        ? parsed.previewTabKey
        : null;
    let previewTabKey: string | null = null;
    if (rawPreview) {
      if (isAiVaultScopeTabKey(rawPreview)) {
        previewTabKey = pinnedScopeKeys.includes(rawPreview) ? null : rawPreview;
      } else {
        previewTabKey = openTabIds.includes(rawPreview) ? null : rawPreview;
      }
    }
    const rawAnchor =
      typeof parsed.previewAnchorKey === "string" && parsed.previewAnchorKey
        ? parsed.previewAnchorKey
        : null;
    const previewAnchorKey =
      previewTabKey &&
      rawAnchor &&
      (pinnedScopeKeys.includes(rawAnchor) || openTabIds.includes(rawAnchor))
        ? rawAnchor
        : null;
    const candidateActiveTabKey =
      parsed.activeTabKey !== undefined
        ? parsed.activeTabKey
        : parsed.activeTabId ?? null;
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
      pinnedScopeKeys,
      openTabIds,
      activeTabKey: candidateActiveTabKey,
      previewTabKey,
      previewAnchorKey,
      splitChatId: parsed.splitChatId ?? null,
      groupBy: parsed.groupBy ?? "none",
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

interface NavSnapshot {
  key: string;
  scope: AiVaultScope;
  activeTabKey: string | null;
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
  }
}

function serializeAiVaultScopeKey(scope: AiVaultScope): string {
  return `ai:${serializeAiVaultScope(scope)}`;
}

function parseAiVaultScopeKey(
  raw: string | null | undefined,
): AiVaultScope | null {
  if (!raw || !raw.startsWith("ai:")) return null;
  const body = raw.slice("ai:".length);
  if (body === "all") return { kind: "all" };
  if (body === "favorites") return { kind: "favorites" };
  if (body === "unfiled") return { kind: "unfiled" };
  if (body.startsWith("folder:")) {
    const folderId = body.slice("folder:".length);
    return folderId ? { kind: "folder", folderId } : null;
  }
  if (body.startsWith("model:")) {
    const rest = body.slice("model:".length);
    const sepIdx = rest.indexOf("::");
    if (sepIdx >= 0) {
      const platform = rest.slice(0, sepIdx) as AiVaultScope & {
        kind: "model";
      } extends { platform: infer P }
        ? P
        : never;
      const modelName = rest.slice(sepIdx + 2);
      return modelName ? { kind: "model", platform, modelName } : null;
    }
  }
  if (body.startsWith("topic:")) {
    const topic = body.slice("topic:".length);
    return topic ? { kind: "topic", topic } : null;
  }
  if (body.startsWith("tag:")) {
    const tag = body.slice("tag:".length);
    return tag ? { kind: "tag", tag } : null;
  }
  return null;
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
  tabSession?: ViewTabSessionBridge;
}

export const AiVaultView: React.FC<AiVaultViewProps> = ({
  onJumpToNote,
  onJumpToBookLocation,
  aiVaultJumpRequest,
  onOpenContextMenu,
  contextHandlersRef,
  tabSession,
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

  const isTabActive = tabSession ? tabSession.isActive : true;
  const tabSessionRef = useRef(tabSession);
  tabSessionRef.current = tabSession;
  const initialTabAiState = tabSession?.initialViewState?.aiVault;

  const [prefs, setPrefs] = useState<AiVaultPrefs>(() => {
    const base = loadPrefs();
    if (!initialTabAiState) return base;
    return {
      ...base,
      pinnedScopeKeys: Array.isArray(initialTabAiState.pinnedScopeKeys)
        ? initialTabAiState.pinnedScopeKeys
        : base.pinnedScopeKeys,
      openTabIds: Array.isArray(initialTabAiState.openTabIds)
        ? initialTabAiState.openTabIds
        : base.openTabIds,
      activeTabKey:
        initialTabAiState.activeTabKey !== undefined
          ? initialTabAiState.activeTabKey
          : base.activeTabKey,
      previewTabKey:
        initialTabAiState.previewTabKey !== undefined
          ? initialTabAiState.previewTabKey
          : base.previewTabKey,
      previewAnchorKey:
        initialTabAiState.previewAnchorKey !== undefined
          ? initialTabAiState.previewAnchorKey
          : base.previewAnchorKey,
      splitChatId:
        initialTabAiState.splitChatId !== undefined
          ? initialTabAiState.splitChatId
          : base.splitChatId,
      expandedFolders: initialTabAiState.expandedFolders ?? base.expandedFolders,
    };
  });
  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;
  const [isDesktopViewport, setIsDesktopViewport] = useState<boolean>(() =>
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia("(min-width: 1024px)").matches
      : true,
  );
  const isDesktopViewportRef = useRef(isDesktopViewport);
  isDesktopViewportRef.current = isDesktopViewport;
  const [scope, setScope] = useState<AiVaultScope>(() => {
    const s = initialTabAiState?.scope;
    if (s && typeof s.kind === "string") {
      return s as AiVaultScope;
    }
    return { kind: "all" };
  });
  const [isWorkspaceTab, setIsWorkspaceTab] = useState(false);

  const mainScrollRef = useRef<HTMLDivElement | null>(null);
  const mainScrollTopRef = useRef<number>(
    initialTabAiState?.mainScrollTop ?? 0,
  );

  const [searchQuery, setSearchQuery] = useState(
    () => initialTabAiState?.searchQuery ?? "",
  );
  const [searchScope, setSearchScope] = useState<AiVaultSearchScope>(
    () => (initialTabAiState?.searchScope as AiVaultSearchScope) ?? "all",
  );
  const [platformFilter, setPlatformFilter] = useState<AiPlatform | "all">(
    () => (initialTabAiState?.platformFilter as AiPlatform | "all") ?? "all",
  );
  const [onlyWithCode, setOnlyWithCode] = useState(
    () => Boolean(initialTabAiState?.onlyWithCode),
  );
  const [onlyAnnotated, setOnlyAnnotated] = useState(
    () => Boolean(initialTabAiState?.onlyAnnotated),
  );
  const [filterPopoverOpen, setFilterPopoverOpen] = useState(false);
  const [displayPopoverOpen, setDisplayPopoverOpen] = useState(false);
  const filterPopoverRef = useRef<HTMLDivElement | null>(null);
  const displayPopoverRef = useRef<HTMLDivElement | null>(null);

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
  const [previewChatId, setPreviewChatId] = useState<string | null>(
    () => initialTabAiState?.previewChatId ?? null,
  );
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
        if (!tabSessionRef.current) {
          try {
            localStorage.setItem(AI_VAULT_PREFS_KEY, JSON.stringify(next));
          } catch {
            // ignore storage quota errors
          }
        }
        return next;
      });
    },
    [],
  );

  useEffect(() => {
    if (!tabSessionRef.current) return;
    tabSessionRef.current.onSyncViewState({
      aiVault: {
        scope,
        searchQuery,
        searchScope,
        platformFilter,
        onlyWithCode,
        onlyAnnotated,
        pinnedScopeKeys: prefs.pinnedScopeKeys,
        openTabIds: prefs.openTabIds,
        activeTabKey: prefs.activeTabKey,
        previewTabKey: prefs.previewTabKey,
        previewAnchorKey: prefs.previewAnchorKey,
        splitChatId: prefs.splitChatId,
        expandedFolders: prefs.expandedFolders,
        previewChatId,
        mainScrollTop: mainScrollTopRef.current,
      },
    });
  }, [
    scope,
    searchQuery,
    searchScope,
    platformFilter,
    onlyWithCode,
    onlyAnnotated,
    prefs.pinnedScopeKeys,
    prefs.openTabIds,
    prefs.activeTabKey,
    prefs.previewTabKey,
    prefs.previewAnchorKey,
    prefs.splitChatId,
    prefs.expandedFolders,
    previewChatId,
  ]);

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

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return;
    }
    const mq = window.matchMedia("(min-width: 1024px)");
    const handleChange = () => {
      setIsDesktopViewport(mq.matches);
      if (!mq.matches) {
        updatePrefs((prev) => {
          const currPreview = prev.previewTabKey;
          if (!currPreview) return prev;
          if (isAiVaultScopeTabKey(currPreview)) {
            return {
              ...prev,
              previewTabKey: null,
              previewAnchorKey: null,
              activeTabKey:
                prev.activeTabKey === currPreview ? null : prev.activeTabKey,
            };
          }
          if (prev.openTabIds.includes(currPreview)) {
            return { ...prev, previewTabKey: null, previewAnchorKey: null };
          }
          const anchorIdx = prev.previewAnchorKey
            ? prev.openTabIds.indexOf(prev.previewAnchorKey)
            : -1;
          const nextOpen =
            anchorIdx >= 0
              ? [
                  ...prev.openTabIds.slice(0, anchorIdx + 1),
                  currPreview,
                  ...prev.openTabIds.slice(anchorIdx + 1),
                ]
              : [...prev.openTabIds, currPreview];
          return {
            ...prev,
            openTabIds: nextOpen.slice(-12),
            previewTabKey: null,
            previewAnchorKey: null,
          };
        });
      }
    };
    mq.addEventListener("change", handleChange);
    return () => mq.removeEventListener("change", handleChange);
  }, [updatePrefs]);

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

  // Dismiss filter & display popovers on outside click / Escape
  useEffect(() => {
    if (!filterPopoverOpen && !displayPopoverOpen) return;
    const onDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node;
      if (
        filterPopoverOpen &&
        filterPopoverRef.current &&
        !filterPopoverRef.current.contains(target)
      ) {
        setFilterPopoverOpen(false);
      }
      if (
        displayPopoverOpen &&
        displayPopoverRef.current &&
        !displayPopoverRef.current.contains(target)
      ) {
        setDisplayPopoverOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setFilterPopoverOpen(false);
        setDisplayPopoverOpen(false);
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
  }, [filterPopoverOpen, displayPopoverOpen]);

  const chatById = useMemo(() => new Map(chats.map((c) => [c.id, c])), [chats]);
  const folderById = useMemo(
    () => new Map(folders.map((f) => [f.id, f])),
    [folders],
  );

  // Reconcile open tabs & preview tab with live chats/folders
  useEffect(() => {
    updatePrefs((prev) => {
      let changed = false;
      const validOpen = prev.openTabIds.filter((id) => chatById.has(id));
      if (validOpen.length !== prev.openTabIds.length) changed = true;

      let nextPreview = prev.previewTabKey;
      let nextAnchor = prev.previewAnchorKey;
      if (nextPreview) {
        const parsedPreviewScope = parseAiVaultScopeTabKey(nextPreview);
        const scopeInvalid =
          parsedPreviewScope &&
          parsedPreviewScope.kind === "folder" &&
          !folderById.has(parsedPreviewScope.folderId);
        const alreadyPermanent = parsedPreviewScope
          ? prev.pinnedScopeKeys.includes(nextPreview)
          : validOpen.includes(nextPreview);
        const chatMissing = !parsedPreviewScope && !chatById.has(nextPreview);
        if (scopeInvalid || alreadyPermanent || chatMissing) {
          nextPreview = null;
          nextAnchor = null;
          changed = true;
        }
      }

      if (
        nextAnchor &&
        !prev.pinnedScopeKeys.includes(nextAnchor) &&
        !validOpen.includes(nextAnchor)
      ) {
        nextAnchor = null;
        changed = true;
      }

      let nextActive = prev.activeTabKey;
      if (nextActive) {
        const parsedActiveScope = parseAiVaultScopeTabKey(nextActive);
        if (parsedActiveScope) {
          const scopeDeleted =
            parsedActiveScope.kind === "folder" &&
            !folderById.has(parsedActiveScope.folderId);
          const scopeStillVisible =
            !scopeDeleted &&
            (prev.pinnedScopeKeys.includes(nextActive) ||
              nextPreview === nextActive);
          if (!scopeStillVisible) {
            nextActive = null;
            changed = true;
          }
        } else if (!validOpen.includes(nextActive) && nextPreview !== nextActive) {
          nextActive =
            validOpen[validOpen.length - 1] ??
            prev.pinnedScopeKeys[prev.pinnedScopeKeys.length - 1] ??
            null;
          changed = true;
        }
      }

      let nextSplit = prev.splitChatId;
      if (nextSplit && (!validOpen.includes(nextSplit) || nextSplit === nextActive)) {
        nextSplit = null;
        changed = true;
      }

      if (!changed) return prev;
      return {
        ...prev,
        openTabIds: validOpen,
        previewTabKey: nextPreview,
        previewAnchorKey: nextAnchor,
        activeTabKey: nextActive,
        splitChatId: nextSplit,
      };
    });
  }, [chatById, folderById, updatePrefs]);

  const openChats = useMemo(
    () =>
      prefs.openTabIds
        .map((id) => chatById.get(id))
        .filter((c): c is AiChatRecord => Boolean(c)),
    [prefs.openTabIds, chatById],
  );

  const previewChat = useMemo(
    () =>
      prefs.previewTabKey && !isAiVaultScopeTabKey(prefs.previewTabKey)
        ? chatById.get(prefs.previewTabKey) ?? null
        : null,
    [prefs.previewTabKey, chatById],
  );

  const activeChat = useMemo(() => {
    if (!prefs.activeTabKey || isAiVaultScopeTabKey(prefs.activeTabKey)) {
      return null;
    }
    return chatById.get(prefs.activeTabKey) ?? null;
  }, [prefs.activeTabKey, chatById]);

  const splitChat = useMemo(() => {
    if (!activeChat || !prefs.splitChatId || prefs.splitChatId === activeChat.id) {
      return null;
    }
    if (!prefs.openTabIds.includes(prefs.splitChatId)) return null;
    return chatById.get(prefs.splitChatId) ?? null;
  }, [activeChat, prefs.splitChatId, prefs.openTabIds, chatById]);

  // Effective scope shown on the main canvas (either a pinned/preview scope tab or current sidebar scope)
  const pinnedTabScope = useMemo(
    () => parseAiVaultScopeTabKey(prefs.activeTabKey),
    [prefs.activeTabKey],
  );

  const displayScope = useMemo<AiVaultScope>(() => {
    if (pinnedTabScope) {
      if (
        pinnedTabScope.kind === "folder" &&
        !folderById.has(pinnedTabScope.folderId)
      ) {
        return scope;
      }
      return pinnedTabScope;
    }
    return scope;
  }, [pinnedTabScope, folderById, scope]);

  const currentScopeKey = serializeAiVaultScopeKey(displayScope);
  const currentScopeTitle = useMemo(
    () => getScopeLabel(displayScope, folders),
    [displayScope, folders],
  );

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
      entityId: activeChat?.id ?? null,
      scopeKey: currentScopeKey,
      title: currentScopeTitle,
      icon: { kind: "view", view: "ai-vault" },
      pushHistory: shouldPush,
    });
  }, [currentScopeKey, currentScopeTitle, activeChat?.id]);

  // Navigation history (Back / Forward)
  const [navHistory, setNavHistory] = useState<NavSnapshot[]>(() => [
    {
      key: `${serializeAiVaultScope(scope)}|${prefs.activeTabKey ?? ""}`,
      scope,
      activeTabKey: prefs.activeTabKey,
    },
  ]);
  const [navHistoryIdx, setNavHistoryIdx] = useState(0);
  const isRestoringHistoryRef = useRef(false);

  useEffect(() => {
    if (isRestoringHistoryRef.current) {
      isRestoringHistoryRef.current = false;
      return;
    }
    const snapKey = `${serializeAiVaultScope(scope)}|${prefs.activeTabKey ?? ""}`;
    setNavHistory((prev) => {
      const current = prev[navHistoryIdx];
      if (current && current.key === snapKey) return prev;
      const sliced = prev.slice(0, navHistoryIdx + 1);
      const next = [
        ...sliced,
        { key: snapKey, scope, activeTabKey: prefs.activeTabKey },
      ].slice(-30);
      setNavHistoryIdx(next.length - 1);
      return next;
    });
  }, [scope, prefs.activeTabKey, navHistoryIdx]);

  const canGoBack = navHistoryIdx > 0;
  const canGoForward = navHistoryIdx < navHistory.length - 1;

  const handleGoBack = useCallback(() => {
    if (navHistoryIdx <= 0) return;
    const targetIdx = navHistoryIdx - 1;
    const snap = navHistory[targetIdx];
    if (!snap) return;
    isRestoringHistoryRef.current = true;
    setNavHistoryIdx(targetIdx);
    setScope(snap.scope);
    setIsWorkspaceTab(false);
    updatePrefs((prev) => {
      const target = snap.activeTabKey;
      if (!target) {
        return { ...prev, activeTabKey: null };
      }
      if (isAiVaultScopeTabKey(target)) {
        if (prev.pinnedScopeKeys.includes(target)) {
          return { ...prev, activeTabKey: target };
        }
        if (isDesktopViewportRef.current) {
          return { ...prev, previewTabKey: target, activeTabKey: target };
        }
        return { ...prev, activeTabKey: null };
      }
      if (prev.openTabIds.includes(target)) {
        return { ...prev, activeTabKey: target };
      }
      if (isDesktopViewportRef.current && chatById.has(target)) {
        return { ...prev, previewTabKey: target, activeTabKey: target };
      }
      return { ...prev, activeTabKey: null };
    });
  }, [navHistoryIdx, navHistory, updatePrefs, chatById]);

  const handleGoForward = useCallback(() => {
    if (navHistoryIdx >= navHistory.length - 1) return;
    const targetIdx = navHistoryIdx + 1;
    const snap = navHistory[targetIdx];
    if (!snap) return;
    isRestoringHistoryRef.current = true;
    setNavHistoryIdx(targetIdx);
    setScope(snap.scope);
    setIsWorkspaceTab(false);
    updatePrefs((prev) => {
      const target = snap.activeTabKey;
      if (!target) {
        return { ...prev, activeTabKey: null };
      }
      if (isAiVaultScopeTabKey(target)) {
        if (prev.pinnedScopeKeys.includes(target)) {
          return { ...prev, activeTabKey: target };
        }
        if (isDesktopViewportRef.current) {
          return { ...prev, previewTabKey: target, activeTabKey: target };
        }
        return { ...prev, activeTabKey: null };
      }
      if (prev.openTabIds.includes(target)) {
        return { ...prev, activeTabKey: target };
      }
      if (isDesktopViewportRef.current && chatById.has(target)) {
        return { ...prev, previewTabKey: target, activeTabKey: target };
      }
      return { ...prev, activeTabKey: null };
    });
  }, [navHistoryIdx, navHistory, updatePrefs, chatById]);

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

  // Global Ctrl+K / Cmd+K Quick Switcher shortcut
  useEffect(() => {
    if (!isTabActive) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setQuickSwitcherOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isTabActive]);

  const resolvePreviewAnchorFromPrefs = useCallback(
    (prev: AiVaultPrefs): string | null => {
      const currActive = prev.activeTabKey;
      const currPreview = prev.previewTabKey;
      if (
        currActive &&
        currActive !== currPreview &&
        (prev.pinnedScopeKeys.includes(currActive) ||
          prev.openTabIds.includes(currActive))
      ) {
        return currActive;
      }
      const existingAnchor = prev.previewAnchorKey;
      if (
        existingAnchor &&
        (prev.pinnedScopeKeys.includes(existingAnchor) ||
          prev.openTabIds.includes(existingAnchor))
      ) {
        return existingAnchor;
      }
      return null;
    },
    [],
  );

  const promoteAiPreviewTab = useCallback(
    (targetKey?: string | null) => {
      updatePrefs((prev) => {
        const keyToPromote = targetKey ?? prev.previewTabKey;
        if (!keyToPromote || keyToPromote !== prev.previewTabKey) return prev;
        const anchor = prev.previewAnchorKey;

        if (isAiVaultScopeTabKey(keyToPromote)) {
          const parsed = parseAiVaultScopeTabKey(keyToPromote);
          if (!parsed) {
            return { ...prev, previewTabKey: null, previewAnchorKey: null };
          }
          if (parsed.kind === "folder" && !folderById.has(parsed.folderId)) {
            return { ...prev, previewTabKey: null, previewAnchorKey: null };
          }
          const nextPinned = prev.pinnedScopeKeys.includes(keyToPromote)
            ? prev.pinnedScopeKeys
            : [...prev.pinnedScopeKeys, keyToPromote].slice(-8);
          return {
            ...prev,
            pinnedScopeKeys: nextPinned,
            previewTabKey: null,
            previewAnchorKey: null,
          };
        }

        if (!chatById.has(keyToPromote)) {
          return { ...prev, previewTabKey: null, previewAnchorKey: null };
        }
        if (prev.openTabIds.includes(keyToPromote)) {
          return { ...prev, previewTabKey: null, previewAnchorKey: null };
        }
        const anchorIdx = anchor ? prev.openTabIds.indexOf(anchor) : -1;
        const inserted =
          anchorIdx >= 0
            ? [
                ...prev.openTabIds.slice(0, anchorIdx + 1),
                keyToPromote,
                ...prev.openTabIds.slice(anchorIdx + 1),
              ]
            : [...prev.openTabIds, keyToPromote];
        return {
          ...prev,
          openTabIds: inserted.slice(-12),
          previewTabKey: null,
          previewAnchorKey: null,
        };
      });
    },
    [updatePrefs, folderById, chatById],
  );

  const promoteBrowserPreviewIfActive = useCallback(() => {
    const curr = prefsRef.current;
    if (
      curr.previewTabKey &&
      curr.activeTabKey === curr.previewTabKey &&
      isAiVaultScopeTabKey(curr.previewTabKey)
    ) {
      promoteAiPreviewTab(curr.previewTabKey);
    }
  }, [promoteAiPreviewTab]);

  const openChatTab = useCallback(
    (
      chatId: string,
      options?: { activate?: boolean; preview?: boolean; fromExternalJump?: boolean },
    ) => {
      const targetChat = chatById.get(chatId);
      if (!targetChat) return;
      const shouldActivate = options?.activate !== false;

      const session = tabSessionRef.current;
      if (
        session &&
        !options?.fromExternalJump &&
        (!shouldActivate || session.isPinned)
      ) {
        const targetScope: AiVaultScope = targetChat.folderId
          ? { kind: "folder", folderId: targetChat.folderId }
          : { kind: "all" };
        const intercepted = session.onInterceptOpenLink({
          view: "ai-vault",
          entityId: chatId,
          scopeKey: serializeAiVaultScopeKey(targetScope),
          title: getScopeLabel(targetScope, folders),
          icon: { kind: "view", view: "ai-vault" },
          newTab: !shouldActivate,
          activate: shouldActivate,
        });
        if (intercepted) return;
      }
      updatePrefs((prev) => {
        // Background Ctrl+Click: open/keep permanent without activating or disturbing preview tab
        if (!shouldActivate) {
          const isPromoting = prev.previewTabKey === chatId;
          const nextTabs = prev.openTabIds.includes(chatId)
            ? prev.openTabIds
            : [...prev.openTabIds, chatId].slice(-12);
          return {
            ...prev,
            openTabIds: nextTabs,
            previewTabKey: isPromoting ? null : prev.previewTabKey,
            previewAnchorKey: isPromoting ? null : prev.previewAnchorKey,
          };
        }

        // Already permanent: focus without disturbing any active preview tab
        if (prev.openTabIds.includes(chatId)) {
          return {
            ...prev,
            activeTabKey: chatId,
            splitChatId: prev.splitChatId === chatId ? null : prev.splitChatId,
          };
        }

        // Desktop single-click / previewable navigation: open/replace shared reusable preview tab
        if (isDesktopViewportRef.current && options?.preview !== false) {
          const anchor = resolvePreviewAnchorFromPrefs(prev);
          return {
            ...prev,
            previewTabKey: chatId,
            previewAnchorKey: anchor,
            activeTabKey: chatId,
            splitChatId: prev.splitChatId === chatId ? null : prev.splitChatId,
          };
        }

        // Double-click, external jump, new chat, or mobile: open/promote permanent tab
        const wasPreviewing = prev.previewTabKey === chatId;
        const anchor = prev.previewAnchorKey;
        const anchorIdx = wasPreviewing && anchor ? prev.openTabIds.indexOf(anchor) : -1;
        const nextTabs =
          anchorIdx >= 0
            ? [
                ...prev.openTabIds.slice(0, anchorIdx + 1),
                chatId,
                ...prev.openTabIds.slice(anchorIdx + 1),
              ]
            : [...prev.openTabIds, chatId];
        return {
          ...prev,
          openTabIds: nextTabs.slice(-12),
          previewTabKey: wasPreviewing ? null : prev.previewTabKey,
          previewAnchorKey: wasPreviewing ? null : prev.previewAnchorKey,
          activeTabKey: chatId,
          splitChatId: prev.splitChatId === chatId ? null : prev.splitChatId,
        };
      });

      if (shouldActivate) {
        setIsWorkspaceTab(false);
      } else {
        pushToast("Opened in background tab", "neutral");
      }
    },
    [chatById, folders, updatePrefs, resolvePreviewAnchorFromPrefs, pushToast],
  );

  const handlePinScopeTab = useCallback(
    (targetScope: AiVaultScope) => {
      const tabKey = makeAiVaultScopeTabKey(targetScope);
      setScope(targetScope);
      setIsWorkspaceTab(false);
      updatePrefs((prev) => {
        const isPromoting = prev.previewTabKey === tabKey;
        const nextPinned = prev.pinnedScopeKeys.includes(tabKey)
          ? prev.pinnedScopeKeys
          : [...prev.pinnedScopeKeys, tabKey].slice(-8);
        return {
          ...prev,
          pinnedScopeKeys: nextPinned,
          previewTabKey: isPromoting ? null : prev.previewTabKey,
          previewAnchorKey: isPromoting ? null : prev.previewAnchorKey,
          activeTabKey: tabKey,
        };
      });
      pushToast(`Pinned "${getScopeLabel(targetScope, folders)}" tab`, "success");
    },
    [updatePrefs, folders, pushToast],
  );

  const handleSelectScope = useCallback(
    (
      nextScope: AiVaultScope,
      options?: { preview?: boolean; newTab?: boolean },
    ) => {
      const tabKey = makeAiVaultScopeTabKey(nextScope);
      if (options?.newTab) {
        handlePinScopeTab(nextScope);
        return;
      }

      setScope(nextScope);
      setIsWorkspaceTab(false);

      if (prefsRef.current.pinnedScopeKeys.includes(tabKey)) {
        updatePrefs({ activeTabKey: tabKey });
        return;
      }

      if (isDesktopViewportRef.current && options?.preview !== false) {
        updatePrefs((prev) => ({
          ...prev,
          previewAnchorKey: resolvePreviewAnchorFromPrefs(prev),
          previewTabKey: tabKey,
          activeTabKey: tabKey,
        }));
        return;
      }

      updatePrefs({ activeTabKey: null });
    },
    [handlePinScopeTab, updatePrefs, resolvePreviewAnchorFromPrefs],
  );

  useBackHandler(isTabActive && filterPopoverOpen, BACK_PRIORITY.POPOVER, () => {
    setFilterPopoverOpen(false);
  });
  useBackHandler(isTabActive && displayPopoverOpen, BACK_PRIORITY.POPOVER, () => {
    setDisplayPopoverOpen(false);
  });
  useBackHandler(isTabActive && Boolean(mobileActionChat), BACK_PRIORITY.POPOVER, () => {
    setMobileActionChat(null);
  });
  useBackHandler(isTabActive && Boolean(moveModalChatIds), BACK_PRIORITY.MODAL, () => {
    setMoveModalChatIds(null);
  });
  useBackHandler(isTabActive && globalDisplayOpen, BACK_PRIORITY.MODAL, () => {
    setGlobalDisplayOpen(false);
  });
  useBackHandler(isTabActive && Boolean(confirmDelete), BACK_PRIORITY.CONFIRM, () => {
    setConfirmDelete(null);
  });
  useBackHandler(isTabActive && importModalState.open, BACK_PRIORITY.MODAL, () => {
    setImportModalState({ open: false });
  });
  useBackHandler(isTabActive && Boolean(reimportChat), BACK_PRIORITY.MODAL, () => {
    setReimportChat(null);
  });
  useBackHandler(isTabActive && Boolean(appendChat), BACK_PRIORITY.MODAL, () => {
    setAppendChat(null);
  });
  useBackHandler(isTabActive && Boolean(folderModal), BACK_PRIORITY.MODAL, () => {
    setFolderModal(null);
  });
  useBackHandler(isTabActive && quickSwitcherOpen, BACK_PRIORITY.MODAL, () => {
    setQuickSwitcherOpen(false);
  });
  useBackHandler(isTabActive && selectionMode, BACK_PRIORITY.SUBSCREEN, () => {
    setSelectionMode(false);
    setSelectedIds(new Set());
  });
  useBackHandler(isTabActive && isWorkspaceTab, BACK_PRIORITY.SUBSCREEN, () => {
    setIsWorkspaceTab(false);
  });
  useBackHandler(isTabActive && Boolean(activeChat), BACK_PRIORITY.SUBSCREEN, () => {
    updatePrefs({ activeTabKey: null });
  });
  useBackHandler(
    isTabActive && !activeChat && (canGoBack || scope.kind !== "all"),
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

  const handleCloseTab = useCallback(
    (tabKey: string) => {
      updatePrefs((prev) => {
        if (prev.previewTabKey === tabKey) {
          let nextActive = prev.activeTabKey;
          if (prev.activeTabKey === tabKey) {
            const anchor = prev.previewAnchorKey;
            const anchorValid =
              anchor &&
              (prev.pinnedScopeKeys.includes(anchor) ||
                prev.openTabIds.includes(anchor));
            nextActive = anchorValid
              ? anchor
              : prev.openTabIds[prev.openTabIds.length - 1] ??
                prev.pinnedScopeKeys[prev.pinnedScopeKeys.length - 1] ??
                null;
          }
          return {
            ...prev,
            previewTabKey: null,
            previewAnchorKey: null,
            activeTabKey: nextActive,
          };
        }

        if (isAiVaultScopeTabKey(tabKey)) {
          const remainingPinned = prev.pinnedScopeKeys.filter(
            (k) => k !== tabKey,
          );
          let nextActive = prev.activeTabKey;
          if (prev.activeTabKey === tabKey) {
            nextActive =
              remainingPinned[remainingPinned.length - 1] ??
              prev.openTabIds[prev.openTabIds.length - 1] ??
              null;
          }
          return {
            ...prev,
            pinnedScopeKeys: remainingPinned,
            previewAnchorKey:
              prev.previewAnchorKey === tabKey ? null : prev.previewAnchorKey,
            activeTabKey: nextActive,
          };
        }

        const remaining = prev.openTabIds.filter((id) => id !== tabKey);
        const nextActive =
          prev.activeTabKey === tabKey
            ? remaining[remaining.length - 1] ??
              prev.pinnedScopeKeys[prev.pinnedScopeKeys.length - 1] ??
              null
            : prev.activeTabKey;
        const nextSplit =
          prev.splitChatId === tabKey ? null : prev.splitChatId;
        return {
          ...prev,
          openTabIds: remaining,
          previewAnchorKey:
            prev.previewAnchorKey === tabKey ? null : prev.previewAnchorKey,
          activeTabKey: nextActive,
          splitChatId: nextSplit,
        };
      });
    },
    [updatePrefs],
  );

  const handleToggleSplitChat = useCallback(
    (targetChatId?: string) => {
      updatePrefs((prev) => {
        if (!targetChatId) {
          if (prev.splitChatId) return { ...prev, splitChatId: null };
          const activeId =
            prev.activeTabKey && !isAiVaultScopeTabKey(prev.activeTabKey)
              ? prev.activeTabKey
              : null;
          const otherId = prev.openTabIds.find((id) => id !== activeId) ?? null;
          return { ...prev, splitChatId: otherId };
        }
        const isPromoting = prev.previewTabKey === targetChatId;
        const nextTabs = prev.openTabIds.includes(targetChatId)
          ? prev.openTabIds
          : [...prev.openTabIds, targetChatId].slice(-12);
        const activeId =
          prev.activeTabKey && !isAiVaultScopeTabKey(prev.activeTabKey)
            ? prev.activeTabKey
            : null;
        if (!activeId) {
          return {
            ...prev,
            openTabIds: nextTabs,
            previewTabKey: isPromoting ? null : prev.previewTabKey,
            previewAnchorKey: isPromoting ? null : prev.previewAnchorKey,
            activeTabKey: targetChatId,
            splitChatId: null,
          };
        }
        if (activeId === targetChatId) {
          return {
            ...prev,
            openTabIds: nextTabs,
            previewTabKey: isPromoting ? null : prev.previewTabKey,
            previewAnchorKey: isPromoting ? null : prev.previewAnchorKey,
            splitChatId: null,
          };
        }
        return {
          ...prev,
          openTabIds: nextTabs,
          previewTabKey: isPromoting ? null : prev.previewTabKey,
          previewAnchorKey: isPromoting ? null : prev.previewAnchorKey,
          splitChatId: prev.splitChatId === targetChatId ? null : targetChatId,
        };
      });
      setIsWorkspaceTab(false);
    },
    [updatePrefs],
  );

  useEffect(() => {
    if (!aiVaultJumpRequest) return;
    if (chatById.has(aiVaultJumpRequest.chatId)) {
      openChatTab(aiVaultJumpRequest.chatId, { activate: true, preview: false });
    }
  }, [aiVaultJumpRequest, chatById, openChatTab]);

  const lastConsumedSessionJumpNonceRef = useRef<number | null>(null);
  useEffect(() => {
    const req = tabSession?.externalJumpRequest;
    if (!req || req.view !== "ai-vault") return;
    if (lastConsumedSessionJumpNonceRef.current === req.nonce) return;
    lastConsumedSessionJumpNonceRef.current = req.nonce;

    suppressNextTabReportRef.current = true;
    if (req.returnToRoot) {
      updatePrefs({ activeTabKey: null, splitChatId: null });
      setIsWorkspaceTab(false);
      return;
    }

    const parsedScope = parseAiVaultScopeKey(req.scopeKey);
    if (parsedScope) {
      setScope(parsedScope);
      setIsWorkspaceTab(false);
    }

    if (req.entityId && chatById.has(req.entityId)) {
      openChatTab(req.entityId, {
        activate: true,
        preview: false,
        fromExternalJump: true,
      });
    } else {
      updatePrefs({ activeTabKey: null });
    }
  }, [tabSession?.externalJumpRequest, chatById, openChatTab, updatePrefs]);

  // Global Cmd/Ctrl+V clipboard paste on AI Vault Home -> open importer pre-populated
  useEffect(() => {
    if (
      !isTabActive ||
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
      const created = addAiChat({
        title: "Untitled AI Chat",
        platform: "chatgpt",
        model: "",
        topic: displayScope.kind === "topic" ? displayScope.topic : "",
        folderId: targetFolderId,
        tags: displayScope.kind === "tag" ? [displayScope.tag] : [],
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
      openChatTab(created.id, { activate: true, preview: false });
    },
    [addAiChat, displayScope, openChatTab],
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

  const isCurrentScopePinned = useMemo(() => {
    const key = makeAiVaultScopeTabKey(displayScope);
    return prefs.pinnedScopeKeys.includes(key);
  }, [displayScope, prefs.pinnedScopeKeys]);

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

  // Grouping for Grid & Quiet Ledger views
  const groupedChats = useMemo(() => {
    if (prefs.groupBy === "none") return null;
    const todayKey = getTodayKey();
    const yesterdayKey = addDaysToKey(todayKey, -1);
    const weekAgoKey = addDaysToKey(todayKey, -7);

    const groups = new Map<string, AiChatRecord[]>();
    const add = (label: string, chat: AiChatRecord) => {
      const arr = groups.get(label) || [];
      arr.push(chat);
      groups.set(label, arr);
    };

    for (const c of filteredChats) {
      if (prefs.groupBy === "date") {
        const dk = toLocalDateKey(c.chatDate || c.createdAt);
        if (dk >= todayKey) add("Today", c);
        else if (dk >= yesterdayKey) add("Yesterday", c);
        else if (dk >= weekAgoKey) add("Last 7 Days", c);
        else add("Earlier", c);
      } else if (prefs.groupBy === "folder") {
        const fname = c.folderId
          ? getAiFolderBreadcrumb(folders, c.folderId)
              .map((f) => f.name)
              .join(" / ") || "Unfiled"
          : "Unfiled";
        add(fname, c);
      } else if (prefs.groupBy === "platform") {
        const pLabel = AI_PLATFORM_META[c.platform]?.label || "Other";
        add(pLabel, c);
      } else if (prefs.groupBy === "topic") {
        add((c.topic || "").trim() || "No Topic", c);
      } else if (prefs.groupBy === "tag") {
        const primary = c.tags?.[0]?.trim();
        add(primary ? `#${primary}` : "Untagged", c);
      }
    }

    return Array.from(groups.entries()).map(([label, items]) => ({
      label,
      items,
    }));
  }, [filteredChats, prefs.groupBy, folders]);

  // Flat row order matching rendered Quiet Ledger list for Arrow/Enter navigation
  const ledgerRenderSections = useMemo(() => {
    if (groupedChats) {
      return groupedChats.map((g) => ({
        header: g.label,
        items: g.items,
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
  }, [groupedChats, filteredChats]);

  const orderedVisibleChats = useMemo(
    () => ledgerRenderSections.flatMap((s) => s.items),
    [ledgerRenderSections],
  );

  // Keyboard navigation in Quiet Ledger mode
  useEffect(() => {
    if (
      !isTabActive ||
      activeChat ||
      isWorkspaceTab ||
      prefs.displayMode !== "table" ||
      quickSwitcherOpen ||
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
          openChatTab(picked.id, {
            activate: !(e.ctrlKey || e.metaKey),
            preview: !(e.ctrlKey || e.metaKey),
          });
        }
      } else if (e.key === "Escape" && focusedRowIndex >= 0) {
        setFocusedRowIndex(-1);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    isTabActive,
    activeChat,
    isWorkspaceTab,
    prefs.displayMode,
    quickSwitcherOpen,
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
      openChatTab(reimportChat.id, { activate: true, preview: false });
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
      openChatTab(lastCreatedId, { activate: true, preview: false });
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
      if (prefsRef.current.previewTabKey === chatId) {
        promoteAiPreviewTab(chatId);
      }
    },
    [updateAiChat, promoteAiPreviewTab],
  );

  const handleReaderToggleNoteLink = useCallback(
    (chatId: string, noteId: string) => {
      toggleAiChatNoteLink(chatId, noteId);
      if (prefsRef.current.previewTabKey === chatId) {
        promoteAiPreviewTab(chatId);
      }
    },
    [toggleAiChatNoteLink, promoteAiPreviewTab],
  );

  const handleReaderToggleBookLink = useCallback(
    (chatId: string, bookId: string) => {
      toggleAiChatBookLink(chatId, bookId);
      if (prefsRef.current.previewTabKey === chatId) {
        promoteAiPreviewTab(chatId);
      }
    },
    [toggleAiChatBookLink, promoteAiPreviewTab],
  );

  const handleSendToNote = useCallback(
    (
      chat: AiChatRecord,
      turnsToExport: AiConversationTurn[],
      customTitle?: string,
      customHtml?: string,
    ) => {
      if (prefsRef.current.previewTabKey === chat.id) {
        promoteAiPreviewTab(chat.id);
      }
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
    [addNotePage, toggleAiChatNoteLink, pushToast, promoteAiPreviewTab],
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
      if (scope.kind === "topic" && scope.topic === oldTopic) {
        setScope({ kind: "topic", topic: clean });
      }
      pushToast(`Renamed topic to "${clean}"`, "success");
    },
    [chats, updateAiChat, scope, pushToast],
  );

  const handleRemoveTopic = useCallback(
    (topic: string) => {
      for (const chat of chats) {
        if ((chat.topic || "").trim() === topic) {
          updateAiChat(chat.id, { topic: "" });
        }
      }
      if (scope.kind === "topic" && scope.topic === topic) {
        setScope({ kind: "all" });
      }
      pushToast(`Removed topic "${topic}"`, "neutral");
    },
    [chats, updateAiChat, scope, pushToast],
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
      if (scope.kind === "tag" && scope.tag === oldTag) {
        setScope({ kind: "tag", tag: clean });
      }
      pushToast(`Renamed #${oldTag} to #${clean}`, "success");
    },
    [chats, updateAiChat, scope, pushToast],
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
      if (scope.kind === "tag" && scope.tag === tag) {
        setScope({ kind: "all" });
      }
      pushToast(`Removed #${tag} from all chats`, "neutral");
    },
    [chats, updateAiChat, scope, pushToast],
  );

  useEffect(() => {
    if (!contextHandlersRef) return;
    contextHandlersRef.current = {
      openChatTab: (chatId) =>
        openChatTab(chatId, { activate: true, preview: false }),
      toggleSplitChat: (chatId) => handleToggleSplitChat(chatId),
      pinScopeTab: handlePinScopeTab,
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
    handlePinScopeTab,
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
    (prefs.groupBy !== "none" ? 1 : 0);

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
                  if (e.ctrlKey || e.metaKey) {
                    e.preventDefault();
                    handlePinScopeTab({ kind: "folder", folderId: folder.id });
                  } else {
                    handleSelectScope({ kind: "folder", folderId: folder.id });
                  }
                }}
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  handlePinScopeTab({ kind: "folder", folderId: folder.id });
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
          openChatTab(chat.id, {
            activate: !(e.ctrlKey || e.metaKey),
            preview: !(e.ctrlKey || e.metaKey),
          });
        }}
        onAuxClick={(e) => {
          if (e.button === 1) {
            e.preventDefault();
            e.stopPropagation();
            openChatTab(chat.id, { activate: false, preview: false });
          }
        }}
        onDoubleClick={(e) => {
          if (isMultiSelectActive || e.shiftKey) return;
          e.stopPropagation();
          openChatTab(chat.id, { activate: true, preview: false });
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
          openChatTab(chat.id, {
            activate: !(e.ctrlKey || e.metaKey),
            preview: !(e.ctrlKey || e.metaKey),
          });
        }}
        onAuxClick={(e) => {
          if (e.button === 1) {
            e.preventDefault();
            e.stopPropagation();
            openChatTab(chat.id, { activate: false, preview: false });
          }
        }}
        onDoubleClick={(e) => {
          if (isMultiSelectActive || e.shiftKey) return;
          e.stopPropagation();
          openChatTab(chat.id, { activate: true, preview: false });
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            openChatTab(chat.id, {
              activate: !(e.ctrlKey || e.metaKey),
              preview: !(e.ctrlKey || e.metaKey),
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

  return (
    <div
      className={`flex-1 min-h-0 h-full ${tabSession ? "" : "lg:h-dvh"} flex overflow-hidden`}
      style={{ backgroundColor: "var(--bg-canvas)" }}
    >
      <AiVaultSidebar
        chats={chats}
        folders={folders}
        scope={displayScope}
        isScopeActiveOnCanvas={!activeChat}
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
        onCollapseDesktop={() => updatePrefs({ sidebarCollapsedDesktop: true })}
        onSelectScope={handleSelectScope}
        onPinScopeTab={handlePinScopeTab}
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
        onNewChat={() => void handleCreateBlankChat()}
        onOpenImport={() => openImportModal({ mode: "paste" })}
        onOpenDisplaySettings={() => setGlobalDisplayOpen(true)}
      />

      <div className="flex-1 min-w-0 h-full flex flex-col overflow-hidden">
        <AiVaultTabStrip
          pinnedScopeKeys={prefs.pinnedScopeKeys}
          openChats={openChats}
          foldersById={folderById}
          activeTabKey={prefs.activeTabKey}
          previewTabKey={prefs.previewTabKey}
          previewChat={previewChat}
          previewAnchorKey={prefs.previewAnchorKey}
          splitChatId={splitChat?.id ?? null}
          isWorkspaceActive={isWorkspaceTab}
          onSelectWorkspace={() => setIsWorkspaceTab(true)}
          onSelectTab={(tabKey) => {
            setIsWorkspaceTab(false);
            if (
              isAiVaultScopeTabKey(tabKey) ||
              prefsRef.current.previewTabKey === tabKey
            ) {
              updatePrefs({ activeTabKey: tabKey });
            } else {
              openChatTab(tabKey, { activate: true, preview: false });
            }
          }}
          onPromotePreviewTab={promoteAiPreviewTab}
          onCloseTab={handleCloseTab}
          onCloseOtherTabs={(keepId) =>
            updatePrefs((prev) => ({
              ...prev,
              openTabIds: [keepId],
              previewTabKey:
                prev.previewTabKey === keepId ? null : prev.previewTabKey,
              previewAnchorKey:
                prev.previewTabKey === keepId ? null : prev.previewAnchorKey,
              activeTabKey: keepId,
              splitChatId: null,
            }))
          }
          onCloseAllTabs={() =>
            updatePrefs((prev) => {
              const previewIsChat =
                prev.previewTabKey && !isAiVaultScopeTabKey(prev.previewTabKey);
              return {
                ...prev,
                openTabIds: [],
                previewTabKey: previewIsChat ? null : prev.previewTabKey,
                previewAnchorKey: previewIsChat ? null : prev.previewAnchorKey,
                activeTabKey:
                  prev.pinnedScopeKeys[prev.pinnedScopeKeys.length - 1] ?? null,
                splitChatId: null,
              };
            })
          }
          onReorderTabs={(draggedId, targetId, position) => {
            updatePrefs((prev) => {
              const copy = prev.openTabIds.filter((id) => id !== draggedId);
              const idx = copy.indexOf(targetId);
              if (idx === -1) return prev;
              copy.splice(position === "before" ? idx : idx + 1, 0, draggedId);
              return { ...prev, openTabIds: copy };
            });
          }}
          onNewChat={() => {
            setIsWorkspaceTab(false);
            void handleCreateBlankChat();
          }}
          onToggleSplitChat={(chatId) => handleToggleSplitChat(chatId)}
          onDropChatsToFolder={(chatIds, folderId) =>
            handleMoveChatsToFolder(chatIds, folderId)
          }
        />

        {isWorkspaceTab ? (
          <AiVaultSidebar
            mode="workspaceTab"
            chats={chats}
            folders={folders}
            scope={displayScope}
            isScopeActiveOnCanvas={!activeChat}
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
            onCollapseDesktop={() => updatePrefs({ sidebarCollapsedDesktop: true })}
            onSelectScope={handleSelectScope}
            onPinScopeTab={handlePinScopeTab}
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
            onNewChat={() => {
              setIsWorkspaceTab(false);
              void handleCreateBlankChat();
            }}
            onOpenImport={() => {
              setIsWorkspaceTab(false);
              openImportModal({ mode: "paste" });
            }}
            onOpenDisplaySettings={() => setGlobalDisplayOpen(true)}
          />
        ) : activeChat ? (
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
                allNotes={allNotes}
                allBooks={allBooks}
                sidebarCollapsedDesktop={prefs.sidebarCollapsedDesktop}
                inspectorOpenDesktop={prefs.inspectorOpenDesktop}
                inspectorTab={prefs.inspectorTab}
                connMode={prefs.connMode}
                outlineMode={prefs.outlineMode}
                displayPrefs={prefs.displayPrefs}
                isSplitView={Boolean(splitChat)}
                canSplit={openChats.length >= 2}
                canGoBack={canGoBack}
                canGoForward={canGoForward}
                onGoBack={handleGoBack}
                onGoForward={handleGoForward}
                onOpenQuickSwitcher={() => setQuickSwitcherOpen(true)}
                onToggleSplit={() => handleToggleSplitChat()}
                onSelectScope={handleSelectScope}
                onExpandDesktopSidebar={() =>
                  updatePrefs({ sidebarCollapsedDesktop: false })
                }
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
                onCanvasInteract={() => promoteAiPreviewTab(activeChat.id)}
              />
            </div>

            {splitChat && (
              <div className="hidden lg:flex min-w-0 min-h-0 flex-col overflow-hidden">
                <AiVaultReader
                  key={`split-${splitChat.id}`}
                  chat={splitChat}
                  folders={folders}
                  allNotes={allNotes}
                  allBooks={allBooks}
                  sidebarCollapsedDesktop={false}
                  inspectorOpenDesktop={false}
                  inspectorTab={prefs.inspectorTab}
                  connMode={prefs.connMode}
                  outlineMode={prefs.outlineMode}
                  displayPrefs={prefs.displayPrefs}
                  isSplitView={true}
                  isSecondaryPane={true}
                  onSelectScope={handleSelectScope}
                  onCloseSplitPane={() => updatePrefs({ splitChatId: null })}
                  onExpandDesktopSidebar={() => {}}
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
                  onCanvasInteract={() => promoteAiPreviewTab(splitChat.id)}
                />
              </div>
            )}
          </div>
        ) : (
          <div
            className="relative flex-1 min-h-0 flex flex-col overflow-hidden"
            onMouseDownCapture={(e) => {
              const target = e.target as HTMLElement | null;
              if (target?.closest('[data-no-preview-promote="true"]')) return;
              promoteBrowserPreviewIfActive();
            }}
            onKeyDownCapture={(e) => {
              const target = e.target as HTMLElement | null;
              if (target?.closest('[data-no-preview-promote="true"]')) return;
              promoteBrowserPreviewIfActive();
            }}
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
                <div className="flex items-center gap-2 min-w-0">
                  {prefs.sidebarCollapsedDesktop && (
                    <button
                      type="button"
                      data-no-preview-promote="true"
                      onClick={() =>
                        updatePrefs({ sidebarCollapsedDesktop: false })
                      }
                      title="Show AI Vault sidebar"
                      aria-label="Show AI Vault sidebar"
                      className="hidden lg:flex h-8 w-8 items-center justify-center rounded-lg border hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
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
                      data-no-preview-promote="true"
                      disabled={!canGoBack}
                      onClick={handleGoBack}
                      title="Back"
                      aria-label="Back"
                      className="h-7 w-7 flex items-center justify-center rounded-md hover:bg-[var(--bg-surface-hover)] disabled:opacity-35 disabled:pointer-events-none cursor-pointer"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      data-no-preview-promote="true"
                      disabled={!canGoForward}
                      onClick={handleGoForward}
                      title="Forward"
                      aria-label="Forward"
                      className="h-7 w-7 flex items-center justify-center rounded-md hover:bg-[var(--bg-surface-hover)] disabled:opacity-35 disabled:pointer-events-none cursor-pointer"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="min-w-0 space-y-0.5">
                    {/* Interactive Breadcrumb Trail */}
                    {displayScope.kind !== "all" && (
                      <nav
                        aria-label="Scope breadcrumb"
                        className="flex items-center gap-1 text-[11px] min-w-0 truncate"
                        style={{ color: "var(--text-muted)" }}
                      >
                        <button
                          type="button"
                          data-no-preview-promote="true"
                          onClick={() => handleSelectScope({ kind: "all" })}
                          className="hover:underline cursor-pointer shrink-0"
                        >
                          All AI Chats
                        </button>
                        {displayScope.kind === "folder" &&
                          scopeFolderBreadcrumb.slice(0, -1).map((f) => (
                            <React.Fragment key={f.id}>
                              <ChevronRight className="w-3 h-3 shrink-0 opacity-60" />
                              <button
                                type="button"
                                data-no-preview-promote="true"
                                onClick={() =>
                                  handleSelectScope({
                                    kind: "folder",
                                    folderId: f.id,
                                  })
                                }
                                className="truncate max-w-[140px] hover:underline cursor-pointer"
                              >
                                {f.name}
                              </button>
                            </React.Fragment>
                          ))}
                        <ChevronRight className="w-3 h-3 shrink-0 opacity-60" />
                        <span
                          className="truncate font-medium"
                          style={{ color: "var(--text-secondary)" }}
                        >
                          {scopeTitle}
                        </span>
                      </nav>
                    )}

                    <div className="flex items-center gap-2 min-w-0">
                      <h1 className="font-display text-lg sm:text-[20px] font-semibold tracking-tight truncate">
                        {scopeTitle}
                      </h1>
                      <span
                        className="text-xs font-mono tabular-nums shrink-0"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {filteredChats.length}
                      </span>
                      <button
                        type="button"
                        data-no-preview-promote="true"
                        onClick={() => {
                          const key = makeAiVaultScopeTabKey(displayScope);
                          if (isCurrentScopePinned) {
                            handleCloseTab(key);
                          } else {
                            handlePinScopeTab(displayScope);
                          }
                        }}
                        title={
                          isCurrentScopePinned
                            ? "Unpin scope tab"
                            : "Pin scope as tab"
                        }
                        aria-label={
                          isCurrentScopePinned
                            ? "Unpin scope tab"
                            : "Pin scope as tab"
                        }
                        className="h-6 w-6 flex items-center justify-center rounded-md hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
                        style={{
                          color: isCurrentScopePinned
                            ? "var(--accent)"
                            : "var(--text-muted)",
                        }}
                      >
                        <Pin className="w-3.5 h-3.5" />
                      </button>
                      {displayScope.kind === "folder" && (
                        <button
                          type="button"
                          role="switch"
                          aria-checked={prefs.folderIncludeNested}
                          data-no-preview-promote="true"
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

                {/* Display / Card Properties Popover */}
                <div className="relative" ref={displayPopoverRef}>
                  <button
                    type="button"
                    data-no-preview-promote="true"
                    onClick={() => {
                      setFilterPopoverOpen(false);
                      setDisplayPopoverOpen((v) => !v);
                    }}
                    className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[var(--bg-surface-hover)] cursor-pointer whitespace-nowrap shrink-0"
                    style={{
                      backgroundColor:
                        hiddenPropsCount > 0 || displayPopoverOpen
                          ? "var(--accent-soft)"
                          : "var(--bg-surface)",
                      borderColor:
                        hiddenPropsCount > 0
                          ? "var(--accent)"
                          : "var(--border-subtle)",
                      color:
                        hiddenPropsCount > 0
                          ? "var(--accent)"
                          : "var(--text-secondary)",
                    }}
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Display</span>
                    {hiddenPropsCount > 0 && (
                      <span className="text-[10.5px] font-mono tabular-nums">
                        ({hiddenPropsCount})
                      </span>
                    )}
                  </button>

                  {displayPopoverOpen && (
                    <div
                      data-no-preview-promote="true"
                      className="absolute right-0 top-full mt-1.5 z-40 w-60 rounded-xl border p-3 space-y-2.5"
                      style={{
                        backgroundColor: "var(--bg-elevated)",
                        borderColor: "var(--border-strong)",
                        boxShadow: "var(--shadow-popover)",
                      }}
                    >
                      <div className="flex items-center justify-between">
                        <span
                          className="text-[11px] font-semibold uppercase tracking-wider"
                          style={{ color: "var(--text-muted)" }}
                        >
                          Card &amp; Row Properties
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

                      <div className="space-y-1">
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
                  )}
                </div>

                {/* Filter, Group & Sort Popover */}
                <div className="relative" ref={filterPopoverRef}>
                  <button
                    type="button"
                    data-no-preview-promote="true"
                    onClick={() => {
                      setDisplayPopoverOpen(false);
                      setFilterPopoverOpen((v) => !v);
                    }}
                    className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[var(--bg-surface-hover)] cursor-pointer whitespace-nowrap shrink-0"
                    style={{
                      backgroundColor:
                        activeFilterCount > 0 || filterPopoverOpen
                          ? "var(--accent-soft)"
                          : "var(--bg-surface)",
                      borderColor:
                        activeFilterCount > 0
                          ? "var(--accent)"
                          : "var(--border-subtle)",
                      color:
                        activeFilterCount > 0
                          ? "var(--accent)"
                          : "var(--text-secondary)",
                    }}
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">View &amp; Filter</span>
                    {activeFilterCount > 0 && (
                      <span className="text-[10.5px] font-mono tabular-nums">
                        ({activeFilterCount})
                      </span>
                    )}
                  </button>

                  {filterPopoverOpen && (
                    <div
                      data-no-preview-promote="true"
                      className="absolute right-0 top-full mt-1.5 z-40 w-64 rounded-xl border p-3 space-y-3"
                      style={{
                        backgroundColor: "var(--bg-elevated)",
                        borderColor: "var(--border-strong)",
                        boxShadow: "var(--shadow-popover)",
                      }}
                    >
                      <div className="space-y-1">
                        <label
                          className="block text-[11px] font-semibold uppercase tracking-wider"
                          style={{ color: "var(--text-muted)" }}
                        >
                          Platform
                        </label>
                        <select
                          value={platformFilter}
                          onChange={(e) =>
                            setPlatformFilter(e.target.value as AiPlatform | "all")
                          }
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
                      </div>

                      <div className="space-y-1.5">
                        <span
                          className="block text-[11px] font-semibold uppercase tracking-wider"
                          style={{ color: "var(--text-muted)" }}
                        >
                          Content Filters
                        </span>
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

                      <div className="space-y-1">
                        <label
                          className="block text-[11px] font-semibold uppercase tracking-wider"
                          style={{ color: "var(--text-muted)" }}
                        >
                          Group By
                        </label>
                        <select
                          value={prefs.groupBy}
                          onChange={(e) =>
                            updatePrefs({
                              groupBy: e.target.value as AiVaultGroupBy,
                            })
                          }
                          className="w-full h-8 px-2 rounded-lg border text-xs outline-none cursor-pointer"
                          style={{
                            backgroundColor: "var(--bg-canvas)",
                            borderColor: "var(--border-subtle)",
                          }}
                        >
                          <option value="none">No Grouping</option>
                          <option value="date">Date</option>
                          <option value="folder">Folder</option>
                          <option value="platform">Platform</option>
                          <option value="topic">Topic</option>
                          <option value="tag">Tag</option>
                        </select>
                      </div>

                      <div className="space-y-1">
                        <label
                          className="block text-[11px] font-semibold uppercase tracking-wider"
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

                      {activeFilterCount > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setPlatformFilter("all");
                            setOnlyWithCode(false);
                            setOnlyAnnotated(false);
                            updatePrefs({ groupBy: "none" });
                          }}
                          className="w-full h-7 rounded-lg text-[11px] font-medium hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                          style={{ color: "var(--text-muted)" }}
                        >
                          Reset filters &amp; grouping
                        </button>
                      )}
                    </div>
                  )}
                </div>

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

                {/* Display Mode Toggle: Cards | Quiet | Split Preview */}
                <div
                  className="inline-flex items-center p-0.5 rounded-lg border shrink-0"
                  style={{
                    backgroundColor: "var(--bg-surface-subtle)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <button
                    type="button"
                    onClick={() => updatePrefs({ displayMode: "grid" })}
                    aria-label="Cards view"
                    title="Cards"
                    className="h-6 px-2 flex items-center gap-1 rounded-md text-[11px] font-medium cursor-pointer whitespace-nowrap"
                    style={{
                      backgroundColor:
                        prefs.displayMode === "grid"
                          ? "var(--bg-surface)"
                          : "transparent",
                      color:
                        prefs.displayMode === "grid"
                          ? "var(--accent)"
                          : "var(--text-muted)",
                    }}
                  >
                    <LayoutGrid className="w-3.5 h-3.5" />
                    <span className="hidden md:inline">Cards</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => updatePrefs({ displayMode: "table" })}
                    aria-label="Quiet list view"
                    title="Quiet List"
                    className="h-6 px-2 flex items-center gap-1 rounded-md text-[11px] font-medium cursor-pointer whitespace-nowrap"
                    style={{
                      backgroundColor:
                        prefs.displayMode === "table"
                          ? "var(--bg-surface)"
                          : "transparent",
                      color:
                        prefs.displayMode === "table"
                          ? "var(--accent)"
                          : "var(--text-muted)",
                    }}
                  >
                    <List className="w-3.5 h-3.5" />
                    <span className="hidden md:inline">Quiet</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => updatePrefs({ displayMode: "split" })}
                    aria-label="Split preview view"
                    title="Split Preview"
                    className="h-6 px-2 flex items-center gap-1 rounded-md text-[11px] font-medium cursor-pointer whitespace-nowrap"
                    style={{
                      backgroundColor:
                        prefs.displayMode === "split"
                          ? "var(--bg-surface)"
                          : "transparent",
                      color:
                        prefs.displayMode === "split"
                          ? "var(--accent)"
                          : "var(--text-muted)",
                    }}
                  >
                    <Columns2 className="w-3.5 h-3.5" />
                    <span className="hidden md:inline">Split</span>
                  </button>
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
                      onClick={() => updatePrefs({ groupBy: "none" })}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border hover:bg-[var(--bg-surface-hover)] cursor-pointer capitalize"
                      style={{
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-secondary)",
                      }}
                    >
                      <span>Group: {prefs.groupBy}</span>
                      <X className="w-3 h-3" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setPlatformFilter("all");
                      setOnlyWithCode(false);
                      setOnlyAnnotated(false);
                      updatePrefs({ groupBy: "none" });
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
                          openChatTab(chat.id, { activate: true, preview: false })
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
                                  preview: false,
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
                              preview: false,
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
                                preview: false,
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
              <div
                ref={mainScrollRef}
                onScroll={(e) => {
                  mainScrollTopRef.current = e.currentTarget.scrollTop;
                }}
                className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 lg:px-8 py-4 space-y-5"
              >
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
                  groupedChats ? (
                    <div className="space-y-6 pb-12">
                      {groupedChats.map((group) => (
                        <section key={group.label} className="space-y-2.5">
                          <div className="flex items-center gap-2">
                            <h3
                              className="text-[11px] font-semibold uppercase tracking-wider"
                              style={{ color: "var(--text-muted)" }}
                            >
                              {group.label}
                            </h3>
                            <span
                              className="text-[11px] font-mono tabular-nums"
                              style={{ color: "var(--text-muted)" }}
                            >
                              {group.items.length}
                            </span>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3.5">
                            {group.items.map(renderGridCard)}
                          </div>
                        </section>
                      ))}
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3.5 pb-12">
                      {filteredChats.map(renderGridCard)}
                    </div>
                  )
                ) : (
                  /* Quiet Ledger Mode */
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
        )}
      </div>

      <AiVaultQuickSwitcherModal
        open={quickSwitcherOpen}
        onClose={() => setQuickSwitcherOpen(false)}
        chats={chats}
        folders={folders}
        onSelectScope={handleSelectScope}
        onPinScopeTab={handlePinScopeTab}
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
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 overscroll-none"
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
            className="relative z-10 w-full sm:max-w-sm rounded-t-2xl sm:rounded-2xl border-t border-x sm:border p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:pb-5 space-y-4 max-h-[88dvh] overflow-y-auto animate-folio-sheet-up sm:animate-none"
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
                className="w-full h-9 px-3 rounded-lg border text-xs outline-none focus:border-[var(--accent)]"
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
                    className="h-8 rounded-lg border flex items-center justify-center cursor-pointer"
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
                className="h-8 px-3 rounded-lg border text-xs font-medium cursor-pointer"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="h-8 px-4 rounded-lg text-xs font-semibold cursor-pointer"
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
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 overscroll-none"
          role="dialog"
          aria-modal="true"
        >
          <div
            className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
            onClick={() => setConfirmDelete(null)}
          />
          <div
            className="relative z-10 w-full sm:max-w-sm rounded-t-2xl sm:rounded-2xl border-t border-x sm:border p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:pb-5 space-y-4 animate-folio-sheet-up sm:animate-none"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-strong)",
              boxShadow: "var(--shadow-popover)",
            }}
          >
            <div className="sm:hidden -mt-2 pb-1 flex justify-center">
              <div className="w-10 h-1 rounded-full bg-[var(--border-strong)]" />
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
                className="h-8 px-3 rounded-lg border text-xs font-medium cursor-pointer"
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
                    updatePrefs((prev) => {
                      const remaining = prev.openTabIds.filter(
                        (id) => id !== deletedId,
                      );
                      const nextActive =
                        prev.activeTabKey === deletedId
                          ? remaining[remaining.length - 1] ??
                            prev.pinnedScopeKeys[prev.pinnedScopeKeys.length - 1] ??
                            null
                          : prev.activeTabKey;
                      const nextSplit =
                        prev.splitChatId === deletedId ? null : prev.splitChatId;
                      return {
                        ...prev,
                        openTabIds: remaining,
                        activeTabKey: nextActive,
                        splitChatId: nextSplit,
                      };
                    });
                  } else if (confirmDelete.kind === "bulk_chats") {
                    const deletedSet = new Set(confirmDelete.chatIds);
                    confirmDelete.chatIds.forEach((id) => deleteAiChat(id));
                    updatePrefs((prev) => {
                      const remaining = prev.openTabIds.filter(
                        (id) => !deletedSet.has(id),
                      );
                      const nextActive =
                        prev.activeTabKey && deletedSet.has(prev.activeTabKey)
                          ? remaining[remaining.length - 1] ??
                            prev.pinnedScopeKeys[prev.pinnedScopeKeys.length - 1] ??
                            null
                          : prev.activeTabKey;
                      const nextSplit =
                        prev.splitChatId && deletedSet.has(prev.splitChatId)
                          ? null
                          : prev.splitChatId;
                      return {
                        ...prev,
                        openTabIds: remaining,
                        activeTabKey: nextActive,
                        splitChatId: nextSplit,
                      };
                    });
                    setSelectedIds(new Set());
                    setSelectionMode(false);
                    pushToast(
                      `Deleted ${confirmDelete.chatIds.length} conversations`,
                      "neutral",
                    );
                  } else {
                    const folderId = confirmDelete.folder.id;
                    deleteAiChatFolder(folderId);
                    const folderKey = makeAiVaultScopeTabKey({
                      kind: "folder",
                      folderId,
                    });
                    updatePrefs((prev) => {
                      const remainingPinned = prev.pinnedScopeKeys.filter(
                        (k) => k !== folderKey,
                      );
                      return {
                        ...prev,
                        pinnedScopeKeys: remainingPinned,
                        activeTabKey:
                          prev.activeTabKey === folderKey
                            ? null
                            : prev.activeTabKey,
                      };
                    });
                    if (
                      scope.kind === "folder" &&
                      scope.folderId === folderId
                    ) {
                      setScope({ kind: "all" });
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
          openChatTab(chat.id, { activate: true, preview: false })
        }
        onOpenInNewTab={(chat) =>
          openChatTab(chat.id, { activate: false, preview: false })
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
