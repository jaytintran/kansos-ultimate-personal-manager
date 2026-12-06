import type {
  ResumeBankFolder,
  ResumeBankItem,
  ResumeBankItemKind,
  ResumeBankItemVariant,
  ResumeBulletItem,
  ResumeCareerBank,
  ResumeCustomSectionDef,
  ResumeEntryOverride,
  ResumeFontId,
  ResumeHeaderOverride,
  ResumeHeaderVariant,
  ResumePaperSize,
  ResumeRecord,
  ResumeSectionEntry,
  ResumeSectionInstance,
  ResumeSectionKind,
  ResumeSnapshot,
  ResumeStatus,
  ResumeStyleConfig,
  ResumeTemplateId,
} from "../types/resume";

export function createResumeUid(prefix = "res"): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export const DEFAULT_RESUME_STYLE: ResumeStyleConfig = {
  templateId: "classic-ats",
  paperSize: "a4",
  accentColor: "#3b6998",
  fontFamily: "dm-sans",
  fontSizePt: 10,
  lineHeight: 1.38,
  marginMm: 14,
  sectionGapPx: 14,
  headerAlign: "left",
};

export const DEFAULT_RESUME_CAREER_BANK: ResumeCareerBank = {
  headers: [],
  defaultHeaderId: "",
  customSections: [],
  folders: [],
  items: [],
};

export const RESUME_STATUS_OPTIONS: Array<{
  id: ResumeStatus;
  label: string;
  color: string;
}> = [
  { id: "drafting", label: "Drafting", color: "#64748b" },
  { id: "ready", label: "Ready", color: "#3b6998" },
  { id: "applied", label: "Applied", color: "#b45309" },
  { id: "interviewing", label: "Interviewing", color: "#7c3aed" },
  { id: "offer", label: "Offer", color: "#047857" },
];

export const RESUME_STATUS_MAP: Record<
  ResumeStatus,
  { id: ResumeStatus; label: string; color: string }
> = Object.fromEntries(RESUME_STATUS_OPTIONS.map((s) => [s.id, s])) as Record<
  ResumeStatus,
  { id: ResumeStatus; label: string; color: string }
>;

export const RESUME_TEMPLATE_OPTIONS: Array<{
  id: ResumeTemplateId;
  label: string;
  tagline: string;
}> = [
  {
    id: "classic-ats",
    label: "Classic ATS",
    tagline: "Single-column, clean dividers & parser-safe hierarchy",
  },
  {
    id: "modern-executive",
    label: "Modern Executive",
    tagline: "Refined accent band with crisp structured headings",
  },
  {
    id: "minimal-editorial",
    label: "Minimal Editorial",
    tagline: "Serif typography, generous air & subtle hairline rules",
  },
  {
    id: "compact-two-col",
    label: "Compact Two-Column",
    tagline: "Skills-forward left sidebar paired with main experience flow",
  },
  {
    id: "harvard-academic",
    label: "Harvard Classic",
    tagline: "Centered serif header & timeless academic/finance rules",
  },
  {
    id: "jake-tech",
    label: "Jake's SWE",
    tagline: "High-density LaTeX-style tech layout with crisp dividers",
  },
  {
    id: "swiss-grid",
    label: "Swiss Grid",
    tagline: "Modernist left-rail section labels & clean right prose",
  },
  {
    id: "timeline-accent",
    label: "Executive Split",
    tagline: "Main experience left column with right skills & credentials",
  },
];

export const RESUME_FONT_OPTIONS: Array<{
  id: ResumeFontId;
  label: string;
  stack: string;
}> = [
  {
    id: "dm-sans",
    label: "DM Sans",
    stack: "'DM Sans', system-ui, -apple-system, sans-serif",
  },
  {
    id: "plus-jakarta-sans",
    label: "Plus Jakarta Sans",
    stack: "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif",
  },
  {
    id: "ibm-plex-sans",
    label: "IBM Plex Sans",
    stack: "'IBM Plex Sans', system-ui, -apple-system, sans-serif",
  },
  {
    id: "source-serif-4",
    label: "Source Serif 4",
    stack: "'Source Serif 4', Georgia, serif",
  },
  {
    id: "georgia",
    label: "Georgia Serif",
    stack: "Georgia, 'Times New Roman', serif",
  },
  {
    id: "system",
    label: "System UI",
    stack: "system-ui, -apple-system, BlinkMacSystemFont, sans-serif",
  },
];

export const RESUME_FONT_STACK_MAP: Record<ResumeFontId, string> =
  Object.fromEntries(RESUME_FONT_OPTIONS.map((f) => [f.id, f.stack])) as Record<
    ResumeFontId,
    string
  >;

export const RESUME_ACCENT_SWATCHES = [
  "#3b6998",
  "#0f766e",
  "#1e293b",
  "#b45309",
  "#047857",
  "#4f46e5",
  "#be185d",
  "#6d28d9",
];

export const PAPER_DIMENSIONS_PX: Record<
  ResumePaperSize,
  {
    width: number;
    height: number;
    cssWidth: string;
    cssHeight: string;
    label: string;
  }
> = {
  a4: {
    width: 794,
    height: 1123,
    cssWidth: "210mm",
    cssHeight: "297mm",
    label: "A4 (210 × 297 mm)",
  },
  letter: {
    width: 816,
    height: 1056,
    cssWidth: "8.5in",
    cssHeight: "11in",
    label: "US Letter (8.5 × 11 in)",
  },
};

export const BANK_KIND_META: Record<
  ResumeBankItemKind,
  { label: string; pluralLabel: string; defaultHeading: string }
