import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  BookOpen,
  Calendar,
  Check,
  ChevronDown,
  ChevronRight,
  FileText,
  FolderPlus,
  LayoutGrid,
  Layers,
  List,
  Pin,
  Plus,
  Search,
  SlidersHorizontal,
  Table2,
  Tag,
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
import { TruncatedNoteTitle } from "./TruncatedNoteTitle";
import { SplitNoteEditorPane } from "./SplitNoteEditorPane";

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
export type SplitRightViewMode = "grid" | "table" | "editor";

const SPLIT_WIDTH_STORAGE_KEY = "kanso_notes_split_pane_width_v2";
const SPLIT_DENSITY_STORAGE_KEY = "kanso_notes_split_pane_density_v1";
const SPLIT_LENS_STORAGE_KEY = "kanso_notes_split_lens_v2";

const DEFAULT_SPLIT_WIDTH = 304;
const MIN_SPLIT_WIDTH = 240;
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

function countDescendantNotebooks(
  nbId: string,
  childrenMap: Map<string, NoteNotebook[]>,
): number {
  const seen = new Set<string>();
  const stack = [...(childrenMap.get(nbId) || [])];
  while (stack.length > 0) {
    const curr = stack.pop()!;
    if (seen.has(curr.id)) continue;
    seen.add(curr.id);
    const kids = childrenMap.get(curr.id);
    if (kids && kids.length > 0) stack.push(...kids);
  }
  return seen.size;
}

