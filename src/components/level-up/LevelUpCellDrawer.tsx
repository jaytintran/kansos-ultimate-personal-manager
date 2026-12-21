import React, { useMemo, useState } from "react";
import { BookOpen, Repeat, Search, Trophy, X } from "lucide-react";
import {
  SKILL_LEVEL_LABELS,
  SKILL_STATUS_LABELS,
  type LevelUpFamily,
  type LevelUpSkillLevel,
  type LevelUpSkillNode,
} from "../../types/levelUp";
import { getSkillAccentColor, SkillRankEmblem } from "./SkillRankEmblem";

export function sortSkillsByPriority(
  skills: LevelUpSkillNode[],
  activeResourceCountBySkill: Map<string, number>,
): LevelUpSkillNode[] {
  const statusWeight = (status: LevelUpSkillNode["status"]) =>
    status === "leveling-up" ? 0 : status === "self-identity" ? 1 : 2;

  return [...skills].sort((a, b) => {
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

interface LevelUpCellDrawerProps {
  family: LevelUpFamily;
  domain: string;
  level: LevelUpSkillLevel;
  skills: LevelUpSkillNode[];
  activeResourceCountBySkill: Map<string, number>;
  onSelectSkill: (skillId: string) => void;
  onClose: () => void;
}

export const LevelUpCellDrawer: React.FC<LevelUpCellDrawerProps> = ({
  family,
  domain,
  level,
  skills,
  activeResourceCountBySkill,
  onSelectSkill,
  onClose,
}) => {
  const [query, setQuery] = useState("");

  const cellSkills = useMemo(() => {
    const scoped = skills.filter(
      (s) => s.family === family && s.domain === domain && s.level === level,
    );
    const sorted = sortSkillsByPriority(scoped, activeResourceCountBySkill);
    const q = query.trim().toLowerCase();
    if (!q) return sorted;
    return sorted.filter((s) => s.name.toLowerCase().includes(q));
  }, [skills, family, domain, level, activeResourceCountBySkill, query]);

  return (
    <div className="flex flex-col h-full min-h-0 overflow-hidden">
      <div
        className="px-4 py-3 border-b flex items-center justify-between gap-2 shrink-0"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <SkillRankEmblem level={level} status="leveling-up" size={18} />
          <div className="min-w-0">
            <div
              className="text-xs font-semibold truncate"
              style={{ color: "var(--text-primary)" }}
            >
              {domain} · {SKILL_LEVEL_LABELS[level]}
            </div>
            <div
              className="text-[10px] truncate tabular-nums"
              style={{ color: "var(--text-muted)" }}
            >
              {family} · {cellSkills.length}{" "}
              {cellSkills.length === 1 ? "skill" : "skills"}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1.5 rounded-md hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
          style={{ color: "var(--text-muted)" }}
          aria-label="Close cell drawer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div
        className="px-4 py-2.5 border-b shrink-0"
        style={{
          borderColor: "var(--border-subtle)",
          backgroundColor: "var(--bg-surface-subtle)",
        }}
      >
        <div className="relative">
          <Search
            className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
            style={{ color: "var(--text-muted)" }}
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter skills in this cell..."
            className="w-full h-8 pl-8 pr-3 rounded-lg border text-xs bg-transparent focus:outline-none focus:border-[var(--accent)]"
            style={{
              borderColor: "var(--border-subtle)",
              backgroundColor: "var(--bg-canvas)",
              color: "var(--text-primary)",
            }}
          />
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-1.5">
        {cellSkills.length === 0 ? (
          <div
            className="py-10 text-center text-xs"
            style={{ color: "var(--text-muted)" }}
          >
            No matching skills in this cell.
          </div>
        ) : (
          cellSkills.map((sk) => {
            const isLocked = sk.status === "locked";
            const resCount = activeResourceCountBySkill.get(sk.id) ?? 0;
            const powCount = sk.proofOfWork.length;
            const habitCount = (sk.linkedHabitIds ?? []).length;
            const edgeColor = getSkillAccentColor(sk.status);

            return (
              <button
                key={sk.id}
                type="button"
                onClick={() => onSelectSkill(sk.id)}
                className="w-full text-left rounded-lg border px-3 py-2 cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
                style={{
                  borderStyle: isLocked ? "dashed" : "solid",
                  borderColor: "var(--border-subtle)",
                  borderLeftWidth: isLocked ? 1 : 3,
                  borderLeftColor: isLocked ? "var(--border-strong)" : edgeColor,
                  backgroundColor: "var(--bg-canvas)",
                  opacity: isLocked ? 0.8 : 1,
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <SkillRankEmblem
                      level={sk.level}
                      status={sk.status}
                      size={16}
                    />
                    <span
                      className="text-xs font-semibold truncate"
                      style={{ color: "var(--text-primary)" }}
                    >
                      {sk.name}
                    </span>
                  </div>
                  <span
                    className="text-[10px] shrink-0"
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

                {(resCount > 0 || powCount > 0 || habitCount > 0) && (
                  <div
                    className="flex items-center gap-3 mt-1.5 pl-6 text-[10px] tabular-nums"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {resCount > 0 && (
                      <span className="inline-flex items-center gap-1">
                        <BookOpen className="w-3 h-3" />
                        {resCount}
                      </span>
                    )}
                    {powCount > 0 && (
                      <span className="inline-flex items-center gap-1">
                        <Trophy className="w-3 h-3" />
                        {powCount}
                      </span>
                    )}
                    {habitCount > 0 && (
                      <span className="inline-flex items-center gap-1">
                        <Repeat className="w-3 h-3" />
                        {habitCount}
                      </span>
                    )}
                  </div>
                )}
              </button>
            );
          })
        )}
      </div>
    </div>
  );
};
