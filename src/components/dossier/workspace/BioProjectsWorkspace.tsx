import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  Code2,
  ExternalLink,
  GripVertical,
  LayoutGrid,
  Link2,
  Plus,
  Search,
  Star,
  Trash2,
  X,
} from "lucide-react";
import type {
  BioProjectItem,
  DossierBio,
  DossierResume,
} from "../../../types/dossier";
import {
  dossierUid,
  parseTimelineDateScore,
  propagateBioItemToResumes,
} from "../../../lib/dossierUtils";
import {
  BioTwoPaneShell,
  BioUsagePill,
  DraftInput,
  DraftTextarea,
  FieldLabel,
  moveArrayItem,
  reorderById,
  useBioListDnd,
  type BioUsageEntry,
} from "./bioWorkspaceShared";

type ProjectSortMode = "manual" | "timeframe-desc" | "name-asc" | "updated-desc";

function getProjectTimeframeScore(timeframe: string): number {
  const raw = (timeframe || "").trim();
  if (!raw) return 0;
  let best = parseTimelineDateScore(raw);
  const parts = raw
    .split(/[-–—,/]|(?:\bto\b)/i)
    .map((part) => part.trim())
    .filter(Boolean);
  for (const part of parts) {
    const score = parseTimelineDateScore(part);
    if (score > best) best = score;
  }
  return best;
}

interface BioProjectsWorkspaceProps {
  bio: DossierBio;
  resumes: DossierResume[];
  usageIndex: Map<string, BioUsageEntry[]>;
  globalSearchQuery: string;
  pinnedOnly: boolean;
  jumpId?: string | null;
  jumpNonce?: number | null;
  onCommit: (nextBio: DossierBio, nextResumes?: DossierResume[]) => void;
  onOpenResume: (resumeId: string) => void;
  onToast: (text: string, tone?: "neutral" | "success" | "error") => void;
}

