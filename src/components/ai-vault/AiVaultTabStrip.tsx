import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Columns2,
  FolderTree,
  Hash,
  Inbox,
  Layers,
  Pin,
  Plus,
  Star,
  Tag,
  X,
} from "lucide-react";
import type {
  AiChatFolder,
  AiChatRecord,
  AiPlatform,
  AiVaultScope,
} from "../../types/aiVault";
import { BACK_PRIORITY, useBackHandler } from "../../utils/androidBackNav";
import { NotePageIcon } from "../IconLibrary";
import { BottomSheet } from "../ui/BottomSheet";
import { AI_PLATFORM_META } from "./aiVaultUiUtils";

export const AI_FOLDER_TAB_PREFIX = "fld:";
export const AI_SMART_TAB_PREFIX = "sv:";
export const AI_MODEL_TAB_PREFIX = "mod:";
export const AI_TOPIC_TAB_PREFIX = "top:";
export const AI_TAG_TAB_PREFIX = "tag:";

export function makeAiVaultScopeTabKey(scope: AiVaultScope): string {
  switch (scope.kind) {
    case "all":
    case "favorites":
    case "unfiled":
      return `${AI_SMART_TAB_PREFIX}${scope.kind}`;
    case "folder":
      return `${AI_FOLDER_TAB_PREFIX}${scope.folderId}`;
    case "model":
      return `${AI_MODEL_TAB_PREFIX}${scope.platform}::${scope.modelName}`;
    case "topic":
      return `${AI_TOPIC_TAB_PREFIX}${scope.topic}`;
    case "tag":
      return `${AI_TAG_TAB_PREFIX}${scope.tag}`;
  }
}

export function parseAiVaultScopeTabKey(
  tabKey: string | null,
): AiVaultScope | null {
  if (!tabKey) return null;
  if (tabKey.startsWith(AI_SMART_TAB_PREFIX)) {
    const kind = tabKey.slice(AI_SMART_TAB_PREFIX.length);
    if (kind === "all" || kind === "favorites" || kind === "unfiled") {
      return { kind };
    }
    return null;
  }
  if (tabKey.startsWith(AI_FOLDER_TAB_PREFIX)) {
    const folderId = tabKey.slice(AI_FOLDER_TAB_PREFIX.length);
    return folderId ? { kind: "folder", folderId } : null;
  }
  if (tabKey.startsWith(AI_MODEL_TAB_PREFIX)) {
    const raw = tabKey.slice(AI_MODEL_TAB_PREFIX.length);
    const sep = raw.indexOf("::");
    if (sep === -1) return null;
    const platform = raw.slice(0, sep) as AiPlatform;
    const modelName = raw.slice(sep + 2);
    if (!platform || !modelName) return null;
    return { kind: "model", platform, modelName };
  }
  if (tabKey.startsWith(AI_TOPIC_TAB_PREFIX)) {
    const topic = tabKey.slice(AI_TOPIC_TAB_PREFIX.length);
    return topic ? { kind: "topic", topic } : null;
  }
  if (tabKey.startsWith(AI_TAG_TAB_PREFIX)) {
    const tag = tabKey.slice(AI_TAG_TAB_PREFIX.length);
    return tag ? { kind: "tag", tag } : null;
  }
  return null;
}

export function isAiVaultScopeTabKey(tabKey: string | null): boolean {
  return parseAiVaultScopeTabKey(tabKey) !== null;
}

interface PinnedScopeEntry {
  tabKey: string;
  scope: AiVaultScope;
  label: string;
  folder?: AiChatFolder;
  platform?: AiPlatform;
}

interface AiVaultTabStripProps {
  pinnedScopeKeys: string[];
  openChats: AiChatRecord[];
  foldersById: Map<string, AiChatFolder>;
  activeTabKey: string | null; // null = canvas scope; scope key = pinned/preview scope; chatId = chat tab
  previewTabKey?: string | null;
  previewChat?: AiChatRecord | null;
  previewAnchorKey?: string | null;
  splitChatId?: string | null;
  isWorkspaceActive?: boolean;
  onSelectWorkspace?: () => void;
  onSelectTab: (tabKey: string) => void;
  onPromotePreviewTab?: (tabKey: string) => void;
  onCloseTab: (tabKey: string) => void;
  onCloseOtherTabs: (keepChatId: string) => void;
  onCloseAllTabs: () => void;
  onReorderTabs: (
    draggedId: string,
    targetId: string,
    position: "before" | "after",
  ) => void;
  onNewChat: () => void;
  onToggleSplitChat?: (chatId: string) => void;
  onDropChatsToFolder?: (chatIds: string[], folderId: string | null) => void;
}

type OrderedAiTabItem =
  | {
      kind: "scope";
      tabKey: string;
      scope: PinnedScopeEntry;
      isPreview: boolean;
    }
  | {
      kind: "chat";
      tabKey: string;
      chat: AiChatRecord;
      isPreview: boolean;
    };

