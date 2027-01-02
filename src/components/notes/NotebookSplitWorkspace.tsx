import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  BookOpen,
  Calendar,
  Check,
  ChevronDown,
  ChevronRight,
  FileText,
  FolderInput,
  FolderOpen,
  FolderPlus,
  Home,
  Layers,
  LayoutGrid,
  List,
  Pencil,
  Pin,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  SquareArrowOutUpRight,
  Table2,
  Tag,
  Trash2,
  UnfoldVertical,
  FoldVertical,
  X,
} from "lucide-react";
import type {
  Entry,
  NoteBodyRecord,
  NoteNotebook,
  NoteSpace,
} from "../../types";
import { getNoteEffectiveMeta } from "../../lib/notePreviewCache";
import {
  getNotebookAncestorChain,
  getNotebookDescendantIds,
} from "../../lib/noteGraphUtils";
import { resolveSpaceOrNotebookIcon } from "../../lib/noteSpaceUtils";
import { formatCompactDayHeading, toLocalDateKey } from "../../utils/date";
import { DynamicIcon, NotePageIcon } from "../IconLibrary";
import { NoteTabEditor } from "./NoteTabEditor";
import {
  loadSplitNavSnapshot,
  NOTES_SPLIT_NAV_MEMORY_KEY,
  type NotesSplitNavSnapshot,
  resolveValidAncestorId,
  saveSplitNavSnapshot,
} from "../../utils/splitNavMemory";
import {
  SplitSidebarContextMenu,
  type SplitSidebarContextMenuItem,
} from "../workspace/SplitSidebarContextMenu";

const resolveNotebookIconName = (rawIcon?: string): string =>
  resolveSpaceOrNotebookIcon(rawIcon, "BookOpen");

export type SplitPaneDensity = "compact" | "default";
export type SplitLensMode =
  | "auto"
  | "space"
  | "subnotebook"
  | "tag"
  | "type"
  | "updated"
  | "pinned"
  | "none";
export type SplitRightLayout = "grid" | "table";
export type SplitRightGroupBy =
  | "auto"
  | "none"
  | "notebook"
  | "tag"
  | "type"
  | "updated"
  | "pinned";
export type SplitFolderGroupDepth = "path" | "branch";

const SPLIT_WIDTH_STORAGE_KEY = "kanso_notes_split_pane_width_v3";
const SPLIT_DENSITY_STORAGE_KEY = "kanso_notes_split_pane_density_v2";
const SPLIT_LENS_STORAGE_KEY = "kanso_notes_split_lens_v3";
const SPLIT_RIGHT_LAYOUT_KEY = "kanso_notes_split_right_layout_v1";
const SPLIT_RIGHT_GROUP_KEY = "kanso_notes_split_right_group_v1";
const SPLIT_RIGHT_THEN_BY_KEY = "kanso_notes_split_right_then_by_v1";
const SPLIT_RIGHT_FOLDER_DEPTH_KEY = "kanso_notes_split_right_folder_depth_v1";

const DEFAULT_SPLIT_WIDTH = 288;
const MIN_SPLIT_WIDTH = 236;
const MAX_SPLIT_WIDTH = 520;
const NOTE_ID_MIME = "application/x-kanso-note-id";
const NOTE_IDS_MIME = "application/x-kanso-note-ids";

function loadSplitWidth(): number {
  if (typeof localStorage === "undefined") return DEFAULT_SPLIT_WIDTH;
  try {
    const raw = localStorage.getItem(SPLIT_WIDTH_STORAGE_KEY);
    const num = raw ? Number(raw) : NaN;
    if (!Number.isFinite(num)) return DEFAULT_SPLIT_WIDTH;
    return Math.max(MIN_SPLIT_WIDTH, Math.min(MAX_SPLIT_WIDTH, Math.round(num)));
  } catch {
    return DEFAULT_SPLIT_WIDTH;
  }
}

function loadSplitDensity(): SplitPaneDensity {
  if (typeof localStorage === "undefined") return "default";
  try {
    return localStorage.getItem(SPLIT_DENSITY_STORAGE_KEY) === "compact"
      ? "compact"
      : "default";
  } catch {
    return "default";
  }
}

function loadSplitLens(): SplitLensMode {
  if (typeof localStorage === "undefined") return "auto";
  try {
    const raw = localStorage.getItem(SPLIT_LENS_STORAGE_KEY);
    if (
      raw === "auto" ||
      raw === "space" ||
      raw === "subnotebook" ||
      raw === "tag" ||
      raw === "type" ||
      raw === "updated" ||
      raw === "pinned" ||
      raw === "none"
    ) {
      return raw;
    }
    return "auto";
  } catch {
    return "auto";
  }
}

function loadRightLayout(): SplitRightLayout {
  if (typeof localStorage === "undefined") return "grid";
  try {
    return localStorage.getItem(SPLIT_RIGHT_LAYOUT_KEY) === "table"
      ? "table"
      : "grid";
  } catch {
    return "grid";
  }
}

function loadRightGroupBy(): SplitRightGroupBy {
  if (typeof localStorage === "undefined") return "auto";
  try {
    const raw = localStorage.getItem(SPLIT_RIGHT_GROUP_KEY);
    if (
      raw === "auto" ||
      raw === "none" ||
      raw === "notebook" ||
      raw === "tag" ||
      raw === "type" ||
      raw === "updated" ||
      raw === "pinned"
    ) {
      return raw;
    }
    return "auto";
  } catch {
    return "auto";
  }
}

function getNoteTypeKey(note: Entry): "notes" | "books" | "lists" {
  if (note.bookLink) return "books";
  if ((note.listItemLinks || []).length > 0) return "lists";
  return "notes";
}

function getNotePreviewText(
  note: Entry,
  noteBodiesMap: Map<string, NoteBodyRecord>,
): string {
  const meta = getNoteEffectiveMeta(note, noteBodiesMap);
  return (meta.previewText || "").trim();
}

function formatShortDate(iso?: string | null): string {
  if (!iso) return "";
  return formatCompactDayHeading(toLocalDateKey(iso));
}

const LENS_OPTIONS: ReadonlyArray<{
  id: SplitLensMode;
  label: string;
  hint: string;
}> = [
  { id: "auto", label: "Auto (Folders)", hint: "Nested notebooks & spaces" },
  { id: "subnotebook", label: "Notebooks", hint: "Nested notebook tree" },
  { id: "space", label: "Spaces", hint: "Group by space" },
  { id: "tag", label: "Tags", hint: "Group by primary tag" },
  { id: "type", label: "Type", hint: "Notes, Books, Lists" },
  { id: "updated", label: "Updated", hint: "Group by date" },
  { id: "pinned", label: "Pinned", hint: "Pinned vs Unpinned" },
];

const GROUP_BY_OPTIONS: ReadonlyArray<{
  id: SplitRightGroupBy;
  label: string;
}> = [
  { id: "auto", label: "Smart Auto" },
  { id: "none", label: "No Grouping" },
  { id: "notebook", label: "Notebook" },
  { id: "type", label: "Type" },
  { id: "tag", label: "Primary Tag" },
  { id: "updated", label: "Updated Date" },
  { id: "pinned", label: "Pinned" },
];

type FacetGroupItem = {
  key: string;
  label: string;
  items: Entry[];
  iconName?: string;
  kind: "space" | "tag" | "type" | "updated" | "pinned";
  tag?: string | null;
  pinnedValue?: boolean;
  typeKey?: "notes" | "books" | "lists";
  spaceId?: string;
  notebookIds?: string[];
};

type LeftNavRow =
  | {
      kind: "all";
      key: "scope:root";
      label: string;
      count: number;
    }
  | {
      kind: "notebook";
      key: string;
      nb: NoteNotebook;
      depth: number;
      hasChildren: boolean;
      isExpanded: boolean;
      noteCount: number;
    }
  | {
      kind: "facet";
      key: string;
      facet: FacetGroupItem;
    };

interface NotebookSplitWorkspaceProps {
  scopeKind: string;
  activeNotebookId: string | null;
  activeNotebook: NoteNotebook | null;
  notebooks: NoteNotebook[];
  notebookMap: Map<string, NoteNotebook>;
  notebookChildrenMap: Map<string, NoteNotebook[]>;
  notebookStatsMap: Map<
    string,
    { totalNotes: number; totalSubNotebooks: number; latestUpdatedMs: number }
  >;
  spaces?: NoteSpace[];
  notes: Entry[];
  allActiveNotes: Entry[];
  noteBodiesMap: Map<string, NoteBodyRecord>;
  selectedNoteId: string | null;
  includeNested: boolean;
  onToggleIncludeNested: (next: boolean) => void;
  showIcon: boolean;
  wrapTitle: boolean;
  subNotebookWrapTitle: boolean;
  connectionsOpen: boolean;
  draggingNoteId?: string | null;
  activeDragNoteIdRef?: React.MutableRefObject<string | null>;
  onSelectNote: (noteId: string) => void;
  onOpenNote: (
    noteId: string,
    options?: { newTab?: boolean; preview?: boolean },
  ) => void;
  onSwitchNotebookScope: (notebookId: string | null) => void;
  onOpenNotebookInTab?: (notebookId: string) => void;
  onCreateNote: (options?: {
    notebookId?: string | null;
    parentId?: string | null;
    tags?: string[];
    pinned?: boolean;
  }) => void;
  onCreateSubNotebook: (parentId: string | null) => void;
  onEditNotebook?: (nb: NoteNotebook) => void;
  onDeleteNotebook?: (nb: NoteNotebook) => void;
  onNoteContextMenu: (note: Entry, e: React.MouseEvent) => void;
  onOpenMobileNoteSheet: (note: Entry) => void;
  onTogglePin: (note: Entry) => void;
  onRequestMoveNote: (note: Entry) => void;
  onToggleConnections: (noteId: string) => void;
  onNotebookContextMenu?: (nb: NoteNotebook, e: React.MouseEvent) => void;
  onDropNotesOnNotebook?: (noteIds: string[], notebookId: string | null) => void;
  onDropNotesOnTag?: (noteIds: string[], tag: string | null) => void;
  onDropNotesOnPinned?: (noteIds: string[], pinned: boolean) => void;
  onClearDragStates?: () => void;
  renderNoteCard?: (note: Entry) => React.ReactNode;
  renderNoteTableHeader?: (tableKey: string) => React.ReactNode;
  renderNoteTableRow?: (note: Entry) => React.ReactNode;
  renderNotebooksShelfForParent?: (
    parentNotebookId: string | null,
    onSelectNotebook: (nb: NoteNotebook, opts?: { newTab?: boolean }) => void,
  ) => React.ReactNode;
}

