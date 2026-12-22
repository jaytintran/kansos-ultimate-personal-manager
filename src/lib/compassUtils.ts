import type {
  CompassCodeCard,
  CompassCodeCategory,
  CompassFeedbackEntry,
  CompassFeedbackRoute,
  CompassLensMode,
  CompassMissionMode,
  CompassNorthStar,
  CompassNorthStarKey,
  CompassPurposeBullet,
  CompassPurposeSection,
  CompassStrategyLink,
  CompassStrategyRole,
  CompassVisionCategory,
  CompassVisionPhoto,
  Entry,
  LevelUpCompass,
  LevelUpSkillNode,
  ListCollection,
} from "../types";
import { levelUpUid } from "./levelUpUtils";

export const NORTH_STAR_KEYS: CompassNorthStarKey[] = [
  "purpose",
  "vision",
  "mission",
];

export const NORTH_STAR_META: Record<
  CompassNorthStarKey,
  { label: string; prompt: string; horizonPlaceholder: string }
> = {
  purpose: {
    label: "Purpose",
    prompt: "Why do you exist and care? Organize your deeper pulls into clear bullet sections.",
    horizonPlaceholder: "Timeless anchor",
  },
  vision: {
    label: "Vision",
    prompt: "Curate photos of the places, home, lifestyle, and things you want to bring into your life.",
    horizonPlaceholder: "e.g. 5-year horizon",
  },
  mission: {
    label: "Mission",
    prompt: "How are you actively building toward that vision right now?",
    horizonPlaceholder: "e.g. Current chapter",
  },
};

export const DEFAULT_VISION_CATEGORIES: CompassVisionCategory[] = [
  { id: "vcat-home", name: "Home", sortOrder: 0 },
  { id: "vcat-travel", name: "Travel", sortOrder: 1 },
  { id: "vcat-things", name: "Things", sortOrder: 2 },
  { id: "vcat-lifestyle", name: "Lifestyle", sortOrder: 3 },
];

export const STRATEGY_ROLE_META: Record<
  CompassStrategyRole,
  { label: string; plural: string; description: string }
> = {
  goal: {
    label: "Goal",
    plural: "Goals",
    description: "Longer-horizon outcomes you want to reach",
  },
  objective: {
    label: "Objective",
    plural: "Objectives",
    description: "Measurable milestones translating goals into targets",
  },
  plan: {
    label: "Plan / Strategy",
    plural: "Plans / Strategies",
    description: "Actionable blueprints and tactical playbooks",
  },
};

export const FEEDBACK_ROUTE_META: Record<
  CompassFeedbackRoute,
  { label: string; shortLabel: string; description: string }
> = {
  "exp-system": {
    label: "EXP to level up System / Domain",
    shortLabel: "EXP → System",
    description: "Convert the lesson into skill practice or a node update",
  },
  "revise-plan": {
    label: "Revise Plans / Objectives / Goals",
    shortLabel: "Revise Plans",
    description: "Adjust strategy, targets, or milestones in Lists",
  },
  "revise-action": {
    label: "Revise Action",
    shortLabel: "Revise Action",
    description: "Change next steps, habits, or daily execution in Focus",
  },
};

export const DEFAULT_COMPASS_CATEGORIES: CompassCodeCategory[] = [
  {
    id: "cat-values",
    name: "Values",
    prompt: "Non-negotiable standards you refuse to trade away.",
    sortOrder: 0,
  },
  {
    id: "cat-beliefs",
    name: "Beliefs",
    prompt: "Core convictions about yourself, people, and how life works.",
    sortOrder: 1,
  },
  {
    id: "cat-paradigms",
    name: "Paradigms",
    prompt: "Mental frames and lenses that shape how you interpret reality.",
    sortOrder: 2,
  },
  {
    id: "cat-principles",
    name: "Principles",
    prompt: "Decision rules that guide action when trade-offs get hard.",
    sortOrder: 3,
  },
];

export function stripHtmlToPlainText(html: string | undefined): string {
  if (!html) return "";
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|h[1-6]|blockquote)>/gi, "\n")
    .replace(/<li[^>]*>/gi, "- ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function hasRichContent(html: string | undefined): boolean {
  if (!html) return false;
  if (/<img\b/i.test(html)) return true;
  return stripHtmlToPlainText(html).length > 0;
}

