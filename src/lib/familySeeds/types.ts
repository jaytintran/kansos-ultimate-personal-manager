import type {
  LevelUpConfig,
  LevelUpFamily,
  LevelUpSkillNode,
} from "../../types/levelUp";
import type { ApplySeedPackResult } from "../architectSkillSeed";
import { normalizeLevelUpConfig } from "../levelUpUtils";

export type FamilyTier = "Foundation" | "Intermediate" | "Mastery";

export interface FamilySeedSkillSpec {
  id: string;
  name: string;
  domain: string;
  tier: FamilyTier;
  parentId?: string;
  levelReason: string;
  what: string;
  when: string;
  why: string;
  practice: string;
}

export interface FamilySeedPack {
  id: string;
  family: LevelUpFamily;
  title: string;
  practiceHeading: string;
  domains: readonly string[];
  skills: readonly FamilySeedSkillSpec[];
}

export interface FamilySeedPackStats {
  total: number;
  foundation: number;
  higher: number;
  parents: number;
  subskills: number;
  domains: number;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/**
 * Renders the 5-section handbook note with a family-adapted 5th heading
 * (e.g., "In The Field:", "In Training:", "In Practice:") for the rich-text
 * skill inspector.
 */
export function formatFamilySkillNote(
  spec: FamilySeedSkillSpec,
  practiceHeading: string,
): string {
  return [
    `<p><strong>Level:</strong> ${escapeHtml(spec.tier)} — ${escapeHtml(spec.levelReason)}</p>`,
    `<p><strong>What is It?</strong><br/>${escapeHtml(spec.what)}</p>`,
    `<p><strong>When to Use It?</strong><br/>${escapeHtml(spec.when)}</p>`,
    `<p><strong>Why Use It?</strong><br/>${escapeHtml(spec.why)}</p>`,
    `<p><strong>${escapeHtml(practiceHeading)}</strong><br/>${escapeHtml(spec.practice)}</p>`,
  ].join("");
}

export function getPackStats(pack: FamilySeedPack): FamilySeedPackStats {
  const total = pack.skills.length;
  const foundation = pack.skills.filter((s) => s.tier === "Foundation").length;
  const parents = pack.skills.filter((s) => !s.parentId).length;
  return {
    total,
    foundation,
    higher: total - foundation,
    parents,
    subskills: total - parents,
    domains: pack.domains.length,
  };
}

/**
 * Replaces ALL skills and domains in `pack.family` with the package's skills
 * and custom domain taxonomy while keeping every other Skill Family untouched.
 * Foundation skills start as "leveling-up"; Intermediate & Mastery start "locked".
 * All seeded skills start at level "novice".
 */
export function mergeFamilySeedPack(
  existingSkills: LevelUpSkillNode[],
  existingConfig: LevelUpConfig,
  pack: FamilySeedPack,
): ApplySeedPackResult {
  const now = new Date().toISOString();
  const otherFamilySkills = existingSkills.filter(
    (s) => s.family !== pack.family,
  );

  const sortCounterByDomain = new Map<string, number>();
  const newFamilySkills: LevelUpSkillNode[] = pack.skills.map((spec) => {
    const sortOrder = sortCounterByDomain.get(spec.domain) ?? 0;
    sortCounterByDomain.set(spec.domain, sortOrder + 1);
    return {
      id: spec.id,
      name: spec.name,
      domain: spec.domain,
      family: pack.family,
      level: "novice",
      status: spec.tier === "Foundation" ? "leveling-up" : "locked",
      prerequisiteIds: [],
      parentSkillId: spec.parentId ?? null,
      proofOfWork: [],
      notes: formatFamilySkillNote(spec, pack.practiceHeading),
      linkedHabitIds: [],
      sortOrder,
      createdAt: now,
      updatedAt: now,
    };
  });

  const prevApplied = Array.isArray(existingConfig.appliedSeedPacks)
    ? existingConfig.appliedSeedPacks
    : [];
  const nextApplied = prevApplied.includes(pack.id)
    ? prevApplied
    : [...prevApplied, pack.id];

  const nextConfig = normalizeLevelUpConfig({
    ...existingConfig,
    appliedSeedPacks: nextApplied,
    domainsByFamily: {
      ...existingConfig.domainsByFamily,
      [pack.family]: [...pack.domains],
    },
  });

  return {
    skills: [...otherFamilySkills, ...newFamilySkills],
    config: nextConfig,
    addedSkillsCount: newFamilySkills.length,
    addedDomainsCount: pack.domains.length,
    skippedSkillsCount: 0,
  };
}
