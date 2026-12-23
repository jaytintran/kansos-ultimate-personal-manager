import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  BookOpen,
  FileText,
  GitBranch,
  LayoutGrid,
  Network,
  Plus,
  Search,
  SlidersHorizontal,
  Table2,
  Trophy,
  X,
} from "lucide-react";
import {
  SKILL_LEVELS,
  SKILL_LEVEL_LABELS,
  SKILL_STATUS_LABELS,
  type LevelUpConfig,
  type LevelUpFamily,
  type LevelUpResource,
  type LevelUpSkillLevel,
  type LevelUpSkillNode,
  type LevelUpSkillStatus,
} from "../../types/levelUp";
import { getAllLevelUpFamilies, getSkillLevelIndex } from "../../lib/levelUpUtils";
import {
  getSkillAccentColor,
  SKILL_LEVEL_ROMAN,
  SKILL_LEVEL_SHORT,
  SkillRankEmblem,
} from "./SkillRankEmblem";
import { sortSkillsByPriority } from "./LevelUpCellDrawer";
import {
  SkillTreeConstellationMap,
  type SkillDensity,
  type SkillGroupBy,
} from "./SkillTreeConstellationMap";
import {
  SkillTreeDocumentMode,
  type SkillThenBy,
} from "./SkillTreeDocumentMode";

type SkillViewMode = "matrix" | "cards" | "constellation" | "document";

interface SkillDisplayPrefs {
  viewMode: SkillViewMode;
  density: SkillDensity;
  showBadges: boolean;
  groupBy: SkillGroupBy;
  thenBy: SkillThenBy;
}

const DISPLAY_PREFS_KEY = "kanso_skilltree_display_v1";
const DEFAULT_DISPLAY_PREFS: SkillDisplayPrefs = {
  viewMode: "matrix",
  density: "compact",
  showBadges: true,
  groupBy: "domain",
  thenBy: "none",
};

function loadDisplayPrefs(): SkillDisplayPrefs {
  try {
    const raw = window.localStorage.getItem(DISPLAY_PREFS_KEY);
    if (!raw) return DEFAULT_DISPLAY_PREFS;
    const parsed = JSON.parse(raw) as Partial<SkillDisplayPrefs>;
    const viewMode: SkillViewMode =
      parsed.viewMode === "matrix" ||
      parsed.viewMode === "cards" ||
      parsed.viewMode === "constellation" ||
      parsed.viewMode === "document"
        ? parsed.viewMode
        : "matrix";
    const density: SkillDensity =
      parsed.density === "compact" || parsed.density === "comfortable"
        ? parsed.density
        : "compact";
    const groupBy: SkillGroupBy =
      parsed.groupBy === "domain" ||
      parsed.groupBy === "family" ||
      parsed.groupBy === "status"
        ? parsed.groupBy
        : "domain";
    const thenBy: SkillThenBy =
      parsed.thenBy === "none" ||
      parsed.thenBy === "domain" ||
      parsed.thenBy === "family" ||
      parsed.thenBy === "status" ||
      parsed.thenBy === "level"
        ? parsed.thenBy
        : "none";
    return {
      viewMode,
      density,
      showBadges: typeof parsed.showBadges === "boolean" ? parsed.showBadges : true,
      groupBy,
      thenBy: thenBy === groupBy ? "none" : thenBy,
    };
  } catch {
    return DEFAULT_DISPLAY_PREFS;
  }
}

const CELL_VISIBLE_CAP = 6;

interface SkillTreeViewProps {
  skills: LevelUpSkillNode[];
  resources: LevelUpResource[];
  config: LevelUpConfig;
  selectedSkillId: string | null;
  activeFamilyFilter: "all" | LevelUpFamily;
  onFamilyFilterChange: (next: "all" | LevelUpFamily) => void;
  onSelectSkill: (id: string) => void;
  onOpenCell?: (cell: {
    family: LevelUpFamily;
    domain: string;
    level: LevelUpSkillLevel;
  }) => void;
  onMoveSkill?: (
    skillId: string,
    patch: { level: LevelUpSkillLevel; domain: string; family: LevelUpFamily },
  ) => void;
  onAddSkill: (
    family?: LevelUpFamily,
    domain?: string,
    level?: LevelUpSkillLevel,
    status?: LevelUpSkillStatus,
  ) => void;
  onAddDomain?: (family: LevelUpFamily, domainName: string) => void;
  onCreateFamily?: () => void;
  families?: LevelUpFamily[];
}

interface SwimlaneRow {
  key: string;
  family: LevelUpFamily;
  domain: string;
  showFamilyDivider: boolean;
  skills: LevelUpSkillNode[];
}