function escapeHtmlText(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/** Seed TipTap editor with bodyHtml if present, otherwise convert legacy plain-text summary into safe HTML paragraphs. */
export function getCodeCardBodyHtml(card: Pick<CompassCodeCard, "bodyHtml" | "summary">): string {
  if (card.bodyHtml && card.bodyHtml.length > 0) return card.bodyHtml;
  const trimmed = (card.summary ?? "").trim();
  if (!trimmed) return "";
  return trimmed
    .split(/\n{2,}/)
    .map((block) => `<p>${escapeHtmlText(block).replace(/\n/g, "<br />")}</p>`)
    .join("");
}

/** Return clean plain-text content for previews and Markdown export. */
export function getCodeCardPlainText(card: Pick<CompassCodeCard, "bodyHtml" | "summary">): string {
  const fromHtml = stripHtmlToPlainText(card.bodyHtml);
  if (fromHtml) return fromHtml;
  return (card.summary ?? "").trim();
}

export function countSectionBullets(sections: CompassPurposeSection[] | undefined): number {
  if (!sections) return 0;
  return sections.reduce((sum, sec) => sum + sec.bullets.length, 0);
}

export function getSortedVisionPhotos(
  photos: CompassVisionPhoto[] | undefined,
): CompassVisionPhoto[] {
  if (!photos || photos.length === 0) return [];
  return [...photos].sort((a, b) => {
    const pinDiff = Number(Boolean(b.pinned)) - Number(Boolean(a.pinned));
    if (pinDiff !== 0) return pinDiff;
    return (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt);
  });
}

function createEmptyNorthStar(
  key: CompassNorthStarKey,
  now: string,
): CompassNorthStar {
  return {
    key,
    label: NORTH_STAR_META[key].label,
    statement: "",
    horizon: "",
    bodyHtml: key === "mission" ? "" : undefined,
    missionMode: key === "mission" ? "bullets" : undefined,
    sections: key === "purpose" || key === "mission" ? [] : undefined,
    visionCategories:
      key === "vision"
        ? DEFAULT_VISION_CATEGORIES.map((c) => ({ ...c }))
        : undefined,
    visionPhotos: key === "vision" ? [] : undefined,
    linkedNoteIds: [],
    linkedFamilyNames: [],
    linkedListIds: [],
    updatedAt: now,
  };
}

export function createDefaultCompass(): LevelUpCompass {
  const now = new Date().toISOString();
  return {
    meaning: {
      statement: "",
      summary: "",
      bodyHtml: "",
      linkedNoteIds: [],
      updatedAt: now,
    },
    categories: DEFAULT_COMPASS_CATEGORIES.map((c) => ({ ...c })),
    coreCards: [],
    northStars: {
      purpose: createEmptyNorthStar("purpose", now),
      vision: createEmptyNorthStar("vision", now),
      mission: createEmptyNorthStar("mission", now),
    },
    strategyLinks: [],
    feedbackEntries: [],
    preferredLens: "flow",
    updatedAt: now,
  };
}

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of value) {
    if (typeof item !== "string") continue;
    const clean = item.trim();
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    out.push(clean);
  }
  return out;
}

function normalizeLens(value: unknown): CompassLensMode {
  return value === "map" || value === "document" ? value : "flow";
}

function normalizeStrategyRole(value: unknown): CompassStrategyRole {
  return value === "objective" || value === "plan" ? value : "goal";
}

function normalizeMissionMode(value: unknown): CompassMissionMode {
  return value === "note" ? "note" : "bullets";
}

function normalizeFeedbackRoutes(value: unknown): CompassFeedbackRoute[] {
  if (!Array.isArray(value)) return [];
  const allowed = new Set<CompassFeedbackRoute>([
    "exp-system",
    "revise-plan",
    "revise-action",
  ]);
  const out: CompassFeedbackRoute[] = [];
  for (const item of value) {
    if (
      typeof item === "string" &&
      allowed.has(item as CompassFeedbackRoute) &&
      !out.includes(item as CompassFeedbackRoute)
    ) {
      out.push(item as CompassFeedbackRoute);
    }
  }
  return out;
}

