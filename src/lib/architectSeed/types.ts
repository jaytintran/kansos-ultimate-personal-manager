export const ARCHITECT_AI_SEED_PACK_ID = "fullstack-backend-ai-architect-v3";
export const ARCHITECT_AI_SEED_PACK_FAMILY = "AI & Technology";

export const ARCHITECT_AI_SEED_DOMAINS = [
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
] as const;

export type ArchitectSeedDomain = (typeof ARCHITECT_AI_SEED_DOMAINS)[number];
export type CareerTier = "Junior" | "Senior" | "Leader";

export interface SeedSkillSpec {
  id: string;
  name: string;
  domain: ArchitectSeedDomain;
  tier: CareerTier;
  optional?: boolean;
  parentId?: string;
  levelReason: string;
  what: string;
  when: string;
  why: string;
  onTheJob: string;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/**
 * Renders the 5-section deep handbook note with clean bold headings
 * and paragraph line breaks for the Tiptap rich-text skill inspector.
 */
export function formatSkillNote(spec: SeedSkillSpec): string {
  const tierLabel = spec.optional
    ? `${spec.tier} · Optional (Enterprise)`
    : spec.tier;

  return [
    `<p><strong>Level:</strong> ${escapeHtml(tierLabel)} — ${escapeHtml(spec.levelReason)}</p>`,
    `<p><strong>What is It?</strong><br/>${escapeHtml(spec.what)}</p>`,
    `<p><strong>When to Use It?</strong><br/>${escapeHtml(spec.when)}</p>`,
    `<p><strong>Why Use It?</strong><br/>${escapeHtml(spec.why)}</p>`,
    `<p><strong>On The Job:</strong><br/>${escapeHtml(spec.onTheJob)}</p>`,
  ].join("");
}