export const SkillTreeView: React.FC<SkillTreeViewProps> = ({
  skills,
  resources,
  config,
  selectedSkillId,
  activeFamilyFilter,
  onFamilyFilterChange,
  onSelectSkill,
  onOpenCell,
  onMoveSkill,
  onAddSkill,
  onAddDomain,
  onCreateFamily,
  families: familiesProp,
}) => {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | LevelUpSkillStatus>("all");
  const [dragSkillId, setDragSkillId] = useState<string | null>(null);
  const [dropCellKey, setDropCellKey] = useState<string | null>(null);
  const [focusedDomain, setFocusedDomain] = useState<{
    family: LevelUpFamily;
    domain: string;
  } | null>(null);
  const [displayPrefs, setDisplayPrefs] = useState<SkillDisplayPrefs>(loadDisplayPrefs);
  const [displayOpen, setDisplayOpen] = useState(false);
  const displayRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(DISPLAY_PREFS_KEY, JSON.stringify(displayPrefs));
    } catch {
      // Ignore quota errors
    }
  }, [displayPrefs]);

  useEffect(() => {
    if (!displayOpen) return;
    const onDown = (e: MouseEvent) => {
      if (displayRef.current && !displayRef.current.contains(e.target as Node)) {
        setDisplayOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDisplayOpen(false);
    };
    window.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [displayOpen]);

  const updateDisplay = (patch: Partial<SkillDisplayPrefs>) => {
    setDisplayPrefs((prev) => ({ ...prev, ...patch }));
  };

  const families = useMemo(
    () => familiesProp ?? getAllLevelUpFamilies(config, skills, resources),
    [familiesProp, config, skills, resources],
  );

  const familyCounts = useMemo(() => {
    const map = new Map<LevelUpFamily, number>();
    for (const fam of families) map.set(fam, 0);
    for (const sk of skills) {
      map.set(sk.family, (map.get(sk.family) ?? 0) + 1);
    }
    return map;
  }, [families, skills]);

  const activeResourceCountBySkill = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of resources) {
      if (r.status !== "active") continue;
      for (const sid of r.skillIds) {
        map.set(sid, (map.get(sid) ?? 0) + 1);
      }
    }
    return map;
  }, [resources]);

  const allLinkedResourceCountBySkill = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of resources) {
      if (r.status === "dropped") continue;
      for (const sid of r.skillIds) {
        map.set(sid, (map.get(sid) ?? 0) + 1);
      }
    }
    return map;
  }, [resources]);

  const proofCountBySkill = useMemo(() => {
    const map = new Map<string, number>();
    for (const sk of skills) {
      map.set(sk.id, sk.proofOfWork.length);
    }
    return map;
  }, [skills]);

  const scopeSkills = useMemo(() => {
    if (focusedDomain) {
      return skills.filter(
        (s) =>
          s.family === focusedDomain.family &&
          s.domain === focusedDomain.domain,
      );
    }
    return activeFamilyFilter === "all"
      ? skills
      : skills.filter((s) => s.family === activeFamilyFilter);
  }, [skills, activeFamilyFilter, focusedDomain]);

  const filteredSkills = useMemo(() => {
    const q = search.trim().toLowerCase();
    return scopeSkills.filter((sk) => {
      if (statusFilter !== "all" && sk.status !== statusFilter) return false;
      if (!q) return true;
      return (
        sk.name.toLowerCase().includes(q) ||
        sk.domain.toLowerCase().includes(q) ||
        sk.family.toLowerCase().includes(q)
      );
    });
  }, [scopeSkills, search, statusFilter]);

  const overview = useMemo(() => {
    const total = scopeSkills.length;
    let locked = 0;
    let leveling = 0;
    let identity = 0;
    let proofTotal = 0;
    let resourceLinks = 0;
    let levelSum = 0;

    for (const sk of scopeSkills) {
      if (sk.status === "locked") locked += 1;
      else if (sk.status === "leveling-up") leveling += 1;
      else identity += 1;
      proofTotal += sk.proofOfWork.length;
      resourceLinks += allLinkedResourceCountBySkill.get(sk.id) ?? 0;
      levelSum += getSkillLevelIndex(sk.level);
    }

    const avgIdx = total > 0 ? Math.round(levelSum / total) : 0;
    const avgLevel: LevelUpSkillLevel = SKILL_LEVELS[avgIdx] ?? "novice";
    const avgLabel = SKILL_LEVEL_LABELS[avgLevel];

    return {
      total,
      locked,
      leveling,
      identity,
      proofTotal,
      resourceLinks,
      avgLevel,
      avgLabel,
      avgScore: total > 0 ? (levelSum / total + 1).toFixed(1) : "—",
    };
  }, [scopeSkills, allLinkedResourceCountBySkill]);

  const columnCounts = useMemo(() => {
    const counts: Record<LevelUpSkillLevel, number> = {
      novice: 0,
      "power-user": 0,
      competent: 0,
      proficient: 0,
      "automated-expert": 0,
    };
    for (const sk of filteredSkills) {
      counts[sk.level] += 1;
    }
    return counts;
  }, [filteredSkills]);

  const swimlanes = useMemo<SwimlaneRow[]>(() => {
    const familiesToShow =
      activeFamilyFilter === "all" ? [...families] : [activeFamilyFilter];
    const rows: SwimlaneRow[] = [];

    for (const fam of familiesToShow) {
      const famFiltered = filteredSkills.filter((s) => s.family === fam);
      const configuredDomains = config.domainsByFamily[fam] ?? [];
      const domainOrder: string[] = [];
      const seen = new Set<string>();

      for (const d of configuredDomains) {
        if (!seen.has(d)) {
          seen.add(d);
          domainOrder.push(d);
        }
      }
      for (const sk of famFiltered) {
        if (!seen.has(sk.domain)) {
          seen.add(sk.domain);
          domainOrder.push(sk.domain);
        }
      }

      const isFiltering = Boolean(search.trim()) || statusFilter !== "all";
      let firstForFamily = true;

      for (const domain of domainOrder) {
        const laneSkills = famFiltered.filter((s) => s.domain === domain);
        if (laneSkills.length === 0 && isFiltering) continue;
        if (activeFamilyFilter === "all" && laneSkills.length === 0) continue;

        rows.push({
          key: `${fam}::${domain}`,
          family: fam,
          domain,
          showFamilyDivider: activeFamilyFilter === "all" && firstForFamily,
          skills: laneSkills,
        });
        firstForFamily = false;
      }
    }

    return rows;
  }, [filteredSkills, activeFamilyFilter, families, config.domainsByFamily, search, statusFilter]);

  const handleDragStart = (e: React.DragEvent, skillId: string) => {
    setDragSkillId(skillId);
    e.dataTransfer.setData("text/plain", skillId);
    e.dataTransfer.effectAllowed = "move";
  };

  const handleDragEnd = () => {
    setDragSkillId(null);
    setDropCellKey(null);
  };

  const handleDropCell = (
    e: React.DragEvent,
    family: LevelUpFamily,
    domain: string,
    level: LevelUpSkillLevel,
  ) => {
    e.preventDefault();
    const skillId = dragSkillId || e.dataTransfer.getData("text/plain");
    setDragSkillId(null);
    setDropCellKey(null);
    if (!skillId || !onMoveSkill) return;
    const target = skills.find((s) => s.id === skillId);
    if (!target) return;
    if (
      target.level === level &&
      target.domain === domain &&
      target.family === family
    ) {
      return;
    }
    onMoveSkill(skillId, { level, domain, family });
  };

  const renderSkillChip = (sk: LevelUpSkillNode) => {
    const selected = selectedSkillId === sk.id;
    const isDragging = dragSkillId === sk.id;
    const isLocked = sk.status === "locked";
    const edgeColor = getSkillAccentColor(sk.status);
    const proofCount = sk.proofOfWork.length;
    const resCount = allLinkedResourceCountBySkill.get(sk.id) ?? 0;
    const isComfortable = displayPrefs.density === "comfortable";

    return (
      <button
        key={sk.id}
        type="button"
        draggable={Boolean(onMoveSkill)}
        onDragStart={(e) => handleDragStart(e, sk.id)}
        onDragEnd={handleDragEnd}
        onClick={() => onSelectSkill(sk.id)}
        className={`w-full text-left rounded-md border cursor-pointer transition-all flex items-center gap-1.5 overflow-hidden hover:bg-[var(--bg-surface-hover)] ${
          isComfortable ? "px-2.5 py-2" : "px-2 py-1.5"
        }`}
        style={{
          borderStyle: isLocked ? "dashed" : "solid",
          borderTopColor: selected
            ? "var(--accent)"
            : sk.status === "self-identity"
              ? "var(--evergreen)"
              : "var(--border-subtle)",
          borderRightColor: selected
            ? "var(--accent)"
            : sk.status === "self-identity"
              ? "var(--evergreen)"
              : "var(--border-subtle)",
          borderBottomColor: selected
            ? "var(--accent)"
            : sk.status === "self-identity"
              ? "var(--evergreen)"
              : "var(--border-subtle)",
          borderLeftWidth: isLocked ? 1 : 3,
          borderLeftColor: isLocked ? "var(--border-strong)" : edgeColor,
          backgroundColor: selected ? "var(--bg-elevated)" : "var(--bg-surface)",
          boxShadow: selected ? "var(--shadow-popover)" : "none",
          opacity: isDragging ? 0.45 : isLocked ? 0.78 : 1,
        }}
        title={`${sk.name} · ${SKILL_STATUS_LABELS[sk.status]} · ${SKILL_LEVEL_LABELS[sk.level]}`}
      >
        <SkillRankEmblem
          level={sk.level}
          status={sk.status}
          size={isComfortable ? 16 : 14}
        />
        <span
          className={`${isComfortable ? "text-xs" : "text-[11px]"} font-medium leading-tight truncate flex-1`}
          style={{
            color: isLocked ? "var(--text-secondary)" : "var(--text-primary)",
          }}
        >
          {sk.name}
        </span>
        {displayPrefs.showBadges && (proofCount > 0 || resCount > 0 || sk.prerequisiteIds.length > 0) && (
          <span
            className="text-[9.5px] tabular-nums shrink-0 flex items-center gap-1"
            style={{ color: "var(--text-muted)" }}
          >
            {proofCount > 0 && (
              <span className="inline-flex items-center gap-0.5" title="Proof of Work">
                <Trophy className="w-2.5 h-2.5" />
                {proofCount}
              </span>
            )}
            {resCount > 0 && (
              <span className="inline-flex items-center gap-0.5" title="Linked resources">
                <BookOpen className="w-2.5 h-2.5" />
                {resCount}
              </span>
            )}
            {sk.prerequisiteIds.length > 0 && (
              <span className="inline-flex items-center gap-0.5" title="Prerequisites">
                <GitBranch className="w-2.5 h-2.5" />
                {sk.prerequisiteIds.length}
              </span>
            )}
          </span>
        )}
      </button>
    );
  };

  const cardGroups = useMemo(() => {
    const map = new Map<string, LevelUpSkillNode[]>();
    for (const sk of filteredSkills) {
      const k =
        displayPrefs.groupBy === "family"
          ? sk.family
          : displayPrefs.groupBy === "status"
            ? SKILL_STATUS_LABELS[sk.status]
            : sk.domain;
      const list = map.get(k);
      if (list) list.push(sk);
      else map.set(k, [sk]);
    }
    return Array.from(map.entries())
      .map(([key, items]) => ({
        key,
        items: sortSkillsByPriority(items, activeResourceCountBySkill),
      }))
      .sort((a, b) => a.key.localeCompare(b.key));
  }, [filteredSkills, displayPrefs.groupBy, activeResourceCountBySkill]);

  const activeScopeTotalSafe = overview.total || 1;
  const lockedPct = (overview.locked / activeScopeTotalSafe) * 100;
  const levelingPct = (overview.leveling / activeScopeTotalSafe) * 100;
  const identityPct = (overview.identity / activeScopeTotalSafe) * 100;

  return (
    <div
      className="flex flex-col flex-1 h-full min-h-0 overflow-hidden"
      style={{ backgroundColor: "var(--bg-canvas)" }}
    >
      {/* 1. Switchable Family Tabs Strip (or Focused Domain Header) */}
      {focusedDomain ? (
        <div
          className="px-3 sm:px-4 h-10 border-b flex items-center justify-between gap-2 shrink-0"
          style={{
            borderColor: "var(--border-subtle)",
            backgroundColor: "var(--bg-surface)",
          }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setFocusedDomain(null)}
              className="h-7 px-2 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer hover:bg-[var(--bg-surface-hover)] shrink-0"
              style={{
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
                backgroundColor: "var(--bg-canvas)",
              }}
            >
              <ArrowLeft className="w-3 h-3" />
              <span>Matrix</span>
            </button>
            <div className="min-w-0 flex items-baseline gap-2">
              <h2
                className="text-xs font-semibold truncate"
                style={{ color: "var(--text-primary)" }}
              >
                {focusedDomain.domain}
              </h2>
              <span
                className="text-[11px] truncate hidden sm:inline"
                style={{ color: "var(--text-muted)" }}
              >
                {focusedDomain.family}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onAddSkill(focusedDomain.family, focusedDomain.domain)}
            className="hidden sm:inline-flex h-7 px-2.5 rounded-md border text-[11px] font-medium items-center gap-1 cursor-pointer shrink-0 hover:bg-[var(--bg-surface-hover)]"
            style={{
              borderColor: "var(--border-strong)",
              color: "var(--text-primary)",
              backgroundColor: "var(--bg-canvas)",
            }}
          >
            <Plus className="w-3 h-3" />
            <span>Skill</span>
          </button>
        </div>
      ) : (
        <div
          className="px-3 sm:px-4 border-b flex items-center justify-between gap-2 shrink-0"
          style={{
            borderColor: "var(--border-subtle)",
            backgroundColor: "var(--bg-surface)",
          }}
        >
          <div className="flex items-center gap-0.5 overflow-x-auto no-scrollbar min-w-0">
            {families.map((fam) => {
              const count = familyCounts.get(fam) ?? 0;
              const active = activeFamilyFilter === fam;
              return (
                <button
                  key={fam}
                  type="button"
                  onClick={() => {
                    setFocusedDomain(null);
                    onFamilyFilterChange(fam);
                  }}
                  className="relative h-10 px-3 text-xs font-medium whitespace-nowrap cursor-pointer transition-colors inline-flex items-center gap-1.5 shrink-0"
                  style={{
                    color: active ? "var(--text-primary)" : "var(--text-muted)",
                  }}
                >
                  <span>{fam}</span>
                  <span
                    className="text-[10px] tabular-nums"
                    style={{ color: active ? "var(--accent)" : "var(--text-muted)" }}
                  >
                    {count}
                  </span>
                  {active && (
                    <span
                      className="absolute inset-x-2 bottom-0 h-[2px] rounded-t-full"
                      style={{ backgroundColor: "var(--accent)" }}
                    />
                  )}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => {
                setFocusedDomain(null);
                onFamilyFilterChange("all");
              }}
              className="relative h-10 px-2.5 text-xs font-medium whitespace-nowrap cursor-pointer transition-colors inline-flex items-center gap-1 shrink-0"
              style={{
                color:
                  activeFamilyFilter === "all"
                    ? "var(--text-primary)"
                    : "var(--text-muted)",
              }}
            >
              <span>All</span>
              <span
                className="text-[10px] tabular-nums"
                style={{
                  color:
                    activeFamilyFilter === "all"
                      ? "var(--accent)"
                      : "var(--text-muted)",
                }}
              >
                {skills.length}
              </span>
              {activeFamilyFilter === "all" && (
                <span
                  className="absolute inset-x-2 bottom-0 h-[2px] rounded-t-full"
                  style={{ backgroundColor: "var(--accent)" }}
                />
              )}
            </button>
            {onCreateFamily && (
              <button
                type="button"
                onClick={onCreateFamily}
                className="h-7 px-2 ml-1 rounded-md border border-dashed text-[11px] font-medium whitespace-nowrap cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)] inline-flex items-center gap-1 shrink-0"
                style={{
                  borderColor: "var(--border-strong)",
                  color: "var(--text-secondary)",
                }}
                title="Create a new skill family with 3 starter skills"
              >
                <Plus className="w-3 h-3" />
                <span>Family</span>
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() =>
              onAddSkill(
                activeFamilyFilter === "all" ? "AI & Technology" : activeFamilyFilter,
              )
            }
            className="hidden sm:inline-flex h-7 px-2.5 rounded-md border text-[11px] font-medium items-center gap-1 cursor-pointer shrink-0 hover:bg-[var(--bg-surface-hover)]"
            style={{
              borderColor: "var(--border-strong)",
              color: "var(--text-primary)",
              backgroundColor: "var(--bg-canvas)",
            }}
          >
            <Plus className="w-3 h-3" />
            <span>Skill</span>
          </button>
        </div>
      )}

      {/* 2. Compact Tactical Overview & Filter Bar */}
      <div
        className="px-3 sm:px-4 py-2 border-b flex flex-wrap items-center justify-between gap-x-4 gap-y-2 shrink-0"
        style={{
          borderColor: "var(--border-subtle)",
          backgroundColor: "var(--bg-surface-subtle)",
        }}
      >
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 min-w-0">
          <div className="flex items-center gap-1.5">
            <SkillRankEmblem
              level={overview.avgLevel}
              status={
                overview.identity > 0 && overview.identity >= overview.leveling
                  ? "self-identity"
                  : "leveling-up"
              }
              size={16}
            />
            <span
              className="text-[11px] font-medium tabular-nums"
              style={{ color: "var(--text-primary)" }}
            >
              Avg {overview.avgScore}/5
            </span>
            <span
              className="text-[11px] hidden sm:inline"
              style={{ color: "var(--text-muted)" }}
            >
              {overview.avgLabel}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <div
              className="w-20 h-1.5 rounded-full overflow-hidden flex"
              style={{ backgroundColor: "var(--bg-canvas)" }}
              title={`${overview.identity} Identity · ${overview.leveling} Leveling-Up · ${overview.locked} Locked`}
            >
              {identityPct > 0 && (
                <div
                  style={{
                    width: `${identityPct}%`,
                    backgroundColor: "var(--evergreen)",
                  }}
                />
              )}
              {levelingPct > 0 && (
                <div
                  style={{
                    width: `${levelingPct}%`,
                    backgroundColor: "var(--accent)",
                  }}
                />
              )}
              {lockedPct > 0 && (
                <div
                  style={{
                    width: `${lockedPct}%`,
                    backgroundColor: "var(--border-strong)",
                  }}
                />
              )}
            </div>
            <div
              className="flex items-center gap-2 text-[10px] tabular-nums"
              style={{ color: "var(--text-muted)" }}
            >
              <span>
                <strong
                  className="font-semibold"
                  style={{ color: "var(--evergreen)" }}
                >
                  {overview.identity}
                </strong>{" "}
                ID
              </span>
              <span>
                <strong
                  className="font-semibold"
                  style={{ color: "var(--accent)" }}
                >
                  {overview.leveling}
                </strong>{" "}
                Active
              </span>
              <span>
                <strong
                  className="font-semibold"
                  style={{ color: "var(--text-secondary)" }}
                >
                  {overview.locked}
                </strong>{" "}
                Locked
              </span>
            </div>
          </div>

          <div
            className="hidden sm:flex items-center gap-3 text-[10px] tabular-nums"
            style={{ color: "var(--text-muted)" }}
          >
            <span
              className="inline-flex items-center gap-1"
              title="Total Proof of Work shipped"
            >
              <Trophy className="w-3 h-3" />
              {overview.proofTotal}
            </span>
            <span
              className="inline-flex items-center gap-1"
              title="Linked active/backlog resources"
            >
              <BookOpen className="w-3 h-3" />
              {overview.resourceLinks}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <div className="relative">
            <Search
              className="w-3 h-3 absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none"
              style={{ color: "var(--text-muted)" }}
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter skills..."
              className="h-6.5 w-32 sm:w-40 pl-6.5 pr-5 rounded-md border text-[11px] bg-transparent focus:outline-none focus:border-[var(--accent)]"
              style={{
                borderColor: "var(--border-subtle)",
                backgroundColor: "var(--bg-canvas)",
                color: "var(--text-primary)",
              }}
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer"
                style={{ color: "var(--text-muted)" }}
                aria-label="Clear filter"
              >
                <X className="w-2.5 h-2.5" />
              </button>
            )}
          </div>

          <select
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as "all" | LevelUpSkillStatus)
            }
            className="h-6.5 px-2 rounded-md border text-[11px] focus:outline-none focus:border-[var(--accent)] cursor-pointer"
            style={{
              borderColor: "var(--border-subtle)",
              backgroundColor: "var(--bg-canvas)",
              color: "var(--text-secondary)",
            }}
            aria-label="Filter by status"
          >
            <option value="all">All status</option>
            <option value="locked">{SKILL_STATUS_LABELS.locked}</option>
            <option value="leveling-up">{SKILL_STATUS_LABELS["leveling-up"]}</option>
            <option value="self-identity">
              {SKILL_STATUS_LABELS["self-identity"]}
            </option>
          </select>

          {/* Display Popover */}
          <div className="relative" ref={displayRef}>
            <button
              type="button"
              onClick={() => setDisplayOpen((o) => !o)}
              className="h-6.5 px-2.5 rounded-md border text-[11px] font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
              style={{
                borderColor: displayOpen ? "var(--accent)" : "var(--border-subtle)",
                backgroundColor: displayOpen ? "var(--accent-soft)" : "var(--bg-canvas)",
                color: displayOpen ? "var(--accent)" : "var(--text-primary)",
              }}
              aria-expanded={displayOpen}
              title="Skill Tree display modes & layout options"
            >
              <SlidersHorizontal className="w-3 h-3" />
              <span>Display</span>
            </button>

            {displayOpen && (
              <div
                className="absolute right-0 mt-1.5 w-72 rounded-xl border p-3.5 space-y-3.5 z-40"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--border-strong)",
                  boxShadow: "var(--shadow-popover)",
                }}
              >
                {/* View Mode */}
                <div className="space-y-1.5">
                  <div
                    className="text-[10.5px] font-semibold uppercase tracking-wider"
                    style={{ color: "var(--text-muted)" }}
                  >
                    View Mode
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        { id: "matrix", label: "Matrix Table", icon: Table2 },
                        { id: "cards", label: "Domain Cards", icon: LayoutGrid },
                        { id: "constellation", label: "Constellation", icon: Network },
                        { id: "document", label: "Two-Pane Doc", icon: FileText },
                      ] as const
                    ).map((opt) => {
                      const Icon = opt.icon;
                      const active = displayPrefs.viewMode === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            setFocusedDomain(null);
                            updateDisplay({ viewMode: opt.id });
                          }}
                          className="h-8 px-2.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                          style={{
                            borderColor: active ? "var(--accent)" : "var(--border-subtle)",
                            backgroundColor: active ? "var(--accent-soft)" : "var(--bg-surface)",
                            color: active ? "var(--accent)" : "var(--text-primary)",
                          }}
                        >
                          <Icon className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Group By */}
                <div
                  className="pt-2.5 border-t space-y-1.5"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <div
                    className="text-[10.5px] font-semibold uppercase tracking-wider"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Group By
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    {(
                      [
                        { id: "domain", label: "Domain" },
                        { id: "family", label: "Family" },
                        { id: "status", label: "Status" },
                      ] as const
                    ).map((opt) => {
                      const active = displayPrefs.groupBy === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            updateDisplay({
                              groupBy: opt.id,
                              ...(displayPrefs.thenBy === opt.id
                                ? { thenBy: "none" as const }
                                : {}),
                            })
                          }
                          className="h-7 rounded-md border text-[11px] font-medium cursor-pointer transition-colors"
                          style={{
                            borderColor: active ? "var(--accent)" : "var(--border-subtle)",
                            backgroundColor: active ? "var(--accent-soft)" : "var(--bg-surface)",
                            color: active ? "var(--accent)" : "var(--text-secondary)",
                          }}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>

                  {displayPrefs.viewMode === "document" && (
                    <div className="pt-2 space-y-1.5">
                      <div
                        className="text-[10px] font-semibold uppercase tracking-wider"
                        style={{ color: "var(--text-muted)" }}
                      >
                        Then By
                      </div>
                      <div className="grid grid-cols-4 gap-1">
                        {(
                          [
                            { id: "none", label: "None" },
                            { id: "domain", label: "Domain" },
                            { id: "family", label: "Family" },
                            { id: "status", label: "Status" },
                            { id: "level", label: "Level" },
                          ] as const
                        )
                          .filter((opt) => opt.id !== displayPrefs.groupBy)
                          .map((opt) => {
                            const active = displayPrefs.thenBy === opt.id;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => updateDisplay({ thenBy: opt.id })}
                                className="h-7 rounded-md border text-[11px] font-medium cursor-pointer transition-colors"
                                style={{
                                  borderColor: active
                                    ? "var(--accent)"
                                    : "var(--border-subtle)",
                                  backgroundColor: active
                                    ? "var(--accent-soft)"
                                    : "var(--bg-surface)",
                                  color: active
                                    ? "var(--accent)"
                                    : "var(--text-secondary)",
                                }}
                              >
                                {opt.label}
                              </button>
                            );
                          })}
                      </div>
                    </div>
                  )}
                </div>

                {/* Density */}
                <div
                  className="pt-2.5 border-t space-y-1.5"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <div
                    className="text-[10.5px] font-semibold uppercase tracking-wider"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Density
                  </div>
                  <div className="grid grid-cols-2 gap-1">
                    {(
                      [
                        { id: "compact", label: "Compact" },
                        { id: "comfortable", label: "Comfortable" },
                      ] as const
                    ).map((opt) => {
                      const active = displayPrefs.density === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => updateDisplay({ density: opt.id })}
                          className="h-7 rounded-md border text-[11px] font-medium cursor-pointer transition-colors"
                          style={{
                            borderColor: active ? "var(--accent)" : "var(--border-subtle)",
                            backgroundColor: active ? "var(--accent-soft)" : "var(--bg-surface)",
                            color: active ? "var(--accent)" : "var(--text-secondary)",
                          }}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Counts & Metadata Badges Toggle */}
                <div
                  className="pt-2.5 border-t flex items-center justify-between gap-2"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <span className="text-xs font-medium" style={{ color: "var(--text-primary)" }}>
                    Counts &amp; metadata badges
                  </span>
                  <button
                    type="button"
                    onClick={() => updateDisplay({ showBadges: !displayPrefs.showBadges })}
                    className="h-6.5 px-2.5 rounded-md border text-[11px] font-medium cursor-pointer transition-colors"
                    style={{
                      borderColor: displayPrefs.showBadges ? "var(--accent)" : "var(--border-subtle)",
                      backgroundColor: displayPrefs.showBadges ? "var(--accent)" : "var(--bg-surface)",
                      color: displayPrefs.showBadges ? "var(--accent-fg)" : "var(--text-secondary)",
                    }}
                  >
                    {displayPrefs.showBadges ? "Shown" : "Hidden"}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 3. Main View: Focused Single-Domain 5-Column Board OR Full Matrix */}
      {focusedDomain ? (
        <div className="flex-1 min-h-0 overflow-x-auto overflow-y-hidden">
          <div className="h-full min-w-[780px] grid grid-cols-5">
            {SKILL_LEVELS.map((lvl, colIdx) => {
              const cellKey = `${focusedDomain.family}::${focusedDomain.domain}::${lvl}`;
              const colSkills = sortSkillsByPriority(
                filteredSkills.filter((s) => s.level === lvl),
                activeResourceCountBySkill,
              );
              const isDropHot = dropCellKey === cellKey;

              return (
                <div
                  key={lvl}
                  onDragOver={(e) => {
                    if (!onMoveSkill) return;
                    e.preventDefault();
                    e.dataTransfer.dropEffect = "move";
                    if (dropCellKey !== cellKey) setDropCellKey(cellKey);
                  }}
                  onDragLeave={() => {
                    if (dropCellKey === cellKey) setDropCellKey(null);
                  }}
                  onDrop={(e) =>
                    handleDropCell(e, focusedDomain.family, focusedDomain.domain, lvl)
                  }
                  className="flex flex-col h-full min-h-0 border-r last:border-r-0 transition-colors"
                  style={{
                    borderColor: "var(--border-subtle)",
                    backgroundColor: isDropHot
                      ? "var(--accent-soft)"
                      : colIdx % 2 === 1
                        ? "var(--bg-surface-subtle)"
                        : "var(--bg-canvas)",
                  }}
                >
                  <div
                    className="px-2.5 py-2 border-b flex items-center justify-between gap-1.5 shrink-0"
                    style={{
                      borderColor: "var(--border-strong)",
                      backgroundColor: "var(--bg-surface)",
                    }}
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <SkillRankEmblem
                        level={lvl}
                        status={
                          lvl === "automated-expert"
                            ? "self-identity"
                            : "leveling-up"
                        }
                        size={15}
                      />
                      <span
                        className="text-[11px] font-semibold truncate"
                        style={{ color: "var(--text-primary)" }}
                      >
                        {SKILL_LEVEL_SHORT[lvl]}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <span
                        className="text-[10px] tabular-nums"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {colSkills.length}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onAddSkill(
                            focusedDomain.family,
                            focusedDomain.domain,
                            lvl,
                          )
                        }
                        className="w-5 h-5 rounded flex items-center justify-center cursor-pointer hover:bg-[var(--bg-surface-hover)] transition-colors"
                        style={{ color: "var(--text-muted)" }}
                        title={`Add skill to ${focusedDomain.domain} · ${SKILL_LEVEL_LABELS[lvl]}`}
                        aria-label={`Add skill to ${focusedDomain.domain} ${SKILL_LEVEL_LABELS[lvl]}`}
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                  </div>

                  <div className="flex-1 min-h-0 overflow-y-auto p-2 space-y-1.5">
                    {colSkills.map((sk) => renderSkillChip(sk))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : scopeSkills.length === 0 ? (
        <div
          className="flex-1 flex flex-col items-center justify-center p-8 text-center"
          style={{ color: "var(--text-muted)" }}
        >
          <p className="text-sm mb-3">No skill nodes in this family yet.</p>
          <button
            type="button"
            onClick={() =>
              onAddSkill(
                activeFamilyFilter === "all" ? "AI & Technology" : activeFamilyFilter,
              )
            }
            className="h-8 px-3.5 rounded-lg text-xs font-medium cursor-pointer"
            style={{ backgroundColor: "var(--accent)", color: "var(--accent-fg)" }}
          >
            Add First Skill
          </button>
        </div>
      ) : displayPrefs.viewMode === "constellation" ? (
        <SkillTreeConstellationMap
          skills={filteredSkills}
          groupBy={displayPrefs.groupBy}
          density={displayPrefs.density}
          showBadges={displayPrefs.showBadges}
          selectedSkillId={selectedSkillId}
          proofCountBySkill={proofCountBySkill}
          resourceCountBySkill={allLinkedResourceCountBySkill}
          onSelectSkill={onSelectSkill}
        />
      ) : displayPrefs.viewMode === "document" ? (
        <SkillTreeDocumentMode
          skills={filteredSkills}
          groupBy={displayPrefs.groupBy}
          thenBy={displayPrefs.thenBy}
          density={displayPrefs.density}
          showBadges={displayPrefs.showBadges}
          selectedSkillId={selectedSkillId}
          proofCountBySkill={proofCountBySkill}
          resourceCountBySkill={allLinkedResourceCountBySkill}
          families={families}
          domainsByFamily={config.domainsByFamily}
          activeFamilyFilter={activeFamilyFilter}
          isFiltering={Boolean(search.trim()) || statusFilter !== "all"}
          onSelectSkill={onSelectSkill}
          onAddSkill={(fam, dom, lvl, status) =>
            onAddSkill(fam, dom, lvl, status)
          }
          onAddDomain={onAddDomain}
        />
      ) : displayPrefs.viewMode === "cards" ? (
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 pb-24">
          {cardGroups.length === 0 ? (
            <div className="py-16 text-center text-xs" style={{ color: "var(--text-muted)" }}>
              No skills match your current filter.
            </div>
          ) : (
            <div
              className={`grid gap-4 ${
                displayPrefs.density === "compact"
                  ? "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
                  : "grid-cols-1 md:grid-cols-2 xl:grid-cols-3"
              }`}
            >
              {cardGroups.map((grp) => {
                const avg =
                  grp.items.length > 0
                    ? (
                        grp.items.reduce(
                          (acc, s) => acc + getSkillLevelIndex(s.level) + 1,
                          0,
                        ) / grp.items.length
                      ).toFixed(1)
                    : "0.0";
                const avgPct = Math.round((Number(avg) / 5) * 100);
                const first = grp.items[0];
                return (
                  <section
                    key={grp.key}
                    className={`rounded-xl border flex flex-col gap-3 ${
                      displayPrefs.density === "compact" ? "p-3" : "p-4"
                    }`}
                    style={{
                      borderColor: "var(--border-subtle)",
                      backgroundColor: "var(--bg-surface)",
                    }}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3
                          className="text-sm font-semibold truncate"
                          style={{ color: "var(--text-primary)" }}
                        >
                          {grp.key}
                        </h3>
                        <div
                          className="text-[10.5px] tabular-nums mt-0.5 flex items-center gap-1.5"
                          style={{ color: "var(--text-muted)" }}
                        >
                          <span>{grp.items.length} skills</span>
                          <span aria-hidden="true">·</span>
                          <span>Avg {avg}/5</span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          onAddSkill(
                            displayPrefs.groupBy === "family" ? grp.key : first?.family,
                            displayPrefs.groupBy === "domain" ? grp.key : first?.domain,
                          )
                        }
                        className="h-6.5 px-2 rounded-md border text-[10.5px] font-medium inline-flex items-center gap-1 cursor-pointer hover:bg-[var(--bg-surface-hover)] shrink-0"
                        style={{
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-secondary)",
                          backgroundColor: "var(--bg-canvas)",
                        }}
                      >
                        <Plus className="w-3 h-3" />
                        <span>Add</span>
                      </button>
                    </div>

                    <div
                      className="h-1.5 w-full rounded-full overflow-hidden"
                      style={{ backgroundColor: "var(--bg-canvas)" }}
                    >
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${avgPct}%`,
                          backgroundColor: "var(--accent)",
                        }}
                      />
                    </div>

                    <div className={displayPrefs.density === "compact" ? "space-y-1" : "space-y-1.5"}>
                      {grp.items.map((sk) => renderSkillChip(sk))}
                    </div>
                  </section>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="flex-1 min-h-0 overflow-x-auto overflow-y-auto overscroll-contain pb-20 sm:pb-0">
          <div className="min-w-[892px] flex flex-col">
            {/* Sticky 5-Column Mastery Rank Header */}
            <div
              className="sticky top-0 z-20 grid border-b"
              style={{
                gridTemplateColumns: "152px repeat(5, minmax(148px, 1fr))",
                borderColor: "var(--border-strong)",
                backgroundColor: "var(--bg-surface)",
              }}
            >
              <div
                className="sticky left-0 z-30 px-3 py-2 border-r flex items-center justify-between text-[10px] font-semibold tracking-wide uppercase"
                style={{
                  borderColor: "var(--border-subtle)",
                  backgroundColor: "var(--bg-surface)",
                  color: "var(--text-muted)",
                }}
              >
                <span>Domain</span>
                <span className="tabular-nums">{filteredSkills.length}</span>
              </div>

              {SKILL_LEVELS.map((lvl) => (
                <div
                  key={lvl}
                  className="px-2.5 py-2 border-r last:border-r-0 flex items-center justify-between gap-1.5"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <SkillRankEmblem
                      level={lvl}
                      status={
                        lvl === "automated-expert"
                          ? "self-identity"
                          : "leveling-up"
                      }
                      size={15}
                    />
                    <span
                      className="text-[11px] font-semibold truncate"
                      style={{ color: "var(--text-primary)" }}
                    >
                      {SKILL_LEVEL_SHORT[lvl]}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span
                      className="text-[9px] font-medium tracking-wider"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {SKILL_LEVEL_ROMAN[lvl]}
                    </span>
                    {columnCounts[lvl] > 0 && (
                      <span
                        className="text-[10px] font-semibold tabular-nums"
                        style={{ color: "var(--text-secondary)" }}
                      >
                        {columnCounts[lvl]}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {swimlanes.length === 0 ? (
              <div
                className="px-6 py-12 text-center text-xs"
                style={{ color: "var(--text-muted)" }}
              >
                No skills match your current filter.
              </div>
            ) : (
              swimlanes.map((lane) => {
                const laneAvg =
                  lane.skills.length > 0
                    ? (
                        lane.skills.reduce(
                          (acc, s) => acc + getSkillLevelIndex(s.level) + 1,
                          0,
                        ) / lane.skills.length
                      ).toFixed(1)
                    : null;

                return (
                  <React.Fragment key={lane.key}>
                    {lane.showFamilyDivider && (
                      <div
                        className="sticky left-0 z-10 px-3 py-1.5 border-b text-[10px] font-semibold uppercase tracking-wider flex items-center gap-2"
                        style={{
                          borderColor: "var(--border-subtle)",
                          backgroundColor: "var(--bg-surface-subtle)",
                          color: "var(--text-secondary)",
                        }}
                      >
                        <span>{lane.family}</span>
                        <span
                          className="font-normal tabular-nums"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {familyCounts.get(lane.family) ?? 0} skills
                        </span>
                      </div>
                    )}

                    <div
                      className="grid border-b min-h-[68px]"
                      style={{
                        gridTemplateColumns: "152px repeat(5, minmax(148px, 1fr))",
                        borderColor: "var(--border-subtle)",
                      }}
                    >
                      {/* Sticky Left Domain Rail — Click title to Focus */}
                      <div
                        className="sticky left-0 z-10 px-3 py-2 border-r flex flex-col justify-between gap-1"
                        style={{
                          borderColor: "var(--border-subtle)",
                          backgroundColor: "var(--bg-surface)",
                        }}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setFocusedDomain({
                              family: lane.family,
                              domain: lane.domain,
                            })
                          }
                          className="text-left text-xs font-semibold leading-snug break-words cursor-pointer hover:text-[var(--accent)] transition-colors"
                          style={{ color: "var(--text-primary)" }}
                          title={`Focus ${lane.domain}`}
                        >
                          {lane.domain}
                        </button>
                        <div
                          className="flex items-center justify-between text-[10px] tabular-nums"
                          style={{ color: "var(--text-muted)" }}
                        >
                          <span>
                            {lane.skills.length}{" "}
                            {lane.skills.length === 1 ? "skill" : "skills"}
                          </span>
                          {laneAvg && <span>Avg {laneAvg}</span>}
                        </div>
                      </div>

                      {/* 6 Rank Cells — Priority Sorted, Capped at 6 + "+N more" */}
                      {SKILL_LEVELS.map((lvl, colIdx) => {
                        const cellKey = `${lane.key}::${lvl}`;
                        const sortedCell = sortSkillsByPriority(
                          lane.skills.filter((s) => s.level === lvl),
                          activeResourceCountBySkill,
                        );
                        const visibleCell = sortedCell.slice(0, CELL_VISIBLE_CAP);
                        const overflowCount = sortedCell.length - visibleCell.length;
                        const isDropHot = dropCellKey === cellKey;

                        return (
                          <div
                            key={cellKey}
                            onDragOver={(e) => {
                              if (!onMoveSkill) return;
                              e.preventDefault();
                              e.dataTransfer.dropEffect = "move";
                              if (dropCellKey !== cellKey) setDropCellKey(cellKey);
                            }}
                            onDragLeave={() => {
                              if (dropCellKey === cellKey) setDropCellKey(null);
                            }}
                            onDrop={(e) =>
                              handleDropCell(e, lane.family, lane.domain, lvl)
                            }
                            className="p-1.5 border-r last:border-r-0 flex flex-col gap-1 transition-colors group/cell"
                            style={{
                              borderColor: "var(--border-subtle)",
                              backgroundColor: isDropHot
                                ? "var(--accent-soft)"
                                : colIdx % 2 === 1
                                  ? "var(--bg-surface-subtle)"
                                  : "var(--bg-canvas)",
                            }}
                          >
                            {visibleCell.map((sk) => renderSkillChip(sk))}

                            {overflowCount > 0 && (
                              <button
                                type="button"
                                onClick={() =>
                                  onOpenCell?.({
                                    family: lane.family,
                                    domain: lane.domain,
                                    level: lvl,
                                  })
                                }
                                className="w-full h-6 rounded-md border border-dashed text-[10px] font-medium tabular-nums cursor-pointer hover:bg-[var(--bg-surface-hover)] transition-colors"
                                style={{
                                  borderColor: "var(--border-strong)",
                                  color: "var(--text-secondary)",
                                  backgroundColor: "transparent",
                                }}
                              >
                                +{overflowCount} more
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() =>
                                onAddSkill(lane.family, lane.domain, lvl)
                              }
                              className="w-full h-6 mt-auto rounded-md border border-dashed text-[10px] font-medium inline-flex items-center justify-center gap-1 cursor-pointer transition-opacity opacity-60 lg:opacity-0 lg:group-hover/cell:opacity-100 lg:focus-visible:opacity-100 hover:bg-[var(--bg-surface-hover)] hover:text-[var(--accent)]"
                              style={{
                                borderColor: "var(--border-subtle)",
                                color: "var(--text-muted)",
                                backgroundColor: "transparent",
                              }}
                              title={`Add skill to ${lane.domain} · ${SKILL_LEVEL_LABELS[lvl]}`}
                              aria-label={`Add skill to ${lane.domain} ${SKILL_LEVEL_LABELS[lvl]}`}
                            >
                              <Plus className="w-3 h-3" />
                              <span>Add</span>
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </React.Fragment>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};
