export function ensureRichHtml(raw: string | null | undefined): string {
  if (!raw) return "";
  const hasHtml = /<(?:p|div|h[1-6]|ul|ol|li|blockquote|pre|code|table|br|strong|em|a|span)\b/i.test(raw);
  if (hasHtml) return raw;
  const escaped = raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
  return escaped
    .split(/\n{2,}/)
    .map((block) => `<p>${block.replace(/\n/g, "<br/>")}</p>`)
    .join("");
}

export function stripHtmlPlain(raw: string | null | undefined): string {
  if (!raw) return "";
  return raw
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<\/(?:p|div|li|h[1-6]|blockquote)>/gi, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/\s+/g, " ")
    .trim();
}

export function isRichHtmlEmpty(raw: string | null | undefined): boolean {
  return stripHtmlPlain(raw).length === 0 && !/<img\b/i.test(raw ?? "");
}

import {
  BUILTIN_RESOURCE_FORMATS,
  LEVEL_UP_FAMILIES,
  SKILL_LEVELS,
  type LevelUpConfig,
  type LevelUpFamily,
  type LevelUpProofOfWork,
  type LevelUpResource,
  type LevelUpResourceLinkedRef,
  type LevelUpResourceMode,
  type LevelUpResourceStatus,
  type LevelUpResourceType,
  type LevelUpSkillLevel,
  type LevelUpSkillNode,
  type LevelUpSkillStatus,
} from "../types/levelUp";

export const DEFAULT_DOMAINS_BY_FAMILY: Record<LevelUpFamily, string[]> = {
  "AI & Technology": [
    "Computer Science & Fundamentals",
    "Programming Languages & Paradigms",
    "Software Engineering & Architecture",
    "Front-End Engineering",
    "Back-End Engineering",
    "Databases & Data Engineering",
    "DevOps, Cloud & Infrastructure",
    "Software Quality, Testing & Security",
    "AI & Machine Learning",
    "LLM & Generative AI Engineering",
    "AI Agents & Automation",
    "AI Integration & Product Engineering",
    "Software Product & Systems Design",
  ],
  Supermale: [
    "Presence & Charisma",
    "Style & Grooming",
    "Social Dynamics",
    "Communication",
  ],
  "Superhuman & Combatbuilding": [
    "Strength & Hypertrophy",
    "Combat & Striking",
    "Mobility & Recovery",
    "Metabolic & Longevity",
  ],
  "Ace of All Trades": [
    "Writing & Storytelling",
    "Strategy & Finance",
    "Design & Taste",
    "Life Systems",
  ],
};

export function levelUpUid(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

export const DEFAULT_FAMILY_SLOT_LIMIT = 3;
export const MIN_FAMILY_SLOT_LIMIT = 1;
export const MAX_FAMILY_SLOT_LIMIT = 6;

export function clampSlotLimit(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return DEFAULT_FAMILY_SLOT_LIMIT;
  }
  return Math.max(
    MIN_FAMILY_SLOT_LIMIT,
    Math.min(MAX_FAMILY_SLOT_LIMIT, Math.round(value)),
  );
}

export function createDefaultLevelUpConfig(): LevelUpConfig {
  const slotLimitByFamily: Record<string, number> = {};
  for (const fam of LEVEL_UP_FAMILIES) {
    slotLimitByFamily[fam] = DEFAULT_FAMILY_SLOT_LIMIT;
  }
  return {
    quietDays: 7,
    staleDays: 14,
    splitView: false,
    customResourceFormats: [],
    customFamilies: [],
    slotLimitByFamily,
    domainsByFamily: {
      "AI & Technology": [...DEFAULT_DOMAINS_BY_FAMILY["AI & Technology"]],
      Supermale: [...DEFAULT_DOMAINS_BY_FAMILY.Supermale],
      "Superhuman & Combatbuilding": [
        ...DEFAULT_DOMAINS_BY_FAMILY["Superhuman & Combatbuilding"],
      ],
      "Ace of All Trades": [...DEFAULT_DOMAINS_BY_FAMILY["Ace of All Trades"]],
    },
  };
}

export function getAllLevelUpFamilies(
  config?: Partial<LevelUpConfig> | null,
  skills?: LevelUpSkillNode[],
  resources?: LevelUpResource[],
): LevelUpFamily[] {
  const seen = new Set<string>();
  const ordered: string[] = [];
  const push = (fam?: string | null) => {
    const clean = typeof fam === "string" ? fam.trim() : "";
    if (!clean || seen.has(clean)) return;
    seen.add(clean);
    ordered.push(clean);
  };
  if (Array.isArray(config?.familyOrder)) {
    for (const fam of config.familyOrder) push(fam);
  }
  for (const fam of LEVEL_UP_FAMILIES) push(fam);
  if (Array.isArray(config?.customFamilies)) {
    for (const fam of config.customFamilies) push(fam);
  }
  if (config?.domainsByFamily && typeof config.domainsByFamily === "object") {
    for (const fam of Object.keys(config.domainsByFamily)) push(fam);
  }
  if (Array.isArray(skills)) {
    for (const sk of skills) push(sk.family);
  }
  if (Array.isArray(resources)) {
    for (const r of resources) {
      if (r.family) push(r.family);
    }
  }
  return ordered;
}

export function getFamilySlotLimit(
  config: Partial<LevelUpConfig> | null | undefined,
  family: LevelUpFamily | null | undefined,
): number {
  if (!family) return DEFAULT_FAMILY_SLOT_LIMIT;
  return clampSlotLimit(config?.slotLimitByFamily?.[family]);
}