> = {
  summary: {
    label: "Summary",
    pluralLabel: "Summaries",
    defaultHeading: "Professional Summary",
  },
  experience: {
    label: "Experience",
    pluralLabel: "Experience",
    defaultHeading: "Experience",
  },
  projects: {
    label: "Project",
    pluralLabel: "Projects",
    defaultHeading: "Selected Projects",
  },
  education: {
    label: "Education",
    pluralLabel: "Education",
    defaultHeading: "Education",
  },
  skills: {
    label: "Skill Group",
    pluralLabel: "Skills",
    defaultHeading: "Core Skills",
  },
  certifications: {
    label: "Certification",
    pluralLabel: "Certifications",
    defaultHeading: "Certifications",
  },
  awards: {
    label: "Award",
    pluralLabel: "Awards",
    defaultHeading: "Honors & Awards",
  },
  links: {
    label: "Link",
    pluralLabel: "Links",
    defaultHeading: "Links & Profiles",
  },
  custom: {
    label: "Custom Piece",
    pluralLabel: "Custom Sections",
    defaultHeading: "Additional",
  },
};

export const SECTION_KIND_DEFAULT_COLUMN: Record<
  ResumeSectionKind,
  "main" | "side"
> = {
  header: "main",
  summary: "main",
  experience: "main",
  projects: "main",
  education: "side",
  skills: "side",
  certifications: "side",
  awards: "side",
  links: "side",
  custom: "main",
};

export const MM_TO_PX = 96 / 25.4;

export interface ResolvedResumeEntry {
  entry: ResumeSectionEntry;
  bankItem: ResumeBankItem | null;
  variant: ResumeBankItemVariant | null;
  variantName: string;
  isBroken: boolean;
  isOverridden: boolean;
  title: string;
  subtitle: string;
  location: string;
  dateText: string;
  url: string;
  summary: string;
  bullets: ResumeBulletItem[];
  visibleBullets: ResumeBulletItem[];
  hiddenBulletIds: Set<string>;
  tags: string[];
}

export interface ResolvedResumeHeader {
  fullName: string;
  headline: string;
  email: string;
  phone: string;
  location: string;
  website: string;
  links: ResumeHeaderVariant["links"];
  variantId: string;
  variantName: string;
  isOverridden: boolean;
}

export interface ResolvedResumeSection {
  section: ResumeSectionInstance;
  entries: ResolvedResumeEntry[];
}

export interface ResolvedResumeData {
  header: ResolvedResumeHeader | null;
  headerSection: ResumeSectionInstance | null;
  sections: ResolvedResumeSection[];
  overrideCount: number;
  brokenLinkCount: number;
}

export function isEntryOverridden(override?: ResumeEntryOverride): boolean {
  if (!override) return false;
  return (
    override.title !== undefined ||
    override.subtitle !== undefined ||
    override.location !== undefined ||
    override.dateText !== undefined ||
    override.url !== undefined ||
    override.summary !== undefined ||
    override.bullets !== undefined ||
    override.tags !== undefined ||
    (Array.isArray(override.hiddenBulletIds) &&
      override.hiddenBulletIds.length > 0)
  );
}

export function isHeaderOverridden(override?: ResumeHeaderOverride): boolean {
  if (!override) return false;
  return (
    override.fullName !== undefined ||
    override.headline !== undefined ||
    override.email !== undefined ||
    override.phone !== undefined ||
    override.location !== undefined ||
    override.website !== undefined ||
    override.links !== undefined
  );
}

export function resolveResumeData(
  resume: ResumeRecord,
  bank: ResumeCareerBank,
): ResolvedResumeData {
  const itemMap = new Map<string, ResumeBankItem>();
  for (const item of bank.items) {
    itemMap.set(item.id, item);
  }

  const headerSection =
    resume.sections.find((s) => s.kind === "header") ?? null;

  let header: ResolvedResumeHeader | null = null;
  let overrideCount = 0;
  let brokenLinkCount = 0;

  if (bank.headers.length > 0 || headerSection?.headerOverride) {
    const baseHeader =
      bank.headers.find((h) => h.id === headerSection?.headerVariantId) ??
      bank.headers.find((h) => h.id === bank.defaultHeaderId) ??
      bank.headers[0] ??
      null;
    const ho = headerSection?.headerOverride;
    const headerOverridden = isHeaderOverridden(ho);
    if (headerOverridden) overrideCount += 1;

    header = {
      fullName: ho?.fullName ?? baseHeader?.fullName ?? "Your Name",
      headline: ho?.headline ?? baseHeader?.headline ?? "",
      email: ho?.email ?? baseHeader?.email ?? "",
      phone: ho?.phone ?? baseHeader?.phone ?? "",
      location: ho?.location ?? baseHeader?.location ?? "",
      website: ho?.website ?? baseHeader?.website ?? "",
      links: ho?.links ?? baseHeader?.links ?? [],
      variantId: baseHeader?.id ?? "",
      variantName: baseHeader?.name ?? "Custom",
      isOverridden: headerOverridden,
    };
  }

  const sections: ResolvedResumeSection[] = resume.sections
    .filter((s) => s.kind !== "header")
    .map((section) => {
      const resolvedEntries: ResolvedResumeEntry[] = section.entries.map(
        (entry) => {
          const bankItem = itemMap.get(entry.bankItemId) ?? null;
          if (!bankItem) {
            brokenLinkCount += 1;
            const ov = entry.override;
            const hiddenSet = new Set(ov?.hiddenBulletIds ?? []);
            const bullets = ov?.bullets ?? [];
            return {
              entry,
              bankItem: null,
              variant: null,
              variantName: "Detached",
              isBroken: true,
              isOverridden: isEntryOverridden(ov),
              title: ov?.title ?? "Missing Career Piece",
              subtitle: ov?.subtitle ?? "",
              location: ov?.location ?? "",
              dateText: ov?.dateText ?? "",
              url: ov?.url ?? "",
              summary: ov?.summary ?? "",
              bullets,
              visibleBullets: bullets.filter((b) => !hiddenSet.has(b.id)),
              hiddenBulletIds: hiddenSet,
              tags: ov?.tags ?? [],
            };
          }

          const variant =
            bankItem.variants.find((v) => v.id === entry.variantId) ??
            bankItem.variants.find((v) => v.id === bankItem.defaultVariantId) ??
            bankItem.variants[0] ??
            null;

          const ov = entry.override;
          const entryOverridden = isEntryOverridden(ov);
          if (entryOverridden) overrideCount += 1;

          const hiddenSet = new Set(ov?.hiddenBulletIds ?? []);
          const baseBullets = variant?.bullets ?? [];
          const bullets = ov?.bullets ?? baseBullets;

          return {
            entry,
            bankItem,
            variant,
            variantName: variant?.name ?? "Default",
            isBroken: false,
            isOverridden: entryOverridden,
            title: ov?.title ?? variant?.titleOverride ?? bankItem.title,
            subtitle:
              ov?.subtitle ?? variant?.subtitleOverride ?? bankItem.subtitle,
            location: ov?.location ?? bankItem.location,
            dateText:
              ov?.dateText ?? variant?.dateTextOverride ?? bankItem.dateText,
            url: ov?.url ?? bankItem.url ?? "",
            summary: ov?.summary ?? variant?.summary ?? "",
            bullets,
            visibleBullets: bullets.filter((b) => !hiddenSet.has(b.id)),
            hiddenBulletIds: hiddenSet,
            tags: ov?.tags ?? variant?.tags ?? [],
          };
        },
      );

      return {
        section,
        entries: resolvedEntries,
      };
    });

  return {
    header,
    headerSection,
    sections,
    overrideCount,
    brokenLinkCount,
  };
}

