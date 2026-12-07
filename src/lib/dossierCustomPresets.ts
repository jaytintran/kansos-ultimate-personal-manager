import type {
  BioCustomStructure,
  ResumeCustomDisplayLayout,
  ResumeCustomItem,
  ResumeCustomPresetId,
  ResumeCustomSectionConfig,
  ResumeSectionKind,
} from "../types/dossier";
import { dossierUid } from "./dossierUtils";

export interface CustomPresetFieldLabels {
  primaryLabel: string;
  primaryPlaceholder: string;
  secondaryLabel: string;
  secondaryPlaceholder: string;
  tertiaryLabel: string;
  tertiaryPlaceholder: string;
  bulletPlaceholder: string;
  quickAddPrimaryPlaceholder: string;
  quickAddSecondaryPlaceholder: string;
}

export interface CustomSectionPresetMeta {
  id: ResumeCustomPresetId;
  title: string;
  description: string;
  structure: BioCustomStructure;
  defaultColumn: "main" | "side";
  defaultConfig: ResumeCustomSectionConfig;
  fields: CustomPresetFieldLabels;
}

export interface BlankStructureMeta {
  structure: BioCustomStructure;
  label: string;
  hint: string;
  example: string;
  defaultLayout: ResumeCustomDisplayLayout;
}

export interface CoreSectionCatalogItem {
  kind: Exclude<ResumeSectionKind, "custom">;
  title: string;
  description: string;
  defaultColumn: "main" | "side";
}

export const BLANK_CUSTOM_STRUCTURES: BlankStructureMeta[] = [
  {
    structure: "entries",
    label: "Timeline Entries",
    hint: "Title, subtitle, date & optional bullets",
    example: "Awards, Volunteering, Talks",
    defaultLayout: "list",
  },
  {
    structure: "tags",
    label: "Tag Chips",
    hint: "Grouped labels & comma-separated chips",
    example: "Hobbies, Interests, Tools",
    defaultLayout: "chips",
  },
  {
    structure: "kv",
    label: "Key-Value Pairs",
    hint: "Label, value & short detail note",
    example: "Languages, References, Links",
    defaultLayout: "grid",
  },
  {
    structure: "prose",
    label: "Freeform Note",
    hint: "Heading & open paragraph copy",
    example: "Philosophy, Bio Note, Clearance",
    defaultLayout: "prose",
  },
];

export const CORE_SECTION_CATALOG: CoreSectionCatalogItem[] = [
  {
    kind: "summary",
    title: "Summary",
    description: "Tailored career pitch or executive bio",
    defaultColumn: "main",
  },
  {
    kind: "experience",
    title: "Experience",
    description: "Additional work, consulting, or internships",
    defaultColumn: "main",
  },
  {
    kind: "projects",
    title: "Projects",
    description: "Extra technical, research, or creative builds",
    defaultColumn: "main",
  },
  {
    kind: "education",
    title: "Education",
    description: "Degrees, bootcamps, or coursework",
    defaultColumn: "main",
  },
  {
    kind: "skills",
    title: "Skills",
    description: "Categorized competencies & proficiency",
    defaultColumn: "side",
  },
];

