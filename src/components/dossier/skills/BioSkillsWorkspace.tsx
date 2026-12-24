import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, FolderKanban, Sparkles, TrendingUp } from "lucide-react";
import type {
  BioSkillGroup,
  DossierBio,
  DossierResume,
} from "../../../types/dossier";
import {
  DEFAULT_SKILL_TRACKS,
  dossierUid,
  mergeSkillGroupsIntoBio,
  propagateBioItemToResumes,
  SKILL_PRESET_CATALOG,
} from "../../../lib/dossierUtils";
import {
  buildDedupedSkillTokens,
  buildSkillResumeUsageIndex,
  moveSkillToGroup,
  parseSkillInputTokens,
  reorderById,
} from "./skillsUsageIndex";
import {
  SkillsDragGhost,
  useSkillsDnd,
  type SkillsDragItem,
  type SkillsDropTarget,
} from "./useSkillsDnd";
import {
  SkillsDirectoryPane,
  type SkillsTrackFilter,
} from "./SkillsDirectoryPane";
import { SkillsDetailCanvas } from "./SkillsDetailCanvas";

interface BioSkillsWorkspaceProps {
  bio: DossierBio;
  resumes: DossierResume[];
  globalSearchQuery: string;
  pinnedOnly: boolean;
  jumpGroupId?: string | null;
  jumpNonce?: number | null;
  onCommit: (nextBio: DossierBio, nextResumes?: DossierResume[]) => void;
  onOpenResume: (resumeId: string) => void;
  onOpenLevelUpImport: () => void;
  onToast: (text: string, tone?: "neutral" | "success" | "error") => void;
}

