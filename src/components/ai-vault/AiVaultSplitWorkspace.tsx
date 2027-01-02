import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Calendar,
  Check,
  ChevronDown,
  ChevronRight,
  Cpu,
  FoldVertical,
  FolderInput,
  FolderOpen,
  FolderPlus,
  Home,
  Layers,
  LayoutGrid,
  MessageSquare,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  SquareArrowOutUpRight,
  Star,
  Table2,
  Tag,
  Trash2,
  UnfoldVertical,
  X,
} from "lucide-react";
import type {
  AiChatFolder,
  AiChatRecord,
  AiPlatform,
} from "../../types/aiVault";
import {
  AI_PLATFORM_META,
  getAiFolderDescendantIds,
} from "./aiVaultUiUtils";
import { addDaysToKey, getTodayKey, toLocalDateKey } from "../../utils/date";
import {
  AI_VAULT_SPLIT_NAV_MEMORY_KEY,
  type AiVaultSplitNavSnapshot,
  loadSplitNavSnapshot,
  resolveValidAncestorId,
  saveSplitNavSnapshot,
} from "../../utils/splitNavMemory";
import {
  SplitSidebarContextMenu,
  type SplitSidebarContextMenuItem,
} from "../workspace/SplitSidebarContextMenu";

export type AiVaultSplitLens =
  | "auto"
  | "model_platform"
  | "tag_topic"
  | "favorites"
  | "date";

export type AiVaultSplitDensity = "default" | "compact";
export type AiVaultSplitBrowserLayout = "grid" | "table";
export type AiVaultSplitRightGroupBy =
  | "auto"
  | "none"
  | "folder"
  | "model_platform"
  | "tag_topic"
  | "favorites"
  | "date";
export type AiVaultSplitFolderGroupDepth = "path" | "branch";

const SPLIT_WIDTH_KEY = "kanso_ai_vault_split_pane_width_v2";
const SPLIT_DENSITY_KEY = "kanso_ai_vault_split_pane_density_v2";
const SPLIT_LENS_KEY = "kanso_ai_vault_split_lens_v2";
const SPLIT_RIGHT_LAYOUT_KEY = "kanso_ai_vault_split_right_layout_v2";
const SPLIT_RIGHT_GROUP_KEY = "kanso_ai_vault_split_right_group_v1";
const SPLIT_RIGHT_THEN_BY_KEY = "kanso_ai_vault_split_right_then_by_v1";
const SPLIT_RIGHT_FOLDER_DEPTH_KEY = "kanso_ai_vault_split_folder_depth_v1";
const SPLIT_INCLUDE_NESTED_KEY = "kanso_ai_vault_split_include_nested_v1";

const DEFAULT_SPLIT_WIDTH = 288;
const MIN_SPLIT_WIDTH = 236;
const MAX_SPLIT_WIDTH = 520;

const LENS_OPTIONS: ReadonlyArray<{
  id: AiVaultSplitLens;
  label: string;
  hint: string;
}> = [
  { id: "auto", label: "Auto (Folders)", hint: "Nested folders tree" },
  { id: "model_platform", label: "Model / Platform", hint: "Group by AI Model" },
  { id: "tag_topic", label: "Tags & Topics", hint: "Group by Tag or Topic" },
  { id: "favorites", label: "Favorites vs All", hint: "Starred First" },
  { id: "date", label: "Date", hint: "Imported or Updated" },
];

const RIGHT_GROUP_OPTIONS: ReadonlyArray<{
  id: AiVaultSplitRightGroupBy;
  label: string;
}> = [
  { id: "auto", label: "Smart Auto" },
  { id: "none", label: "No Grouping" },
  { id: "folder", label: "Folder" },
  { id: "model_platform", label: "Model / Platform" },
  { id: "tag_topic", label: "Tags & Topics" },
  { id: "favorites", label: "Favorites" },
  { id: "date", label: "Date" },
];

function loadNumber(key: string, fallback: number, min: number, max: number) {
  if (typeof localStorage === "undefined") return fallback;
  try {
    const raw = localStorage.getItem(key);
    const num = raw ? Number(raw) : NaN;
    if (!Number.isFinite(num)) return fallback;
    return Math.max(min, Math.min(max, Math.round(num)));
  } catch {
    return fallback;
  }
}

function loadDensity(): AiVaultSplitDensity {
  if (typeof localStorage === "undefined") return "default";
  try {
    return localStorage.getItem(SPLIT_DENSITY_KEY) === "compact"
      ? "compact"
      : "default";
  } catch {
    return "default";
  }
}

function loadLens(): AiVaultSplitLens {
  if (typeof localStorage === "undefined") return "auto";
  try {
    const raw = localStorage.getItem(SPLIT_LENS_KEY);
    if (
      raw === "auto" ||
      raw === "model_platform" ||
      raw === "tag_topic" ||
      raw === "favorites" ||
      raw === "date"
    ) {
      return raw;
    }
    return "auto";
  } catch {
    return "auto";
  }
}

function loadRightLayout(): AiVaultSplitBrowserLayout {
  if (typeof localStorage === "undefined") return "grid";
  try {
    return localStorage.getItem(SPLIT_RIGHT_LAYOUT_KEY) === "table"
      ? "table"
      : "grid";
  } catch {
    return "grid";
  }
}

function loadRightGroupBy(): AiVaultSplitRightGroupBy {
  if (typeof localStorage === "undefined") return "auto";
  try {
    const raw = localStorage.getItem(SPLIT_RIGHT_GROUP_KEY);
    if (
      raw === "auto" ||
      raw === "none" ||
      raw === "folder" ||
      raw === "model_platform" ||
      raw === "tag_topic" ||
      raw === "favorites" ||
      raw === "date"
    ) {
      return raw;
    }
    return "auto";
  } catch {
    return "auto";
  }
}

function isValidRightGroupBy(
  raw: unknown,
): raw is AiVaultSplitRightGroupBy {
  return (
    raw === "auto" ||
    raw === "none" ||
    raw === "folder" ||
    raw === "model_platform" ||
    raw === "tag_topic" ||
    raw === "favorites" ||
    raw === "date"
  );
}

function loadRightThenBy(): AiVaultSplitRightGroupBy {
  if (typeof localStorage === "undefined") return "none";
  try {
    const raw = localStorage.getItem(SPLIT_RIGHT_THEN_BY_KEY);
    return isValidRightGroupBy(raw) && raw !== "auto" ? raw : "none";
  } catch {
    return "none";
  }
}

function loadFolderGroupDepth(): AiVaultSplitFolderGroupDepth {
  if (typeof localStorage === "undefined") return "path";
  try {
    return localStorage.getItem(SPLIT_RIGHT_FOLDER_DEPTH_KEY) === "branch"
      ? "branch"
      : "path";
  } catch {
    return "path";
  }
}

function loadIncludeNested(): boolean {
  if (typeof localStorage === "undefined") return true;
  try {
    const raw = localStorage.getItem(SPLIT_INCLUDE_NESTED_KEY);
    if (raw === "false") return false;
    return true;
  } catch {
    return true;
  }
}

interface AiSplitBucket {
  key: string;
  label: string;
  chats: AiChatRecord[];
  platform?: AiPlatform;
}

type LeftNavRow =
  | { kind: "root"; key: "scope:root"; label: string; count: number }
  | {
      kind: "folder";
      key: string;
      folder: AiChatFolder;
      depth: number;
      hasChildren: boolean;
      isExpanded: boolean;
      count: number;
    }
  | { kind: "bucket"; key: string; bucket: AiSplitBucket };

export interface AiVaultSplitWorkspaceProps {
  scopeLabel: string;
  currentFolder: AiChatFolder | null;
  allFolders: AiChatFolder[];
  chats: AiChatRecord[];
  activeChatId: string | null;
  onCreateChat: (folderId?: string | null) => void;
  onCreateFolder?: (parentId: string | null) => void;
  onNavigateFolder?: (folderId: string) => void;
  onOpenFolderInTab?: (folderId: string) => void;
  onEditFolder?: (folder: AiChatFolder) => void;
  onDeleteFolder?: (folder: AiChatFolder) => void;
  onOpenChatInTab: (chatId: string) => void;
  renderReader: (
    chat: AiChatRecord,
    controls: { onCloseEditor: () => void; breadcrumbBar?: React.ReactNode },
  ) => React.ReactNode;
  renderChatCard: (chat: AiChatRecord) => React.ReactNode;
  renderChatTableRow: (chat: AiChatRecord, idx: number) => React.ReactNode;
  renderChatTableHeader?: () => React.ReactNode;
  renderFoldersShelfForParent?: (
    parentFolderId: string | null,
    onSelectFolder: (folder: AiChatFolder, opts?: { newTab?: boolean }) => void,
  ) => React.ReactNode;
}