export function normalizeLevelUpConfig(
  raw?: Partial<LevelUpConfig> | null,
): LevelUpConfig {
  const base = createDefaultLevelUpConfig();
  if (!raw || typeof raw !== "object") return base;

  const quietDays =
    typeof raw.quietDays === "number" && Number.isFinite(raw.quietDays)
      ? Math.max(1, Math.min(90, Math.round(raw.quietDays)))
      : base.quietDays;

  const rawStale =
    typeof raw.staleDays === "number" && Number.isFinite(raw.staleDays)
      ? Math.max(2, Math.min(180, Math.round(raw.staleDays)))
      : base.staleDays;
  const staleDays = Math.max(quietDays + 1, rawStale);

  const customResourceFormats = Array.isArray(raw.customResourceFormats)
    ? Array.from(
        new Set(
          raw.customResourceFormats
            .filter((s): s is string => typeof s === "string")
            .map((s) => s.trim())
            .filter(
              (s) =>
                s.length > 0 &&
                !(BUILTIN_RESOURCE_FORMATS as readonly string[]).includes(
                  s.toLowerCase(),
                ),
            ),
        ),
      )
    : [];

  const defaultLower = new Set(LEVEL_UP_FAMILIES.map((f) => f.toLowerCase()));
  const customFamilies: string[] = [];
  const customSeen = new Set<string>();
  const registerCustom = (val: unknown) => {
    if (typeof val !== "string") return;
    const clean = val.trim();
    if (!clean) return;
    const key = clean.toLowerCase();
    if (defaultLower.has(key) || customSeen.has(key)) return;
    customSeen.add(key);
    customFamilies.push(clean);
  };
  if (Array.isArray(raw.customFamilies)) {
    for (const fam of raw.customFamilies) registerCustom(fam);
  }
  if (raw.domainsByFamily && typeof raw.domainsByFamily === "object") {
    for (const fam of Object.keys(raw.domainsByFamily)) registerCustom(fam);
  }

  const allFamilies = [...LEVEL_UP_FAMILIES, ...customFamilies];

  const domainsByFamily: Record<LevelUpFamily, string[]> = {
    ...base.domainsByFamily,
  };
  for (const family of allFamilies) {
    const rawList =
      raw.domainsByFamily && typeof raw.domainsByFamily === "object"
        ? raw.domainsByFamily[family]
        : undefined;
    if (Array.isArray(rawList)) {
      const cleaned = Array.from(
        new Set(
          rawList
            .filter((d): d is string => typeof d === "string")
            .map((d) => d.trim())
            .filter(Boolean),
        ),
      );
      if (cleaned.length > 0) {
        domainsByFamily[family] = cleaned;
        continue;
      }
    }
    if (!domainsByFamily[family] || domainsByFamily[family].length === 0) {
      domainsByFamily[family] = ["Foundations"];
    }
  }

  const slotLimitByFamily: Record<string, number> = {
    ...base.slotLimitByFamily,
  };
  if (raw.slotLimitByFamily && typeof raw.slotLimitByFamily === "object") {
    for (const family of allFamilies) {
      if (family in raw.slotLimitByFamily) {
        slotLimitByFamily[family] = clampSlotLimit(
          raw.slotLimitByFamily[family],
        );
      }
    }
  }
  for (const family of allFamilies) {
    if (!(family in slotLimitByFamily)) {
      slotLimitByFamily[family] = DEFAULT_FAMILY_SLOT_LIMIT;
    }
  }

  const familyOrder = Array.isArray(raw.familyOrder)
    ? Array.from(
        new Set(
          raw.familyOrder
            .filter((f): f is string => typeof f === "string")
            .map((f) => f.trim())
            .filter(Boolean),
        ),
      )
    : undefined;

  const appliedSeedPacks = Array.isArray(raw.appliedSeedPacks)
    ? Array.from(
        new Set(
          raw.appliedSeedPacks
            .filter((id): id is string => typeof id === "string")
            .map((id) => id.trim())
            .filter(Boolean),
        ),
      )
    : undefined;

  return {
    quietDays,
    staleDays,
    splitView: Boolean(raw.splitView),
    customResourceFormats,
    customFamilies,
    ...(familyOrder && familyOrder.length > 0 ? { familyOrder } : {}),
    ...(appliedSeedPacks && appliedSeedPacks.length > 0
      ? { appliedSeedPacks }
      : {}),
    slotLimitByFamily,
    domainsByFamily,
  };
}

export function createEmptyFamilyStarterSkills(
  family: LevelUpFamily,
  initialDomain?: string,
): LevelUpSkillNode[] {
  const now = new Date().toISOString();
  const domain = initialDomain?.trim() || "Foundations";
  return [1, 2, 3].map((idx) => ({
    id: levelUpUid("skn"),
    name: `${domain} Skill ${idx}`,
    domain,
    family: family.trim(),
    level: "novice",
    status: "locked",
    prerequisiteIds: [],
    proofOfWork: [],
    notes: null,
    sortOrder: idx - 1,
    createdAt: now,
    updatedAt: now,
  }));
}

export function migrateLevelUpResourceFamilies(
  resources: LevelUpResource[],
  skills: LevelUpSkillNode[],
): LevelUpResource[] {
  const skillsById = new Map(skills.map((s) => [s.id, s]));
  return resources.map((r) => {
    if (r.family !== undefined) return r;
    const firstSkill = r.skillIds
      .map((id) => skillsById.get(id))
      .find((sk): sk is LevelUpSkillNode => Boolean(sk));
    return {
      ...r,
      family: firstSkill ? firstSkill.family : null,
    };
  });
}

export function getAllResourceFormats(config: LevelUpConfig): string[] {
  return [...BUILTIN_RESOURCE_FORMATS, ...config.customResourceFormats];
}

export function formatResourceKindLabel(format: string): string {
  const clean = (format || "course").trim();
  if (!clean) return "Course";
  if (clean.toLowerCase() === "docs") return "Docs";
  return clean.charAt(0).toUpperCase() + clean.slice(1);
}

export function computeResourceProgress(
  resource: Pick<LevelUpResource, "checklist" | "manualProgressPercent">,
): number {
  if (Array.isArray(resource.checklist) && resource.checklist.length > 0) {
    const done = resource.checklist.filter((item) => item.completed).length;
    return Math.round((done / resource.checklist.length) * 100);
  }
  const manual =
    typeof resource.manualProgressPercent === "number" &&
    Number.isFinite(resource.manualProgressPercent)
      ? resource.manualProgressPercent
      : 0;
  return Math.max(0, Math.min(100, Math.round(manual)));
}

