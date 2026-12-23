export const LEVEL_UP_FAMILIES = [
  "AI & Technology",
  "Supermale",
  "Superhuman & Combatbuilding",
  "Ace of All Trades",
] as const;

export type LevelUpFamily = string;

export const SKILL_LEVELS = [
  "novice",
  "power-user",
  "competent",
  "proficient",
  "automated-expert",
] as const;

export type LevelUpSkillLevel = (typeof SKILL_LEVELS)[number];

export const SKILL_LEVEL_LABELS: Record<LevelUpSkillLevel, string> = {
  novice: "Novice",
  "power-user": "Power-User",
  competent: "Competent",
  proficient: "Proficient",
  "automated-expert": "Automated / Expert",
};

export type LevelUpSkillStatus = "locked" | "leveling-up" | "self-identity";

export const SKILL_STATUS_LABELS: Record<LevelUpSkillStatus, string> = {
  locked: "Locked",
  "leveling-up": "Leveling Up",
  "self-identity": "Self-Identity",
};

export type LevelUpResourceStatus =
  | "active"
  | "backlog"
  | "completed"
  | "dropped";

export type LevelUpResourceType = "just-in-time" | "just-in-case";

export type LevelUpResourceMode = "learn" | "build";

export const BUILTIN_RESOURCE_FORMATS = [
  "course",
  "article",
  "video",
  "book",
  "project",
  "docs",
] as const;

export type BuiltinResourceFormat = (typeof BUILTIN_RESOURCE_FORMATS)[number];

export interface LevelUpChecklistItem {
  id: string;
  label: string;
  completed: boolean;
}

export type LevelUpLinkedRefKind = "library" | "note" | "ai-vault" | "list";

export interface LevelUpResourceLinkedRef {
  kind: LevelUpLinkedRefKind;
  id: string;
  listId?: string;
  label?: string;
}

export interface LevelUpResource {
  id: string;
  title: string;
  platformOrAuthor: string;
  url: string | null;
  status: LevelUpResourceStatus;
  type: LevelUpResourceType;
  mode: LevelUpResourceMode;
  format: string;
  checklist: LevelUpChecklistItem[];
  manualProgressPercent: number;
  progressPercent: number;
  lastSessionAt: string | null;
  description: string | null;
  family?: LevelUpFamily | null;
  slotIndex: number | null;
  skillIds: string[];
  nextStep?: string | null;
  reason?: string | null;
  dropReason?: string | null;
  linkedRef?: LevelUpResourceLinkedRef | null;
  startedAt?: string | null;
  completedAt?: string | null;
  droppedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface LevelUpProofOfWork {
  id: string;
  title: string;
  url?: string;
  completedAt: string;
  achievementEntryId?: string;
}

export interface LevelUpSkillNode {
  id: string;
  name: string;
  domain: string;
  family: LevelUpFamily;
  level: LevelUpSkillLevel;
  status: LevelUpSkillStatus;
  prerequisiteIds: string[];
  parentSkillId?: string | null;
  proofOfWork: LevelUpProofOfWork[];
  notes: string | null;
  linkedHabitIds?: string[];
  sortOrder?: number;
  createdAt: string;
  updatedAt: string;
}

export interface LevelUpConfig {
  quietDays: number;
  staleDays: number;
  splitView: boolean;
  customResourceFormats: string[];
  customFamilies: string[];
  familyOrder?: string[];
  appliedSeedPacks?: string[];
  slotLimitByFamily: Record<string, number>;
  domainsByFamily: Record<LevelUpFamily, string[]>;
}

// ============================================================================
// Compass — Life Philosophy, North Stars & Feedback Loop
// ============================================================================

export type CompassLensMode = "flow" | "map" | "document";

export type CompassNorthStarKey = "purpose" | "vision" | "mission";

export type CompassStrategyRole = "goal" | "objective" | "plan";

export type CompassFeedbackRoute =
  | "exp-system"
  | "revise-plan"
  | "revise-action";

export interface CompassMeaningAnchor {
  statement: string;
  summary: string;
  bodyHtml?: string;
  linkedNoteIds: string[];
  updatedAt: string;
}

export interface CompassPurposeBullet {
  id: string;
  text: string;
}

export interface CompassPurposeSection {
  id: string;
  title: string;
  bullets: CompassPurposeBullet[];
  collapsed?: boolean;
}

export interface CompassVisionCategory {
  id: string;
  name: string;
  sortOrder: number;
}

export interface CompassVisionPhoto {
  id: string;
  title: string;
  description: string;
  imageUrl: string; // external URL or kanso-idb-image://...
  categoryId: string | null;
  horizon?: string;
  achieved?: boolean;
  pinned?: boolean;
  createdAt: string;
  updatedAt: string;
}

export type CompassMissionMode = "bullets" | "note";

export interface CompassCodeCategory {
  id: string;
  name: string;
  prompt: string;
  sortOrder: number;
}

export interface CompassCodeCard {
  id: string;
  categoryId: string;
  title: string;
  summary: string;
  bodyHtml?: string;
  linkedNoteIds: string[];
  linkedFamilyNames: string[];
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface CompassNorthStar {
  key: CompassNorthStarKey;
  label: string;
  statement: string;
  horizon: string;
  bodyHtml?: string;
  missionMode?: CompassMissionMode;
  sections?: CompassPurposeSection[];
  visionCategories?: CompassVisionCategory[];
  visionPhotos?: CompassVisionPhoto[];
  linkedNoteIds: string[];
  linkedFamilyNames: string[];
  linkedListIds: string[];
  updatedAt: string;
}

export interface CompassStrategyLink {
  id: string;
  listId: string;
  role: CompassStrategyRole;
  note: string | null;
  createdAt: string;
}

export interface CompassFeedbackEntry {
  id: string;
  title: string;
  reflection: string;
  linkedNoteId: string | null;
  routes: CompassFeedbackRoute[];
  targetFamily: string | null;
  targetListId: string | null;
  resolved: boolean;
  createdAt: string;
}

export interface LevelUpCompass {
  meaning: CompassMeaningAnchor;
  categories: CompassCodeCategory[];
  coreCards: CompassCodeCard[];
  northStars: Record<CompassNorthStarKey, CompassNorthStar>;
  strategyLinks: CompassStrategyLink[];
  feedbackEntries: CompassFeedbackEntry[];
  preferredLens: CompassLensMode;
  updatedAt: string;
}