function normalizePurposeSections(raw: unknown): CompassPurposeSection[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((s): s is CompassPurposeSection => Boolean(s && typeof s === "object"))
    .map((sec, idx) => {
      const bullets: CompassPurposeBullet[] = Array.isArray(sec.bullets)
        ? sec.bullets
            .filter((b): b is CompassPurposeBullet => Boolean(b && typeof b === "object"))
            .map((b) => ({
              id: typeof b.id === "string" && b.id.trim() ? b.id : levelUpUid("cpb"),
              text: typeof b.text === "string" ? b.text : "",
            }))
        : [];
      return {
        id: typeof sec.id === "string" && sec.id.trim() ? sec.id : levelUpUid("cps"),
        title: typeof sec.title === "string" ? sec.title : `Section ${idx + 1}`,
        bullets,
        collapsed: Boolean(sec.collapsed),
      };
    });
}

function normalizeVisionCategories(raw: unknown): CompassVisionCategory[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    return DEFAULT_VISION_CATEGORIES.map((c) => ({ ...c }));
  }
  const normalized = raw
    .filter((c): c is CompassVisionCategory => Boolean(c && typeof c === "object"))
    .map((c, idx) => ({
      id: typeof c.id === "string" && c.id.trim() ? c.id : levelUpUid("vcat"),
      name:
        typeof c.name === "string" && c.name.trim()
          ? c.name.trim()
          : `Category ${idx + 1}`,
      sortOrder: typeof c.sortOrder === "number" ? c.sortOrder : idx,
    }))
    .sort((a, b) => a.sortOrder - b.sortOrder);
  return normalized.length > 0
    ? normalized
    : DEFAULT_VISION_CATEGORIES.map((c) => ({ ...c }));
}

function normalizeVisionPhotos(
  raw: unknown,
  validCategoryIds: Set<string>,
  now: string,
): CompassVisionPhoto[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((p): p is CompassVisionPhoto => Boolean(p && typeof p === "object"))
    .map((p) => ({
      id: typeof p.id === "string" && p.id.trim() ? p.id : levelUpUid("vimg"),
      title: typeof p.title === "string" ? p.title : "",
      description: typeof p.description === "string" ? p.description : "",
      imageUrl: typeof p.imageUrl === "string" ? p.imageUrl.trim() : "",
      categoryId:
        typeof p.categoryId === "string" && validCategoryIds.has(p.categoryId)
          ? p.categoryId
          : null,
      horizon: typeof p.horizon === "string" ? p.horizon : "",
      achieved: Boolean(p.achieved),
      pinned: Boolean(p.pinned),
      createdAt: typeof p.createdAt === "string" ? p.createdAt : now,
      updatedAt: typeof p.updatedAt === "string" ? p.updatedAt : now,
    }))
    .filter((p) => p.imageUrl.length > 0);
}