export function clampProgress(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

export function getSkillLevelIndex(level: LevelUpSkillLevel): number {
  const idx = SKILL_LEVELS.indexOf(level);
  return idx >= 0 ? idx : 0;
}

export function getSkillProficiencyForDossier(
  level: LevelUpSkillLevel,
): 1 | 2 | 3 | 4 | 5 {
  switch (level) {
    case "novice":
      return 1;
    case "power-user":
      return 2;
    case "competent":
      return 3;
    case "proficient":
      return 4;
    case "automated-expert":
      return 5;
  }
}

export interface ResourceStalenessInfo {
  state: "fresh" | "quiet" | "stale";
  daysSince: number | null;
  label: string;
}

export function getResourceStaleness(
  resource: Pick<LevelUpResource, "lastSessionAt" | "startedAt" | "createdAt">,
  quietDays: number,
  staleDays: number,
  nowMs = Date.now(),
): ResourceStalenessInfo {
  const refIso =
    resource.lastSessionAt || resource.startedAt || resource.createdAt;
  if (!refIso) {
    return { state: "quiet", daysSince: null, label: "No session yet" };
  }
  const refMs = Date.parse(refIso);
  if (Number.isNaN(refMs)) {
    return { state: "quiet", daysSince: null, label: "No session yet" };
  }
  const daysSince = Math.max(0, Math.floor((nowMs - refMs) / 86_400_000));
  const sessionLabel = resource.lastSessionAt
    ? daysSince === 0
      ? "Today"
      : daysSince === 1
        ? "1d ago"
        : `${daysSince}d ago`
    : daysSince === 0
      ? "Started today"
      : `No session · ${daysSince}d`;

  if (daysSince >= staleDays) {
    return { state: "stale", daysSince, label: sessionLabel };
  }
  if (daysSince >= quietDays) {
    return { state: "quiet", daysSince, label: sessionLabel };
  }
  return { state: "fresh", daysSince, label: sessionLabel };
}

export function normalizeLevelUpResource(
  raw: Partial<LevelUpResource>,
  opts?: { preserveWhitespace?: boolean },
): LevelUpResource {
  const preserve = Boolean(opts?.preserveWhitespace);
  const now = new Date().toISOString();
  const status: LevelUpResourceStatus =
    raw.status === "active" ||
    raw.status === "backlog" ||
    raw.status === "completed" ||
    raw.status === "dropped"
      ? raw.status
      : "backlog";
  const type: LevelUpResourceType =
    raw.type === "just-in-time" || raw.type === "just-in-case"
      ? raw.type
      : "just-in-time";
  const mode: LevelUpResourceMode =
    raw.mode === "learn" || raw.mode === "build" ? raw.mode : "learn";
  const checklist = Array.isArray(raw.checklist)
    ? raw.checklist
        .filter((c) => c && typeof c === "object" && typeof c.label === "string")
        .map((c) => ({
          id: typeof c.id === "string" && c.id ? c.id : levelUpUid("chk"),
          label: preserve ? c.label : c.label.trim(),
          completed: Boolean(c.completed),
        }))
        .filter((c) => preserve || c.label.length > 0)
    : [];

  const manualProgressPercent = clampProgress(
    typeof raw.manualProgressPercent === "number"
      ? raw.manualProgressPercent
      : typeof raw.progressPercent === "number"
        ? raw.progressPercent
        : 0,
  );

  const slotIndex: number | null =
    status === "active" &&
    typeof raw.slotIndex === "number" &&
    Number.isInteger(raw.slotIndex) &&
    raw.slotIndex >= MIN_FAMILY_SLOT_LIMIT &&
    raw.slotIndex <= MAX_FAMILY_SLOT_LIMIT
      ? raw.slotIndex
      : null;

  const family: LevelUpFamily | null | undefined =
    raw.family === null
      ? null
      : typeof raw.family === "string"
        ? raw.family.trim() || null
        : undefined;

  const linkedRef: LevelUpResourceLinkedRef | null =
    raw.linkedRef &&
    typeof raw.linkedRef === "object" &&
    (raw.linkedRef.kind === "library" ||
      raw.linkedRef.kind === "note" ||
      raw.linkedRef.kind === "ai-vault" ||
      raw.linkedRef.kind === "list") &&
    typeof raw.linkedRef.id === "string" &&
    raw.linkedRef.id.trim().length > 0
      ? {
          kind: raw.linkedRef.kind,
          id: raw.linkedRef.id,
          listId: raw.linkedRef.listId,
          label: raw.linkedRef.label,
        }
      : null;

  const keepStr = (v: unknown): string | null =>
    typeof v === "string"
      ? preserve
        ? v.length > 0
          ? v
          : null
        : v.trim()
          ? v.trim()
          : null
      : null;

  const normalized: LevelUpResource = {
    id: typeof raw.id === "string" && raw.id ? raw.id : levelUpUid("lur"),
    title:
      typeof raw.title === "string"
        ? preserve
          ? raw.title
          : raw.title.trim() || "Untitled"
        : "Untitled",
    platformOrAuthor:
      typeof raw.platformOrAuthor === "string"
        ? preserve
          ? raw.platformOrAuthor
          : raw.platformOrAuthor.trim()
        : "",
    url: keepStr(raw.url),
    status,
    type,
    mode,
    format:
      typeof raw.format === "string" && raw.format.trim()
        ? raw.format.trim()
        : "course",
    checklist,
    manualProgressPercent,
    progressPercent: 0,
    lastSessionAt:
      typeof raw.lastSessionAt === "string" && raw.lastSessionAt
        ? raw.lastSessionAt
        : null,
    description: keepStr(raw.description),
    family,
    slotIndex,
    skillIds: Array.isArray(raw.skillIds)
      ? Array.from(
          new Set(raw.skillIds.filter((s): s is string => typeof s === "string" && s.length > 0)),
        )
      : [],
    nextStep: keepStr(raw.nextStep),
    reason: keepStr(raw.reason),
    dropReason: keepStr(raw.dropReason),
    linkedRef,
    startedAt: raw.startedAt ?? null,
    completedAt: raw.completedAt ?? null,
    droppedAt: raw.droppedAt ?? null,
    createdAt: typeof raw.createdAt === "string" && raw.createdAt ? raw.createdAt : now,
    updatedAt: typeof raw.updatedAt === "string" && raw.updatedAt ? raw.updatedAt : now,
  };
  normalized.progressPercent = computeResourceProgress(normalized);
  return normalized;
}

export function normalizeLevelUpSkill(
  raw: Partial<LevelUpSkillNode>,
  opts?: { preserveWhitespace?: boolean },
): LevelUpSkillNode {
  const preserve = Boolean(opts?.preserveWhitespace);
  const now = new Date().toISOString();
  const family: LevelUpFamily =
    typeof raw.family === "string" && raw.family.trim().length > 0
      ? raw.family.trim()
      : "AI & Technology";

  const rawLevel = String(raw.level ?? "");
  const level: LevelUpSkillLevel =
    rawLevel === "automated" || rawLevel === "expert"
      ? "automated-expert"
      : (SKILL_LEVELS as readonly string[]).includes(rawLevel)
        ? (rawLevel as LevelUpSkillLevel)
        : "novice";

  const status: LevelUpSkillStatus =
    raw.status === "locked" ||
    raw.status === "leveling-up" ||
    raw.status === "self-identity"
      ? raw.status
      : "locked";

  const proofOfWork: LevelUpProofOfWork[] = Array.isArray(raw.proofOfWork)
    ? raw.proofOfWork
        .filter((p) => p && typeof p === "object" && typeof p.title === "string")
        .map((p) => ({
          id: typeof p.id === "string" && p.id ? p.id : levelUpUid("pow"),
          title: preserve ? p.title : p.title.trim(),
          url: typeof p.url === "string" && (preserve ? p.url : p.url.trim()) ? (preserve ? p.url : p.url.trim()) : undefined,
          completedAt:
            typeof p.completedAt === "string" && p.completedAt
              ? p.completedAt
              : now,
          achievementEntryId:
            typeof p.achievementEntryId === "string" && p.achievementEntryId
              ? p.achievementEntryId
              : undefined,
        }))
        .filter((p) => preserve || p.title.length > 0)
    : [];

  const selfId = typeof raw.id === "string" && raw.id ? raw.id : levelUpUid("skn");
  const normalizedPrereqs = Array.isArray(raw.prerequisiteIds)
    ? Array.from(
        new Set(
          raw.prerequisiteIds.filter(
            (id): id is string =>
              typeof id === "string" && id.length > 0 && id !== selfId,
          ),
        ),
      )
    : [];

  let parentSkillId: string | null = null;
  if (raw.parentSkillId !== undefined) {
    parentSkillId =
      typeof raw.parentSkillId === "string" &&
      raw.parentSkillId.length > 0 &&
      raw.parentSkillId !== selfId
        ? raw.parentSkillId
        : null;
  } else if (normalizedPrereqs.length > 0) {
    parentSkillId = normalizedPrereqs[0];
  }

  return {
    id: selfId,
    name:
      typeof raw.name === "string"
        ? preserve
          ? raw.name
          : raw.name.trim() || "Untitled Skill"
        : "Untitled Skill",
    domain:
      typeof raw.domain === "string" && raw.domain.trim()
        ? raw.domain.trim()
        : DEFAULT_DOMAINS_BY_FAMILY[family][0],
    family,
    level,
    status,
    prerequisiteIds: normalizedPrereqs,
    parentSkillId,
    proofOfWork,
    notes:
      typeof raw.notes === "string"
        ? preserve
          ? raw.notes.length > 0
            ? raw.notes
            : null
          : raw.notes.trim()
            ? raw.notes.trim()
            : null
        : null,
    linkedHabitIds: Array.isArray(raw.linkedHabitIds)
      ? Array.from(
          new Set(
            raw.linkedHabitIds.filter(
              (id): id is string => typeof id === "string" && id.length > 0,
            ),
          ),
        )
      : [],
    sortOrder: typeof raw.sortOrder === "number" ? raw.sortOrder : undefined,
    createdAt: typeof raw.createdAt === "string" && raw.createdAt ? raw.createdAt : now,
    updatedAt: typeof raw.updatedAt === "string" && raw.updatedAt ? raw.updatedAt : now,
  };
}

// ============================================================================
// Parent Skill / Sub-Skills Hierarchy & Manual Ordering Helpers
// ============================================================================

export function resolveSkillParentId(
  skill: LevelUpSkillNode,
  validIds?: Set<string>,
): string | null {
  const pid = skill.parentSkillId ?? null;
  if (!pid || pid === skill.id) return null;
  if (validIds && !validIds.has(pid)) return null;
  return pid;
}

export function getSkillDescendants(
  skills: LevelUpSkillNode[],
  rootId: string,
): Set<string> {
  const childrenByParent = new Map<string, string[]>();
  for (const sk of skills) {
    const pid = sk.parentSkillId ?? null;
    if (!pid || pid === sk.id) continue;
    const list = childrenByParent.get(pid);
    if (list) list.push(sk.id);
    else childrenByParent.set(pid, [sk.id]);
  }
  const result = new Set<string>();
  const stack = [...(childrenByParent.get(rootId) ?? [])];
  while (stack.length > 0) {
    const cur = stack.pop()!;
    if (result.has(cur) || cur === rootId) continue;
    result.add(cur);
    const kids = childrenByParent.get(cur);
    if (kids) {
      for (const k of kids) stack.push(k);
    }
  }
  return result;
}

export function wouldCreateSkillCycle(
  skills: LevelUpSkillNode[],
  skillId: string,
  candidateParentId: string | null | undefined,
): boolean {
  if (!candidateParentId) return false;
  if (candidateParentId === skillId) return true;
  const descendants = getSkillDescendants(skills, skillId);
  return descendants.has(candidateParentId);
}

export function compareSkillsByManualOrder(
  a: LevelUpSkillNode,
  b: LevelUpSkillNode,
): number {
  const hasA = typeof a.sortOrder === "number" && Number.isFinite(a.sortOrder);
  const hasB = typeof b.sortOrder === "number" && Number.isFinite(b.sortOrder);
  if (hasA && hasB && a.sortOrder !== b.sortOrder) {
    return (a.sortOrder as number) - (b.sortOrder as number);
  }
  if (hasA !== hasB) return hasA ? -1 : 1;
  const rankDiff = getSkillLevelIndex(b.level) - getSkillLevelIndex(a.level);
  if (rankDiff !== 0) return rankDiff;
  return a.name.localeCompare(b.name);
}

export function getDirectSubSkills(
  skills: LevelUpSkillNode[],
  parentId: string,
): LevelUpSkillNode[] {
  return skills
    .filter((sk) => sk.parentSkillId === parentId && sk.id !== parentId)
    .sort(compareSkillsByManualOrder);
}

export function arrayMoveItem<T>(arr: T[], fromIndex: number, toIndex: number): T[] {
  if (
    fromIndex === toIndex ||
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= arr.length ||
    toIndex >= arr.length
  ) {
    return arr;
  }
  const next = arr.slice();
  const [item] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, item);
  return next;
}

