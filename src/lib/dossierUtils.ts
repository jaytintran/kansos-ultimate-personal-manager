import type {
  BioCustomEntryItem,
  BioCustomKvItem,
  BioCustomProseItem,
  BioCustomSection,
  BioCustomTagItem,
  BioHeaderProfile,
  BioProjectItem,
  BioSkillGroup,
  BioSkillToken,
  BioSkillTrack,
  BioSummaryItem,
  BioTimelineEntry,
  BioTimelineEntryKind,
  BioTimelineTrack,
  DossierBio,
  DossierFolder,
  DossierResume,
  ResumeBulletItem,
  ResumeCustomItem,
  ResumeDisplayConfig,
  ResumeExperienceItem,
  ResumeFontPairingId,
  ResumeFormatConfig,
  ResumeHeaderData,
  ResumeMarginPreset,
  ResumePhotoPosition,
  ResumePhotoShape,
  ResumePhotoSize,
  ResumeProjectItem,
  ResumeSection,
  ResumeSectionKind,
  ResumeSkillItem,
  ResumeSummaryItem,
  ResumeTemplateId,
  ResumeV2Metadata,
  ResumeV2TemplateId,
} from "../types/dossier";

export function dossierUid(prefix = "dos"): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-4)}`;
}

export function cloneDossierSafe<T>(val: T): T {
  if (typeof structuredClone === "function") {
    try {
      return structuredClone(val);
    } catch {
      // Fallback below
    }
  }
  return JSON.parse(JSON.stringify(val)) as T;
}

export const DEFAULT_TIMELINE_TRACKS: BioTimelineTrack[] = [
  { id: "track-tech", label: "Tech Career", kind: "experience" },
  { id: "track-other", label: "Other Experience", kind: "experience" },
  { id: "track-education", label: "Education", kind: "education" },
];

export const DEFAULT_SKILL_TRACKS: BioSkillTrack[] = [
  { id: "sktrk-tech", label: "Tech & AI" },
  { id: "sktrk-sales", label: "Sales & BizDev" },
  { id: "sktrk-culinary", label: "Culinary & Kitchen" },
  { id: "sktrk-general", label: "General & Local Ops" },
];

export function getTracksForTimelineKind(
  tracks: BioTimelineTrack[],
  kind: BioTimelineEntryKind,
): BioTimelineTrack[] {
  return tracks.filter((tr) =>
    tr.kind ? tr.kind === kind : kind === "education" ? tr.id === "track-education" : tr.id !== "track-education",
  );
}

export const DEFAULT_DOSSIER_BIO: DossierBio = {
  headers: [],
  summaries: [],
  timelineTracks: [...DEFAULT_TIMELINE_TRACKS],
  timelineEntries: [],
  projects: [],
  skillTracks: [...DEFAULT_SKILL_TRACKS],
  skillGroups: [],
  customSections: [],
};

export const DEFAULT_RESUME_DISPLAY: ResumeDisplayConfig = {
  templateId: "modern-sans",
  fontPairing: "jakarta-dm",
  baseFontSizePt: 10,
  accentColor: "#1e3a8a",
  inkTone: "charcoal",
  headerAlign: "left",
  headerStyle: "ruled",
  sectionSpacingPx: 14,
  itemSpacingPx: 8,
  lineHeight: 1.38,
  sectionHeadingStyle: "underline",
  sectionRuleStyle: "solid",
  sectionHeadingCaps: "uppercase",
  skillsLayout: "comma",
  bulletStyle: "disc",
  dateAlignment: "right",
  headerContactLayout: "separator-dots",
  sidebarWidthPct: 33,
  sidebarTint: "subtle",
};

export const DEFAULT_RESUME_FORMAT: ResumeFormatConfig = {
  paperSize: "letter",
  marginPreset: "standard",
  marginTopMm: 15,
  marginRightMm: 16,
  marginBottomMm: 15,
  marginLeftMm: 16,
};

export const MARGIN_PRESETS: Record<
  Exclude<ResumeMarginPreset, "custom">,
  { label: string; top: number; right: number; bottom: number; left: number }
> = {
  narrow: { label: "Narrow", top: 10, right: 11, bottom: 10, left: 11 },
  standard: { label: "Standard", top: 15, right: 16, bottom: 15, left: 16 },
  spacious: { label: "Spacious", top: 20, right: 22, bottom: 20, left: 22 },
};

export interface TemplateMeta {
  id: ResumeTemplateId;
  name: string;
  tagline: string;
  twoColumn: boolean;
  badges: string[];
  /** Structural layout defaults applied when switching templates without overriding user colors/fonts */
  layoutDefaults: Partial<ResumeDisplayConfig>;
  defaultDisplay: Partial<ResumeDisplayConfig>;
}

export const RESUME_TEMPLATES: TemplateMeta[] = [
  {
    id: "modern-sans",
    name: "Modern Sans",
    tagline: "Crisp tech & product standard",
    twoColumn: false,
    badges: ["1-Col", "Modern"],
    layoutDefaults: {
      headerAlign: "left",
      headerStyle: "ruled",
      sectionHeadingStyle: "underline",
      sectionRuleStyle: "solid",
      sectionHeadingCaps: "titlecase",
      skillsLayout: "comma",
      dateAlignment: "right",
      headerContactLayout: "separator-dots",
    },
    defaultDisplay: {
      fontPairing: "jakarta-dm",
      headerAlign: "left",
      headerStyle: "ruled",
      accentColor: "#1e3a8a",
      inkTone: "charcoal",
      sectionHeadingStyle: "underline",
      sectionRuleStyle: "solid",
      sectionHeadingCaps: "titlecase",
    },
  },
  {
    id: "canva-executive-banner",
    name: "Executive Top Banner",
    tagline: "Full-width colored header with bold authority",
    twoColumn: false,
    badges: ["Canva", "Banner"],
    layoutDefaults: {
      headerAlign: "left",
      headerStyle: "banner",
      sectionHeadingStyle: "left-bar",
      sectionRuleStyle: "thin",
      sectionHeadingCaps: "uppercase",
      skillsLayout: "table",
      dateAlignment: "right",
      headerContactLayout: "inline-icons",
    },
    defaultDisplay: {
      fontPairing: "jakarta-dm",
      headerAlign: "left",
      headerStyle: "banner",
      accentColor: "#0f172a",
      inkTone: "charcoal",
      sectionHeadingStyle: "left-bar",
      sectionRuleStyle: "thin",
      sectionHeadingCaps: "uppercase",
      skillsLayout: "table",
      headerContactLayout: "inline-icons",
    },
  },
  {
    id: "canva-editorial",
    name: "Editorial Minimalist",
    tagline: "Subtle accent rules with generous air",
    twoColumn: false,
    badges: ["Canva", "Editorial"],
    layoutDefaults: {
      headerAlign: "center",
      headerStyle: "classic",
      sectionHeadingStyle: "minimal",
      sectionRuleStyle: "thin",
      sectionHeadingCaps: "uppercase",
      skillsLayout: "comma",
      dateAlignment: "stacked",
      headerContactLayout: "separator-dots",
      sectionSpacingPx: 17,
      lineHeight: 1.44,
    },
    defaultDisplay: {
      fontPairing: "newsreader-manrope",
      headerAlign: "center",
      headerStyle: "classic",
      accentColor: "#334155",
      inkTone: "slate",
      sectionHeadingStyle: "minimal",
      sectionRuleStyle: "thin",
      sectionHeadingCaps: "uppercase",
      dateAlignment: "stacked",
      sectionSpacingPx: 17,
      lineHeight: 1.44,
    },
  },
  {
    id: "canva-monogram-split",
    name: "Creative Split Header",
    tagline: "Bold monogram badge beside split contact",
    twoColumn: true,
    badges: ["Canva", "2-Col", "Monogram"],
    layoutDefaults: {
      headerAlign: "split",
      headerStyle: "ruled",
      sectionHeadingStyle: "pill",
      sectionRuleStyle: "none",
      sectionHeadingCaps: "uppercase",
      skillsLayout: "chips",
      dateAlignment: "right",
      headerContactLayout: "inline-icons",
      sidebarWidthPct: 34,
      sidebarTint: "subtle",
    },
    defaultDisplay: {
      fontPairing: "jakarta-dm",
      headerAlign: "split",
      headerStyle: "ruled",
      accentColor: "#4338ca",
      inkTone: "charcoal",
      sectionHeadingStyle: "pill",
      sectionRuleStyle: "none",
      sectionHeadingCaps: "uppercase",
      skillsLayout: "chips",
      headerContactLayout: "inline-icons",
      sidebarWidthPct: 34,
      sidebarTint: "subtle",
    },
  },
  {
    id: "canva-tech-ats",
    name: "Compact Tech ATS",
    tagline: "High-density ATS layout with grid skill rows",
    twoColumn: false,
    badges: ["Canva", "ATS", "Dense"],
    layoutDefaults: {
      headerAlign: "left",
      headerStyle: "compact",
      sectionHeadingStyle: "underline",
      sectionRuleStyle: "double",
      sectionHeadingCaps: "uppercase",
      skillsLayout: "table",
      bulletStyle: "disc",
      dateAlignment: "right",
      headerContactLayout: "separator-dots",
      baseFontSizePt: 9.5,
      sectionSpacingPx: 10,
      itemSpacingPx: 6,
      lineHeight: 1.28,
    },
    defaultDisplay: {
      fontPairing: "plex-sans-mono",
      headerAlign: "left",
      headerStyle: "compact",
      accentColor: "#111827",
      inkTone: "pure-black",
      sectionHeadingStyle: "underline",
      sectionRuleStyle: "double",
      sectionHeadingCaps: "uppercase",
      skillsLayout: "table",
      baseFontSizePt: 9.5,
      sectionSpacingPx: 10,
      itemSpacingPx: 6,
      lineHeight: 1.28,
    },
  },
  {
    id: "canva-timeline-rail",
    name: "Clean Two-Tone Timeline",
    tagline: "Vertical date rail with calm two-tone accents",
    twoColumn: false,
    badges: ["Canva", "Timeline"],
    layoutDefaults: {
      headerAlign: "left",
      headerStyle: "ruled",
      sectionHeadingStyle: "left-bar",
      sectionRuleStyle: "thin",
      sectionHeadingCaps: "uppercase",
      skillsLayout: "bars",
      bulletStyle: "chevron",
      dateAlignment: "right",
      headerContactLayout: "inline-icons",
    },
    defaultDisplay: {
      fontPairing: "lora-public",
      headerAlign: "left",
      headerStyle: "ruled",
      accentColor: "#0f766e",
      inkTone: "charcoal",
      sectionHeadingStyle: "left-bar",
      sectionRuleStyle: "thin",
      sectionHeadingCaps: "uppercase",
      skillsLayout: "bars",
      bulletStyle: "chevron",
      headerContactLayout: "inline-icons",
    },
  },
  {
    id: "classic-serif",
    name: "Classic Serif",
    tagline: "Timeless editorial hierarchy",
    twoColumn: false,
    badges: ["1-Col", "Classic"],
    layoutDefaults: {
      headerAlign: "center",
      headerStyle: "ruled",
      sectionHeadingStyle: "underline",
      sectionRuleStyle: "solid",
      sectionHeadingCaps: "uppercase",
      skillsLayout: "comma",
      dateAlignment: "right",
      headerContactLayout: "separator-dots",
    },
    defaultDisplay: {
      fontPairing: "source-serif-dm",
      headerAlign: "center",
      headerStyle: "ruled",
      accentColor: "#1f2937",
      inkTone: "pure-black",
      sectionHeadingStyle: "underline",
      sectionRuleStyle: "solid",
      sectionHeadingCaps: "uppercase",
    },
  },
  {
    id: "minimalist",
    name: "Minimalist",
    tagline: "Generous air, zero clutter",
    twoColumn: false,
    badges: ["1-Col", "Minimal"],
    layoutDefaults: {
      headerAlign: "left",
      headerStyle: "compact",
      sectionHeadingStyle: "minimal",
      sectionRuleStyle: "none",
      sectionHeadingCaps: "uppercase",
      skillsLayout: "comma",
      dateAlignment: "right",
      headerContactLayout: "separator-dots",
    },
    defaultDisplay: {
      fontPairing: "lora-public",
      headerAlign: "left",
      headerStyle: "compact",
      accentColor: "#334155",
      inkTone: "slate",
      sectionHeadingStyle: "minimal",
      sectionRuleStyle: "none",
      sectionHeadingCaps: "uppercase",
    },
  },
  {
    id: "executive",
    name: "Executive",
    tagline: "Authoritative leadership brief",
    twoColumn: false,
    badges: ["1-Col", "Leadership"],
    layoutDefaults: {
      headerAlign: "left",
      headerStyle: "banner",
      sectionHeadingStyle: "underline",
      sectionRuleStyle: "solid",
      sectionHeadingCaps: "titlecase",
      skillsLayout: "comma",
      dateAlignment: "right",
      headerContactLayout: "separator-dots",
    },
    defaultDisplay: {
      fontPairing: "newsreader-manrope",
      headerAlign: "left",
      headerStyle: "banner",
      accentColor: "#0f172a",
      inkTone: "pure-black",
      sectionHeadingStyle: "underline",
      sectionRuleStyle: "solid",
    },
  },
  {
    id: "jakes-tech",
    name: "Jake's LaTeX Tech",
    tagline: "Tight CS engineering density",
    twoColumn: false,
    badges: ["1-Col", "LaTeX", "ATS"],
    layoutDefaults: {
      headerAlign: "center",
      headerStyle: "classic",
      sectionHeadingStyle: "underline",
      sectionRuleStyle: "solid",
      sectionHeadingCaps: "uppercase",
      skillsLayout: "comma",
      dateAlignment: "right",
      headerContactLayout: "separator-dots",
      baseFontSizePt: 9.5,
      sectionSpacingPx: 10,
      itemSpacingPx: 6,
      lineHeight: 1.28,
    },
    defaultDisplay: {
      fontPairing: "latex-serif",
      headerAlign: "center",
      headerStyle: "classic",
      accentColor: "#111827",
      inkTone: "pure-black",
      baseFontSizePt: 9.5,
      sectionSpacingPx: 10,
      itemSpacingPx: 6,
      lineHeight: 1.28,
      sectionHeadingStyle: "underline",
      sectionRuleStyle: "solid",
      sectionHeadingCaps: "uppercase",
    },
  },
  {
    id: "harvard-academic",
    name: "Harvard Academic",
    tagline: "Clean Ivy CV scholarship",
    twoColumn: false,
    badges: ["1-Col", "Academic"],
    layoutDefaults: {
      headerAlign: "center",
      headerStyle: "classic",
      sectionHeadingStyle: "underline",
      sectionRuleStyle: "thin",
      sectionHeadingCaps: "uppercase",
      skillsLayout: "comma",
      dateAlignment: "right",
      headerContactLayout: "separator-dots",
    },
    defaultDisplay: {
      fontPairing: "classic-times",
      headerAlign: "center",
      headerStyle: "classic",
      accentColor: "#7f1d1d",
      inkTone: "pure-black",
      baseFontSizePt: 10,
      sectionHeadingStyle: "underline",
      sectionRuleStyle: "thin",
      sectionHeadingCaps: "uppercase",
    },
  },
  {
    id: "deedy-two-col",
    name: "Deedy Two-Column",
    tagline: "Split main & sidebar grid",
    twoColumn: true,
    badges: ["2-Col", "Tech"],
    layoutDefaults: {
      headerAlign: "center",
      headerStyle: "ruled",
      sectionHeadingStyle: "underline",
      sectionRuleStyle: "thin",
      sectionHeadingCaps: "uppercase",
      skillsLayout: "chips",
      dateAlignment: "right",
      headerContactLayout: "separator-dots",
      sidebarWidthPct: 33,
      sidebarTint: "subtle",
      baseFontSizePt: 9.25,
      lineHeight: 1.3,
    },
    defaultDisplay: {
      fontPairing: "plex-sans-mono",
      headerAlign: "center",
      headerStyle: "ruled",
      accentColor: "#0f766e",
      inkTone: "charcoal",
      baseFontSizePt: 9.25,
      lineHeight: 1.3,
      sidebarWidthPct: 33,
      sidebarTint: "subtle",
    },
  },
  {
    id: "swiss-grid",
    name: "Swiss Grid",
    tagline: "Asymmetric typographic precision",
    twoColumn: true,
    badges: ["2-Col", "Swiss"],
    layoutDefaults: {
      headerAlign: "split",
      headerStyle: "ruled",
      sectionHeadingStyle: "left-bar",
      sectionRuleStyle: "thin",
      sectionHeadingCaps: "uppercase",
      skillsLayout: "chips",
      dateAlignment: "right",
      headerContactLayout: "stacked-grid",
      sidebarWidthPct: 34,
      sidebarTint: "subtle",
    },
    defaultDisplay: {
      fontPairing: "jakarta-dm",
      headerAlign: "split",
      headerStyle: "ruled",
      accentColor: "#be123c",
      inkTone: "pure-black",
      sectionHeadingStyle: "left-bar",
      sidebarWidthPct: 34,
      sidebarTint: "subtle",
    },
  },
];

export const TEMPLATE_META_MAP: Record<ResumeTemplateId, TemplateMeta> =
  Object.fromEntries(RESUME_TEMPLATES.map((t) => [t.id, t])) as Record<
    ResumeTemplateId,
    TemplateMeta
  >;

export interface ResumeFontPairingMeta {
  id: ResumeFontPairingId;
  label: string;
  headingFont: string;
  bodyFont: string;
}

export const RESUME_FONT_PAIRINGS: ResumeFontPairingMeta[] = [
  {
    id: "jakarta-dm",
    label: "Plus Jakarta Sans + DM Sans",
    headingFont: "'Plus Jakarta Sans', sans-serif",
    bodyFont: "'DM Sans', sans-serif",
  },
  {
    id: "source-serif-dm",
    label: "Source Serif 4 + DM Sans",
    headingFont: "'Source Serif 4', Georgia, serif",
    bodyFont: "'DM Sans', sans-serif",
  },
  {
    id: "plex-sans-mono",
    label: "IBM Plex Sans + IBM Plex Mono",
    headingFont: "'IBM Plex Sans', sans-serif",
    bodyFont: "'IBM Plex Sans', sans-serif",
  },
  {
    id: "lora-public",
    label: "Lora + Public Sans",
    headingFont: "'Lora', Georgia, serif",
    bodyFont: "'Public Sans', sans-serif",
  },
  {
    id: "newsreader-manrope",
    label: "Newsreader + Manrope",
    headingFont: "'Newsreader', Georgia, serif",
    bodyFont: "'Manrope', sans-serif",
  },
  {
    id: "literata-nunito",
    label: "Literata + Nunito Sans",
    headingFont: "'Literata', Georgia, serif",
    bodyFont: "'Nunito Sans', sans-serif",
  },
  {
    id: "be-vietnam-pro",
    label: "Be Vietnam Pro (Vietnamese Sans)",
    headingFont: "'Be Vietnam Pro', 'Inter', sans-serif",
    bodyFont: "'Be Vietnam Pro', 'Inter', sans-serif",
  },
  {
    id: "noto-serif-sans",
    label: "Noto Serif + Noto Sans (Vietnamese)",
    headingFont: "'Noto Serif', Georgia, serif",
    bodyFont: "'Noto Sans', 'Inter', sans-serif",
  },
  {
    id: "classic-times",
    label: "Classic Serif (Georgia / Times)",
    headingFont: "Georgia, 'Times New Roman', serif",
    bodyFont: "Georgia, 'Times New Roman', serif",
  },
  {
    id: "latex-serif",
    label: "Academic Serif (Literata / Times)",
    headingFont: "'Literata', 'Times New Roman', Georgia, serif",
    bodyFont: "'Literata', 'Times New Roman', Georgia, serif",
  },
];

export const RESUME_ACCENT_SWATCHES = [
  "#111827",
  "#1e3a8a",
  "#0f766e",
  "#7f1d1d",
  "#be123c",
  "#4338ca",
  "#b45309",
  "#334155",
];

export function isTwoColumnTemplate(templateId: ResumeTemplateId): boolean {
  return Boolean(TEMPLATE_META_MAP[templateId]?.twoColumn);
}

export function getPaperDimensionsPx(size: "letter" | "a4"): {
  width: number;
  height: number;
} {
  // 96 CSS px per inch
  return size === "a4"
    ? { width: 794, height: 1123 }
    : { width: 816, height: 1056 };
}

export function normalizeDossierBio(raw: unknown): DossierBio {
  const input = (raw && typeof raw === "object" ? raw : {}) as Partial<DossierBio>;
  const tracks =
    Array.isArray(input.timelineTracks) && input.timelineTracks.length > 0
      ? input.timelineTracks.filter(
          (t): t is BioTimelineTrack =>
            Boolean(t && typeof t.id === "string" && typeof t.label === "string"),
        )
      : [...DEFAULT_TIMELINE_TRACKS];

  const skillTracks =
    Array.isArray(input.skillTracks) && input.skillTracks.length > 0
      ? input.skillTracks.filter(
          (t): t is BioSkillTrack =>
            Boolean(t && typeof t.id === "string" && typeof t.label === "string"),
        )
      : [...DEFAULT_SKILL_TRACKS];

  return {
    headers: Array.isArray(input.headers) ? input.headers : [],
    summaries: Array.isArray(input.summaries) ? input.summaries : [],
    timelineTracks: tracks,
    timelineEntries: Array.isArray(input.timelineEntries) ? input.timelineEntries : [],
    projects: Array.isArray(input.projects) ? input.projects : [],
    skillTracks,
    skillGroups: Array.isArray(input.skillGroups) ? input.skillGroups : [],
    customSections: Array.isArray(input.customSections) ? input.customSections : [],
  };
}

export function normalizeResumeV2Layout(
  rawLayout: unknown,
  sections: ResumeSection[],
): string[][][] {
  const validIds = new Set(sections.map((s) => s.id));
  const seen = new Set<string>();
  const pages: string[][][] = [];

  if (Array.isArray(rawLayout) && rawLayout.length > 0) {
    for (const rawPage of rawLayout) {
      if (!Array.isArray(rawPage)) continue;
      const mainCol = Array.isArray(rawPage[0])
        ? rawPage[0].filter((id): id is string => {
            if (typeof id !== "string" || !validIds.has(id) || seen.has(id)) {
              return false;
            }
            seen.add(id);
            return true;
          })
        : [];
      const sideCol = Array.isArray(rawPage[1])
        ? rawPage[1].filter((id): id is string => {
            if (typeof id !== "string" || !validIds.has(id) || seen.has(id)) {
              return false;
            }
            seen.add(id);
            return true;
          })
        : [];
      pages.push([mainCol, sideCol]);
    }
  }

  if (pages.length === 0) {
    const mainInit = sections
      .filter((s) => s.column !== "side")
      .map((s) => s.id);
    const sideInit = sections
      .filter((s) => s.column === "side")
      .map((s) => s.id);
    return [[mainInit, sideInit]];
  }

  // Append any newly added sections not yet in layout
  for (const sec of sections) {
    if (!seen.has(sec.id)) {
      const colIdx = sec.column === "side" ? 1 : 0;
      pages[0][colIdx].push(sec.id);
      seen.add(sec.id);
    }
  }

  return pages;
}

export function buildDefaultV2Metadata(
  resume: Pick<DossierResume, "sections" | "display" | "format">,
): ResumeV2Metadata {
  const pairing = RESUME_FONT_PAIRINGS.find(
    (p) => p.id === resume.display.fontPairing,
  );
  const twoCol = isTwoColumnTemplate(resume.display.templateId);
  const template: ResumeV2TemplateId = twoCol ? "azurill" : "onyx";
  const fontFamily = pairing
    ? pairing.bodyFont.split(",")[0].replace(/['"]/g, "").trim() || "Inter"
    : "Inter";
  return {
    template,
    layout: normalizeResumeV2Layout(undefined, resume.sections),
    pageFormat: resume.format.paperSize ?? "letter",
    theme: {
      primary: resume.display.accentColor || "#1e3a8a",
      text:
        resume.display.inkTone === "pure-black"
          ? "#0a0a0a"
          : resume.display.inkTone === "slate"
            ? "#0f172a"
            : "#18181b",
      background: "#ffffff",
    },
    typography: {
      fontFamily,
      fontSizePt: Math.min(14, Math.max(10, resume.display.baseFontSizePt || 10.5)),
      lineHeight: resume.display.lineHeight || 1.4,
      hideIcons: false,
      underlineLinks: false,
    },
    marginMm: resume.format.marginLeftMm || 15,
    customCss: "",
  };
}

export function normalizeResumeV2Metadata(
  rawV2: unknown,
  resume: Pick<DossierResume, "sections" | "display" | "format">,
): ResumeV2Metadata {
  const base = buildDefaultV2Metadata(resume);
  if (!rawV2 || typeof rawV2 !== "object") return base;
  const input = rawV2 as Partial<ResumeV2Metadata>;
  const validTemplates: ResumeV2TemplateId[] = [
    "onyx",
    "azurill",
    "bronzor",
    "glalie",
  ];
  const template = validTemplates.includes(input.template as ResumeV2TemplateId)
    ? (input.template as ResumeV2TemplateId)
    : base.template;

  return {
    template,
    layout: normalizeResumeV2Layout(input.layout, resume.sections),
    pageFormat:
      input.pageFormat === "a4" || input.pageFormat === "letter"
        ? input.pageFormat
        : base.pageFormat,
    theme: {
      primary:
        typeof input.theme?.primary === "string" && input.theme.primary
          ? input.theme.primary
          : base.theme.primary,
      text:
        typeof input.theme?.text === "string" && input.theme.text
          ? input.theme.text
          : base.theme.text,
      background:
        typeof input.theme?.background === "string" && input.theme.background
          ? input.theme.background
          : base.theme.background,
    },
    typography: {
      fontFamily:
        typeof input.typography?.fontFamily === "string" &&
        input.typography.fontFamily
          ? input.typography.fontFamily
          : base.typography.fontFamily,
      fontSizePt:
        typeof input.typography?.fontSizePt === "number" &&
        Number.isFinite(input.typography.fontSizePt)
          ? Math.min(14, Math.max(10, input.typography.fontSizePt))
          : base.typography.fontSizePt,
      lineHeight:
        typeof input.typography?.lineHeight === "number" &&
        Number.isFinite(input.typography.lineHeight)
          ? Math.min(2, Math.max(1.1, input.typography.lineHeight))
          : base.typography.lineHeight,
      hideIcons: Boolean(input.typography?.hideIcons),
      underlineLinks: Boolean(input.typography?.underlineLinks),
    },
    marginMm:
      typeof input.marginMm === "number" && Number.isFinite(input.marginMm)
        ? Math.min(32, Math.max(6, input.marginMm))
        : base.marginMm,
    customCss: typeof input.customCss === "string" ? input.customCss : "",
  };
}

export function ensureResumeV2Metadata(resume: DossierResume): ResumeV2Metadata {
  return normalizeResumeV2Metadata(resume.v2, resume);
}

export function syncSectionColumnsFromLayout(
  sections: ResumeSection[],
  layout: string[][][],
): ResumeSection[] {
  const colById = new Map<string, "main" | "side">();
  for (const page of layout) {
    for (const id of page[0] ?? []) colById.set(id, "main");
    for (const id of page[1] ?? []) colById.set(id, "side");
  }
  return sections.map((sec) => {
    const col = colById.get(sec.id);
    return col && col !== sec.column ? { ...sec, column: col } : sec;
  });
}

export function normalizeDossierFolder(raw: unknown): DossierFolder {
  const input = (raw && typeof raw === "object" ? raw : {}) as Partial<DossierFolder>;
  const now = new Date().toISOString();
  return {
    id: typeof input.id === "string" && input.id ? input.id : dossierUid("dfld"),
    name:
      typeof input.name === "string" && input.name.trim()
        ? input.name.trim()
        : "Untitled Folder",
    icon:
      typeof input.icon === "string" && input.icon.trim()
        ? input.icon.trim()
        : "Folder",
    createdAt: typeof input.createdAt === "string" ? input.createdAt : now,
    updatedAt: typeof input.updatedAt === "string" ? input.updatedAt : now,
  };
}

export function normalizeDossierResume(raw: unknown): DossierResume {
  const input = (raw && typeof raw === "object" ? raw : {}) as Partial<DossierResume>;
  const now = new Date().toISOString();
  const sections = Array.isArray(input.sections)
    ? input.sections
    : createEmptyResumeSections();
  const display: ResumeDisplayConfig = {
    ...DEFAULT_RESUME_DISPLAY,
    ...(input.display || {}),
  };
  const format: ResumeFormatConfig = {
    ...DEFAULT_RESUME_FORMAT,
    ...(input.format || {}),
  };

  return {
    id: typeof input.id === "string" && input.id ? input.id : dossierUid("res"),
    folderId:
      typeof input.folderId === "string" && input.folderId.trim()
        ? input.folderId.trim()
        : null,
    title: typeof input.title === "string" && input.title.trim() ? input.title : "Untitled Resume",
    targetRole: typeof input.targetRole === "string" ? input.targetRole : "",
    tags: Array.isArray(input.tags) ? input.tags.filter((t) => typeof t === "string") : [],
    header: {
      bioHeaderId: input.header?.bioHeaderId,
      linkWithBio: Boolean(input.header?.linkWithBio),
      fullName: input.header?.fullName ?? "",
      headline: input.header?.headline ?? "",
      email: input.header?.email ?? "",
      phone: input.header?.phone ?? "",
      location: input.header?.location ?? "",
      website: input.header?.website ?? "",
      photoUrl: typeof input.header?.photoUrl === "string" ? input.header.photoUrl : undefined,
      showPhoto: typeof input.header?.showPhoto === "boolean" ? input.header.showPhoto : undefined,
      photoShape:
        input.header?.photoShape === "circle" ||
        input.header?.photoShape === "rounded" ||
        input.header?.photoShape === "square"
          ? input.header.photoShape
          : undefined,
      photoSize:
        input.header?.photoSize === "sm" ||
        input.header?.photoSize === "md" ||
        input.header?.photoSize === "lg"
          ? input.header.photoSize
          : undefined,
      photoPosition:
        input.header?.photoPosition === "auto" ||
        input.header?.photoPosition === "left" ||
        input.header?.photoPosition === "right"
          ? input.header.photoPosition
          : undefined,
      links: Array.isArray(input.header?.links) ? input.header!.links : [],
    },
    sections,
    display,
    format,
    jobs: Array.isArray(input.jobs) ? input.jobs : [],
    v2: input.v2
      ? normalizeResumeV2Metadata(input.v2, { sections, display, format })
      : undefined,
    createdAt: typeof input.createdAt === "string" ? input.createdAt : now,
    updatedAt: typeof input.updatedAt === "string" ? input.updatedAt : now,
    lastExportedAt: input.lastExportedAt,
  };
}

export function createEmptyResumeSections(): ResumeSection[] {
  return [
    { id: dossierUid("sec"), kind: "summary", title: "Summary", column: "main", hidden: false, items: [] },
    { id: dossierUid("sec"), kind: "experience", title: "Experience", column: "main", hidden: false, items: [] },
    { id: dossierUid("sec"), kind: "projects", title: "Projects", column: "main", hidden: false, items: [] },
    { id: dossierUid("sec"), kind: "education", title: "Education", column: "side", hidden: false, items: [] },
    { id: dossierUid("sec"), kind: "skills", title: "Skills", column: "side", hidden: false, items: [] },
  ];
}

export function formatRelativeTimestamp(iso?: string): string {
  if (!iso) return "Never";
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return "";
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return "Just now";
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(ts).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export function parseTimelineDateScore(dateStr: string, current?: boolean): number {
  if (current) return 999999;
  const s = (dateStr || "").trim().toLowerCase();
  if (!s) return 0;
  if (s.includes("present") || s.includes("now") || s.includes("current")) return 999999;
  const ym = s.match(/(\d{4})[-/](\d{1,2})/);
  if (ym) return parseInt(ym[1], 10) * 100 + parseInt(ym[2], 10);
  const y = s.match(/(\d{4})/);
  if (y) return parseInt(y[1], 10) * 100;
  return 0;
}

export function sortTimelineEntriesChronologically(entries: BioTimelineEntry[]): BioTimelineEntry[] {
  return [...entries].sort((a, b) => {
    const scoreA = parseTimelineDateScore(a.endDate, a.current) * 1000000 + parseTimelineDateScore(a.startDate);
    const scoreB = parseTimelineDateScore(b.endDate, b.current) * 1000000 + parseTimelineDateScore(b.startDate);
    return scoreB - scoreA;
  });
}

// ============================================================================
// Bio <-> Resume Slotting & 2-Way Sync Helpers
// ============================================================================

export function getPhotoDimensionsPx(size?: ResumePhotoSize): number {
  if (size === "sm") return 48;
  if (size === "lg") return 82;
  return 64;
}

export function getPhotoBorderRadius(shape?: ResumePhotoShape): string {
  if (shape === "square") return "3px";
  if (shape === "rounded") return "10px";
  return "9999px";
}

export function resolveEffectivePhotoPosition(
  position: ResumePhotoPosition | undefined,
  templateDefault: "left" | "right",
): "left" | "right" {
  if (position === "left" || position === "right") return position;
  return templateDefault;
}

export async function compressProfileImageFile(
  file: File,
  maxDim = 360,
  quality = 0.84,
): Promise<string> {
  if (!file.type.startsWith("image/") && !/\.(png|jpe?g|webp|gif|bmp|avif)$/i.test(file.name)) {
    throw new Error("Please select an image file (PNG, JPG, WebP, or GIF).");
  }
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Could not decode the selected image."));
      el.src = objectUrl;
    });
    const srcW = img.naturalWidth || img.width;
    const srcH = img.naturalHeight || img.height;
    if (!srcW || !srcH) {
      throw new Error("Selected image has invalid dimensions.");
    }
    const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
    const targetW = Math.max(1, Math.round(srcW * scale));
    const targetH = Math.max(1, Math.round(srcH * scale));

    const canvas = document.createElement("canvas");
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Canvas image compression is unavailable in this browser.");
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, 0, 0, targetW, targetH);

    let dataUrl = canvas.toDataURL("image/webp", quality);
    if (!dataUrl.startsWith("data:image/webp")) {
      // Fallback to white-backed JPEG if WebP encoding isn't supported
      const fallbackCanvas = document.createElement("canvas");
      fallbackCanvas.width = targetW;
      fallbackCanvas.height = targetH;
      const fctx = fallbackCanvas.getContext("2d");
      if (fctx) {
        fctx.fillStyle = "#ffffff";
        fctx.fillRect(0, 0, targetW, targetH);
        fctx.drawImage(img, 0, 0, targetW, targetH);
        dataUrl = fallbackCanvas.toDataURL("image/jpeg", quality);
      } else {
        dataUrl = canvas.toDataURL("image/jpeg", quality);
      }
    }
    if (dataUrl.length > 180_000) {
      dataUrl = canvas.toDataURL("image/jpeg", 0.72);
    }
    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function slotHeaderFromBio(
  bioHeader: BioHeaderProfile,
  linkWithBio = false,
  preserve?: Partial<ResumeHeaderData>,
): ResumeHeaderData {
  return {
    bioHeaderId: bioHeader.id,
    linkWithBio,
    fullName: bioHeader.fullName,
    headline: bioHeader.headline,
    email: bioHeader.email,
    phone: bioHeader.phone,
    location: bioHeader.location,
    website: bioHeader.website,
    photoUrl: bioHeader.photoUrl,
    showPhoto:
      preserve?.showPhoto !== undefined
        ? preserve.showPhoto
        : bioHeader.photoUrl
          ? true
          : undefined,
    photoShape: preserve?.photoShape,
    photoSize: preserve?.photoSize,
    photoPosition: preserve?.photoPosition,
    links: cloneDossierSafe(bioHeader.links),
  };
}

export function slotSummaryFromBio(item: BioSummaryItem, linkWithBio = false): ResumeSummaryItem {
  return {
    id: dossierUid("rit"),
    bioSourceId: item.id,
    linkWithBio,
    titleTag: item.titleTag,
    targetRole: item.targetRole,
    text: item.text,
  };
}

export function slotTimelineFromBio(item: BioTimelineEntry, linkWithBio = false): ResumeExperienceItem {
  return {
    id: dossierUid("rit"),
    bioSourceId: item.id,
    linkWithBio,
    title: item.title,
    organization: item.organization,
    location: item.location,
    startDate: item.startDate,
    endDate: item.endDate,
    current: item.current,
    summary: item.summary,
    bullets: item.bullets.map((b) => ({ id: dossierUid("rb"), text: b.text, hidden: false })),
  };
}

export function slotProjectFromBio(item: BioProjectItem, linkWithBio = false): ResumeProjectItem {
  return {
    id: dossierUid("rit"),
    bioSourceId: item.id,
    linkWithBio,
    name: item.name,
    roleOrContext: item.roleOrContext,
    timeframe: item.timeframe,
    summary: item.summary,
    links: cloneDossierSafe(item.links),
    techStack: [...item.techStack],
    bullets: item.bullets.map((b) => ({ id: dossierUid("rb"), text: b.text, hidden: false })),
  };
}

export function slotSkillFromBio(
  token: BioSkillToken,
  group: BioSkillGroup,
  linkWithBio = false,
): ResumeSkillItem {
  return {
    id: dossierUid("rit"),
    bioSourceId: token.id,
    bioGroupId: group.id,
    linkWithBio,
    name: token.name,
    category: group.category,
  };
}

export function slotCustomEntryFromBio(
  customSec: BioCustomSection,
  item: BioCustomEntryItem | BioCustomTagItem | BioCustomProseItem | BioCustomKvItem,
  linkWithBio = false,
): ResumeCustomItem {
  const base = {
    id: dossierUid("rit"),
    bioSourceId: item.id,
    bioCustomSectionId: customSec.id,
    linkWithBio,
    structure: customSec.structure,
  };
  if (customSec.structure === "entries") {
    const e = item as BioCustomEntryItem;
    return {
      ...base,
      title: e.title,
      subtitle: e.subtitle,
      dates: e.dates,
      bullets: e.bullets.map((b) => ({ id: dossierUid("rb"), text: b.text })),
    };
  }
  if (customSec.structure === "tags") {
    const t = item as BioCustomTagItem;
    return {
      ...base,
      groupName: t.groupName,
      tagNames: t.items.map((x) => x.name),
    };
  }
  if (customSec.structure === "prose") {
    const p = item as BioCustomProseItem;
    return {
      ...base,
      heading: p.heading,
      body: p.body,
    };
  }
  const kv = item as BioCustomKvItem;
  return {
    ...base,
    label: kv.label,
    value: kv.value,
    detail: kv.detail,
  };
}

/**
 * Finds all resumes that currently slot (either linked or unlinked) a given Bio item ID.
 */
export function getBioItemResumeUsage(
  bioId: string,
  resumes: DossierResume[],
): { id: string; title: string; targetRole: string; linked: boolean }[] {
  const results: { id: string; title: string; targetRole: string; linked: boolean }[] = [];
  for (const res of resumes) {
    if (res.header.bioHeaderId === bioId) {
      results.push({
        id: res.id,
        title: res.title,
        targetRole: res.targetRole,
        linked: res.header.linkWithBio,
      });
      continue;
    }
    let matchedLinked: boolean | null = null;
    for (const sec of res.sections) {
      for (const item of sec.items) {
        if ("bioSourceId" in item && item.bioSourceId === bioId) {
          matchedLinked = Boolean(item.linkWithBio);
          break;
        }
      }
      if (matchedLinked !== null) break;
    }
    if (matchedLinked !== null) {
      results.push({
        id: res.id,
        title: res.title,
        targetRole: res.targetRole,
        linked: matchedLinked,
      });
    }
  }
  return results;
}

/**
 * Propagates an updated Bio Header to all resumes where header.bioHeaderId === header.id && header.linkWithBio === true.
 */
export function propagateBioHeaderToResumes(
  bioHeader: BioHeaderProfile,
  resumes: DossierResume[],
): DossierResume[] {
  const now = new Date().toISOString();
  return resumes.map((res) => {
    if (res.header.bioHeaderId !== bioHeader.id || !res.header.linkWithBio) {
      return res;
    }
    return {
      ...res,
      header: slotHeaderFromBio(bioHeader, true, res.header),
      updatedAt: now,
    };
  });
}

/**
 * Propagates an updated Bio item (by bioId) into all resumes that have linkWithBio === true for that bioSourceId.
 */
export function propagateBioItemToResumes(
  bio: DossierBio,
  bioId: string,
  resumes: DossierResume[],
): DossierResume[] {
  const now = new Date().toISOString();
  const headerMatch = bio.headers.find((h) => h.id === bioId);
  if (headerMatch) {
    return propagateBioHeaderToResumes(headerMatch, resumes);
  }

  const summaryMatch = bio.summaries.find((s) => s.id === bioId);
  const timelineMatch = bio.timelineEntries.find((t) => t.id === bioId);
  const projectMatch = bio.projects.find((p) => p.id === bioId);

  let skillMatch: { token: BioSkillToken; group: BioSkillGroup } | null = null;
  for (const g of bio.skillGroups) {
    const tok = g.skills.find((s) => s.id === bioId);
    if (tok) {
      skillMatch = { token: tok, group: g };
      break;
    }
  }

  let customMatch: {
    sec: BioCustomSection;
    item: BioCustomEntryItem | BioCustomTagItem | BioCustomProseItem | BioCustomKvItem;
  } | null = null;
  for (const sec of bio.customSections) {
    const found =
      sec.entries.find((i) => i.id === bioId) ||
      sec.tags.find((i) => i.id === bioId) ||
      sec.prose.find((i) => i.id === bioId) ||
      sec.kv.find((i) => i.id === bioId);
    if (found) {
      customMatch = { sec, item: found };
      break;
    }
  }

  return resumes.map((res) => {
    let changed = false;
    const nextSections = res.sections.map((sec) => {
      let secChanged = false;
      const nextItems = sec.items.map((item) => {
        if (!("bioSourceId" in item) || item.bioSourceId !== bioId || !item.linkWithBio) {
          return item;
        }
        secChanged = true;
        changed = true;

        if (sec.kind === "summary" && summaryMatch) {
          const prev = item as ResumeSummaryItem;
          return {
            ...prev,
            titleTag: summaryMatch.titleTag,
            targetRole: summaryMatch.targetRole,
            text: summaryMatch.text,
            richHtml:
              summaryMatch.text === prev.text ? prev.richHtml : undefined,
          };
        }
        if ((sec.kind === "experience" || sec.kind === "education") && timelineMatch) {
          const prev = item as ResumeExperienceItem;
          return {
            ...prev,
            title: timelineMatch.title,
            organization: timelineMatch.organization,
            location: timelineMatch.location,
            startDate: timelineMatch.startDate,
            endDate: timelineMatch.endDate,
            current: timelineMatch.current,
            summary: timelineMatch.summary,
            richHtml:
              (timelineMatch.summary ?? "") === (prev.summary ?? "")
                ? prev.richHtml
                : undefined,
            bullets: timelineMatch.bullets.map((b, idx) => ({
              id: prev.bullets[idx]?.id ?? dossierUid("rb"),
              text: b.text,
              hidden: prev.bullets[idx]?.hidden ?? false,
            })),
          };
        }
        if (sec.kind === "projects" && projectMatch) {
          const prev = item as ResumeProjectItem;
          return {
            ...prev,
            name: projectMatch.name,
            roleOrContext: projectMatch.roleOrContext,
            timeframe: projectMatch.timeframe,
            summary: projectMatch.summary,
            richHtml:
              projectMatch.summary === prev.summary ? prev.richHtml : undefined,
            links: cloneDossierSafe(projectMatch.links),
            techStack: [...projectMatch.techStack],
            bullets: projectMatch.bullets.map((b, idx) => ({
              id: prev.bullets[idx]?.id ?? dossierUid("rb"),
              text: b.text,
              hidden: prev.bullets[idx]?.hidden ?? false,
            })),
          };
        }
        if (sec.kind === "skills" && skillMatch) {
          const prev = item as ResumeSkillItem;
          return {
            ...prev,
            name: skillMatch.token.name,
            category: skillMatch.group.category,
            bioGroupId: skillMatch.group.id,
          };
        }
        if (sec.kind === "custom" && customMatch) {
          const prev = item as ResumeCustomItem;
          const synced = slotCustomEntryFromBio(customMatch.sec, customMatch.item, true);
          return {
            ...synced,
            id: prev.id,
            hidden: prev.hidden,
            pageBreakBefore: prev.pageBreakBefore,
          };
        }
        return item;
      });
      return secChanged ? { ...sec, items: nextItems } : sec;
    });

    return changed ? { ...res, sections: nextSections, updatedAt: now } : res;
  });
}

/**
 * Updates Bio from a linked resume item (2-way sync), then propagates to all other linked resumes.
 */
export function syncResumeItemBackToBio(
  bio: DossierBio,
  sectionKind: ResumeSectionKind,
  item: ResumeSummaryItem | ResumeExperienceItem | ResumeProjectItem | ResumeSkillItem | ResumeCustomItem,
): DossierBio {
  if (!item.bioSourceId) return bio;
  const bioId = item.bioSourceId;
  const now = new Date().toISOString();

  if (sectionKind === "summary") {
    const s = item as ResumeSummaryItem;
    return {
      ...bio,
      summaries: bio.summaries.map((b) =>
        b.id === bioId ? { ...b, titleTag: s.titleTag, targetRole: s.targetRole, text: s.text, updatedAt: now } : b,
      ),
    };
  }
  if (sectionKind === "experience" || sectionKind === "education") {
    const e = item as ResumeExperienceItem;
    return {
      ...bio,
      timelineEntries: bio.timelineEntries.map((b) =>
        b.id === bioId
          ? {
              ...b,
              title: e.title,
              organization: e.organization,
              location: e.location,
              startDate: e.startDate,
              endDate: e.endDate,
              current: e.current,
              summary: e.summary,
              bullets: e.bullets.map((bul) => ({ id: bul.id, text: bul.text })),
              updatedAt: now,
            }
          : b,
      ),
    };
  }
  if (sectionKind === "projects") {
    const p = item as ResumeProjectItem;
    return {
      ...bio,
      projects: bio.projects.map((b) =>
        b.id === bioId
          ? {
              ...b,
              name: p.name,
              roleOrContext: p.roleOrContext,
              timeframe: p.timeframe,
              summary: p.summary,
              links: cloneDossierSafe(p.links),
              techStack: [...p.techStack],
              bullets: p.bullets.map((bul) => ({ id: bul.id, text: bul.text })),
              updatedAt: now,
            }
          : b,
      ),
    };
  }
  if (sectionKind === "skills") {
    const sk = item as ResumeSkillItem;
    return {
      ...bio,
      skillGroups: bio.skillGroups.map((g) => ({
        ...g,
        skills: g.skills.map((tok) => (tok.id === bioId ? { ...tok, name: sk.name } : tok)),
      })),
    };
  }
  if (sectionKind === "custom") {
    const c = item as ResumeCustomItem;
    return {
      ...bio,
      customSections: bio.customSections.map((sec) => {
        if (sec.structure === "entries") {
          return {
            ...sec,
            entries: sec.entries.map((e) =>
              e.id === bioId
                ? {
                    ...e,
                    title: c.title ?? e.title,
                    subtitle: c.subtitle ?? e.subtitle,
                    dates: c.dates ?? e.dates,
                    bullets: (c.bullets ?? []).map((b) => ({ id: b.id, text: b.text })),
                    updatedAt: now,
                  }
                : e,
            ),
          };
        }
        if (sec.structure === "tags") {
          return {
            ...sec,
            tags: sec.tags.map((t) =>
              t.id === bioId
                ? {
                    ...t,
                    groupName: c.groupName ?? t.groupName,
                    items: (c.tagNames ?? []).map((n) => ({ id: dossierUid("tag"), name: n })),
                    updatedAt: now,
                  }
                : t,
            ),
          };
        }
        if (sec.structure === "prose") {
          return {
            ...sec,
            prose: sec.prose.map((p) =>
              p.id === bioId
                ? { ...p, heading: c.heading ?? p.heading, body: c.body ?? p.body, updatedAt: now }
                : p,
            ),
          };
        }
        return {
          ...sec,
          kv: sec.kv.map((k) =>
            k.id === bioId
              ? { ...k, label: c.label ?? k.label, value: c.value ?? k.value, detail: c.detail, updatedAt: now }
              : k,
          ),
        };
      }),
    };
  }

  return bio;
}

/**
 * Saves a manual resume item into Bio View and returns the new bioSourceId + updated Bio.
 */
export function saveManualResumeItemToBio(
  bio: DossierBio,
  section: ResumeSection,
  item: ResumeSummaryItem | ResumeExperienceItem | ResumeProjectItem | ResumeSkillItem | ResumeCustomItem,
): { nextBio: DossierBio; newBioSourceId: string; extraBioGroupId?: string; extraBioCustomSectionId?: string } {
  const now = new Date().toISOString();
  const newId = dossierUid("bio");

  if (section.kind === "summary") {
    const s = item as ResumeSummaryItem;
    const entry: BioSummaryItem = {
      id: newId,
      titleTag: s.titleTag || section.title || "Summary",
      targetRole: s.targetRole || "",
      text: s.text,
      updatedAt: now,
    };
    return {
      nextBio: { ...bio, summaries: [entry, ...bio.summaries] },
      newBioSourceId: newId,
    };
  }

  if (section.kind === "experience" || section.kind === "education") {
    const e = item as ResumeExperienceItem;
    const defaultTrack =
      section.kind === "education"
        ? bio.timelineTracks.find((t) => t.id === "track-education")?.id ?? bio.timelineTracks[0]?.id ?? "track-education"
        : bio.timelineTracks[0]?.id ?? "track-tech";
    const entry: BioTimelineEntry = {
      id: newId,
      kind: section.kind === "education" ? "education" : "experience",
      trackId: defaultTrack,
      title: e.title,
      organization: e.organization,
      location: e.location,
      startDate: e.startDate,
      endDate: e.endDate,
      current: e.current,
      summary: e.summary,
      bullets: (e.bullets ?? []).map((b) => ({ id: dossierUid("bb"), text: b.text })),
      tags: [],
      updatedAt: now,
    };
    return {
      nextBio: { ...bio, timelineEntries: [entry, ...bio.timelineEntries] },
      newBioSourceId: newId,
    };
  }

  if (section.kind === "projects") {
    const p = item as ResumeProjectItem;
    const entry: BioProjectItem = {
      id: newId,
      name: p.name,
      roleOrContext: p.roleOrContext,
      timeframe: p.timeframe,
      summary: p.summary,
      links: cloneDossierSafe(p.links ?? []),
      techStack: [...(p.techStack ?? [])],
      bullets: (p.bullets ?? []).map((b) => ({ id: dossierUid("bb"), text: b.text })),
      updatedAt: now,
    };
    return {
      nextBio: { ...bio, projects: [entry, ...bio.projects] },
      newBioSourceId: newId,
    };
  }

  if (section.kind === "skills") {
    const sk = item as ResumeSkillItem;
    const catName = (sk.category || "General").trim();
    const existingGroup = bio.skillGroups.find(
      (g) => g.category.toLowerCase() === catName.toLowerCase(),
    );
    const token: BioSkillToken = { id: newId, name: sk.name };
    if (existingGroup) {
      return {
        nextBio: {
          ...bio,
          skillGroups: bio.skillGroups.map((g) =>
            g.id === existingGroup.id ? { ...g, skills: [...g.skills, token], updatedAt: now } : g,
          ),
        },
        newBioSourceId: newId,
        extraBioGroupId: existingGroup.id,
      };
    }
    const newGroup: BioSkillGroup = {
      id: dossierUid("skg"),
      category: catName,
      skills: [token],
      updatedAt: now,
    };
    return {
      nextBio: { ...bio, skillGroups: [...bio.skillGroups, newGroup] },
      newBioSourceId: newId,
      extraBioGroupId: newGroup.id,
    };
  }

  // custom
  const c = item as ResumeCustomItem;
  const targetSec =
    bio.customSections.find((cs) => cs.id === (section.bioCustomSectionId || c.bioCustomSectionId)) ||
    bio.customSections.find((cs) => cs.title.toLowerCase() === section.title.toLowerCase());

  const structure = targetSec?.structure ?? c.structure ?? section.customStructure ?? "entries";
  const customSecId = targetSec?.id ?? dossierUid("csec");

  const updatedSec: BioCustomSection = targetSec
    ? cloneDossierSafe(targetSec)
    : {
        id: customSecId,
        title: section.title || "Custom Section",
        structure,
        entries: [],
        tags: [],
        prose: [],
        kv: [],
        updatedAt: now,
      };

  if (structure === "entries") {
    updatedSec.entries.unshift({
      id: newId,
      title: c.title || "",
      subtitle: c.subtitle || "",
      dates: c.dates || "",
      bullets: (c.bullets ?? []).map((b) => ({ id: dossierUid("bb"), text: b.text })),
      updatedAt: now,
    });
  } else if (structure === "tags") {
    updatedSec.tags.unshift({
      id: newId,
      groupName: c.groupName || "",
      items: (c.tagNames ?? []).map((n) => ({ id: dossierUid("tag"), name: n })),
      updatedAt: now,
    });
  } else if (structure === "prose") {
    updatedSec.prose.unshift({
      id: newId,
      heading: c.heading || "",
      body: c.body || "",
      updatedAt: now,
    });
  } else {
    updatedSec.kv.unshift({
      id: newId,
      label: c.label || "",
      value: c.value || "",
      detail: c.detail,
      updatedAt: now,
    });
  }

  const nextCustomSections = targetSec
    ? bio.customSections.map((cs) => (cs.id === targetSec.id ? updatedSec : cs))
    : [...bio.customSections, updatedSec];

  return {
    nextBio: { ...bio, customSections: nextCustomSections },
    newBioSourceId: newId,
    extraBioCustomSectionId: customSecId,
  };
}

// ============================================================================
// Seed Sample Data for Dossier
// ============================================================================

export function createFullStackAiSeedSkillGroups(
  nowIso?: string,
  trackId?: string,
): BioSkillGroup[] {
  const now = nowIso || new Date().toISOString();
  const groups: BioSkillGroup[] = [
    {
      id: "bio_sk_langs",
      category: "Languages",
      skills: [
        { id: "sk_ts", name: "TypeScript" },
        { id: "sk_js", name: "JavaScript (ES2024)" },
        { id: "sk_py", name: "Python" },
        { id: "sk_sql", name: "SQL" },
        { id: "sk_go", name: "Go" },
        { id: "sk_css", name: "HTML5 / CSS3" },
        { id: "sk_bash", name: "Bash / Shell" },
      ],
      pinned: true,
      updatedAt: now,
    },
    {
      id: "bio_sk_fw",
      category: "Frontend & Product UI",
      skills: [
        { id: "sk_react", name: "React" },
        { id: "sk_next", name: "Next.js" },
        { id: "sk_vite", name: "Vite" },
        { id: "sk_tw", name: "Tailwind CSS" },
        { id: "sk_idb", name: "IndexedDB" },
        { id: "sk_tq", name: "TanStack Query" },
        { id: "sk_zustand", name: "Zustand / Redux" },
        { id: "sk_tiptap", name: "TipTap / ProseMirror" },
        { id: "sk_radix", name: "Radix UI / shadcn/ui" },
        { id: "sk_framer", name: "Framer Motion" },
        { id: "sk_sse", name: "Streaming UI (SSE / WebSockets)" },
        { id: "sk_a11y", name: "Design Systems & WCAG" },
      ],
      pinned: true,
      updatedAt: now,
    },
    {
      id: "bio_sk_backend",
      category: "Backend & APIs",
      skills: [
        { id: "sk_node", name: "Node.js" },
        { id: "sk_express", name: "Express" },
        { id: "sk_fastify", name: "Fastify / Hono" },
        { id: "sk_fastapi", name: "FastAPI" },
        { id: "sk_django", name: "Django" },
        { id: "sk_rest", name: "RESTful APIs" },
        { id: "sk_graphql", name: "GraphQL" },
        { id: "sk_trpc", name: "tRPC" },
        { id: "sk_grpc", name: "gRPC" },
        { id: "sk_auth", name: "OAuth 2.0 / JWT / RBAC" },
        { id: "sk_queues", name: "Background Jobs (BullMQ / Celery)" },
        { id: "sk_eda", name: "Event-Driven & Microservices" },
      ],
      pinned: true,
      updatedAt: now,
    },
    {
      id: "bio_sk_ai",
      category: "AI, LLMs & Agent Engineering",
      skills: [
        { id: "sk_genai", name: "OpenAI / Anthropic / Gemini APIs" },
        { id: "sk_aisdk", name: "Vercel AI SDK" },
        { id: "sk_rag", name: "RAG Pipelines & Hybrid Search" },
        { id: "sk_tools", name: "Structured Outputs & Tool Calling" },
        { id: "sk_prompt", name: "Prompt Engineering & Context Caching" },
        { id: "sk_langchain", name: "LangChain" },
        { id: "sk_langgraph", name: "LangGraph & Multi-Agent Workflows" },
        { id: "sk_llamaindex", name: "LlamaIndex" },
        { id: "sk_evals", name: "LLM Evals & Regression Benchmarks" },
        { id: "sk_guardrails", name: "AI Observability (LangSmith / Helicone)" },
        { id: "sk_emb", name: "Embeddings & Reranking" },
        { id: "sk_ft", name: "Fine-Tuning (LoRA / QLoRA)" },
        { id: "sk_hf", name: "Hugging Face Transformers" },
        { id: "sk_pytorch", name: "PyTorch" },
        { id: "sk_mcp", name: "MCP (Model Context Protocol)" },
      ],
      pinned: true,
      updatedAt: now,
    },
    {
      id: "bio_sk_data",
      category: "Databases, Caching & Vector Stores",
      skills: [
        { id: "sk_pg", name: "PostgreSQL" },
        { id: "sk_pgvec", name: "pgvector" },
        { id: "sk_redis", name: "Redis" },
        { id: "sk_mongo", name: "MongoDB" },
        { id: "sk_sqlite", name: "SQLite / LibSQL" },
        { id: "sk_prisma", name: "Prisma" },
        { id: "sk_drizzle", name: "Drizzle ORM" },
        { id: "sk_pinecone", name: "Pinecone" },
        { id: "sk_qdrant", name: "Qdrant / Weaviate" },
        { id: "sk_s3", name: "AWS S3 / Cloudflare R2" },
        { id: "sk_supa", name: "Supabase / Firebase" },
      ],
      pinned: false,
      updatedAt: now,
    },
    {
      id: "bio_sk_devops",
      category: "Cloud, DevOps & Observability",
      skills: [
        { id: "sk_docker", name: "Docker" },
        { id: "sk_k8s", name: "Kubernetes / Helm" },
        { id: "sk_tf", name: "Terraform (IaC)" },
        { id: "sk_aws", name: "AWS (ECS, Lambda, RDS, CloudFront)" },
        { id: "sk_gcp", name: "Google Cloud Platform (Cloud Run, GKE)" },
        { id: "sk_cf", name: "Cloudflare Workers" },
        { id: "sk_gha", name: "GitHub Actions (CI/CD)" },
        { id: "sk_nginx", name: "Nginx / Reverse Proxies" },
        { id: "sk_linux", name: "Linux Administration" },
        { id: "sk_otel", name: "OpenTelemetry" },
        { id: "sk_prom", name: "Prometheus & Grafana" },
        { id: "sk_sentry", name: "Sentry / Structured Logging" },
      ],
      pinned: false,
      updatedAt: now,
    },
    {
      id: "bio_sk_quality",
      category: "Testing, Architecture & Product",
      skills: [
        { id: "sk_pw", name: "Playwright (E2E)" },
        { id: "sk_vitest", name: "Vitest / Jest" },
        { id: "sk_pytest", name: "Pytest" },
        { id: "sk_k6", name: "Load Testing (k6)" },
        { id: "sk_sys", name: "Distributed System Design" },
        { id: "sk_perf", name: "Web & API Latency Profiling" },
        { id: "sk_ab", name: "A/B Testing & PostHog Analytics" },
        { id: "sk_local", name: "Local-First Sync & Offline Engines" },
      ],
      pinned: false,
      updatedAt: now,
    },
  ];
  return trackId ? groups.map((g) => ({ ...g, trackId })) : groups;
}

function buildSeedSkillGroupsFromSpec(
  specs: Array<{ category: string; pinned?: boolean; skills: string[] }>,
  nowIso?: string,
): BioSkillGroup[] {
  const now = nowIso || new Date().toISOString();
  return specs.map((spec) => ({
    id: dossierUid("skg"),
    category: spec.category,
    skills: spec.skills.map((name) => ({ id: dossierUid("sk"), name })),
    pinned: spec.pinned,
    updatedAt: now,
  }));
}

export type BioSkillPresetId =
  | "fullstack-ai"
  | "sales-bizdev"
  | "culinary-cooking"
  | "adaptive-generalist"
  | "customer-support"
  | "retail-logistics";

export interface BioSkillPresetMeta {
  id: BioSkillPresetId;
  label: string;
  subtitle: string;
  buildGroups: (nowIso?: string) => BioSkillGroup[];
}

export const SKILL_PRESET_CATALOG: BioSkillPresetMeta[] = [
  {
    id: "fullstack-ai",
    label: "Full-Stack AI Engineer",
    subtitle: "Languages, Frontend, Backend, LLMs, Databases & DevOps",
    buildGroups: (nowIso) => createFullStackAiSeedSkillGroups(nowIso),
  },
  {
    id: "sales-bizdev",
    label: "Sales & Business Development",
    subtitle: "Prospecting, Consultative Closing, Account Growth & CRM",
    buildGroups: (nowIso) =>
      buildSeedSkillGroupsFromSpec(
        [
          {
            category: "Prospecting & Pipeline Generation",
            pinned: true,
            skills: [
              "Cold Calling & Warm Outreach",
              "Multi-Channel Outbound Sequences",
              "LinkedIn Sales Navigator",
              "Account Research & Lead Mapping",
              "Lead Qualification (MEDDIC / BANT)",
              "Referral & Partner Sourcing",
            ],
          },
          {
            category: "Consultative Selling & Closing",
            pinned: true,
            skills: [
              "Discovery Calls & Needs Analysis",
              "Product Demos & Tailored Pitches",
              "Value-Based Selling & ROI Framing",
              "Objection Handling",
              "Pricing & Contract Negotiation",
              "Executive Stakeholder Alignment",
            ],
          },
          {
            category: "Account Management & Expansion",
            pinned: true,
            skills: [
              "Client Retention & Renewals",
              "Upselling & Cross-Selling",
              "Quarterly Business Reviews (QBRs)",
              "Pipeline & Quota Forecasting",
              "Churn Risk Mitigation",
              "Relationship Building",
            ],
          },
          {
            category: "CRM & Revenue Tools",
            pinned: false,
            skills: [
              "Salesforce",
              "HubSpot CRM",
              "Outreach / Salesloft",
              "Gong / Call Coaching",
              "Apollo.io & ZoomInfo",
              "Google Sheets & Excel Reporting",
            ],
          },
          {
            category: "GTM Strategy & Communication",
            pinned: false,
            skills: [
              "Territory & Account Planning",
              "RFP & Proposal Writing",
              "Competitive Battlecards",
              "Cross-Functional Sales-Marketing Sync",
              "Active Listening & Persuasion",
            ],
          },
        ],
        nowIso,
      ),
  },
  {
    id: "culinary-cooking",
    label: "Culinary & Cooking",
    subtitle: "Line Cooking, Prep, Food Safety, Equipment & Kitchen Ops",
    buildGroups: (nowIso) =>
      buildSeedSkillGroupsFromSpec(
        [
          {
            category: "Line Cooking & Culinary Techniques",
            pinned: true,
            skills: [
              "Sauté, Grill & Broil",
              "Roasting, Braising & Simmering",
              "Precision Knife Skills & Prep Speed",
              "Sauce, Stock & Dressing Preparation",
              "Plating, Garnishing & Consistency",
              "Scratch & Batch Cooking",
            ],
          },
          {
            category: "Kitchen Stations & Service Flow",
            pinned: true,
            skills: [
              "High-Volume Dinner Rush Execution",
              "Prep Cook & Mise en Place",
              "Garde Manger (Cold Station)",
              "Expediting & Ticket Pacing",
              "Allergy & Dietary Modification Handling",
              "Station Breakdown & Reset",
            ],
          },
          {
            category: "Food Safety & Sanitation",
            pinned: true,
            skills: [
              "ServSafe / Food Handler Certified",
              "HACCP Temperature Monitoring",
              "Cross-Contamination Prevention",
              "FIFO Stock Rotation & Labeling",
              "Deep Cleaning & Sanitization Protocols",
            ],
          },
          {
            category: "Commercial Kitchen Equipment",
            pinned: false,
            skills: [
              "Convection & Combi Ovens",
              "Flat-Top Griddle & Charbroiler",
              "Commercial Deep Fryers",
              "Immersion Circulators (Sous Vide)",
              "Industrial Mixers, Slicers & Food Processors",
              "Dish Pit & Commercial Sanitizer Operation",
            ],
          },
          {
            category: "Inventory & Kitchen Operations",
            pinned: false,
            skills: [
              "Daily Prep Lists & Par Levels",
              "Portion Control & Waste Reduction",
              "Vendor Receiving & Quality Checks",
              "Recipe Scaling & Cost Awareness",
              "Calm Team Communication Under Pressure",
            ],
          },
        ],
        nowIso,
      ),
  },
  {
    id: "adaptive-generalist",
    label: "Adaptive Generalist Local Jobs",
    subtitle: "Reliability, Front Desk, Practical Tech & Hands-On Ops",
    buildGroups: (nowIso) =>
      buildSeedSkillGroupsFromSpec(
        [
          {
            category: "Workplace Reliability & Adaptability",
            pinned: true,
            skills: [
              "Fast Onboarding & Cross-Training",
              "Punctuality & Shift Dependability",
              "Multi-Tasking in Busy Environments",
              "Calm On-the-Spot Problem Solving",
              "Following SOPs & Closing Checklists",
              "Flexible Coverage & Team Support",
            ],
          },
          {
            category: "Front Desk & Administrative Support",
            pinned: true,
            skills: [
              "Reception & Friendly Greeting",
              "Multi-Line Phone Etiquette",
              "Appointment & Shift Scheduling",
              "Accurate Data Entry & Filing",
              "Mail, Parcel & Supply Handling",
              "Cash Drawer & Receipt Reconciliation",
            ],
          },
          {
            category: "Client & Community Service",
            pinned: true,
            skills: [
              "Walk-In Guest Assistance",
              "Clear Verbal & Written Communication",
              "Calm Conflict De-Escalation",
              "Local Neighborhood Familiarity",
              "Event Room Setup & Teardown",
            ],
          },
          {
            category: "Everyday Office & POS Tools",
            pinned: false,
            skills: [
              "Google Workspace (Docs, Sheets, Calendar)",
              "Microsoft Word & Excel",
              "Square / Toast / Shopify POS",
              "Slack, Email & Shift Apps",
              "Handheld Barcode & Inventory Scanners",
            ],
          },
          {
            category: "Hands-On & Facility Upkeep",
            pinned: false,
            skills: [
              "Supply Restocking & Organization",
              "Light Maintenance & Troubleshooting",
              "Opening & Lockup Procedures",
              "Workplace Safety & Cleanliness",
              "Safe Lifting & Equipment Handling",
            ],
          },
        ],
        nowIso,
      ),
  },
  {
    id: "customer-support",
    label: "Customer Support & Service",
    subtitle: "Omnichannel Tickets, De-Escalation, Helpdesks & Retention",
    buildGroups: (nowIso) =>
      buildSeedSkillGroupsFromSpec(
        [
          {
            category: "Omnichannel Customer Support",
            pinned: true,
            skills: [
              "Live Chat & Messaging Support",
              "Email Ticket Resolution",
              "Inbound Phone Support",
              "Priority Queue Triage",
              "Warm Handoffs & Escalation",
            ],
          },
          {
            category: "Communication & De-Escalation",
            pinned: true,
            skills: [
              "Empathetic De-Escalation",
              "Active Listening & Clarifying Questions",
              "Clear Step-by-Step Troubleshooting",
              "Difficult Customer Conversations",
              "Tone & Brand Voice Adaptation",
            ],
          },
          {
            category: "Helpdesk & Knowledge Tools",
            pinned: false,
            skills: [
              "Zendesk",
              "Intercom",
              "Freshdesk / Help Scout",
              "Jira Service Management",
              "Notion / Confluence Help Centers",
              "Macro & Canned Response Authoring",
            ],
          },
          {
            category: "Technical Triage & Account Ops",
            pinned: false,
            skills: [
              "Bug Reproduction & Screen Recording",
              "Billing Adjustments, Refunds & Credits",
              "Order Tracking & Carrier Claims",
              "SLA & Response-Time Compliance",
              "CSAT / NPS Feedback Analysis",
            ],
          },
          {
            category: "Customer Success & Retention",
            pinned: false,
            skills: [
              "New User Onboarding Walkthroughs",
              "Proactive Churn Prevention",
              "Voice-of-Customer Product Feedback",
              "Self-Service Documentation",
            ],
          },
        ],
        nowIso,
      ),
  },
  {
    id: "retail-logistics",
    label: "Retail, Logistics & Operations",
    subtitle: "POS Floor Ops, Merchandising, Warehouse Picking & Safety",
    buildGroups: (nowIso) =>
      buildSeedSkillGroupsFromSpec(
        [
          {
            category: "Store Floor & POS Operations",
            pinned: true,
            skills: [
              "Square / Shopify / Clover POS",
              "Cash Register Balancing & Deposits",
              "Returns, Exchanges & Store Credit",
              "Product Recommendations & Upselling",
              "Opening & Closing Store Checklists",
            ],
          },
          {
            category: "Merchandising & Inventory Control",
            pinned: true,
            skills: [
              "Stocking, Zoning & Facing Shelves",
              "Planogram & Display Execution",
              "Cycle Counting & Inventory Audits",
              "Price Tagging & Promo Signage",
              "Shrinkage & Loss Prevention",
            ],
          },
          {
            category: "Warehouse Picking, Packing & Dispatch",
            pinned: true,
            skills: [
              "Pick-List & Batch Order Fulfillment",
              "RF Scanner & WMS Operations",
              "Protective Packing & Box Sizing",
              "Shipping Labels, Manifests & Dispatch",
              "Pallet Building & Stretch Wrapping",
            ],
          },
          {
            category: "Receiving & Supply Chain",
            pinned: false,
            skills: [
              "Dock Unloading & Truck Check-In",
              "Bill of Lading (BOL) Verification",
              "Damage & Shortage Claims",
              "Bin & Backroom Organization",
              "UPS / FedEx / Freight Carrier Handoffs",
            ],
          },
          {
            category: "Safety & Material Handling Equipment",
            pinned: false,
            skills: [
              "Manual & Electric Pallet Jack",
              "Forklift / Reach Truck Awareness",
              "OSHA Warehouse & Ladder Safety",
              "Safe Lifting & Ergonomics",
              "Clean Aisle & Dock Compliance",
            ],
          },
        ],
        nowIso,
      ),
  },
];

export function mergeSkillGroupsIntoBio(
  bio: DossierBio,
  presetGroups: BioSkillGroup[],
  targetTrackId?: string,
): { nextBio: DossierBio; addedGroups: number; addedSkills: number } {
  const now = new Date().toISOString();
  const nextGroups = bio.skillGroups.map((g) => ({
    ...g,
    skills: [...g.skills],
  }));
  let addedGroups = 0;
  let addedSkills = 0;

  for (const preset of presetGroups) {
    const catKey = preset.category.trim().toLowerCase();
    const existing = targetTrackId
      ? nextGroups.find(
          (g) =>
            g.category.trim().toLowerCase() === catKey &&
            g.trackId === targetTrackId,
        )
      : nextGroups.find(
          (g) => g.category.trim().toLowerCase() === catKey && !g.trackId,
        ) ??
        nextGroups.find((g) => g.category.trim().toLowerCase() === catKey);
    if (existing) {
      const existingNames = new Set(
        existing.skills.map((s) => s.name.trim().toLowerCase()),
      );
      for (const sk of preset.skills) {
        const key = sk.name.trim().toLowerCase();
        if (!key || existingNames.has(key)) continue;
        existingNames.add(key);
        existing.skills.push({ id: dossierUid("sk"), name: sk.name });
        existing.updatedAt = now;
        addedSkills += 1;
      }
    } else {
      const clonedSkills = preset.skills.map((sk) => ({
        id: dossierUid("sk"),
        name: sk.name,
      }));
      nextGroups.push({
        id: dossierUid("skg"),
        ...(targetTrackId ? { trackId: targetTrackId } : {}),
        category: preset.category,
        skills: clonedSkills,
        pinned: preset.pinned,
        updatedAt: now,
      });
      addedGroups += 1;
      addedSkills += clonedSkills.length;
    }
  }

  return {
    nextBio: { ...bio, skillGroups: nextGroups },
    addedGroups,
    addedSkills,
  };
}

export function createSeedDossierData(todayIso?: string): {
  dossierBio: DossierBio;
  dossierResumes: DossierResume[];
} {
  const now = todayIso ? `${todayIso}T09:30:00.000Z` : new Date().toISOString();

  const h1: BioHeaderProfile = {
    id: "bio_hdr_primary",
    label: "Engineering Lead",
    fullName: "Jordan Avery",
    headline: "Senior Full-Stack & Design Systems Engineer",
    email: "jordan.avery@example.com",
    phone: "+1 (415) 555-0192",
    location: "San Francisco, CA",
    website: "jordanavery.dev",
    links: [
      { id: "lnk_gh", label: "GitHub", url: "https://github.com/jordanavery" },
      { id: "lnk_li", label: "LinkedIn", url: "https://linkedin.com/in/jordanavery" },
    ],
    pinned: true,
    updatedAt: now,
  };

  const h2: BioHeaderProfile = {
    id: "bio_hdr_product",
    label: "Product / Minimal",
    fullName: "Jordan Avery",
    headline: "Product Engineer · Local-First Interfaces",
    email: "jordan@avery.studio",
    phone: "",
    location: "San Francisco, CA (Remote)",
    website: "avery.studio",
    links: [{ id: "lnk_w", label: "Portfolio", url: "https://avery.studio" }],
    pinned: false,
    updatedAt: now,
  };

  const sum1: BioSummaryItem = {
    id: "bio_sum_1",
    titleTag: "Frontend & Design Systems",
    targetRole: "Staff Frontend Engineer",
    text: "Product-minded engineer with 7+ years architecting offline-first web applications, accessible design systems, and crisp real-time collaborative workspaces.",
    pinned: true,
    updatedAt: now,
  };

  const sum2: BioSummaryItem = {
    id: "bio_sum_2",
    titleTag: "Full-Stack Generalist",
    targetRole: "Senior Product Engineer",
    text: "Full-stack builder focused on high-throughput TypeScript backends, local-first IndexedDB sync engines, and low-latency interfaces used by 120k+ weekly teams.",
    pinned: false,
    updatedAt: now,
  };

  const exp1: BioTimelineEntry = {
    id: "bio_exp_1",
    kind: "experience",
    trackId: "track-tech",
    title: "Senior Frontend Architect",
    organization: "Northstar Workspace",
    location: "San Francisco, CA",
    startDate: "2022-04",
    endDate: "Present",
    current: true,
    summary: "",
    bullets: [
      { id: "b1", text: "Led architecture of a local-first canvas editor cutting initial render latency by 48% across 90k active documents." },
      { id: "b2", text: "Built a 42-component accessible design system in React and TypeScript adopted across 4 product squads." },
      { id: "b3", text: "Designed incremental background sync queues supporting offline edits and conflict-free delta merges." },
    ],
    tags: ["React", "TypeScript", "Design Systems"],
    pinned: true,
    updatedAt: now,
  };

  const exp2: BioTimelineEntry = {
    id: "bio_exp_2",
    kind: "experience",
    trackId: "track-tech",
    title: "Software Engineer II",
    organization: "Veridian Cloud",
    location: "Seattle, WA",
    startDate: "2019-07",
    endDate: "2022-03",
    current: false,
    summary: "",
    bullets: [
      { id: "b4", text: "Engineered telemetry query dashboards rendering 500k+ live metric points at 60fps using virtualized rows." },
      { id: "b5", text: "Reduced CI build times by 35% through workspace package graph caching and parallel Playwright checks." },
    ],
    tags: ["Performance", "Node.js", "Visualization"],
    pinned: true,
    updatedAt: now,
  };

  const edu1: BioTimelineEntry = {
    id: "bio_edu_1",
    kind: "education",
    trackId: "track-education",
    title: "B.S. in Computer Science",
    organization: "University of Washington",
    location: "Seattle, WA",
    startDate: "2015-09",
    endDate: "2019-06",
    current: false,
    summary: "Dean's List · Human-Computer Interaction Concentration",
    bullets: [
      { id: "b6", text: "Undergraduate research assistant on accessible tactile reading interfaces." },
    ],
    tags: ["CS", "HCI"],
    pinned: true,
    updatedAt: now,
  };

  const proj1: BioProjectItem = {
    id: "bio_proj_1",
    name: "Paperline Sync",
    roleOrContext: "Open Source Creator",
    timeframe: "2024",
    summary: "Lightweight IndexedDB-to-object-storage delta replication engine for browser apps.",
    links: [{ id: "pl1", label: "GitHub", url: "https://github.com/jordanavery/paperline" }],
    techStack: ["TypeScript", "IndexedDB", "WebCrypto", "Compression Streams"],
    bullets: [
      { id: "pb1", text: "Reached 1.8k GitHub stars with zero runtime dependencies and sub-4KB gzipped footprint." },
    ],
    pinned: true,
    updatedAt: now,
  };

  const seedSkillGroups = createFullStackAiSeedSkillGroups(now, "sktrk-tech");
  const skLangs = seedSkillGroups[0];
  const skFrameworks = seedSkillGroups[1];

  const customCerts: BioCustomSection = {
    id: "bio_csec_certs",
    title: "Recognition & Languages",
    structure: "kv",
    entries: [],
    tags: [],
    prose: [],
    kv: [
      { id: "ckv_1", label: "Spoken Languages", value: "English (Native), Japanese (JLPT N3)", updatedAt: now },
      { id: "ckv_2", label: "Speaking", value: "React Conf Lightning Talk (2024)", detail: "Offline-First UI Patterns", updatedAt: now },
    ],
    updatedAt: now,
  };

  const bio: DossierBio = {
    headers: [h1, h2],
    summaries: [sum1, sum2],
    timelineTracks: [...DEFAULT_TIMELINE_TRACKS],
    timelineEntries: [exp1, exp2, edu1],
    projects: [proj1],
    skillTracks: [...DEFAULT_SKILL_TRACKS],
    skillGroups: seedSkillGroups,
    customSections: [customCerts],
  };

  const resume1: DossierResume = {
    id: "res_sample_staff",
    title: "Staff Frontend Systems",
    targetRole: "Staff Frontend Engineer",
    tags: ["Frontend", "Design Systems"],
    header: slotHeaderFromBio(h1, true),
    sections: [
      {
        id: "sec_sum",
        kind: "summary",
        title: "Summary",
        column: "main",
        hidden: false,
        items: [slotSummaryFromBio(sum1, true)],
      },
      {
        id: "sec_exp",
        kind: "experience",
        title: "Experience",
        column: "main",
        hidden: false,
        items: [slotTimelineFromBio(exp1, true), slotTimelineFromBio(exp2, false)],
      },
      {
        id: "sec_proj",
        kind: "projects",
        title: "Selected Projects",
        column: "main",
        hidden: false,
        items: [slotProjectFromBio(proj1, false)],
      },
      {
        id: "sec_edu",
        kind: "education",
        title: "Education",
        column: "side",
        hidden: false,
        items: [slotTimelineFromBio(edu1, true)],
      },
      {
        id: "sec_skills",
        kind: "skills",
        title: "Technical Skills",
        column: "side",
        hidden: false,
        items: [
          slotSkillFromBio(skLangs.skills[0], skLangs, true),
          slotSkillFromBio(skLangs.skills[2], skLangs, true),
          slotSkillFromBio(skFrameworks.skills[0], skFrameworks, true),
          slotSkillFromBio(skFrameworks.skills[1], skFrameworks, true),
          slotSkillFromBio(skFrameworks.skills[3], skFrameworks, true),
          slotSkillFromBio(skFrameworks.skills[4], skFrameworks, true),
        ],
      },
    ],
    display: { ...DEFAULT_RESUME_DISPLAY },
    format: { ...DEFAULT_RESUME_FORMAT },
    jobs: [
      {
        id: "job_1",
        title: "Staff Frontend Engineer, Editor Platform",
        company: "Linear",
        createdAt: now,
        url: "https://linear.app/careers",
        status: "Applied",
      },
      {
        id: "job_2",
        title: "Senior Design Systems Engineer",
        company: "Figma",
        createdAt: now,
        url: "https://figma.com/careers",
        status: "Pending",
      },
    ],
    createdAt: now,
    updatedAt: now,
  };

  return {
    dossierBio: bio,
    dossierResumes: [resume1],
  };
}

/**
 * Groups visible ResumeSkillItem[] by category using skillsConfig.categoryOrder
 * and excludes any categories in skillsConfig.hiddenCategories.
 */
export function getOrderedVisibleSkillGroups(
  sec: ResumeSection,
): Array<[string, ResumeSkillItem[]]> {
  const cfg = sec.skillsConfig;
  const hiddenSet = new Set(
    (cfg?.hiddenCategories ?? []).map((c) => c.trim().toLowerCase()),
  );
  const grouped = new Map<string, ResumeSkillItem[]>();
  for (const raw of sec.items) {
    const sk = raw as ResumeSkillItem;
    if (sk.hidden) continue;
    const cat = (sk.category || "General").trim() || "General";
    if (hiddenSet.has(cat.toLowerCase())) continue;
    const list = grouped.get(cat) ?? [];
    list.push(sk);
    grouped.set(cat, list);
  }

  const order = cfg?.categoryOrder ?? [];
  if (order.length === 0) {
    return Array.from(grouped.entries());
  }

  const ordered: Array<[string, ResumeSkillItem[]]> = [];
  const used = new Set<string>();
  for (const name of order) {
    const key = Array.from(grouped.keys()).find(
      (k) => k.toLowerCase() === name.trim().toLowerCase(),
    );
    if (key && !used.has(key)) {
      used.add(key);
      ordered.push([key, grouped.get(key)!]);
    }
  }
  for (const [k, list] of grouped.entries()) {
    if (!used.has(k)) {
      ordered.push([k, list]);
    }
  }
  return ordered;
}

/**
 * Saves or syncs an entire resume skill category back into Bio skillGroups,
 * creating the Bio group if missing, adding any unlinked skills, and linking them.
 */
export function syncSkillCategoryToBio(
  bio: DossierBio,
  resumes: DossierResume[],
  resumeId: string,
  sectionId: string,
  categoryName: string,
): { nextBio: DossierBio; nextResumes: DossierResume[]; createdGroup: boolean; addedCount: number } {
  const now = new Date().toISOString();
  const cleanCat = categoryName.trim() || "General";
  const targetResume = resumes.find((r) => r.id === resumeId);
  const targetSec = targetResume?.sections.find((s) => s.id === sectionId);
  if (!targetSec) {
    return { nextBio: bio, nextResumes: resumes, createdGroup: false, addedCount: 0 };
  }

  const catSkills = (targetSec.items as ResumeSkillItem[]).filter(
    (sk) => ((sk.category || "General").trim() || "General").toLowerCase() === cleanCat.toLowerCase(),
  );

  // Match BioSkillGroup by bioGroupId first, then by category name
  const linkedGroupId = catSkills.find((s) => s.bioGroupId)?.bioGroupId;
  let bioGroup =
    (linkedGroupId && bio.skillGroups.find((g) => g.id === linkedGroupId)) ||
    bio.skillGroups.find(
      (g) => g.category.trim().toLowerCase() === cleanCat.toLowerCase(),
    );

  const createdGroup = !bioGroup;
  if (!bioGroup) {
    bioGroup = {
      id: dossierUid("skg"),
      category: cleanCat,
      skills: [],
      updatedAt: now,
    };
  } else {
    bioGroup = {
      ...bioGroup,
      category: cleanCat,
      skills: [...bioGroup.skills],
      updatedAt: now,
    };
  }

  let addedCount = 0;
  const itemLinkMap = new Map<string, { bioSourceId: string; bioGroupId: string }>();

  for (const sk of catSkills) {
    const existingById = sk.bioSourceId
      ? bioGroup.skills.find((t) => t.id === sk.bioSourceId)
      : undefined;
    const existingByName = bioGroup.skills.find(
      (t) => t.name.trim().toLowerCase() === sk.name.trim().toLowerCase(),
    );

    if (existingById) {
      bioGroup.skills = bioGroup.skills.map((t) =>
        t.id === existingById.id ? { ...t, name: sk.name } : t,
      );
      itemLinkMap.set(sk.id, { bioSourceId: existingById.id, bioGroupId: bioGroup.id });
    } else if (existingByName) {
      itemLinkMap.set(sk.id, { bioSourceId: existingByName.id, bioGroupId: bioGroup.id });
    } else {
      const tokId = dossierUid("sk");
      bioGroup.skills.push({ id: tokId, name: sk.name });
      addedCount += 1;
      itemLinkMap.set(sk.id, { bioSourceId: tokId, bioGroupId: bioGroup.id });
    }
  }

  const nextBio: DossierBio = {
    ...bio,
    skillGroups: createdGroup
      ? [...bio.skillGroups, bioGroup]
      : bio.skillGroups.map((g) => (g.id === bioGroup!.id ? bioGroup! : g)),
  };

  const nextResumes = resumes.map((r) => {
    if (r.id !== resumeId) return r;
    return {
      ...r,
      sections: r.sections.map((s) => {
        if (s.id !== sectionId) return s;
        return {
          ...s,
          items: s.items.map((raw) => {
            const mapped = itemLinkMap.get(raw.id);
            if (!mapped) return raw;
            return {
              ...raw,
              bioSourceId: mapped.bioSourceId,
              bioGroupId: mapped.bioGroupId,
              linkWithBio: true,
            } as ResumeSkillItem;
          }),
        };
      }),
      updatedAt: now,
    };
  });

  return { nextBio, nextResumes, createdGroup, addedCount };
}

/**
 * Saves or syncs an entire custom resume section into Bio View customSections,
 * creating the Bio custom section if missing and linking all items.
 */
export function saveCustomSectionToBio(
  bio: DossierBio,
  resumes: DossierResume[],
  resumeId: string,
  sectionId: string,
): { nextBio: DossierBio; nextResumes: DossierResume[]; createdSection: boolean; syncedCount: number } {
  const now = new Date().toISOString();
  const targetResume = resumes.find((r) => r.id === resumeId);
  const sec = targetResume?.sections.find((s) => s.id === sectionId);
  if (!sec || sec.kind !== "custom") {
    return { nextBio: bio, nextResumes: resumes, createdSection: false, syncedCount: 0 };
  }

  const structure = sec.customStructure ?? "entries";
  const existingBioSec =
    bio.customSections.find((cs) => cs.id === sec.bioCustomSectionId) ||
    bio.customSections.find(
      (cs) =>
        cs.title.trim().toLowerCase() === sec.title.trim().toLowerCase() &&
        cs.structure === structure,
    );

  const createdSection = !existingBioSec;
  const bioSec: BioCustomSection = existingBioSec
    ? cloneDossierSafe(existingBioSec)
    : {
        id: dossierUid("csec"),
        title: sec.title || "Custom Section",
        structure,
        entries: [],
        tags: [],
        prose: [],
        kv: [],
        updatedAt: now,
      };

  bioSec.title = sec.title || bioSec.title;
  bioSec.updatedAt = now;

  let syncedCount = 0;
  const linkMap = new Map<string, string>();

  for (const raw of sec.items) {
    const c = raw as ResumeCustomItem;
    const itemStructure = c.structure ?? structure;
    const targetBioId = c.bioSourceId || dossierUid("bio");
    linkMap.set(c.id, targetBioId);

    if (itemStructure === "entries") {
      const idx = bioSec.entries.findIndex((e) => e.id === c.bioSourceId);
      const nextEntry: BioCustomEntryItem = {
        id: targetBioId,
        title: c.title || "",
        subtitle: c.subtitle || "",
        dates: c.dates || "",
        bullets: (c.bullets ?? []).map((b) => ({ id: dossierUid("bb"), text: b.text })),
        updatedAt: now,
      };
      if (idx >= 0) bioSec.entries[idx] = { ...bioSec.entries[idx], ...nextEntry };
      else {
        bioSec.entries.push(nextEntry);
        syncedCount += 1;
      }
    } else if (itemStructure === "tags") {
      const idx = bioSec.tags.findIndex((t) => t.id === c.bioSourceId);
      const nextTag: BioCustomTagItem = {
        id: targetBioId,
        groupName: c.groupName || "",
        items: (c.tagNames ?? []).map((n) => ({ id: dossierUid("tag"), name: n })),
        updatedAt: now,
      };
      if (idx >= 0) bioSec.tags[idx] = { ...bioSec.tags[idx], ...nextTag };
      else {
        bioSec.tags.push(nextTag);
        syncedCount += 1;
      }
    } else if (itemStructure === "prose") {
      const idx = bioSec.prose.findIndex((p) => p.id === c.bioSourceId);
      const nextProse: BioCustomProseItem = {
        id: targetBioId,
        heading: c.heading || "",
        body: c.body || "",
        updatedAt: now,
      };
      if (idx >= 0) bioSec.prose[idx] = { ...bioSec.prose[idx], ...nextProse };
      else {
        bioSec.prose.push(nextProse);
        syncedCount += 1;
      }
    } else {
      const idx = bioSec.kv.findIndex((k) => k.id === c.bioSourceId);
      const nextKv: BioCustomKvItem = {
        id: targetBioId,
        label: c.label || "",
        value: c.value || "",
        detail: c.detail || "",
        updatedAt: now,
      };
      if (idx >= 0) bioSec.kv[idx] = { ...bioSec.kv[idx], ...nextKv };
      else {
        bioSec.kv.push(nextKv);
        syncedCount += 1;
      }
    }
  }

  const nextBio: DossierBio = {
    ...bio,
    customSections: createdSection
      ? [...bio.customSections, bioSec]
      : bio.customSections.map((cs) => (cs.id === bioSec.id ? bioSec : cs)),
  };

  const nextResumes = resumes.map((r) => {
    if (r.id !== resumeId) return r;
    return {
      ...r,
      sections: r.sections.map((s) => {
        if (s.id !== sectionId) return s;
        return {
          ...s,
          bioCustomSectionId: bioSec.id,
          items: s.items.map((raw) => {
            const bioSourceId = linkMap.get(raw.id);
            if (!bioSourceId) return raw;
            return {
              ...raw,
              bioSourceId,
              bioCustomSectionId: bioSec.id,
              linkWithBio: true,
            } as ResumeCustomItem;
          }),
        };
      }),
      updatedAt: now,
    };
  });

  return { nextBio, nextResumes, createdSection, syncedCount };
}
