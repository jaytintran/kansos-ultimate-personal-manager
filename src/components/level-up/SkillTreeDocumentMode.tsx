import React, { useMemo, useState } from "react";
import {
  BookOpen,
  ChevronDown,
  ChevronRight,
  GitBranch,
  Plus,
  Trophy,
  X,
} from "lucide-react";
import {
  SKILL_LEVELS,
  SKILL_LEVEL_LABELS,
  SKILL_STATUS_LABELS,
  type LevelUpSkillLevel,
  type LevelUpSkillNode,
  type LevelUpSkillStatus,
} from "../../types/levelUp";
import { getSkillLevelIndex } from "../../lib/levelUpUtils";
import { getSkillAccentColor, SkillRankEmblem } from "./SkillRankEmblem";
import type { SkillDensity, SkillGroupBy } from "./SkillTreeConstellationMap";

export type SkillThenBy = "none" | SkillGroupBy | "level";

const STATUS_SORT_ORDER: Record<LevelUpSkillStatus, number> = {
  "leveling-up": 0,
  "self-identity": 1,
  locked: 2,
};

interface SkillTreeDocumentModeProps {
  skills: LevelUpSkillNode[];
  groupBy: SkillGroupBy;
  thenBy: SkillThenBy;
  density: SkillDensity;
  showBadges: boolean;
  selectedSkillId: string | null;
  proofCountBySkill: Map<string, number>;
  resourceCountBySkill: Map<string, number>;
  families?: string[];
  domainsByFamily?: Record<string, string[]>;
  activeFamilyFilter?: string;
  isFiltering?: boolean;
  onSelectSkill: (id: string) => void;
  onAddSkill?: (
    family?: string,
    domain?: string,
    level?: LevelUpSkillLevel,
    status?: LevelUpSkillStatus,
  ) => void;
  onAddDomain?: (family: string, domainName: string) => void;
}

function getGroupMeta(
  sk: LevelUpSkillNode,
  by: SkillGroupBy | "level",
): { rawKey: string; label: string } {
  if (by === "family") return { rawKey: sk.family, label: sk.family };
  if (by === "status") {
    return { rawKey: sk.status, label: SKILL_STATUS_LABELS[sk.status] };
  }
  if (by === "level") {
    return { rawKey: sk.level, label: SKILL_LEVEL_LABELS[sk.level] };
  }
  return { rawKey: sk.domain, label: sk.domain };
}

function sortSkillBucket(items: LevelUpSkillNode[]): LevelUpSkillNode[] {
  return items.slice().sort((a, b) => {
    const rankDiff = getSkillLevelIndex(b.level) - getSkillLevelIndex(a.level);
    if (rankDiff !== 0) return rankDiff;
    return a.name.localeCompare(b.name);
  });
}

function compareGroupEntries(
  by: SkillGroupBy | "level",
  a: { rawKey: string; label: string },
  b: { rawKey: string; label: string },
): number {
  if (by === "status") {
    return (
      (STATUS_SORT_ORDER[a.rawKey as LevelUpSkillStatus] ?? 99) -
      (STATUS_SORT_ORDER[b.rawKey as LevelUpSkillStatus] ?? 99)
    );
  }
  if (by === "level") {
    return (
      SKILL_LEVELS.indexOf(a.rawKey as LevelUpSkillLevel) -
      SKILL_LEVELS.indexOf(b.rawKey as LevelUpSkillLevel)
    );
  }
  return a.label.localeCompare(b.label);
}

