import React, { useMemo, useState } from "react";
import { BookOpen, GitBranch, Plus, Trophy } from "lucide-react";
import {
  SKILL_LEVEL_LABELS,
  SKILL_STATUS_LABELS,
  type LevelUpSkillNode,
} from "../../types/levelUp";
import { getSkillLevelIndex } from "../../lib/levelUpUtils";
import { getSkillAccentColor, SkillRankEmblem } from "./SkillRankEmblem";
import type { SkillDensity, SkillGroupBy } from "./SkillTreeConstellationMap";

interface SkillTreeDocumentModeProps {
  skills: LevelUpSkillNode[];
  groupBy: SkillGroupBy;
  density: SkillDensity;
  showBadges: boolean;
  selectedSkillId: string | null;
  proofCountBySkill: Map<string, number>;
  resourceCountBySkill: Map<string, number>;
  onSelectSkill: (id: string) => void;
  onAddSkill?: (family?: string, domain?: string) => void;
}

function getGroupKey(sk: LevelUpSkillNode, groupBy: SkillGroupBy): string {
  if (groupBy === "family") return sk.family;
  if (groupBy === "status") return SKILL_STATUS_LABELS[sk.status];
  return sk.domain;
}

export const SkillTreeDocumentMode: React.FC<SkillTreeDocumentModeProps> = ({
  skills,
  groupBy,
  density,
  showBadges,
  selectedSkillId,
  proofCountBySkill,
  resourceCountBySkill,
  onSelectSkill,
  onAddSkill,
}) => {
  const groups = useMemo(() => {
    const map = new Map<string, LevelUpSkillNode[]>();
    for (const sk of skills) {
      const k = getGroupKey(sk, groupBy);
      const bucket = map.get(k);
      if (bucket) bucket.push(sk);
      else map.set(k, [sk]);
    }
    return Array.from(map.entries())
      .map(([key, items]) => ({
        key,
        items: items.slice().sort((a, b) => {
          const rankDiff = getSkillLevelIndex(b.level) - getSkillLevelIndex(a.level);
          if (rankDiff !== 0) return rankDiff;
          return a.name.localeCompare(b.name);
        }),
      }))
      .sort((a, b) => a.key.localeCompare(b.key));
  }, [skills, groupBy]);

  const [activeGroupKey, setActiveGroupKey] = useState<string>("all");
  const resolvedActiveKey =
    activeGroupKey !== "all" && groups.some((g) => g.key === activeGroupKey)
      ? activeGroupKey
      : "all";

  const visibleGroups =
    resolvedActiveKey === "all"
      ? groups
      : groups.filter((g) => g.key === resolvedActiveKey);

  return (
    <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
      {/* Left Chapter Sidebar (inspired by Compass Document View) */}
      <aside
        className="md:w-60 shrink-0 border-b md:border-b-0 md:border-r overflow-x-auto md:overflow-y-auto px-3 py-2.5 md:py-4 flex md:flex-col gap-1"
        style={{
          borderColor: "var(--border-subtle)",
          backgroundColor: "var(--bg-surface)",
        }}
      >
        <div
          className="hidden md:block px-2 pb-1.5 text-[10px] font-semibold uppercase tracking-wider"
          style={{ color: "var(--text-muted)" }}
        >
          Chapters · {groupBy}
        </div>
        <button
          type="button"
          onClick={() => setActiveGroupKey("all")}
          className="px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center justify-between gap-2 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          style={{
            backgroundColor:
              resolvedActiveKey === "all" ? "var(--accent-soft)" : "transparent",
            color:
              resolvedActiveKey === "all" ? "var(--accent)" : "var(--text-secondary)",
          }}
        >
          <span>All Sections</span>
          <span className="text-[10.5px] tabular-nums opacity-75">{skills.length}</span>
        </button>

        {groups.map((grp) => {
          const active = resolvedActiveKey === grp.key;
          return (
            <button
              key={grp.key}
              type="button"
              onClick={() => setActiveGroupKey(grp.key)}
              className="px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center justify-between gap-2 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              style={{
                backgroundColor: active ? "var(--accent-soft)" : "transparent",
                color: active ? "var(--accent)" : "var(--text-secondary)",
              }}
            >
              <span className="truncate">{grp.key}</span>
              <span className="text-[10.5px] tabular-nums opacity-75">{grp.items.length}</span>
            </button>
          );
        })}
      </aside>

      {/* Right Editorial Document Canvas */}
      <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 py-5 pb-24">
        <div className="w-full space-y-8">
          {visibleGroups.map((grp) => {
            const first = grp.items[0];
            const avg =
              grp.items.length > 0
                ? (
                    grp.items.reduce(
                      (acc, sk) => acc + getSkillLevelIndex(sk.level) + 1,
                      0,
                    ) / grp.items.length
                  ).toFixed(1)
                : "—";

            return (
              <section key={grp.key} className="space-y-3">
                <div
                  className="flex items-baseline justify-between gap-3 pb-2 border-b"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <div className="min-w-0">
                    <h3
                      className="font-display text-lg font-semibold tracking-tight truncate"
                      style={{ color: "var(--text-primary)" }}
                    >
                      {grp.key}
                    </h3>
                    <div
                      className="text-[11.5px] mt-0.5 flex items-center gap-2 tabular-nums"
                      style={{ color: "var(--text-muted)" }}
                    >
                      <span>{grp.items.length} skills</span>
                      <span aria-hidden="true">·</span>
                      <span>Avg rank {avg}/5</span>
                    </div>
                  </div>
                  {onAddSkill && (
                    <button
                      type="button"
                      onClick={() =>
                        onAddSkill(
                          groupBy === "family" ? grp.key : first?.family,
                          groupBy === "domain" ? grp.key : first?.domain,
                        )
                      }
                      className="h-7 px-2.5 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer hover:bg-[var(--bg-surface-hover)] shrink-0"
                      style={{
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-secondary)",
                        backgroundColor: "var(--bg-surface)",
                      }}
                    >
                      <Plus className="w-3 h-3" />
                      <span>Add</span>
                    </button>
                  )}
                </div>

                <div
                  className={
                    density === "compact"
                      ? "flex flex-wrap items-stretch gap-2"
                      : "grid grid-cols-[repeat(auto-fill,minmax(min(100%,260px),1fr))] gap-3"
                  }
                >
                  {grp.items.map((sk) => {
                    const isSelected = selectedSkillId === sk.id;
                    const accent = getSkillAccentColor(sk.status);
                    const proof = proofCountBySkill.get(sk.id) ?? 0;
                    const resCount = resourceCountBySkill.get(sk.id) ?? 0;
                    const hasBadges =
                      showBadges &&
                      (proof > 0 || resCount > 0 || sk.prerequisiteIds.length > 0);

                    return (
                      <article
                        key={sk.id}
                        onClick={() => onSelectSkill(sk.id)}
                        className={`rounded-xl border cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)] ${
                          density === "compact"
                            ? "w-fit max-w-full px-3 py-2"
                            : "h-full px-4 py-3 flex flex-col justify-center"
                        }`}
                        style={{
                          borderColor: isSelected
                            ? "var(--accent)"
                            : "var(--border-subtle)",
                          borderLeftWidth: 3,
                          borderLeftColor: accent,
                          backgroundColor: isSelected
                            ? "var(--bg-elevated)"
                            : "var(--bg-surface)",
                        }}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div
                            className={`flex items-start gap-2.5 min-w-0 ${
                              density === "compact" ? "" : "flex-1"
                            }`}
                          >
                            <div className="mt-0.5 shrink-0">
                              <SkillRankEmblem
                                level={sk.level}
                                status={sk.status}
                                size={density === "compact" ? 16 : 18}
                              />
                            </div>
                            <div className="min-w-0">
                              <h4
                                className={`${
                                  density === "compact" ? "text-xs" : "text-sm"
                                } font-semibold leading-snug`}
                                style={{ color: "var(--text-primary)" }}
                              >
                                {sk.name}
                              </h4>
                              <div
                                className={`${
                                  density === "compact" ? "text-[10.5px]" : "text-[11px]"
                                } mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5`}
                                style={{ color: "var(--text-muted)" }}
                              >
                                <span style={{ color: accent }}>
                                  {SKILL_STATUS_LABELS[sk.status]}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span>{SKILL_LEVEL_LABELS[sk.level]}</span>
                                {groupBy !== "family" && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span>{sk.family}</span>
                                  </>
                                )}
                                {groupBy !== "domain" && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span>{sk.domain}</span>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>

                          {hasBadges && (
                            <div
                              className="flex items-center gap-2 text-[11px] tabular-nums shrink-0 pl-1"
                              style={{ color: "var(--text-muted)" }}
                            >
                              {proof > 0 && (
                                <span
                                  className="inline-flex items-center gap-1"
                                  title="Proof of Work"
                                >
                                  <Trophy className="w-3 h-3" />
                                  {proof}
                                </span>
                              )}
                              {resCount > 0 && (
                                <span
                                  className="inline-flex items-center gap-1"
                                  title="Linked resources"
                                >
                                  <BookOpen className="w-3 h-3" />
                                  {resCount}
                                </span>
                              )}
                              {sk.prerequisiteIds.length > 0 && (
                                <span
                                  className="inline-flex items-center gap-1"
                                  title="Prerequisites"
                                >
                                  <GitBranch className="w-3 h-3" />
                                  {sk.prerequisiteIds.length}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
};
