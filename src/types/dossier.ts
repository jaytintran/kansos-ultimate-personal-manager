export type DossierSubView = "bio" | "resume" | "resume-v2";

export type BioCustomStructure = "entries" | "tags" | "prose" | "kv";

export interface BioLink {
  id: string;
  label: string;
  url: string;
}

export interface BioBullet {
  id: string;
  text: string;
}

export type ResumePhotoShape = "circle" | "rounded" | "square";
export type ResumePhotoSize = "sm" | "md" | "lg";
export type ResumePhotoPosition = "auto" | "left" | "right";

export interface BioHeaderProfile {
  id: string;
  label: string;
  fullName: string;
  headline: string;
  email: string;
  phone: string;
  location: string;
  website: string;
  photoUrl?: string;
  links: BioLink[];
  pinned?: boolean;
  updatedAt: string;
}

export interface BioSummaryItem {
  id: string;
  titleTag: string;
  targetRole: string;
  text: string;
  pinned?: boolean;
  updatedAt: string;
}

export type BioTimelineEntryKind = "experience" | "education";

export interface BioTimelineTrack {
  id: string;
  label: string;
  kind?: BioTimelineEntryKind;
}

export interface BioTimelineEntry {
  id: string;
  kind: BioTimelineEntryKind;
  trackId: string;
  title: string; // Role title or Degree
  organization: string; // Company or Institution
  location: string;
  startDate: string; // YYYY-MM or YYYY or free text
  endDate: string; // YYYY-MM or "Present"
  current?: boolean;
  summary?: string;
  bullets: BioBullet[];
  tags: string[];
  pinned?: boolean;
  updatedAt: string;
}

export interface BioProjectItem {
  id: string;
  name: string;
  roleOrContext: string;
  timeframe: string;
  summary: string;
  links: BioLink[];
  techStack: string[];
  bullets: BioBullet[];
  pinned?: boolean;
  updatedAt: string;
}

export interface BioSkillTrack {
  id: string;
  label: string;
}

export interface BioSkillToken {
  id: string;
  name: string;
}

export interface BioSkillGroup {
  id: string;
  trackId?: string;
  category: string;
  skills: BioSkillToken[];
  pinned?: boolean;
  updatedAt: string;
}

export interface BioCustomEntryItem {
  id: string;
  title: string;
  subtitle: string;
  dates: string;
  bullets: BioBullet[];
  pinned?: boolean;
  updatedAt: string;
}

export interface BioCustomTagItem {
  id: string;
  groupName: string;
  items: { id: string; name: string }[];
  pinned?: boolean;
  updatedAt: string;
}

export interface BioCustomProseItem {
  id: string;
  heading: string;
  body: string;
  pinned?: boolean;
  updatedAt: string;
}

export interface BioCustomKvItem {
  id: string;
  label: string;
  value: string;
  detail?: string;
  pinned?: boolean;
  updatedAt: string;
}

export interface BioCustomSection {
  id: string;
  title: string;
  structure: BioCustomStructure;
  entries: BioCustomEntryItem[];
  tags: BioCustomTagItem[];
  prose: BioCustomProseItem[];
  kv: BioCustomKvItem[];
  updatedAt: string;
}

export interface DossierBio {
  headers: BioHeaderProfile[];
  summaries: BioSummaryItem[];
  timelineTracks: BioTimelineTrack[];
  timelineEntries: BioTimelineEntry[];
  projects: BioProjectItem[];
  skillTracks?: BioSkillTrack[];
  skillGroups: BioSkillGroup[];
  customSections: BioCustomSection[];
}

export type ResumeSectionKind =
  | "summary"
  | "experience"
  | "education"
  | "projects"
  | "skills"
  | "custom";

export interface ResumeBulletItem {
  id: string;
  text: string;
  hidden?: boolean;
}

export interface ResumeSummaryItem {
  id: string;
  bioSourceId?: string;
  linkWithBio: boolean;
  titleTag: string;
  targetRole: string;
  text: string;
  richHtml?: string;
  hidden?: boolean;
  pageBreakBefore?: boolean;
}

export interface ResumeExperienceItem {
  id: string;
  bioSourceId?: string;
  linkWithBio: boolean;
  title: string;
  organization: string;
  location: string;
  startDate: string;
  endDate: string;
  current?: boolean;
  summary?: string;
  richHtml?: string;
  bullets: ResumeBulletItem[];
  hidden?: boolean;
  pageBreakBefore?: boolean;
}

