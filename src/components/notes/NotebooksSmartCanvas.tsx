import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  FolderPlus,
  FolderTree,
  LayoutGrid,
  Pencil,
  Plus,
  Search,
  Table2,
  Trash2,
  X,
} from "lucide-react";
import { DynamicIcon } from "../IconLibrary";
import { getNotebookAncestorChain } from "../../lib/noteGraphUtils";
import { formatShortDate } from "../../utils/date";
import type { NoteNotebook } from "../../types";

export type NotebooksSmartDisplayMode = "hierarchy" | "grid" | "table";
export type NotebooksSmartSortBy = "order" | "name" | "notes" | "subnotebooks";

const DISPLAY_MODE_STORAGE_KEY = "kanso_notebooks_smart_view_mode_v1";
const SORT_BY_STORAGE_KEY = "kanso_notebooks_smart_sort_by_v1";

const LEGACY_EMOJI_ICON_MAP: Record<string, string> = {
  "📚": "BookOpen",
  "🌿": "Leaf",
  "✍️": "PenLine",
  "📓": "NotebookPen",
  "📝": "FileText",
};

function resolveNotebookIconName(rawIcon?: string): string {
  if (!rawIcon) return "BookOpen";
  return LEGACY_EMOJI_ICON_MAP[rawIcon] || rawIcon;
}

export interface NotebookComputedStats {
  totalNotes: number;
  totalSubNotebooks: number;
  latestUpdatedMs: number;
}

interface NotebooksSmartCanvasProps {
  notebooks: NoteNotebook[];
  notebookMap: Map<string, NoteNotebook>;
  notebookChildrenMap: Map<string, NoteNotebook[]>;
  directNoteCounts: Map<string, number>;
  notebookStatsMap: Map<string, NotebookComputedStats>;
  onOpenNotebook: (notebookId: string) => void;
  onCreateNotebook: (parentId: string | null) => void;
  onEditNotebook: (notebook: NoteNotebook) => void;
  onDeleteNotebook: (notebook: NoteNotebook) => void;
}

