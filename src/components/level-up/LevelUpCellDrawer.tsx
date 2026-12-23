import React, { useMemo, useState } from "react";
import {
  BookOpen,
  ChevronRight,
  GitBranch,
  Plus,
  Repeat,
  Search,
  Trophy,
  X,
} from "lucide-react";
import {
  SKILL_LEVEL_LABELS,
  SKILL_STATUS_LABELS,
  type LevelUpFamily,
  type LevelUpSkillLevel,
  type LevelUpSkillNode,
  type LevelUpSkillStatus,
} from "../../types/levelUp";
import {
  getSkillAccentColor,
  SKILL_LEVEL_ROMAN,
  SkillRankEmblem,
} from "./SkillRankEmblem";

export function sortSkillsByPriority(
  skills: LevelUpSkillNode[],
  activeResourceCountBySkill: Map<string, number>,
): LevelUpSkillNode[] {
  const statusWeight = (status: LevelUpSkillNode["status"]) =>
    status === "leveling-up" ? 0 : status === "self-identity" ? 1 : 2;

  return [...skills].sort((a, b) => {
    const ao = typeof a.sortOrder === "number" && Number.isFinite(a.sortOrder) ? a.sortOrder : null;
    const bo = typeof b.sortOrder === "number" && Number.isFinite(b.sortOrder) ? b.sortOrder : null;
    if (ao !== null && bo !== null && ao !== bo) return ao - bo;
    if (ao !== null && bo === null) return -1;
    if (ao === null && bo !== null) return 1;

    const sw = statusWeight(a.status) - statusWeight(b.status);
    if (sw !== 0) return sw;
    const ra = activeResourceCountBySkill.get(a.id) ?? 0;
    const rb = activeResourceCountBySkill.get(b.id) ?? 0;
    if (rb !== ra) return rb - ra;
    if (b.proofOfWork.length !== a.proofOfWork.length) {
      return b.proofOfWork.length - a.proofOfWork.length;
    }
    return a.name.localeCompare(b.name);
  });
}

type CellStatusFilter = "all" | LevelUpSkillStatus;

interface LevelUpCellDrawerProps {
  family: LevelUpFamily;
  domain: string;
  level: LevelUpSkillLevel;
  skills: LevelUpSkillNode[];
  activeResourceCountBySkill: Map<string, number>;
  onSelectSkill: (skillId: string) => void;
  onAddSkill?: () => void;
  onClose: () => void;
}