export const BioSkillsWorkspace = memo<BioSkillsWorkspaceProps>(
  ({
    bio,
    resumes,
    globalSearchQuery,
    pinnedOnly,
    jumpGroupId,
    jumpNonce,
    onCommit,
    onOpenResume,
    onOpenLevelUpImport,
    onToast,
  }) => {
    const [activeTrackId, setActiveTrackId] = useState<SkillsTrackFilter>("all");
    const [selectedGroupId, setSelectedGroupId] = useState<string | null>(
      () => bio.skillGroups[0]?.id ?? null,
    );
    const [dirFilter, setDirFilter] = useState("");
    const [mobileDirOpen, setMobileDirOpen] = useState(false);
    const [presetOpen, setPresetOpen] = useState(false);
    const presetRef = useRef<HTMLDivElement>(null);

    // Keep latest refs so drag-and-drop & memoized callbacks never capture stale closures
    const bioRef = useRef(bio);
    bioRef.current = bio;
    const resumesRef = useRef(resumes);
    resumesRef.current = resumes;

    const tracks = useMemo(
      () =>
        bio.skillTracks && bio.skillTracks.length > 0
          ? bio.skillTracks
          : DEFAULT_SKILL_TRACKS,
      [bio.skillTracks],
    );

    const trackLabelById = useMemo(() => {
      const map = new Map<string, string>();
      for (const tr of tracks) map.set(tr.id, tr.label);
      return map;
    }, [tracks]);

    // Single-pass memoized resume usage index (O(1) lookup per chip & group)
    const usageIndex = useMemo(
      () => buildSkillResumeUsageIndex(bio.skillGroups, resumes),
      [bio.skillGroups, resumes],
    );

    // Counts per track
    const {
      allSkillCount,
      unassignedGroupCount,
      unassignedSkillCount,
      trackSkillCounts,
    } = useMemo(() => {
      let all = 0;
      let unassignedGroups = 0;
      let unassignedSkills = 0;
      const byTrack = new Map<string, number>();

      for (const grp of bio.skillGroups) {
        if (pinnedOnly && !grp.pinned) continue;
        const count = grp.skills.length;
        all += count;
        if (!grp.trackId || !trackLabelById.has(grp.trackId)) {
          unassignedGroups += 1;
          unassignedSkills += count;
        } else {
          byTrack.set(grp.trackId, (byTrack.get(grp.trackId) ?? 0) + count);
        }
      }

      return {
        allSkillCount: all,
        unassignedGroupCount: unassignedGroups,
        unassignedSkillCount: unassignedSkills,
        trackSkillCounts: byTrack,
      };
    }, [bio.skillGroups, pinnedOnly, trackLabelById]);

    const combinedFilter = (dirFilter || globalSearchQuery).trim().toLowerCase();

    const visibleGroups = useMemo(() => {
      return bio.skillGroups.filter((grp) => {
        if (pinnedOnly && !grp.pinned) return false;
        if (activeTrackId === "unassigned") {
          if (grp.trackId && trackLabelById.has(grp.trackId)) return false;
        } else if (activeTrackId !== "all") {
          if (grp.trackId !== activeTrackId) return false;
        }
        if (!combinedFilter) return true;
        return (
          grp.category.toLowerCase().includes(combinedFilter) ||
          grp.skills.some((s) => s.name.toLowerCase().includes(combinedFilter))
        );
      });
    }, [bio.skillGroups, pinnedOnly, activeTrackId, trackLabelById, combinedFilter]);

    // Handle external jump request from global search
    const lastJumpRef = useRef<number | null>(null);
    useEffect(() => {
      if (!jumpGroupId || jumpNonce == null) return;
      if (lastJumpRef.current === jumpNonce) return;
      lastJumpRef.current = jumpNonce;
      setDirFilter("");
      setActiveTrackId("all");
      setSelectedGroupId(jumpGroupId);
    }, [jumpGroupId, jumpNonce]);

    // Keep selectedGroupId valid if deleted or filtered out
    const selectedGroup = useMemo(() => {
      if (selectedGroupId === null) return null;
      return visibleGroups.find((g) => g.id === selectedGroupId) ?? null;
    }, [visibleGroups, selectedGroupId]);

    useEffect(() => {
      if (selectedGroupId !== null && !selectedGroup) {
        setSelectedGroupId(visibleGroups[0]?.id ?? null);
      }
    }, [selectedGroupId, selectedGroup, visibleGroups]);

    // Close preset dropdown on outside click / Escape
    useEffect(() => {
      if (!presetOpen) return;
      const onPointerDown = (e: MouseEvent) => {
        if (presetRef.current && !presetRef.current.contains(e.target as Node)) {
          setPresetOpen(false);
        }
      };
      const onKey = (e: KeyboardEvent) => {
        if (e.key === "Escape") setPresetOpen(false);
      };
      document.addEventListener("mousedown", onPointerDown);
      document.addEventListener("keydown", onKey);
      return () => {
        document.removeEventListener("mousedown", onPointerDown);
        document.removeEventListener("keydown", onKey);
      };
    }, [presetOpen]);

    const activeTrackLabel = useMemo(() => {
      if (activeTrackId === "all") return "All Skills";
      if (activeTrackId === "unassigned") return "Unassigned";
      return trackLabelById.get(activeTrackId) ?? "All Skills";
    }, [activeTrackId, trackLabelById]);

    // ------------------------------------------------------------------
    // Stable Memoized Mutations (never re-create unnecessarily)
    // ------------------------------------------------------------------
    const handleSelectTrack = useCallback(
      (nextTrackId: SkillsTrackFilter) => {
        setActiveTrackId(nextTrackId);
        // Pick first group in the newly selected track if current doesn't belong
        const currBio = bioRef.current;
        const firstMatch = currBio.skillGroups.find((grp) => {
          if (pinnedOnly && !grp.pinned) return false;
          if (nextTrackId === "all") return true;
          if (nextTrackId === "unassigned") {
            return !grp.trackId || !trackLabelById.has(grp.trackId);
          }
          return grp.trackId === nextTrackId;
        });
        setSelectedGroupId(firstMatch?.id ?? null);
      },
      [pinnedOnly, trackLabelById],
    );

    const handleSelectGroup = useCallback((groupId: string | null) => {
      setSelectedGroupId(groupId);
      setMobileDirOpen(false);
    }, []);

    const handleCreateTrack = useCallback(
      (label: string) => {
        const currBio = bioRef.current;
        const baseTracks =
          currBio.skillTracks && currBio.skillTracks.length > 0
            ? currBio.skillTracks
            : DEFAULT_SKILL_TRACKS;
        if (
          baseTracks.some((t) => t.label.toLowerCase() === label.toLowerCase())
        ) {
          onToast(`Track "${label}" already exists`, "neutral");
          return;
        }
        const nextTrack = { id: dossierUid("sktrk"), label };
        onCommit({
          ...currBio,
          skillTracks: [...baseTracks, nextTrack],
        });
        setActiveTrackId(nextTrack.id);
        setSelectedGroupId(null);
        onToast(`Created "${label}" track`, "success");
      },
      [onCommit, onToast],
    );

    const handleRenameTrack = useCallback(
      (trackId: string, nextLabel: string) => {
        const currBio = bioRef.current;
        const baseTracks =
          currBio.skillTracks && currBio.skillTracks.length > 0
            ? currBio.skillTracks
            : DEFAULT_SKILL_TRACKS;
        onCommit({
          ...currBio,
          skillTracks: baseTracks.map((t) =>
            t.id === trackId ? { ...t, label: nextLabel } : t,
          ),
        });
        onToast(`Renamed track to "${nextLabel}"`, "success");
      },
      [onCommit, onToast],
    );

    const handleDeleteTrack = useCallback(
      (trackId: string) => {
        const currBio = bioRef.current;
        const baseTracks =
          currBio.skillTracks && currBio.skillTracks.length > 0
            ? currBio.skillTracks
            : DEFAULT_SKILL_TRACKS;
        const removed = baseTracks.find((t) => t.id === trackId);
        onCommit({
          ...currBio,
          skillTracks: baseTracks.filter((t) => t.id !== trackId),
          skillGroups: currBio.skillGroups.map((g) =>
            g.trackId === trackId ? { ...g, trackId: undefined } : g,
          ),
        });
        setActiveTrackId((prev) => (prev === trackId ? "all" : prev));
        onToast(
          removed
            ? `Removed "${removed.label}" (groups moved to Unassigned)`
            : "Removed role track",
          "neutral",
        );
      },
      [onCommit, onToast],
    );

    const handleCreateGroup = useCallback(
      (category: string) => {
        const currBio = bioRef.current;
        const targetTrack =
          activeTrackId !== "all" && activeTrackId !== "unassigned"
            ? activeTrackId
            : undefined;
        const created: BioSkillGroup = {
          id: dossierUid("skg"),
          ...(targetTrack ? { trackId: targetTrack } : {}),
          category,
          skills: [],
          updatedAt: new Date().toISOString(),
        };
        onCommit({
          ...currBio,
          skillGroups: [...currBio.skillGroups, created],
        });
        setSelectedGroupId(created.id);
        setMobileDirOpen(false);
        onToast(`Created "${category}" group`, "success");
      },
      [activeTrackId, onCommit, onToast],
    );

    const handleRenameGroup = useCallback(
      (groupId: string, nextTitle: string) => {
        const currBio = bioRef.current;
        const nextBio: DossierBio = {
          ...currBio,
          skillGroups: currBio.skillGroups.map((g) =>
            g.id === groupId
              ? { ...g, category: nextTitle, updatedAt: new Date().toISOString() }
              : g,
          ),
        };
        onCommit(nextBio);
      },
      [onCommit],
    );

    const handleAssignGroupTrack = useCallback(
      (groupId: string, nextTrackId: string | undefined) => {
        const currBio = bioRef.current;
        const nextBio: DossierBio = {
          ...currBio,
          skillGroups: currBio.skillGroups.map((g) =>
            g.id === groupId
              ? {
                  ...g,
                  trackId: nextTrackId,
                  updatedAt: new Date().toISOString(),
                }
              : g,
          ),
        };
        onCommit(nextBio);
        const label = nextTrackId
          ? trackLabelById.get(nextTrackId) ?? "track"
          : "Unassigned";
        onToast(`Moved group to ${label}`, "success");
      },
      [onCommit, onToast, trackLabelById],
    );

    const handleTogglePinGroup = useCallback(
      (groupId: string) => {
        const currBio = bioRef.current;
        onCommit({
          ...currBio,
          skillGroups: currBio.skillGroups.map((g) =>
            g.id === groupId ? { ...g, pinned: !g.pinned } : g,
          ),
        });
      },
      [onCommit],
    );

    const handleDeleteGroup = useCallback(
      (groupId: string) => {
        const currBio = bioRef.current;
        const nextGroups = currBio.skillGroups.filter((g) => g.id !== groupId);
        onCommit({ ...currBio, skillGroups: nextGroups });
        setSelectedGroupId((prev) =>
          prev === groupId ? (nextGroups[0]?.id ?? null) : prev,
        );
        onToast("Deleted skill group", "neutral");
      },
      [onCommit, onToast],
    );

    const handleSortGroupSkills = useCallback(
      (groupId: string, mode: "az" | "used") => {
        const currBio = bioRef.current;
        const nextBio: DossierBio = {
          ...currBio,
          skillGroups: currBio.skillGroups.map((g) => {
            if (g.id !== groupId) return g;
            const sorted = [...g.skills].sort((a, b) => {
              if (mode === "used") {
                const diff =
                  (usageIndex.bySkillId.get(b.id)?.length ?? 0) -
                  (usageIndex.bySkillId.get(a.id)?.length ?? 0);
                if (diff !== 0) return diff;
              }
              return a.name.localeCompare(b.name);
            });
            return { ...g, skills: sorted, updatedAt: new Date().toISOString() };
          }),
        };
        onCommit(nextBio);
        onToast(
          mode === "az" ? "Sorted skills A–Z" : "Sorted by resume usage",
          "success",
        );
      },
      [onCommit, onToast, usageIndex.bySkillId],
    );

    const handleAddSkills = useCallback(
      (groupId: string, rawText: string) => {
        const names = parseSkillInputTokens(rawText);
        if (names.length === 0) return;
        const currBio = bioRef.current;
        const target = currBio.skillGroups.find((g) => g.id === groupId);
        if (!target) return;
        const { added, skippedCount } = buildDedupedSkillTokens(
          target.skills,
          names,
        );
        if (added.length === 0) {
          onToast(
            skippedCount === 1
              ? "Skill already exists in this group"
              : `Skipped ${skippedCount} duplicate skills`,
            "neutral",
          );
          return;
        }
        onCommit({
          ...currBio,
          skillGroups: currBio.skillGroups.map((g) =>
            g.id === groupId
              ? {
                  ...g,
                  skills: [...g.skills, ...added],
                  updatedAt: new Date().toISOString(),
                }
              : g,
          ),
        });
        if (skippedCount > 0) {
          onToast(
            `Added ${added.length} (${skippedCount} duplicate${skippedCount === 1 ? "" : "s"} skipped)`,
            "success",
          );
        }
      },
      [onCommit, onToast],
    );

    const handleRenameSkill = useCallback(
      (groupId: string, skillId: string, nextName: string) => {
        const currBio = bioRef.current;
        const nextBio: DossierBio = {
          ...currBio,
          skillGroups: currBio.skillGroups.map((g) =>
            g.id === groupId
              ? {
                  ...g,
                  skills: g.skills.map((s) =>
                    s.id === skillId ? { ...s, name: nextName } : s,
                  ),
                  updatedAt: new Date().toISOString(),
                }
              : g,
          ),
        };
        const isLinkedAnywhere =
          (usageIndex.bySkillId.get(skillId)?.some((u) => u.linked) ?? false);
        const nextResumes = isLinkedAnywhere
          ? propagateBioItemToResumes(nextBio, skillId, resumesRef.current)
          : undefined;
        onCommit(nextBio, nextResumes);
      },
      [onCommit, usageIndex.bySkillId],
    );

    const handleRemoveSkill = useCallback(
      (groupId: string, skillId: string) => {
        const currBio = bioRef.current;
        onCommit({
          ...currBio,
          skillGroups: currBio.skillGroups.map((g) =>
            g.id === groupId
              ? {
                  ...g,
                  skills: g.skills.filter((s) => s.id !== skillId),
                  updatedAt: new Date().toISOString(),
                }
              : g,
          ),
        });
      },
      [onCommit],
    );

    // ------------------------------------------------------------------
    // Drag-and-Drop Commit Handler
    // ------------------------------------------------------------------
    const handleCommitDrop = useCallback(
      (drag: SkillsDragItem, target: SkillsDropTarget) => {
        const currBio = bioRef.current;

        if (drag.kind === "group" && target.kind === "track-assign") {
          const nextTrackId =
            target.trackId === "unassigned" ? undefined : target.trackId;
          handleAssignGroupTrack(drag.groupId, nextTrackId);
          return;
        }

        if (drag.kind === "group" && target.kind === "group-reorder") {
          const nextGroups = reorderById(
            currBio.skillGroups,
            drag.groupId,
            target.targetGroupId,
            target.position,
          );
          if (nextGroups !== currBio.skillGroups) {
            onCommit({ ...currBio, skillGroups: nextGroups });
          }
          return;
        }

        if (drag.kind === "skill" && target.kind === "group-move-skill") {
          const { nextGroups, status, skillName } = moveSkillToGroup(
            currBio.skillGroups,
            drag.skillId,
            drag.sourceGroupId,
            target.targetGroupId,
          );
          const targetGrp = currBio.skillGroups.find(
            (g) => g.id === target.targetGroupId,
          );
          if (status === "duplicate") {
            onToast(
              `"${skillName}" already exists in ${targetGrp?.category || "that group"}`,
              "neutral",
            );
            return;
          }
          if (status === "moved") {
            const nextBio: DossierBio = { ...currBio, skillGroups: nextGroups };
            const isLinked =
              usageIndex.bySkillId.get(drag.skillId)?.some((u) => u.linked) ??
              false;
            const nextResumes = isLinked
              ? propagateBioItemToResumes(
                  nextBio,
                  drag.skillId,
                  resumesRef.current,
                )
              : undefined;
            onCommit(nextBio, nextResumes);
            onToast(
              `Moved "${skillName}" to ${targetGrp?.category || "group"}`,
              "success",
            );
          }
          return;
        }

        if (drag.kind === "skill" && target.kind === "skill-reorder") {
          const nextGroups = currBio.skillGroups.map((g) => {
            if (g.id !== target.groupId) return g;
            return {
              ...g,
              skills: reorderById(
                g.skills,
                drag.skillId,
                target.targetSkillId,
                target.position,
              ),
              updatedAt: new Date().toISOString(),
            };
          });
          onCommit({ ...currBio, skillGroups: nextGroups });
        }
      },
      [handleAssignGroupTrack, onCommit, onToast, usageIndex.bySkillId],
    );

    const dnd = useSkillsDnd({ onCommitDrop: handleCommitDrop });

    const dirProps = {
      tracks,
      activeTrackId,
      onSelectTrack: handleSelectTrack,
      allSkillCount,
      unassignedGroupCount,
      unassignedSkillCount,
      trackSkillCounts,
      visibleGroups,
      selectedGroupId,
      onSelectGroup: handleSelectGroup,
      usageByGroupId: usageIndex.byGroupId,
      filterQuery: dirFilter,
      onFilterChange: setDirFilter,
      onCreateTrack: handleCreateTrack,
      onRenameTrack: handleRenameTrack,
      onDeleteTrack: handleDeleteTrack,
      onCreateGroup: handleCreateGroup,
      activeDrag: dnd.activeDrag,
      dropTarget: dnd.dropTarget,
      registerTrackRef: dnd.registerTrackRef,
      registerGroupRowRef: dnd.registerGroupRowRef,
      startGripPointerDown: dnd.startGripPointerDown,
      startTouchLongPress: dnd.startTouchLongPress,
    };

    return (
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
        {/* Compact Top Workspace Strip */}
        <div
          className="shrink-0 px-4 sm:px-5 h-12 border-b flex items-center justify-between gap-3"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileDirOpen(true)}
              className="lg:hidden h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
              style={{
                backgroundColor: "var(--bg-canvas)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
            >
              <FolderKanban className="w-3.5 h-3.5" style={{ color: "var(--accent)" }} />
              <span className="truncate max-w-[120px]">
                {selectedGroup?.category || activeTrackLabel}
              </span>
            </button>

            <div className="hidden sm:flex items-center gap-2 min-w-0 text-xs tabular-nums">
              <span
                className="font-semibold"
                style={{ color: "var(--text-primary)" }}
              >
                {activeTrackLabel}
              </span>
              <span aria-hidden="true" style={{ color: "var(--text-muted)" }}>
                ·
              </span>
              <span style={{ color: "var(--text-muted)" }}>
                {allSkillCount} skills
              </span>
              <span aria-hidden="true" style={{ color: "var(--text-muted)" }}>
                ·
              </span>
              <span style={{ color: "var(--text-muted)" }}>
                {bio.skillGroups.length} groups
              </span>
              {usageIndex.totalUsedSkills > 0 && (
                <>
                  <span aria-hidden="true" style={{ color: "var(--text-muted)" }}>
                    ·
                  </span>
                  <span style={{ color: "var(--accent)" }}>
                    {usageIndex.totalUsedSkills} in resumes
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="relative" ref={presetRef}>
              <button
                type="button"
                onClick={() => setPresetOpen((v) => !v)}
                className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer hover:bg-[var(--bg-surface-hover)] transition-colors whitespace-nowrap"
                style={{
                  backgroundColor: presetOpen
                    ? "var(--bg-surface-hover)"
                    : "var(--bg-canvas)",
                  borderColor: presetOpen
                    ? "var(--accent)"
                    : "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              >
                <Sparkles
                  className="w-3.5 h-3.5"
                  style={{ color: "var(--accent)" }}
                />
                <span>Load Preset</span>
                <ChevronDown className="w-3 h-3 opacity-70" />
              </button>

              {presetOpen && (
                <div
                  className="absolute right-0 mt-1.5 w-72 sm:w-80 rounded-xl border p-1.5 z-50"
                  style={{
                    backgroundColor: "var(--bg-elevated)",
                    borderColor: "var(--border-strong)",
                    boxShadow: "var(--shadow-popover)",
                  }}
                >
                  <div
                    className="px-2.5 py-1.5 border-b mb-1 flex items-center justify-between gap-2 text-[11px]"
                    style={{
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-muted)",
                    }}
                  >
                    <span>Load into track:</span>
                    <span
                      className="font-medium truncate max-w-[140px]"
                      style={{ color: "var(--accent)" }}
                    >
                      {activeTrackLabel}
                    </span>
                  </div>
                  <div className="space-y-0.5 max-h-72 overflow-y-auto">
                    {SKILL_PRESET_CATALOG.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          const targetTrack =
                            activeTrackId !== "all" &&
                            activeTrackId !== "unassigned"
                              ? activeTrackId
                              : undefined;
                          const { nextBio, addedGroups, addedSkills } =
                            mergeSkillGroupsIntoBio(
                              bioRef.current,
                              preset.buildGroups(),
                              targetTrack,
                            );
                          setPresetOpen(false);
                          if (addedGroups === 0 && addedSkills === 0) {
                            onToast(
                              `${preset.label} preset is already loaded`,
                              "neutral",
                            );
                            return;
                          }
                          onCommit(nextBio);
                          onToast(
                            `Loaded ${addedSkills} skills across ${addedGroups} new groups`,
                            "success",
                          );
                        }}
                        className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-[var(--bg-surface-hover)] cursor-pointer flex flex-col gap-0.5 transition-colors"
                      >
                        <span
                          className="text-xs font-medium"
                          style={{ color: "var(--text-primary)" }}
                        >
                          {preset.label}
                        </span>
                        <span
                          className="text-[11px] leading-snug"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {preset.subtitle}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={onOpenLevelUpImport}
              className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer hover:bg-[var(--bg-surface-hover)] transition-colors whitespace-nowrap"
              style={{
                backgroundColor: "var(--bg-canvas)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
            >
              <TrendingUp
                className="w-3.5 h-3.5"
                style={{ color: "var(--accent)" }}
              />
              <span className="hidden sm:inline">Import Level-Up</span>
              <span className="sm:hidden">Level-Up</span>
            </button>
          </div>
        </div>

        {/* Full-Height 2-Pane Split */}
        <div className="flex-1 min-h-0 flex overflow-hidden relative">
          {/* Desktop Left Directory Pane */}
          <SkillsDirectoryPane
            {...dirProps}
            className="hidden lg:flex w-64 xl:w-72 shrink-0"
          />

          {/* Mobile Slide-Over Directory Drawer */}
          {mobileDirOpen && (
            <div
              className="lg:hidden fixed inset-0 z-[65] bg-black/45 flex"
              onClick={() => setMobileDirOpen(false)}
            >
              <div
                className="w-72 max-w-[85vw] h-full flex flex-col"
                onClick={(e) => e.stopPropagation()}
              >
                <SkillsDirectoryPane
                  {...dirProps}
                  onCloseMobile={() => setMobileDirOpen(false)}
                  className="flex-1 w-full"
                />
              </div>
            </div>
          )}

          {/* Right Skills Detail Canvas */}
          <SkillsDetailCanvas
            tracks={tracks}
            trackLabelById={trackLabelById}
            activeTrackLabel={activeTrackLabel}
            visibleGroups={visibleGroups}
            selectedGroup={selectedGroup}
            onSelectGroup={handleSelectGroup}
            usageBySkillId={usageIndex.bySkillId}
            usageByGroupId={usageIndex.byGroupId}
            globalFilterQuery={dirFilter || globalSearchQuery}
            onRenameGroup={handleRenameGroup}
            onAssignGroupTrack={handleAssignGroupTrack}
            onTogglePinGroup={handleTogglePinGroup}
            onDeleteGroup={handleDeleteGroup}
            onSortGroupSkills={handleSortGroupSkills}
            onAddSkills={handleAddSkills}
            onRenameSkill={handleRenameSkill}
            onRemoveSkill={handleRemoveSkill}
            onOpenResume={onOpenResume}
            onOpenPresetMenu={() => setPresetOpen(true)}
            onOpenLevelUpImport={onOpenLevelUpImport}
            activeDrag={dnd.activeDrag}
            dropTarget={dnd.dropTarget}
            registerGroupOverviewRef={dnd.registerGroupOverviewRef}
            registerSkillChipRef={dnd.registerSkillChipRef}
            startGripPointerDown={dnd.startGripPointerDown}
            startTouchLongPress={dnd.startTouchLongPress}
          />
        </div>

        <SkillsDragGhost
          activeDrag={dnd.activeDrag}
          ghostRef={dnd.ghostRef}
          initialCoords={dnd.coordsRef.current}
        />
      </div>
    );
  },
);
BioSkillsWorkspace.displayName = "BioSkillsWorkspace";
