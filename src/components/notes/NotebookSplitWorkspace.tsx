import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  BookOpen,
  Calendar,
  ChevronDown,
  ChevronRight,
  ChevronsUpDown,
  FileText,
  FolderOpen,
  FolderPlus,
  Hash,
  Layers,
  LayoutGrid,
  List,
  MoreHorizontal,
  Pin,
  Plus,
  Search,
  Sparkles,
  Tag,
  X,
} from "lucide-react";
import type { Entry, NoteBodyRecord, NoteNotebook } from "../../types";
import { getNoteEffectiveMeta } from "../../lib/notePreviewCache";
import {
  getNotebookAncestorChain,
  getNotebookDescendantIds,
} from "../../lib/noteGraphUtils";
import { resolveSpaceOrNotebookIcon } from "../../lib/noteSpaceUtils";
import { formatCompactDayHeading, toLocalDateKey } from "../../utils/date";
import { DynamicIcon, NotePageIcon } from "../IconLibrary";
import { TruncatedNoteTitle } from "./TruncatedNoteTitle";
import { SplitNoteEditorPane } from "./SplitNoteEditorPane";

const resolveNotebookIconName = (rawIcon?: string): string =>
  resolveSpaceOrNotebookIcon(rawIcon, "BookOpen");

export type SplitPaneDensity = "compact" | "default";
export type NotesSplitGroupBy =
  | "none"
  | "subnotebook"
  | "type"
  | "tag"
  | "updated"
  | "pinned";
export type NotesSplitRightMode = "editor" | "grid";
export type NotesSplitRightGroupBy =
  | "none"
  | "type"
  | "tag"
  | "updated"
  | "pinned";

const SPLIT_WIDTH_STORAGE_KEY = "kanso_notes_split_pane_width_v1";
const SPLIT_DENSITY_STORAGE_KEY = "kanso_notes_split_pane_density_v1";
const SPLIT_GROUP_BY_KEY = "kanso_notes_split_group_by_v1";
const SPLIT_THEN_BY_KEY = "kanso_notes_split_then_by_v1";
const SPLIT_RIGHT_MODE_KEY = "kanso_notes_split_right_mode_v1";
const SPLIT_RIGHT_GROUP_BY_KEY = "kanso_notes_split_right_group_by_v1";
const SPLIT_COLLAPSED_ROWS_KEY = "kanso_notes_split_collapsed_rows_v1";

const DEFAULT_SPLIT_WIDTH = 332;
const MIN_SPLIT_WIDTH = 250;
const MAX_SPLIT_WIDTH = 560;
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

function loadGroupBy(key: string): NotesSplitGroupBy {
  if (typeof localStorage === "undefined") return "none";
  try {
    const raw = localStorage.getItem(key);
    if (
      raw === "subnotebook" ||
      raw === "type" ||
      raw === "tag" ||
      raw === "updated" ||
      raw === "pinned" ||
      raw === "none"
    ) {
      return raw;
    }
    return "none";
  } catch {
    return "none";
  }
}

function loadRightMode(): NotesSplitRightMode {
  if (typeof localStorage === "undefined") return "editor";
  try {
    return localStorage.getItem(SPLIT_RIGHT_MODE_KEY) === "grid"
      ? "grid"
      : "editor";
  } catch {
    return "editor";
  }
}

function loadRightGroupBy(): NotesSplitRightGroupBy {
  if (typeof localStorage === "undefined") return "none";
  try {
    const raw = localStorage.getItem(SPLIT_RIGHT_GROUP_BY_KEY);
    if (
      raw === "type" ||
      raw === "tag" ||
      raw === "updated" ||
      raw === "pinned" ||
      raw === "none"
    ) {
      return raw;
    }
    return "none";
  } catch {
    return "none";
  }
}

function loadCollapsedRows(): Record<string, boolean> {
  if (typeof localStorage === "undefined") return {};
  try {
    const raw = localStorage.getItem(SPLIT_COLLAPSED_ROWS_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    if (parsed && typeof parsed === "object") return parsed;
    return {};
  } catch {
    return {};
  }
}

function getNoteTypeKey(note: Entry): "notes" | "books" | "lists" {
  if (note.bookLink) return "books";
  if ((note.listItemLinks || []).length > 0) return "lists";
  return "notes";
}

function getDirectNotebookBranchId(
  noteNotebookId: string | null | undefined,
  baseNotebookId: string,
  notebookMap: Map<string, NoteNotebook>,
): "__direct__" | string | null {
  if (!noteNotebookId) return null;
  if (noteNotebookId === baseNotebookId) return "__direct__";
  let curr = notebookMap.get(noteNotebookId);
  const seen = new Set<string>();
  while (curr && !seen.has(curr.id)) {
    seen.add(curr.id);
    if (curr.parentId === baseNotebookId) return curr.id;
    if (!curr.parentId) return null;
    curr = notebookMap.get(curr.parentId);
  }
  return null;
}

interface NoteBucket {
  key: string;
  label: string;
  items: Entry[];
  notebookId?: string;
  iconName?: string;
  tag?: string | null; // null = Untagged
  pinnedValue?: boolean;
  typeKey?: "notes" | "books" | "lists";
  isDirect?: boolean;
}

function buildNoteBuckets(
  items: Entry[],
  by: NotesSplitGroupBy,
  opts: {
    baseNotebook: NoteNotebook | null;
    childNotebooks: NoteNotebook[];
    notebookMap: Map<string, NoteNotebook>;
    directLabel?: string;
  },
): NoteBucket[] {
  if (by === "none") return [];

  if (by === "subnotebook") {
    if (opts.baseNotebook) {
      const directItems: Entry[] = [];
      const childMap = new Map<string, Entry[]>();
      for (const n of items) {
        const branch = getDirectNotebookBranchId(
          n.notebookId,
          opts.baseNotebook.id,
          opts.notebookMap,
        );
        if (branch === "__direct__") directItems.push(n);
        else if (branch) {
          const arr = childMap.get(branch) || [];
          arr.push(n);
          childMap.set(branch, arr);
        }
      }
      const out: NoteBucket[] = [];
      if (directItems.length > 0) {
        out.push({
          key: `nb:__direct__:${opts.baseNotebook.id}`,
          label: opts.directLabel || `Direct · ${opts.baseNotebook.name}`,
          notebookId: opts.baseNotebook.id,
          iconName: resolveNotebookIconName(opts.baseNotebook.icon),
          isDirect: true,
          items: directItems,
        });
      }
      for (const child of opts.childNotebooks) {
        out.push({
          key: `nb:${child.id}`,
          label: child.name,
          notebookId: child.id,
          iconName: resolveNotebookIconName(child.icon),
          items: childMap.get(child.id) || [],
        });
      }
      return out;
    }

    // All Notes scope: group by root notebooks
    const childMap = new Map<string, Entry[]>();
    const unfiled: Entry[] = [];
    for (const n of items) {
      if (!n.notebookId || !opts.notebookMap.has(n.notebookId)) {
        unfiled.push(n);
        continue;
      }
      let curr = opts.notebookMap.get(n.notebookId)!;
      const seen = new Set<string>();
      while (curr.parentId && opts.notebookMap.has(curr.parentId) && !seen.has(curr.id)) {
        seen.add(curr.id);
        curr = opts.notebookMap.get(curr.parentId)!;
      }
      const arr = childMap.get(curr.id) || [];
      arr.push(n);
      childMap.set(curr.id, arr);
    }
    const out: NoteBucket[] = opts.childNotebooks.map((nb) => ({
      key: `nb:${nb.id}`,
      label: nb.name,
      notebookId: nb.id,
      iconName: resolveNotebookIconName(nb.icon),
      items: childMap.get(nb.id) || [],
    }));
    if (unfiled.length > 0) {
      out.push({
        key: "nb:__unfiled__",
        label: "Unfiled",
        isDirect: true,
        items: unfiled,
      });
    }
    return out;
  }

  if (by === "type") {
    const groups: Array<{
      key: "notes" | "books" | "lists";
      label: string;
    }> = [
      { key: "notes", label: "Notes" },
      { key: "books", label: "Book Notes" },
      { key: "lists", label: "List Notes" },
    ];
    return groups
      .map((g) => ({
        key: `type:${g.key}`,
        label: g.label,
        typeKey: g.key,
        items: items.filter((n) => getNoteTypeKey(n) === g.key),
      }))
      .filter((g) => g.items.length > 0);
  }

  if (by === "pinned") {
    const pinned = items.filter((n) => Boolean(n.pinned));
    const unpinned = items.filter((n) => !n.pinned);
    return [
      {
        key: "pinned:true",
        label: "Pinned",
        pinnedValue: true,
        items: pinned,
      },
      {
        key: "pinned:false",
        label: "Unpinned",
        pinnedValue: false,
        items: unpinned,
      },
    ];
  }

  if (by === "updated") {
    const map = new Map<string, Entry[]>();
    for (const n of items) {
      const dayKey = toLocalDateKey(n.updatedAt || n.createdAt);
      const arr = map.get(dayKey) || [];
      arr.push(n);
      map.set(dayKey, arr);
    }
    return Array.from(map.entries())
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([dayKey, arr]) => ({
        key: `updated:${dayKey}`,
        label: formatCompactDayHeading(dayKey),
        items: arr,
      }));
  }

  // by === "tag"
  const map = new Map<string, Entry[]>();
  for (const n of items) {
    const primary = n.tags && n.tags.length > 0 ? `#${n.tags[0]}` : "Untagged";
    const arr = map.get(primary) || [];
    arr.push(n);
    map.set(primary, arr);
  }
  return Array.from(map.entries())
    .sort(([a], [b]) =>
      a === "Untagged" ? 1 : b === "Untagged" ? -1 : a.localeCompare(b),
    )
    .map(([label, arr]) => ({
      key: `tag:${label}`,
      label,
      tag: label === "Untagged" ? null : label.slice(1),
      items: arr,
    }));
}