export const CUSTOM_SECTION_PRESETS: CustomSectionPresetMeta[] = [
  {
    id: "certifications",
    title: "Certifications & Licenses",
    description: "Verified credentials, licenses & issuing bodies",
    structure: "entries",
    defaultColumn: "main",
    defaultConfig: {
      layout: "list",
      columns: 1,
      separator: "dot",
      showDates: true,
      showSubtitles: true,
      showBullets: true,
    },
    fields: {
      primaryLabel: "Certification Name",
      primaryPlaceholder: "e.g. AWS Solutions Architect – Professional",
      secondaryLabel: "Issuing Organization",
      secondaryPlaceholder: "e.g. Amazon Web Services",
      tertiaryLabel: "Issued / Expiry",
      tertiaryPlaceholder: "e.g. 2025 · Valid thru 2028",
      bulletPlaceholder: "Credential ID or scope",
      quickAddPrimaryPlaceholder: "Certification name...",
      quickAddSecondaryPlaceholder: "Issuer",
    },
  },
  {
    id: "awards",
    title: "Awards & Honors",
    description: "Prizes, scholarships, honors & recognitions",
    structure: "entries",
    defaultColumn: "main",
    defaultConfig: {
      layout: "list",
      columns: 1,
      separator: "dot",
      showDates: true,
      showSubtitles: true,
      showBullets: true,
    },
    fields: {
      primaryLabel: "Award or Honor",
      primaryPlaceholder: "e.g. Dean's Excellence Scholarship",
      secondaryLabel: "Issuer or Event",
      secondaryPlaceholder: "e.g. Stanford Engineering",
      tertiaryLabel: "Year",
      tertiaryPlaceholder: "e.g. 2024",
      bulletPlaceholder: "Selection criteria or achievement",
      quickAddPrimaryPlaceholder: "Award or honor title...",
      quickAddSecondaryPlaceholder: "Issuer",
    },
  },
  {
    id: "languages",
    title: "Languages",
    description: "Spoken & written languages with fluency",
    structure: "kv",
    defaultColumn: "side",
    defaultConfig: {
      layout: "grid",
      columns: 2,
      separator: "dot",
      showDates: true,
      showSubtitles: true,
      showBullets: true,
    },
    fields: {
      primaryLabel: "Language",
      primaryPlaceholder: "e.g. Spanish",
      secondaryLabel: "Proficiency",
      secondaryPlaceholder: "e.g. Native / Fluent (C1)",
      tertiaryLabel: "Notes / Exam",
      tertiaryPlaceholder: "e.g. DELE C1 or business fluent",
      bulletPlaceholder: "Language detail",
      quickAddPrimaryPlaceholder: "Language (e.g. Japanese)...",
      quickAddSecondaryPlaceholder: "Level (e.g. Fluent)",
    },
  },
  {
    id: "volunteer",
    title: "Volunteer & Leadership",
    description: "Community service, boards & mentorship roles",
    structure: "entries",
    defaultColumn: "main",
    defaultConfig: {
      layout: "list",
      columns: 1,
      separator: "dot",
      showDates: true,
      showSubtitles: true,
      showBullets: true,
    },
    fields: {
      primaryLabel: "Role or Position",
      primaryPlaceholder: "e.g. Lead Technical Mentor",
      secondaryLabel: "Organization",
      secondaryPlaceholder: "e.g. Code for America",
      tertiaryLabel: "Dates",
      tertiaryPlaceholder: "e.g. 2022 – Present",
      bulletPlaceholder: "Impact or contribution",
      quickAddPrimaryPlaceholder: "Volunteer role...",
      quickAddSecondaryPlaceholder: "Organization",
    },
  },
  {
    id: "publications",
    title: "Publications",
    description: "Papers, journals, articles & technical writing",
    structure: "entries",
    defaultColumn: "main",
    defaultConfig: {
      layout: "list",
      columns: 1,
      separator: "dot",
      showDates: true,
      showSubtitles: true,
      showBullets: true,
    },
    fields: {
      primaryLabel: "Paper or Article Title",
      primaryPlaceholder: "e.g. Sub-millisecond Sync in Local-First Apps",
      secondaryLabel: "Journal / Venue",
      secondaryPlaceholder: "e.g. ACM Queue",
      tertiaryLabel: "Published Date",
      tertiaryPlaceholder: "e.g. Oct 2024",
      bulletPlaceholder: "Co-authors, DOI, or key takeaway",
      quickAddPrimaryPlaceholder: "Publication title...",
      quickAddSecondaryPlaceholder: "Venue",
    },
  },
  {
    id: "patents",
    title: "Patents",
    description: "Granted patents, filings & inventions",
    structure: "entries",
    defaultColumn: "main",
    defaultConfig: {
      layout: "list",
      columns: 1,
      separator: "dot",
      showDates: true,
      showSubtitles: true,
      showBullets: true,
    },
    fields: {
      primaryLabel: "Patent Title",
      primaryPlaceholder: "e.g. Distributed Conflict-Free Delta Index",
      secondaryLabel: "Patent # / Office",
      secondaryPlaceholder: "e.g. US 11,482,910 B2",
      tertiaryLabel: "Filed / Granted",
      tertiaryPlaceholder: "e.g. 2023",
      bulletPlaceholder: "Core claim or application",
      quickAddPrimaryPlaceholder: "Patent title...",
      quickAddSecondaryPlaceholder: "Patent #",
    },
  },
  {
    id: "speaking",
    title: "Speaking & Talks",
    description: "Conferences, panels, workshops & keynotes",
    structure: "entries",
    defaultColumn: "main",
    defaultConfig: {
      layout: "list",
      columns: 1,
      separator: "dot",
      showDates: true,
      showSubtitles: true,
      showBullets: true,
    },
    fields: {
      primaryLabel: "Talk or Panel Title",
      primaryPlaceholder: "e.g. Designing Zero-Latency Workspaces",
      secondaryLabel: "Conference / Event",
      secondaryPlaceholder: "e.g. React Conf",
      tertiaryLabel: "Date",
      tertiaryPlaceholder: "e.g. May 2024",
      bulletPlaceholder: "Session format or audience highlight",
      quickAddPrimaryPlaceholder: "Talk title...",
      quickAddSecondaryPlaceholder: "Event",
    },
  },
  {
    id: "hobbies",
    title: "Hobbies & Interests",
    description: "Personal pursuits, sports & creative outlets",
    structure: "tags",
    defaultColumn: "side",
    defaultConfig: {
      layout: "chips",
      columns: 1,
      separator: "dot",
      showDates: true,
      showSubtitles: true,
      showBullets: true,
    },
    fields: {
      primaryLabel: "Interest Group",
      primaryPlaceholder: "e.g. Outside Work (optional)",
      secondaryLabel: "Interests",
      secondaryPlaceholder: "e.g. Bouldering, Espresso, Film Photography",
      tertiaryLabel: "Detail",
      tertiaryPlaceholder: "",
      bulletPlaceholder: "Interest",
      quickAddPrimaryPlaceholder: "Add hobbies (comma-separated)...",
      quickAddSecondaryPlaceholder: "",
    },
  },
  {
    id: "references",
    title: "References",
    description: "Professional references & contact details",
    structure: "kv",
    defaultColumn: "main",
    defaultConfig: {
      layout: "grid",
      columns: 2,
      separator: "dot",
      showDates: true,
      showSubtitles: true,
      showBullets: true,
    },
    fields: {
      primaryLabel: "Reference Name",
      primaryPlaceholder: "e.g. Alex Morgan",
      secondaryLabel: "Title & Company",
      secondaryPlaceholder: "e.g. VP Engineering, Northstar",
      tertiaryLabel: "Contact / Availability",
      tertiaryPlaceholder: "e.g. alex@northstar.io · Available on request",
      bulletPlaceholder: "Reference note",
      quickAddPrimaryPlaceholder: "Reference name...",
      quickAddSecondaryPlaceholder: "Role & company",
    },
  },
];