export const AiVaultSplitWorkspace: React.FC<AiVaultSplitWorkspaceProps> = ({
  scopeLabel,
  currentFolder,
  allFolders,
  chats,
  onCreateChat,
  onCreateFolder,
  onNavigateFolder,
  onOpenFolderInTab,
  onEditFolder,
  onDeleteFolder,
  onOpenChatInTab,
  renderReader,
  renderChatCard,
  renderChatTableRow,
  renderChatTableHeader,
  renderFoldersShelfForParent,
}) => {
  const splitScopeKey = currentFolder?.id
    ? `folder:${currentFolder.id}`
    : `sv:${scopeLabel}`;
  const folderByIdInitial = useMemo(
    () => new Map(allFolders.map((f) => [f.id, f])),
    [allFolders],
  );
  const initialSnapshotRef = useRef<AiVaultSplitNavSnapshot | null | undefined>(
    undefined,
  );
  if (initialSnapshotRef.current === undefined) {
    initialSnapshotRef.current = loadSplitNavSnapshot<AiVaultSplitNavSnapshot>(
      AI_VAULT_SPLIT_NAV_MEMORY_KEY,
      splitScopeKey,
    );
  }
  const initSnap = initialSnapshotRef.current;

  const [paneWidth, setPaneWidth] = useState<number>(() =>
    loadNumber(
      SPLIT_WIDTH_KEY,
      DEFAULT_SPLIT_WIDTH,
      MIN_SPLIT_WIDTH,
      MAX_SPLIT_WIDTH,
    ),
  );
  const [density, setDensity] = useState<AiVaultSplitDensity>(loadDensity);
  const [lens, setLens] = useState<AiVaultSplitLens>(() => {
    const saved = initSnap?.lens;
    if (
      saved === "auto" ||
      saved === "model_platform" ||
      saved === "tag_topic" ||
      saved === "favorites" ||
      saved === "date"
    ) {
      return saved;
    }
    return loadLens();
  });
  const [rightLayout, setRightLayout] = useState<AiVaultSplitBrowserLayout>(
    () => {
      const saved = initSnap?.rightLayout;
      return saved === "grid" || saved === "table" ? saved : loadRightLayout();
    },
  );
  const [rightGroupBy, setRightGroupBy] = useState<AiVaultSplitRightGroupBy>(
    () => {
      const saved = initSnap?.rightGroupBy;
      return isValidRightGroupBy(saved) ? saved : loadRightGroupBy();
    },
  );
  const [rightThenBy, setRightThenBy] = useState<AiVaultSplitRightGroupBy>(
    () => {
      const saved = initSnap?.rightThenBy;
      return isValidRightGroupBy(saved) && saved !== "auto"
        ? saved
        : loadRightThenBy();
    },
  );
  const [folderGroupDepth, setFolderGroupDepth] =
    useState<AiVaultSplitFolderGroupDepth>(() => {
      const saved = initSnap?.folderGroupDepth;
      return saved === "path" || saved === "branch"
        ? saved
        : loadFolderGroupDepth();
    });
  const [includeNested, setIncludeNested] = useState<boolean>(() => {
    return typeof initSnap?.includeNested === "boolean"
      ? initSnap.includeNested
      : loadIncludeNested();
  });
  const [lensMenuOpen, setLensMenuOpen] = useState(false);
  const [groupMenuOpen, setGroupMenuOpen] = useState(false);
  const [railFilter, setRailFilter] = useState("");
  const [expandedFolderIds, setExpandedFolderIds] = useState<
    Record<string, boolean>
  >(() =>
    initSnap?.expandedFolderIds && typeof initSnap.expandedFolderIds === "object"
      ? initSnap.expandedFolderIds
      : {},
  );
  const [collapsedRightSections, setCollapsedRightSections] = useState<
    Record<string, boolean>
  >({});
  const [drillFolderId, setDrillFolderId] = useState<string | null>(() =>
    resolveValidAncestorId(
      initSnap?.drillFolderId,
      folderByIdInitial,
      currentFolder?.id ?? null,
    ),
  );
  const [previewBucketKey, setPreviewBucketKey] = useState<string | null>(
    () => {
      const raw = initSnap?.previewBucketKey ?? null;
      if (!raw) return null;
      if (raw.startsWith("folder:")) {
        const fid = raw.slice("folder:".length);
        const valid = resolveValidAncestorId(
          fid,
          folderByIdInitial,
          currentFolder?.id ?? null,
        );
        return valid ? `folder:${valid}` : null;
      }
      return raw;
    },
  );
  const [inlineEditorChatId, setInlineEditorChatId] = useState<string | null>(
    () => {
      const cid = initSnap?.inlineEditorChatId ?? null;
      if (!cid) return null;
      return chats.some((c) => c.id === cid) ? cid : null;
    },
  );
  const [focusedRowKey, setFocusedRowKey] = useState<string | null>(null);
  const [isResizing, setIsResizing] = useState(false);
  const [mobilePane, setMobilePane] = useState<"rail" | "overview" | "editor">(
    () => (initSnap?.inlineEditorChatId ? "editor" : "rail"),
  );
  const [rowContextMenu, setRowContextMenu] = useState<
    | { kind: "root"; x: number; y: number }
    | {
        kind: "folder";
        folder: AiChatFolder;
        hasChildren: boolean;
        isExpanded: boolean;
        x: number;
        y: number;
      }
    | { kind: "bucket"; bucket: AiSplitBucket; x: number; y: number }
    | null
  >(null);

  const prevScopeKeyRef = useRef<string>(splitScopeKey);
  const prevLensRef = useRef<AiVaultSplitLens>(lens);
  const lensRef = useRef<HTMLDivElement | null>(null);
  const groupMenuRef = useRef<HTMLDivElement | null>(null);
  const rowRefs = useRef<Record<string, HTMLElement | null>>({});

  useEffect(() => {
    try {
      localStorage.setItem(SPLIT_WIDTH_KEY, String(paneWidth));
    } catch {
      // ignore
    }
  }, [paneWidth]);

  useEffect(() => {
    try {
      localStorage.setItem(SPLIT_DENSITY_KEY, density);
    } catch {
      // ignore
    }
  }, [density]);

  useEffect(() => {
    try {
      localStorage.setItem(SPLIT_LENS_KEY, lens);
    } catch {
      // ignore
    }
  }, [lens]);

  useEffect(() => {
    try {
      localStorage.setItem(SPLIT_RIGHT_LAYOUT_KEY, rightLayout);
    } catch {
      // ignore
    }
  }, [rightLayout]);

  useEffect(() => {
    try {
      localStorage.setItem(SPLIT_RIGHT_GROUP_KEY, rightGroupBy);
    } catch {
      // ignore
    }
  }, [rightGroupBy]);

  useEffect(() => {
    try {
      localStorage.setItem(SPLIT_RIGHT_THEN_BY_KEY, rightThenBy);
    } catch {
      // ignore
    }
  }, [rightThenBy]);

  useEffect(() => {
    try {
      localStorage.setItem(SPLIT_RIGHT_FOLDER_DEPTH_KEY, folderGroupDepth);
    } catch {
      // ignore
    }
  }, [folderGroupDepth]);

  useEffect(() => {
    try {
      localStorage.setItem(SPLIT_INCLUDE_NESTED_KEY, String(includeNested));
    } catch {
      // ignore
    }
  }, [includeNested]);

  // Reset preview/editor to root on explicit top-level sidebar scope switch
  // while preserving restored state on initial mount (tab return, reload, view switch).
  useEffect(() => {
    if (prevScopeKeyRef.current === splitScopeKey) return;
    prevScopeKeyRef.current = splitScopeKey;
    const saved = loadSplitNavSnapshot<AiVaultSplitNavSnapshot>(
      AI_VAULT_SPLIT_NAV_MEMORY_KEY,
      splitScopeKey,
    );
    const nextLens: AiVaultSplitLens =
      saved?.lens === "auto" ||
      saved?.lens === "model_platform" ||
      saved?.lens === "tag_topic" ||
      saved?.lens === "favorites" ||
      saved?.lens === "date"
        ? saved.lens
        : loadLens();
    prevLensRef.current = nextLens;
    setLens(nextLens);
    if (saved?.rightLayout === "grid" || saved?.rightLayout === "table") {
      setRightLayout(saved.rightLayout);
    }
    if (isValidRightGroupBy(saved?.rightGroupBy)) {
      setRightGroupBy(saved.rightGroupBy);
    }
    if (isValidRightGroupBy(saved?.rightThenBy) && saved.rightThenBy !== "auto") {
      setRightThenBy(saved.rightThenBy);
    }
    if (
      saved?.folderGroupDepth === "path" ||
      saved?.folderGroupDepth === "branch"
    ) {
      setFolderGroupDepth(saved.folderGroupDepth);
    }
    if (typeof saved?.includeNested === "boolean") {
      setIncludeNested(saved.includeNested);
    }
    setExpandedFolderIds(
      saved?.expandedFolderIds &&
        typeof saved.expandedFolderIds === "object"
        ? saved.expandedFolderIds
        : {},
    );
    setDrillFolderId(null);
    setPreviewBucketKey(null);
    setInlineEditorChatId(null);
    setFocusedRowKey(null);
    setMobilePane("rail");
  }, [splitScopeKey]);

  // Clear preview/editor only when user actually changes lens (not on mount)
  useEffect(() => {
    if (prevLensRef.current === lens) return;
    prevLensRef.current = lens;
    setPreviewBucketKey(null);
    setInlineEditorChatId(null);
  }, [lens]);

  // Persist current scope's Split navigation state device-locally
  useEffect(() => {
    saveSplitNavSnapshot<AiVaultSplitNavSnapshot>(
      AI_VAULT_SPLIT_NAV_MEMORY_KEY,
      splitScopeKey,
      {
        drillFolderId,
        previewBucketKey,
        inlineEditorChatId,
        expandedFolderIds,
        lens,
        rightLayout,
        rightGroupBy,
        rightThenBy,
        folderGroupDepth,
        includeNested,
      },
    );
  }, [
    splitScopeKey,
    drillFolderId,
    previewBucketKey,
    inlineEditorChatId,
    expandedFolderIds,
    lens,
    rightLayout,
    rightGroupBy,
    rightThenBy,
    folderGroupDepth,
    includeNested,
  ]);

  useEffect(() => {
    if (!lensMenuOpen && !groupMenuOpen) return;
    const onOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (lensMenuOpen && lensRef.current && !lensRef.current.contains(target)) {
        setLensMenuOpen(false);
      }
      if (
        groupMenuOpen &&
        groupMenuRef.current &&
        !groupMenuRef.current.contains(target)
      ) {
        setGroupMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setLensMenuOpen(false);
        setGroupMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onOutside);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onOutside);
      document.removeEventListener("keydown", onKey);
    };
  }, [lensMenuOpen, groupMenuOpen]);

  const handleStartResize = (e: React.PointerEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = paneWidth;
    setIsResizing(true);

    const onMove = (ev: PointerEvent) => {
      const next = Math.max(
        MIN_SPLIT_WIDTH,
        Math.min(MAX_SPLIT_WIDTH, Math.round(startW + (ev.clientX - startX))),
      );
      setPaneWidth(next);
    };
    const onUp = () => {
      setIsResizing(false);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const folderById = useMemo(() => {
    const map = new Map<string, AiChatFolder>();
    for (const f of allFolders) map.set(f.id, f);
    return map;
  }, [allFolders]);

  const folderChildrenMap = useMemo(() => {
    const map = new Map<string, AiChatFolder[]>();
    for (const f of allFolders) {
      const key = f.parentId ?? "__root__";
      const arr = map.get(key) || [];
      arr.push(f);
      map.set(key, arr);
    }
    map.forEach((arr) =>
      arr.sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)),
    );
    return map;
  }, [allFolders]);

  const query = railFilter.trim().toLowerCase();

  const filteredChats = useMemo(() => {
    if (!query) return chats;
    return chats.filter((c) => {
      const hay = [
        c.title,
        c.model,
        AI_PLATFORM_META[c.platform]?.label || "",
        c.topic || "",
        ...(c.tags || []),
      ]
        .join(" ")
        .toLowerCase();
      return hay.includes(query);
    });
  }, [chats, query]);

  const getFolderSubtreeChats = useMemo(() => {
    const cache = new Map<string, AiChatRecord[]>();
    return (folderId: string): AiChatRecord[] => {
      const hit = cache.get(folderId);
      if (hit) return hit;
      const descIds = getAiFolderDescendantIds(allFolders, folderId);
      const list = filteredChats.filter(
        (c) => c.folderId && descIds.has(c.folderId),
      );
      cache.set(folderId, list);
      return list;
    };
  }, [allFolders, filteredChats]);

  const currentDrillFolderId = drillFolderId ?? currentFolder?.id ?? null;
  const currentDrillFolder = currentDrillFolderId
    ? (folderById.get(currentDrillFolderId) ?? null)
    : null;

  const levelAllChats = useMemo<AiChatRecord[]>(() => {
    if (drillFolderId) {
      return includeNested
        ? getFolderSubtreeChats(drillFolderId)
        : filteredChats.filter((c) => c.folderId === drillFolderId);
    }
    if (currentFolder) {
      return includeNested
        ? filteredChats
        : filteredChats.filter((c) => c.folderId === currentFolder.id);
    }
    return includeNested
      ? filteredChats
      : filteredChats.filter((c) => !c.folderId || !folderById.has(c.folderId));
  }, [
    drillFolderId,
    currentFolder,
    includeNested,
    getFolderSubtreeChats,
    filteredChats,
    folderById,
  ]);

  // Nested folder tree rows inside left rail (Auto lens)
  const nestedFolderRows = useMemo<LeftNavRow[]>(() => {
    if (lens !== "auto") return [];
    const rootKey = currentDrillFolderId ?? "__root__";
    const startNodes = folderChildrenMap.get(rootKey) || [];
    const out: LeftNavRow[] = [];
    const seen = new Set<string>();

    const matchesOrDesc = (f: AiChatFolder): boolean => {
      if (!query) return true;
      if (f.name.toLowerCase().includes(query)) return true;
      return (folderChildrenMap.get(f.id) || []).some(matchesOrDesc);
    };

    const visit = (folder: AiChatFolder, depth: number) => {
      if (seen.has(folder.id)) return;
      seen.add(folder.id);
      if (!matchesOrDesc(folder)) return;
      const kids = (folderChildrenMap.get(folder.id) || []).filter(
        matchesOrDesc,
      );
      const hasChildren = kids.length > 0;
      const isExpanded =
        Boolean(expandedFolderIds[folder.id]) || (Boolean(query) && hasChildren);
      out.push({
        kind: "folder",
        key: `folder:${folder.id}`,
        folder,
        depth,
        hasChildren,
        isExpanded,
        count: getFolderSubtreeChats(folder.id).length,
      });
    };

    for (const node of startNodes) visit(node, 0);
    return out;
  }, [
    lens,
    currentDrillFolderId,
    folderChildrenMap,
    query,
    expandedFolderIds,
    getFolderSubtreeChats,
  ]);

  const buckets = useMemo<AiSplitBucket[]>(() => {
    if (lens === "auto") return [];
    const todayKey = getTodayKey();
    const yesterdayKey = addDaysToKey(todayKey, -1);
    const weekAgoKey = addDaysToKey(todayKey, -7);

    const map = new Map<string, AiSplitBucket>();
    const add = (
      key: string,
      label: string,
      chat: AiChatRecord,
      extra?: Partial<AiSplitBucket>,
    ) => {
      const existing = map.get(key);
      if (existing) existing.chats.push(chat);
      else map.set(key, { key, label, chats: [chat], ...extra });
    };

    for (const c of levelAllChats) {
      if (lens === "model_platform") {
        const label =
          (c.model || "").trim() ||
          AI_PLATFORM_META[c.platform]?.label ||
          "Other";
        add(`model:${c.platform}:${label.toLowerCase()}`, label, c, {
          platform: c.platform,
        });
      } else if (lens === "tag_topic") {
        const topic = (c.topic || "").trim();
        const tag = c.tags?.[0]?.trim();
        if (topic) add(`topic:${topic.toLowerCase()}`, topic, c);
        else if (tag) add(`tag:${tag.toLowerCase()}`, `#${tag}`, c);
        else add("tag:__none__", "Untagged", c);
      } else if (lens === "favorites") {
        if (c.favorite) add("fav:yes", "Favorites", c);
        else add("fav:no", "All Others", c);
      } else if (lens === "date") {
        const dk = toLocalDateKey(c.chatDate || c.updatedAt || c.createdAt);
        if (dk >= todayKey) add("date:today", "Today", c);
        else if (dk >= yesterdayKey) add("date:yesterday", "Yesterday", c);
        else if (dk >= weekAgoKey) add("date:week", "Last 7 Days", c);
        else add("date:earlier", "Earlier", c);
      }
    }

    const arr = Array.from(map.values());
    if (lens === "favorites") {
      arr.sort((a, b) =>
        a.key === "fav:yes" ? -1 : b.key === "fav:yes" ? 1 : 0,
      );
    } else if (lens === "date") {
      const order: Record<string, number> = {
        "date:today": 0,
        "date:yesterday": 1,
        "date:week": 2,
        "date:earlier": 3,
      };
      arr.sort((a, b) => (order[a.key] ?? 9) - (order[b.key] ?? 9));
    }
    return arr;
  }, [lens, levelAllChats]);

  const activePreviewFolder = useMemo(() => {
    if (!previewBucketKey?.startsWith("folder:")) return null;
    const id = previewBucketKey.slice("folder:".length);
    return folderById.get(id) ?? null;
  }, [previewBucketKey, folderById]);

  const activePreviewBucket = useMemo(() => {
    if (!previewBucketKey || previewBucketKey.startsWith("folder:"))
      return null;
    return buckets.find((b) => b.key === previewBucketKey) ?? null;
  }, [previewBucketKey, buckets]);

  const rightPaneChats = useMemo<AiChatRecord[]>(() => {
    if (activePreviewFolder) {
      return includeNested
        ? getFolderSubtreeChats(activePreviewFolder.id)
        : filteredChats.filter((c) => c.folderId === activePreviewFolder.id);
    }
    if (activePreviewBucket) return activePreviewBucket.chats;
    return levelAllChats;
  }, [
    activePreviewFolder,
    activePreviewBucket,
    includeNested,
    filteredChats,
    getFolderSubtreeChats,
    levelAllChats,
  ]);

  const rightSections = useMemo(() => {
    type RightSubGroup = {
      key: string;
      label: string;
      chats: AiChatRecord[];
    };
    type RightSection = {
      key: string;
      label: string;
      pathParts?: string[];
      hideHeader?: boolean;
      chats: AiChatRecord[];
      subGroups: RightSubGroup[];
      hasSubGroups: boolean;
    };

    const todayKey = getTodayKey();
    const yesterdayKey = addDaysToKey(todayKey, -1);
    const weekAgoKey = addDaysToKey(todayKey, -7);
    const dateOrder: Record<string, number> = {
      "date:today": 0,
      "date:yesterday": 1,
      "date:week": 2,
      "date:earlier": 3,
    };

    const effectiveSubBy: AiVaultSplitRightGroupBy =
      rightGroupBy === "none" ||
      rightThenBy === "none" ||
      rightThenBy === "auto" ||
      (rightThenBy === rightGroupBy && rightThenBy !== "folder") ||
      (rightGroupBy === "auto" && rightThenBy === "model_platform")
        ? "none"
        : rightThenBy;

    const getBucketForMode = (
      c: AiChatRecord,
      mode: AiVaultSplitRightGroupBy,
    ): { key: string; label: string } => {
      if (mode === "folder") {
        const f = c.folderId ? folderById.get(c.folderId) : null;
        return {
          key: f ? f.id : "__unfiled__",
          label: f ? f.name : "Unfiled",
        };
      }
      if (mode === "model_platform") {
        const label =
          (c.model || "").trim() ||
          AI_PLATFORM_META[c.platform]?.label ||
          "Other";
        return { key: `mp:${label.toLowerCase()}`, label };
      }
      if (mode === "tag_topic") {
        const topic = (c.topic || "").trim();
        const tag = c.tags?.[0]?.trim();
        if (topic) return { key: `topic:${topic.toLowerCase()}`, label: topic };
        if (tag) return { key: `tag:${tag.toLowerCase()}`, label: `#${tag}` };
        return { key: "tag:__none__", label: "Untagged" };
      }
      if (mode === "favorites") {
        return c.favorite
          ? { key: "fav:yes", label: "Favorites" }
          : { key: "fav:no", label: "All Others" };
      }
      const dk = toLocalDateKey(c.chatDate || c.updatedAt || c.createdAt);
      if (dk >= todayKey) return { key: "date:today", label: "Today" };
      if (dk >= yesterdayKey) return { key: "date:yesterday", label: "Yesterday" };
      if (dk >= weekAgoKey) return { key: "date:week", label: "Last 7 Days" };
      return { key: "date:earlier", label: "Earlier" };
    };

    const sortGroups = <T extends { key: string; label: string }>(
      arr: T[],
      mode: AiVaultSplitRightGroupBy,
    ): T[] => {
      if (mode === "favorites") {
        return [...arr].sort((a, b) =>
          a.key === "fav:yes" ? -1 : b.key === "fav:yes" ? 1 : 0,
        );
      }
      if (mode === "date") {
        return [...arr].sort(
          (a, b) => (dateOrder[a.key] ?? 9) - (dateOrder[b.key] ?? 9),
        );
      }
      const isTail = (item: T) =>
        item.key === "__unfiled__" ||
        item.key === "folder:__unfiled__" ||
        item.key === "tag:__none__" ||
        (mode === "model_platform" && item.label === "Other");
      return [...arr].sort((a, b) => {
        const at = isTail(a);
        const bt = isTail(b);
        if (at !== bt) return at ? 1 : -1;
        return a.label.localeCompare(b.label);
      });
    };

    const buildSubGroups = (
      secChats: AiChatRecord[],
      by: AiVaultSplitRightGroupBy,
    ): RightSubGroup[] => {
      if (by === "none" || by === "auto" || secChats.length === 0) return [];
      const map = new Map<string, { label: string; chats: AiChatRecord[] }>();
      for (const c of secChats) {
        const bucket = getBucketForMode(c, by);
        const curr = map.get(bucket.key) || { label: bucket.label, chats: [] };
        curr.chats.push(c);
        map.set(bucket.key, curr);
      }
      return sortGroups(
        Array.from(map.entries()).map(([k, val]) => ({
          key: `${by}:${k}`,
          label: val.label,
          chats: val.chats,
        })),
        by,
      );
    };

    const attachSubGroups = (
      primary: Array<{
        key: string;
        label: string;
        pathParts?: string[];
        hideHeader?: boolean;
        chats: AiChatRecord[];
      }>,
    ): RightSection[] =>
      primary.map((sec) => {
        if (effectiveSubBy === "none") {
          return { ...sec, subGroups: [], hasSubGroups: false };
        }
        const subGroups = buildSubGroups(sec.chats, effectiveSubBy);
        return {
          ...sec,
          subGroups,
          hasSubGroups: subGroups.length > 0,
        };
      });

    if (rightGroupBy === "none") {
      return attachSubGroups([
        { key: "flat", label: "", chats: rightPaneChats },
      ]);
    }

    const groupMode: AiVaultSplitRightGroupBy =
      rightGroupBy === "auto" ? "model_platform" : rightGroupBy;

    if (groupMode === "folder") {
      // Direct scope: shelf already lists child folders, so show headerless Direct Items
      if (!includeNested && !activePreviewBucket) {
        return attachSubGroups([
          {
            key: "direct:flat",
            label: "",
            hideHeader: true,
            chats: rightPaneChats,
          },
        ]);
      }

      const scopeAnchorFolder =
        activePreviewFolder ??
        (drillFolderId ? currentDrillFolder : currentFolder) ??
        null;

      const sortedChildrenMap = new Map<string, AiChatFolder[]>();
      for (const f of allFolders) {
        const pid =
          f.parentId && folderById.has(f.parentId) ? f.parentId : "__root__";
        const arr = sortedChildrenMap.get(pid) || [];
        arr.push(f);
        sortedChildrenMap.set(pid, arr);
      }
      sortedChildrenMap.forEach((arr) =>
        arr.sort(
          (a, b) =>
            (a.sortOrder ?? 0) - (b.sortOrder ?? 0) ||
            a.name.localeCompare(b.name),
        ),
      );

      const getDirectChildBranchId = (
        folderId: string | null | undefined,
        anchorId: string | null,
      ): string | null => {
        if (!folderId) return null;
        const guard = new Set<string>();
        let curr = folderById.get(folderId) ?? null;
        while (curr && !guard.has(curr.id)) {
          guard.add(curr.id);
          if (anchorId) {
            if (curr.parentId === anchorId) return curr.id;
            if (!curr.parentId) return null;
          } else {
            if (!curr.parentId || !folderById.has(curr.parentId)) return curr.id;
          }
          curr = folderById.get(curr.parentId) ?? null;
        }
        return null;
      };

      // Branch Only mode: immediate 1st-level branches with grandchildren rolled up
      if (folderGroupDepth === "branch") {
        const anchorId = scopeAnchorFolder?.id ?? null;
        const anchorChildren =
          sortedChildrenMap.get(anchorId ?? "__root__") || [];
        const byBranch = new Map<string, AiChatRecord[]>();
        const unfiled: AiChatRecord[] = [];
        for (const c of rightPaneChats) {
          if (anchorId && c.folderId === anchorId) {
            const arr = byBranch.get("__direct__") || [];
            arr.push(c);
            byBranch.set("__direct__", arr);
            continue;
          }
          const branch = getDirectChildBranchId(c.folderId, anchorId);
          if (branch) {
            const arr = byBranch.get(branch) || [];
            arr.push(c);
            byBranch.set(branch, arr);
          } else {
            unfiled.push(c);
          }
        }
        const groups: Array<{
          key: string;
          label: string;
          pathParts?: string[];
          chats: AiChatRecord[];
        }> = [];
        const directArr = byBranch.get("__direct__") || [];
        if (anchorId && directArr.length > 0) {
          groups.push({
            key: `folder:${anchorId}`,
            label: "Direct Items",
            chats: directArr,
          });
        }
        for (const child of anchorChildren) {
          const arr = byBranch.get(child.id) || [];
          if (arr.length > 0) {
            groups.push({
              key: `folder:${child.id}`,
              label: child.name,
              chats: arr,
            });
          }
        }
        if (unfiled.length > 0) {
          groups.push({
            key: "folder:__unfiled__",
            label: "Unfiled",
            chats: unfiled,
          });
        }
        return attachSubGroups(groups);
      }

      // Full Path mode (Option A): each panel holds ONLY chats directly inside
      // that folder, in DFS tree order with relative breadcrumb headers.
      const chatsByFolderId = new Map<string, AiChatRecord[]>();
      for (const c of rightPaneChats) {
        const f = c.folderId ? folderById.get(c.folderId) : null;
        const key = f ? f.id : "__unfiled__";
        const arr = chatsByFolderId.get(key) || [];
        arr.push(c);
        chatsByFolderId.set(key, arr);
      }

      const rawGroups: Array<{
        key: string;
        label: string;
        pathParts?: string[];
        chats: AiChatRecord[];
      }> = [];
      const visited = new Set<string>();

      const buildRelativePath = (folderId: string): string[] => {
        const parts: string[] = [];
        const guard = new Set<string>();
        let curr = folderById.get(folderId) ?? null;
        while (curr && !guard.has(curr.id)) {
          guard.add(curr.id);
          if (scopeAnchorFolder && curr.id === scopeAnchorFolder.id) break;
          parts.unshift(curr.name);
          if (!curr.parentId) break;
          curr = folderById.get(curr.parentId) ?? null;
        }
        return parts;
      };

      const walkDescendants = (parentId: string, prefixParts: string[]) => {
        const children = sortedChildrenMap.get(parentId) || [];
        for (const child of children) {
          if (visited.has(child.id)) continue;
          const nextParts = [...prefixParts, child.name];
          const arr = chatsByFolderId.get(child.id) || [];
          if (arr.length > 0) {
            visited.add(child.id);
            rawGroups.push({
              key: `folder:${child.id}`,
              label: nextParts.join(" › "),
              pathParts: nextParts,
              chats: arr,
            });
          }
          walkDescendants(child.id, nextParts);
        }
      };

      if (scopeAnchorFolder) {
        const directArr = chatsByFolderId.get(scopeAnchorFolder.id) || [];
        if (directArr.length > 0) {
          visited.add(scopeAnchorFolder.id);
          rawGroups.push({
            key: `folder:${scopeAnchorFolder.id}`,
            label: "Direct Items",
            chats: directArr,
          });
        }
        walkDescendants(scopeAnchorFolder.id, []);
      } else {
        walkDescendants("__root__", []);
      }

      const leftovers = Array.from(chatsByFolderId.entries())
        .filter(([k]) => !visited.has(k))
        .map(([k, arr]) => {
          if (k === "__unfiled__") {
            return {
              key: "folder:__unfiled__",
              label: "Unfiled",
              pathParts: undefined as string[] | undefined,
              chats: arr,
            };
          }
          const parts = buildRelativePath(k);
          const fallbackLabel = folderById.get(k)?.name ?? "Unfiled";
          return {
            key: `folder:${k}`,
            label: parts.length > 0 ? parts.join(" › ") : fallbackLabel,
            pathParts: parts.length > 0 ? parts : undefined,
            chats: arr,
          };
        })
        .sort((a, b) =>
          a.key === "folder:__unfiled__"
            ? 1
            : b.key === "folder:__unfiled__"
              ? -1
              : a.label.localeCompare(b.label),
        );

      rawGroups.push(...leftovers);
      return attachSubGroups(rawGroups);
    }

    const map = new Map<string, { label: string; chats: AiChatRecord[] }>();
    for (const c of rightPaneChats) {
      const bucket = getBucketForMode(c, groupMode);
      const curr = map.get(bucket.key) || { label: bucket.label, chats: [] };
      curr.chats.push(c);
      map.set(bucket.key, curr);
    }

    const groups = sortGroups(
      Array.from(map.entries()).map(([key, val]) => ({
        key,
        label: val.label,
        chats: val.chats,
      })),
      groupMode,
    );

    if (rightGroupBy === "auto" && groups.length <= 1) {
      return attachSubGroups([
        { key: "flat", label: "", chats: rightPaneChats },
      ]);
    }
    return attachSubGroups(groups);
  }, [
    rightPaneChats,
    rightGroupBy,
    rightThenBy,
    folderGroupDepth,
    includeNested,
    activePreviewBucket,
    activePreviewFolder,
    drillFolderId,
    currentDrillFolder,
    currentFolder,
    allFolders,
    folderById,
  ]);

  const activeEditorChat = useMemo(() => {
    if (!inlineEditorChatId) return null;
    return (
      rightPaneChats.find((c) => c.id === inlineEditorChatId) ??
      chats.find((c) => c.id === inlineEditorChatId) ??
      null
    );
  }, [inlineEditorChatId, rightPaneChats, chats]);

  const folderTrail = useMemo<AiChatFolder[]>(() => {
    const targetFolder =
      activePreviewFolder ??
      (drillFolderId ? (folderById.get(drillFolderId) ?? null) : null);
    if (!targetFolder) return [];
    const chain: AiChatFolder[] = [];
    let curr: AiChatFolder | undefined = targetFolder;
    const guard = new Set<string>();
    while (curr && !guard.has(curr.id)) {
      guard.add(curr.id);
      if (currentFolder && curr.id === currentFolder.id) break;
      chain.unshift(curr);
      curr = curr.parentId ? folderById.get(curr.parentId) : undefined;
    }
    return chain;
  }, [activePreviewFolder, drillFolderId, currentFolder, folderById]);

  const parentAncestors = useMemo<AiChatFolder[]>(() => {
    if (!currentFolder?.parentId) return [];
    const chain: AiChatFolder[] = [];
    let curr: AiChatFolder | undefined = folderById.get(currentFolder.parentId);
    const guard = new Set<string>([currentFolder.id]);
    while (curr && !guard.has(curr.id)) {
      guard.add(curr.id);
      chain.unshift(curr);
      curr = curr.parentId ? folderById.get(curr.parentId) : undefined;
    }
    return chain;
  }, [currentFolder, folderById]);

  const isDrilledDeeper = Boolean(
    drillFolderId || activePreviewFolder || activePreviewBucket,
  );
  const showBreadcrumbBar =
    isDrilledDeeper || parentAncestors.length > 0 || Boolean(activeEditorChat);

  const handleCloseEditor = () => {
    setInlineEditorChatId(null);
    setMobilePane("overview");
  };

  const handleDrillIntoFolder = (folderId: string) => {
    setPreviewBucketKey(null);
    setInlineEditorChatId(null);
    setFocusedRowKey(null);
    setRailFilter("");
    setMobilePane("overview");
    if (folderId === currentFolder?.id) {
      setDrillFolderId(null);
      return;
    }
    if (onNavigateFolder) {
      setDrillFolderId(null);
      onNavigateFolder(folderId);
      return;
    }
    setDrillFolderId(folderId);
  };

  const handleStepBack = () => {
    if (activeEditorChat) {
      handleCloseEditor();
      return;
    }
    if (previewBucketKey) {
      setPreviewBucketKey(null);
      setFocusedRowKey("scope:root");
      return;
    }
    if (drillFolderId) {
      const curr = folderById.get(drillFolderId);
      const parentId = curr?.parentId ?? null;
      if (!parentId || parentId === currentFolder?.id || !folderById.has(parentId)) {
        setDrillFolderId(null);
      } else {
        setDrillFolderId(parentId);
      }
      setFocusedRowKey(null);
      return;
    }
    if (
      onNavigateFolder &&
      currentFolder?.parentId &&
      folderById.has(currentFolder.parentId)
    ) {
      onNavigateFolder(currentFolder.parentId);
    }
  };

  const handleOpenInlineEditor = (chatId: string) => {
    setInlineEditorChatId(chatId);
    setMobilePane("editor");
  };

  const leftNavRows = useMemo<LeftNavRow[]>(() => {
    const rows: LeftNavRow[] = [
      {
        kind: "root",
        key: "scope:root",
        label: currentDrillFolder && drillFolderId ? currentDrillFolder.name : scopeLabel,
        count: levelAllChats.length,
      },
    ];
    if (lens === "auto") {
      rows.push(...nestedFolderRows);
    } else {
      for (const bucket of buckets) {
        rows.push({ kind: "bucket", key: bucket.key, bucket });
      }
    }
    return rows;
  }, [currentDrillFolder, drillFolderId, scopeLabel, levelAllChats.length, lens, nestedFolderRows, buckets]);

  const handleWorkspaceKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const tag = (e.target as HTMLElement)?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    if ((e.target as HTMLElement)?.isContentEditable) return;

    if (e.key === "Escape") {
      if (activeEditorChat) {
        e.preventDefault();
        handleCloseEditor();
        return;
      }
      if (previewBucketKey) {
        e.preventDefault();
        setPreviewBucketKey(null);
        return;
      }
    }

    if (e.key === "Backspace" || e.key === "ArrowLeft") {
      if (focusedRowKey?.startsWith("folder:")) {
        const id = focusedRowKey.slice("folder:".length);
        if (expandedFolderIds[id]) {
          e.preventDefault();
          setExpandedFolderIds((prev) => ({ ...prev, [id]: false }));
          return;
        }
      }
      if (
        (previewBucketKey || drillFolderId || parentAncestors.length > 0) &&
        !activeEditorChat
      ) {
        e.preventDefault();
        handleStepBack();
        return;
      }
    }

    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      if (leftNavRows.length === 0) return;
      e.preventDefault();
      const idx = focusedRowKey
        ? leftNavRows.findIndex((r) => r.key === focusedRowKey)
        : -1;
      const nextIdx =
        e.key === "ArrowDown"
          ? idx < 0
            ? 0
            : Math.min(leftNavRows.length - 1, idx + 1)
          : idx <= 0
            ? 0
            : idx - 1;
      const target = leftNavRows[nextIdx];
      if (!target) return;
      setFocusedRowKey(target.key);
      rowRefs.current[target.key]?.scrollIntoView({ block: "nearest" });
      setInlineEditorChatId(null);
      if (target.kind === "root") setPreviewBucketKey(null);
      else setPreviewBucketKey(target.key);
      return;
    }

    if (e.key === "Enter" || e.key === "ArrowRight") {
      if (!focusedRowKey) return;
      const target = leftNavRows.find((r) => r.key === focusedRowKey);
      if (!target) return;
      e.preventDefault();
      if (target.kind === "folder") {
        if (e.key === "ArrowRight" && target.hasChildren && !target.isExpanded) {
          setExpandedFolderIds((prev) => ({
            ...prev,
            [target.folder.id]: true,
          }));
        } else {
          handleDrillIntoFolder(target.folder.id);
        }
      }
    }
  };

  const isCompact = density === "compact";
  const activeGroupMeta =
    RIGHT_GROUP_OPTIONS.find((g) => g.id === rightGroupBy) ||
    RIGHT_GROUP_OPTIONS[0];

  return (
    <div
      tabIndex={-1}
      onKeyDown={handleWorkspaceKeyDown}
      className="flex-1 min-h-0 flex overflow-hidden focus:outline-none"
    >
      {/* ================= LEFT PANE (Unified Single Row + Clean Folder/Group Rail) ================= */}
      <div
        className={`${
          mobilePane === "rail" ? "flex" : "hidden md:flex"
        } relative flex-col min-h-0 border-r shrink-0 w-full md:w-[var(--ai-split-w)]`}
        style={
          {
            "--ai-split-w": `${paneWidth}px`,
            borderColor: isResizing ? "var(--accent)" : "var(--border-subtle)",
            backgroundColor: "var(--bg-sidebar)",
          } as React.CSSProperties
        }
      >
        {/* Unified Single Top Toolbar Row: Options | Search | Folder+ | + */}
        <div
          className="shrink-0 h-10 px-2 border-b flex items-center gap-1.5"
          style={{
            backgroundColor: "var(--bg-sidebar)",
            borderColor: "var(--border-subtle)",
          }}
        >
          {/* Options Popover */}
          <div ref={lensRef} className="relative shrink-0">
            <button
              type="button"
              onClick={() => setLensMenuOpen((v) => !v)}
              aria-haspopup="dialog"
              aria-expanded={lensMenuOpen}
              title="Rail lens & density options"
              aria-label="Split display options"
              className="h-7 w-7 rounded-md border inline-flex items-center justify-center cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
              style={{
                backgroundColor:
                  lensMenuOpen || lens !== "auto" || isCompact
                    ? "var(--accent-soft)"
                    : "var(--bg-surface)",
                borderColor:
                  lensMenuOpen || lens !== "auto" || isCompact
                    ? "var(--accent)"
                    : "var(--border-subtle)",
                color:
                  lensMenuOpen || lens !== "auto" || isCompact
                    ? "var(--accent)"
                    : "var(--text-secondary)",
              }}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
            </button>
            {lensMenuOpen && (
              <div
                role="dialog"
                aria-label="Split view display options"
                className="absolute left-0 top-[calc(100%+6px)] z-50 w-[232px] max-w-[calc(100vw-32px)] max-h-[70dvh] overflow-y-auto rounded-xl border p-2 space-y-2.5"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--border-strong)",
                  boxShadow: "var(--shadow-popover)",
                }}
              >
                <div className="space-y-1">
                  <div
                    className="px-1.5 text-[10px] font-mono uppercase tracking-wider"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Left Rail Lens
                  </div>
                  <div className="space-y-0.5">
                    {LENS_OPTIONS.map((opt) => {
                      const active = opt.id === lens;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            setLens(opt.id);
                            setLensMenuOpen(false);
                          }}
                          className="w-full px-2 py-1.5 rounded-lg text-left hover:bg-[var(--bg-surface-subtle)] cursor-pointer flex items-center justify-between gap-2"
                          style={{
                            backgroundColor: active
                              ? "var(--accent-soft)"
                              : "transparent",
                          }}
                        >
                          <div className="min-w-0">
                            <div
                              className="text-[11px] font-medium truncate leading-tight"
                              style={{
                                color: active
                                  ? "var(--accent)"
                                  : "var(--text-primary)",
                              }}
                            >
                              {opt.label}
                            </div>
                            <div
                              className="text-[10px] truncate leading-tight"
                              style={{ color: "var(--text-muted)" }}
                            >
                              {opt.hint}
                            </div>
                          </div>
                          {active && (
                            <Check
                              className="w-3.5 h-3.5 shrink-0"
                              style={{ color: "var(--accent)" }}
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div
                  className="h-px"
                  style={{ backgroundColor: "var(--border-subtle)" }}
                />
                <div className="space-y-1">
                  <div
                    className="px-1.5 text-[10px] font-mono uppercase tracking-wider"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Row Density
                  </div>
                  <div
                    className="grid grid-cols-2 p-0.5 rounded-lg border"
                    style={{
                      backgroundColor: "var(--bg-canvas)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    {(["default", "compact"] as const).map((d) => {
                      const active = density === d;
                      return (
                        <button
                          key={d}
                          type="button"
                          onClick={() => setDensity(d)}
                          aria-pressed={active}
                          className="h-6 rounded-md text-[11px] font-medium capitalize cursor-pointer transition-colors"
                          style={{
                            backgroundColor: active
                              ? "var(--bg-surface)"
                              : "transparent",
                            color: active
                              ? "var(--text-primary)"
                              : "var(--text-muted)",
                          }}
                        >
                          {d}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Flex Search Input */}
          <div
            className="flex-1 min-w-0 h-7 px-2 rounded-md border flex items-center gap-1.5"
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
              value={railFilter}
              onChange={(e) => setRailFilter(e.target.value)}
              placeholder="Filter..."
              aria-label="Filter folders and chats"
              className="flex-1 min-w-0 bg-transparent text-xs outline-none placeholder:opacity-65"
              style={{ color: "var(--text-primary)" }}
            />
            {railFilter && (
              <button
                type="button"
                onClick={() => setRailFilter("")}
                aria-label="Clear filter"
                className="opacity-70 hover:opacity-100 cursor-pointer shrink-0"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          {/* Side-by-side Folder+ and + buttons */}
          <div className="flex items-center gap-1 shrink-0">
            {onCreateFolder && (
              <button
                type="button"
                onClick={() =>
                  onCreateFolder(
                    activePreviewFolder?.id ?? currentDrillFolderId ?? null,
                  )
                }
                title="New folder"
                aria-label="New folder"
                className="h-7 w-7 rounded-md border flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer transition-colors"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-secondary)",
                }}
              >
                <FolderPlus className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                onCreateChat(
                  activePreviewFolder?.id ?? currentDrillFolderId ?? null,
                )
              }
              title="New AI chat"
              aria-label="New AI chat"
              className="h-7 w-7 rounded-md flex items-center justify-center cursor-pointer transition-colors"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-fg)",
              }}
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Left Rail Body: Overview + Divider + Flat Direct Children / Groups */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-1.5 space-y-0.5">
          {/* Top Overview Row */}
          {(() => {
            const isRootActive = !previewBucketKey;
            return (
              <button
                ref={(el) => {
                  rowRefs.current["scope:root"] = el;
                }}
                type="button"
                onClick={() => {
                  setFocusedRowKey("scope:root");
                  setPreviewBucketKey(null);
                  setInlineEditorChatId(null);
                  setMobilePane("overview");
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setRowContextMenu({ kind: "root", x: e.clientX, y: e.clientY });
                }}
                className={`relative w-full px-2 ${
                  isCompact ? "py-1.5" : "py-2"
                } rounded-lg flex items-center justify-between gap-2 text-left transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <Home
                    className="w-3.5 h-3.5 shrink-0"
                    style={{
                      color: isRootActive
                        ? "var(--accent)"
                        : "var(--text-muted)",
                    }}
                  />
                  <span
                    className={`text-xs truncate ${
                      isRootActive ? "font-semibold" : "font-medium"
                    }`}
                    style={{
                      color: isRootActive
                        ? "var(--accent)"
                        : "var(--text-primary)",
                    }}
                  >
                    Overview
                  </span>
                </span>
                <span
                  className="text-[11px] font-mono tabular-nums shrink-0"
                  style={{ color: "var(--text-muted)" }}
                >
                  {levelAllChats.length}
                </span>
              </button>
            );
          })()}

          {/* Subtle Divider + Section Micro-Header */}
          <div
            className="mt-1.5 pt-2 border-t px-2 pb-1 flex items-center justify-between gap-2"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <span
              className="text-[10px] font-semibold uppercase tracking-wider truncate"
              style={{ color: "var(--text-muted)" }}
            >
              {lens === "auto" ? "Sub-folders" : "Groups"}
            </span>
            {lens === "auto" && onCreateFolder && (
              <button
                type="button"
                onClick={() =>
                  onCreateFolder(
                    activePreviewFolder?.id ?? currentDrillFolderId ?? null,
                  )
                }
                title="New folder"
                aria-label="New folder"
                className="h-4 w-4 rounded inline-flex items-center justify-center shrink-0 cursor-pointer hover:bg-[var(--bg-surface-hover)] transition-colors"
                style={{ color: "var(--text-muted)" }}
              >
                <Plus className="w-3 h-3" />
              </button>
            )}
          </div>

          {/* Flat Direct Folder Rows */}
          {lens === "auto" &&
            nestedFolderRows.map((row) => {
              if (row.kind !== "folder") return null;
              const { folder, hasChildren, isExpanded, count } = row;
              const active = previewBucketKey === row.key;
              const focused = focusedRowKey === row.key;
              return (
                <div
                  key={row.key}
                  ref={(el) => {
                    rowRefs.current[row.key] = el;
                  }}
                  role="button"
                  tabIndex={-1}
                  onClick={() => {
                    setFocusedRowKey(row.key);
                    setPreviewBucketKey(row.key);
                    setInlineEditorChatId(null);
                    setMobilePane("overview");
                  }}
                  onDoubleClick={() => handleDrillIntoFolder(folder.id)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setRowContextMenu({
                      kind: "folder",
                      folder,
                      hasChildren,
                      isExpanded,
                      x: e.clientX,
                      y: e.clientY,
                    });
                  }}
                  className={`group relative w-full px-2 ${
                    isCompact ? "py-1.5" : "py-2"
                  } rounded-lg flex items-center justify-between gap-2 text-left transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer`}
                  style={{
                    backgroundColor:
                      !active && focused
                        ? "var(--bg-surface-subtle)"
                        : "transparent",
                  }}
                >
                  <span className="flex items-center gap-2 min-w-0 flex-1">
                    <FolderOpen
                      className="w-3.5 h-3.5 shrink-0"
                      style={{
                        color: active ? "var(--accent)" : "var(--text-muted)",
                      }}
                    />
                    <span
                      className={`text-xs truncate ${
                        active ? "font-semibold" : "font-medium"
                      }`}
                      style={{
                        color: active ? "var(--accent)" : "var(--text-primary)",
                      }}
                    >
                      {folder.name}
                    </span>
                  </span>
                  <span className="flex items-center gap-1 shrink-0">
                    <span
                      className="text-[11px] font-mono tabular-nums"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {count}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDrillIntoFolder(folder.id);
                      }}
                      aria-label={`Open ${folder.name}`}
                      title={`Open ${folder.name}`}
                      className={`h-4 w-4 rounded inline-flex items-center justify-center shrink-0 cursor-pointer hover:bg-[var(--bg-surface-hover)] transition-opacity ${
                        hasChildren
                          ? "opacity-55 group-hover:opacity-100"
                          : "opacity-0 group-hover:opacity-55 hover:!opacity-100"
                      }`}
                      style={{ color: "var(--text-muted)" }}
                    >
                      <ChevronRight className="w-3 h-3" />
                    </button>
                  </span>
                </div>
              );
            })}

          {/* Grouped Facet Rows */}
          {lens !== "auto" &&
            buckets.map((bucket) => {
              const active = previewBucketKey === bucket.key;
              const focused = focusedRowKey === bucket.key;
              const BucketIcon =
                lens === "model_platform"
                  ? Cpu
                  : lens === "tag_topic"
                    ? Tag
                    : lens === "favorites"
                      ? Star
                      : Calendar;
              return (
                <button
                  key={bucket.key}
                  ref={(el) => {
                    rowRefs.current[bucket.key] = el;
                  }}
                  type="button"
                  onClick={() => {
                    setFocusedRowKey(bucket.key);
                    setPreviewBucketKey(bucket.key);
                    setInlineEditorChatId(null);
                    setMobilePane("overview");
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setRowContextMenu({
                      kind: "bucket",
                      bucket,
                      x: e.clientX,
                      y: e.clientY,
                    });
                  }}
                  className={`relative w-full px-2 ${
                    isCompact ? "py-1.5" : "py-2"
                  } rounded-lg flex items-center justify-between gap-2 text-left transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer`}
                  style={{
                    backgroundColor:
                      !active && focused
                        ? "var(--bg-surface-subtle)"
                        : "transparent",
                  }}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <BucketIcon
                      className="w-3.5 h-3.5 shrink-0 opacity-80"
                      style={
                        bucket.platform
                          ? {
                              color:
                                AI_PLATFORM_META[bucket.platform]?.dotColor,
                            }
                          : { color: "var(--text-muted)" }
                      }
                    />
                    <span
                      className={`text-xs truncate ${
                        active ? "font-semibold" : "font-medium"
                      }`}
                      style={{
                        color: active ? "var(--accent)" : "var(--text-primary)",
                      }}
                    >
                      {bucket.label}
                    </span>
                  </span>
                  <span
                    className="text-[11px] font-mono tabular-nums shrink-0"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {bucket.chats.length}
                  </span>
                </button>
              );
            })}

          {lens === "auto" && nestedFolderRows.length === 0 && (
            <div
              className="px-3 py-6 text-center text-[11px]"
              style={{ color: "var(--text-muted)" }}
            >
              {query ? "No matching folders." : "No nested folders here."}
            </div>
          )}
          {lens !== "auto" && buckets.length === 0 && (
            <div
              className="px-3 py-6 text-center text-[11px]"
              style={{ color: "var(--text-muted)" }}
            >
              No matching groups.
            </div>
          )}
        </div>

        {/* Desktop Drag-Resize Divider */}
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize AI Vault Split Pane"
          onPointerDown={handleStartResize}
          onDoubleClick={() => setPaneWidth(DEFAULT_SPLIT_WIDTH)}
          className={`hidden md:block absolute top-0 right-[-3px] bottom-0 w-1.5 cursor-col-resize z-20 transition-colors ${
            isResizing
              ? "bg-[var(--accent)]/60"
              : "bg-transparent hover:bg-[var(--accent)]/35"
          }`}
        />
      </div>

      {/* ================= RIGHT PANE (Slim Breadcrumb + Overview Grid/Table OR Inline Reader) ================= */}
      <div
        className={`${
          mobilePane === "rail" ? "hidden md:flex" : "flex"
        } flex-1 min-w-0 min-h-0 flex-col overflow-hidden`}
        style={{ backgroundColor: "var(--bg-canvas)" }}
      >
        {(() => {
          const breadcrumbBar = showBreadcrumbBar ? (
            <nav
              aria-label="Split breadcrumb"
              className="flex items-center gap-1 min-w-0 overflow-hidden text-[11px]"
              style={{ color: "var(--text-muted)" }}
            >
              {parentAncestors.map((anc, idx) => (
                <React.Fragment key={`parent:${anc.id}`}>
                  <button
                    type="button"
                    onClick={() => onNavigateFolder?.(anc.id)}
                    aria-label={idx === 0 ? anc.name : undefined}
                    title={`Go to ${anc.name}`}
                    className={
                      idx === 0
                        ? "inline-flex items-center justify-center shrink-0 cursor-pointer transition-colors text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                        : "cursor-pointer truncate max-w-[120px] shrink min-w-0 whitespace-nowrap transition-colors text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    }
                  >
                    {idx === 0 ? <Home className="w-3.5 h-3.5 shrink-0" /> : anc.name}
                  </button>
                  <ChevronRight className="w-3 h-3 shrink-0 opacity-50" />
                </React.Fragment>
              ))}
              {(() => {
                const isRoot = parentAncestors.length === 0;
                const isActive =
                  folderTrail.length === 0 &&
                  !activePreviewBucket &&
                  !activeEditorChat;
                return (
                  <button
                    type="button"
                    onClick={() => {
                      setDrillFolderId(null);
                      setPreviewBucketKey(null);
                      setInlineEditorChatId(null);
                    }}
                    aria-label={isRoot ? scopeLabel : undefined}
                    title={scopeLabel}
                    className={`cursor-pointer transition-colors ${
                      isRoot
                        ? "inline-flex items-center justify-center shrink-0"
                        : `truncate whitespace-nowrap min-w-0 ${
                            isActive
                              ? "shrink-0 max-w-[200px]"
                              : "shrink max-w-[120px]"
                          }`
                    } ${
                      isActive
                        ? "text-[var(--text-primary)] font-semibold"
                        : "text-[var(--text-muted)] hover:text-[var(--text-primary)] font-normal"
                    }`}
                  >
                    {isRoot ? <Home className="w-3.5 h-3.5 shrink-0" /> : scopeLabel}
                  </button>
                );
              })()}
              {folderTrail.map((f, idx) => {
                const isLast =
                  idx === folderTrail.length - 1 && !activeEditorChat;
                return (
                  <React.Fragment key={f.id}>
                    <ChevronRight className="w-3 h-3 shrink-0 opacity-50" />
                    <button
                      type="button"
                      onClick={() => {
                        setDrillFolderId(f.id);
                        setPreviewBucketKey(null);
                        setInlineEditorChatId(null);
                      }}
                      title={f.name}
                      className={`cursor-pointer truncate whitespace-nowrap min-w-0 transition-colors ${
                        isLast
                          ? "shrink-0 max-w-[200px] text-[var(--text-primary)] font-semibold"
                          : "shrink max-w-[110px] text-[var(--text-muted)] hover:text-[var(--text-primary)] font-normal"
                      }`}
                    >
                      {f.name}
                    </button>
                  </React.Fragment>
                );
              })}
              {activePreviewBucket && (
                <>
                  <ChevronRight className="w-3 h-3 shrink-0 opacity-50" />
                  <span
                    title={activePreviewBucket.label}
                    className={`truncate whitespace-nowrap min-w-0 ${
                      activeEditorChat ? "shrink max-w-[110px]" : "shrink-0 max-w-[200px]"
                    }`}
                    style={{
                      color: activeEditorChat
                        ? "var(--text-muted)"
                        : "var(--text-primary)",
                      fontWeight: activeEditorChat ? 400 : 600,
                    }}
                  >
                    {activePreviewBucket.label}
                  </span>
                </>
              )}
              {activeEditorChat && (
                <>
                  <ChevronRight className="w-3 h-3 shrink-0 opacity-50" />
                  <span
                    title={activeEditorChat.title || "Untitled AI Chat"}
                    className="font-semibold truncate min-w-0 max-w-[220px] shrink-0"
                    style={{ color: "var(--text-primary)" }}
                  >
                    {activeEditorChat.title || "Untitled AI Chat"}
                  </span>
                </>
              )}
            </nav>
          ) : null;

          return activeEditorChat ? (
          <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
            {renderReader(activeEditorChat, {
              onCloseEditor: handleCloseEditor,
              breadcrumbBar,
            })}
          </div>
        ) : (
          <>
            {/* Controls-Only Overview Header */}
            <div
              className="shrink-0 h-10 px-3 sm:px-4 border-b flex items-center justify-between gap-2"
              style={{
                backgroundColor: "var(--bg-sidebar)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <div className="flex items-center gap-1.5 min-w-0 flex-1 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setMobilePane("rail")}
                  className="md:hidden h-7 px-2 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer shrink-0"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-secondary)",
                  }}
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Folders</span>
                </button>
                {breadcrumbBar}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {(() => {
                  const openTarget =
                    activePreviewFolder ??
                    (drillFolderId ? currentDrillFolder : null);
                  if (!openTarget || !onNavigateFolder) return null;
                  return (
                    <button
                      type="button"
                      onClick={() => onNavigateFolder(openTarget.id)}
                      className="h-7 px-2 rounded-md border text-[11px] font-medium hover:bg-[var(--bg-surface-hover)] cursor-pointer whitespace-nowrap"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-secondary)",
                      }}
                    >
                      Open Folder
                    </button>
                  );
                })()}

                {/* Folder Scope Toggle: Direct / All */}
                <div
                  role="group"
                  aria-label="Folder scope"
                  className="inline-flex items-center h-7 p-0.5 rounded-md border"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <button
                    type="button"
                    onClick={() => setIncludeNested(false)}
                    aria-pressed={!includeNested}
                    title="Show chats directly in this folder only"
                    className="h-6 px-2 rounded text-[11px] font-medium cursor-pointer transition-colors whitespace-nowrap"
                    style={{
                      backgroundColor: !includeNested
                        ? "var(--accent-soft)"
                        : "transparent",
                      color: !includeNested
                        ? "var(--accent)"
                        : "var(--text-muted)",
                    }}
                  >
                    Direct
                  </button>
                  <button
                    type="button"
                    onClick={() => setIncludeNested(true)}
                    aria-pressed={includeNested}
                    title="Include chats from nested subfolders"
                    className="h-6 px-2 rounded text-[11px] font-medium cursor-pointer transition-colors whitespace-nowrap"
                    style={{
                      backgroundColor: includeNested
                        ? "var(--accent-soft)"
                        : "transparent",
                      color: includeNested
                        ? "var(--accent)"
                        : "var(--text-muted)",
                    }}
                  >
                    All
                  </button>
                </div>

                {/* Group-By Dropdown */}
                <div ref={groupMenuRef} className="relative">
                  <button
                    type="button"
                    onClick={() => setGroupMenuOpen((v) => !v)}
                    aria-haspopup="menu"
                    aria-expanded={groupMenuOpen}
                    title="Group overview chats"
                    className="h-7 px-2 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer hover:bg-[var(--bg-surface-hover)] whitespace-nowrap"
                    style={{
                      backgroundColor:
                        rightGroupBy !== "auto" || rightThenBy !== "none"
                          ? "var(--accent-soft)"
                          : "var(--bg-surface)",
                      borderColor:
                        rightGroupBy !== "auto" || rightThenBy !== "none"
                          ? "var(--accent)"
                          : "var(--border-subtle)",
                      color:
                        rightGroupBy !== "auto" || rightThenBy !== "none"
                          ? "var(--accent)"
                          : "var(--text-secondary)",
                    }}
                  >
                    <Layers className="w-3 h-3 shrink-0" />
                    <span className="hidden sm:inline">
                      {activeGroupMeta.label}
                    </span>
                    <ChevronDown className="w-3 h-3 opacity-65" />
                  </button>
                  {groupMenuOpen && (
                    <div
                      role="menu"
                      className="absolute right-0 top-[calc(100%+6px)] z-50 w-52 rounded-xl border p-1 space-y-0.5"
                      style={{
                        backgroundColor: "var(--bg-elevated)",
                        borderColor: "var(--border-strong)",
                        boxShadow: "var(--shadow-popover)",
                      }}
                    >
                      {RIGHT_GROUP_OPTIONS.map((opt) => {
                        const active = rightGroupBy === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => {
                              setRightGroupBy(opt.id);
                              if (
                                opt.id === "none" ||
                                (opt.id !== "folder" && rightThenBy === opt.id) ||
                                (opt.id === "auto" &&
                                  rightThenBy === "model_platform")
                              ) {
                                setRightThenBy("none");
                              }
                            }}
                            className="w-full px-2 py-1.5 rounded-lg flex items-center justify-between text-xs cursor-pointer hover:bg-[var(--bg-surface-subtle)]"
                            style={{
                              backgroundColor: active
                                ? "var(--accent-soft)"
                                : "transparent",
                              color: active
                                ? "var(--accent)"
                                : "var(--text-primary)",
                            }}
                          >
                            <span>{opt.label}</span>
                            {active && <Check className="w-3 h-3" />}
                          </button>
                        );
                      })}
                      {rightGroupBy === "folder" && (
                        <>
                          <div
                            className="my-1 border-t"
                            style={{ borderColor: "var(--border-subtle)" }}
                          />
                          <div
                            className="px-2 pt-0.5 pb-1 text-[10px] font-semibold uppercase tracking-wider"
                            style={{ color: "var(--text-muted)" }}
                          >
                            Folder Depth
                          </div>
                          <div
                            role="group"
                            aria-label="Folder grouping depth"
                            className="mx-1 mb-1 grid grid-cols-2 p-0.5 rounded-lg border gap-0.5"
                            style={{
                              backgroundColor: "var(--bg-surface)",
                              borderColor: "var(--border-subtle)",
                            }}
                          >
                            {(
                              [
                                { id: "path", label: "Full Path" },
                                { id: "branch", label: "Branch Only" },
                              ] as const
                            ).map((mode) => {
                              const active = folderGroupDepth === mode.id;
                              return (
                                <button
                                  key={mode.id}
                                  type="button"
                                  onClick={() => setFolderGroupDepth(mode.id)}
                                  className="h-6 px-1.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap"
                                  style={{
                                    backgroundColor: active
                                      ? "var(--accent-soft)"
                                      : "transparent",
                                    color: active
                                      ? "var(--accent)"
                                      : "var(--text-secondary)",
                                  }}
                                >
                                  {mode.label}
                                </button>
                              );
                            })}
                          </div>
                        </>
                      )}
                      {rightGroupBy !== "none" && (
                        <>
                          <div
                            className="my-1 border-t"
                            style={{ borderColor: "var(--border-subtle)" }}
                          />
                          <div
                            className="px-2 pt-0.5 pb-1 text-[10px] font-semibold uppercase tracking-wider"
                            style={{ color: "var(--text-muted)" }}
                          >
                            Then By
                          </div>
                          {RIGHT_GROUP_OPTIONS.filter((opt) => {
                            if (opt.id === "auto") return false;
                            if (
                              opt.id !== "none" &&
                              opt.id !== "folder" &&
                              opt.id === rightGroupBy
                            ) {
                              return false;
                            }
                            if (
                              rightGroupBy === "auto" &&
                              opt.id === "model_platform"
                            ) {
                              return false;
                            }
                            return true;
                          }).map((opt) => {
                            const active = rightThenBy === opt.id;
                            return (
                              <button
                                key={`then:${opt.id}`}
                                type="button"
                                onClick={() => setRightThenBy(opt.id)}
                                className="w-full px-2 py-1.5 rounded-lg flex items-center justify-between text-xs cursor-pointer hover:bg-[var(--bg-surface-subtle)]"
                                style={{
                                  backgroundColor: active
                                    ? "var(--accent-soft)"
                                    : "transparent",
                                  color: active
                                    ? "var(--accent)"
                                    : "var(--text-primary)",
                                }}
                              >
                                <span>{opt.label}</span>
                                {active && <Check className="w-3 h-3" />}
                              </button>
                            );
                          })}
                        </>
                      )}
                    </div>
                  )}
                </div>

                {/* Grid / Table Switcher */}
                <div
                  role="group"
                  aria-label="Overview layout"
                  className="inline-flex items-center h-7 p-0.5 rounded-md border"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <button
                    type="button"
                    onClick={() => setRightLayout("grid")}
                    aria-pressed={rightLayout === "grid"}
                    className="h-6 px-2 rounded text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                    style={{
                      backgroundColor:
                        rightLayout === "grid"
                          ? "var(--accent-soft)"
                          : "transparent",
                      color:
                        rightLayout === "grid"
                          ? "var(--accent)"
                          : "var(--text-muted)",
                    }}
                  >
                    <LayoutGrid className="w-3 h-3" />
                    <span className="hidden sm:inline">Grid</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setRightLayout("table")}
                    aria-pressed={rightLayout === "table"}
                    className="h-6 px-2 rounded text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                    style={{
                      backgroundColor:
                        rightLayout === "table"
                          ? "var(--accent-soft)"
                          : "transparent",
                      color:
                        rightLayout === "table"
                          ? "var(--accent)"
                          : "var(--text-muted)",
                    }}
                  >
                    <Table2 className="w-3 h-3" />
                    <span className="hidden sm:inline">Table</span>
                  </button>
                </div>
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-3 sm:p-4 space-y-4">
              {/* Horizontal scrollable Folders / Subfolders cards shelf (Overview & any folder tab with children) */}
              {(() => {
                if (!renderFoldersShelfForParent || activePreviewBucket) {
                  return null;
                }
                const activeShelfFolderId =
                  activePreviewFolder?.id ??
                  drillFolderId ??
                  currentFolder?.id ??
                  null;
                return renderFoldersShelfForParent(
                  activeShelfFolderId,
                  (folder, opts) => {
                    if (opts?.newTab) {
                      onOpenFolderInTab?.(folder.id);
                      return;
                    }
                    if (
                      (folder.parentId ?? null) ===
                      (currentDrillFolderId ?? null)
                    ) {
                      setFocusedRowKey(`folder:${folder.id}`);
                      setPreviewBucketKey(`folder:${folder.id}`);
                      setInlineEditorChatId(null);
                      setMobilePane("overview");
                      return;
                    }
                    handleDrillIntoFolder(folder.id);
                  },
                );
              })()}
              {rightPaneChats.length === 0 ? (
                <div
                  className="rounded-xl border border-dashed py-12 px-4 text-center space-y-2"
                  style={{
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-muted)",
                  }}
                >
                  <MessageSquare className="w-6 h-6 mx-auto opacity-40" />
                  <p className="text-xs">
                    {query
                      ? "No conversations match your filter."
                      : "No conversations here yet."}
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      onCreateChat(
                        activePreviewFolder?.id ?? currentFolder?.id ?? null,
                      )
                    }
                    className="h-7 px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                    style={{
                      backgroundColor: "var(--accent)",
                      color: "var(--accent-fg)",
                    }}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Chat</span>
                  </button>
                </div>
              ) : (
                rightSections.map((sec) => {
                  const panelTitle =
                    sec.label ||
                    activePreviewFolder?.name ||
                    activePreviewBucket?.label ||
                    currentDrillFolder?.name ||
                    scopeLabel ||
                    "Chats";
                  const collapsed = Boolean(collapsedRightSections[sec.key]);
                  const handleAddToSection = () => {
                    const targetFolderId = sec.key.startsWith("folder:")
                      ? sec.key.slice("folder:".length)
                      : (activePreviewFolder?.id ?? currentDrillFolderId ?? null);
                    onCreateChat(targetFolderId === "__unfiled__" ? null : targetFolderId);
                  };
                  return (
                    <section
                      key={sec.key}
                      className="rounded-lg border overflow-hidden shadow-sm"
                      style={{
                        backgroundColor: "var(--bg-elevated)",
                        borderColor: "var(--border-strong)",
                      }}
                    >
                      {!sec.hideHeader && (
                        <div
                          className={`flex items-center justify-between gap-2 px-3 py-2 transition-colors ${
                            !collapsed ? "border-b" : ""
                          }`}
                          style={{ borderColor: "var(--border-subtle)" }}
                        >
                          <button
                            type="button"
                            onClick={() =>
                              setCollapsedRightSections((prev) => ({
                                ...prev,
                                [sec.key]: !prev[sec.key],
                              }))
                            }
                            aria-expanded={!collapsed}
                            className="flex-1 min-w-0 flex items-center gap-2 text-left cursor-pointer hover:text-[var(--text-primary)]"
                            style={{ color: "var(--text-primary)" }}
                          >
                            {collapsed ? (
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
                            {sec.pathParts && sec.pathParts.length > 1 ? (
                              <span className="min-w-0 flex items-center gap-1 truncate text-[13px] tracking-tight">
                                {sec.pathParts.slice(0, -1).map((part, idx) => (
                                  <React.Fragment key={`${sec.key}-p-${idx}`}>
                                    <span
                                      className="font-medium truncate"
                                      style={{ color: "var(--text-muted)" }}
                                    >
                                      {part}
                                    </span>
                                    <ChevronRight
                                      className="w-3 h-3 shrink-0 opacity-55"
                                      style={{ color: "var(--text-muted)" }}
                                    />
                                  </React.Fragment>
                                ))}
                                <span className="font-semibold truncate">
                                  {sec.pathParts[sec.pathParts.length - 1]}
                                </span>
                              </span>
                            ) : (
                              <span className="text-[13px] font-semibold tracking-tight truncate">
                                {panelTitle}
                              </span>
                            )}
                            <span
                              className="text-[11px] font-mono tabular-nums shrink-0"
                              style={{ color: "var(--text-muted)" }}
                            >
                              {sec.chats.length}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={handleAddToSection}
                            className="h-6 px-2 rounded-md text-[11px] font-medium inline-flex items-center gap-1 transition-colors hover:bg-[var(--bg-surface-subtle)] cursor-pointer whitespace-nowrap shrink-0"
                            style={{ color: "var(--text-secondary)" }}
                          >
                            <Plus className="w-3 h-3" />
                            <span>Add</span>
                          </button>
                        </div>
                      )}

                      {(sec.hideHeader || !collapsed) &&
                        (rightLayout === "grid" ? (
                          <div className="p-3 space-y-3">
                            {sec.hasSubGroups ? (
                              sec.subGroups.map((sg) => {
                                const sgKey = `${sec.key}::${sg.key}`;
                                const sgCollapsed = Boolean(
                                  collapsedRightSections[sgKey],
                                );
                                return (
                                  <div key={sgKey} className="space-y-2">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setCollapsedRightSections((prev) => ({
                                          ...prev,
                                          [sgKey]: !prev[sgKey],
                                        }))
                                      }
                                      className="flex items-center gap-1.5 text-left text-[11px] font-semibold cursor-pointer hover:text-[var(--text-primary)]"
                                      style={{ color: "var(--text-secondary)" }}
                                    >
                                      {sgCollapsed ? (
                                        <ChevronRight className="w-3 h-3 shrink-0 opacity-70" />
                                      ) : (
                                        <ChevronDown className="w-3 h-3 shrink-0 opacity-70" />
                                      )}
                                      <span className="truncate">{sg.label}</span>
                                      <span
                                        className="font-mono tabular-nums text-[10.5px]"
                                        style={{ color: "var(--text-muted)" }}
                                      >
                                        {sg.chats.length}
                                      </span>
                                    </button>
                                    {!sgCollapsed && (
                                      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3.5">
                                        {sg.chats.map((chat) => (
                                          <div
                                            key={chat.id}
                                            className="relative group"
                                            onClickCapture={(e) => {
                                              if (
                                                (e.target as HTMLElement)?.closest("button, a, input")
                                              ) {
                                                return;
                                              }
                                              e.preventDefault();
                                              e.stopPropagation();
                                              handleOpenInlineEditor(chat.id);
                                            }}
                                          >
                                            {renderChatCard(chat)}
                                          </div>
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                );
                              })
                            ) : (
                              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3.5">
                                {sec.chats.map((chat) => (
                                  <div
                                    key={chat.id}
                                    className="relative group"
                                    onClickCapture={(e) => {
                                      if (
                                        (e.target as HTMLElement)?.closest("button, a, input")
                                      ) {
                                        return;
                                      }
                                      e.preventDefault();
                                      e.stopPropagation();
                                      handleOpenInlineEditor(chat.id);
                                    }}
                                  >
                                    {renderChatCard(chat)}
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="overflow-x-auto">
                            {renderChatTableHeader?.()}
                            {sec.hasSubGroups ? (
                              sec.subGroups.map((sg) => {
                                const sgKey = `${sec.key}::${sg.key}`;
                                const sgCollapsed = Boolean(
                                  collapsedRightSections[sgKey],
                                );
                                return (
                                  <div key={sgKey}>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setCollapsedRightSections((prev) => ({
                                          ...prev,
                                          [sgKey]: !prev[sgKey],
                                        }))
                                      }
                                      className="w-full px-3 py-1.5 flex items-center gap-1.5 border-b text-left text-[11px] font-semibold cursor-pointer"
                                      style={{
                                        backgroundColor: "var(--bg-surface-subtle)",
                                        borderColor: "var(--border-subtle)",
                                        color: "var(--text-secondary)",
                                      }}
                                    >
                                      {sgCollapsed ? (
                                        <ChevronRight className="w-3 h-3 shrink-0 opacity-70" />
                                      ) : (
                                        <ChevronDown className="w-3 h-3 shrink-0 opacity-70" />
                                      )}
                                      <span className="truncate">{sg.label}</span>
                                      <span
                                        className="font-mono tabular-nums text-[10.5px]"
                                        style={{ color: "var(--text-muted)" }}
                                      >
                                        {sg.chats.length}
                                      </span>
                                    </button>
                                    {!sgCollapsed && (
                                      <div className="divide-y divide-[var(--border-subtle)]">
                                        {sg.chats.map((chat, idx) => (
                                          <div
                                            key={chat.id}
                                            className="group hover:bg-[var(--bg-surface-subtle)] transition-colors cursor-pointer"
                                            onClickCapture={(e) => {
                                              if (
                                                (e.target as HTMLElement)?.closest("button, a, input")
                                              ) {
                                                return;
                                              }
                                              e.preventDefault();
                                              e.stopPropagation();
                                              handleOpenInlineEditor(chat.id);
                                            }}
                                          >
                                            {renderChatTableRow(chat, idx)}
                                          </div>
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                );
                              })
                            ) : (
                              <div className="divide-y divide-[var(--border-subtle)]">
                                {sec.chats.map((chat, idx) => (
                                  <div
                                    key={chat.id}
                                    className="group hover:bg-[var(--bg-surface-subtle)] transition-colors cursor-pointer"
                                    onClickCapture={(e) => {
                                      if (
                                        (e.target as HTMLElement)?.closest("button, a, input")
                                      ) {
                                        return;
                                      }
                                      e.preventDefault();
                                      e.stopPropagation();
                                      handleOpenInlineEditor(chat.id);
                                    }}
                                  >
                                    {renderChatTableRow(chat, idx)}
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        ))}
                    </section>
                  );
                })
              )}
            </div>
          </>
        );
        })()}
      </div>

      {rowContextMenu && (() => {
        const hasActiveFilter = Boolean(previewBucketKey || drillFolderId);
        const expandAllParents = () => {
          const next: Record<string, boolean> = {};
          folderChildrenMap.forEach((kids, pid) => {
            if (kids.length > 0) next[pid] = true;
          });
          setExpandedFolderIds(next);
        };
        const collapseAllParents = () => setExpandedFolderIds({});
        const anyExpanded = Object.values(expandedFolderIds).some(Boolean);
        let menuTitle = "Root Scope";
        let menuItems: SplitSidebarContextMenuItem[] = [];

        if (rowContextMenu.kind === "root") {
          menuTitle = "Root Scope";
          menuItems = [
            {
              kind: "action",
              key: "root-new-chat",
              label: "New Chat Here",
              icon: <Plus className="w-3.5 h-3.5" />,
              onSelect: () => onCreateChat(currentDrillFolderId ?? null),
            },
            ...(onCreateFolder
              ? [
                  {
                    kind: "action" as const,
                    key: "root-new-folder",
                    label: "New Subfolder",
                    icon: <FolderPlus className="w-3.5 h-3.5" />,
                    onSelect: () => onCreateFolder(currentDrillFolderId ?? null),
                  },
                ]
              : []),
            { kind: "divider", key: "root-div-1" },
            {
              kind: "action",
              key: "root-expand-toggle",
              label: anyExpanded ? "Collapse All Groups" : "Expand All Groups",
              icon: anyExpanded ? (
                <FoldVertical className="w-3.5 h-3.5" />
              ) : (
                <UnfoldVertical className="w-3.5 h-3.5" />
              ),
              onSelect: anyExpanded ? collapseAllParents : expandAllParents,
            },
            ...(hasActiveFilter
              ? [
                  {
                    kind: "action" as const,
                    key: "root-clear-filter",
                    label: "Clear Active Filter",
                    icon: <RotateCcw className="w-3.5 h-3.5" />,
                    onSelect: () => {
                      if (previewBucketKey) setPreviewBucketKey(null);
                      else setDrillFolderId(null);
                      setInlineEditorChatId(null);
                      setMobilePane("overview");
                    },
                  },
                ]
              : []),
          ];
        } else if (rowContextMenu.kind === "folder") {
          const { folder, hasChildren, isExpanded } = rowContextMenu;
          menuTitle = folder.name;
          menuItems = [
            {
              kind: "action" as const,
              key: "folder-drill",
              label: "Open / Drill Into",
              icon: <FolderOpen className="w-3.5 h-3.5" />,
              onSelect: () => handleDrillIntoFolder(folder.id),
            },
            ...(onOpenFolderInTab
              ? [
                  {
                    kind: "action" as const,
                    key: "folder-open-tab",
                    label: "Open in New Tab",
                    icon: <SquareArrowOutUpRight className="w-3.5 h-3.5" />,
                    onSelect: () => onOpenFolderInTab(folder.id),
                  },
                ]
              : []),
            { kind: "divider", key: "folder-div-1" },
            {
              kind: "action",
              key: "folder-new-chat",
              label: "New Chat Inside",
              icon: <Plus className="w-3.5 h-3.5" />,
              onSelect: () => onCreateChat(folder.id),
            },
            ...(onCreateFolder
              ? [
                  {
                    kind: "action" as const,
                    key: "folder-new-child",
                    label: "New Subfolder",
                    icon: <FolderPlus className="w-3.5 h-3.5" />,
                    onSelect: () => onCreateFolder(folder.id),
                  },
                ]
              : []),
            ...(hasChildren
              ? [
                  {
                    kind: "action" as const,
                    key: "folder-toggle-expand",
                    label: isExpanded ? "Collapse Children" : "Expand Children",
                    icon: isExpanded ? (
                      <FoldVertical className="w-3.5 h-3.5" />
                    ) : (
                      <UnfoldVertical className="w-3.5 h-3.5" />
                    ),
                    onSelect: () =>
                      setExpandedFolderIds((prev) => ({
                        ...prev,
                        [folder.id]: !prev[folder.id],
                      })),
                  },
                ]
              : []),
            ...(onEditFolder
              ? [
                  { kind: "divider" as const, key: "folder-div-2" },
                  {
                    kind: "action" as const,
                    key: "folder-edit",
                    label: "Rename & Appearance…",
                    icon: <Pencil className="w-3.5 h-3.5" />,
                    onSelect: () => onEditFolder(folder),
                  },
                  {
                    kind: "action" as const,
                    key: "folder-move",
                    label: "Move / Nest Under…",
                    icon: <FolderInput className="w-3.5 h-3.5" />,
                    onSelect: () => onEditFolder(folder),
                  },
                ]
              : []),
            ...(onDeleteFolder
              ? [
                  { kind: "divider" as const, key: "folder-div-3" },
                  {
                    kind: "action" as const,
                    key: "folder-delete",
                    label: "Delete Folder…",
                    icon: <Trash2 className="w-3.5 h-3.5" />,
                    danger: true,
                    onSelect: () => onDeleteFolder(folder),
                  },
                ]
              : []),
          ];
        } else {
          const { bucket } = rowContextMenu;
          menuTitle = bucket.label;
          const isActiveBucket = previewBucketKey === bucket.key;
          menuItems = [
            {
              kind: "action",
              key: "bucket-preview",
              label: "Preview on Right Canvas",
              icon: <Layers className="w-3.5 h-3.5" />,
              onSelect: () => {
                setFocusedRowKey(bucket.key);
                setPreviewBucketKey(bucket.key);
                setInlineEditorChatId(null);
                setMobilePane("overview");
              },
            },
            {
              kind: "action",
              key: "bucket-new-chat",
              label: "New Chat Here",
              icon: <Plus className="w-3.5 h-3.5" />,
              onSelect: () => onCreateChat(currentFolder?.id ?? null),
            },
            { kind: "divider", key: "bucket-div-1" },
            {
              kind: "action",
              key: "bucket-toggle-collapse",
              label: collapsedRightSections[bucket.key]
                ? "Expand Section"
                : "Collapse Section",
              icon: collapsedRightSections[bucket.key] ? (
                <UnfoldVertical className="w-3.5 h-3.5" />
              ) : (
                <FoldVertical className="w-3.5 h-3.5" />
              ),
              onSelect: () =>
                setCollapsedRightSections((prev) => ({
                  ...prev,
                  [bucket.key]: !prev[bucket.key],
                })),
            },
            ...(isActiveBucket || hasActiveFilter
              ? [
                  {
                    kind: "action" as const,
                    key: "bucket-clear",
                    label: "Clear Active Filter",
                    icon: <RotateCcw className="w-3.5 h-3.5" />,
                    onSelect: () => {
                      setPreviewBucketKey(null);
                      setInlineEditorChatId(null);
                      setMobilePane("overview");
                    },
                  },
                ]
              : []),
          ];
        }

        return (
          <SplitSidebarContextMenu
            open={Boolean(rowContextMenu)}
            x={rowContextMenu.x}
            y={rowContextMenu.y}
            title={menuTitle}
            items={menuItems}
            onClose={() => setRowContextMenu(null)}
          />
        );
      })()}
    </div>
  );
};
