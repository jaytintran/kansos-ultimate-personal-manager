import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Archive,
  ArchiveRestore,
  Briefcase,
  Check,
  ChevronDown,
  Copy,
  Eye,
  FilePlus2,
  LayoutGrid,
  Printer,
  Search,
  SlidersHorizontal,
  Table2,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import type {
  ResumeCareerBank,
  ResumeRecord,
  ResumeShelfViewMode,
  ResumeStatus,
} from "../../types/resume";
import {
  formatResumeCompactTime,
  PAPER_DIMENSIONS_PX,
  resolveResumeData,
  RESUME_STATUS_MAP,
  RESUME_STATUS_OPTIONS,
  RESUME_TEMPLATE_OPTIONS,
} from "../../lib/resumeUtils";
import { BACK_PRIORITY, useBackHandler } from "../../utils/androidBackNav";
import { ResumeCoverThumbnail } from "./ResumeCoverThumbnail";
import { ResumePaperCanvas } from "./ResumePaperCanvas";

type ShelfSortKey = "updated" | "title" | "status";
type GridColumnsOption = "auto" | 2 | 3 | 4 | 5;

export interface ShelfDisplayOptions {
  columns: GridColumnsOption;
  showStatus: boolean;
  showUpdatedAt: boolean;
  showRoleCompany: boolean;
  showMetaText: boolean;
  showTags: boolean;
}

const DISPLAY_PREFS_KEY = "kanso_resume_display_opts_v2";

const DEFAULT_DISPLAY_OPTIONS: ShelfDisplayOptions = {
  columns: "auto",
  showStatus: true,
  showUpdatedAt: true,
  showRoleCompany: true,
  showMetaText: true,
  showTags: false,
};

function loadDisplayOptions(): ShelfDisplayOptions {
  try {
    const raw = localStorage.getItem(DISPLAY_PREFS_KEY);
    if (!raw) return DEFAULT_DISPLAY_OPTIONS;
    const parsed = JSON.parse(raw) as Partial<ShelfDisplayOptions>;
    return {
      columns:
        parsed.columns === 2 ||
        parsed.columns === 3 ||
        parsed.columns === 4 ||
        parsed.columns === 5
          ? parsed.columns
          : "auto",
      showStatus: parsed.showStatus ?? true,
      showUpdatedAt: parsed.showUpdatedAt ?? true,
      showRoleCompany: parsed.showRoleCompany ?? true,
      showMetaText: parsed.showMetaText ?? true,
      showTags: parsed.showTags ?? false,
    };
  } catch {
    return DEFAULT_DISPLAY_OPTIONS;
  }
}

interface ResumesShelfProps {
  resumes: ResumeRecord[];
  bank: ResumeCareerBank;
  coversMap: Record<string, string>;
  viewMode: ResumeShelfViewMode;
  onChangeViewMode: (mode: ResumeShelfViewMode) => void;
  onOpenResume: (resumeId: string) => void;
  onCreateResume: () => void;
  onDuplicateResume: (resumeId: string) => void;
  onChangeStatus: (resumeId: string, status: ResumeStatus) => void;
  onToggleArchiveResume: (resumeId: string) => void;
  onDeleteResume: (resumeId: string) => void;
  onPrintResume: (resumeId: string) => void;
  onOpenImport: () => void;
}

const STATUS_SORT_ORDER: Record<ResumeStatus, number> = {
  offer: 0,
  interviewing: 1,
  applied: 2,
  ready: 3,
  drafting: 4,
};