function buildScopeEntry(
  tabKey: string,
  foldersById: Map<string, AiChatFolder>,
): PinnedScopeEntry | null {
  const parsed = parseAiVaultScopeTabKey(tabKey);
  if (!parsed) return null;
  if (parsed.kind === "folder") {
    const folder = foldersById.get(parsed.folderId);
    if (!folder) return null;
    return { tabKey, scope: parsed, label: folder.name, folder };
  }
  if (parsed.kind === "all") return { tabKey, scope: parsed, label: "All Chats" };
  if (parsed.kind === "favorites") return { tabKey, scope: parsed, label: "Favorites" };
  if (parsed.kind === "unfiled") return { tabKey, scope: parsed, label: "Unfiled" };
  if (parsed.kind === "model") {
    return {
      tabKey,
      scope: parsed,
      label: parsed.modelName,
      platform: parsed.platform,
    };
  }
  if (parsed.kind === "topic") {
    return { tabKey, scope: parsed, label: `# ${parsed.topic}` };
  }
  return { tabKey, scope: parsed, label: `#${parsed.tag}` };
}

const TAB_DRAG_MIME = "application/x-kanso-ai-tab-id";
const CHAT_DRAG_MIME = "application/x-kanso-ai-chat-id";
const CHAT_MULTI_DRAG_MIME = "application/x-kanso-ai-chat-ids";

function hasDraggedChats(dt: DataTransfer): boolean {
  return (
    dt.types.includes(CHAT_DRAG_MIME) ||
    dt.types.includes(CHAT_MULTI_DRAG_MIME)
  );
}

function extractDroppedChatIds(dt: DataTransfer): string[] {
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
  return single ? [single] : [];
}

