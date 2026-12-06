export type ResumeSectionKind =
  | "header"
  | "summary"
  | "experience"
  | "projects"
  | "education"
  | "skills"
  | "certifications"
  | "awards"
  | "links"
  | "custom";

export type ResumeBankItemKind = Exclude<ResumeSectionKind, "header">;

export type ResumeTemplateId =
  | "classic-ats"
  | "modern-executive"
  | "minimal-editorial"
  | "compact-two-col"
  | "harvard-academic"
  | "jake-tech"
  | "swiss-grid"
  | "timeline-accent";

export type ResumeStatus =
  | "drafting"
  | "ready"
  | "applied"
  | "interviewing"
  | "offer";

export type ResumePaperSize = "a4" | "letter";

export type ResumeFontId =
  | "dm-sans"
  | "plus-jakarta-sans"
  | "source-serif-4"
  | "ibm-plex-sans"
  | "georgia"
  | "system";

export interface ResumeHeaderLink {
  id: string;
  label: string;
  url: string;
}

export interface ResumeHeaderVariant {
  id: string;
  name: string;
  fullName: string;
  headline: string;
  email: string;
  phone: string;
  location: string;
  website?: string;
  links: ResumeHeaderLink[];
  updatedAt: string;
}

export interface ResumeBulletItem {
  id: string;
  text: string;
}

export interface ResumeBankItemVariant {
  id: string;
  name: string;
  titleOverride?: string;
  subtitleOverride?: string;
  dateTextOverride?: string;
  summary: string;
  bullets: ResumeBulletItem[];
  tags: string[];
  updatedAt: string;
}

export interface ResumeBankFolder {
  id: string;
  kind: ResumeBankItemKind;
  customSectionId?: string;
  parentId: string | null;
  name: string;
  sortOrder?: number;
  createdAt: string;
}

export interface ResumeBankItem {
  id: string;
  kind: ResumeBankItemKind;
  customSectionId?: string;
  folderId?: string | null;
  title: string;
  subtitle: string;
  location: string;
  dateText: string;
  url?: string;
  variants: ResumeBankItemVariant[];
  defaultVariantId: string;
  createdAt: string;
  updatedAt: string;
}

export interface ResumeCustomSectionDef {
  id: string;
  label: string;
  layoutHint?: "list" | "compact" | "tags";
  createdAt: string;
}

export interface ResumeCareerBank {
  headers: ResumeHeaderVariant[];
  defaultHeaderId: string;
  customSections: ResumeCustomSectionDef[];
  folders?: ResumeBankFolder[];
  items: ResumeBankItem[];
}

export interface ResumeStyleConfig {
  templateId: ResumeTemplateId;
  paperSize: ResumePaperSize;
  accentColor: string;
  fontFamily: ResumeFontId;
  fontSizePt: number;
  lineHeight: number;
  marginMm: number;
  sectionGapPx: number;
  headerAlign?: "left" | "center";
}

export interface ResumeEntryOverride {
  title?: string;
  subtitle?: string;
  location?: string;
  dateText?: string;
  url?: string;
  summary?: string;
  bullets?: ResumeBulletItem[];
  tags?: string[];
  hiddenBulletIds?: string[];
}

export interface ResumeSectionEntry {
  id: string;
  bankItemId: string;
  variantId: string;
  visible: boolean;
  override?: ResumeEntryOverride;
}

export type ResumeHeaderOverride = Partial<
  Omit<ResumeHeaderVariant, "id" | "name" | "updatedAt">
>;

export interface ResumeSectionInstance {
  id: string;
  kind: ResumeSectionKind;
  customSectionId?: string;
  heading: string;
  visible: boolean;
  columnPlacement?: "main" | "side";
  entries: ResumeSectionEntry[];
  headerVariantId?: string;
  headerOverride?: ResumeHeaderOverride;
}

export interface ResumeSnapshot {
  id: string;
  name: string;
  createdAt: string;
  note?: string;
  style: ResumeStyleConfig;
  sections: ResumeSectionInstance[];
  targetRole: string;
  companyName: string;
  coverNote?: string;
}

export interface ResumeRecord {
  id: string;
  title: string;
  targetRole: string;
  companyName: string;
  jobUrl?: string;
  coverNote?: string;
  tags?: string[];
  status: ResumeStatus;
  archived?: boolean;
  paletteIndex?: number;
  style: ResumeStyleConfig;
  sections: ResumeSectionInstance[];
  snapshots: ResumeSnapshot[];
  createdAt: string;
  updatedAt: string;
}

export type ResumeShelfViewMode = "grid" | "list" | "shelf";
export type ResumeShelfGroupBy = "status" | "role";

export interface ResumePortableBundle {
  kansoResumeBundle: 1;
  exportedAt: string;
  mode: "single" | "full";
  bank: ResumeCareerBank;
  resumes: ResumeRecord[];
}