export interface ResumeProjectItem {
  id: string;
  bioSourceId?: string;
  linkWithBio: boolean;
  name: string;
  roleOrContext: string;
  timeframe: string;
  summary: string;
  richHtml?: string;
  links: BioLink[];
  techStack: string[];
  bullets: ResumeBulletItem[];
  hidden?: boolean;
  pageBreakBefore?: boolean;
}

export interface ResumeSkillItem {
  id: string;
  bioSourceId?: string; // BioSkillToken.id
  bioGroupId?: string;
  linkWithBio: boolean;
  name: string;
  category?: string;
  level?: 1 | 2 | 3 | 4 | 5;
  hidden?: boolean;
}

export interface ResumeCustomItem {
  id: string;
  bioSourceId?: string;
  bioCustomSectionId?: string;
  linkWithBio: boolean;
  structure: BioCustomStructure;
  // entries
  title?: string;
  subtitle?: string;
  dates?: string;
  bullets?: ResumeBulletItem[];
  // tags
  groupName?: string;
  tagNames?: string[];
  // prose
  heading?: string;
  body?: string;
  richHtml?: string;
  // kv
  label?: string;
  value?: string;
  detail?: string;
  starred?: boolean;
  hidden?: boolean;
  pageBreakBefore?: boolean;
}

export type ResumeSectionItem =
  | ResumeSummaryItem
  | ResumeExperienceItem
  | ResumeProjectItem
  | ResumeSkillItem
  | ResumeCustomItem;

export interface ResumeSection {
  id: string;
  kind: ResumeSectionKind;
  title: string;
  icon?: string;
  column: "main" | "side";
  columns?: 1 | 2 | 3 | 4;
  hidden: boolean;
  pageBreakBefore?: boolean;
  bioCustomSectionId?: string;
  customStructure?: BioCustomStructure;
  customPresetId?: ResumeCustomPresetId;
  customConfig?: ResumeCustomSectionConfig;
  skillsConfig?: ResumeSkillsSectionConfig;
  items: ResumeSectionItem[];
}

export interface ResumeHeaderData {
  bioHeaderId?: string;
  linkWithBio: boolean;
  fullName: string;
  headline: string;
  email: string;
  phone: string;
  location: string;
  website: string;
  photoUrl?: string;
  showPhoto?: boolean;
  photoShape?: ResumePhotoShape;
  photoSize?: ResumePhotoSize;
  photoPosition?: ResumePhotoPosition;
  links: BioLink[];
}

export type ResumeTemplateId =
  | "classic-serif"
  | "modern-sans"
  | "minimalist"
  | "executive"
  | "jakes-tech"
  | "harvard-academic"
  | "deedy-two-col"
  | "swiss-grid"
  | "canva-executive-banner"
  | "canva-editorial"
  | "canva-monogram-split"
  | "canva-tech-ats"
  | "canva-timeline-rail";

export type ResumeFontPairingId =
  | "source-serif-dm"
  | "jakarta-dm"
  | "plex-sans-mono"
  | "lora-public"
  | "newsreader-manrope"
  | "literata-nunito"
  | "be-vietnam-pro"
  | "noto-serif-sans"
  | "classic-times"
  | "latex-serif";

export type ResumeInkTone = "pure-black" | "charcoal" | "slate";
export type ResumeHeaderAlign = "left" | "center" | "split";
export type ResumeHeaderStyle = "classic" | "banner" | "ruled" | "compact";
export type ResumeSectionHeadingStyle =
  | "underline"
  | "left-bar"
  | "pill"
  | "minimal"
  | "none";
export type ResumeSectionRuleStyle =
  | "solid"
  | "thin"
  | "double"
  | "dashed"
  | "none";
export type ResumeSkillsLayout = "comma" | "chips" | "table" | "bars" | "grid";
export type ResumeSkillSeparator = "comma" | "dot" | "pipe" | "slash";
export type ResumeSkillCategoryStyle = "bold" | "uppercase" | "accent";
export type ResumeSkillChipStyle = "subtle" | "outline" | "solid";

