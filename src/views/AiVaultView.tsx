import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Brain,
  Check,
  Code2,
  Columns2,
  Download,
  ExternalLink,
  FileText,
  FolderOpen,
  LayoutGrid,
  List,
  MessageSquareText,
  MoreHorizontal,
  PanelLeftOpen,
  Plus,
  Search,
  SlidersHorizontal,
  Sparkles,
  Star,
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
} from "../types/aiVault";
import type { BookNoteLink, ContextMenuRecord } from "../types";
import {
  AiVaultSidebar,
  type AiVaultScope,
} from "../components/ai-vault/AiVaultSidebar";
import { AiVaultTabStrip } from "../components/ai-vault/AiVaultTabStrip";
import {
  AiVaultReader,
  type AiReaderFont,
  type AiReaderWidth,
} from "../components/ai-vault/AiVaultReader";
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

const AI_VAULT_PREFS_KEY = "kanso_ai_vault_prefs_v1";

type AiVaultDisplayMode = "grid" | "table" | "split";
type AiVaultSortKey = "updated" | "chatDate" | "turns" | "title";
type AiVaultSearchScope = "all" | "prompts" | "replies";

interface AiVaultPrefs {
  sidebarWidth: number;
  sidebarCollapsedDesktop: boolean;
  displayMode: AiVaultDisplayMode;
  sortKey: AiVaultSortKey;
  readerWidth: AiReaderWidth;
  readerFont: AiReaderFont;
  outlineMode: AiOutlineMode;
  inspectorOpenDesktop: boolean;
  inspectorTab: AiInspectorTab;
  connMode: AiConnectionMode;
  openTabIds: string[];
  activeTabId: string | null;
}

const DEFAULT_PREFS: AiVaultPrefs = {
  sidebarWidth: 256,
  sidebarCollapsedDesktop: false,
  displayMode: "grid",
  sortKey: "updated",
  readerWidth: "normal",
  readerFont: "sans",
  outlineMode: "full",
  inspectorOpenDesktop: false,
  inspectorTab: "outline",
  connMode: "tree",
  openTabIds: [],
  activeTabId: null,
};

