import {
  ArrowLeft,
  BookMarked,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Circle,
  CornerLeftUp,
  Download,
  FolderPlus,
  GripVertical,
  HardDrive,
  Highlighter,
  Library,
  PanelLeftClose,
  Pencil,
  Plus,
  Search,
  Star,
  Tag,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { DynamicIcon } from "../IconLibrary";
import { IconPickerPopover } from "../IconPicker";
import type { LibraryPointerDropTarget } from "../../hooks/useLibraryBookDrag";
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
  getFolderDescendantIds,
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
  allTags: Array<{ name: string; count: number }>;
  totalHighlightsCount: number;
  activeFilter: ActiveLibraryFilter;
  selectedTags: string[];
  collapsedSections: Record<SidebarSectionKey, boolean>;
  isExportingBackup: boolean;
  isParsingBackup: boolean;
  onToggleSection: (section: SidebarSectionKey) => void;
  onSelectFilter: (filter: ActiveLibraryFilter) => void;
  onToggleTag: (tag: string) => void;
  onClearTags: () => void;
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
  onReorderTag: (
    draggedTag: string,
    targetTag: string,
    position: "before" | "after",
  ) => void;
  onDropBooksToFolder: (bookIds: string[], folderId: string) => void;
  onDropBooksToCategory: (bookIds: string[], categoryId: string) => void;
  onDropBooksToTag: (bookIds: string[], tagName: string) => void;
  onDropBooksToFavorites: (bookIds: string[]) => void;
  onExportBackup: () => void;
  onSelectImportBackupFile: (file: File) => void;
  onOpenStorageManager: () => void;
  scrollContainerRef?: React.RefObject<HTMLDivElement | null>;
  activePointerDropTarget?: LibraryPointerDropTarget | null;
  onRequestCloseWorkspace?: () => void;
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
const TAG_DRAG_MIME = "application/x-kanso-lib-tag";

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
  allTags,
  totalHighlightsCount,
  activeFilter,
  selectedTags,
  collapsedSections,
  isExportingBackup,
  isParsingBackup,
  onToggleSection,
  onSelectFilter,
  onToggleTag,
  onClearTags,
  onCreateFolder,
  onUpdateFolder,
  onDeleteFolder,
  onReorderFolder,
  onCreateCategory,
  onUpdateCategory,
  onDeleteCategory,
  onReorderCategory,
  onReorderTag,
  onDropBooksToFolder,
  onDropBooksToCategory,
  onDropBooksToTag,
  onDropBooksToFavorites,
  onExportBackup,
  onSelectImportBackupFile,
  onOpenStorageManager,
  scrollContainerRef,
  activePointerDropTarget,
  onRequestCloseWorkspace,
}) => {
  const isTab = variant === "tab";
  const isDesktop = !isTab;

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
  const [newFolderIcon, setNewFolderIcon] = useState("Folder");
  const [newFolderIconOpen, setNewFolderIconOpen] = useState(false);

  // Inline folder editing state (name + color + icon)
  const [editingFolderId, setEditingFolderId] = useState<string | null>(null);
  const [editingFolderName, setEditingFolderName] = useState("");
  const [editingFolderColor, setEditingFolderColor] =
    useState<FolderColor>("neutral");
  const [editingFolderIcon, setEditingFolderIcon] = useState("Folder");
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

  // Folder / Category / Tag reorder state (desktop HTML5 DnD + mobile grip pointer DnD)
  const dragFolderIdRef = useRef<string | null>(null);
  const dragCategoryIdRef = useRef<string | null>(null);
  const dragTagNameRef = useRef<string | null>(null);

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

  const [draggingTagName, setDraggingTagName] = useState<string | null>(null);
  const [tagDropTarget, setTagDropTarget] = useState<{
    name: string;
    position: "before" | "after";
  } | null>(null);

  // Row refs for mobile grip pointer drag resolution
  const folderRowRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const folderRootDropRef = useRef<HTMLDivElement | null>(null);
  const categoryRowRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const tagRowRefs = useRef<Map<string, HTMLDivElement>>(new Map());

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

  const totalBytes = books.reduce((sum, b) => sum + (b.fileSize || 0), 0);

  const smartCounts: Record<SmartView, number> = {
    all: books.length,
    reading: books.filter((b) => b.status === "reading").length,
    unread: books.filter((b) => b.status === "unread").length,
    finished: books.filter((b) => b.status === "finished").length,
    favorites: books.filter((b) => b.isFavorite).length,
    highlights: totalHighlightsCount,
  };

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

  const filteredTags = useMemo(() => {
    if (!normalizedSearch) return allTags;
    return allTags.filter((t) =>
      t.name.toLowerCase().includes(normalizedSearch),
    );
  }, [allTags, normalizedSearch]);

  const folderBookCountMap = useMemo(() => {
    const counts = new Map<string, number>();
    for (const folder of folders) {
      const descendants = getFolderDescendantIds(folders, folder.id);
      counts.set(
        folder.id,
        books.filter((b) =>
          getBookFolderIds(b).some((id) => descendants.has(id)),
        ).length,
      );
    }
    return counts;
  }, [folders, books]);

  const resetAllDragStates = () => {
    dragFolderIdRef.current = null;
    dragCategoryIdRef.current = null;
    dragTagNameRef.current = null;
    setDraggingFolderId(null);
    setDraggingFolderHasParent(false);
    setFolderDropTarget(null);
    setRootDropHighlight(false);
    setDraggingCategoryId(null);
    setCategoryDropTarget(null);
    setDraggingTagName(null);
    setTagDropTarget(null);
    setDragOverKey(null);
  };

  const selectAndClose = (filter: ActiveLibraryFilter) => {
    onSelectFilter(filter);
    onRequestCloseWorkspace?.();
  };

  const toggleTagAndClose = (tagName: string) => {
    onToggleTag(tagName);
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
      setNewFolderIcon("Folder");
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

  const resolveMobileTagTargetAtY = (
    clientY: number,
    activeName: string,
  ): { name: string; position: "before" | "after" } | null => {
    for (const tag of filteredTags) {
      if (tag.name === activeName) continue;
      const el = tagRowRefs.current.get(tag.name);
      if (!el) continue;
      const rect = el.getBoundingClientRect();
      if (clientY >= rect.top && clientY <= rect.bottom) {
        return {
          name: tag.name,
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
          aria-label={`Folder color ${col.label}`}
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
              title="Choose folder icon"
              aria-label="Choose folder icon"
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
              title="Folder Icon"
              widthClass="w-[268px]"
            />
          </div>
          <input
            type="text"
            autoFocus
            value={newFolderName}
            onChange={(e) => setNewFolderName(e.target.value)}
            placeholder={parentId ? "Sub-folder name..." : "Folder name..."}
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
                    title="Choose folder icon"
                    aria-label="Choose folder icon"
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
                    title="Folder Icon"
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
                  setDragOverKey(dropKey);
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
                    setFolderDropTarget({ id: folder.id, mode });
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
                paddingLeft: `${(isTab ? 4 : 6) + Math.min(depth, 3) * 12}px`,
                boxShadow:
                  reorderTarget === "before"
                    ? "inset 0 2px 0 var(--accent)"
                    : reorderTarget === "after"
                      ? "inset 0 -2px 0 var(--accent)"
                      : undefined,
              }}
              className={`group flex items-center justify-between gap-1 pr-2 ${
                isTab ? "py-1.5 min-h-[42px] rounded-lg" : "py-1.5 rounded-md"
              } text-xs transition-colors ${
                isFolderBeingDragged
                  ? "opacity-55 bg-[var(--bg-accent-subtle)]"
                  : isBookDragOver || reorderTarget === "inside"
                    ? "ring-1 ring-[var(--accent)] bg-[var(--bg-accent-subtle)]"
                    : active
                      ? "bg-[var(--bg-accent-subtle)] text-[var(--accent)] font-medium"
                      : "text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
              }`}
            >
              <div className="flex items-center gap-1 min-w-0 flex-1">
                {isTab && canReorder && (
                  <div
                    role="button"
                    tabIndex={0}
                    aria-label={`Reorder folder ${folder.name}`}
                    onClick={(e) => e.stopPropagation()}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      e.currentTarget.setPointerCapture(e.pointerId);
                      dragFolderIdRef.current = folder.id;
                      setDraggingFolderId(folder.id);
                      setDraggingFolderHasParent(Boolean(folder.parentId));
                      setFolderDropTarget(null);
                      setRootDropHighlight(false);
                    }}
                    onPointerMove={(e) => {
                      if (dragFolderIdRef.current !== folder.id) return;
                      const hit = resolveMobileFolderTargetAtY(
                        e.clientX,
                        e.clientY,
                        folder.id,
                      );
                      if (hit?.kind === "root") {
                        setRootDropHighlight(true);
                        setFolderDropTarget(null);
                      } else if (hit?.kind === "folder") {
                        setRootDropHighlight(false);
                        setFolderDropTarget({ id: hit.id, mode: hit.mode });
                      } else {
                        setRootDropHighlight(false);
                        setFolderDropTarget(null);
                      }
                    }}
                    onPointerUp={(e) => {
                      e.stopPropagation();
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
                        } else if (rootDropHighlight) {
                          onReorderFolder(folder.id, null, "root-end");
                        } else if (folderDropTarget) {
                          onReorderFolder(
                            folder.id,
                            folderDropTarget.id,
                            folderDropTarget.mode,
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
                    name={folder.icon || "Folder"}
                    className="w-3.5 h-3.5 shrink-0"
                    style={
                      accentHex
                        ? { color: accentHex }
                        : {
                            color: active
                              ? "var(--accent)"
                              : "var(--text-secondary)",
                          }
                    }
                  />
                  <span className="truncate">{folder.name}</span>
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
                          setNewFolderIcon("Folder");
                        }}
                        title={`Add sub-folder inside ${folder.name}`}
                        aria-label={`Add sub-folder inside ${folder.name}`}
                        className="p-1.5 rounded text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer opacity-75 hover:opacity-100"
                      >
                        <FolderPlus className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setEditingFolderId(folder.id);
                        setEditingFolderName(folder.name);
                        setEditingFolderColor(folder.color ?? "neutral");
                        setEditingFolderIcon(folder.icon || "Folder");
                        setEditingFolderIconOpen(false);
                      }}
                      title="Edit folder name, color & icon"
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
                      title="Delete folder"
                      aria-label={`Delete ${folder.name}`}
                      className="p-1.5 rounded text-[var(--text-secondary)] hover:text-[var(--danger)] cursor-pointer opacity-75 hover:opacity-100"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </>
                )}
                <span className="font-mono-tabular text-[11px] text-[var(--text-muted)] w-4 text-right">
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
  const showTagsSection = !normalizedSearch || filteredTags.length > 0;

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
            placeholder="Search shelves, folders, tags..."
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
                      className={`min-w-0 flex items-center justify-between gap-1.5 border transition-colors cursor-pointer ${
                        isTab
                          ? "min-h-[42px] px-2.5 py-2 rounded-lg text-xs"
                          : "px-2 py-1.5 rounded-md text-[11.5px]"
                      } ${
                        isDragOver
                          ? "ring-1 ring-[var(--accent)] border-[var(--accent)] bg-[var(--bg-accent-subtle)] text-[var(--accent)]"
                          : active
                            ? "border-[var(--accent)]/40 bg-[var(--bg-accent-subtle)] text-[var(--accent)] font-medium"
                            : "border-[var(--border-subtle)]/75 bg-[var(--bg-surface)]/55 text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] hover:border-[var(--border-subtle)]"
                      }`}
                    >
                      <span className="flex items-center gap-1.5 min-w-0">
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
                      </span>
                      <span className="font-mono-tabular text-[11px] text-[var(--text-muted)] shrink-0">
                        {smartCounts[item.id]}
                      </span>
                    </button>
                  );
                })}
              </nav>
            )}
          </div>
        )}

        {/* Nested Colored Folders Section (Drag-to-Order + Nesting/Un-nesting) */}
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
                <span>Folders</span>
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
                }}
                title="New folder"
                aria-label="Create new folder"
                className="p-1 rounded text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer"
              >
                <FolderPlus className="w-3.5 h-3.5" />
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
                    No folders yet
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
                    const count = books.filter(
                      (b) => b.categoryId === cat.id,
                    ).length;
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
                            setDragOverKey(dropKey);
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
                            setCategoryDropTarget({
                              id: cat.id,
                              position:
                                e.clientY < rect.top + rect.height / 2
                                  ? "before"
                                  : "after",
                            });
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
                        style={
                          dropPos
                            ? {
                                boxShadow:
                                  dropPos === "before"
                                    ? "inset 0 2px 0 var(--accent)"
                                    : "inset 0 -2px 0 var(--accent)",
                              }
                            : undefined
                        }
                        className={`group flex items-center justify-between gap-1 ${
                          isTab
                            ? "px-1.5 py-1.5 min-h-[42px] rounded-lg"
                            : "px-2 py-1.5 rounded-md"
                        } text-xs transition-colors ${
                          isBeingDragged
                            ? "opacity-55 bg-[var(--bg-accent-subtle)]"
                            : isBookDragOver
                              ? "ring-1 ring-[var(--accent)] bg-[var(--bg-accent-subtle)] text-[var(--accent)]"
                              : active
                                ? "bg-[var(--bg-accent-subtle)] text-[var(--accent)] font-medium"
                                : "text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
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
                                setDraggingCategoryId(cat.id);
                                setCategoryDropTarget(null);
                              }}
                              onPointerMove={(e) => {
                                if (dragCategoryIdRef.current !== cat.id) return;
                                setCategoryDropTarget(
                                  resolveMobileCategoryTargetAtY(
                                    e.clientY,
                                    cat.id,
                                  ),
                                );
                              }}
                              onPointerUp={(e) => {
                                e.stopPropagation();
                                if (dragCategoryIdRef.current === cat.id) {
                                  const target =
                                    resolveMobileCategoryTargetAtY(
                                      e.clientY,
                                      cat.id,
                                    ) ?? categoryDropTarget;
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
                          <span className="font-mono-tabular text-[11px] text-[var(--text-muted)] w-4 text-right">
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

        {/* Tags Section (Drag-to-Order + Book Drop) */}
        {showTagsSection && (
          <div>
            <div className="px-1.5 mb-1 flex items-center justify-between">
              <button
                type="button"
                onClick={() => onToggleSection("tags")}
                className="flex items-center gap-1 text-[11px] font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                {collapsedSections.tags && !normalizedSearch ? (
                  <ChevronRight className="w-3 h-3" />
                ) : (
                  <ChevronDown className="w-3 h-3" />
                )}
                <span>Tags</span>
              </button>
              {selectedTags.length > 0 && (
                <button
                  type="button"
                  onClick={onClearTags}
                  className="text-[11px] text-[var(--accent)] hover:underline cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>

            {(!collapsedSections.tags || normalizedSearch) &&
              (allTags.length === 0 ? (
                <p className="px-2 py-1 text-[11px] text-[var(--text-muted)]">
                  Add tags via Edit Metadata
                </p>
              ) : (
                <div className="space-y-0.5">
                  {filteredTags.map((tag) => {
                    const isSelected = selectedTags.includes(tag.name);
                    const dropKey = `tag:${tag.name}`;
                    const isBookDragOver =
                      dragOverKey === dropKey ||
                      (activePointerDropTarget?.kind === "sidebar-tag" &&
                        activePointerDropTarget.id === tag.name);
                    const isBeingDragged = draggingTagName === tag.name;
                    const dropPos =
                      tagDropTarget?.name === tag.name
                        ? tagDropTarget.position
                        : null;

                    return (
                      <div
                        key={tag.name}
                        ref={(el) => {
                          if (el) tagRowRefs.current.set(tag.name, el);
                          else tagRowRefs.current.delete(tag.name);
                        }}
                        draggable={isDesktop && canReorder}
                        onDragStart={(e) => {
                          if (!isDesktop || !canReorder) {
                            e.preventDefault();
                            return;
                          }
                          e.dataTransfer.setData(TAG_DRAG_MIME, tag.name);
                          e.dataTransfer.effectAllowed = "move";
                          dragTagNameRef.current = tag.name;
                          setDraggingTagName(tag.name);
                        }}
                        onDragEnd={resetAllDragStates}
                        data-library-drop-kind="sidebar-tag"
                        data-library-drop-id={tag.name}
                        data-library-drop-label={tag.name}
                        onDragOver={(e) => {
                          if (hasDraggedBookPayload(e.dataTransfer)) {
                            e.preventDefault();
                            setDragOverKey(dropKey);
                            return;
                          }
                          if (
                            isDesktop &&
                            canReorder &&
                            e.dataTransfer.types.includes(TAG_DRAG_MIME)
                          ) {
                            const draggedTag = dragTagNameRef.current;
                            if (!draggedTag || draggedTag === tag.name) return;
                            e.preventDefault();
                            e.dataTransfer.dropEffect = "move";
                            const rect = e.currentTarget.getBoundingClientRect();
                            setTagDropTarget({
                              name: tag.name,
                              position:
                                e.clientY < rect.top + rect.height / 2
                                  ? "before"
                                  : "after",
                            });
                          }
                        }}
                        onDragLeave={() => {
                          if (dragOverKey === dropKey) setDragOverKey(null);
                          if (tagDropTarget?.name === tag.name) {
                            setTagDropTarget(null);
                          }
                        }}
                        onDrop={(e) => {
                          const ids = extractDraggedBookIds(e.dataTransfer);
                          if (ids.length > 0) {
                            e.preventDefault();
                            onDropBooksToTag(ids, tag.name);
                            setDragOverKey(null);
                            return;
                          }
                          const draggedTag =
                            e.dataTransfer.getData(TAG_DRAG_MIME) ||
                            dragTagNameRef.current;
                          if (
                            isDesktop &&
                            canReorder &&
                            draggedTag &&
                            draggedTag !== tag.name
                          ) {
                            e.preventDefault();
                            const rect = e.currentTarget.getBoundingClientRect();
                            const pos =
                              e.clientY < rect.top + rect.height / 2
                                ? "before"
                                : "after";
                            onReorderTag(draggedTag, tag.name, pos);
                          }
                          resetAllDragStates();
                        }}
                        style={
                          dropPos
                            ? {
                                boxShadow:
                                  dropPos === "before"
                                    ? "inset 0 2px 0 var(--accent)"
                                    : "inset 0 -2px 0 var(--accent)",
                              }
                            : undefined
                        }
                        className={`flex items-center justify-between gap-1 ${
                          isTab
                            ? "px-1.5 py-1 min-h-[40px] rounded-lg"
                            : "px-2 py-1.5 rounded-md"
                        } text-xs transition-colors ${
                          isBeingDragged
                            ? "opacity-55 bg-[var(--bg-accent-subtle)]"
                            : isBookDragOver
                              ? "ring-1 ring-[var(--accent)] bg-[var(--bg-accent-subtle)] text-[var(--accent)]"
                              : isSelected
                                ? "bg-[var(--bg-accent-subtle)] text-[var(--accent)] font-medium"
                                : "text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
                        }`}
                      >
                        {isTab && canReorder && (
                          <div
                            role="button"
                            tabIndex={0}
                            aria-label={`Reorder tag ${tag.name}`}
                            onClick={(e) => e.stopPropagation()}
                            onPointerDown={(e) => {
                              e.stopPropagation();
                              e.currentTarget.setPointerCapture(e.pointerId);
                              dragTagNameRef.current = tag.name;
                              setDraggingTagName(tag.name);
                              setTagDropTarget(null);
                            }}
                            onPointerMove={(e) => {
                              if (dragTagNameRef.current !== tag.name) return;
                              setTagDropTarget(
                                resolveMobileTagTargetAtY(e.clientY, tag.name),
                              );
                            }}
                            onPointerUp={(e) => {
                              e.stopPropagation();
                              if (dragTagNameRef.current === tag.name) {
                                const target =
                                  resolveMobileTagTargetAtY(
                                    e.clientY,
                                    tag.name,
                                  ) ?? tagDropTarget;
                                if (target && target.name !== tag.name) {
                                  onReorderTag(
                                    tag.name,
                                    target.name,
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
                          onClick={() => toggleTagAndClose(tag.name)}
                          className="flex-1 min-w-0 flex items-center justify-between gap-2 text-left cursor-pointer py-0.5 pr-1"
                        >
                          <span className="flex items-center gap-2 truncate">
                            <Tag className="w-3 h-3 shrink-0 opacity-75" />
                            <span className="truncate">{tag.name}</span>
                          </span>
                          <span className="font-mono-tabular text-[11px] text-[var(--text-muted)] shrink-0">
                            {tag.count}
                          </span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              ))}
          </div>
        )}

        {normalizedSearch &&
          !showSmartSection &&
          !showFoldersSection &&
          !showCategoriesSection &&
          !showTagsSection && (
            <p className="px-2 py-4 text-xs text-center text-[var(--text-muted)]">
              No matching shelves, folders, categories, or tags.
            </p>
          )}
      </div>

      {/* Offline Storage Summary & Full ZIP Backup Actions */}
      <div
        className={`border-t border-[var(--border-subtle)] space-y-2.5 shrink-0 ${
          isTab ? "px-4 py-3 pb-safe bg-[var(--bg-surface)]/40" : "p-3"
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
            title="Export full library ZIP backup (books, folders, notes, settings)"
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
                      setNewFolderIcon("Folder");
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium text-left hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                    style={{ color: "var(--text-primary)" }}
                  >
                    <FolderPlus className="w-3.5 h-3.5 opacity-75" />
                    <span>New Sub-folder</span>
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
                    setEditingFolderIcon(target.icon || "Folder");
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
                  <span>Delete Folder</span>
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
