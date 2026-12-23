import type { LevelUpSkillNode } from "../../types/levelUp";
import { compareSkillsByManualOrder } from "../../lib/levelUpUtils";

export type SkillDropIntent = "before" | "after" | "nest";

export function getSkillDropIntent(
  clientX: number,
  clientY: number,
  rect: DOMRect,
  layout: "vertical" | "wrapped",
): SkillDropIntent {
  if (layout === "wrapped") {
    const w = Math.max(rect.width, 1);
    const ratioX = (clientX - rect.left) / w;
    if (ratioX < 0.28) return "before";
    if (ratioX > 0.72) return "after";
    return "nest";
  }
  const h = Math.max(rect.height, 1);
  const ratioY = (clientY - rect.top) / h;
  if (ratioY < 0.28) return "before";
  if (ratioY > 0.72) return "after";
  return "nest";
}

export function buildSubSkillCountMap(
  skills: LevelUpSkillNode[],
): Map<string, number> {
  const validIds = new Set(skills.map((s) => s.id));
  const counts = new Map<string, number>();
  for (const sk of skills) {
    const pid = sk.parentSkillId;
    if (!pid || pid === sk.id || !validIds.has(pid)) continue;
    counts.set(pid, (counts.get(pid) ?? 0) + 1);
  }
  return counts;
}

export function computeSkillReorderUpdates(
  siblings: LevelUpSkillNode[],
  draggedSkill: LevelUpSkillNode,
  targetId: string,
  position: "before" | "after",
  movedPatch: Partial<LevelUpSkillNode> = {},
): Array<{ id: string; patch: Partial<LevelUpSkillNode> }> {
  const sorted = siblings
    .filter((s) => s.id !== draggedSkill.id)
    .slice()
    .sort(compareSkillsByManualOrder);
  const targetIdx = sorted.findIndex((s) => s.id === targetId);
  const insertAt =
    targetIdx === -1
      ? sorted.length
      : position === "before"
        ? targetIdx
        : targetIdx + 1;
  sorted.splice(insertAt, 0, draggedSkill);

  return sorted.map((sk, idx) => ({
    id: sk.id,
    patch:
      sk.id === draggedSkill.id
        ? { ...movedPatch, sortOrder: idx }
        : { sortOrder: idx },
  }));
}

export function isDomainReorderable(groupBy: string): boolean {
  return groupBy === "family" || groupBy === "domain";
}
