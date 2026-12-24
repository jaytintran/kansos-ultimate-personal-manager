import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  GripVertical,
  LayoutGrid,
  Plus,
  Search,
  Star,
  Trash2,
  X,
} from "lucide-react";
import type {
  BioSummaryItem,
  DossierBio,
  DossierResume,
} from "../../../types/dossier";
import { dossierUid, propagateBioItemToResumes } from "../../../lib/dossierUtils";
import {
  BioTwoPaneShell,
  BioUsagePill,
  DraftInput,
  DraftTextarea,
  FieldLabel,
  reorderById,
  useBioListDnd,
  type BioUsageEntry,
} from "./bioWorkspaceShared";

interface BioSummariesWorkspaceProps {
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

function countWords(text: string): number {
  const trimmed = (text || "").trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

export const BioSummariesWorkspace = memo<BioSummariesWorkspaceProps>(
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
      () => bio.summaries[0]?.id ?? null,
    );
    const [localSearch, setLocalSearch] = useState("");
    const [mobileOpen, setMobileOpen] = useState(false);

    const bioRef = useRef(bio);
    bioRef.current = bio;
    const resumesRef = useRef(resumes);
    resumesRef.current = resumes;

    const query = (localSearch || globalSearchQuery).trim().toLowerCase();
    const visibleSummaries = useMemo(() => {
      return bio.summaries.filter((s) => {
        if (pinnedOnly && !s.pinned) return false;
        if (!query) return true;
        return (
          s.titleTag.toLowerCase().includes(query) ||
          s.targetRole.toLowerCase().includes(query) ||
          s.text.toLowerCase().includes(query)
        );
      });
    }, [bio.summaries, pinnedOnly, query]);

    const lastJumpRef = useRef<number | null>(null);
    useEffect(() => {
      if (!jumpId || jumpNonce == null || lastJumpRef.current === jumpNonce) return;
      if (!bio.summaries.some((s) => s.id === jumpId)) return;
      lastJumpRef.current = jumpNonce;
      setLocalSearch("");
      setSelectedId(jumpId);
    }, [jumpId, jumpNonce, bio.summaries]);

    const selectedSummary = useMemo(
      () =>
        selectedId
          ? bio.summaries.find((s) => s.id === selectedId) ?? null
          : null,
      [bio.summaries, selectedId],
    );

    const patchSummary = useCallback(
      (sumId: string, patch: Partial<BioSummaryItem>) => {
        const curBio = bioRef.current;
        const nextBio: DossierBio = {
          ...curBio,
          summaries: curBio.summaries.map((s) =>
            s.id === sumId
              ? { ...s, ...patch, updatedAt: new Date().toISOString() }
              : s,
          ),
        };
        onCommit(
          nextBio,
          propagateBioItemToResumes(nextBio, sumId, resumesRef.current),
        );
      },
      [onCommit],
    );

    const handleCreate = useCallback(() => {
      const curBio = bioRef.current;
      const created: BioSummaryItem = {
        id: dossierUid("sum"),
        titleTag: "New Pitch",
        targetRole: "",
        text: "",
        updatedAt: new Date().toISOString(),
      };
      onCommit({ ...curBio, summaries: [created, ...curBio.summaries] });
      setSelectedId(created.id);
      setMobileOpen(false);
      onToast("Added summary pitch", "success");
    }, [onCommit, onToast]);

    const handleDelete = useCallback(
      (sumId: string) => {
        const curBio = bioRef.current;
        const remaining = curBio.summaries.filter((s) => s.id !== sumId);
        onCommit({ ...curBio, summaries: remaining });
        setSelectedId((prev) =>
          prev === sumId ? (remaining[0]?.id ?? null) : prev,
        );
        onToast("Deleted summary", "neutral");
      },
      [onCommit, onToast],
    );

    const dnd = useBioListDnd({
      onReorderRow: (draggedId, targetId, pos) => {
        const curBio = bioRef.current;
        onCommit({
          ...curBio,
          summaries: reorderById(curBio.summaries, draggedId, targetId, pos),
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
              Summaries ({visibleSummaries.length})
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
              placeholder="Filter summaries..."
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
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-2 space-y-0.5">
          <button
            type="button"
            onClick={() => {
              setSelectedId(null);
              setMobileOpen(false);
            }}
            className="w-full px-2.5 py-2 rounded-lg flex items-center justify-between gap-2 text-xs font-medium cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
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
              {visibleSummaries.length}
            </span>
          </button>

          <div
            className="my-1.5 border-t"
            style={{ borderColor: "var(--border-subtle)" }}
          />

          {visibleSummaries.map((sum) => {
            const active = selectedId === sum.id;
            const usage = usageIndex.get(sum.id);
            const insertPos =
              dnd.dropTarget?.kind === "row" &&
              dnd.dropTarget.targetId === sum.id
                ? dnd.dropTarget.position
                : null;
            const isDragging = dnd.activeDrag?.item.id === sum.id;

            return (
              <div
                key={sum.id}
                ref={(el) => dnd.registerRowRef(sum.id, el)}
                onClick={() => {
                  setSelectedId(sum.id);
                  setMobileOpen(false);
                }}
                className="group relative flex items-center gap-2 px-1.5 py-2 rounded-lg cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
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
                    dnd.startDrag(
                      {
                        id: sum.id,
                        label: sum.titleTag || sum.targetRole || "Summary",
                      },
                      e,
                    )
                  }
                  onClick={(e) => e.stopPropagation()}
                  className="p-0.5 rounded opacity-30 group-hover:opacity-80 cursor-grab active:cursor-grabbing shrink-0 touch-none"
                  style={{ color: "var(--text-muted)" }}
                  title="Drag to reorder"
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
                      {sum.titleTag || "Untitled Pitch"}
                    </span>
                    {sum.pinned && (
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
                    {sum.targetRole || sum.text.slice(0, 60) || "Empty pitch"}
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

          {visibleSummaries.length === 0 && (
            <div
              className="px-3 py-6 text-center text-xs"
              style={{ color: "var(--text-muted)" }}
            >
              No matching summaries.
            </div>
          )}
        </div>
      </div>
    );

    return (
      <>
        <BioTwoPaneShell
          mobileLabel="Summaries"
          mobileOpen={mobileOpen}
          onSetMobileOpen={setMobileOpen}
          sidebar={sidebar}
        >
          {selectedSummary ? (
            <div
              key={selectedSummary.id}
              data-search-target-id={selectedSummary.id}
              className="w-full space-y-5 pb-12"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <div
                    className="text-[11px] font-medium uppercase tracking-wider"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Career Summary
                  </div>
                  <h2 className="text-lg font-semibold tracking-tight truncate">
                    {selectedSummary.titleTag || "Untitled Pitch"}
                  </h2>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <BioUsagePill
                    entries={usageIndex.get(selectedSummary.id)}
                    onOpenResume={onOpenResume}
                  />
                  <button
                    type="button"
                    onClick={() =>
                      patchSummary(selectedSummary.id, {
                        pinned: !selectedSummary.pinned,
                      })
                    }
                    className="h-8 w-8 rounded-lg border flex items-center justify-center cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                    style={{
                      borderColor: "var(--border-subtle)",
                      color: selectedSummary.pinned
                        ? "var(--accent)"
                        : "var(--text-muted)",
                    }}
                    title={selectedSummary.pinned ? "Unstar" : "Star"}
                  >
                    <Star
                      className={`w-3.5 h-3.5 ${selectedSummary.pinned ? "fill-current" : ""}`}
                    />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(selectedSummary.id)}
                    className="h-8 w-8 rounded-lg border flex items-center justify-center cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                    style={{
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-muted)",
                    }}
                    title="Delete summary"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Compact Live Resume Preview Strip */}
              <div
                className="rounded-xl border px-5 py-4 space-y-1.5"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="text-[10px] font-semibold uppercase tracking-widest"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Resume Preview · Summary
                  </span>
                  <span
                    className="text-[11px] tabular-nums"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {countWords(selectedSummary.text)} words
                  </span>
                </div>
                <p
                  className="text-xs leading-relaxed whitespace-pre-wrap"
                  style={{
                    color: selectedSummary.text
                      ? "var(--text-primary)"
                      : "var(--text-muted)",
                  }}
                >
                  {selectedSummary.text ||
                    "Your tailored career summary will preview here as it reads on a resume."}
                </p>
              </div>

              {/* Spacious Labeled Editor */}
              <div
                className="rounded-xl border p-5 space-y-4"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <FieldLabel hint="Internal label">Title Tag</FieldLabel>
                    <DraftInput
                      value={selectedSummary.titleTag}
                      onCommit={(titleTag) =>
                        patchSummary(selectedSummary.id, { titleTag })
                      }
                      placeholder="e.g. Systems Focus"
                      className="font-medium"
                    />
                  </div>
                  <div>
                    <FieldLabel>Target Role</FieldLabel>
                    <DraftInput
                      value={selectedSummary.targetRole}
                      onCommit={(targetRole) =>
                        patchSummary(selectedSummary.id, { targetRole })
                      }
                      placeholder="e.g. Staff Frontend Engineer"
                    />
                  </div>
                </div>

                <div>
                  <FieldLabel hint="Commits on blur or pause">
                    Summary Copy
                  </FieldLabel>
                  <DraftTextarea
                    minRows={5}
                    value={selectedSummary.text}
                    onCommit={(text) =>
                      patchSummary(selectedSummary.id, { text })
                    }
                    placeholder="Write a crisp, high-signal 2–4 sentence career pitch..."
                    className="text-sm leading-relaxed"
                  />
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-4 pb-12">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold tracking-tight">
                    Summaries
                  </h2>
                  <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                    Role-tailored career pitches ready to slot into any resume.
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
                  <span>Add Pitch</span>
                </button>
              </div>

              {visibleSummaries.length === 0 ? (
                <div
                  className="rounded-xl border border-dashed py-14 text-center text-xs"
                  style={{
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-muted)",
                  }}
                >
                  No summaries yet. Click Add Pitch to create one.
                </div>
              ) : (
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
                  {visibleSummaries.map((sum) => (
                    <div
                      key={sum.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => setSelectedId(sum.id)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setSelectedId(sum.id);
                        }
                      }}
                      className="rounded-xl border p-4 text-left space-y-2 cursor-pointer transition-colors hover:border-[var(--accent)]"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-semibold truncate">
                            {sum.titleTag || "Untitled Pitch"}
                          </div>
                          {sum.targetRole && (
                            <div
                              className="text-[11px] truncate"
                              style={{ color: "var(--text-muted)" }}
                            >
                              {sum.targetRole}
                            </div>
                          )}
                        </div>
                        <BioUsagePill
                          entries={usageIndex.get(sum.id)}
                          onOpenResume={onOpenResume}
                          compact
                        />
                      </div>
                      <p
                        className="text-xs leading-relaxed line-clamp-3"
                        style={{ color: "var(--text-secondary)" }}
                      >
                        {sum.text || "No text written yet."}
                      </p>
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
BioSummariesWorkspace.displayName = "BioSummariesWorkspace";
