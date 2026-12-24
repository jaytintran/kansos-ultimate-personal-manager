import type { LevelUpConfig, LevelUpSkillNode } from "../../types/levelUp";
import { normalizeLevelUpConfig } from "../levelUpUtils";
import { ACE_SEED_PACK } from "./aceSeed";
import { SUPERHUMAN_SEED_PACK } from "./superhumanSeed";
import { SUPERMALE_SEED_PACK } from "./supermaleSeed";
import {
  formatFamilySkillNote,
  getPackStats,
  mergeFamilySeedPack,
  type FamilySeedPack,
  type FamilySeedPackStats,
  type FamilySeedSkillSpec,
  type FamilyTier,
} from "./types";

export {
  ACE_SEED_PACK,
  SUPERHUMAN_SEED_PACK,
  SUPERMALE_SEED_PACK,
  formatFamilySkillNote,
  getPackStats,
  mergeFamilySeedPack,
};

export type {
  FamilySeedPack,
  FamilySeedPackStats,
  FamilySeedSkillSpec,
  FamilyTier,
};

export const EXTRA_FAMILY_SEED_PACKS: readonly FamilySeedPack[] = [
  SUPERMALE_SEED_PACK,
  SUPERHUMAN_SEED_PACK,
  ACE_SEED_PACK,
];

export function getFamilySeedPackById(
  packId: string,
): FamilySeedPack | undefined {
  return EXTRA_FAMILY_SEED_PACKS.find((p) => p.id === packId);
}

/**
 * Auto-seeds each extra family pack ONLY when:
 * 1) its pack ID has not already been recorded in `appliedSeedPacks`, AND
 * 2) that family currently has zero skills in `existingSkills`.
 *
 * This guarantees existing user-customized skills are never overwritten on boot.
 */
export function mergeMissingEmptyFamilySeedPacks(
  existingSkills: LevelUpSkillNode[],
  existingConfig: LevelUpConfig,
): {
  skills: LevelUpSkillNode[];
  config: LevelUpConfig;
  appliedCount: number;
} {
  let skills = existingSkills;
  let config = normalizeLevelUpConfig(existingConfig);
  let appliedCount = 0;

  for (const pack of EXTRA_FAMILY_SEED_PACKS) {
    const alreadyApplied = (config.appliedSeedPacks ?? []).includes(pack.id);
    if (alreadyApplied) continue;
    const hasFamilySkills = skills.some((s) => s.family === pack.family);
    if (hasFamilySkills) continue;

    const merged = mergeFamilySeedPack(skills, config, pack);
    skills = merged.skills;
    config = merged.config;
    appliedCount += 1;
  }

  return { skills, config, appliedCount };
}
