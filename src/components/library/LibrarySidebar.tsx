import {
  ArrowLeft,
  BookMarked,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Circle,
  CloudDownload,
  CloudUpload,
  CornerLeftUp,
  Download,
  GripVertical,
  HardDrive,
  Highlighter,
  Landmark,
  Library,
  Loader2,
  PanelLeftClose,
  Pencil,
  Plus,
  Search,
  Star,
  Trash2,
  Upload,
  WifiOff,
  X,
} from "lucide-react";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { BookSyncProgressBanner } from "./BookSyncProgressBanner";
import { DynamicIcon } from "../IconLibrary";
import { IconPickerPopover } from "../IconPicker";
import type { LibraryPointerDropTarget } from "../../hooks/useLibraryBookDrag";
import { useOnlineStatus } from "../../hooks/useOnlineStatus";
import {
  DEFAULT_SIDEBAR_WIDTH,
  MAX_SIDEBAR_WIDTH,
  MIN_SIDEBAR_WIDTH,
} from "../../hooks/usePreferences";
import {
  compareLibraryFolders,
  FOLDER_COLORS,
  formatFileSize,
  getBookFolderIds,
  getFolderColorHex,
  sortLibraryCategories,
  wouldCreateLibraryFolderCycle,
} from "../../lib/formatters";
import type {
  BookRecord,
  CategoryRecord,
  FolderColor,
  FolderRecord,
  SidebarSectionKey,
  SmartView,
} from "../../types/library";

export interface ActiveLibraryFilter {
  kind: "smart" | "folder" | "category";
  id: string;
}

export interface LibraryWorkspaceTreeProps {
  books: BookRecord[];
  folders: FolderRecord[];
  categories: CategoryRecord[];
  totalHighlightsCount: number;
  activeFilter: ActiveLibraryFilter;
  collapsedSections: Record<SidebarSectionKey, boolean>;
  isExportingBackup: boolean;
  isParsingBackup: boolean;
  onToggleSection: (section: SidebarSectionKey) => void;
  onSelectFilter: (filter: ActiveLibraryFilter) => void;
  onCreateFolder: (
    name: string,
    parentId?: string | null,
    color?: FolderColor,
    icon?: string,
  ) => void;
  onUpdateFolder: (
    id: string,
    patch: { name?: string; color?: FolderColor; icon?: string },
  ) => void;
  onDeleteFolder: (id: string) => void;
  onReorderFolder: (
    draggedId: string,
    targetId: string | null,
    position: "before" | "after" | "inside" | "root-start" | "root-end",
  ) => void;
  onCreateCategory: (name: string, icon?: string) => void;
  onUpdateCategory: (
    id: string,
    patch: { name?: string; icon?: string },
  ) => void;
  onDeleteCategory: (id: string) => void;
  onReorderCategory: (
    draggedId: string,
    targetId: string,
    position: "before" | "after",
  ) => void;
  onDropBooksToFolder: (bookIds: string[], folderId: string) => void;
  onDropBooksToCategory: (bookIds: string[], categoryId: string) => void;
  onDropBooksToFavorites: (bookIds: string[]) => void;
  onExportBackup: () => void;
  onSelectImportBackupFile: (file: File) => void;
  onOpenStorageManager: () => void;
  scrollContainerRef?: React.RefObject<HTMLDivElement | null>;
  activePointerDropTarget?: LibraryPointerDropTarget | null;
  onRequestCloseWorkspace?: () => void;
  isBookSyncConfigured?: boolean;
  bookSyncBusy?: "push" | "pull" | "download" | null;
  onPushBooks?: () => void;
  onPullBooks?: () => void;
}

interface LibrarySidebarProps extends LibraryWorkspaceTreeProps {
  sidebarWidth: number;
  onSidebarWidthChange: (width: number) => void;
  isCollapsedDesktop?: boolean;
  onCollapseDesktop?: () => void;
}

interface LibraryWorkspaceTabProps extends LibraryWorkspaceTreeProps {
  onCloseWorkspace: () => void;
}

const FOLDER_DRAG_MIME = "application/x-kanso-lib-folder-id";
const CATEGORY_DRAG_MIME = "application/x-kanso-lib-category-id";

function extractDraggedBookIds(dt: DataTransfer): string[] {
  const multiRaw = dt.getData("application/x-folio-book-ids");
  if (multiRaw) {
    try {
      const parsed = JSON.parse(multiRaw);
      if (Array.isArray(parsed)) {
        const ids = parsed.filter((id): id is string => typeof id === "string");
        if (ids.length > 0) return ids;
      }
    } catch {
      // fall through
    }
  }
  const single = dt.getData("application/x-folio-book-id");
  return single ? [single] : [];
}

function hasDraggedBookPayload(dt: DataTransfer): boolean {
  return (
    dt.types.includes("application/x-folio-book-ids") ||
    dt.types.includes("application/x-folio-book-id")
  );
}

const LibraryWorkspaceTreeBody: React.FC<
  LibraryWorkspaceTreeProps & { variant: "sidebar" | "tab" }
