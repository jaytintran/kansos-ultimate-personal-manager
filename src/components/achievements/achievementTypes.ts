import type {
  ContextMenuRecord,
  DetailSheetTarget,
  EvidenceCardFieldVisibility,
} from "../../types";
import type { AchievementInspectorTarget } from "./AchievementInspector";

export type AchievementTimeFilter = "all" | "week" | "month" | "year";
export type AchievementSourceFilter =
  | "all"
  | "lists"
  | "events"
  | "logs"
  | "focus";

export interface AchievementRowItem {
  id: string;
  source: Exclude<AchievementSourceFilter, "all">;
  sourceLabel: string;
  title: string;
  tags: string[];
  identities: string[];
  coreProof: boolean;
  proofTakeaway: string;
  proofImageUrl: string;
  proofUrl: string;
  notePreview: string;
  hasMediaOrReflection: boolean;
  achievedAt: string;
  dayKey: string;
  monthKey: string;
  record: ContextMenuRecord;
  detailTarget: DetailSheetTarget;
  inspectorTarget: AchievementInspectorTarget;
}

export const DEFAULT_EVIDENCE_CARD_VISIBILITY: EvidenceCardFieldVisibility = {
  takeaway: true,
  image: true,
  sourceUrl: true,
  identitiesAndTags: true,
  sourceAndTime: true,
  notesPreview: true,
};