export const LevelUpCellDrawer: React.FC<LevelUpCellDrawerProps> = ({
  family,
  domain,
  level,
  skills,
  activeResourceCountBySkill,
  onSelectSkill,
  onAddSkill,
  onClose,
}) => {
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<CellStatusFilter>("all");

  const subSkillCounts = useMemo(() => {
    const valid = new Set(skills.map((s) => s.id));
    const counts = new Map<string, number>();
    for (const sk of skills) {
      const pid = sk.parentSkillId;
      if (!pid || pid === sk.id || !valid.has(pid)) continue;
      counts.set(pid, (counts.get(pid) ?? 0) + 1);
    }
    return counts;
  }, [skills]);

  const scopedSkills = useMemo(() => {
    const scoped = skills.filter(
      (s) => s.family === family && s.domain === domain && s.level === level,
    );
    return sortSkillsByPriority(scoped, activeResourceCountBySkill);
  }, [skills, family, domain, level, activeResourceCountBySkill]);

  const counts = useMemo(() => {
    let levelingUp = 0;
    let identity = 0;
    let locked = 0;
    for (const s of scopedSkills) {
      if (s.status === "leveling-up") levelingUp += 1;
      else if (s.status === "self-identity") identity += 1;
      else locked += 1;
    }
    return { all: scopedSkills.length, levelingUp, identity, locked };
  }, [scopedSkills]);

  const filteredSkills = useMemo(() => {
    const q = query.trim().toLowerCase();
    return scopedSkills.filter((s) => {
      if (statusFilter !== "all" && s.status !== statusFilter) return false;
      if (!q) return true;
      return s.name.toLowerCase().includes(q);
    });
  }, [scopedSkills, statusFilter, query]);

  const filterTabs: Array<{ id: CellStatusFilter; label: string; count: number }> = [
    { id: "all", label: "All", count: counts.all },
    { id: "leveling-up", label: "Leveling", count: counts.levelingUp },
    { id: "self-identity", label: "Identity", count: counts.identity },
    { id: "locked", label: "Locked", count: counts.locked },
  ];

  const hasFilters = query.trim().length > 0 || statusFilter !== "all";

  return (
    <div className="flex flex-col h-full min-h-0 overflow-hidden">
      {/* Elevated Sticky Header */}
      <div
        className="px-5 pt-4 pb-3.5 border-b shrink-0 space-y-3"
        style={{
          borderColor: "var(--border-subtle)",
          backgroundColor: "var(--bg-surface)",
        }}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div
              className="w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 mt-0.5"
              style={{
                borderColor: "var(--border-subtle)",
                backgroundColor: "var(--bg-canvas)",
              }}
            >
              <SkillRankEmblem level={level} status="leveling-up" size={20} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2
                  className="text-[16px] font-semibold leading-tight truncate"
                  style={{ color: "var(--text-primary)" }}
                >
                  {domain}
                </h2>
                <span
                  className="text-[11px] font-medium px-1.5 py-0.5 rounded-md tabular-nums"
                  style={{
                    backgroundColor: "var(--accent-soft)",
                    color: "var(--accent)",
                  }}
                >
                  Rank {SKILL_LEVEL_ROMAN[level]}
                </span>
              </div>
              <p
                className="text-xs mt-0.5 truncate tabular-nums"
                style={{ color: "var(--text-muted)" }}
              >
                {SKILL_LEVEL_LABELS[level]} · {family} · {counts.all}{" "}
                {counts.all === 1 ? "skill" : "skills"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {onAddSkill && (
              <button
                type="button"
                onClick={onAddSkill}
                className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1 cursor-pointer hover:bg-[var(--bg-surface-hover)] transition-colors"
                style={{
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
                title={`Add skill to ${family}`}
              >
                <Plus className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Add</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer transition-colors"
              style={{ color: "var(--text-muted)" }}
              aria-label="Close cell drawer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Search + Status Filter Strip */}
        <div className="space-y-2.5">
          <div className="relative">
            <Search
              className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              style={{ color: "var(--text-muted)" }}
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search skills in this cell..."
              className="w-full h-9 pl-8.5 pr-8 rounded-lg border text-xs bg-transparent focus:outline-none focus:border-[var(--accent)] transition-colors"
              style={{
                borderColor: "var(--border-subtle)",
                backgroundColor: "var(--bg-canvas)",
                color: "var(--text-primary)",
              }}
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                style={{ color: "var(--text-muted)" }}
                aria-label="Clear search"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          <div
            className="grid grid-cols-4 gap-1 p-1 rounded-lg border"
            style={{
              borderColor: "var(--border-subtle)",
              backgroundColor: "var(--bg-canvas)",
            }}
          >
            {filterTabs.map((tab) => {
              const active = statusFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className="h-7 px-1 rounded-md text-[11px] font-medium inline-flex items-center justify-center gap-1 cursor-pointer transition-colors"
                  style={{
                    backgroundColor: active ? "var(--bg-elevated)" : "transparent",
                    color: active ? "var(--text-primary)" : "var(--text-muted)",
                    boxShadow: active ? "var(--shadow-card)" : "none",
                  }}
                >
                  <span className="truncate">{tab.label}</span>
                  <span
                    className="text-[10px] tabular-nums"
                    style={{
                      color: active ? "var(--accent)" : "var(--text-muted)",
                      opacity: active ? 1 : 0.75,
                    }}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Scrollable Skills List */}
      <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-2">
        {filteredSkills.length === 0 ? (
          <div
            className="py-12 px-4 rounded-xl border border-dashed text-center space-y-2"
            style={{
              borderColor: "var(--border-subtle)",
              backgroundColor: "var(--bg-canvas)",
            }}
          >
            <p className="text-xs font-medium" style={{ color: "var(--text-secondary)" }}>
              {hasFilters
                ? "No skills match your current filter."
                : "No skills in this cell yet."}
            </p>
            {hasFilters ? (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  setStatusFilter("all");
                }}
                className="text-xs font-medium hover:underline cursor-pointer"
                style={{ color: "var(--accent)" }}
              >
                Clear filters
              </button>
            ) : (
              onAddSkill && (
                <button
                  type="button"
                  onClick={onAddSkill}
                  className="h-8 px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                  style={{
                    backgroundColor: "var(--accent)",
                    color: "var(--accent-fg)",
                  }}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add skill</span>
                </button>
              )
            )}
          </div>
        ) : (
          filteredSkills.map((sk) => {
            const isLocked = sk.status === "locked";
            const resCount = activeResourceCountBySkill.get(sk.id) ?? 0;
            const powCount = sk.proofOfWork.length;
            const habitCount = (sk.linkedHabitIds ?? []).length;
            const subSkillCount = subSkillCounts.get(sk.id) ?? 0;
            const edgeColor = getSkillAccentColor(sk.status);
            const hasMeta =
              resCount > 0 || powCount > 0 || habitCount > 0 || subSkillCount > 0;

            return (
              <button
                key={sk.id}
                type="button"
                onClick={() => onSelectSkill(sk.id)}
                className="w-full text-left rounded-xl border px-3.5 py-3 cursor-pointer transition-all hover:bg-[var(--bg-surface-hover)] hover:border-[var(--border-strong)] group flex items-center gap-3"
                style={{
                  borderStyle: isLocked ? "dashed" : "solid",
                  borderTopColor: "var(--border-subtle)",
                  borderRightColor: "var(--border-subtle)",
                  borderBottomColor: "var(--border-subtle)",
                  borderLeftWidth: isLocked ? 1 : 3,
                  borderLeftColor: isLocked ? "var(--border-strong)" : edgeColor,
                  backgroundColor: "var(--bg-canvas)",
                  opacity: isLocked ? 0.85 : 1,
                }}
              >
                <SkillRankEmblem
                  level={sk.level}
                  status={sk.status}
                  size={20}
                />

                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="text-[13px] font-semibold truncate"
                      style={{ color: "var(--text-primary)" }}
                    >
                      {sk.name}
                    </span>
                    <span
                      className="text-[10.5px] font-medium shrink-0"
                      style={{
                        color:
                          sk.status === "self-identity"
                            ? "var(--evergreen)"
                            : sk.status === "leveling-up"
                              ? "var(--accent)"
                              : "var(--text-muted)",
                      }}
                    >
                      {sk.status === "self-identity"
                        ? "Identity"
                        : SKILL_STATUS_LABELS[sk.status]}
                    </span>
                  </div>

                  {hasMeta && (
                    <div
                      className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] tabular-nums"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {resCount > 0 && (
                        <span className="inline-flex items-center gap-1">
                          <BookOpen className="w-3 h-3" />
                          <span>{resCount} active</span>
                        </span>
                      )}
                      {powCount > 0 && (
                        <span className="inline-flex items-center gap-1">
                          <Trophy className="w-3 h-3" />
                          <span>{powCount} proof</span>
                        </span>
                      )}
                      {habitCount > 0 && (
                        <span className="inline-flex items-center gap-1">
                          <Repeat className="w-3 h-3" />
                          <span>{habitCount}</span>
                        </span>
                      )}
                      {subSkillCount > 0 && (
                        <span className="inline-flex items-center gap-1" title="Sub-skills">
                          <GitBranch className="w-3 h-3" />
                          <span>{subSkillCount}</span>
                        </span>
                      )}
                    </div>
                  )}
                </div>

                <ChevronRight
                  className="w-4 h-4 shrink-0 transition-transform group-hover:translate-x-0.5"
                  style={{ color: "var(--text-muted)" }}
                />
              </button>
            );
          })
        )}
      </div>
    </div>
  );
};
