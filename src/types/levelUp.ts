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
  slotLimitByFamily: Record<string, number>;
  domainsByFamily: Record<LevelUpFamily, string[]>;
}