// ============================================================================
// Deterministic Tiered DAG Layout for Desktop Skill Tree Canvas
// ============================================================================

export interface LayoutNodePosition {
  skill: LevelUpSkillNode;
  x: number;
  y: number;
  tier: number;
  width: number;
  height: number;
}

export interface LayoutLaneRect {
  family: LevelUpFamily;
  domain: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface LayoutEdge {
  id: string;
  fromId: string;
  toId: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface SkillTreeLayoutResult {
  nodes: LayoutNodePosition[];
  lanes: LayoutLaneRect[];
  edges: LayoutEdge[];
  canvasWidth: number;
  canvasHeight: number;
}

export function computeSkillTreeLayout(
  skills: LevelUpSkillNode[],
  domainsByFamily: Record<LevelUpFamily, string[]>,
): SkillTreeLayoutResult {
  const NODE_W = 216;
  const NODE_H = 88;
  const TIER_GAP_X = 64;
  const NODE_GAP_Y = 18;
  const LANE_PAD_X = 24;
  const LANE_PAD_TOP = 44;
  const LANE_PAD_BOTTOM = 20;
  const LANE_GAP_Y = 22;
  const OUTER_PAD = 32;

  const byId = new Map(skills.map((s) => [s.id, s]));

  // Compute topological tier within the visible subset (cycle-safe)
  const tierMemo = new Map<string, number>();
  const visiting = new Set<string>();
  const computeTier = (id: string): number => {
    if (tierMemo.has(id)) return tierMemo.get(id)!;
    if (visiting.has(id)) return 0;
    visiting.add(id);
    const skill = byId.get(id);
    let maxParent = -1;
    if (skill) {
      const pid = skill.parentSkillId;
      if (pid && byId.has(pid) && pid !== skill.id) {
        const parent = byId.get(pid)!;
        if (parent.family === skill.family) {
          maxParent = Math.max(maxParent, computeTier(pid));
        }
      }
    }
    visiting.delete(id);
    const tier = maxParent + 1;
    tierMemo.set(id, tier);
    return tier;
  };

  for (const s of skills) computeTier(s.id);

  const globalMaxTier = Math.max(
    0,
    ...skills.map((s) => tierMemo.get(s.id) ?? 0),
  );

  // Group into ordered lanes: Family order -> configured Domain order -> extra domains
  const grouped = new Map<string, { family: LevelUpFamily; domain: string; items: LevelUpSkillNode[] }>();
  for (const s of skills) {
    const key = `${s.family}::${s.domain}`;
    if (!grouped.has(key)) {
      grouped.set(key, { family: s.family, domain: s.domain, items: [] });
    }
    grouped.get(key)!.items.push(s);
  }

  const orderedLanes = Array.from(grouped.values()).sort((a, b) => {
    const fiA = (LEVEL_UP_FAMILIES as readonly string[]).indexOf(a.family);
    const fiB = (LEVEL_UP_FAMILIES as readonly string[]).indexOf(b.family);
    const fRankA = fiA === -1 ? 999 : fiA;
    const fRankB = fiB === -1 ? 999 : fiB;
    if (fRankA !== fRankB) return fRankA - fRankB;
    if (a.family !== b.family) return a.family.localeCompare(b.family);
    const domList = domainsByFamily[a.family] ?? [];
    const diA = domList.indexOf(a.domain);
    const diB = domList.indexOf(b.domain);
    const rankA = diA === -1 ? 999 : diA;
    const rankB = diB === -1 ? 999 : diB;
    if (rankA !== rankB) return rankA - rankB;
    return a.domain.localeCompare(b.domain);
  });

  const laneWidth =
    LANE_PAD_X * 2 +
    (globalMaxTier + 1) * NODE_W +
    globalMaxTier * TIER_GAP_X;

  const nodes: LayoutNodePosition[] = [];
  const lanes: LayoutLaneRect[] = [];
  const nodePosById = new Map<string, LayoutNodePosition>();

  let currentY = OUTER_PAD;
  for (const lane of orderedLanes) {
    const byTier = new Map<number, LevelUpSkillNode[]>();
    for (const item of lane.items) {
      const t = tierMemo.get(item.id) ?? 0;
      if (!byTier.has(t)) byTier.set(t, []);
      byTier.get(t)!.push(item);
    }

    let maxStack = 1;
    for (const list of byTier.values()) {
      list.sort(
        (a, b) =>
          (a.sortOrder ?? 999) - (b.sortOrder ?? 999) ||
          a.name.localeCompare(b.name),
      );
      maxStack = Math.max(maxStack, list.length);
    }

    const innerH = maxStack * NODE_H + (maxStack - 1) * NODE_GAP_Y;
    const laneH = LANE_PAD_TOP + innerH + LANE_PAD_BOTTOM;

    lanes.push({
      family: lane.family,
      domain: lane.domain,
      x: OUTER_PAD,
      y: currentY,
      width: Math.max(laneWidth, 420),
      height: laneH,
    });

    for (const [tier, list] of byTier.entries()) {
      const stackH = list.length * NODE_H + (list.length - 1) * NODE_GAP_Y;
      const startY = currentY + LANE_PAD_TOP + Math.round((innerH - stackH) / 2);
      const x = OUTER_PAD + LANE_PAD_X + tier * (NODE_W + TIER_GAP_X);
      list.forEach((skill, idx) => {
        const pos: LayoutNodePosition = {
          skill,
          x,
          y: startY + idx * (NODE_H + NODE_GAP_Y),
          tier,
          width: NODE_W,
          height: NODE_H,
        };
        nodes.push(pos);
        nodePosById.set(skill.id, pos);
      });
    }

    currentY += laneH + LANE_GAP_Y;
  }

  const edges: LayoutEdge[] = [];
  for (const s of skills) {
    const target = nodePosById.get(s.id);
    if (!target) continue;
    const pid = s.parentSkillId;
    if (!pid || pid === s.id) continue;
    const source = nodePosById.get(pid);
    if (!source) continue;
    edges.push({
      id: `${pid}->${s.id}`,
      fromId: pid,
      toId: s.id,
      x1: source.x + source.width,
      y1: source.y + source.height / 2,
      x2: target.x,
      y2: target.y + target.height / 2,
    });
  }

  const canvasWidth =
    Math.max(laneWidth, 420) + OUTER_PAD * 2;
  const canvasHeight = Math.max(320, currentY - LANE_GAP_Y + OUTER_PAD);

  return { nodes, lanes, edges, canvasWidth, canvasHeight };
}

// ============================================================================
// Starter Seed Data Across All 4 Families
// ============================================================================

export function createSeedLevelUpData(): {
  skills: LevelUpSkillNode[];
  resources: LevelUpResource[];
  config: LevelUpConfig;
} {
  const now = Date.now();
  const daysAgo = (d: number) => new Date(now - d * 86_400_000).toISOString();

  const skills: LevelUpSkillNode[] = [
    // AI & Technology
    {
      id: "lu-sk-ts",
      name: "TypeScript",
      domain: "Frontend",
      family: "AI & Technology",
      level: "proficient",
      status: "self-identity",
      prerequisiteIds: [],
      proofOfWork: [
        {
          id: "pow-ts-1",
          title: "Typed local-first sync engine schema",
          completedAt: daysAgo(45),
        },
      ],
      notes: "Comfortable with discriminated unions, generics, and strict narrowing.",
      linkedHabitIds: [],
      createdAt: daysAgo(120),
      updatedAt: daysAgo(10),
    },
    {
      id: "lu-sk-react",
      name: "React & App Router",
      domain: "Frontend",
      family: "AI & Technology",
      level: "competent",
      status: "leveling-up",
      prerequisiteIds: ["lu-sk-ts"],
      proofOfWork: [
        {
          id: "pow-react-1",
          title: "Kanso modular workspace UI",
          completedAt: daysAgo(20),
        },
      ],
      notes: "Deepening server/client boundaries and rendering performance.",
      linkedHabitIds: [],
      createdAt: daysAgo(90),
      updatedAt: daysAgo(3),
    },
    {
      id: "lu-sk-pg",
      name: "PostgreSQL",
      domain: "Backend",
      family: "AI & Technology",
      level: "competent",
      status: "leveling-up",
      prerequisiteIds: [],
      proofOfWork: [],
      notes: "Working on indexing strategies, CTEs, and query plan reading.",
      linkedHabitIds: [],
      createdAt: daysAgo(70),
      updatedAt: daysAgo(5),
    },
    {
      id: "lu-sk-rag",
      name: "RAG & Vector Search",
      domain: "AI Engineering",
      family: "AI & Technology",
      level: "power-user",
      status: "leveling-up",
      prerequisiteIds: ["lu-sk-ts", "lu-sk-pg"],
      proofOfWork: [],
      notes: "Hybrid retrieval, chunking evaluation, and citation fidelity.",
      linkedHabitIds: [],
      createdAt: daysAgo(40),
      updatedAt: daysAgo(2),
    },
    {
      id: "lu-sk-docker",
      name: "Docker & CI",
      domain: "DevOps & Testing",
      family: "AI & Technology",
      level: "novice",
      status: "locked",
      prerequisiteIds: ["lu-sk-pg"],
      proofOfWork: [],
      notes: null,
      linkedHabitIds: [],
      createdAt: daysAgo(30),
      updatedAt: daysAgo(30),
    },

    // Supermale
    {
      id: "lu-sk-voice",
      name: "Vocal Projection & Cadence",
      domain: "Communication",
      family: "Supermale",
      level: "competent",
      status: "leveling-up",
      prerequisiteIds: [],
      proofOfWork: [
        {
          id: "pow-voice-1",
          title: "Recorded 10 daily 2-minute impromptu briefings",
          completedAt: daysAgo(12),
        },
      ],
      notes: "Slow down ending phrases, breathe from diaphragm, hold pauses.",
      linkedHabitIds: [],
      createdAt: daysAgo(80),
      updatedAt: daysAgo(4),
    },
    {
      id: "lu-sk-style",
      name: "Capsule Wardrobe & Fit",
      domain: "Style & Grooming",
      family: "Supermale",
      level: "power-user",
      status: "leveling-up",
      prerequisiteIds: [],
      proofOfWork: [],
      notes: "Tailoring basics, neutral textures, and effortless layering.",
      linkedHabitIds: [],
      createdAt: daysAgo(60),
      updatedAt: daysAgo(16),
    },
    {
      id: "lu-sk-presence",
      name: "Grounded Social Presence",
      domain: "Presence & Charisma",
      family: "Supermale",
      level: "power-user",
      status: "locked",
      prerequisiteIds: ["lu-sk-voice", "lu-sk-style"],
      proofOfWork: [],
      notes: "Calm eye contact, relaxed posture, active listening under pressure.",
      linkedHabitIds: [],
      createdAt: daysAgo(50),
      updatedAt: daysAgo(25),
    },

    // Superhuman & Combatbuilding
    {
      id: "lu-sk-strength",
      name: "Progressive Barbell Strength",
      domain: "Strength & Hypertrophy",
      family: "Superhuman & Combatbuilding",
      level: "proficient",
      status: "self-identity",
      prerequisiteIds: [],
      proofOfWork: [
        {
          id: "pow-str-1",
          title: "Completed 16-week hypertrophy & strength block",
          completedAt: daysAgo(28),
        },
      ],
      notes: "Consistent compound lifts with clean tempo and logbook tracking.",
      linkedHabitIds: [],
      createdAt: daysAgo(150),
      updatedAt: daysAgo(1),
    },
    {
      id: "lu-sk-mobility",
      name: "Hip & Thoracic Mobility",
      domain: "Mobility & Recovery",
      family: "Superhuman & Combatbuilding",
      level: "competent",
      status: "leveling-up",
      prerequisiteIds: [],
      proofOfWork: [],
      notes: "Daily 10-minute CARs and loaded end-range stretches.",
      linkedHabitIds: [],
      createdAt: daysAgo(65),
      updatedAt: daysAgo(6),
    },
    {
      id: "lu-sk-boxing",
      name: "Boxing Footwork & Defense",
      domain: "Combat & Striking",
      family: "Superhuman & Combatbuilding",
      level: "power-user",
      status: "leveling-up",
      prerequisiteIds: ["lu-sk-strength", "lu-sk-mobility"],
      proofOfWork: [],
      notes: "Balance on the ball of the foot, jab-cross mechanics, head movement.",
      linkedHabitIds: [],
      createdAt: daysAgo(45),
      updatedAt: daysAgo(8),
    },

    // Ace of All Trades
    {
      id: "lu-sk-writing",
      name: "Crisp Editorial Writing",
      domain: "Writing & Storytelling",
      family: "Ace of All Trades",
      level: "competent",
      status: "leveling-up",
      prerequisiteIds: [],
      proofOfWork: [
        {
          id: "pow-wrt-1",
          title: "Published 3 technical field notes",
          completedAt: daysAgo(18),
        },
      ],
      notes: "Cut filler, front-load the thesis, use concrete examples.",
      linkedHabitIds: [],
      createdAt: daysAgo(90),
      updatedAt: daysAgo(9),
    },
    {
      id: "lu-sk-systems",
      name: "Personal Finance & Allocation",
      domain: "Strategy & Finance",
      family: "Ace of All Trades",
      level: "power-user",
      status: "leveling-up",
      prerequisiteIds: [],
      proofOfWork: [],
      notes: "Runway tracking, automated savings splits, low-fee index strategy.",
      linkedHabitIds: [],
      createdAt: daysAgo(55),
      updatedAt: daysAgo(14),
    },
    {
      id: "lu-sk-design",
      name: "Editorial Visual Taste",
      domain: "Design & Taste",
      family: "Ace of All Trades",
      level: "competent",
      status: "locked",
      prerequisiteIds: ["lu-sk-writing"],
      proofOfWork: [],
      notes: "Hierarchy, restraint, whitespace, and cohesive typography.",
      linkedHabitIds: [],
      createdAt: daysAgo(40),
      updatedAt: daysAgo(20),
    },
  ];

  const resources: LevelUpResource[] = [
    // Active Slot 1 — Fresh, Build mode
    {
      id: "lu-res-1",
      title: "Build a Hybrid RAG Search Prototype",
      platformOrAuthor: "Self-Directed Build",
      url: "https://github.com/pgvector/pgvector",
      status: "active",
      type: "just-in-time",
      mode: "build",
      format: "project",
      checklist: [
        { id: "c1-1", label: "Design chunking & metadata table", completed: true },
        { id: "c1-2", label: "Index embeddings with pgvector", completed: true },
        { id: "c1-3", label: "Blend BM25 + vector ranking", completed: false },
        { id: "c1-4", label: "Write 20-query eval harness", completed: false },
      ],
      manualProgressPercent: 50,
      progressPercent: 50,
      lastSessionAt: daysAgo(1),
      description: "Ship a small real retrieval benchmark over my own notes before reading another AI paper.",
      family: "AI & Technology",
      slotIndex: 1,
      skillIds: ["lu-sk-rag", "lu-sk-pg"],
      nextStep: "Implement reciprocal rank fusion for BM25 + cosine similarity",
      reason: "Needed directly for personal knowledge search experiments.",
      dropReason: null,
      linkedRef: null,
      startedAt: daysAgo(12),
      completedAt: null,
      droppedAt: null,
      createdAt: daysAgo(15),
      updatedAt: daysAgo(1),
    },
    // Active Slot 2 — Quiet, Learn mode
    {
      id: "lu-res-2",
      title: "PostgreSQL Indexing Internals",
      platformOrAuthor: "Use The Index, Luke",
      url: "https://use-the-index-luke.com/",
      status: "active",
      type: "just-in-time",
      mode: "learn",
      format: "docs",
      checklist: [
        { id: "c2-1", label: "B-Tree anatomy & leaf nodes", completed: true },
        { id: "c2-2", label: "Composite index column order", completed: false },
        { id: "c2-3", label: "Covering indexes & partial indexes", completed: false },
      ],
      manualProgressPercent: 33,
      progressPercent: 33,
      lastSessionAt: daysAgo(9),
      description: "Focused pass on EXPLAIN ANALYZE and multi-column index design.",
      family: "AI & Technology",
      slotIndex: 2,
      skillIds: ["lu-sk-pg"],
      nextStep: "Read chapter on composite index selectivity",
      reason: "Directly supports query performance work on the RAG prototype.",
      dropReason: null,
      linkedRef: null,
      startedAt: daysAgo(18),
      completedAt: null,
      droppedAt: null,
      createdAt: daysAgo(22),
      updatedAt: daysAgo(9),
    },
    // Active Slot 1 in Superhuman & Combatbuilding — Stale, no checklist (manual slider demo!)
    {
      id: "lu-res-3",
      title: "Boxing Stance, Guard & Jab Drills",
      platformOrAuthor: "Tony Jeffries",
      url: "https://www.youtube.com/@TonyJeffries",
      status: "active",
      type: "just-in-time",
      mode: "build",
      format: "video",
      checklist: [],
      manualProgressPercent: 40,
      progressPercent: 40,
      lastSessionAt: daysAgo(16),
      description: "3 shadowboxing rounds focusing purely on balance, chin tuck, and returning the jab.",
      family: "Superhuman & Combatbuilding",
      slotIndex: 1,
      skillIds: ["lu-sk-boxing", "lu-sk-mobility"],
      nextStep: "Film 2 rounds of shadowboxing and review rear heel pivot",
      reason: "Anchor twice-weekly conditioning sessions.",
      dropReason: null,
      linkedRef: null,
      startedAt: daysAgo(24),
      completedAt: null,
      droppedAt: null,
      createdAt: daysAgo(25),
      updatedAt: daysAgo(16),
    },
    // Backlog — Just-in-Time
    {
      id: "lu-res-4",
      title: "On Writing Well (Chapters 1–7)",
      platformOrAuthor: "William Zinsser",
      url: null,
      status: "backlog",
      type: "just-in-time",
      mode: "learn",
      format: "book",
      checklist: [
        { id: "c4-1", label: "Simplicity & Clutter", completed: false },
        { id: "c4-2", label: "Style & The Audience", completed: false },
        { id: "c4-3", label: "Rewrite one existing note using the rules", completed: false },
      ],
      manualProgressPercent: 0,
      progressPercent: 0,
      lastSessionAt: null,
      description: "Tighten essays and technical notes by cutting every unnecessary word.",
      family: "Ace of All Trades",
      slotIndex: null,
      skillIds: ["lu-sk-writing"],
      nextStep: null,
      reason: "Will swap into Slot 2 after indexing docs wrap up.",
      dropReason: null,
      linkedRef: null,
      startedAt: null,
      completedAt: null,
      droppedAt: null,
      createdAt: daysAgo(14),
      updatedAt: daysAgo(14),
    },
    {
      id: "lu-res-5",
      title: "Vocal Resonance & Pacing Exercise Pack",
      platformOrAuthor: "Vinh Giang",
      url: null,
      status: "backlog",
      type: "just-in-time",
      mode: "build",
      format: "video",
      checklist: [],
      manualProgressPercent: 0,
      progressPercent: 0,
      lastSessionAt: null,
      description: "Record short speaking drills to build relaxed cadence and projection.",
      family: "Supermale",
      slotIndex: null,
      skillIds: ["lu-sk-voice"],
      nextStep: null,
      reason: "Preparing for upcoming talks and presentations.",
      dropReason: null,
      linkedRef: null,
      startedAt: null,
      completedAt: null,
      droppedAt: null,
      createdAt: daysAgo(10),
      updatedAt: daysAgo(10),
    },
    // Backlog — Just-in-Case (quarantined / muted)
    {
      id: "lu-res-6",
      title: "Full Stack Docker & Kubernetes Deep Dive",
      platformOrAuthor: "Boot.dev",
      url: "https://www.boot.dev/",
      status: "backlog",
      type: "just-in-case",
      mode: "learn",
      format: "course",
      checklist: [],
      manualProgressPercent: 0,
      progressPercent: 0,
      lastSessionAt: null,
      description: "Multi-stage Docker builds, Compose networking, and container orchestration.",
      family: "AI & Technology",
      slotIndex: null,
      skillIds: ["lu-sk-docker"],
      nextStep: null,
      reason: "Relevant only once I start self-hosting multi-service side projects.",
      dropReason: null,
      linkedRef: null,
      startedAt: null,
      completedAt: null,
      droppedAt: null,
      createdAt: daysAgo(35),
      updatedAt: daysAgo(35),
    },
    {
      id: "lu-res-7",
      title: "Typography & Grid Composition Essay Series",
      platformOrAuthor: "Butterick's Practical Typography",
      url: "https://practicaltypography.com/",
      status: "backlog",
      type: "just-in-case",
      mode: "learn",
      format: "article",
      checklist: [],
      manualProgressPercent: 0,
      progressPercent: 0,
      lastSessionAt: null,
      description: "Reference notes on measure, leading, optical alignment, and rhythm.",
      family: "Ace of All Trades",
      slotIndex: null,
      skillIds: ["lu-sk-design"],
      nextStep: null,
      reason: "Good reference when redesigning personal site later this year.",
      dropReason: null,
      linkedRef: null,
      startedAt: null,
      completedAt: null,
      droppedAt: null,
      createdAt: daysAgo(42),
      updatedAt: daysAgo(42),
    },
    // Completed
    {
      id: "lu-res-8",
      title: "TypeScript Handbook: Narrowing & Generics",
      platformOrAuthor: "TypeScript Docs",
      url: "https://www.typescriptlang.org/docs/handbook/intro.html",
      status: "completed",
      type: "just-in-time",
      mode: "learn",
      format: "docs",
      checklist: [
        { id: "c8-1", label: "Discriminated unions & exhaustiveness", completed: true },
        { id: "c8-2", label: "Generic constraints & inference", completed: true },
      ],
      manualProgressPercent: 100,
      progressPercent: 100,
      lastSessionAt: daysAgo(30),
      description: "Used directly to refactor the workspace state types.",
      family: "AI & Technology",
      slotIndex: null,
      skillIds: ["lu-sk-ts"],
      nextStep: null,
      reason: "Needed stricter types for offline sync.",
      dropReason: null,
      linkedRef: null,
      startedAt: daysAgo(48),
      completedAt: daysAgo(30),
      droppedAt: null,
      createdAt: daysAgo(50),
      updatedAt: daysAgo(30),
    },
    // Conscious Drop
    {
      id: "lu-res-9",
      title: "42-Hour Complete Microservices Mega-Course",
      platformOrAuthor: "Online Course Bundle",
      url: null,
      status: "dropped",
      type: "just-in-case",
      mode: "learn",
      format: "course",
      checklist: [],
      manualProgressPercent: 8,
      progressPercent: 8,
      lastSessionAt: daysAgo(60),
      description: "Broad survey of distributed queues, Kubernetes, and service meshes.",
      family: "AI & Technology",
      slotIndex: null,
      skillIds: ["lu-sk-docker"],
      nextStep: null,
      reason: "Saved during an impulse browsing session.",
      dropReason: "Over-engineering for current projects — revisit only with a real scaling problem.",
      linkedRef: null,
      startedAt: daysAgo(65),
      completedAt: null,
      droppedAt: daysAgo(32),
      createdAt: daysAgo(70),
      updatedAt: daysAgo(32),
    },
  ];

  return {
    skills,
    resources,
    config: createDefaultLevelUpConfig(),
  };
}