export function getResumesUsingBankItem(
  bankItemId: string,
  resumes: ResumeRecord[],
): ResumeRecord[] {
  return resumes.filter((resume) =>
    resume.sections.some((sec) =>
      sec.entries.some((entry) => entry.bankItemId === bankItemId),
    ),
  );
}

export function getBankItemUsageCount(
  bankItemId: string,
  resumes: ResumeRecord[],
): number {
  return getResumesUsingBankItem(bankItemId, resumes).length;
}

export function getHeaderVariantUsageCount(
  headerId: string,
  resumes: ResumeRecord[],
  defaultHeaderId: string,
): number {
  return resumes.filter((resume) => {
    const headerSec = resume.sections.find((s) => s.kind === "header");
    const resolvedId = headerSec?.headerVariantId || defaultHeaderId;
    return resolvedId === headerId;
  }).length;
}

export function buildResumeEntryFromBankItem(
  item: ResumeBankItem,
  variantId?: string,
): ResumeSectionEntry {
  const chosenVariant =
    item.variants.find((v) => v.id === variantId) ??
    item.variants.find((v) => v.id === item.defaultVariantId) ??
    item.variants[0];

  return {
    id: createResumeUid("rent"),
    bankItemId: item.id,
    variantId: chosenVariant?.id ?? "",
    visible: true,
  };
}

export function createDefaultResumeSectionsFromBank(
  bank: ResumeCareerBank,
  options?: { includeUnlinkedCustomSections?: boolean },
): ResumeSectionInstance[] {
  const sections: ResumeSectionInstance[] = [
    {
      id: createResumeUid("rsec"),
      kind: "header",
      heading: "Header",
      visible: true,
      columnPlacement: "main",
      headerVariantId: bank.defaultHeaderId || bank.headers[0]?.id,
      entries: [],
    },
  ];

  const orderedKinds: ResumeBankItemKind[] = [
    "summary",
    "experience",
    "projects",
    "skills",
    "education",
    "certifications",
    "awards",
    "links",
  ];

  for (const kind of orderedKinds) {
    const matching = bank.items.filter((item) => item.kind === kind);
    if (matching.length === 0 && kind !== "summary" && kind !== "experience") {
      continue;
    }
    const entries =
      kind === "summary"
        ? matching.slice(0, 1).map((item) => buildResumeEntryFromBankItem(item))
        : matching.map((item) => buildResumeEntryFromBankItem(item));

    sections.push({
      id: createResumeUid("rsec"),
      kind,
      heading: BANK_KIND_META[kind].defaultHeading,
      visible: entries.length > 0,
      columnPlacement: SECTION_KIND_DEFAULT_COLUMN[kind],
      entries,
    });
  }

  for (const customDef of bank.customSections) {
    const matching = bank.items.filter(
      (item) => item.kind === "custom" && item.customSectionId === customDef.id,
    );
    if (matching.length === 0 && !options?.includeUnlinkedCustomSections) {
      continue;
    }
    sections.push({
      id: createResumeUid("rsec"),
      kind: "custom",
      customSectionId: customDef.id,
      heading: customDef.label,
      visible: matching.length > 0,
      columnPlacement: "side",
      entries: matching.map((item) => buildResumeEntryFromBankItem(item)),
    });
  }

  return sections;
}

export function createResumeSnapshot(
  resume: ResumeRecord,
  name: string,
  note?: string,
): ResumeSnapshot {
  return {
    id: createResumeUid("rsnap"),
    name: name.trim() || `Snapshot ${new Date().toLocaleDateString()}`,
    createdAt: new Date().toISOString(),
    ...(note?.trim() ? { note: note.trim() } : {}),
    style: structuredCloneSafe(resume.style),
    sections: structuredCloneSafe(resume.sections),
    targetRole: resume.targetRole,
    companyName: resume.companyName,
    coverNote: resume.coverNote,
  };
}

