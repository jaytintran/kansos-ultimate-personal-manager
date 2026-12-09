import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  FolderInput,
  FolderPlus,
  Inbox,
  Plus,
  Search,
  X,
} from "lucide-react";
import type { AiChatFolder, AiChatRecord } from "../../types/aiVault";
import { getAiFolderBreadcrumb } from "./aiVaultUiUtils";
import { DynamicIcon } from "../IconLibrary";
import { IconPickerPopover } from "../IconPicker";

export interface AiVaultMoveDestinationModalProps {
  open: boolean;
  chatIds: string[];
  chats: AiChatRecord[];
  folders: AiChatFolder[];
  onClose: () => void;
  onMoveToFolder: (chatIds: string[], targetFolderId: string | null) => void;
  onCreateFolder: (
    name: string,
    parentId?: string | null,
    icon?: string,
  ) => AiChatFolder;
}

export const AiVaultMoveDestinationModal: React.FC<
  AiVaultMoveDestinationModalProps
> = ({
  open,
  chatIds,
  chats,
  folders,
  onClose,
  onMoveToFolder,
  onCreateFolder,
}) => {
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [newIcon, setNewIcon] = useState("Folder");
  const [newParentId, setNewParentId] = useState<string | null>(null);
  const [iconPickerOpen, setIconPickerOpen] = useState(false);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const newNameInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) {
      setQuery("");
      setCreating(false);
      setNewName("");
      setNewIcon("Folder");
      setNewParentId(null);
      setIconPickerOpen(false);
      return;
    }
    const timer = window.setTimeout(() => {
      searchInputRef.current?.focus();
    }, 30);
    return () => window.clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!creating) return;
    const timer = window.setTimeout(() => {
      newNameInputRef.current?.focus();
    }, 20);
    return () => window.clearTimeout(timer);
  }, [creating]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        if (iconPickerOpen) {
          setIconPickerOpen(false);
        } else if (creating) {
          setCreating(false);
          setNewName("");
        } else {
          onClose();
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown, true);
    return () => window.removeEventListener("keydown", handleKeyDown, true);
  }, [open, iconPickerOpen, creating, onClose]);

  const chatMap = useMemo(
    () => new Map(chats.map((c) => [c.id, c])),
    [chats],
  );
  const folderMap = useMemo(
    () => new Map(folders.map((f) => [f.id, f])),
    [folders],
  );

  const folderChildrenMap = useMemo(() => {
    const map = new Map<string, AiChatFolder[]>();
    const sorted = [...folders].sort((a, b) => {
      const aOrd = typeof a.sortOrder === "number" ? a.sortOrder : Number.MAX_SAFE_INTEGER;
      const bOrd = typeof b.sortOrder === "number" ? b.sortOrder : Number.MAX_SAFE_INTEGER;
      if (aOrd !== bOrd) return aOrd - bOrd;
      return a.name.localeCompare(b.name);
    });
    for (const folder of sorted) {
      const key =
        folder.parentId && folderMap.has(folder.parentId)
          ? folder.parentId
          : "__root__";
      const list = map.get(key) ?? [];
      list.push(folder);
      map.set(key, list);
    }
    return map;
  }, [folders, folderMap]);

  const targetChats = useMemo(
    () =>
      chatIds
        .map((id) => chatMap.get(id))
        .filter((c): c is AiChatRecord => Boolean(c)),
    [chatIds, chatMap],
  );

  const currentSharedFolderId = useMemo((): string | null | undefined => {
    if (targetChats.length === 0) return undefined;
    const firstRaw = targetChats[0].folderId;
    const first =
      firstRaw && folderMap.has(firstRaw) ? firstRaw : null;
    for (let i = 1; i < targetChats.length; i += 1) {
      const nextRaw = targetChats[i].folderId;
      const next =
        nextRaw && folderMap.has(nextRaw) ? nextRaw : null;
      if (next !== first) return undefined;
    }
    return first;
  }, [targetChats, folderMap]);

  const { unfiledCount, folderChatCounts } = useMemo(() => {
    let unfiled = 0;
    const counts = new Map<string, number>();
    for (const chat of chats) {
      if (chat.folderId && folderMap.has(chat.folderId)) {
        counts.set(chat.folderId, (counts.get(chat.folderId) ?? 0) + 1);
      } else {
        unfiled += 1;
      }
    }
    return { unfiledCount: unfiled, folderChatCounts: counts };
  }, [chats, folderMap]);

  const orderedFolders = useMemo(() => {
    const out: Array<{
      folder: AiChatFolder;
      depth: number;
      pathLabel: string;
    }> = [];
    const visit = (folder: AiChatFolder, depth: number, seen: Set<string>) => {
      if (seen.has(folder.id)) return;
      const nextSeen = new Set(seen);
      nextSeen.add(folder.id);
      const ancestors = getAiFolderBreadcrumb(folders, folder.id);
      out.push({
        folder,
        depth,
        pathLabel: ancestors.map((a) => a.name).join(" / "),
      });
      const children = folderChildrenMap.get(folder.id) ?? [];
      for (const child of children) {
        visit(child, depth + 1, nextSeen);
      }
    };
    const roots = folderChildrenMap.get("__root__") ?? [];
    for (const root of roots) {
      visit(root, 0, new Set());
    }
    return out;
  }, [folderChildrenMap, folders]);

  const trimmedQuery = query.trim().toLowerCase();

  const filteredFolders = useMemo(() => {
    if (!trimmedQuery) return orderedFolders;
    return orderedFolders.filter(
      ({ folder, pathLabel }) =>
        folder.name.toLowerCase().includes(trimmedQuery) ||
        pathLabel.toLowerCase().includes(trimmedQuery),
    );
  }, [orderedFolders, trimmedQuery]);

  const showUnfiled =
    !trimmedQuery ||
    "unfiled".includes(trimmedQuery) ||
    "no folder".includes(trimmedQuery);

  if (!open || chatIds.length === 0) return null;

  const isSingle = targetChats.length === 1;
  const headingTitle = isSingle
    ? "Move Chat"
    : `Move ${targetChats.length} Chats`;
  const subjectLabel = isSingle
    ? targetChats[0].title || "Untitled AI Chat"
    : `${targetChats.length} selected chats`;
  const currentFolderLabel =
    currentSharedFolderId === undefined
      ? "Multiple folders"
      : currentSharedFolderId === null
        ? "Unfiled"
        : folderMap.get(currentSharedFolderId)?.name ?? "Unfiled";

  const handleSelectDestination = (targetFolderId: string | null) => {
    onMoveToFolder(chatIds, targetFolderId);
    onClose();
  };

  const handleStartCreate = (parentId: string | null = null) => {
    setNewParentId(parentId);
    setNewName(query.trim());
    setNewIcon("Folder");
    setIconPickerOpen(false);
    setCreating(true);
  };

  const handleSubmitCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    const created = onCreateFolder(trimmed, newParentId, newIcon);
    onMoveToFolder(chatIds, created.id);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[90] flex items-end sm:items-center justify-center sm:p-4 bg-black/50 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={headingTitle}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md max-h-[86dvh] rounded-t-2xl sm:rounded-2xl border flex flex-col overflow-hidden pb-safe sm:pb-0"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-strong)",
          boxShadow: "var(--shadow-popover)",
        }}
      >
        <div className="pt-2.5 pb-1 flex justify-center sm:hidden shrink-0">
          <div className="w-10 h-1 rounded-full bg-[var(--border-strong)]" />
        </div>

        <div
          className="px-4 py-3 border-b flex items-start justify-between gap-3 shrink-0"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div className="min-w-0 flex items-start gap-2.5">
            <div
              className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5"
              style={{
                backgroundColor: "var(--accent-soft)",
                color: "var(--accent)",
              }}
            >
              <FolderInput className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2
                className="font-display text-sm font-semibold leading-tight"
                style={{ color: "var(--text-primary)" }}
              >
                {headingTitle}
              </h2>
              <p
                className="text-xs truncate mt-0.5"
                style={{ color: "var(--text-secondary)" }}
              >
                {subjectLabel}
                <span aria-hidden="true"> · </span>
                <span style={{ color: "var(--text-muted)" }}>
                  Currently in {currentFolderLabel}
                </span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close move modal"
            className="h-8 w-8 rounded-lg flex items-center justify-center transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
            style={{ color: "var(--text-muted)" }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div
          className="px-3.5 py-2.5 border-b shrink-0"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div
            className="h-9 px-3 rounded-lg border flex items-center gap-2"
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
              ref={searchInputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search folders..."
              aria-label="Search destination folders"
              className="flex-1 min-w-0 bg-transparent text-xs outline-none"
              style={{ color: "var(--text-primary)" }}
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Clear search"
                className="p-0.5 rounded hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                style={{ color: "var(--text-muted)" }}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-2 space-y-0.5">
          {showUnfiled && (
            <button
              type="button"
              onClick={() => handleSelectDestination(null)}
              className="w-full min-h-[40px] sm:min-h-[34px] px-2.5 py-1.5 rounded-lg flex items-center justify-between gap-2 text-left transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
              style={{
                color:
                  currentSharedFolderId === null
                    ? "var(--accent)"
                    : "var(--text-primary)",
              }}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Inbox
                  className="w-4 h-4 shrink-0"
                  style={{
                    color:
                      currentSharedFolderId === null
                        ? "var(--accent)"
                        : "var(--text-secondary)",
                  }}
                />
                <span className="text-xs font-medium truncate">
                  Unfiled (No folder)
                </span>
              </span>
              <span className="flex items-center gap-2 shrink-0">
                {currentSharedFolderId === null && (
                  <Check
                    className="w-3.5 h-3.5"
                    style={{ color: "var(--accent)" }}
                  />
                )}
                <span
                  className="text-[11px] font-mono tabular-nums min-w-[18px] text-right"
                  style={{
                    color:
                      currentSharedFolderId === null
                        ? "var(--accent)"
                        : "var(--text-muted)",
                  }}
                >
                  {unfiledCount}
                </span>
              </span>
            </button>
          )}

          {showUnfiled && filteredFolders.length > 0 && (
            <div
              className="my-1.5 border-t mx-1"
              style={{ borderColor: "var(--border-subtle)" }}
            />
          )}

          {filteredFolders.length === 0 ? (
            <div className="py-6 px-4 text-center space-y-2">
              <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                {folders.length === 0
                  ? "No folders yet."
                  : `No folders matching "${query.trim()}".`}
              </p>
              {!creating && (
                <button
                  type="button"
                  onClick={() => handleStartCreate(null)}
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-medium transition-colors cursor-pointer"
                  style={{
                    backgroundColor: "var(--accent-soft)",
                    color: "var(--accent)",
                  }}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>
                    {query.trim()
                      ? `Create "${query.trim()}" and move`
                      : "Create new folder"}
                  </span>
                </button>
              )}
            </div>
          ) : (
            filteredFolders.map(({ folder, depth, pathLabel }) => {
              const isCurrent = currentSharedFolderId === folder.id;
              const indentPx = trimmedQuery ? 0 : Math.min(depth, 5) * 16;
              const count = folderChatCounts.get(folder.id) ?? 0;

              return (
                <div
                  key={folder.id}
                  className="group flex items-center gap-1 rounded-lg transition-colors hover:bg-[var(--bg-surface-hover)]"
                >
                  <button
                    type="button"
                    onClick={() => handleSelectDestination(folder.id)}
                    style={{
                      paddingLeft: `${10 + indentPx}px`,
                      color: isCurrent
                        ? "var(--accent)"
                        : "var(--text-primary)",
                    }}
                    className="flex-1 min-w-0 min-h-[40px] sm:min-h-[34px] pr-2 py-1.5 flex items-center justify-between gap-2 text-left cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5 min-w-0 flex-1">
                      <DynamicIcon
                        name={folder.icon || "Folder"}
                        className="w-4 h-4 shrink-0"
                        style={{
                          color: isCurrent
                            ? "var(--accent)"
                            : "var(--text-secondary)",
                        }}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-xs font-medium">
                          {folder.name}
                        </span>
                        {trimmedQuery && pathLabel && (
                          <span
                            className="block truncate text-[10.5px]"
                            style={{ color: "var(--text-muted)" }}
                          >
                            {pathLabel}
                          </span>
                        )}
                      </span>
                    </span>

                    <span className="flex items-center gap-2 shrink-0">
                      {isCurrent && (
                        <Check
                          className="w-3.5 h-3.5"
                          style={{ color: "var(--accent)" }}
                        />
                      )}
                      <span
                        className="text-[11px] font-mono tabular-nums min-w-[18px] text-right"
                        style={{
                          color: isCurrent
                            ? "var(--accent)"
                            : "var(--text-muted)",
                        }}
                      >
                        {count}
                      </span>
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleStartCreate(folder.id);
                    }}
                    title={`Create sub-folder inside ${folder.name} & move`}
                    aria-label={`Create sub-folder inside ${folder.name}`}
                    className="mr-1.5 h-7 w-7 rounded-md flex items-center justify-center opacity-70 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100 transition-opacity hover:bg-[var(--bg-surface)] cursor-pointer shrink-0"
                    style={{ color: "var(--text-muted)" }}
                  >
                    <FolderPlus className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })
          )}
        </div>

        <div
          className="p-3 border-t shrink-0"
          style={{
            borderColor: "var(--border-subtle)",
            backgroundColor: "var(--bg-surface)",
          }}
        >
          {creating ? (
            <form onSubmit={handleSubmitCreate} className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span
                  className="text-xs font-medium"
                  style={{ color: "var(--text-secondary)" }}
                >
                  {newParentId
                    ? `New sub-folder in ${folderMap.get(newParentId)?.name ?? "Folder"}`
                    : "New Folder"}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setCreating(false);
                    setNewName("");
                  }}
                  className="text-[11px] hover:underline cursor-pointer"
                  style={{ color: "var(--text-muted)" }}
                >
                  Cancel
                </button>
              </div>

              <div className="flex items-center gap-2">
                <div className="relative shrink-0">
                  <button
                    type="button"
                    onClick={() => setIconPickerOpen((v) => !v)}
                    title="Choose folder icon"
                    aria-label="Choose folder icon"
                    className="h-9 w-9 rounded-lg border flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                    style={{
                      backgroundColor: "var(--bg-input)",
                      borderColor: "var(--border-strong)",
                      color: "var(--accent)",
                    }}
                  >
                    <DynamicIcon name={newIcon} className="w-4 h-4" />
                  </button>
                  <IconPickerPopover
                    open={iconPickerOpen}
                    onClose={() => setIconPickerOpen(false)}
                    value={newIcon}
                    onChange={setNewIcon}
                    title="Folder Icon"
                    align="left"
                  />
                </div>

                <input
                  ref={newNameInputRef}
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Folder name..."
                  className="flex-1 min-w-0 h-9 px-3 rounded-lg border text-xs outline-none"
                  style={{
                    backgroundColor: "var(--bg-input)",
                    borderColor: "var(--border-strong)",
                    color: "var(--text-primary)",
                  }}
                />
              </div>

              <div className="flex items-center gap-2">
                <select
                  value={newParentId ?? ""}
                  onChange={(e) => setNewParentId(e.target.value || null)}
                  aria-label="Parent folder"
                  className="flex-1 min-w-0 h-8 px-2.5 rounded-lg border text-xs outline-none cursor-pointer"
                  style={{
                    backgroundColor: "var(--bg-input)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-secondary)",
                  }}
                >
                  <option value="">Top-level folder</option>
                  {orderedFolders.map(({ folder, pathLabel }) => (
                    <option key={folder.id} value={folder.id}>
                      In {pathLabel ? `${pathLabel} / ${folder.name}` : folder.name}
                    </option>
                  ))}
                </select>

                <button
                  type="submit"
                  disabled={!newName.trim()}
                  className="h-8 px-3.5 rounded-lg text-xs font-semibold disabled:opacity-40 cursor-pointer shrink-0 whitespace-nowrap"
                  style={{
                    backgroundColor: "var(--accent)",
                    color: "var(--accent-fg)",
                  }}
                >
                  Create &amp; Move
                </button>
              </div>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => handleStartCreate(null)}
              className="w-full min-h-[38px] sm:min-h-[34px] px-3 rounded-lg border flex items-center justify-center gap-2 text-xs font-medium transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
            >
              <FolderPlus
                className="w-3.5 h-3.5"
                style={{ color: "var(--accent)" }}
              />
              <span>New Folder or Sub-folder</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