function loadPrefs(): AiVaultPrefs {
  try {
    const raw = localStorage.getItem(AI_VAULT_PREFS_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<AiVaultPrefs> & {
      connOpenDesktop?: boolean;
    };
    const merged: AiVaultPrefs = {
      ...DEFAULT_PREFS,
      ...parsed,
      inspectorOpenDesktop:
        typeof parsed.inspectorOpenDesktop === "boolean"
          ? parsed.inspectorOpenDesktop
          : typeof parsed.connOpenDesktop === "boolean"
            ? parsed.connOpenDesktop
            : DEFAULT_PREFS.inspectorOpenDesktop,
    };
    return merged;
  } catch {
    return DEFAULT_PREFS;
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
  const [scope, setScope] = useState<AiVaultScope>({ kind: "all" });
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [isWorkspaceTab, setIsWorkspaceTab] = useState(false);

  const [searchQuery, setSearchQuery] = useState("");
  const [searchScope, setSearchScope] = useState<AiVaultSearchScope>("all");
  const [platformFilter, setPlatformFilter] = useState<AiPlatform | "all">("all");
  const [onlyWithCode, setOnlyWithCode] = useState(false);
  const [onlyAnnotated, setOnlyAnnotated] = useState(false);
  const [filterPopoverOpen, setFilterPopoverOpen] = useState(false);
  const filterPopoverRef = useRef<HTMLDivElement | null>(null);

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
    | null
  >(null);

  const updatePrefs = useCallback(
    (patch: Partial<AiVaultPrefs> | ((prev: AiVaultPrefs) => AiVaultPrefs)) => {
      setPrefs((prev) => {
        const next = typeof patch === "function" ? patch(prev) : { ...prev, ...patch };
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

  // Dismiss filter popover on outside click / Escape
  useEffect(() => {
    if (!filterPopoverOpen) return;
    const onDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node;
      if (
        filterPopoverRef.current &&
        !filterPopoverRef.current.contains(target)
      ) {
        setFilterPopoverOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setFilterPopoverOpen(false);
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
  }, [filterPopoverOpen]);

  const chatById = useMemo(() => new Map(chats.map((c) => [c.id, c])), [chats]);
  const openChats = useMemo(
    () =>
      prefs.openTabIds
        .map((id) => chatById.get(id))
        .filter((c): c is AiChatRecord => Boolean(c)),
    [prefs.openTabIds, chatById],
  );
  const activeChat = useMemo(
    () => (prefs.activeTabId ? chatById.get(prefs.activeTabId) ?? null : null),
    [prefs.activeTabId, chatById],
  );

  const openChatTab = useCallback(
    (chatId: string) => {
      updatePrefs((prev) => {
        const nextTabs = prev.openTabIds.includes(chatId)
          ? prev.openTabIds
          : [...prev.openTabIds, chatId].slice(-12);
        return { ...prev, openTabIds: nextTabs, activeTabId: chatId };
      });
    },
    [updatePrefs],
  );

  useEffect(() => {
    if (!aiVaultJumpRequest) return;
    if (chatById.has(aiVaultJumpRequest.chatId)) {
      openChatTab(aiVaultJumpRequest.chatId);
    }
  }, [aiVaultJumpRequest, chatById, openChatTab]);

  // Global Cmd/Ctrl+V clipboard paste on AI Vault Home -> open importer pre-populated
  useEffect(() => {
    if (activeChat || importModalState.open || folderModal || confirmDelete) {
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
  }, [activeChat, importModalState.open, folderModal, confirmDelete]);

  // Zero-friction blank draft thread creation
  const handleCreateBlankChatInFolder = useCallback(
    async (explicitFolderId?: string | null) => {
      const today = new Date().toISOString().slice(0, 10);
      const targetFolderId =
        explicitFolderId !== undefined
          ? explicitFolderId
          : scope.kind === "folder"
            ? scope.folderId
            : null;
      const created = addAiChat({
        title: "Untitled AI Chat",
        platform: "chatgpt",
        model: "",
        topic: scope.kind === "topic" ? scope.topic : "",
        folderId: targetFolderId,
        tags: scope.kind === "tag" ? [scope.tag] : [],
        favorite: scope.kind === "favorites",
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
      openChatTab(created.id);
    },
    [addAiChat, scope, openChatTab],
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

  const scopeTitle = useMemo(() => {
    switch (scope.kind) {
      case "all":
        return "All AI Chats";
      case "favorites":
        return "Favorites";
      case "unfiled":
        return "Unfiled";
      case "folder":
        return (
          folders.find((f) => f.id === scope.folderId)?.name || "Folder"
        );
      case "model":
        return scope.modelName;
      case "topic":
        return `# ${scope.topic}`;
      case "tag":
        return `#${scope.tag}`;
    }
  }, [scope, folders]);

  const filteredChats = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const folderIdsInScope =
      scope.kind === "folder"
        ? getAiFolderDescendantIds(folders, scope.folderId)
        : null;

    const list = chats.filter((chat) => {
      if (scope.kind === "favorites" && !chat.favorite) return false;
      if (scope.kind === "unfiled" && chat.folderId) return false;
      if (
        scope.kind === "folder" &&
        folderIdsInScope &&
        (!chat.folderId || !folderIdsInScope.has(chat.folderId))
      ) {
        return false;
      }
      if (scope.kind === "model") {
        const chatModel =
          (chat.model || "").trim() || AI_PLATFORM_META[chat.platform].label;
        if (chat.platform !== scope.platform || chatModel !== scope.modelName) {
          return false;
        }
      }
      if (scope.kind === "topic" && (chat.topic || "").trim() !== scope.topic) {
        return false;
      }
      if (scope.kind === "tag" && !(chat.tags || []).includes(scope.tag)) {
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
    sorted.sort((a, b) => {
      if (prefs.sortKey === "title") {
        return (a.title || "").localeCompare(b.title || "");
      }
      if (prefs.sortKey === "turns") {
        return (b.turnCount || 0) - (a.turnCount || 0);
      }
      if (prefs.sortKey === "chatDate") {
        return (b.chatDate || b.createdAt).localeCompare(a.chatDate || a.createdAt);
      }
      return (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt);
    });
    return sorted;
  }, [
    chats,
    folders,
    scope,
    platformFilter,
    onlyWithCode,
    onlyAnnotated,
    searchQuery,
    searchScope,
    bodiesById,
    prefs.sortKey,
  ]);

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
      openChatTab(reimportChat.id);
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
      openChatTab(lastCreatedId);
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
      openChatTab,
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
      requestDeleteChat: (chat) => {
        setConfirmDelete({ kind: "chat", chat });
      },
      selectScope: (nextScope) => {
        setScope(nextScope);
        updatePrefs({ activeTabId: null });
        setMobileDrawerOpen(false);
      },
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
    handleSendChatToNoteFromHome,
    handleExportChatMarkdownFromHome,
    handleCopyChatMarkdownFromHome,
    updatePrefs,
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

  const folderById = useMemo(
    () => new Map(folders.map((f) => [f.id, f])),
    [folders],
  );

  const iconChoices = useMemo(
    () => SHARED_ICON_CATALOG.slice(0, 14).map((i) => i.key),
    [],
  );

  const activeFilterCount =
    (platformFilter !== "all" ? 1 : 0) +
    (onlyWithCode ? 1 : 0) +
    (onlyAnnotated ? 1 : 0);

  return (
    <div
      className="flex-1 min-h-0 h-full lg:h-dvh flex overflow-hidden"
      style={{ backgroundColor: "var(--bg-canvas)" }}
    >
      <AiVaultSidebar
        chats={chats}
        folders={folders}
        scope={scope}
        width={prefs.sidebarWidth}
        isCollapsedDesktop={prefs.sidebarCollapsedDesktop}
        isMobileDrawerOpen={mobileDrawerOpen}
        onWidthChange={(w) => updatePrefs({ sidebarWidth: w })}
        onCollapseDesktop={() => updatePrefs({ sidebarCollapsedDesktop: true })}
        onCloseMobileDrawer={() => setMobileDrawerOpen(false)}
        onSelectScope={(s) => {
          setScope(s);
          updatePrefs({ activeTabId: null });
        }}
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
        onMoveChatToFolder={(chatId, folderId) => {
          updateAiChat(chatId, { folderId });
          pushToast("Moved conversation", "success");
        }}
        onOpenContextMenu={onOpenContextMenu}
        onNewChat={() => void handleCreateBlankChat()}
        onOpenImport={() => openImportModal({ mode: "paste" })}
      />

      <div className="flex-1 min-w-0 h-full flex flex-col overflow-hidden">
        <AiVaultTabStrip
          openChats={openChats}
          activeTabId={activeChat ? activeChat.id : null}
          isWorkspaceActive={isWorkspaceTab}
          homeTabLabel={scopeTitle}
          onSelectWorkspace={() => setIsWorkspaceTab(true)}
          onSelectHome={() => {
            setIsWorkspaceTab(false);
            updatePrefs({ activeTabId: null });
          }}
          onSelectTab={(chatId) => {
            setIsWorkspaceTab(false);
            openChatTab(chatId);
          }}
          onCloseTab={(chatId) => {
            updatePrefs((prev) => {
              const remaining = prev.openTabIds.filter((id) => id !== chatId);
              const nextActive =
                prev.activeTabId === chatId
                  ? remaining[remaining.length - 1] ?? null
                  : prev.activeTabId;
              return { ...prev, openTabIds: remaining, activeTabId: nextActive };
            });
          }}
          onCloseOtherTabs={(keepId) =>
            updatePrefs({ openTabIds: [keepId], activeTabId: keepId })
          }
          onCloseAllTabs={() =>
            updatePrefs({ openTabIds: [], activeTabId: null })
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
        />

        {isWorkspaceTab ? (
          <AiVaultSidebar
            mode="workspaceTab"
            chats={chats}
            folders={folders}
            scope={scope}
            width={prefs.sidebarWidth}
            isCollapsedDesktop={prefs.sidebarCollapsedDesktop}
            isMobileDrawerOpen={false}
            onWidthChange={(w) => updatePrefs({ sidebarWidth: w })}
            onCollapseDesktop={() => updatePrefs({ sidebarCollapsedDesktop: true })}
            onCloseMobileDrawer={() => setIsWorkspaceTab(false)}
            onSelectScope={(s) => {
              setScope(s);
              setIsWorkspaceTab(false);
              updatePrefs({ activeTabId: null });
            }}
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
            onMoveChatToFolder={(chatId, folderId) => {
              updateAiChat(chatId, { folderId });
              pushToast("Moved conversation", "success");
            }}
            onOpenContextMenu={onOpenContextMenu}
            onNewChat={() => {
              setIsWorkspaceTab(false);
              void handleCreateBlankChat();
            }}
            onOpenImport={() => {
              setIsWorkspaceTab(false);
              openImportModal({ mode: "paste" });
            }}
          />
        ) : activeChat ? (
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
            readerWidth={prefs.readerWidth}
            readerFont={prefs.readerFont}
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
            onReaderWidthChange={(readerWidth) => updatePrefs({ readerWidth })}
            onReaderFontChange={(readerFont) => updatePrefs({ readerFont })}
            onUpdateChatMeta={updateAiChat}
            onToggleNoteLink={(noteId) =>
              toggleAiChatNoteLink(activeChat.id, noteId)
            }
            onToggleBookLink={(bookId) =>
              toggleAiChatBookLink(activeChat.id, bookId)
            }
            onSendToNote={handleSendToNote}
            onDeleteChat={(c) => setConfirmDelete({ kind: "chat", chat: c })}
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
        ) : (
          <div
            className="relative flex-1 min-h-0 flex flex-col overflow-hidden"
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
                  backgroundColor: "color-mix(in srgb, var(--bg-canvas) 88%, transparent)",
                  borderColor: "var(--accent)",
                }}
              >
                <Upload className="w-8 h-8" style={{ color: "var(--accent)" }} />
                <p className="text-sm font-semibold">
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
                  <button
                    type="button"
                    onClick={() => setMobileDrawerOpen(true)}
                    aria-label="Open AI Vault folders"
                    className="lg:hidden h-8 w-8 flex items-center justify-center rounded-lg border hover:bg-[var(--bg-surface-hover)] shrink-0"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-secondary)",
                    }}
                  >
                    <FolderOpen className="w-4 h-4" />
                  </button>

                  {prefs.sidebarCollapsedDesktop && (
                    <button
                      type="button"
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

                  <div className="flex items-baseline gap-2.5 min-w-0">
                    <h1 className="font-display text-lg sm:text-[20px] font-semibold tracking-tight truncate">
                      {scopeTitle}
                    </h1>
                    <span
                      className="text-xs font-mono tabular-nums shrink-0"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {filteredChats.length}
                    </span>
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

              {/* Streamlined Search Bar + Filter/Sort Popover + Display Switcher */}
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
                    placeholder="Search titles, prompts, replies, code, tags..."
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

                {/* Filter & Sort Popover */}
                <div className="relative" ref={filterPopoverRef}>
                  <button
                    type="button"
                    onClick={() => setFilterPopoverOpen((v) => !v)}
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
                    <span>Filter &amp; Sort</span>
                    {activeFilterCount > 0 && (
                      <span className="text-[10.5px] font-mono tabular-nums">
                        ({activeFilterCount})
                      </span>
                    )}
                  </button>

                  {filterPopoverOpen && (
                    <div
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
                          Sort By
                        </label>
                        <select
                          value={prefs.sortKey}
                          onChange={(e) =>
                            updatePrefs({ sortKey: e.target.value as AiVaultSortKey })
                          }
                          className="w-full h-8 px-2 rounded-lg border text-xs outline-none cursor-pointer"
                          style={{
                            backgroundColor: "var(--bg-canvas)",
                            borderColor: "var(--border-subtle)",
                          }}
                        >
                          <option value="updated">Recently Updated</option>
                          <option value="chatDate">Chat Date</option>
                          <option value="turns">Most Turns</option>
                          <option value="title">Title (A–Z)</option>
                        </select>
                      </div>

                      {activeFilterCount > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setPlatformFilter("all");
                            setOnlyWithCode(false);
                            setOnlyAnnotated(false);
                          }}
                          className="w-full h-7 rounded-lg text-[11px] font-medium hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                          style={{ color: "var(--text-muted)" }}
                        >
                          Reset filters
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* Display Mode Toggle: Cards | List | Split Preview */}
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
                    aria-label="List view"
                    title="List"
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
                    <span className="hidden md:inline">List</span>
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
                  <button
                    type="button"
                    onClick={() => {
                      setPlatformFilter("all");
                      setOnlyWithCode(false);
                      setOnlyAnnotated(false);
                    }}
                    className="text-[11px] hover:underline cursor-pointer"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Clear all
                  </button>
                </div>
              )}
            </div>

            {/* Body: Split Preview vs Scrollable Cards/List */}
            {filteredChats.length === 0 ? (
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
                        onClick={() => setPreviewChatId(chat.id)}
                        onDoubleClick={() => openChatTab(chat.id)}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          onOpenContextMenu({ kind: "ai_chat", chat }, e);
                        }}
                        className="group px-4 py-3 cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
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
                          <h3
                            className="text-xs font-semibold leading-snug line-clamp-1"
                            style={{
                              color: isSelected
                                ? "var(--accent)"
                                : "var(--text-primary)",
                            }}
                          >
                            {chat.title || "Untitled AI Chat"}
                          </h3>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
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
                                openChatTab(chat.id);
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
                      className="shrink-0 px-6 py-3.5 border-b flex items-center justify-between gap-4"
                      style={{ borderColor: "var(--border-subtle)" }}
                    >
                      <div className="min-w-0 space-y-0.5">
                        <h2 className="font-display text-base font-semibold truncate">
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
                          onClick={() => openChatTab(effectivePreviewChat.id)}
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
                            onClick={() => openChatTab(effectivePreviewChat.id)}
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
              <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 lg:px-8 py-4 space-y-4">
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

                {prefs.displayMode === "grid" ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3.5 pb-12">
                    {filteredChats.map((chat) => {
                      const pInfo =
                        AI_PLATFORM_META[chat.platform] || AI_PLATFORM_META.other;
                      const folderName = chat.folderId
                        ? folderById.get(chat.folderId)?.name
                        : null;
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
                          draggable
                          onDragStart={(e) => {
                            e.dataTransfer.setData(
                              "application/x-kanso-ai-chat-id",
                              chat.id,
                            );
                            e.dataTransfer.effectAllowed = "move";
                          }}
                          onClick={() => openChatTab(chat.id)}
                          onContextMenu={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            onOpenContextMenu({ kind: "ai_chat", chat }, e);
                          }}
                          className="relative group rounded-xl border p-4 flex flex-col justify-between gap-3 transition-colors hover:border-[var(--accent)] cursor-pointer"
                          style={{
                            backgroundColor: "var(--bg-surface)",
                            borderColor: "var(--border-subtle)",
                          }}
                        >
                          <div className="space-y-2">
                            {/* Unboxed Metadata Row */}
                            <div className="flex items-center justify-between gap-2 text-[11px]">
                              <span
                                className="inline-flex items-center gap-1.5 font-medium truncate"
                                style={{ color: "var(--text-secondary)" }}
                              >
                                <span
                                  className="w-2 h-2 rounded-full shrink-0"
                                  style={{ backgroundColor: pInfo.dotColor }}
                                />
                                <span className="truncate">
                                  {chat.model || pInfo.label}
                                </span>
                                <span style={{ color: "var(--text-muted)" }}>·</span>
                                <span
                                  className="font-mono tabular-nums shrink-0"
                                  style={{ color: "var(--text-muted)" }}
                                >
                                  {chat.turnCount} turns
                                </span>
                              </span>

                              <div className="flex items-center gap-0.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    updateAiChat(chat.id, {
                                      favorite: !chat.favorite,
                                    });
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
                                    onOpenContextMenu({ kind: "ai_chat", chat }, e);
                                  }}
                                  aria-label="Conversation actions"
                                  className="h-6 w-6 flex items-center justify-center rounded-md opacity-60 group-hover:opacity-100 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                                  style={{ color: "var(--text-muted)" }}
                                >
                                  <MoreHorizontal className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>

                            <h3 className="font-display text-[15px] font-semibold leading-snug line-clamp-2 group-hover:text-[var(--accent)] transition-colors">
                              {chat.title || "Untitled AI Chat"}
                            </h3>

                            {snippet ? (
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
                            )}
                          </div>

                          <div
                            className="pt-2 border-t flex items-center justify-between gap-2 text-[11px]"
                            style={{
                              borderColor: "var(--border-subtle)",
                              color: "var(--text-muted)",
                            }}
                          >
                            <span className="truncate font-mono">
                              {[
                                chat.topic,
                                folderName,
                                ...chat.tags.slice(0, 3).map((t) => `#${t}`),
                              ]
                                .filter(Boolean)
                                .join(" · ") || pInfo.label}
                            </span>

                            <span className="font-mono tabular-nums shrink-0">
                              {formatAiChatDate(chat.chatDate || chat.createdAt)}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div
                    className="rounded-xl border overflow-x-auto mb-12"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    <table className="w-full border-collapse text-xs">
                      <thead>
                        <tr
                          className="border-b text-left text-[11px]"
                          style={{
                            backgroundColor: "var(--bg-surface-subtle)",
                            borderColor: "var(--border-subtle)",
                            color: "var(--text-muted)",
                          }}
                        >
                          <th className="py-2.5 px-3 font-semibold">Title</th>
                          <th className="py-2.5 px-3 font-semibold">Model</th>
                          <th className="py-2.5 px-3 font-semibold hidden md:table-cell">
                            Topic &amp; Tags
                          </th>
                          <th className="py-2.5 px-3 font-semibold text-right">
                            Turns
                          </th>
                          <th className="py-2.5 px-3 font-semibold hidden sm:table-cell text-right">
                            Date
                          </th>
                          <th className="py-2.5 px-2 w-24" />
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border-subtle)]">
                        {filteredChats.map((chat) => {
                          const pInfo =
                            AI_PLATFORM_META[chat.platform] ||
                            AI_PLATFORM_META.other;
                          const snippet = searchQuery.trim()
                            ? extractSearchSnippet(
                                bodiesById.get(chat.id),
                                searchQuery,
                                searchScope,
                              )
                            : null;
                          return (
                            <tr
                              key={chat.id}
                              onClick={() => openChatTab(chat.id)}
                              onContextMenu={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                onOpenContextMenu({ kind: "ai_chat", chat }, e);
                              }}
                              className="group hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                            >
                              <td className="py-2.5 px-3 max-w-[340px]">
                                <div className="flex items-center gap-2 min-w-0 font-medium">
                                  <span className="truncate">
                                    {chat.title || "Untitled AI Chat"}
                                  </span>
                                  {chat.sourceUrl && (
                                    <ExternalLink
                                      className="w-3 h-3 shrink-0 opacity-45"
                                      aria-hidden="true"
                                    />
                                  )}
                                </div>
                                {snippet && (
                                  <div
                                    className="text-[11px] truncate mt-0.5"
                                    style={{ color: "var(--text-muted)" }}
                                  >
                                    <HighlightedSnippet
                                      text={snippet}
                                      query={searchQuery}
                                    />
                                  </div>
                                )}
                              </td>
                              <td className="py-2.5 px-3 whitespace-nowrap">
                                <span className="inline-flex items-center gap-1.5">
                                  <span
                                    className="w-2 h-2 rounded-full shrink-0"
                                    style={{ backgroundColor: pInfo.dotColor }}
                                  />
                                  <span>{chat.model || pInfo.label}</span>
                                </span>
                              </td>
                              <td
                                className="py-2.5 px-3 hidden md:table-cell max-w-[240px] truncate font-mono text-[11px]"
                                style={{ color: "var(--text-muted)" }}
                              >
                                {[
                                  chat.topic,
                                  ...chat.tags.slice(0, 3).map((t) => `#${t}`),
                                ]
                                  .filter(Boolean)
                                  .join(" · ") || "—"}
                              </td>
                              <td
                                className="py-2.5 px-3 text-right font-mono tabular-nums"
                                style={{ color: "var(--text-secondary)" }}
                              >
                                {chat.turnCount}
                              </td>
                              <td
                                className="py-2.5 px-3 hidden sm:table-cell text-right font-mono tabular-nums"
                                style={{ color: "var(--text-muted)" }}
                              >
                                {formatAiChatDate(chat.chatDate || chat.createdAt)}
                              </td>
                              <td className="py-2.5 px-2">
                                <div className="flex items-center justify-end gap-0.5">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      void handleSendChatToNoteFromHome(chat);
                                    }}
                                    title="Send to Note"
                                    aria-label="Send to Note"
                                    className="h-6 w-6 flex items-center justify-center rounded opacity-0 group-hover:opacity-100 hover:bg-[var(--bg-surface)] cursor-pointer"
                                    style={{ color: "var(--text-secondary)" }}
                                  >
                                    <FileText className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      updateAiChat(chat.id, {
                                        favorite: !chat.favorite,
                                      });
                                    }}
                                    aria-label="Toggle favorite"
                                    className="h-6 w-6 flex items-center justify-center rounded hover:bg-[var(--bg-surface)] cursor-pointer"
                                  >
                                    <Star
                                      className={`w-3.5 h-3.5 ${
                                        chat.favorite
                                          ? "fill-amber-400 text-amber-400"
                                          : "opacity-45"
                                      }`}
                                    />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onOpenContextMenu({ kind: "ai_chat", chat }, e);
                                    }}
                                    aria-label="Conversation actions"
                                    className="h-6 w-6 flex items-center justify-center rounded opacity-65 group-hover:opacity-100 hover:bg-[var(--bg-surface)] cursor-pointer"
                                    style={{ color: "var(--text-muted)" }}
                                  >
                                    <MoreHorizontal className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {importModalState.open && (
        <AiVaultImportModal
          open={importModalState.open}
          folders={folders}
          defaultFolderId={scope.kind === "folder" ? scope.folderId : null}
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
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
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
            className="relative z-10 w-full max-w-sm rounded-2xl border p-5 space-y-4"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-strong)",
              boxShadow: "var(--shadow-popover)",
            }}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold">
                {folderModal.mode === "create"
                  ? "New AI Vault Folder"
                  : "Edit Folder"}
              </h2>
              <button
                type="button"
                onClick={() => setFolderModal(null)}
                className="h-7 w-7 flex items-center justify-center rounded-md hover:bg-[var(--bg-surface-hover)] cursor-pointer"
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
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div
            className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
            onClick={() => setConfirmDelete(null)}
          />
          <div
            className="relative z-10 w-full max-w-sm rounded-2xl border p-5 space-y-4"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-strong)",
              boxShadow: "var(--shadow-popover)",
            }}
          >
            <h2 className="text-sm font-semibold">
              {confirmDelete.kind === "chat"
                ? "Delete AI Conversation?"
                : "Delete Folder?"}
            </h2>
            <p
              className="text-xs leading-relaxed"
              style={{ color: "var(--text-secondary)" }}
            >
              {confirmDelete.kind === "chat"
                ? `"${confirmDelete.chat.title || "Untitled AI Chat"}" and its transcript will be permanently removed.`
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
                    deleteAiChat(confirmDelete.chat.id);
                    updatePrefs((prev) => {
                      const remaining = prev.openTabIds.filter(
                        (id) => id !== confirmDelete.chat.id,
                      );
                      const nextActive =
                        prev.activeTabId === confirmDelete.chat.id
                          ? remaining[remaining.length - 1] ?? null
                          : prev.activeTabId;
                      return {
                        ...prev,
                        openTabIds: remaining,
                        activeTabId: nextActive,
                      };
                    });
                  } else {
                    deleteAiChatFolder(confirmDelete.folder.id);
                    if (
                      scope.kind === "folder" &&
                      scope.folderId === confirmDelete.folder.id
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
    </div>
  );
};