const DEFAULT_CUSTOM_FIELDS: CustomPresetFieldLabels = {
  primaryLabel: "Title",
  primaryPlaceholder: "Item title...",
  secondaryLabel: "Subtitle / Context",
  secondaryPlaceholder: "Organization, context, or value...",
  tertiaryLabel: "Dates / Detail",
  tertiaryPlaceholder: "Date or extra detail...",
  bulletPlaceholder: "Detail bullet",
  quickAddPrimaryPlaceholder: "Quick add item...",
  quickAddSecondaryPlaceholder: "Value / detail",
};

export function inferPresetIdFromTitle(title?: string): ResumeCustomPresetId {
  const t = (title || "").trim().toLowerCase();
  if (!t) return "custom";
  if (t.includes("cert") || t.includes("licen")) return "certifications";
  if (t.includes("award") || t.includes("honor") || t.includes("scholar")) return "awards";
  if (t.includes("lang")) return "languages";
  if (t.includes("volunt") || t.includes("leader") || t.includes("communit")) return "volunteer";
  if (t.includes("pub") || t.includes("paper") || t.includes("article")) return "publications";
  if (t.includes("patent")) return "patents";
  if (t.includes("speak") || t.includes("talk") || t.includes("confer")) return "speaking";
  if (t.includes("hobb") || t.includes("interest")) return "hobbies";
  if (t.includes("refer")) return "references";
  return "custom";
}