export const BioProjectsWorkspace = memo<BioProjectsWorkspaceProps>(
  ({
    bio,
    resumes,
    usageIndex,
    globalSearchQuery,
    pinnedOnly,
    jumpId,
    jumpNonce,
    onCommit,
    onOpenResume,
    onToast,
  }) => {
    const [selectedId, setSelectedId] = useState<string | null>(
      () => bio.projects[0]?.id ?? null,
    );
    const [sortMode, setSortMode] = useState<ProjectSortMode>("manual");
    const [localSearch, setLocalSearch] = useState("");
    const [mobileOpen, setMobileOpen] = useState(false);
    const [techDraft, setTechDraft] = useState("");
    const [focusBulletId, setFocusBulletId] = useState<string | null>(null);

    const bioRef = useRef(bio);
    bioRef.current = bio;
    const resumesRef = useRef(resumes);
    resumesRef.current = resumes;

    const query = (localSearch || globalSearchQuery).trim().toLowerCase();

    const visibleProjects = useMemo(() => {
      const filtered = bio.projects.filter((p) => {
        if (pinnedOnly && !p.pinned) return false;
        if (!query) return true;
        return (
          p.name.toLowerCase().includes(query) ||
          p.roleOrContext.toLowerCase().includes(query) ||
          p.summary.toLowerCase().includes(query) ||
          p.techStack.some((t) => t.toLowerCase().includes(query)) ||
          p.bullets.some((b) => b.text.toLowerCase().includes(query))
        );
      });
      if (sortMode === "manual") return filtered;
      const copy = [...filtered];
      if (sortMode === "name-asc") {
        copy.sort((a, b) => a.name.localeCompare(b.name));
      } else if (sortMode === "updated-desc") {
        copy.sort((a, b) => (b.updatedAt || "").localeCompare(a.updatedAt || ""));
      } else {
        copy.sort(
          (a, b) =>
            getProjectTimeframeScore(b.timeframe) -
            getProjectTimeframeScore(a.timeframe),
        );
      }
      return copy;
    }, [bio.projects, pinnedOnly, query, sortMode]);

    const lastJumpRef = useRef<number | null>(null);
    useEffect(() => {
      if (!jumpId || jumpNonce == null || lastJumpRef.current === jumpNonce) return;
      if (!bio.projects.some((p) => p.id === jumpId)) return;
      lastJumpRef.current = jumpNonce;
      setLocalSearch("");
      setSelectedId(jumpId);
    }, [jumpId, jumpNonce, bio.projects]);

    const selectedProject = useMemo(
      () =>
        selectedId
          ? bio.projects.find((p) => p.id === selectedId) ?? null
          : null,
      [bio.projects, selectedId],
    );

    const patchProject = useCallback(
      (projId: string, patch: Partial<BioProjectItem>) => {
        const curBio = bioRef.current;
        const nextBio: DossierBio = {
          ...curBio,
          projects: curBio.projects.map((p) =>
            p.id === projId
              ? { ...p, ...patch, updatedAt: new Date().toISOString() }
              : p,
          ),
        };
        onCommit(
          nextBio,
          propagateBioItemToResumes(nextBio, projId, resumesRef.current),
        );
      },
      [onCommit],
    );

    const handleCreate = useCallback(() => {
      const curBio = bioRef.current;
      const created: BioProjectItem = {
        id: dossierUid("prj"),
        name: "New Project",
        roleOrContext: "",
        timeframe: "",
        summary: "",
        links: [],
        techStack: [],
        bullets: [{ id: dossierUid("pb"), text: "" }],
        updatedAt: new Date().toISOString(),
      };
      onCommit({ ...curBio, projects: [created, ...curBio.projects] });
      setSelectedId(created.id);
      setMobileOpen(false);
      onToast("Added project", "success");
    }, [onCommit, onToast]);

    const handleDelete = useCallback(
      (projId: string) => {
        const curBio = bioRef.current;
        const remaining = curBio.projects.filter((p) => p.id !== projId);
        onCommit({ ...curBio, projects: remaining });
        setSelectedId((prev) =>
          prev === projId ? (remaining[0]?.id ?? null) : prev,
        );
        onToast("Project deleted", "neutral");
      },
      [onCommit, onToast],
    );

    const isManualSort = sortMode === "manual";
    const dnd = useBioListDnd({
      enabled: isManualSort,
      onReorderRow: (draggedId, targetId, pos) => {
        const curBio = bioRef.current;
        onCommit({
          ...curBio,
          projects: reorderById(curBio.projects, draggedId, targetId, pos),
        });
      },
    });

    const sidebar = (
      <div className="flex-1 min-h-0 flex flex-col">
        <div
          className="shrink-0 p-3 border-b space-y-2"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div className="flex items-center justify-between gap-2">
            <span
              className="text-[11px] font-semibold uppercase tracking-wider"
              style={{ color: "var(--text-muted)" }}
            >
              Projects ({visibleProjects.length})
            </span>
            <button
              type="button"
              onClick={handleCreate}
              className="h-7 px-2.5 rounded-lg text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-fg)",
              }}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New</span>
            </button>
          </div>

          <div
            className="h-8 px-2.5 rounded-lg border flex items-center gap-1.5"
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
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              placeholder="Filter projects or tech..."
              className="w-full bg-transparent text-xs focus:outline-none"
            />
            {localSearch && (
              <button
                type="button"
                onClick={() => setLocalSearch("")}
                className="cursor-pointer"
                style={{ color: "var(--text-muted)" }}
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          <select
            value={sortMode}
            onChange={(e) => setSortMode(e.target.value as ProjectSortMode)}
            className="w-full h-7 px-2 rounded-lg border text-[11px] bg-transparent focus:outline-none cursor-pointer"
            style={{
              borderColor: "var(--border-subtle)",
              backgroundColor: "var(--bg-surface)",
              color: "var(--text-secondary)",
            }}
          >
            <option value="manual">Sort: Manual order</option>
            <option value="timeframe-desc">Sort: Newest timeframe</option>
            <option value="name-asc">Sort: Name (A–Z)</option>
            <option value="updated-desc">Sort: Recently updated</option>
          </select>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-2 space-y-0.5">
          <button
            type="button"
            onClick={() => {
              setSelectedId(null);
              setMobileOpen(false);
            }}
            className="w-full px-2.5 py-2 rounded-lg flex items-center justify-between gap-2 text-xs font-medium cursor-pointer hover:bg-[var(--bg-surface-hover)]"
            style={{
              backgroundColor:
                selectedId === null ? "var(--accent-soft)" : "transparent",
              color:
                selectedId === null ? "var(--accent)" : "var(--text-secondary)",
            }}
          >
            <span className="inline-flex items-center gap-2">
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>All overview</span>
            </span>
            <span className="text-[11px] tabular-nums opacity-75">
              {visibleProjects.length}
            </span>
          </button>

          <div
            className="my-1.5 border-t"
            style={{ borderColor: "var(--border-subtle)" }}
          />

          {visibleProjects.map((proj) => {
            const active = selectedId === proj.id;
            const usage = usageIndex.get(proj.id);
            const insertPos =
              isManualSort &&
              dnd.dropTarget?.kind === "row" &&
              dnd.dropTarget.targetId === proj.id
                ? dnd.dropTarget.position
                : null;
            const isDragging = dnd.activeDrag?.item.id === proj.id;

            return (
              <div
                key={proj.id}
                ref={(el) => dnd.registerRowRef(proj.id, el)}
                onClick={() => {
                  setSelectedId(proj.id);
                  setMobileOpen(false);
                }}
                className="group relative flex items-center gap-1.5 px-1.5 py-2 rounded-lg cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
                style={{
                  backgroundColor: active ? "var(--accent-soft)" : "transparent",
                  opacity: isDragging ? 0.35 : 1,
                }}
              >
                {insertPos && (
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none absolute left-1.5 right-1.5 h-[2px] rounded-full ${
                      insertPos === "before" ? "-top-px" : "-bottom-px"
                    }`}
                    style={{ backgroundColor: "var(--accent)" }}
                  />
                )}
                <span
                  onPointerDown={(e) =>
                    isManualSort
                      ? dnd.startDrag(
                          { id: proj.id, label: proj.name || "Project" },
                          e,
                        )
                      : undefined
                  }
                  onClick={(e) => e.stopPropagation()}
                  className={`p-0.5 rounded shrink-0 touch-none ${
                    isManualSort
                      ? "opacity-30 group-hover:opacity-80 cursor-grab active:cursor-grabbing"
                      : "opacity-15 cursor-default"
                  }`}
                  style={{ color: "var(--text-muted)" }}
                  title={
                    isManualSort
                      ? "Drag to reorder"
                      : "Switch to Manual order to drag"
                  }
                >
                  <GripVertical className="w-3.5 h-3.5" />
                </span>

                <div className="min-w-0 flex-1">
                  <div
                    className="text-xs font-medium truncate flex items-center gap-1"
                    style={{
                      color: active ? "var(--accent)" : "var(--text-primary)",
                    }}
                  >
                    <span className="truncate">
                      {proj.name || "Untitled Project"}
                    </span>
                    {proj.pinned && (
                      <Star
                        className="w-2.5 h-2.5 fill-current shrink-0"
                        style={{ color: "var(--accent)" }}
                      />
                    )}
                  </div>
                  <div
                    className="text-[11px] truncate"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {[proj.roleOrContext, proj.timeframe]
                      .filter(Boolean)
                      .join(" · ") || "No metadata yet"}
                  </div>
                </div>

                <BioUsagePill
                  entries={usage}
                  onOpenResume={onOpenResume}
                  compact
                />
              </div>
            );
          })}

          {visibleProjects.length === 0 && (
            <div
              className="px-3 py-6 text-center text-xs"
              style={{ color: "var(--text-muted)" }}
            >
              No matching projects.
            </div>
          )}
        </div>
      </div>
    );

    const addTechChip = (proj: BioProjectItem) => {
      const clean = techDraft.trim().replace(/,$/, "");
      if (!clean) return;
      if (!proj.techStack.includes(clean)) {
        patchProject(proj.id, { techStack: [...proj.techStack, clean] });
      }
      setTechDraft("");
    };

    return (
      <>
        <BioTwoPaneShell
          mobileLabel="Projects"
          mobileOpen={mobileOpen}
          onSetMobileOpen={setMobileOpen}
          sidebar={sidebar}
        >
          {selectedProject ? (
            <div
              key={selectedProject.id}
              data-search-target-id={selectedProject.id}
              className="w-full space-y-5 pb-12"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div
                    className="text-[11px] font-medium uppercase tracking-wider"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Project
                  </div>
                  <h2 className="text-lg font-semibold tracking-tight truncate">
                    {selectedProject.name || "Untitled Project"}
                  </h2>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <BioUsagePill
                    entries={usageIndex.get(selectedProject.id)}
                    onOpenResume={onOpenResume}
                  />
                  <button
                    type="button"
                    onClick={() =>
                      patchProject(selectedProject.id, {
                        pinned: !selectedProject.pinned,
                      })
                    }
                    className="h-8 w-8 rounded-lg border flex items-center justify-center cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                    style={{
                      borderColor: "var(--border-subtle)",
                      color: selectedProject.pinned
                        ? "var(--accent)"
                        : "var(--text-muted)",
                    }}
                    title={selectedProject.pinned ? "Unstar" : "Star"}
                  >
                    <Star
                      className={`w-3.5 h-3.5 ${selectedProject.pinned ? "fill-current" : ""}`}
                    />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(selectedProject.id)}
                    className="h-8 w-8 rounded-lg border flex items-center justify-center cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                    style={{
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-muted)",
                    }}
                    title="Delete project"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Main Project Form */}
              <div
                className="rounded-xl border p-5 space-y-5"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="md:col-span-2">
                    <FieldLabel>Project Name</FieldLabel>
                    <DraftInput
                      value={selectedProject.name}
                      onCommit={(name) =>
                        patchProject(selectedProject.id, { name })
                      }
                      placeholder="e.g. Kanso Personal Manager"
                      className="font-medium"
                    />
                  </div>
                  <div>
                    <FieldLabel>Role / Context</FieldLabel>
                    <DraftInput
                      value={selectedProject.roleOrContext}
                      onCommit={(roleOrContext) =>
                        patchProject(selectedProject.id, { roleOrContext })
                      }
                      placeholder="Creator · Open Source"
                    />
                  </div>
                  <div>
                    <FieldLabel>Timeframe</FieldLabel>
                    <DraftInput
                      value={selectedProject.timeframe}
                      onCommit={(timeframe) =>
                        patchProject(selectedProject.id, { timeframe })
                      }
                      placeholder="2024 – Present"
                      className="tabular-nums"
                    />
                  </div>
                </div>

                <div>
                  <FieldLabel>Summary</FieldLabel>
                  <DraftTextarea
                    minRows={3}
                    value={selectedProject.summary}
                    onCommit={(summary) =>
                      patchProject(selectedProject.id, { summary })
                    }
                    placeholder="Concise overview of what you built, why it mattered, and scale/outcome..."
                  />
                </div>

                {/* Tech Stack */}
                <div className="space-y-2">
                  <FieldLabel>
                    <span className="inline-flex items-center gap-1">
                      <Code2 className="w-3 h-3" /> Tech Stack
                    </span>
                  </FieldLabel>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {selectedProject.techStack.map((tag, tIdx) => (
                      <button
                        key={`${tag}-${tIdx}`}
                        type="button"
                        onClick={() =>
                          patchProject(selectedProject.id, {
                            techStack: selectedProject.techStack.filter(
                              (_, i) => i !== tIdx,
                            ),
                          })
                        }
                        className="px-2.5 py-1 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer hover:opacity-75"
                        style={{
                          backgroundColor: "var(--bg-canvas)",
                          borderColor: "var(--border-subtle)",
                        }}
                        title="Remove tag"
                      >
                        <span>{tag}</span>
                        <X className="w-3 h-3 opacity-60" />
                      </button>
                    ))}
                    <input
                      type="text"
                      value={techDraft}
                      onChange={(e) => setTechDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === ",") {
                          e.preventDefault();
                          addTechChip(selectedProject);
                        }
                      }}
                      onBlur={() => addTechChip(selectedProject)}
                      placeholder="+ Add tech (Enter)"
                      className="h-8 px-2.5 rounded-lg border text-xs bg-transparent focus:outline-none focus:border-[var(--accent)] w-40"
                      style={{ borderColor: "var(--border-subtle)" }}
                    />
                  </div>
                </div>

                {/* Links */}
                <div
                  className="pt-4 border-t space-y-2.5"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className="text-[11px] font-semibold uppercase tracking-wider inline-flex items-center gap-1"
                      style={{ color: "var(--text-muted)" }}
                    >
                      <Link2 className="w-3 h-3" /> Links ({selectedProject.links.length})
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        patchProject(selectedProject.id, {
                          links: [
                            ...selectedProject.links,
                            { id: dossierUid("pl"), label: "Repo", url: "" },
                          ],
                        })
                      }
                      className="text-xs font-medium inline-flex items-center gap-1 cursor-pointer hover:opacity-80"
                      style={{ color: "var(--accent)" }}
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add link</span>
                    </button>
                  </div>

                  {selectedProject.links.map((lnk) => (
                    <div
                      key={lnk.id}
                      className="grid grid-cols-[130px_1fr_auto_auto] gap-2 items-center"
                    >
                      <DraftInput
                        value={lnk.label}
                        onCommit={(label) =>
                          patchProject(selectedProject.id, {
                            links: selectedProject.links.map((l) =>
                              l.id === lnk.id ? { ...l, label } : l,
                            ),
                          })
                        }
                        placeholder="Label"
                      />
                      <DraftInput
                        value={lnk.url}
                        onCommit={(url) =>
                          patchProject(selectedProject.id, {
                            links: selectedProject.links.map((l) =>
                              l.id === lnk.id ? { ...l, url } : l,
                            ),
                          })
                        }
                        placeholder="https://..."
                      />
                      {lnk.url ? (
                        <a
                          href={lnk.url}
                          target="_blank"
                          rel="noreferrer"
                          className="h-9 w-9 rounded-lg border flex items-center justify-center hover:bg-[var(--bg-surface-hover)]"
                          style={{
                            borderColor: "var(--border-subtle)",
                            color: "var(--accent)",
                          }}
                          title="Open link"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      ) : (
                        <span className="w-9" />
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          patchProject(selectedProject.id, {
                            links: selectedProject.links.filter(
                              (l) => l.id !== lnk.id,
                            ),
                          })
                        }
                        className="h-9 w-9 rounded-lg border flex items-center justify-center cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                        style={{
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-muted)",
                        }}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Impact Bullets */}
              <div
                className="rounded-xl border p-5 space-y-3"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider">
                    Impact Bullets
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      const newId = dossierUid("pb");
                      patchProject(selectedProject.id, {
                        bullets: [
                          ...selectedProject.bullets,
                          { id: newId, text: "" },
                        ],
                      });
                      setFocusBulletId(newId);
                    }}
                    className="h-7 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1 cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                    style={{
                      borderColor: "var(--border-subtle)",
                      color: "var(--accent)",
                    }}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add bullet</span>
                  </button>
                </div>

                {selectedProject.bullets.length === 0 ? (
                  <div
                    className="py-5 text-center text-xs rounded-lg border border-dashed"
                    style={{
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-muted)",
                    }}
                  >
                    No bullets yet.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {selectedProject.bullets.map((bul, bIdx) => (
                      <div key={bul.id} className="flex items-start gap-2">
                        <span
                          className="mt-2.5 text-sm leading-none select-none shrink-0"
                          style={{ color: "var(--text-muted)" }}
                        >
                          •
                        </span>
                        <div className="flex-1 min-w-0">
                          <DraftTextarea
                            minRows={1}
                            autoFocus={focusBulletId === bul.id}
                            value={bul.text}
                            onCommit={(text) =>
                              patchProject(selectedProject.id, {
                                bullets: selectedProject.bullets.map((b) =>
                                  b.id === bul.id ? { ...b, text } : b,
                                ),
                              })
                            }
                            onKeyDown={(e, flush) => {
                              if (e.key === "Enter" && !e.shiftKey) {
                                e.preventDefault();
                                flush();
                                const newId = dossierUid("pb");
                                const nextBullets = [...selectedProject.bullets];
                                nextBullets.splice(bIdx + 1, 0, {
                                  id: newId,
                                  text: "",
                                });
                                patchProject(selectedProject.id, {
                                  bullets: nextBullets,
                                });
                                setFocusBulletId(newId);
                              }
                            }}
                            placeholder="Key technical challenge, architecture decision, or outcome..."
                          />
                        </div>
                        <div className="flex flex-col shrink-0 mt-0.5">
                          <button
                            type="button"
                            onClick={() =>
                              patchProject(selectedProject.id, {
                                bullets: moveArrayItem(
                                  selectedProject.bullets,
                                  bIdx,
                                  bIdx - 1,
                                ),
                              })
                            }
                            disabled={bIdx === 0}
                            className="p-0.5 rounded disabled:opacity-25 cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                            style={{ color: "var(--text-muted)" }}
                          >
                            <ChevronUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              patchProject(selectedProject.id, {
                                bullets: moveArrayItem(
                                  selectedProject.bullets,
                                  bIdx,
                                  bIdx + 1,
                                ),
                              })
                            }
                            disabled={bIdx === selectedProject.bullets.length - 1}
                            className="p-0.5 rounded disabled:opacity-25 cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                            style={{ color: "var(--text-muted)" }}
                          >
                            <ChevronDown className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            patchProject(selectedProject.id, {
                              bullets: selectedProject.bullets.filter(
                                (b) => b.id !== bul.id,
                              ),
                            })
                          }
                          className="mt-1.5 p-1 rounded cursor-pointer hover:bg-[var(--bg-surface-hover)] shrink-0"
                          style={{ color: "var(--text-muted)" }}
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-4 pb-12">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold tracking-tight">
                    Projects
                  </h2>
                  <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                    Click any project card to edit full details, links, and bullets.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleCreate}
                  className="h-8 px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                  style={{
                    backgroundColor: "var(--accent)",
                    color: "var(--accent-fg)",
                  }}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Project</span>
                </button>
              </div>

              {visibleProjects.length === 0 ? (
                <div
                  className="rounded-xl border border-dashed py-14 text-center text-xs"
                  style={{
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-muted)",
                  }}
                >
                  No projects yet. Click Add Project to start.
                </div>
              ) : (
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
                  {visibleProjects.map((proj) => (
                    <div
                      key={proj.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => setSelectedId(proj.id)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setSelectedId(proj.id);
                        }
                      }}
                      className="rounded-xl border p-4 text-left space-y-2 cursor-pointer transition-colors hover:border-[var(--accent)]"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                      }}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-sm font-semibold truncate">
                            {proj.name || "Untitled Project"}
                          </div>
                          <div
                            className="text-[11px] truncate"
                            style={{ color: "var(--text-muted)" }}
                          >
                            {[proj.roleOrContext, proj.timeframe]
                              .filter(Boolean)
                              .join(" · ")}
                          </div>
                        </div>
                        <BioUsagePill
                          entries={usageIndex.get(proj.id)}
                          onOpenResume={onOpenResume}
                          compact
                        />
                      </div>
                      {proj.summary && (
                        <p
                          className="text-xs line-clamp-2"
                          style={{ color: "var(--text-secondary)" }}
                        >
                          {proj.summary}
                        </p>
                      )}
                      {proj.techStack.length > 0 && (
                        <div
                          className="text-[11px] truncate"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {proj.techStack.slice(0, 6).join(" · ")}
                          {proj.techStack.length > 6
                            ? ` +${proj.techStack.length - 6}`
                            : ""}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </BioTwoPaneShell>
        {dnd.dragGhost}
      </>
    );
  },
);
BioProjectsWorkspace.displayName = "BioProjectsWorkspace";
