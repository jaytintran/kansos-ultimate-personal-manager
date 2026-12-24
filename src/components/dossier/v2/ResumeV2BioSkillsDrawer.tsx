import React, { useMemo, useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronRight,
  Plus,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import type {
  BioSkillGroup,
  BioSkillToken,
  DossierBio,
  ResumeSection,
  ResumeSkillItem,
} from "../../../types/dossier";
import { DEFAULT_SKILL_TRACKS } from "../../../lib/dossierUtils";

interface ResumeV2BioSkillsDrawerProps {
  open: boolean;
  bio: DossierBio;
  skillsSection: ResumeSection | null;
  onClose: () => void;
  onToggleSkill: (token: BioSkillToken, group: BioSkillGroup) => void;
  onSlotSkillGroup: (group: BioSkillGroup) => void;
  onUnslotSkillGroup: (group: BioSkillGroup) => void;
  onSlotSkillGroups: (groups: BioSkillGroup[]) => void;
  onUnslotSkillGroups: (groups: BioSkillGroup[]) => void;
  onAddCustomSkill: (name: string, category?: string) => void;
}

/**
 * Full-height Bio Skills Import drawer that stays beside the live resume paper.
 * Supports track filtering, Unused-only filtering, one-click track & group toggles,
 * and individual skill chip toggles.
 */
export const ResumeV2BioSkillsDrawer: React.FC<ResumeV2BioSkillsDrawerProps> = ({
  open,
  bio,
  skillsSection,
  onClose,
  onToggleSkill,
  onSlotSkillGroup,
  onUnslotSkillGroup,
  onSlotSkillGroups,
  onUnslotSkillGroups,
  onAddCustomSkill,
}) => {
  const [selectedTrack, setSelectedTrack] = useState<string>("all");
  const [query, setQuery] = useState("");
  const [unusedOnly, setUnusedOnly] = useState(false);
  const [expandedGroupIds, setExpandedGroupIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [customName, setCustomName] = useState("");
  const [customCategory, setCustomCategory] = useState("General");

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

  const slottedBioIds = useMemo(() => {
    const set = new Set<string>();
    for (const raw of skillsSection?.items ?? []) {
      const sk = raw as ResumeSkillItem;
      if (sk.bioSourceId) set.add(sk.bioSourceId);
    }
    return set;
  }, [skillsSection]);

  const q = query.trim().toLowerCase();

  const filteredGroups = useMemo(() => {
    return bio.skillGroups.filter((grp) => {
      if (selectedTrack === "unassigned") {
        if (grp.trackId && trackLabelById.has(grp.trackId)) return false;
      } else if (selectedTrack !== "all") {
        if (grp.trackId !== selectedTrack) return false;
      }
      if (unusedOnly) {
        const hasUnused = grp.skills.some((t) => !slottedBioIds.has(t.id));
        if (!hasUnused) return false;
      }
      if (!q) return true;
      return (
        grp.category.toLowerCase().includes(q) ||
        grp.skills.some((t) => t.name.toLowerCase().includes(q))
      );
    });
  }, [bio.skillGroups, selectedTrack, trackLabelById, unusedOnly, slottedBioIds, q]);

  if (!open) return null;

  const totalFilteredSkills = filteredGroups.reduce(
    (sum, g) => sum + g.skills.length,
    0,
  );
  const slottedFilteredSkills = filteredGroups.reduce(
    (sum, g) => sum + g.skills.filter((t) => slottedBioIds.has(t.id)).length,
    0,
  );
  const allFilteredSlotted =
    totalFilteredSkills > 0 && slottedFilteredSkills === totalFilteredSkills;

  const toggleExpanded = (groupId: string) => {
    setExpandedGroupIds((prev) => {
      const next = new Set(prev);
      if (next.has(groupId)) next.delete(groupId);
      else next.add(groupId);
      return next;
    });
  };

  const handleAddCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = customName.trim();
    if (!clean) return;
    onAddCustomSkill(clean, customCategory.trim() || "General");
    setCustomName("");
  };

  return (
    <div className="fixed inset-0 z-50 flex">
      {/* Subtle scrim so the live resume stays visible behind */}
      <div
        className="flex-1 bg-black/25 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        className="order-first w-[440px] max-w-[92vw] h-full border-r shadow-2xl flex flex-col overflow-hidden"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
        }}
      >
        {/* Header */}
        <div
          className="shrink-0 px-4 py-3 border-b flex items-center justify-between gap-2"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-sm font-semibold">
              <Sparkles
                className="w-4 h-4 shrink-0"
                style={{ color: "var(--accent)" }}
              />
              <span className="truncate">Import Skills from Bio</span>
            </div>
            <p
              className="text-[11px] tabular-nums"
              style={{ color: "var(--text-muted)" }}
            >
              {slottedBioIds.size} skill{slottedBioIds.size === 1 ? "" : "s"}{" "}
              currently on this resume
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="h-8 w-8 rounded-lg flex items-center justify-center cursor-pointer hover:bg-[var(--bg-surface-hover)]"
            style={{ color: "var(--text-muted)" }}
            aria-label="Close drawer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Search + Filters */}
        <div
          className="shrink-0 px-4 py-3 border-b space-y-2.5"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div
            className="h-9 px-2.5 rounded-lg border flex items-center gap-2"
            style={{
              backgroundColor: "var(--bg-canvas)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <Search
              className="w-3.5 h-3.5 shrink-0"
              style={{ color: "var(--text-muted)" }}
            />
            <input
              type="text"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search skill groups or chips..."
              className="w-full bg-transparent text-xs focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                className="cursor-pointer"
                style={{ color: "var(--text-muted)" }}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {[
              { id: "all", label: "All Tracks" },
              ...tracks.map((tr) => ({ id: tr.id, label: tr.label })),
              { id: "unassigned", label: "Unassigned" },
            ].map((item) => {
              const active = selectedTrack === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedTrack(item.id)}
                  className="h-7 px-2.5 rounded-lg text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                  style={{
                    backgroundColor: active
                      ? "var(--accent-soft)"
                      : "var(--bg-canvas)",
                    color: active ? "var(--accent)" : "var(--text-secondary)",
                  }}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between gap-2 pt-0.5">
            <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={unusedOnly}
                onChange={(e) => setUnusedOnly(e.target.checked)}
                className="accent-[var(--accent)]"
              />
              <span style={{ color: "var(--text-secondary)" }}>
                Unused only
              </span>
            </label>

            {filteredGroups.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  if (allFilteredSlotted) {
                    onUnslotSkillGroups(filteredGroups);
                  } else {
                    onSlotSkillGroups(filteredGroups);
                  }
                }}
                className="h-7 px-2.5 rounded-lg text-[11px] font-medium cursor-pointer transition-colors"
                style={{
                  backgroundColor: allFilteredSlotted
                    ? "var(--bg-canvas)"
                    : "var(--accent)",
                  color: allFilteredSlotted
                    ? "var(--text-primary)"
                    : "var(--accent-fg)",
                }}
              >
                {allFilteredSlotted
                  ? "Remove shown track"
                  : `Add all shown (${totalFilteredSkills - slottedFilteredSkills})`}
              </button>
            )}
          </div>
        </div>

        {/* Groups & Chips List */}
        <div
          className="flex-1 min-h-0 overflow-y-auto divide-y"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          {filteredGroups.length === 0 ? (
            <div
              className="py-12 px-4 text-center text-xs"
              style={{ color: "var(--text-muted)" }}
            >
              No matching skill groups found.
            </div>
          ) : (
            filteredGroups.map((grp) => {
              const slottedCount = grp.skills.filter((t) =>
                slottedBioIds.has(t.id),
              ).length;
              const allSlotted =
                grp.skills.length > 0 && slottedCount === grp.skills.length;
              const expanded = expandedGroupIds.has(grp.id) || Boolean(q);
              const trLabel = grp.trackId
                ? trackLabelById.get(grp.trackId)
                : undefined;

              return (
                <div
                  key={grp.id}
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <div className="px-4 py-2.5 flex items-center gap-2 hover:bg-[var(--bg-surface-hover)] transition-colors">
                    <button
                      type="button"
                      onClick={() => toggleExpanded(grp.id)}
                      className="flex-1 min-w-0 flex items-center gap-2 text-left cursor-pointer"
                    >
                      {expanded ? (
                        <ChevronDown
                          className="w-3.5 h-3.5 shrink-0"
                          style={{ color: "var(--text-muted)" }}
                        />
                      ) : (
                        <ChevronRight
                          className="w-3.5 h-3.5 shrink-0"
                          style={{ color: "var(--text-muted)" }}
                        />
                      )}
                      <div className="min-w-0">
                        <div className="text-xs font-semibold truncate">
                          {grp.category || "Untitled Group"}
                        </div>
                        <div
                          className="text-[11px] tabular-nums truncate"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {slottedCount}/{grp.skills.length} added
                          {trLabel ? ` · ${trLabel}` : ""}
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        allSlotted
                          ? onUnslotSkillGroup(grp)
                          : onSlotSkillGroup(grp)
                      }
                      className="h-7 px-2.5 rounded-lg text-[11px] font-medium shrink-0 cursor-pointer transition-colors"
                      style={{
                        backgroundColor: allSlotted
                          ? "var(--accent-soft)"
                          : "var(--bg-canvas)",
                        color: allSlotted
                          ? "var(--accent)"
                          : "var(--text-primary)",
                      }}
                    >
                      {allSlotted ? "Added ✓" : "Add group"}
                    </button>
                  </div>

                  {expanded && (
                    <div className="px-4 pb-3 pl-9 flex flex-wrap gap-1.5">
                      {grp.skills
                        .filter(
                          (tok) =>
                            (!unusedOnly || !slottedBioIds.has(tok.id)) &&
                            (!q ||
                              tok.name.toLowerCase().includes(q) ||
                              grp.category.toLowerCase().includes(q)),
                        )
                        .map((tok) => {
                          const isAdded = slottedBioIds.has(tok.id);
                          return (
                            <button
                              key={tok.id}
                              type="button"
                              onClick={() => onToggleSkill(tok, grp)}
                              className="h-7 px-2.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer transition-colors"
                              style={{
                                backgroundColor: isAdded
                                  ? "var(--accent-soft)"
                                  : "var(--bg-canvas)",
                                borderColor: isAdded
                                  ? "var(--accent)"
                                  : "var(--border-subtle)",
                                color: isAdded
                                  ? "var(--accent)"
                                  : "var(--text-primary)",
                              }}
                            >
                              {isAdded && <Check className="w-3 h-3" />}
                              <span>{tok.name}</span>
                            </button>
                          );
                        })}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Quick Custom Skill Footer */}
        <form
          onSubmit={handleAddCustom}
          className="shrink-0 p-3 border-t flex items-center gap-1.5"
          style={{
            borderColor: "var(--border-subtle)",
            backgroundColor: "var(--bg-surface-subtle)",
          }}
        >
          <input
            type="text"
            value={customName}
            onChange={(e) => setCustomName(e.target.value)}
            placeholder="Add one-off skill..."
            className="flex-1 h-8 px-2.5 rounded-lg border text-xs bg-transparent focus:outline-none focus:border-[var(--accent)]"
            style={{
              borderColor: "var(--border-subtle)",
              backgroundColor: "var(--bg-surface)",
            }}
          />
          <input
            type="text"
            value={customCategory}
            onChange={(e) => setCustomCategory(e.target.value)}
            placeholder="Category"
            className="w-24 h-8 px-2 rounded-lg border text-xs bg-transparent focus:outline-none focus:border-[var(--accent)]"
            style={{
              borderColor: "var(--border-subtle)",
              backgroundColor: "var(--bg-surface)",
            }}
          />
          <button
            type="submit"
            className="h-8 px-2.5 rounded-lg text-xs font-medium inline-flex items-center gap-1 cursor-pointer shrink-0"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-fg)",
            }}
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </form>
      </aside>
    </div>
  );
};