export function getCustomPresetMeta(
  presetId?: ResumeCustomPresetId,
  fallbackTitle?: string,
): CustomSectionPresetMeta | null {
  const id = presetId && presetId !== "custom"
    ? presetId
    : inferPresetIdFromTitle(fallbackTitle);
  return CUSTOM_SECTION_PRESETS.find((p) => p.id === id) ?? null;
}

export function getCustomFieldLabels(
  presetId?: ResumeCustomPresetId,
  fallbackTitle?: string,
): CustomPresetFieldLabels {
  return getCustomPresetMeta(presetId, fallbackTitle)?.fields ?? DEFAULT_CUSTOM_FIELDS;
}

export function createBlankCustomItemForStructure(
  structure: BioCustomStructure,
  presetId?: ResumeCustomPresetId,
): ResumeCustomItem {
  const base: ResumeCustomItem = {
    id: dossierUid("rit"),
    linkWithBio: false,
    structure,
  };
  if (structure === "entries") {
    return { ...base, title: "", subtitle: "", dates: "", bullets: [] };
  }
  if (structure === "tags") {
    return {
      ...base,
      groupName: presetId === "hobbies" ? "Interests" : "",
      tagNames: [],
    };
  }
  if (structure === "prose") {
    return { ...base, heading: "", body: "" };
  }
  return { ...base, label: "", value: "", detail: "" };
}

/**
 * Lossless conversion of a ResumeCustomItem between entries / tags / prose / kv,
 * preserving existing properties while populating target fields cleanly.
 */
export function convertCustomItemStructure(
  item: ResumeCustomItem,
  target: BioCustomStructure,
): ResumeCustomItem {
  if (item.structure === target) return item;

  const from = item.structure;
  let nextPrimary = "";
  let nextSecondary = "";
  let nextTertiary = "";
  let nextList: string[] = [];

  if (from === "entries") {
    nextPrimary = item.title ?? "";
    nextSecondary = item.subtitle ?? "";
    nextTertiary = item.dates ?? "";
    nextList = (item.bullets ?? []).map((b) => b.text).filter(Boolean);
  } else if (from === "kv") {
    nextPrimary = item.label ?? "";
    nextSecondary = item.value ?? "";
    nextTertiary = item.detail ?? "";
    nextList = [nextSecondary, nextTertiary].filter(Boolean);
  } else if (from === "tags") {
    nextPrimary = item.groupName ?? "";
    nextList = [...(item.tagNames ?? [])].filter(Boolean);
    nextSecondary = nextList.join(", ");
  } else {
    nextPrimary = item.heading ?? "";
    nextSecondary = item.body ?? "";
    nextList = nextSecondary
      .split(/[\n,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
  }

  const out: ResumeCustomItem = {
    ...item,
    structure: target,
  };

  if (target === "entries") {
    out.title = item.title || nextPrimary;
    out.subtitle = item.subtitle || nextSecondary;
    out.dates = item.dates || nextTertiary;
    out.bullets =
      item.bullets && item.bullets.length > 0
        ? item.bullets
        : nextList.map((txt) => ({ id: dossierUid("rb"), text: txt }));
  } else if (target === "tags") {
    out.groupName = item.groupName || nextPrimary;
    out.tagNames =
      item.tagNames && item.tagNames.length > 0
        ? item.tagNames
        : nextList.length > 0
          ? nextList
          : [nextSecondary, nextTertiary].filter(Boolean);
  } else if (target === "kv") {
    out.label = item.label || nextPrimary;
    out.value =
      item.value || nextSecondary || nextList.join(", ");
    out.detail = item.detail || nextTertiary;
  } else {
    out.heading = item.heading || nextPrimary;
    out.body =
      item.body ||
      [nextSecondary, nextTertiary, ...nextList]
        .filter(Boolean)
        .join(from === "entries" ? "\n" : " · ");
  }

  return out;
}