export function normalizeLevelUpCompass(raw: unknown): LevelUpCompass {
  const base = createDefaultCompass();
  if (!raw || typeof raw !== "object") return base;
  const obj = raw as Partial<LevelUpCompass>;
  const now = new Date().toISOString();

  const rawCategories = Array.isArray(obj.categories) ? obj.categories : [];
  const categories: CompassCodeCategory[] =
    rawCategories.length > 0
      ? rawCategories
          .filter((c): c is CompassCodeCategory => Boolean(c && typeof c === "object"))
          .map((c, idx) => ({
            id: typeof c.id === "string" && c.id.trim() ? c.id : levelUpUid("ccat"),
            name:
              typeof c.name === "string" && c.name.trim()
                ? c.name.trim()
                : `Category ${idx + 1}`,
            prompt: typeof c.prompt === "string" ? c.prompt : "",
            sortOrder: typeof c.sortOrder === "number" ? c.sortOrder : idx,
          }))
          .sort((a, b) => a.sortOrder - b.sortOrder)
      : base.categories;

  const validCategoryIds = new Set(categories.map((c) => c.id));
  const fallbackCategoryId = categories[0]?.id ?? "cat-values";

  const coreCards: CompassCodeCard[] = (
    Array.isArray(obj.coreCards) ? obj.coreCards : []
  )
    .filter((card): card is CompassCodeCard => Boolean(card && typeof card === "object"))
    .map((card, idx) => ({
      id: typeof card.id === "string" && card.id.trim() ? card.id : levelUpUid("ccard"),
      categoryId: validCategoryIds.has(card.categoryId)
        ? card.categoryId
        : fallbackCategoryId,
      title: typeof card.title === "string" ? card.title : "",
      summary: typeof card.summary === "string" ? card.summary : "",
      bodyHtml: typeof card.bodyHtml === "string" ? card.bodyHtml : undefined,
      linkedNoteIds: asStringArray(card.linkedNoteIds),
      linkedFamilyNames: asStringArray(card.linkedFamilyNames),
      sortOrder: typeof card.sortOrder === "number" ? card.sortOrder : idx,
      createdAt: typeof card.createdAt === "string" ? card.createdAt : now,
      updatedAt: typeof card.updatedAt === "string" ? card.updatedAt : now,
    }))
    .filter((card) => card.title.trim().length > 0)
    .sort((a, b) => a.sortOrder - b.sortOrder);

  const normalizeStar = (key: CompassNorthStarKey): CompassNorthStar => {
    const rawStar = obj.northStars?.[key];
    if (!rawStar || typeof rawStar !== "object") {
      return createEmptyNorthStar(key, now);
    }
    const visionCategories =
      key === "vision" ? normalizeVisionCategories(rawStar.visionCategories) : undefined;
    const validVisionCatIds = new Set((visionCategories ?? []).map((c) => c.id));
    return {
      key,
      label: NORTH_STAR_META[key].label,
      statement: typeof rawStar.statement === "string" ? rawStar.statement : "",
      horizon: typeof rawStar.horizon === "string" ? rawStar.horizon : "",
      bodyHtml:
        key === "mission"
          ? typeof rawStar.bodyHtml === "string"
            ? rawStar.bodyHtml
            : ""
          : undefined,
      missionMode:
        key === "mission" ? normalizeMissionMode(rawStar.missionMode) : undefined,
      sections:
        key === "purpose" || key === "mission"
          ? normalizePurposeSections(rawStar.sections)
          : undefined,
      visionCategories,
      visionPhotos:
        key === "vision"
          ? normalizeVisionPhotos(rawStar.visionPhotos, validVisionCatIds, now)
          : undefined,
      linkedNoteIds: asStringArray(rawStar.linkedNoteIds),
      linkedFamilyNames: asStringArray(rawStar.linkedFamilyNames),
      linkedListIds: asStringArray(rawStar.linkedListIds),
      updatedAt: typeof rawStar.updatedAt === "string" ? rawStar.updatedAt : now,
    };
  };

  const strategyLinks: CompassStrategyLink[] = (
    Array.isArray(obj.strategyLinks) ? obj.strategyLinks : []
  )
    .filter((link): link is CompassStrategyLink => Boolean(link && typeof link === "object"))
    .filter((link) => typeof link.listId === "string" && link.listId.trim().length > 0)
    .map((link) => ({
      id: typeof link.id === "string" && link.id.trim() ? link.id : levelUpUid("cstr"),
      listId: link.listId.trim(),
      role: normalizeStrategyRole(link.role),
      note: typeof link.note === "string" && link.note.trim() ? link.note.trim() : null,
      createdAt: typeof link.createdAt === "string" ? link.createdAt : now,
    }));

  const feedbackEntries: CompassFeedbackEntry[] = (
    Array.isArray(obj.feedbackEntries) ? obj.feedbackEntries : []
  )
    .filter((fb): fb is CompassFeedbackEntry => Boolean(fb && typeof fb === "object"))
    .map((fb) => ({
      id: typeof fb.id === "string" && fb.id.trim() ? fb.id : levelUpUid("cfb"),
      title: typeof fb.title === "string" ? fb.title : "",
      reflection: typeof fb.reflection === "string" ? fb.reflection : "",
      linkedNoteId:
        typeof fb.linkedNoteId === "string" && fb.linkedNoteId.trim()
          ? fb.linkedNoteId.trim()
          : null,
      routes: normalizeFeedbackRoutes(fb.routes),
      targetFamily:
        typeof fb.targetFamily === "string" && fb.targetFamily.trim()
          ? fb.targetFamily.trim()
          : null,
      targetListId:
        typeof fb.targetListId === "string" && fb.targetListId.trim()
          ? fb.targetListId.trim()
          : null,
      resolved: Boolean(fb.resolved),
      createdAt: typeof fb.createdAt === "string" ? fb.createdAt : now,
    }))
    .filter((fb) => fb.title.trim().length > 0 || fb.reflection.trim().length > 0);

  return {
    meaning: {
      statement:
        typeof obj.meaning?.statement === "string" ? obj.meaning.statement : "",
      summary: typeof obj.meaning?.summary === "string" ? obj.meaning.summary : "",
      bodyHtml:
        typeof obj.meaning?.bodyHtml === "string" ? obj.meaning.bodyHtml : "",
      linkedNoteIds: asStringArray(obj.meaning?.linkedNoteIds),
      updatedAt:
        typeof obj.meaning?.updatedAt === "string" ? obj.meaning.updatedAt : now,
    },
    categories,
    coreCards,
    northStars: {
      purpose: normalizeStar("purpose"),
      vision: normalizeStar("vision"),
      mission: normalizeStar("mission"),
    },
    strategyLinks,
    feedbackEntries,
    preferredLens: normalizeLens(obj.preferredLens),
    updatedAt: typeof obj.updatedAt === "string" ? obj.updatedAt : now,
  };
}