> = ({
  variant,
  books,
  folders,
  categories,
  totalHighlightsCount,
  activeFilter,
  collapsedSections,
  isExportingBackup,
  isParsingBackup,
  onToggleSection,
  onSelectFilter,
  onCreateFolder,
  onUpdateFolder,
  onDeleteFolder,
  onReorderFolder,
  onCreateCategory,
  onUpdateCategory,
  onDeleteCategory,
  onReorderCategory,
  onDropBooksToFolder,
  onDropBooksToCategory,
  onDropBooksToFavorites,
  onExportBackup,
  onSelectImportBackupFile,
  onOpenStorageManager,
  scrollContainerRef,
  activePointerDropTarget,
  onRequestCloseWorkspace,
  isBookSyncConfigured = false,
  bookSyncBusy = null,
  onPushBooks,
  onPullBooks,
}) => {
  const isTab = variant === "tab";
  const isDesktop = !isTab;
  const isOnline = useOnlineStatus();

  // Sidebar / workspace search
  const [sidebarSearch, setSidebarSearch] = useState("");
  const normalizedSearch = sidebarSearch.trim().toLowerCase();
  const canReorder = !normalizedSearch;

  // Root or nested folder creation state
  const [addingFolderParentId, setAddingFolderParentId] = useState<
    string | null | undefined
  >(undefined);
  const [newFolderName, setNewFolderName] = useState("");
  const [newFolderColor, setNewFolderColor] = useState<FolderColor>("neutral");
  const [newFolderIcon, setNewFolderIcon] = useState("Landmark");
  const [newFolderIconOpen, setNewFolderIconOpen] = useState(false);

  // Inline collection editing state (name + color + icon)
  const [editingFolderId, setEditingFolderId] = useState<string | null>(null);
  const [editingFolderName, setEditingFolderName] = useState("");
  const [editingFolderColor, setEditingFolderColor] =
    useState<FolderColor>("neutral");
  const [editingFolderIcon, setEditingFolderIcon] = useState("Landmark");
  const [editingFolderIconOpen, setEditingFolderIconOpen] = useState(false);

  // Collapsed folder tree nodes
  const [collapsedFolderIds, setCollapsedFolderIds] = useState<Set<string>>(
    new Set(),
  );

  // Category creation & inline edit state
  const [addingCategory, setAddingCategory] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [newCategoryIcon, setNewCategoryIcon] = useState("Bookmark");
  const [newCategoryIconOpen, setNewCategoryIconOpen] = useState(false);
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(
    null,
  );
  const [editingCategoryName, setEditingCategoryName] = useState("");
  const [editingCategoryIcon, setEditingCategoryIcon] = useState("Bookmark");
  const [editingCategoryIconOpen, setEditingCategoryIconOpen] = useState(false);

  // Book drag-over highlight target
  const [dragOverKey, setDragOverKey] = useState<string | null>(null);

  // Folder & Category reorder state (desktop HTML5 DnD + mobile grip pointer DnD)
  const dragFolderIdRef = useRef<string | null>(null);
  const dragCategoryIdRef = useRef<string | null>(null);

  const [draggingFolderId, setDraggingFolderId] = useState<string | null>(null);
  const [draggingFolderHasParent, setDraggingFolderHasParent] = useState(false);
  const [folderDropTarget, setFolderDropTarget] = useState<{
    id: string;
    mode: "before" | "after" | "inside";
  } | null>(null);
  const [rootDropHighlight, setRootDropHighlight] = useState(false);

  const [draggingCategoryId, setDraggingCategoryId] = useState<string | null>(
    null,
  );
  const [categoryDropTarget, setCategoryDropTarget] = useState<{
    id: string;
    position: "before" | "after";
  } | null>(null);

  // Row refs & rAF throttles for mobile grip pointer drag resolution
  const folderRowRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const folderRootDropRef = useRef<HTMLDivElement | null>(null);
  const categoryRowRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const folderGripRafRef = useRef<number | null>(null);
  const categoryGripRafRef = useRef<number | null>(null);
  const folderPointerPosRef = useRef<{ x: number; y: number } | null>(null);
  const categoryPointerYRef = useRef<number | null>(null);
  const folderDropTargetRef = useRef<{
    id: string;
    mode: "before" | "after" | "inside";
  } | null>(null);
  const rootDropHighlightRef = useRef(false);
  const categoryDropTargetRef = useRef<{
    id: string;
    position: "before" | "after";
  } | null>(null);

  // Right-click context menu for sidebar folders & categories
  const [sidebarContextMenu, setSidebarContextMenu] = useState<
    | {
        kind: "folder";
        folder: FolderRecord;
        depth: number;
        x: number;
        y: number;
      }
    | {
        kind: "category";
        category: CategoryRecord;
        x: number;
        y: number;
      }
    | null
  >(null);

  const backupInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setNewFolderIconOpen(false);
    setEditingFolderIconOpen(false);
    setNewCategoryIconOpen(false);
    setEditingCategoryIconOpen(false);
  }, [variant]);

  useEffect(() => {
    return () => {
      if (folderGripRafRef.current !== null) {
        cancelAnimationFrame(folderGripRafRef.current);
        folderGripRafRef.current = null;
      }
      if (categoryGripRafRef.current !== null) {
        cancelAnimationFrame(categoryGripRafRef.current);
        categoryGripRafRef.current = null;
      }
    };
  }, []);

  const {
    totalBytes,
    categoryBookCountMap,
    folderBookCountMap,
  } = useMemo(() => {
    let bytes = 0;
    let reading = 0;
    let unread = 0;
    let finished = 0;
    let favorites = 0;
    const catCounts = new Map<string, number>();
    const folderCounts = new Map<string, number>();
    const folderById = new Map<string, FolderRecord>();
    for (const folder of folders) {
      folderById.set(folder.id, folder);
    }
    const maxDepth = folders.length;

    for (const book of books) {
      bytes += book.fileSize || 0;
      if (book.status === "reading") reading += 1;
      else if (book.status === "unread") unread += 1;
      else if (book.status === "finished") finished += 1;
      if (book.isFavorite) favorites += 1;

      if (book.categoryId) {
        catCounts.set(book.categoryId, (catCounts.get(book.categoryId) ?? 0) + 1);
      }

      const bookFolderIds = getBookFolderIds(book);
      if (bookFolderIds.length > 0 && folderById.size > 0) {
        const seenFolders = new Set<string>();
        for (const fid of bookFolderIds) {
          let cur: string | null | undefined = fid;
          let steps = 0;
          while (
            cur &&
            folderById.has(cur) &&
            !seenFolders.has(cur) &&
            steps <= maxDepth
          ) {
            seenFolders.add(cur);
            folderCounts.set(cur, (folderCounts.get(cur) ?? 0) + 1);
            cur = folderById.get(cur)?.parentId ?? null;
            steps += 1;
          }
        }
      }
    }

    return {
      totalBytes: bytes,
      smartCounts: {
        all: books.length,
        reading,
        unread,
        finished,
        favorites,
        highlights: totalHighlightsCount,
      } satisfies Record<SmartView, number>,
      categoryBookCountMap: catCounts,
      folderBookCountMap: folderCounts,
    };
  }, [books, folders, totalHighlightsCount]);

  const smartItems: Array<{
    id: SmartView;
    label: string;
    icon: React.ReactNode;
    acceptsDrop?: boolean;
  }> = [
    {
      id: "all",
      label: "All Books",
      icon: <Library className="w-3.5 h-3.5 shrink-0" />,
    },
    {
      id: "reading",
      label: "Reading",
      icon: <BookOpen className="w-3.5 h-3.5 shrink-0" />,
    },
    {
      id: "unread",
      label: "Unread",
      icon: <Circle className="w-3 h-3 shrink-0" />,
    },
    {
      id: "finished",
      label: "Finished",
      icon: <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />,
    },
    {
      id: "favorites",
      label: "Favorites",
      icon: <Star className="w-3.5 h-3.5 shrink-0" />,
      acceptsDrop: true,
    },
    {
      id: "highlights",
      label: "Highlights",
      icon: <Highlighter className="w-3.5 h-3.5 shrink-0" />,
    },
  ];

  const filteredSmartItems = useMemo(() => {
    if (!normalizedSearch) return smartItems;
    return smartItems.filter((item) =>
      item.label.toLowerCase().includes(normalizedSearch),
    );
  }, [normalizedSearch]);

  // Build children map for nested folder rendering using custom sortOrder first
  const folderChildrenMap = useMemo(() => {
    const byId = new Set(folders.map((f) => f.id));
    const map = new Map<string | null, FolderRecord[]>();
    for (const folder of folders) {
      const parentKey =
        folder.parentId && byId.has(folder.parentId) ? folder.parentId : null;
      const list = map.get(parentKey) ?? [];
      list.push(folder);
      map.set(parentKey, list);
    }
    for (const list of map.values()) {
      list.sort(compareLibraryFolders);
    }
    return map;
  }, [folders]);

  const visibleFolderIds = useMemo(() => {
    if (!normalizedSearch) return null;
    const visible = new Set<string>();
    const visit = (folder: FolderRecord): boolean => {
      const selfMatches = folder.name.toLowerCase().includes(normalizedSearch);
      const children = folderChildrenMap.get(folder.id) ?? [];
      let childMatches = false;
      for (const child of children) {
        if (visit(child)) childMatches = true;
      }
      if (selfMatches || childMatches) {
        visible.add(folder.id);
        return true;
      }
      return false;
    };
    for (const root of folderChildrenMap.get(null) ?? []) {
      visit(root);
    }
    return visible;
  }, [normalizedSearch, folderChildrenMap]);

  const orderedCategories = useMemo(
    () => sortLibraryCategories(categories),
    [categories],
  );

  const filteredCategories = useMemo(() => {
    if (!normalizedSearch) return orderedCategories;
    return orderedCategories.filter((c) =>
      c.name.toLowerCase().includes(normalizedSearch),
    );
  }, [orderedCategories, normalizedSearch]);

  const resetAllDragStates = () => {
    if (folderGripRafRef.current !== null) {
      cancelAnimationFrame(folderGripRafRef.current);
      folderGripRafRef.current = null;
    }
    if (categoryGripRafRef.current !== null) {
      cancelAnimationFrame(categoryGripRafRef.current);
      categoryGripRafRef.current = null;
    }
    folderPointerPosRef.current = null;
    categoryPointerYRef.current = null;
    folderDropTargetRef.current = null;
    rootDropHighlightRef.current = false;
    categoryDropTargetRef.current = null;
    dragFolderIdRef.current = null;
    dragCategoryIdRef.current = null;
    setDraggingFolderId(null);
    setDraggingFolderHasParent(false);
    setFolderDropTarget(null);
    setRootDropHighlight(false);
    setDraggingCategoryId(null);
    setCategoryDropTarget(null);
    setDragOverKey(null);
  };

  const selectAndClose = (filter: ActiveLibraryFilter) => {
    onSelectFilter(filter);
    onRequestCloseWorkspace?.();
  };

  const handleFolderSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newFolderName.trim();
    if (trimmed && addingFolderParentId !== undefined) {
      onCreateFolder(
        trimmed,
        addingFolderParentId,
        newFolderColor,
        newFolderIcon,
      );
      if (addingFolderParentId) {
        setCollapsedFolderIds((prev) => {
          const next = new Set(prev);
          next.delete(addingFolderParentId);
          return next;
        });
      }
      setNewFolderName("");
      setNewFolderColor("neutral");
      setNewFolderIcon("Landmark");
      setNewFolderIconOpen(false);
      setAddingFolderParentId(undefined);
    }
  };

  const handleFolderEditSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = editingFolderName.trim();
    if (editingFolderId && trimmed) {
      onUpdateFolder(editingFolderId, {
        name: trimmed,
        color: editingFolderColor,
        icon: editingFolderIcon,
      });
    }
    setEditingFolderId(null);
    setEditingFolderName("");
    setEditingFolderIconOpen(false);
  };

  const handleCategorySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newCategoryName.trim();
    if (trimmed) {
      onCreateCategory(trimmed, newCategoryIcon);
      setNewCategoryName("");
      setNewCategoryIcon("Bookmark");
      setNewCategoryIconOpen(false);
      setAddingCategory(false);
    }
  };

  const handleCategoryEditSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = editingCategoryName.trim();
    if (editingCategoryId && trimmed) {
      onUpdateCategory(editingCategoryId, {
        name: trimmed,
        icon: editingCategoryIcon,
      });
    }
    setEditingCategoryId(null);
    setEditingCategoryName("");
    setEditingCategoryIconOpen(false);
  };

  const toggleFolderExpanded = (folderId: string) => {
    setCollapsedFolderIds((prev) => {
      const next = new Set(prev);
      if (next.has(folderId)) next.delete(folderId);
      else next.add(folderId);
      return next;
    });
  };

  const computeFolderDropMode = (
    clientY: number,
    rect: DOMRect,
    draggedId: string,
    targetFolder: FolderRecord,
  ): "before" | "after" | "inside" | null => {
    if (!draggedId || draggedId === targetFolder.id) return null;
    const relY = clientY - rect.top;
    const rawMode: "before" | "after" | "inside" =
      relY < rect.height * 0.28
        ? "before"
        : relY > rect.height * 0.72
          ? "after"
          : "inside";
    const candidateParentId =
      rawMode === "inside" ? targetFolder.id : (targetFolder.parentId ?? null);
    if (wouldCreateLibraryFolderCycle(draggedId, candidateParentId, folders)) {
      return null;
    }
    return rawMode;
  };

  const resolveMobileFolderTargetAtY = (
    clientX: number,
    clientY: number,
    activeId: string,
  ):
    | { kind: "root" }
    | { kind: "folder"; id: string; mode: "before" | "after" | "inside" }
    | null => {
    const rootEl = folderRootDropRef.current;
    if (rootEl) {
      const r = rootEl.getBoundingClientRect();
      if (
        clientX >= r.left &&
        clientX <= r.right &&
        clientY >= r.top &&
        clientY <= r.bottom
      ) {
        return { kind: "root" };
      }
    }
    for (const folder of folders) {
      if (folder.id === activeId) continue;
      const el = folderRowRefs.current.get(folder.id);
      if (!el) continue;
      const rect = el.getBoundingClientRect();
      if (clientY >= rect.top && clientY <= rect.bottom) {
        const mode = computeFolderDropMode(clientY, rect, activeId, folder);
        if (mode) {
          return { kind: "folder", id: folder.id, mode };
        }
      }
    }
    return null;
  };

  const resolveMobileCategoryTargetAtY = (
    clientY: number,
    activeId: string,
  ): { id: string; position: "before" | "after" } | null => {
    for (const cat of filteredCategories) {
      if (cat.id === activeId) continue;
      const el = categoryRowRefs.current.get(cat.id);
      if (!el) continue;
      const rect = el.getBoundingClientRect();
      if (clientY >= rect.top && clientY <= rect.bottom) {
        return {
          id: cat.id,
          position: clientY < rect.top + rect.height / 2 ? "before" : "after",
        };
      }
    }
    return null;
  };

  const renderColorSwatches = (
    selected: FolderColor,
    onSelect: (c: FolderColor) => void,
  ) => (
    <div className="flex items-center gap-1.5 pt-1">
      {FOLDER_COLORS.map((col) => (
        <button
          key={col.id}
          type="button"
          title={col.label}
          aria-label={`Collection color ${col.label}`}
          onClick={() => onSelect(col.id)}
          className={`w-3.5 h-3.5 rounded-full border transition-transform cursor-pointer ${
            selected === col.id
              ? "ring-2 ring-[var(--accent)] ring-offset-1 ring-offset-[var(--bg-sidebar)] scale-105"
              : "border-black/15 opacity-80 hover:opacity-100"
          }`}
          style={{ backgroundColor: col.swatch }}
        />
      ))}
    </div>
  );

  const renderFolderForm = (parentId: string | null, depth: number) => {
    const newFolderHex = getFolderColorHex(newFolderColor) ?? undefined;
    return (
      <form
        onSubmit={handleFolderSubmit}
        className="my-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2 space-y-1.5"
        style={{ marginLeft: `${depth * 12}px` }}
      >
        <div className="flex items-center gap-1.5">
          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => setNewFolderIconOpen((v) => !v)}
              title="Choose collection icon"
              aria-label="Choose collection icon"
              className="w-7 h-7 rounded border border-[var(--border-strong)] bg-[var(--bg-input)] flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer"
              style={
                newFolderHex
                  ? { color: newFolderHex }
                  : { color: "var(--accent)" }
              }
            >
              <DynamicIcon name={newFolderIcon} className="w-3.5 h-3.5" />
            </button>
            <IconPickerPopover
              open={newFolderIconOpen}
              onClose={() => setNewFolderIconOpen(false)}
              value={newFolderIcon}
              onChange={setNewFolderIcon}
              accentColor={newFolderHex}
              title="Collection Icon"
              widthClass="w-[268px]"
            />
          </div>
          <input
            type="text"
            autoFocus
            value={newFolderName}
            onChange={(e) => setNewFolderName(e.target.value)}
            placeholder={parentId ? "Sub-collection name..." : "Collection name..."}
            className="flex-1 min-w-0 px-2 py-1 text-xs rounded border border-[var(--border-strong)] bg-[var(--bg-input)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                setAddingFolderParentId(undefined);
                setNewFolderName("");
                setNewFolderIconOpen(false);
              }
            }}
          />
          <button
            type="submit"
            className="px-2 py-1 text-[11px] font-medium rounded bg-[var(--accent)] text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)] cursor-pointer shrink-0"
          >
            Add
          </button>
        </div>
        {renderColorSwatches(newFolderColor, setNewFolderColor)}
      </form>
    );
  };

  const renderFolderTree = (
    parentId: string | null,
    depth: number,
  ): React.ReactNode => {
    const items = folderChildrenMap.get(parentId) ?? [];
    return items.map((folder) => {
      if (visibleFolderIds && !visibleFolderIds.has(folder.id)) {
        return null;
      }

      const children = (folderChildrenMap.get(folder.id) ?? []).filter(
        (c) => !visibleFolderIds || visibleFolderIds.has(c.id),
      );
      const hasChildren = (folderChildrenMap.get(folder.id) ?? []).length > 0;
      const isExpanded = normalizedSearch
        ? children.length > 0
        : !collapsedFolderIds.has(folder.id);
      const active =
        activeFilter.kind === "folder" && activeFilter.id === folder.id;
      const count = folderBookCountMap.get(folder.id) ?? 0;
      const isEditing = editingFolderId === folder.id;
      const dropKey = `folder:${folder.id}`;
      const isBookDragOver =
        dragOverKey === dropKey ||
        (activePointerDropTarget?.kind === "sidebar-folder" &&
          activePointerDropTarget.id === folder.id);
      const isFolderBeingDragged = draggingFolderId === folder.id;
      const reorderTarget =
        folderDropTarget?.id === folder.id ? folderDropTarget.mode : null;
      const accentHex = getFolderColorHex(folder.color);
      const selectedColor = accentHex || "var(--accent)";
      const resolvedFolderIcon =
        folder.icon && folder.icon !== "Folder" ? folder.icon : "Landmark";
      const editingHex = getFolderColorHex(editingFolderColor) ?? undefined;

      return (
        <div key={folder.id}>
          {isEditing ? (
            <form
              onSubmit={handleFolderEditSubmit}
              className="my-1 rounded-md border border-[var(--accent)] bg-[var(--bg-surface)] p-2 space-y-1.5"
              style={{ marginLeft: `${depth * 12}px` }}
            >
              <div className="flex items-center gap-1">
                <div className="relative shrink-0">
                  <button
                    type="button"
                    onClick={() => setEditingFolderIconOpen((v) => !v)}
                    title="Choose collection icon"
                    aria-label="Choose collection icon"
                    className="w-7 h-7 rounded border border-[var(--border-strong)] bg-[var(--bg-input)] flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                    style={
                      editingHex
                        ? { color: editingHex }
                        : { color: "var(--accent)" }
                    }
                  >
                    <DynamicIcon name={editingFolderIcon} className="w-3.5 h-3.5" />
                  </button>
                  <IconPickerPopover
                    open={editingFolderIconOpen}
                    onClose={() => setEditingFolderIconOpen(false)}
                    value={editingFolderIcon}
                    onChange={setEditingFolderIcon}
                    accentColor={editingHex}
                    title="Collection Icon"
                    widthClass="w-[268px]"
                  />
                </div>
                <input
                  type="text"
                  autoFocus
                  value={editingFolderName}
                  onChange={(e) => setEditingFolderName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") {
                      setEditingFolderId(null);
                      setEditingFolderIconOpen(false);
                    }
                  }}
                  className="flex-1 min-w-0 px-2 py-1 text-xs rounded border border-[var(--border-strong)] bg-[var(--bg-input)] text-[var(--text-primary)]"
                />
                <button
                  type="submit"
                  className="px-2 py-1 text-[11px] font-medium rounded bg-[var(--accent)] text-[var(--accent-contrast)] cursor-pointer"
                >
                  Save
                </button>
              </div>
              {renderColorSwatches(editingFolderColor, setEditingFolderColor)}
            </form>
          ) : (
            <div
              ref={(el) => {
                if (el) folderRowRefs.current.set(folder.id, el);
                else folderRowRefs.current.delete(folder.id);
              }}
              draggable={isDesktop && canReorder}
              onDragStart={(e) => {
                if (!isDesktop || !canReorder) {
                  e.preventDefault();
                  return;
                }
                e.dataTransfer.setData(FOLDER_DRAG_MIME, folder.id);
                e.dataTransfer.effectAllowed = "move";
                dragFolderIdRef.current = folder.id;
                setDraggingFolderId(folder.id);
                setDraggingFolderHasParent(Boolean(folder.parentId));
              }}
              onDragEnd={() => {
                resetAllDragStates();
              }}
              data-library-drop-kind="sidebar-folder"
              data-library-drop-id={folder.id}
              data-library-drop-label={folder.name}
              onDragOver={(e) => {
                if (hasDraggedBookPayload(e.dataTransfer)) {
                  e.preventDefault();
                  if (dragOverKey !== dropKey) setDragOverKey(dropKey);
                  return;
                }
                if (
                  isDesktop &&
                  canReorder &&
                  e.dataTransfer.types.includes(FOLDER_DRAG_MIME)
                ) {
                  const draggedId = dragFolderIdRef.current;
                  if (!draggedId || draggedId === folder.id) return;
                  const mode = computeFolderDropMode(
                    e.clientY,
                    e.currentTarget.getBoundingClientRect(),
                    draggedId,
                    folder,
                  );
                  if (mode) {
                    e.preventDefault();
                    e.dataTransfer.dropEffect = "move";
                    if (
                      folderDropTarget?.id !== folder.id ||
                      folderDropTarget?.mode !== mode
                    ) {
                      setFolderDropTarget({ id: folder.id, mode });
                    }
                  }
                }
              }}
              onDragLeave={() => {
                if (dragOverKey === dropKey) setDragOverKey(null);
                if (folderDropTarget?.id === folder.id) {
                  setFolderDropTarget(null);
                }
              }}
              onDrop={(e) => {
                const ids = extractDraggedBookIds(e.dataTransfer);
                if (ids.length > 0) {
                  e.preventDefault();
                  onDropBooksToFolder(ids, folder.id);
                  setDragOverKey(null);
                  return;
                }
                const draggedId =
                  e.dataTransfer.getData(FOLDER_DRAG_MIME) ||
                  dragFolderIdRef.current;
                if (isDesktop && canReorder && draggedId && draggedId !== folder.id) {
                  const mode = computeFolderDropMode(
                    e.clientY,
                    e.currentTarget.getBoundingClientRect(),
                    draggedId,
                    folder,
                  );
                  if (mode) {
                    e.preventDefault();
                    onReorderFolder(draggedId, folder.id, mode);
                    if (mode === "inside") {
                      setCollapsedFolderIds((prev) => {
                        const next = new Set(prev);
                        next.delete(folder.id);
                        return next;
                      });
                    }
                  }
                }
                resetAllDragStates();
              }}
              onContextMenu={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setSidebarContextMenu({
                  kind: "folder",
                  folder,
                  depth,
                  x: e.clientX,
                  y: e.clientY,
                });
              }}
              style={{
                contentVisibility: "auto",
                containIntrinsicSize: isTab ? "auto 36px" : "auto 28px",
                paddingLeft: `${(isTab ? 6 : 8) + Math.min(depth, 3) * 12}px`,
                color:
                  active || isBookDragOver
                    ? selectedColor
                    : undefined,
                boxShadow:
                  reorderTarget === "before"
                    ? "inset 0 2px 0 var(--accent)"
                    : reorderTarget === "after"
                      ? "inset 0 -2px 0 var(--accent)"
                      : undefined,
              }}
              className={`group flex items-center justify-between gap-1 pr-2 rounded-lg ${
                isTab
                  ? "py-1.5 min-h-[36px] text-[13px]"
                  : "min-h-[28px] py-0.5 text-[12.5px]"
              } ${draggingFolderId ? "" : "transition-colors"} ${
                isFolderBeingDragged
                  ? "opacity-55 bg-[var(--accent-soft)]"
                  : isBookDragOver || reorderTarget === "inside"
                    ? "ring-1 ring-[var(--accent)] bg-[var(--accent-soft)]"
                    : active
                      ? "font-normal hover:bg-[var(--bg-surface-hover)]"
                      : "text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
              }`}
            >
              <div className="flex items-center gap-1 min-w-0 flex-1">
                {isTab && canReorder && (
                  <div
                    role="button"
                    tabIndex={0}
                    aria-label={`Reorder collection ${folder.name}`}
                    onClick={(e) => e.stopPropagation()}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      e.currentTarget.setPointerCapture(e.pointerId);
                      dragFolderIdRef.current = folder.id;
                      folderDropTargetRef.current = null;
                      rootDropHighlightRef.current = false;
                      setDraggingFolderId(folder.id);
                      setDraggingFolderHasParent(Boolean(folder.parentId));
                      setFolderDropTarget(null);
                      setRootDropHighlight(false);
                    }}
                    onPointerMove={(e) => {
                      if (dragFolderIdRef.current !== folder.id) return;
                      folderPointerPosRef.current = { x: e.clientX, y: e.clientY };
                      if (folderGripRafRef.current !== null) return;
                      folderGripRafRef.current = requestAnimationFrame(() => {
                        folderGripRafRef.current = null;
                        const pos = folderPointerPosRef.current;
                        if (!pos || dragFolderIdRef.current !== folder.id) return;
                        const hit = resolveMobileFolderTargetAtY(
                          pos.x,
                          pos.y,
                          folder.id,
                        );
                        const nextRoot = hit?.kind === "root";
                        const nextFolderTarget =
                          hit?.kind === "folder"
                            ? { id: hit.id, mode: hit.mode }
                            : null;
                        if (nextRoot !== rootDropHighlightRef.current) {
                          rootDropHighlightRef.current = nextRoot;
                          setRootDropHighlight(nextRoot);
                        }
                        const prev = folderDropTargetRef.current;
                        if (
                          prev?.id !== nextFolderTarget?.id ||
                          prev?.mode !== nextFolderTarget?.mode
                        ) {
                          folderDropTargetRef.current = nextFolderTarget;
                          setFolderDropTarget(nextFolderTarget);
                        }
                      });
                    }}
                    onPointerUp={(e) => {
                      e.stopPropagation();
                      if (folderGripRafRef.current !== null) {
                        cancelAnimationFrame(folderGripRafRef.current);
                        folderGripRafRef.current = null;
                      }
                      if (dragFolderIdRef.current === folder.id) {
                        const hit = resolveMobileFolderTargetAtY(
                          e.clientX,
                          e.clientY,
                          folder.id,
                        );
                        if (hit?.kind === "root") {
                          onReorderFolder(folder.id, null, "root-end");
                        } else if (hit?.kind === "folder") {
                          onReorderFolder(folder.id, hit.id, hit.mode);
                          if (hit.mode === "inside") {
                            setCollapsedFolderIds((prev) => {
                              const next = new Set(prev);
                              next.delete(hit.id);
                              return next;
                            });
                          }
                        } else if (rootDropHighlightRef.current) {
                          onReorderFolder(folder.id, null, "root-end");
                        } else if (folderDropTargetRef.current) {
                          onReorderFolder(
                            folder.id,
                            folderDropTargetRef.current.id,
                            folderDropTargetRef.current.mode,
                          );
                        }
                      }
                      resetAllDragStates();
                    }}
                    onPointerCancel={resetAllDragStates}
                    className="touch-none select-none min-w-[28px] min-h-[36px] flex items-center justify-center rounded text-[var(--text-muted)] active:text-[var(--accent)] cursor-grab active:cursor-grabbing shrink-0"
                  >
                    <GripVertical className="w-4 h-4" />
                  </div>
                )}

                {hasChildren ? (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleFolderExpanded(folder.id);
                    }}
                    aria-label={
                      isExpanded
                        ? `Collapse ${folder.name}`
                        : `Expand ${folder.name}`
                    }
                    className="p-0.5 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
                  >
                    {isExpanded ? (
                      <ChevronDown className="w-3 h-3" />
                    ) : (
                      <ChevronRight className="w-3 h-3" />
                    )}
                  </button>
                ) : (
                  <span className="w-3.5 shrink-0" />
                )}

                <button
                  type="button"
                  onClick={() =>
                    selectAndClose({ kind: "folder", id: folder.id })
                  }
                  className="flex-1 min-w-0 flex items-center gap-2 text-left cursor-pointer py-0.5"
                  title={folder.name}
                >
                  <DynamicIcon
                    name={resolvedFolderIcon}
                    className="w-3.5 h-3.5 shrink-0"
                    style={
                      accentHex
                        ? { color: accentHex }
                        : {
                            color:
                              active || isBookDragOver
                                ? "var(--accent)"
                                : "var(--text-secondary)",
                          }
                    }
                  />
                  <span
                    className="truncate font-normal"
                    style={
                      active || isBookDragOver
                        ? { color: selectedColor }
                        : undefined
                    }
                  >
                    {folder.name}
                  </span>
                </button>
              </div>

              <div className="flex items-center gap-0.5 shrink-0">
                {!isDesktop && (
                  <>
                    {depth < 3 && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setAddingFolderParentId(folder.id);
                          setNewFolderName("");
                          setNewFolderColor(folder.color ?? "neutral");
                          setNewFolderIcon("Landmark");
                        }}
                        title={`Add sub-collection inside ${folder.name}`}
                        aria-label={`Add sub-collection inside ${folder.name}`}
                        className="p-1.5 rounded text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer opacity-75 hover:opacity-100"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setEditingFolderId(folder.id);
                        setEditingFolderName(folder.name);
                        setEditingFolderColor(folder.color ?? "neutral");
                        setEditingFolderIcon(
                          folder.icon && folder.icon !== "Folder"
                            ? folder.icon
                            : "Landmark",
                        );
                        setEditingFolderIconOpen(false);
                      }}
                      title="Edit collection name, color & icon"
                      aria-label={`Edit ${folder.name}`}
                      className="p-1.5 rounded text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer opacity-75 hover:opacity-100"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteFolder(folder.id);
                      }}
                      title="Delete collection"
                      aria-label={`Delete ${folder.name}`}
                      className="p-1.5 rounded text-[var(--text-secondary)] hover:text-[var(--danger)] cursor-pointer opacity-75 hover:opacity-100"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </>
                )}
                <span
                  className="font-mono-tabular text-[11px] w-4 text-right"
                  style={{
                    color:
                      active || isBookDragOver
                        ? selectedColor
                        : "var(--text-muted)",
                  }}
                >
                  {count}
                </span>
              </div>
            </div>
          )}

          {/* Inline Sub-Folder Creation Form */}
          {addingFolderParentId === folder.id &&
            renderFolderForm(folder.id, depth + 1)}

          {/* Nested Children */}
          {hasChildren && isExpanded && (
            <div className="mt-0.5 space-y-0.5">
              {renderFolderTree(folder.id, depth + 1)}
            </div>
          )}
        </div>
      );
    });
  };

  const hasVisibleFolders = useMemo(() => {
    const roots = folderChildrenMap.get(null) ?? [];
    if (!visibleFolderIds) return roots.length > 0;
    return roots.some((f) => visibleFolderIds.has(f.id));
  }, [folderChildrenMap, visibleFolderIds]);

  const showSmartSection =
    !normalizedSearch || filteredSmartItems.length > 0;
  const showFoldersSection =
    !normalizedSearch || hasVisibleFolders || addingFolderParentId !== undefined;
  const showCategoriesSection =
    !normalizedSearch || filteredCategories.length > 0 || addingCategory;

  return (
    <>
      {/* Hidden Backup File Input */}
      <input
        ref={backupInputRef}
        type="file"
        accept=".zip,application/zip"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onSelectImportBackupFile(file);
          e.target.value = "";
        }}
        className="hidden"
      />

      {/* Scrollable Workspace Body */}
      <div
        ref={scrollContainerRef}
        className={`flex-1 overflow-y-auto overscroll-contain ${
          isTab ? "px-4 py-3.5 space-y-5" : "px-2.5 py-3 space-y-4"
        }`}
      >
        {/* Sidebar / Workspace Search */}
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={sidebarSearch}
            onChange={(e) => setSidebarSearch(e.target.value)}
            placeholder="Search shelves, collections..."
            aria-label="Search library workspace"
            className={`w-full pl-8 pr-7 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)] ${
              isTab ? "h-9 text-xs" : "h-7 text-[11.5px]"
            }`}
          />
          {sidebarSearch && (
            <button
              type="button"
              onClick={() => setSidebarSearch("")}
              aria-label="Clear workspace search"
              className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>

        {/* Smart Library Views (2x3 Compact Pill Grid) */}
        {showSmartSection && (
          <div>
            <button
              type="button"
              onClick={() => onToggleSection("library")}
              className="w-full px-1.5 mb-1.5 flex items-center justify-between text-[11px] font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <span>Library</span>
              {collapsedSections.library && !normalizedSearch ? (
                <ChevronRight className="w-3 h-3" />
              ) : (
                <ChevronDown className="w-3 h-3" />
              )}
            </button>

            {(!collapsedSections.library || normalizedSearch) && (
              <nav
                className={`grid grid-cols-2 ${isTab ? "gap-1.5" : "gap-1"}`}
                aria-label="Library views"
              >
                {filteredSmartItems.map((item) => {
                  const active =
                    activeFilter.kind === "smart" && activeFilter.id === item.id;
                  const dropKey = `smart:${item.id}`;
                  const isDragOver =
                    item.acceptsDrop &&
                    (dragOverKey === dropKey ||
                      (item.id === "favorites" &&
                        activePointerDropTarget?.kind === "sidebar-favorites"));

                  return (
                    <button
                      key={item.id}
                      type="button"
                      data-library-drop-kind={
                        item.acceptsDrop && item.id === "favorites"
                          ? "sidebar-favorites"
                          : undefined
                      }
                      data-library-drop-label={
                        item.acceptsDrop ? item.label : undefined
                      }
                      onClick={() =>
                        selectAndClose({ kind: "smart", id: item.id })
                      }
                      onDragOver={(e) => {
                        if (
                          item.acceptsDrop &&
                          hasDraggedBookPayload(e.dataTransfer)
                        ) {
                          e.preventDefault();
                          setDragOverKey(dropKey);
                        }
                      }}
                      onDragLeave={() => {
                        if (dragOverKey === dropKey) setDragOverKey(null);
                      }}
                      onDrop={(e) => {
                        if (!item.acceptsDrop) return;
                        const ids = extractDraggedBookIds(e.dataTransfer);
                        if (ids.length > 0) {
                          e.preventDefault();
                          onDropBooksToFavorites(ids);
                        }
                        setDragOverKey(null);
                      }}
                      className={`min-w-0 flex items-center justify-start gap-1.5 rounded-lg transition-colors cursor-pointer ${
                        isTab
                          ? "min-h-[38px] px-2.5 py-2 text-xs"
                          : "min-h-[30px] px-2 py-1 text-[12px]"
                      } ${
                        isDragOver
                          ? "ring-1 ring-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]"
                          : active
                            ? "bg-[var(--accent-soft)] text-[var(--accent)] font-medium"
                            : "bg-[var(--bg-surface)]/55 text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
                      }`}
                    >
                      <span
                        className={
                          active || isDragOver
                            ? "text-[var(--accent)] shrink-0"
                            : "text-[var(--text-secondary)] shrink-0"
                        }
                      >
                        {item.icon}
                      </span>
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </nav>
            )}
          </div>
        )}

        {/* Nested Colored Collections Section (Drag-to-Order + Nesting/Un-nesting) */}
        {showFoldersSection && (
          <div>
            <div className="px-1.5 mb-1 flex items-center justify-between">
              <button
                type="button"
                onClick={() => onToggleSection("folders")}
                className="flex items-center gap-1 text-[11px] font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                {collapsedSections.folders && !normalizedSearch ? (
                  <ChevronRight className="w-3 h-3" />
                ) : (
                  <ChevronDown className="w-3 h-3" />
                )}
                <span>Collections</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (collapsedSections.folders) onToggleSection("folders");
                  setAddingFolderParentId((prev) =>
                    prev === null ? undefined : null,
                  );
                  setNewFolderName("");
                  setNewFolderColor("neutral");
                  setNewFolderIcon("Landmark");
                }}
                title="New collection"
                aria-label="Create new collection"
                className="p-1 rounded text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>

            {(!collapsedSections.folders || normalizedSearch) && (
              <>
                {addingFolderParentId === null && renderFolderForm(null, 0)}

                {draggingFolderHasParent && canReorder && (
                  <div
                    ref={folderRootDropRef}
                    onDragOver={(e) => {
                      if (
                        isDesktop &&
                        e.dataTransfer.types.includes(FOLDER_DRAG_MIME)
                      ) {
                        e.preventDefault();
                        e.dataTransfer.dropEffect = "move";
                        setRootDropHighlight(true);
                      }
                    }}
                    onDragLeave={() => setRootDropHighlight(false)}
                    onDrop={(e) => {
                      const draggedId =
                        e.dataTransfer.getData(FOLDER_DRAG_MIME) ||
                        dragFolderIdRef.current;
                      if (isDesktop && draggedId) {
                        e.preventDefault();
                        onReorderFolder(draggedId, null, "root-end");
                      }
                      resetAllDragStates();
                    }}
                    className={`mb-1 px-2 py-1.5 rounded-md border border-dashed text-[11px] font-medium flex items-center gap-1.5 transition-colors ${
                      rootDropHighlight
                        ? "border-[var(--accent)] bg-[var(--bg-accent-subtle)] text-[var(--accent)]"
                        : "border-[var(--border-strong)] bg-[var(--bg-surface)]/50 text-[var(--text-muted)]"
                    }`}
                  >
                    <CornerLeftUp className="w-3 h-3 shrink-0" />
                    <span>Drop here to move to top level</span>
                  </div>
                )}

                {folders.length === 0 && addingFolderParentId === undefined ? (
                  <p className="px-2 py-1 text-[11px] text-[var(--text-muted)]">
                    No collections yet
                  </p>
                ) : (
                  <div className="space-y-0.5">{renderFolderTree(null, 0)}</div>
                )}
              </>
            )}
          </div>
        )}

        {/* Categories Section (Drag-to-Order + Book Drop) */}
        {showCategoriesSection && (
          <div>
            <div className="px-1.5 mb-1 flex items-center justify-between">
              <button
                type="button"
                onClick={() => onToggleSection("categories")}
                className="flex items-center gap-1 text-[11px] font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                {collapsedSections.categories && !normalizedSearch ? (
                  <ChevronRight className="w-3 h-3" />
                ) : (
                  <ChevronDown className="w-3 h-3" />
                )}
                <span>Categories</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (collapsedSections.categories)
                    onToggleSection("categories");
                  setAddingCategory((v) => !v);
                }}
                title="New category"
                aria-label="Create new category"
                className="p-1 rounded text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>

            {(!collapsedSections.categories || normalizedSearch) && (
              <>
                {addingCategory && (
                  <form onSubmit={handleCategorySubmit} className="px-1 mb-1.5">
                    <div className="flex items-center gap-1.5">
                      <div className="relative shrink-0">
                        <button
                          type="button"
                          onClick={() => setNewCategoryIconOpen((v) => !v)}
                          title="Choose category icon"
                          aria-label="Choose category icon"
                          className="w-7 h-7 rounded border border-[var(--border-strong)] bg-[var(--bg-input)] flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                          style={{ color: "var(--accent)" }}
                        >
                          <DynamicIcon
                            name={newCategoryIcon}
                            className="w-3.5 h-3.5"
                          />
                        </button>
                        <IconPickerPopover
                          open={newCategoryIconOpen}
                          onClose={() => setNewCategoryIconOpen(false)}
                          value={newCategoryIcon}
                          onChange={setNewCategoryIcon}
                          title="Category Icon"
                          widthClass="w-[268px]"
                        />
                      </div>
                      <input
                        type="text"
                        autoFocus
                        value={newCategoryName}
                        onChange={(e) => setNewCategoryName(e.target.value)}
                        placeholder="Category name..."
                        className="flex-1 min-w-0 px-2 py-1 text-xs rounded border border-[var(--border-strong)] bg-[var(--bg-input)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                        onKeyDown={(e) => {
                          if (e.key === "Escape") {
                            setAddingCategory(false);
                            setNewCategoryName("");
                            setNewCategoryIconOpen(false);
                          }
                        }}
                      />
                      <button
                        type="submit"
                        className="px-2 py-1 text-[11px] font-medium rounded bg-[var(--accent)] text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)] cursor-pointer shrink-0"
                      >
                        Add
                      </button>
                    </div>
                  </form>
                )}

                <div className="space-y-0.5">
                  {filteredCategories.map((cat) => {
                    const active =
                      activeFilter.kind === "category" &&
                      activeFilter.id === cat.id;
                    const count = categoryBookCountMap.get(cat.id) ?? 0;
                    const dropKey = `category:${cat.id}`;
                    const isBookDragOver =
                      dragOverKey === dropKey ||
                      (activePointerDropTarget?.kind === "sidebar-category" &&
                        activePointerDropTarget.id === cat.id);
                    const isEditingCat = editingCategoryId === cat.id;
                    const isBeingDragged = draggingCategoryId === cat.id;
                    const dropPos =
                      categoryDropTarget?.id === cat.id
                        ? categoryDropTarget.position
                        : null;

                    if (isEditingCat) {
                      return (
                        <form
                          key={cat.id}
                          onSubmit={handleCategoryEditSubmit}
                          className="my-1 rounded-md border border-[var(--accent)] bg-[var(--bg-surface)] p-1.5"
                        >
                          <div className="flex items-center gap-1">
                            <div className="relative shrink-0">
                              <button
                                type="button"
                                onClick={() =>
                                  setEditingCategoryIconOpen((v) => !v)
                                }
                                title="Choose category icon"
                                aria-label="Choose category icon"
                                className="w-7 h-7 rounded border border-[var(--border-strong)] bg-[var(--bg-input)] flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                                style={{ color: "var(--accent)" }}
                              >
                                <DynamicIcon
                                  name={editingCategoryIcon}
                                  className="w-3.5 h-3.5"
                                />
                              </button>
                              <IconPickerPopover
                                open={editingCategoryIconOpen}
                                onClose={() => setEditingCategoryIconOpen(false)}
                                value={editingCategoryIcon}
                                onChange={setEditingCategoryIcon}
                                title="Category Icon"
                                widthClass="w-[268px]"
                              />
                            </div>
                            <input
                              type="text"
                              autoFocus
                              value={editingCategoryName}
                              onChange={(e) =>
                                setEditingCategoryName(e.target.value)
                              }
                              onKeyDown={(e) => {
                                if (e.key === "Escape") {
                                  setEditingCategoryId(null);
                                  setEditingCategoryIconOpen(false);
                                }
                              }}
                              className="flex-1 min-w-0 px-2 py-1 text-xs rounded border border-[var(--border-strong)] bg-[var(--bg-input)] text-[var(--text-primary)]"
                            />
                            <button
                              type="submit"
                              className="px-2 py-1 text-[11px] font-medium rounded bg-[var(--accent)] text-[var(--accent-contrast)] cursor-pointer shrink-0"
                            >
                              Save
                            </button>
                          </div>
                        </form>
                      );
                    }

                    return (
                      <div
                        key={cat.id}
                        ref={(el) => {
                          if (el) categoryRowRefs.current.set(cat.id, el);
                          else categoryRowRefs.current.delete(cat.id);
                        }}
                        draggable={isDesktop && canReorder}
                        onDragStart={(e) => {
                          if (!isDesktop || !canReorder) {
                            e.preventDefault();
                            return;
                          }
                          e.dataTransfer.setData(CATEGORY_DRAG_MIME, cat.id);
                          e.dataTransfer.effectAllowed = "move";
                          dragCategoryIdRef.current = cat.id;
                          setDraggingCategoryId(cat.id);
                        }}
                        onDragEnd={resetAllDragStates}
                        data-library-drop-kind="sidebar-category"
                        data-library-drop-id={cat.id}
                        data-library-drop-label={cat.name}
                        onDragOver={(e) => {
                          if (hasDraggedBookPayload(e.dataTransfer)) {
                            e.preventDefault();
                            if (dragOverKey !== dropKey) setDragOverKey(dropKey);
                            return;
                          }
                          if (
                            isDesktop &&
                            canReorder &&
                            e.dataTransfer.types.includes(CATEGORY_DRAG_MIME)
                          ) {
                            const draggedId = dragCategoryIdRef.current;
                            if (!draggedId || draggedId === cat.id) return;
                            e.preventDefault();
                            e.dataTransfer.dropEffect = "move";
                            const rect = e.currentTarget.getBoundingClientRect();
                            const position =
                              e.clientY < rect.top + rect.height / 2
                                ? "before"
                                : "after";
                            if (
                              categoryDropTarget?.id !== cat.id ||
                              categoryDropTarget?.position !== position
                            ) {
                              setCategoryDropTarget({
                                id: cat.id,
                                position,
                              });
                            }
                          }
                        }}
                        onDragLeave={() => {
                          if (dragOverKey === dropKey) setDragOverKey(null);
                          if (categoryDropTarget?.id === cat.id) {
                            setCategoryDropTarget(null);
                          }
                        }}
                        onDrop={(e) => {
                          const ids = extractDraggedBookIds(e.dataTransfer);
                          if (ids.length > 0) {
                            e.preventDefault();
                            onDropBooksToCategory(ids, cat.id);
                            setDragOverKey(null);
                            return;
                          }
                          const draggedId =
                            e.dataTransfer.getData(CATEGORY_DRAG_MIME) ||
                            dragCategoryIdRef.current;
                          if (
                            isDesktop &&
                            canReorder &&
                            draggedId &&
                            draggedId !== cat.id
                          ) {
                            e.preventDefault();
                            const rect = e.currentTarget.getBoundingClientRect();
                            const pos =
                              e.clientY < rect.top + rect.height / 2
                                ? "before"
                                : "after";
                            onReorderCategory(draggedId, cat.id, pos);
                          }
                          resetAllDragStates();
                        }}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setSidebarContextMenu({
                            kind: "category",
                            category: cat,
                            x: e.clientX,
                            y: e.clientY,
                          });
                        }}
                        style={{
                          contentVisibility: "auto",
                          containIntrinsicSize: isTab ? "auto 36px" : "auto 28px",
                          ...(dropPos
                            ? {
                                boxShadow:
                                  dropPos === "before"
                                    ? "inset 0 2px 0 var(--accent)"
                                    : "inset 0 -2px 0 var(--accent)",
                              }
                            : undefined),
                        }}
                        className={`group flex items-center justify-between gap-1 rounded-lg ${
                          isTab
                            ? "px-2 py-1.5 min-h-[36px] text-[13px]"
                            : "min-h-[28px] px-2 py-0.5 text-[12.5px]"
                        } ${draggingCategoryId ? "" : "transition-colors"} ${
                          isBeingDragged
                            ? "opacity-55 bg-[var(--accent-soft)]"
                            : isBookDragOver
                              ? "ring-1 ring-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]"
                              : active
                                ? "text-[var(--accent)] font-normal hover:bg-[var(--bg-surface-hover)]"
                                : "text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
                        }`}
                      >
                        <div className="flex items-center gap-1 min-w-0 flex-1">
                          {isTab && canReorder && (
                            <div
                              role="button"
                              tabIndex={0}
                              aria-label={`Reorder category ${cat.name}`}
                              onClick={(e) => e.stopPropagation()}
                              onPointerDown={(e) => {
                                e.stopPropagation();
                                e.currentTarget.setPointerCapture(e.pointerId);
                                dragCategoryIdRef.current = cat.id;
                                categoryDropTargetRef.current = null;
                                setDraggingCategoryId(cat.id);
                                setCategoryDropTarget(null);
                              }}
                              onPointerMove={(e) => {
                                if (dragCategoryIdRef.current !== cat.id) return;
                                categoryPointerYRef.current = e.clientY;
                                if (categoryGripRafRef.current !== null) return;
                                categoryGripRafRef.current =
                                  requestAnimationFrame(() => {
                                    categoryGripRafRef.current = null;
                                    const y = categoryPointerYRef.current;
                                    if (
                                      y === null ||
                                      dragCategoryIdRef.current !== cat.id
                                    ) {
                                      return;
                                    }
                                    const nextTarget =
                                      resolveMobileCategoryTargetAtY(y, cat.id);
                                    const prev = categoryDropTargetRef.current;
                                    if (
                                      prev?.id !== nextTarget?.id ||
                                      prev?.position !== nextTarget?.position
                                    ) {
                                      categoryDropTargetRef.current = nextTarget;
                                      setCategoryDropTarget(nextTarget);
                                    }
                                  });
                              }}
                              onPointerUp={(e) => {
                                e.stopPropagation();
                                if (categoryGripRafRef.current !== null) {
                                  cancelAnimationFrame(
                                    categoryGripRafRef.current,
                                  );
                                  categoryGripRafRef.current = null;
                                }
                                if (dragCategoryIdRef.current === cat.id) {
                                  const target =
                                    resolveMobileCategoryTargetAtY(
                                      e.clientY,
                                      cat.id,
                                    ) ?? categoryDropTargetRef.current;
                                  if (target && target.id !== cat.id) {
                                    onReorderCategory(
                                      cat.id,
                                      target.id,
                                      target.position,
                                    );
                                  }
                                }
                                resetAllDragStates();
                              }}
                              onPointerCancel={resetAllDragStates}
                              className="touch-none select-none min-w-[28px] min-h-[36px] flex items-center justify-center rounded text-[var(--text-muted)] active:text-[var(--accent)] cursor-grab active:cursor-grabbing shrink-0"
                            >
                              <GripVertical className="w-4 h-4" />
                            </div>
                          )}

                          <button
                            type="button"
                            onClick={() =>
                              selectAndClose({ kind: "category", id: cat.id })
                            }
                            className="flex-1 min-w-0 flex items-center gap-2 text-left cursor-pointer py-0.5"
                            title={cat.name}
                          >
                            {cat.icon ? (
                              <DynamicIcon
                                name={cat.icon}
                                className="w-3.5 h-3.5 shrink-0"
                                style={{
                                  color: active
                                    ? "var(--accent)"
                                    : "var(--text-secondary)",
                                }}
                              />
                            ) : (
                              <BookMarked
                                className="w-3.5 h-3.5 shrink-0"
                                style={{
                                  color: active
                                    ? "var(--accent)"
                                    : "var(--text-secondary)",
                                }}
                              />
                            )}
                            <span className="truncate">{cat.name}</span>
                          </button>
                        </div>

                        <div className="flex items-center gap-0.5 shrink-0">
                          {!isDesktop && (
                            <>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setEditingCategoryId(cat.id);
                                  setEditingCategoryName(cat.name);
                                  setEditingCategoryIcon(
                                    cat.icon || "Bookmark",
                                  );
                                  setEditingCategoryIconOpen(false);
                                }}
                                title="Edit category name & icon"
                                aria-label={`Edit ${cat.name}`}
                                className="p-1.5 rounded text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer opacity-75 hover:opacity-100"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onDeleteCategory(cat.id);
                                }}
                                title="Remove category"
                                aria-label={`Remove ${cat.name}`}
                                className="p-1.5 rounded text-[var(--text-secondary)] hover:text-[var(--danger)] cursor-pointer opacity-75 hover:opacity-100"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                          <span
                            className="font-mono-tabular text-[11px] w-4 text-right"
                            style={{
                              color:
                                active || isBookDragOver
                                  ? "var(--accent)"
                                  : "var(--text-muted)",
                            }}
                          >
                            {count}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        )}

        {normalizedSearch &&
          !showSmartSection &&
          !showFoldersSection &&
          !showCategoriesSection && (
            <p className="px-2 py-4 text-xs text-center text-[var(--text-muted)]">
              No matching shelves, collections, or categories.
            </p>
          )}
      </div>

      {/* Offline Storage Summary & Full ZIP Backup Actions */}
      <div
        className={`border-t border-[var(--border-subtle)] space-y-2.5 shrink-0 ${
          isTab ? "px-4 pt-3 pb-6 bg-[var(--bg-surface)]/40" : "p-3"
        }`}
      >
        <button
          type="button"
          onClick={() => {
            onRequestCloseWorkspace?.();
            onOpenStorageManager();
          }}
          title="Inspect local storage, spot duplicates, or replace oversized book files"
          className={`w-full inline-flex items-center justify-between gap-2 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] hover:border-[var(--border-strong)] transition-colors cursor-pointer ${
            isTab ? "px-3 py-2 text-xs font-medium" : "px-2.5 py-1.5 text-[11px] font-medium"
          }`}
        >
          <span className="inline-flex items-center gap-1.5 min-w-0">
            <HardDrive className="w-3.5 h-3.5 shrink-0 text-[var(--accent)]" />
            <span className="truncate">Manage Files</span>
          </span>
          <span className="font-mono-tabular text-[var(--text-secondary)] shrink-0">
            {books.length} · {formatFileSize(totalBytes)}
          </span>
        </button>

        {/* Export Backup & Import Backup Buttons */}
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            disabled={isExportingBackup || isParsingBackup}
            onClick={onExportBackup}
            title="Export full library ZIP backup (books, collections, folders, notes, settings)"
            className={`inline-flex items-center justify-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] disabled:opacity-55 transition-colors cursor-pointer whitespace-nowrap truncate ${
              isTab ? "px-3 py-2 text-xs font-medium" : "px-2 py-1.5 text-[11px] font-medium"
            }`}
          >
            <Download className="w-3.5 h-3.5 shrink-0 text-[var(--accent)]" />
            <span className="truncate">
              {isExportingBackup ? "Exporting…" : "Export"}
            </span>
          </button>

          <button
            type="button"
            disabled={isExportingBackup || isParsingBackup}
            onClick={() => backupInputRef.current?.click()}
            title="Import a Kanso Library .zip backup archive"
            className={`inline-flex items-center justify-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] disabled:opacity-55 transition-colors cursor-pointer whitespace-nowrap truncate ${
              isTab ? "px-3 py-2 text-xs font-medium" : "px-2 py-1.5 text-[11px] font-medium"
            }`}
          >
            <Upload className="w-3.5 h-3.5 shrink-0 text-[var(--text-secondary)]" />
            <span className="truncate">
              {isParsingBackup ? "Reading…" : "Import"}
            </span>
          </button>
        </div>

        {/* Mobile Workspace Book Sync R2 Actions */}
        {isTab && onPushBooks && onPullBooks && (
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              disabled={Boolean(bookSyncBusy)}
              onClick={onPushBooks}
              title={
                !isOnline
                  ? "Offline — internet connection required to push books"
                  : isBookSyncConfigured
                    ? "Push Library books to Cloudflare R2"
                    : "Configure Cloudflare R2 Book Sync in Settings → Sync"
              }
              className={`inline-flex items-center justify-center gap-1.5 rounded-md border bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap truncate px-3 py-2 text-xs font-medium ${
                isBookSyncConfigured
                  ? "border-[var(--border-subtle)] text-[var(--text-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)]"
                  : "border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              }`}
            >
              {bookSyncBusy === "push" ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0 text-[var(--accent)]" />
              ) : (
                <CloudUpload className="w-3.5 h-3.5 shrink-0 text-[var(--accent)]" />
              )}
              <span className="truncate">Push Books</span>
              {!isOnline && bookSyncBusy !== "push" && (
                <WifiOff className="w-3 h-3 shrink-0 text-amber-500 dark:text-amber-400" aria-label="Offline" />
              )}
            </button>

            <button
              type="button"
              disabled={Boolean(bookSyncBusy)}
              onClick={onPullBooks}
              title={
                !isOnline
                  ? "Offline — internet connection required to pull books"
                  : isBookSyncConfigured
                    ? "Pull missing books from Cloudflare R2"
                    : "Configure Cloudflare R2 Book Sync in Settings → Sync"
              }
              className={`inline-flex items-center justify-center gap-1.5 rounded-md border bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap truncate px-3 py-2 text-xs font-medium ${
                isBookSyncConfigured
                  ? "border-[var(--border-subtle)] text-[var(--text-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)]"
                  : "border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              }`}
            >
              {bookSyncBusy === "pull" ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0 text-[var(--accent)]" />
              ) : (
                <CloudDownload className="w-3.5 h-3.5 shrink-0 text-[var(--text-secondary)]" />
              )}
              <span className="truncate">Pull Books</span>
              {!isOnline && bookSyncBusy !== "pull" && (
                <WifiOff className="w-3 h-3 shrink-0 text-amber-500 dark:text-amber-400" aria-label="Offline" />
              )}
            </button>
          </div>
        )}
      </div>

      {/* Right-Click Context Menu for Folders & Categories */}
      {sidebarContextMenu && (
        <div
          className="fixed inset-0 z-[80]"
          onClick={() => setSidebarContextMenu(null)}
          onContextMenu={(e) => {
            e.preventDefault();
            setSidebarContextMenu(null);
          }}
        >
          <div
            className="fixed w-48 rounded-xl border p-1 space-y-0.5"
            onClick={(e) => e.stopPropagation()}
            style={{
              left:
                typeof window !== "undefined"
                  ? Math.min(
                      Math.max(12, sidebarContextMenu.x),
                      window.innerWidth - 204,
                    )
                  : sidebarContextMenu.x,
              top:
                typeof window !== "undefined"
                  ? Math.min(
                      Math.max(12, sidebarContextMenu.y),
                      window.innerHeight -
                        (sidebarContextMenu.kind === "folder" &&
                        sidebarContextMenu.depth < 3
                          ? 164
                          : 128),
                    )
                  : sidebarContextMenu.y,
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-strong)",
              boxShadow: "var(--shadow-popover)",
            }}
          >
            <div
              className="px-2.5 py-1 text-[11px] font-semibold truncate border-b mb-0.5"
              style={{
                color: "var(--text-muted)",
                borderColor: "var(--border-subtle)",
              }}
            >
              {sidebarContextMenu.kind === "folder"
                ? sidebarContextMenu.folder.name
                : sidebarContextMenu.category.name}
            </div>

            {sidebarContextMenu.kind === "folder" ? (
              <>
                {sidebarContextMenu.depth < 3 && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = sidebarContextMenu.folder;
                      setSidebarContextMenu(null);
                      if (collapsedSections.folders) onToggleSection("folders");
                      setCollapsedFolderIds((prev) => {
                        const next = new Set(prev);
                        next.delete(target.id);
                        return next;
                      });
                      setAddingFolderParentId(target.id);
                      setNewFolderName("");
                      setNewFolderColor(target.color ?? "neutral");
                      setNewFolderIcon("Landmark");
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium text-left hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                    style={{ color: "var(--text-primary)" }}
                  >
                    <Landmark className="w-3.5 h-3.5 opacity-75" />
                    <span>New Sub-collection</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    const target = sidebarContextMenu.folder;
                    setSidebarContextMenu(null);
                    setEditingFolderId(target.id);
                    setEditingFolderName(target.name);
                    setEditingFolderColor(target.color ?? "neutral");
                    setEditingFolderIcon(
                      target.icon && target.icon !== "Folder"
                        ? target.icon
                        : "Landmark",
                    );
                    setEditingFolderIconOpen(false);
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium text-left hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                  style={{ color: "var(--text-primary)" }}
                >
                  <Pencil className="w-3.5 h-3.5 opacity-75" />
                  <span>Rename / Edit</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const target = sidebarContextMenu.folder;
                    setSidebarContextMenu(null);
                    onDeleteFolder(target.id);
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium text-left hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                  style={{ color: "var(--danger)" }}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete Collection</span>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => {
                    const target = sidebarContextMenu.category;
                    setSidebarContextMenu(null);
                    setEditingCategoryId(target.id);
                    setEditingCategoryName(target.name);
                    setEditingCategoryIcon(target.icon || "Bookmark");
                    setEditingCategoryIconOpen(false);
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium text-left hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                  style={{ color: "var(--text-primary)" }}
                >
                  <Pencil className="w-3.5 h-3.5 opacity-75" />
                  <span>Rename / Edit</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const target = sidebarContextMenu.category;
                    setSidebarContextMenu(null);
                    onDeleteCategory(target.id);
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium text-left hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                  style={{ color: "var(--danger)" }}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete Category</span>
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
};

export const LibraryWorkspaceTab: React.FC<LibraryWorkspaceTabProps> = ({
  onCloseWorkspace,
  ...treeProps
}) => {
  return (
    <div
      className="lg:hidden flex-1 min-h-0 flex flex-col overflow-hidden"
      style={{ backgroundColor: "var(--bg-canvas)" }}
    >
      {/* Pinned Mobile Full-Screen Workspace Header */}
      <header className="shrink-0 h-[52px] px-4 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)] flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onCloseWorkspace}
            aria-label="Back to Library"
            className="h-9 w-9 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="flex items-center gap-2 min-w-0">
            <BookMarked className="w-4 h-4 text-[var(--accent)] shrink-0" />
            <h1 className="font-display text-lg font-semibold tracking-tight leading-tight text-[var(--text-primary)] truncate">
              Workspace
            </h1>
          </div>
        </div>

        <button
          type="button"
          onClick={onCloseWorkspace}
          className="h-8 px-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
        >
          Done
        </button>
      </header>

      <BookSyncProgressBanner compact />

      <LibraryWorkspaceTreeBody
        {...treeProps}
        variant="tab"
        onRequestCloseWorkspace={onCloseWorkspace}
      />
    </div>
  );
};

export const LibrarySidebar: React.FC<LibrarySidebarProps> = ({
  sidebarWidth,
  onSidebarWidthChange,
  isCollapsedDesktop = false,
  onCollapseDesktop,
  ...treeProps
}) => {
  const [isResizing, setIsResizing] = useState(false);

  const handleStartResize = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const startX = e.clientX;
    const startWidth = sidebarWidth;
    setIsResizing(true);
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";

    const onPointerMove = (moveEvent: PointerEvent) => {
      const nextWidth = Math.min(
        MAX_SIDEBAR_WIDTH,
        Math.max(MIN_SIDEBAR_WIDTH, startWidth + (moveEvent.clientX - startX)),
      );
      onSidebarWidthChange(nextWidth);
    };

    const onPointerUp = () => {
      setIsResizing(false);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
    };

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
  };

  if (isCollapsedDesktop) return null;

  return (
    <div className="hidden lg:block h-full shrink-0">
      <aside
        style={{ width: `${sidebarWidth}px` }}
        className="relative flex flex-col h-full shrink-0 border-r border-[var(--border-subtle)] bg-[var(--bg-sidebar)] select-none"
      >
        {/* Rail Header */}
        <div className="h-[52px] px-4 flex items-center justify-between border-b border-[var(--border-subtle)] shrink-0">
          <button
            type="button"
            onClick={() =>
              treeProps.onSelectFilter({ kind: "smart", id: "all" })
            }
            className="flex items-center gap-2 text-left cursor-pointer whitespace-nowrap shrink-0"
          >
            <BookMarked className="w-4 h-4 text-[var(--accent)] shrink-0" />
            <span className="font-display text-base font-semibold tracking-tight text-[var(--text-primary)]">
              Shelves
            </span>
          </button>

          {onCollapseDesktop && (
            <button
              type="button"
              onClick={onCollapseDesktop}
              title="Hide shelves sidebar"
              aria-label="Hide shelves sidebar"
              className="hidden lg:inline-flex p-1.5 rounded text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] cursor-pointer"
            >
              <PanelLeftClose className="w-4 h-4" />
            </button>
          )}
        </div>

        <LibraryWorkspaceTreeBody {...treeProps} variant="sidebar" />

        {/* Desktop Drag-Resize Divider */}
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize sidebar width (double-click to reset)"
          title="Drag to resize sidebar · Double-click to reset"
          onPointerDown={handleStartResize}
          onDoubleClick={() => onSidebarWidthChange(DEFAULT_SIDEBAR_WIDTH)}
          className={`absolute top-0 right-[-3px] bottom-0 w-1.5 cursor-col-resize z-20 transition-colors ${
            isResizing
              ? "bg-[var(--accent)]/60"
              : "bg-transparent hover:bg-[var(--accent)]/35"
          }`}
        />
      </aside>
    </div>
  );
};
