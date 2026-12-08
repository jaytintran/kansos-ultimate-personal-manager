import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUpRight,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  Folder,
  FolderInput,
  LayoutGrid,
  List,
  MoreHorizontal,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from "lucide-react";
import type {
  DossierFolder,
  DossierOverviewGroupBy,
  DossierOverviewMode,
  DossierOverviewSortBy,
  DossierResume,
} from "../../types/dossier";
import {
  formatRelativeTimestamp,
  getPaperDimensionsPx,
  TEMPLATE_META_MAP,
} from "../../lib/dossierUtils";
import { DynamicIcon } from "../IconLibrary";
import { IconPicker } from "../IconPicker";
import { ResumePaperCanvas } from "./ResumePaperCanvas";
import { ResumeV2Artboard } from "./v2/ResumeV2Templates";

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
  folders: DossierFolder[];
  activeFolderId: string | null;
  variant?: "v1" | "v2";
  onSelectFolder: (folderId: string | null) => void;
  onCreateFolder: (name: string, icon?: string) => DossierFolder;
  onUpdateFolder: (id: string, patch: Partial<DossierFolder>) => void;
  onDeleteFolder: (id: string) => void;
  onReorderFolders: (
    draggedId: string,
    targetId: string,
    position: "before" | "after",
  ) => void;
  onMoveResumeToFolder: (resumeId: string, folderId: string | null) => void;
  onOpenResume: (id: string) => void;
  onCreateNew: () => void;
  onDuplicateResume: (id: string) => void;
  onExportPdf: (resume: DossierResume) => void;
  onDeleteResume: (id: string) => void;
}

const V2PreviewThumbnail: React.FC<{
  resume: DossierResume;
  scale: number;
}> = ({ resume, scale }) => {
  const format = resume.v2?.pageFormat ?? resume.format.paperSize ?? "letter";
  const paper = getPaperDimensionsPx(format);
  return (
    <div
      style={{
        width: `${Math.round(paper.width * scale)}px`,
        height: `${Math.round(paper.height * scale)}px`,
        overflow: "hidden",
        boxShadow: "0 10px 28px rgba(0, 0, 0, 0.14)",
        borderRadius: "2px",
        backgroundColor: resume.v2?.theme.background ?? "#ffffff",
      }}
    >
      <div
        style={{
          width: `${paper.width}px`,
          height: `${paper.height}px`,
          transform: `scale(${scale})`,
          transformOrigin: "top left",
        }}
      >
        <ResumeV2Artboard resume={resume} isPrint={true} spreadMode="vertical" />
      </div>
    </div>
  );
};