export function computeOneClickPageFit(
  currentStyle: ResumeStyleConfig,
  measuredHeightPx: number,
  targetPages = 1,
): {
  style: ResumeStyleConfig;
  changed: boolean;
  message: string;
} {
  const paper = PAPER_DIMENSIONS_PX[currentStyle.paperSize] ?? PAPER_DIMENSIONS_PX.a4;
  const targetMaxPx = paper.height * targetPages - 8;

  if (measuredHeightPx <= targetMaxPx) {
    return {
      style: currentStyle,
      changed: false,
      message: `Already fits within ${targetPages} ${targetPages === 1 ? "page" : "pages"}`,
    };
  }

  const ratio = Math.max(0.55, targetMaxPx / Math.max(1, measuredHeightPx));
  const next = { ...currentStyle };

  // Step 1: tighten section gap
  next.sectionGapPx = Math.max(
    6,
    Math.round(currentStyle.sectionGapPx * Math.max(0.5, ratio * 0.85)),
  );
  // Step 2: tighten margins
  if (ratio < 0.94) {
    next.marginMm = Math.max(
      9,
      Math.round(currentStyle.marginMm * Math.max(0.65, ratio * 0.92)),
    );
  }
  // Step 3: tighten line height
  if (ratio < 0.9) {
    next.lineHeight = Number(
      Math.max(1.14, currentStyle.lineHeight - (1 - ratio) * 0.6).toFixed(2),
    );
  }
  // Step 4: reduce font size if still needed
  if (ratio < 0.84) {
    next.fontSizePt = Number(
      Math.max(8.5, currentStyle.fontSizePt - (1 - ratio) * 3.8).toFixed(1),
    );
  }

  const changed =
    next.sectionGapPx !== currentStyle.sectionGapPx ||
    next.marginMm !== currentStyle.marginMm ||
    next.lineHeight !== currentStyle.lineHeight ||
    next.fontSizePt !== currentStyle.fontSizePt;

  return {
    style: next,
    changed,
    message: changed
      ? `Compressed spacing & typography toward ${targetPages} ${targetPages === 1 ? "page" : "pages"}`
      : "Already at compact legibility floor",
  };
}

export function structuredCloneSafe<T>(val: T): T {
  return JSON.parse(JSON.stringify(val)) as T;
}

export function normalizeResumeCareerBank(
  raw?: Partial<ResumeCareerBank> | null,
): ResumeCareerBank {
  if (!raw || typeof raw !== "object") {
    return {
      headers: [],
      defaultHeaderId: "",
      customSections: [],
      folders: [],
      items: [],
    };
  }

  const now = new Date().toISOString();
  const headers: ResumeHeaderVariant[] = Array.isArray(raw.headers)
    ? raw.headers
        .filter((h): h is ResumeHeaderVariant => Boolean(h && typeof h === "object"))
        .map((h) => ({
          id: typeof h.id === "string" && h.id ? h.id : createResumeUid("hdr"),
          name: typeof h.name === "string" && h.name ? h.name : "Primary",
          fullName: typeof h.fullName === "string" ? h.fullName : "",
          headline: typeof h.headline === "string" ? h.headline : "",
          email: typeof h.email === "string" ? h.email : "",
          phone: typeof h.phone === "string" ? h.phone : "",
          location: typeof h.location === "string" ? h.location : "",
          website: typeof h.website === "string" ? h.website : "",
          links: Array.isArray(h.links)
            ? h.links.filter(
                (l): l is ResumeHeaderVariant["links"][number] =>
                  Boolean(l && typeof l.url === "string"),
              )
            : [],
          updatedAt: typeof h.updatedAt === "string" ? h.updatedAt : now,
        }))
    : [];

  const defaultHeaderId =
    typeof raw.defaultHeaderId === "string" &&
    headers.some((h) => h.id === raw.defaultHeaderId)
      ? raw.defaultHeaderId
      : (headers[0]?.id ?? "");

  const customSections: ResumeCustomSectionDef[] = Array.isArray(
    raw.customSections,
  )
    ? raw.customSections
        .filter(
          (c): c is ResumeCustomSectionDef =>
            Boolean(c && typeof c === "object" && typeof c.label === "string"),
        )
        .map((c) => ({
          id: typeof c.id === "string" && c.id ? c.id : createResumeUid("csec"),
          label: c.label,
          layoutHint:
            c.layoutHint === "compact" || c.layoutHint === "tags"
              ? c.layoutHint
              : "list",
          createdAt: typeof c.createdAt === "string" ? c.createdAt : now,
        }))
    : [];

  const folders: ResumeBankFolder[] = Array.isArray(raw.folders)
    ? raw.folders
        .filter(
          (f): f is ResumeBankFolder =>
            Boolean(f && typeof f === "object" && typeof f.name === "string"),
        )
        .map((f) => ({
          id: typeof f.id === "string" && f.id ? f.id : createResumeUid("rbf"),
          kind: f.kind || "experience",
          ...(typeof f.customSectionId === "string"
            ? { customSectionId: f.customSectionId }
            : {}),
          parentId: typeof f.parentId === "string" && f.parentId ? f.parentId : null,
          name: f.name.trim() || "Folder",
          ...(typeof f.sortOrder === "number" ? { sortOrder: f.sortOrder } : {}),
          createdAt: typeof f.createdAt === "string" ? f.createdAt : now,
        }))
    : [];

  const items: ResumeBankItem[] = Array.isArray(raw.items)
    ? raw.items
        .filter((it): it is ResumeBankItem => Boolean(it && typeof it === "object"))
        .map((it) => {
          const variants: ResumeBankItemVariant[] =
            Array.isArray(it.variants) && it.variants.length > 0
              ? it.variants.map((v) => ({
                  id:
                    typeof v.id === "string" && v.id
                      ? v.id
                      : createResumeUid("var"),
                  name:
                    typeof v.name === "string" && v.name ? v.name : "Standard",
                  ...(typeof v.titleOverride === "string"
                    ? { titleOverride: v.titleOverride }
                    : {}),
                  ...(typeof v.subtitleOverride === "string"
                    ? { subtitleOverride: v.subtitleOverride }
                    : {}),
                  ...(typeof v.dateTextOverride === "string"
                    ? { dateTextOverride: v.dateTextOverride }
                    : {}),
                  summary: typeof v.summary === "string" ? v.summary : "",
                  bullets: Array.isArray(v.bullets)
                    ? v.bullets
                        .filter(
                          (b): b is ResumeBulletItem =>
                            Boolean(b && typeof b.text === "string"),
                        )
                        .map((b) => ({
                          id:
                            typeof b.id === "string" && b.id
                              ? b.id
                              : createResumeUid("blt"),
                          text: b.text,
                        }))
                    : [],
                  tags: Array.isArray(v.tags)
                    ? v.tags.filter((t): t is string => typeof t === "string")
                    : [],
                  updatedAt: typeof v.updatedAt === "string" ? v.updatedAt : now,
                }))
              : [
                  {
                    id: createResumeUid("var"),
                    name: "Standard",
                    summary: "",
                    bullets: [],
                    tags: [],
                    updatedAt: now,
                  },
                ];
          const defaultVariantId =
            typeof it.defaultVariantId === "string" &&
            variants.some((v) => v.id === it.defaultVariantId)
              ? it.defaultVariantId
              : variants[0].id;

          return {
            id: typeof it.id === "string" && it.id ? it.id : createResumeUid("bit"),
            kind: it.kind || "experience",
            ...(typeof it.customSectionId === "string"
              ? { customSectionId: it.customSectionId }
              : {}),
            ...(typeof it.folderId === "string" && it.folderId
              ? { folderId: it.folderId }
              : {}),
            title: typeof it.title === "string" ? it.title : "Untitled",
            subtitle: typeof it.subtitle === "string" ? it.subtitle : "",
            location: typeof it.location === "string" ? it.location : "",
            dateText: typeof it.dateText === "string" ? it.dateText : "",
            ...(typeof it.url === "string" ? { url: it.url } : {}),
            variants,
            defaultVariantId,
            createdAt: typeof it.createdAt === "string" ? it.createdAt : now,
            updatedAt: typeof it.updatedAt === "string" ? it.updatedAt : now,
          };
        })
    : [];

  return {
    headers,
    defaultHeaderId,
    customSections,
    folders,
    items,
  };
}

