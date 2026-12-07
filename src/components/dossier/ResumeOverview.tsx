import React, { useEffect, useMemo, useState } from "react";
import {
  Copy,
  Download,
  ExternalLink,
  LayoutGrid,
  List,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
} from "lucide-react";
import type {
  DossierOverviewGroupBy,
  DossierOverviewMode,
  DossierOverviewSortBy,
  DossierResume,
} from "../../types/dossier";
import {
  formatRelativeTimestamp,
  TEMPLATE_META_MAP,
} from "../../lib/dossierUtils";
import { ResumePaperCanvas } from "./ResumePaperCanvas";

interface ResumeOverviewPrefs {
  mode: DossierOverviewMode;
  cardsPerRow: 2 | 3 | 4 | 5;
  groupBy: DossierOverviewGroupBy;
  sortBy: DossierOverviewSortBy;
  showRole: boolean;
  showLastEdited: boolean;
  showLastExported: boolean;
  showTags: boolean;
}

const DEFAULT_PREFS: ResumeOverviewPrefs = {
  mode: "rows",
  cardsPerRow: 3,
  groupBy: "none",
  sortBy: "updated-desc",
  showRole: true,
  showLastEdited: true,
  showLastExported: true,
  showTags: true,
};

function loadOverviewPrefs(): ResumeOverviewPrefs {
  try {
    const raw = localStorage.getItem("kanso_dossier_prefs_v1");
    if (!raw) return DEFAULT_PREFS;
    return { ...DEFAULT_PREFS, ...(JSON.parse(raw) as Partial<ResumeOverviewPrefs>) };
  } catch {
    return DEFAULT_PREFS;
  }
}

interface ResumeOverviewProps {
  resumes: DossierResume[];
  onOpenResume: (id: string) => void;
  onCreateNew: () => void;
  onDuplicateResume: (id: string) => void;
  onExportPdf: (resume: DossierResume) => void;
  onDeleteResume: (id: string) => void;
}

