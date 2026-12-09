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
  Smile,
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
import { resolveStreamerTabLocalLayout } from "../../utils/streamerLocalLayout";
import { resolveStreamerLocalSlotAudio } from "../../utils/streamerLocalAudio";
import {
  ActiveStreamSlotDrag,
  isStreamSlotDragEvent,
  isVaultStreamDragEvent,
  readStreamSlotDragPayload,
  readVaultStreamDragId,
  STREAM_VAULT_ITEM_DRAG_MIME,
  StreamSlotDropHover,
} from "../../utils/streamerSlotDrag";
import { DynamicIcon } from "../IconLibrary";
import { IconPickerPopover } from "../IconPicker";
import { getDescendantFolderIds } from "./StreamVaultSidebar";

export const DEFAULT_STREAMER_SIDEBAR_WIDTH = 252;
export const MIN_STREAMER_SIDEBAR_WIDTH = 200;
export const MAX_STREAMER_SIDEBAR_WIDTH = 380;

const EXPANDED_FOLDERS_KEY = "kanso_streamer_playlist_folders_expanded_v1";
const ACTIVE_SECTION_KEY = "kanso_streamer_sidebar_section_v1";
const PLAYLIST_DRAG_MIME = "application/x-kanso-stream-playlist-id";
const FOLDER_DRAG_MIME = "application/x-kanso-stream-playlist-folder-id";
const VAULT_SIDEBAR_BATCH_SIZE = 48;

const STREAMER_FOLDER_PALETTE: { id: string; label: string; color: string }[] = [
  { id: "teal", label: "Teal", color: "#0D9488" },
  { id: "indigo", label: "Indigo", color: "#6366F1" },
  { id: "amber", label: "Amber", color: "#D97706" },
  { id: "sage", label: "Sage", color: "#16A34A" },
  { id: "rose", label: "Rose", color: "#E11D48" },
  { id: "cobalt", label: "Cobalt", color: "#2563EB" },
  { id: "plum", label: "Plum", color: "#8B5CF6" },
  { id: "stone", label: "Stone", color: "#78716C" },
];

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