export function normalizeResumeStyle(
  raw?: Partial<ResumeStyleConfig> | null,
): ResumeStyleConfig {
  return {
    templateId:
      raw?.templateId === "classic-ats" ||
      raw?.templateId === "modern-executive" ||
      raw?.templateId === "minimal-editorial" ||
      raw?.templateId === "compact-two-col" ||
      raw?.templateId === "harvard-academic" ||
      raw?.templateId === "jake-tech" ||
      raw?.templateId === "swiss-grid" ||
      raw?.templateId === "timeline-accent"
        ? raw.templateId
        : DEFAULT_RESUME_STYLE.templateId,
    paperSize:
      raw?.paperSize === "letter" ? "letter" : DEFAULT_RESUME_STYLE.paperSize,
    accentColor:
      typeof raw?.accentColor === "string" && raw.accentColor
        ? raw.accentColor
        : DEFAULT_RESUME_STYLE.accentColor,
    fontFamily:
      raw?.fontFamily && raw.fontFamily in RESUME_FONT_STACK_MAP
        ? raw.fontFamily
        : DEFAULT_RESUME_STYLE.fontFamily,
    fontSizePt:
      typeof raw?.fontSizePt === "number" && Number.isFinite(raw.fontSizePt)
        ? Math.min(13, Math.max(8, raw.fontSizePt))
        : DEFAULT_RESUME_STYLE.fontSizePt,
    lineHeight:
      typeof raw?.lineHeight === "number" && Number.isFinite(raw.lineHeight)
        ? Math.min(1.8, Math.max(1.05, raw.lineHeight))
        : DEFAULT_RESUME_STYLE.lineHeight,
    marginMm:
      typeof raw?.marginMm === "number" && Number.isFinite(raw.marginMm)
        ? Math.min(26, Math.max(6, raw.marginMm))
        : DEFAULT_RESUME_STYLE.marginMm,
    sectionGapPx:
      typeof raw?.sectionGapPx === "number" && Number.isFinite(raw.sectionGapPx)
        ? Math.min(28, Math.max(4, raw.sectionGapPx))
        : DEFAULT_RESUME_STYLE.sectionGapPx,
    headerAlign: raw?.headerAlign === "center" ? "center" : "left",
  };
}

export function normalizeResumeRecord(raw: ResumeRecord): ResumeRecord {
  const now = new Date().toISOString();
  return {
    ...raw,
    id: typeof raw.id === "string" && raw.id ? raw.id : createResumeUid("res"),
    title: typeof raw.title === "string" && raw.title ? raw.title : "Untitled Resume",
    targetRole: typeof raw.targetRole === "string" ? raw.targetRole : "",
    companyName: typeof raw.companyName === "string" ? raw.companyName : "",
    status:
      raw.status === "drafting" ||
      raw.status === "ready" ||
      raw.status === "applied" ||
      raw.status === "interviewing" ||
      raw.status === "offer"
        ? raw.status
        : "drafting",
    tags: Array.isArray(raw.tags)
      ? raw.tags.filter((t): t is string => typeof t === "string" && Boolean(t.trim()))
      : [],
    archived: Boolean(raw.archived),
    style: normalizeResumeStyle(raw.style),
    sections: Array.isArray(raw.sections) ? raw.sections : [],
    snapshots: Array.isArray(raw.snapshots) ? raw.snapshots : [],
    createdAt: typeof raw.createdAt === "string" ? raw.createdAt : now,
    updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : now,
  };
}