export const AiVaultTabStrip: React.FC<AiVaultTabStripProps> = ({
  pinnedScopeKeys,
  openChats,
  foldersById,
  activeTabKey,
  previewTabKey = null,
  previewChat = null,
  previewAnchorKey = null,
  splitChatId = null,
  isWorkspaceActive = false,
  onSelectWorkspace,
  onSelectTab,
  onPromotePreviewTab,
  onCloseTab,
  onCloseOtherTabs,
  onCloseAllTabs,
  onReorderTabs,
  onNewChat,
  onToggleSplitChat,
  onDropChatsToFolder,
}) => {
  const pinnedScopes = useMemo<PinnedScopeEntry[]>(() => {
    const entries: PinnedScopeEntry[] = [];
    for (const tabKey of pinnedScopeKeys) {
      const entry = buildScopeEntry(tabKey, foldersById);
      if (entry) entries.push(entry);
    }
    return entries;
  }, [pinnedScopeKeys, foldersById]);

  const orderedTabs = useMemo<OrderedAiTabItem[]>(() => {
    const scopeTabs: OrderedAiTabItem[] = pinnedScopes.map((scopeEntry) => ({
      kind: "scope",
      tabKey: scopeEntry.tabKey,
      scope: scopeEntry,
      isPreview: false,
    }));
    const chatTabs: OrderedAiTabItem[] = openChats.map((chat) => ({
      kind: "chat",
      tabKey: chat.id,
      chat,
      isPreview: false,
    }));
    const permanentItems: OrderedAiTabItem[] = [...scopeTabs, ...chatTabs];

    let previewItem: OrderedAiTabItem | null = null;
    if (previewTabKey) {
      const alreadyPermanent = permanentItems.some(
        (it) => it.tabKey === previewTabKey,
      );
      if (!alreadyPermanent) {
        const scopeEntry = buildScopeEntry(previewTabKey, foldersById);
        if (scopeEntry) {
          previewItem = {
            kind: "scope",
            tabKey: previewTabKey,
            scope: scopeEntry,
            isPreview: true,
          };
        } else if (previewChat && previewChat.id === previewTabKey) {
          previewItem = {
            kind: "chat",
            tabKey: previewChat.id,
            chat: previewChat,
            isPreview: true,
          };
        }
      }
    }

    if (!previewItem) return permanentItems;

    const anchorIdx = previewAnchorKey
      ? permanentItems.findIndex((it) => it.tabKey === previewAnchorKey)
      : -1;
    const insertIdx = anchorIdx >= 0 ? anchorIdx + 1 : scopeTabs.length;
    return [
      ...permanentItems.slice(0, insertIdx),
      previewItem,
      ...permanentItems.slice(insertIdx),
    ];
  }, [
    pinnedScopes,
    openChats,
    previewTabKey,
    previewChat,
    previewAnchorKey,
    foldersById,
  ]);

  const hasAnyTabs = orderedTabs.length > 0;
  const totalTabCount = orderedTabs.length;

  const activeDragIdRef = useRef<string | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<{
    tabId: string;
    position: "before" | "after";
  } | null>(null);
  const [chatDropTabKey, setChatDropTabKey] = useState<string | null>(null);
  const [contextMenu, setContextMenu] = useState<
    | { kind: "chat"; chatId: string; x: number; y: number }
    | { kind: "scope"; tabKey: string; label: string; x: number; y: number }
    | null
  >(null);
  const [tabsMenuOpen, setTabsMenuOpen] = useState(false);

  useBackHandler(tabsMenuOpen, BACK_PRIORITY.POPOVER, () => {
    setTabsMenuOpen(false);
  });

  const menuRef = useRef<HTMLDivElement | null>(null);
  const tabsMenuRef = useRef<HTMLDivElement | null>(null);
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const tabRefs = useRef<Map<string, HTMLDivElement>>(new Map());

  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const updateScrollState = useCallback(() => {
    const el = scrollerRef.current;
    if (!el) {
      setCanScrollLeft(false);
      setCanScrollRight(false);
      return;
    }
    const maxScroll = el.scrollWidth - el.clientWidth;
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(maxScroll - el.scrollLeft > 4);
  }, []);

  useEffect(() => {
    updateScrollState();
    const el = scrollerRef.current;
    if (!el) return;
    let rafId = 0;
    const scheduleUpdate = () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        updateScrollState();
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
  }, [updateScrollState, totalTabCount]);

  const scrollTabsBy = (delta: number) => {
    scrollerRef.current?.scrollBy({ left: delta, behavior: "smooth" });
  };

  const clearDrag = useCallback(() => {
    activeDragIdRef.current = null;
    setDraggingId(null);
    setDropTarget(null);
    setChatDropTabKey(null);
  }, []);

  useEffect(() => {
    if (!activeTabKey) return;
    tabRefs.current
      .get(activeTabKey)
      ?.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "nearest" });
  }, [activeTabKey]);

  useEffect(() => {
    if (!contextMenu && !tabsMenuOpen) return;
    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node;
      if (menuRef.current?.contains(target)) return;
      if (tabsMenuRef.current?.contains(target)) return;
      setContextMenu(null);
      setTabsMenuOpen(false);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setContextMenu(null);
        setTabsMenuOpen(false);
      }
    };
    const handleWindowBlur = () => {
      setContextMenu(null);
      setTabsMenuOpen(false);
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("touchstart", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("blur", handleWindowBlur);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchstart", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("blur", handleWindowBlur);
    };
  }, [contextMenu, tabsMenuOpen]);

  useEffect(() => {
    window.addEventListener("dragend", clearDrag);
    window.addEventListener("drop", clearDrag);
    return () => {
      window.removeEventListener("dragend", clearDrag);
      window.removeEventListener("drop", clearDrag);
    };
  }, [clearDrag]);

  const openContextMenuAt = (
    e: React.MouseEvent,
    payload:
      | { kind: "chat"; chatId: string }
      | { kind: "scope"; tabKey: string; label: string },
  ) => {
    e.preventDefault();
    e.stopPropagation();
    const menuWidth = 204;
    const menuHeight = 160;
    const x =
      typeof window !== "undefined"
        ? Math.min(e.clientX, window.innerWidth - menuWidth - 8)
        : e.clientX;
    const y =
      typeof window !== "undefined"
        ? Math.min(e.clientY, window.innerHeight - menuHeight - 8)
        : e.clientY;
    setContextMenu({
      ...payload,
      x: Math.max(8, x),
      y: Math.max(8, y),
    });
  };

  const renderScopeIcon = (entry: PinnedScopeEntry) => {
    if (entry.scope.kind === "folder") {
      return (
        <NotePageIcon
          icon={entry.folder?.icon}
          fallback="Folder"
          className="w-3 h-3 shrink-0"
          style={{ color: "var(--accent)" }}
        />
      );
    }
    if (entry.scope.kind === "favorites") {
      return <Star className="w-3 h-3 shrink-0 fill-amber-400 text-amber-400" />;
    }
    if (entry.scope.kind === "unfiled") {
      return (
        <Inbox className="w-3 h-3 shrink-0" style={{ color: "var(--text-muted)" }} />
      );
    }
    if (entry.scope.kind === "all") {
      return (
        <Layers className="w-3 h-3 shrink-0" style={{ color: "var(--accent)" }} />
      );
    }
    if (entry.scope.kind === "model" && entry.platform) {
      const dot = AI_PLATFORM_META[entry.platform]?.dotColor || "#8b5cf6";
      return (
        <span
          className="w-2 h-2 rounded-full shrink-0"
          style={{ backgroundColor: dot }}
        />
      );
    }
    if (entry.scope.kind === "topic") {
      return <Hash className="w-3 h-3 shrink-0" style={{ color: "var(--text-muted)" }} />;
    }
    return <Tag className="w-3 h-3 shrink-0" style={{ color: "var(--text-muted)" }} />;
  };

  return (
    <>
      <div
        role="tablist"
        aria-label="Open AI conversations"
        className={`border-b border-[var(--border-subtle)] bg-[var(--bg-sidebar)] select-none shrink-0 ${
          hasAnyTabs ? "block" : "lg:hidden"
        }`}
      >
        <div className="h-10 lg:h-9 px-2 flex items-end gap-1">
          {canScrollLeft && (
            <button
              type="button"
              onClick={() => scrollTabsBy(-180)}
              title="Scroll tabs left"
              aria-label="Scroll tabs left"
              className="h-8 w-6 lg:h-7 lg:w-6 mb-0.5 rounded-md inline-flex items-center justify-center shrink-0 transition-colors text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
          )}

          <div
            ref={scrollerRef}
            onScroll={updateScrollState}
            className="flex-1 min-w-0 h-full flex items-end gap-1 overflow-x-auto no-scrollbar"
          >
            {/* Mobile-Only First Tab: Workspace Tree View */}
            {onSelectWorkspace && (
              <button
                type="button"
                role="tab"
                aria-selected={isWorkspaceActive}
                title="Workspace"
                onClick={onSelectWorkspace}
                className={`lg:hidden h-9 px-3 rounded-t-md inline-flex items-center gap-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer border-t border-x ${
                  isWorkspaceActive
                    ? "bg-[var(--bg-canvas)] text-[var(--text-primary)] border-[var(--border-subtle)] -mb-px"
                    : "bg-transparent text-[var(--text-secondary)] border-transparent hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]/70"
                }`}
              >
                <FolderTree
                  className={`w-3.5 h-3.5 shrink-0 ${
                    isWorkspaceActive
                      ? "text-[var(--accent)]"
                      : "text-[var(--text-muted)]"
                  }`}
                />
                <span>Workspace</span>
              </button>
            )}

            {/* Ordered Scope & Conversation Tabs (including shared Preview Tab) */}
            {orderedTabs.map((item, idx) => {
              const showScopeChatDivider =
                idx > 0 &&
                orderedTabs[idx - 1].kind === "scope" &&
                item.kind === "chat";

              if (item.kind === "scope") {
                const entry = item.scope;
                const isPreview = item.isPreview;
                const isActive = !isWorkspaceActive && activeTabKey === entry.tabKey;
                const acceptsChatDrop =
                  Boolean(onDropChatsToFolder) &&
                  (entry.scope.kind === "folder" ||
                    entry.scope.kind === "unfiled");
                const isChatDropTarget =
                  acceptsChatDrop && chatDropTabKey === entry.tabKey;

                return (
                  <React.Fragment key={entry.tabKey}>
                    {showScopeChatDivider && (
                      <div className="h-4 w-px bg-[var(--border-subtle)] self-center mx-0.5 shrink-0" />
                    )}
                    <div
                      ref={(el) => {
                        if (el) tabRefs.current.set(entry.tabKey, el);
                        else tabRefs.current.delete(entry.tabKey);
                      }}
                      role="tab"
                      aria-selected={isActive}
                      onDragOver={
                        acceptsChatDrop
                          ? (e) => {
                              if (!hasDraggedChats(e.dataTransfer)) return;
                              e.preventDefault();
                              setChatDropTabKey(entry.tabKey);
                            }
                          : undefined
                      }
                      onDragLeave={
                        acceptsChatDrop
                          ? (e) => {
                              if (
                                !e.currentTarget.contains(
                                  e.relatedTarget as Node,
                                )
                              ) {
                                setChatDropTabKey((prev) =>
                                  prev === entry.tabKey ? null : prev,
                                );
                              }
                            }
                          : undefined
                      }
                      onDrop={
                        acceptsChatDrop
                          ? (e) => {
                              const droppedIds = extractDroppedChatIds(
                                e.dataTransfer,
                              );
                              setChatDropTabKey(null);
                              if (droppedIds.length === 0) return;
                              e.preventDefault();
                              const targetFolderId =
                                entry.scope.kind === "folder"
                                  ? entry.scope.folderId
                                  : null;
                              onDropChatsToFolder?.(droppedIds, targetFolderId);
                            }
                          : undefined
                      }
                      onContextMenu={(e) =>
                        openContextMenuAt(e, {
                          kind: "scope",
                          tabKey: entry.tabKey,
                          label: entry.label,
                        })
                      }
                      onMouseDown={(e) => {
                        if (e.button === 1) {
                          e.preventDefault();
                          onCloseTab(entry.tabKey);
                        }
                      }}
                      className={`relative group h-9 lg:h-8 max-w-[180px] min-w-[96px] pl-2.5 pr-1.5 rounded-t-md inline-flex items-center gap-1.5 text-xs transition-colors shrink-0 border-t border-x ${
                        isChatDropTarget
                          ? "bg-[var(--accent-soft)] text-[var(--accent)] border-[var(--accent)]"
                          : isActive
                            ? `bg-[var(--bg-canvas)] text-[var(--text-primary)] ${
                                isPreview ? "font-normal" : "font-medium"
                              } border-[var(--border-subtle)] -mb-px`
                            : "bg-transparent text-[var(--text-secondary)] border-transparent hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]/70"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          if (isActive && isPreview) {
                            onPromotePreviewTab?.(entry.tabKey);
                            return;
                          }
                          onSelectTab(entry.tabKey);
                        }}
                        onDoubleClick={() => {
                          if (isPreview) onPromotePreviewTab?.(entry.tabKey);
                        }}
                        title={
                          isPreview
                            ? `Preview: ${entry.label} (Click again or double-click to keep open)`
                            : `Pinned scope: ${entry.label}`
                        }
                        className="flex-1 min-w-0 h-full flex items-center gap-1.5 text-left cursor-pointer"
                      >
                        {!isPreview && (
                          <Pin
                            className="w-2.5 h-2.5 shrink-0"
                            style={{ color: "var(--accent)" }}
                          />
                        )}
                        {renderScopeIcon(entry)}
                        <span
                          className={`truncate ${
                            isPreview ? "italic font-normal" : ""
                          }`}
                        >
                          {entry.label}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onCloseTab(entry.tabKey);
                        }}
                        aria-label={
                          isPreview
                            ? `Close ${entry.label}`
                            : `Unpin ${entry.label}`
                        }
                        className={`p-1 lg:p-0.5 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-subtle)] cursor-pointer shrink-0 transition-opacity ${
                          isActive
                            ? "opacity-85 hover:opacity-100"
                            : "opacity-70 lg:opacity-0 lg:group-hover:opacity-100 focus:opacity-100"
                        }`}
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  </React.Fragment>
                );
              }

              const chat = item.chat;
              const isPreview = item.isPreview;
              const isActive = !isWorkspaceActive && activeTabKey === chat.id;
              const isSplit = !isWorkspaceActive && !isPreview && splitChatId === chat.id;
              const isTarget = !isPreview && dropTarget?.tabId === chat.id;
              const label = chat.title.trim() || "Untitled Chat";
              const dot = AI_PLATFORM_META[chat.platform]?.dotColor || "#8b5cf6";

              return (
                <React.Fragment key={chat.id}>
                  {showScopeChatDivider && (
                    <div className="h-4 w-px bg-[var(--border-subtle)] self-center mx-0.5 shrink-0" />
                  )}
                  <div
                    ref={(el) => {
                      if (el) tabRefs.current.set(chat.id, el);
                      else tabRefs.current.delete(chat.id);
                    }}
                    role="tab"
                    aria-selected={isActive}
                    draggable={!isPreview}
                    onDragStart={(e) => {
                      if (isPreview) return;
                      e.dataTransfer.setData(TAB_DRAG_MIME, chat.id);
                      e.dataTransfer.effectAllowed = "move";
                      activeDragIdRef.current = chat.id;
                      setDraggingId(chat.id);
                    }}
                    onDragEnd={clearDrag}
                    onDragOver={(e) => {
                      if (isPreview) return;
                      if (!e.dataTransfer.types.includes(TAB_DRAG_MIME)) return;
                      if (activeDragIdRef.current === chat.id) return;
                      e.preventDefault();
                      const rect = e.currentTarget.getBoundingClientRect();
                      const position: "before" | "after" =
                        e.clientX < rect.left + rect.width / 2 ? "before" : "after";
                      setDropTarget({ tabId: chat.id, position });
                    }}
                    onDragLeave={(e) => {
                      if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                        setDropTarget((prev) =>
                          prev?.tabId === chat.id ? null : prev,
                        );
                      }
                    }}
                    onDrop={(e) => {
                      if (isPreview) return;
                      if (!e.dataTransfer.types.includes(TAB_DRAG_MIME)) return;
                      const dragged =
                        e.dataTransfer.getData(TAB_DRAG_MIME) ||
                        activeDragIdRef.current;
                      const rect = e.currentTarget.getBoundingClientRect();
                      const position: "before" | "after" =
                        e.clientX < rect.left + rect.width / 2 ? "before" : "after";
                      clearDrag();
                      if (!dragged || dragged === chat.id) return;
                      e.preventDefault();
                      onReorderTabs(dragged, chat.id, position);
                    }}
                    onContextMenu={(e) =>
                      openContextMenuAt(e, { kind: "chat", chatId: chat.id })
                    }
                    onMouseDown={(e) => {
                      if (e.button === 1) {
                        e.preventDefault();
                        onCloseTab(chat.id);
                      }
                    }}
                    className={`relative group h-9 lg:h-8 pl-2.5 pr-1 max-w-[220px] min-w-[110px] rounded-t-md inline-flex items-center gap-1.5 text-xs transition-colors whitespace-nowrap shrink-0 border-t border-x ${
                      isActive
                        ? `bg-[var(--bg-canvas)] text-[var(--text-primary)] border-[var(--border-subtle)] ${
                            isPreview ? "font-normal" : "font-medium"
                          } -mb-px`
                        : isSplit
                          ? "bg-[var(--bg-surface-subtle)] text-[var(--text-primary)] border-[var(--border-subtle)] font-medium -mb-px"
                          : "bg-transparent text-[var(--text-secondary)] border-transparent hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]/70"
                    }`}
                    style={{ opacity: draggingId === chat.id ? 0.5 : 1 }}
                  >
                    {isTarget && dropTarget.position === "before" && (
                      <span
                        className="absolute left-0 top-1 bottom-1 w-0.5 rounded-full"
                        style={{ backgroundColor: "var(--accent)" }}
                      />
                    )}
                    {isTarget && dropTarget.position === "after" && (
                      <span
                        className="absolute right-0 top-1 bottom-1 w-0.5 rounded-full"
                        style={{ backgroundColor: "var(--accent)" }}
                      />
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        if (isActive && isPreview) {
                          onPromotePreviewTab?.(chat.id);
                          return;
                        }
                        onSelectTab(chat.id);
                      }}
                      onDoubleClick={() => {
                        if (isPreview) onPromotePreviewTab?.(chat.id);
                      }}
                      className="flex-1 min-w-0 h-full inline-flex items-center gap-1.5 text-left cursor-pointer"
                      title={
                        isPreview
                          ? `Preview: ${label} (Click again or double-click to keep open)`
                          : isSplit
                            ? `${label} (Split Pane)`
                            : `${label}${chat.model ? ` · ${chat.model}` : ""}`
                      }
                    >
                      {isSplit ? (
                        <Columns2 className="w-3 h-3 shrink-0 text-[var(--accent)]" />
                      ) : (
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: dot }}
                        />
                      )}
                      <span
                        className={`truncate ${
                          isPreview ? "italic font-normal" : ""
                        }`}
                      >
                        {label}
                      </span>
                      {chat.favorite && (
                        <Star className="w-2.5 h-2.5 shrink-0 fill-amber-400 text-amber-400" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onCloseTab(chat.id);
                      }}
                      aria-label={`Close ${label}`}
                      className={`h-7 w-7 sm:h-auto sm:w-auto flex items-center justify-center sm:p-0.5 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-subtle)] cursor-pointer shrink-0 transition-opacity ${
                        isActive || isSplit
                          ? "opacity-85 hover:opacity-100"
                          : "opacity-70 lg:opacity-0 lg:group-hover:opacity-100 focus:opacity-100"
                      }`}
                    >
                      <X className="w-3.5 h-3.5 sm:w-3 sm:h-3" />
                    </button>
                  </div>
                </React.Fragment>
              );
            })}

            <button
              type="button"
              onClick={onNewChat}
              title="New blank AI thread"
              aria-label="New AI thread"
              className="h-9 w-9 sm:h-7 sm:w-7 mb-0.5 ml-0.5 rounded-md inline-flex items-center justify-center shrink-0 transition-colors text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] cursor-pointer"
            >
              <Plus className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
            </button>
          </div>

          {/* Right Scroll Overflow Arrow + Open Tabs Dropdown Menu */}
          <div className="flex items-center gap-0.5 mb-0.5 shrink-0">
            {canScrollRight && (
              <button
                type="button"
                onClick={() => scrollTabsBy(180)}
                title="Scroll tabs right"
                aria-label="Scroll tabs right"
                className="h-8 w-6 lg:h-7 lg:w-6 rounded-md inline-flex items-center justify-center shrink-0 transition-colors text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            )}

            {totalTabCount > 0 && (
              <div ref={tabsMenuRef} className="relative">
                <button
                  type="button"
                  onClick={() => setTabsMenuOpen((o) => !o)}
                  title="Open tabs menu"
                  aria-label="Open tabs menu"
                  aria-expanded={tabsMenuOpen}
                  className={`h-9 sm:h-7 px-2.5 sm:px-1.5 rounded-md inline-flex items-center gap-1 text-xs sm:text-[11px] font-mono tabular-nums transition-colors cursor-pointer ${
                    tabsMenuOpen
                      ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                      : "text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
                  }`}
                >
                  <span>{totalTabCount}</span>
                  <ChevronDown className="w-3.5 h-3.5 sm:w-3 sm:h-3" />
                </button>

                {tabsMenuOpen && (
                  <>
                    {/* Mobile Full-Height Vertical Tab Switcher Sheet */}
                    <div className="sm:hidden">
                      <BottomSheet
                        isOpen={tabsMenuOpen}
                        onClose={() => setTabsMenuOpen(false)}
                        title={`Open Tabs (${totalTabCount})`}
                        ariaLabel="Open AI Vault tabs switcher"
                        maxHeightClass="max-h-[88dvh]"
                        headerActions={
                          openChats.length > 0 ? (
                            <button
                              type="button"
                              onClick={() => {
                                setTabsMenuOpen(false);
                                onCloseAllTabs();
                              }}
                              className="h-9 px-2.5 rounded-lg text-xs font-medium hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                              style={{ color: "var(--text-secondary)" }}
                            >
                              Close all
                            </button>
                          ) : undefined
                        }
                        footer={
                          <div className="p-3">
                            <button
                              type="button"
                              onClick={() => {
                                setTabsMenuOpen(false);
                                onNewChat();
                              }}
                              className="w-full h-10 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                              style={{
                                backgroundColor: "var(--accent)",
                                color: "var(--accent-fg)",
                              }}
                            >
                              <Plus className="w-4 h-4" />
                              <span>New AI Thread</span>
                            </button>
                          </div>
                        }
                      >
                        <div className="p-2.5 space-y-1 text-sm">
                          {orderedTabs.map((item) => {
                            if (item.kind === "scope") {
                              const entry = item.scope;
                              const isPreview = item.isPreview;
                              const isActive =
                                !isWorkspaceActive && activeTabKey === entry.tabKey;
                              return (
                                <div
                                  key={entry.tabKey}
                                  className="flex items-center gap-2 rounded-xl px-3 min-h-[46px] transition-colors"
                                  style={{
                                    backgroundColor: isActive
                                      ? "var(--accent-soft)"
                                      : "var(--bg-surface)",
                                  }}
                                >
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setTabsMenuOpen(false);
                                      onSelectTab(entry.tabKey);
                                      if (isPreview) onPromotePreviewTab?.(entry.tabKey);
                                    }}
                                    className="flex-1 min-w-0 min-h-[44px] flex items-center gap-2.5 text-left cursor-pointer"
                                    style={{
                                      color: isActive
                                        ? "var(--accent)"
                                        : "var(--text-primary)",
                                    }}
                                  >
                                    {!isPreview ? (
                                      <Pin className="w-4 h-4 shrink-0 opacity-75" />
                                    ) : (
                                      renderScopeIcon(entry)
                                    )}
                                    <span
                                      className={`truncate ${
                                        isPreview
                                          ? "italic font-normal"
                                          : "font-medium"
                                      }`}
                                    >
                                      {entry.label}
                                    </span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onCloseTab(entry.tabKey)}
                                    aria-label={
                                      isPreview
                                        ? `Close ${entry.label}`
                                        : `Unpin ${entry.label}`
                                    }
                                    className="h-9 w-9 flex items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
                                  >
                                    <X className="w-4 h-4" />
                                  </button>
                                </div>
                              );
                            }

                            const chat = item.chat;
                            const isPreview = item.isPreview;
                            const isActive =
                              !isWorkspaceActive && activeTabKey === chat.id;
                            const isSplit =
                              !isWorkspaceActive && !isPreview && splitChatId === chat.id;
                            const label = chat.title.trim() || "Untitled Chat";
                            const dot =
                              AI_PLATFORM_META[chat.platform]?.dotColor || "#8b5cf6";
                            return (
                              <div
                                key={chat.id}
                                className="flex items-center gap-2 rounded-xl px-3 min-h-[46px] transition-colors"
                                style={{
                                  backgroundColor: isActive
                                    ? "var(--accent-soft)"
                                    : "var(--bg-surface)",
                                }}
                              >
                                <button
                                  type="button"
                                  onClick={() => {
                                    setTabsMenuOpen(false);
                                    onSelectTab(chat.id);
                                    if (isPreview) onPromotePreviewTab?.(chat.id);
                                  }}
                                  className="flex-1 min-w-0 min-h-[44px] flex items-center gap-2.5 text-left cursor-pointer"
                                  style={{
                                    color: isActive
                                      ? "var(--accent)"
                                      : "var(--text-primary)",
                                  }}
                                >
                                  <span
                                    className="w-2.5 h-2.5 rounded-full shrink-0"
                                    style={{ backgroundColor: dot }}
                                  />
                                  <span
                                    className={`truncate ${
                                      isPreview ? "italic font-normal" : "font-medium"
                                    }`}
                                  >
                                    {label}
                                  </span>
                                  {isSplit && (
                                    <span
                                      className="text-[11px] font-mono shrink-0"
                                      style={{ color: "var(--accent)" }}
                                    >
                                      Split
                                    </span>
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onCloseTab(chat.id)}
                                  aria-label={`Close ${label}`}
                                  className="h-9 w-9 flex items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
                                >
                                  <X className="w-4 h-4" />
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      </BottomSheet>
                    </div>

                    {/* Desktop Dropdown */}
                    <div
                      role="menu"
                      aria-label="All open tabs"
                      style={{
                        backgroundColor: "var(--bg-elevated)",
                        borderColor: "var(--border-strong)",
                        boxShadow: "var(--shadow-popover)",
                      }}
                      className="hidden sm:block absolute right-0 top-full mt-1 z-50 w-64 max-h-80 overflow-y-auto rounded-xl border p-1.5 text-xs space-y-0.5"
                    >
                    <div
                      className="px-2 py-1 flex items-center justify-between text-[11px] font-semibold border-b mb-1"
                      style={{
                        color: "var(--text-muted)",
                        borderColor: "var(--border-subtle)",
                      }}
                    >
                      <span>Open Tabs ({totalTabCount})</span>
                      {openChats.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setTabsMenuOpen(false);
                            onCloseAllTabs();
                          }}
                          className="font-medium hover:underline cursor-pointer"
                          style={{ color: "var(--text-secondary)" }}
                        >
                          Close all
                        </button>
                      )}
                    </div>

                    {orderedTabs.map((item) => {
                      if (item.kind === "scope") {
                        const entry = item.scope;
                        const isPreview = item.isPreview;
                        const isActive =
                          !isWorkspaceActive && activeTabKey === entry.tabKey;
                        return (
                          <div
                            key={entry.tabKey}
                            className="group flex items-center gap-1 rounded-lg px-2 py-1.5 transition-colors hover:bg-[var(--bg-surface-hover)]"
                            style={{
                              backgroundColor: isActive
                                ? "var(--accent-soft)"
                                : "transparent",
                            }}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setTabsMenuOpen(false);
                                onSelectTab(entry.tabKey);
                                if (isPreview) onPromotePreviewTab?.(entry.tabKey);
                              }}
                              className="flex-1 min-w-0 flex items-center gap-1.5 text-left cursor-pointer"
                              style={{
                                color: isActive
                                  ? "var(--accent)"
                                  : "var(--text-primary)",
                              }}
                            >
                              {!isPreview ? (
                                <Pin className="w-3 h-3 shrink-0 opacity-75" />
                              ) : (
                                renderScopeIcon(entry)
                              )}
                              <span
                                className={`truncate ${
                                  isPreview
                                    ? "italic font-normal"
                                    : "font-medium"
                                }`}
                              >
                                {entry.label}
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onCloseTab(entry.tabKey)}
                              aria-label={
                                isPreview
                                  ? `Close ${entry.label}`
                                  : `Unpin ${entry.label}`
                              }
                              className="p-0.5 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                        );
                      }

                      const chat = item.chat;
                      const isPreview = item.isPreview;
                      const isActive =
                        !isWorkspaceActive && activeTabKey === chat.id;
                      const isSplit =
                        !isWorkspaceActive && !isPreview && splitChatId === chat.id;
                      const label = chat.title.trim() || "Untitled Chat";
                      const dot =
                        AI_PLATFORM_META[chat.platform]?.dotColor || "#8b5cf6";
                      return (
                        <div
                          key={chat.id}
                          className="group flex items-center gap-1 rounded-lg px-2 py-1.5 transition-colors hover:bg-[var(--bg-surface-hover)]"
                          style={{
                            backgroundColor: isActive
                              ? "var(--accent-soft)"
                              : "transparent",
                          }}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setTabsMenuOpen(false);
                              onSelectTab(chat.id);
                              if (isPreview) onPromotePreviewTab?.(chat.id);
                            }}
                            className="flex-1 min-w-0 flex items-center gap-1.5 text-left cursor-pointer"
                            style={{
                              color: isActive
                                ? "var(--accent)"
                                : "var(--text-primary)",
                            }}
                          >
                            <span
                              className="w-2 h-2 rounded-full shrink-0"
                              style={{ backgroundColor: dot }}
                            />
                            <span
                              className={`truncate ${
                                isPreview ? "italic font-normal" : ""
                              }`}
                            >
                              {label}
                            </span>
                            {isSplit && (
                              <span
                                className="text-[10px] font-mono shrink-0"
                                style={{ color: "var(--accent)" }}
                              >
                                Split
                              </span>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => onCloseTab(chat.id)}
                            aria-label={`Close ${label}`}
                            className="p-0.5 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      );
                    })}
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {contextMenu && (
        <div
          ref={menuRef}
          role="menu"
          className="fixed z-50 min-w-[196px] rounded-xl border p-1.5 space-y-0.5 text-xs"
          style={{
            top: contextMenu.y,
            left: contextMenu.x,
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-strong)",
            boxShadow: "var(--shadow-popover)",
          }}
        >
          {contextMenu.kind === "chat" ? (
            <>
              {previewTabKey === contextMenu.chatId && onPromotePreviewTab && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    const id = contextMenu.chatId;
                    setContextMenu(null);
                    onPromotePreviewTab(id);
                  }}
                  className="w-full px-2.5 py-1.5 rounded-lg text-left flex items-center gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                >
                  <Pin className="w-3.5 h-3.5 opacity-75" />
                  <span>Keep Tab Open</span>
                </button>
              )}
              {onToggleSplitChat &&
                openChats.length >= 2 &&
                previewTabKey !== contextMenu.chatId &&
                activeTabKey !== contextMenu.chatId && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      const id = contextMenu.chatId;
                      setContextMenu(null);
                      onToggleSplitChat(id);
                    }}
                    className="w-full px-2.5 py-1.5 rounded-lg text-left flex items-center gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                  >
                    <Columns2 className="w-3.5 h-3.5 opacity-75" />
                    <span>
                      {splitChatId === contextMenu.chatId
                        ? "Close Split View"
                        : "Open in Split View"}
                    </span>
                  </button>
                )}
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  const id = contextMenu.chatId;
                  setContextMenu(null);
                  onCloseTab(id);
                }}
                className="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-[var(--bg-surface-hover)] cursor-pointer"
              >
                Close Tab
              </button>
              <button
                type="button"
                role="menuitem"
                disabled={openChats.length <= 1}
                onClick={() => {
                  const id = contextMenu.chatId;
                  setContextMenu(null);
                  onCloseOtherTabs(id);
                }}
                className="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-[var(--bg-surface-hover)] disabled:opacity-40 disabled:pointer-events-none cursor-pointer"
              >
                Close Other Tabs
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setContextMenu(null);
                  onCloseAllTabs();
                }}
                className="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-[var(--bg-surface-hover)] cursor-pointer"
              >
                Close All Chat Tabs
              </button>
            </>
          ) : (
            <>
              {previewTabKey === contextMenu.tabKey && onPromotePreviewTab ? (
                <>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      const key = contextMenu.tabKey;
                      setContextMenu(null);
                      onPromotePreviewTab(key);
                    }}
                    className="w-full px-2.5 py-1.5 rounded-lg text-left flex items-center gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                  >
                    <Pin className="w-3.5 h-3.5 opacity-75" />
                    <span>Keep Tab Open</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      const key = contextMenu.tabKey;
                      setContextMenu(null);
                      onCloseTab(key);
                    }}
                    className="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                  >
                    Close Tab
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    const key = contextMenu.tabKey;
                    setContextMenu(null);
                    onCloseTab(key);
                  }}
                  className="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                >
                  Unpin "{contextMenu.label}" Tab
                </button>
              )}
              {openChats.length > 0 && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setContextMenu(null);
                    onCloseAllTabs();
                  }}
                  className="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                >
                  Close All Chat Tabs
                </button>
              )}
            </>
          )}
        </div>
      )}
    </>
  );
};
