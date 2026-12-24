import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUpDown,
  Check,
  ChevronDown,
  ChevronUp,
  GripVertical,
  LayoutGrid,
  Pencil,
  Plus,
  Search,
  Star,
  Trash2,
  X,
} from "lucide-react";
import type {
  BioTimelineEntry,
  BioTimelineEntryKind,
  BioTimelineTrack,
  DossierBio,
  DossierResume,
} from "../../../types/dossier";
import {
  dossierUid,
  getTracksForTimelineKind,
  propagateBioItemToResumes,
  sortTimelineEntriesChronologically,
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

interface BioTimelineWorkspaceProps {
  kind: BioTimelineEntryKind;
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

function formatRange(entry: BioTimelineEntry): string {
  const start = entry.startDate?.trim();
  const end = entry.current ? "Present" : entry.endDate?.trim();
  if (start && end) return `${start} – ${end}`;
  return start || end || "Dates unset";
}

export const BioTimelineWorkspace = memo<BioTimelineWorkspaceProps>(
  ({
    kind,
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
    const isEducation = kind === "education";
    const tracks = useMemo(
      () => getTracksForTimelineKind(bio.timelineTracks, kind),
      [bio.timelineTracks, kind],
    );
    const [activeTrackId, setActiveTrackId] = useState<string>("all");
    const [selectedId, setSelectedId] = useState<string | null>(() => {
      const first = bio.timelineEntries.find((e) => e.kind === kind);
      return first?.id ?? null;
    });
    const [localSearch, setLocalSearch] = useState("");
    const [mobileOpen, setMobileOpen] = useState(false);
    const [addingTrack, setAddingTrack] = useState(false);
    const [newTrackDraft, setNewTrackDraft] = useState("");
    const [editingTrackId, setEditingTrackId] = useState<string | null>(null);
    const [editingTrackDraft, setEditingTrackDraft] = useState("");
    const [focusBulletId, setFocusBulletId] = useState<string | null>(null);

    const bioRef = useRef(bio);
    bioRef.current = bio;
    const resumesRef = useRef(resumes);
    resumesRef.current = resumes;

    const query = (localSearch || globalSearchQuery).trim().toLowerCase();

    const kindEntries = useMemo(
      () => bio.timelineEntries.filter((e) => e.kind === kind),
      [bio.timelineEntries, kind],
    );

    const trackCounts = useMemo(() => {
      const map = new Map<string, number>();
      for (const e of kindEntries) {
        if (pinnedOnly && !e.pinned) continue;
        map.set(e.trackId, (map.get(e.trackId) ?? 0) + 1);
      }
      return map;
    }, [kindEntries, pinnedOnly]);

    const visibleEntries = useMemo(() => {
      const filtered = kindEntries.filter((e) => {
        if (pinnedOnly && !e.pinned) return false;
        if (activeTrackId !== "all" && e.trackId !== activeTrackId) return false;
        if (!query) return true;
        return (
          e.title.toLowerCase().includes(query) ||
          e.organization.toLowerCase().includes(query) ||
          e.location.toLowerCase().includes(query) ||
          (e.summary ?? "").toLowerCase().includes(query) ||
          e.bullets.some((b) => b.text.toLowerCase().includes(query))
        );
      });
      return activeTrackId === "all"
        ? sortTimelineEntriesChronologically(filtered)
        : filtered;
    }, [kindEntries, pinnedOnly, activeTrackId, query]);

    const lastJumpRef = useRef<number | null>(null);
    useEffect(() => {
      if (!jumpId || jumpNonce == null || lastJumpRef.current === jumpNonce) return;
      const match = bio.timelineEntries.find(
        (e) => e.id === jumpId && e.kind === kind,
      );
      if (!match) return;
      lastJumpRef.current = jumpNonce;
      setLocalSearch("");
      setActiveTrackId("all");
      setSelectedId(match.id);
    }, [jumpId, jumpNonce, bio.timelineEntries, kind]);

    const selectedEntry = useMemo(
      () =>
        selectedId
          ? bio.timelineEntries.find((e) => e.id === selectedId && e.kind === kind) ??
            null
          : null,
      [bio.timelineEntries, selectedId, kind],
    );

    const patchEntry = useCallback(
      (entryId: string, patch: Partial<BioTimelineEntry>) => {
        const curBio = bioRef.current;
        const nextBio: DossierBio = {
          ...curBio,
          timelineEntries: curBio.timelineEntries.map((x) =>
            x.id === entryId
              ? { ...x, ...patch, updatedAt: new Date().toISOString() }
              : x,
          ),
        };
        onCommit(
          nextBio,
          propagateBioItemToResumes(nextBio, entryId, resumesRef.current),
        );
      },
      [onCommit],
    );

    const handleCreateEntry = useCallback(() => {
      const curBio = bioRef.current;
      const curTracks = getTracksForTimelineKind(curBio.timelineTracks, kind);
      const trackId =
        activeTrackId !== "all"
          ? activeTrackId
          : (curTracks[0]?.id ?? dossierUid("trk"));
      const created: BioTimelineEntry = {
        id: dossierUid("tl"),
        kind,
        trackId,
        title: isEducation ? "New Degree / Program" : "New Role",
        organization: "",
        location: "",
        startDate: "",
        endDate: "",
        current: !isEducation,
        summary: "",
        bullets: [{ id: dossierUid("bl"), text: "" }],
        tags: [],
        updatedAt: new Date().toISOString(),
      };
      onCommit({
        ...curBio,
        timelineEntries: [created, ...curBio.timelineEntries],
      });
      setSelectedId(created.id);
      setMobileOpen(false);
      onToast(
        isEducation ? "Added education entry" : "Added experience entry",
        "success",
      );
    }, [kind, isEducation, activeTrackId, onCommit, onToast]);

    const handleDeleteEntry = useCallback(
      (entryId: string) => {
        const curBio = bioRef.current;
        const remaining = curBio.timelineEntries.filter((e) => e.id !== entryId);
        onCommit({ ...curBio, timelineEntries: remaining });
        const nextSameKind = remaining.find((e) => e.kind === kind);
        setSelectedId((prev) =>
          prev === entryId ? (nextSameKind?.id ?? null) : prev,
        );
        onToast("Entry deleted", "neutral");
      },
      [kind, onCommit, onToast],
    );

    const handleCreateTrack = () => {
      const label = newTrackDraft.trim();
      setAddingTrack(false);
      setNewTrackDraft("");
      if (!label) return;
      const curBio = bioRef.current;
      const newTrack: BioTimelineTrack = {
        id: dossierUid("trk"),
        label,
        kind,
      };
      onCommit({
        ...curBio,
        timelineTracks: [...curBio.timelineTracks, newTrack],
      });
      setActiveTrackId(newTrack.id);
      onToast(`Created track "${label}"`, "success");
    };

    const handleRenameTrack = (trackId: string) => {
      const label = editingTrackDraft.trim();
      setEditingTrackId(null);
      setEditingTrackDraft("");
      if (!label) return;
      const curBio = bioRef.current;
      onCommit({
        ...curBio,
        timelineTracks: curBio.timelineTracks.map((t) =>
          t.id === trackId ? { ...t, label } : t,
        ),
      });
    };

    const handleDeleteTrack = (trackId: string) => {
      const curBio = bioRef.current;
      const fallback = tracks.find((t) => t.id !== trackId);
      if (!fallback) {
        onToast("Keep at least one track", "neutral");
        return;
      }
      onCommit({
        ...curBio,
        timelineTracks: curBio.timelineTracks.filter((t) => t.id !== trackId),
        timelineEntries: curBio.timelineEntries.map((e) =>
          e.trackId === trackId ? { ...e, trackId: fallback.id } : e,
        ),
      });
      if (activeTrackId === trackId) setActiveTrackId("all");
      onToast("Track removed; entries moved", "neutral");
    };

    const handleSortTrackChronologically = () => {
      const curBio = bioRef.current;
      const scoped = curBio.timelineEntries.filter(
        (e) =>
          e.kind === kind &&
          (activeTrackId === "all" || e.trackId === activeTrackId),
      );
      const sorted = sortTimelineEntriesChronologically(scoped);
      const sortedIds = sorted.map((s) => s.id);
      let ptr = 0;
      const nextEntries = curBio.timelineEntries.map((e) =>
        sortedIds.includes(e.id) ? sorted[ptr++] : e,
      );
      onCommit({ ...curBio, timelineEntries: nextEntries });
      onToast("Sorted newest first", "success");
    };

    const canManualReorder = activeTrackId !== "all";
    const dnd = useBioListDnd({
      onReorderRow: (draggedId, targetId, pos) => {
        if (!canManualReorder) return;
        const curBio = bioRef.current;
        onCommit({
          ...curBio,
          timelineEntries: reorderById(
            curBio.timelineEntries,
            draggedId,
            targetId,
            pos,
          ),
        });
      },
      onDropOnBucket: (draggedId, trackId) => {
        if (trackId === "all") return;
        patchEntry(draggedId, { trackId });
        const trLabel = tracks.find((t) => t.id === trackId)?.label;
        onToast(
          trLabel ? `Moved to "${trLabel}"` : "Moved entry to track",
          "success",
        );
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
              {isEducation ? "Education" : "Experience"} ({visibleEntries.length})
            </span>
            <button
              type="button"
              onClick={handleCreateEntry}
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
              placeholder={
                isEducation ? "Filter schools/degrees..." : "Filter roles/orgs..."
              }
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

        {/* Tracks section (filter + drop targets) */}
        <div
          className="shrink-0 p-2 border-b space-y-0.5"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div className="flex items-center justify-between px-2 pb-1">
            <span
              className="text-[10px] font-semibold uppercase tracking-wider"
              style={{ color: "var(--text-muted)" }}
            >
              Tracks
            </span>
            <button
              type="button"
              onClick={() => setAddingTrack(true)}
              className="text-[10px] font-medium inline-flex items-center gap-0.5 cursor-pointer hover:opacity-80"
              style={{ color: "var(--accent)" }}
            >
              <Plus className="w-3 h-3" />
              <span>Add</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setActiveTrackId("all")}
            className="w-full px-2 py-1.5 rounded-lg flex items-center justify-between text-xs font-medium cursor-pointer hover:bg-[var(--bg-surface-hover)]"
            style={{
              backgroundColor:
                activeTrackId === "all" ? "var(--bg-surface)" : "transparent",
              color:
                activeTrackId === "all"
                  ? "var(--text-primary)"
                  : "var(--text-secondary)",
            }}
          >
            <span className="truncate">All Tracks</span>
            <span className="text-[11px] tabular-nums opacity-70">
              {kindEntries.filter((e) => !pinnedOnly || e.pinned).length}
            </span>
          </button>

          {tracks.map((tr) => {
            const active = activeTrackId === tr.id;
            const isDropHot =
              dnd.dropTarget?.kind === "bucket" &&
              dnd.dropTarget.bucketId === tr.id;
            const isEditing = editingTrackId === tr.id;

            if (isEditing) {
              return (
                <div key={tr.id} className="px-1.5 py-1 flex items-center gap-1">
                  <input
                    type="text"
                    autoFocus
                    value={editingTrackDraft}
                    onChange={(e) => setEditingTrackDraft(e.target.value)}
                    onBlur={() => handleRenameTrack(tr.id)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") handleRenameTrack(tr.id);
                      if (e.key === "Escape") setEditingTrackId(null);
                    }}
                    className="flex-1 h-6 px-2 rounded border text-xs bg-transparent focus:outline-none focus:border-[var(--accent)]"
                    style={{ borderColor: "var(--border-subtle)" }}
                  />
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => handleRenameTrack(tr.id)}
                    className="p-1 cursor-pointer"
                    style={{ color: "var(--accent)" }}
                  >
                    <Check className="w-3 h-3" />
                  </button>
                </div>
              );
            }

            return (
              <div
                key={tr.id}
                ref={(el) => dnd.registerBucketRef(tr.id, el)}
                onClick={() => setActiveTrackId(tr.id)}
                className="group w-full px-2 py-1.5 rounded-lg border flex items-center justify-between gap-1 text-xs cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
                style={{
                  backgroundColor: isDropHot
                    ? "var(--accent-soft)"
                    : active
                      ? "var(--bg-surface)"
                      : "transparent",
                  borderColor: isDropHot ? "var(--accent)" : "transparent",
                  color: isDropHot
                    ? "var(--accent)"
                    : active
                      ? "var(--text-primary)"
                      : "var(--text-secondary)",
                }}
              >
                <span className="truncate font-medium">{tr.label}</span>
                <div className="flex items-center gap-0.5 shrink-0">
                  <span className="text-[11px] tabular-nums opacity-70 group-hover:hidden">
                    {trackCounts.get(tr.id) ?? 0}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setEditingTrackId(tr.id);
                      setEditingTrackDraft(tr.label);
                    }}
                    className="hidden group-hover:inline-flex p-0.5 rounded hover:bg-[var(--bg-canvas)] cursor-pointer"
                    style={{ color: "var(--text-muted)" }}
                    title="Rename track"
                  >
                    <Pencil className="w-2.5 h-2.5" />
                  </button>
                  {tracks.length > 1 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteTrack(tr.id);
                      }}
                      className="hidden group-hover:inline-flex p-0.5 rounded hover:bg-[var(--bg-canvas)] cursor-pointer"
                      style={{ color: "var(--text-muted)" }}
                      title="Delete track"
                    >
                      <X className="w-2.5 h-2.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}

          {addingTrack && (
            <div className="px-1.5 pt-1 flex items-center gap-1">
              <input
                type="text"
                autoFocus
                value={newTrackDraft}
                onChange={(e) => setNewTrackDraft(e.target.value)}
                onBlur={handleCreateTrack}
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleCreateTrack();
                  if (e.key === "Escape") {
                    setAddingTrack(false);
                    setNewTrackDraft("");
                  }
                }}
                placeholder="Track name..."
                className="flex-1 h-7 px-2 rounded border text-xs bg-transparent focus:outline-none focus:border-[var(--accent)]"
                style={{ borderColor: "var(--border-subtle)" }}
              />
            </div>
          )}
        </div>

        {/* Entry Directory List */}
        <div className="flex-1 min-h-0 overflow-y-auto p-2 space-y-0.5">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                setSelectedId(null);
                setMobileOpen(false);
              }}
              className="flex-1 px-2.5 py-2 rounded-lg flex items-center justify-between gap-2 text-xs font-medium cursor-pointer hover:bg-[var(--bg-surface-hover)]"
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
                {visibleEntries.length}
              </span>
            </button>
            <button
              type="button"
              onClick={handleSortTrackChronologically}
              className="h-8 w-8 rounded-lg flex items-center justify-center cursor-pointer hover:bg-[var(--bg-surface-hover)] shrink-0"
              style={{ color: "var(--text-muted)" }}
              title="Sort newest first"
            >
              <ArrowUpDown className="w-3.5 h-3.5" />
            </button>
          </div>

          <div
            className="my-1.5 border-t"
            style={{ borderColor: "var(--border-subtle)" }}
          />

          {visibleEntries.map((entry) => {
            const active = selectedId === entry.id;
            const usage = usageIndex.get(entry.id);
            const insertPos =
              canManualReorder &&
              dnd.dropTarget?.kind === "row" &&
              dnd.dropTarget.targetId === entry.id
                ? dnd.dropTarget.position
                : null;
            const isDragging = dnd.activeDrag?.item.id === entry.id;

            return (
              <div
                key={entry.id}
                ref={(el) => dnd.registerRowRef(entry.id, el)}
                onClick={() => {
                  setSelectedId(entry.id);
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
                    dnd.startDrag(
                      {
                        id: entry.id,
                        label: entry.title || entry.organization || "Entry",
                      },
                      e,
                    )
                  }
                  onClick={(e) => e.stopPropagation()}
                  className="p-0.5 rounded opacity-30 group-hover:opacity-80 cursor-grab active:cursor-grabbing shrink-0 touch-none"
                  style={{ color: "var(--text-muted)" }}
                  title={
                    canManualReorder
                      ? "Drag to reorder or drop onto a track"
                      : "Drag onto a track above to move"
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
                      {entry.title || (isEducation ? "Untitled Degree" : "Untitled Role")}
                    </span>
                    {entry.pinned && (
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
                    {entry.organization || "No organization"} ·{" "}
                    <span className="tabular-nums">{formatRange(entry)}</span>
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

          {visibleEntries.length === 0 && (
            <div
              className="px-3 py-6 text-center text-xs"
              style={{ color: "var(--text-muted)" }}
            >
              No matching entries in this track.
            </div>
          )}
        </div>
      </div>
    );

    const selectableTracksFor = (entry: BioTimelineEntry) => {
      if (tracks.some((t) => t.id === entry.trackId)) return tracks;
      const extra = bio.timelineTracks.find((t) => t.id === entry.trackId);
      return extra ? [...tracks, extra] : tracks;
    };

    return (
      <>
        <BioTwoPaneShell
          mobileLabel={isEducation ? "Education" : "Experience"}
          mobileOpen={mobileOpen}
          onSetMobileOpen={setMobileOpen}
          sidebar={sidebar}
        >
          {selectedEntry ? (
            <div
              key={selectedEntry.id}
              data-search-target-id={selectedEntry.id}
              className="w-full space-y-5 pb-12"
            >
              {/* Clean Top Header Bar */}
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 space-y-0.5">
                  <div
                    className="text-[11px] font-medium uppercase tracking-wider"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {isEducation ? "Education Entry" : "Experience Entry"}
                  </div>
                  <h2 className="text-lg font-semibold tracking-tight truncate">
                    {selectedEntry.title ||
                      (isEducation ? "Untitled Degree" : "Untitled Role")}
                  </h2>
                  <div
                    className="text-xs"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    {[selectedEntry.organization, formatRange(selectedEntry)]
                      .filter(Boolean)
                      .join(" · ")}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <BioUsagePill
                    entries={usageIndex.get(selectedEntry.id)}
                    onOpenResume={onOpenResume}
                  />
                  <button
                    type="button"
                    onClick={() =>
                      patchEntry(selectedEntry.id, {
                        pinned: !selectedEntry.pinned,
                      })
                    }
                    className="h-8 w-8 rounded-lg border flex items-center justify-center cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                    style={{
                      borderColor: "var(--border-subtle)",
                      color: selectedEntry.pinned
                        ? "var(--accent)"
                        : "var(--text-muted)",
                    }}
                    title={selectedEntry.pinned ? "Unstar" : "Star"}
                  >
                    <Star
                      className={`w-3.5 h-3.5 ${selectedEntry.pinned ? "fill-current" : ""}`}
                    />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteEntry(selectedEntry.id)}
                    className="h-8 w-8 rounded-lg border flex items-center justify-center cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                    style={{
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-muted)",
                    }}
                    title="Delete entry"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Spacious Labeled 2-Column Details Form */}
              <div
                className="rounded-xl border p-5 space-y-5"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <FieldLabel>
                      {isEducation ? "Degree / Program" : "Role Title"}
                    </FieldLabel>
                    <DraftInput
                      value={selectedEntry.title}
                      onCommit={(title) => patchEntry(selectedEntry.id, { title })}
                      placeholder={
                        isEducation
                          ? "B.S. in Computer Science"
                          : "Senior Software Engineer"
                      }
                      className="font-medium"
                    />
                  </div>
                  <div>
                    <FieldLabel>
                      {isEducation ? "School / Institution" : "Company / Organization"}
                    </FieldLabel>
                    <DraftInput
                      value={selectedEntry.organization}
                      onCommit={(organization) =>
                        patchEntry(selectedEntry.id, { organization })
                      }
                      placeholder={
                        isEducation ? "University of ..." : "Acme Corp"
                      }
                    />
                  </div>

                  <div>
                    <FieldLabel>Location</FieldLabel>
                    <DraftInput
                      value={selectedEntry.location}
                      onCommit={(location) =>
                        patchEntry(selectedEntry.id, { location })
                      }
                      placeholder="City, State or Remote"
                    />
                  </div>

                  <div>
                    <FieldLabel>Category &amp; Track</FieldLabel>
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={selectedEntry.kind}
                        onChange={(e) => {
                          const nextKind = e.target.value as BioTimelineEntryKind;
                          const nextKindTracks = getTracksForTimelineKind(
                            bio.timelineTracks,
                            nextKind,
                          );
                          patchEntry(selectedEntry.id, {
                            kind: nextKind,
                            trackId: nextKindTracks[0]?.id ?? selectedEntry.trackId,
                          });
                        }}
                        className="h-9 px-2.5 rounded-lg border text-xs bg-transparent focus:outline-none focus:border-[var(--accent)] cursor-pointer"
                        style={{
                          borderColor: "var(--border-subtle)",
                          backgroundColor: "var(--bg-canvas)",
                          color: "var(--text-primary)",
                        }}
                      >
                        <option value="experience">Experience</option>
                        <option value="education">Education</option>
                      </select>
                      <select
                        value={selectedEntry.trackId}
                        onChange={(e) =>
                          patchEntry(selectedEntry.id, {
                            trackId: e.target.value,
                          })
                        }
                        className="h-9 px-2.5 rounded-lg border text-xs bg-transparent focus:outline-none focus:border-[var(--accent)] cursor-pointer"
                        style={{
                          borderColor: "var(--border-subtle)",
                          backgroundColor: "var(--bg-canvas)",
                          color: "var(--text-primary)",
                        }}
                      >
                        {selectableTracksFor(selectedEntry).map((tr) => (
                          <option key={tr.id} value={tr.id}>
                            {tr.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <FieldLabel>Start Date</FieldLabel>
                    <DraftInput
                      value={selectedEntry.startDate}
                      onCommit={(startDate) =>
                        patchEntry(selectedEntry.id, { startDate })
                      }
                      placeholder="e.g. Jan 2022 or 2022-01"
                      className="tabular-nums"
                    />
                  </div>

                  <div>
                    <FieldLabel
                      hint={
                        <button
                          type="button"
                          onClick={() =>
                            patchEntry(selectedEntry.id, {
                              current: !selectedEntry.current,
                              endDate: !selectedEntry.current
                                ? "Present"
                                : selectedEntry.endDate === "Present"
                                  ? ""
                                  : selectedEntry.endDate,
                            })
                          }
                          className="text-[10px] font-medium cursor-pointer"
                          style={{
                            color: selectedEntry.current
                              ? "var(--accent)"
                              : "var(--text-muted)",
                          }}
                        >
                          {selectedEntry.current ? "✓ Currently here" : "Mark as current"}
                        </button>
                      }
                    >
                      End Date
                    </FieldLabel>
                    <DraftInput
                      value={
                        selectedEntry.current
                          ? "Present"
                          : selectedEntry.endDate
                      }
                      onCommit={(endDate) =>
                        patchEntry(selectedEntry.id, {
                          endDate,
                          current: endDate.trim().toLowerCase() === "present",
                        })
                      }
                      placeholder="e.g. Dec 2024 or Present"
                      className="tabular-nums"
                    />
                  </div>
                </div>

                <div>
                  <FieldLabel
                    hint={
                      isEducation
                        ? "GPA, honors, or relevant coursework"
                        : "Optional 1–2 line scope overview"
                    }
                  >
                    {isEducation ? "Overview / Coursework" : "Summary / Scope"}
                  </FieldLabel>
                  <DraftTextarea
                    minRows={2}
                    value={selectedEntry.summary ?? ""}
                    onCommit={(summary) =>
                      patchEntry(selectedEntry.id, { summary })
                    }
                    placeholder={
                      isEducation
                        ? "GPA 3.9 · Relevant coursework: Distributed Systems, Algorithms..."
                        : "Brief context on team size, product scope, or mission..."
                    }
                  />
                </div>
              </div>

              {/* Spacious Auto-Growing Multi-Line Bullets */}
              <div
                className="rounded-xl border p-5 space-y-3"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-wider">
                      {isEducation
                        ? "Highlights, Honors & Activities"
                        : "Impact & Achievement Bullets"}
                    </h3>
                    <p
                      className="text-[11px]"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Bullets auto-grow for full readability. Press Enter to add the next bullet.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const newId = dossierUid("bl");
                      patchEntry(selectedEntry.id, {
                        bullets: [
                          ...selectedEntry.bullets,
                          { id: newId, text: "" },
                        ],
                      });
                      setFocusBulletId(newId);
                    }}
                    className="h-7 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1 cursor-pointer hover:bg-[var(--bg-surface-hover)] shrink-0"
                    style={{
                      borderColor: "var(--border-subtle)",
                      color: "var(--accent)",
                    }}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add bullet</span>
                  </button>
                </div>

                {selectedEntry.bullets.length === 0 ? (
                  <div
                    className="py-5 text-center text-xs rounded-lg border border-dashed"
                    style={{
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-muted)",
                    }}
                  >
                    No bullets yet. Add one to highlight measurable results.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {selectedEntry.bullets.map((bul, bIdx) => (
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
                              patchEntry(selectedEntry.id, {
                                bullets: selectedEntry.bullets.map((b) =>
                                  b.id === bul.id ? { ...b, text } : b,
                                ),
                              })
                            }
                            onKeyDown={(e, flush) => {
                              if (e.key === "Enter" && !e.shiftKey) {
                                e.preventDefault();
                                flush();
                                const newId = dossierUid("bl");
                                const nextBullets = [...selectedEntry.bullets];
                                nextBullets.splice(bIdx + 1, 0, {
                                  id: newId,
                                  text: "",
                                });
                                patchEntry(selectedEntry.id, {
                                  bullets: nextBullets,
                                });
                                setFocusBulletId(newId);
                              }
                            }}
                            placeholder="Delivered X by doing Y, resulting in Z..."
                          />
                        </div>
                        <div className="flex flex-col shrink-0 mt-0.5">
                          <button
                            type="button"
                            onClick={() =>
                              patchEntry(selectedEntry.id, {
                                bullets: moveArrayItem(
                                  selectedEntry.bullets,
                                  bIdx,
                                  bIdx - 1,
                                ),
                              })
                            }
                            disabled={bIdx === 0}
                            className="p-0.5 rounded disabled:opacity-25 cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                            style={{ color: "var(--text-muted)" }}
                            title="Move up"
                          >
                            <ChevronUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              patchEntry(selectedEntry.id, {
                                bullets: moveArrayItem(
                                  selectedEntry.bullets,
                                  bIdx,
                                  bIdx + 1,
                                ),
                              })
                            }
                            disabled={bIdx === selectedEntry.bullets.length - 1}
                            className="p-0.5 rounded disabled:opacity-25 cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                            style={{ color: "var(--text-muted)" }}
                            title="Move down"
                          >
                            <ChevronDown className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            patchEntry(selectedEntry.id, {
                              bullets: selectedEntry.bullets.filter(
                                (b) => b.id !== bul.id,
                              ),
                            })
                          }
                          className="mt-1.5 p-1 rounded cursor-pointer hover:bg-[var(--bg-surface-hover)] shrink-0"
                          style={{ color: "var(--text-muted)" }}
                          title="Delete bullet"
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
                    {isEducation ? "Education" : "Experience"}
                  </h2>
                  <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                    Click any entry to open the full editor, or drag rows onto tracks to reorganize.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleCreateEntry}
                  className="h-8 px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                  style={{
                    backgroundColor: "var(--accent)",
                    color: "var(--accent-fg)",
                  }}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{isEducation ? "Add Degree" : "Add Role"}</span>
                </button>
              </div>

              {visibleEntries.length === 0 ? (
                <div
                  className="rounded-xl border border-dashed py-14 text-center text-xs"
                  style={{
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-muted)",
                  }}
                >
                  No {isEducation ? "education" : "experience"} entries in this track yet.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {visibleEntries.map((entry) => {
                    const trLabel =
                      tracks.find((t) => t.id === entry.trackId)?.label ?? "";
                    return (
                      <div
                        key={entry.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => setSelectedId(entry.id)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            setSelectedId(entry.id);
                          }
                        }}
                        className="rounded-xl border p-4 text-left space-y-2 cursor-pointer transition-colors hover:border-[var(--accent)]"
                        style={{
                          backgroundColor: "var(--bg-surface)",
                          borderColor: "var(--border-subtle)",
                        }}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="text-sm font-semibold truncate">
                              {entry.title ||
                                (isEducation ? "Untitled Degree" : "Untitled Role")}
                            </div>
                            <div
                              className="text-xs truncate"
                              style={{ color: "var(--text-secondary)" }}
                            >
                              {[entry.organization, entry.location]
                                .filter(Boolean)
                                .join(" · ")}
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span
                              className="text-[11px] tabular-nums"
                              style={{ color: "var(--text-muted)" }}
                            >
                              {formatRange(entry)}
                            </span>
                            <BioUsagePill
                              entries={usageIndex.get(entry.id)}
                              onOpenResume={onOpenResume}
                              compact
                            />
                          </div>
                        </div>
                        {entry.summary && (
                          <p
                            className="text-xs line-clamp-2"
                            style={{ color: "var(--text-secondary)" }}
                          >
                            {entry.summary}
                          </p>
                        )}
                        <div
                          className="flex flex-wrap items-center gap-2 text-[11px]"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {trLabel && <span>{trLabel}</span>}
                          <span>
                            · {entry.bullets.filter((b) => b.text.trim()).length}{" "}
                            bullets
                          </span>
                        </div>
                      </div>
                    );
                  })}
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
BioTimelineWorkspace.displayName = "BioTimelineWorkspace";
