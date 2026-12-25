import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Folder,
  FolderOpen,
  FolderPlus,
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
  X,
} from "lucide-react";
import {
  StreamFolder,
  StreamItem,
  StreamPlaylistFolder,
  StreamPreset,
} from "../../types";
import {
  ActiveStreamSlotDrag,
  isStreamSlotDragEvent,
  isVaultStreamDragEvent,
  readStreamSlotDragPayload,
  readVaultStreamDragId,
  setActivePlaylistDragId,
  STREAM_VAULT_ITEM_DRAG_MIME,
  StreamSlotDropHover,
} from "../../utils/streamerSlotDrag";
import { DynamicIcon } from "../IconLibrary";
import { getDescendantFolderIds } from "./StreamVaultSidebar";
import {
  STREAMER_FOLDER_COLOR_PALETTE,
  StreamerEditModalTarget,
  StreamerItemEditModal,
} from "./StreamerItemEditModal";

export const DEFAULT_STREAMER_SIDEBAR_WIDTH = 256;
export const MIN_STREAMER_SIDEBAR_WIDTH = 210;
export const MAX_STREAMER_SIDEBAR_WIDTH = 380;

const EXPANDED_FOLDERS_KEY = "kanso_streamer_playlist_folders_expanded_v1";
const ACTIVE_SECTION_KEY = "kanso_streamer_sidebar_section_v1";
const PLAYLIST_DRAG_MIME = "application/x-kanso-stream-playlist-id";
const FOLDER_DRAG_MIME = "application/x-kanso-stream-playlist-folder-id";
const VAULT_SIDEBAR_BATCH_SIZE = 48;

type SidebarSectionTab = "pinned" | "playlists" | "vault";