interface SidebarVaultRowProps {
  stream: StreamItem;
  alreadyStacked: boolean;
  isBrokenThumb: boolean;
  hasActions: boolean;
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
        className="group rounded-lg p-1.5 flex items-center gap-2 transition-colors hover:bg-[var(--bg-surface-hover)] cursor-grab active:cursor-grabbing [content-visibility:auto]"
        style={{ containIntrinsicSize: "auto 44px" }}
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
            {!isBrokenThumb ? (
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

        {hasActions && (
          <button
            type="button"
            data-streamer-sidebar-menu-trigger="true"
            onClick={(e) => onOpenMenu(e, stream.id)}
            className="h-6 w-6 rounded flex lg:hidden items-center justify-center shrink-0 hover:bg-[var(--bg-surface)] cursor-pointer"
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

interface SidebarContentProps extends StreamerLeftSidebarProps {
  isMobileDrawer: boolean;
  hideDrawerHeader?: boolean;
}

const StreamerSidebarBody: React.FC<SidebarContentProps> = ({
  isMobileDrawer,
  hideDrawerHeader = false,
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

  // Folder & playlist icon picker popover state
  const [iconPickerFolderId, setIconPickerFolderId] = useState<string | null>(
    null,
  );
  const [iconPickerPresetId, setIconPickerPresetId] = useState<string | null>(
    null,
  );

  // Drill-down folder navigation inside Playlists section
  const [focusedFolderId, setFocusedFolderId] = useState<string | null>(null);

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
  const [playlistRowDropTarget, setPlaylistRowDropTarget] = useState<{
    presetId: string;
    position: "before" | "after";
  } | null>(null);
  const [slotDropRowKey, setSlotDropRowKey] = useState<string | null>(null);

  const handleSelectSection = (section: SidebarSectionTab) => {
    setActiveSection(section);
    setInfoPreview(null);
    setOpenMenu(null);
    setIconPickerFolderId(null);
    setIconPickerPresetId(null);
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

  const folderPlaylistCountMap = useMemo(() => {
    const map = new Map<string, number>();
    const countRecursive = (
      folderId: string,
      visiting: Set<string>,
    ): number => {
      const cached = map.get(folderId);
      if (cached !== undefined) return cached;
      if (visiting.has(folderId)) return 0;
      visiting.add(folderId);
      let total = (presetsByFolder.get(folderId) ?? []).length;
      for (const sub of foldersByParent.get(folderId) ?? []) {
        total += countRecursive(sub.id, visiting);
      }
      visiting.delete(folderId);
      map.set(folderId, total);
      return total;
    };
    for (const f of playlistFolders) {
      countRecursive(f.id, new Set());
    }
    return map;
  }, [playlistFolders, presetsByFolder, foldersByParent]);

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
        STREAMER_FOLDER_PALETTE[idx % STREAMER_FOLDER_PALETTE.length].color;
      visit(rootFolder, autoColor, visited);
    });
    for (const f of playlistFolders) {
      if (!map.has(f.id)) {
        map.set(f.id, f.color?.trim() || STREAMER_FOLDER_PALETTE[0].color);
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

  const matchingPinnedPlaylists = useMemo(() => {
    if (!normalizedQuery) return pinnedPresets;
    return pinnedPresets.filter((p) =>
      matchesPlaylistQuery(p, normalizedQuery),
    );
  }, [normalizedQuery, pinnedPresets, folderById]);

  const matchingPlaylists = useMemo(() => {
    if (!normalizedQuery) return [];
    return [...presets]
      .filter((p) => matchesPlaylistQuery(p, normalizedQuery))
      .sort(comparePlaylists);
  }, [normalizedQuery, presets, folderById]);

  const matchingVaultStreams = useMemo(() => {
    return streams.filter((s) => {
      if (activeVaultDescendants) {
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
    setIconPickerFolderId(null);
    setIconPickerPresetId(null);
    const rect = e.currentTarget.getBoundingClientRect();
    const menuWidth = 192;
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
        window.innerHeight - (payload.kind === "folder" ? 340 : 290),
        e.clientY ? e.clientY : rect.bottom + 4,
      ),
    );
    setOpenMenu({ ...payload, x, y });
  };

  const handleOpenPlaylist = (
    presetId: string,
    options?: { preview?: boolean },
  ) => {
    setInfoPreview(null);
    onOpenPlaylistTab(presetId, {
      preview: options?.preview ?? !isMobileDrawer,
    });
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

  const renderPlaylistRow = (
    preset: StreamPreset,
    depth = 0,
    options?: { preserveFolder?: boolean },
  ) => {
    const isActiveTab = activeTabKey === preset.id;
    const isOpenTab = openPresetSet.has(preset.id);
    const playingCount = playingCountByTab[preset.id] || 0;
    const trackCount =
      preset.slots && preset.slots.length > 0
        ? preset.slots.length
        : preset.streamIds.length;
    const isRenaming = renamingPresetId === preset.id;
    const isInfoOpen = infoPreview?.presetId === preset.id;
    const isMenuOpenHere =
      openMenu?.kind === "playlist" && openMenu.presetId === preset.id;
    const isIconPickerOpenHere = iconPickerPresetId === preset.id;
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
        draggable={!isRenaming}
        onDragStart={(e) => {
          if (isRenaming) {
            e.preventDefault();
            return;
          }
          e.stopPropagation();
          e.dataTransfer.setData(PLAYLIST_DRAG_MIME, preset.id);
          e.dataTransfer.effectAllowed = "move";
          dragPlaylistIdRef.current = preset.id;
        }}
        onDragEnd={clearDragState}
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
          e.dataTransfer.dropEffect =
            e.altKey || e.ctrlKey ? "copy" : "move";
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
          backgroundColor: isSlotDropTarget
            ? "var(--accent-soft)"
            : isActiveTab
              ? "color-mix(in srgb, var(--accent) 11%, transparent)"
              : undefined,
        }}
        className={`relative group flex items-center gap-1.5 ${
          isMobileDrawer ? "min-h-[34px] px-2 py-1" : "min-h-[26px] px-1.5 py-0.5"
        } rounded-lg transition-colors ${
          isActiveTab ? "" : "hover:bg-[var(--bg-surface-hover)]"
        } ${isSlotDropTarget ? "ring-1 ring-[var(--accent)]" : ""}`}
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

        {/* Clickable Custom Playlist Icon Slot (with mini pin badge if pinned) */}
        <div className="relative shrink-0">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setInfoPreview(null);
              setOpenMenu(null);
              setIconPickerFolderId(null);
              setIconPickerPresetId((prev) =>
                prev === preset.id ? null : preset.id,
              );
            }}
            title="Change playlist icon"
            aria-label={`Change icon for ${preset.name}`}
            className={`relative h-5 w-5 rounded flex items-center justify-center transition-colors hover:bg-[var(--bg-surface)] cursor-pointer ${
              isIconPickerOpenHere ? "ring-1 ring-[var(--accent)]" : ""
            }`}
            style={{
              backgroundColor: isIconPickerOpenHere
                ? "var(--accent-soft)"
                : "transparent",
              color:
                preset.icon || isActiveTab || preset.pinned
                  ? "var(--accent)"
                  : "var(--text-muted)",
            }}
          >
            {preset.icon ? (
              <DynamicIcon name={preset.icon} className="w-3.5 h-3.5" />
            ) : (
              <ListMusic className="w-3.5 h-3.5" />
            )}
            {preset.pinned && (
              <span
                className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full flex items-center justify-center border pointer-events-none"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--accent)",
                }}
                aria-hidden="true"
              >
                <Pin className="w-2 h-2 fill-current" />
              </span>
            )}
          </button>
          <IconPickerPopover
            open={isIconPickerOpenHere}
            onClose={() => setIconPickerPresetId(null)}
            value={preset.icon}
            onChange={(iconKey) =>
              onUpdatePreset(preset.id, { icon: iconKey })
            }
            onClear={() =>
              onUpdatePreset(preset.id, { icon: undefined })
            }
            allowClear
            title="Playlist Icon"
          />
        </div>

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
            className="flex-1 min-w-0 flex items-center"
          >
            <input
              type="text"
              value={renamePresetDraft}
              onChange={(e) => setRenamePresetDraft(e.target.value)}
              onFocus={(e) => e.currentTarget.select()}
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
          <div
            role="button"
            tabIndex={0}
            onClick={(e) =>
              handleOpenPlaylist(preset.id, {
                preview: !(e.ctrlKey || e.metaKey) && !isMobileDrawer,
              })
            }
            onDoubleClick={(e) => {
              e.stopPropagation();
              handleOpenPlaylist(preset.id, { preview: false });
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                handleOpenPlaylist(preset.id, {
                  preview: !(e.ctrlKey || e.metaKey) && !isMobileDrawer,
                });
              } else if (e.key === "F2") {
                e.preventDefault();
                e.stopPropagation();
                setRenamingPresetId(preset.id);
                setRenamePresetDraft(preset.name);
              }
            }}
            className="flex-1 min-w-0 flex items-center gap-1.5 text-left cursor-pointer outline-none focus-visible:underline"
            title={
              isOpenTab
                ? `Switch to "${preset.name}" tab · Double-click to keep open`
                : `Preview "${preset.name}" · Double-click to open permanently`
            }
          >
            <span
              className={`${
                isMobileDrawer ? "text-[12px]" : "text-[11.5px]"
              } ${
                isActiveTab
                  ? "font-semibold"
                  : "font-medium group-hover:text-[var(--text-primary)]"
              } truncate`}
              style={{
                color: isActiveTab ? "var(--accent)" : "var(--text-secondary)",
              }}
            >
              {preset.name}
            </span>
          </div>
        )}

        {!isRenaming && (
          <div className="flex items-center gap-0.5 shrink-0">
            {/* Explicit "i" Info Preview Trigger (visible on hover/focus on desktop, always on touch) */}
            <button
              type="button"
              data-streamer-info-trigger="true"
              onClick={(e) => handleClickInfoButton(e, preset.id)}
              title="Preview tracks in playlist"
              aria-label={`Preview tracks in ${preset.name}`}
              aria-expanded={isInfoOpen}
              className={`h-5 w-5 rounded items-center justify-center transition-colors hover:bg-[var(--bg-surface)] cursor-pointer ${
                isInfoOpen
                  ? "inline-flex"
                  : "inline-flex lg:hidden lg:group-hover:inline-flex lg:group-focus-within:inline-flex"
              }`}
              style={{
                color: isInfoOpen ? "var(--accent)" : "var(--text-muted)",
              }}
            >
              <Info className="w-3 h-3" />
            </button>

            <button
              type="button"
              data-streamer-sidebar-menu-trigger="true"
              onClick={(e) =>
                openPortalMenu(e, { kind: "playlist", presetId: preset.id })
              }
              title="Playlist options"
              aria-label={`Options for ${preset.name}`}
              className="h-5 w-5 rounded inline-flex lg:hidden items-center justify-center hover:bg-[var(--bg-surface)] cursor-pointer"
              style={{
                color: isMenuOpenHere ? "var(--accent)" : "var(--text-muted)",
              }}
            >
              <MoreHorizontal className="w-3.5 h-3.5" />
            </button>

            {isActiveTab ? (
              <span
                className="w-3.5 h-3.5 inline-flex items-center justify-center shrink-0"
                title={
                  playingCount > 0
                    ? `Active tab · ${playingCount} playing`
                    : `Active tab · ${trackCount} ${trackCount === 1 ? "track" : "tracks"}`
                }
                aria-label="Active playlist"
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    playingCount > 0 ? "animate-pulse" : ""
                  }`}
                  style={{ backgroundColor: "var(--accent)" }}
                />
              </span>
            ) : (
              <span
                className="text-[10.5px] tabular-nums shrink-0"
                style={{
                  color: "var(--text-muted)",
                }}
                title={`${trackCount} ${trackCount === 1 ? "track" : "tracks"}${isOpenTab ? " · Open tab" : ""}`}
              >
                {trackCount}
              </span>
            )}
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
    const isMenuOpenHere =
      openMenu?.kind === "folder" && openMenu.folderId === folder.id;
    const totalHere = folderPlaylistCountMap.get(folder.id) ?? childPlaylists.length;
    const hasNestedContent =
      childFolders.length > 0 ||
      childPlaylists.length > 0 ||
      creatingSubfolderParentId === folder.id;
    const folderColor =
      resolvedFolderColorMap.get(folder.id) ?? STREAMER_FOLDER_PALETTE[0].color;
    const isRootCard = depth === 0;
    const isDropHighlighted = dropMode === "inside" || isPlaylistDrop;

    return (
      <div
        key={folder.id}
        className={`transition-colors ${
          isRootCard
            ? "rounded-xl border p-1.5 space-y-0.5"
            : "rounded-lg space-y-0.5"
        } ${isDropHighlighted ? "ring-1 ring-[var(--accent)]" : ""}`}
        style={{
          backgroundColor: isDropHighlighted
            ? "var(--accent-soft)"
            : isRootCard
              ? `color-mix(in srgb, ${folderColor} 4.5%, var(--bg-surface-subtle))`
              : undefined,
          borderColor: isRootCard
            ? isDropHighlighted
              ? "var(--accent)"
              : `color-mix(in srgb, ${folderColor} 18%, var(--border-subtle))`
            : undefined,
        }}
      >
        <div
          draggable={!isRenaming}
          onDragStart={(e) => {
            if (isRenaming) {
              e.preventDefault();
              return;
            }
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
              if (wouldCreateFolderCycle(draggedId, candidateParent, folderById)) {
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
              if (wouldCreateFolderCycle(draggedId, candidateParent, folderById)) {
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
          className={`relative group flex items-center gap-1.5 ${
            isMobileDrawer ? "min-h-[34px] px-1.5 py-1" : "min-h-[28px] px-1 py-0.5"
          } rounded-lg hover:bg-[var(--bg-surface-hover)] transition-colors`}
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
            className="h-4 w-4 rounded flex items-center justify-center shrink-0 hover:bg-[var(--bg-surface)] cursor-pointer opacity-75 hover:opacity-100"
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
                setIconPickerPresetId(null);
                setOpenMenu(null);
                setIconPickerFolderId((prev) =>
                  prev === folder.id ? null : folder.id,
                );
              }}
              title="Change folder icon"
              aria-label={`Change icon for ${folder.name}`}
              className={`h-5 w-5 rounded flex items-center justify-center transition-colors hover:bg-[var(--bg-surface)] cursor-pointer ${
                iconPickerFolderId === folder.id ? "ring-1 ring-[var(--accent)]" : ""
              }`}
              style={{
                backgroundColor: "transparent",
                color: folderColor,
              }}
            >
              {folder.icon && folder.icon !== "Folder" ? (
                <DynamicIcon name={folder.icon} className="w-3.5 h-3.5" />
              ) : isExpanded && hasNestedContent ? (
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
                onFocus={(e) => e.currentTarget.select()}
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
            <div
              role="button"
              tabIndex={0}
              onClick={() => toggleFolderExpand(folder.id)}
              onDoubleClick={(e) => {
                e.stopPropagation();
                setRenamingFolderId(folder.id);
                setRenameFolderDraft(folder.name);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  toggleFolderExpand(folder.id);
                }
              }}
              className="flex-1 min-w-0 flex items-center gap-1.5 text-left cursor-pointer outline-none focus-visible:underline"
              title={`${folder.name} · Click to toggle, double-click to rename`}
            >
              <span
                className={`${
                  isRootCard
                    ? isMobileDrawer
                      ? "text-[12.5px]"
                      : "text-[12px]"
                    : isMobileDrawer
                      ? "text-[12px]"
                      : "text-[11.5px]"
                } font-bold truncate`}
                style={{ color: "var(--text-primary)" }}
              >
                {folder.name}
              </span>
            </div>
          )}

          {!isRenaming && (
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                data-streamer-sidebar-menu-trigger="true"
                onClick={(e) =>
                  openPortalMenu(e, { kind: "folder", folderId: folder.id })
                }
                title="Folder options"
                aria-label={`Folder options for ${folder.name}`}
                className="h-5 w-5 rounded inline-flex lg:hidden items-center justify-center hover:bg-[var(--bg-surface)] cursor-pointer"
                style={{
                  color: isMenuOpenHere ? "var(--accent)" : "var(--text-muted)",
                }}
              >
                <MoreHorizontal className="w-3.5 h-3.5" />
              </button>

              {totalHere > 0 && (
                <span
                  className="text-[10.5px] tabular-nums shrink-0"
                  style={{
                    color: "var(--text-muted)",
                  }}
                >
                  {totalHere}
                </span>
              )}
            </div>
          )}
        </div>

        {/* Stepped Children for Nested Subfolders & Playlists (no vertical guide line) */}
        {((isExpanded && hasNestedContent) ||
          creatingSubfolderParentId === folder.id) && (
          <div
            className={`${
              isMobileDrawer ? "pl-4" : "pl-3.5"
            } mt-0.5 space-y-0.5`}
          >
            {/* Inline Subfolder Creation Input */}
            {creatingSubfolderParentId === folder.id && (
              <form
                onSubmit={(e) => handleCommitNewSubfolder(e, folder.id)}
                className="flex items-center gap-1 pr-1 py-0.5"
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
                {childPlaylists.map((preset) =>
                  renderPlaylistRow(preset, depth + 1),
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
    activeSection === "vault" &&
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
      onStackStream={onStackStream}
      onBrokenThumb={handleBrokenVaultThumb}
      onOpenMenu={handleOpenVaultRowMenu}
    />
  );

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
      {/* Tablet Modal Header (X button to close) */}
      {isMobileDrawer && !hideDrawerHeader && (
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

      {/* Top Section-Scoped Search Bar + Segmented 3-Pill Switcher */}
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
            placeholder={
              activeSection === "pinned"
                ? "Search pinned playlists..."
                : activeSection === "playlists"
                  ? "Search playlists..."
                  : "Search Vault streams..."
            }
            className="w-full h-8 pl-8 pr-7 rounded-lg border text-xs outline-none"
            style={{
              backgroundColor: "var(--bg-surface-subtle)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
            }}
            aria-label={
              activeSection === "pinned"
                ? "Search pinned playlists"
                : activeSection === "playlists"
                  ? "Search playlists"
                  : "Search Vault streams"
            }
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

        {/* Segmented 3-Pills Switcher: Pinned | Playlists | Browse */}
        <div
          role="tablist"
          aria-label="Sidebar sections"
          className="grid grid-cols-3 p-0.5 rounded-full border gap-0.5 w-full"
          style={{
            backgroundColor: "var(--bg-surface-subtle)",
            borderColor: "var(--border-subtle)",
          }}
        >
          {(
            [
              { id: "pinned", label: "Pinned", title: `Pinned (${pinnedPresets.length})` },
              { id: "playlists", label: "Playlists", title: `Playlists (${presets.length})` },
              { id: "vault", label: "Browse", title: `Browse Vault (${streams.length})` },
            ] as const
          ).map((pill) => {
            const isSelected = activeSection === pill.id;
            return (
              <button
                key={pill.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                title={pill.title}
                onClick={() => handleSelectSection(pill.id)}
                className="h-7 px-1.5 rounded-full text-[11px] font-semibold inline-flex items-center justify-center truncate transition-colors cursor-pointer"
                style={{
                  backgroundColor: isSelected
                    ? "var(--accent-soft)"
                    : "transparent",
                  color: isSelected
                    ? "var(--accent)"
                    : "var(--text-secondary)",
                }}
              >
                <span className="truncate">{pill.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Scrollable Active Section Body (Full Vertical Height Dedicated to Active Pill) */}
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
        className="flex-1 min-h-0 overflow-y-auto p-2.5 space-y-2.5"
      >
        {activeSection === "pinned" && (
          <section className="space-y-1.5" aria-label="Pinned playlists">
            <div className="px-1 flex items-center justify-between">
              <span
                className="text-[11px] font-semibold uppercase tracking-wider"
                style={{ color: "var(--text-muted)" }}
              >
                {normalizedQuery ? "Matching Pinned" : "Pinned Playlists"}
              </span>
              <span
                className="text-[11px] font-mono tabular-nums"
                style={{ color: "var(--text-muted)" }}
              >
                {matchingPinnedPlaylists.length}
              </span>
            </div>

            {matchingPinnedPlaylists.length === 0 ? (
              <div
                className="px-2 py-3 text-[11px]"
                style={{ color: "var(--text-muted)" }}
              >
                {normalizedQuery
                  ? "No matching pinned playlists."
                  : "Pin playlists for quick access."}
              </div>
            ) : (
              <div className="space-y-0.5">
                {matchingPinnedPlaylists.map((p) =>
                  renderPlaylistRow(p, 0, { preserveFolder: true }),
                )}
              </div>
            )}
          </section>
        )}

        {activeSection === "playlists" && (
          <section className="space-y-2" aria-label="Playlists">
            {!normalizedQuery && (() => {
              const isScratchSlotDropTarget =
                hoveredSlotDropTabKey === "scratch" ||
                slotDropRowKey === "scratch";
              return (
              <div>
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
                  className={`w-full rounded-lg flex items-center justify-between gap-2 transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer ${
                    isMobileDrawer
                      ? "min-h-[36px] px-2.5 py-1.5 text-[13px]"
                      : "min-h-[28px] px-2 py-1 text-[12.5px]"
                  } ${
                    isScratchSlotDropTarget ? "ring-1 ring-[var(--accent)]" : ""
                  }`}
                  style={{
                    backgroundColor: isScratchSlotDropTarget
                      ? "var(--accent-soft)"
                      : undefined,
                    color:
                      isScratchSlotDropTarget || activeTabKey === "scratch"
                        ? "var(--accent)"
                        : "var(--text-secondary)",
                  }}
                >
                  <span
                    className={`inline-flex items-center gap-1.5 truncate ${
                      activeTabKey === "scratch" ? "font-normal" : "font-medium"
                    }`}
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">Scratch Mix</span>
                  </span>
                  <span
                    className="text-[11px] font-mono tabular-nums shrink-0"
                    style={{
                      color:
                        activeTabKey === "scratch"
                          ? "var(--accent)"
                          : "var(--text-muted)",
                    }}
                  >
                    {scratchTabOpen ? "Open" : "Temp"}
                  </span>
                </button>
              </div>
              );
            })()}

            {focusedFolder && !normalizedQuery ? (
              /* Drilled-Down Folder Navigation View */
              <>
                <div
                  className="px-1.5 py-1.5 rounded-xl border flex items-center justify-between gap-1.5"
                  style={{
                    backgroundColor: "var(--bg-surface-subtle)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <div className="flex items-center gap-1.5 min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() =>
                        setFocusedFolderId(focusedFolder.parentId ?? null)
                      }
                      title={
                        focusedFolder.parentId &&
                        folderById.get(focusedFolder.parentId)
                          ? `Back to ${folderById.get(focusedFolder.parentId)!.name}`
                          : "Back to all playlists"
                      }
                      aria-label="Back to parent folder"
                      className="h-6 w-6 rounded-lg border flex items-center justify-center shrink-0 hover:bg-[var(--bg-surface)] cursor-pointer"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-primary)",
                      }}
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                    </button>

                    <div className="flex items-center gap-1 min-w-0 flex-1">
                      <span
                        className="shrink-0"
                        style={{ color: "var(--accent)" }}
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
                  </div>

                  <div className="flex items-center gap-0.5 shrink-0">
                    {scopedExpandFolderIds.length > 0 && (
                      <button
                        type="button"
                        onClick={handleToggleExpandAllFolders}
                        title={
                          areAllScopedFoldersExpanded
                            ? "Collapse all subfolders"
                            : "Expand all subfolders"
                        }
                        aria-label={
                          areAllScopedFoldersExpanded
                            ? "Collapse all subfolders"
                            : "Expand all subfolders"
                        }
                        className="h-6 w-6 rounded flex items-center justify-center hover:bg-[var(--bg-surface)] cursor-pointer"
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
                      title="New subfolder"
                      aria-label="New subfolder"
                      className="h-6 w-6 rounded flex items-center justify-center hover:bg-[var(--bg-surface)] cursor-pointer"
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
                      title={`New playlist in ${focusedFolder.name}`}
                      aria-label={`New playlist in ${focusedFolder.name}`}
                      className="h-6 w-6 rounded flex items-center justify-center hover:bg-[var(--bg-surface)] cursor-pointer"
                      style={{ color: "var(--text-muted)" }}
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Ancestor breadcrumb trail when drilled more than 1 level deep */}
                {focusedBreadcrumb.length > 1 && (
                  <div className="px-1 flex items-center gap-1 flex-wrap text-[10px]">
                    <button
                      type="button"
                      onClick={() => setFocusedFolderId(null)}
                      className="hover:underline cursor-pointer"
                      style={{ color: "var(--text-muted)" }}
                    >
                      All
                    </button>
                    {focusedBreadcrumb.map((crumb, idx) => {
                      const isCurrent = idx === focusedBreadcrumb.length - 1;
                      return (
                        <React.Fragment key={crumb.id}>
                          <span style={{ color: "var(--text-muted)" }}>/</span>
                          <button
                            type="button"
                            disabled={isCurrent}
                            onClick={() => setFocusedFolderId(crumb.id)}
                            className={`truncate max-w-[110px] ${
                              isCurrent
                                ? "font-semibold"
                                : "hover:underline cursor-pointer"
                            }`}
                            style={{
                              color: isCurrent
                                ? "var(--text-primary)"
                                : "var(--text-muted)",
                            }}
                          >
                            {crumb.name}
                          </button>
                        </React.Fragment>
                      );
                    })}
                  </div>
                )}

                {creatingSubfolderParentId === focusedFolder.id && (
                  <form
                    onSubmit={(e) =>
                      handleCommitNewSubfolder(e, focusedFolder.id)
                    }
                    className="flex items-center gap-1 px-1"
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

                {(() => {
                  const directSubfolders =
                    foldersByParent.get(focusedFolder.id) ?? [];
                  const directPlaylists =
                    presetsByFolder.get(focusedFolder.id) ?? [];
                  const isFocusedDrop = playlistFolderDropId === focusedFolder.id;

                  return (
                    <div
                      onDragOver={(e) => {
                        const types = Array.from(e.dataTransfer.types);
                        if (
                          types.includes(PLAYLIST_DRAG_MIME) ||
                          dragPlaylistIdRef.current
                        ) {
                          e.preventDefault();
                          e.dataTransfer.dropEffect = "move";
                          setPlaylistFolderDropId(focusedFolder.id);
                        }
                      }}
                      onDragLeave={(e) => {
                        if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                          setPlaylistFolderDropId((prev) =>
                            prev === focusedFolder.id ? null : prev,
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
                            onMovePlaylistToFolder(presetId, focusedFolder.id);
                          }
                        }
                      }}
                      className={`rounded-lg space-y-0.5 transition-colors ${
                        isFocusedDrop ? "p-1 ring-1 ring-[var(--accent)]" : ""
                      }`}
                      style={{
                        backgroundColor: isFocusedDrop
                          ? "var(--accent-soft)"
                          : "transparent",
                      }}
                    >
                      {directSubfolders.map((sub) => renderFolderNode(sub, 0))}
                      {directPlaylists.length > 0 && (
                        <div className="space-y-0.5">
                          {directPlaylists.map((p) => renderPlaylistRow(p, 0))}
                        </div>
                      )}
                      {directSubfolders.length === 0 &&
                        directPlaylists.length === 0 && (
                          <div
                            className="px-2 py-3 text-[11px] text-center"
                            style={{ color: "var(--text-muted)" }}
                          >
                            Empty folder. Use + above to add a playlist or subfolder.
                          </div>
                        )}
                    </div>
                  );
                })()}
              </>
            ) : (
              <>
                <div className="px-1 flex items-center justify-between gap-1">
                  <span
                    className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider"
                    style={{ color: "var(--text-muted)" }}
                  >
                    <span>
                      {normalizedQuery ? "Matching Playlists" : "Playlists"}
                    </span>
                    <span className="font-mono tabular-nums">
                      {normalizedQuery ? matchingPlaylists.length : presets.length}
                    </span>
                  </span>

                  {!normalizedQuery && (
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
                          className="h-6 w-6 rounded flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer"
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
                  )}
                </div>

                {normalizedQuery ? (
                  matchingPlaylists.length === 0 ? (
                    <div
                      className="px-2 py-3 text-[11px]"
                      style={{ color: "var(--text-muted)" }}
                    >
                      No matching playlists.
                    </div>
                  ) : (
                    <div className="space-y-0.5">
                      {matchingPlaylists.map((p) =>
                        renderPlaylistRow(p, 0, { preserveFolder: true }),
                      )}
                    </div>
                  )
                ) : (
                  <>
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

                    <div className="space-y-2">
                      {/* Nested Playlist Folders */}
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
                              className="px-2 pt-1 text-[10px] font-semibold uppercase tracking-wider"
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
                  </>
                )}
              </>
            )}
          </section>
        )}

        {activeSection === "vault" && (
          <section className="space-y-2" aria-label="Vault streams">
            <div className="px-1 flex items-center justify-between gap-2">
              <span
                className="text-[11px] font-semibold uppercase tracking-wider"
                style={{ color: "var(--text-muted)" }}
              >
                {normalizedQuery ? "Matching Streams" : "Vault Streams"}
              </span>
              <span
                className="text-[11px] font-mono tabular-nums"
                style={{ color: "var(--text-muted)" }}
              >
                {matchingVaultStreams.length}
              </span>
            </div>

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
                className="px-2 py-3 text-[11px] space-y-1.5"
                style={{ color: "var(--text-muted)" }}
              >
                <div>
                  {normalizedQuery
                    ? "No matching streams in this Vault view."
                    : "No tracks in this Vault view."}
                </div>
                {vaultFolderFilter !== "all" && (
                  <button
                    type="button"
                    onClick={() => setVaultFolderFilter("all")}
                    className="text-[11px] font-semibold underline cursor-pointer"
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
                  <div ref={vaultLoadMoreRef} className="pt-1.5 flex justify-center">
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
                      className="h-7 px-2.5 rounded-lg border text-[11px] font-medium hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                      style={{
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-secondary)",
                      }}
                    >
                      Load more ({matchingVaultStreams.length - vaultVisibleLimit})
                    </button>
                  </div>
                )}
              </div>
            )}
          </section>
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
                        resolveStreamerTabLocalLayout(infoPreset.id, infoPreset).viewMode,
                        resolveStreamerTabLocalLayout(infoPreset.id, infoPreset).playerMode,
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
                    {shown.map(({ slot: rawSlot, stream }, i) => {
                      const slot = resolveStreamerLocalSlotAudio(
                        infoPreset.id,
                        rawSlot,
                      );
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
                            {stream &&
                            stream.thumbnailUrl &&
                            !brokenThumbs[stream.id] ? (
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
                      setOpenMenu(null);
                      setIconPickerFolderId(null);
                      setIconPickerPresetId(preset.id);
                    }}
                    className="w-full px-2.5 py-1.5 rounded-lg text-left text-xs font-medium inline-flex items-center gap-2 hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                    style={{ color: "var(--text-primary)" }}
                  >
                    <Smile
                      className="w-3.5 h-3.5"
                      style={{ color: "var(--accent)" }}
                    />
                    <span>Change Icon</span>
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
                      setFocusedFolderId(folder.id);
                    }}
                    className="w-full px-2.5 py-1.5 rounded-lg text-left text-xs font-medium inline-flex items-center gap-2 hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                    style={{ color: "var(--text-primary)" }}
                  >
                    <ArrowUpRight
                      className="w-3.5 h-3.5"
                      style={{ color: "var(--accent)" }}
                    />
                    <span>Open Folder</span>
                  </button>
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
                      setIconPickerPresetId(null);
                      setIconPickerFolderId(folder.id);
                    }}
                    className="w-full px-2.5 py-1.5 rounded-lg text-left text-xs font-medium inline-flex items-center gap-2 hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                    style={{ color: "var(--text-primary)" }}
                  >
                    <Smile
                      className="w-3.5 h-3.5"
                      style={{ color: "var(--accent)" }}
                    />
                    <span>Change Icon</span>
                  </button>
                  <div
                    className="px-2.5 py-1.5 space-y-1.5 border-y my-0.5"
                    style={{ borderColor: "var(--border-subtle)" }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="text-[11px] font-medium"
                        style={{ color: "var(--text-muted)" }}
                      >
                        Folder Color
                      </span>
                      {folder.color && (
                        <button
                          type="button"
                          onClick={() => {
                            onUpdatePlaylistFolder(folder.id, {
                              color: undefined,
                            });
                            setOpenMenu(null);
                          }}
                          className="text-[10px] font-medium hover:underline cursor-pointer"
                          style={{ color: "var(--accent)" }}
                        >
                          Auto
                        </button>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-1">
                      {STREAMER_FOLDER_PALETTE.map((swatch) => {
                        const isSelected = folder.color === swatch.color;
                        return (
                          <button
                            key={swatch.id}
                            type="button"
                            title={swatch.label}
                            aria-label={`Set folder color to ${swatch.label}`}
                            onClick={() => {
                              onUpdatePlaylistFolder(folder.id, {
                                color: swatch.color,
                              });
                              setOpenMenu(null);
                            }}
                            className={`w-4 h-4 rounded-full transition-transform cursor-pointer ${
                              isSelected
                                ? "scale-115 ring-2 ring-[var(--text-primary)] ring-offset-1 ring-offset-[var(--bg-elevated)]"
                                : "opacity-80 hover:opacity-100 hover:scale-110"
                            }`}
                            style={{ backgroundColor: swatch.color }}
                          />
                        );
                      })}
                    </div>
                  </div>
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
    presets,
    openPresetIds,
    scratchTabOpen,
    activeTabKey,
    playingCountByTab,
    onOpenPlaylistTab,
    onOpenScratchMixTab,
    onCreatePlaylistTab,
    onCloseTab,
    onCloseAllTabs,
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

  const openPresets = useMemo(() => {
    const map = new Map(presets.map((p) => [p.id, p]));
    return openPresetIds
      .map((id) => map.get(id))
      .filter((p): p is StreamPreset => Boolean(p));
  }, [presets, openPresetIds]);

  const totalOpenTabs = (scratchTabOpen ? 1 : 0) + openPresets.length;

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

      {/* Phone Unified Slide-Up Bottom Sheet (< md) */}
      {mobileOpen && (
        <div
          className="md:hidden fixed inset-0 z-50 flex flex-col justify-end"
          role="dialog"
          aria-modal="true"
          aria-label="Playlists and Library"
        >
          <div
            className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />

          <div
            className="relative z-10 w-full h-[80dvh] rounded-t-2xl border-t flex flex-col overflow-hidden shadow-2xl"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-strong)",
            }}
          >
            {/* Drag Handle Indicator */}
            <div className="pt-2 pb-1 flex justify-center shrink-0">
              <div
                className="w-9 h-1 rounded-full"
                style={{ backgroundColor: "var(--border-strong)" }}
              />
            </div>

            {/* Compact Sheet Header */}
            <div
              className="px-3.5 pb-2.5 flex items-center justify-between gap-2 border-b shrink-0"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="text-sm font-semibold tracking-tight truncate"
                  style={{ color: "var(--text-primary)" }}
                >
                  Playlists &amp; Library
                </span>
                <span
                  className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold tabular-nums"
                  style={{
                    backgroundColor: "var(--bg-surface-subtle)",
                    color: "var(--text-muted)",
                  }}
                >
                  {presets.length}
                </span>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    onCreatePlaylistTab(null);
                    onCloseMobile();
                  }}
                  className="h-7 px-2.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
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
                  className="h-7 w-7 rounded-lg flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                  style={{ color: "var(--text-muted)" }}
                  aria-label="Close playlists sheet"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Open Tabs Quick-Switch & Management Strip */}
            {totalOpenTabs > 0 && (
              <div
                className="px-3 py-2 border-b space-y-1.5 shrink-0"
                style={{
                  borderColor: "var(--border-subtle)",
                  backgroundColor: "var(--bg-surface-subtle)",
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="text-[10px] font-semibold uppercase tracking-wider"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Open Tabs ({totalOpenTabs})
                  </span>
                  {onCloseAllTabs && (
                    <button
                      type="button"
                      onClick={() => {
                        onCloseAllTabs();
                      }}
                      className="text-[10px] font-medium hover:underline cursor-pointer"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Close all
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                  {scratchTabOpen && (
                    <div
                      className={`h-7 pl-2 pr-1 rounded-lg border text-[11px] inline-flex items-center gap-1 shrink-0 ${
                        activeTabKey === "scratch"
                          ? "font-semibold"
                          : "font-medium"
                      }`}
                      style={{
                        backgroundColor:
                          activeTabKey === "scratch"
                            ? "var(--accent-soft)"
                            : "var(--bg-surface)",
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
                      <button
                        type="button"
                        onClick={() => {
                          onOpenScratchMixTab();
                          onCloseMobile();
                        }}
                        className="inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        {(playingCountByTab["scratch"] ?? 0) > 0 && (
                          <span
                            className="w-1.5 h-1.5 rounded-full animate-pulse shrink-0"
                            style={{
                              backgroundColor: "var(--accent)",
                            }}
                          />
                        )}
                        <SlidersHorizontal className="w-3 h-3 shrink-0" />
                        <span>Scratch Mix</span>
                      </button>
                      {onCloseTab && (
                        <button
                          type="button"
                          onClick={() => onCloseTab("scratch")}
                          className="p-0.5 rounded hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                          style={{ color: "var(--text-muted)" }}
                          aria-label="Close Scratch Mix tab"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  )}

                  {openPresets.map((preset) => {
                    const isActive = activeTabKey === preset.id;
                    const playingCount = playingCountByTab[preset.id] ?? 0;
                    return (
                      <div
                        key={preset.id}
                        className={`h-7 pl-2 pr-1 rounded-lg border text-[11px] inline-flex items-center gap-1 shrink-0 max-w-[180px] ${
                          isActive ? "font-semibold" : "font-medium"
                        }`}
                        style={{
                          backgroundColor: isActive
                            ? "var(--accent-soft)"
                            : "var(--bg-surface)",
                          borderColor: isActive
                            ? "var(--accent)"
                            : "var(--border-subtle)",
                          color: isActive
                            ? "var(--accent)"
                            : "var(--text-secondary)",
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            onOpenPlaylistTab(preset.id, { preview: false });
                            onCloseMobile();
                          }}
                          className="inline-flex items-center gap-1.5 min-w-0 cursor-pointer"
                        >
                          {playingCount > 0 && (
                            <span
                              className="w-1.5 h-1.5 rounded-full animate-pulse shrink-0"
                              style={{
                                backgroundColor: "var(--accent)",
                              }}
                            />
                          )}
                          {preset.icon ? (
                            <DynamicIcon
                              name={preset.icon}
                              className="w-3 h-3 shrink-0"
                            />
                          ) : (
                            <ListMusic className="w-3 h-3 shrink-0 opacity-80" />
                          )}
                          <span className="truncate">{preset.name}</span>
                        </button>
                        {onCloseTab && (
                          <button
                            type="button"
                            onClick={() => onCloseTab(preset.id)}
                            className="p-0.5 rounded hover:bg-[var(--bg-surface-hover)] shrink-0 cursor-pointer"
                            style={{ color: "var(--text-muted)" }}
                            aria-label={`Close ${preset.name}`}
                          >
                            <X className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
              <StreamerSidebarBody
                {...props}
                isMobileDrawer={true}
                hideDrawerHeader={true}
              />
            </div>
          </div>
        </div>
      )}

      {/* Tablet Modal Drawer (md..lg) */}
      {mobileOpen && (
        <div
          className="hidden md:flex lg:hidden fixed inset-0 z-50 flex-col overflow-hidden"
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