const GROUP_OPTIONS: Array<{ id: NotesSplitGroupBy; label: string }> = [
  { id: "none", label: "None" },
  { id: "subnotebook", label: "Sub-notebook" },
  { id: "type", label: "Type" },
  { id: "tag", label: "Tag" },
  { id: "updated", label: "Updated" },
  { id: "pinned", label: "Pinned" },
];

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
  onCreateNote: (options?: {
    notebookId?: string | null;
    parentId?: string | null;
  }) => void;
  onCreateSubNotebook: (parentId: string | null) => void;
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
}

export const NotebookSplitWorkspace: React.FC<NotebookSplitWorkspaceProps> = ({
  scopeKind,
  activeNotebookId,
  activeNotebook,
  notebooks,
  notebookMap,
  notebookChildrenMap,
  notebookStatsMap,
  notes,
  allActiveNotes,
  noteBodiesMap,
  selectedNoteId,
  includeNested,
  onToggleIncludeNested,
  showIcon,
  wrapTitle,
  subNotebookWrapTitle,
  connectionsOpen,
  draggingNoteId = null,
  activeDragNoteIdRef,
  onSelectNote,
  onOpenNote,
  onSwitchNotebookScope,
  onCreateNote,
  onCreateSubNotebook,
  onNoteContextMenu,
  onOpenMobileNoteSheet,
  onTogglePin,
  onRequestMoveNote,
  onToggleConnections,
  onNotebookContextMenu,
  onDropNotesOnNotebook,
  onDropNotesOnTag,
  onDropNotesOnPinned,
  onClearDragStates,
  renderNoteCard,
}) => {
  const [paneWidth, setPaneWidth] = useState<number>(() => loadSplitWidth());
  const [density, setDensity] = useState<SplitPaneDensity>(() =>
    loadSplitDensity(),
  );
  const [groupBy, setGroupBy] = useState<NotesSplitGroupBy>(() =>
    loadGroupBy(SPLIT_GROUP_BY_KEY),
  );
  const [thenBy, setThenBy] = useState<NotesSplitGroupBy>(() =>
    loadGroupBy(SPLIT_THEN_BY_KEY),
  );
  const [rightMode, setRightMode] = useState<NotesSplitRightMode>(() =>
    loadRightMode(),
  );
  const [rightGroupBy, setRightGroupBy] = useState<NotesSplitRightGroupBy>(() =>
    loadRightGroupBy(),
  );
  const [collapsedRows, setCollapsedRows] = useState<Record<string, boolean>>(
    () => loadCollapsedRows(),
  );
  const [collapsedGroups, setCollapsedGroups] = useState<
    Record<string, boolean>
  >({});
  const [collapsedRightGroups, setCollapsedRightGroups] = useState<
    Record<string, boolean>
  >({});
  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window !== "undefined" ? window.innerWidth >= 768 : true,
  );
  const [isResizing, setIsResizing] = useState(false);
  const [mobilePane, setMobilePane] = useState<"list" | "editor">("list");
  const [inlineQuery, setInlineQuery] = useState("");
  const [scopePickerOpen, setScopePickerOpen] = useState(false);
  const [scopePickerQuery, setScopePickerQuery] = useState("");
  const [subNbCollapsed, setSubNbCollapsed] = useState(false);
  const [selectedPrimaryKey, setSelectedPrimaryKey] = useState<string>("all");
  const [selectedSecondaryKey, setSelectedSecondaryKey] = useState<
    string | null
  >(null);
  const [dragHoverTarget, setDragHoverTarget] = useState<string | null>(null);
  const scopePickerRef = useRef<HTMLDivElement>(null);
  const rowRefs = useRef<Record<string, HTMLElement | null>>({});

  useEffect(() => {
    if (typeof window === "undefined") return;
    const onResize = () => setIsDesktop(window.innerWidth >= 768);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  useEffect(() => {
    if (!scopePickerOpen) return;
    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      if (
        scopePickerRef.current &&
        !scopePickerRef.current.contains(e.target as Node)
      ) {
        setScopePickerOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setScopePickerOpen(false);
    };
    window.addEventListener("mousedown", onPointerDown);
    window.addEventListener("touchstart", onPointerDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("touchstart", onPointerDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [scopePickerOpen]);

  // Reset transient selection on scope switch
  useEffect(() => {
    setInlineQuery("");
    setScopePickerOpen(false);
    setSelectedPrimaryKey("all");
    setSelectedSecondaryKey(null);
  }, [activeNotebookId, scopeKind]);

  useEffect(() => {
    setSelectedSecondaryKey(null);
  }, [groupBy, thenBy]);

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

  const handleSetGroupBy = (next: NotesSplitGroupBy) => {
    setGroupBy(next);
    setSelectedPrimaryKey("all");
    setSelectedSecondaryKey(null);
    try {
      localStorage.setItem(SPLIT_GROUP_BY_KEY, next);
    } catch {
      // ignore
    }
  };

  const handleSetThenBy = (next: NotesSplitGroupBy) => {
    setThenBy(next);
    setSelectedSecondaryKey(null);
    try {
      localStorage.setItem(SPLIT_THEN_BY_KEY, next);
    } catch {
      // ignore
    }
  };

  const handleSetRightMode = (next: NotesSplitRightMode) => {
    setRightMode(next);
    try {
      localStorage.setItem(SPLIT_RIGHT_MODE_KEY, next);
    } catch {
      // ignore
    }
  };

  const handleSetRightGroupBy = (next: NotesSplitRightGroupBy) => {
    setRightGroupBy(next);
    setCollapsedRightGroups({});
    try {
      localStorage.setItem(SPLIT_RIGHT_GROUP_BY_KEY, next);
    } catch {
      // ignore
    }
  };

  const toggleRowCollapsed = (rowId: string) => {
    setCollapsedRows((prev) => {
      const next = { ...prev, [rowId]: !prev[rowId] };
      try {
        localStorage.setItem(SPLIT_COLLAPSED_ROWS_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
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
      const delta = ev.clientX - startX;
      latest = Math.max(
        MIN_SPLIT_WIDTH,
        Math.min(MAX_SPLIT_WIDTH, Math.round(startWidth + delta)),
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

  const isSingleNotebookView =
    scopeKind === "notebook" && Boolean(activeNotebook);
  const parentNotebook = activeNotebook?.parentId
    ? notebookMap.get(activeNotebook.parentId) ?? null
    : null;
  const rootNotebooks = useMemo(
    () => notebooks.filter((nb) => !nb.parentId || !notebookMap.has(nb.parentId)),
    [notebooks, notebookMap],
  );
  const baseChildNotebooks = useMemo(
    () =>
      isSingleNotebookView && activeNotebook
        ? notebookChildrenMap.get(activeNotebook.id) || []
        : scopeKind === "all"
          ? rootNotebooks
          : [],
    [
      isSingleNotebookView,
      activeNotebook,
      scopeKind,
      notebookChildrenMap,
      rootNotebooks,
    ],
  );
  const hasSubNotebooks = baseChildNotebooks.length > 0;
  const canUseSubNbGroup =
    (isSingleNotebookView && hasSubNotebooks && includeNested) ||
    scopeKind === "all";

  const effectiveGroupBy: NotesSplitGroupBy =
    groupBy === "subnotebook" && !canUseSubNbGroup ? "none" : groupBy;
  const effectiveThenBy: NotesSplitGroupBy =
    effectiveGroupBy === "none"
      ? "none"
      : thenBy === "subnotebook" && !canUseSubNbGroup
        ? "none"
        : thenBy !== "none" &&
            (thenBy !== effectiveGroupBy || thenBy === "subnotebook")
          ? thenBy
          : "none";

  const availablePrimaryOptions = useMemo(
    () =>
      GROUP_OPTIONS.filter(
        (opt) => opt.id !== "subnotebook" || canUseSubNbGroup,
      ),
    [canUseSubNbGroup],
  );
  const availableThenByOptions = useMemo(
    () =>
      GROUP_OPTIONS.filter((opt) => {
        if (opt.id === "none") return true;
        if (opt.id === "subnotebook" && !canUseSubNbGroup) return false;
        if (
          effectiveGroupBy !== "none" &&
          opt.id === effectiveGroupBy &&
          opt.id !== "subnotebook"
        ) {
          return false;
        }
        return true;
      }),
    [canUseSubNbGroup, effectiveGroupBy],
  );

  const directSubNotebooks = useMemo(() => {
    const q = inlineQuery.trim().toLowerCase();
    if (!q) return baseChildNotebooks;
    if (isSingleNotebookView && activeNotebook) {
      const descIds = getNotebookDescendantIds(activeNotebook.id, notebooks);
      return notebooks.filter(
        (nb) => descIds.has(nb.id) && nb.name.toLowerCase().includes(q),
      );
    }
    return baseChildNotebooks.filter((nb) =>
      nb.name.toLowerCase().includes(q),
    );
  }, [
    baseChildNotebooks,
    inlineQuery,
    isSingleNotebookView,
    activeNotebook,
    notebooks,
  ]);

  const filteredSplitNotes = useMemo(() => {
    const q = inlineQuery.trim().toLowerCase();
    if (!q) return notes;
    return notes.filter((n) => {
      const titleMatch = (n.title || "").toLowerCase().includes(q);
      const tagMatch = (n.tags || []).some((t) => t.toLowerCase().includes(q));
      const meta = getNoteEffectiveMeta(n, noteBodiesMap);
      const bodyMatch = (meta.previewText || "").toLowerCase().includes(q);
      return titleMatch || tagMatch || bodyMatch;
    });
  }, [notes, inlineQuery, noteBodiesMap]);

  // Direct Root Notes (notes directly in activeNotebook, or unfiled in All Notes)
  const directRootKey = activeNotebook
    ? `direct_root:${activeNotebook.id}`
    : "direct_root:__all__";
  const directRootNotes = useMemo(() => {
    if (isSingleNotebookView && activeNotebook) {
      return filteredSplitNotes.filter(
        (n) => n.notebookId === activeNotebook.id,
      );
    }
    return filteredSplitNotes.filter(
      (n) => !n.notebookId || !notebookMap.has(n.notebookId),
    );
  }, [isSingleNotebookView, activeNotebook, filteredSplitNotes, notebookMap]);

  const showDirectRootRow =
    (isSingleNotebookView && hasSubNotebooks) ||
    (scopeKind === "all" && notebooks.length > 0);

  // First-tier buckets when effectiveGroupBy !== "none"
  const primaryBuckets = useMemo(() => {
    if (effectiveGroupBy === "none") return [];
    const raw = buildNoteBuckets(filteredSplitNotes, effectiveGroupBy, {
      baseNotebook: isSingleNotebookView ? activeNotebook : null,
      childNotebooks: baseChildNotebooks,
      notebookMap,
    }).filter((b) => !(effectiveGroupBy === "subnotebook" && b.isDirect));

    const q = inlineQuery.trim().toLowerCase();
    if (!q) return raw;
    return raw.filter(
      (b) =>
        b.label.toLowerCase().includes(q) ||
        b.items.some((n) => (n.title || "").toLowerCase().includes(q)),
    );
  }, [
    effectiveGroupBy,
    filteredSplitNotes,
    isSingleNotebookView,
    activeNotebook,
    baseChildNotebooks,
    notebookMap,
    inlineQuery,
  ]);

  // Second-tier buckets for every primary bucket (handles real nested Sub-notebook -> Sub-notebook!)
  const secondaryBucketsByPrimaryKey = useMemo(() => {
    const map = new Map<string, NoteBucket[]>();
    if (effectiveThenBy === "none") return map;

    for (const pb of primaryBuckets) {
      let baseNbForSub: NoteNotebook | null = isSingleNotebookView
        ? activeNotebook
        : null;
      let childrenForSub: NoteNotebook[] = baseChildNotebooks;

      if (effectiveThenBy === "subnotebook" && pb.notebookId) {
        const subNb = notebookMap.get(pb.notebookId) || null;
        if (subNb) {
          baseNbForSub = subNb;
          childrenForSub = notebookChildrenMap.get(subNb.id) || [];
        }
      }

      const raw = buildNoteBuckets(pb.items, effectiveThenBy, {
        baseNotebook: baseNbForSub,
        childNotebooks: childrenForSub,
        notebookMap,
        directLabel:
          effectiveThenBy === "subnotebook" && baseNbForSub
            ? `Direct · ${baseNbForSub.name}`
            : undefined,
      });

      const filtered =
        effectiveThenBy === "subnotebook" && pb.notebookId
          ? raw
          : raw.filter((sb) => sb.items.length > 0);
      map.set(pb.key, filtered);
    }

    return map;
  }, [
    effectiveThenBy,
    primaryBuckets,
    isSingleNotebookView,
    activeNotebook,
    baseChildNotebooks,
    notebookMap,
    notebookChildrenMap,
  ]);

  const activePrimaryBucket = useMemo(() => {
    if (selectedPrimaryKey === "all" || selectedPrimaryKey === directRootKey) {
      return null;
    }
    return primaryBuckets.find((b) => b.key === selectedPrimaryKey) ?? null;
  }, [primaryBuckets, selectedPrimaryKey, directRootKey]);

  const activeSecondaryBucket = useMemo(() => {
    if (!selectedSecondaryKey || !activePrimaryBucket) return null;
    const list = secondaryBucketsByPrimaryKey.get(activePrimaryBucket.key) || [];
    return list.find((b) => b.key === selectedSecondaryKey) ?? null;
  }, [selectedSecondaryKey, activePrimaryBucket, secondaryBucketsByPrimaryKey]);

  // Notes inside the currently selected slice
  const scopedSliceNotes = useMemo(() => {
    if (selectedPrimaryKey === directRootKey) return directRootNotes;
    if (activeSecondaryBucket) return activeSecondaryBucket.items;
    if (activePrimaryBucket) return activePrimaryBucket.items;
    return filteredSplitNotes;
  }, [
    selectedPrimaryKey,
    directRootKey,
    directRootNotes,
    activeSecondaryBucket,
    activePrimaryBucket,
    filteredSplitNotes,
  ]);

  // Right-pane Grid-only grouping
  const rightDisplayGroups = useMemo(() => {
    if (rightGroupBy === "none") {
      return [{ key: "flat", label: "", items: scopedSliceNotes } as NoteBucket];
    }
    const grouped = buildNoteBuckets(scopedSliceNotes, rightGroupBy, {
      baseNotebook: null,
      childNotebooks: [],
      notebookMap,
    }).filter((b) => b.items.length > 0);
    return grouped.length > 0
      ? grouped
      : [{ key: "flat", label: "", items: scopedSliceNotes } as NoteBucket];
  }, [rightGroupBy, scopedSliceNotes, notebookMap]);

  // Flat groups when effectiveGroupBy === "none" (Notes / Book Notes / List Notes)
  const hasRichTypes = useMemo(
    () =>
      scopedSliceNotes.some(
        (n) => Boolean(n.bookLink) || (n.listItemLinks || []).length > 0,
      ),
    [scopedSliceNotes],
  );
  const flatNoteGroups = useMemo(() => {
    if (!hasRichTypes) {
      return [{ key: "all", label: "", icon: FileText, items: scopedSliceNotes }];
    }
    const regular = scopedSliceNotes.filter(
      (n) => !n.bookLink && (n.listItemLinks || []).length === 0,
    );
    const books = scopedSliceNotes.filter((n) => Boolean(n.bookLink));
    const lists = scopedSliceNotes.filter(
      (n) => !n.bookLink && (n.listItemLinks || []).length > 0,
    );
    return [
      { key: "notes", label: "Notes", icon: FileText, items: regular },
      { key: "books", label: "Book Notes", icon: BookOpen, items: books },
      { key: "lists", label: "List Notes", icon: List, items: lists },
    ].filter((g) => g.items.length > 0);
  }, [hasRichTypes, scopedSliceNotes]);

  const subPageCountMap = useMemo(() => {
    const counts = new Map<string, number>();
    for (const n of allActiveNotes) {
      if (!n.archived && n.parentId) {
        counts.set(n.parentId, (counts.get(n.parentId) || 0) + 1);
      }
    }
    return counts;
  }, [allActiveNotes]);

  const activeNote = useMemo(() => {
    if (selectedNoteId) {
      const exact = scopedSliceNotes.find((n) => n.id === selectedNoteId);
      if (exact) return exact;
    }
    return scopedSliceNotes[0] ?? filteredSplitNotes[0] ?? null;
  }, [scopedSliceNotes, filteredSplitNotes, selectedNoteId]);

  const activeSubPages = useMemo(
    () =>
      activeNote
        ? allActiveNotes.filter((n) => !n.archived && n.parentId === activeNote.id)
        : [],
    [activeNote, allActiveNotes],
  );

  const activeNotebookChain = useMemo(
    () =>
      activeNote?.notebookId
        ? getNotebookAncestorChain(activeNote.notebookId, notebookMap)
        : [],
    [activeNote, notebookMap],
  );

  const scopePickerOptions = useMemo(() => {
    const out: Array<{ nb: NoteNotebook; depth: number; pathLabel: string }> = [];
    const visit = (parentId: string | null, depth: number, prefix: string[]) => {
      const children =
        parentId === null
          ? rootNotebooks
          : notebookChildrenMap.get(parentId) || [];
      for (const nb of children) {
        const nextPrefix = [...prefix, nb.name];
        out.push({ nb, depth, pathLabel: nextPrefix.join(" / ") });
        visit(nb.id, depth + 1, nextPrefix);
      }
    };
    visit(null, 0, []);
    const q = scopePickerQuery.trim().toLowerCase();
    if (!q) return out;
    return out.filter(
      (item) =>
        item.nb.name.toLowerCase().includes(q) ||
        item.pathLabel.toLowerCase().includes(q),
    );
  }, [rootNotebooks, notebookChildrenMap, scopePickerQuery]);

  const showNotebookLabelOnRow = !isSingleNotebookView || includeNested;

  // ArrowUp / ArrowDown navigation
  const flatOrderedNoteIds = useMemo(() => {
    if (effectiveGroupBy !== "none") return [];
    const ids: string[] = [];
    for (const g of flatNoteGroups) {
      if (hasRichTypes && collapsedGroups[g.key]) continue;
      for (const n of g.items) ids.push(n.id);
    }
    return ids;
  }, [effectiveGroupBy, flatNoteGroups, hasRichTypes, collapsedGroups]);

  const navigableGroupRows = useMemo(() => {
    if (effectiveGroupBy === "none") return [];
    const out: Array<{
      id: string;
      primaryKey: string;
      secondaryKey: string | null;
    }> = [{ id: "primary:all", primaryKey: "all", secondaryKey: null }];
    if (showDirectRootRow) {
      out.push({
        id: `primary:${directRootKey}`,
        primaryKey: directRootKey,
        secondaryKey: null,
      });
    }
    for (const pb of primaryBuckets) {
      out.push({
        id: `primary:${pb.key}`,
        primaryKey: pb.key,
        secondaryKey: null,
      });
      const children = secondaryBucketsByPrimaryKey.get(pb.key) || [];
      if (children.length > 0 && !collapsedRows[pb.key]) {
        for (const sb of children) {
          out.push({
            id: `sec:${pb.key}:${sb.key}`,
            primaryKey: pb.key,
            secondaryKey: sb.key,
          });
        }
      }
    }
    return out;
  }, [
    effectiveGroupBy,
    showDirectRootRow,
    directRootKey,
    primaryBuckets,
    secondaryBucketsByPrimaryKey,
    collapsedRows,
  ]);

  const handleLeftPaneKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const tag = (e.target as HTMLElement)?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;

    if (effectiveGroupBy !== "none") {
      if (navigableGroupRows.length === 0) return;
      e.preventDefault();
      const idx = navigableGroupRows.findIndex(
        (r) =>
          r.primaryKey === selectedPrimaryKey &&
          r.secondaryKey === selectedSecondaryKey,
      );
      const nextIdx =
        e.key === "ArrowDown"
          ? idx < 0
            ? 0
            : Math.min(navigableGroupRows.length - 1, idx + 1)
          : idx <= 0
            ? 0
            : idx - 1;
      const target = navigableGroupRows[nextIdx];
      if (!target) return;
      setSelectedPrimaryKey(target.primaryKey);
      setSelectedSecondaryKey(target.secondaryKey);
      rowRefs.current[target.id]?.scrollIntoView({ block: "nearest" });
      return;
    }

    if (flatOrderedNoteIds.length === 0) return;
    e.preventDefault();
    const currentId = activeNote?.id ?? null;
    const idx = currentId ? flatOrderedNoteIds.indexOf(currentId) : -1;
    const nextIdx =
      e.key === "ArrowDown"
        ? idx < 0
          ? 0
          : Math.min(flatOrderedNoteIds.length - 1, idx + 1)
        : idx <= 0
          ? 0
          : idx - 1;
    const nextId = flatOrderedNoteIds[nextIdx];
    if (!nextId) return;
    onSelectNote(nextId);
    rowRefs.current[nextId]?.scrollIntoView({ block: "nearest" });
  };

  // Drag-and-drop helpers for notes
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

  const canDropOnBucket = (b: NoteBucket): boolean =>
    Boolean(
      (b.notebookId && onDropNotesOnNotebook) ||
        (b.key === "nb:__unfiled__" && onDropNotesOnNotebook) ||
        (b.tag !== undefined && onDropNotesOnTag) ||
        (b.pinnedValue !== undefined && onDropNotesOnPinned),
    );

  const handleDropOnBucket = (e: React.DragEvent, b: NoteBucket) => {
    const ids = getDraggedNoteIds(e);
    setDragHoverTarget(null);
    onClearDragStates?.();
    if (ids.length === 0) return;
    e.preventDefault();
    if (b.key === "nb:__unfiled__" && onDropNotesOnNotebook) {
      onDropNotesOnNotebook(ids, null);
    } else if (b.notebookId && onDropNotesOnNotebook) {
      onDropNotesOnNotebook(ids, b.notebookId);
    } else if (b.tag !== undefined && onDropNotesOnTag) {
      onDropNotesOnTag(ids, b.tag);
    } else if (b.pinnedValue !== undefined && onDropNotesOnPinned) {
      onDropNotesOnPinned(ids, b.pinnedValue);
    }
  };

  const renderBucketIcon = (b: NoteBucket, sizeClass = "w-3.5 h-3.5") => {
    if (b.notebookId) {
      return (
        <DynamicIcon
          name={b.iconName || "BookOpen"}
          className={`${sizeClass} shrink-0`}
          style={{ color: "var(--accent)" }}
        />
      );
    }
    if (b.typeKey === "books") {
      return (
        <BookOpen
          className={`${sizeClass} shrink-0 opacity-80`}
          style={{ color: "var(--text-muted)" }}
        />
      );
    }
    if (b.typeKey === "lists") {
      return (
        <List
          className={`${sizeClass} shrink-0 opacity-80`}
          style={{ color: "var(--text-muted)" }}
        />
      );
    }
    if (b.pinnedValue !== undefined) {
      return (
        <Pin
          className={`${sizeClass} shrink-0 opacity-80`}
          style={{
            color: b.pinnedValue ? "var(--accent)" : "var(--text-muted)",
          }}
        />
      );
    }
    if (b.tag !== undefined) {
      return (
        <Tag
          className={`${sizeClass} shrink-0 opacity-75`}
          style={{ color: "var(--text-muted)" }}
        />
      );
    }
    return (
      <Calendar
        className={`${sizeClass} shrink-0 opacity-75`}
        style={{ color: "var(--text-muted)" }}
      />
    );
  };

  const scopeLabel = activeNotebook
    ? activeNotebook.name
    : scopeKind === "all"
      ? "All Notes"
      : scopeKind === "pinned"
        ? "Pinned"
        : scopeKind === "book_notes"
          ? "Book Notes"
          : scopeKind === "list_notes"
            ? "List Notes"
            : scopeKind === "archive"
              ? "Archive"
              : "Notes";

  const scopeIcon = activeNotebook
    ? resolveNotebookIconName(activeNotebook.icon)
    : null;
  const isCompact = density === "compact";

  const rightHeaderLabel =
    effectiveGroupBy === "none"
      ? activeNote?.title || scopeLabel
      : selectedPrimaryKey === directRootKey
        ? "Direct Root Notes"
        : activeSecondaryBucket
          ? `${activePrimaryBucket ? activePrimaryBucket.label : scopeLabel} → ${activeSecondaryBucket.label}`
          : activePrimaryBucket
            ? activePrimaryBucket.label
            : "All Notes";

  return (
    <div
      className="flex-1 min-h-0 rounded-xl border overflow-hidden flex flex-col md:flex-row"
      style={{
        backgroundColor: "var(--bg-surface)",
        borderColor: isResizing ? "var(--accent)" : "var(--border-subtle)",
      }}
    >
      {/* Left Pane */}
      <div
        tabIndex={-1}
        onKeyDown={handleLeftPaneKeyDown}
        className={`${
          mobilePane === "list" ? "flex" : "hidden"
        } md:flex w-full shrink-0 flex-1 md:flex-none min-h-0 flex-col md:border-r focus:outline-none relative`}
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
          width: isDesktop ? `${paneWidth}px` : undefined,
        }}
      >
        {/* Sticky Scope Picker + Search/Density + 2 compact Group/Then rows */}
        <div
          className="sticky top-0 z-20 shrink-0 px-2.5 py-2 border-b space-y-1.5"
          style={{
            backgroundColor: "var(--bg-canvas)",
            borderColor: "var(--border-subtle)",
          }}
        >
          {/* Row 1: Scope Picker Dropdown + New Note Button */}
          <div className="flex items-center gap-1.5 relative" ref={scopePickerRef}>
            <button
              type="button"
              onClick={() => {
                setScopePickerQuery("");
                setScopePickerOpen((v) => !v);
              }}
              aria-haspopup="listbox"
              aria-expanded={scopePickerOpen}
              title="Switch notebook scope"
              className="flex-1 min-w-0 h-8 px-2.5 rounded-lg border flex items-center justify-between gap-2 text-left transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-surface-hover)] cursor-pointer"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: scopePickerOpen
                  ? "var(--accent)"
                  : "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
            >
              <span className="flex items-center gap-2 min-w-0 flex-1">
                {scopeIcon ? (
                  <DynamicIcon
                    name={scopeIcon}
                    className="w-3.5 h-3.5 shrink-0"
                    style={{ color: "var(--accent)" }}
                  />
                ) : scopeKind === "all" ? (
                  <FolderOpen
                    className="w-3.5 h-3.5 shrink-0"
                    style={{ color: "var(--accent)" }}
                  />
                ) : (
                  <Sparkles
                    className="w-3.5 h-3.5 shrink-0"
                    style={{ color: "var(--accent)" }}
                  />
                )}
                <span className="text-xs font-semibold truncate">
                  {scopeLabel}
                </span>
              </span>
              <span className="flex items-center gap-1.5 shrink-0">
                <span
                  className="text-[11px] font-mono tabular-nums"
                  style={{ color: "var(--text-muted)" }}
                >
                  {filteredSplitNotes.length}
                </span>
                <ChevronsUpDown
                  className="w-3.5 h-3.5 opacity-70"
                  style={{ color: "var(--text-muted)" }}
                />
              </span>
            </button>

            <button
              type="button"
              onClick={() =>
                onCreateNote({
                  notebookId:
                    activePrimaryBucket?.notebookId ??
                    activeNotebook?.id ??
                    null,
                  parentId: null,
                })
              }
              title="New note in current scope"
              aria-label="New note in current scope"
              className="w-8 h-8 rounded-lg border inline-flex items-center justify-center transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              <Plus className="w-4 h-4" />
            </button>

            {scopePickerOpen && (
              <div
                role="listbox"
                aria-label="Switch notebook"
                className="absolute left-0 right-0 top-[calc(100%+6px)] z-40 rounded-xl border shadow-xl overflow-hidden flex flex-col max-h-[340px]"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--border-strong)",
                }}
              >
                <div
                  className="p-2 border-b flex items-center gap-1.5"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <Search
                    className="w-3.5 h-3.5 shrink-0"
                    style={{ color: "var(--text-muted)" }}
                  />
                  <input
                    type="text"
                    autoFocus
                    value={scopePickerQuery}
                    onChange={(e) => setScopePickerQuery(e.target.value)}
                    placeholder="Jump to notebook..."
                    className="flex-1 min-w-0 bg-transparent text-xs focus:outline-none"
                    style={{ color: "var(--text-primary)" }}
                  />
                  {scopePickerQuery && (
                    <button
                      type="button"
                      onClick={() => setScopePickerQuery("")}
                      className="p-0.5 rounded hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                      style={{ color: "var(--text-muted)" }}
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>

                <div className="overflow-y-auto p-1 space-y-0.5">
                  {!scopePickerQuery.trim() && (
                    <button
                      type="button"
                      onClick={() => {
                        onSwitchNotebookScope(null);
                        setScopePickerOpen(false);
                      }}
                      className="w-full h-8 px-2.5 rounded-lg flex items-center justify-between gap-2 text-xs font-medium cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                      style={{
                        backgroundColor:
                          scopeKind === "all" ? "var(--accent-soft)" : undefined,
                        color:
                          scopeKind === "all"
                            ? "var(--accent)"
                            : "var(--text-primary)",
                      }}
                    >
                      <span className="inline-flex items-center gap-2 truncate">
                        <FolderOpen className="w-3.5 h-3.5 shrink-0" />
                        <span>All Notes</span>
                      </span>
                    </button>
                  )}
                  {scopePickerOptions.length === 0 ? (
                    <div
                      className="px-3 py-4 text-center text-[11px]"
                      style={{ color: "var(--text-muted)" }}
                    >
                      No matching notebooks.
                    </div>
                  ) : (
                    scopePickerOptions.map(({ nb, depth }) => {
                      const active = activeNotebookId === nb.id;
                      const stats = notebookStatsMap.get(nb.id);
                      return (
                        <button
                          key={nb.id}
                          type="button"
                          onClick={() => {
                            onSwitchNotebookScope(nb.id);
                            setScopePickerOpen(false);
                          }}
                          className="w-full min-h-[30px] pr-2.5 py-1 rounded-lg flex items-center justify-between gap-2 text-xs cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                          style={{
                            paddingLeft: `${10 + depth * 14}px`,
                            backgroundColor: active
                              ? "var(--accent-soft)"
                              : undefined,
                            color: active
                              ? "var(--accent)"
                              : "var(--text-primary)",
                          }}
                        >
                          <span className="inline-flex items-center gap-1.5 min-w-0">
                            <DynamicIcon
                              name={resolveNotebookIconName(nb.icon)}
                              className="w-3.5 h-3.5 shrink-0 opacity-85"
                            />
                            <span
                              className={
                                subNotebookWrapTitle
                                  ? "whitespace-normal break-words text-left leading-snug"
                                  : "truncate"
                              }
                            >
                              {nb.name}
                            </span>
                          </span>
                          <span
                            className="text-[10.5px] font-mono tabular-nums shrink-0"
                            style={{ color: "var(--text-muted)" }}
                          >
                            {stats?.totalNotes ?? 0}
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Row 2: Inline Search + Compact/Default density toggle */}
          <div className="flex items-center gap-1.5">
            <div
              className="flex-1 min-w-0 h-7 px-2 rounded-lg border flex items-center gap-1.5"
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
                placeholder="Filter notes & groups…"
                aria-label="Filter notes in split pane"
                className="flex-1 min-w-0 bg-transparent text-[11.5px] focus:outline-none"
                style={{ color: "var(--text-primary)" }}
              />
              {inlineQuery && (
                <button
                  type="button"
                  onClick={() => setInlineQuery("")}
                  aria-label="Clear filter"
                  className="p-0.5 rounded hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                  style={{ color: "var(--text-muted)" }}
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() =>
                handleSetDensity(isCompact ? "default" : "compact")
              }
              title={
                isCompact
                  ? "Switch to Default row density"
                  : "Switch to Compact row density"
              }
              aria-label={`Row density: ${isCompact ? "Compact" : "Default"}`}
              className="h-7 px-2 rounded-lg border text-[10.5px] font-medium shrink-0 cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
              style={{
                backgroundColor: isCompact
                  ? "var(--accent-soft)"
                  : "var(--bg-surface)",
                borderColor: isCompact
                  ? "var(--accent)"
                  : "var(--border-subtle)",
                color: isCompact ? "var(--accent)" : "var(--text-muted)",
              }}
            >
              {isCompact ? "Compact" : "Default"}
            </button>
          </div>

          {/* Row 3: Direct/All + Group dropdown */}
          <div className="flex items-center gap-1.5">
            {isSingleNotebookView && (
              <div
                className="inline-grid grid-cols-2 p-0.5 rounded-lg border shrink-0"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
                role="group"
                aria-label="Note scope depth"
              >
                <button
                  type="button"
                  onClick={() => onToggleIncludeNested(false)}
                  aria-pressed={!includeNested}
                  className="h-6 px-2 rounded text-[10.5px] font-medium cursor-pointer transition-colors"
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
                  onClick={() => onToggleIncludeNested(true)}
                  aria-pressed={includeNested}
                  className="h-6 px-2 rounded text-[10.5px] font-medium cursor-pointer transition-colors"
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
            )}

            <label className="flex-1 min-w-0 flex items-center gap-1.5">
              <span
                className="text-[10.5px] font-medium shrink-0"
                style={{ color: "var(--text-muted)" }}
              >
                Group
              </span>
              <select
                value={effectiveGroupBy}
                onChange={(e) =>
                  handleSetGroupBy(e.target.value as NotesSplitGroupBy)
                }
                aria-label="Group notes by"
                className="flex-1 min-w-0 h-7 px-2 rounded-lg border text-[11.5px] font-medium outline-none cursor-pointer"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              >
                {availablePrimaryOptions.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {/* Row 4: Then By dropdown (visible when Group !== None) */}
          {effectiveGroupBy !== "none" && (
            <label className="flex items-center gap-1.5">
              <span
                className="text-[10.5px] font-medium shrink-0"
                style={{ color: "var(--text-muted)" }}
              >
                Then By
              </span>
              <select
                value={effectiveThenBy}
                onChange={(e) =>
                  handleSetThenBy(e.target.value as NotesSplitGroupBy)
                }
                aria-label="Then group notes by"
                className="flex-1 min-w-0 h-7 px-2 rounded-lg border text-[11.5px] font-medium outline-none cursor-pointer"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              >
                {availableThenByOptions.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>

        {/* Scrollable Left Pane Body */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
          {/* Breadcrumb Back to Parent */}
          {isSingleNotebookView && parentNotebook && (
            <button
              type="button"
              onClick={() => onSwitchNotebookScope(parentNotebook.id)}
              className="w-full px-3 py-1.5 border-b flex items-center gap-1.5 text-[11px] font-medium cursor-pointer hover:bg-[var(--bg-surface-hover)] transition-colors"
              style={{
                borderColor: "var(--border-subtle)",
                color: "var(--text-muted)",
              }}
            >
              <ArrowLeft className="w-3 h-3 shrink-0" />
              <span className="truncate">Back to {parentNotebook.name}</span>
            </button>
          )}

          {/* Collapsible Sub-notebooks Section — hidden when grouped by Sub-notebook */}
          {(isSingleNotebookView || scopeKind === "all") &&
            effectiveGroupBy !== "subnotebook" &&
            (directSubNotebooks.length > 0 || isSingleNotebookView) && (
              <div
                className="border-b"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <div className="px-3 py-1.5 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setSubNbCollapsed((v) => !v)}
                    aria-expanded={!subNbCollapsed}
                    className="inline-flex items-center gap-1 text-[10.5px] font-semibold uppercase tracking-[0.06em] cursor-pointer hover:text-[var(--text-primary)]"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {subNbCollapsed ? (
                      <ChevronRight className="w-3 h-3" />
                    ) : (
                      <ChevronDown className="w-3 h-3" />
                    )}
                    <span>
                      {isSingleNotebookView ? "Sub-notebooks" : "Notebooks"}
                    </span>
                    <span className="font-mono tabular-nums opacity-75">
                      {directSubNotebooks.length}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onCreateSubNotebook(activeNotebook?.id ?? null)
                    }
                    title={
                      isSingleNotebookView
                        ? "New sub-notebook"
                        : "New notebook"
                    }
                    aria-label={
                      isSingleNotebookView
                        ? "New sub-notebook"
                        : "New notebook"
                    }
                    className="h-5 w-5 rounded flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                    style={{ color: "var(--text-muted)" }}
                  >
                    <FolderPlus className="w-3 h-3" />
                  </button>
                </div>

                {!subNbCollapsed && directSubNotebooks.length > 0 && (
                  <div className="px-1.5 pb-1.5 space-y-0.5">
                    {directSubNotebooks.map((nb) => {
                      const stats = notebookStatsMap.get(nb.id);
                      const isDropTarget = dragHoverTarget === `subnb:${nb.id}`;
                      return (
                        <button
                          key={nb.id}
                          type="button"
                          onClick={() => onSwitchNotebookScope(nb.id)}
                          onContextMenu={(e) => {
                            if (onNotebookContextMenu) {
                              e.preventDefault();
                              onNotebookContextMenu(nb, e);
                            }
                          }}
                          onDragOver={
                            onDropNotesOnNotebook
                              ? (e) => {
                                  if (!hasNoteDragMime(e)) return;
                                  e.preventDefault();
                                  e.dataTransfer.dropEffect = "move";
                                  setDragHoverTarget(`subnb:${nb.id}`);
                                }
                              : undefined
                          }
                          onDragLeave={
                            onDropNotesOnNotebook
                              ? () =>
                                  setDragHoverTarget((prev) =>
                                    prev === `subnb:${nb.id}` ? null : prev,
                                  )
                              : undefined
                          }
                          onDrop={
                            onDropNotesOnNotebook
                              ? (e) => {
                                  const ids = getDraggedNoteIds(e);
                                  setDragHoverTarget(null);
                                  onClearDragStates?.();
                                  if (ids.length === 0) return;
                                  e.preventDefault();
                                  onDropNotesOnNotebook(ids, nb.id);
                                }
                              : undefined
                          }
                          className={`w-full px-2 rounded-lg flex items-center justify-between gap-2 text-left transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer ${
                            isCompact ? "py-1" : "py-1.5"
                          } ${isDropTarget ? "ring-2 ring-[var(--accent)]" : ""}`}
                          style={{
                            backgroundColor: isDropTarget
                              ? "var(--accent-soft)"
                              : undefined,
                          }}
                        >
                          <span className="flex items-center gap-2 min-w-0 flex-1">
                            <DynamicIcon
                              name={resolveNotebookIconName(nb.icon)}
                              className="w-3.5 h-3.5 shrink-0"
                              style={{ color: "var(--accent)" }}
                            />
                            <span
                              className={`text-xs font-medium min-w-0 ${
                                subNotebookWrapTitle
                                  ? "whitespace-normal break-words leading-snug"
                                  : "truncate"
                              }`}
                              style={{ color: "var(--text-primary)" }}
                            >
                              {nb.name}
                            </span>
                          </span>
                          <span className="flex items-center gap-1 shrink-0">
                            <span
                              className="text-[10.5px] font-mono tabular-nums"
                              style={{ color: "var(--text-muted)" }}
                            >
                              {stats?.totalNotes ?? 0}
                            </span>
                            <ChevronRight
                              className="w-3 h-3 opacity-45"
                              style={{ color: "var(--text-muted)" }}
                            />
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

          {/* MODE A: 2-tier Group Tree when effectiveGroupBy !== "none" */}
          {effectiveGroupBy !== "none" ? (
            <div className="p-1.5 space-y-0.5">
              {/* All Notes */}
              <button
                ref={(el) => {
                  rowRefs.current["primary:all"] = el;
                }}
                type="button"
                onClick={() => {
                  setSelectedPrimaryKey("all");
                  setSelectedSecondaryKey(null);
                  if (!isDesktop && rightMode === "grid") setMobilePane("editor");
                }}
                className={`group relative w-full px-2.5 rounded-lg flex items-center justify-between gap-2 text-left cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)] ${
                  isCompact ? "py-1.5" : "py-2"
                }`}
                style={{
                  backgroundColor:
                    selectedPrimaryKey === "all" && !selectedSecondaryKey
                      ? "var(--accent-soft)"
                      : "transparent",
                  color:
                    selectedPrimaryKey === "all" && !selectedSecondaryKey
                      ? "var(--accent)"
                      : "var(--text-primary)",
                }}
              >
                {selectedPrimaryKey === "all" && !selectedSecondaryKey && (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r-full"
                    style={{ backgroundColor: "var(--accent)" }}
                  />
                )}
                <span className="flex items-center gap-2 min-w-0">
                  <Layers className="w-3.5 h-3.5 shrink-0 opacity-85" />
                  <span className="text-xs font-semibold truncate">
                    All Notes
                  </span>
                </span>
                <span
                  className="text-[11px] font-mono tabular-nums shrink-0"
                  style={{ color: "var(--text-muted)" }}
                >
                  {filteredSplitNotes.length}
                </span>
              </button>

              {/* Direct Root Notes — always right after All Notes, even when 0 */}
              {showDirectRootRow && (
                <button
                  ref={(el) => {
                    rowRefs.current[`primary:${directRootKey}`] = el;
                  }}
                  type="button"
                  onClick={() => {
                    setSelectedPrimaryKey(directRootKey);
                    setSelectedSecondaryKey(null);
                    if (!isDesktop && rightMode === "grid") {
                      setMobilePane("editor");
                    }
                  }}
                  onDragOver={
                    onDropNotesOnNotebook
                      ? (e) => {
                          if (!hasNoteDragMime(e)) return;
                          e.preventDefault();
                          e.dataTransfer.dropEffect = "move";
                          setDragHoverTarget(`direct_root`);
                        }
                      : undefined
                  }
                  onDragLeave={
                    onDropNotesOnNotebook
                      ? () =>
                          setDragHoverTarget((prev) =>
                            prev === "direct_root" ? null : prev,
                          )
                      : undefined
                  }
                  onDrop={
                    onDropNotesOnNotebook
                      ? (e) => {
                          const ids = getDraggedNoteIds(e);
                          setDragHoverTarget(null);
                          onClearDragStates?.();
                          if (ids.length === 0) return;
                          e.preventDefault();
                          onDropNotesOnNotebook(
                            ids,
                            isSingleNotebookView && activeNotebook
                              ? activeNotebook.id
                              : null,
                          );
                        }
                      : undefined
                  }
                  className={`group relative w-full px-2.5 rounded-lg flex items-center justify-between gap-2 text-left cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)] ${
                    isCompact ? "py-1" : "py-1.5"
                  } ${
                    dragHoverTarget === "direct_root"
                      ? "ring-2 ring-[var(--accent)]"
                      : ""
                  }`}
                  style={{
                    backgroundColor:
                      dragHoverTarget === "direct_root"
                        ? "var(--accent-soft)"
                        : selectedPrimaryKey === directRootKey
                          ? "var(--accent-soft)"
                          : "transparent",
                    color:
                      selectedPrimaryKey === directRootKey
                        ? "var(--accent)"
                        : "var(--text-primary)",
                  }}
                >
                  {selectedPrimaryKey === directRootKey && (
                    <span
                      aria-hidden="true"
                      className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r-full"
                      style={{ backgroundColor: "var(--accent)" }}
                    />
                  )}
                  <span className="flex items-center gap-2 min-w-0">
                    <FolderOpen
                      className="w-3.5 h-3.5 shrink-0 opacity-80"
                      style={{
                        color:
                          selectedPrimaryKey === directRootKey
                            ? "var(--accent)"
                            : "var(--text-muted)",
                      }}
                    />
                    <span className="text-xs font-medium truncate">
                      Direct Root Notes
                    </span>
                  </span>
                  <span
                    className="text-[11px] font-mono tabular-nums shrink-0"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {directRootNotes.length}
                  </span>
                </button>
              )}

              {/* Primary Group Rows */}
              <div className="pt-1.5 space-y-0.5">
                <div className="px-2.5 py-1 flex items-center justify-between gap-2">
                  <span
                    className="text-[10.5px] font-semibold uppercase tracking-[0.06em]"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {GROUP_OPTIONS.find((g) => g.id === effectiveGroupBy)
                      ?.label || "Groups"}
                  </span>
                  {effectiveGroupBy === "subnotebook" && (
                    <button
                      type="button"
                      onClick={() =>
                        onCreateSubNotebook(activeNotebook?.id ?? null)
                      }
                      title="New sub-notebook"
                      aria-label="New sub-notebook"
                      className="h-5 w-5 rounded flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                      style={{ color: "var(--text-muted)" }}
                    >
                      <FolderPlus className="w-3 h-3" />
                    </button>
                  )}
                </div>

                {primaryBuckets.length === 0 ? (
                  <div
                    className="px-3 py-4 text-center text-[11px]"
                    style={{ color: "var(--text-muted)" }}
                  >
                    No matching groups.
                  </div>
                ) : (
                  primaryBuckets.map((bucket) => {
                    const isSelected = selectedPrimaryKey === bucket.key;
                    const children =
                      secondaryBucketsByPrimaryKey.get(bucket.key) || [];
                    const hasExpandable = children.length > 0;
                    const isExpanded =
                      hasExpandable && !collapsedRows[bucket.key];
                    const canDrop = canDropOnBucket(bucket);
                    const isDropTarget =
                      dragHoverTarget === `bucket:${bucket.key}`;

                    return (
                      <div key={bucket.key}>
                        <div
                          ref={(el) => {
                            rowRefs.current[`primary:${bucket.key}`] = el;
                          }}
                          role="button"
                          tabIndex={0}
                          onClick={() => {
                            setSelectedPrimaryKey(bucket.key);
                            setSelectedSecondaryKey(null);
                            if (bucket.items[0]) {
                              onSelectNote(bucket.items[0].id);
                            }
                            if (!isDesktop && rightMode === "grid") {
                              setMobilePane("editor");
                            }
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              setSelectedPrimaryKey(bucket.key);
                              setSelectedSecondaryKey(null);
                            }
                          }}
                          onDragOver={
                            canDrop
                              ? (e) => {
                                  if (!hasNoteDragMime(e)) return;
                                  e.preventDefault();
                                  e.dataTransfer.dropEffect = "move";
                                  setDragHoverTarget(`bucket:${bucket.key}`);
                                }
                              : undefined
                          }
                          onDragLeave={
                            canDrop
                              ? () =>
                                  setDragHoverTarget((prev) =>
                                    prev === `bucket:${bucket.key}`
                                      ? null
                                      : prev,
                                  )
                              : undefined
                          }
                          onDrop={
                            canDrop
                              ? (e) => handleDropOnBucket(e, bucket)
                              : undefined
                          }
                          className={`group relative w-full px-2.5 rounded-lg flex items-center justify-between gap-2 text-left cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)] ${
                            isCompact ? "py-1" : "py-1.5"
                          } ${isDropTarget ? "ring-2 ring-[var(--accent)]" : ""}`}
                          style={{
                            backgroundColor: isDropTarget
                              ? "var(--accent-soft)"
                              : isSelected && !selectedSecondaryKey
                                ? "var(--accent-soft)"
                                : isSelected
                                  ? "var(--bg-surface-subtle)"
                                  : "transparent",
                            color: isSelected
                              ? "var(--accent)"
                              : "var(--text-primary)",
                          }}
                        >
                          {isSelected && !selectedSecondaryKey && (
                            <span
                              aria-hidden="true"
                              className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r-full"
                              style={{ backgroundColor: "var(--accent)" }}
                            />
                          )}
                          <span className="flex items-center gap-2 min-w-0 flex-1">
                            {renderBucketIcon(bucket)}
                            <span
                              className={`text-xs font-medium min-w-0 ${
                                bucket.notebookId && subNotebookWrapTitle
                                  ? "whitespace-normal break-words leading-snug"
                                  : "truncate"
                              }`}
                            >
                              {bucket.label}
                            </span>
                          </span>
                          {hasExpandable ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleRowCollapsed(bucket.key);
                              }}
                              aria-expanded={isExpanded}
                              aria-label={
                                isExpanded
                                  ? `Collapse ${bucket.label}`
                                  : `Expand ${bucket.label}`
                              }
                              className="h-5 w-5 rounded flex items-center justify-center shrink-0 hover:bg-[var(--bg-surface)] cursor-pointer"
                              style={{ color: "var(--text-muted)" }}
                            >
                              {isExpanded ? (
                                <ChevronDown className="w-3.5 h-3.5" />
                              ) : (
                                <ChevronRight className="w-3.5 h-3.5" />
                              )}
                            </button>
                          ) : (
                            <span
                              className="text-[11px] font-mono tabular-nums shrink-0"
                              style={{ color: "var(--text-muted)" }}
                            >
                              {bucket.items.length}
                            </span>
                          )}
                        </div>

                        {isExpanded && (
                          <div
                            className="ml-3.5 pl-2 my-0.5 border-l space-y-0.5"
                            style={{ borderColor: "var(--border-subtle)" }}
                          >
                            {children.map((sb) => {
                              const isSubSelected =
                                selectedPrimaryKey === bucket.key &&
                                selectedSecondaryKey === sb.key;
                              const rowKey = `sec:${bucket.key}:${sb.key}`;
                              const subCanDrop = canDropOnBucket(sb);
                              const isSubDropTarget =
                                dragHoverTarget === `drop:${rowKey}`;
                              return (
                                <button
                                  key={sb.key}
                                  ref={(el) => {
                                    rowRefs.current[rowKey] = el;
                                  }}
                                  type="button"
                                  onClick={() => {
                                    setSelectedPrimaryKey(bucket.key);
                                    setSelectedSecondaryKey(sb.key);
                                    if (sb.items[0]) onSelectNote(sb.items[0].id);
                                    if (!isDesktop && rightMode === "grid") {
                                      setMobilePane("editor");
                                    }
                                  }}
                                  onDragOver={
                                    subCanDrop
                                      ? (e) => {
                                          if (!hasNoteDragMime(e)) return;
                                          e.preventDefault();
                                          e.dataTransfer.dropEffect = "move";
                                          setDragHoverTarget(`drop:${rowKey}`);
                                        }
                                      : undefined
                                  }
                                  onDragLeave={
                                    subCanDrop
                                      ? () =>
                                          setDragHoverTarget((prev) =>
                                            prev === `drop:${rowKey}`
                                              ? null
                                              : prev,
                                          )
                                      : undefined
                                  }
                                  onDrop={
                                    subCanDrop
                                      ? (e) => handleDropOnBucket(e, sb)
                                      : undefined
                                  }
                                  className={`relative w-full px-2 py-1 rounded-lg flex items-center justify-between gap-2 text-left text-[11.5px] cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)] ${
                                    isSubDropTarget
                                      ? "ring-2 ring-[var(--accent)]"
                                      : ""
                                  }`}
                                  style={{
                                    backgroundColor: isSubDropTarget
                                      ? "var(--accent-soft)"
                                      : isSubSelected
                                        ? "var(--accent-soft)"
                                        : "transparent",
                                    color: isSubSelected
                                      ? "var(--accent)"
                                      : "var(--text-secondary)",
                                  }}
                                >
                                  {isSubSelected && (
                                    <span
                                      aria-hidden="true"
                                      className="absolute left-0 top-1 bottom-1 w-[2px] rounded-r-full"
                                      style={{
                                        backgroundColor: "var(--accent)",
                                      }}
                                    />
                                  )}
                                  <span className="flex items-center gap-1.5 min-w-0 truncate">
                                    {sb.tag !== undefined ? (
                                      <Hash
                                        className="w-3 h-3 shrink-0 opacity-70"
                                        style={{ color: "var(--text-muted)" }}
                                      />
                                    ) : (
                                      renderBucketIcon(sb, "w-3 h-3")
                                    )}
                                    <span className="truncate">{sb.label}</span>
                                  </span>
                                  <span
                                    className="text-[10.5px] font-mono tabular-nums shrink-0"
                                    style={{ color: "var(--text-muted)" }}
                                  >
                                    {sb.items.length}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          ) : (
            /* MODE B: Flat 2-line Note Rows when effectiveGroupBy === "none" */
            <>
              {filteredSplitNotes.length === 0 ? (
                <div
                  className="p-6 text-center space-y-2.5"
                  style={{ color: "var(--text-muted)" }}
                >
                  <FileText className="w-5 h-5 mx-auto opacity-45" />
                  <p className="text-xs">
                    {inlineQuery.trim()
                      ? "No notes match your filter."
                      : isSingleNotebookView &&
                          !includeNested &&
                          directSubNotebooks.length > 0
                        ? "No direct notes here. Browse a sub-notebook above or switch to All."
                        : "No notes in this notebook yet."}
                  </p>
                  <div className="flex items-center justify-center gap-2">
                    {inlineQuery.trim() ? (
                      <button
                        type="button"
                        onClick={() => setInlineQuery("")}
                        className="h-7 px-2.5 rounded-lg border text-[11px] font-medium hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                        style={{
                          backgroundColor: "var(--bg-canvas)",
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-secondary)",
                        }}
                      >
                        Clear filter
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          onCreateNote({
                            notebookId: activeNotebook?.id ?? null,
                            parentId: null,
                          })
                        }
                        className="h-7 px-2.5 rounded-lg text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                        style={{
                          backgroundColor: "var(--accent)",
                          color: "var(--accent-fg)",
                        }}
                      >
                        <Plus className="w-3 h-3" />
                        <span>New Note</span>
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div>
                  {flatNoteGroups.map((group) => {
                    const GroupIcon = group.icon;
                    const isGroupCollapsed =
                      hasRichTypes && Boolean(collapsedGroups[group.key]);
                    return (
                      <div key={group.key}>
                        {hasRichTypes && (
                          <button
                            type="button"
                            onClick={() =>
                              setCollapsedGroups((prev) => ({
                                ...prev,
                                [group.key]: !prev[group.key],
                              }))
                            }
                            aria-expanded={!isGroupCollapsed}
                            className="w-full px-3 py-1.5 border-b flex items-center justify-between gap-2 text-left cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                            style={{
                              backgroundColor: "var(--bg-surface-subtle)",
                              borderColor: "var(--border-subtle)",
                              color: "var(--text-muted)",
                            }}
                          >
                            <span className="inline-flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.06em]">
                              {isGroupCollapsed ? (
                                <ChevronRight className="w-3 h-3" />
                              ) : (
                                <ChevronDown className="w-3 h-3" />
                              )}
                              <GroupIcon className="w-3 h-3" />
                              <span>{group.label}</span>
                            </span>
                            <span className="text-[10.5px] font-mono tabular-nums">
                              {group.items.length}
                            </span>
                          </button>
                        )}
                        {!isGroupCollapsed && (
                          <div
                            className="divide-y"
                            style={{ borderColor: "var(--border-subtle)" }}
                          >
                            {group.items.map((note) => {
                              const meta = getNoteEffectiveMeta(
                                note,
                                noteBodiesMap,
                              );
                              const isSelected = activeNote?.id === note.id;
                              const noteNb = note.notebookId
                                ? notebookMap.get(note.notebookId)
                                : null;
                              const subCount = subPageCountMap.get(note.id) || 0;
                              const showNb =
                                showNotebookLabelOnRow &&
                                noteNb &&
                                noteNb.id !== activeNotebookId;

                              return (
                                <div
                                  key={note.id}
                                  ref={(el) => {
                                    rowRefs.current[note.id] = el;
                                  }}
                                  draggable
                                  onDragStart={(e) => {
                                    e.dataTransfer.setData(
                                      NOTE_ID_MIME,
                                      note.id,
                                    );
                                    e.dataTransfer.effectAllowed = "move";
                                    if (activeDragNoteIdRef) {
                                      activeDragNoteIdRef.current = note.id;
                                    }
                                  }}
                                  data-no-preview-promote="true"
                                  onClick={() => {
                                    onSelectNote(note.id);
                                    if (!isDesktop) setMobilePane("editor");
                                  }}
                                  onDoubleClick={() =>
                                    onOpenNote(note.id, { preview: false })
                                  }
                                  onContextMenu={(e) =>
                                    onNoteContextMenu(note, e)
                                  }
                                  className={`group relative flex items-center justify-between gap-2 px-3 cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)] select-none ${
                                    isCompact ? "py-1.5" : "py-2.5"
                                  }`}
                                  style={{
                                    backgroundColor: isSelected
                                      ? "var(--accent-soft)"
                                      : "transparent",
                                  }}
                                >
                                  {isSelected && (
                                    <span
                                      aria-hidden="true"
                                      className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r-full"
                                      style={{
                                        backgroundColor: "var(--accent)",
                                      }}
                                    />
                                  )}
                                  <div className="flex items-start gap-2 min-w-0 flex-1">
                                    {showIcon && (
                                      <NotePageIcon
                                        icon={note.icon}
                                        className="w-3.5 h-3.5 mt-0.5 shrink-0"
                                        style={{
                                          color: isSelected
                                            ? "var(--accent)"
                                            : "var(--text-muted)",
                                        }}
                                      />
                                    )}
                                    <div className="min-w-0 flex-1 space-y-0.5">
                                      <div className="flex items-center gap-1.5 min-w-0">
                                        {wrapTitle ? (
                                          <span
                                            className={`font-medium leading-snug break-words min-w-0 ${
                                              isCompact
                                                ? "text-[11.5px]"
                                                : "text-xs"
                                            }`}
                                            style={{
                                              color: isSelected
                                                ? "var(--accent)"
                                                : "var(--text-primary)",
                                            }}
                                          >
                                            {note.title || "Untitled Note"}
                                          </span>
                                        ) : (
                                          <TruncatedNoteTitle
                                            as="span"
                                            title={
                                              note.title || "Untitled Note"
                                            }
                                            className={`font-medium ${
                                              isCompact
                                                ? "text-[11.5px]"
                                                : "text-xs"
                                            }`}
                                            style={{
                                              color: isSelected
                                                ? "var(--accent)"
                                                : "var(--text-primary)",
                                            }}
                                          />
                                        )}
                                        {note.pinned && (
                                          <Pin
                                            className="w-2.5 h-2.5 shrink-0"
                                            style={{ color: "var(--accent)" }}
                                          />
                                        )}
                                      </div>
                                      <div
                                        className="text-[10.5px] font-mono tabular-nums truncate"
                                        style={{ color: "var(--text-muted)" }}
                                      >
                                        {meta.updatedDay} · {meta.wordCount}w
                                        {subCount > 0
                                          ? ` · ${subCount} sub`
                                          : ""}
                                        {showNb && noteNb
                                          ? ` · ${noteNb.name}`
                                          : ""}
                                      </div>
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-0.5 shrink-0">
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        if (!isDesktop) {
                                          onOpenMobileNoteSheet(note);
                                          return;
                                        }
                                        onNoteContextMenu(note, e);
                                      }}
                                      aria-label="Note actions"
                                      title="More actions"
                                      className="h-6 w-6 flex items-center justify-center rounded-md opacity-70 md:opacity-0 md:group-hover:opacity-100 hover:bg-[var(--bg-surface)] cursor-pointer"
                                      style={{ color: "var(--text-muted)" }}
                                    >
                                      <MoreHorizontal className="w-3.5 h-3.5" />
                                    </button>
                                    <ChevronRight
                                      className="w-3.5 h-3.5 opacity-40 md:hidden"
                                      style={{ color: "var(--text-muted)" }}
                                    />
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>

        {/* Desktop horizontal resize handle */}
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize split pane"
          title="Drag to resize · Double-click to reset"
          onPointerDown={startResize}
          onDoubleClick={() => {
            setPaneWidth(DEFAULT_SPLIT_WIDTH);
            try {
              localStorage.setItem(
                SPLIT_WIDTH_STORAGE_KEY,
                String(DEFAULT_SPLIT_WIDTH),
              );
            } catch {
              // ignore
            }
          }}
          className="hidden md:flex absolute top-0 bottom-0 -right-1.5 w-3 z-30 cursor-col-resize items-center justify-center group/resize touch-none"
        >
          <span
            className={`w-[3px] h-10 rounded-full transition-colors ${
              isResizing
                ? "bg-[var(--accent)]"
                : "bg-transparent group-hover/resize:bg-[var(--accent)]/65"
            }`}
          />
        </div>
      </div>

      {/* Right Pane (Editor | Grid toggle + local Group dropdown inside Grid mode) */}
      <div
        className={`${
          mobilePane === "editor" ? "flex" : "hidden"
        } md:flex flex-1 min-w-0 min-h-0 flex-col overflow-hidden`}
        style={{ backgroundColor: "var(--bg-canvas)" }}
      >
        {/* Top Right-Pane Bar */}
        <div
          className="shrink-0 px-3 py-1.5 border-b flex items-center justify-between gap-2 flex-wrap"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setMobilePane("list")}
              className="md:hidden h-7 px-2 -ml-1 rounded-lg inline-flex items-center gap-1 text-xs font-medium cursor-pointer hover:bg-[var(--bg-surface-hover)] shrink-0"
              style={{ color: "var(--text-primary)" }}
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{scopeLabel}</span>
            </button>
            <span
              className="text-xs font-semibold truncate"
              style={{ color: "var(--text-primary)" }}
            >
              {rightHeaderLabel}
            </span>
            {rightMode === "grid" && (
              <span
                className="text-[11px] font-mono tabular-nums shrink-0"
                style={{ color: "var(--text-muted)" }}
              >
                {scopedSliceNotes.length}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Local-only Group selector inside Grid mode ONLY */}
            {rightMode === "grid" && (
              <label className="flex items-center gap-1.5">
                <span
                  className="text-[10.5px] font-medium hidden sm:inline"
                  style={{ color: "var(--text-muted)" }}
                >
                  Group
                </span>
                <select
                  value={rightGroupBy}
                  onChange={(e) =>
                    handleSetRightGroupBy(
                      e.target.value as NotesSplitRightGroupBy,
                    )
                  }
                  aria-label="Group grid notes"
                  className="h-7 px-2 rounded-lg border text-[11px] font-medium outline-none cursor-pointer"
                  style={{
                    backgroundColor: "var(--bg-canvas)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }}
                >
                  <option value="none">None</option>
                  <option value="type">Type</option>
                  <option value="tag">Tag</option>
                  <option value="updated">Updated</option>
                  <option value="pinned">Pinned</option>
                </select>
              </label>
            )}

            {/* Editor | Grid Toggle */}
            <div
              className="inline-grid grid-cols-2 p-0.5 rounded-lg border"
              style={{
                backgroundColor: "var(--bg-canvas)",
                borderColor: "var(--border-subtle)",
              }}
              role="group"
              aria-label="Right pane mode"
            >
              <button
                type="button"
                onClick={() => handleSetRightMode("editor")}
                aria-pressed={rightMode === "editor"}
                className="h-6 px-2 rounded-md inline-flex items-center gap-1 text-[11px] font-medium cursor-pointer transition-colors"
                style={{
                  backgroundColor:
                    rightMode === "editor"
                      ? "var(--accent-soft)"
                      : "transparent",
                  color:
                    rightMode === "editor"
                      ? "var(--accent)"
                      : "var(--text-muted)",
                }}
              >
                <FileText className="w-3 h-3" />
                <span className="hidden sm:inline">Editor</span>
              </button>
              <button
                type="button"
                onClick={() => handleSetRightMode("grid")}
                aria-pressed={rightMode === "grid"}
                className="h-6 px-2 rounded-md inline-flex items-center gap-1 text-[11px] font-medium cursor-pointer transition-colors"
                style={{
                  backgroundColor:
                    rightMode === "grid" ? "var(--accent-soft)" : "transparent",
                  color:
                    rightMode === "grid"
                      ? "var(--accent)"
                      : "var(--text-muted)",
                }}
              >
                <LayoutGrid className="w-3 h-3" />
                <span className="hidden sm:inline">Grid</span>
              </button>
            </div>
          </div>
        </div>

        {/* Right Pane Content */}
        {rightMode === "grid" ? (
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-3 sm:p-4 space-y-4">
            {scopedSliceNotes.length === 0 ? (
              <div
                className="rounded-xl border border-dashed py-12 px-4 text-center space-y-2"
                style={{
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-muted)",
                }}
              >
                <FileText className="w-5 h-5 mx-auto opacity-45" />
                <p className="text-xs">
                  {inlineQuery.trim()
                    ? "No notes match your filter."
                    : "No notes in this group yet."}
                </p>
              </div>
            ) : (
              rightDisplayGroups.map((grp) => {
                const isGrouped = Boolean(grp.label);
                const isCollapsed =
                  isGrouped && Boolean(collapsedRightGroups[grp.key]);
                return (
                  <div key={grp.key} className="space-y-2">
                    {isGrouped && (
                      <button
                        type="button"
                        onClick={() =>
                          setCollapsedRightGroups((prev) => ({
                            ...prev,
                            [grp.key]: !prev[grp.key],
                          }))
                        }
                        aria-expanded={!isCollapsed}
                        className="w-full flex items-center justify-between gap-2 px-1 py-1 text-left cursor-pointer hover:text-[var(--text-primary)]"
                        style={{ color: "var(--text-muted)" }}
                      >
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.06em]">
                          {isCollapsed ? (
                            <ChevronRight className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5" />
                          )}
                          <span>{grp.label}</span>
                        </span>
                        <span className="text-[11px] font-mono tabular-nums">
                          {grp.items.length}
                        </span>
                      </button>
                    )}

                    {!isCollapsed && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                        {grp.items.map((note) =>
                          renderNoteCard ? (
                            <div
                              key={note.id}
                              onClickCapture={(e) => {
                                if (
                                  e.metaKey ||
                                  e.ctrlKey ||
                                  (e.target as HTMLElement)?.closest("button")
                                ) {
                                  return;
                                }
                                onSelectNote(note.id);
                              }}
                            >
                              {renderNoteCard(note)}
                            </div>
                          ) : (
                            <button
                              key={note.id}
                              type="button"
                              onClick={() => {
                                onSelectNote(note.id);
                                handleSetRightMode("editor");
                              }}
                              className="p-3 rounded-xl border text-left space-y-1 hover:border-[var(--border-strong)] cursor-pointer"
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
                            </button>
                          ),
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        ) : (
          <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
            {/* Compact note switcher strip when using 2-tier left-pane grouping */}
            {effectiveGroupBy !== "none" && scopedSliceNotes.length > 0 && (
              <div
                className="shrink-0 px-3 py-1.5 border-b flex items-center gap-1.5 overflow-x-auto no-scrollbar"
                style={{
                  backgroundColor: "var(--bg-canvas)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                {scopedSliceNotes.map((n) => {
                  const selected = activeNote?.id === n.id;
                  return (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => onSelectNote(n.id)}
                      className="h-6 px-2 rounded-md border text-[11px] font-medium shrink-0 max-w-[180px] truncate cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
                      style={{
                        backgroundColor: selected
                          ? "var(--accent-soft)"
                          : "var(--bg-surface)",
                        borderColor: selected
                          ? "var(--accent)"
                          : "var(--border-subtle)",
                        color: selected
                          ? "var(--accent)"
                          : "var(--text-secondary)",
                      }}
                    >
                      {n.title || "Untitled Note"}
                    </button>
                  );
                })}
              </div>
            )}

            {activeNote ? (
              <SplitNoteEditorPane
                key={activeNote.id}
                note={activeNote}
                allActiveNotes={allActiveNotes}
                noteBodiesMap={noteBodiesMap}
                subPages={activeSubPages}
                notebookChain={activeNotebookChain}
                onContextMenu={(e) => onNoteContextMenu(activeNote, e)}
                onTogglePin={onTogglePin}
                onRequestMoveNote={onRequestMoveNote}
                connectionsOpen={connectionsOpen}
                onToggleConnections={onToggleConnections}
                onOpenNote={onOpenNote}
                compactHeader={isDesktop && paneWidth > 420}
              />
            ) : (
              <div
                className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-2.5"
                style={{ color: "var(--text-muted)" }}
              >
                <FileText className="w-7 h-7 opacity-40" />
                <div
                  className="text-sm font-medium"
                  style={{ color: "var(--text-secondary)" }}
                >
                  No note selected
                </div>
                <p className="text-xs max-w-xs">
                  Pick a note on the left, or create a new one in this notebook.
                </p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
