import React, { useEffect, useMemo, useState } from "react";
import {
  Archive,
  ArchiveRestore,
  Briefcase,
  Copy,
  Download,
  ExternalLink,
  FileCode2,
  Layers,
  LayoutGrid,
  LayoutList,
  MoreHorizontal,
  Plus,
  Printer,
  Search,
  Trash2,
  Upload,
} from "lucide-react";
import type {
  ResumeCareerBank,
  ResumeRecord,
  ResumeShelfGroupBy,
  ResumeShelfViewMode,
  ResumeStatus,
} from "../../types/resume";
import {
  resolveResumeData,
  RESUME_STATUS_MAP,
  RESUME_STATUS_OPTIONS,
  RESUME_TEMPLATE_OPTIONS,
} from "../../lib/resumeUtils";
import {
  buildResumePortableBundle,
  downloadTextFile,
  formatResumeAsPlainText,
} from "../../lib/resumeImportExport";
import { BACK_PRIORITY, useBackHandler } from "../../utils/androidBackNav";
import { ResumeCoverThumbnail } from "./ResumeCoverThumbnail";

type ShelfSortKey = "updated" | "title" | "status";

interface ResumesShelfProps {
  resumes: ResumeRecord[];
  bank: ResumeCareerBank;
  coversMap: Record<string, string>;
  viewMode: ResumeShelfViewMode;
  groupBy: ResumeShelfGroupBy;
  onChangeViewMode: (mode: ResumeShelfViewMode) => void;
  onChangeGroupBy: (groupBy: ResumeShelfGroupBy) => void;
  onOpenResume: (resumeId: string) => void;
  onCreateResume: () => void;
  onDuplicateResume: (resumeId: string) => void;
  onToggleArchiveResume: (resumeId: string) => void;
  onDeleteResume: (resumeId: string) => void;
  onPrintResume: (resumeId: string) => void;
  onOpenImport: () => void;
  onToast?: (message: string, tone?: "success" | "error" | "neutral") => void;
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
  groupBy,
  onChangeViewMode,
  onChangeGroupBy,
  onOpenResume,
  onCreateResume,
  onDuplicateResume,
  onToggleArchiveResume,
  onDeleteResume,
  onPrintResume,
  onOpenImport,
  onToast,
}) => {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<ResumeStatus | "all">("all");
  const [showArchived, setShowArchived] = useState(false);
  const [sortBy, setSortBy] = useState<ShelfSortKey>("updated");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [contextMenu, setContextMenu] = useState<{
    resumeId: string;
    x: number;
    y: number;
  } | null>(null);

  useBackHandler(Boolean(confirmDeleteId), BACK_PRIORITY.CONFIRM, () => {
    setConfirmDeleteId(null);
  });

  useBackHandler(Boolean(contextMenu), BACK_PRIORITY.POPOVER, () => {
    setContextMenu(null);
  });

  useEffect(() => {
    if (!contextMenu) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setContextMenu(null);
    };
    window.addEventListener("keydown", handleEsc);
    return () => window.removeEventListener("keydown", handleEsc);
  }, [contextMenu]);

  const templateLabelMap = useMemo(
    () =>
      Object.fromEntries(RESUME_TEMPLATE_OPTIONS.map((t) => [t.id, t.label])),
    [],
  );

  const archivedCount = useMemo(
    () => resumes.filter((r) => Boolean(r.archived)).length,
    [resumes],
  );

  const activePool = useMemo(
    () => resumes.filter((r) => Boolean(r.archived) === showArchived),
    [resumes, showArchived],
  );

  const statusCounts = useMemo(() => {
    const counts: Record<ResumeStatus, number> = {
      drafting: 0,
      ready: 0,
      applied: 0,
      interviewing: 0,
      offer: 0,
    };
    for (const r of activePool) {
      if (r.status in counts) counts[r.status] += 1;
    }
    return counts;
  }, [activePool]);

  const filteredResumes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activePool
      .filter((r) => {
        if (statusFilter !== "all" && r.status !== statusFilter) return false;
        if (!q) return true;
        return (
          r.title.toLowerCase().includes(q) ||
          r.targetRole.toLowerCase().includes(q) ||
          r.companyName.toLowerCase().includes(q) ||
          (r.tags ?? []).some((t) => t.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => {
        if (sortBy === "title") return a.title.localeCompare(b.title);
        if (sortBy === "status") {
          const diff =
            (STATUS_SORT_ORDER[a.status] ?? 9) -
            (STATUS_SORT_ORDER[b.status] ?? 9);
          if (diff !== 0) return diff;
        }
        return Date.parse(b.updatedAt) - Date.parse(a.updatedAt);
      });
  }, [activePool, search, statusFilter, sortBy]);

  const shelfGroups = useMemo(() => {
    const map = new Map<
      string,
      { key: string; label: string; color?: string; items: ResumeRecord[] }
    >();
    if (groupBy === "status") {
      for (const opt of RESUME_STATUS_OPTIONS) {
        const items = filteredResumes.filter((r) => r.status === opt.id);
        if (items.length > 0) {
          map.set(opt.id, {
            key: opt.id,
            label: opt.label,
            color: opt.color,
            items,
          });
        }
      }
      return Array.from(map.values());
    }

    for (const r of filteredResumes) {
      const role = r.targetRole.trim() || "General Role";
      const existing = map.get(role);
      if (existing) existing.items.push(r);
      else map.set(role, { key: role, label: role, items: [r] });
    }
    return Array.from(map.values());
  }, [filteredResumes, groupBy]);

  const openContextMenuAt = (resumeId: string, clientX: number, clientY: number) => {
    const menuW = 216;
    const menuH = 290;
    const vw = typeof window !== "undefined" ? window.innerWidth : 1024;
    const vh = typeof window !== "undefined" ? window.innerHeight : 768;
    const x = Math.max(8, Math.min(clientX, vw - menuW - 8));
    const y = Math.max(8, Math.min(clientY, vh - menuH - 8));
    setConfirmDeleteId(null);
    setContextMenu({ resumeId, x, y });
  };

  const handleCopyPlainText = async (target: ResumeRecord) => {
    const resolved = resolveResumeData(target, bank);
    const text = formatResumeAsPlainText(resolved, target);
    try {
      await navigator.clipboard.writeText(text);
      onToast?.(`Copied ATS plain text for "${target.title}"`, "success");
    } catch {
      onToast?.("Clipboard unavailable", "error");
    }
  };

  const handleExportSingleJson = (target: ResumeRecord) => {
    const bundle = buildResumePortableBundle([target], bank, "single");
    const slug =
      target.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "") || "resume";
    downloadTextFile(
      `${slug}.kanso-resume.json`,
      JSON.stringify(bundle, null, 2),
      "application/json",
    );
    onToast?.(`Exported "${target.title}" JSON`, "success");
  };

  const formatShortDate = (iso: string) => {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  };

  const contextResume = contextMenu
    ? resumes.find((r) => r.id === contextMenu.resumeId) ?? null
    : null;

  const renderMiniTags = (tags?: string[]) => {
    if (!tags || tags.length === 0) return null;
    const visible = tags.slice(0, 2);
    const extra = tags.length - visible.length;
    return (
      <div className="flex flex-wrap items-center gap-1 pt-0.5">
        {visible.map((tag) => (
          <span
            key={tag}
            className="text-[10px] px-1.5 py-0.5 rounded border truncate max-w-[96px] leading-none"
            style={{
              backgroundColor: "var(--bg-surface-subtle)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
          >
            {tag}
          </span>
        ))}
        {extra > 0 && (
          <span
            className="text-[10px] font-mono-tabular"
            style={{ color: "var(--text-muted)" }}
          >
            +{extra}
          </span>
        )}
      </div>
    );
  };

  const renderBookCard = (resume: ResumeRecord) => {
    const statusInfo =
      RESUME_STATUS_MAP[resume.status] ?? RESUME_STATUS_MAP.drafting;
    const activeSecCount = resume.sections.filter(
      (s) => s.kind !== "header" && s.visible,
    ).length;

    return (
      <article
        key={resume.id}
        onContextMenu={(e) => {
          e.preventDefault();
          openContextMenuAt(resume.id, e.clientX, e.clientY);
        }}
        className="group flex flex-col gap-2 min-w-0"
      >
        <div
          onClick={() => onOpenResume(resume.id)}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              onOpenResume(resume.id);
            }
          }}
          className="relative cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] rounded-[6px] transition-transform duration-150 group-hover:-translate-y-0.5"
        >
          <ResumeCoverThumbnail
            resume={resume}
            bank={bank}
            customCoverDataUrl={coversMap[resume.id]}
            size="md"
            className="shadow-sm group-hover:shadow-md transition-shadow"
          />

          {/* Subtle hover quick actions overlay + More Menu */}
          <div
            className="absolute inset-x-1.5 bottom-1.5 flex items-center justify-between gap-1 px-1.5 py-1 rounded-lg border opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity backdrop-blur-md"
            style={{
              backgroundColor:
                "color-mix(in srgb, var(--bg-surface) 92%, transparent)",
              borderColor: "var(--border-subtle)",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => onPrintResume(resume.id)}
              className="h-6.5 w-6.5 rounded-md flex items-center justify-center hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
              style={{ color: "var(--text-secondary)" }}
              title="Print / Save as PDF"
              aria-label={`Export ${resume.title} as PDF`}
            >
              <Printer className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onDuplicateResume(resume.id)}
              className="h-6.5 w-6.5 rounded-md flex items-center justify-center hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
              style={{ color: "var(--text-secondary)" }}
              title="Duplicate resume"
              aria-label={`Duplicate ${resume.title}`}
            >
              <Copy className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onToggleArchiveResume(resume.id)}
              className="h-6.5 w-6.5 rounded-md flex items-center justify-center hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
              style={{ color: "var(--text-secondary)" }}
              title={resume.archived ? "Restore" : "Archive"}
              aria-label={
                resume.archived
                  ? `Restore ${resume.title}`
                  : `Archive ${resume.title}`
              }
            >
              {resume.archived ? (
                <ArchiveRestore className="w-3.5 h-3.5" />
              ) : (
                <Archive className="w-3.5 h-3.5" />
              )}
            </button>
            <button
              type="button"
              onClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                openContextMenuAt(resume.id, rect.right - 200, rect.bottom + 4);
              }}
              className="h-6.5 w-6.5 rounded-md flex items-center justify-center hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
              style={{ color: "var(--text-secondary)" }}
              title="More actions"
              aria-label={`More actions for ${resume.title}`}
            >
              <MoreHorizontal className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Clean editorial metadata */}
        <div className="min-w-0 px-0.5 space-y-0.5">
          <button
            type="button"
            onClick={() => onOpenResume(resume.id)}
            className="text-left w-full text-[13px] font-semibold leading-snug line-clamp-1 hover:text-[var(--accent)] cursor-pointer"
          >
            {resume.title}
          </button>
          <div
            className="text-[11px] truncate flex items-center gap-1.5"
            style={{ color: "var(--text-secondary)" }}
          >
            <span
              className="w-1.5 h-1.5 rounded-full shrink-0"
              style={{ backgroundColor: statusInfo.color }}
            />
            <span className="truncate">
              {[
                statusInfo.label,
                resume.companyName || resume.targetRole,
              ]
                .filter(Boolean)
                .join(" · ")}
            </span>
          </div>
          <div
            className="text-[10.5px] font-mono-tabular truncate"
            style={{ color: "var(--text-muted)" }}
          >
            {activeSecCount} sec ·{" "}
            {templateLabelMap[resume.style.templateId] ??
              resume.style.templateId}{" "}
            · {formatShortDate(resume.updatedAt)}
          </div>
          {renderMiniTags(resume.tags)}
        </div>
      </article>
    );
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      {/* Unified Filter & Display Toolbar */}
      <div
        className="px-3 sm:px-6 py-2.5 border-b shrink-0 space-y-2"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[200px]">
            <div className="relative flex-1 min-w-[170px] max-w-xs">
              <Search
                className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                style={{ color: "var(--text-muted)" }}
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search role, company, tag, title…"
                className="w-full h-8 pl-8 pr-2.5 rounded-lg border text-xs outline-none focus:border-[var(--accent)]"
                style={{
                  backgroundColor: "var(--bg-surface-subtle)",
                  borderColor: "var(--border-subtle)",
                }}
              />
            </div>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as ShelfSortKey)}
              aria-label="Sort resumes"
              className="h-8 px-2.5 rounded-lg border text-xs font-medium outline-none cursor-pointer"
              style={{
                backgroundColor: "var(--bg-surface-subtle)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              <option value="updated">Updated</option>
              <option value="title">Title A–Z</option>
              <option value="status">Status</option>
            </select>

            <button
              type="button"
              onClick={() => setShowArchived((v) => !v)}
              className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              style={{
                backgroundColor: showArchived
                  ? "var(--accent-soft)"
                  : "var(--bg-surface-subtle)",
                borderColor: showArchived
                  ? "var(--accent)"
                  : "var(--border-subtle)",
                color: showArchived
                  ? "var(--accent)"
                  : "var(--text-secondary)",
              }}
            >
              <Archive className="w-3.5 h-3.5" />
              <span>Archived ({archivedCount})</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            {viewMode === "shelf" && (
              <div
                className="inline-flex items-center p-0.5 rounded-lg border text-[11px]"
                style={{
                  backgroundColor: "var(--bg-surface-subtle)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                {(
                  [
                    { id: "status", label: "By Status" },
                    { id: "role", label: "By Role" },
                  ] as const
                ).map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => onChangeGroupBy(g.id)}
                    className="h-7 px-2 rounded-md font-medium cursor-pointer whitespace-nowrap"
                    style={{
                      backgroundColor:
                        groupBy === g.id ? "var(--bg-surface)" : "transparent",
                      color:
                        groupBy === g.id
                          ? "var(--accent)"
                          : "var(--text-muted)",
                    }}
                  >
                    {g.label}
                  </button>
                ))}
              </div>
            )}

            {/* Display Mode Switcher */}
            <div
              className="inline-flex items-center p-0.5 rounded-lg border"
              style={{
                backgroundColor: "var(--bg-surface-subtle)",
                borderColor: "var(--border-subtle)",
              }}
              role="tablist"
              aria-label="Resume display mode"
            >
              {(
                [
                  { id: "grid", label: "Cards", icon: LayoutGrid },
                  { id: "list", label: "List", icon: LayoutList },
                  { id: "shelf", label: "Shelves", icon: Layers },
                ] as const
              ).map((m) => {
                const Icon = m.icon;
                const active = viewMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => onChangeViewMode(m.id)}
                    className="h-7 px-2.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
                    style={{
                      backgroundColor: active
                        ? "var(--bg-surface)"
                        : "transparent",
                      color: active ? "var(--accent)" : "var(--text-muted)",
                    }}
                    title={m.label}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">{m.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Status Filter Chips Row */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          <button
            type="button"
            onClick={() => setStatusFilter("all")}
            className="h-6.5 px-2.5 rounded-md border text-[11px] font-medium whitespace-nowrap cursor-pointer inline-flex items-center gap-1.5 shrink-0"
            style={{
              backgroundColor:
                statusFilter === "all"
                  ? "var(--accent-soft)"
                  : "var(--bg-surface-subtle)",
              borderColor:
                statusFilter === "all"
                  ? "var(--accent)"
                  : "var(--border-subtle)",
              color:
                statusFilter === "all"
                  ? "var(--accent)"
                  : "var(--text-secondary)",
            }}
          >
            <span>All</span>
            <span className="font-mono-tabular opacity-75">
              {activePool.length}
            </span>
          </button>

          {RESUME_STATUS_OPTIONS.map((opt) => {
            const active = statusFilter === opt.id;
            const count = statusCounts[opt.id] ?? 0;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() =>
                  setStatusFilter(active ? "all" : opt.id)
                }
                className="h-6.5 px-2.5 rounded-md border text-[11px] font-medium whitespace-nowrap cursor-pointer inline-flex items-center gap-1.5 shrink-0"
                style={{
                  backgroundColor: active
                    ? "var(--accent-soft)"
                    : "var(--bg-surface-subtle)",
                  borderColor: active
                    ? "var(--accent)"
                    : "var(--border-subtle)",
                  color: active ? "var(--accent)" : "var(--text-secondary)",
                }}
              >
                <span
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                  style={{ backgroundColor: opt.color }}
                />
                <span>{opt.label}</span>
                {count > 0 && (
                  <span className="font-mono-tabular opacity-70">{count}</span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Content Body */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6">
        {filteredResumes.length === 0 ? (
          <div
            className="max-w-md mx-auto mt-10 p-6 rounded-2xl border text-center space-y-3"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <div
              className="w-11 h-11 rounded-2xl mx-auto flex items-center justify-center"
              style={{
                backgroundColor: "var(--accent-soft)",
                color: "var(--accent)",
              }}
            >
              <Briefcase className="w-5 h-5" />
            </div>
            <div className="text-sm font-semibold">
              {showArchived
                ? "No archived resumes"
                : search || statusFilter !== "all"
                  ? "No resumes match your filters"
                  : "Build your first tailored resume"}
            </div>
            <p className="text-xs" style={{ color: "var(--text-muted)" }}>
              {showArchived
                ? "Finished job applications you archive appear here."
                : "Create a resume linked to your Resume Bank, or import an existing PDF, DOCX, or JSON."}
            </p>
            {!showArchived && (
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={onCreateResume}
                  className="h-8.5 px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  style={{
                    backgroundColor: "var(--accent)",
                    color: "var(--accent-fg)",
                  }}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>New Resume</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenImport}
                  className="h-8.5 px-3 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                  style={{
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-secondary)",
                  }}
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Import PDF / DOCX</span>
                </button>
              </div>
            )}
          </div>
        ) : viewMode === "grid" ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-x-5 gap-y-7">
            {filteredResumes.map(renderBookCard)}
          </div>
        ) : viewMode === "list" ? (
          <div
            className="rounded-xl border divide-y overflow-hidden"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
          >
            {filteredResumes.map((resume) => {
              const statusInfo =
                RESUME_STATUS_MAP[resume.status] ?? RESUME_STATUS_MAP.drafting;
              return (
                <div
                  key={resume.id}
                  onClick={() => onOpenResume(resume.id)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    openContextMenuAt(resume.id, e.clientX, e.clientY);
                  }}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onOpenResume(resume.id);
                    }
                  }}
                  className="px-3.5 py-2.5 flex items-center gap-3.5 hover:bg-[var(--bg-surface-subtle)] cursor-pointer transition-colors"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <div className="w-10 shrink-0">
                    <ResumeCoverThumbnail
                      resume={resume}
                      bank={bank}
                      customCoverDataUrl={coversMap[resume.id]}
                      size="sm"
                    />
                  </div>
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="text-sm font-semibold truncate">
                      {resume.title}
                    </div>
                    <div
                      className="text-xs truncate flex items-center gap-1.5"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      <span
                        className="w-1.5 h-1.5 rounded-full shrink-0"
                        style={{ backgroundColor: statusInfo.color }}
                      />
                      <span className="truncate">
                        {[
                          statusInfo.label,
                          resume.targetRole,
                          resume.companyName,
                          templateLabelMap[resume.style.templateId],
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    </div>
                    {renderMiniTags(resume.tags)}
                  </div>
                  <div
                    className="hidden md:block text-xs font-mono-tabular shrink-0"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Updated {formatShortDate(resume.updatedAt)}
                  </div>
                  <div
                    className="flex items-center gap-1 shrink-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => onPrintResume(resume.id)}
                      className="h-8 w-8 rounded-lg flex items-center justify-center hover:bg-[var(--bg-surface)] cursor-pointer"
                      style={{ color: "var(--text-secondary)" }}
                      title="Print / Save as PDF"
                    >
                      <Printer className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDuplicateResume(resume.id)}
                      className="h-8 w-8 rounded-lg flex items-center justify-center hover:bg-[var(--bg-surface)] cursor-pointer"
                      style={{ color: "var(--text-secondary)" }}
                      title="Duplicate"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        const rect = e.currentTarget.getBoundingClientRect();
                        openContextMenuAt(
                          resume.id,
                          rect.right - 216,
                          rect.bottom + 4,
                        );
                      }}
                      className="h-8 w-8 rounded-lg flex items-center justify-center hover:bg-[var(--bg-surface)] cursor-pointer"
                      style={{ color: "var(--text-secondary)" }}
                      title="More actions"
                      aria-label={`More actions for ${resume.title}`}
                    >
                      <MoreHorizontal className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="space-y-7">
            {shelfGroups.map((grp) => (
              <section key={grp.key} className="space-y-3">
                <div
                  className="flex items-center justify-between pb-1.5 border-b"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <div className="flex items-center gap-2">
                    {grp.color && (
                      <span
                        className="w-2 h-2 rounded-full"
                        style={{ backgroundColor: grp.color }}
                      />
                    )}
                    <h2 className="text-xs font-semibold uppercase tracking-wider">
                      {grp.label}
                    </h2>
                  </div>
                  <span
                    className="text-xs font-mono-tabular"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {grp.items.length}
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-x-5 gap-y-6">
                  {grp.items.map(renderBookCard)}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>

      {/* Context Menu (Right-click or "..." button) */}
      {contextMenu && contextResume && (
        <>
          <div
            className="fixed inset-0 z-40"
            onClick={() => {
              setContextMenu(null);
              setConfirmDeleteId(null);
            }}
            onContextMenu={(e) => {
              e.preventDefault();
              setContextMenu(null);
              setConfirmDeleteId(null);
            }}
          />
          <div
            role="menu"
            aria-label={`Actions for ${contextResume.title}`}
            className="fixed z-50 w-54 rounded-xl border p-1.5 shadow-xl space-y-0.5"
            style={{
              left: `${contextMenu.x}px`,
              top: `${contextMenu.y}px`,
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-strong)",
              boxShadow: "var(--shadow-popover)",
              color: "var(--text-primary)",
            }}
          >
            <div
              className="px-2.5 py-1 text-[11px] font-semibold truncate border-b mb-1"
              style={{
                borderColor: "var(--border-subtle)",
                color: "var(--text-muted)",
              }}
            >
              {contextResume.title}
            </div>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setContextMenu(null);
                onOpenResume(contextResume.id);
              }}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium hover:bg-[var(--bg-surface-subtle)] text-left cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Open in Editor</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setContextMenu(null);
                onPrintResume(contextResume.id);
              }}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium hover:bg-[var(--bg-surface-subtle)] text-left cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print / Save as PDF</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setContextMenu(null);
                void handleCopyPlainText(contextResume);
              }}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium hover:bg-[var(--bg-surface-subtle)] text-left cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>Copy ATS Plain Text</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setContextMenu(null);
                onDuplicateResume(contextResume.id);
              }}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium hover:bg-[var(--bg-surface-subtle)] text-left cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 hidden" />
              <Copy className="w-3.5 h-3.5" />
              <span>Duplicate Resume</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setContextMenu(null);
                handleExportSingleJson(contextResume);
              }}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium hover:bg-[var(--bg-surface-subtle)] text-left cursor-pointer"
            >
              <FileCode2 className="w-3.5 h-3.5" />
              <span>Export Portable JSON</span>
            </button>
            <div
              className="my-1 border-t"
              style={{ borderColor: "var(--border-subtle)" }}
            />
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setContextMenu(null);
                onToggleArchiveResume(contextResume.id);
              }}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium hover:bg-[var(--bg-surface-subtle)] text-left cursor-pointer"
            >
              {contextResume.archived ? (
                <>
                  <ArchiveRestore className="w-3.5 h-3.5" />
                  <span>Restore from Archive</span>
                </>
              ) : (
                <>
                  <Archive className="w-3.5 h-3.5" />
                  <span>Archive Resume</span>
                </>
              )}
            </button>
            {confirmDeleteId === contextResume.id ? (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onDeleteResume(contextResume.id);
                  setConfirmDeleteId(null);
                  setContextMenu(null);
                }}
                className="w-full flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-white cursor-pointer"
                style={{ backgroundColor: "var(--danger)" }}
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Confirm Delete</span>
              </button>
            ) : (
              <button
                type="button"
                role="menuitem"
                onClick={() => setConfirmDeleteId(contextResume.id)}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium hover:bg-[var(--bg-surface-subtle)] text-left cursor-pointer"
                style={{ color: "var(--danger)" }}
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete Resume</span>
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
};