const LENS_OPTIONS: ReadonlyArray<{ id: SplitLensMode; label: string; hint: string }> = [
  { id: "auto", label: "Auto (Drill)", hint: "Sub-notebooks & Spaces" },
  { id: "subnotebook", label: "Notebooks", hint: "Group by notebook" },
  { id: "space", label: "Spaces", hint: "Group by space" },
  { id: "tag", label: "Tag", hint: "Group by primary tag" },
  { id: "type", label: "Type", hint: "Notes, Books, Lists" },
  { id: "updated", label: "Updated", hint: "Group by date" },
  { id: "pinned", label: "Pinned", hint: "Pinned vs Unpinned" },
  { id: "none", label: "Flat list", hint: "Notes list + editor" },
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
  | { kind: "notebook"; key: string; nb: NoteNotebook }
  | { kind: "facet"; key: string; facet: FacetGroupItem }
  | { kind: "note"; key: string; note: Entry };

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
  spaces = [],
  notes,
  allActiveNotes,
  noteBodiesMap,
  selectedNoteId,
  showIcon,
  wrapTitle,
  subNotebookWrapTitle,
  connectionsOpen,
  draggingNoteId = null,
  activeDragNoteIdRef,
  onSelectNote,
  onOpenNote,
  onCreateNote,
  onCreateSubNotebook,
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
}) => {
  const [paneWidth, setPaneWidth] = useState<number>(() => loadSplitWidth());
  const [density, setDensity] = useState<SplitPaneDensity>(() =>
    loadSplitDensity(),
  );
  const [lens, setLens] = useState<SplitLensMode>(() => loadSplitLens());
  const [inlineQuery, setInlineQuery] = useState("");
  const [displayOpen, setDisplayOpen] = useState(false);
  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window !== "undefined" ? window.innerWidth >= 768 : true,
  );
  const [isResizing, setIsResizing] = useState(false);
  const [mobilePane, setMobilePane] = useState<"list" | "editor">("list");

  // Local drill state (never mutates main left sidebar selection!)
  const [drillNotebookId, setDrillNotebookId] = useState<string | null>(null);
  const [selectedSpaceId, setSelectedSpaceId] = useState<string | null>(null);
  const [selectedFacetKey, setSelectedFacetKey] = useState<string | null>(null);
  // Active keyboard highlight key inside Left Pane
  const [focusedRowKey, setFocusedRowKey] = useState<string | null>(null);
  // Right-pane display override (null = adaptive: Grid on mixed parent, Editor on leaf or after clicking a note)
  const [rightOverride, setRightOverride] = useState<SplitRightViewMode | null>(
    null,
  );
  const [collapsedRightSections, setCollapsedRightSections] = useState<
    Record<string, boolean>
  >({});
  const [dragHoverTarget, setDragHoverTarget] = useState<string | null>(null);

  const displayRef = useRef<HTMLDivElement | null>(null);
  const rowRefs = useRef<Record<string, HTMLElement | null>>({});

  useEffect(() => {
    if (typeof window === "undefined") return;
    const onResize = () => setIsDesktop(window.innerWidth >= 768);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  // Close Display popover on outside click / Escape
  useEffect(() => {
    if (!displayOpen) return;
    const onPointerDown = (ev: MouseEvent | TouchEvent) => {
      if (
        displayRef.current &&
        !displayRef.current.contains(ev.target as Node)
      ) {
        setDisplayOpen(false);
      }
    };
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") setDisplayOpen(false);
    };
    window.addEventListener("mousedown", onPointerDown);
    window.addEventListener("touchstart", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("touchstart", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [displayOpen]);

  // Reset local drill whenever sidebar selection changes
  useEffect(() => {
    setDrillNotebookId(null);
    setSelectedSpaceId(null);
    setSelectedFacetKey(null);
    setRightOverride(null);
    setInlineQuery("");
    setFocusedRowKey(null);
    setMobilePane("list");
  }, [activeNotebookId, scopeKind]);

  useEffect(() => {
    setSelectedFacetKey(null);
    setSelectedSpaceId(null);
    setRightOverride(null);
  }, [lens]);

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
  const currentNotebookId = drillNotebookId ?? sidebarRootNotebookId;
  const currentNotebook = currentNotebookId
    ? notebookMap.get(currentNotebookId) ?? null
    : null;
  const isLocallyDrilled = drillNotebookId !== null || selectedSpaceId !== null;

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

  // Build local drill breadcrumb chain strictly relative to the sidebar selection
  const localDrillTrail = useMemo<NoteNotebook[]>(() => {
    if (!drillNotebookId) return [];
    const target = notebookMap.get(drillNotebookId);
    if (!target) return [];
    const chain = getNotebookAncestorChain(target.id, notebookMap);
    const full = [...chain, target];
    if (sidebarRootNotebookId) {
      const rootIdx = full.findIndex((nb) => nb.id === sidebarRootNotebookId);
      if (rootIdx >= 0) return full.slice(rootIdx + 1);
    }
    return full;
  }, [drillNotebookId, notebookMap, sidebarRootNotebookId]);

  // All non-archived notes belonging to the current smart view or drilled notebook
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

  // Notes inside the currently focused local notebook (always includes descendants for accurate overview & counts)
  const levelAllNotes = useMemo(() => {
    if (currentNotebook) {
      const descIds = getNotebookDescendantIds(currentNotebook.id, notebooks);
      descIds.add(currentNotebook.id);
      return allActiveNotes.filter(
        (n) => !n.archived && n.notebookId && descIds.has(n.notebookId),
      );
    }
    if (activeSpaceObj) {
      const allowed = new Set<string>();
      for (const nbId of activeSpaceObj.notebookIds) {
        allowed.add(nbId);
        const desc = getNotebookDescendantIds(nbId, notebooks);
        desc.forEach((d) => allowed.add(d));
      }
      return smartViewBaseNotes.filter(
        (n) => n.notebookId && allowed.has(n.notebookId),
      );
    }
    return smartViewBaseNotes;
  }, [
    currentNotebook,
    activeSpaceObj,
    notebooks,
    allActiveNotes,
    smartViewBaseNotes,
  ]);

  const queryNorm = inlineQuery.trim().toLowerCase();
  const matchesQueryNote = (n: Entry): boolean => {
    if (!queryNorm) return true;
    const titleMatch = (n.title || "").toLowerCase().includes(queryNorm);
    const tagMatch = (n.tags || []).some((t) =>
      t.toLowerCase().includes(queryNorm),
    );
    const bodyMatch = getNotePreviewText(n, noteBodiesMap)
      .toLowerCase()
      .includes(queryNorm);
    return titleMatch || tagMatch || bodyMatch;
  };

  // Helper: note count inside a notebook subtree scoped to smart view (or all active notes in notebook view)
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

  // Decide the active browsing mode inside Split:
  // - Inside a notebook or drilled into a notebook -> adaptive sub-notebook drill
  // - In a Smart View with Auto lens -> Space / Root Notebook drill if multiple exist, else flat Notes List + Editor
  const isNotebookSmartView =
    !sidebarRootNotebookId &&
    scopeKind !== "unfiled" &&
    scopeKind !== "archive";
  const hasSpacesForSmartView =
    isNotebookSmartView && spaces.length > 0 && !currentNotebook && !activeSpaceObj;

  const effectiveLens: SplitLensMode = useMemo(() => {
    if (lens !== "auto") return lens;
    if (currentNotebook) return "subnotebook";
    if (activeSpaceObj) return "subnotebook";
    if (hasSpacesForSmartView) return "space";
    if (isNotebookSmartView && rootNotebooks.length > 0) return "subnotebook";
    return "none";
  }, [
    lens,
    currentNotebook,
    activeSpaceObj,
    hasSpacesForSmartView,
    isNotebookSmartView,
    rootNotebooks.length,
  ]);

  // Immediate child sub-notebooks at the current drill level
  const childSubNotebooks = useMemo<NoteNotebook[]>(() => {
    if (effectiveLens !== "subnotebook") return [];
    let raw: NoteNotebook[] = [];
    if (currentNotebook) {
      raw = notebookChildrenMap.get(currentNotebook.id) || [];
    } else if (activeSpaceObj) {
      const set = new Set(activeSpaceObj.notebookIds);
      raw = notebooks.filter(
        (nb) => set.has(nb.id) && (!nb.parentId || !set.has(nb.parentId)),
      );
    } else if (!sidebarRootNotebookId) {
      raw = rootNotebooks;
    }
    if (!queryNorm) {
      // In Smart Views, hide completely empty root notebooks unless inside a real notebook
      if (!sidebarRootNotebookId && !currentNotebook) {
        return raw.filter((nb) => getSubtreeNoteCount(nb.id) > 0);
      }
      return raw;
    }
    return raw.filter((nb) => nb.name.toLowerCase().includes(queryNorm));
  }, [
    effectiveLens,
    currentNotebook,
    activeSpaceObj,
    sidebarRootNotebookId,
    notebookChildrenMap,
    notebooks,
    rootNotebooks,
    queryNorm,
    getSubtreeNoteCount,
  ]);

  // Direct root notes living AT the current level (not inside child sub-notebooks)
  const directNotesAtLevel = useMemo<Entry[]>(() => {
    let raw: Entry[];
    if (effectiveLens === "subnotebook") {
      if (currentNotebook) {
        raw = levelAllNotes.filter((n) => n.notebookId === currentNotebook.id);
      } else if (activeSpaceObj) {
        const directSet = new Set(activeSpaceObj.notebookIds);
        raw = levelAllNotes.filter(
          (n) => !n.notebookId || !directSet.has(n.notebookId),
        );
      } else {
        // Smart View root: show unfiled notes alongside root notebooks
        raw = levelAllNotes.filter(
          (n) => !n.notebookId || !notebookMap.has(n.notebookId),
        );
      }
    } else {
      raw = levelAllNotes;
    }
    return raw.filter(matchesQueryNote);
  }, [
    effectiveLens,
    currentNotebook,
    activeSpaceObj,
    levelAllNotes,
    notebookMap,
    queryNorm,
    noteBodiesMap,
  ]);

  // Non-notebook Facet groups (Spaces in Smart View, Tag, Type, Updated, Pinned)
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
      // Include root notebooks not inside any Space? Keep clean: add "Other Notebooks" or Unfiled when present
      const unfiled = smartViewBaseNotes.filter(
        (n) => !n.notebookId || !notebookMap.has(n.notebookId),
      );
      if (unfiled.length > 0 && !queryNorm) {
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
        .filter((g) => g.items.length > 0);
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

  // Are we in a LEAF state (no sub-notebooks & no facet drill -> pure Notes List + Live Editor)?
  const hasDrillableContainers =
    (effectiveLens === "subnotebook" && childSubNotebooks.length > 0) ||
    (effectiveLens === "space" && facetGroups.length > 0) ||
    (effectiveLens !== "subnotebook" &&
      effectiveLens !== "space" &&
      effectiveLens !== "none" &&
      facetGroups.length > 0);

  const isLeafMode = !hasDrillableContainers && !activeFacet;

  // Ordered notes shown in the RIGHT pane (Grid / Table) when viewing a parent/facet overview
  const rightPaneNotes = useMemo<Entry[]>(() => {
    if (activeFacet) return activeFacet.items;
    return levelAllNotes.filter(matchesQueryNote);
  }, [activeFacet, levelAllNotes, queryNorm, noteBodiesMap]);

  // Smart single-section suppression: show section headers ONLY when 2+ types exist!
  const rightSections = useMemo(() => {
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
      return [{ key: "flat", label: "", items: rightPaneNotes }];
    }
    return groups;
  }, [rightPaneNotes]);

  // Active note displayed in the Live Editor
  const activeNote = useMemo(() => {
    const pool = isLeafMode
      ? directNotesAtLevel
      : activeFacet
        ? activeFacet.items
        : rightPaneNotes;
    if (selectedNoteId) {
      const exact = pool.find((n) => n.id === selectedNoteId);
      if (exact) return exact;
      const inLevel = levelAllNotes.find((n) => n.id === selectedNoteId);
      if (inLevel) return inLevel;
    }
    return isLeafMode ? directNotesAtLevel[0] ?? null : null;
  }, [
    isLeafMode,
    directNotesAtLevel,
    activeFacet,
    rightPaneNotes,
    selectedNoteId,
    levelAllNotes,
  ]);

  // Effective Right Pane Mode (Adaptive!)
  // - Leaf node (no sub-notebooks) -> Live Editor by default
  // - Mixed parent notebook -> Grid overview by default, flips to Editor when a note is clicked!
  const effectiveRightMode: SplitRightViewMode =
    rightOverride ??
    (isLeafMode ? "editor" : activeNote && selectedNoteId ? "editor" : "grid");

  // Show the compact Grid / Table / Editor toggle inside the right pane header ONLY when helpful:
  // Always on mixed parent/facet views OR when a user wants to switch away from Editor on a leaf.
  const showRightViewToggle =
    effectiveRightMode !== "editor" ||
    hasDrillableContainers ||
    rightPaneNotes.length > 1;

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

  const subPageCountMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const n of allActiveNotes) {
      if (!n.archived && n.parentId) {
        map.set(n.parentId, (map.get(n.parentId) || 0) + 1);
      }
    }
    return map;
  }, [allActiveNotes]);

  // --- Drill Actions ---
  const handleStepBack = () => {
    if (selectedFacetKey) {
      setSelectedFacetKey(null);
      setRightOverride(null);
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
      setRightOverride(null);
      setFocusedRowKey(null);
      return;
    }
    if (selectedSpaceId) {
      setSelectedSpaceId(null);
      setRightOverride(null);
      setFocusedRowKey(null);
    }
  };

  const handleDrillIntoNotebook = (nbId: string) => {
    setDrillNotebookId(nbId === sidebarRootNotebookId ? null : nbId);
    setSelectedFacetKey(null);
    setRightOverride(null);
    setFocusedRowKey(null);
    setInlineQuery("");
  };

  const handleDrillIntoSpace = (spaceId: string) => {
    setSelectedSpaceId(spaceId);
    setDrillNotebookId(null);
    setSelectedFacetKey(null);
    setRightOverride(null);
    setFocusedRowKey(null);
    setInlineQuery("");
  };

  // Flat navigable row list for ArrowUp/ArrowDown/Enter/Backspace keyboard navigation
  const leftNavRows = useMemo<LeftNavRow[]>(() => {
    const rows: LeftNavRow[] = [];
    if (effectiveLens === "subnotebook") {
      for (const nb of childSubNotebooks) {
        rows.push({ kind: "notebook", key: `nb:${nb.id}`, nb });
      }
      for (const note of directNotesAtLevel) {
        rows.push({ kind: "note", key: `note:${note.id}`, note });
      }
    } else if (effectiveLens === "space") {
      for (const facet of facetGroups) {
        rows.push({ kind: "facet", key: facet.key, facet });
      }
    } else if (effectiveLens !== "none") {
      for (const facet of facetGroups) {
        rows.push({ kind: "facet", key: facet.key, facet });
      }
    } else {
      for (const note of directNotesAtLevel) {
        rows.push({ kind: "note", key: `note:${note.id}`, note });
      }
    }
    return rows;
  }, [effectiveLens, childSubNotebooks, directNotesAtLevel, facetGroups]);

  const handleLeftPaneKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const tag = (e.target as HTMLElement)?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

    if ((e.key === "Backspace" || e.key === "ArrowLeft") && (isLocallyDrilled || selectedFacetKey)) {
      e.preventDefault();
      handleStepBack();
      return;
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
      if (target.kind === "note") {
        onSelectNote(target.note.id);
        setRightOverride("editor");
      } else if (target.kind === "facet" && target.facet.kind !== "space") {
        setSelectedFacetKey(target.facet.key);
        setRightOverride("grid");
      }
      return;
    }

    if (e.key === "Enter" || e.key === "ArrowRight") {
      if (!focusedRowKey) return;
      const target = leftNavRows.find((r) => r.key === focusedRowKey);
      if (!target) return;
      e.preventDefault();
      if (target.kind === "notebook") {
        handleDrillIntoNotebook(target.nb.id);
      } else if (target.kind === "facet") {
        if (target.facet.kind === "space" && target.facet.spaceId) {
          handleDrillIntoSpace(target.facet.spaceId);
        } else {
          setSelectedFacetKey(target.facet.key);
          setRightOverride("grid");
        }
      } else {
        onSelectNote(target.note.id);
        setRightOverride("editor");
        setMobilePane("editor");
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

  const handleDropOnNotebook = (e: React.DragEvent, nbId: string) => {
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
  const showLeftSectionHeaders =
    effectiveLens === "subnotebook" &&
    childSubNotebooks.length > 0 &&
    directNotesAtLevel.length > 0;

  const canStepBack = isLocallyDrilled || Boolean(selectedFacetKey);
  const currentHeaderTitle = currentNotebook
    ? currentNotebook.name
    : activeSpaceObj
      ? activeSpaceObj.name
      : scopeKind === "all"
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

  const rightHeaderTitle = activeFacet
    ? activeFacet.label
    : currentHeaderTitle;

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
        return <BookOpen className="w-3.5 h-3.5 shrink-0" style={{ color: "var(--text-muted)" }} />;
      if (facet.typeKey === "lists")
        return <List className="w-3.5 h-3.5 shrink-0" style={{ color: "var(--text-muted)" }} />;
      return <FileText className="w-3.5 h-3.5 shrink-0" style={{ color: "var(--text-muted)" }} />;
    }
    if (facet.kind === "tag") {
      return <Tag className="w-3.5 h-3.5 shrink-0" style={{ color: "var(--text-muted)" }} />;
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
    return <Calendar className="w-3.5 h-3.5 shrink-0" style={{ color: "var(--text-muted)" }} />;
  };

  return (
    <div
      className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden"
      style={{ backgroundColor: "var(--bg-canvas)" }}
    >
      {/* ================= LEFT PANE (Seamless Adaptive Drill / Notes List) ================= */}
      <div
        tabIndex={0}
        onKeyDown={handleLeftPaneKeyDown}
        aria-label="Sub-notebook drill and notes list"
        className={`${
          mobilePane === "list" ? "flex" : "hidden"
        } md:flex w-full shrink-0 flex-1 md:flex-none min-h-0 flex-col md:border-r focus:outline-none relative`}
        style={{
          backgroundColor: "var(--bg-sidebar)",
          borderColor: "var(--border-subtle)",
          width: isDesktop ? `${paneWidth}px` : undefined,
        }}
      >
        {/* Slim Left Header: Step-back Trail (only when drilled) + Actions */}
        <div
          className="relative shrink-0 px-2.5 py-2 border-b space-y-2"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          {(canStepBack || localDrillTrail.length > 0) && (
            <div className="flex items-center gap-1 min-w-0">
              <button
                type="button"
                onClick={handleStepBack}
                title="Back one level"
                aria-label="Back one level"
                className="h-6 px-1.5 rounded-md inline-flex items-center gap-1 text-[11px] font-medium shrink-0 cursor-pointer hover:bg-[var(--bg-surface-subtle)] transition-colors"
                style={{ color: "var(--text-secondary)" }}
              >
                <ArrowLeft className="w-3 h-3" />
                <span>Back</span>
              </button>
              <div className="flex items-center gap-0.5 min-w-0 overflow-x-auto no-scrollbar text-[11px]">
                {activeSpaceObj && (
                  <button
                    type="button"
                    onClick={() => {
                      setDrillNotebookId(null);
                      setSelectedFacetKey(null);
                      setRightOverride(null);
                    }}
                    className="truncate max-w-[110px] hover:underline cursor-pointer shrink-0"
                    style={{
                      color:
                        localDrillTrail.length === 0
                          ? "var(--text-primary)"
                          : "var(--text-muted)",
                      fontWeight: localDrillTrail.length === 0 ? 600 : 400,
                    }}
                  >
                    {activeSpaceObj.name}
                  </button>
                )}
                {localDrillTrail.map((anc, idx) => {
                  const isLast = idx === localDrillTrail.length - 1;
                  return (
                    <React.Fragment key={anc.id}>
                      {(idx > 0 || activeSpaceObj) && (
                        <ChevronRight
                          className="w-3 h-3 shrink-0 opacity-50"
                          style={{ color: "var(--text-muted)" }}
                        />
                      )}
                      <button
                        type="button"
                        onClick={() => handleDrillIntoNotebook(anc.id)}
                        className="truncate max-w-[120px] hover:underline cursor-pointer shrink-0"
                        style={{
                          color: isLast
                            ? "var(--text-primary)"
                            : "var(--text-muted)",
                          fontWeight: isLast ? 600 : 400,
                        }}
                      >
                        {anc.name}
                      </button>
                    </React.Fragment>
                  );
                })}
              </div>
            </div>
          )}

          {/* Unified Two-Row Toolbar: Actions Row + Filter Input */}
          <div className="flex items-center justify-between gap-1.5">
            {/* Compact Display / Lens / View Mode Popover */}
            <div ref={displayRef} className="relative">
              <button
                type="button"
                onClick={() => setDisplayOpen((o) => !o)}
                aria-haspopup="dialog"
                aria-expanded={displayOpen}
                title="Split view options & grouping lens"
                aria-label="Split display options"
                className="h-7 w-7 rounded-md border inline-flex items-center justify-center shrink-0 cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
                style={{
                  backgroundColor:
                    displayOpen || lens !== "auto"
                      ? "var(--accent-soft)"
                      : "var(--bg-surface)",
                  borderColor:
                    displayOpen || lens !== "auto"
                      ? "var(--accent)"
                      : "var(--border-subtle)",
                  color:
                    displayOpen || lens !== "auto"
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
                  className="absolute left-0 top-[calc(100%+6px)] z-50 w-[236px] max-w-[calc(100vw-32px)] max-h-[70dvh] overflow-y-auto rounded-xl border p-2 space-y-2.5"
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
                      Left Pane Lens
                    </div>
                    <div className="space-y-0.5">
                      {LENS_OPTIONS.map((opt) => {
                        const active = lens === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => handleSetLens(opt.id)}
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
                      Density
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
                  {showRightViewToggle && (
                    <>
                      <div
                        className="h-px"
                        style={{ backgroundColor: "var(--border-subtle)" }}
                      />
                      <div className="space-y-1">
                        <div
                          className="px-1.5 text-[10px] font-mono uppercase tracking-wider"
                          style={{ color: "var(--text-muted)" }}
                        >
                          Folder Preview View
                        </div>
                        <div
                          className="grid grid-cols-3 p-0.5 rounded-lg border"
                          style={{
                            backgroundColor: "var(--bg-canvas)",
                            borderColor: "var(--border-subtle)",
                          }}
                        >
                          {(
                            [
                              { id: "grid", label: "Grid" },
                              { id: "table", label: "Table" },
                              { id: "editor", label: "Editor" },
                            ] as const
                          ).map((mode) => {
                            const active = effectiveRightMode === mode.id;
                            return (
                              <button
                                key={mode.id}
                                type="button"
                                onClick={() => {
                                  if (
                                    mode.id === "editor" &&
                                    !activeNote &&
                                    rightPaneNotes.length > 0
                                  ) {
                                    onSelectNote(rightPaneNotes[0].id);
                                  }
                                  setRightOverride(mode.id);
                                }}
                                aria-pressed={active}
                                className="h-6 rounded-md text-[11px] font-medium cursor-pointer transition-colors"
                                style={{
                                  backgroundColor: active
                                    ? "var(--bg-surface)"
                                    : "transparent",
                                  color: active
                                    ? "var(--text-primary)"
                                    : "var(--text-muted)",
                                }}
                              >
                                {mode.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {effectiveLens === "subnotebook" && scopeKind !== "archive" && (
                <button
                  type="button"
                  onClick={() => onCreateSubNotebook(currentNotebookId)}
                  title="New sub-notebook here"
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
              )}

              {scopeKind !== "archive" && (
                <button
                  type="button"
                  onClick={() =>
                    onCreateNote({
                      notebookId: currentNotebookId,
                      parentId: null,
                    })
                  }
                  title="New note here"
                  aria-label="New note"
                  className="h-7 w-7 rounded-md inline-flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                  style={{
                    backgroundColor: "var(--accent)",
                    color: "var(--accent-fg)",
                  }}
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Row B: Compact Filter Input */}
          <div
            className="h-7 px-2 rounded-md border flex items-center gap-1.5"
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
              placeholder="Filter Here"
              aria-label={
                isLeafMode ? "Filter notes" : "Filter notebooks and notes"
              }
              className="flex-1 min-w-0 bg-transparent text-xs outline-none placeholder:opacity-65"
              style={{ color: "var(--text-primary)" }}
            />
            {inlineQuery && (
              <button
                type="button"
                onClick={() => setInlineQuery("")}
                aria-label="Clear filter"
                className="opacity-70 hover:opacity-100 cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>

        {/* Left Pane Body */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-2 space-y-3">
          {leftNavRows.length === 0 ? (
            <div
              className="py-10 px-4 text-center text-xs space-y-1.5"
              style={{ color: "var(--text-muted)" }}
            >
              <FileText className="w-5 h-5 mx-auto opacity-45" />
              <p>
                {queryNorm
                  ? "Nothing matches your filter."
                  : "No sub-notebooks or notes here yet."}
              </p>
            </div>
          ) : (
            <>
              {/* Sub-notebooks Section */}
              {effectiveLens === "subnotebook" && childSubNotebooks.length > 0 && (
                <div className="space-y-0.5">
                  {showLeftSectionHeaders && (
                    <div
                      className="px-2 pb-1 text-[10px] font-mono uppercase tracking-wider flex items-center justify-between"
                      style={{ color: "var(--text-muted)" }}
                    >
                      <span>Sub-notebooks</span>
                      <span className="tabular-nums">
                        {childSubNotebooks.length}
                      </span>
                    </div>
                  )}
                  {childSubNotebooks.map((nb) => {
                    const rowKey = `nb:${nb.id}`;
                    const focused = focusedRowKey === rowKey;
                    const dropActive = dragHoverTarget === rowKey;
                    const noteCount = getSubtreeNoteCount(nb.id);
                    const subCount = countDescendantNotebooks(
                      nb.id,
                      notebookChildrenMap,
                    );
                    return (
                      <button
                        key={nb.id}
                        ref={(el) => {
                          rowRefs.current[rowKey] = el;
                        }}
                        type="button"
                        onClick={() => {
                          setFocusedRowKey(rowKey);
                          handleDrillIntoNotebook(nb.id);
                        }}
                        onContextMenu={(e) => {
                          if (!onNotebookContextMenu) return;
                          e.preventDefault();
                          onNotebookContextMenu(nb, e);
                        }}
                        onDragOver={(e) => {
                          if (!onDropNotesOnNotebook || !hasNoteDragMime(e))
                            return;
                          e.preventDefault();
                          setDragHoverTarget(rowKey);
                        }}
                        onDragLeave={() => {
                          if (dragHoverTarget === rowKey)
                            setDragHoverTarget(null);
                        }}
                        onDrop={(e) => handleDropOnNotebook(e, nb.id)}
                        className={`w-full px-2 ${
                          isCompact ? "py-1.5" : "py-2"
                        } rounded-lg flex items-center justify-between gap-2 text-left cursor-pointer transition-colors hover:bg-[var(--bg-surface-subtle)]`}
                        style={{
                          backgroundColor: dropActive
                            ? "var(--accent-soft)"
                            : focused
                              ? "var(--bg-surface-subtle)"
                              : "transparent",
                          outline: dropActive
                            ? "1.5px solid var(--accent)"
                            : "none",
                        }}
                      >
                        <div className="min-w-0 flex items-center gap-2">
                          <DynamicIcon
                            name={resolveNotebookIconName(nb.icon)}
                            className="w-3.5 h-3.5 shrink-0"
                            style={{ color: nb.color || "var(--accent)" }}
                          />
                          <span
                            className={`text-xs font-medium ${
                              subNotebookWrapTitle
                                ? "line-clamp-2 leading-snug"
                                : "truncate"
                            }`}
                            style={{ color: "var(--text-primary)" }}
                          >
                            {nb.name}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {subCount > 0 && (
                            <span
                              className="text-[10px] font-mono tabular-nums px-1 py-0.5 rounded"
                              style={{
                                backgroundColor: "var(--bg-canvas)",
                                color: "var(--text-muted)",
                              }}
                              title={`${subCount} nested sub-notebook${subCount === 1 ? "" : "s"}`}
                            >
                              {subCount} sub
                            </span>
                          )}
                          <span
                            className="text-[10.5px] font-mono tabular-nums"
                            style={{ color: "var(--text-muted)" }}
                          >
                            {noteCount}
                          </span>
                          <ChevronRight
                            className="w-3.5 h-3.5 opacity-55"
                            style={{ color: "var(--text-muted)" }}
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Facet Groups (Spaces in Smart Views, or optional Tag/Type/Date/Pinned lens) */}
              {effectiveLens !== "subnotebook" &&
                effectiveLens !== "none" &&
                facetGroups.length > 0 && (
                  <div className="space-y-0.5">
                    {facetGroups.map((facet) => {
                      const active =
                        selectedFacetKey === facet.key ||
                        focusedRowKey === facet.key;
                      const dropActive = dragHoverTarget === facet.key;
                      const canDrop =
                        (facet.tag !== undefined && Boolean(onDropNotesOnTag)) ||
                        (facet.pinnedValue !== undefined &&
                          Boolean(onDropNotesOnPinned));
                      const spaceSubCount =
                        facet.kind === "space" && facet.notebookIds
                          ? facet.notebookIds.length
                          : 0;
                      return (
                        <button
                          key={facet.key}
                          ref={(el) => {
                            rowRefs.current[facet.key] = el;
                          }}
                          type="button"
                          onClick={() => {
                            setFocusedRowKey(facet.key);
                            if (facet.kind === "space" && facet.spaceId) {
                              handleDrillIntoSpace(facet.spaceId);
                            } else {
                              setSelectedFacetKey(facet.key);
                              setRightOverride("grid");
                            }
                          }}
                          onDragOver={(e) => {
                            if (!canDrop || !hasNoteDragMime(e)) return;
                            e.preventDefault();
                            setDragHoverTarget(facet.key);
                          }}
                          onDragLeave={() => {
                            if (dragHoverTarget === facet.key)
                              setDragHoverTarget(null);
                          }}
                          onDrop={(e) => handleDropOnFacet(e, facet)}
                          className={`w-full px-2 ${
                            isCompact ? "py-1.5" : "py-2"
                          } rounded-lg flex items-center justify-between gap-2 text-left cursor-pointer transition-colors hover:bg-[var(--bg-surface-subtle)]`}
                          style={{
                            backgroundColor: dropActive
                              ? "var(--accent-soft)"
                              : active
                                ? "var(--accent-soft)"
                                : "transparent",
                            outline: dropActive
                              ? "1.5px solid var(--accent)"
                              : "none",
                          }}
                        >
                          <div className="min-w-0 flex items-center gap-2">
                            {renderFacetIcon(facet)}
                            <span
                              className="text-xs font-medium truncate"
                              style={{
                                color: active
                                  ? "var(--accent)"
                                  : "var(--text-primary)",
                              }}
                            >
                              {facet.label}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {spaceSubCount > 0 && (
                              <span
                                className="text-[10px] font-mono tabular-nums px-1 py-0.5 rounded"
                                style={{
                                  backgroundColor: "var(--bg-canvas)",
                                  color: "var(--text-muted)",
                                }}
                              >
                                {spaceSubCount} nb
                              </span>
                            )}
                            <span
                              className="text-[10.5px] font-mono tabular-nums"
                              style={{ color: "var(--text-muted)" }}
                            >
                              {facet.items.length}
                            </span>
                            {facet.kind === "space" && facet.spaceId && (
                              <ChevronRight
                                className="w-3.5 h-3.5 opacity-55"
                                style={{ color: "var(--text-muted)" }}
                              />
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}

              {/* Direct Root Notes (shown directly below Sub-notebooks in mixed notebooks, or standalone on leaves!) */}
              {(effectiveLens === "subnotebook" || effectiveLens === "none") &&
                directNotesAtLevel.length > 0 && (
                  <div className="space-y-0.5">
                    {showLeftSectionHeaders && (
                      <div
                        className="px-2 pt-1 pb-1 text-[10px] font-mono uppercase tracking-wider flex items-center justify-between"
                        style={{ color: "var(--text-muted)" }}
                      >
                        <span>Direct Notes</span>
                        <span className="tabular-nums">
                          {directNotesAtLevel.length}
                        </span>
                      </div>
                    )}
                    {directNotesAtLevel.map((note) => {
                      const rowKey = `note:${note.id}`;
                      const isSelected =
                        effectiveRightMode === "editor" &&
                        activeNote?.id === note.id;
                      const isFocused = focusedRowKey === rowKey;
                      const preview = isCompact
                        ? ""
                        : getNotePreviewText(note, noteBodiesMap);
                      const subCount = subPageCountMap.get(note.id) || 0;

                      return (
                        <button
                          key={note.id}
                          ref={(el) => {
                            rowRefs.current[rowKey] = el;
                          }}
                          type="button"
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
                          onClick={() => {
                            setFocusedRowKey(rowKey);
                            onSelectNote(note.id);
                            setRightOverride("editor");
                            setMobilePane("editor");
                          }}
                          onContextMenu={(e) => onNoteContextMenu(note, e)}
                          className={`w-full px-2 ${
                            isCompact ? "py-1.5" : "py-2"
                          } rounded-lg text-left cursor-pointer transition-colors hover:bg-[var(--bg-surface-subtle)]`}
                          style={{
                            backgroundColor: isSelected
                              ? "var(--accent-soft)"
                              : isFocused
                                ? "var(--bg-surface-subtle)"
                                : "transparent",
                          }}
                        >
                          <div className="flex items-start gap-2 min-w-0">
                            {showIcon && (
                              <NotePageIcon
                                icon={note.icon}
                                className="w-3.5 h-3.5 mt-0.5 shrink-0"
                              />
                            )}
                            <div className="min-w-0 flex-1 space-y-0.5">
                              <div className="flex items-center justify-between gap-1.5 min-w-0">
                                {wrapTitle ? (
                                  <span
                                    className="text-xs font-medium min-w-0 flex-1 break-words leading-snug"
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
                                    title={note.title || "Untitled Note"}
                                    className="text-xs font-medium min-w-0 flex-1"
                                    style={{
                                      color: isSelected
                                        ? "var(--accent)"
                                        : "var(--text-primary)",
                                    }}
                                  />
                                )}
                                {note.pinned && (
                                  <Pin
                                    className="w-3 h-3 shrink-0"
                                    style={{ color: "var(--accent)" }}
                                  />
                                )}
                              </div>
                              {!isCompact && preview && (
                                <p
                                  className="text-[11px] truncate"
                                  style={{ color: "var(--text-muted)" }}
                                >
                                  {preview}
                                </p>
                              )}
                              <div
                                className="flex items-center gap-1.5 text-[10px] font-mono tabular-nums"
                                style={{ color: "var(--text-muted)" }}
                              >
                                <span>
                                  {formatShortDate(note.updatedAt || note.createdAt)}
                                </span>
                                {subCount > 0 && (
                                  <span>· {subCount} sub</span>
                                )}
                              </div>
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
            </>
          )}
        </div>

        {/* Draggable Hairline Resize Handle */}
        <div
          onPointerDown={startResize}
          title="Drag to resize Split panes"
          className="hidden md:block absolute right-0 top-0 bottom-0 w-1.5 -mr-0.5 cursor-col-resize z-20 transition-colors hover:bg-[var(--accent)]/40"
          style={{
            backgroundColor: isResizing
              ? "color-mix(in srgb, var(--accent) 55%, transparent)"
              : "transparent",
          }}
        />
      </div>

      {/* ================= RIGHT PANE (Adaptive Overview Grid/Table or Live Editor) ================= */}
      <div
        className={`${
          mobilePane === "editor" ? "flex" : "hidden"
        } md:flex flex-1 min-w-0 min-h-0 flex-col overflow-hidden`}
        style={{ backgroundColor: "var(--bg-canvas)" }}
      >
        {/* Right Pane Header (Shown when browsing Grid/Table folder overview) */}
        {effectiveRightMode !== "editor" && (
          <div
            className="shrink-0 h-10 px-3 sm:px-4 border-b flex items-center justify-between gap-2"
            style={{
              backgroundColor: "var(--bg-sidebar)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => setMobilePane("list")}
                className="md:hidden h-6 w-6 rounded-md inline-flex items-center justify-center shrink-0 cursor-pointer hover:bg-[var(--bg-surface-subtle)]"
                style={{ color: "var(--text-secondary)" }}
                aria-label="Back to list"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
              </button>
              <span
                className="text-xs font-semibold truncate"
                style={{ color: "var(--text-primary)" }}
              >
                {rightHeaderTitle}
              </span>
              <span
                className="text-[11px] font-mono tabular-nums shrink-0"
                style={{ color: "var(--text-muted)" }}
              >
                {rightPaneNotes.length}
              </span>
            </div>

            {showRightViewToggle && (
              <div
                role="group"
                aria-label="Right pane view"
                className="inline-flex items-center h-6 p-0.5 rounded-md border shrink-0"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                {(
                  [
                    { id: "grid", label: "Grid", icon: LayoutGrid },
                    { id: "table", label: "Table", icon: Table2 },
                    { id: "editor", label: "Editor", icon: FileText },
                  ] as const
                ).map((mode) => {
                  const Icon = mode.icon;
                  const active = effectiveRightMode === mode.id;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => {
                        if (
                          mode.id === "editor" &&
                          !activeNote &&
                          rightPaneNotes.length > 0
                        ) {
                          onSelectNote(rightPaneNotes[0].id);
                        }
                        setRightOverride(mode.id);
                      }}
                      aria-pressed={active}
                      className="h-5 px-2 rounded text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer transition-colors"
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
            )}
          </div>
        )}

        {/* Right Pane Body */}
        {effectiveRightMode === "editor" ? (
          activeNote ? (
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
              onMobileBack={() => setMobilePane("list")}
              compactHeader={isDesktop && paneWidth > 380}
            />
          ) : (
            <div
              className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-2"
              style={{ color: "var(--text-muted)" }}
            >
              <FileText className="w-6 h-6 opacity-40" />
              <div
                className="text-sm font-medium"
                style={{ color: "var(--text-secondary)" }}
              >
                No note selected
              </div>
              <p className="text-xs max-w-xs">
                Pick a note on the left or create a new one in this notebook.
              </p>
            </div>
          )
        ) : rightPaneNotes.length === 0 ? (
          <div
            className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-2"
            style={{ color: "var(--text-muted)" }}
          >
            <Layers className="w-6 h-6 opacity-40" />
            <div
              className="text-sm font-medium"
              style={{ color: "var(--text-secondary)" }}
            >
              {queryNorm ? "No matching notes" : "Empty level"}
            </div>
            <p className="text-xs max-w-xs">
              {queryNorm
                ? "Try clearing the filter inside the left pane."
                : "Drill into a sub-notebook or create a new note."}
            </p>
          </div>
        ) : effectiveRightMode === "table" ? (
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
            {rightSections.map((sec) => {
              const showHeading = Boolean(sec.label);
              const collapsed = showHeading && Boolean(collapsedRightSections[sec.key]);
              return (
                <div key={sec.key}>
                  {showHeading && (
                    <button
                      type="button"
                      onClick={() =>
                        setCollapsedRightSections((prev) => ({
                          ...prev,
                          [sec.key]: !prev[sec.key],
                        }))
                      }
                      className="w-full px-4 py-1.5 border-b flex items-center justify-between text-[10.5px] font-mono uppercase tracking-wider cursor-pointer"
                      style={{
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-muted)",
                        backgroundColor: "var(--bg-surface-subtle)",
                      }}
                    >
                      <span className="inline-flex items-center gap-1">
                        {collapsed ? (
                          <ChevronRight className="w-3 h-3" />
                        ) : (
                          <ChevronDown className="w-3 h-3" />
                        )}
                        <span>{sec.label}</span>
                      </span>
                      <span className="tabular-nums">{sec.items.length}</span>
                    </button>
                  )}
                  {!collapsed &&
                    sec.items.map((note) => {
                      const nb = note.notebookId
                        ? notebookMap.get(note.notebookId)
                        : null;
                      return (
                        <button
                          key={note.id}
                          type="button"
                          onClick={() => {
                            onSelectNote(note.id);
                            setRightOverride("editor");
                            setMobilePane("editor");
                          }}
                          onContextMenu={(e) => onNoteContextMenu(note, e)}
                          className="w-full px-4 py-2 border-b flex items-center justify-between gap-3 text-left cursor-pointer transition-colors hover:bg-[var(--bg-surface-subtle)]"
                          style={{ borderColor: "var(--border-subtle)" }}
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
                          <div
                            className="flex items-center gap-3 shrink-0 text-[11px]"
                            style={{ color: "var(--text-muted)" }}
                          >
                            {nb && (
                              <span className="hidden sm:inline truncate max-w-[140px]">
                                {nb.name}
                              </span>
                            )}
                            <span className="font-mono tabular-nums">
                              {formatShortDate(note.updatedAt || note.createdAt)}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-3 sm:p-4 space-y-4">
            {rightSections.map((sec) => {
              const showHeading = Boolean(sec.label);
              const collapsed = showHeading && Boolean(collapsedRightSections[sec.key]);
              return (
                <div key={sec.key} className="space-y-2.5">
                  {showHeading && (
                    <button
                      type="button"
                      onClick={() =>
                        setCollapsedRightSections((prev) => ({
                          ...prev,
                          [sec.key]: !prev[sec.key],
                        }))
                      }
                      aria-expanded={!collapsed}
                      className="w-full flex items-center justify-between gap-2 px-0.5 py-0.5 text-left cursor-pointer hover:text-[var(--text-primary)]"
                      style={{ color: "var(--text-muted)" }}
                    >
                      <span className="inline-flex items-center gap-1.5 text-[10.5px] font-mono uppercase tracking-wider">
                        {collapsed ? (
                          <ChevronRight className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                        <span>{sec.label}</span>
                      </span>
                      <span className="text-[11px] font-mono tabular-nums">
                        {sec.items.length}
                      </span>
                    </button>
                  )}

                  {!collapsed && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                      {sec.items.map((note) =>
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
                              e.preventDefault();
                              e.stopPropagation();
                              onSelectNote(note.id);
                              setRightOverride("editor");
                              setMobilePane("editor");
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
                              setRightOverride("editor");
                              setMobilePane("editor");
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
            })}
          </div>
        )}
      </div>
    </div>
  );
};