export const NotebooksSmartCanvas: React.FC<NotebooksSmartCanvasProps> = ({
  notebooks,
  notebookMap,
  notebookChildrenMap,
  directNoteCounts,
  notebookStatsMap,
  onOpenNotebook,
  onCreateNotebook,
  onEditNotebook,
  onDeleteNotebook,
}) => {
  const [displayMode, setDisplayMode] = useState<NotebooksSmartDisplayMode>(
    () => {
      try {
        const saved = localStorage.getItem(DISPLAY_MODE_STORAGE_KEY);
        if (saved === "hierarchy" || saved === "grid" || saved === "table") {
          return saved;
        }
      } catch {
        // Ignore storage errors
      }
      return "hierarchy";
    },
  );

  const [sortBy, setSortBy] = useState<NotebooksSmartSortBy>(() => {
    try {
      const saved = localStorage.getItem(SORT_BY_STORAGE_KEY);
      if (
        saved === "order" ||
        saved === "name" ||
        saved === "notes" ||
        saved === "subnotebooks"
      ) {
        return saved;
      }
    } catch {
      // Ignore storage errors
    }
    return "order";
  });

  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [search, setSearch] = useState("");
  const [collapsedIds, setCollapsedIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    try {
      localStorage.setItem(DISPLAY_MODE_STORAGE_KEY, displayMode);
    } catch {
      // Ignore storage errors
    }
  }, [displayMode]);

  useEffect(() => {
    try {
      localStorage.setItem(SORT_BY_STORAGE_KEY, sortBy);
    } catch {
      // Ignore storage errors
    }
  }, [sortBy]);

  const sortNotebookList = useMemo(() => {
    return (list: NoteNotebook[]) => {
      if (sortBy === "order") {
        return [...list];
      }
      return [...list].sort((a, b) => {
        let cmp = 0;
        if (sortBy === "name") {
          cmp = a.name.localeCompare(b.name);
        } else if (sortBy === "notes") {
          const aCount = notebookStatsMap.get(a.id)?.totalNotes ?? 0;
          const bCount = notebookStatsMap.get(b.id)?.totalNotes ?? 0;
          cmp = aCount - bCount;
        } else if (sortBy === "subnotebooks") {
          const aSub = notebookStatsMap.get(a.id)?.totalSubNotebooks ?? 0;
          const bSub = notebookStatsMap.get(b.id)?.totalSubNotebooks ?? 0;
          cmp = aSub - bSub;
        }
        if (cmp === 0) cmp = a.name.localeCompare(b.name);
        return sortDir === "asc" ? cmp : -cmp;
      });
    };
  }, [sortBy, sortDir, notebookStatsMap]);

  const normalizedSearch = search.trim().toLowerCase();

  // Compute ancestor paths once for all notebooks
  const ancestorPathMap = useMemo(() => {
    const map = new Map<string, string>();
    notebooks.forEach((nb) => {
      const chain = getNotebookAncestorChain(nb.id, notebookMap);
      map.set(
        nb.id,
        chain.map((ancestor) => ancestor.name).join(" / "),
      );
    });
    return map;
  }, [notebooks, notebookMap]);

  // Visible notebooks in Hierarchy mode (keep ancestors if a descendant matches search)
  const visibleTreeIds = useMemo(() => {
    if (!normalizedSearch) return null;
    const vis = new Set<string>();
    const visited = new Set<string>();
    const visit = (nb: NoteNotebook): boolean => {
      if (visited.has(nb.id)) return vis.has(nb.id);
      visited.add(nb.id);
      const pathHay = (ancestorPathMap.get(nb.id) || "").toLowerCase();
      const selfMatches =
        nb.name.toLowerCase().includes(normalizedSearch) ||
        pathHay.includes(normalizedSearch);
      let childMatches = false;
      for (const child of notebookChildrenMap.get(nb.id) || []) {
        if (visit(child)) childMatches = true;
      }
      if (selfMatches || childMatches) {
        vis.add(nb.id);
        return true;
      }
      return false;
    };
    (notebookChildrenMap.get("__root__") || []).forEach((root) => visit(root));
    return vis;
  }, [normalizedSearch, ancestorPathMap, notebookChildrenMap]);

  // Flat list of filtered & sorted notebooks for Grid & Table modes
  const flatFilteredNotebooks = useMemo(() => {
    const base = normalizedSearch
      ? notebooks.filter((nb) => {
          const path = (ancestorPathMap.get(nb.id) || "").toLowerCase();
          return (
            nb.name.toLowerCase().includes(normalizedSearch) ||
            path.includes(normalizedSearch)
          );
        })
      : notebooks;
    return sortNotebookList(base);
  }, [notebooks, normalizedSearch, ancestorPathMap, sortNotebookList]);

  const rootNotebooks = useMemo(() => {
    const roots = notebookChildrenMap.get("__root__") || [];
    const filtered = visibleTreeIds
      ? roots.filter((nb) => visibleTreeIds.has(nb.id))
      : roots;
    return sortNotebookList(filtered);
  }, [notebookChildrenMap, visibleTreeIds, sortNotebookList]);

  const parentNotebookIds = useMemo(
    () =>
      notebooks
        .filter((nb) => (notebookChildrenMap.get(nb.id)?.length || 0) > 0)
        .map((nb) => nb.id),
    [notebooks, notebookChildrenMap],
  );

  const hasNestedNotebooks = parentNotebookIds.length > 0;
  const areAllCollapsed =
    hasNestedNotebooks &&
    parentNotebookIds.every((id) => Boolean(collapsedIds[id]));

  const handleToggleCollapseAll = () => {
    if (areAllCollapsed) {
      setCollapsedIds({});
      return;
    }
    const next: Record<string, boolean> = {};
    parentNotebookIds.forEach((id) => {
      next[id] = true;
    });
    setCollapsedIds(next);
  };

  const toggleExpanded = (notebookId: string) => {
    setCollapsedIds((prev) => ({
      ...prev,
      [notebookId]: !prev[notebookId],
    }));
  };

  const rootCount = (notebookChildrenMap.get("__root__") || []).length;
  const nestedCount = Math.max(0, notebooks.length - rootCount);

  const renderHierarchyBranch = (
    nb: NoteNotebook,
    depth: number,
    ancestorContinuations: boolean[],
    isLastSibling: boolean,
    visited: Set<string>,
  ): React.ReactNode => {
    if (visited.has(nb.id)) return null;
    const nextVisited = new Set(visited);
    nextVisited.add(nb.id);

    const rawChildren = notebookChildrenMap.get(nb.id) || [];
    const visibleChildren = sortNotebookList(
      visibleTreeIds
        ? rawChildren.filter((c) => visibleTreeIds.has(c.id))
        : rawChildren,
    );
    const hasChildren = rawChildren.length > 0;
    const isExpanded = normalizedSearch ? visibleChildren.length > 0 : !collapsedIds[nb.id];

    const stats = notebookStatsMap.get(nb.id) ?? {
      totalNotes: directNoteCounts.get(nb.id) || 0,
      totalSubNotebooks: rawChildren.length,
      latestUpdatedMs: new Date(nb.updatedAt || nb.createdAt).getTime(),
    };
    const directNotes = directNoteCounts.get(nb.id) || 0;
    const iconName = resolveNotebookIconName(nb.icon);

    return (
      <div key={nb.id} className="relative">
        <div className="flex items-stretch">
          {/* Vertical Spine & Branch Connectors for Nested Depth */}
          {depth > 0 && (
            <div className="flex items-stretch shrink-0" aria-hidden="true">
              {ancestorContinuations.map((hasLine, idx) => (
                <div key={idx} className="relative w-6 sm:w-7 shrink-0">
                  {hasLine && (
                    <span
                      className="absolute top-0 bottom-0 left-3 w-px"
                      style={{ backgroundColor: "var(--spine-line)" }}
                    />
                  )}
                </div>
              ))}
              {/* Current depth elbow connector */}
              <div className="relative w-6 sm:w-7 shrink-0">
                {/* Upper trunk + horizontal elbow to card */}
                <span
                  className="absolute top-0 left-3 w-3 sm:w-4 h-1/2 border-l border-b rounded-bl-md"
                  style={{ borderColor: "var(--spine-line)" }}
                />
                {/* Lower continuation trunk if there are more siblings */}
                {!isLastSibling && (
                  <span
                    className="absolute top-1/2 bottom-0 left-3 w-px"
                    style={{ backgroundColor: "var(--spine-line)" }}
                  />
                )}
              </div>
            </div>
          )}

          {/* Notebook Chart Node Card */}
          <div className="flex-1 min-w-0 py-1">
            <div
              role="button"
              tabIndex={0}
              onClick={() => onOpenNotebook(nb.id)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onOpenNotebook(nb.id);
                }
              }}
              className="group relative flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl border transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-surface-hover)] cursor-pointer"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
            >
              {/* Short trunk stub below expanded parent icon rail */}
              {hasChildren && isExpanded && visibleChildren.length > 0 && (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3 -bottom-[5px] w-px h-[5px]"
                  style={{ backgroundColor: "var(--spine-line)" }}
                />
              )}

              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                {hasChildren ? (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleExpanded(nb.id);
                    }}
                    title={isExpanded ? "Collapse sub-notebooks" : "Expand sub-notebooks"}
                    aria-label={
                      isExpanded
                        ? `Collapse ${nb.name}`
                        : `Expand ${nb.name}`
                    }
                    className="w-6 h-6 -ml-1 rounded-md flex items-center justify-center hover:bg-[var(--bg-surface-subtle)] cursor-pointer shrink-0 transition-colors"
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
                    className="w-6 h-6 -ml-1 flex items-center justify-center shrink-0"
                    aria-hidden="true"
                  >
                    <span
                      className="w-1.5 h-1.5 rounded-full opacity-35"
                      style={{ backgroundColor: "var(--text-muted)" }}
                    />
                  </span>
                )}

                <span
                  className="w-7 h-7 rounded-lg border flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: "var(--bg-surface-subtle)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--accent)",
                  }}
                >
                  <DynamicIcon name={iconName} className="w-3.5 h-3.5" />
                </span>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="font-display text-[13.5px] font-semibold truncate leading-snug"
                      style={{ color: "var(--text-primary)" }}
                    >
                      {nb.name}
                    </span>
                  </div>
                  <div
                    className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono tabular-nums mt-0.5"
                    style={{ color: "var(--text-muted)" }}
                  >
                    <span
                      title={
                        directNotes !== stats.totalNotes
                          ? `${directNotes} direct · ${stats.totalNotes} total`
                          : undefined
                      }
                    >
                      {stats.totalNotes}{" "}
                      {stats.totalNotes === 1 ? "note" : "notes"}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {rawChildren.length}{" "}
                      {rawChildren.length === 1
                        ? "sub-notebook"
                        : "sub-notebooks"}
                    </span>
                  </div>
                </div>
              </div>

              {/* Quick Actions */}
              <div className="flex items-center gap-1 shrink-0">
                <div className="flex items-center gap-0.5 opacity-100 lg:opacity-0 lg:group-hover:opacity-100 lg:focus-within:opacity-100 transition-opacity">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onCreateNotebook(nb.id);
                    }}
                    title="New sub-notebook"
                    aria-label={`Add sub-notebook to ${nb.name}`}
                    className="h-7 px-2 rounded-md text-[11px] font-medium inline-flex items-center gap-1 hover:bg-[var(--bg-surface-subtle)] cursor-pointer transition-colors"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    <FolderPlus className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Sub</span>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onEditNotebook(nb);
                    }}
                    title="Edit or move notebook"
                    aria-label={`Edit ${nb.name}`}
                    className="h-7 w-7 rounded-md inline-flex items-center justify-center hover:bg-[var(--bg-surface-subtle)] cursor-pointer transition-colors"
                    style={{ color: "var(--text-muted)" }}
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteNotebook(nb);
                    }}
                    title="Delete notebook"
                    aria-label={`Delete ${nb.name}`}
                    className="h-7 w-7 rounded-md inline-flex items-center justify-center hover:bg-[var(--bg-surface-subtle)] cursor-pointer transition-colors"
                    style={{ color: "var(--danger)" }}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <ArrowUpRight
                  className="hidden sm:block w-3.5 h-3.5 opacity-0 group-hover:opacity-75 transition-opacity shrink-0"
                  style={{ color: "var(--text-muted)" }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Recursive Nested Sub-notebooks */}
        {hasChildren && isExpanded && visibleChildren.length > 0 && (
          <div>
            {visibleChildren.map((child, idx) =>
              renderHierarchyBranch(
                child,
                depth + 1,
                depth > 0
                  ? [...ancestorContinuations, !isLastSibling]
                  : ancestorContinuations,
                idx === visibleChildren.length - 1,
                nextVisited,
              ),
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Notebooks Smart View Controls Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 flex-1 min-w-[200px]">
          <div
            className="flex items-center gap-1.5 h-8 px-2.5 rounded-lg border flex-1 max-w-sm"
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
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter notebooks or parent path..."
              aria-label="Filter notebooks"
              className="flex-1 min-w-0 bg-transparent text-xs outline-none"
              style={{ color: "var(--text-primary)" }}
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                aria-label="Clear notebook filter"
                className="opacity-70 hover:opacity-100 cursor-pointer"
                style={{ color: "var(--text-muted)" }}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <span
            className="hidden sm:inline-block text-[11px] font-mono tabular-nums whitespace-nowrap"
            style={{ color: "var(--text-muted)" }}
          >
            {notebooks.length}{" "}
            {notebooks.length === 1 ? "notebook" : "notebooks"}
            {nestedCount > 0 ? ` · ${nestedCount} nested` : ""}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Sort Control */}
          <div className="inline-flex items-center gap-1">
            <select
              value={sortBy}
              onChange={(e) => {
                const next = e.target.value as NotebooksSmartSortBy;
                setSortBy(next);
                setSortDir(
                  next === "notes" || next === "subnotebooks" ? "desc" : "asc",
                );
              }}
              aria-label="Sort notebooks"
              className="h-8 px-2.5 rounded-lg border text-xs outline-none cursor-pointer"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              <option value="order">Sort: Custom Order</option>
              <option value="name">Sort: Name A–Z</option>
              <option value="notes">Sort: Notes Count</option>
              <option value="subnotebooks">Sort: Sub-notebooks</option>
            </select>
            {sortBy !== "order" && (
              <button
                type="button"
                onClick={() =>
                  setSortDir((d) => (d === "asc" ? "desc" : "asc"))
                }
                title={
                  sortDir === "asc" ? "Ascending order" : "Descending order"
                }
                aria-label="Toggle notebook sort direction"
                className="h-8 w-8 rounded-lg border inline-flex items-center justify-center transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-secondary)",
                }}
              >
                {sortDir === "asc" ? (
                  <ArrowUp className="w-3.5 h-3.5" />
                ) : (
                  <ArrowDown className="w-3.5 h-3.5" />
                )}
              </button>
            )}
          </div>

          {/* Expand / Collapse All in Hierarchy Mode */}
          {displayMode === "hierarchy" &&
            hasNestedNotebooks &&
            !normalizedSearch && (
              <button
                type="button"
                onClick={handleToggleCollapseAll}
                className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer whitespace-nowrap"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-secondary)",
                }}
              >
                {areAllCollapsed ? (
                  <ChevronsUpDown className="w-3.5 h-3.5" />
                ) : (
                  <ChevronsDownUp className="w-3.5 h-3.5" />
                )}
                <span>{areAllCollapsed ? "Expand all" : "Collapse all"}</span>
              </button>
            )}

          {/* 3-Way Segmented Display Mode Switcher */}
          <div
            role="tablist"
            aria-label="Notebooks display mode"
            className="inline-flex items-center h-8 p-0.5 rounded-lg border shrink-0"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
          >
            {(
              [
                {
                  id: "hierarchy",
                  label: "Hierarchy",
                  icon: FolderTree,
                },
                {
                  id: "grid",
                  label: "Grid",
                  icon: LayoutGrid,
                },
                {
                  id: "table",
                  label: "Table",
                  icon: Table2,
                },
              ] as const
            ).map((mode) => {
              const Icon = mode.icon;
              const active = displayMode === mode.id;
              return (
                <button
                  key={mode.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setDisplayMode(mode.id)}
                  className="h-6.5 px-2.5 inline-flex items-center gap-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
                  style={{
                    backgroundColor: active
                      ? "var(--accent-soft)"
                      : undefined,
                    color: active ? "var(--accent)" : "var(--text-muted)",
                  }}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{mode.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Empty States */}
      {notebooks.length === 0 ? (
        <div
          className="rounded-xl border border-dashed py-14 px-4 text-center space-y-3"
          style={{
            borderColor: "var(--border-subtle)",
            color: "var(--text-muted)",
          }}
        >
          <p className="text-sm font-medium" style={{ color: "var(--text-primary)" }}>
            No notebooks yet
          </p>
          <p className="text-xs max-w-md mx-auto">
            Create top-level notebooks and nested sub-notebooks to organize your notes into clear chapters and topics.
          </p>
          <button
            type="button"
            onClick={() => onCreateNotebook(null)}
            className="h-8 px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-fg)",
            }}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Notebook</span>
          </button>
        </div>
      ) : flatFilteredNotebooks.length === 0 ? (
        <div
          className="rounded-xl border border-dashed py-12 px-4 text-center space-y-2.5"
          style={{
            borderColor: "var(--border-subtle)",
            color: "var(--text-muted)",
          }}
        >
          <p className="text-sm">No notebooks match "{search.trim()}"</p>
          <button
            type="button"
            onClick={() => setSearch("")}
            className="h-7 px-3 rounded-lg border text-xs font-medium hover:bg-[var(--bg-surface-hover)] cursor-pointer"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
          >
            Clear filter
          </button>
        </div>
      ) : displayMode === "hierarchy" ? (
        /* Mode 1 (Default): Vertical Indented Tree Chart with Vertical Spine Lines */
        <div className="space-y-1.5">
          {rootNotebooks.map((root, idx) =>
            renderHierarchyBranch(
              root,
              0,
              [],
              idx === rootNotebooks.length - 1,
              new Set<string>(),
            ),
          )}
        </div>
      ) : displayMode === "grid" ? (
        /* Mode 2: Grid of Notebook Cards */
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {flatFilteredNotebooks.map((nb) => {
            const parentPath = ancestorPathMap.get(nb.id) || "";
            const directSubCount = (notebookChildrenMap.get(nb.id) || []).length;
            const stats = notebookStatsMap.get(nb.id) ?? {
              totalNotes: directNoteCounts.get(nb.id) || 0,
              totalSubNotebooks: directSubCount,
              latestUpdatedMs: new Date(nb.updatedAt || nb.createdAt).getTime(),
            };
            const iconName = resolveNotebookIconName(nb.icon);
            const updatedLabel = formatShortDate(
              new Date(stats.latestUpdatedMs || Date.now()).toISOString(),
            );

            return (
              <div
                key={nb.id}
                role="button"
                tabIndex={0}
                onClick={() => onOpenNotebook(nb.id)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onOpenNotebook(nb.id);
                  }
                }}
                className="group rounded-xl border p-3.5 flex flex-col justify-between gap-3 transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <div className="space-y-2 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-8 h-8 rounded-lg border flex items-center justify-center shrink-0"
                        style={{
                          backgroundColor: "var(--bg-surface-subtle)",
                          borderColor: "var(--border-subtle)",
                          color: "var(--accent)",
                        }}
                      >
                        <DynamicIcon name={iconName} className="w-4 h-4" />
                      </span>
                      <span
                        className="px-2 py-0.5 rounded-md text-[11px] font-medium truncate"
                        style={{
                          backgroundColor: "var(--bg-surface-subtle)",
                          color: "var(--text-muted)",
                        }}
                        title={parentPath || "Top-level notebook"}
                      >
                        {parentPath || "Root"}
                      </span>
                    </div>

                    <div className="flex items-center gap-0.5 opacity-100 lg:opacity-0 lg:group-hover:opacity-100 lg:focus-within:opacity-100 transition-opacity shrink-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onCreateNotebook(nb.id);
                        }}
                        title="New sub-notebook"
                        aria-label={`Add sub-notebook to ${nb.name}`}
                        className="w-7 h-7 rounded-md inline-flex items-center justify-center hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                        style={{ color: "var(--text-muted)" }}
                      >
                        <FolderPlus className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onEditNotebook(nb);
                        }}
                        title="Edit or move notebook"
                        aria-label={`Edit ${nb.name}`}
                        className="w-7 h-7 rounded-md inline-flex items-center justify-center hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                        style={{ color: "var(--text-muted)" }}
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteNotebook(nb);
                        }}
                        title="Delete notebook"
                        aria-label={`Delete ${nb.name}`}
                        className="w-7 h-7 rounded-md inline-flex items-center justify-center hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                        style={{ color: "var(--danger)" }}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div
                    className="font-display text-[14px] font-semibold truncate leading-snug"
                    style={{ color: "var(--text-primary)" }}
                  >
                    {nb.name}
                  </div>
                </div>

                <div
                  className="pt-2.5 border-t flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums"
                  style={{
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-muted)",
                  }}
                >
                  <span className="truncate">
                    {stats.totalNotes}{" "}
                    {stats.totalNotes === 1 ? "note" : "notes"} ·{" "}
                    {directSubCount}{" "}
                    {directSubCount === 1 ? "sub-notebook" : "sub-notebooks"}
                  </span>
                  <span className="shrink-0">{updatedLabel}</span>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* Mode 3: Structured Table View */
        <div
          className="rounded-xl border overflow-hidden"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr
                  className="border-b text-[11px] font-semibold uppercase tracking-wider"
                  style={{
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-muted)",
                    backgroundColor: "var(--bg-surface-subtle)",
                  }}
                >
                  <th className="py-2.5 px-3.5">Name</th>
                  <th className="py-2.5 px-3">Parent Notebook</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">
                    Notes
                  </th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">
                    Sub-notebooks
                  </th>
                  <th className="py-2.5 px-3.5 text-right whitespace-nowrap">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody>
                {flatFilteredNotebooks.map((nb) => {
                  const parentPath = ancestorPathMap.get(nb.id) || "";
                  const directSubCount = (notebookChildrenMap.get(nb.id) || [])
                    .length;
                  const directNotes = directNoteCounts.get(nb.id) || 0;
                  const stats = notebookStatsMap.get(nb.id) ?? {
                    totalNotes: directNotes,
                    totalSubNotebooks: directSubCount,
                    latestUpdatedMs: new Date(
                      nb.updatedAt || nb.createdAt,
                    ).getTime(),
                  };
                  const iconName = resolveNotebookIconName(nb.icon);

                  return (
                    <tr
                      key={nb.id}
                      onClick={() => onOpenNotebook(nb.id)}
                      className="group border-b last:border-b-0 transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                      style={{ borderColor: "var(--border-subtle)" }}
                    >
                      <td className="py-2.5 px-3.5 max-w-[260px]">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <DynamicIcon
                            name={iconName}
                            className="w-4 h-4 shrink-0"
                            style={{ color: "var(--accent)" }}
                          />
                          <span
                            className="text-[13px] font-medium truncate"
                            style={{ color: "var(--text-primary)" }}
                          >
                            {nb.name}
                          </span>
                        </div>
                      </td>
                      <td
                        className="py-2.5 px-3 text-xs max-w-[240px]"
                        style={{
                          color: parentPath
                            ? "var(--text-secondary)"
                            : "var(--text-muted)",
                        }}
                      >
                        <span className="block truncate">
                          {parentPath || "—"}
                        </span>
                      </td>
                      <td
                        className="py-2.5 px-3 text-right text-xs font-mono tabular-nums whitespace-nowrap"
                        style={{ color: "var(--text-secondary)" }}
                        title={
                          directNotes !== stats.totalNotes
                            ? `${directNotes} direct · ${stats.totalNotes} total`
                            : undefined
                        }
                      >
                        {stats.totalNotes}
                      </td>
                      <td
                        className="py-2.5 px-3 text-right text-xs font-mono tabular-nums whitespace-nowrap"
                        style={{ color: "var(--text-secondary)" }}
                      >
                        {directSubCount}
                      </td>
                      <td className="py-2 px-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-0.5">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onCreateNotebook(nb.id);
                            }}
                            title="New sub-notebook"
                            aria-label={`Add sub-notebook to ${nb.name}`}
                            className="w-7 h-7 rounded-md inline-flex items-center justify-center hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                            style={{ color: "var(--text-muted)" }}
                          >
                            <FolderPlus className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onEditNotebook(nb);
                            }}
                            title="Edit or move notebook"
                            aria-label={`Edit ${nb.name}`}
                            className="w-7 h-7 rounded-md inline-flex items-center justify-center hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                            style={{ color: "var(--text-muted)" }}
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onDeleteNotebook(nb);
                            }}
                            title="Delete notebook"
                            aria-label={`Delete ${nb.name}`}
                            className="w-7 h-7 rounded-md inline-flex items-center justify-center hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                            style={{ color: "var(--danger)" }}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