export function isCompassEmpty(compass: LevelUpCompass): boolean {
  const hasMeaning =
    compass.meaning.statement.trim().length > 0 ||
    compass.meaning.summary.trim().length > 0 ||
    hasRichContent(compass.meaning.bodyHtml);
  const hasCards = compass.coreCards.length > 0;
  const hasNorthStars = NORTH_STAR_KEYS.some((k) => {
    const s = compass.northStars[k];
    return (
      s.statement.trim().length > 0 ||
      (s.sections && s.sections.length > 0) ||
      (s.visionPhotos && s.visionPhotos.length > 0) ||
      hasRichContent(s.bodyHtml)
    );
  });
  const hasFeedback = compass.feedbackEntries.length > 0;
  const hasStrategies = compass.strategyLinks.length > 0;
  return !hasMeaning && !hasCards && !hasNorthStars && !hasFeedback && !hasStrategies;
}

export function createStarterCompass(
  families: string[],
  lists: ListCollection[],
  notes: Entry[],
): LevelUpCompass {
  const now = new Date().toISOString();
  const fam = (idx: number) => (families[idx] ? [families[idx]] : []);
  const firstListId = lists[0]?.id ?? null;
  const firstNoteId = notes.find((n) => !n.archived)?.id ?? null;

  return {
    meaning: {
      statement:
        "Happiness through deep craft, physical vitality, meaningful bonds, and quiet inner freedom.",
      summary:
        "Live deliberately: enjoy the process of becoming capable, stay present with the people who matter, and build things that earn their place in the world.",
      bodyHtml:
        "<p>Live deliberately: enjoy the process of becoming capable, stay present with the people who matter, and build things that earn their place in the world.</p><blockquote><p>A meaningful life is built in ordinary mornings protected for what truly compounds.</p></blockquote><h3>What brings lasting happiness</h3><ul><li>Creating useful work with real skill and pride</li><li>Staying physically strong, rested, and clear-headed</li><li>Deep conversations and shared adventures with people I love</li><li>Autonomy over my time, attention, and standards</li></ul>",
      linkedNoteIds: firstNoteId ? [firstNoteId] : [],
      updatedAt: now,
    },
    categories: DEFAULT_COMPASS_CATEGORIES.map((c) => ({ ...c })),
    coreCards: [
      {
        id: levelUpUid("ccard"),
        categoryId: "cat-values",
        title: "Ownership over excuses",
        summary: "Own outcomes end-to-end; treat setbacks as clean feedback rather than noise.",
        linkedNoteIds: [],
        linkedFamilyNames: fam(0),
        sortOrder: 0,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: levelUpUid("ccard"),
        categoryId: "cat-values",
        title: "Strength with calm",
        summary: "Train the body hard and carry quiet composure into every room.",
        linkedNoteIds: [],
        linkedFamilyNames: fam(2),
        sortOrder: 1,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: levelUpUid("ccard"),
        categoryId: "cat-beliefs",
        title: "Skills compound asymmetrically",
        summary: "Consistent, focused reps stack faster than sporadic intensity ever can.",
        linkedNoteIds: [],
        linkedFamilyNames: fam(0),
        sortOrder: 2,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: levelUpUid("ccard"),
        categoryId: "cat-paradigms",
        title: "Systems beat willpower",
        summary: "Design the environment so the right behavior is the path of least resistance.",
        linkedNoteIds: [],
        linkedFamilyNames: fam(3),
        sortOrder: 3,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: levelUpUid("ccard"),
        categoryId: "cat-principles",
        title: "Ship before polishing forever",
        summary: "Put real work into the world early so reality can teach you faster.",
        linkedNoteIds: [],
        linkedFamilyNames: fam(0),
        sortOrder: 4,
        createdAt: now,
        updatedAt: now,
      },
    ],
    northStars: {
      purpose: {
        key: "purpose",
        label: "Purpose",
        statement: "Master high-leverage crafts and use them to build a free, resilient, generous life.",
        horizon: "Timeless anchor",
        sections: [
          {
            id: levelUpUid("cps"),
            title: "Craft & Mastery",
            collapsed: false,
            bullets: [
              { id: levelUpUid("cpb"), text: "Keep sharpening skills that compound over decades" },
              { id: levelUpUid("cpb"), text: "Build thoughtful systems and tools people genuinely rely on" },
            ],
          },
          {
            id: levelUpUid("cps"),
            title: "People & Presence",
            collapsed: false,
            bullets: [
              { id: levelUpUid("cpb"), text: "Show up calmly and generously for family and close friends" },
              { id: levelUpUid("cpb"), text: "Share lessons openly instead of hoarding knowledge" },
            ],
          },
          {
            id: levelUpUid("cps"),
            title: "Freedom & Vitality",
            collapsed: false,
            bullets: [
              { id: levelUpUid("cpb"), text: "Protect health, energy, and autonomy over my calendar" },
            ],
          },
        ],
        linkedNoteIds: [],
        linkedFamilyNames: families.slice(0, 2),
        linkedListIds: [],
        updatedAt: now,
      },
      vision: {
        key: "vision",
        label: "Vision",
        statement: "A calm, sunlit life filled with deep work, meaningful travel, strong health, and close friendships.",
        horizon: "5-year horizon",
        visionCategories: DEFAULT_VISION_CATEGORIES.map((c) => ({ ...c })),
        visionPhotos: [],
        linkedNoteIds: [],
        linkedFamilyNames: families.slice(0, 3),
        linkedListIds: firstListId ? [firstListId] : [],
        updatedAt: now,
      },
      mission: {
        key: "mission",
        label: "Mission",
        statement: "Focus weekly on a capped active rotation, protect energy for training and deep work, and review outcomes honestly.",
        horizon: "Current chapter",
        missionMode: "bullets",
        bodyHtml: "",
        sections: [
          {
            id: levelUpUid("cps"),
            title: "This Season's Focus",
            collapsed: false,
            bullets: [
              { id: levelUpUid("cpb"), text: "Protect the first 90 minutes each morning for active skill slots" },
              { id: levelUpUid("cpb"), text: "Train consistently and sleep before midnight" },
              { id: levelUpUid("cpb"), text: "Run a quick Sunday alignment check and log real feedback" },
            ],
          },
        ],
        linkedNoteIds: [],
        linkedFamilyNames: families.slice(0, 4),
        linkedListIds: [],
        updatedAt: now,
      },
    },
    strategyLinks: firstListId
      ? [
          {
            id: levelUpUid("cstr"),
            listId: firstListId,
            role: "goal",
            note: "Starter link — reassign role or link additional Goal, Objective, and Plan lists.",
            createdAt: now,
          },
        ]
      : [],
    feedbackEntries: [
      {
        id: levelUpUid("cfb"),
        title: "Weekly alignment check",
        reflection: "When I protect the first 90 minutes for one active slot, momentum carries the whole day cleanly.",
        linkedNoteId: firstNoteId,
        routes: ["exp-system", "revise-action"],
        targetFamily: families[0] ?? null,
        targetListId: firstListId,
        resolved: false,
        createdAt: now,
      },
    ],
    preferredLens: "flow",
    updatedAt: now,
  };
}