export function mergeResumeCareerBanks(
  remote?: ResumeCareerBank | null,
  local?: ResumeCareerBank | null,
): ResumeCareerBank {
  const r = normalizeResumeCareerBank(remote);
  const l = normalizeResumeCareerBank(local);

  const headerMap = new Map<string, ResumeHeaderVariant>();
  for (const h of r.headers) headerMap.set(h.id, h);
  for (const h of l.headers) {
    const prev = headerMap.get(h.id);
    if (!prev || Date.parse(h.updatedAt) >= Date.parse(prev.updatedAt)) {
      headerMap.set(h.id, h);
    }
  }

  const customMap = new Map<string, ResumeCustomSectionDef>();
  for (const c of r.customSections) customMap.set(c.id, c);
  for (const c of l.customSections) {
    if (!customMap.has(c.id)) customMap.set(c.id, c);
  }

  const itemMap = new Map<string, ResumeBankItem>();
  for (const item of r.items) itemMap.set(item.id, item);
  for (const item of l.items) {
    const prev = itemMap.get(item.id);
    if (!prev) {
      itemMap.set(item.id, item);
    } else {
      const localNewer =
        Date.parse(item.updatedAt) >= Date.parse(prev.updatedAt);
      const varMap = new Map<string, ResumeBankItemVariant>();
      for (const v of prev.variants) varMap.set(v.id, v);
      for (const v of item.variants) {
        const pv = varMap.get(v.id);
        if (!pv || Date.parse(v.updatedAt) >= Date.parse(pv.updatedAt)) {
          varMap.set(v.id, v);
        }
      }
      const winner = localNewer ? item : prev;
      itemMap.set(item.id, {
        ...winner,
        variants: Array.from(varMap.values()),
      });
    }
  }

  const folderMap = new Map<string, ResumeBankFolder>();
  for (const f of r.folders ?? []) folderMap.set(f.id, f);
  for (const f of l.folders ?? []) {
    if (!folderMap.has(f.id)) folderMap.set(f.id, f);
  }

  const mergedHeaders = Array.from(headerMap.values());
  return {
    headers: mergedHeaders,
    defaultHeaderId:
      l.defaultHeaderId || r.defaultHeaderId || mergedHeaders[0]?.id || "",
    customSections: Array.from(customMap.values()),
    folders: Array.from(folderMap.values()),
    items: Array.from(itemMap.values()),
  };
}

