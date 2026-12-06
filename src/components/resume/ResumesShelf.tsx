import React, { useMemo, useState } from "react";
import {
  Archive,
  ArchiveRestore,
  Briefcase,
  Copy,
  Download,
  Layers,
  LayoutGrid,
  LayoutList,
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
  RESUME_STATUS_MAP,
  RESUME_STATUS_OPTIONS,
  RESUME_TEMPLATE_OPTIONS,
} from "../../lib/resumeUtils";
import { BACK_PRIORITY, useBackHandler } from "../../utils/androidBackNav";
import { ResumeCoverThumbnail } from "./ResumeCoverThumbnail";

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
  onOpenCareerBank: () => void;
  onExportFullBundle: () => void;
}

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
  onOpenCareerBank,
  onExportFullBundle,
}) => {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<ResumeStatus | "all">("all");
  const [showArchived, setShowArchived] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useBackHandler(Boolean(confirmDeleteId), BACK_PRIORITY.CONFIRM, () => {
    setConfirmDeleteId(null);
  });

  const templateLabelMap = useMemo(
    () =>
      Object.fromEntries(RESUME_TEMPLATE_OPTIONS.map((t) => [t.id, t.label])),
    [],
  );

  const archivedCount = useMemo(
    () => resumes.filter((r) => Boolean(r.archived)).length,
    [resumes],
  );

  const filteredResumes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return resumes
      .filter((r) => {
        if (Boolean(r.archived) !== showArchived) return false;
        if (statusFilter !== "all" && r.status !== statusFilter) return false;
        if (!q) return true;
        return (
          r.title.toLowerCase().includes(q) ||
          r.targetRole.toLowerCase().includes(q) ||
          r.companyName.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
  }, [resumes, search, statusFilter, showArchived]);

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

  const formatShortDate = (iso: string) => {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  };

  const renderBookCard = (resume: ResumeRecord) => {
    const statusInfo = RESUME_STATUS_MAP[resume.status] ?? RESUME_STATUS_MAP.drafting;
    const activeSecCount = resume.sections.filter(
      (s) => s.kind !== "header" && s.visible,
    ).length;
    const isConfirmingDelete = confirmDeleteId === resume.id;

    return (
      <article
        key={resume.id}
        className="group flex flex-col gap-2.5 min-w-0"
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

          {/* Subtle hover quick actions overlay */}
          <div
            className="absolute inset-x-1.5 bottom-1.5 flex items-center justify-between gap-1 px-1.5 py-1 rounded-lg border opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity backdrop-blur-md"
            style={{
              backgroundColor: "color-mix(in srgb, var(--bg-surface) 90%, transparent)",
              borderColor: "var(--border-subtle)",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => onPrintResume(resume.id)}
              className="h-6.5 w-6.5 rounded-md flex items-center justify-center hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
              style={{ color: "var(--text-secondary)" }}
              title="Export / Print PDF"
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
              title={resume.archived ? "Restore from archive" : "Archive resume"}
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
            {isConfirmingDelete ? (
              <button
                type="button"
                onClick={() => {
                  onDeleteResume(resume.id);
                  setConfirmDeleteId(null);
                }}
                className="h-6.5 px-2 rounded-md text-[10px] font-semibold text-white cursor-pointer"
                style={{ backgroundColor: "var(--danger)" }}
              >
                Delete
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDeleteId(resume.id)}
                className="h-6.5 w-6.5 rounded-md flex items-center justify-center hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                style={{ color: "var(--danger)" }}
                title="Delete resume"
                aria-label={`Delete ${resume.title}`}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Clean editorial metadata — zero pills, dot-separated */}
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
            className="text-[11px] font-mono-tabular truncate"
            style={{ color: "var(--text-muted)" }}
          >
            {activeSecCount} sec ·{" "}
            {templateLabelMap[resume.style.templateId] ?? resume.style.templateId} ·{" "}
            {formatShortDate(resume.updatedAt)}
          </div>
        </div>
      </article>
    );
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      {/* Top Header & Primary Actions */}
      <div
        className="px-4 sm:px-6 py-4 border-b shrink-0 space-y-3"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="font-display text-xl font-bold tracking-tight flex items-center gap-2">
              <Briefcase className="w-5 h-5" style={{ color: "var(--accent)" }} />
              <span>Resumes</span>
            </h1>
            <p
              className="text-xs font-mono-tabular mt-0.5"
              style={{ color: "var(--text-muted)" }}
            >
              {resumes.filter((r) => !r.archived).length} active ·{" "}
              {bank.items.length} career pieces · {bank.headers.length} headers
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onOpenCareerBank}
              className="h-8.5 px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
            >
              <Layers className="w-3.5 h-3.5" style={{ color: "var(--accent)" }} />
              <span>Career Bank</span>
              <span
                className="text-[11px] font-mono-tabular"
                style={{ color: "var(--text-muted)" }}
              >
                {bank.items.length}
              </span>
            </button>

            <button
              type="button"
              onClick={onOpenImport}
              className="h-8.5 px-3 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Import</span>
            </button>

            <button
              type="button"
              onClick={onExportFullBundle}
              className="h-8.5 px-3 rounded-xl border text-xs font-medium hidden sm:inline-flex items-center gap-1.5 hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
              title="Export all resumes and Career Bank as portable JSON"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export JSON</span>
            </button>

            <button
              type="button"
              onClick={onCreateResume}
              className="h-8.5 px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-fg)",
              }}
            >
              <Plus className="w-4 h-4" />
              <span>New Resume</span>
            </button>
          </div>
        </div>

        {/* Search, Filters & View Mode Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[220px]">
            <div className="relative flex-1 min-w-[180px] max-w-xs">
              <Search
                className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                style={{ color: "var(--text-muted)" }}
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search role, company, title…"
                className="w-full h-8 pl-8 pr-2.5 rounded-lg border text-xs outline-none focus:border-[var(--accent)]"
                style={{
                  backgroundColor: "var(--bg-surface-subtle)",
                  borderColor: "var(--border-subtle)",
                }}
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as ResumeStatus | "all")
              }
              aria-label="Filter resumes by application status"
              className="h-8 px-2.5 rounded-lg border text-xs font-medium outline-none cursor-pointer"
              style={{
                backgroundColor: "var(--bg-surface-subtle)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              <option value="all">All Statuses</option>
              {RESUME_STATUS_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setShowArchived((v) => !v)}
              className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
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
                    className="h-7 px-2 rounded-md font-medium cursor-pointer"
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

            {/* Display Mode Segmented Control */}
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
                  { id: "grid", label: "Book Cards", icon: LayoutGrid },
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
                    className="h-7 px-2.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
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
                : "Create a resume linked to your Master Career Bank, or import an existing PDF, DOCX, or JSON."}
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
              const isConfirmingDelete = confirmDeleteId === resume.id;
              return (
                <div
                  key={resume.id}
                  onClick={() => onOpenResume(resume.id)}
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
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold truncate">
                      {resume.title}
                    </div>
                    <div
                      className="text-xs truncate flex items-center gap-1.5 mt-0.5"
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
                      title="Export / Print PDF"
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
                      onClick={() => onToggleArchiveResume(resume.id)}
                      className="h-8 w-8 rounded-lg flex items-center justify-center hover:bg-[var(--bg-surface)] cursor-pointer"
                      style={{ color: "var(--text-secondary)" }}
                      title={resume.archived ? "Restore" : "Archive"}
                    >
                      {resume.archived ? (
                        <ArchiveRestore className="w-3.5 h-3.5" />
                      ) : (
                        <Archive className="w-3.5 h-3.5" />
                      )}
                    </button>
                    {isConfirmingDelete ? (
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteResume(resume.id);
                          setConfirmDeleteId(null);
                        }}
                        className="h-7 px-2 rounded-lg text-[11px] font-semibold text-white cursor-pointer"
                        style={{ backgroundColor: "var(--danger)" }}
                      >
                        Delete
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(resume.id)}
                        className="h-8 w-8 rounded-lg flex items-center justify-center hover:bg-[var(--bg-surface)] cursor-pointer"
                        style={{ color: "var(--danger)" }}
                        title="Delete"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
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
    </div>
  );
};