export function formatCompassAsMarkdown(
  compass: LevelUpCompass,
  families: string[],
  skills: LevelUpSkillNode[],
  lists: ListCollection[],
  notes: Entry[],
): string {
  const noteTitle = (id: string) =>
    notes.find((n) => n.id === id)?.title || "Untitled Note";
  const listTitle = (id: string) =>
    lists.find((l) => l.id === id)?.title || "Untitled List";

  const lines: string[] = [];
  lines.push("# Life Compass");
  lines.push("");
  lines.push("## Meaning of Life -> Happiness");
  lines.push(compass.meaning.statement || "_Not defined yet._");
  const meaningBodyText = stripHtmlToPlainText(compass.meaning.bodyHtml);
  if (meaningBodyText) {
    lines.push("");
    lines.push(meaningBodyText);
  } else if (compass.meaning.summary.trim()) {
    lines.push("");
    lines.push(compass.meaning.summary.trim());
  }
  if (compass.meaning.linkedNoteIds.length > 0) {
    lines.push(
      `\nLinked Notes: ${compass.meaning.linkedNoteIds.map((id) => `[[${noteTitle(id)}]]`).join(", ")}`,
    );
  }

  lines.push("");
  lines.push("## Core of Code");
  for (const cat of compass.categories) {
    const cards = compass.coreCards.filter((c) => c.categoryId === cat.id);
    lines.push(`### ${cat.name}`);
    if (cards.length === 0) {
      lines.push(`_${cat.prompt || "No entries yet."}_`);
    } else {
      for (const card of cards) {
        const meta: string[] = [];
        if (card.linkedFamilyNames.length > 0) {
          meta.push(`Systems: ${card.linkedFamilyNames.join(", ")}`);
        }
        if (card.linkedNoteIds.length > 0) {
          meta.push(
            `Notes: ${card.linkedNoteIds.map((id) => `[[${noteTitle(id)}]]`).join(", ")}`,
          );
        }
        const bodyText = getCodeCardPlainText(card);
        lines.push(
          `- **${card.title}**${bodyText ? ` — ${bodyText.replace(/\n+/g, " ")}` : ""}${meta.length > 0 ? ` (${meta.join(" · ")})` : ""}`,
        );
      }
    }
    lines.push("");
  }

  lines.push("## North Stars");
  for (const key of NORTH_STAR_KEYS) {
    const star = compass.northStars[key];
    lines.push(
      `### ${star.label}${star.horizon ? ` (${star.horizon})` : ""}`,
    );
    if (star.statement.trim()) {
      lines.push(star.statement.trim());
      lines.push("");
    }
    if (key === "purpose" || (key === "mission" && star.missionMode !== "note")) {
      for (const sec of star.sections ?? []) {
        lines.push(`#### ${sec.title}`);
        for (const b of sec.bullets) {
          if (b.text.trim()) lines.push(`- ${b.text.trim()}`);
        }
        lines.push("");
      }
      if (!star.statement.trim() && (star.sections?.length ?? 0) === 0) {
        lines.push("_Not defined yet._");
        lines.push("");
      }
    } else if (key === "mission" && star.missionMode === "note") {
      const mText = stripHtmlToPlainText(star.bodyHtml);
      lines.push(mText || "_Not defined yet._");
      lines.push("");
    } else if (key === "vision") {
      const photos = getSortedVisionPhotos(star.visionPhotos);
      if (photos.length > 0) {
        const catMap = new Map(
          (star.visionCategories ?? []).map((c) => [c.id, c.name]),
        );
        for (const p of photos) {
          const catLabel = p.categoryId ? catMap.get(p.categoryId) : null;
          const flags = [
            catLabel,
            p.horizon?.trim() || null,
            p.achieved ? "Achieved" : null,
            p.pinned ? "Pinned" : null,
          ]
            .filter(Boolean)
            .join(" · ");
          lines.push(
            `- **${p.title || "Untitled Vision"}**${flags ? ` (${flags})` : ""}${p.description.trim() ? ` — ${p.description.trim()}` : ""}`,
          );
        }
        lines.push("");
      } else if (!star.statement.trim()) {
        lines.push("_Not defined yet._");
        lines.push("");
      }
    }
  }

  lines.push("## Systems / Domains");
  for (const fam of families) {
    const count = skills.filter((s) => s.family === fam).length;
    lines.push(`- ${fam} (${count} ${count === 1 ? "skill" : "skills"})`);
  }

  if (compass.strategyLinks.length > 0) {
    lines.push("");
    lines.push("## Goals / Objectives / Plans");
    for (const link of compass.strategyLinks) {
      lines.push(
        `- **${STRATEGY_ROLE_META[link.role].label}:** ${listTitle(link.listId)}${link.note ? ` — ${link.note}` : ""}`,
      );
    }
  }

  if (compass.feedbackEntries.length > 0) {
    lines.push("");
    lines.push("## Feedback Loop");
    for (const fb of compass.feedbackEntries) {
      const routeText = fb.routes
        .map((r) => FEEDBACK_ROUTE_META[r].shortLabel)
        .join(", ");
      lines.push(
        `- **${fb.title}** (${fb.createdAt.slice(0, 10)}${routeText ? ` · ${routeText}` : ""}${fb.resolved ? " · Integrated" : ""}): ${fb.reflection}`,
      );
    }
  }

  return lines.join("\n").trim() + "\n";
}
