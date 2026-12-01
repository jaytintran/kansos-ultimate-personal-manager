import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Check,
  ChevronDown,
  ChevronRight,
  Folder,
  FolderOpen,
  FolderPlus,
  Info,
  Layers,
  ListMusic,
  MonitorPlay,
  MoreHorizontal,
  Pencil,
  Pin,
  PinOff,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import {
  StackSlot,
  StreamFolder,
  StreamItem,
  StreamPlaylistFolder,
  StreamPreset,
} from "../../types";
import { DynamicIcon } from "../IconLibrary";
import { IconPickerPopover } from "../IconPicker";
import { getDescendantFolderIds } from "./StreamVaultSidebar";

export const DEFAULT_STREAMER_SIDEBAR_WIDTH = 252;
export const MIN_STREAMER_SIDEBAR_WIDTH = 200;
export const MAX_STREAMER_SIDEBAR_WIDTH = 380;

const EXPANDED_FOLDERS_KEY = "kanso_streamer_playlist_folders_expanded_v1";
const SECTIONS_COLLAPSED_KEY = "kanso_streamer_sidebar_sections_v1";
const PLAYLIST_DRAG_MIME = "application/x-kanso-stream-playlist-id";
const FOLDER_DRAG_MIME = "application/x-kanso-stream-playlist-folder-id";

interface StreamerLeftSidebarProps {
  sidebarWidth: number;
  isCollapsedDesktop: boolean;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onSidebarWidthChange: (width: number) => void;
  streams: StreamItem[];
  vaultFolders: StreamFolder[];
  presets: StreamPreset[];
  playlistFolders: StreamPlaylistFolder[];
  openPresetIds: string[];
  scratchTabOpen: boolean;
  activeTabKey: string | null;
  activeStreamIdSet: Set<string>;
  playingCountByTab: Record<string, number>;
  onOpenPlaylistTab: (presetId: string) => void;
  onOpenScratchMixTab: () => void;
  onCreatePlaylistTab: (folderId?: string | null) => void;
  onLayerPreset: (presetId: string) => void;
  onUpdatePreset: (
    presetId: string,
    patch: Partial<
      Pick<StreamPreset, "name" | "folderId" | "pinned" | "sortOrder">
    >,
  ) => void;
  onMovePlaylistToFolder: (presetId: string, folderId: string | null) => void;
  onDeletePreset: (presetId: string) => void;
  onAddPlaylistFolder: (
    name: string,
    parentId?: string | null,
    icon?: string,
  ) => StreamPlaylistFolder;
  onUpdatePlaylistFolder: (
    id: string,
    patch: Partial<StreamPlaylistFolder>,
  ) => void;
  onReorderPlaylistFolders: (
    draggedId: string,
    targetId: string,
    position: "before" | "after" | "inside",
  ) => void;
  onDeletePlaylistFolder: (id: string) => void;
  onStackStream: (streamId: string) => void;
  onEditStream?: (streamId: string) => void;
  onDeleteStream?: (streamId: string) => void;
}

function loadExpandedMap(): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(EXPANDED_FOLDERS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") return parsed;
    }
  } catch {
    // ignore
  }
  return {};
}

function loadSectionsCollapsed(): {
  pinned: boolean;
  folders: boolean;
  vault: boolean;
} {
  try {
    const raw = localStorage.getItem(SECTIONS_COLLAPSED_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        return {
          pinned: Boolean(parsed.pinned),
          folders: Boolean(parsed.folders),
          vault: Boolean(parsed.vault),
        };
      }
    }
  } catch {
    // ignore
  }
  return { pinned: false, folders: false, vault: false };
}

function comparePlaylistFolders(
  a: StreamPlaylistFolder,
  b: StreamPlaylistFolder,
): number {
  const ao =
    typeof a.sortOrder === "number" && Number.isFinite(a.sortOrder)
      ? a.sortOrder
      : null;
  const bo =
    typeof b.sortOrder === "number" && Number.isFinite(b.sortOrder)
      ? b.sortOrder
      : null;
  if (ao !== null && bo !== null && ao !== bo) return ao - bo;
  if (ao !== null && bo === null) return -1;
  if (ao === null && bo !== null) return 1;
  return a.name.localeCompare(b.name);
}

function comparePlaylists(a: StreamPreset, b: StreamPreset): number {
  const aOrder =
    typeof a.sortOrder === "number" && Number.isFinite(a.sortOrder)
      ? a.sortOrder
      : null;
  const bOrder =
    typeof b.sortOrder === "number" && Number.isFinite(b.sortOrder)
      ? b.sortOrder
      : null;
  if (aOrder !== null && bOrder !== null && aOrder !== bOrder) {
    return aOrder - bOrder;
  }
  if (aOrder !== null && bOrder === null) return -1;
  if (aOrder === null && bOrder !== null) return 1;
  return a.name.localeCompare(b.name);
}

function wouldCreateFolderCycle(
  draggedId: string,
  candidateParentId: string | null,
  folderById: Map<string, StreamPlaylistFolder>,
): boolean {
  let cursor = candidateParentId;
  const seen = new Set<string>();
  while (cursor && !seen.has(cursor)) {
    if (cursor === draggedId) return true;
    seen.add(cursor);
    cursor = folderById.get(cursor)?.parentId ?? null;
  }
  return false;
}

function buildVaultFolderOptions(
  folders: StreamFolder[],
): { id: string; label: string }[] {
  const byParent = new Map<string | null, StreamFolder[]>();
  const idSet = new Set(folders.map((f) => f.id));
  for (const f of folders) {
    const parentKey = f.parentId && idSet.has(f.parentId) ? f.parentId : null;
    const arr = byParent.get(parentKey) ?? [];
    arr.push(f);
    byParent.set(parentKey, arr);
  }
  const result: { id: string; label: string }[] = [];
  const visited = new Set<string>();
  const visit = (parentId: string | null, depth: number) => {
    const children = byParent.get(parentId) ?? [];
    for (const child of children) {
      if (visited.has(child.id)) continue;
      visited.add(child.id);
      const indent = depth === 0 ? "" : `${"\u00A0\u00A0".repeat(depth)}└ `;
      result.push({ id: child.id, label: `${indent}${child.name}` });
      visit(child.id, depth + 1);
    }
  };
  visit(null, 0);
  return result;
}

function resolvePlaylistEntries(
  preset: StreamPreset,
  streamById: Map<string, StreamItem>,
): { slot: StackSlot; stream: StreamItem | undefined }[] {
  if (Array.isArray(preset.slots) && preset.slots.length > 0) {
    return preset.slots.map((slot) => ({
      slot,
      stream: streamById.get(slot.streamId),
    }));
  }
  return preset.streamIds.map((streamId, idx) => ({
    slot: {
      slotId: `${preset.id}-${idx}`,
      streamId,
      volume: 100,
      muted: false,
      loopMode: "infinite",
      loopCount: 1,
    },
    stream: streamById.get(streamId),
  }));
}

interface SidebarContentProps extends StreamerLeftSidebarProps {
  isMobileDrawer: boolean;
}

