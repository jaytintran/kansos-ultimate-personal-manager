import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  Cpu,
  FolderPlus,
  Hash,
  Inbox,
  Layers,
  MessageSquare,
  Pencil,
  Plus,
  Search,
  Settings2,
  Star,
  Tag,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import type { ContextMenuRecord } from "../../types";
import type {
  AiChatFolder,
  AiChatRecord,
  AiPlatform,
  AiVaultScope,
} from "../../types/aiVault";
import { NotePageIcon } from "../IconLibrary";
import { TruncatedNoteTitle } from "../notes/TruncatedNoteTitle";
import { AI_PLATFORM_META } from "./aiVaultUiUtils";

export type { AiVaultScope };

export function serializeAiVaultScope(scope: AiVaultScope): string {
  switch (scope.kind) {
    case "all":
      return "all";
    case "favorites":
      return "favorites";
    case "unfiled":
      return "unfiled";
    case "folder":
      return `folder:${scope.folderId}`;
    case "model":
      return `model:${scope.platform}::${scope.modelName}`;
    case "topic":
      return `topic:${scope.topic}`;
    case "tag":
      return `tag:${scope.tag}`;
  }
}

export function isSameAiVaultScope(a: AiVaultScope, b: AiVaultScope): boolean {
  return serializeAiVaultScope(a) === serializeAiVaultScope(b);
}

export interface AiVaultWorkspaceTreeProps {
  chats: AiChatRecord[];
  folders: AiChatFolder[];
  scope: AiVaultScope;
  isScopeActiveOnCanvas?: boolean;
  expandedFolders?: Record<string, boolean>;
  onToggleExpandFolder?: (folderId: string) => void;
  onSelectScope: (scope: AiVaultScope, options?: { newTab?: boolean }) => void;
  onCreateFolder: (parentId: string | null) => void;
  onEditFolder: (folder: AiChatFolder) => void;
  onDeleteFolder: (folder: AiChatFolder) => void;
  onReorderFolder: (
    draggedId: string,
    targetId: string,
    position: "before" | "after" | "inside",
  ) => void;
  onMoveChatToFolder: (
    chatIds: string | string[],
    folderId: string | null,
  ) => void;
  onOpenContextMenu: (record: ContextMenuRecord, e: React.MouseEvent) => void;
  onOpenChat?: (
    chatId: string,
    options?: { newTab?: boolean; activate?: boolean },
  ) => void;
  onNewChat?: () => void;
  onOpenImport?: () => void;
  onOpenDisplaySettings?: () => void;
}

interface AiVaultSidebarProps extends AiVaultWorkspaceTreeProps {
  width: number;
  isCollapsedDesktop: boolean;
  onWidthChange: (width: number) => void;
}

const FOLDER_DRAG_MIME = "application/x-kanso-ai-folder-id";
const CHAT_DRAG_MIME = "application/x-kanso-ai-chat-id";
const CHAT_MULTI_DRAG_MIME = "application/x-kanso-ai-chat-ids";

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
      // fall through to single id
    }
  }
  const single = dt.getData(CHAT_DRAG_MIME);
  return single ? [single] : [];
}

function hasDraggedChats(dt: DataTransfer): boolean {
  return (
    dt.types.includes(CHAT_DRAG_MIME) ||
    dt.types.includes(CHAT_MULTI_DRAG_MIME)
  );
}

export const AiVaultWorkspaceTree: React.FC<
  AiVaultWorkspaceTreeProps & {
    isMobile?: boolean;
  }