export const NotebookSplitWorkspace: React.FC<NotebookSplitWorkspaceProps> = ({
  scopeKind,
  activeNotebookId,
  activeNotebook,
  notebooks,
  notebookMap,
  notebookChildrenMap,
  spaces = [],
  notes,
  allActiveNotes,
  noteBodiesMap,
  includeNested,
  showIcon,
  subNotebookWrapTitle,
  connectionsOpen,
  draggingNoteId = null,
  activeDragNoteIdRef,
  onSelectNote,
  onOpenNote,
  onSwitchNotebookScope,
  onOpenNotebookInTab,
  onCreateNote,
  onCreateSubNotebook,
  onEditNotebook,
  onDeleteNotebook,
  onNoteContextMenu,
  onTogglePin,
  onRequestMoveNote,
  onToggleConnections,
  onNotebookContextMenu,
  onDropNotesOnNotebook,
  onDropNotesOnTag,
  onDropNotesOnPinned,
  onClearDragStates,
  renderNoteCard,
  renderNoteTableHeader,
  renderNoteTableRow,
  renderNotebooksShelfForParent,
}) => {
  const splitScopeKey = activeNotebookId
    ? `nb:${activeNotebookId}`
    : `sv:${scopeKind}`;
  const initialSnapshotRef = useRef<NotesSplitNavSnapshot | null | undefined>(
    undefined,
  );
  if (initialSnapshotRef.current === undefined) {
    initialSnapshotRef.current = loadSplitNavSnapshot<NotesSplitNavSnapshot>(
      NOTES_SPLIT_NAV_MEMORY_KEY,
      splitScopeKey,
    );
  }
  const initSnap = initialSnapshotRef.current;

  const [paneWidth, setPaneWidth] = useState<number>(() => loadSplitWidth());
  const [density, setDensity] = useState<SplitPaneDensity>(() =>
    loadSplitDensity(),
  );
  const [lens, setLens] = useState<SplitLensMode>(() => {
    const saved = initSnap?.lens;
    if (
      saved === "auto" ||
      saved === "space" ||
      saved === "subnotebook" ||
      saved === "tag" ||
      saved === "type" ||
      saved === "updated" ||
      saved === "pinned" ||
      saved === "none"
    ) {
      return saved;
    }
    return loadSplitLens();
  });
  const [rightLayout, setRightLayout] = useState<SplitRightLayout>(() => {
    const saved = initSnap?.rightLayout;
    return saved === "grid" || saved === "table" ? saved : loadRightLayout();
  });
  const [rightGroupBy, setRightGroupBy] = useState<SplitRightGroupBy>(() => {
    const saved = initSnap?.rightGroupBy;
    if (
      saved === "auto" ||
      saved === "none" ||
      saved === "notebook" ||
      saved === "tag" ||
      saved === "type" ||
      saved === "updated" ||
      saved === "pinned"
    ) {
      return saved;
    }
    return loadRightGroupBy();
  });
  const [rightThenBy, setRightThenBy] = useState<SplitRightGroupBy>(() => {
    const saved = initSnap?.rightThenBy;
    if (
      saved === "none" ||
      saved === "notebook" ||
      saved === "tag" ||
      saved === "type" ||
      saved === "updated" ||
      saved === "pinned"
    ) {
      return saved;
    }
    if (typeof localStorage === "undefined") return "none";
    try {
      const raw = localStorage.getItem(SPLIT_RIGHT_THEN_BY_KEY);
      if (
        raw === "none" ||
        raw === "notebook" ||
        raw === "tag" ||
        raw === "type" ||
        raw === "updated" ||
        raw === "pinned"
      ) {
        return raw;
      }
      return "none";
    } catch {
      return "none";
    }
  });
  const [folderGroupDepth, setFolderGroupDepth] =
    useState<SplitFolderGroupDepth>(() => {
      const saved = initSnap?.folderGroupDepth;
      if (saved === "path" || saved === "branch") return saved;
      if (typeof localStorage === "undefined") return "path";
      try {
        return localStorage.getItem(SPLIT_RIGHT_FOLDER_DEPTH_KEY) === "branch"
          ? "branch"
          : "path";
      } catch {
        return "path";
      }
    });
  const [inlineQuery, setInlineQuery] = useState("");
  const [rightQuery, setRightQuery] = useState("");
  const [displayOpen, setDisplayOpen] = useState(false);
  const [groupMenuOpen, setGroupMenuOpen] = useState(false);
  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window !== "undefined" ? window.innerWidth >= 768 : true,
  );
  const [isResizing, setIsResizing] = useState(false);
  const [mobilePane, setMobilePane] = useState<"rail" | "overview" | "editor">(
    () => (initSnap?.inlineEditorNoteId ? "editor" : "rail"),
  );

  // Nested expansion inside left tree
  const [expandedNbIds, setExpandedNbIds] = useState<Record<string, boolean>>(
    () =>
      initSnap?.expandedNbIds && typeof initSnap.expandedNbIds === "object"
        ? initSnap.expandedNbIds
        : {},
  );
  // Single-click preview selection vs double-click drill root
  const [drillNotebookId, setDrillNotebookId] = useState<string | null>(() =>
    resolveValidAncestorId(
      initSnap?.drillNotebookId,
      notebookMap,
      activeNotebookId,
    ),
  );
  const [previewNotebookId, setPreviewNotebookId] = useState<string | null>(
    () =>
      resolveValidAncestorId(
        initSnap?.previewNotebookId,
        notebookMap,
        activeNotebookId,
      ),
  );
  const [selectedSpaceId, setSelectedSpaceId] = useState<string | null>(() => {
    const sid = initSnap?.selectedSpaceId ?? null;
    if (!sid) return null;
    return spaces.some((s) => s.id === sid) ? sid : null;
  });
  const [selectedFacetKey, setSelectedFacetKey] = useState<string | null>(
    () => initSnap?.selectedFacetKey ?? null,
  );
  const [inlineEditorNoteId, setInlineEditorNoteId] = useState<string | null>(
    () => {
      const nid = initSnap?.inlineEditorNoteId ?? null;
      if (!nid) return null;
      return allActiveNotes.some((n) => !n.archived && n.id === nid)
        ? nid
        : null;
    },
  );
  const [focusedRowKey, setFocusedRowKey] = useState<string | null>(null);
  const [collapsedRightSections, setCollapsedRightSections] = useState<
    Record<string, boolean>
  >({});
  const [dragHoverTarget, setDragHoverTarget] = useState<string | null>(null);
  const [rowContextMenu, setRowContextMenu] = useState<
    | { kind: "root"; x: number; y: number }
    | {
        kind: "notebook";
        nb: NoteNotebook;
        hasChildren: boolean;
        isExpanded: boolean;
        x: number;
        y: number;
      }
    | { kind: "facet"; facet: FacetGroupItem; x: number; y: number }
    | null
  >(null);

  const prevScopeKeyRef = useRef<string>(splitScopeKey);
  const prevLensRef = useRef<SplitLensMode>(lens);
  const displayRef = useRef<HTMLDivElement | null>(null);
  const groupMenuRef = useRef<HTMLDivElement | null>(null);
  const rowRefs = useRef<Record<string, HTMLElement | null>>({});

  useEffect(() => {
    if (typeof window === "undefined") return;
    const onResize = () => setIsDesktop(window.innerWidth >= 768);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  useEffect(() => {
    if (!displayOpen && !groupMenuOpen) return;
    const onPointerDown = (ev: MouseEvent | TouchEvent) => {
      const target = ev.target as Node;
      if (displayOpen && displayRef.current && !displayRef.current.contains(target)) {
        setDisplayOpen(false);
      }
      if (
        groupMenuOpen &&
        groupMenuRef.current &&
        !groupMenuRef.current.contains(target)
      ) {
        setGroupMenuOpen(false);
      }
    };
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") {
        setDisplayOpen(false);
        setGroupMenuOpen(false);
      }
    };
    window.addEventListener("mousedown", onPointerDown);
    window.addEventListener("touchstart", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("touchstart", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [displayOpen, groupMenuOpen]);

  // Reset drill/preview/editor to root on explicit top-level sidebar scope switch
  // while preserving restored state on initial mount (tab return, reload, view switch).
  useEffect(() => {
    if (prevScopeKeyRef.current === splitScopeKey) return;
    prevScopeKeyRef.current = splitScopeKey;
    const saved = loadSplitNavSnapshot<NotesSplitNavSnapshot>(
      NOTES_SPLIT_NAV_MEMORY_KEY,
      splitScopeKey,
    );
    const nextLens: SplitLensMode =
      saved?.lens === "auto" ||
      saved?.lens === "space" ||
      saved?.lens === "subnotebook" ||
      saved?.lens === "tag" ||
      saved?.lens === "type" ||
      saved?.lens === "updated" ||
      saved?.lens === "pinned" ||
      saved?.lens === "none"
        ? saved.lens
        : loadSplitLens();
    prevLensRef.current = nextLens;
    setLens(nextLens);
    if (saved?.rightLayout === "grid" || saved?.rightLayout === "table") {
      setRightLayout(saved.rightLayout);
    }
    if (
      saved?.rightGroupBy === "auto" ||
      saved?.rightGroupBy === "none" ||
      saved?.rightGroupBy === "notebook" ||
      saved?.rightGroupBy === "tag" ||
      saved?.rightGroupBy === "type" ||
      saved?.rightGroupBy === "updated" ||
      saved?.rightGroupBy === "pinned"
    ) {
      setRightGroupBy(saved.rightGroupBy);
    }
    if (
      saved?.rightThenBy === "none" ||
      saved?.rightThenBy === "notebook" ||
      saved?.rightThenBy === "tag" ||
      saved?.rightThenBy === "type" ||
      saved?.rightThenBy === "updated" ||
      saved?.rightThenBy === "pinned"
    ) {
      setRightThenBy(saved.rightThenBy);
    }
    if (
      saved?.folderGroupDepth === "path" ||
      saved?.folderGroupDepth === "branch"
    ) {
      setFolderGroupDepth(saved.folderGroupDepth);
    }
    setExpandedNbIds(
      saved?.expandedNbIds && typeof saved.expandedNbIds === "object"
        ? saved.expandedNbIds
        : {},
    );
    setDrillNotebookId(null);
    setPreviewNotebookId(null);
    setSelectedSpaceId(null);
    setSelectedFacetKey(null);
    setInlineEditorNoteId(null);
    setInlineQuery("");
    setFocusedRowKey(null);
    setMobilePane("rail");
  }, [splitScopeKey]);

  // Clear preview/editor only when the user actually changes lens (not on mount)
  useEffect(() => {
    if (prevLensRef.current === lens) return;
    prevLensRef.current = lens;
    setSelectedFacetKey(null);
    setSelectedSpaceId(null);
    setPreviewNotebookId(null);
    setInlineEditorNoteId(null);
  }, [lens]);

  // Persist current scope's Split navigation state device-locally
  useEffect(() => {
    saveSplitNavSnapshot<NotesSplitNavSnapshot>(
      NOTES_SPLIT_NAV_MEMORY_KEY,
      splitScopeKey,
      {
        drillNotebookId,
        previewNotebookId,
        selectedSpaceId,
        selectedFacetKey,
        inlineEditorNoteId,
        expandedNbIds,
        lens,
        rightLayout,
        rightGroupBy,
        rightThenBy,
        folderGroupDepth,
      },
    );
  }, [
    splitScopeKey,
    drillNotebookId,
    previewNotebookId,
    selectedSpaceId,
    selectedFacetKey,
    inlineEditorNoteId,
    expandedNbIds,
    lens,
    rightLayout,
    rightGroupBy,
    rightThenBy,
    folderGroupDepth,
  ]);

  useEffect(() => {
    if (!draggingNoteId) setDragHoverTarget(null);
  }, [draggingNoteId]);

  const handleSetDensity = (next: SplitPaneDensity) => {
    setDensity(next);
    try {
      localStorage.setItem(SPLIT_DENSITY_STORAGE_KEY, next);
    } catch {
      // ignore
    }
  };

  const handleSetLens = (next: SplitLensMode) => {
    setLens(next);
    try {
      localStorage.setItem(SPLIT_LENS_STORAGE_KEY, next);
    } catch {
      // ignore
    }
  };

  const handleSetRightLayout = (next: SplitRightLayout) => {
    setRightLayout(next);
    try {
      localStorage.setItem(SPLIT_RIGHT_LAYOUT_KEY, next);
    } catch {
      // ignore
    }
  };

  const handleSetRightGroupBy = (next: SplitRightGroupBy) => {
    setRightGroupBy(next);
    setGroupMenuOpen(false);
    try {
      localStorage.setItem(SPLIT_RIGHT_GROUP_KEY, next);
    } catch {
      // ignore
    }
  };

  const handleSetRightThenBy = (next: SplitRightGroupBy) => {
    setRightThenBy(next);
    setGroupMenuOpen(false);
    try {
      localStorage.setItem(SPLIT_RIGHT_THEN_BY_KEY, next);
    } catch {
      // ignore
    }
  };

  const handleSetFolderGroupDepth = (next: SplitFolderGroupDepth) => {
    setFolderGroupDepth(next);
    try {
      localStorage.setItem(SPLIT_RIGHT_FOLDER_DEPTH_KEY, next);
    } catch {
      // ignore
    }
  };

  const startResize = (e: React.PointerEvent) => {
    if (!isDesktop) return;
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const startWidth = paneWidth;
    setIsResizing(true);
    const prevUserSelect = document.body.style.userSelect;
    const prevCursor = document.body.style.cursor;
    document.body.style.userSelect = "none";
    document.body.style.cursor = "col-resize";

    let latest = startWidth;
    const onMove = (ev: PointerEvent) => {
      latest = Math.max(
        MIN_SPLIT_WIDTH,
        Math.min(MAX_SPLIT_WIDTH, Math.round(startWidth + (ev.clientX - startX))),
      );
      setPaneWidth(latest);
    };
    const onUp = () => {
      setIsResizing(false);
      document.body.style.userSelect = prevUserSelect;
      document.body.style.cursor = prevCursor;
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      try {
        localStorage.setItem(SPLIT_WIDTH_STORAGE_KEY, String(latest));
      } catch {
        // ignore
      }
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  // --- Root & Drilled Notebook Resolution ---
  const sidebarRootNotebookId =
    scopeKind === "notebook" && activeNotebook ? activeNotebook.id : null;
  const currentDrillId = drillNotebookId ?? sidebarRootNotebookId;
  const effectiveContainerId = previewNotebookId ?? currentDrillId;
  const currentContainerNb = effectiveContainerId
    ? notebookMap.get(effectiveContainerId) ?? null
    : null;
  const activeSpaceObj = useMemo(
    () =>
      selectedSpaceId
        ? spaces.find((sp) => sp.id === selectedSpaceId) ?? null
        : null,
    [spaces, selectedSpaceId],
  );

  const rootNotebooks = useMemo(
    () => notebooks.filter((nb) => !nb.parentId || !notebookMap.has(nb.parentId)),
    [notebooks, notebookMap],
  );

  const scopeTitle =
    scopeKind === "all"
      ? "All Notes"
      : scopeKind === "unfiled"
        ? "Unfiled"
        : scopeKind === "pinned"
          ? "Pinned"
          : scopeKind === "book_notes"
            ? "Book Notes"
            : scopeKind === "list_notes"
              ? "List Notes"
              : scopeKind === "archive"
                ? "Archive"
                : activeNotebook?.name || "Notes";

  const smartViewBaseNotes = useMemo(() => {
    if (sidebarRootNotebookId) {
      const descIds = getNotebookDescendantIds(sidebarRootNotebookId, notebooks);
      descIds.add(sidebarRootNotebookId);
      return allActiveNotes.filter(
        (n) => !n.archived && n.notebookId && descIds.has(n.notebookId),
      );
    }
    return notes;
  }, [sidebarRootNotebookId, notebooks, allActiveNotes, notes]);

  const queryNorm = inlineQuery.trim().toLowerCase();
  const rightQueryNorm = rightQuery.trim().toLowerCase();
  const matchesNoteText = (n: Entry, needle: string): boolean => {
    if (!needle) return true;
    const titleMatch = (n.title || "").toLowerCase().includes(needle);
    const tagMatch = (n.tags || []).some((t) =>
      t.toLowerCase().includes(needle),
    );
    const bodyMatch = getNotePreviewText(n, noteBodiesMap)
      .toLowerCase()
      .includes(needle);
    return titleMatch || tagMatch || bodyMatch;
  };
  const matchesQueryNote = (n: Entry): boolean => matchesNoteText(n, queryNorm);
  const matchesRightQueryNote = (n: Entry): boolean =>
    matchesNoteText(n, rightQueryNorm);

  const getSubtreeNoteCount = useMemo(() => {
    const cache = new Map<string, number>();
    return (nbId: string): number => {
      const hit = cache.get(nbId);
      if (hit !== undefined) return hit;
      const descIds = getNotebookDescendantIds(nbId, notebooks);
      descIds.add(nbId);
      const source = sidebarRootNotebookId ? allActiveNotes : smartViewBaseNotes;
      let count = 0;
      for (const n of source) {
        if (!n.archived && n.notebookId && descIds.has(n.notebookId)) count += 1;
      }
      cache.set(nbId, count);
      return count;
    };
  }, [notebooks, sidebarRootNotebookId, allActiveNotes, smartViewBaseNotes]);

  const isNotebookSmartView =
    !sidebarRootNotebookId &&
    scopeKind !== "unfiled" &&
    scopeKind !== "archive";
  const hasSpacesForSmartView =
    isNotebookSmartView && spaces.length > 0 && !currentDrillId && !activeSpaceObj;

  const effectiveLens: SplitLensMode = useMemo(() => {
    if (lens === "none") return "subnotebook";
    if (lens !== "auto") return lens;
    if (currentDrillId || activeSpaceObj) return "subnotebook";
    if (hasSpacesForSmartView) return "space";
    return "subnotebook";
  }, [lens, currentDrillId, activeSpaceObj, hasSpacesForSmartView]);

  // Helper to flatten nested notebook rows cleanly inside the left rail
  const nestedNotebookRows = useMemo<LeftNavRow[]>(() => {
    if (effectiveLens !== "subnotebook") return [];
    let startNodes: NoteNotebook[] = [];
    if (currentDrillId) {
      startNodes = notebookChildrenMap.get(currentDrillId) || [];
    } else if (activeSpaceObj) {
      const set = new Set(activeSpaceObj.notebookIds);
      startNodes = notebooks.filter(
        (nb) => set.has(nb.id) && (!nb.parentId || !set.has(nb.parentId)),
      );
    } else if (!sidebarRootNotebookId && scopeKind !== "unfiled") {
      startNodes = rootNotebooks;
    }

    const out: LeftNavRow[] = [];
    const seen = new Set<string>();

    const matchesNbOrDesc = (nb: NoteNotebook): boolean => {
      if (!queryNorm) return true;
      if (nb.name.toLowerCase().includes(queryNorm)) return true;
      const kids = notebookChildrenMap.get(nb.id) || [];
      return kids.some(matchesNbOrDesc);
    };

    const visit = (nb: NoteNotebook, depth: number) => {
      if (seen.has(nb.id)) return;
      seen.add(nb.id);
      if (!matchesNbOrDesc(nb)) return;
      const count = getSubtreeNoteCount(nb.id);
      if (!queryNorm && !sidebarRootNotebookId && !currentDrillId && count === 0) {
        return;
      }
      const kids = notebookChildrenMap.get(nb.id) || [];
      const visibleKids = queryNorm
        ? kids.filter(matchesNbOrDesc)
        : !sidebarRootNotebookId && !currentDrillId
          ? kids.filter((k) => getSubtreeNoteCount(k.id) > 0)
          : kids;
      const hasChildren = visibleKids.length > 0;
      const isExpanded = Boolean(expandedNbIds[nb.id]) || (Boolean(queryNorm) && hasChildren);
      out.push({
        kind: "notebook",
        key: `nb:${nb.id}`,
        nb,
        depth,
        hasChildren,
        isExpanded,
        noteCount: count,
      });
    };

    for (const node of startNodes) {
      visit(node, 0);
    }
    return out;
  }, [
    effectiveLens,
    currentDrillId,
    activeSpaceObj,
    sidebarRootNotebookId,
    scopeKind,
    notebooks,
    rootNotebooks,
    notebookChildrenMap,
    queryNorm,
    expandedNbIds,
    getSubtreeNoteCount,
  ]);

  // All notes inside current drilled scope (used for facet counts & root preview)
  const levelAllNotes = useMemo(() => {
    if (currentDrillId) {
      if (!includeNested) {
        return allActiveNotes.filter(
          (n) => !n.archived && n.notebookId === currentDrillId,
        );
      }
      const descIds = getNotebookDescendantIds(currentDrillId, notebooks);
      descIds.add(currentDrillId);
      return allActiveNotes.filter(
        (n) => !n.archived && n.notebookId && descIds.has(n.notebookId),
      );
    }
    if (activeSpaceObj) {
      const allowed = new Set<string>();
      for (const nbId of activeSpaceObj.notebookIds) {
        allowed.add(nbId);
        if (includeNested) {
          getNotebookDescendantIds(nbId, notebooks).forEach((d) =>
            allowed.add(d),
          );
        }
      }
      return smartViewBaseNotes.filter(
        (n) => n.notebookId && allowed.has(n.notebookId),
      );
    }
    return smartViewBaseNotes;
  }, [
    currentDrillId,
    includeNested,
    activeSpaceObj,
    notebooks,
    allActiveNotes,
    smartViewBaseNotes,
  ]);

  const facetGroups = useMemo<FacetGroupItem[]>(() => {
    if (effectiveLens === "space") {
      const out: FacetGroupItem[] = [];
      for (const sp of spaces) {
        const allowed = new Set<string>();
        for (const nbId of sp.notebookIds) {
          allowed.add(nbId);
          getNotebookDescendantIds(nbId, notebooks).forEach((d) =>
            allowed.add(d),
          );
        }
        const items = smartViewBaseNotes.filter(
          (n) => n.notebookId && allowed.has(n.notebookId),
        );
        if (items.length === 0 && !queryNorm) continue;
        if (queryNorm && !sp.name.toLowerCase().includes(queryNorm)) continue;
        out.push({
          key: `space:${sp.id}`,
          label: sp.name,
          items,
          kind: "space",
          iconName: resolveSpaceOrNotebookIcon(sp.icon, "Layers"),
          spaceId: sp.id,
          notebookIds: sp.notebookIds,
        });
      }
      const unfiled = smartViewBaseNotes.filter(
        (n) => !n.notebookId || !notebookMap.has(n.notebookId),
      );
      if (unfiled.length > 0 && (!queryNorm || "unfiled".includes(queryNorm))) {
        out.push({
          key: "space:__unfiled__",
          label: "Unfiled",
          items: unfiled,
          kind: "space",
          iconName: "FileText",
        });
      }
      return out;
    }

    if (effectiveLens === "tag") {
      const map = new Map<string, Entry[]>();
      for (const n of levelAllNotes.filter(matchesQueryNote)) {
        const key = n.tags && n.tags.length > 0 ? `#${n.tags[0]}` : "Untagged";
        const arr = map.get(key) || [];
        arr.push(n);
        map.set(key, arr);
      }
      return Array.from(map.entries())
        .filter(([label]) => !queryNorm || label.toLowerCase().includes(queryNorm))
        .sort(([a], [b]) =>
          a === "Untagged" ? 1 : b === "Untagged" ? -1 : a.localeCompare(b),
        )
        .map(([label, items]) => ({
          key: `tag:${label}`,
          label,
          items,
          kind: "tag" as const,
          tag: label === "Untagged" ? null : label.slice(1),
        }));
    }

    if (effectiveLens === "type") {
      const base = levelAllNotes.filter(matchesQueryNote);
      return (
        [
          { key: "notes", label: "Notes" },
          { key: "books", label: "Book Notes" },
          { key: "lists", label: "List Notes" },
        ] as const
      )
        .map((g) => ({
          key: `type:${g.key}`,
          label: g.label,
          typeKey: g.key,
          kind: "type" as const,
          items: base.filter((n) => getNoteTypeKey(n) === g.key),
        }))
        .filter(
          (g) =>
            g.items.length > 0 &&
            (!queryNorm || g.label.toLowerCase().includes(queryNorm)),
        );
    }

    if (effectiveLens === "updated") {
      const map = new Map<string, Entry[]>();
      for (const n of levelAllNotes.filter(matchesQueryNote)) {
        const dayKey = toLocalDateKey(n.updatedAt || n.createdAt);
        const arr = map.get(dayKey) || [];
        arr.push(n);
        map.set(dayKey, arr);
      }
      return Array.from(map.entries())
        .sort(([a], [b]) => b.localeCompare(a))
        .map(([dayKey, items]) => ({
          key: `updated:${dayKey}`,
          label: formatCompactDayHeading(dayKey),
          items,
          kind: "updated" as const,
        }));
    }

    if (effectiveLens === "pinned") {
      const base = levelAllNotes.filter(matchesQueryNote);
      return [
        {
          key: "pinned:true",
          label: "Pinned",
          items: base.filter((n) => Boolean(n.pinned)),
          kind: "pinned" as const,
          pinnedValue: true,
        },
        {
          key: "pinned:false",
          label: "Unpinned",
          items: base.filter((n) => !n.pinned),
          kind: "pinned" as const,
          pinnedValue: false,
        },
      ].filter((g) => g.items.length > 0);
    }

    return [];
  }, [
    effectiveLens,
    spaces,
    notebooks,
    smartViewBaseNotes,
    notebookMap,
    levelAllNotes,
    queryNorm,
    noteBodiesMap,
  ]);

  const activeFacet = useMemo(
    () =>
      selectedFacetKey
        ? facetGroups.find((f) => f.key === selectedFacetKey) ?? null
        : null,
    [facetGroups, selectedFacetKey],
  );

  // Notes shown in the Right Canvas Overview (Grid or Table) — decoupled from left-pane search
  const rightPaneNotes = useMemo<Entry[]>(() => {
    let base: Entry[];
    if (selectedFacetKey) {
      if (selectedFacetKey === "space:__unfiled__") {
        base = smartViewBaseNotes.filter(
          (n) => !n.notebookId || !notebookMap.has(n.notebookId),
        );
      } else if (selectedFacetKey.startsWith("space:")) {
        const spId = selectedFacetKey.slice("space:".length);
        const sp = spaces.find((s) => s.id === spId);
        if (sp) {
          const allowed = new Set<string>();
          for (const nbId of sp.notebookIds) {
            allowed.add(nbId);
            getNotebookDescendantIds(nbId, notebooks).forEach((d) =>
              allowed.add(d),
            );
          }
          base = smartViewBaseNotes.filter(
            (n) => n.notebookId && allowed.has(n.notebookId),
          );
        } else {
          base = levelAllNotes;
        }
      } else if (selectedFacetKey.startsWith("tag:")) {
        const label = selectedFacetKey.slice("tag:".length);
        base = levelAllNotes.filter((n) => {
          const key = n.tags && n.tags.length > 0 ? `#${n.tags[0]}` : "Untagged";
          return key === label;
        });
      } else if (selectedFacetKey.startsWith("type:")) {
        const typeKey = selectedFacetKey.slice("type:".length);
        base = levelAllNotes.filter((n) => getNoteTypeKey(n) === typeKey);
      } else if (selectedFacetKey.startsWith("updated:")) {
        const dayKey = selectedFacetKey.slice("updated:".length);
        base = levelAllNotes.filter(
          (n) => toLocalDateKey(n.updatedAt || n.createdAt) === dayKey,
        );
      } else if (selectedFacetKey === "pinned:true") {
        base = levelAllNotes.filter((n) => Boolean(n.pinned));
      } else if (selectedFacetKey === "pinned:false") {
        base = levelAllNotes.filter((n) => !n.pinned);
      } else {
        base = levelAllNotes;
      }
    } else if (previewNotebookId) {
      const source = sidebarRootNotebookId ? allActiveNotes : smartViewBaseNotes;
      if (!includeNested) {
        base = source.filter(
          (n) => !n.archived && n.notebookId === previewNotebookId,
        );
      } else {
        const descIds = getNotebookDescendantIds(previewNotebookId, notebooks);
        descIds.add(previewNotebookId);
        base = source.filter(
          (n) => !n.archived && n.notebookId && descIds.has(n.notebookId),
        );
      }
    } else {
      base = levelAllNotes;
    }
    if (!rightQueryNorm) return base;
    return base.filter(matchesRightQueryNote);
  }, [
    selectedFacetKey,
    spaces,
    notebookMap,
    previewNotebookId,
    includeNested,
    notebooks,
    sidebarRootNotebookId,
    allActiveNotes,
    smartViewBaseNotes,
    levelAllNotes,
    rightQueryNorm,
    noteBodiesMap,
  ]);

  // Right Canvas collapsible grouping sections
  const rightSections = useMemo(() => {
    type RightSubGroup = {
      key: string;
      label: string;
      items: Entry[];
    };
    type RightSection = {
      key: string;
      label: string;
      pathParts?: string[];
      hideHeader?: boolean;
      items: Entry[];
      subGroups: RightSubGroup[];
      hasSubGroups: boolean;
    };

    const effectiveSubBy: SplitRightGroupBy =
      rightGroupBy === "none" ||
      rightThenBy === "none" ||
      rightThenBy === "auto" ||
      (rightThenBy === rightGroupBy && rightThenBy !== "notebook") ||
      (rightGroupBy === "auto" && rightThenBy === "type")
        ? "none"
        : rightThenBy;

    const buildSubGroups = (
      secItems: Entry[],
      by: SplitRightGroupBy,
    ): RightSubGroup[] => {
      if (by === "none" || by === "auto" || secItems.length === 0) return [];
      const map = new Map<string, { label: string; items: Entry[] }>();
      const push = (k: string, label: string, n: Entry) => {
        const curr = map.get(k) || { label, items: [] };
        curr.items.push(n);
        map.set(k, curr);
      };
      for (const n of secItems) {
        if (by === "notebook") {
          const nb = n.notebookId ? notebookMap.get(n.notebookId) : null;
          push(nb ? nb.id : "__unfiled__", nb ? nb.name : "Unfiled", n);
        } else if (by === "type") {
          const tk = getNoteTypeKey(n);
          const lbl =
            tk === "books" ? "Book Notes" : tk === "lists" ? "List Notes" : "Notes";
          push(tk, lbl, n);
        } else if (by === "tag") {
          const lbl = n.tags && n.tags.length > 0 ? `#${n.tags[0]}` : "Untagged";
          push(lbl, lbl, n);
        } else if (by === "pinned") {
          push(n.pinned ? "true" : "false", n.pinned ? "Pinned" : "Unpinned", n);
        } else if (by === "updated") {
          const dk = toLocalDateKey(n.updatedAt || n.createdAt);
          push(dk, formatCompactDayHeading(dk), n);
        }
      }
      const entries = Array.from(map.entries());
      if (by === "updated") {
        entries.sort(([a], [b]) => b.localeCompare(a));
      } else if (by === "pinned") {
        entries.sort(([a], [b]) => (a === "true" ? -1 : b === "true" ? 1 : 0));
      } else if (by === "type") {
        const ord: Record<string, number> = { notes: 0, books: 1, lists: 2 };
        entries.sort(([a], [b]) => (ord[a] ?? 9) - (ord[b] ?? 9));
      } else {
        entries.sort(([ak, a], [bk, b]) =>
          ak === "__unfiled__" || ak === "Untagged"
            ? 1
            : bk === "__unfiled__" || bk === "Untagged"
              ? -1
              : a.label.localeCompare(b.label),
        );
      }
      return entries.map(([k, g]) => ({
        key: `${by}:${k}`,
        label: g.label,
        items: g.items,
      }));
    };

    const attachSubGroups = (
      primary: Array<{
        key: string;
        label: string;
        pathParts?: string[];
        hideHeader?: boolean;
        items: Entry[];
      }>,
    ): RightSection[] =>
      primary.map((sec) => {
        if (effectiveSubBy === "none") {
          return { ...sec, subGroups: [], hasSubGroups: false };
        }
        const subGroups = buildSubGroups(sec.items, effectiveSubBy);
        return {
          ...sec,
          subGroups,
          hasSubGroups: subGroups.length > 0,
        };
      });

    if (rightGroupBy === "none") {
      return attachSubGroups([
        { key: "flat", label: "", items: rightPaneNotes },
      ]);
    }

    if (rightGroupBy === "auto") {
      const regular = rightPaneNotes.filter(
        (n) => !n.bookLink && (n.listItemLinks || []).length === 0,
      );
      const books = rightPaneNotes.filter((n) => Boolean(n.bookLink));
      const lists = rightPaneNotes.filter(
        (n) => !n.bookLink && (n.listItemLinks || []).length > 0,
      );
      const groups = [
        { key: "notes", label: "Notes", items: regular },
        { key: "books", label: "Book Notes", items: books },
        { key: "lists", label: "List Notes", items: lists },
      ].filter((g) => g.items.length > 0);
      if (groups.length <= 1) {
        return attachSubGroups([
          { key: "flat", label: "", items: rightPaneNotes },
        ]);
      }
      return attachSubGroups(groups);
    }

    if (rightGroupBy === "notebook") {
      // Direct scope: shelf already lists child notebooks, so show headerless Direct Items
      if (!includeNested && !selectedFacetKey) {
        return attachSubGroups([
          {
            key: "direct:flat",
            label: "",
            hideHeader: true,
            items: rightPaneNotes,
          },
        ]);
      }

      const scopeAnchorId = previewNotebookId ?? currentDrillId ?? null;
      const scopeAnchorNb = scopeAnchorId
        ? (notebookMap.get(scopeAnchorId) ?? null)
        : null;

      const childrenMap = new Map<string, NoteNotebook[]>();
      for (const nb of notebooks) {
        const pid =
          nb.parentId && notebookMap.has(nb.parentId) ? nb.parentId : "__root__";
        const arr = childrenMap.get(pid) || [];
        arr.push(nb);
        childrenMap.set(pid, arr);
      }
      childrenMap.forEach((arr) =>
        arr.sort((a, b) => a.name.localeCompare(b.name)),
      );

      const getDirectChildBranchId = (
        nbId: string | null | undefined,
        anchorId: string,
      ): string | null => {
        if (!nbId) return null;
        const guard = new Set<string>();
        let curr = notebookMap.get(nbId) ?? null;
        while (curr && !guard.has(curr.id)) {
          guard.add(curr.id);
          if (curr.parentId === anchorId) return curr.id;
          if (!curr.parentId) return null;
          curr = notebookMap.get(curr.parentId) ?? null;
        }
        return null;
      };

      // Branch Only mode: immediate 1st-level branches with grandchildren rolled up
      if (folderGroupDepth === "branch" && scopeAnchorNb) {
        const anchorChildren = childrenMap.get(scopeAnchorNb.id) || [];
        const byBranch = new Map<string, Entry[]>();
        const unfiled: Entry[] = [];
        for (const n of rightPaneNotes) {
          if (n.notebookId === scopeAnchorNb.id) {
            const arr = byBranch.get("__direct__") || [];
            arr.push(n);
            byBranch.set("__direct__", arr);
            continue;
          }
          const branch = getDirectChildBranchId(n.notebookId, scopeAnchorNb.id);
          if (branch) {
            const arr = byBranch.get(branch) || [];
            arr.push(n);
            byBranch.set(branch, arr);
          } else {
            unfiled.push(n);
          }
        }
        const groups: Array<{
          key: string;
          label: string;
          pathParts?: string[];
          items: Entry[];
        }> = [];
        const directArr = byBranch.get("__direct__") || [];
        if (directArr.length > 0) {
          groups.push({
            key: `nb:${scopeAnchorNb.id}`,
            label: "Direct Items",
            items: directArr,
          });
        }
        for (const child of anchorChildren) {
          const arr = byBranch.get(child.id) || [];
          if (arr.length > 0) {
            groups.push({
              key: `nb:${child.id}`,
              label: child.name,
              items: arr,
            });
          }
        }
        if (unfiled.length > 0) {
          groups.push({
            key: "nb:__unfiled__",
            label: "Unfiled",
            items: unfiled,
          });
        }
        return attachSubGroups(groups);
      }

      // Full Path mode (Option A): each panel holds ONLY notes directly inside
      // that notebook, in DFS tree order with relative breadcrumb headers.
      const itemsByNbId = new Map<string, Entry[]>();
      for (const n of rightPaneNotes) {
        const nb = n.notebookId ? notebookMap.get(n.notebookId) : null;
        const key = nb ? nb.id : "__unfiled__";
        const arr = itemsByNbId.get(key) || [];
        arr.push(n);
        itemsByNbId.set(key, arr);
      }

      const rawGroups: Array<{
        key: string;
        label: string;
        pathParts?: string[];
        items: Entry[];
      }> = [];
      const visited = new Set<string>();

      const buildRelativePath = (nbId: string): string[] => {
        const parts: string[] = [];
        const guard = new Set<string>();
        let curr = notebookMap.get(nbId) ?? null;
        while (curr && !guard.has(curr.id)) {
          guard.add(curr.id);
          if (scopeAnchorNb && curr.id === scopeAnchorNb.id) break;
          parts.unshift(curr.name);
          if (!curr.parentId) break;
          curr = notebookMap.get(curr.parentId) ?? null;
        }
        return parts;
      };

      const walkDescendants = (parentId: string, prefixParts: string[]) => {
        const children = childrenMap.get(parentId) || [];
        for (const child of children) {
          if (visited.has(child.id)) continue;
          const nextParts = [...prefixParts, child.name];
          const arr = itemsByNbId.get(child.id) || [];
          if (arr.length > 0) {
            visited.add(child.id);
            rawGroups.push({
              key: `nb:${child.id}`,
              label: nextParts.join(" › "),
              pathParts: nextParts,
              items: arr,
            });
          }
          walkDescendants(child.id, nextParts);
        }
      };

      if (scopeAnchorNb) {
        const directArr = itemsByNbId.get(scopeAnchorNb.id) || [];
        if (directArr.length > 0) {
          visited.add(scopeAnchorNb.id);
          rawGroups.push({
            key: `nb:${scopeAnchorNb.id}`,
            label: "Direct Items",
            items: directArr,
          });
        }
        walkDescendants(scopeAnchorNb.id, []);
      } else {
        walkDescendants("__root__", []);
      }

      const leftovers = Array.from(itemsByNbId.entries())
        .filter(([k]) => !visited.has(k))
        .map(([k, arr]) => {
          if (k === "__unfiled__") {
            return {
              key: "nb:__unfiled__",
              label: "Unfiled",
              pathParts: undefined as string[] | undefined,
              items: arr,
            };
          }
          const parts = buildRelativePath(k);
          const fallbackLabel = notebookMap.get(k)?.name ?? "Unfiled";
          return {
            key: `nb:${k}`,
            label: parts.length > 0 ? parts.join(" › ") : fallbackLabel,
            pathParts: parts.length > 0 ? parts : undefined,
            items: arr,
          };
        })
        .sort((a, b) =>
          a.key === "nb:__unfiled__"
            ? 1
            : b.key === "nb:__unfiled__"
              ? -1
              : a.label.localeCompare(b.label),
        );

      rawGroups.push(...leftovers);
      return attachSubGroups(rawGroups);
    }

    if (rightGroupBy === "type") {
      const regular = rightPaneNotes.filter((n) => getNoteTypeKey(n) === "notes");
      const books = rightPaneNotes.filter((n) => getNoteTypeKey(n) === "books");
      const lists = rightPaneNotes.filter((n) => getNoteTypeKey(n) === "lists");
      return attachSubGroups(
        [
          { key: "type:notes", label: "Notes", items: regular },
          { key: "type:books", label: "Book Notes", items: books },
          { key: "type:lists", label: "List Notes", items: lists },
        ].filter((g) => g.items.length > 0),
      );
    }

    if (rightGroupBy === "tag") {
      const map = new Map<string, Entry[]>();
      for (const n of rightPaneNotes) {
        const label = n.tags && n.tags.length > 0 ? `#${n.tags[0]}` : "Untagged";
        const arr = map.get(label) || [];
        arr.push(n);
        map.set(label, arr);
      }
      return attachSubGroups(
        Array.from(map.entries())
          .sort(([a], [b]) =>
            a === "Untagged" ? 1 : b === "Untagged" ? -1 : a.localeCompare(b),
          )
          .map(([label, items]) => ({ key: `tag:${label}`, label, items })),
      );
    }

    if (rightGroupBy === "pinned") {
      return attachSubGroups(
        [
          {
            key: "pin:true",
            label: "Pinned",
            items: rightPaneNotes.filter((n) => Boolean(n.pinned)),
          },
          {
            key: "pin:false",
            label: "Unpinned",
            items: rightPaneNotes.filter((n) => !n.pinned),
          },
        ].filter((g) => g.items.length > 0),
      );
    }

    // updated
    const map = new Map<string, Entry[]>();
    for (const n of rightPaneNotes) {
      const dayKey = toLocalDateKey(n.updatedAt || n.createdAt);
      const arr = map.get(dayKey) || [];
      arr.push(n);
      map.set(dayKey, arr);
    }
    return attachSubGroups(
      Array.from(map.entries())
        .sort(([a], [b]) => b.localeCompare(a))
        .map(([dayKey, items]) => ({
          key: `upd:${dayKey}`,
          label: formatCompactDayHeading(dayKey),
          items,
        })),
    );
  }, [
    rightPaneNotes,
    rightGroupBy,
    rightThenBy,
    folderGroupDepth,
    includeNested,
    selectedFacetKey,
    previewNotebookId,
    currentDrillId,
    notebooks,
    notebookMap,
  ]);

  // Inline Editor active note (ONLY opened explicitly via Edit button!)
  const activeEditorNote = useMemo(() => {
    if (!inlineEditorNoteId) return null;
    return (
      rightPaneNotes.find((n) => n.id === inlineEditorNoteId) ??
      allActiveNotes.find((n) => !n.archived && n.id === inlineEditorNoteId) ??
      null
    );
  }, [inlineEditorNoteId, rightPaneNotes, allActiveNotes]);

  const activeSubPages = useMemo(
    () =>
      activeEditorNote
        ? allActiveNotes.filter(
            (n) => !n.archived && n.parentId === activeEditorNote.id,
          )
        : [],
    [activeEditorNote, allActiveNotes],
  );

  const activeNotebookChain = useMemo(
    () =>
      activeEditorNote?.notebookId
        ? getNotebookAncestorChain(activeEditorNote.notebookId, notebookMap)
        : [],
    [activeEditorNote, notebookMap],
  );

  // Build Breadcrumb trail (shown ONLY when drilled deeper or when an item is open in inline Editor!)
  const localDrillTrail = useMemo<NoteNotebook[]>(() => {
    const targetId = previewNotebookId ?? drillNotebookId;
    if (!targetId) return [];
    const target = notebookMap.get(targetId);
    if (!target) return [];
    const chain = getNotebookAncestorChain(target.id, notebookMap);
    const full = [...chain, target];
    if (sidebarRootNotebookId) {
      const rootIdx = full.findIndex((nb) => nb.id === sidebarRootNotebookId);
      if (rootIdx >= 0) return full.slice(rootIdx + 1);
    }
    return full;
  }, [previewNotebookId, drillNotebookId, notebookMap, sidebarRootNotebookId]);

  const parentAncestors = useMemo<NoteNotebook[]>(() => {
    if (!sidebarRootNotebookId) return [];
    return getNotebookAncestorChain(sidebarRootNotebookId, notebookMap);
  }, [sidebarRootNotebookId, notebookMap]);

  const isDrilledDeeper =
    drillNotebookId !== null ||
    selectedSpaceId !== null ||
    previewNotebookId !== null ||
    selectedFacetKey !== null;
  const showBreadcrumbBar =
    isDrilledDeeper || parentAncestors.length > 0 || Boolean(activeEditorNote);

  const handleCloseEditor = () => {
    setInlineEditorNoteId(null);
    setMobilePane("overview");
  };

  const handleStepBack = () => {
    if (activeEditorNote) {
      handleCloseEditor();
      return;
    }
    if (selectedFacetKey) {
      setSelectedFacetKey(null);
      return;
    }
    if (previewNotebookId) {
      setPreviewNotebookId(null);
      return;
    }
    if (drillNotebookId) {
      const curr = notebookMap.get(drillNotebookId);
      const parentId = curr?.parentId ?? null;
      if (parentId && parentId === sidebarRootNotebookId) {
        setDrillNotebookId(null);
      } else if (parentId && notebookMap.has(parentId)) {
        if (activeSpaceObj && !activeSpaceObj.notebookIds.includes(parentId)) {
          setDrillNotebookId(null);
        } else {
          setDrillNotebookId(parentId);
        }
      } else {
        setDrillNotebookId(null);
      }
      setFocusedRowKey(null);
      return;
    }
    if (selectedSpaceId) {
      setSelectedSpaceId(null);
      setFocusedRowKey(null);
      return;
    }
    if (sidebarRootNotebookId) {
      const currRoot = notebookMap.get(sidebarRootNotebookId);
      const parentId = currRoot?.parentId ?? null;
      if (parentId && notebookMap.has(parentId)) {
        onSwitchNotebookScope(parentId);
      } else {
        onSwitchNotebookScope(null);
      }
    }
  };

  const handleDrillIntoNotebook = (nbId: string) => {
    setPreviewNotebookId(null);
    setSelectedFacetKey(null);
    setInlineEditorNoteId(null);
    setFocusedRowKey(null);
    setInlineQuery("");
    setMobilePane("overview");
    if (nbId === sidebarRootNotebookId) {
      setDrillNotebookId(null);
      return;
    }
    setDrillNotebookId(null);
    onSwitchNotebookScope(nbId);
  };

  const handleDrillIntoSpace = (spaceId: string) => {
    setSelectedSpaceId(spaceId);
    setDrillNotebookId(null);
    setPreviewNotebookId(null);
    setSelectedFacetKey(null);
    setInlineEditorNoteId(null);
    setFocusedRowKey(null);
    setInlineQuery("");
    setMobilePane("overview");
  };

  const handleOpenInlineEditor = (noteId: string) => {
    onSelectNote(noteId);
    setInlineEditorNoteId(noteId);
    setMobilePane("editor");
  };

  // Flat navigable row list for keyboard navigation
  const leftNavRows = useMemo<LeftNavRow[]>(() => {
    const rows: LeftNavRow[] = [
      {
        kind: "all",
        key: "scope:root",
        label: currentContainerNb && drillNotebookId ? currentContainerNb.name : activeSpaceObj?.name || scopeTitle,
        count: levelAllNotes.length,
      },
    ];
    if (effectiveLens === "subnotebook") {
      rows.push(...nestedNotebookRows);
    } else {
      for (const facet of facetGroups) {
        rows.push({ kind: "facet", key: facet.key, facet });
      }
    }
    return rows;
  }, [
    effectiveLens,
    nestedNotebookRows,
    facetGroups,
    currentContainerNb,
    drillNotebookId,
    activeSpaceObj,
    scopeTitle,
    levelAllNotes.length,
  ]);

  const handleWorkspaceKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const tag = (e.target as HTMLElement)?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    if ((e.target as HTMLElement)?.isContentEditable) return;

    if (e.key === "Escape") {
      if (activeEditorNote) {
        e.preventDefault();
        handleCloseEditor();
        return;
      }
      if (isDrilledDeeper) {
        e.preventDefault();
        handleStepBack();
        return;
      }
    }

    if (e.key === "Backspace" || e.key === "ArrowLeft") {
      if (focusedRowKey?.startsWith("nb:")) {
        const nbId = focusedRowKey.slice(3);
        if (expandedNbIds[nbId]) {
          e.preventDefault();
          setExpandedNbIds((prev) => ({ ...prev, [nbId]: false }));
          return;
        }
      }
      if ((isDrilledDeeper || parentAncestors.length > 0) && !activeEditorNote) {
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
      if (target.kind === "all") {
        setPreviewNotebookId(null);
        setSelectedFacetKey(null);
        setInlineEditorNoteId(null);
      } else if (target.kind === "notebook") {
        setPreviewNotebookId(target.nb.id);
        setSelectedFacetKey(null);
        setInlineEditorNoteId(null);
      } else if (target.kind === "facet") {
        setSelectedFacetKey(target.facet.key);
        setPreviewNotebookId(null);
        setInlineEditorNoteId(null);
      }
      return;
    }

    if (e.key === "Enter" || e.key === "ArrowRight") {
      if (!focusedRowKey) return;
      const target = leftNavRows.find((r) => r.key === focusedRowKey);
      if (!target) return;
      e.preventDefault();
      if (target.kind === "notebook") {
        if (e.key === "ArrowRight" && target.hasChildren && !target.isExpanded) {
          setExpandedNbIds((prev) => ({ ...prev, [target.nb.id]: true }));
        } else {
          handleDrillIntoNotebook(target.nb.id);
        }
      } else if (target.kind === "facet" && target.facet.kind === "space" && target.facet.spaceId) {
        handleDrillIntoSpace(target.facet.spaceId);
      }
    }
  };

  // Drag-and-drop helpers
  const hasNoteDragMime = (e: React.DragEvent): boolean =>
    e.dataTransfer.types.includes(NOTE_ID_MIME) ||
    e.dataTransfer.types.includes(NOTE_IDS_MIME) ||
    Boolean(draggingNoteId);

  const getDraggedNoteIds = (e: React.DragEvent): string[] => {
    try {
      const rawMulti = e.dataTransfer.getData(NOTE_IDS_MIME);
      if (rawMulti) {
        const parsed = JSON.parse(rawMulti);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed.filter((id): id is string => typeof id === "string");
        }
      }
    } catch {
      // ignore
    }
    const single =
      e.dataTransfer.getData(NOTE_ID_MIME) ||
      activeDragNoteIdRef?.current ||
      draggingNoteId;
    return single ? [single] : [];
  };

  const handleDropOnNotebook = (e: React.DragEvent, nbId: string | null) => {
    const ids = getDraggedNoteIds(e);
    setDragHoverTarget(null);
    onClearDragStates?.();
    if (ids.length === 0 || !onDropNotesOnNotebook) return;
    e.preventDefault();
    onDropNotesOnNotebook(ids, nbId);
  };

  const handleDropOnFacet = (e: React.DragEvent, facet: FacetGroupItem) => {
    const ids = getDraggedNoteIds(e);
    setDragHoverTarget(null);
    onClearDragStates?.();
    if (ids.length === 0) return;
    e.preventDefault();
    if (facet.tag !== undefined && onDropNotesOnTag) {
      onDropNotesOnTag(ids, facet.tag);
    } else if (facet.pinnedValue !== undefined && onDropNotesOnPinned) {
      onDropNotesOnPinned(ids, facet.pinnedValue);
    }
  };

  const isCompact = density === "compact";
  const activeGroupMeta =
    GROUP_BY_OPTIONS.find((g) => g.id === rightGroupBy) || GROUP_BY_OPTIONS[0];

  const renderFacetIcon = (facet: FacetGroupItem) => {
    if (facet.kind === "space") {
      return (
        <DynamicIcon
          name={facet.iconName || "Layers"}
          className="w-3.5 h-3.5 shrink-0"
          style={{ color: "var(--accent)" }}
        />
      );
    }
    if (facet.kind === "type") {
      if (facet.typeKey === "books")
        return (
          <BookOpen
            className="w-3.5 h-3.5 shrink-0"
            style={{ color: "var(--text-muted)" }}
          />
        );
      if (facet.typeKey === "lists")
        return (
          <List
            className="w-3.5 h-3.5 shrink-0"
            style={{ color: "var(--text-muted)" }}
          />
        );
      return (
        <FileText
          className="w-3.5 h-3.5 shrink-0"
          style={{ color: "var(--text-muted)" }}
        />
      );
    }
    if (facet.kind === "tag") {
      return (
        <Tag
          className="w-3.5 h-3.5 shrink-0"
          style={{ color: "var(--text-muted)" }}
        />
      );
    }
    if (facet.kind === "pinned") {
      return (
        <Pin
          className="w-3.5 h-3.5 shrink-0"
          style={{
            color: facet.pinnedValue ? "var(--accent)" : "var(--text-muted)",
          }}
        />
      );
    }
    return (
      <Calendar
        className="w-3.5 h-3.5 shrink-0"
        style={{ color: "var(--text-muted)" }}
      />
    );
  };

  return (
    <div
      tabIndex={-1}
      onKeyDown={handleWorkspaceKeyDown}
      className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden focus:outline-none"
      style={{ backgroundColor: "var(--bg-canvas)" }}
    >
      {/* ================= LEFT PANE (Unified Single Row + Clean Container Tree) ================= */}
      <div
        aria-label="Folders and grouping rail"
        className={`${
          mobilePane === "rail" ? "flex" : "hidden"
        } md:flex w-full shrink-0 flex-1 md:flex-none min-h-0 flex-col md:border-r relative`}
        style={{
          backgroundColor: "var(--bg-sidebar)",
          borderColor: "var(--border-subtle)",
          width: isDesktop ? `${paneWidth}px` : undefined,
        }}
      >
        {/* Unified Single Top Toolbar Row: Options | Search | Folder+ | + */}
        <div
          className="relative shrink-0 h-10 px-2 border-b flex items-center gap-1.5"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          {/* Options Popover Trigger */}
          <div ref={displayRef} className="relative shrink-0">
            <button
              type="button"
              onClick={() => setDisplayOpen((o) => !o)}
              aria-haspopup="dialog"
              aria-expanded={displayOpen}
              title="Rail lens & density options"
              aria-label="Split display options"
              className="h-7 w-7 rounded-md border inline-flex items-center justify-center cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
              style={{
                backgroundColor:
                  displayOpen || lens !== "auto" || isCompact
                    ? "var(--accent-soft)"
                    : "var(--bg-surface)",
                borderColor:
                  displayOpen || lens !== "auto" || isCompact
                    ? "var(--accent)"
                    : "var(--border-subtle)",
                color:
                  displayOpen || lens !== "auto" || isCompact
                    ? "var(--accent)"
                    : "var(--text-secondary)",
              }}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
            </button>

            {displayOpen && (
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
                      const active = lens === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            handleSetLens(opt.id);
                            setDisplayOpen(false);
                          }}
                          className="w-full px-2 py-1.5 rounded-lg flex items-center justify-between gap-2 text-left cursor-pointer hover:bg-[var(--bg-surface-subtle)]"
                          style={{
                            backgroundColor: active
                              ? "var(--accent-soft)"
                              : "transparent",
                          }}
                        >
                          <span className="min-w-0">
                            <span
                              className="block text-[11px] font-medium leading-tight"
                              style={{
                                color: active
                                  ? "var(--accent)"
                                  : "var(--text-primary)",
                              }}
                            >
                              {opt.label}
                            </span>
                            <span
                              className="block text-[10px] leading-tight"
                              style={{ color: "var(--text-muted)" }}
                            >
                              {opt.hint}
                            </span>
                          </span>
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
                          onClick={() => handleSetDensity(d)}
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
              value={inlineQuery}
              onChange={(e) => setInlineQuery(e.target.value)}
              placeholder="Search folders..."
              aria-label="Search folders in left pane"
              className="flex-1 min-w-0 bg-transparent text-xs outline-none placeholder:opacity-65"
              style={{ color: "var(--text-primary)" }}
            />
            {inlineQuery && (
              <button
                type="button"
                onClick={() => setInlineQuery("")}
                aria-label="Clear folder search"
                className="opacity-70 hover:opacity-100 cursor-pointer shrink-0"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          {/* Side-by-side Folder+ and + buttons */}
          {scopeKind !== "archive" && (
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => onCreateSubNotebook(effectiveContainerId)}
                title="New sub-notebook"
                aria-label="New sub-notebook"
                className="h-7 w-7 rounded-md border inline-flex items-center justify-center shrink-0 cursor-pointer hover:bg-[var(--bg-surface-hover)] transition-colors"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-secondary)",
                }}
              >
                <FolderPlus className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() =>
                  onCreateNote({
                    notebookId: effectiveContainerId,
                    parentId: null,
                  })
                }
                title="New note"
                aria-label="New note"
                className="h-7 w-7 rounded-md inline-flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-fg)",
                }}
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Left Rail Body: Overview + Divider + Flat Direct Children / Groups */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-1.5 space-y-0.5">
          {/* Top Overview Row */}
          {(() => {
            const isRootActive =
              !previewNotebookId && !selectedFacetKey;
            const rootDropActive = dragHoverTarget === "scope:root";
            return (
              <button
                ref={(el) => {
                  rowRefs.current["scope:root"] = el;
                }}
                type="button"
                onClick={() => {
                  setFocusedRowKey("scope:root");
                  setPreviewNotebookId(null);
                  setSelectedFacetKey(null);
                  setInlineEditorNoteId(null);
                  setMobilePane("overview");
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setRowContextMenu({ kind: "root", x: e.clientX, y: e.clientY });
                }}
                onDragOver={(e) => {
                  if (!onDropNotesOnNotebook || !hasNoteDragMime(e)) return;
                  e.preventDefault();
                  setDragHoverTarget("scope:root");
                }}
                onDragLeave={() => {
                  if (dragHoverTarget === "scope:root") setDragHoverTarget(null);
                }}
                onDrop={(e) => handleDropOnNotebook(e, currentDrillId)}
                className={`relative w-full px-2 ${
                  isCompact ? "py-1.5" : "py-2"
                } rounded-lg flex items-center justify-between gap-2 text-left cursor-pointer transition-colors hover:bg-[var(--bg-surface-subtle)]`}
                style={{
                  backgroundColor: rootDropActive
                    ? "var(--accent-soft)"
                    : "transparent",
                  outline: rootDropActive
                    ? "1.5px solid var(--accent)"
                    : "none",
                }}
              >
                <span className="min-w-0 flex items-center gap-2">
                  <Home
                    className="w-3.5 h-3.5 shrink-0"
                    style={{
                      color: isRootActive ? "var(--accent)" : "var(--text-muted)",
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
                  {levelAllNotes.length}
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
              {effectiveLens === "subnotebook" ? "Sub-notebooks" : "Groups"}
            </span>
            {effectiveLens === "subnotebook" && scopeKind !== "archive" && (
              <button
                type="button"
                onClick={() => onCreateSubNotebook(effectiveContainerId)}
                title="New sub-notebook"
                aria-label="New sub-notebook"
                className="h-4 w-4 rounded inline-flex items-center justify-center shrink-0 cursor-pointer hover:bg-[var(--bg-surface-hover)] transition-colors"
                style={{ color: "var(--text-muted)" }}
              >
                <Plus className="w-3 h-3" />
              </button>
            )}
          </div>

          {/* Flat Direct Sub-Notebook Rows */}
          {effectiveLens === "subnotebook" &&
            nestedNotebookRows.map((row) => {
              if (row.kind !== "notebook") return null;
              const { nb, hasChildren, isExpanded, noteCount } = row;
              const isSelected = previewNotebookId === nb.id;
              const focused = focusedRowKey === row.key;
              const dropActive = dragHoverTarget === row.key;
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
                    setPreviewNotebookId(nb.id);
                    setSelectedFacetKey(null);
                    setInlineEditorNoteId(null);
                    setMobilePane("overview");
                  }}
                  onDoubleClick={() => handleDrillIntoNotebook(nb.id)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setRowContextMenu({
                      kind: "notebook",
                      nb,
                      hasChildren,
                      isExpanded,
                      x: e.clientX,
                      y: e.clientY,
                    });
                  }}
                  onDragOver={(e) => {
                    if (!onDropNotesOnNotebook || !hasNoteDragMime(e)) return;
                    e.preventDefault();
                    setDragHoverTarget(row.key);
                  }}
                  onDragLeave={() => {
                    if (dragHoverTarget === row.key) setDragHoverTarget(null);
                  }}
                  onDrop={(e) => handleDropOnNotebook(e, nb.id)}
                  className={`group relative w-full px-2 ${
                    isCompact ? "py-1.5" : "py-2"
                  } rounded-lg flex items-center justify-between gap-2 text-left cursor-pointer transition-colors hover:bg-[var(--bg-surface-subtle)]`}
                  style={{
                    backgroundColor: dropActive
                      ? "var(--accent-soft)"
                      : !isSelected && focused
                        ? "var(--bg-surface-subtle)"
                        : "transparent",
                    outline: dropActive
                      ? "1.5px solid var(--accent)"
                      : "none",
                  }}
                >
                  <div className="min-w-0 flex items-center gap-2 flex-1">
                    <DynamicIcon
                      name={resolveNotebookIconName(nb.icon)}
                      className="w-3.5 h-3.5 shrink-0"
                      style={{
                        color: isSelected
                          ? "var(--accent)"
                          : nb.color || "var(--accent)",
                      }}
                    />
                    <span
                      className={`text-xs min-w-0 ${
                        isSelected ? "font-semibold" : "font-medium"
                      } ${
                        subNotebookWrapTitle
                          ? "line-clamp-2 leading-snug"
                          : "truncate"
                      }`}
                      style={{
                        color: isSelected
                          ? "var(--accent)"
                          : "var(--text-primary)",
                      }}
                    >
                      {nb.name}
                    </span>
                  </div>
                  <span className="flex items-center gap-1 shrink-0">
                    <span
                      className="text-[11px] font-mono tabular-nums"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {noteCount}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDrillIntoNotebook(nb.id);
                      }}
                      aria-label={`Open ${nb.name}`}
                      title={`Open ${nb.name}`}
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

          {/* Facet Group Rows (Spaces, Tag, Type, Updated, Pinned) */}
          {effectiveLens !== "subnotebook" &&
            facetGroups.map((facet) => {
              const active = selectedFacetKey === facet.key;
              const focused = focusedRowKey === facet.key;
              const dropActive = dragHoverTarget === facet.key;
              const canDrop =
                (facet.tag !== undefined && Boolean(onDropNotesOnTag)) ||
                (facet.pinnedValue !== undefined &&
                  Boolean(onDropNotesOnPinned));
              return (
                <button
                  key={facet.key}
                  ref={(el) => {
                    rowRefs.current[facet.key] = el;
                  }}
                  type="button"
                  onClick={() => {
                    setFocusedRowKey(facet.key);
                    setSelectedFacetKey(facet.key);
                    setPreviewNotebookId(null);
                    setInlineEditorNoteId(null);
                    setMobilePane("overview");
                  }}
                  onDoubleClick={() => {
                    if (facet.kind === "space" && facet.spaceId) {
                      handleDrillIntoSpace(facet.spaceId);
                    }
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setRowContextMenu({
                      kind: "facet",
                      facet,
                      x: e.clientX,
                      y: e.clientY,
                    });
                  }}
                  onDragOver={(e) => {
                    if (!canDrop || !hasNoteDragMime(e)) return;
                    e.preventDefault();
                    setDragHoverTarget(facet.key);
                  }}
                  onDragLeave={() => {
                    if (dragHoverTarget === facet.key) setDragHoverTarget(null);
                  }}
                  onDrop={(e) => handleDropOnFacet(e, facet)}
                  className={`relative w-full px-2 ${
                    isCompact ? "py-1.5" : "py-2"
                  } rounded-lg flex items-center justify-between gap-2 text-left cursor-pointer transition-colors hover:bg-[var(--bg-surface-subtle)]`}
                  style={{
                    backgroundColor: dropActive
                      ? "var(--accent-soft)"
                      : !active && focused
                        ? "var(--bg-surface-subtle)"
                        : "transparent",
                    outline: dropActive
                      ? "1.5px solid var(--accent)"
                      : "none",
                  }}
                >
                  <span className="min-w-0 flex items-center gap-2">
                    {renderFacetIcon(facet)}
                    <span
                      className={`text-xs truncate ${
                        active ? "font-semibold" : "font-medium"
                      }`}
                      style={{
                        color: active ? "var(--accent)" : "var(--text-primary)",
                      }}
                    >
                      {facet.label}
                    </span>
                  </span>
                  <span className="flex items-center gap-1 shrink-0">
                    <span
                      className="text-[11px] font-mono tabular-nums"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {facet.items.length}
                    </span>
                    {facet.kind === "space" && facet.spaceId && (
                      <ChevronRight
                        className="w-3 h-3 opacity-55"
                        style={{ color: "var(--text-muted)" }}
                      />
                    )}
                  </span>
                </button>
              );
            })}

          {effectiveLens === "subnotebook" && nestedNotebookRows.length === 0 && (
            <div
              className="px-3 py-6 text-center text-[11px]"
              style={{ color: "var(--text-muted)" }}
            >
              {queryNorm ? "No matching folders." : "No nested notebooks here."}
            </div>
          )}
          {effectiveLens !== "subnotebook" && facetGroups.length === 0 && (
            <div
              className="px-3 py-6 text-center text-[11px]"
              style={{ color: "var(--text-muted)" }}
            >
              No matching groups.
            </div>
          )}
        </div>

        {/* Draggable Hairline Resize Handle */}
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize Notes Split Pane"
          onPointerDown={startResize}
          onDoubleClick={() => setPaneWidth(DEFAULT_SPLIT_WIDTH)}
          className="hidden md:block absolute right-0 top-0 bottom-0 w-1.5 -mr-0.5 cursor-col-resize z-20 transition-colors hover:bg-[var(--accent)]/40"
          style={{
            backgroundColor: isResizing
              ? "color-mix(in srgb, var(--accent) 55%, transparent)"
              : "transparent",
          }}
        />
      </div>

      {/* ================= RIGHT PANE (Slim Breadcrumb + Overview Grid/Table OR Inline Editor) ================= */}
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
                    onClick={() => onSwitchNotebookScope(anc.id)}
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
                  localDrillTrail.length === 0 &&
                  !activeSpaceObj &&
                  !activeFacet &&
                  !activeEditorNote;
                return (
                  <button
                    type="button"
                    onClick={() => {
                      setDrillNotebookId(null);
                      setPreviewNotebookId(null);
                      setSelectedSpaceId(null);
                      setSelectedFacetKey(null);
                      setInlineEditorNoteId(null);
                    }}
                    aria-label={isRoot ? scopeTitle : undefined}
                    title={scopeTitle}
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
                    {isRoot ? <Home className="w-3.5 h-3.5 shrink-0" /> : scopeTitle}
                  </button>
                );
              })()}
              {activeSpaceObj && (
                <>
                  <ChevronRight className="w-3 h-3 shrink-0 opacity-50" />
                  <button
                    type="button"
                    onClick={() => {
                      setDrillNotebookId(null);
                      setPreviewNotebookId(null);
                      setSelectedFacetKey(null);
                      setInlineEditorNoteId(null);
                    }}
                    title={activeSpaceObj.name}
                    className="cursor-pointer truncate max-w-[120px] shrink min-w-0 whitespace-nowrap transition-colors text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  >
                    {activeSpaceObj.name}
                  </button>
                </>
              )}
              {localDrillTrail.map((anc, idx) => {
                const isLast =
                  idx === localDrillTrail.length - 1 &&
                  !activeFacet &&
                  !activeEditorNote;
                return (
                  <React.Fragment key={anc.id}>
                    <ChevronRight className="w-3 h-3 shrink-0 opacity-50" />
                    <button
                      type="button"
                      onClick={() => {
                        setPreviewNotebookId(anc.id);
                        setSelectedFacetKey(null);
                        setInlineEditorNoteId(null);
                      }}
                      title={anc.name}
                      className={`cursor-pointer truncate whitespace-nowrap min-w-0 transition-colors ${
                        isLast
                          ? "shrink-0 max-w-[200px] text-[var(--text-primary)] font-semibold"
                          : "shrink max-w-[110px] text-[var(--text-muted)] hover:text-[var(--text-primary)] font-normal"
                      }`}
                    >
                      {anc.name}
                    </button>
                  </React.Fragment>
                );
              })}
              {activeFacet && (
                <>
                  <ChevronRight className="w-3 h-3 shrink-0 opacity-50" />
                  <span
                    title={activeFacet.label}
                    className={`truncate whitespace-nowrap min-w-0 ${
                      activeEditorNote ? "shrink max-w-[110px]" : "shrink-0 max-w-[200px]"
                    }`}
                    style={{
                      color: activeEditorNote
                        ? "var(--text-muted)"
                        : "var(--text-primary)",
                      fontWeight: activeEditorNote ? 400 : 600,
                    }}
                  >
                    {activeFacet.label}
                  </span>
                </>
              )}
              {activeEditorNote && (
                <>
                  <ChevronRight className="w-3 h-3 shrink-0 opacity-50" />
                  <span
                    title={activeEditorNote.title || "Untitled Note"}
                    className="font-semibold truncate min-w-0 max-w-[220px] shrink-0"
                    style={{ color: "var(--text-primary)" }}
                  >
                    {activeEditorNote.title || "Untitled Note"}
                  </span>
                </>
              )}
            </nav>
          ) : null;

          return activeEditorNote ? (
          <NoteTabEditor
            key={activeEditorNote.id}
            embedded
            note={activeEditorNote}
            allActiveNotes={allActiveNotes}
            entryBodyMap={noteBodiesMap}
            onHeaderContextMenu={(e) => onNoteContextMenu(activeEditorNote, e)}
            onTogglePinOverride={onTogglePin}
            onRequestMoveNote={onRequestMoveNote}
            onOpenInFullTab={onOpenNote}
            onOpenNoteTab={onOpenNote}
            onJumpToBrowserScope={(scope) => {
              if (scope.kind === "notebook") {
                onSwitchNotebookScope(scope.notebookId);
              } else if (scope.kind === "all") {
                onSwitchNotebookScope(null);
              }
            }}
            onCloseEditor={handleCloseEditor}
          />
        ) : (
          <>
            {/* Controls-Only Overview Header (No redundant title!) */}
            <div
              className="shrink-0 h-10 px-3 sm:px-4 border-b flex items-center justify-between gap-2"
              style={{
                backgroundColor: "var(--bg-sidebar)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <div className="flex items-center gap-2 min-w-0 flex-1 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setMobilePane("rail")}
                  className="md:hidden h-7 px-2 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 shrink-0 cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-secondary)",
                  }}
                  aria-label="Back to folders"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Folders</span>
                </button>
                <div
                  className="hidden md:flex h-7 w-44 lg:w-56 px-2 rounded-md border items-center gap-1.5 shrink-0"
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
                    value={rightQuery}
                    onChange={(e) => setRightQuery(e.target.value)}
                    placeholder="Search notes..."
                    aria-label="Search notes in right pane"
                    className="flex-1 min-w-0 bg-transparent text-xs outline-none placeholder:opacity-65"
                    style={{ color: "var(--text-primary)" }}
                  />
                  {rightQuery && (
                    <button
                      type="button"
                      onClick={() => setRightQuery("")}
                      aria-label="Clear note search"
                      className="opacity-70 hover:opacity-100 cursor-pointer shrink-0"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
                {breadcrumbBar}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {/* Group-By Dropdown */}
                <div ref={groupMenuRef} className="relative">
                  <button
                    type="button"
                    onClick={() => setGroupMenuOpen((v) => !v)}
                    aria-haspopup="menu"
                    aria-expanded={groupMenuOpen}
                    title="Group overview items"
                    className="h-7 px-2 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer hover:bg-[var(--bg-surface-hover)] whitespace-nowrap"
                    style={{
                      backgroundColor:
                        rightGroupBy !== "auto"
                          ? "var(--accent-soft)"
                          : "var(--bg-surface)",
                      borderColor:
                        rightGroupBy !== "auto"
                          ? "var(--accent)"
                          : "var(--border-subtle)",
                      color:
                        rightGroupBy !== "auto"
                          ? "var(--accent)"
                          : "var(--text-secondary)",
                    }}
                  >
                    <Layers className="w-3 h-3 shrink-0" />
                    <span className="hidden sm:inline">{activeGroupMeta.label}</span>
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
                      {GROUP_BY_OPTIONS.map((opt) => {
                        const active = rightGroupBy === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => handleSetRightGroupBy(opt.id)}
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
                      {rightGroupBy === "notebook" && (
                        <>
                          <div
                            className="my-1 border-t"
                            style={{ borderColor: "var(--border-subtle)" }}
                          />
                          <div
                            className="px-2 pt-0.5 pb-1 text-[10px] font-semibold uppercase tracking-wider"
                            style={{ color: "var(--text-muted)" }}
                          >
                            Notebook Depth
                          </div>
                          <div
                            role="group"
                            aria-label="Notebook grouping depth"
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
                                  onClick={() => handleSetFolderGroupDepth(mode.id)}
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
                          {GROUP_BY_OPTIONS.filter((opt) => {
                            if (opt.id === "auto") return false;
                            if (
                              opt.id !== "none" &&
                              opt.id !== "notebook" &&
                              opt.id === rightGroupBy
                            ) {
                              return false;
                            }
                            if (rightGroupBy === "auto" && opt.id === "type") {
                              return false;
                            }
                            return true;
                          }).map((opt) => {
                            const active = rightThenBy === opt.id;
                            return (
                              <button
                                key={`then:${opt.id}`}
                                type="button"
                                onClick={() => handleSetRightThenBy(opt.id)}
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

                {/* Grid / Table Segmented Switcher */}
                <div
                  role="group"
                  aria-label="Overview layout"
                  className="inline-flex items-center h-7 p-0.5 rounded-md border shrink-0"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  {(
                    [
                      { id: "grid", label: "Grid", icon: LayoutGrid },
                      { id: "table", label: "Table", icon: Table2 },
                    ] as const
                  ).map((mode) => {
                    const Icon = mode.icon;
                    const active = rightLayout === mode.id;
                    return (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() => handleSetRightLayout(mode.id)}
                        aria-pressed={active}
                        className="h-6 px-2 rounded text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer transition-colors"
                        style={{
                          backgroundColor: active
                            ? "var(--accent-soft)"
                            : "transparent",
                          color: active ? "var(--accent)" : "var(--text-muted)",
                        }}
                      >
                        <Icon className="w-3 h-3" />
                        <span className="hidden sm:inline">{mode.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {(() => {
              const overviewShelf =
                !selectedFacetKey && renderNotebooksShelfForParent
                  ? renderNotebooksShelfForParent(
                      previewNotebookId ?? currentDrillId ?? null,
                      (nb, opts) => {
                        if (opts?.newTab) {
                          onOpenNotebookInTab?.(nb.id);
                          return;
                        }
                        if ((nb.parentId ?? null) === (currentDrillId ?? null)) {
                          setFocusedRowKey(`nb:${nb.id}`);
                          setPreviewNotebookId(nb.id);
                          setSelectedFacetKey(null);
                          setInlineEditorNoteId(null);
                          setMobilePane("overview");
                          return;
                        }
                        handleDrillIntoNotebook(nb.id);
                      },
                    )
                  : null;

              if (rightPaneNotes.length === 0) {
                return (
                  <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-3 sm:p-4 flex flex-col gap-4">
                    {overviewShelf}
                    <div
                      className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-2 rounded-xl border border-dashed"
                      style={{
                        color: "var(--text-muted)",
                        borderColor: "var(--border-subtle)",
                      }}
                    >
                      <Layers className="w-6 h-6 opacity-40" />
                      <div
                        className="text-sm font-medium"
                        style={{ color: "var(--text-secondary)" }}
                      >
                        {rightQueryNorm ? "No matching notes" : "No notes here yet"}
                      </div>
                      <p className="text-xs max-w-xs">
                        {rightQueryNorm
                          ? "Try clearing the search in this pane."
                          : "Select another folder or create a new note."}
                      </p>
                    </div>
                  </div>
                );
              }

              if (rightLayout === "table") {
                return (
                  <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-3 sm:p-4 space-y-4">
                    {overviewShelf}
                    {rightSections.map((sec) => {
                      const panelTitle =
                        sec.label ||
                        (previewNotebookId
                          ? notebookMap.get(previewNotebookId)?.name
                          : null) ||
                        activeNotebook?.name ||
                        "Notes";
                      const collapsed = Boolean(collapsedRightSections[sec.key]);
                      const handleAddToSection = () => {
                        const targetNotebookId = sec.key.startsWith("nb:")
                          ? sec.key.slice(3)
                          : effectiveContainerId;
                        onCreateNote({
                          notebookId:
                            targetNotebookId === "__unfiled__"
                              ? null
                              : targetNotebookId,
                        });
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
                                  {sec.items.length}
                                </span>
                              </button>
                              {scopeKind !== "archive" && (
                                <button
                                  type="button"
                                  onClick={handleAddToSection}
                                  className="h-6 px-2 rounded-md text-[11px] font-medium inline-flex items-center gap-1 transition-colors hover:bg-[var(--bg-surface-subtle)] cursor-pointer whitespace-nowrap shrink-0"
                                  style={{ color: "var(--text-secondary)" }}
                                >
                                  <Plus className="w-3 h-3" />
                                  <span>Add</span>
                                </button>
                              )}
                            </div>
                          )}
                          {(sec.hideHeader || !collapsed) &&
                            (renderNoteTableRow ? (
                              <div className="overflow-x-auto">
                                {renderNoteTableHeader?.(`split:${sec.key}`)}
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
                                            {sg.items.length}
                                          </span>
                                        </button>
                                        {!sgCollapsed && (
                                          <div
                                            className="divide-y"
                                            style={{ borderColor: "var(--border-subtle)" }}
                                          >
                                            {sg.items.map((note) => (
                                              <div
                                                key={note.id}
                                                onClickCapture={(e) => {
                                                  if (
                                                    (e.target as HTMLElement)?.closest(
                                                      "button, a, input, [role='checkbox']",
                                                    )
                                                  ) {
                                                    return;
                                                  }
                                                  e.preventDefault();
                                                  e.stopPropagation();
                                                  handleOpenInlineEditor(note.id);
                                                }}
                                                onContextMenu={(e) => onNoteContextMenu(note, e)}
                                              >
                                                {renderNoteTableRow(note)}
                                              </div>
                                            ))}
                                          </div>
                                        )}
                                      </div>
                                    );
                                  })
                                ) : (
                                  <div
                                    className="divide-y"
                                    style={{ borderColor: "var(--border-subtle)" }}
                                  >
                                    {sec.items.map((note) => (
                                      <div
                                        key={note.id}
                                        onClickCapture={(e) => {
                                          if (
                                            (e.target as HTMLElement)?.closest(
                                              "button, a, input, [role='checkbox']",
                                            )
                                          ) {
                                            return;
                                          }
                                          e.preventDefault();
                                          e.stopPropagation();
                                          handleOpenInlineEditor(note.id);
                                        }}
                                        onContextMenu={(e) => onNoteContextMenu(note, e)}
                                      >
                                        {renderNoteTableRow(note)}
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>
                            ) : (
                              <div className="divide-y" style={{ borderColor: "var(--border-subtle)" }}>
                                {sec.items.map((note) => {
                                  const nb = note.notebookId
                                    ? notebookMap.get(note.notebookId)
                                    : null;
                                  return (
                                    <div
                                      key={note.id}
                                      draggable
                                      onDragStart={(e) => {
                                        e.dataTransfer.setData(NOTE_ID_MIME, note.id);
                                        if (activeDragNoteIdRef) {
                                          activeDragNoteIdRef.current = note.id;
                                        }
                                      }}
                                      onDragEnd={() => {
                                        if (activeDragNoteIdRef) {
                                          activeDragNoteIdRef.current = null;
                                        }
                                        onClearDragStates?.();
                                      }}
                                      onClick={() => handleOpenInlineEditor(note.id)}
                                      onContextMenu={(e) => onNoteContextMenu(note, e)}
                                      className="group w-full px-4 py-2 flex items-center justify-between gap-3 text-left cursor-pointer transition-colors hover:bg-[var(--bg-surface-subtle)]"
                                    >
                                      <div className="min-w-0 flex items-center gap-2 flex-1">
                                        {showIcon && (
                                          <NotePageIcon
                                            icon={note.icon}
                                            className="w-3.5 h-3.5 shrink-0"
                                          />
                                        )}
                                        <span
                                          className="text-xs font-medium truncate"
                                          style={{ color: "var(--text-primary)" }}
                                        >
                                          {note.title || "Untitled Note"}
                                        </span>
                                        {note.pinned && (
                                          <Pin
                                            className="w-3 h-3 shrink-0"
                                            style={{ color: "var(--accent)" }}
                                          />
                                        )}
                                      </div>
                                      <div className="flex items-center gap-2 shrink-0">
                                        {nb && (
                                          <span
                                            className="hidden sm:inline text-[11px] truncate max-w-[130px]"
                                            style={{ color: "var(--text-muted)" }}
                                          >
                                            {nb.name}
                                          </span>
                                        )}
                                        <span
                                          className="text-[11px] font-mono tabular-nums"
                                          style={{ color: "var(--text-muted)" }}
                                        >
                                          {formatShortDate(note.updatedAt || note.createdAt)}
                                        </span>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            ))}
                        </section>
                      );
                    })}
                  </div>
                );
              }

              return (
                <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-3 sm:p-4 space-y-4">
                  {overviewShelf}
                  {rightSections.map((sec) => {
                    const panelTitle =
                      sec.label ||
                      (previewNotebookId
                        ? notebookMap.get(previewNotebookId)?.name
                        : null) ||
                      activeNotebook?.name ||
                      "Notes";
                    const collapsed = Boolean(collapsedRightSections[sec.key]);
                    const handleAddToSection = () => {
                      const targetNotebookId = sec.key.startsWith("nb:")
                        ? sec.key.slice(3)
                        : effectiveContainerId;
                      onCreateNote({
                        notebookId:
                          targetNotebookId === "__unfiled__"
                            ? null
                            : targetNotebookId,
                      });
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
                                    <React.Fragment key={`${sec.key}-gp-${idx}`}>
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
                                {sec.items.length}
                              </span>
                            </button>
                            {scopeKind !== "archive" && (
                              <button
                                type="button"
                                onClick={handleAddToSection}
                                className="h-6 px-2 rounded-md text-[11px] font-medium inline-flex items-center gap-1 transition-colors hover:bg-[var(--bg-surface-subtle)] cursor-pointer whitespace-nowrap shrink-0"
                                style={{ color: "var(--text-secondary)" }}
                              >
                                <Plus className="w-3 h-3" />
                                <span>Add</span>
                              </button>
                            )}
                          </div>
                        )}

                        {(sec.hideHeader || !collapsed) && (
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
                                        {sg.items.length}
                                      </span>
                                    </button>
                                    {!sgCollapsed && (
                                      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 auto-rows-fr gap-3">
                                        {sg.items.map((note) =>
                                          renderNoteCard ? (
                                            <div
                                              key={note.id}
                                              className="relative group h-full"
                                              onClickCapture={(e) => {
                                                if (
                                                  (e.target as HTMLElement)?.closest("button, a, input")
                                                ) {
                                                  return;
                                                }
                                                e.preventDefault();
                                                e.stopPropagation();
                                                handleOpenInlineEditor(note.id);
                                              }}
                                              onContextMenu={(e) => onNoteContextMenu(note, e)}
                                            >
                                              {renderNoteCard(note)}
                                            </div>
                                          ) : (
                                            <div
                                              key={note.id}
                                              onClick={() => handleOpenInlineEditor(note.id)}
                                              onContextMenu={(e) => onNoteContextMenu(note, e)}
                                              className="relative group h-full p-3 rounded-xl border text-left space-y-1 hover:border-[var(--border-strong)] cursor-pointer"
                                              style={{
                                                backgroundColor: "var(--bg-surface)",
                                                borderColor: "var(--border-subtle)",
                                              }}
                                            >
                                              <div
                                                className="text-xs font-semibold truncate"
                                                style={{ color: "var(--text-primary)" }}
                                              >
                                                {note.title || "Untitled Note"}
                                              </div>
                                            </div>
                                          ),
                                        )}
                                      </div>
                                    )}
                                  </div>
                                );
                              })
                            ) : (
                              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 auto-rows-fr gap-3">
                                {sec.items.map((note) =>
                                  renderNoteCard ? (
                                    <div
                                      key={note.id}
                                      className="relative group h-full"
                                      onClickCapture={(e) => {
                                        if (
                                          (e.target as HTMLElement)?.closest("button, a, input")
                                        ) {
                                          return;
                                        }
                                        e.preventDefault();
                                        e.stopPropagation();
                                        handleOpenInlineEditor(note.id);
                                      }}
                                      onContextMenu={(e) => onNoteContextMenu(note, e)}
                                    >
                                      {renderNoteCard(note)}
                                    </div>
                                  ) : (
                                    <div
                                      key={note.id}
                                      onClick={() => handleOpenInlineEditor(note.id)}
                                      onContextMenu={(e) => onNoteContextMenu(note, e)}
                                      className="relative group h-full p-3 rounded-xl border text-left space-y-1 hover:border-[var(--border-strong)] cursor-pointer"
                                      style={{
                                        backgroundColor: "var(--bg-surface)",
                                        borderColor: "var(--border-subtle)",
                                      }}
                                    >
                                      <div
                                        className="text-xs font-semibold truncate"
                                        style={{ color: "var(--text-primary)" }}
                                      >
                                        {note.title || "Untitled Note"}
                                      </div>
                                    </div>
                                  ),
                                )}
                              </div>
                            )}
                          </div>
                        )}
                      </section>
                    );
                  })}
                </div>
              );
            })()}
          </>
        );
        })()}
      </div>

      {rowContextMenu && (() => {
        const hasActiveFilter = Boolean(previewNotebookId || selectedFacetKey);
        const expandAllParentIds = () => {
          const next: Record<string, boolean> = {};
          notebookChildrenMap.forEach((kids, pid) => {
            if (kids.length > 0) next[pid] = true;
          });
          setExpandedNbIds(next);
        };
        const collapseAllParents = () => setExpandedNbIds({});
        const anyExpanded = Object.values(expandedNbIds).some(Boolean);
        let menuTitle = "Root Scope";
        let menuItems: SplitSidebarContextMenuItem[] = [];

        if (rowContextMenu.kind === "root") {
          menuTitle = "Root Scope";
          menuItems = [
            {
              kind: "action",
              key: "root-new-note",
              label: "New Note Here",
              icon: <Plus className="w-3.5 h-3.5" />,
              onSelect: () => onCreateNote({ notebookId: currentDrillId }),
            },
            {
              kind: "action",
              key: "root-new-child",
              label: "New Sub-notebook",
              icon: <FolderPlus className="w-3.5 h-3.5" />,
              onSelect: () => onCreateSubNotebook(currentDrillId),
            },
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
              onSelect: anyExpanded ? collapseAllParents : expandAllParentIds,
            },
            ...(hasActiveFilter
              ? [
                  {
                    kind: "action" as const,
                    key: "root-clear-filter",
                    label: "Clear Active Filter",
                    icon: <RotateCcw className="w-3.5 h-3.5" />,
                    onSelect: () => {
                      setPreviewNotebookId(null);
                      setSelectedFacetKey(null);
                      setInlineEditorNoteId(null);
                      setMobilePane("overview");
                    },
                  },
                ]
              : []),
          ];
        } else if (rowContextMenu.kind === "notebook") {
          const { nb, hasChildren, isExpanded } = rowContextMenu;
          menuTitle = nb.name;
          menuItems = [
            {
              kind: "action",
              key: "nb-drill",
              label: "Open / Drill Into",
              icon: <FolderOpen className="w-3.5 h-3.5" />,
              onSelect: () => handleDrillIntoNotebook(nb.id),
            },
            ...(onOpenNotebookInTab
              ? [
                  {
                    kind: "action" as const,
                    key: "nb-open-tab",
                    label: "Open in New Tab",
                    icon: <SquareArrowOutUpRight className="w-3.5 h-3.5" />,
                    onSelect: () => onOpenNotebookInTab(nb.id),
                  },
                ]
              : []),
            { kind: "divider", key: "nb-div-1" },
            {
              kind: "action",
              key: "nb-new-note",
              label: "New Note Inside",
              icon: <Plus className="w-3.5 h-3.5" />,
              onSelect: () => onCreateNote({ notebookId: nb.id }),
            },
            {
              kind: "action",
              key: "nb-new-child",
              label: "New Sub-notebook",
              icon: <FolderPlus className="w-3.5 h-3.5" />,
              onSelect: () => onCreateSubNotebook(nb.id),
            },
            ...(hasChildren
              ? [
                  {
                    kind: "action" as const,
                    key: "nb-toggle-expand",
                    label: isExpanded ? "Collapse Children" : "Expand Children",
                    icon: isExpanded ? (
                      <FoldVertical className="w-3.5 h-3.5" />
                    ) : (
                      <UnfoldVertical className="w-3.5 h-3.5" />
                    ),
                    onSelect: () =>
                      setExpandedNbIds((prev) => ({
                        ...prev,
                        [nb.id]: !prev[nb.id],
                      })),
                  },
                ]
              : []),
            { kind: "divider", key: "nb-div-2" },
            {
              kind: "action",
              key: "nb-edit",
              label: "Rename & Appearance…",
              icon: <Pencil className="w-3.5 h-3.5" />,
              onSelect: () => {
                if (onEditNotebook) {
                  onEditNotebook(nb);
                } else if (onNotebookContextMenu) {
                  onNotebookContextMenu(nb, {
                    clientX: rowContextMenu.x,
                    clientY: rowContextMenu.y,
                    preventDefault: () => {},
                  } as React.MouseEvent);
                }
              },
            },
            {
              kind: "action",
              key: "nb-move",
              label: "Move / Nest Under…",
              icon: <FolderInput className="w-3.5 h-3.5" />,
              onSelect: () => {
                if (onEditNotebook) {
                  onEditNotebook(nb);
                } else if (onNotebookContextMenu) {
                  onNotebookContextMenu(nb, {
                    clientX: rowContextMenu.x,
                    clientY: rowContextMenu.y,
                    preventDefault: () => {},
                  } as React.MouseEvent);
                }
              },
            },
            ...(onDeleteNotebook
              ? [
                  { kind: "divider" as const, key: "nb-div-3" },
                  {
                    kind: "action" as const,
                    key: "nb-delete",
                    label: "Delete Notebook…",
                    icon: <Trash2 className="w-3.5 h-3.5" />,
                    danger: true,
                    onSelect: () => onDeleteNotebook(nb),
                  },
                ]
              : []),
          ];
        } else {
          const { facet } = rowContextMenu;
          menuTitle = facet.label;
          const isActiveFacet = selectedFacetKey === facet.key;
          menuItems = [
            {
              kind: "action",
              key: "facet-preview",
              label: "Preview on Right Canvas",
              icon: <Layers className="w-3.5 h-3.5" />,
              onSelect: () => {
                setFocusedRowKey(facet.key);
                setSelectedFacetKey(facet.key);
                setPreviewNotebookId(null);
                setInlineEditorNoteId(null);
                setMobilePane("overview");
              },
            },
            {
              kind: "action",
              key: "facet-new-note",
              label:
                facet.tag
                  ? `New Note Tagged #${facet.tag}`
                  : facet.pinnedValue
                    ? "New Pinned Note"
                    : "New Note Here",
              icon: <Plus className="w-3.5 h-3.5" />,
              onSelect: () =>
                onCreateNote({
                  notebookId: currentDrillId,
                  tags: facet.tag ? [facet.tag] : undefined,
                  pinned: facet.pinnedValue ? true : undefined,
                }),
            },
            ...(facet.kind === "space" && facet.spaceId
              ? [
                  {
                    kind: "action" as const,
                    key: "facet-drill-space",
                    label: "Open / Drill Into Space",
                    icon: <FolderOpen className="w-3.5 h-3.5" />,
                    onSelect: () => handleDrillIntoSpace(facet.spaceId!),
                  },
                ]
              : []),
            { kind: "divider", key: "facet-div-1" },
            {
              kind: "action",
              key: "facet-toggle-collapse",
              label: collapsedRightSections[facet.key]
                ? "Expand Section"
                : "Collapse Section",
              icon: collapsedRightSections[facet.key] ? (
                <UnfoldVertical className="w-3.5 h-3.5" />
              ) : (
                <FoldVertical className="w-3.5 h-3.5" />
              ),
              onSelect: () =>
                setCollapsedRightSections((prev) => ({
                  ...prev,
                  [facet.key]: !prev[facet.key],
                })),
            },
            ...(isActiveFacet || hasActiveFilter
              ? [
                  {
                    kind: "action" as const,
                    key: "facet-clear",
                    label: "Clear Active Filter",
                    icon: <RotateCcw className="w-3.5 h-3.5" />,
                    onSelect: () => {
                      setPreviewNotebookId(null);
                      setSelectedFacetKey(null);
                      setInlineEditorNoteId(null);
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