export const ResumesShelf: React.FC<ResumesShelfProps> = ({
  resumes,
  bank,
  coversMap,
  viewMode,
  onChangeViewMode,
  onOpenResume,
  onCreateResume,
  onDuplicateResume,
  onChangeStatus,
  onToggleArchiveResume,
  onDeleteResume,
  onPrintResume,
  onOpenImport,
}) => {
  // Coerce legacy "shelf" mode cleanly to "grid"
  const activeMode: "table" | "grid" =
    viewMode === "list" ? "table" : "grid";

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<ResumeStatus | "all">("all");
  const [showArchived, setShowArchived] = useState(false);
  const [sortBy, setSortBy] = useState<ShelfSortKey>("updated");
  const [displayOpts, setDisplayOpts] =
    useState<ShelfDisplayOptions>(loadDisplayOptions);
  const [displayPopoverOpen, setDisplayPopoverOpen] = useState(false);
  const [statusMenuResumeId, setStatusMenuResumeId] = useState<string | null>(
    null,
  );
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Selected resume for Live Preview (always visible left pane in Table mode; slide-over drawer in Grid mode)
  const [previewResumeId, setPreviewResumeId] = useState<string | null>(
    () => resumes.find((r) => !r.archived)?.id ?? resumes[0]?.id ?? null,
  );
  const [gridPreviewOpen, setGridPreviewOpen] = useState(false);

  const displayRef = useRef<HTMLDivElement | null>(null);
  const previewContainerRef = useRef<HTMLDivElement | null>(null);
  const [previewScale, setPreviewScale] = useState(0.42);

  useBackHandler(Boolean(confirmDeleteId), BACK_PRIORITY.CONFIRM, () => {
    setConfirmDeleteId(null);
  });
  useBackHandler(displayPopoverOpen, BACK_PRIORITY.POPOVER, () => {
    setDisplayPopoverOpen(false);
  });
  useBackHandler(Boolean(statusMenuResumeId), BACK_PRIORITY.POPOVER, () => {
    setStatusMenuResumeId(null);
  });
  useBackHandler(gridPreviewOpen, BACK_PRIORITY.SHEET, () => {
    setGridPreviewOpen(false);
  });

  const updateDisplayOpts = (patch: Partial<ShelfDisplayOptions>) => {
    setDisplayOpts((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem(DISPLAY_PREFS_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota
      }
      return next;
    });
  };

  // Close popovers on outside click / Esc
  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (
        displayPopoverOpen &&
        displayRef.current &&
        !displayRef.current.contains(e.target as Node)
      ) {
        setDisplayPopoverOpen(false);
      }
      if (statusMenuResumeId) {
        const target = e.target as HTMLElement | null;
        if (!target?.closest("[data-status-popover]")) {
          setStatusMenuResumeId(null);
        }
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setDisplayPopoverOpen(false);
        setStatusMenuResumeId(null);
        setConfirmDeleteId(null);
        setGridPreviewOpen(false);
      }
    };
    window.addEventListener("mousedown", handleClick);
    window.addEventListener("keydown", handleKey);
    return () => {
      window.removeEventListener("mousedown", handleClick);
      window.removeEventListener("keydown", handleKey);
    };
  }, [displayPopoverOpen, statusMenuResumeId]);

  const templateLabelMap = useMemo(
    () =>
      Object.fromEntries(RESUME_TEMPLATE_OPTIONS.map((t) => [t.id, t.label])),
    [],
  );

  const archivedCount = useMemo(
    () => resumes.filter((r) => r.archived).length,
    [resumes],
  );

  const filteredResumes = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = resumes.filter((r) => {
      if (!showArchived && r.archived) return false;
      if (statusFilter !== "all" && r.status !== statusFilter) return false;
      if (!q) return true;
      return (
        r.title.toLowerCase().includes(q) ||
        r.targetRole.toLowerCase().includes(q) ||
        r.companyName.toLowerCase().includes(q) ||
        (r.tags ?? []).some((t) => t.toLowerCase().includes(q))
      );
    });

    return [...list].sort((a, b) => {
      if (sortBy === "title") return a.title.localeCompare(b.title);
      if (sortBy === "status") {
        const diff = STATUS_SORT_ORDER[a.status] - STATUS_SORT_ORDER[b.status];
        if (diff !== 0) return diff;
      }
      return Date.parse(b.updatedAt) - Date.parse(a.updatedAt);
    });
  }, [resumes, search, statusFilter, showArchived, sortBy]);

  // Keep previewResumeId valid
  useEffect(() => {
    if (
      previewResumeId &&
      filteredResumes.some((r) => r.id === previewResumeId)
    ) {
      return;
    }
    setPreviewResumeId(filteredResumes[0]?.id ?? null);
  }, [filteredResumes, previewResumeId]);

  const previewResume = useMemo(
    () =>
      filteredResumes.find((r) => r.id === previewResumeId) ??
      resumes.find((r) => r.id === previewResumeId) ??
      null,
    [filteredResumes, resumes, previewResumeId],
  );

  // Measure left preview pane width to cleanly fit A4/Letter canvas
  useEffect(() => {
    const el = previewContainerRef.current;
    if (!el || !previewResume) return;
    const paper =
      PAPER_DIMENSIONS_PX[previewResume.style.paperSize] ??
      PAPER_DIMENSIONS_PX.a4;
    const recalc = () => {
      const availW = Math.max(220, el.clientWidth - 28);
      setPreviewScale(Math.min(0.62, availW / paper.width));
    };
    recalc();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(recalc);
    ro.observe(el);
    return () => ro.disconnect();
  }, [previewResume, activeMode, gridPreviewOpen]);

  const gridColsClass = useMemo(() => {
    switch (displayOpts.columns) {
      case 2:
        return "grid-cols-1 sm:grid-cols-2";
      case 3:
        return "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3";
      case 4:
        return "grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4";
      case 5:
        return "grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5";
      default:
        return "grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5";
    }
  }, [displayOpts.columns]);

  const renderStatusControl = (resume: ResumeRecord, compact = false) => {
    const meta = RESUME_STATUS_MAP[resume.status] ?? RESUME_STATUS_MAP.drafting;
    const isOpen = statusMenuResumeId === resume.id;
    return (
      <div className="relative inline-block" data-status-popover>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setStatusMenuResumeId(isOpen ? null : resume.id);
          }}
          className={`inline-flex items-center gap-1 rounded-md border font-medium whitespace-nowrap cursor-pointer transition-colors hover:brightness-95 ${
            compact ? "px-1.5 py-0.5 text-[11px]" : "px-2 py-0.5 text-[11px]"
          }`}
          style={{
            borderColor: `${meta.color}40`,
            backgroundColor: `${meta.color}14`,
            color: meta.color,
          }}
          title="Click to change application status"
        >
          <span>{meta.label}</span>
          <ChevronDown className="w-2.5 h-2.5 opacity-75" />
        </button>

        {isOpen && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="absolute left-0 top-full mt-1 z-40 w-36 rounded-lg border py-1 shadow-lg"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
              boxShadow: "var(--shadow-popover)",
            }}
          >
            {RESUME_STATUS_OPTIONS.map((opt) => {
              const active = resume.status === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    onChangeStatus(resume.id, opt.id);
                    setStatusMenuResumeId(null);
                  }}
                  className="w-full px-2.5 py-1.5 text-left text-xs flex items-center justify-between gap-2 hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                  style={{
                    color: active ? opt.color : "var(--text-primary)",
                    fontWeight: active ? 600 : 400,
                  }}
                >
                  <span>{opt.label}</span>
                  {active && <Check className="w-3 h-3 shrink-0" />}
                </button>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
      {/* Compact Notion-style Toolbar */}
      <div
        className="px-3 sm:px-6 py-2.5 border-b flex flex-wrap items-center justify-between gap-2 shrink-0"
        style={{
          backgroundColor: "var(--bg-canvas)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="flex flex-wrap items-center gap-2 min-w-0 flex-1">
          {/* Search */}
          <div className="relative w-full sm:w-64">
            <Search
              className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
              style={{ color: "var(--text-muted)" }}
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter resumes, roles, companies…"
              className="w-full h-8 pl-8 pr-7 rounded-lg border text-xs outline-none focus:border-[var(--accent)]"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                style={{ color: "var(--text-muted)" }}
                aria-label="Clear search"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          {/* Interactive Status Filter Bar */}
          <div
            className="hidden md:flex items-center gap-0.5 p-0.5 rounded-lg border overflow-x-auto"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <button
              type="button"
              onClick={() => setStatusFilter("all")}
              className="h-7 px-2.5 rounded-md text-xs font-medium whitespace-nowrap cursor-pointer transition-colors"
              style={{
                backgroundColor:
                  statusFilter === "all"
                    ? "var(--bg-surface-subtle)"
                    : "transparent",
                color:
                  statusFilter === "all"
                    ? "var(--text-primary)"
                    : "var(--text-muted)",
              }}
            >
              All
            </button>
            {RESUME_STATUS_OPTIONS.map((opt) => {
              const active = statusFilter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setStatusFilter(opt.id)}
                  className="h-7 px-2.5 rounded-md text-xs font-medium whitespace-nowrap cursor-pointer transition-colors"
                  style={{
                    backgroundColor: active ? `${opt.color}18` : "transparent",
                    color: active ? opt.color : "var(--text-muted)",
                  }}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {/* Mobile Status Filter Select */}
          <select
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as ResumeStatus | "all")
            }
            className="md:hidden h-8 px-2 rounded-lg border text-xs outline-none cursor-pointer"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
            }}
            aria-label="Filter by status"
          >
            <option value="all">All statuses</option>
            {RESUME_STATUS_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        {/* Right Controls: Sort, Archived, Table | Grid Mode, Display Options */}
        <div className="flex items-center gap-2 shrink-0">
          {archivedCount > 0 && (
            <button
              type="button"
              onClick={() => setShowArchived((v) => !v)}
              className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
              style={{
                backgroundColor: showArchived
                  ? "var(--accent-soft)"
                  : "var(--bg-surface)",
                borderColor: showArchived
                  ? "var(--accent)"
                  : "var(--border-subtle)",
                color: showArchived ? "var(--accent)" : "var(--text-secondary)",
              }}
            >
              <Archive className="w-3.5 h-3.5" />
              <span className="font-mono-tabular">
                Archived ({archivedCount})
              </span>
            </button>
          )}

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as ShelfSortKey)}
            className="h-8 px-2 rounded-lg border text-xs outline-none cursor-pointer"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
            aria-label="Sort resumes"
          >
            <option value="updated">Last edited</option>
            <option value="status">Status</option>
            <option value="title">Title A–Z</option>
          </select>

          {/* 2 View Modes: Table vs Grid */}
          <div
            className="flex items-center p-0.5 rounded-lg border"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <button
              type="button"
              onClick={() => onChangeViewMode("list")}
              className="h-7 px-2.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              style={{
                backgroundColor:
                  activeMode === "table"
                    ? "var(--bg-surface-subtle)"
                    : "transparent",
                color:
                  activeMode === "table"
                    ? "var(--text-primary)"
                    : "var(--text-muted)",
              }}
              title="Table with live preview"
            >
              <Table2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Table</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeViewMode("grid")}
              className="h-7 px-2.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              style={{
                backgroundColor:
                  activeMode === "grid"
                    ? "var(--bg-surface-subtle)"
                    : "transparent",
                color:
                  activeMode === "grid"
                    ? "var(--text-primary)"
                    : "var(--text-muted)",
              }}
              title="Card grid"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Grid</span>
            </button>
          </div>

          {/* Display Options Dropdown (Grid mode) */}
          {activeMode === "grid" && (
            <div className="relative" ref={displayRef}>
              <button
                type="button"
                onClick={() => setDisplayPopoverOpen((v) => !v)}
                className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
                style={{
                  backgroundColor: displayPopoverOpen
                    ? "var(--accent-soft)"
                    : "var(--bg-surface)",
                  borderColor: displayPopoverOpen
                    ? "var(--accent)"
                    : "var(--border-subtle)",
                  color: displayPopoverOpen
                    ? "var(--accent)"
                    : "var(--text-secondary)",
                }}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Display</span>
              </button>

              {displayPopoverOpen && (
                <div
                  className="absolute right-0 top-full mt-1.5 z-40 w-64 rounded-xl border p-3 space-y-3 shadow-lg"
                  style={{
                    backgroundColor: "var(--bg-elevated)",
                    borderColor: "var(--border-subtle)",
                    boxShadow: "var(--shadow-popover)",
                  }}
                >
                  <div>
                    <div
                      className="text-[11px] font-semibold mb-1.5"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Cards per row
                    </div>
                    <div
                      className="grid grid-cols-5 gap-1 p-0.5 rounded-lg border"
                      style={{
                        backgroundColor: "var(--bg-surface-subtle)",
                        borderColor: "var(--border-subtle)",
                      }}
                    >
                      {(["auto", 2, 3, 4, 5] as const).map((col) => {
                        const active = displayOpts.columns === col;
                        return (
                          <button
                            key={String(col)}
                            type="button"
                            onClick={() => updateDisplayOpts({ columns: col })}
                            className="h-7 rounded-md text-xs font-medium cursor-pointer transition-colors"
                            style={{
                              backgroundColor: active
                                ? "var(--bg-surface)"
                                : "transparent",
                              color: active
                                ? "var(--text-primary)"
                                : "var(--text-muted)",
                            }}
                          >
                            {col === "auto" ? "Auto" : col}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div
                    className="pt-2 border-t space-y-1.5"
                    style={{ borderColor: "var(--border-subtle)" }}
                  >
                    <div
                      className="text-[11px] font-semibold"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Visible metadata
                    </div>
                    {(
                      [
                        { key: "showStatus", label: "Status badge" },
                        { key: "showUpdatedAt", label: "Last edited time" },
                        { key: "showRoleCompany", label: "Target role & company" },
                        { key: "showMetaText", label: "Template & piece count" },
                        { key: "showTags", label: "Resume tags" },
                      ] as const
                    ).map((item) => {
                      const checked = displayOpts[item.key];
                      return (
                        <label
                          key={item.key}
                          className="flex items-center justify-between gap-2 py-1 text-xs cursor-pointer select-none"
                        >
                          <span style={{ color: "var(--text-secondary)" }}>
                            {item.label}
                          </span>
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) =>
                              updateDisplayOpts({
                                [item.key]: e.target.checked,
                              })
                            }
                            className="accent-[var(--accent)] rounded cursor-pointer"
                          />
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Empty State */}
      {filteredResumes.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
          <div
            className="w-12 h-12 rounded-xl border flex items-center justify-center mb-3"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-muted)",
            }}
          >
            <Briefcase className="w-5 h-5" />
          </div>
          <h3 className="text-sm font-semibold">
            {resumes.length === 0
              ? "No resumes yet"
              : "No resumes match your filter"}
          </h3>
          <p
            className="text-xs mt-1 max-w-sm"
            style={{ color: "var(--text-muted)" }}
          >
            {resumes.length === 0
              ? "Create your first tailored resume from your Career Bank pieces, or import an existing PDF/DOCX/JSON."
              : "Adjust your search or status filter to view other resumes."}
          </p>
          <div className="flex items-center gap-2 mt-4">
            {resumes.length === 0 ? (
              <>
                <button
                  type="button"
                  onClick={onCreateResume}
                  className="h-8.5 px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  style={{
                    backgroundColor: "var(--accent)",
                    color: "var(--accent-fg)",
                  }}
                >
                  <FilePlus2 className="w-3.5 h-3.5" />
                  <span>New Resume</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenImport}
                  className="h-8.5 px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-secondary)",
                  }}
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Import File</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setStatusFilter("all");
                  setShowArchived(false);
                }}
                className="h-8 px-3 rounded-lg border text-xs font-medium cursor-pointer"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              >
                Reset Filters
              </button>
            )}
          </div>
        </div>
      ) : activeMode === "table" ? (
        /* ================= TABLE MODE: Live Preview Left + Action-Packed Rows Right ================= */
        <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
          {/* Left Live Preview Pane (Desktop) */}
          <aside
            ref={previewContainerRef}
            className="hidden lg:flex lg:w-[380px] xl:w-[440px] shrink-0 border-r flex-col overflow-hidden"
            style={{
              backgroundColor: "var(--bg-surface-subtle)",
              borderColor: "var(--border-subtle)",
            }}
          >
            {previewResume ? (
              <>
                <div
                  className="px-3.5 py-2.5 border-b flex items-center justify-between gap-2 shrink-0"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold truncate">
                      {previewResume.title}
                    </div>
                    <div
                      className="text-[11px] truncate"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {templateLabelMap[previewResume.style.templateId] ??
                        previewResume.style.templateId}
                      {" · "}
                      <span className="font-mono-tabular">
                        {formatResumeCompactTime(previewResume.updatedAt)}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onPrintResume(previewResume.id)}
                      className="h-7 px-2 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer hover:bg-[var(--bg-surface-subtle)]"
                      style={{
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-secondary)",
                      }}
                      title="Export PDF / Print"
                    >
                      <Printer className="w-3 h-3" />
                      <span>PDF</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenResume(previewResume.id)}
                      className="h-7 px-2.5 rounded-md text-[11px] font-semibold cursor-pointer"
                      style={{
                        backgroundColor: "var(--accent)",
                        color: "var(--accent-fg)",
                      }}
                    >
                      Edit
                    </button>
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto p-3.5 flex justify-center items-start">
                  {(() => {
                    const paper =
                      PAPER_DIMENSIONS_PX[previewResume.style.paperSize] ??
                      PAPER_DIMENSIONS_PX.a4;
                    return (
                      <div
                        className="relative shrink-0 cursor-pointer"
                        onClick={() => onOpenResume(previewResume.id)}
                        title="Click to open in Studio"
                        style={{
                          width: `${paper.width * previewScale}px`,
                          height: `${paper.height * previewScale}px`,
                        }}
                      >
                        <div
                          style={{
                            transform: `scale(${previewScale})`,
                            transformOrigin: "top left",
                            width: `${paper.width}px`,
                          }}
                        >
                          <ResumePaperCanvas
                            resume={previewResume}
                            bank={bank}
                            showPageBreaks={false}
                          />
                        </div>
                      </div>
                    );
                  })()}
                </div>
              </>
            ) : (
              <div
                className="flex-1 flex items-center justify-center p-6 text-xs"
                style={{ color: "var(--text-muted)" }}
              >
                Select a resume row to preview
              </div>
            )}
          </aside>

          {/* Right Table */}
          <div className="flex-1 min-w-0 overflow-y-auto">
            <table className="w-full border-collapse text-left">
              <thead
                className="sticky top-0 z-10 border-b text-[11px] font-semibold"
                style={{
                  backgroundColor: "var(--bg-canvas)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-muted)",
                }}
              >
                <tr>
                  <th className="py-2.5 pl-4 pr-2">Resume</th>
                  <th className="py-2.5 px-2 w-32">Status</th>
                  <th className="py-2.5 px-2 hidden md:table-cell w-36">
                    Template
                  </th>
                  <th className="py-2.5 px-2 hidden sm:table-cell w-24 text-right">
                    Edited
                  </th>
                  <th className="py-2.5 pl-2 pr-4 text-right w-44">Actions</th>
                </tr>
              </thead>
              <tbody
                className="divide-y"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                {filteredResumes.map((resume) => {
                  const isSelected = previewResume?.id === resume.id;
                  const roleCompany = [resume.targetRole, resume.companyName]
                    .filter(Boolean)
                    .join(" · ");
                  return (
                    <tr
                      key={resume.id}
                      onClick={() => setPreviewResumeId(resume.id)}
                      onDoubleClick={() => onOpenResume(resume.id)}
                      className="group cursor-pointer transition-colors"
                      style={{
                        backgroundColor: isSelected
                          ? "var(--accent-soft)"
                          : "transparent",
                      }}
                    >
                      <td className="py-2.5 pl-4 pr-2 min-w-0 max-w-xs">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenResume(resume.id);
                            }}
                            className="text-left min-w-0 flex-1 cursor-pointer"
                          >
                            <div className="text-[13px] font-semibold truncate hover:underline">
                              {resume.title}
                            </div>
                            {roleCompany && (
                              <div
                                className="text-[11px] truncate"
                                style={{ color: "var(--text-muted)" }}
                              >
                                {roleCompany}
                              </div>
                            )}
                          </button>
                        </div>
                      </td>

                      <td className="py-2.5 px-2 align-middle">
                        {renderStatusControl(resume, true)}
                      </td>

                      <td
                        className="py-2.5 px-2 text-xs hidden md:table-cell truncate"
                        style={{ color: "var(--text-secondary)" }}
                      >
                        {templateLabelMap[resume.style.templateId] ??
                          resume.style.templateId}
                      </td>

                      <td
                        className="py-2.5 px-2 text-[11px] font-mono-tabular hidden sm:table-cell text-right whitespace-nowrap"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {formatResumeCompactTime(resume.updatedAt)}
                      </td>

                      <td
                        className="py-2.5 pl-2 pr-4 text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setPreviewResumeId(resume.id);
                              setGridPreviewOpen(true);
                            }}
                            className="lg:hidden h-7 w-7 rounded-md inline-flex items-center justify-center hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                            style={{ color: "var(--text-secondary)" }}
                            title="Quick preview"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => onOpenResume(resume.id)}
                            className="h-7 px-2 rounded-md border text-[11px] font-medium hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                            style={{
                              borderColor: "var(--border-subtle)",
                              color: "var(--text-primary)",
                              backgroundColor: "var(--bg-surface)",
                            }}
                          >
                            Open
                          </button>

                          <button
                            type="button"
                            onClick={() => onPrintResume(resume.id)}
                            className="h-7 w-7 rounded-md inline-flex items-center justify-center hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                            style={{ color: "var(--text-secondary)" }}
                            title="Export PDF / Print"
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => onDuplicateResume(resume.id)}
                            className="h-7 w-7 rounded-md inline-flex items-center justify-center hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                            style={{ color: "var(--text-secondary)" }}
                            title="Duplicate for new role"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => onToggleArchiveResume(resume.id)}
                            className="h-7 w-7 rounded-md inline-flex items-center justify-center hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                            style={{ color: "var(--text-secondary)" }}
                            title={
                              resume.archived ? "Restore resume" : "Archive"
                            }
                          >
                            {resume.archived ? (
                              <ArchiveRestore className="w-3.5 h-3.5" />
                            ) : (
                              <Archive className="w-3.5 h-3.5" />
                            )}
                          </button>

                          {confirmDeleteId === resume.id ? (
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteResume(resume.id);
                                setConfirmDeleteId(null);
                              }}
                              className="h-7 px-2 rounded-md text-[11px] font-semibold text-white cursor-pointer"
                              style={{ backgroundColor: "var(--danger)" }}
                            >
                              Delete
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(resume.id)}
                              className="h-7 w-7 rounded-md inline-flex items-center justify-center hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                              style={{ color: "var(--danger)" }}
                              title="Delete resume"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* ================= GRID MODE: Book-Like Cards with Display Controls ================= */
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          <div className={`grid gap-4 sm:gap-5 ${gridColsClass}`}>
            {filteredResumes.map((resume) => {
              const resolved = resolveResumeData(resume, bank);
              const pieceCount = resolved.sections.reduce(
                (acc, s) => acc + s.entries.filter((e) => e.entry.visible).length,
                0,
              );
              const roleCompany = [resume.targetRole, resume.companyName]
                .filter(Boolean)
                .join(" · ");

              return (
                <article
                  key={resume.id}
                  className="group rounded-xl border p-2.5 flex flex-col gap-2.5 transition-colors hover:border-[var(--border-strong)]"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  {/* Book-like cover thumbnail */}
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => onOpenResume(resume.id)}
                      className="w-full block text-left cursor-pointer rounded-[4px] focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
                    >
                      <ResumeCoverThumbnail
                        resume={resume}
                        bank={bank}
                        customCoverDataUrl={coversMap[resume.id]}
                        size="md"
                      />
                    </button>

                    {/* Floating Quick Preview & Print pill on hover */}
                    <div className="absolute top-2 right-2 flex items-center gap-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setPreviewResumeId(resume.id);
                          setGridPreviewOpen(true);
                        }}
                        className="h-7 w-7 rounded-md border shadow-sm flex items-center justify-center cursor-pointer"
                        style={{
                          backgroundColor: "var(--bg-surface)",
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-primary)",
                        }}
                        title="Quick preview"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onPrintResume(resume.id);
                        }}
                        className="h-7 w-7 rounded-md border shadow-sm flex items-center justify-center cursor-pointer"
                        style={{
                          backgroundColor: "var(--bg-surface)",
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-primary)",
                        }}
                        title="Print / Save PDF"
                      >
                        <Printer className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Card Details */}
                  <div className="flex flex-col gap-1.5 min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => onOpenResume(resume.id)}
                      className="text-left cursor-pointer min-w-0"
                    >
                      <h3 className="text-[13px] font-semibold leading-snug line-clamp-2 hover:underline">
                        {resume.title}
                      </h3>
                    </button>

                    {displayOpts.showRoleCompany && roleCompany && (
                      <div
                        className="text-[11px] truncate"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {roleCompany}
                      </div>
                    )}

                    {(displayOpts.showStatus || displayOpts.showUpdatedAt) && (
                      <div className="flex items-center justify-between gap-2 pt-0.5">
                        {displayOpts.showStatus ? (
                          renderStatusControl(resume, true)
                        ) : (
                          <span />
                        )}
                        {displayOpts.showUpdatedAt && (
                          <span
                            className="text-[11px] font-mono-tabular whitespace-nowrap"
                            style={{ color: "var(--text-muted)" }}
                          >
                            {formatResumeCompactTime(resume.updatedAt)}
                          </span>
                        )}
                      </div>
                    )}

                    {displayOpts.showMetaText && (
                      <div
                        className="text-[11px] truncate"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {templateLabelMap[resume.style.templateId] ??
                          resume.style.templateId}
                        {" · "}
                        <span className="font-mono-tabular">
                          {pieceCount} pieces
                        </span>
                      </div>
                    )}

                    {displayOpts.showTags &&
                      resume.tags &&
                      resume.tags.length > 0 && (
                        <div
                          className="text-[11px] truncate"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {resume.tags.slice(0, 3).join(" · ")}
                        </div>
                      )}
                  </div>

                  {/* Card Action Bar */}
                  <div
                    className="pt-2 border-t flex items-center justify-between gap-1"
                    style={{ borderColor: "var(--border-subtle)" }}
                  >
                    <button
                      type="button"
                      onClick={() => onOpenResume(resume.id)}
                      className="h-7 px-2.5 rounded-md text-[11px] font-semibold cursor-pointer"
                      style={{
                        backgroundColor: "var(--bg-surface-subtle)",
                        color: "var(--text-primary)",
                      }}
                    >
                      Edit
                    </button>

                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => onDuplicateResume(resume.id)}
                        className="h-7 w-7 rounded-md inline-flex items-center justify-center hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                        style={{ color: "var(--text-secondary)" }}
                        title="Duplicate for new role"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleArchiveResume(resume.id)}
                        className="h-7 w-7 rounded-md inline-flex items-center justify-center hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                        style={{ color: "var(--text-secondary)" }}
                        title={resume.archived ? "Restore" : "Archive"}
                      >
                        {resume.archived ? (
                          <ArchiveRestore className="w-3.5 h-3.5" />
                        ) : (
                          <Archive className="w-3.5 h-3.5" />
                        )}
                      </button>
                      {confirmDeleteId === resume.id ? (
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteResume(resume.id);
                            setConfirmDeleteId(null);
                          }}
                          className="h-7 px-2 rounded-md text-[11px] font-semibold text-white cursor-pointer"
                          style={{ backgroundColor: "var(--danger)" }}
                        >
                          Confirm
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(resume.id)}
                          className="h-7 w-7 rounded-md inline-flex items-center justify-center hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                          style={{ color: "var(--danger)" }}
                          title="Delete"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}

      {/* Side-by-side Quick Preview Drawer (for Grid mode & Mobile Table mode) */}
      {gridPreviewOpen && previewResume && (
        <div
          className="fixed inset-0 z-50 flex justify-end"
          style={{ backgroundColor: "rgba(15, 23, 42, 0.45)" }}
          onClick={() => setGridPreviewOpen(false)}
        >
          <div
            className="w-full max-w-xl h-full flex flex-col border-l shadow-xl"
            style={{
              backgroundColor: "var(--bg-surface-subtle)",
              borderColor: "var(--border-subtle)",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="px-4 py-3 border-b flex items-center justify-between gap-2 shrink-0"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <div className="min-w-0">
                <div className="text-sm font-semibold truncate">
                  {previewResume.title}
                </div>
                <div
                  className="text-xs truncate"
                  style={{ color: "var(--text-muted)" }}
                >
                  {templateLabelMap[previewResume.style.templateId] ??
                    previewResume.style.templateId}
                  {" · "}
                  <span className="font-mono-tabular">
                    {formatResumeCompactTime(previewResume.updatedAt)}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => onPrintResume(previewResume.id)}
                  className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                  style={{
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-secondary)",
                  }}
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print / PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setGridPreviewOpen(false);
                    onOpenResume(previewResume.id);
                  }}
                  className="h-8 px-3 rounded-lg text-xs font-semibold cursor-pointer"
                  style={{
                    backgroundColor: "var(--accent)",
                    color: "var(--accent-fg)",
                  }}
                >
                  Open in Studio
                </button>
                <button
                  type="button"
                  onClick={() => setGridPreviewOpen(false)}
                  className="h-8 w-8 rounded-lg flex items-center justify-center hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                  style={{ color: "var(--text-muted)" }}
                  aria-label="Close preview"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 flex justify-center items-start">
              {(() => {
                const paper =
                  PAPER_DIMENSIONS_PX[previewResume.style.paperSize] ??
                  PAPER_DIMENSIONS_PX.a4;
                const scale = Math.min(0.66, 520 / paper.width);
                return (
                  <div
                    style={{
                      width: `${paper.width * scale}px`,
                      height: `${paper.height * scale}px`,
                    }}
                  >
                    <div
                      style={{
                        transform: `scale(${scale})`,
                        transformOrigin: "top left",
                        width: `${paper.width}px`,
                      }}
                    >
                      <ResumePaperCanvas
                        resume={previewResume}
                        bank={bank}
                        showPageBreaks={true}
                      />
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