const StreamerSidebarBody: React.FC<SidebarContentProps> = ({
  isMobileDrawer,
  onCloseMobile,
  streams,
  vaultFolders,
  presets,
  playlistFolders,
  openPresetIds,
  scratchTabOpen,
  activeTabKey,
  activeStreamIdSet,
  playingCountByTab,
  onOpenPlaylistTab,
  onOpenScratchMixTab,
  onCreatePlaylistTab,
  onLayerPreset,
  onUpdatePreset,
  onMovePlaylistToFolder,
  onDeletePreset,
  onAddPlaylistFolder,
  onUpdatePlaylistFolder,
  onReorderPlaylistFolders,
  onDeletePlaylistFolder,
  onStackStream,
  onEditStream,
  onDeleteStream,
}) => {
  const [searchQuery, setSearchQuery] = useState("");
  const [vaultFolderFilter, setVaultFolderFilter] = useState("all");
  const [brokenThumbs, setBrokenThumbs] = useState<Record<string, boolean>>({});
  const [sectionsCollapsed, setSectionsCollapsed] = useState(
    loadSectionsCollapsed,
  );
  const [expandedFolders, setExpandedFolders] =
    useState<Record<string, boolean>>(loadExpandedMap);

  // Create root folder / subfolder inline inputs
  const [creatingRootFolder, setCreatingRootFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");
  const [creatingSubfolderParentId, setCreatingSubfolderParentId] = useState<
    string | null
  >(null);
  const [newSubfolderName, setNewSubfolderName] = useState("");

  // Rename folder or playlist inline
  const [renamingFolderId, setRenamingFolderId] = useState<string | null>(null);
  const [renameFolderDraft, setRenameFolderDraft] = useState("");
  const [renamingPresetId, setRenamingPresetId] = useState<string | null>(null);
  const [renamePresetDraft, setRenamePresetDraft] = useState("");

  // Folder icon picker popover state
  const [iconPickerFolderId, setIconPickerFolderId] = useState<string | null>(
    null,
  );

  // Info button preview popover (ONLY via explicit "i" button, never hover)
  const [infoPreview, setInfoPreview] = useState<{
    presetId: string;
    rect: { top: number; left: number; right: number; bottom: number };
  } | null>(null);

  // Portal 3-dots / context menus
  const [openMenu, setOpenMenu] = useState<
    | { kind: "playlist"; presetId: string; x: number; y: number }
    | { kind: "folder"; folderId: string; x: number; y: number }
    | { kind: "vault"; streamId: string; x: number; y: number }
    | null
  >(null);
  const [moveFolderMenuOpen, setMoveFolderMenuOpen] = useState(false);

  // Drag & drop state for folders & playlists
  const dragFolderIdRef = useRef<string | null>(null);
  const dragPlaylistIdRef = useRef<string | null>(null);
  const [folderDropTarget, setFolderDropTarget] = useState<{
    folderId: string;
    mode: "before" | "after" | "inside";
  } | null>(null);
  const [playlistFolderDropId, setPlaylistFolderDropId] = useState<
    string | null
  >(null); // folderId or "__unfiled__"

  const toggleSection = (section: "pinned" | "folders" | "vault") => {
    setSectionsCollapsed((prev) => {
      const next = { ...prev, [section]: !prev[section] };
      try {
        localStorage.setItem(SECTIONS_COLLAPSED_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const toggleFolderExpand = (folderId: string) => {
    setExpandedFolders((prev) => {
      const currentlyExpanded = prev[folderId] ?? true;
      const next = { ...prev, [folderId]: !currentlyExpanded };
      try {
        localStorage.setItem(EXPANDED_FOLDERS_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  // Dismiss menus & info popover on outside click / Escape
  useEffect(() => {
    if (!openMenu && !infoPreview) return;
    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target?.closest('[data-streamer-sidebar-menu="true"]') ||
        target?.closest('[data-streamer-sidebar-menu-trigger="true"]') ||
        target?.closest('[data-streamer-info-popover="true"]') ||
        target?.closest('[data-streamer-info-trigger="true"]')
      ) {
        return;
      }
      setOpenMenu(null);
      setMoveFolderMenuOpen(false);
      setInfoPreview(null);
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpenMenu(null);
        setMoveFolderMenuOpen(false);
        setInfoPreview(null);
      }
    };
    window.addEventListener("mousedown", handlePointerDown);
    window.addEventListener("touchstart", handlePointerDown);
    window.addEventListener("keydown", handleEscape);
    return () => {
      window.removeEventListener("mousedown", handlePointerDown);
      window.removeEventListener("touchstart", handlePointerDown);
      window.removeEventListener("keydown", handleEscape);
    };
  }, [openMenu, infoPreview]);

  const clearDragState = () => {
    dragFolderIdRef.current = null;
    dragPlaylistIdRef.current = null;
    setFolderDropTarget(null);
    setPlaylistFolderDropId(null);
  };

  useEffect(() => {
    window.addEventListener("dragend", clearDragState);
    window.addEventListener("drop", clearDragState);
    return () => {
      window.removeEventListener("dragend", clearDragState);
      window.removeEventListener("drop", clearDragState);
    };
  }, []);

  const streamById = useMemo(() => {
    const map = new Map<string, StreamItem>();
    for (const s of streams) map.set(s.id, s);
    return map;
  }, [streams]);

  const openPresetSet = useMemo(() => new Set(openPresetIds), [openPresetIds]);

  const folderById = useMemo(() => {
    const map = new Map<string, StreamPlaylistFolder>();
    for (const f of playlistFolders) map.set(f.id, f);
    return map;
  }, [playlistFolders]);

  const foldersByParent = useMemo(() => {
    const map = new Map<string | null, StreamPlaylistFolder[]>();
    for (const f of playlistFolders) {
      const parentKey =
        f.parentId && folderById.has(f.parentId) ? f.parentId : null;
      const list = map.get(parentKey) ?? [];
      list.push(f);
      map.set(parentKey, list);
    }
    for (const [k, arr] of map.entries()) {
      map.set(k, [...arr].sort(comparePlaylistFolders));
    }
    return map;
  }, [playlistFolders, folderById]);

  const presetsByFolder = useMemo(() => {
    const map = new Map<string | null, StreamPreset[]>();
    for (const p of presets) {
      const fid = p.folderId && folderById.has(p.folderId) ? p.folderId : null;
      const arr = map.get(fid) ?? [];
      arr.push(p);
      map.set(fid, arr);
    }
    for (const [k, arr] of map.entries()) {
      map.set(k, [...arr].sort(comparePlaylists));
    }
    return map;
  }, [presets, folderById]);

  const pinnedPresets = useMemo(
    () => presets.filter((p) => Boolean(p.pinned)).sort(comparePlaylists),
    [presets],
  );

  const unfiledPresets = useMemo(
    () => presetsByFolder.get(null) ?? [],
    [presetsByFolder],
  );

  const vaultFolderOptions = useMemo(
    () => buildVaultFolderOptions(vaultFolders),
    [vaultFolders],
  );

  const activeVaultDescendants = useMemo(() => {
    if (vaultFolderFilter === "all") return null;
    return getDescendantFolderIds(vaultFolderFilter, vaultFolders);
  }, [vaultFolderFilter, vaultFolders]);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const matchingPlaylists = useMemo(() => {
    if (!normalizedQuery) return [];
    return [...presets]
      .filter((p) => {
        if (p.name.toLowerCase().includes(normalizedQuery)) return true;
        if (p.folderId) {
          const fname = folderById.get(p.folderId)?.name.toLowerCase() ?? "";
          if (fname.includes(normalizedQuery)) return true;
        }
        return false;
      })
      .sort(comparePlaylists);
  }, [normalizedQuery, presets, folderById]);

  const matchingVaultStreams = useMemo(() => {
    return streams.filter((s) => {
      if (!normalizedQuery && activeVaultDescendants) {
        const sFolders = s.folderIds ?? [];
        if (!sFolders.some((fid) => activeVaultDescendants.has(fid))) {
          return false;
        }
      }
      if (normalizedQuery) {
        const hay =
          `${s.customLabel} ${s.title} ${s.channel} ${s.category} ${(s.tags || []).join(" ")}`.toLowerCase();
        if (!hay.includes(normalizedQuery)) return false;
      }
      return true;
    });
  }, [streams, normalizedQuery, activeVaultDescendants]);

  const openPortalMenu = (
    e: React.MouseEvent<HTMLElement>,
    payload:
      | { kind: "playlist"; presetId: string }
      | { kind: "folder"; folderId: string }
      | { kind: "vault"; streamId: string },
  ) => {
    e.preventDefault();
    e.stopPropagation();
    setMoveFolderMenuOpen(false);
    const rect = e.currentTarget.getBoundingClientRect();
    const menuWidth = 192;
    const x = Math.max(
      8,
      Math.min(
        window.innerWidth - menuWidth - 8,
        e.clientX ? e.clientX : rect.left,
      ),
    );
    const y = Math.min(
      window.innerHeight - 200,
      e.clientY ? e.clientY : rect.bottom + 4,
    );
    setOpenMenu({ ...payload, x, y });
  };

  const handleOpenPlaylist = (presetId: string) => {
    setInfoPreview(null);
    onOpenPlaylistTab(presetId);
    if (isMobileDrawer) {
      onCloseMobile();
    }
  };

  const handleClickInfoButton = (
    e: React.MouseEvent<HTMLButtonElement>,
    presetId: string,
  ) => {
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    setInfoPreview((prev) =>
      prev?.presetId === presetId
        ? null
        : {
            presetId,
            rect: {
              top: rect.top,
              left: rect.left,
              right: rect.right,
              bottom: rect.bottom,
            },
          },
    );
  };

  const handleCommitNewRootFolder = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newFolderName.trim();
    if (!trimmed) return;
    onAddPlaylistFolder(trimmed, null);
    setNewFolderName("");
    setCreatingRootFolder(false);
  };

  const handleCommitNewSubfolder = (
    e: React.FormEvent,
    parentId: string,
  ) => {
    e.preventDefault();
    const trimmed = newSubfolderName.trim();
    if (!trimmed) return;
    onAddPlaylistFolder(trimmed, parentId);
    setExpandedFolders((prev) => ({ ...prev, [parentId]: true }));
    setNewSubfolderName("");
    setCreatingSubfolderParentId(null);
  };

  const renderPlaylistRow = (preset: StreamPreset, depth = 0) => {
    const isActiveTab = activeTabKey === preset.id;
    const isOpenTab = openPresetSet.has(preset.id);
    const playingCount = playingCountByTab[preset.id] || 0;
    const trackCount =
      preset.slots && preset.slots.length > 0
        ? preset.slots.length
        : preset.streamIds.length;
    const isRenaming = renamingPresetId === preset.id;
    const isInfoOpen = infoPreview?.presetId === preset.id;

    return (
      <div
        key={preset.id}
        draggable={!isRenaming}
        onDragStart={(e) => {
          if (isRenaming) {
            e.preventDefault();
            return;
          }
          e.dataTransfer.setData(PLAYLIST_DRAG_MIME, preset.id);
          e.dataTransfer.effectAllowed = "move";
          dragPlaylistIdRef.current = preset.id;
        }}
        onDragEnd={clearDragState}
        onContextMenu={(e) =>
          openPortalMenu(e, { kind: "playlist", presetId: preset.id })
        }
        style={{
          paddingLeft: `${8 + depth * 14}px`,
          backgroundColor: isActiveTab
            ? "var(--accent-soft)"
            : "transparent",
          borderColor: isActiveTab ? "var(--accent)" : "transparent",
        }}
        className={`group flex items-center gap-1.5 pr-1.5 py-1.5 rounded-lg border transition-colors ${
          isActiveTab
            ? ""
            : "hover:bg-[var(--bg-surface-hover)]"
        }`}
      >
        {isRenaming ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const trimmed = renamePresetDraft.trim();
              if (trimmed) {
                onUpdatePreset(preset.id, { name: trimmed });
              }
              setRenamingPresetId(null);
            }}
            className="flex-1 min-w-0 flex items-center gap-1"
          >
            <input
              type="text"
              value={renamePresetDraft}
              onChange={(e) => setRenamePresetDraft(e.target.value)}
              onBlur={() => {
                const trimmed = renamePresetDraft.trim();
                if (trimmed) {
                  onUpdatePreset(preset.id, { name: trimmed });
                }
                setRenamingPresetId(null);
              }}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  setRenamingPresetId(null);
                }
              }}
              autoFocus
              className="flex-1 min-w-0 h-6 px-1.5 rounded border text-xs outline-none"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--accent)",
                color: "var(--text-primary)",
              }}
            />
          </form>
        ) : (
          <button
            type="button"
            onClick={() => handleOpenPlaylist(preset.id)}
            className="flex-1 min-w-0 flex items-center gap-1.5 text-left cursor-pointer"
            title={
              isOpenTab
                ? `Switch to "${preset.name}" tab`
                : `Open "${preset.name}" as tab`
            }
          >
            {preset.pinned ? (
              <Pin
                className="w-3 h-3 shrink-0"
                style={{ color: "var(--accent)" }}
              />
            ) : (
              <ListMusic
                className="w-3.5 h-3.5 shrink-0"
                style={{
                  color: isActiveTab ? "var(--accent)" : "var(--text-muted)",
                }}
              />
            )}
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1 min-w-0">
                <span
                  className="text-xs font-medium truncate"
                  style={{
                    color: isActiveTab
                      ? "var(--accent)"
                      : "var(--text-primary)",
                  }}
                >
                  {preset.name}
                </span>
                {playingCount > 0 && (
                  <span
                    className="w-1.5 h-1.5 rounded-full shrink-0 animate-pulse"
                    style={{ backgroundColor: "var(--accent)" }}
                    title={`${playingCount} playing`}
                  />
                )}
              </div>
              <div
                className="text-[10px] font-mono tabular-nums truncate"
                style={{ color: "var(--text-muted)" }}
              >
                {[
                  `${trackCount} ${trackCount === 1 ? "track" : "tracks"}`,
                  isOpenTab && !isActiveTab ? "open" : "",
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </div>
            </div>
          </button>
        )}

        {!isRenaming && (
          <div className="flex items-center gap-0.5 shrink-0">
            {/* Explicit "i" Info Preview Trigger (NO hover preview) */}
            <button
              type="button"
              data-streamer-info-trigger="true"
              onClick={(e) => handleClickInfoButton(e, preset.id)}
              title="Preview tracks in playlist"
              aria-label={`Preview tracks in ${preset.name}`}
              aria-expanded={isInfoOpen}
              className={`h-6 w-6 rounded flex items-center justify-center transition-opacity hover:bg-[var(--bg-surface)] cursor-pointer ${
                isInfoOpen
                  ? "opacity-100"
                  : "opacity-75 lg:opacity-0 lg:group-hover:opacity-100 focus:opacity-100"
              }`}
              style={{
                color: isInfoOpen ? "var(--accent)" : "var(--text-muted)",
              }}
            >
              <Info className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              data-streamer-sidebar-menu-trigger="true"
              onClick={(e) =>
                openPortalMenu(e, { kind: "playlist", presetId: preset.id })
              }
              title="Playlist options"
              aria-label={`Options for ${preset.name}`}
              className="h-6 w-6 rounded flex items-center justify-center opacity-75 lg:opacity-0 lg:group-hover:opacity-100 focus:opacity-100 hover:bg-[var(--bg-surface)] cursor-pointer"
              style={{ color: "var(--text-muted)" }}
            >
              <MoreHorizontal className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>
    );
  };

  const renderFolderNode = (
    folder: StreamPlaylistFolder,
    depth = 0,
  ): React.ReactNode => {
    const childFolders = foldersByParent.get(folder.id) ?? [];
    const childPlaylists = presetsByFolder.get(folder.id) ?? [];
    const isExpanded = expandedFolders[folder.id] ?? true;
    const isRenaming = renamingFolderId === folder.id;
    const isDropTarget = folderDropTarget?.folderId === folder.id;
    const dropMode = isDropTarget ? folderDropTarget.mode : null;
    const isPlaylistDrop = playlistFolderDropId === folder.id;
    const totalHere = childPlaylists.length;

    return (
      <div key={folder.id} className="space-y-0.5">
        <div
          draggable={!isRenaming}
          onDragStart={(e) => {
            if (isRenaming) {
              e.preventDefault();
              return;
            }
            e.dataTransfer.setData(FOLDER_DRAG_MIME, folder.id);
            e.dataTransfer.effectAllowed = "move";
            dragFolderIdRef.current = folder.id;
          }}
          onDragEnd={clearDragState}
          onDragOver={(e) => {
            const types = Array.from(e.dataTransfer.types);
            if (types.includes(PLAYLIST_DRAG_MIME) || dragPlaylistIdRef.current) {
              e.preventDefault();
              e.dataTransfer.dropEffect = "move";
              setPlaylistFolderDropId(folder.id);
              return;
            }
            if (types.includes(FOLDER_DRAG_MIME) || dragFolderIdRef.current) {
              const draggedId = dragFolderIdRef.current;
              if (!draggedId || draggedId === folder.id) return;
              const rect = e.currentTarget.getBoundingClientRect();
              const relY = e.clientY - rect.top;
              const mode: "before" | "after" | "inside" =
                relY < rect.height * 0.25
                  ? "before"
                  : relY > rect.height * 0.75
                    ? "after"
                    : "inside";
              const candidateParent =
                mode === "inside" ? folder.id : (folder.parentId ?? null);
              if (wouldCreateFolderCycle(draggedId, candidateParent, folderById)) {
                return;
              }
              e.preventDefault();
              e.dataTransfer.dropEffect = "move";
              setFolderDropTarget({ folderId: folder.id, mode });
            }
          }}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node)) {
              setFolderDropTarget((prev) =>
                prev?.folderId === folder.id ? null : prev,
              );
              setPlaylistFolderDropId((prev) =>
                prev === folder.id ? null : prev,
              );
            }
          }}
          onDrop={(e) => {
            const types = Array.from(e.dataTransfer.types);
            if (types.includes(PLAYLIST_DRAG_MIME) || dragPlaylistIdRef.current) {
              const presetId =
                e.dataTransfer.getData(PLAYLIST_DRAG_MIME) ||
                dragPlaylistIdRef.current;
              clearDragState();
              if (presetId) {
                e.preventDefault();
                onMovePlaylistToFolder(presetId, folder.id);
                setExpandedFolders((prev) => ({ ...prev, [folder.id]: true }));
              }
              return;
            }
            if (types.includes(FOLDER_DRAG_MIME) || dragFolderIdRef.current) {
              const draggedId =
                e.dataTransfer.getData(FOLDER_DRAG_MIME) ||
                dragFolderIdRef.current;
              const rect = e.currentTarget.getBoundingClientRect();
              const relY = e.clientY - rect.top;
              const mode: "before" | "after" | "inside" =
                relY < rect.height * 0.25
                  ? "before"
                  : relY > rect.height * 0.75
                    ? "after"
                    : "inside";
              clearDragState();
              if (!draggedId || draggedId === folder.id) return;
              const candidateParent =
                mode === "inside" ? folder.id : (folder.parentId ?? null);
              if (wouldCreateFolderCycle(draggedId, candidateParent, folderById)) {
                return;
              }
              e.preventDefault();
              onReorderPlaylistFolders(draggedId, folder.id, mode);
              if (mode === "inside") {
                setExpandedFolders((prev) => ({ ...prev, [folder.id]: true }));
              }
            }
          }}
          onContextMenu={(e) =>
            openPortalMenu(e, { kind: "folder", folderId: folder.id })
          }
          style={{
            paddingLeft: `${6 + depth * 14}px`,
            backgroundColor:
              dropMode === "inside" || isPlaylistDrop
                ? "var(--accent-soft)"
                : "transparent",
          }}
          className="relative group flex items-center gap-1 pr-1.5 py-1 rounded-lg hover:bg-[var(--bg-surface-hover)] transition-colors"
        >
          {dropMode === "before" && (
            <div
              className="absolute -top-px left-2 right-2 h-0.5 rounded-full pointer-events-none z-10"
              style={{ backgroundColor: "var(--accent)" }}
            />
          )}
          {dropMode === "after" && (
            <div
              className="absolute -bottom-px left-2 right-2 h-0.5 rounded-full pointer-events-none z-10"
              style={{ backgroundColor: "var(--accent)" }}
            />
          )}

          <button
            type="button"
            onClick={() => toggleFolderExpand(folder.id)}
            className="h-5 w-5 rounded flex items-center justify-center shrink-0 hover:bg-[var(--bg-surface)] cursor-pointer"
            style={{ color: "var(--text-muted)" }}
            aria-label={isExpanded ? `Collapse ${folder.name}` : `Expand ${folder.name}`}
          >
            {isExpanded ? (
              <ChevronDown className="w-3 h-3" />
            ) : (
              <ChevronRight className="w-3 h-3" />
            )}
          </button>

          <div className="relative shrink-0">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setIconPickerFolderId((prev) =>
                  prev === folder.id ? null : folder.id,
                );
              }}
              title="Change folder icon"
              aria-label={`Change icon for ${folder.name}`}
              className="h-5 w-5 rounded flex items-center justify-center hover:bg-[var(--bg-surface)] cursor-pointer"
              style={{ color: "var(--accent)" }}
            >
              {folder.icon ? (
                <DynamicIcon name={folder.icon} className="w-3.5 h-3.5" />
              ) : isExpanded ? (
                <FolderOpen className="w-3.5 h-3.5" />
              ) : (
                <Folder className="w-3.5 h-3.5" />
              )}
            </button>
            <IconPickerPopover
              open={iconPickerFolderId === folder.id}
              onClose={() => setIconPickerFolderId(null)}
              value={folder.icon}
              onChange={(iconKey) =>
                onUpdatePlaylistFolder(folder.id, { icon: iconKey })
              }
              onClear={() =>
                onUpdatePlaylistFolder(folder.id, { icon: undefined })
              }
              allowClear
              title="Folder Icon"
            />
          </div>

          {isRenaming ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const trimmed = renameFolderDraft.trim();
                if (trimmed) {
                  onUpdatePlaylistFolder(folder.id, { name: trimmed });
                }
                setRenamingFolderId(null);
              }}
              className="flex-1 min-w-0"
            >
              <input
                type="text"
                value={renameFolderDraft}
                onChange={(e) => setRenameFolderDraft(e.target.value)}
                onBlur={() => {
                  const trimmed = renameFolderDraft.trim();
                  if (trimmed) {
                    onUpdatePlaylistFolder(folder.id, { name: trimmed });
                  }
                  setRenamingFolderId(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Escape") setRenamingFolderId(null);
                }}
                autoFocus
                className="w-full h-6 px-1.5 rounded border text-xs outline-none"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--accent)",
                  color: "var(--text-primary)",
                }}
              />
            </form>
          ) : (
            <button
              type="button"
              onClick={() => toggleFolderExpand(folder.id)}
              onDoubleClick={() => {
                setRenamingFolderId(folder.id);
                setRenameFolderDraft(folder.name);
              }}
              className="flex-1 min-w-0 flex items-center gap-1.5 text-left cursor-pointer"
            >
              <span
                className="text-xs font-semibold truncate"
                style={{ color: "var(--text-primary)" }}
              >
                {folder.name}
              </span>
              {totalHere > 0 && (
                <span
                  className="text-[10px] font-mono tabular-nums shrink-0"
                  style={{ color: "var(--text-muted)" }}
                >
                  {totalHere}
                </span>
              )}
            </button>
          )}

          {!isRenaming && (
            <button
              type="button"
              data-streamer-sidebar-menu-trigger="true"
              onClick={(e) =>
                openPortalMenu(e, { kind: "folder", folderId: folder.id })
              }
              title="Folder options"
              aria-label={`Folder options for ${folder.name}`}
              className="h-6 w-6 rounded flex items-center justify-center opacity-75 lg:opacity-0 lg:group-hover:opacity-100 focus:opacity-100 hover:bg-[var(--bg-surface)] shrink-0 cursor-pointer"
              style={{ color: "var(--text-muted)" }}
            >
              <MoreHorizontal className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Inline Subfolder Creation Input */}
        {creatingSubfolderParentId === folder.id && (
          <form
            onSubmit={(e) => handleCommitNewSubfolder(e, folder.id)}
            style={{ paddingLeft: `${20 + depth * 14}px` }}
            className="flex items-center gap-1 pr-1.5 py-1"
          >
            <input
              type="text"
              value={newSubfolderName}
              onChange={(e) => setNewSubfolderName(e.target.value)}
              placeholder="Subfolder name..."
              autoFocus
              className="flex-1 min-w-0 h-7 px-2 rounded-lg border text-xs outline-none"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--accent)",
                color: "var(--text-primary)",
              }}
            />
            <button
              type="submit"
              className="h-7 w-7 rounded-lg flex items-center justify-center shrink-0 cursor-pointer"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-fg)",
              }}
              aria-label="Create subfolder"
            >
              <Check className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setCreatingSubfolderParentId(null);
                setNewSubfolderName("");
              }}
              className="h-7 w-7 rounded-lg border flex items-center justify-center shrink-0 cursor-pointer"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-muted)",
              }}
              aria-label="Cancel subfolder"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </form>
        )}

        {isExpanded && (
          <div className="space-y-0.5">
            {childFolders.map((sub) => renderFolderNode(sub, depth + 1))}
            {childPlaylists.map((preset) => renderPlaylistRow(preset, depth + 1))}
          </div>
        )}
      </div>
    );
  };

  const renderVaultRow = (stream: StreamItem) => {
    const alreadyStacked = activeStreamIdSet.has(stream.id);
    const displayTitle = stream.customLabel || stream.title;

    return (
      <div
        key={stream.id}
        className="group rounded-lg p-1.5 flex items-center gap-2 transition-colors hover:bg-[var(--bg-surface-hover)]"
      >
        <button
          type="button"
          onClick={() => onStackStream(stream.id)}
          className="flex-1 min-w-0 flex items-center gap-2 text-left cursor-pointer"
          title={
            alreadyStacked
              ? `Add another layer of "${displayTitle}" to active tab`
              : `Add "${displayTitle}" to active tab`
          }
        >
          <div
            className="w-10 h-7 rounded overflow-hidden shrink-0 border"
            style={{
              backgroundColor: "var(--bg-surface-subtle)",
              borderColor: "var(--border-subtle)",
            }}
          >
            {!brokenThumbs[stream.id] ? (
              <img
                src={stream.thumbnailUrl}
                alt={displayTitle}
                referrerPolicy="no-referrer"
                onError={() =>
                  setBrokenThumbs((prev) => ({ ...prev, [stream.id]: true }))
                }
                className="w-full h-full object-cover"
              />
            ) : (
              <div
                className="w-full h-full flex items-center justify-center"
                style={{ color: "var(--text-muted)" }}
              >
                <MonitorPlay className="w-3.5 h-3.5" />
              </div>
            )}
          </div>

          <div className="min-w-0 flex-1">
            <div
              className="text-xs font-medium truncate"
              style={{
                color: alreadyStacked ? "var(--accent)" : "var(--text-primary)",
              }}
            >
              {displayTitle}
            </div>
            <div
              className="text-[10px] truncate"
              style={{ color: "var(--text-muted)" }}
            >
              {[stream.channel || "YouTube", stream.category]
                .filter(Boolean)
                .join(" · ")}
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onStackStream(stream.id)}
          className="h-6 px-1.5 rounded-md border text-[10px] font-semibold inline-flex items-center gap-0.5 whitespace-nowrap shrink-0 transition-colors hover:bg-[var(--bg-surface)] cursor-pointer"
          style={{
            backgroundColor: alreadyStacked
              ? "var(--accent-soft)"
              : "var(--bg-surface-subtle)",
            borderColor: alreadyStacked
              ? "var(--accent)"
              : "var(--border-subtle)",
            color: alreadyStacked ? "var(--accent)" : "var(--text-secondary)",
          }}
          title={alreadyStacked ? "Add layer to active tab" : "Add to active tab"}
        >
          <Plus className="w-3 h-3" />
          <span>{alreadyStacked ? "Layer" : "Add"}</span>
        </button>

        {(onEditStream || onDeleteStream) && (
          <button
            type="button"
            data-streamer-sidebar-menu-trigger="true"
            onClick={(e) =>
              openPortalMenu(e, { kind: "vault", streamId: stream.id })
            }
            className="h-6 w-6 rounded flex items-center justify-center shrink-0 opacity-75 lg:opacity-0 lg:group-hover:opacity-100 focus:opacity-100 hover:bg-[var(--bg-surface)] cursor-pointer"
            style={{ color: "var(--text-muted)" }}
            title="Stream actions"
            aria-label={`Actions for ${displayTitle}`}
          >
            <MoreHorizontal className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    );
  };

  const infoPreset = useMemo(
    () =>
      infoPreview
        ? presets.find((p) => p.id === infoPreview.presetId) ?? null
        : null,
    [infoPreview, presets],
  );

  const folderFlatOptions = useMemo(() => {
    const out: { id: string; label: string }[] = [];
    const visit = (parentId: string | null, depth: number) => {
      const children = foldersByParent.get(parentId) ?? [];
      for (const child of children) {
        const prefix = depth === 0 ? "" : `${"\u00A0\u00A0".repeat(depth)}└ `;
        out.push({ id: child.id, label: `${prefix}${child.name}` });
        visit(child.id, depth + 1);
      }
    };
    visit(null, 0);
    return out;
  }, [foldersByParent]);

  return (
    <div
      className="flex flex-col h-full overflow-hidden"
      style={{ backgroundColor: "var(--bg-surface)" }}
    >
      {/* Mobile Full-Screen Modal Header (X button to close) */}
      {isMobileDrawer && (
        <div
          className="h-12 px-3.5 flex items-center justify-between gap-2 border-b shrink-0"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <span
            className="text-xs font-semibold tracking-wide uppercase"
            style={{ color: "var(--text-muted)" }}
          >
            Playlists &amp; Vault
          </span>
          <button
            type="button"
            onClick={onCloseMobile}
            className="h-8 w-8 rounded-lg flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer"
            style={{ color: "var(--text-muted)" }}
            aria-label="Close sidebar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Top Unified Search Bar */}
      <div
        className="p-2.5 border-b shrink-0"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        <div className="relative">
          <Search
            className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
            style={{ color: "var(--text-muted)" }}
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search playlists & Vault..."
            className="w-full h-8 pl-8 pr-7 rounded-lg border text-xs outline-none"
            style={{
              backgroundColor: "var(--bg-surface-subtle)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
            }}
            aria-label="Search playlists and Vault streams"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="h-6 w-6 rounded flex items-center justify-center absolute right-1 top-1/2 -translate-y-1/2 hover:bg-[var(--bg-surface)] cursor-pointer"
              style={{ color: "var(--text-muted)" }}
              aria-label="Clear search"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      {/* Scrollable Tree & Quick-Access Body */}
      <div className="flex-1 overflow-y-auto p-2.5 space-y-4">
        {normalizedQuery ? (
          /* Unified Search Results: Grouped into Playlists & Vault Streams */
          <div className="space-y-4">
            <section className="space-y-1">
              <div className="px-1.5 flex items-center justify-between">
                <span
                  className="text-[11px] font-semibold uppercase tracking-wider"
                  style={{ color: "var(--text-muted)" }}
                >
                  Playlists
                </span>
                <span
                  className="text-[11px] font-mono tabular-nums"
                  style={{ color: "var(--text-muted)" }}
                >
                  {matchingPlaylists.length}
                </span>
              </div>
              {matchingPlaylists.length === 0 ? (
                <div
                  className="px-2 py-2 text-[11px]"
                  style={{ color: "var(--text-muted)" }}
                >
                  No matching playlists.
                </div>
              ) : (
                <div className="space-y-0.5">
                  {matchingPlaylists.map((p) => renderPlaylistRow(p, 0))}
                </div>
              )}
            </section>

            <section
              className="pt-3 border-t space-y-1"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <div className="px-1.5 flex items-center justify-between">
                <span
                  className="text-[11px] font-semibold uppercase tracking-wider"
                  style={{ color: "var(--text-muted)" }}
                >
                  Vault Streams
                </span>
                <span
                  className="text-[11px] font-mono tabular-nums"
                  style={{ color: "var(--text-muted)" }}
                >
                  {matchingVaultStreams.length}
                </span>
              </div>
              {matchingVaultStreams.length === 0 ? (
                <div
                  className="px-2 py-2 text-[11px]"
                  style={{ color: "var(--text-muted)" }}
                >
                  No matching streams in Vault.
                </div>
              ) : (
                <div className="space-y-0.5">
                  {matchingVaultStreams.map(renderVaultRow)}
                </div>
              )}
            </section>
          </div>
        ) : (
          /* Standard 3 Sections: Pinned Playlists, Playlist Folder Tree, Vault Quick-Access */
          <>
            {/* Quick Scratch Mix Tab Shortcut */}
            <div>
              <button
                type="button"
                onClick={() => {
                  onOpenScratchMixTab();
                  if (isMobileDrawer) onCloseMobile();
                }}
                className="w-full px-2 py-1.5 rounded-lg border flex items-center justify-between gap-2 text-xs transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                style={{
                  backgroundColor:
                    activeTabKey === "scratch"
                      ? "var(--accent-soft)"
                      : "var(--bg-surface-subtle)",
                  borderColor:
                    activeTabKey === "scratch"
                      ? "var(--accent)"
                      : "var(--border-subtle)",
                  color:
                    activeTabKey === "scratch"
                      ? "var(--accent)"
                      : "var(--text-secondary)",
                }}
              >
                <span className="inline-flex items-center gap-1.5 font-medium truncate">
                  <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Scratch Mix</span>
                </span>
                <span
                  className="text-[10px] font-mono tabular-nums shrink-0"
                  style={{ color: "var(--text-muted)" }}
                >
                  {scratchTabOpen ? "Open" : "Temp"}
                </span>
              </button>
            </div>

            {/* Section 1: Pinned Playlists */}
            <section className="space-y-1">
              <button
                type="button"
                onClick={() => toggleSection("pinned")}
                className="w-full px-1 py-0.5 flex items-center justify-between text-left cursor-pointer group"
              >
                <span
                  className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider"
                  style={{ color: "var(--text-muted)" }}
                >
                  {sectionsCollapsed.pinned ? (
                    <ChevronRight className="w-3 h-3" />
                  ) : (
                    <ChevronDown className="w-3 h-3" />
                  )}
                  <span>Pinned</span>
                </span>
                <span
                  className="text-[11px] font-mono tabular-nums"
                  style={{ color: "var(--text-muted)" }}
                >
                  {pinnedPresets.length}
                </span>
              </button>

              {!sectionsCollapsed.pinned &&
                (pinnedPresets.length === 0 ? (
                  <div
                    className="px-2 py-1.5 text-[11px]"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Pin playlists for quick access.
                  </div>
                ) : (
                  <div className="space-y-0.5">
                    {pinnedPresets.map((p) => renderPlaylistRow(p, 0))}
                  </div>
                ))}
            </section>

            {/* Section 2: Playlist Folder Tree + Unfiled */}
            <section
              className="pt-2.5 border-t space-y-1.5"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <div className="px-1 flex items-center justify-between gap-1">
                <button
                  type="button"
                  onClick={() => toggleSection("folders")}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider cursor-pointer"
                  style={{ color: "var(--text-muted)" }}
                >
                  {sectionsCollapsed.folders ? (
                    <ChevronRight className="w-3 h-3" />
                  ) : (
                    <ChevronDown className="w-3 h-3" />
                  )}
                  <span>Playlists</span>
                </button>

                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      setCreatingRootFolder((v) => !v);
                      setNewFolderName("");
                    }}
                    title="New playlist folder"
                    aria-label="New playlist folder"
                    className="h-6 w-6 rounded flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                    style={{ color: "var(--text-muted)" }}
                  >
                    <FolderPlus className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onCreatePlaylistTab(null);
                      if (isMobileDrawer) onCloseMobile();
                    }}
                    title="New playlist tab"
                    aria-label="New playlist tab"
                    className="h-6 w-6 rounded flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                    style={{ color: "var(--text-muted)" }}
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {creatingRootFolder && (
                <form
                  onSubmit={handleCommitNewRootFolder}
                  className="flex items-center gap-1 px-1"
                >
                  <input
                    type="text"
                    value={newFolderName}
                    onChange={(e) => setNewFolderName(e.target.value)}
                    placeholder="Folder name..."
                    autoFocus
                    className="flex-1 min-w-0 h-7 px-2 rounded-lg border text-xs outline-none"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--accent)",
                      color: "var(--text-primary)",
                    }}
                  />
                  <button
                    type="submit"
                    className="h-7 w-7 rounded-lg flex items-center justify-center shrink-0 cursor-pointer"
                    style={{
                      backgroundColor: "var(--accent)",
                      color: "var(--accent-fg)",
                    }}
                    aria-label="Save folder"
                  >
                    <Check className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCreatingRootFolder(false);
                      setNewFolderName("");
                    }}
                    className="h-7 w-7 rounded-lg border flex items-center justify-center shrink-0 cursor-pointer"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-muted)",
                    }}
                    aria-label="Cancel folder"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </form>
              )}

              {!sectionsCollapsed.folders && (
                <div className="space-y-1">
                  {/* Nested Playlist Folders */}
                  {(foldersByParent.get(null) ?? []).map((folder) =>
                    renderFolderNode(folder, 0),
                  )}

                  {/* Unfiled Playlists Drop Zone */}
                  <div
                    onDragOver={(e) => {
                      const types = Array.from(e.dataTransfer.types);
                      if (
                        types.includes(PLAYLIST_DRAG_MIME) ||
                        dragPlaylistIdRef.current
                      ) {
                        e.preventDefault();
                        e.dataTransfer.dropEffect = "move";
                        setPlaylistFolderDropId("__unfiled__");
                      }
                    }}
                    onDragLeave={(e) => {
                      if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                        setPlaylistFolderDropId((prev) =>
                          prev === "__unfiled__" ? null : prev,
                        );
                      }
                    }}
                    onDrop={(e) => {
                      const types = Array.from(e.dataTransfer.types);
                      if (
                        types.includes(PLAYLIST_DRAG_MIME) ||
                        dragPlaylistIdRef.current
                      ) {
                        const presetId =
                          e.dataTransfer.getData(PLAYLIST_DRAG_MIME) ||
                          dragPlaylistIdRef.current;
                        clearDragState();
                        if (presetId) {
                          e.preventDefault();
                          onMovePlaylistToFolder(presetId, null);
                        }
                      }
                    }}
                    className="space-y-0.5 rounded-lg"
                    style={{
                      backgroundColor:
                        playlistFolderDropId === "__unfiled__"
                          ? "var(--accent-soft)"
                          : "transparent",
                    }}
                  >
                    {playlistFolders.length > 0 &&
                      (unfiledPresets.length > 0 ||
                        playlistFolderDropId === "__unfiled__") && (
                        <div
                          className="px-2 pt-1.5 text-[10px] font-semibold uppercase tracking-wider"
                          style={{ color: "var(--text-muted)" }}
                        >
                          Unfiled
                        </div>
                      )}
                    {unfiledPresets.map((p) => renderPlaylistRow(p, 0))}
                  </div>

                  {presets.length === 0 && playlistFolders.length === 0 && (
                    <div
                      className="px-2 py-2 text-[11px]"
                      style={{ color: "var(--text-muted)" }}
                    >
                      No playlists yet. Click + above to create one.
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* Section 3: Vault Quick-Access */}
            <section
              className="pt-2.5 border-t space-y-2"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <div className="px-1 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => toggleSection("vault")}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider cursor-pointer"
                  style={{ color: "var(--text-muted)" }}
                >
                  {sectionsCollapsed.vault ? (
                    <ChevronRight className="w-3 h-3" />
                  ) : (
                    <ChevronDown className="w-3 h-3" />
                  )}
                  <span>Vault</span>
                </button>
                <span
                  className="text-[11px] font-mono tabular-nums"
                  style={{ color: "var(--text-muted)" }}
                >
                  {matchingVaultStreams.length}
                </span>
              </div>

              {!sectionsCollapsed.vault && (
                <>
                  <select
                    value={vaultFolderFilter}
                    onChange={(e) => setVaultFolderFilter(e.target.value)}
                    className="w-full h-7 px-2 rounded-lg border text-[11px] font-medium outline-none"
                    style={{
                      backgroundColor: "var(--bg-surface-subtle)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-secondary)",
                    }}
                    aria-label="Filter Vault quick-access by folder"
                  >
                    <option value="all">All Vault Folders</option>
                    {vaultFolderOptions.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>

                  {matchingVaultStreams.length === 0 ? (
                    <div
                      className="px-2 py-2 text-[11px]"
                      style={{ color: "var(--text-muted)" }}
                    >
                      No tracks in this Vault view.
                    </div>
                  ) : (
                    <div className="space-y-0.5">
                      {matchingVaultStreams.map(renderVaultRow)}
                    </div>
                  )}
                </>
              )}
            </section>
          </>
        )}
      </div>

      {/* Portal: Explicit "i" Info Preview Popover (NOT triggered on hover) */}
      {infoPreset &&
        infoPreview &&
        typeof document !== "undefined" &&
        createPortal(
          (() => {
            const entries = resolvePlaylistEntries(infoPreset, streamById);
            const shown = entries.slice(0, 8);
            const overflowCount = Math.max(0, entries.length - shown.length);
            const popoverWidth = 272;
            const preferredRight = infoPreview.rect.right + 10;
            const left =
              preferredRight + popoverWidth <= window.innerWidth - 12
                ? preferredRight
                : Math.max(12, infoPreview.rect.left - popoverWidth - 10);
            const estimatedHeight =
              96 + shown.length * 36 + (overflowCount > 0 ? 22 : 0);
            const top = Math.max(
              12,
              Math.min(
                window.innerHeight - estimatedHeight - 12,
                infoPreview.rect.top - 8,
              ),
            );

            return (
              <div
                data-streamer-info-popover="true"
                role="dialog"
                aria-label={`Preview of ${infoPreset.name}`}
                className="fixed z-[90] w-[272px] rounded-xl border p-3 space-y-2"
                style={{
                  top,
                  left,
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--border-strong)",
                  boxShadow: "var(--shadow-popover)",
                }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 space-y-0.5">
                    <div
                      className="text-xs font-semibold truncate"
                      style={{ color: "var(--text-primary)" }}
                    >
                      {infoPreset.name}
                    </div>
                    <div
                      className="text-[11px] font-mono tabular-nums truncate"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {[
                        `${entries.length} ${
                          entries.length === 1 ? "track" : "tracks"
                        }`,
                        infoPreset.viewMode || "grid",
                        infoPreset.playerMode || "clean",
                      ].join(" · ")}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setInfoPreview(null)}
                    className="h-6 w-6 rounded flex items-center justify-center shrink-0 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                    style={{ color: "var(--text-muted)" }}
                    aria-label="Close playlist preview"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                {shown.length === 0 ? (
                  <div
                    className="text-[11px] py-1"
                    style={{ color: "var(--text-muted)" }}
                  >
                    No tracks in this playlist yet.
                  </div>
                ) : (
                  <div
                    className="space-y-1.5 pt-1.5 border-t"
                    style={{ borderColor: "var(--border-subtle)" }}
                  >
                    {shown.map(({ slot, stream }, i) => {
                      const title = stream
                        ? stream.customLabel || stream.title
                        : "Removed track";
                      const loopLabel =
                        slot.loopMode === "count" ? `×${slot.loopCount}` : "∞";
                      return (
                        <div
                          key={`${slot.slotId}-${i}`}
                          className="flex items-center gap-2"
                        >
                          <div
                            className="w-8 h-6 rounded overflow-hidden shrink-0 border flex items-center justify-center"
                            style={{
                              backgroundColor: "var(--bg-surface-subtle)",
                              borderColor: "var(--border-subtle)",
                            }}
                          >
                            {stream && !brokenThumbs[stream.id] ? (
                              <img
                                src={stream.thumbnailUrl}
                                alt=""
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <MonitorPlay
                                className="w-3 h-3"
                                style={{ color: "var(--text-muted)" }}
                              />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div
                              className="text-[11px] font-medium truncate"
                              style={{
                                color: stream
                                  ? "var(--text-primary)"
                                  : "var(--text-muted)",
                              }}
                            >
                              {title}
                            </div>
                          </div>
                          <div
                            className="flex items-center gap-1 text-[10px] font-mono tabular-nums shrink-0"
                            style={{ color: "var(--text-muted)" }}
                          >
                            {slot.muted ? (
                              <VolumeX
                                className="w-3 h-3"
                                style={{ color: "var(--danger)" }}
                              />
                            ) : (
                              <Volume2 className="w-3 h-3" />
                            )}
                            <span>
                              {slot.muted ? "Muted" : `${slot.volume}%`}
                            </span>
                            <span>· {loopLabel}</span>
                          </div>
                        </div>
                      );
                    })}
                    {overflowCount > 0 && (
                      <div
                        className="text-[10px] font-mono tabular-nums pt-0.5"
                        style={{ color: "var(--text-muted)" }}
                      >
                        +{overflowCount} more{" "}
                        {overflowCount === 1 ? "track" : "tracks"}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })(),
          document.body,
        )}

      {/* Portal: Context / 3-Dots Menu */}
      {openMenu &&
        typeof document !== "undefined" &&
        createPortal(
          (() => {
            if (openMenu.kind === "playlist") {
              const preset = presets.find((p) => p.id === openMenu.presetId);
              if (!preset) return null;
              const isPinned = Boolean(preset.pinned);

              return (
                <div
                  data-streamer-sidebar-menu="true"
                  className="fixed z-[95] w-48 rounded-xl border p-1 space-y-0.5"
                  style={{
                    top: openMenu.y,
                    left: openMenu.x,
                    backgroundColor: "var(--bg-elevated)",
                    borderColor: "var(--border-strong)",
                    boxShadow: "var(--shadow-popover)",
                  }}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenu(null);
                      handleOpenPlaylist(preset.id);
                    }}
                    className="w-full px-2.5 py-1.5 rounded-lg text-left text-xs font-medium inline-flex items-center gap-2 hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                    style={{ color: "var(--text-primary)" }}
                  >
                    <ListMusic
                      className="w-3.5 h-3.5"
                      style={{ color: "var(--accent)" }}
                    />
                    <span>Open as Tab</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenu(null);
                      onLayerPreset(preset.id);
                      if (isMobileDrawer) onCloseMobile();
                    }}
                    className="w-full px-2.5 py-1.5 rounded-lg text-left text-xs font-medium inline-flex items-center gap-2 hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                    style={{ color: "var(--text-primary)" }}
                  >
                    <Layers
                      className="w-3.5 h-3.5"
                      style={{ color: "var(--text-muted)" }}
                    />
                    <span>Layer onto Active Tab</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onUpdatePreset(preset.id, { pinned: !isPinned });
                      setOpenMenu(null);
                    }}
                    className="w-full px-2.5 py-1.5 rounded-lg text-left text-xs font-medium inline-flex items-center gap-2 hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                    style={{ color: "var(--text-primary)" }}
                  >
                    {isPinned ? (
                      <PinOff
                        className="w-3.5 h-3.5"
                        style={{ color: "var(--text-muted)" }}
                      />
                    ) : (
                      <Pin
                        className="w-3.5 h-3.5"
                        style={{ color: "var(--accent)" }}
                      />
                    )}
                    <span>{isPinned ? "Unpin" : "Pin"}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenu(null);
                      setRenamingPresetId(preset.id);
                      setRenamePresetDraft(preset.name);
                    }}
                    className="w-full px-2.5 py-1.5 rounded-lg text-left text-xs font-medium inline-flex items-center gap-2 hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                    style={{ color: "var(--text-primary)" }}
                  >
                    <Pencil
                      className="w-3.5 h-3.5"
                      style={{ color: "var(--text-muted)" }}
                    />
                    <span>Rename</span>
                  </button>

                  {/* Move to Folder toggle */}
                  <button
                    type="button"
                    onClick={() => setMoveFolderMenuOpen((v) => !v)}
                    className="w-full px-2.5 py-1.5 rounded-lg text-left text-xs font-medium flex items-center justify-between gap-2 hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                    style={{ color: "var(--text-primary)" }}
                  >
                    <span className="inline-flex items-center gap-2">
                      <Folder
                        className="w-3.5 h-3.5"
                        style={{ color: "var(--text-muted)" }}
                      />
                      <span>Move to Folder</span>
                    </span>
                    <ChevronRight className="w-3 h-3 opacity-60" />
                  </button>

                  {moveFolderMenuOpen && (
                    <div
                      className="mx-1 my-1 rounded-lg border p-1 max-h-36 overflow-y-auto space-y-0.5"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onMovePlaylistToFolder(preset.id, null);
                          setOpenMenu(null);
                          setMoveFolderMenuOpen(false);
                        }}
                        className="w-full px-2 py-1 rounded text-left text-[11px] hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                        style={{
                          color: !preset.folderId
                            ? "var(--accent)"
                            : "var(--text-secondary)",
                        }}
                      >
                        Unfiled
                      </button>
                      {folderFlatOptions.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            onMovePlaylistToFolder(preset.id, opt.id);
                            setOpenMenu(null);
                            setMoveFolderMenuOpen(false);
                          }}
                          className="w-full px-2 py-1 rounded text-left text-[11px] truncate hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                          style={{
                            color:
                              preset.folderId === opt.id
                                ? "var(--accent)"
                                : "var(--text-primary)",
                          }}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  )}

                  <div
                    className="my-0.5 border-t"
                    style={{ borderColor: "var(--border-subtle)" }}
                  />

                  <button
                    type="button"
                    onClick={() => {
                      onDeletePreset(preset.id);
                      setOpenMenu(null);
                    }}
                    className="w-full px-2.5 py-1.5 rounded-lg text-left text-xs font-medium inline-flex items-center gap-2 hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                    style={{ color: "var(--danger)" }}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete Playlist</span>
                  </button>
                </div>
              );
            }

            if (openMenu.kind === "folder") {
              const folder = folderById.get(openMenu.folderId);
              if (!folder) return null;

              return (
                <div
                  data-streamer-sidebar-menu="true"
                  className="fixed z-[95] w-48 rounded-xl border p-1 space-y-0.5"
                  style={{
                    top: openMenu.y,
                    left: openMenu.x,
                    backgroundColor: "var(--bg-elevated)",
                    borderColor: "var(--border-strong)",
                    boxShadow: "var(--shadow-popover)",
                  }}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenu(null);
                      onCreatePlaylistTab(folder.id);
                      if (isMobileDrawer) onCloseMobile();
                    }}
                    className="w-full px-2.5 py-1.5 rounded-lg text-left text-xs font-medium inline-flex items-center gap-2 hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                    style={{ color: "var(--text-primary)" }}
                  >
                    <Plus
                      className="w-3.5 h-3.5"
                      style={{ color: "var(--accent)" }}
                    />
                    <span>New Playlist Here</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenu(null);
                      setExpandedFolders((prev) => ({
                        ...prev,
                        [folder.id]: true,
                      }));
                      setCreatingSubfolderParentId(folder.id);
                      setNewSubfolderName("");
                    }}
                    className="w-full px-2.5 py-1.5 rounded-lg text-left text-xs font-medium inline-flex items-center gap-2 hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                    style={{ color: "var(--text-primary)" }}
                  >
                    <FolderPlus
                      className="w-3.5 h-3.5"
                      style={{ color: "var(--text-muted)" }}
                    />
                    <span>New Subfolder</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenu(null);
                      setRenamingFolderId(folder.id);
                      setRenameFolderDraft(folder.name);
                    }}
                    className="w-full px-2.5 py-1.5 rounded-lg text-left text-xs font-medium inline-flex items-center gap-2 hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                    style={{ color: "var(--text-primary)" }}
                  >
                    <Pencil
                      className="w-3.5 h-3.5"
                      style={{ color: "var(--text-muted)" }}
                    />
                    <span>Rename Folder</span>
                  </button>
                  <div
                    className="my-0.5 border-t"
                    style={{ borderColor: "var(--border-subtle)" }}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenu(null);
                      onDeletePlaylistFolder(folder.id);
                    }}
                    className="w-full px-2.5 py-1.5 rounded-lg text-left text-xs font-medium inline-flex items-center gap-2 hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                    style={{ color: "var(--danger)" }}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete Folder</span>
                  </button>
                </div>
              );
            }

            const stream = streamById.get(openMenu.streamId);
            if (!stream) return null;
            return (
              <div
                data-streamer-sidebar-menu="true"
                className="fixed z-[95] w-40 rounded-xl border p-1 space-y-0.5"
                style={{
                  top: openMenu.y,
                  left: openMenu.x,
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--border-strong)",
                  boxShadow: "var(--shadow-popover)",
                }}
              >
                {onEditStream && (
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenu(null);
                      onEditStream(stream.id);
                    }}
                    className="w-full px-2.5 py-1.5 rounded-lg text-left text-xs font-medium inline-flex items-center gap-2 hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                    style={{ color: "var(--text-primary)" }}
                  >
                    <Pencil
                      className="w-3.5 h-3.5"
                      style={{ color: "var(--text-muted)" }}
                    />
                    <span>Edit Stream</span>
                  </button>
                )}
                {onDeleteStream && (
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenu(null);
                      onDeleteStream(stream.id);
                    }}
                    className="w-full px-2.5 py-1.5 rounded-lg text-left text-xs font-medium inline-flex items-center gap-2 hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                    style={{ color: "var(--danger)" }}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete Stream</span>
                  </button>
                )}
              </div>
            );
          })(),
          document.body,
        )}
    </div>
  );
};