export const ResumeOverview: React.FC<ResumeOverviewProps> = ({
  resumes,
  onOpenResume,
  onCreateNew,
  onDuplicateResume,
  onExportPdf,
  onDeleteResume,
}) => {
  const [prefs, setPrefs] = useState<ResumeOverviewPrefs>(loadOverviewPrefs);
  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<string>("all");
  const [tagFilter, setTagFilter] = useState<string>("all");
  const [displayMenuOpen, setDisplayMenuOpen] = useState(false);
  const [filterMenuOpen, setFilterMenuOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(
    resumes[0]?.id ?? null,
  );
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem("kanso_dossier_prefs_v1", JSON.stringify(prefs));
    } catch {
      // Ignore storage quota errors
    }
  }, [prefs]);

  useEffect(() => {
    if (resumes.length === 0) {
      setSelectedId(null);
      return;
    }
    if (!selectedId || !resumes.some((r) => r.id === selectedId)) {
      setSelectedId(resumes[0].id);
    }
  }, [resumes, selectedId]);

  const distinctRoles = useMemo(() => {
    const set = new Set<string>();
    for (const r of resumes) {
      if (r.targetRole.trim()) set.add(r.targetRole.trim());
    }
    return Array.from(set).sort();
  }, [resumes]);

  const distinctFirstTags = useMemo(() => {
    const set = new Set<string>();
    for (const r of resumes) {
      if (r.tags[0]?.trim()) set.add(r.tags[0].trim());
    }
    return Array.from(set).sort();
  }, [resumes]);

  const filteredAndSorted = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = resumes.filter((r) => {
      if (roleFilter !== "all" && r.targetRole.trim() !== roleFilter) return false;
      if (tagFilter !== "all" && (r.tags[0]?.trim() || "") !== tagFilter) return false;
      if (!q) return true;
      return (
        r.title.toLowerCase().includes(q) ||
        r.targetRole.toLowerCase().includes(q) ||
        r.tags.some((t) => t.toLowerCase().includes(q))
      );
    });

    list.sort((a, b) => {
      if (prefs.sortBy === "title") {
        return a.title.localeCompare(b.title);
      }
      const ta = Date.parse(a.updatedAt) || 0;
      const tb = Date.parse(b.updatedAt) || 0;
      return prefs.sortBy === "updated-asc" ? ta - tb : tb - ta;
    });

    return list;
  }, [resumes, query, roleFilter, tagFilter, prefs.sortBy]);

  const groupedSections = useMemo(() => {
    if (prefs.groupBy === "none") {
      return [{ label: "", items: filteredAndSorted }];
    }
    const groups = new Map<string, DossierResume[]>();
    for (const r of filteredAndSorted) {
      const key =
        prefs.groupBy === "role"
          ? r.targetRole.trim() || "Unspecified Role"
          : r.tags[0]?.trim() || "Untagged";
      const arr = groups.get(key) ?? [];
      arr.push(r);
      groups.set(key, arr);
    }
    return Array.from(groups.entries()).map(([label, items]) => ({
      label,
      items,
    }));
  }, [filteredAndSorted, prefs.groupBy]);

  const selectedResume = useMemo(
    () =>
      filteredAndSorted.find((r) => r.id === selectedId) ??
      filteredAndSorted[0] ??
      null,
    [filteredAndSorted, selectedId],
  );

  const gridColsClass =
    prefs.cardsPerRow === 2
      ? "grid-cols-1 sm:grid-cols-2"
      : prefs.cardsPerRow === 4
        ? "grid-cols-1 sm:grid-cols-2 lg:grid-cols-4"
        : prefs.cardsPerRow === 5
          ? "grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5"
          : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3";

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
      {/* Toolbar matching Notes & Lists compact bordered toolbar */}
      <div
        className="px-4 sm:px-6 lg:px-8 py-2.5 border-b flex flex-wrap items-center justify-between gap-2 shrink-0"
        style={{
          borderColor: "var(--border-subtle)",
          backgroundColor: "var(--bg-canvas)",
        }}
      >
        {/* Search */}
        <div
          className="flex-1 min-w-[200px] max-w-md h-8 flex items-center gap-2 px-2.5 rounded-lg border"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <Search className="w-3.5 h-3.5 shrink-0" style={{ color: "var(--text-muted)" }} />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search resumes by title, role, or tag..."
            className="w-full bg-transparent text-xs focus:outline-none"
          />
        </div>

        {/* Right Controls */}
        <div className="flex flex-wrap items-center gap-1.5">
          {/* Filter & Sort Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setFilterMenuOpen((v) => !v);
                setDisplayMenuOpen(false);
              }}
              className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              style={{
                backgroundColor:
                  prefs.groupBy !== "none" || roleFilter !== "all" || tagFilter !== "all"
                    ? "var(--accent-soft)"
                    : "var(--bg-surface)",
                borderColor:
                  prefs.groupBy !== "none" || roleFilter !== "all" || tagFilter !== "all"
                    ? "var(--accent)"
                    : "var(--border-subtle)",
                color:
                  prefs.groupBy !== "none" || roleFilter !== "all" || tagFilter !== "all"
                    ? "var(--accent)"
                    : "var(--text-primary)",
              }}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>
                {prefs.groupBy === "role"
                  ? "Grouped: Roles"
                  : prefs.groupBy === "tag"
                    ? "Grouped: Tags"
                    : "Filter & Sort"}
              </span>
            </button>

            {filterMenuOpen && (
              <>
                <div
                  className="fixed inset-0 z-30"
                  onClick={() => setFilterMenuOpen(false)}
                />
                <div
                  className="absolute right-0 top-full mt-1.5 z-40 w-64 rounded-xl border p-3 shadow-xl space-y-3"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <div className="space-y-1">
                    <div className="text-[11px] font-semibold" style={{ color: "var(--text-muted)" }}>
                      Sort By
                    </div>
                    {(
                      [
                        ["updated-desc", "Last Edited (Newest)"],
                        ["updated-asc", "Last Edited (Oldest)"],
                        ["title", "Title (A–Z)"],
                      ] as [DossierOverviewSortBy, string][]
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setPrefs((p) => ({ ...p, sortBy: id }))}
                        className="w-full text-left px-2 py-1.5 rounded-md text-xs cursor-pointer"
                        style={{
                          backgroundColor:
                            prefs.sortBy === id ? "var(--bg-elevated)" : "transparent",
                          color:
                            prefs.sortBy === id ? "var(--accent)" : "var(--text-primary)",
                          fontWeight: prefs.sortBy === id ? 600 : 400,
                        }}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  <div className="border-t pt-2.5 space-y-1" style={{ borderColor: "var(--border-subtle)" }}>
                    <div className="text-[11px] font-semibold" style={{ color: "var(--text-muted)" }}>
                      Group By
                    </div>
                    {(
                      [
                        ["none", "None (Flat list)"],
                        ["role", "By Roles"],
                        ["tag", "By First Tag"],
                      ] as [DossierOverviewGroupBy, string][]
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setPrefs((p) => ({ ...p, groupBy: id }))}
                        className="w-full text-left px-2 py-1.5 rounded-md text-xs cursor-pointer"
                        style={{
                          backgroundColor:
                            prefs.groupBy === id ? "var(--bg-elevated)" : "transparent",
                          color:
                            prefs.groupBy === id ? "var(--accent)" : "var(--text-primary)",
                          fontWeight: prefs.groupBy === id ? 600 : 400,
                        }}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  {distinctRoles.length > 0 && (
                    <div className="border-t pt-2.5 space-y-1" style={{ borderColor: "var(--border-subtle)" }}>
                      <label className="text-[11px] font-semibold block" style={{ color: "var(--text-muted)" }}>
                        Filter Role
                      </label>
                      <select
                        value={roleFilter}
                        onChange={(e) => setRoleFilter(e.target.value)}
                        className="w-full px-2 py-1.5 rounded-md border text-xs"
                        style={{
                          backgroundColor: "var(--bg-canvas)",
                          borderColor: "var(--border-subtle)",
                        }}
                      >
                        <option value="all">All Roles</option>
                        {distinctRoles.map((r) => (
                          <option key={r} value={r}>
                            {r}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {distinctFirstTags.length > 0 && (
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold block" style={{ color: "var(--text-muted)" }}>
                        Filter Primary Tag
                      </label>
                      <select
                        value={tagFilter}
                        onChange={(e) => setTagFilter(e.target.value)}
                        className="w-full px-2 py-1.5 rounded-md border text-xs"
                        style={{
                          backgroundColor: "var(--bg-canvas)",
                          borderColor: "var(--border-subtle)",
                        }}
                      >
                        <option value="all">All Tags</option>
                        {distinctFirstTags.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>

          {/* Display Options Popover */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setDisplayMenuOpen((v) => !v);
                setFilterMenuOpen(false);
              }}
              className="min-h-[36px] px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
              style={{
                backgroundColor: "var(--bg-canvas)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
            >
              {prefs.mode === "grid" ? (
                <LayoutGrid className="w-3.5 h-3.5" />
              ) : (
                <List className="w-3.5 h-3.5" />
              )}
              <span>Display</span>
            </button>

            {displayMenuOpen && (
              <>
                <div
                  className="fixed inset-0 z-30"
                  onClick={() => setDisplayMenuOpen(false)}
                />
                <div
                  className="absolute right-0 top-full mt-1.5 z-40 w-64 rounded-xl border p-3 shadow-xl space-y-3"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold" style={{ color: "var(--text-muted)" }}>
                      Layout Mode
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => setPrefs((p) => ({ ...p, mode: "rows" }))}
                        className="py-1.5 px-2 rounded-md border text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        style={{
                          backgroundColor:
                            prefs.mode === "rows" ? "var(--accent)" : "var(--bg-canvas)",
                          borderColor:
                            prefs.mode === "rows" ? "var(--accent)" : "var(--border-subtle)",
                          color:
                            prefs.mode === "rows" ? "var(--accent-fg)" : "var(--text-primary)",
                        }}
                      >
                        <List className="w-3.5 h-3.5" />
                        <span>Rows</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setPrefs((p) => ({ ...p, mode: "grid" }))}
                        className="py-1.5 px-2 rounded-md border text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        style={{
                          backgroundColor:
                            prefs.mode === "grid" ? "var(--accent)" : "var(--bg-canvas)",
                          borderColor:
                            prefs.mode === "grid" ? "var(--accent)" : "var(--border-subtle)",
                          color:
                            prefs.mode === "grid" ? "var(--accent-fg)" : "var(--text-primary)",
                        }}
                      >
                        <LayoutGrid className="w-3.5 h-3.5" />
                        <span>Book Grid</span>
                      </button>
                    </div>
                  </div>

                  {prefs.mode === "grid" && (
                    <div className="space-y-1.5 border-t pt-2.5" style={{ borderColor: "var(--border-subtle)" }}>
                      <div className="text-[11px] font-semibold" style={{ color: "var(--text-muted)" }}>
                        Cards Per Row
                      </div>
                      <div className="grid grid-cols-4 gap-1">
                        {([2, 3, 4, 5] as const).map((n) => (
                          <button
                            key={n}
                            type="button"
                            onClick={() => setPrefs((p) => ({ ...p, cardsPerRow: n }))}
                            className="py-1 rounded-md border text-xs font-medium tabular-nums cursor-pointer"
                            style={{
                              backgroundColor:
                                prefs.cardsPerRow === n ? "var(--accent)" : "var(--bg-canvas)",
                              borderColor:
                                prefs.cardsPerRow === n ? "var(--accent)" : "var(--border-subtle)",
                              color:
                                prefs.cardsPerRow === n ? "var(--accent-fg)" : "var(--text-primary)",
                            }}
                          >
                            {n}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="space-y-1.5 border-t pt-2.5" style={{ borderColor: "var(--border-subtle)" }}>
                    <div className="text-[11px] font-semibold" style={{ color: "var(--text-muted)" }}>
                      Visible Metadata
                    </div>
                    {(
                      [
                        ["showRole", "Target Role subtitle"],
                        ["showLastEdited", "Last edited time"],
                        ["showLastExported", "Last exported time"],
                        ["showTags", "Tags"],
                      ] as [keyof ResumeOverviewPrefs, string][]
                    ).map(([key, label]) => (
                      <label
                        key={key}
                        className="flex items-center justify-between py-1 text-xs cursor-pointer"
                      >
                        <span>{label}</span>
                        <input
                          type="checkbox"
                          checked={Boolean(prefs[key])}
                          onChange={(e) =>
                            setPrefs((p) => ({ ...p, [key]: e.target.checked }))
                          }
                          className="accent-[var(--accent)]"
                        />
                      </label>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={onCreateNew}
            className="h-8 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-fg)",
            }}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Resume</span>
          </button>
        </div>
      </div>

      {/* Main Content */}
      {filteredAndSorted.length === 0 ? (
        <div className="flex-1 flex items-center justify-center p-6">
          <div
            className="max-w-sm w-full rounded-xl border border-dashed p-8 text-center space-y-3"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <div className="text-sm font-semibold">
              {resumes.length === 0 ? "No resumes yet" : "No resumes match your filters"}
            </div>
            <p className="text-xs leading-relaxed" style={{ color: "var(--text-muted)" }}>
              {resumes.length === 0
                ? "Create your first tailored resume and slot experience, projects, or skills directly from your Bio."
                : "Try clearing the search query or changing the role/tag filter."}
            </p>
            {resumes.length === 0 && (
              <button
                type="button"
                onClick={onCreateNew}
                className="min-h-[38px] px-4 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                style={{ backgroundColor: "var(--accent)", color: "var(--accent-fg)" }}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Create First Resume</span>
              </button>
            )}
          </div>
        </div>
      ) : prefs.mode === "rows" ? (
        /* Stacked Card-Like Rows + Mini Side Preview */
        <div className="flex-1 min-h-0 flex overflow-hidden">
          <div className="flex-1 min-w-0 overflow-y-auto p-4 lg:p-6 space-y-5">
            {groupedSections.map((group) => (
              <div key={group.label || "__all"} className="space-y-2.5">
                {group.label && (
                  <div className="text-xs font-semibold tracking-wide uppercase px-1" style={{ color: "var(--text-muted)" }}>
                    {group.label} · <span className="tabular-nums">{group.items.length}</span>
                  </div>
                )}
                <div className="space-y-2.5">
                  {group.items.map((res) => {
                    const isSelected = selectedResume?.id === res.id;
                    const tpl = TEMPLATE_META_MAP[res.display.templateId];
                    const isConfirmingDel = confirmDeleteId === res.id;

                    return (
                      <div
                        key={res.id}
                        onClick={() => setSelectedId(res.id)}
                        className="rounded-xl border px-3.5 py-3 transition-colors cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        style={{
                          backgroundColor: isSelected ? "var(--bg-surface-subtle)" : "var(--bg-surface)",
                          borderColor: isSelected ? "var(--accent)" : "var(--border-subtle)",
                        }}
                      >
                        <div
                          className="min-w-0 flex-1 space-y-1"
                          onDoubleClick={() => onOpenResume(res.id)}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="text-sm font-semibold truncate">{res.title}</span>
                            <span className="text-[11px] shrink-0" style={{ color: "var(--text-muted)" }}>
                              · {tpl?.name || res.display.templateId}
                            </span>
                          </div>

                          {prefs.showRole && res.targetRole && (
                            <div className="text-xs truncate" style={{ color: "var(--text-secondary)" }}>
                              {res.targetRole}
                            </div>
                          )}

                          <div
                            className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] tabular-nums"
                            style={{ color: "var(--text-muted)" }}
                          >
                            {prefs.showLastEdited && (
                              <span>Edited {formatRelativeTimestamp(res.updatedAt)}</span>
                            )}
                            {prefs.showLastExported && (
                              <span>
                                · Exported{" "}
                                {res.lastExportedAt
                                  ? formatRelativeTimestamp(res.lastExportedAt)
                                  : "Never"}
                              </span>
                            )}
                            {prefs.showTags && res.tags.length > 0 && (
                              <span>· {res.tags.join(" · ")}</span>
                            )}
                          </div>
                        </div>

                        {/* Inline compact bordered action buttons */}
                        <div
                          className="flex flex-wrap items-center gap-1.5 shrink-0"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => onOpenResume(res.id)}
                            className="h-7 px-2.5 rounded-lg text-xs font-medium inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                            style={{
                              backgroundColor: "var(--accent)",
                              color: "var(--accent-fg)",
                            }}
                          >
                            <ExternalLink className="w-3 h-3" />
                            <span>Edit</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => onDuplicateResume(res.id)}
                            className="h-7 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1 cursor-pointer hover:bg-[var(--bg-surface-hover)] transition-colors whitespace-nowrap shrink-0"
                            style={{
                              backgroundColor: "var(--bg-canvas)",
                              borderColor: "var(--border-subtle)",
                              color: "var(--text-secondary)",
                            }}
                            title="Duplicate resume"
                          >
                            <Copy className="w-3 h-3" />
                            <span className="hidden md:inline">Duplicate</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => onExportPdf(res)}
                            className="h-7 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1 cursor-pointer hover:bg-[var(--bg-surface-hover)] transition-colors whitespace-nowrap shrink-0"
                            style={{
                              backgroundColor: "var(--bg-canvas)",
                              borderColor: "var(--border-subtle)",
                              color: "var(--text-secondary)",
                            }}
                            title="Export PDF"
                          >
                            <Download className="w-3 h-3" />
                            <span className="hidden md:inline">PDF</span>
                          </button>

                          {isConfirmingDel ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  onDeleteResume(res.id);
                                  setConfirmDeleteId(null);
                                }}
                                className="h-7 px-2 rounded-lg text-xs font-semibold cursor-pointer"
                                style={{
                                  backgroundColor: "var(--danger)",
                                  color: "#ffffff",
                                }}
                              >
                                Delete
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="h-7 px-2 rounded-lg border text-xs cursor-pointer"
                                style={{ borderColor: "var(--border-subtle)" }}
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(res.id)}
                              className="h-7 w-7 rounded-lg border flex items-center justify-center cursor-pointer hover:bg-[var(--bg-surface-hover)] transition-colors"
                              style={{
                                backgroundColor: "var(--bg-canvas)",
                                borderColor: "var(--border-subtle)",
                                color: "var(--text-muted)",
                              }}
                              aria-label="Delete resume"
                              title="Delete resume"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          {/* Mini Side Preview on desktop */}
          {selectedResume && (
            <aside
              className="hidden xl:flex w-[360px] shrink-0 border-l flex-col overflow-hidden"
              style={{
                backgroundColor: "var(--bg-canvas)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <div
                className="px-4 py-3 border-b flex items-center justify-between gap-2 shrink-0"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold truncate">{selectedResume.title}</div>
                  {selectedResume.targetRole && (
                    <div className="text-[11px] truncate" style={{ color: "var(--text-muted)" }}>
                      {selectedResume.targetRole}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onOpenResume(selectedResume.id)}
                  className="min-h-[30px] px-2.5 rounded-md text-xs font-semibold shrink-0 cursor-pointer"
                  style={{ backgroundColor: "var(--accent)", color: "var(--accent-fg)" }}
                >
                  Open Cockpit
                </button>
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto p-4 flex justify-center">
                <div
                  onClick={() => onOpenResume(selectedResume.id)}
                  className="cursor-pointer"
                  title="Click to open in cockpit"
                >
                  <ResumePaperCanvas
                    resume={selectedResume}
                    currentPage={1}
                    fixedScale={0.38}
                    interactive={false}
                  />
                </div>
              </div>
            </aside>
          )}
        </div>
      ) : (
        /* Book-like Gallery Grid */
        <div className="flex-1 min-h-0 overflow-y-auto p-4 lg:p-6 space-y-6">
          {groupedSections.map((group) => (
            <div key={group.label || "__all"} className="space-y-3">
              {group.label && (
                <div
                  className="text-xs font-semibold tracking-wide uppercase"
                  style={{ color: "var(--text-muted)" }}
                >
                  {group.label} · <span className="tabular-nums">{group.items.length}</span>
                </div>
              )}
              <div className={`grid gap-4 ${gridColsClass}`}>
                {group.items.map((res) => {
                  const isConfirmingDel = confirmDeleteId === res.id;
                  return (
                    <div
                      key={res.id}
                      className="group rounded-xl border overflow-hidden flex flex-col transition-colors hover:border-[var(--border-strong)]"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                      }}
                    >
                      {/* Book-like cover canvas preview */}
                      <div
                        onClick={() => onOpenResume(res.id)}
                        className="relative h-56 overflow-hidden flex justify-center pt-4 cursor-pointer border-b"
                        style={{
                          backgroundColor: "var(--bg-canvas)",
                          borderColor: "var(--border-subtle)",
                        }}
                      >
                        <div className="pointer-events-none">
                          <ResumePaperCanvas
                            resume={res}
                            currentPage={1}
                            fixedScale={0.26}
                            interactive={false}
                          />
                        </div>

                        {/* Hover action overlay */}
                        <div
                          className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity flex items-center justify-center gap-2 p-3"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => onOpenResume(res.id)}
                            className="min-h-[34px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                            style={{ backgroundColor: "var(--accent)", color: "var(--accent-fg)" }}
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onDuplicateResume(res.id)}
                            className="min-h-[34px] w-9 rounded-lg bg-white text-zinc-900 flex items-center justify-center cursor-pointer"
                            title="Duplicate"
                            aria-label="Duplicate resume"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onExportPdf(res)}
                            className="min-h-[34px] w-9 rounded-lg bg-white text-zinc-900 flex items-center justify-center cursor-pointer"
                            title="Export PDF"
                            aria-label="Export PDF"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Metadata below cover */}
                      <div className="p-3 space-y-1 flex-1 flex flex-col justify-between">
                        <div className="space-y-0.5 min-w-0">
                          <button
                            type="button"
                            onClick={() => onOpenResume(res.id)}
                            className="text-sm font-semibold truncate block w-full text-left hover:underline cursor-pointer"
                          >
                            {res.title}
                          </button>
                          {prefs.showRole && res.targetRole && (
                            <div className="text-xs truncate" style={{ color: "var(--text-secondary)" }}>
                              {res.targetRole}
                            </div>
                          )}
                        </div>

                        <div className="pt-2 flex items-center justify-between gap-2 text-[11px] tabular-nums" style={{ color: "var(--text-muted)" }}>
                          <div className="truncate">
                            {prefs.showLastEdited && (
                              <span>{formatRelativeTimestamp(res.updatedAt)}</span>
                            )}
                            {prefs.showLastExported && res.lastExportedAt && (
                              <span> · Exp {formatRelativeTimestamp(res.lastExportedAt)}</span>
                            )}
                            {prefs.showTags && res.tags.length > 0 && (
                              <span> · {res.tags[0]}</span>
                            )}
                          </div>

                          {isConfirmingDel ? (
                            <div className="inline-flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  onDeleteResume(res.id);
                                  setConfirmDeleteId(null);
                                }}
                                className="px-1.5 py-0.5 rounded text-[11px] font-semibold cursor-pointer"
                                style={{ backgroundColor: "var(--danger)", color: "#ffffff" }}
                              >
                                Del
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-1.5 py-0.5 rounded border text-[11px] cursor-pointer"
                                style={{ borderColor: "var(--border-subtle)" }}
                              >
                                No
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(res.id)}
                              className="p-1 rounded hover:opacity-80 cursor-pointer shrink-0"
                              aria-label="Delete resume"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