> = ({
  chats,
  folders,
  scope,
  isScopeActiveOnCanvas = true,
  expandedFolders: expandedFoldersProp,
  onToggleExpandFolder,
  onSelectScope,
  onCreateFolder,
  onEditFolder,
  onDeleteFolder,
  onReorderFolder,
  onMoveChatToFolder,
  onOpenContextMenu,
  onOpenChat,
  onNewChat,
  onOpenImport,
  onOpenDisplaySettings,
  isMobile = false,
}) => {
  const [internalExpandedFolders, setInternalExpandedFolders] = useState<
    Record<string, boolean>
  >({});
  const expandedFolders = expandedFoldersProp ?? internalExpandedFolders;

  const toggleExpandFolder = useCallback(
    (folderId: string, currentExpanded: boolean) => {
      if (onToggleExpandFolder) {
        onToggleExpandFolder(folderId);
      } else {
        setInternalExpandedFolders((prev) => ({
          ...prev,
          [folderId]: !currentExpanded,
        }));
      }
    },
    [onToggleExpandFolder],
  );

  const [sidebarSearch, setSidebarSearch] = useState("");
  const [sectionsCollapsed, setSectionsCollapsed] = useState<{
    models: boolean;
    topics: boolean;
    tags: boolean;
  }>({ models: false, topics: false, tags: false });
  const [draggingFolderId, setDraggingFolderId] = useState<string | null>(null);
  const [dropState, setDropState] = useState<{
    targetId: string;
    position: "before" | "after" | "inside" | "chat-drop";
  } | null>(null);
  const resizingRef = useRef<{ startX: number; startWidth: number } | null>(null);

  const sortedFolders = useMemo(
    () =>
      [...folders].sort(
        (a, b) =>
          (a.sortOrder ?? 0) - (b.sortOrder ?? 0) ||
          a.name.localeCompare(b.name),
      ),
    [folders],
  );

  const childrenByParent = useMemo(() => {
    const map = new Map<string | null, AiChatFolder[]>();
    for (const folder of sortedFolders) {
      const pid = folder.parentId ?? null;
      const list = map.get(pid) || [];
      list.push(folder);
      map.set(pid, list);
    }
    return map;
  }, [sortedFolders]);

  const folderDirectCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const c of chats) {
      if (c.folderId) {
        counts.set(c.folderId, (counts.get(c.folderId) || 0) + 1);
      }
    }
    return counts;
  }, [chats]);

  const favoritesCount = useMemo(
    () => chats.filter((c) => c.favorite).length,
    [chats],
  );
  const unfiledCount = useMemo(
    () => chats.filter((c) => !c.folderId).length,
    [chats],
  );

  const modelGroups = useMemo(() => {
    const map = new Map<
      string,
      { platform: AiPlatform; modelName: string; count: number }
    >();
    for (const c of chats) {
      const modelName =
        (c.model || "").trim() || AI_PLATFORM_META[c.platform].label;
      const key = `${c.platform}::${modelName}`;
      const cur = map.get(key);
      if (cur) cur.count += 1;
      else map.set(key, { platform: c.platform, modelName, count: 1 });
    }
    return Array.from(map.values()).sort(
      (a, b) => b.count - a.count || a.modelName.localeCompare(b.modelName),
    );
  }, [chats]);

  const topicGroups = useMemo(() => {
    const map = new Map<string, number>();
    for (const c of chats) {
      const topic = (c.topic || "").trim();
      if (!topic) continue;
      map.set(topic, (map.get(topic) || 0) + 1);
    }
    return Array.from(map.entries())
      .map(([topic, count]) => ({ topic, count }))
      .sort((a, b) => b.count - a.count || a.topic.localeCompare(b.topic));
  }, [chats]);

  const tagGroups = useMemo(() => {
    const map = new Map<string, number>();
    for (const c of chats) {
      for (const rawTag of c.tags || []) {
        const tag = rawTag.trim();
        if (!tag) continue;
        map.set(tag, (map.get(tag) || 0) + 1);
      }
    }
    return Array.from(map.entries())
      .map(([tag, count]) => ({ tag, count }))
      .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
  }, [chats]);

  const normalizedSearch = sidebarSearch.trim().toLowerCase();

  const visibleFolderIds = useMemo(() => {
    if (!normalizedSearch) return null;
    const visible = new Set<string>();
    const visit = (parentId: string | null): boolean => {
      const kids = childrenByParent.get(parentId) || [];
      let anyBranchMatch = false;
      for (const folder of kids) {
        const selfMatches = folder.name.toLowerCase().includes(normalizedSearch);
        const childMatches = visit(folder.id);
        if (selfMatches || childMatches) {
          visible.add(folder.id);
          anyBranchMatch = true;
        }
      }
      return anyBranchMatch;
    };
    visit(null);
    return visible;
  }, [normalizedSearch, childrenByParent]);

  const filteredModelGroups = useMemo(() => {
    if (!normalizedSearch) return modelGroups;
    return modelGroups.filter(
      (m) =>
        m.modelName.toLowerCase().includes(normalizedSearch) ||
        AI_PLATFORM_META[m.platform].label
          .toLowerCase()
          .includes(normalizedSearch),
    );
  }, [modelGroups, normalizedSearch]);

  const filteredTopicGroups = useMemo(() => {
    if (!normalizedSearch) return topicGroups;
    return topicGroups.filter((t) =>
      t.topic.toLowerCase().includes(normalizedSearch),
    );
  }, [topicGroups, normalizedSearch]);

  const filteredTagGroups = useMemo(() => {
    if (!normalizedSearch) return tagGroups;
    return tagGroups.filter((t) =>
      t.tag.toLowerCase().includes(normalizedSearch),
    );
  }, [tagGroups, normalizedSearch]);

  const matchingChats = useMemo(() => {
    if (!normalizedSearch || !onOpenChat) return [];
    return [...chats]
      .filter((c) => {
        const title = (c.title || "Untitled Chat").toLowerCase();
        const topic = (c.topic || "").toLowerCase();
        const model = (c.model || "").toLowerCase();
        const tags = (c.tags || []).join(" ").toLowerCase();
        return (
          title.includes(normalizedSearch) ||
          topic.includes(normalizedSearch) ||
          model.includes(normalizedSearch) ||
          tags.includes(normalizedSearch)
        );
      })
      .sort((a, b) => {
        if (Boolean(a.favorite) !== Boolean(b.favorite)) {
          return a.favorite ? -1 : 1;
        }
        return (
          new Date(b.updatedAt || b.createdAt).getTime() -
          new Date(a.updatedAt || a.createdAt).getTime()
        );
      })
      .slice(0, 15);
  }, [chats, normalizedSearch, onOpenChat]);

  const clearDrag = useCallback(() => {
    setDraggingFolderId(null);
    setDropState(null);
  }, []);

  useEffect(() => {
    window.addEventListener("dragend", clearDrag);
    window.addEventListener("drop", clearDrag);
    return () => {
      window.removeEventListener("dragend", clearDrag);
      window.removeEventListener("drop", clearDrag);
    };
  }, [clearDrag]);

  const handleScopeClick = (e: React.MouseEvent, targetScope: AiVaultScope) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      e.stopPropagation();
      onSelectScope(targetScope, { newTab: true });
      return;
    }
    onSelectScope(targetScope);
  };

  const handleScopeAuxClick = (e: React.MouseEvent, targetScope: AiVaultScope) => {
    if (e.button === 1) {
      e.preventDefault();
      e.stopPropagation();
      onSelectScope(targetScope, { newTab: true });
    }
  };

  const renderFolderBranch = (
    parentId: string | null,
    depth: number,
    isMobile: boolean,
  ): React.ReactNode => {
    const kids = (childrenByParent.get(parentId) || []).filter(
      (f) => !visibleFolderIds || visibleFolderIds.has(f.id),
    );
    return kids.map((folder) => {
      const subKids = (childrenByParent.get(folder.id) || []).filter(
        (f) => !visibleFolderIds || visibleFolderIds.has(f.id),
      );
      const hasKids = subKids.length > 0;
      const isExpanded = normalizedSearch
        ? hasKids
        : (expandedFolders[folder.id] ?? true);
      const folderScope: AiVaultScope = { kind: "folder", folderId: folder.id };
      const active =
        isScopeActiveOnCanvas && isSameAiVaultScope(scope, folderScope);
      const count = folderDirectCounts.get(folder.id) || 0;
      const isDropInside =
        dropState?.targetId === folder.id &&
        (dropState.position === "inside" || dropState.position === "chat-drop");
      const isDropBefore =
        dropState?.targetId === folder.id && dropState.position === "before";
      const isDropAfter =
        dropState?.targetId === folder.id && dropState.position === "after";

      return (
        <div key={folder.id} className="relative">
          {isDropBefore && (
            <div
              className="absolute left-2 right-2 top-0 h-0.5 rounded-full pointer-events-none z-10"
              style={{ backgroundColor: "var(--accent)" }}
            />
          )}
          <div
            draggable={!isMobile}
            data-ai-folder-drop-id={folder.id}
            onDragStart={(e) => {
              if (isMobile) return;
              e.dataTransfer.setData(FOLDER_DRAG_MIME, folder.id);
              e.dataTransfer.effectAllowed = "move";
              setDraggingFolderId(folder.id);
            }}
            onDragEnd={clearDrag}
            onDragOver={(e) => {
              if (isMobile) return;
              const isChat = hasDraggedChats(e.dataTransfer);
              const isFolder = e.dataTransfer.types.includes(FOLDER_DRAG_MIME);
              if (!isChat && !isFolder) return;
              if (isFolder && draggingFolderId === folder.id) return;
              e.preventDefault();
              if (isChat) {
                setDropState({ targetId: folder.id, position: "chat-drop" });
                return;
              }
              const rect = e.currentTarget.getBoundingClientRect();
              const ratio = (e.clientY - rect.top) / Math.max(1, rect.height);
              const pos: "before" | "after" | "inside" =
                ratio < 0.25 ? "before" : ratio > 0.75 ? "after" : "inside";
              setDropState({ targetId: folder.id, position: pos });
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                setDropState((prev) =>
                  prev?.targetId === folder.id ? null : prev,
                );
              }
            }}
            onDrop={(e) => {
              if (isMobile) return;
              const droppedChatIds = extractDroppedChatIds(e.dataTransfer);
              if (droppedChatIds.length > 0) {
                e.preventDefault();
                clearDrag();
                onMoveChatToFolder(droppedChatIds, folder.id);
                return;
              }
              const draggedFolder =
                e.dataTransfer.getData(FOLDER_DRAG_MIME) || draggingFolderId;
              if (!draggedFolder || draggedFolder === folder.id) {
                clearDrag();
                return;
              }
              e.preventDefault();
              const rect = e.currentTarget.getBoundingClientRect();
              const ratio = (e.clientY - rect.top) / Math.max(1, rect.height);
              const pos: "before" | "after" | "inside" =
                ratio < 0.25 ? "before" : ratio > 0.75 ? "after" : "inside";
              clearDrag();
              onReorderFolder(draggedFolder, folder.id, pos);
            }}
            onContextMenu={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onOpenContextMenu({ kind: "ai_chat_folder", folder }, e);
            }}
            className={`group flex items-center gap-1 rounded-lg pr-2 ${
              isMobile ? "min-h-[36px] py-1.5" : "min-h-[28px] py-0.5"
            } transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer`}
            style={{
              paddingLeft: `${depth * (isMobile ? 16 : 13) + (isMobile ? 10 : 6)}px`,
              backgroundColor: isDropInside ? "var(--accent-soft)" : undefined,
              outline: isDropInside ? "1px solid var(--accent)" : undefined,
              opacity: draggingFolderId === folder.id ? 0.5 : 1,
            }}
          >
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                if (!hasKids) return;
                toggleExpandFolder(folder.id, isExpanded);
              }}
              aria-label={isExpanded ? "Collapse folder" : "Expand folder"}
              className={`w-4 h-4 flex items-center justify-center rounded shrink-0 ${
                hasKids
                  ? "opacity-75 hover:opacity-100 cursor-pointer"
                  : "opacity-0 pointer-events-none"
              }`}
              style={{ color: "var(--text-muted)" }}
            >
              {isExpanded ? (
                <ChevronDown className="w-3 h-3" />
              ) : (
                <ChevronRight className="w-3 h-3" />
              )}
            </button>

            <button
              type="button"
              onClick={(e) => handleScopeClick(e, folderScope)}
              onAuxClick={(e) => handleScopeAuxClick(e, folderScope)}
              title={`${folder.name} (Click to open · Ctrl+Click for new tab)`}
              className="flex-1 min-w-0 flex items-center gap-2 text-left cursor-pointer"
            >
              <NotePageIcon
                icon={
                  folder.icon && folder.icon !== "Folder"
                    ? folder.icon
                    : active || (hasKids && isExpanded)
                      ? "FolderOpen"
                      : "Folder"
                }
                fallback={
                  active || (hasKids && isExpanded) ? "FolderOpen" : "Folder"
                }
                className="w-3.5 h-3.5 shrink-0"
                style={{
                  color:
                    active || isDropInside
                      ? "var(--accent)"
                      : "var(--text-muted)",
                }}
              />
              <TruncatedNoteTitle
                as="span"
                title={folder.name}
                className={`${isMobile ? "text-[13px]" : "text-[12.5px]"} ${
                  active ? "font-normal" : "font-medium"
                }`}
                style={{
                  color:
                    active || isDropInside
                      ? "var(--accent)"
                      : "var(--text-secondary)",
                }}
              />
            </button>

            <span
              className="text-[11px] font-mono tabular-nums shrink-0"
              style={{
                color:
                  active || isDropInside
                    ? "var(--accent)"
                    : "var(--text-muted)",
              }}
            >
              {count}
            </span>

            {isMobile && (
              <div className="flex items-center gap-0.5 ml-1">
                <button
                  type="button"
                  onClick={() => onEditFolder(folder)}
                  aria-label="Edit folder"
                  className="h-8 w-8 flex items-center justify-center rounded-md hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                  style={{ color: "var(--text-muted)" }}
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteFolder(folder)}
                  aria-label="Delete folder"
                  className="h-8 w-8 flex items-center justify-center rounded-md hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                  style={{ color: "var(--danger)" }}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
          {isDropAfter && (
            <div
              className="absolute left-2 right-2 bottom-0 h-0.5 rounded-full pointer-events-none z-10"
              style={{ backgroundColor: "var(--accent)" }}
            />
          )}
          {hasKids && isExpanded && renderFolderBranch(folder.id, depth + 1, isMobile)}
        </div>
      );
    });
  };

  const coreCollections = [
    {
      scopeItem: { kind: "all" } as AiVaultScope,
      label: "All Chats",
      count: chats.length,
      icon: Layers,
    },
    {
      scopeItem: { kind: "favorites" } as AiVaultScope,
      label: "Favorites",
      count: favoritesCount,
      icon: Star,
    },
    {
      scopeItem: { kind: "unfiled" } as AiVaultScope,
      label: "Unfiled",
      count: unfiledCount,
      icon: Inbox,
      allowChatDrop: true,
    },
  ].filter(
    (item) =>
      !normalizedSearch || item.label.toLowerCase().includes(normalizedSearch),
  );

  const hasVisibleFolders = visibleFolderIds
    ? visibleFolderIds.size > 0
    : true;

  const hasAnySearchMatches =
    coreCollections.length > 0 ||
    hasVisibleFolders ||
    filteredModelGroups.length > 0 ||
    filteredTopicGroups.length > 0 ||
    filteredTagGroups.length > 0 ||
    matchingChats.length > 0;

  return (
    <div
      className="flex-1 min-h-0 h-full flex flex-col overflow-hidden select-none"
      style={isMobile ? undefined : { backgroundColor: "var(--bg-sidebar)" }}
    >
      {/* Desktop Header */}
      {!isMobile && (
        <div
          className="h-9 px-3 flex items-center justify-between gap-2 border-b shrink-0"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <span
            className="text-xs font-semibold tracking-wide uppercase truncate"
            style={{ color: "var(--text-muted)" }}
          >
            Workspace
          </span>
          <div className="flex items-center gap-0.5 shrink-0">
            {onOpenDisplaySettings && (
              <button
                type="button"
                onClick={onOpenDisplaySettings}
                title="Global Reader Display settings"
                aria-label="Global Reader Display settings"
                className="h-7 w-7 flex items-center justify-center rounded-md hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                style={{ color: "var(--text-secondary)" }}
              >
                <Settings2 className="w-3.5 h-3.5" />
              </button>
            )}
            {onOpenImport && (
              <button
                type="button"
                onClick={onOpenImport}
                title="Import Markdown / JSON transcript"
                aria-label="Import transcript"
                className="h-7 w-7 flex items-center justify-center rounded-md hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                style={{ color: "var(--text-secondary)" }}
              >
                <Upload className="w-3.5 h-3.5" />
              </button>
            )}
            {onNewChat && (
              <button
                type="button"
                onClick={onNewChat}
                title="New blank AI thread"
                aria-label="New AI thread"
                className="h-7 w-7 flex items-center justify-center rounded-md hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                style={{ color: "var(--text-secondary)" }}
              >
                <Plus className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Pinned Search Box */}
      <div
        className={
          isMobile
            ? "px-4 pt-3 pb-1 shrink-0"
            : "px-2.5 pt-2.5 pb-1 shrink-0"
        }
      >
        <div
          className={`${
            isMobile ? "h-9 px-3" : "h-8 px-2.5"
          } rounded-lg border flex items-center gap-2`}
          style={{
            backgroundColor: isMobile ? "var(--bg-surface)" : "var(--bg-canvas)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <Search
            className={isMobile ? "w-4 h-4 shrink-0" : "w-3.5 h-3.5 shrink-0"}
            style={{ color: "var(--text-muted)" }}
          />
          <input
            type="text"
            value={sidebarSearch}
            onChange={(e) => setSidebarSearch(e.target.value)}
            placeholder="Find folder, model, chat..."
            aria-label="Search AI Vault workspace"
            className={`flex-1 min-w-0 bg-transparent outline-none placeholder:opacity-60 ${
              isMobile ? "text-base sm:text-[13px]" : "text-xs"
            }`}
            style={{ color: "var(--text-primary)" }}
          />
          {sidebarSearch && (
            <button
              type="button"
              onClick={() => setSidebarSearch("")}
              aria-label="Clear search"
              className="opacity-70 hover:opacity-100 cursor-pointer"
              style={{ color: "var(--text-muted)" }}
            >
              <X className={isMobile ? "w-3.5 h-3.5" : "w-3 h-3"} />
            </button>
          )}
        </div>
      </div>

      {/* Scrollable Sections */}
      <div
        className={`flex-1 min-h-0 overflow-y-auto ${
          isMobile ? "px-3.5 py-3.5 pb-6 space-y-4" : "px-2 py-2.5 space-y-4"
        }`}
      >
        {normalizedSearch && !hasAnySearchMatches && (
          <div
            className="py-10 px-3 text-center text-xs"
            style={{ color: "var(--text-muted)" }}
          >
            No folders, tags, or chats match &ldquo;{sidebarSearch.trim()}&rdquo;
          </div>
        )}

        {/* Core Collections */}
        {coreCollections.length > 0 && (
        <div className="space-y-0.5">
          {coreCollections.map(({ scopeItem, label, count, icon: Icon, allowChatDrop }) => {
            const active =
              isScopeActiveOnCanvas && isSameAiVaultScope(scope, scopeItem);
            const isDropUnfiled =
              Boolean(allowChatDrop) &&
              dropState?.targetId === "__unfiled__" &&
              dropState.position === "chat-drop";
            return (
              <button
                key={label}
                type="button"
                data-ai-folder-drop-id={allowChatDrop ? "__unfiled__" : undefined}
                title={`${label} (Click to open · Ctrl+Click for new tab)`}
                onClick={(e) => handleScopeClick(e, scopeItem)}
                onAuxClick={(e) => handleScopeAuxClick(e, scopeItem)}
                onDragOver={
                  allowChatDrop && !isMobile
                    ? (e) => {
                        if (hasDraggedChats(e.dataTransfer)) {
                          e.preventDefault();
                          setDropState({
                            targetId: "__unfiled__",
                            position: "chat-drop",
                          });
                        }
                      }
                    : undefined
                }
                onDragLeave={
                  allowChatDrop && !isMobile
                    ? (e) => {
                        if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                          setDropState((prev) =>
                            prev?.targetId === "__unfiled__" ? null : prev,
                          );
                        }
                      }
                    : undefined
                }
                onDrop={
                  allowChatDrop && !isMobile
                    ? (e) => {
                        const droppedIds = extractDroppedChatIds(e.dataTransfer);
                        if (droppedIds.length > 0) {
                          e.preventDefault();
                          clearDrag();
                          onMoveChatToFolder(droppedIds, null);
                        }
                      }
                    : undefined
                }
                className={`w-full flex items-center justify-between gap-2 rounded-lg transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer ${
                  isMobile
                    ? "min-h-[36px] px-2.5 py-2 text-[13px]"
                    : "min-h-[28px] px-2 py-1 text-[12.5px]"
                }`}
                style={{
                  color:
                    active || isDropUnfiled
                      ? "var(--accent)"
                      : "var(--text-secondary)",
                  backgroundColor: isDropUnfiled
                    ? "var(--accent-soft)"
                    : undefined,
                  outline: isDropUnfiled ? "1px solid var(--accent)" : undefined,
                }}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <Icon
                    className="w-3.5 h-3.5 shrink-0"
                    style={{
                      color: active ? "var(--accent)" : "var(--text-muted)",
                    }}
                  />
                  <span
                    className={`truncate ${
                      active ? "font-normal" : "font-medium"
                    }`}
                  >
                    {label}
                  </span>
                </span>
                <span
                  className="text-[11px] font-mono tabular-nums shrink-0"
                  style={{
                    color: active ? "var(--accent)" : "var(--text-muted)",
                  }}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
        )}

        {/* Matching Chats (when searching) */}
        {normalizedSearch && matchingChats.length > 0 && onOpenChat && (
          <div className="space-y-1">
            <div className="px-2 flex items-center justify-between">
              <span
                className="text-[10.5px] font-semibold uppercase tracking-wider inline-flex items-center gap-1"
                style={{ color: "var(--text-muted)" }}
              >
                <MessageSquare className="w-3 h-3" />
                <span>Matching Chats</span>
              </span>
              <span
                className="text-[10.5px] font-mono tabular-nums"
                style={{ color: "var(--text-muted)" }}
              >
                {matchingChats.length}
              </span>
            </div>
            <div className="space-y-0.5">
              {matchingChats.map((chat) => (
                <button
                  key={chat.id}
                  type="button"
                  onClick={(e) =>
                    onOpenChat(chat.id, {
                      newTab: e.ctrlKey || e.metaKey,
                      activate: true,
                    })
                  }
                  className={`w-full flex items-center justify-between gap-2 rounded-lg transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer text-left ${
                    isMobile
                      ? "min-h-[36px] px-2.5 py-2 text-[13px]"
                      : "min-h-[28px] px-2 py-1 text-[12px]"
                  }`}
                  style={{ color: "var(--text-primary)" }}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{
                        backgroundColor:
                          AI_PLATFORM_META[chat.platform]?.dotColor ??
                          "var(--accent)",
                      }}
                    />
                    <TruncatedNoteTitle
                      as="span"
                      title={chat.title || "Untitled Chat"}
                      className="font-medium"
                    />
                  </span>
                  {chat.model && (
                    <span
                      className="text-[10.5px] truncate max-w-[90px] shrink-0"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {chat.model}
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Nested Folders */}
        {hasVisibleFolders && (
        <div className="space-y-1">
          <div className="px-2 flex items-center justify-between">
            <span
              className="text-[10.5px] font-semibold uppercase tracking-wider"
              style={{ color: "var(--text-muted)" }}
            >
              Folders
            </span>
            <button
              type="button"
              onClick={() => onCreateFolder(null)}
              title="New folder"
              aria-label="New folder"
              className="h-5 w-5 flex items-center justify-center rounded hover:bg-[var(--bg-surface-hover)] cursor-pointer"
              style={{ color: "var(--text-muted)" }}
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
          {sortedFolders.length === 0 ? (
            <button
              type="button"
              onClick={() => onCreateFolder(null)}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs border border-dashed transition-colors hover:border-[var(--accent)] cursor-pointer"
              style={{
                borderColor: "var(--border-subtle)",
                color: "var(--text-muted)",
              }}
            >
              <FolderPlus className="w-3.5 h-3.5" />
              <span>Create folder</span>
            </button>
          ) : (
            <div className="space-y-0.5">
              {renderFolderBranch(null, 0, isMobile)}
            </div>
          )}
        </div>
        )}

        {/* Models */}
        {filteredModelGroups.length > 0 && (
          <div className="space-y-1">
            <button
              type="button"
              onClick={() =>
                setSectionsCollapsed((prev) => ({
                  ...prev,
                  models: !prev.models,
                }))
              }
              className="w-full px-2 flex items-center justify-between text-left cursor-pointer"
            >
              <span
                className="text-[10.5px] font-semibold uppercase tracking-wider inline-flex items-center gap-1"
                style={{ color: "var(--text-muted)" }}
              >
                <Cpu className="w-3 h-3" />
                <span>Models</span>
              </span>
              {!normalizedSearch && sectionsCollapsed.models ? (
                <ChevronRight
                  className="w-3 h-3"
                  style={{ color: "var(--text-muted)" }}
                />
              ) : (
                <ChevronDown
                  className="w-3 h-3"
                  style={{ color: "var(--text-muted)" }}
                />
              )}
            </button>

            {(!sectionsCollapsed.models || Boolean(normalizedSearch)) && (
              <div className="space-y-0.5">
                {filteredModelGroups.map((m) => {
                  const s: AiVaultScope = {
                    kind: "model",
                    platform: m.platform,
                    modelName: m.modelName,
                  };
                  const active =
                    isScopeActiveOnCanvas && isSameAiVaultScope(scope, s);
                  const dot = AI_PLATFORM_META[m.platform].dotColor;
                  return (
                    <button
                      key={`${m.platform}::${m.modelName}`}
                      type="button"
                      title={`${m.modelName} (Click to open · Ctrl+Click for new tab)`}
                      onClick={(e) => handleScopeClick(e, s)}
                      onAuxClick={(e) => handleScopeAuxClick(e, s)}
                      className={`w-full flex items-center justify-between gap-2 rounded-lg transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer ${
                        isMobile
                          ? "min-h-[36px] px-2.5 py-2 text-[13px]"
                          : "min-h-[28px] px-2 py-1 text-[12px]"
                      }`}
                      style={{
                        color: active
                          ? "var(--accent)"
                          : "var(--text-secondary)",
                      }}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: dot }}
                        />
                        <TruncatedNoteTitle
                          as="span"
                          title={m.modelName}
                          className={active ? "font-normal" : "font-medium"}
                        />
                      </span>
                      <span
                        className="text-[11px] font-mono tabular-nums shrink-0"
                        style={{
                          color: active ? "var(--accent)" : "var(--text-muted)",
                        }}
                      >
                        {m.count}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Topics */}
        {filteredTopicGroups.length > 0 && (
          <div className="space-y-1">
            <button
              type="button"
              onClick={() =>
                setSectionsCollapsed((prev) => ({
                  ...prev,
                  topics: !prev.topics,
                }))
              }
              className="w-full px-2 flex items-center justify-between text-left cursor-pointer"
            >
              <span
                className="text-[10.5px] font-semibold uppercase tracking-wider inline-flex items-center gap-1"
                style={{ color: "var(--text-muted)" }}
              >
                <Hash className="w-3 h-3" />
                <span>Topics</span>
              </span>
              {!normalizedSearch && sectionsCollapsed.topics ? (
                <ChevronRight
                  className="w-3 h-3"
                  style={{ color: "var(--text-muted)" }}
                />
              ) : (
                <ChevronDown
                  className="w-3 h-3"
                  style={{ color: "var(--text-muted)" }}
                />
              )}
            </button>

            {(!sectionsCollapsed.topics || Boolean(normalizedSearch)) && (
              <div className="space-y-0.5">
                {filteredTopicGroups.map((t) => {
                  const s: AiVaultScope = { kind: "topic", topic: t.topic };
                  const active =
                    isScopeActiveOnCanvas && isSameAiVaultScope(scope, s);
                  return (
                    <button
                      key={t.topic}
                      type="button"
                      title={`${t.topic} (Click to open · Ctrl+Click for new tab)`}
                      onClick={(e) => handleScopeClick(e, s)}
                      onAuxClick={(e) => handleScopeAuxClick(e, s)}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        onOpenContextMenu(
                          {
                            kind: "ai_chat_topic",
                            topic: t.topic,
                            count: t.count,
                          },
                          e,
                        );
                      }}
                      className={`w-full flex items-center justify-between gap-2 rounded-lg transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer ${
                        isMobile
                          ? "min-h-[36px] px-2.5 py-2 text-[13px]"
                          : "min-h-[28px] px-2 py-1 text-[12px]"
                      }`}
                      style={{
                        color: active
                          ? "var(--accent)"
                          : "var(--text-secondary)",
                      }}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <Hash
                          className={`w-3 h-3 shrink-0 ${
                            active ? "" : "opacity-65"
                          }`}
                          style={{
                            color: active ? "var(--accent)" : undefined,
                          }}
                        />
                        <TruncatedNoteTitle
                          as="span"
                          title={t.topic}
                          className={active ? "font-normal" : "font-medium"}
                        />
                      </span>
                      <span
                        className="text-[11px] font-mono tabular-nums shrink-0"
                        style={{
                          color: active ? "var(--accent)" : "var(--text-muted)",
                        }}
                      >
                        {t.count}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Tags */}
        {filteredTagGroups.length > 0 && (
          <div className="space-y-1">
            <button
              type="button"
              onClick={() =>
                setSectionsCollapsed((prev) => ({
                  ...prev,
                  tags: !prev.tags,
                }))
              }
              className="w-full px-2 flex items-center justify-between text-left cursor-pointer"
            >
              <span
                className="text-[10.5px] font-semibold uppercase tracking-wider inline-flex items-center gap-1"
                style={{ color: "var(--text-muted)" }}
              >
                <Tag className="w-3 h-3" />
                <span>Tags</span>
              </span>
              {!normalizedSearch && sectionsCollapsed.tags ? (
                <ChevronRight
                  className="w-3 h-3"
                  style={{ color: "var(--text-muted)" }}
                />
              ) : (
                <ChevronDown
                  className="w-3 h-3"
                  style={{ color: "var(--text-muted)" }}
                />
              )}
            </button>

            {(!sectionsCollapsed.tags || Boolean(normalizedSearch)) && (
              <div className="space-y-0.5">
                {filteredTagGroups.map((t) => {
                  const s: AiVaultScope = { kind: "tag", tag: t.tag };
                  const active =
                    isScopeActiveOnCanvas && isSameAiVaultScope(scope, s);
                  return (
                    <button
                      key={t.tag}
                      type="button"
                      title={`#${t.tag} (Click to open · Ctrl+Click for new tab)`}
                      onClick={(e) => handleScopeClick(e, s)}
                      onAuxClick={(e) => handleScopeAuxClick(e, s)}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        onOpenContextMenu(
                          { kind: "ai_chat_tag", tag: t.tag, count: t.count },
                          e,
                        );
                      }}
                      className={`w-full flex items-center justify-between gap-2 rounded-lg transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer ${
                        isMobile
                          ? "min-h-[36px] px-2.5 py-2 text-[13px]"
                          : "min-h-[28px] px-2 py-1 text-[12px]"
                      }`}
                      style={{
                        color: active
                          ? "var(--accent)"
                          : "var(--text-secondary)",
                      }}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <Tag
                          className={`w-3 h-3 shrink-0 ${
                            active ? "" : "opacity-65"
                          }`}
                          style={{
                            color: active ? "var(--accent)" : undefined,
                          }}
                        />
                        <TruncatedNoteTitle
                          as="span"
                          title={`#${t.tag}`}
                          className={`font-mono ${
                            active ? "font-normal" : "font-medium"
                          }`}
                        />
                      </span>
                      <span
                        className="text-[11px] font-mono tabular-nums shrink-0"
                        style={{
                          color: active ? "var(--accent)" : "var(--text-muted)",
                        }}
                      >
                        {t.count}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export const AiVaultSidebar: React.FC<AiVaultSidebarProps> = ({
  width,
  isCollapsedDesktop,
  onWidthChange,
  ...treeProps
}) => {
  const resizingRef = useRef<{ startX: number; startWidth: number } | null>(null);

  const handleResizePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    resizingRef.current = { startX: e.clientX, startWidth: width };
    const onMove = (ev: PointerEvent) => {
      if (!resizingRef.current) return;
      const next = Math.max(
        215,
        Math.min(
          340,
          resizingRef.current.startWidth + (ev.clientX - resizingRef.current.startX),
        ),
      );
      onWidthChange(next);
    };
    const onUp = () => {
      resizingRef.current = null;
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  if (isCollapsedDesktop) return null;

  return (
    <aside
      aria-label="AI Vault sidebar"
      className="hidden lg:flex h-full shrink-0 border-r relative"
      style={{ width, borderColor: "var(--border-subtle)" }}
    >
      <div className="flex-1 min-w-0 h-full overflow-hidden">
        <AiVaultWorkspaceTree
          {...treeProps}
          isMobile={false}
        />
      </div>
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize AI Vault sidebar"
        onPointerDown={handleResizePointerDown}
        className="w-1 hover:w-1.5 cursor-col-resize absolute top-0 bottom-0 right-0 z-20 transition-colors hover:bg-[var(--accent)]/40"
      />
    </aside>
  );
};