interface StreamerLeftSidebarProps {
  sidebarWidth: number;
  isCollapsedDesktop: boolean;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onSidebarWidthChange: (width: number) => void;
  onCloseTab?: (tabKey: string) => void;
  onCloseAllTabs?: () => void;
  streams: StreamItem[];
  vaultFolders: StreamFolder[];
  presets: StreamPreset[];
  playlistFolders: StreamPlaylistFolder[];
  openPresetIds: string[];
  previewPresetId?: string | null;
  scratchTabOpen: boolean;
  activeTabKey: string | null;
  activeStreamIdSet: Set<string>;
  playingCountByTab: Record<string, number>;
  onOpenPlaylistTab: (
    presetId: string,
    options?: { preview?: boolean },
  ) => void;
  onOpenScratchMixTab: () => void;
  onCreatePlaylistTab: (folderId?: string | null) => void;
  onLayerPreset: (presetId: string) => void;
  onUpdatePreset: (
    presetId: string,
    patch: Partial<
      Pick<StreamPreset, "name" | "folderId" | "pinned" | "sortOrder" | "icon">
    >,
  ) => void;
  onMovePlaylistToFolder: (presetId: string, folderId: string | null) => void;
  onReorderPlaylists?: (
    draggedId: string,
    targetId: string,
    position: "before" | "after",
    preserveFolder?: boolean,
  ) => void;
  onDeletePreset: (presetId: string) => void;
  onAddPlaylistFolder: (
    name: string,
    parentId?: string | null,
    icon?: string,
    color?: string,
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
  activeSlotDrag?: ActiveStreamSlotDrag | null;
  hoveredSlotDropTabKey?: string | null;
  onSlotDropHoverChange?: (
    hover: StreamSlotDropHover | null,
    clearIfTabKey?: string,
  ) => void;
  onDropStreamSlotToTab?: (
    drag: ActiveStreamSlotDrag,
    targetTabKey: string,
    mode: "move" | "copy",
  ) => void;
  onDropVaultStreamToTab?: (streamId: string, targetTabKey: string) => void;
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

function loadActiveSection(): SidebarSectionTab {
  try {
    const raw = localStorage.getItem(ACTIVE_SECTION_KEY);
    if (raw === "pinned" || raw === "playlists" || raw === "vault") {
      return raw;
    }
  } catch {
    // ignore
  }
  return "playlists";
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

interface SidebarVaultRowProps {
  stream: StreamItem;
  alreadyStacked: boolean;
  isBrokenThumb: boolean;
  hasActions: boolean;
  isMobileDrawer: boolean;
  onStackStream: (streamId: string) => void;
  onBrokenThumb: (streamId: string) => void;
  onOpenMenu: (
    e: React.MouseEvent<HTMLButtonElement>,
    streamId: string,
  ) => void;
}

const SidebarVaultRow = React.memo<SidebarVaultRowProps>(
  ({
    stream,
    alreadyStacked,
    isBrokenThumb,
    hasActions,
    isMobileDrawer,
    onStackStream,
    onBrokenThumb,
    onOpenMenu,
  }) => {
    const displayTitle = stream.customLabel || stream.title;

    return (
      <div
        draggable
        onDragStart={(e) => {
          e.stopPropagation();
          e.dataTransfer.setData(STREAM_VAULT_ITEM_DRAG_MIME, stream.id);
          e.dataTransfer.setData("text/plain", displayTitle);
          e.dataTransfer.effectAllowed = "copy";
        }}
        className={`group rounded-lg flex items-center gap-2 transition-colors hover:bg-[var(--bg-surface-hover)] cursor-grab active:cursor-grabbing [content-visibility:auto] ${
          isMobileDrawer ? "min-h-[44px] px-2 py-1" : "min-h-[38px] px-1.5 py-1"
        }`}
        style={{ containIntrinsicSize: "auto 42px" }}
      >
        <button
          type="button"
          onClick={() => onStackStream(stream.id)}
          className="flex-1 min-w-0 flex items-center gap-2 text-left cursor-pointer"
          title={
            alreadyStacked
              ? `Add another layer of "${displayTitle}"`
              : `Add "${displayTitle}" to active tab`
          }
        >
          <div
            className="w-10 h-7 rounded-md overflow-hidden shrink-0 border"
            style={{
              backgroundColor: "var(--bg-surface-subtle)",
              borderColor: "var(--border-subtle)",
            }}
          >
            {!isBrokenThumb && stream.thumbnailUrl ? (
              <img
                src={stream.thumbnailUrl}
                alt={displayTitle}
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                onError={() => onBrokenThumb(stream.id)}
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
              className="text-[10.5px] truncate"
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
          className="h-6 px-2 rounded-md border text-[10.5px] font-semibold inline-flex items-center gap-0.5 whitespace-nowrap shrink-0 transition-colors hover:bg-[var(--bg-surface)] cursor-pointer"
          style={{
            backgroundColor: alreadyStacked
              ? "var(--accent-soft)"
              : "var(--bg-surface-subtle)",
            borderColor: alreadyStacked
              ? "var(--accent)"
              : "var(--border-subtle)",
            color: alreadyStacked ? "var(--accent)" : "var(--text-secondary)",
          }}
        >
          <Plus className="w-3 h-3" />
          <span>{alreadyStacked ? "Layer" : "Add"}</span>
        </button>

        {hasActions && (
          <button
            type="button"
            data-streamer-sidebar-menu-trigger="true"
            onClick={(e) => onOpenMenu(e, stream.id)}
            className="h-7 w-7 rounded-md flex items-center justify-center shrink-0 hover:bg-[var(--bg-surface)] cursor-pointer lg:opacity-0 lg:group-hover:opacity-100 lg:focus:opacity-100"
            style={{ color: "var(--text-muted)" }}
            title="Stream actions"
            aria-label={`Actions for ${displayTitle}`}
          >
            <MoreHorizontal className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    );
  },
);

interface SidebarBodyProps extends StreamerLeftSidebarProps {
  isMobileDrawer: boolean;
}

const StreamerSidebarBody: React.FC<SidebarBodyProps> = ({
  isMobileDrawer,
  onCloseMobile,
  streams,
  vaultFolders,
  presets,
  playlistFolders,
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
  onReorderPlaylists,
  onDeletePreset,
  onAddPlaylistFolder,
  onUpdatePlaylistFolder,
  onReorderPlaylistFolders,
  onDeletePlaylistFolder,
  onStackStream,
  onEditStream,
  onDeleteStream,
  activeSlotDrag = null,
  hoveredSlotDropTabKey = null,
  onSlotDropHoverChange,
  onDropStreamSlotToTab,
  onDropVaultStreamToTab,
}) => {
  const [searchQuery, setSearchQuery] = useState("");
  const [activeSection, setActiveSection] =
    useState<SidebarSectionTab>(loadActiveSection);
  const [vaultFolderFilter, setVaultFolderFilter] = useState("all");
  const [vaultVisibleLimit, setVaultVisibleLimit] = useState(
    VAULT_SIDEBAR_BATCH_SIZE,
  );
  const bodyScrollRef = useRef<HTMLDivElement | null>(null);
  const vaultLoadMoreRef = useRef<HTMLDivElement | null>(null);
  const [brokenThumbs, setBrokenThumbs] = useState<Record<string, boolean>>({});
  const [expandedFolders, setExpandedFolders] =
    useState<Record<string, boolean>>(loadExpandedMap);

  // Create root folder / subfolder inline inputs (triggered from toolbar/menu only)
  const [creatingRootFolder, setCreatingRootFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");
  const [creatingSubfolderParentId, setCreatingSubfolderParentId] = useState<
    string | null
  >(null);
  const [newSubfolderName, setNewSubfolderName] = useState("");

  // Drill-down folder navigation inside Playlists section
  const [focusedFolderId, setFocusedFolderId] = useState<string | null>(null);

  // Combined "Edit & Icon" Modal target
  const [editTarget, setEditTarget] = useState<StreamerEditModalTarget | null>(
    null,
  );

  // Portal context / 3-dots menu (desktop popover, mobile bottom sheet)
  const [openMenu, setOpenMenu] = useState<
    | { kind: "playlist"; presetId: string; x: number; y: number }
    | { kind: "folder"; folderId: string; x: number; y: number }
    | { kind: "vault"; streamId: string; x: number; y: number }
    | null
  >(null);
  const [moveFolderMenuOpen, setMoveFolderMenuOpen] = useState(false);

  // Drag & drop state
  const dragFolderIdRef = useRef<string | null>(null);
  const dragPlaylistIdRef = useRef<string | null>(null);
  const [folderDropTarget, setFolderDropTarget] = useState<{
    folderId: string;
    mode: "before" | "after" | "inside";
  } | null>(null);
  const [playlistFolderDropId, setPlaylistFolderDropId] = useState<
    string | null
  >(null);
  const [playlistRowDropTarget, setPlaylistRowDropTarget] = useState<{
    presetId: string;
    position: "before" | "after";
  } | null>(null);
  const [slotDropRowKey, setSlotDropRowKey] = useState<string | null>(null);

  const handleSelectSection = (section: SidebarSectionTab) => {
    setActiveSection(section);
    setOpenMenu(null);
    setMoveFolderMenuOpen(false);
    try {
      localStorage.setItem(ACTIVE_SECTION_KEY, section);
    } catch {
      // ignore
    }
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

  // Dismiss desktop popover on outside click / Escape
  useEffect(() => {
    if (!openMenu) return;
    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target?.closest('[data-streamer-sidebar-menu="true"]') ||
        target?.closest('[data-streamer-sidebar-menu-trigger="true"]')
      ) {
        return;
      }
      setOpenMenu(null);
      setMoveFolderMenuOpen(false);
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpenMenu(null);
        setMoveFolderMenuOpen(false);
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
  }, [openMenu]);

  const clearDragState = () => {
    dragFolderIdRef.current = null;
    dragPlaylistIdRef.current = null;
    setFolderDropTarget(null);
    setPlaylistFolderDropId(null);
    setPlaylistRowDropTarget(null);
    setSlotDropRowKey(null);
    onSlotDropHoverChange?.(null);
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

  const resolvedFolderColorMap = useMemo(() => {
    const map = new Map<string, string>();
    const rootFolders = foldersByParent.get(null) ?? [];
    const visit = (
      folder: StreamPlaylistFolder,
      inheritedColor: string,
      visited: Set<string>,
    ) => {
      if (visited.has(folder.id)) return;
      visited.add(folder.id);
      const resolved = folder.color?.trim() || inheritedColor;
      map.set(folder.id, resolved);
      for (const child of foldersByParent.get(folder.id) ?? []) {
        visit(child, resolved, visited);
      }
    };
    const visited = new Set<string>();
    rootFolders.forEach((rootFolder, idx) => {
      const autoColor =
        STREAMER_FOLDER_COLOR_PALETTE[
          idx % STREAMER_FOLDER_COLOR_PALETTE.length
        ].color;
      visit(rootFolder, autoColor, visited);
    });
    for (const f of playlistFolders) {
      if (!map.has(f.id)) {
        map.set(f.id, f.color?.trim() || STREAMER_FOLDER_COLOR_PALETTE[0].color);
      }
    }
    return map;
  }, [foldersByParent, playlistFolders]);

  useEffect(() => {
    if (focusedFolderId && !folderById.has(focusedFolderId)) {
      setFocusedFolderId(null);
    }
  }, [focusedFolderId, folderById]);

  const focusedFolder = useMemo(
    () => (focusedFolderId ? folderById.get(focusedFolderId) ?? null : null),
    [focusedFolderId, folderById],
  );

  const focusedBreadcrumb = useMemo(() => {
    if (!focusedFolder) return [];
    const chain: StreamPlaylistFolder[] = [];
    const seen = new Set<string>();
    let cursor: StreamPlaylistFolder | undefined = focusedFolder;
    while (cursor && !seen.has(cursor.id)) {
      seen.add(cursor.id);
      chain.unshift(cursor);
      cursor =
        cursor.parentId && folderById.has(cursor.parentId)
          ? folderById.get(cursor.parentId)
          : undefined;
    }
    return chain;
  }, [focusedFolder, folderById]);

  const scopedExpandFolderIds = useMemo(() => {
    if (!focusedFolder) {
      return playlistFolders.map((f) => f.id);
    }
    const collected: string[] = [];
    const seen = new Set<string>();
    const visit = (parentId: string) => {
      for (const child of foldersByParent.get(parentId) ?? []) {
        if (seen.has(child.id)) continue;
        seen.add(child.id);
        collected.push(child.id);
        visit(child.id);
      }
    };
    visit(focusedFolder.id);
    return collected;
  }, [focusedFolder, playlistFolders, foldersByParent]);

  const areAllScopedFoldersExpanded =
    scopedExpandFolderIds.length > 0 &&
    scopedExpandFolderIds.every((id) => expandedFolders[id] ?? true);

  const handleToggleExpandAllFolders = () => {
    if (scopedExpandFolderIds.length === 0) return;
    const nextExpandedValue = !areAllScopedFoldersExpanded;
    setExpandedFolders((prev) => {
      const next = { ...prev };
      for (const id of scopedExpandFolderIds) {
        next[id] = nextExpandedValue;
      }
      try {
        localStorage.setItem(EXPANDED_FOLDERS_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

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

  const matchesPlaylistQuery = (preset: StreamPreset, q: string): boolean => {
    if (preset.name.toLowerCase().includes(q)) return true;
    let cursor = preset.folderId ?? null;
    const seen = new Set<string>();
    while (cursor && !seen.has(cursor)) {
      seen.add(cursor);
      const folder = folderById.get(cursor);
      if (!folder) break;
      if (folder.name.toLowerCase().includes(q)) return true;
      cursor = folder.parentId ?? null;
    }
    return false;
  };

  // Global Search Results (searches Pinned, Playlists, and Vault simultaneously)
  const matchingPinnedPlaylists = useMemo(() => {
    if (!normalizedQuery) return pinnedPresets;
    return pinnedPresets.filter((p) =>
      matchesPlaylistQuery(p, normalizedQuery),
    );
  }, [normalizedQuery, pinnedPresets, folderById]);

  const matchingPlaylists = useMemo(() => {
    if (!normalizedQuery) return [];
    return [...presets]
      .filter((p) => !p.pinned && matchesPlaylistQuery(p, normalizedQuery))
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
    const menuWidth = 208;
    const x = Math.max(
      8,
      Math.min(
        window.innerWidth - menuWidth - 8,
        e.clientX ? e.clientX : rect.left,
      ),
    );
    const y = Math.max(
      8,
      Math.min(
        window.innerHeight - (payload.kind === "folder" ? 270 : 300),
        e.clientY ? e.clientY : rect.bottom + 4,
      ),
    );
    setOpenMenu({ ...payload, x, y });
  };

  const handleOpenPlaylist = (
    presetId: string,
    options?: { preview?: boolean },
  ) => {
    onOpenPlaylistTab(presetId, {
      preview: options?.preview ?? !isMobileDrawer,
    });
    if (isMobileDrawer) {
      onCloseMobile();
    }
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

  const openPlaylistEditModal = (preset: StreamPreset) => {
    setEditTarget({
      kind: "playlist",
      id: preset.id,
      name: preset.name,
      icon: preset.icon,
    });
  };

  const openFolderEditModal = (folder: StreamPlaylistFolder) => {
    setEditTarget({
      kind: "folder",
      id: folder.id,
      name: folder.name,
      icon: folder.icon,
      color: folder.color,
      resolvedColor:
        resolvedFolderColorMap.get(folder.id) ??
        STREAMER_FOLDER_COLOR_PALETTE[0].color,
    });
  };

  // Row height: match Notes sidebar (28px desktop, 36px mobile)
  const rowHeightClass = isMobileDrawer
    ? "min-h-[36px] py-1.5 pr-1.5"
    : "min-h-[28px] py-0.5 pr-1.5";

  const getRowPaddingLeft = (depth: number) =>
    `${(isMobileDrawer ? 10 : 6) + depth * (isMobileDrawer ? 16 : 13)}px`;

  const renderPlaylistRow = (
    preset: StreamPreset,
    options?: { preserveFolder?: boolean; depth?: number; inTree?: boolean },
  ) => {
    const depth = options?.depth ?? 0;
    const inTree = options?.inTree ?? false;
    const isActiveTab = activeTabKey === preset.id;
    const playingCount = playingCountByTab[preset.id] || 0;
    const isMenuOpenHere =
      openMenu?.kind === "playlist" && openMenu.presetId === preset.id;
    const isSlotDropTarget =
      hoveredSlotDropTabKey === preset.id || slotDropRowKey === preset.id;
    const rowDropPos =
      playlistRowDropTarget?.presetId === preset.id
        ? playlistRowDropTarget.position
        : null;

    return (
      <div
        key={preset.id}
        data-stream-slot-drop-tab={preset.id}
        data-stream-slot-drop-label={preset.name}
        draggable
        onDragStart={(e) => {
          e.stopPropagation();
          e.dataTransfer.setData(PLAYLIST_DRAG_MIME, preset.id);
          e.dataTransfer.effectAllowed = "copyMove";
          dragPlaylistIdRef.current = preset.id;
          setActivePlaylistDragId(preset.id);
        }}
        onDragEnd={() => {
          setActivePlaylistDragId(null);
          clearDragState();
        }}
        onDragOver={(e) => {
          const types = Array.from(e.dataTransfer.types);
          if (types.includes(PLAYLIST_DRAG_MIME) || dragPlaylistIdRef.current) {
            const draggedId = dragPlaylistIdRef.current;
            if (draggedId === preset.id) return;
            e.preventDefault();
            e.stopPropagation();
            e.dataTransfer.dropEffect = "move";
            const rect = e.currentTarget.getBoundingClientRect();
            const position: "before" | "after" =
              e.clientY < rect.top + rect.height / 2 ? "before" : "after";
            setPlaylistFolderDropId(null);
            setPlaylistRowDropTarget((prev) =>
              prev?.presetId === preset.id && prev.position === position
                ? prev
                : { presetId: preset.id, position },
            );
            return;
          }
          if (isVaultStreamDragEvent(e)) {
            e.preventDefault();
            e.stopPropagation();
            e.dataTransfer.dropEffect = "copy";
            setSlotDropRowKey(preset.id);
            onSlotDropHoverChange?.({
              targetTabKey: preset.id,
              targetLabel: preset.name,
            });
            return;
          }
          if (!isStreamSlotDragEvent(e) && !activeSlotDrag) return;
          if (activeSlotDrag?.sourceTabKey === preset.id) return;
          e.preventDefault();
          e.stopPropagation();
          e.dataTransfer.dropEffect = e.altKey || e.ctrlKey ? "copy" : "move";
          setSlotDropRowKey(preset.id);
          onSlotDropHoverChange?.({
            targetTabKey: preset.id,
            targetLabel: preset.name,
          });
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node)) {
            setPlaylistRowDropTarget((prev) =>
              prev?.presetId === preset.id ? null : prev,
            );
            setSlotDropRowKey((prev) => (prev === preset.id ? null : prev));
            onSlotDropHoverChange?.(null, preset.id);
          }
        }}
        onDrop={(e) => {
          const types = Array.from(e.dataTransfer.types);
          if (types.includes(PLAYLIST_DRAG_MIME) || dragPlaylistIdRef.current) {
            const draggedId =
              e.dataTransfer.getData(PLAYLIST_DRAG_MIME) ||
              dragPlaylistIdRef.current;
            const rect = e.currentTarget.getBoundingClientRect();
            const position: "before" | "after" =
              e.clientY < rect.top + rect.height / 2 ? "before" : "after";
            clearDragState();
            if (!draggedId || draggedId === preset.id) return;
            e.preventDefault();
            e.stopPropagation();
            onReorderPlaylists?.(
              draggedId,
              preset.id,
              position,
              options?.preserveFolder,
            );
            return;
          }
          if (isVaultStreamDragEvent(e)) {
            const streamId = readVaultStreamDragId(e);
            clearDragState();
            if (!streamId) return;
            e.preventDefault();
            e.stopPropagation();
            onDropVaultStreamToTab?.(streamId, preset.id);
            return;
          }
          if (!isStreamSlotDragEvent(e) && !activeSlotDrag) return;
          const payload = readStreamSlotDragPayload(
            e,
            activeSlotDrag ?? null,
          );
          const mode = e.altKey || e.ctrlKey ? "copy" : "move";
          clearDragState();
          if (!payload || payload.sourceTabKey === preset.id) return;
          e.preventDefault();
          e.stopPropagation();
          onDropStreamSlotToTab?.(payload, preset.id, mode);
        }}
        onContextMenu={(e) =>
          openPortalMenu(e, { kind: "playlist", presetId: preset.id })
        }
        style={{
          paddingLeft: getRowPaddingLeft(depth),
          backgroundColor: isSlotDropTarget ? "var(--accent-soft)" : undefined,
          color:
            isSlotDropTarget || isActiveTab
              ? "var(--accent)"
              : "var(--text-secondary)",
        }}
        className={`relative group flex items-center gap-1 ${rowHeightClass} rounded-lg transition-colors hover:bg-[var(--bg-surface-hover)] ${
          isSlotDropTarget ? "ring-1 ring-[var(--accent)]" : ""
        }`}
      >
        {rowDropPos === "before" && (
          <div
            className="absolute -top-px left-2 right-2 h-0.5 rounded-full pointer-events-none z-10"
            style={{ backgroundColor: "var(--accent)" }}
          />
        )}
        {rowDropPos === "after" && (
          <div
            className="absolute -bottom-px left-2 right-2 h-0.5 rounded-full pointer-events-none z-10"
            style={{ backgroundColor: "var(--accent)" }}
          />
        )}

        {inTree && (
          <span
            className={`${
              isMobileDrawer ? "w-5 h-5" : "w-4 h-4"
            } shrink-0 pointer-events-none`}
            aria-hidden="true"
          />
        )}

        {/* Entire Icon + Title opens playlist (NO inline icon or title editing) */}
        <button
          type="button"
          onClick={(e) =>
            handleOpenPlaylist(preset.id, {
              preview: !(e.ctrlKey || e.metaKey) && !isMobileDrawer,
            })
          }
          onDoubleClick={(e) => {
            e.stopPropagation();
            handleOpenPlaylist(preset.id, { preview: false });
          }}
          className="flex-1 min-w-0 h-full flex items-center gap-1.5 text-left cursor-pointer outline-none"
        >
          <span
            className="shrink-0 flex items-center justify-center"
            style={{
              color:
                isActiveTab || preset.icon
                  ? "var(--accent)"
                  : "var(--text-muted)",
            }}
          >
            {preset.icon ? (
              <DynamicIcon
                name={preset.icon}
                className={isMobileDrawer ? "w-4 h-4" : "w-3.5 h-3.5"}
              />
            ) : (
              <ListMusic
                className={isMobileDrawer ? "w-4 h-4" : "w-3.5 h-3.5"}
              />
            )}
          </span>

          <span
            className={`flex-1 min-w-0 truncate font-normal ${
              isMobileDrawer ? "text-[13px]" : "text-[12.5px]"
            }`}
            style={{
              color:
                isSlotDropTarget || isActiveTab
                  ? "var(--accent)"
                  : "var(--text-secondary)",
            }}
          >
            {preset.name}
          </span>

          {playingCount > 0 && (
            <span
              className="w-1.5 h-1.5 rounded-full animate-pulse shrink-0"
              style={{ backgroundColor: "var(--accent)" }}
              aria-label="Playing"
            />
          )}
        </button>

        {/* Clean 3-Dots Menu Trigger (always visible on mobile, hover on desktop) */}
        <button
          type="button"
          data-streamer-sidebar-menu-trigger="true"
          onClick={(e) =>
            openPortalMenu(e, { kind: "playlist", presetId: preset.id })
          }
          title="Playlist options"
          aria-label={`Options for ${preset.name}`}
          className={`${
            isMobileDrawer ? "h-7 w-7" : "h-5 w-5"
          } rounded inline-flex items-center justify-center shrink-0 transition-opacity hover:bg-[var(--bg-surface)] cursor-pointer ${
            isMenuOpenHere || isMobileDrawer
              ? "opacity-100"
              : "opacity-0 group-hover:opacity-100 focus:opacity-100"
          }`}
          style={{
            color: isMenuOpenHere ? "var(--accent)" : "var(--text-muted)",
          }}
        >
          <MoreHorizontal className="w-3.5 h-3.5" />
        </button>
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
    const isDropTarget = folderDropTarget?.folderId === folder.id;
    const dropMode = isDropTarget ? folderDropTarget.mode : null;
    const isPlaylistDrop = playlistFolderDropId === folder.id;
    const isMenuOpenHere =
      openMenu?.kind === "folder" && openMenu.folderId === folder.id;
    const hasNestedContent =
      childFolders.length > 0 ||
      childPlaylists.length > 0 ||
      creatingSubfolderParentId === folder.id;
    const folderColor =
      resolvedFolderColorMap.get(folder.id) ??
      STREAMER_FOLDER_COLOR_PALETTE[0].color;
    const isDropHighlighted = dropMode === "inside" || isPlaylistDrop;

    return (
      <div key={folder.id} className="space-y-0.5">
        <div
          draggable
          onDragStart={(e) => {
            e.stopPropagation();
            e.dataTransfer.setData(FOLDER_DRAG_MIME, folder.id);
            e.dataTransfer.effectAllowed = "move";
            dragFolderIdRef.current = folder.id;
          }}
          onDragEnd={clearDragState}
          onDragOver={(e) => {
            const types = Array.from(e.dataTransfer.types);
            if (types.includes(PLAYLIST_DRAG_MIME) || dragPlaylistIdRef.current) {
              e.preventDefault();
              e.stopPropagation();
              e.dataTransfer.dropEffect = "move";
              setPlaylistRowDropTarget(null);
              setPlaylistFolderDropId(folder.id);
              return;
            }
            if (types.includes(FOLDER_DRAG_MIME) || dragFolderIdRef.current) {
              const draggedId = dragFolderIdRef.current;
              if (!draggedId || draggedId === folder.id) return;
              const rect = e.currentTarget.getBoundingClientRect();
              const relY = e.clientY - rect.top;
              const mode: "before" | "after" | "inside" =
                relY < rect.height * 0.32
                  ? "before"
                  : relY > rect.height * 0.68
                    ? "after"
                    : "inside";
              const candidateParent =
                mode === "inside" ? folder.id : (folder.parentId ?? null);
              if (
                wouldCreateFolderCycle(draggedId, candidateParent, folderById)
              ) {
                return;
              }
              e.preventDefault();
              e.stopPropagation();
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
                e.stopPropagation();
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
                relY < rect.height * 0.32
                  ? "before"
                  : relY > rect.height * 0.68
                    ? "after"
                    : "inside";
              clearDragState();
              if (!draggedId || draggedId === folder.id) return;
              const candidateParent =
                mode === "inside" ? folder.id : (folder.parentId ?? null);
              if (
                wouldCreateFolderCycle(draggedId, candidateParent, folderById)
              ) {
                return;
              }
              e.preventDefault();
              e.stopPropagation();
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
            paddingLeft: getRowPaddingLeft(depth),
            backgroundColor: isDropHighlighted
              ? "var(--accent-soft)"
              : undefined,
            color: isDropHighlighted ? "var(--accent)" : "var(--text-secondary)",
          }}
          className={`relative group flex items-center gap-1 ${rowHeightClass} rounded-lg transition-colors hover:bg-[var(--bg-surface-hover)] ${
            isDropHighlighted ? "ring-1 ring-[var(--accent)]" : ""
          }`}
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

          {/* Click anywhere on chevron + bare icon + title toggles folder */}
          <button
            type="button"
            onClick={() => toggleFolderExpand(folder.id)}
            className="flex-1 min-w-0 h-full flex items-center gap-1.5 text-left cursor-pointer outline-none"
            aria-expanded={isExpanded}
          >
            <span
              className={`${
                isMobileDrawer ? "w-5 h-5" : "w-4 h-4"
              } flex items-center justify-center shrink-0 opacity-75`}
              style={{ color: "var(--text-muted)" }}
            >
              {isExpanded ? (
                <ChevronDown className={isMobileDrawer ? "w-3.5 h-3.5" : "w-3 h-3"} />
              ) : (
                <ChevronRight className={isMobileDrawer ? "w-3.5 h-3.5" : "w-3 h-3"} />
              )}
            </span>

            <span
              className="shrink-0 flex items-center justify-center"
              style={{
                color: folder.color ? folderColor : "var(--text-muted)",
              }}
            >
              {folder.icon && folder.icon !== "Folder" ? (
                <DynamicIcon
                  name={folder.icon}
                  className={isMobileDrawer ? "w-4 h-4" : "w-3.5 h-3.5"}
                />
              ) : isExpanded && hasNestedContent ? (
                <FolderOpen className={isMobileDrawer ? "w-4 h-4" : "w-3.5 h-3.5"} />
              ) : (
                <Folder className={isMobileDrawer ? "w-4 h-4" : "w-3.5 h-3.5"} />
              )}
            </span>

            <span
              className={`flex-1 min-w-0 truncate font-normal ${
                isMobileDrawer ? "text-[13px]" : "text-[12.5px]"
              }`}
              style={{ color: "var(--text-secondary)" }}
            >
              {folder.name}
            </span>
          </button>

          {/* Clean 3-Dots Menu Trigger (always visible on mobile, hover on desktop) */}
          <button
            type="button"
            data-streamer-sidebar-menu-trigger="true"
            onClick={(e) =>
              openPortalMenu(e, { kind: "folder", folderId: folder.id })
            }
            title="Folder options"
            aria-label={`Folder options for ${folder.name}`}
            className={`${
              isMobileDrawer ? "h-7 w-7" : "h-5 w-5"
            } rounded inline-flex items-center justify-center shrink-0 transition-opacity hover:bg-[var(--bg-surface)] cursor-pointer ${
              isMenuOpenHere || isMobileDrawer
                ? "opacity-100"
                : "opacity-0 group-hover:opacity-100 focus:opacity-100"
            }`}
            style={{
              color: isMenuOpenHere ? "var(--accent)" : "var(--text-muted)",
            }}
          >
            <MoreHorizontal className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Depth-based indented children matching Notes sidebar */}
        {((isExpanded && hasNestedContent) ||
          creatingSubfolderParentId === folder.id) && (
          <div className="space-y-0.5">
            {creatingSubfolderParentId === folder.id && (
              <form
                onSubmit={(e) => handleCommitNewSubfolder(e, folder.id)}
                style={{ paddingLeft: getRowPaddingLeft(depth + 1) }}
                className="flex items-center gap-1 pr-1 py-0.5"
              >
                <input
                  type="text"
                  value={newSubfolderName}
                  onChange={(e) => setNewSubfolderName(e.target.value)}
                  placeholder="Subfolder name..."
                  autoFocus
                  className="flex-1 min-w-0 h-8 px-2.5 rounded-lg border text-xs outline-none focus:border-[var(--accent)]"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }}
                />
                <button
                  type="submit"
                  className="h-8 w-8 rounded-lg flex items-center justify-center shrink-0 cursor-pointer"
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
                  className="h-8 w-8 rounded-lg border flex items-center justify-center shrink-0 cursor-pointer"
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
                {childPlaylists.map((preset) =>
                  renderPlaylistRow(preset, { depth: depth + 1, inTree: true }),
                )}
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  useEffect(() => {
    setVaultVisibleLimit(VAULT_SIDEBAR_BATCH_SIZE);
  }, [normalizedQuery, vaultFolderFilter, activeSection]);

  const hasMoreSidebarVault =
    (activeSection === "vault" || Boolean(normalizedQuery)) &&
    matchingVaultStreams.length > vaultVisibleLimit;

  useEffect(() => {
    if (!hasMoreSidebarVault) return;
    const sentinel = vaultLoadMoreRef.current;
    const rootEl = bodyScrollRef.current;
    if (!sentinel || !rootEl || typeof IntersectionObserver === "undefined") {
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVaultVisibleLimit((prev) =>
            prev >= matchingVaultStreams.length
              ? prev
              : prev + VAULT_SIDEBAR_BATCH_SIZE,
          );
        }
      },
      { root: rootEl, rootMargin: "240px 0px" },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMoreSidebarVault, matchingVaultStreams.length, vaultVisibleLimit]);

  const handleBrokenVaultThumb = React.useCallback((streamId: string) => {
    setBrokenThumbs((prev) =>
      prev[streamId] ? prev : { ...prev, [streamId]: true },
    );
  }, []);

  const handleOpenVaultRowMenu = React.useCallback(
    (e: React.MouseEvent<HTMLButtonElement>, streamId: string) => {
      openPortalMenu(e, { kind: "vault", streamId });
    },
    [],
  );

  const hasVaultRowActions = Boolean(onEditStream || onDeleteStream);

  const renderVaultRow = (stream: StreamItem) => (
    <SidebarVaultRow
      key={stream.id}
      stream={stream}
      alreadyStacked={activeStreamIdSet.has(stream.id)}
      isBrokenThumb={Boolean(brokenThumbs[stream.id])}
      hasActions={hasVaultRowActions}
      isMobileDrawer={isMobileDrawer}
      onStackStream={onStackStream}
      onBrokenThumb={handleBrokenVaultThumb}
      onOpenMenu={handleOpenVaultRowMenu}
    />
  );

  const totalSearchMatches =
    matchingPinnedPlaylists.length +
    matchingPlaylists.length +
    matchingVaultStreams.length;

  const renderMenuContent = (isSheet: boolean) => {
    if (!openMenu) return null;
    const itemClass = isSheet
      ? "w-full px-4 py-3 rounded-xl text-left text-sm font-medium inline-flex items-center gap-3 active:bg-[var(--bg-surface-hover)] hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
      : "w-full px-2.5 py-1.5 rounded-lg text-left text-xs font-medium inline-flex items-center gap-2 hover:bg-[var(--bg-surface-subtle)] cursor-pointer";
    const iconClass = isSheet ? "w-4 h-4 shrink-0" : "w-3.5 h-3.5 shrink-0";

    if (openMenu.kind === "playlist") {
      const preset = presets.find((p) => p.id === openMenu.presetId);
      if (!preset) return null;
      const isPinned = Boolean(preset.pinned);

      return (
        <>
          {isSheet && (
            <div
              className="px-4 pb-2.5 mb-1 border-b flex items-center gap-2.5"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <span
                className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                style={{
                  backgroundColor: "var(--accent-soft)",
                  color: "var(--accent)",
                }}
              >
                {preset.icon ? (
                  <DynamicIcon name={preset.icon} className="w-4 h-4" />
                ) : (
                  <ListMusic className="w-4 h-4" />
                )}
              </span>
              <div className="min-w-0 flex-1">
                <div
                  className="text-sm font-semibold truncate"
                  style={{ color: "var(--text-primary)" }}
                >
                  {preset.name}
                </div>
                <div
                  className="text-[11px]"
                  style={{ color: "var(--text-muted)" }}
                >
                  Playlist
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setOpenMenu(null);
                  setMoveFolderMenuOpen(false);
                }}
                aria-label="Close actions"
                className="h-8 w-8 rounded-lg flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                style={{ color: "var(--text-muted)" }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              setOpenMenu(null);
              handleOpenPlaylist(preset.id);
            }}
            className={itemClass}
            style={{ color: "var(--text-primary)" }}
          >
            <ListMusic className={iconClass} style={{ color: "var(--accent)" }} />
            <span>Open as Tab</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setOpenMenu(null);
              onLayerPreset(preset.id);
              if (isMobileDrawer) onCloseMobile();
            }}
            className={itemClass}
            style={{ color: "var(--text-primary)" }}
          >
            <Layers className={iconClass} style={{ color: "var(--text-muted)" }} />
            <span>Layer onto Active Tab</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setOpenMenu(null);
              openPlaylistEditModal(preset);
            }}
            className={itemClass}
            style={{ color: "var(--text-primary)" }}
          >
            <Pencil className={iconClass} style={{ color: "var(--accent)" }} />
            <span>Edit &amp; Icon</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onUpdatePreset(preset.id, { pinned: !isPinned });
              setOpenMenu(null);
            }}
            className={itemClass}
            style={{ color: "var(--text-primary)" }}
          >
            {isPinned ? (
              <PinOff className={iconClass} style={{ color: "var(--text-muted)" }} />
            ) : (
              <Pin className={iconClass} style={{ color: "var(--accent)" }} />
            )}
            <span>{isPinned ? "Unpin" : "Pin"}</span>
          </button>

          <button
            type="button"
            onClick={() => setMoveFolderMenuOpen((v) => !v)}
            className={`${itemClass} justify-between`}
            style={{ color: "var(--text-primary)" }}
          >
            <span className="inline-flex items-center gap-2 sm:gap-3">
              <Folder className={iconClass} style={{ color: "var(--text-muted)" }} />
              <span>Move to Folder</span>
            </span>
            <ChevronRight
              className={`w-3.5 h-3.5 opacity-60 transition-transform ${
                moveFolderMenuOpen ? "rotate-90" : ""
              }`}
            />
          </button>

          {moveFolderMenuOpen && (
            <div
              className={`${
                isSheet ? "mx-3 my-1 max-h-44" : "mx-1 my-1 max-h-36"
              } rounded-lg border p-1 overflow-y-auto space-y-0.5`}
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
                className={`w-full ${
                  isSheet ? "px-3 py-2 text-xs" : "px-2 py-1 text-[11px]"
                } rounded text-left hover:bg-[var(--bg-surface-hover)] cursor-pointer`}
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
                  className={`w-full ${
                    isSheet ? "px-3 py-2 text-xs" : "px-2 py-1 text-[11px]"
                  } rounded text-left truncate hover:bg-[var(--bg-surface-hover)] cursor-pointer`}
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
            className="my-1 border-t"
            style={{ borderColor: "var(--border-subtle)" }}
          />

          <button
            type="button"
            onClick={() => {
              onDeletePreset(preset.id);
              setOpenMenu(null);
            }}
            className={itemClass}
            style={{ color: "var(--danger)" }}
          >
            <Trash2 className={iconClass} />
            <span>Delete Playlist</span>
          </button>
        </>
      );
    }

    if (openMenu.kind === "folder") {
      const folder = folderById.get(openMenu.folderId);
      if (!folder) return null;
      const resolvedColor =
        resolvedFolderColorMap.get(folder.id) ??
        STREAMER_FOLDER_COLOR_PALETTE[0].color;

      return (
        <>
          {isSheet && (
            <div
              className="px-4 pb-2.5 mb-1 border-b flex items-center gap-2.5"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <span
                className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                style={{
                  backgroundColor: `color-mix(in srgb, ${resolvedColor} 14%, transparent)`,
                  color: resolvedColor,
                }}
              >
                {folder.icon && folder.icon !== "Folder" ? (
                  <DynamicIcon name={folder.icon} className="w-4 h-4" />
                ) : (
                  <Folder className="w-4 h-4" />
                )}
              </span>
              <div className="min-w-0 flex-1">
                <div
                  className="text-sm font-semibold truncate"
                  style={{ color: "var(--text-primary)" }}
                >
                  {folder.name}
                </div>
                <div
                  className="text-[11px]"
                  style={{ color: "var(--text-muted)" }}
                >
                  Folder
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOpenMenu(null)}
                aria-label="Close actions"
                className="h-8 w-8 rounded-lg flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                style={{ color: "var(--text-muted)" }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              setOpenMenu(null);
              setFocusedFolderId(folder.id);
            }}
            className={itemClass}
            style={{ color: "var(--text-primary)" }}
          >
            <ArrowUpRight className={iconClass} style={{ color: "var(--accent)" }} />
            <span>Open Folder</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setOpenMenu(null);
              onCreatePlaylistTab(folder.id);
              if (isMobileDrawer) onCloseMobile();
            }}
            className={itemClass}
            style={{ color: "var(--text-primary)" }}
          >
            <Plus className={iconClass} style={{ color: "var(--accent)" }} />
            <span>New Playlist Here</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setOpenMenu(null);
              setExpandedFolders((prev) => ({ ...prev, [folder.id]: true }));
              setCreatingSubfolderParentId(folder.id);
              setNewSubfolderName("");
            }}
            className={itemClass}
            style={{ color: "var(--text-primary)" }}
          >
            <FolderPlus className={iconClass} style={{ color: "var(--text-muted)" }} />
            <span>New Subfolder</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setOpenMenu(null);
              openFolderEditModal(folder);
            }}
            className={itemClass}
            style={{ color: "var(--text-primary)" }}
          >
            <Pencil className={iconClass} style={{ color: "var(--accent)" }} />
            <span>Edit &amp; Icon</span>
          </button>

          <div
            className="my-1 border-t"
            style={{ borderColor: "var(--border-subtle)" }}
          />

          <button
            type="button"
            onClick={() => {
              setOpenMenu(null);
              onDeletePlaylistFolder(folder.id);
            }}
            className={itemClass}
            style={{ color: "var(--danger)" }}
          >
            <Trash2 className={iconClass} />
            <span>Delete Folder</span>
          </button>
        </>
      );
    }

    const stream = streamById.get(openMenu.streamId);
    if (!stream) return null;

    return (
      <>
        {isSheet && (
          <div
            className="px-4 pb-2.5 mb-1 border-b flex items-center justify-between gap-2"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <span
              className="text-sm font-semibold truncate"
              style={{ color: "var(--text-primary)" }}
            >
              {stream.customLabel || stream.title}
            </span>
            <button
              type="button"
              onClick={() => setOpenMenu(null)}
              aria-label="Close actions"
              className="h-8 w-8 rounded-lg flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
              style={{ color: "var(--text-muted)" }}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
        {onEditStream && (
          <button
            type="button"
            onClick={() => {
              setOpenMenu(null);
              onEditStream(stream.id);
            }}
            className={itemClass}
            style={{ color: "var(--text-primary)" }}
          >
            <Pencil className={iconClass} style={{ color: "var(--text-muted)" }} />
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
            className={itemClass}
            style={{ color: "var(--danger)" }}
          >
            <Trash2 className={iconClass} />
            <span>Delete Stream</span>
          </button>
        )}
      </>
    );
  };

  return (
    <div
      className="flex flex-col h-full overflow-hidden"
      style={{ backgroundColor: "var(--bg-sidebar)" }}
    >
      {/* Mobile Drawer Header */}
      {isMobileDrawer && (
        <div
          className="h-12 px-3.5 flex items-center justify-between gap-2 border-b shrink-0"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="text-sm font-semibold tracking-tight truncate"
              style={{ color: "var(--text-primary)" }}
            >
              Library
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                onCreatePlaylistTab(focusedFolder?.id ?? null);
                onCloseMobile();
              }}
              className="h-8 px-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-fg)",
              }}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New</span>
            </button>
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
        </div>
      )}

      {/* Top Global Search + Recessed Segmented Switcher */}
      <div
        className="p-2.5 border-b space-y-2 shrink-0"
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
            className={`w-full ${
              isMobileDrawer ? "h-9" : "h-8"
            } pl-8 pr-7 rounded-lg border text-xs outline-none focus:border-[var(--accent)]`}
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
            }}
            aria-label="Search pinned, playlists, and Vault"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="h-6 w-6 rounded-md flex items-center justify-center absolute right-1 top-1/2 -translate-y-1/2 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
              style={{ color: "var(--text-muted)" }}
              aria-label="Clear search"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Recessed Rounded-lg Segmented Bar with Elevated Active Tab (shadowless) */}
        {!normalizedQuery && (
          <div
            role="tablist"
            aria-label="Sidebar sections"
            className="grid grid-cols-3 p-0.5 rounded-lg border gap-0.5 w-full"
            style={{
              backgroundColor: "var(--bg-surface-subtle)",
              borderColor: "var(--border-subtle)",
            }}
          >
            {(
              [
                { id: "pinned", label: "Pinned" },
                { id: "playlists", label: "Playlists" },
                { id: "vault", label: "Browse" },
              ] as const
            ).map((tab) => {
              const isSelected = activeSection === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => handleSelectSection(tab.id)}
                  className={`${
                    isMobileDrawer ? "h-8" : "h-7"
                  } px-1.5 rounded-md border text-[11.5px] inline-flex items-center justify-center truncate transition-colors cursor-pointer ${
                    isSelected
                      ? "bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-primary)] font-semibold"
                      : "bg-transparent border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)] font-medium"
                  }`}
                >
                  <span className="truncate">{tab.label}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Scrollable Body */}
      <div
        ref={bodyScrollRef}
        onScroll={(e) => {
          if (!hasMoreSidebarVault) return;
          const el = e.currentTarget;
          if (el.scrollHeight - el.scrollTop - el.clientHeight < 260) {
            setVaultVisibleLimit((prev) =>
              prev >= matchingVaultStreams.length
                ? prev
                : prev + VAULT_SIDEBAR_BATCH_SIZE,
            );
          }
        }}
        className="flex-1 min-h-0 overflow-y-auto p-2 space-y-2"
      >
        {/* GLOBAL SEARCH RESULTS */}
        {normalizedQuery ? (
          totalSearchMatches === 0 ? (
            <div
              className="px-2 py-8 text-center text-xs"
              style={{ color: "var(--text-muted)" }}
            >
              No results for "{searchQuery.trim()}"
            </div>
          ) : (
            <div className="space-y-3">
              {matchingPinnedPlaylists.length > 0 && (
                <section className="space-y-1">
                  <div
                    className="px-1.5 flex items-center justify-between text-[10.5px] font-semibold uppercase tracking-wider"
                    style={{ color: "var(--text-muted)" }}
                  >
                    <span>Pinned</span>
                    <span className="tabular-nums">
                      {matchingPinnedPlaylists.length}
                    </span>
                  </div>
                  <div className="space-y-0.5">
                    {matchingPinnedPlaylists.map((p) =>
                      renderPlaylistRow(p, { preserveFolder: true }),
                    )}
                  </div>
                </section>
              )}

              {matchingPlaylists.length > 0 && (
                <section className="space-y-1">
                  <div
                    className="px-1.5 flex items-center justify-between text-[10.5px] font-semibold uppercase tracking-wider"
                    style={{ color: "var(--text-muted)" }}
                  >
                    <span>Playlists</span>
                    <span className="tabular-nums">
                      {matchingPlaylists.length}
                    </span>
                  </div>
                  <div className="space-y-0.5">
                    {matchingPlaylists.map((p) =>
                      renderPlaylistRow(p, { preserveFolder: true }),
                    )}
                  </div>
                </section>
              )}

              {matchingVaultStreams.length > 0 && (
                <section className="space-y-1">
                  <div
                    className="px-1.5 flex items-center justify-between text-[10.5px] font-semibold uppercase tracking-wider"
                    style={{ color: "var(--text-muted)" }}
                  >
                    <span>Vault Streams</span>
                    <span className="tabular-nums">
                      {matchingVaultStreams.length}
                    </span>
                  </div>
                  <div className="space-y-0.5">
                    {matchingVaultStreams
                      .slice(0, vaultVisibleLimit)
                      .map(renderVaultRow)}
                    {hasMoreSidebarVault && (
                      <div
                        ref={vaultLoadMoreRef}
                        className="pt-1 flex justify-center"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setVaultVisibleLimit((prev) =>
                              Math.min(
                                matchingVaultStreams.length,
                                prev + VAULT_SIDEBAR_BATCH_SIZE,
                              ),
                            )
                          }
                          className="h-7 px-3 rounded-lg border text-[11px] font-medium hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                          style={{
                            borderColor: "var(--border-subtle)",
                            color: "var(--text-secondary)",
                          }}
                        >
                          Load more (
                          {matchingVaultStreams.length - vaultVisibleLimit})
                        </button>
                      </div>
                    )}
                  </div>
                </section>
              )}
            </div>
          )
        ) : activeSection === "pinned" ? (
          <section className="space-y-1" aria-label="Pinned playlists">
            {matchingPinnedPlaylists.length === 0 ? (
              <div
                className="px-2 py-6 text-center text-xs"
                style={{ color: "var(--text-muted)" }}
              >
                No pinned playlists yet. Open a playlist's menu to pin it here.
              </div>
            ) : (
              <div className="space-y-0.5">
                {matchingPinnedPlaylists.map((p) =>
                  renderPlaylistRow(p, { preserveFolder: true }),
                )}
              </div>
            )}
          </section>
        ) : activeSection === "playlists" ? (
          <section className="space-y-1.5" aria-label="Playlists">
            {/* Scratch Mix Shortcut */}
            {(() => {
              const isScratchSlotDropTarget =
                hoveredSlotDropTabKey === "scratch" ||
                slotDropRowKey === "scratch";
              const isScratchActive = activeTabKey === "scratch";
              return (
                <button
                  type="button"
                  data-stream-slot-drop-tab="scratch"
                  data-stream-slot-drop-label="Scratch Mix"
                  onDragOver={(e) => {
                    if (isVaultStreamDragEvent(e)) {
                      e.preventDefault();
                      e.stopPropagation();
                      e.dataTransfer.dropEffect = "copy";
                      setSlotDropRowKey("scratch");
                      onSlotDropHoverChange?.({
                        targetTabKey: "scratch",
                        targetLabel: "Scratch Mix",
                      });
                      return;
                    }
                    if (!isStreamSlotDragEvent(e) && !activeSlotDrag) return;
                    if (activeSlotDrag?.sourceTabKey === "scratch") return;
                    e.preventDefault();
                    e.stopPropagation();
                    e.dataTransfer.dropEffect =
                      e.altKey || e.ctrlKey ? "copy" : "move";
                    setSlotDropRowKey("scratch");
                    onSlotDropHoverChange?.({
                      targetTabKey: "scratch",
                      targetLabel: "Scratch Mix",
                    });
                  }}
                  onDragLeave={(e) => {
                    if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                      setSlotDropRowKey((prev) =>
                        prev === "scratch" ? null : prev,
                      );
                      onSlotDropHoverChange?.(null, "scratch");
                    }
                  }}
                  onDrop={(e) => {
                    if (isVaultStreamDragEvent(e)) {
                      const streamId = readVaultStreamDragId(e);
                      clearDragState();
                      if (!streamId) return;
                      e.preventDefault();
                      e.stopPropagation();
                      onDropVaultStreamToTab?.(streamId, "scratch");
                      return;
                    }
                    if (!isStreamSlotDragEvent(e) && !activeSlotDrag) return;
                    const payload = readStreamSlotDragPayload(
                      e,
                      activeSlotDrag ?? null,
                    );
                    const mode = e.altKey || e.ctrlKey ? "copy" : "move";
                    clearDragState();
                    if (!payload || payload.sourceTabKey === "scratch") return;
                    e.preventDefault();
                    e.stopPropagation();
                    onDropStreamSlotToTab?.(payload, "scratch", mode);
                  }}
                  onClick={() => {
                    onOpenScratchMixTab();
                    if (isMobileDrawer) onCloseMobile();
                  }}
                  className={`w-full rounded-lg flex items-center justify-between gap-2 transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer ${rowHeightClass} ${
                    isScratchSlotDropTarget ? "ring-1 ring-[var(--accent)]" : ""
                  }`}
                  style={{
                    paddingLeft: getRowPaddingLeft(0),
                    backgroundColor: isScratchSlotDropTarget
                      ? "var(--accent-soft)"
                      : undefined,
                    color:
                      isScratchSlotDropTarget || isScratchActive
                        ? "var(--accent)"
                        : "var(--text-secondary)",
                  }}
                >
                  <span className="inline-flex items-center gap-1.5 min-w-0">
                    <SlidersHorizontal
                      className={`${
                        isMobileDrawer ? "w-4 h-4" : "w-3.5 h-3.5"
                      } shrink-0`}
                      style={{
                        color:
                          isScratchSlotDropTarget || isScratchActive
                            ? "var(--accent)"
                            : "var(--text-muted)",
                      }}
                    />
                    <span
                      className={`truncate font-normal ${
                        isMobileDrawer ? "text-[13px]" : "text-[12.5px]"
                      }`}
                      style={{
                        color:
                          isScratchSlotDropTarget || isScratchActive
                            ? "var(--accent)"
                            : "var(--text-secondary)",
                      }}
                    >
                      Scratch Mix
                    </span>
                  </span>
                  {scratchTabOpen && (
                    <span
                      className="text-[10.5px] font-medium shrink-0"
                      style={{
                        color: isScratchActive
                          ? "var(--accent)"
                          : "var(--text-muted)",
                      }}
                    >
                      Open
                    </span>
                  )}
                </button>
              );
            })()}

            {focusedFolder ? (
              /* Drilled-Down Folder View */
              <>
                <div
                  className="px-1.5 py-1 rounded-lg border flex items-center justify-between gap-1.5"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <div className="flex items-center gap-1.5 min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() =>
                        setFocusedFolderId(focusedFolder.parentId ?? null)
                      }
                      aria-label="Back to parent folder"
                      className="h-7 w-7 rounded-md flex items-center justify-center shrink-0 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                      style={{ color: "var(--text-primary)" }}
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                    </button>
                    <span
                      className="shrink-0"
                      style={{
                        color:
                          resolvedFolderColorMap.get(focusedFolder.id) ??
                          "var(--accent)",
                      }}
                    >
                      {focusedFolder.icon ? (
                        <DynamicIcon
                          name={focusedFolder.icon}
                          className="w-3.5 h-3.5"
                        />
                      ) : (
                        <FolderOpen className="w-3.5 h-3.5" />
                      )}
                    </span>
                    <span
                      className="text-xs font-semibold truncate"
                      style={{ color: "var(--text-primary)" }}
                      title={focusedBreadcrumb.map((b) => b.name).join(" / ")}
                    >
                      {focusedFolder.name}
                    </span>
                  </div>

                  <div className="flex items-center gap-0.5 shrink-0">
                    {scopedExpandFolderIds.length > 0 && (
                      <button
                        type="button"
                        onClick={handleToggleExpandAllFolders}
                        aria-label={
                          areAllScopedFoldersExpanded
                            ? "Collapse all subfolders"
                            : "Expand all subfolders"
                        }
                        className="h-7 w-7 rounded-md flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {areAllScopedFoldersExpanded ? (
                          <ChevronsDownUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronsUpDown className="w-3.5 h-3.5" />
                        )}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setCreatingSubfolderParentId((prev) =>
                          prev === focusedFolder.id ? null : focusedFolder.id,
                        );
                        setNewSubfolderName("");
                      }}
                      aria-label="New subfolder"
                      className="h-7 w-7 rounded-md flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                      style={{ color: "var(--text-muted)" }}
                    >
                      <FolderPlus className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onCreatePlaylistTab(focusedFolder.id);
                        if (isMobileDrawer) onCloseMobile();
                      }}
                      aria-label={`New playlist in ${focusedFolder.name}`}
                      className="h-7 w-7 rounded-md flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                      style={{ color: "var(--text-muted)" }}
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {creatingSubfolderParentId === focusedFolder.id && (
                  <form
                    onSubmit={(e) =>
                      handleCommitNewSubfolder(e, focusedFolder.id)
                    }
                    className="flex items-center gap-1 px-0.5"
                  >
                    <input
                      type="text"
                      value={newSubfolderName}
                      onChange={(e) => setNewSubfolderName(e.target.value)}
                      placeholder="Subfolder name..."
                      autoFocus
                      className="flex-1 min-w-0 h-8 px-2.5 rounded-lg border text-xs outline-none focus:border-[var(--accent)]"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-primary)",
                      }}
                    />
                    <button
                      type="submit"
                      className="h-8 w-8 rounded-lg flex items-center justify-center shrink-0 cursor-pointer"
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
                      className="h-8 w-8 rounded-lg border flex items-center justify-center shrink-0 cursor-pointer"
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

                {(() => {
                  const directSubfolders =
                    foldersByParent.get(focusedFolder.id) ?? [];
                  const directPlaylists =
                    presetsByFolder.get(focusedFolder.id) ?? [];
                  return (
                    <div className="space-y-0.5">
                      {directSubfolders.map((sub) => renderFolderNode(sub, 0))}
                      {directPlaylists.map((p) =>
                        renderPlaylistRow(p, { depth: 0, inTree: true }),
                      )}
                      {directSubfolders.length === 0 &&
                        directPlaylists.length === 0 && (
                          <div
                            className="px-2 py-5 text-xs text-center"
                            style={{ color: "var(--text-muted)" }}
                          >
                            Empty folder.
                          </div>
                        )}
                    </div>
                  );
                })()}
              </>
            ) : (
              <>
                <div className="px-1.5 pt-1 flex items-center justify-between gap-1">
                  <span
                    className="text-[10.5px] font-semibold uppercase tracking-wider"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Library
                  </span>
                  <div className="flex items-center gap-0.5">
                    {playlistFolders.length > 0 && (
                      <button
                        type="button"
                        onClick={handleToggleExpandAllFolders}
                        title={
                          areAllScopedFoldersExpanded
                            ? "Collapse all folders"
                            : "Expand all folders"
                        }
                        aria-label={
                          areAllScopedFoldersExpanded
                            ? "Collapse all folders"
                            : "Expand all folders"
                        }
                        className="h-6 w-6 rounded-md flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {areAllScopedFoldersExpanded ? (
                          <ChevronsDownUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronsUpDown className="w-3.5 h-3.5" />
                        )}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setCreatingRootFolder((v) => !v);
                        setNewFolderName("");
                      }}
                      title="New folder"
                      aria-label="New folder"
                      className="h-6 w-6 rounded-md flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer"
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
                      title="New playlist"
                      aria-label="New playlist"
                      className="h-6 w-6 rounded-md flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                      style={{ color: "var(--text-muted)" }}
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {creatingRootFolder && (
                  <form
                    onSubmit={handleCommitNewRootFolder}
                    className="flex items-center gap-1 px-0.5 pb-1"
                  >
                    <input
                      type="text"
                      value={newFolderName}
                      onChange={(e) => setNewFolderName(e.target.value)}
                      placeholder="Folder name..."
                      autoFocus
                      className="flex-1 min-w-0 h-8 px-2.5 rounded-lg border text-xs outline-none focus:border-[var(--accent)]"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-primary)",
                      }}
                    />
                    <button
                      type="submit"
                      className="h-8 w-8 rounded-lg flex items-center justify-center shrink-0 cursor-pointer"
                      style={{
                        backgroundColor: "var(--accent)",
                        color: "var(--accent-fg)",
                      }}
                      aria-label="Create folder"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCreatingRootFolder(false);
                        setNewFolderName("");
                      }}
                      className="h-8 w-8 rounded-lg border flex items-center justify-center shrink-0 cursor-pointer"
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

                <div className="space-y-0.5">
                  {(foldersByParent.get(null) ?? []).map((folder) =>
                    renderFolderNode(folder, 0),
                  )}

                  {/* Unfiled Playlists & Root Folder Drop Zone */}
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
                        return;
                      }
                      if (
                        types.includes(FOLDER_DRAG_MIME) ||
                        dragFolderIdRef.current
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
                        return;
                      }
                      if (
                        types.includes(FOLDER_DRAG_MIME) ||
                        dragFolderIdRef.current
                      ) {
                        const folderId =
                          e.dataTransfer.getData(FOLDER_DRAG_MIME) ||
                          dragFolderIdRef.current;
                        clearDragState();
                        if (folderId) {
                          e.preventDefault();
                          const rootFolders = (
                            foldersByParent.get(null) ?? []
                          ).filter((f) => f.id !== folderId);
                          onUpdatePlaylistFolder(folderId, {
                            parentId: null,
                            sortOrder: rootFolders.length,
                          });
                        }
                      }
                    }}
                    className={`space-y-0.5 rounded-lg ${
                      playlistFolderDropId === "__unfiled__"
                        ? "ring-1 ring-[var(--accent)] p-0.5"
                        : ""
                    }`}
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
                          className="px-2 pt-2 pb-0.5 text-[10px] font-semibold uppercase tracking-wider"
                          style={{ color: "var(--text-muted)" }}
                        >
                          Unfiled
                        </div>
                      )}
                    {unfiledPresets.map((p) =>
                      renderPlaylistRow(p, { depth: 0, inTree: true }),
                    )}
                  </div>

                  {presets.length === 0 && playlistFolders.length === 0 && (
                    <div
                      className="px-2 py-5 text-center text-xs"
                      style={{ color: "var(--text-muted)" }}
                    >
                      No playlists yet. Click + above to create one.
                    </div>
                  )}
                </div>
              </>
            )}
          </section>
        ) : (
          /* BROWSE VAULT TAB (keeps compact native folder select dropdown) */
          <section className="space-y-2" aria-label="Vault streams">
            <select
              value={vaultFolderFilter}
              onChange={(e) => setVaultFolderFilter(e.target.value)}
              className={`w-full ${
                isMobileDrawer ? "h-9" : "h-8"
              } px-2.5 rounded-lg border text-xs font-medium outline-none focus:border-[var(--accent)]`}
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
              aria-label="Filter Vault by folder"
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
                className="px-2 py-6 text-center text-xs space-y-1.5"
                style={{ color: "var(--text-muted)" }}
              >
                <div>No tracks in this folder.</div>
                {vaultFolderFilter !== "all" && (
                  <button
                    type="button"
                    onClick={() => setVaultFolderFilter("all")}
                    className="text-xs font-semibold underline cursor-pointer"
                    style={{ color: "var(--accent)" }}
                  >
                    Show all Vault folders
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-0.5">
                {matchingVaultStreams
                  .slice(0, vaultVisibleLimit)
                  .map(renderVaultRow)}
                {hasMoreSidebarVault && (
                  <div
                    ref={vaultLoadMoreRef}
                    className="pt-1.5 flex justify-center"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setVaultVisibleLimit((prev) =>
                          Math.min(
                            matchingVaultStreams.length,
                            prev + VAULT_SIDEBAR_BATCH_SIZE,
                          ),
                        )
                      }
                      className="h-8 px-3 rounded-lg border text-xs font-medium hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                      style={{
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-secondary)",
                      }}
                    >
                      Load more ({matchingVaultStreams.length - vaultVisibleLimit}
                      )
                    </button>
                  </div>
                )}
              </div>
            )}
          </section>
        )}
      </div>

      {/* Portal: Context / 3-Dots Menu (Desktop Popover, Mobile Bottom Action Sheet) */}
      {openMenu &&
        typeof document !== "undefined" &&
        createPortal(
          <>
            {/* Mobile Bottom Action Sheet (< lg) */}
            <div
              className="lg:hidden fixed inset-0 z-[95] flex flex-col justify-end"
              role="dialog"
              aria-modal="true"
              aria-label="Item actions"
            >
              <div
                className="fixed inset-0 bg-black/45"
                onClick={() => {
                  setOpenMenu(null);
                  setMoveFolderMenuOpen(false);
                }}
                aria-hidden="true"
              />
              <div
                data-streamer-sidebar-menu="true"
                className="relative z-10 w-full rounded-t-2xl border-t pt-2 pb-5 px-2 space-y-0.5 max-h-[82dvh] overflow-y-auto"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--border-strong)",
                }}
              >
                <div className="pb-2 flex justify-center">
                  <div
                    className="w-9 h-1 rounded-full"
                    style={{ backgroundColor: "var(--border-strong)" }}
                  />
                </div>
                {renderMenuContent(true)}
              </div>
            </div>

            {/* Desktop Floating Popover (>= lg) */}
            <div
              data-streamer-sidebar-menu="true"
              className="hidden lg:block fixed z-[95] w-52 rounded-xl border p-1 space-y-0.5"
              style={{
                top: openMenu.y,
                left: openMenu.x,
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-strong)",
                boxShadow: "var(--shadow-popover)",
              }}
            >
              {renderMenuContent(false)}
            </div>
          </>,
          document.body,
        )}

      {/* Combined "Edit & Icon" Modal */}
      <StreamerItemEditModal
        target={editTarget}
        onClose={() => setEditTarget(null)}
        onSavePlaylist={(id, patch) => onUpdatePreset(id, patch)}
        onSaveFolder={(id, patch) => onUpdatePlaylistFolder(id, patch)}
      />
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

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onCloseMobile();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen, onCloseMobile]);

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
      {/* Desktop Resizable Left Sidebar (>= lg) */}
      {!isCollapsedDesktop && (
        <div className="hidden lg:block h-full shrink-0">
          <aside
            className="relative h-full flex flex-col border-r shrink-0 select-none"
            style={{
              width: sidebarWidth,
              backgroundColor: "var(--bg-sidebar)",
              borderColor: "var(--border-subtle)",
            }}
            aria-label="Playlists and Vault sidebar"
          >
            <StreamerSidebarBody {...props} isMobileDrawer={false} />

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

      {/* Mobile & Tablet Slide-Over Left Drawer (< lg): 86vw, max 340px, solid scrim */}
      {mobileOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 flex"
          role="dialog"
          aria-modal="true"
          aria-label="Library sidebar"
        >
          <div
            className="fixed inset-0 bg-black/45"
            onClick={onCloseMobile}
            aria-hidden="true"
          />

          <aside
            className="relative z-10 w-[86vw] max-w-[340px] h-full border-r flex flex-col overflow-hidden"
            style={{
              backgroundColor: "var(--bg-sidebar)",
              borderColor: "var(--border-strong)",
            }}
          >
            <StreamerSidebarBody {...props} isMobileDrawer={true} />
          </aside>
        </div>
      )}
    </>
  );
};