export const ResumeOverview: React.FC<ResumeOverviewProps> = ({
  resumes,
  folders,
  activeFolderId,
  variant = "v1",
  onSelectFolder,
  onCreateFolder,
  onUpdateFolder,
  onDeleteFolder,
  onReorderFolders,
  onMoveResumeToFolder,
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

  // Folders carousel & modal state (mimicking Notes View Notebooks shelf)
  const [isShelfCollapsed, setIsShelfCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem("kanso_dossier_folders_collapsed_v1") === "true";
    } catch {
      return false;
    }
  });
  const folderShelfRef = useRef<HTMLDivElement | null>(null);
  const [canScrollShelfLeft, setCanScrollShelfLeft] = useState(false);
  const [canScrollShelfRight, setCanScrollShelfRight] = useState(false);

  const [folderModal, setFolderModal] = useState<{
    mode: "create" | "edit";
    folder?: DossierFolder;
    name: string;
    icon: string;
  } | null>(null);

  const [folderCardMenu, setFolderCardMenu] = useState<{
    folder: DossierFolder;
    x: number;
    y: number;
  } | null>(null);
  const folderCardMenuRef = useRef<HTMLDivElement | null>(null);

  const [moveMenuResumeId, setMoveMenuResumeId] = useState<string | null>(null);
  const [confirmDeleteFolderId, setConfirmDeleteFolderId] = useState<string | null>(null);

  // Drag-and-drop refs & states
  const activeDragResumeIdRef = useRef<string | null>(null);
  const activeDragFolderIdRef = useRef<string | null>(null);
  const [draggingResumeId, setDraggingResumeId] = useState<string | null>(null);
  const [draggingFolderId, setDraggingFolderId] = useState<string | null>(null);
  const [resumeDropTargetFolderId, setResumeDropTargetFolderId] = useState<string | null>(null);
  const [unfileDropHover, setUnfileDropHover] = useState(false);
  const [folderDropTarget, setFolderDropTarget] = useState<{
    folderId: string;
    position: "before" | "after";
  } | null>(null);

  const clearAllDragStates = useCallback(() => {
    activeDragResumeIdRef.current = null;
    activeDragFolderIdRef.current = null;
    setDraggingResumeId(null);
    setDraggingFolderId(null);
    setResumeDropTargetFolderId(null);
    setUnfileDropHover(false);
    setFolderDropTarget(null);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(
        "kanso_dossier_folders_collapsed_v1",
        String(isShelfCollapsed),
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [isShelfCollapsed]);

  const activeFolder = useMemo(
    () =>
      activeFolderId
        ? folders.find((f) => f.id === activeFolderId) ?? null
        : null,
    [folders, activeFolderId],
  );

  const folderMap = useMemo(() => {
    const map = new Map<string, DossierFolder>();
    for (const f of folders) map.set(f.id, f);
    return map;
  }, [folders]);

  // Reset activeFolderId if deleted externally
  useEffect(() => {
    if (activeFolderId && !folders.some((f) => f.id === activeFolderId)) {
      onSelectFolder(null);
    }
  }, [activeFolderId, folders, onSelectFolder]);

  // Close folder card menu on outside click / Escape
  useEffect(() => {
    if (!folderCardMenu) return;
    const handlePointer = (e: MouseEvent) => {
      if (
        folderCardMenuRef.current &&
        !folderCardMenuRef.current.contains(e.target as Node)
      ) {
        setFolderCardMenu(null);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFolderCardMenu(null);
    };
    document.addEventListener("mousedown", handlePointer);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handlePointer);
      document.removeEventListener("keydown", handleKey);
    };
  }, [folderCardMenu]);

  // Track horizontal overflow scroll state for Folders shelf
  const updateShelfScrollState = useCallback(() => {
    const el = folderShelfRef.current;
    if (!el) {
      setCanScrollShelfLeft(false);
      setCanScrollShelfRight(false);
      return;
    }
    const maxScroll = el.scrollWidth - el.clientWidth;
    setCanScrollShelfLeft(el.scrollLeft > 4);
    setCanScrollShelfRight(maxScroll - el.scrollLeft > 4);
  }, []);

  useEffect(() => {
    updateShelfScrollState();
    const el = folderShelfRef.current;
    if (!el) return;
    let rafId = 0;
    const scheduleUpdate = () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        updateShelfScrollState();
      });
    };
    const ro =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(scheduleUpdate)
        : null;
    ro?.observe(el);
    window.addEventListener("resize", scheduleUpdate);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      ro?.disconnect();
      window.removeEventListener("resize", scheduleUpdate);
    };
  }, [updateShelfScrollState, folders.length, isShelfCollapsed, activeFolder]);

  const folderStatsMap = useMemo(() => {
    const map = new Map<string, { count: number; latestIso: string }>();
    for (const f of folders) {
      map.set(f.id, { count: 0, latestIso: f.updatedAt || f.createdAt });
    }
    for (const r of resumes) {
      if (!r.folderId) continue;
      const cur = map.get(r.folderId);
      if (!cur) continue;
      cur.count += 1;
      const rTs = Date.parse(r.updatedAt) || 0;
      const cTs = Date.parse(cur.latestIso) || 0;
      if (rTs > cTs) cur.latestIso = r.updatedAt;
    }
    return map;
  }, [folders, resumes]);

  const scopedResumes = useMemo(() => {
    if (!activeFolder) return resumes;
    return resumes.filter((r) => r.folderId === activeFolder.id);
  }, [resumes, activeFolder]);

  useEffect(() => {
    try {
      localStorage.setItem("kanso_dossier_prefs_v1", JSON.stringify(prefs));
    } catch {
      // Ignore storage quota errors
    }
  }, [prefs]);

  useEffect(() => {
    if (scopedResumes.length === 0) {
      setSelectedId(null);
      return;
    }
    if (!selectedId || !scopedResumes.some((r) => r.id === selectedId)) {
      setSelectedId(scopedResumes[0].id);
    }
  }, [scopedResumes, selectedId]);

  const distinctRoles = useMemo(() => {
    const set = new Set<string>();
    for (const r of scopedResumes) {
      if (r.targetRole.trim()) set.add(r.targetRole.trim());
    }
    return Array.from(set).sort();
  }, [scopedResumes]);

  const distinctFirstTags = useMemo(() => {
    const set = new Set<string>();
    for (const r of scopedResumes) {
      if (r.tags[0]?.trim()) set.add(r.tags[0].trim());
    }
    return Array.from(set).sort();
  }, [scopedResumes]);

  const filteredAndSorted = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = scopedResumes.filter((r) => {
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
  }, [scopedResumes, query, roleFilter, tagFilter, prefs.sortBy]);

  const handleSaveFolderModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!folderModal || !folderModal.name.trim()) return;
    if (folderModal.mode === "create") {
      onCreateFolder(folderModal.name.trim(), folderModal.icon);
    } else if (folderModal.folder) {
      onUpdateFolder(folderModal.folder.id, {
        name: folderModal.name.trim(),
        icon: folderModal.icon,
      });
    }
    setFolderModal(null);
  };

  const renderFoldersShelfOrBreadcrumb = () => {
    if (activeFolder) {
      const folderCount = scopedResumes.length;
      const isDelConfirm = confirmDeleteFolderId === activeFolder.id;
      return (
        <section
          className="rounded-xl border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="flex items-center gap-2 min-w-0 flex-wrap">
            <button
              type="button"
              onClick={() => onSelectFolder(null)}
              onDragOver={(e) => {
                if (e.dataTransfer.types.includes("application/x-kanso-resume-id")) {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = "move";
                  setUnfileDropHover(true);
                }
              }}
              onDragLeave={() => setUnfileDropHover(false)}
              onDrop={(e) => {
                const resumeId =
                  e.dataTransfer.getData("application/x-kanso-resume-id") ||
                  activeDragResumeIdRef.current;
                clearAllDragStates();
                if (!resumeId) return;
                e.preventDefault();
                onMoveResumeToFolder(resumeId, null);
              }}
              className={`h-7 px-2.5 rounded-md border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
                unfileDropHover ? "ring-2 ring-[var(--accent)]" : ""
              }`}
              style={{
                backgroundColor: unfileDropHover
                  ? "var(--accent-soft)"
                  : "var(--bg-canvas)",
                borderColor: unfileDropHover
                  ? "var(--accent)"
                  : "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
              title="Back to All Resumes (or drop a resume here to remove from folder)"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>All Resumes</span>
            </button>

            <span className="text-xs" style={{ color: "var(--text-muted)" }}>
              /
            </span>

            <div className="inline-flex items-center gap-1.5 min-w-0">
              <DynamicIcon
                name={activeFolder.icon}
                className="w-4 h-4 shrink-0"
                style={{ color: "var(--accent)" }}
              />
              <span className="font-display text-sm font-semibold truncate">
                {activeFolder.name}
              </span>
              <span
                className="text-xs font-mono tabular-nums shrink-0"
                style={{ color: "var(--text-muted)" }}
              >
                · {folderCount} {folderCount === 1 ? "resume" : "resumes"}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() =>
                setFolderModal({
                  mode: "edit",
                  folder: activeFolder,
                  name: activeFolder.name,
                  icon: activeFolder.icon,
                })
              }
              className="h-7 px-2.5 rounded-md border text-xs font-medium inline-flex items-center gap-1 cursor-pointer hover:bg-[var(--bg-surface-hover)] whitespace-nowrap"
              style={{
                backgroundColor: "var(--bg-canvas)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              <Edit3 className="w-3 h-3" />
              <span>Edit Folder</span>
            </button>

            {isDelConfirm ? (
              <div className="inline-flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    onDeleteFolder(activeFolder.id);
                    setConfirmDeleteFolderId(null);
                    onSelectFolder(null);
                  }}
                  className="h-7 px-2 rounded-md text-xs font-semibold cursor-pointer"
                  style={{ backgroundColor: "var(--danger)", color: "#ffffff" }}
                >
                  Confirm
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteFolderId(null)}
                  className="h-7 px-2 rounded-md border text-xs cursor-pointer"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDeleteFolderId(activeFolder.id)}
                className="h-7 w-7 rounded-md border inline-flex items-center justify-center cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                style={{
                  backgroundColor: "var(--bg-canvas)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-muted)",
                }}
                title="Delete folder (keeps resumes)"
                aria-label="Delete folder"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </section>
      );
    }

    return (
      <section className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setIsShelfCollapsed((v) => !v)}
            aria-expanded={!isShelfCollapsed}
            className="inline-flex items-center gap-1.5 group/shelf cursor-pointer select-none"
          >
            {isShelfCollapsed ? (
              <ChevronRight
                className="w-3.5 h-3.5"
                style={{ color: "var(--text-muted)" }}
              />
            ) : (
              <ChevronDown
                className="w-3.5 h-3.5"
                style={{ color: "var(--text-muted)" }}
              />
            )}
            <h2
              className="text-[11px] font-semibold uppercase tracking-[0.06em] group-hover/shelf:text-[var(--text-primary)] transition-colors"
              style={{ color: "var(--text-muted)" }}
            >
              Folders
            </h2>
            <span
              className="text-[11px] font-mono tabular-nums"
              style={{ color: "var(--text-muted)" }}
            >
              {folders.length}
            </span>
          </button>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() =>
                setFolderModal({
                  mode: "create",
                  name: "",
                  icon: "Folder",
                })
              }
              className="h-6 px-2 rounded-md text-[11px] font-medium inline-flex items-center gap-1 transition-colors hover:bg-[var(--bg-surface-subtle)] cursor-pointer whitespace-nowrap"
              style={{ color: "var(--text-secondary)" }}
            >
              <Plus className="w-3 h-3" />
              <span>New Folder</span>
            </button>

            {!isShelfCollapsed && (canScrollShelfLeft || canScrollShelfRight) && (
              <div className="inline-flex items-center gap-0.5 ml-1">
                <button
                  type="button"
                  onClick={() =>
                    folderShelfRef.current?.scrollBy({
                      left: -260,
                      behavior: "smooth",
                    })
                  }
                  disabled={!canScrollShelfLeft}
                  aria-label="Scroll folders left"
                  className="h-6 w-6 flex items-center justify-center rounded-md border disabled:opacity-35 cursor-pointer"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-secondary)",
                  }}
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    folderShelfRef.current?.scrollBy({
                      left: 260,
                      behavior: "smooth",
                    })
                  }
                  disabled={!canScrollShelfRight}
                  aria-label="Scroll folders right"
                  className="h-6 w-6 flex items-center justify-center rounded-md border disabled:opacity-35 cursor-pointer"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-secondary)",
                  }}
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>

        {!isShelfCollapsed && (
          folders.length === 0 ? (
            <div
              className="rounded-xl border border-dashed px-4 py-3 flex items-center justify-between gap-3"
              style={{
                borderColor: "var(--border-subtle)",
                backgroundColor: "var(--bg-surface)",
              }}
            >
              <div className="flex items-center gap-2 min-w-0">
                <Folder
                  className="w-4 h-4 shrink-0"
                  style={{ color: "var(--text-muted)" }}
                />
                <span className="text-xs truncate" style={{ color: "var(--text-muted)" }}>
                  Create folders to organize resumes by role, company, or job hunt season.
                </span>
              </div>
              <button
                type="button"
                onClick={() =>
                  setFolderModal({
                    mode: "create",
                    name: "",
                    icon: "Folder",
                  })
                }
                className="h-7 px-2.5 rounded-md border text-xs font-medium inline-flex items-center gap-1 shrink-0 cursor-pointer hover:bg-[var(--bg-surface-hover)] whitespace-nowrap"
                style={{
                  backgroundColor: "var(--bg-canvas)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              >
                <Plus className="w-3 h-3" />
                <span>Create Folder</span>
              </button>
            </div>
          ) : (
            <div
              ref={folderShelfRef}
              onScroll={updateShelfScrollState}
              className="flex gap-3 overflow-x-auto no-scrollbar scroll-smooth pb-1 snap-x"
            >
              {folders.map((folder) => {
                const stats = folderStatsMap.get(folder.id) || {
                  count: 0,
                  latestIso: folder.updatedAt || folder.createdAt,
                };
                const isDropHover = resumeDropTargetFolderId === folder.id;
                const isFolderDragged = draggingFolderId === folder.id;
                const isShelfReorderTarget =
                  folderDropTarget?.folderId === folder.id;

                return (
                  <div
                    key={folder.id}
                    role="button"
                    tabIndex={0}
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData(
                        "application/x-kanso-dossier-folder-id",
                        folder.id,
                      );
                      e.dataTransfer.effectAllowed = "move";
                      activeDragFolderIdRef.current = folder.id;
                      setDraggingFolderId(folder.id);
                    }}
                    onDragEnd={clearAllDragStates}
                    onClick={() => onSelectFolder(folder.id)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        onSelectFolder(folder.id);
                      }
                    }}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      setFolderCardMenu({
                        folder,
                        x: e.clientX,
                        y: e.clientY,
                      });
                    }}
                    onDragOver={(e) => {
                      const types = e.dataTransfer.types;
                      if (types.includes("application/x-kanso-resume-id")) {
                        e.preventDefault();
                        e.dataTransfer.dropEffect = "move";
                        setResumeDropTargetFolderId(folder.id);
                        return;
                      }
                      if (types.includes("application/x-kanso-dossier-folder-id")) {
                        if (activeDragFolderIdRef.current === folder.id) return;
                        e.preventDefault();
                        e.dataTransfer.dropEffect = "move";
                        const rect = e.currentTarget.getBoundingClientRect();
                        const position: "before" | "after" =
                          e.clientX < rect.left + rect.width / 2
                            ? "before"
                            : "after";
                        setFolderDropTarget((prev) =>
                          prev?.folderId === folder.id &&
                          prev.position === position
                            ? prev
                            : { folderId: folder.id, position },
                        );
                      }
                    }}
                    onDragLeave={(e) => {
                      if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                        setResumeDropTargetFolderId((prev) =>
                          prev === folder.id ? null : prev,
                        );
                        setFolderDropTarget((prev) =>
                          prev?.folderId === folder.id ? null : prev,
                        );
                      }
                    }}
                    onDrop={(e) => {
                      const types = e.dataTransfer.types;
                      if (types.includes("application/x-kanso-resume-id")) {
                        const resumeId =
                          e.dataTransfer.getData("application/x-kanso-resume-id") ||
                          activeDragResumeIdRef.current;
                        clearAllDragStates();
                        if (!resumeId) return;
                        e.preventDefault();
                        onMoveResumeToFolder(resumeId, folder.id);
                        return;
                      }
                      if (types.includes("application/x-kanso-dossier-folder-id")) {
                        const draggedFolderId =
                          e.dataTransfer.getData(
                            "application/x-kanso-dossier-folder-id",
                          ) || activeDragFolderIdRef.current;
                        const rect = e.currentTarget.getBoundingClientRect();
                        const position: "before" | "after" =
                          e.clientX < rect.left + rect.width / 2
                            ? "before"
                            : "after";
                        clearAllDragStates();
                        if (!draggedFolderId || draggedFolderId === folder.id) {
                          return;
                        }
                        e.preventDefault();
                        onReorderFolders(draggedFolderId, folder.id, position);
                      }
                    }}
                    className={`group relative w-[228px] shrink-0 snap-start rounded-xl border p-3 flex flex-col justify-between gap-2.5 transition-colors cursor-grab active:cursor-grabbing select-none hover:border-[var(--border-strong)] hover:bg-[var(--bg-surface-subtle)] ${
                      isFolderDragged ? "opacity-45" : ""
                    } ${isDropHover ? "ring-2 ring-[var(--accent)]" : ""}`}
                    style={{
                      backgroundColor: isDropHover
                        ? "var(--accent-soft)"
                        : "var(--bg-surface)",
                      borderColor: isDropHover
                        ? "var(--accent)"
                        : "var(--border-subtle)",
                    }}
                  >
                    {isShelfReorderTarget && folderDropTarget && (
                      <span
                        aria-hidden="true"
                        className={`pointer-events-none absolute top-2 bottom-2 w-[3px] rounded-full bg-[var(--accent)] z-20 ${
                          folderDropTarget.position === "before"
                            ? "-left-1.5"
                            : "-right-1.5"
                        }`}
                      />
                    )}
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <DynamicIcon
                            name={folder.icon}
                            className="w-4 h-4 shrink-0"
                            style={{ color: "var(--accent)" }}
                          />
                          <span
                            className="text-[11px] truncate"
                            style={{ color: "var(--text-muted)" }}
                          >
                            Folder
                          </span>
                        </div>
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              const rect = e.currentTarget.getBoundingClientRect();
                              setFolderCardMenu({
                                folder,
                                x: rect.left,
                                y: rect.bottom + 4,
                              });
                            }}
                            aria-label="Folder options"
                            className="h-5 w-5 rounded flex items-center justify-center opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                            style={{ color: "var(--text-muted)" }}
                          >
                            <MoreHorizontal className="w-3.5 h-3.5" />
                          </button>
                          <ArrowUpRight
                            className="w-3.5 h-3.5 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity"
                            style={{ color: "var(--text-muted)" }}
                          />
                        </div>
                      </div>

                      <div
                        className="font-display text-[13.5px] font-semibold truncate leading-snug"
                        style={{ color: "var(--text-primary)" }}
                      >
                        {folder.name}
                      </div>
                    </div>

                    <div
                      className="pt-2 border-t flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums"
                      style={{
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-muted)",
                      }}
                    >
                      <span className="truncate">
                        {stats.count} {stats.count === 1 ? "resume" : "resumes"}
                      </span>
                      <span className="shrink-0">
                        {formatRelativeTimestamp(stats.latestIso)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )
        )}
      </section>
    );
  };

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
        <div className="flex-1 min-h-0 overflow-y-auto p-4 lg:p-6 space-y-6">
          {renderFoldersShelfOrBreadcrumb()}
          <div className="flex items-center justify-center py-10">
            <div
              className="max-w-sm w-full rounded-xl border border-dashed p-8 text-center space-y-3"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <div className="text-sm font-semibold">
                {scopedResumes.length === 0
                  ? activeFolder
                    ? `No resumes in "${activeFolder.name}"`
                    : "No resumes yet"
                  : "No resumes match your filters"}
              </div>
              <p className="text-xs leading-relaxed" style={{ color: "var(--text-muted)" }}>
                {scopedResumes.length === 0
                  ? activeFolder
                    ? "Create a new resume here or drag existing resumes onto this folder."
                    : "Create your first tailored resume and slot experience, projects, or skills directly from your Bio."
                  : "Try clearing the search query or changing the role/tag filter."}
              </p>
              {scopedResumes.length === 0 && (
                <button
                  type="button"
                  onClick={onCreateNew}
                  className="min-h-[38px] px-4 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  style={{ backgroundColor: "var(--accent)", color: "var(--accent-fg)" }}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{activeFolder ? "New Resume in Folder" : "Create First Resume"}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      ) : prefs.mode === "rows" ? (
        /* Stacked Card-Like Rows + Mini Side Preview */
        <div className="flex-1 min-h-0 flex overflow-hidden">
          <div className="flex-1 min-w-0 overflow-y-auto p-4 lg:p-6 space-y-5">
            {renderFoldersShelfOrBreadcrumb()}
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
                    const resFolder = res.folderId ? folderMap.get(res.folderId) : null;
                    const isDragging = draggingResumeId === res.id;

                    return (
                      <div
                        key={res.id}
                        draggable
                        onDragStart={(e) => {
                          e.dataTransfer.setData("application/x-kanso-resume-id", res.id);
                          e.dataTransfer.effectAllowed = "move";
                          activeDragResumeIdRef.current = res.id;
                          setDraggingResumeId(res.id);
                        }}
                        onDragEnd={clearAllDragStates}
                        onClick={() => setSelectedId(res.id)}
                        className={`rounded-xl border px-3.5 py-3 transition-colors cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                          isDragging ? "opacity-50" : ""
                        }`}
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
                            {resFolder && !activeFolder && (
                              <span
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-medium shrink-0"
                                style={{
                                  backgroundColor: "var(--bg-canvas)",
                                  borderColor: "var(--border-subtle)",
                                  color: "var(--text-secondary)",
                                }}
                              >
                                <DynamicIcon
                                  name={resFolder.icon}
                                  className="w-2.5 h-2.5"
                                  style={{ color: "var(--accent)" }}
                                />
                                <span className="truncate max-w-[90px]">{resFolder.name}</span>
                              </span>
                            )}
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

                          {folders.length > 0 && (
                            <div className="relative">
                              <button
                                type="button"
                                onClick={() =>
                                  setMoveMenuResumeId((cur) =>
                                    cur === res.id ? null : res.id,
                                  )
                                }
                                className="h-7 px-2 rounded-lg border text-xs font-medium inline-flex items-center gap-1 cursor-pointer hover:bg-[var(--bg-surface-hover)] transition-colors whitespace-nowrap shrink-0"
                                style={{
                                  backgroundColor: "var(--bg-canvas)",
                                  borderColor: "var(--border-subtle)",
                                  color: "var(--text-secondary)",
                                }}
                                title="Move to folder"
                              >
                                <FolderInput className="w-3 h-3" />
                                <span className="hidden lg:inline">Folder</span>
                              </button>
                              {moveMenuResumeId === res.id && (
                                <>
                                  <div
                                    className="fixed inset-0 z-30"
                                    onClick={() => setMoveMenuResumeId(null)}
                                  />
                                  <div
                                    className="absolute right-0 top-full mt-1 z-40 w-48 rounded-xl border p-1.5 shadow-xl space-y-0.5"
                                    style={{
                                      backgroundColor: "var(--bg-elevated)",
                                      borderColor: "var(--border-strong)",
                                    }}
                                  >
                                    <button
                                      type="button"
                                      onClick={() => {
                                        onMoveResumeToFolder(res.id, null);
                                        setMoveMenuResumeId(null);
                                      }}
                                      className="w-full text-left px-2 py-1.5 rounded-md text-xs flex items-center gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                                      style={{
                                        color: !res.folderId
                                          ? "var(--accent)"
                                          : "var(--text-secondary)",
                                        fontWeight: !res.folderId ? 600 : 400,
                                      }}
                                    >
                                      <X className="w-3 h-3" />
                                      <span>Unfiled (No Folder)</span>
                                    </button>
                                    {folders.map((f) => (
                                      <button
                                        key={f.id}
                                        type="button"
                                        onClick={() => {
                                          onMoveResumeToFolder(res.id, f.id);
                                          setMoveMenuResumeId(null);
                                        }}
                                        className="w-full text-left px-2 py-1.5 rounded-md text-xs flex items-center gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                                        style={{
                                          color:
                                            res.folderId === f.id
                                              ? "var(--accent)"
                                              : "var(--text-primary)",
                                          fontWeight:
                                            res.folderId === f.id ? 600 : 400,
                                        }}
                                      >
                                        <DynamicIcon
                                          name={f.icon}
                                          className="w-3.5 h-3.5 shrink-0"
                                          style={{ color: "var(--accent)" }}
                                        />
                                        <span className="truncate">{f.name}</span>
                                      </button>
                                    ))}
                                  </div>
                                </>
                              )}
                            </div>
                          )}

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
                  className="min-h-[30px] px-2.5 rounded-md text-xs font-semibold shrink-0 cursor-pointer whitespace-nowrap"
                  style={{ backgroundColor: "var(--accent)", color: "var(--accent-fg)" }}
                >
                  {variant === "v2" ? "Open Studio V2" : "Open Cockpit"}
                </button>
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto p-4 flex justify-center">
                <div
                  onClick={() => onOpenResume(selectedResume.id)}
                  className="cursor-pointer"
                  title={
                    variant === "v2"
                      ? "Click to open in Studio V2"
                      : "Click to open in cockpit"
                  }
                >
                  {variant === "v2" ? (
                    <V2PreviewThumbnail resume={selectedResume} scale={0.38} />
                  ) : (
                    <ResumePaperCanvas
                      resume={selectedResume}
                      currentPage={1}
                      fixedScale={0.38}
                      interactive={false}
                    />
                  )}
                </div>
              </div>
            </aside>
          )}
        </div>
      ) : (
        /* Book-like Gallery Grid */
        <div className="flex-1 min-h-0 overflow-y-auto p-4 lg:p-6 space-y-6">
          {renderFoldersShelfOrBreadcrumb()}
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
                  const resFolder = res.folderId ? folderMap.get(res.folderId) : null;
                  const isDragging = draggingResumeId === res.id;
                  return (
                    <div
                      key={res.id}
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData("application/x-kanso-resume-id", res.id);
                        e.dataTransfer.effectAllowed = "move";
                        activeDragResumeIdRef.current = res.id;
                        setDraggingResumeId(res.id);
                      }}
                      onDragEnd={clearAllDragStates}
                      className={`group rounded-xl border overflow-hidden flex flex-col transition-colors hover:border-[var(--border-strong)] ${
                        isDragging ? "opacity-50" : ""
                      }`}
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
                          {variant === "v2" ? (
                            <V2PreviewThumbnail resume={res} scale={0.26} />
                          ) : (
                            <ResumePaperCanvas
                              resume={res}
                              currentPage={1}
                              fixedScale={0.26}
                              interactive={false}
                            />
                          )}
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
                          {resFolder && !activeFolder && (
                            <div className="pt-0.5">
                              <span
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-medium"
                                style={{
                                  backgroundColor: "var(--bg-canvas)",
                                  borderColor: "var(--border-subtle)",
                                  color: "var(--text-secondary)",
                                }}
                              >
                                <DynamicIcon
                                  name={resFolder.icon}
                                  className="w-2.5 h-2.5"
                                  style={{ color: "var(--accent)" }}
                                />
                                <span className="truncate max-w-[110px]">{resFolder.name}</span>
                              </span>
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

                          <div className="inline-flex items-center gap-1 shrink-0 relative">
                            {folders.length > 0 && (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setMoveMenuResumeId((cur) =>
                                      cur === res.id ? null : res.id,
                                    )
                                  }
                                  className="p-1 rounded hover:opacity-80 cursor-pointer shrink-0"
                                  title="Move to folder"
                                  aria-label="Move to folder"
                                >
                                  <FolderInput className="w-3.5 h-3.5" />
                                </button>
                                {moveMenuResumeId === res.id && (
                                  <>
                                    <div
                                      className="fixed inset-0 z-30"
                                      onClick={() => setMoveMenuResumeId(null)}
                                    />
                                    <div
                                      className="absolute right-0 bottom-full mb-1 z-40 w-48 rounded-xl border p-1.5 shadow-xl space-y-0.5"
                                      style={{
                                        backgroundColor: "var(--bg-elevated)",
                                        borderColor: "var(--border-strong)",
                                      }}
                                    >
                                      <button
                                        type="button"
                                        onClick={() => {
                                          onMoveResumeToFolder(res.id, null);
                                          setMoveMenuResumeId(null);
                                        }}
                                        className="w-full text-left px-2 py-1.5 rounded-md text-xs flex items-center gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                                        style={{
                                          color: !res.folderId
                                            ? "var(--accent)"
                                            : "var(--text-secondary)",
                                          fontWeight: !res.folderId ? 600 : 400,
                                        }}
                                      >
                                        <X className="w-3 h-3" />
                                        <span>Unfiled (No Folder)</span>
                                      </button>
                                      {folders.map((f) => (
                                        <button
                                          key={f.id}
                                          type="button"
                                          onClick={() => {
                                            onMoveResumeToFolder(res.id, f.id);
                                            setMoveMenuResumeId(null);
                                          }}
                                          className="w-full text-left px-2 py-1.5 rounded-md text-xs flex items-center gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                                          style={{
                                            color:
                                              res.folderId === f.id
                                                ? "var(--accent)"
                                                : "var(--text-primary)",
                                            fontWeight:
                                              res.folderId === f.id ? 600 : 400,
                                          }}
                                        >
                                          <DynamicIcon
                                            name={f.icon}
                                            className="w-3.5 h-3.5 shrink-0"
                                            style={{ color: "var(--accent)" }}
                                          />
                                          <span className="truncate">{f.name}</span>
                                        </button>
                                      ))}
                                    </div>
                                  </>
                                )}
                              </>
                            )}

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
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Folder Create/Edit Modal (mimicking Notes View Notebook Modal) */}
      {folderModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div
            className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
            onClick={() => setFolderModal(null)}
          />
          <form
            onSubmit={handleSaveFolderModal}
            className="relative z-10 w-full max-w-md rounded-2xl border p-5 space-y-4"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-strong)",
              boxShadow: "var(--shadow-popover)",
            }}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-bold">
                {folderModal.mode === "create" ? "New Folder" : "Edit Folder"}
              </h3>
              <button
                type="button"
                onClick={() => setFolderModal(null)}
                className="h-7 w-7 flex items-center justify-center rounded-md cursor-pointer"
                style={{ color: "var(--text-muted)" }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1.5">
              <label
                className="text-xs font-medium"
                style={{ color: "var(--text-secondary)" }}
              >
                Folder Name
              </label>
              <input
                type="text"
                value={folderModal.name}
                onChange={(e) =>
                  setFolderModal({ ...folderModal, name: e.target.value })
                }
                placeholder="e.g. Frontend Roles, 2026 Applications, Startups..."
                autoFocus
                className="w-full h-9 px-3 rounded-lg border text-sm outline-none"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label
                  className="text-xs font-medium"
                  style={{ color: "var(--text-secondary)" }}
                >
                  Icon
                </label>
                <span
                  className="inline-flex items-center gap-1.5 text-[11px] font-mono"
                  style={{ color: "var(--text-muted)" }}
                >
                  <DynamicIcon
                    name={folderModal.icon}
                    className="w-3.5 h-3.5"
                    style={{ color: "var(--accent)" }}
                  />
                  <span>{folderModal.icon}</span>
                </span>
              </div>
              <IconPicker
                value={folderModal.icon}
                onChange={(key) =>
                  setFolderModal({ ...folderModal, icon: key })
                }
              />
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setFolderModal(null)}
                className="h-8 px-3 rounded-lg border text-xs font-medium cursor-pointer"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-secondary)",
                }}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!folderModal.name.trim()}
                className="h-8 px-3.5 rounded-lg text-xs font-semibold disabled:opacity-40 cursor-pointer"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-fg)",
                }}
              >
                {folderModal.mode === "create" ? "Create Folder" : "Save"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Folder Card Context / Action Menu */}
      {folderCardMenu && (
        <div
          ref={folderCardMenuRef}
          className="fixed z-50 w-44 rounded-xl border p-1.5 shadow-xl space-y-0.5"
          style={{
            left: `${Math.min(folderCardMenu.x, window.innerWidth - 190)}px`,
            top: `${Math.min(folderCardMenu.y, window.innerHeight - 150)}px`,
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-strong)",
          }}
        >
          <button
            type="button"
            onClick={() => {
              onSelectFolder(folderCardMenu.folder.id);
              setFolderCardMenu(null);
            }}
            className="w-full text-left px-2.5 py-1.5 rounded-md text-xs flex items-center gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
          >
            <Folder className="w-3.5 h-3.5" style={{ color: "var(--accent)" }} />
            <span>Open Folder</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setFolderModal({
                mode: "edit",
                folder: folderCardMenu.folder,
                name: folderCardMenu.folder.name,
                icon: folderCardMenu.folder.icon,
              });
              setFolderCardMenu(null);
            }}
            className="w-full text-left px-2.5 py-1.5 rounded-md text-xs flex items-center gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
          >
            <Edit3 className="w-3.5 h-3.5" />
            <span>Rename & Icon</span>
          </button>
          <button
            type="button"
            onClick={() => {
              const targetId = folderCardMenu.folder.id;
              setFolderCardMenu(null);
              onDeleteFolder(targetId);
            }}
            className="w-full text-left px-2.5 py-1.5 rounded-md text-xs flex items-center gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
            style={{ color: "var(--danger)" }}
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Delete Folder</span>
          </button>
        </div>
      )}
    </div>
  );
};