export async function compressResumeCoverImage(file: File): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Could not read image file"));
    reader.readAsDataURL(file);
  });

  if (typeof document === "undefined") return dataUrl;

  return new Promise<string>((resolve) => {
    const img = new Image();
    img.onload = () => {
      const maxW = 540;
      const scale = img.width > maxW ? maxW / img.width : 1;
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        resolve(dataUrl);
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      resolve(canvas.toDataURL("image/jpeg", 0.82));
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

export function createSeedResumeData(todayKey: string): {
  resumeBank: ResumeCareerBank;
  resumes: ResumeRecord[];
} {
  const nowIso = `${todayKey}T09:00:00.000Z`;
  const resumeBank: ResumeCareerBank = {
    defaultHeaderId: "hdr-ic",
    headers: [
      {
        id: "hdr-ic",
        name: "Engineering IC",
        fullName: "Alex Rivera",
        headline: "Senior Product Engineer · Local-First & Design Systems",
        email: "alex.rivera@example.com",
        phone: "+1 (415) 555-0194",
        location: "San Francisco, CA",
        website: "alexrivera.dev",
        links: [
          {
            id: "hl-gh",
            label: "GitHub",
            url: "https://github.com/alexrivera",
          },
          {
            id: "hl-li",
            label: "LinkedIn",
            url: "https://linkedin.com/in/alexrivera",
          },
        ],
        updatedAt: nowIso,
      },
      {
        id: "hdr-lead",
        name: "Staff / Design Systems",
        fullName: "Alex Rivera",
        headline: "Staff Frontend Architect · Design Systems & Offline Sync",
        email: "alex.rivera@example.com",
        phone: "+1 (415) 555-0194",
        location: "San Francisco, CA · Remote",
        website: "alexrivera.dev",
        links: [
          {
            id: "hl-gh2",
            label: "GitHub",
            url: "https://github.com/alexrivera",
          },
          {
            id: "hl-site",
            label: "Writing",
            url: "https://alexrivera.dev/writing",
          },
        ],
        updatedAt: nowIso,
      },
    ],
    customSections: [
      {
        id: "csec-speaking",
        label: "Talks & Writing",
        layoutHint: "list",
        createdAt: nowIso,
      },
    ],
    folders: [
      {
        id: "rbf-exp-lead",
        kind: "experience",
        parentId: null,
        name: "Product & Systems Roles",
        sortOrder: 0,
        createdAt: nowIso,
      },
    ],
    items: [
      {
        id: "bit-sum-1",
        kind: "summary",
        title: "Core Positioning",
        subtitle: "",
        location: "",
        dateText: "",
        defaultVariantId: "var-sum-product",
        createdAt: nowIso,
        updatedAt: nowIso,
        variants: [
          {
            id: "var-sum-product",
            name: "Product Focus",
            summary:
              "Product-minded engineer with 7+ years crafting fast local-first web and mobile workspaces. Combines systems-level TypeScript rigor with high-craft editorial typography and sub-16ms UI responsiveness.",
            bullets: [],
            tags: ["Local-First", "TypeScript", "Product Craft"],
            updatedAt: nowIso,
          },
          {
            id: "var-sum-systems",
            name: "Systems & Scale",
            summary:
              "Staff frontend architect specializing in cross-platform design systems, deterministic offline sync engines, and browser storage optimization serving 100k+ daily active creators.",
            bullets: [],
            tags: ["Design Systems", "Architecture", "Performance"],
            updatedAt: nowIso,
          },
        ],
      },
      {
        id: "bit-exp-1",
        kind: "experience",
        folderId: "rbf-exp-lead",
        title: "Senior Product Engineer",
        subtitle: "Northstar Workspace",
        location: "San Francisco, CA",
        dateText: "2022 — Present",
        defaultVariantId: "var-exp1-full",
        createdAt: nowIso,
        updatedAt: nowIso,
        variants: [
          {
            id: "var-exp1-full",
            name: "Impact & Architecture",
            summary: "",
            bullets: [
              {
                id: "blt-1a",
                text: "Architected delta-compressed cloud sync over IndexedDB and R2 object sharding, cutting sync payload transfer by 84% across mobile connections.",
              },
              {
                id: "blt-1b",
                text: "Led the 5-theme design token system and keyboard-first command workflows across React, Capacitor Android, and desktop web.",
              },
              {
                id: "blt-1c",
                text: "Reduced cold-start bundle parse time by 42% through route-level code splitting and zero-copy worker document parsing.",
              },
            ],
            tags: ["React", "TypeScript", "IndexedDB", "Capacitor"],
            updatedAt: nowIso,
          },
          {
            id: "var-exp1-concise",
            name: "Concise 2-Bullet",
            summary: "",
            bullets: [
              {
                id: "blt-1d",
                text: "Built offline-first sync engine with deterministic conflict merge and 84% smaller delta payloads.",
              },
              {
                id: "blt-1e",
                text: "Shipped multi-theme token architecture and reduced cold-start load latency by 42%.",
              },
            ],
            tags: ["React", "TypeScript", "Sync"],
            updatedAt: nowIso,
          },
        ],
      },
      {
        id: "bit-exp-2",
        kind: "experience",
        title: "Frontend Engineer",
        subtitle: "Lattice Studio",
        location: "New York, NY",
        dateText: "2019 — 2022",
        defaultVariantId: "var-exp2-main",
        createdAt: nowIso,
        updatedAt: nowIso,
        variants: [
          {
            id: "var-exp2-main",
            name: "Standard",
            summary: "",
            bullets: [
              {
                id: "blt-2a",
                text: "Built collaborative rich-text notes and real-time backlink indexing using ProseMirror/Tiptap for 60,000 weekly researchers.",
              },
              {
                id: "blt-2b",
                text: "Established accessible focus management, WCAG AA contrast audits, and automated visual regression gates in CI.",
              },
            ],
            tags: ["Tiptap", "Accessibility", "React"],
            updatedAt: nowIso,
          },
        ],
      },
      {
        id: "bit-proj-1",
        kind: "projects",
        title: "Kanso Local Sync Protocol",
        subtitle: "Open-Source Schema & Sharding Engine",
        location: "",
        dateText: "2024",
        url: "https://github.com/alexrivera/kanso-sync",
        defaultVariantId: "var-proj-1",
        createdAt: nowIso,
        updatedAt: nowIso,
        variants: [
          {
            id: "var-proj-1",
            name: "Technical",
            summary: "",
            bullets: [
              {
                id: "blt-p1",
                text: "Content-addressed gzip + SHA-256 delta sharding for personal workspaces running across GitHub Gists and Cloudflare Workers.",
              },
            ],
            tags: ["WebCrypto", "CompressionStream"],
            updatedAt: nowIso,
          },
        ],
      },
      {
        id: "bit-edu-1",
        kind: "education",
        title: "B.S. in Computer Science",
        subtitle: "University of California, Berkeley",
        location: "Berkeley, CA",
        dateText: "2015 — 2019",
        defaultVariantId: "var-edu-1",
        createdAt: nowIso,
        updatedAt: nowIso,
        variants: [
          {
            id: "var-edu-1",
            name: "Standard",
            summary: "Focus in Human-Computer Interaction & Distributed Systems",
            bullets: [],
            tags: ["HCI", "Systems"],
            updatedAt: nowIso,
          },
        ],
      },
      {
        id: "bit-skills-1",
        kind: "skills",
        title: "Languages & Frontend",
        subtitle: "",
        location: "",
        dateText: "",
        defaultVariantId: "var-sk-fe",
        createdAt: nowIso,
        updatedAt: nowIso,
        variants: [
          {
            id: "var-sk-fe",
            name: "Full Stack",
            summary: "",
            bullets: [],
            tags: [
              "TypeScript",
              "React 19",
              "Tailwind CSS",
              "ProseMirror",
              "IndexedDB",
              "Capacitor",
            ],
            updatedAt: nowIso,
          },
          {
            id: "var-sk-sys",
            name: "Systems & Tooling",
            summary: "",
            bullets: [],
            tags: [
              "Design Tokens",
              "Vite",
              "Cloudflare Workers",
              "WebCrypto",
              "Playwright",
              "WCAG AA",
            ],
            updatedAt: nowIso,
          },
        ],
      },
      {
        id: "bit-talk-1",
        kind: "custom",
        customSectionId: "csec-speaking",
        title: "Calm Software & Local-First Sync",
        subtitle: "Local-First Conf Lightning Talk",
        location: "Berlin",
        dateText: "2024",
        defaultVariantId: "var-talk-1",
        createdAt: nowIso,
        updatedAt: nowIso,
        variants: [
          {
            id: "var-talk-1",
            name: "Standard",
            summary:
              "20-minute walkthrough on designing conflict-safe browser storage without server lock-in.",
            bullets: [],
            tags: ["Speaking"],
            updatedAt: nowIso,
          },
        ],
      },
    ],
  };

  const resumes: ResumeRecord[] = [
    {
      id: "res-product-eng",
      title: "Senior Product Engineer — Stripe",
      targetRole: "Senior Product Engineer",
      companyName: "Stripe",
      jobUrl: "https://stripe.com/jobs",
      coverNote:
        "Emphasize local-first reliability, latency reduction, and design systems craft.",
      tags: ["Fintech", "Full-Stack", "ATS"],
      status: "ready",
      archived: false,
      paletteIndex: 0,
      style: {
        ...DEFAULT_RESUME_STYLE,
        templateId: "classic-ats",
        accentColor: "#3b6998",
      },
      sections: [
        {
          id: "rs-hdr-1",
          kind: "header",
          heading: "Header",
          visible: true,
          headerVariantId: "hdr-ic",
          entries: [],
        },
        {
          id: "rs-sum-1",
          kind: "summary",
          heading: "Professional Summary",
          visible: true,
          columnPlacement: "main",
          entries: [
            {
              id: "re-sum-1",
              bankItemId: "bit-sum-1",
              variantId: "var-sum-product",
              visible: true,
            },
          ],
        },
        {
          id: "rs-exp-1",
          kind: "experience",
          heading: "Experience",
          visible: true,
          columnPlacement: "main",
          entries: [
            {
              id: "re-exp-1",
              bankItemId: "bit-exp-1",
              variantId: "var-exp1-full",
              visible: true,
            },
            {
              id: "re-exp-2",
              bankItemId: "bit-exp-2",
              variantId: "var-exp2-main",
              visible: true,
            },
          ],
        },
        {
          id: "rs-proj-1",
          kind: "projects",
          heading: "Selected Projects",
          visible: true,
          columnPlacement: "main",
          entries: [
            {
              id: "re-proj-1",
              bankItemId: "bit-proj-1",
              variantId: "var-proj-1",
              visible: true,
            },
          ],
        },
        {
          id: "rs-sk-1",
          kind: "skills",
          heading: "Technical Skills",
          visible: true,
          columnPlacement: "side",
          entries: [
            {
              id: "re-sk-1",
              bankItemId: "bit-skills-1",
              variantId: "var-sk-fe",
              visible: true,
            },
          ],
        },
        {
          id: "rs-edu-1",
          kind: "education",
          heading: "Education",
          visible: true,
          columnPlacement: "side",
          entries: [
            {
              id: "re-edu-1",
              bankItemId: "bit-edu-1",
              variantId: "var-edu-1",
              visible: true,
            },
          ],
        },
      ],
      snapshots: [],
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: "res-design-sys",
      title: "Staff Design Systems — Linear",
      targetRole: "Staff Frontend Engineer",
      companyName: "Linear",
      tags: ["Design Systems", "Two-Col"],
      status: "interviewing",
      archived: false,
      paletteIndex: 2,
      style: {
        ...DEFAULT_RESUME_STYLE,
        templateId: "compact-two-col",
        accentColor: "#0f766e",
        fontFamily: "plus-jakarta-sans",
        fontSizePt: 9.5,
      },
      sections: [
        {
          id: "rs-hdr-2",
          kind: "header",
          heading: "Header",
          visible: true,
          headerVariantId: "hdr-lead",
          entries: [],
        },
        {
          id: "rs-sum-2",
          kind: "summary",
          heading: "Profile",
          visible: true,
          columnPlacement: "main",
          entries: [
            {
              id: "re-sum-2",
              bankItemId: "bit-sum-1",
              variantId: "var-sum-systems",
              visible: true,
            },
          ],
        },
        {
          id: "rs-exp-2",
          kind: "experience",
          heading: "Experience",
          visible: true,
          columnPlacement: "main",
          entries: [
            {
              id: "re-exp-2a",
              bankItemId: "bit-exp-1",
              variantId: "var-exp1-concise",
              visible: true,
            },
            {
              id: "re-exp-2b",
              bankItemId: "bit-exp-2",
              variantId: "var-exp2-main",
              visible: true,
            },
          ],
        },
        {
          id: "rs-sk-2",
          kind: "skills",
          heading: "Systems & Stack",
          visible: true,
          columnPlacement: "side",
          entries: [
            {
              id: "re-sk-2a",
              bankItemId: "bit-skills-1",
              variantId: "var-sk-fe",
              visible: true,
            },
            {
              id: "re-sk-2b",
              bankItemId: "bit-skills-1",
              variantId: "var-sk-sys",
              visible: true,
            },
          ],
        },
        {
          id: "rs-talk-2",
          kind: "custom",
          customSectionId: "csec-speaking",
          heading: "Talks & Writing",
          visible: true,
          columnPlacement: "side",
          entries: [
            {
              id: "re-talk-2",
              bankItemId: "bit-talk-1",
              variantId: "var-talk-1",
              visible: true,
            },
          ],
        },
        {
          id: "rs-edu-2",
          kind: "education",
          heading: "Education",
          visible: true,
          columnPlacement: "side",
          entries: [
            {
              id: "re-edu-2",
              bankItemId: "bit-edu-1",
              variantId: "var-edu-1",
              visible: true,
            },
          ],
        },
      ],
      snapshots: [],
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];

  return { resumeBank, resumes };
}

export function formatResumeCompactTime(iso: string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return "";
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return "just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 14) return `${diffDay}d ago`;
  try {
    return new Date(ts).toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
    });
  } catch {
    return iso.slice(0, 10);
  }
}

export function isTwoColumnResumeTemplate(
  templateId: ResumeTemplateId,
): boolean {
  return (
    templateId === "compact-two-col" || templateId === "timeline-accent"
  );
}