export interface ResumeSkillsSectionConfig {
  layout?: ResumeSkillsLayout;
  separator?: ResumeSkillSeparator;
  showCategoryHeadings?: boolean;
  showProficiency?: boolean;
  columns?: 1 | 2 | 3 | 4;
  categoryStyle?: ResumeSkillCategoryStyle;
  chipStyle?: ResumeSkillChipStyle;
  categoryOrder?: string[];
  hiddenCategories?: string[];
}

export type ResumeCustomPresetId =
  | "awards"
  | "certifications"
  | "languages"
  | "volunteer"
  | "publications"
  | "patents"
  | "speaking"
  | "hobbies"
  | "references"
  | "custom";

export type ResumeCustomDisplayLayout =
  | "list"
  | "grid"
  | "chips"
  | "table"
  | "prose";

export interface ResumeCustomSectionConfig {
  layout?: ResumeCustomDisplayLayout;
  columns?: 1 | 2 | 3 | 4;
  separator?: ResumeSkillSeparator;
  showDates?: boolean;
  showSubtitles?: boolean;
  showBullets?: boolean;
}
export type ResumeBulletStyle = "disc" | "square" | "dash" | "chevron" | "none";
export type ResumeDateAlignment = "right" | "stacked";
export type ResumeHeaderContactLayout =
  | "separator-dots"
  | "inline-icons"
  | "stacked-grid";
export type ResumeSidebarTint = "none" | "subtle" | "accent";

export interface ResumeDisplayConfig {
  templateId: ResumeTemplateId;
  fontPairing: ResumeFontPairingId;
  baseFontSizePt: number;
  accentColor: string;
  inkTone: ResumeInkTone;
  headerAlign: ResumeHeaderAlign;
  headerStyle: ResumeHeaderStyle;
  sectionSpacingPx: number;
  itemSpacingPx: number;
  lineHeight: number;
  sectionHeadingStyle?: ResumeSectionHeadingStyle;
  sectionRuleStyle?: ResumeSectionRuleStyle;
  sectionHeadingCaps?: "uppercase" | "titlecase";
  skillsLayout?: ResumeSkillsLayout;
  bulletStyle?: ResumeBulletStyle;
  dateAlignment?: ResumeDateAlignment;
  headerContactLayout?: ResumeHeaderContactLayout;
  sidebarWidthPct?: number;
  sidebarTint?: ResumeSidebarTint;
}

export type ResumePaperSize = "letter" | "a4";
export type ResumeMarginPreset = "narrow" | "standard" | "spacious" | "custom";

export interface ResumeFormatConfig {
  paperSize: ResumePaperSize;
  marginPreset: ResumeMarginPreset;
  marginTopMm: number;
  marginRightMm: number;
  marginBottomMm: number;
  marginLeftMm: number;
}

export type ResumeJobStatus = "Pending" | "Applied" | "Accepted";

export interface ResumeJobApplication {
  id: string;
  title: string;
  company: string;
  createdAt: string;
  url: string;
  status: ResumeJobStatus;
}

export type ResumeV2TemplateId = "onyx" | "azurill" | "bronzor" | "glalie";

export interface ResumeV2ThemeConfig {
  primary: string;
  text: string;
  background: string;
}

export interface ResumeV2TypographyConfig {
  fontFamily: string;
  fontSizePt: number;
  lineHeight: number;
  hideIcons: boolean;
  underlineLinks: boolean;
}

export interface ResumeV2Metadata {
  template: ResumeV2TemplateId;
  /** layout[pageIndex][colIndex] => ordered section IDs (col 0 = main, col 1 = side) */
  layout: string[][][];
  pageFormat: ResumePaperSize;
  theme: ResumeV2ThemeConfig;
  typography: ResumeV2TypographyConfig;
  marginMm: number;
  customCss: string;
}

export interface DossierFolder {
  id: string;
  name: string;
  icon: string;
  createdAt: string;
  updatedAt?: string;
}

export interface DossierResume {
  id: string;
  folderId?: string | null;
  title: string;
  targetRole: string;
  tags: string[];
  header: ResumeHeaderData;
  sections: ResumeSection[];
  display: ResumeDisplayConfig;
  format: ResumeFormatConfig;
  jobs: ResumeJobApplication[];
  v2?: ResumeV2Metadata;
  createdAt: string;
  updatedAt: string;
  lastExportedAt?: string;
}

export type DossierOverviewMode = "rows" | "grid";
export type DossierOverviewGroupBy = "none" | "role" | "tag";
export type DossierOverviewSortBy = "updated-desc" | "updated-asc" | "title";
