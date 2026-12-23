import type { LevelUpConfig, LevelUpSkillNode } from "../types/levelUp";
import { normalizeLevelUpConfig } from "./levelUpUtils";
import {
  ARCHITECT_AI_SEED_DOMAINS,
  ARCHITECT_AI_SEED_PACK_FAMILY,
  ARCHITECT_AI_SEED_PACK_ID,
  formatSkillNote,
  type SeedSkillSpec,
} from "./architectSeed/types";
import { DOMAINS_CORE_SPECS } from "./architectSeed/domainsCore";
import { DOMAINS_BACKEND_DATA_SPECS } from "./architectSeed/domainsBackendData";
import { DOMAINS_AI_PRODUCT_SPECS } from "./architectSeed/domainsAiProduct";

export {
  ARCHITECT_AI_SEED_DOMAINS,
  ARCHITECT_AI_SEED_PACK_FAMILY,
  ARCHITECT_AI_SEED_PACK_ID,
};

/**
 * Full Stack Back-End Lean AI Engineer & Solution/Software Architect/Leader (v3)
 * - 13 descriptive, role-authentic domains
 * - Nested parent skills with concrete tech stacks & practices underneath
 * - Deep handbook-style 5-section notes (Level + reasoning, What is It?,
 *   When to Use It?, Why Use It?, On The Job:) with Lean AI delivery lens
 * - Junior items -> status: "leveling-up"
 * - Senior & Leader items -> status: "locked"
 * - Every item starts flagged at level: "novice"
 * - Optional enterprise stacks clearly marked [Optional]
 */
const ARCHITECT_AI_SEED_SPECS: SeedSkillSpec[] = [
  ...DOMAINS_CORE_SPECS,
  ...DOMAINS_BACKEND_DATA_SPECS,
  ...DOMAINS_AI_PRODUCT_SPECS,
];

export const ARCHITECT_AI_SEED_SKILL_COUNT = ARCHITECT_AI_SEED_SPECS.length;
export const ARCHITECT_AI_SEED_JUNIOR_COUNT = ARCHITECT_AI_SEED_SPECS.filter(
  (s) => s.tier === "Junior",
).length;
export const ARCHITECT_AI_SEED_SENIOR_LEADER_COUNT =
  ARCHITECT_AI_SEED_SKILL_COUNT - ARCHITECT_AI_SEED_JUNIOR_COUNT;
export const ARCHITECT_AI_SEED_PARENT_COUNT = ARCHITECT_AI_SEED_SPECS.filter(
  (s) => !s.parentId,
).length;
export const ARCHITECT_AI_SEED_SUBSKILL_COUNT =
  ARCHITECT_AI_SEED_SKILL_COUNT - ARCHITECT_AI_SEED_PARENT_COUNT;

export interface ApplySeedPackResult {
  skills: LevelUpSkillNode[];
  config: LevelUpConfig;
  addedSkillsCount: number;
  addedDomainsCount: number;
  skippedSkillsCount: number;
}

/**
 * Replaces ALL skills and domains in "AI & Technology" with the complete
 * v3 Full Stack Back-End Lean AI Engineer & Solution/Software Architect/Leader
 * package while keeping every other Skill Family and resource untouched.
 */
export function mergeArchitectAiSeedPack(
  existingSkills: LevelUpSkillNode[],
  existingConfig: LevelUpConfig,
): ApplySeedPackResult {
  const now = new Date().toISOString();
  const family = ARCHITECT_AI_SEED_PACK_FAMILY;

  // Preserve all skills from OTHER families untouched
  const otherFamilySkills = existingSkills.filter((s) => s.family !== family);

  const sortCounterByDomain = new Map<string, number>();
  const newFamilySkills: LevelUpSkillNode[] = ARCHITECT_AI_SEED_SPECS.map(
    (spec) => {
      const sortOrder = sortCounterByDomain.get(spec.domain) ?? 0;
      sortCounterByDomain.set(spec.domain, sortOrder + 1);
      return {
        id: spec.id,
        name: spec.name,
        domain: spec.domain,
        family,
        level: "novice",
        status: spec.tier === "Junior" ? "leveling-up" : "locked",
        prerequisiteIds: [],
        parentSkillId: spec.parentId ?? null,
        proofOfWork: [],
        notes: formatSkillNote(spec),
        linkedHabitIds: [],
        sortOrder,
        createdAt: now,
        updatedAt: now,
      };
    },
  );

  const prevApplied = Array.isArray(existingConfig.appliedSeedPacks)
    ? existingConfig.appliedSeedPacks
    : [];
  const nextApplied = prevApplied.includes(ARCHITECT_AI_SEED_PACK_ID)
    ? prevApplied
    : [...prevApplied, ARCHITECT_AI_SEED_PACK_ID];

  const nextConfig = normalizeLevelUpConfig({
    ...existingConfig,
    appliedSeedPacks: nextApplied,
    domainsByFamily: {
      ...existingConfig.domainsByFamily,
      [family]: [...ARCHITECT_AI_SEED_DOMAINS],
    },
  });

  return {
    skills: [...otherFamilySkills, ...newFamilySkills],
    config: nextConfig,
    addedSkillsCount: newFamilySkills.length,
    addedDomainsCount: ARCHITECT_AI_SEED_DOMAINS.length,
    skippedSkillsCount: 0,
  };
}