export const SkillTreeDocumentMode: React.FC<SkillTreeDocumentModeProps> = ({
  skills,
  groupBy,
  thenBy,
  density,
  showBadges,
  selectedSkillId,
  proofCountBySkill,
  resourceCountBySkill,
  families = [],
  domainsByFamily = {},
  activeFamilyFilter = "all",
  isFiltering = false,
  onSelectSkill,
  onAddSkill,
  onAddDomain,
}) => {
  const effectiveThenBy: SkillThenBy = thenBy === groupBy ? "none" : thenBy;

  const groups = useMemo(() => {
    const map = new Map<
      string,
      { rawKey: string; label: string; items: LevelUpSkillNode[] }
    >();
    for (const sk of skills) {
      const meta = getGroupMeta(sk, groupBy);
      const bucket = map.get(meta.rawKey);
      if (bucket) bucket.items.push(sk);
      else map.set(meta.rawKey, { ...meta, items: [sk] });
    }
    if (!isFiltering && groupBy === "domain") {
      const scopeFamilies =
        activeFamilyFilter === "all" ? families : [activeFamilyFilter];
      for (const fam of scopeFamilies) {
        for (const dom of domainsByFamily[fam] ?? []) {
          if (!map.has(dom)) {
            map.set(dom, { rawKey: dom, label: dom, items: [] });
          }
        }
      }
    }
    return Array.from(map.values())
      .map((entry) => ({
        rawKey: entry.rawKey,
        key: entry.label,
        items: sortSkillBucket(entry.items),
      }))
      .sort((a, b) =>
        compareGroupEntries(
          groupBy,
          { rawKey: a.rawKey, label: a.key },
          { rawKey: b.rawKey, label: b.key },
        ),
      );
  }, [skills, groupBy, isFiltering, activeFamilyFilter, families, domainsByFamily]);

  const [activeGroupKey, setActiveGroupKey] = useState<string>("all");
  const [collapsedSubgroups, setCollapsedSubgroups] = useState<Set<string>>(
    () => new Set(),
  );
  const [addingDomainChapterKey, setAddingDomainChapterKey] = useState<string | null>(
    null,
  );
  const [newDomainName, setNewDomainName] = useState("");
  const [newDomainFamily, setNewDomainFamily] = useState("");

  const openAddDomain = (chapterKey: string, defaultFamily: string) => {
    setAddingDomainChapterKey(chapterKey);
    setNewDomainName("");
    setNewDomainFamily(defaultFamily);
  };

  const cancelAddDomain = () => {
    setAddingDomainChapterKey(null);
    setNewDomainName("");
  };

  const submitAddDomain = (e: React.FormEvent, fallbackFamily: string) => {
    e.preventDefault();
    const clean = newDomainName.trim();
    const targetFam = newDomainFamily || fallbackFamily;
    if (!clean || !targetFam || !onAddDomain) return;
    onAddDomain(targetFam, clean);
    cancelAddDomain();
  };

  const toggleSubgroup = (subId: string) => {
    setCollapsedSubgroups((prev) => {
      const next = new Set(prev);
      if (next.has(subId)) next.delete(subId);
      else next.add(subId);
      return next;
    });
  };

  const resolvedActiveKey =
    activeGroupKey !== "all" && groups.some((g) => g.rawKey === activeGroupKey)
      ? activeGroupKey
      : "all";

  const visibleGroups =
    resolvedActiveKey === "all"
      ? groups
      : groups.filter((g) => g.rawKey === resolvedActiveKey);

  const renderSkillCards = (items: LevelUpSkillNode[]) => (
    <div
      className={
        density === "compact"
          ? "flex flex-wrap items-stretch gap-2"
          : "grid grid-cols-[repeat(auto-fill,minmax(min(100%,260px),1fr))] gap-3"
      }
    >
      {items.map((sk) => {
        const isSelected = selectedSkillId === sk.id;
        const accent = getSkillAccentColor(sk.status);
        const proof = proofCountBySkill.get(sk.id) ?? 0;
        const resCount = resourceCountBySkill.get(sk.id) ?? 0;
        const hasBadges =
          showBadges &&
          (proof > 0 || resCount > 0 || sk.prerequisiteIds.length > 0);
        const showFamilyMeta =
          groupBy !== "family" && effectiveThenBy !== "family";
        const showDomainMeta =
          groupBy !== "domain" && effectiveThenBy !== "domain";
        const showStatusMeta =
          groupBy !== "status" && effectiveThenBy !== "status";
        const showLevelMeta = effectiveThenBy !== "level";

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
                  {(showStatusMeta ||
                    showLevelMeta ||
                    showFamilyMeta ||
                    showDomainMeta) && (
                    <div
                      className={`${
                        density === "compact" ? "text-[10.5px]" : "text-[11px]"
                      } mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5`}
                      style={{ color: "var(--text-muted)" }}
                    >
                      {showStatusMeta && (
                        <span style={{ color: accent }}>
                          {SKILL_STATUS_LABELS[sk.status]}
                        </span>
                      )}
                      {showLevelMeta && (
                        <>
                          {showStatusMeta && <span aria-hidden="true">·</span>}
                          <span>{SKILL_LEVEL_LABELS[sk.level]}</span>
                        </>
                      )}
                      {showFamilyMeta && (
                        <>
                          {(showStatusMeta || showLevelMeta) && (
                            <span aria-hidden="true">·</span>
                          )}
                          <span>{sk.family}</span>
                        </>
                      )}
                      {showDomainMeta && (
                        <>
                          {(showStatusMeta ||
                            showLevelMeta ||
                            showFamilyMeta) && (
                            <span aria-hidden="true">·</span>
                          )}
                          <span>{sk.domain}</span>
                        </>
                      )}
                    </div>
                  )}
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
  );

  return (
    <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
      {/* Left Chapter Sidebar */}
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
              resolvedActiveKey === "all"
                ? "var(--accent)"
                : "var(--text-secondary)",
          }}
        >
          <span>All Sections</span>
          <span className="text-[10.5px] tabular-nums opacity-75">
            {skills.length}
          </span>
        </button>

        {groups.map((grp) => {
          const active = resolvedActiveKey === grp.rawKey;
          return (
            <button
              key={grp.rawKey}
              type="button"
              onClick={() => setActiveGroupKey(grp.rawKey)}
              className="px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center justify-between gap-2 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              style={{
                backgroundColor: active ? "var(--accent-soft)" : "transparent",
                color: active ? "var(--accent)" : "var(--text-secondary)",
              }}
            >
              <span className="truncate">{grp.key}</span>
              <span className="text-[10.5px] tabular-nums opacity-75">
                {grp.items.length}
              </span>
            </button>
          );
        })}
      </aside>

      {/* Right Full-Width Document Canvas */}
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

            const subGroups =
              effectiveThenBy === "none"
                ? null
                : (() => {
                    const subMap = new Map<
                      string,
                      {
                        rawKey: string;
                        label: string;
                        items: LevelUpSkillNode[];
                      }
                    >();
                    for (const sk of grp.items) {
                      const meta = getGroupMeta(sk, effectiveThenBy);
                      const bucket = subMap.get(meta.rawKey);
                      if (bucket) bucket.items.push(sk);
                      else subMap.set(meta.rawKey, { ...meta, items: [sk] });
                    }
                    if (
                      !isFiltering &&
                      groupBy === "family" &&
                      effectiveThenBy === "domain"
                    ) {
                      for (const dom of domainsByFamily[grp.rawKey] ?? []) {
                        if (!subMap.has(dom)) {
                          subMap.set(dom, { rawKey: dom, label: dom, items: [] });
                        }
                      }
                    }
                    return Array.from(subMap.values())
                      .map((entry) => ({
                        rawKey: entry.rawKey,
                        label: entry.label,
                        items: sortSkillBucket(entry.items),
                      }))
                      .sort((a, b) =>
                        compareGroupEntries(effectiveThenBy, a, b),
                      );
                  })();

            const defaultChapterFamily =
              groupBy === "family"
                ? grp.rawKey
                : first?.family ??
                  (activeFamilyFilter !== "all" ? activeFamilyFilter : families[0] ?? "");
            const isAddingDomainHere = addingDomainChapterKey === grp.rawKey;

            return (
              <section key={grp.rawKey} className="space-y-3">
                <div
                  className="pb-2 border-b space-y-2"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <div className="flex items-baseline justify-between gap-3">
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
                    {onAddDomain && (
                      <button
                        type="button"
                        onClick={() =>
                          isAddingDomainHere
                            ? cancelAddDomain()
                            : openAddDomain(grp.rawKey, defaultChapterFamily)
                        }
                        className="h-7 px-2.5 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer hover:bg-[var(--bg-surface-hover)] shrink-0"
                        style={{
                          borderColor: isAddingDomainHere
                            ? "var(--accent)"
                            : "var(--border-subtle)",
                          color: isAddingDomainHere
                            ? "var(--accent)"
                            : "var(--text-secondary)",
                          backgroundColor: isAddingDomainHere
                            ? "var(--accent-soft)"
                            : "var(--bg-surface)",
                        }}
                      >
                        <Plus className="w-3 h-3" />
                        <span>Add Domain</span>
                      </button>
                    )}
                  </div>

                  {isAddingDomainHere && (
                    <form
                      onSubmit={(e) => submitAddDomain(e, defaultChapterFamily)}
                      className="flex flex-wrap items-center gap-2 pt-1"
                    >
                      <input
                        type="text"
                        autoFocus
                        value={newDomainName}
                        onChange={(e) => setNewDomainName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Escape") cancelAddDomain();
                        }}
                        placeholder="New domain name..."
                        className="h-7.5 flex-1 min-w-[180px] max-w-xs px-2.5 rounded-md border text-xs focus:outline-none focus:border-[var(--accent)]"
                        style={{
                          borderColor: "var(--border-strong)",
                          backgroundColor: "var(--bg-canvas)",
                          color: "var(--text-primary)",
                        }}
                      />
                      {groupBy !== "family" && families.length > 1 && (
                        <select
                          value={newDomainFamily || defaultChapterFamily}
                          onChange={(e) => setNewDomainFamily(e.target.value)}
                          className="h-7.5 px-2 rounded-md border text-xs focus:outline-none focus:border-[var(--accent)] cursor-pointer"
                          style={{
                            borderColor: "var(--border-subtle)",
                            backgroundColor: "var(--bg-surface)",
                            color: "var(--text-secondary)",
                          }}
                          aria-label="Target family for new domain"
                        >
                          {families.map((fam) => (
                            <option key={fam} value={fam}>
                              {fam}
                            </option>
                          ))}
                        </select>
                      )}
                      <button
                        type="submit"
                        disabled={!newDomainName.trim()}
                        className="h-7.5 px-3 rounded-md text-xs font-medium cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                        style={{
                          backgroundColor: "var(--accent)",
                          color: "var(--accent-fg)",
                        }}
                      >
                        Add
                      </button>
                      <button
                        type="button"
                        onClick={cancelAddDomain}
                        className="h-7.5 w-7.5 rounded-md border flex items-center justify-center cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                        style={{
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-muted)",
                          backgroundColor: "var(--bg-surface)",
                        }}
                        aria-label="Cancel add domain"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </form>
                  )}
                </div>

                {subGroups ? (
                  <div className="space-y-3">
                    {subGroups.map((sub) => {
                      const subId = `${groupBy}:${grp.rawKey}::${effectiveThenBy}:${sub.rawKey}`;
                      const isCollapsed = collapsedSubgroups.has(subId);
                      const subFirst = sub.items[0];
                      const statusAccent =
                        effectiveThenBy === "status"
                          ? getSkillAccentColor(
                              sub.rawKey as LevelUpSkillStatus,
                            )
                          : null;

                      return (
                        <div
                          key={subId}
                          className="rounded-xl border overflow-hidden"
                          style={{
                            borderColor: "var(--border-subtle)",
                            backgroundColor:
                              "color-mix(in srgb, var(--bg-surface) 45%, transparent)",
                          }}
                        >
                          <div
                            className="flex items-center justify-between gap-2 px-3 py-2 transition-colors hover:bg-[var(--bg-surface-hover)]"
                            style={{
                              borderBottomWidth: isCollapsed ? 0 : 1,
                              borderColor: "var(--border-subtle)",
                            }}
                          >
                            <button
                              type="button"
                              onClick={() => toggleSubgroup(subId)}
                              className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
                              aria-expanded={!isCollapsed}
                            >
                              {isCollapsed ? (
                                <ChevronRight
                                  className="w-3.5 h-3.5 shrink-0"
                                  style={{ color: "var(--text-muted)" }}
                                />
                              ) : (
                                <ChevronDown
                                  className="w-3.5 h-3.5 shrink-0"
                                  style={{ color: "var(--text-muted)" }}
                                />
                              )}
                              {statusAccent && (
                                <span
                                  className="w-2 h-2 rounded-full shrink-0"
                                  style={{ backgroundColor: statusAccent }}
                                />
                              )}
                              <span
                                className="text-xs font-semibold truncate"
                                style={{ color: "var(--text-primary)" }}
                              >
                                {sub.label}
                              </span>
                              <span
                                className="text-[11px] tabular-nums shrink-0"
                                style={{ color: "var(--text-muted)" }}
                              >
                                {sub.items.length}
                              </span>
                            </button>

                            {onAddSkill && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onAddSkill(
                                    groupBy === "family"
                                      ? grp.rawKey
                                      : effectiveThenBy === "family"
                                        ? sub.rawKey
                                        : subFirst?.family ?? first?.family,
                                    groupBy === "domain"
                                      ? grp.rawKey
                                      : effectiveThenBy === "domain"
                                        ? sub.rawKey
                                        : subFirst?.domain ?? first?.domain,
                                    effectiveThenBy === "level"
                                      ? (sub.rawKey as LevelUpSkillLevel)
                                      : undefined,
                                    groupBy === "status"
                                      ? (grp.rawKey as LevelUpSkillStatus)
                                      : effectiveThenBy === "status"
                                        ? (sub.rawKey as LevelUpSkillStatus)
                                        : undefined,
                                  );
                                }}
                                className="h-6.5 px-2 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer hover:bg-[var(--bg-surface)] shrink-0"
                                style={{
                                  borderColor: "var(--border-subtle)",
                                  color: "var(--text-secondary)",
                                  backgroundColor: "var(--bg-canvas)",
                                }}
                              >
                                <Plus className="w-3 h-3" />
                                <span>Add Skill</span>
                              </button>
                            )}
                          </div>

                          {!isCollapsed && (
                            <div className="p-3">
                              {sub.items.length > 0 ? (
                                renderSkillCards(sub.items)
                              ) : (
                                <p
                                  className="text-xs italic py-1"
                                  style={{ color: "var(--text-muted)" }}
                                >
                                  No skills yet.
                                </p>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : grp.items.length > 0 ? (
                  renderSkillCards(grp.items)
                ) : (
                  <div className="flex items-center gap-3 py-1">
                    <p
                      className="text-xs italic"
                      style={{ color: "var(--text-muted)" }}
                    >
                      No skills yet.
                    </p>
                    {onAddSkill && (
                      <button
                        type="button"
                        onClick={() =>
                          onAddSkill(
                            groupBy === "family"
                              ? grp.rawKey
                              : first?.family ?? (defaultChapterFamily || undefined),
                            groupBy === "domain" ? grp.rawKey : first?.domain,
                            undefined,
                            groupBy === "status"
                              ? (grp.rawKey as LevelUpSkillStatus)
                              : undefined,
                          )
                        }
                        className="h-6.5 px-2 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                        style={{
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-secondary)",
                          backgroundColor: "var(--bg-surface)",
                        }}
                      >
                        <Plus className="w-3 h-3" />
                        <span>Add Skill</span>
                      </button>
                    )}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
};