export const StreamerLeftSidebar: React.FC<StreamerLeftSidebarProps> = (
  props,
) => {
  const {
    sidebarWidth,
    isCollapsedDesktop,
    mobileOpen,
    onCloseMobile,
    onSidebarWidthChange,
  } = props;

  const [isResizing, setIsResizing] = useState(false);

  const handleStartResize = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const startX = e.clientX;
    const startWidth = sidebarWidth;
    setIsResizing(true);

    const onMove = (ev: PointerEvent) => {
      const next = Math.min(
        MAX_STREAMER_SIDEBAR_WIDTH,
        Math.max(
          MIN_STREAMER_SIDEBAR_WIDTH,
          startWidth + (ev.clientX - startX),
        ),
      );
      onSidebarWidthChange(next);
    };
    const onUp = () => {
      setIsResizing(false);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  };

  return (
    <>
      {/* Desktop Resizable Left Sidebar (below Header + TransportBar; toggle button ONLY in TransportBar) */}
      {!isCollapsedDesktop && (
        <div className="hidden lg:block h-full shrink-0">
          <aside
            className="relative h-full flex flex-col border-r shrink-0 select-none"
            style={{
              width: sidebarWidth,
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
            aria-label="Playlists and Vault sidebar"
          >
            <StreamerSidebarBody {...props} isMobileDrawer={false} />

            {/* Right-Edge Drag-Resize Divider */}
            <div
              role="separator"
              aria-orientation="vertical"
              aria-label="Resize playlists sidebar"
              title="Drag to resize · Double-click to reset"
              onPointerDown={handleStartResize}
              onDoubleClick={() =>
                onSidebarWidthChange(DEFAULT_STREAMER_SIDEBAR_WIDTH)
              }
              className={`absolute top-0 right-[-3px] bottom-0 w-1.5 cursor-col-resize z-20 transition-colors ${
                isResizing
                  ? "bg-[var(--accent)]/60"
                  : "bg-transparent hover:bg-[var(--accent)]/35"
              }`}
            />
          </aside>
        </div>
      )}

      {/* Mobile Full-Screen Modal Drawer */}
      {mobileOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 flex flex-col overflow-hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Playlists and Vault"
          style={{
            backgroundColor: "var(--bg-surface)",
          }}
        >
          <StreamerSidebarBody {...props} isMobileDrawer={true} />
        </div>
      )}
    </>
  );
};
