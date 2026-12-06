import JSZip from "jszip";
import type {
  ResumeBankItem,
  ResumeBankItemKind,
  ResumeBulletItem,
  ResumeCareerBank,
  ResumeHeaderVariant,
  ResumePortableBundle,
  ResumeRecord,
  ResumeSectionInstance,
} from "../types/resume";
import {
  buildResumeEntryFromBankItem,
  createResumeUid,
  DEFAULT_RESUME_STYLE,
  normalizeResumeCareerBank,
  normalizeResumeRecord,
  SECTION_KIND_DEFAULT_COLUMN,
  type ResolvedResumeData,
} from "./resumeUtils";
import { destroyPdfDocument, loadPdfDocument } from "./parsers/pdfParser";

export async function extractTextFromPdfFile(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  const doc = await loadPdfDocument(buf);
  try {
    const pages: string[] = [];
    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p);
      const content = await page.getTextContent();
      const rows = new Map<number, Array<{ x: number; str: string }>>();
      for (const item of content.items) {
        if (!("str" in item)) continue;
        const textItem = item as { str: string; transform?: number[] };
        const str = textItem.str;
        if (!str || !str.trim()) continue;
        const x = textItem.transform?.[4] ?? 0;
        const y = textItem.transform?.[5] ?? 0;
        const bucketY = Math.round(y / 3) * 3;
        const list = rows.get(bucketY);
        if (list) list.push({ x, str });
        else rows.set(bucketY, [{ x, str }]);
      }
      const sortedYs = Array.from(rows.keys()).sort((a, b) => b - a);
      const lines = sortedYs
        .map((y) => {
          const tokens = rows
            .get(y)!
            .sort((a, b) => a.x - b.x)
            .map((t) => t.str.trim())
            .filter(Boolean);
          return tokens.join(" ").replace(/\s+/g, " ").trim();
        })
        .filter(Boolean);
      if (lines.length > 0) {
        pages.push(lines.join("\n"));
      }
    }
    return pages.join("\n\n");
  } finally {
    await destroyPdfDocument(doc);
  }
}

export async function extractTextFromDocxFile(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  const zip = await JSZip.loadAsync(buf);
  const docFile = zip.file("word/document.xml");
  if (!docFile) {
    throw new Error("Invalid DOCX file: missing word/document.xml");
  }
  const xmlText = await docFile.async("text");
  const parser = new DOMParser();
  const xml = parser.parseFromString(xmlText, "application/xml");
  const paragraphs = Array.from(xml.getElementsByTagNameNS("*", "p"));
  const lines: string[] = [];

  for (const p of paragraphs) {
    const numPr = p.getElementsByTagNameNS("*", "numPr");
    const isListItem = numPr.length > 0;
    const textNodes = Array.from(p.getElementsByTagNameNS("*", "t"));
    const joined = textNodes
      .map((node) => node.textContent ?? "")
      .join("")
      .replace(/\s+/g, " ")
      .trim();
    if (!joined) continue;
    lines.push(isListItem && !/^[•\-*]/.test(joined) ? `• ${joined}` : joined);
  }

  return lines.join("\n");
}

const HEADING_PATTERNS: Array<{ kind: ResumeBankItemKind; regex: RegExp }> = [
  {
    kind: "summary",
    regex:
      /^(professional\s+summary|executive\s+summary|summary|profile|about(\s+me)?|objective)$/i,
  },
  {
    kind: "experience",
    regex:
      /^(work\s+experience|professional\s+experience|experience|employment(\s+history)?|career\s+history)$/i,
  },
  {
    kind: "projects",
    regex:
      /^(selected\s+projects|projects|key\s+projects|personal\s+projects|open\s+source)$/i,
  },
  {
    kind: "education",
    regex: /^(education|academic\s+background|academics|degrees?)$/i,
  },
  {
    kind: "skills",
    regex:
      /^(technical\s+skills|core\s+skills|core\s+competencies|skills|technologies|tech\s+stack|tools)$/i,
  },
  {
    kind: "certifications",
    regex: /^(certifications?|licenses?(\s+&\s+certifications?)?)$/i,
  },
  {
    kind: "awards",
    regex: /^(honors?\s*(&|and)?\s*awards?|awards?|achievements?|recognition)$/i,
  },
  {
    kind: "links",
    regex: /^(links?(\s*&\s*profiles?)?|publications?|portfolio)$/i,
  },
];

const DATE_RANGE_REGEX =
  /((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\.?\s+\d{4}|(?:19|20)\d{2})\s*(?:[-–—to]{1,3})\s*(Present|Current|Now|(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\.?\s+\d{4}|(?:19|20)\d{2})/i;

function detectSectionKind(line: string): ResumeBankItemKind | null {
  const clean = line.replace(/[:\-–—_]+$/g, "").trim();
  if (!clean || clean.length > 48) return null;
  for (const pat of HEADING_PATTERNS) {
    if (pat.regex.test(clean)) return pat.kind;
  }
  return null;
}

export interface ParsedResumeImportDraft {
  resumeTitle: string;
  targetRole: string;
  companyName: string;
  header: ResumeHeaderVariant;
  items: ResumeBankItem[];
  resume: ResumeRecord;
  rawText: string;
}

export function parsePlainTextToResumeDraft(
  rawText: string,
  fileName = "Imported Resume",
): ParsedResumeImportDraft {
  const now = new Date().toISOString();
  const baseTitle =
    fileName.replace(/\.(pdf|docx|txt|md)$/i, "").replace(/[_]+/g, " ").trim() ||
    "Imported Resume";

  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const emailMatch = rawText.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
  const phoneMatch = rawText.match(
    /(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{3}\)?[\s.-]?)\d{3}[\s.-]?\d{4}/,
  );
  const urlMatches = Array.from(
    new Set(
      (
        rawText.match(
          /https?:\/\/[^\s,|)]+|(?:github\.com|linkedin\.com)\/[^\s,|)]+/gi,
        ) ?? []
      ).map((u) => (u.startsWith("http") ? u : `https://${u}`)),
    ),
  );

  // Split lines into pre-section header lines + sectioned blocks
  const preLines: string[] = [];
  const rawSections: Array<{
    kind: ResumeBankItemKind;
    heading: string;
    lines: string[];
  }> = [];

  let currentSec: {
    kind: ResumeBankItemKind;
    heading: string;
    lines: string[];
  } | null = null;

  for (const line of lines) {
    const detected = detectSectionKind(line);
    if (detected) {
      currentSec = {
        kind: detected,
        heading: line.replace(/[:]+$/g, "").trim(),
        lines: [],
      };
      rawSections.push(currentSec);
    } else if (currentSec) {
      currentSec.lines.push(line);
    } else {
      preLines.push(line);
    }
  }

  const candidateName =
    preLines.find(
      (l) =>
        l.length >= 2 &&
        l.length <= 56 &&
        !l.includes("@") &&
        !/https?:\/\//i.test(l) &&
        !/\d{3}[\s.-]?\d{4}/.test(l),
    ) || baseTitle;

  const candidateHeadline =
    preLines.find(
      (l) =>
        l !== candidateName &&
        l.length <= 90 &&
        !l.includes("@") &&
        !/\d{3}[\s.-]?\d{4}/.test(l),
    ) || "";

  const header: ResumeHeaderVariant = {
    id: createResumeUid("hdr"),
    name: `${candidateName} (Imported)`,
    fullName: candidateName,
    headline: candidateHeadline,
    email: emailMatch?.[0] ?? "",
    phone: phoneMatch?.[0] ?? "",
    location: "",
    website: urlMatches[0] ?? "",
    links: urlMatches.slice(0, 4).map((url) => {
      const lower = url.toLowerCase();
      const label = lower.includes("github")
        ? "GitHub"
        : lower.includes("linkedin")
          ? "LinkedIn"
          : "Website";
      return { id: createResumeUid("hl"), label, url };
    }),
    updatedAt: now,
  };

  const items: ResumeBankItem[] = [];
  const resumeSections: ResumeSectionInstance[] = [
    {
      id: createResumeUid("rsec"),
      kind: "header",
      heading: "Header",
      visible: true,
      columnPlacement: "main",
      headerVariantId: header.id,
      entries: [],
    },
  ];

  // Fallback if no known headings detected
  if (rawSections.length === 0 && preLines.length > 1) {
    rawSections.push({
      kind: "summary",
      heading: "Imported Content",
      lines: preLines.slice(1),
    });
  }

  for (const sec of rawSections) {
    const secEntries = [];

    if (sec.kind === "summary") {
      const summaryText = sec.lines.join(" ").trim();
      if (summaryText) {
        const item: ResumeBankItem = {
          id: createResumeUid("bit"),
          kind: "summary",
          title: "Imported Summary",
          subtitle: "",
          location: "",
          dateText: "",
          defaultVariantId: "",
          createdAt: now,
          updatedAt: now,
          variants: [
            {
              id: createResumeUid("var"),
              name: "Imported",
              summary: summaryText,
              bullets: [],
              tags: [],
              updatedAt: now,
            },
          ],
        };
        item.defaultVariantId = item.variants[0].id;
        items.push(item);
        secEntries.push(buildResumeEntryFromBankItem(item));
      }
    } else if (sec.kind === "skills") {
      for (const line of sec.lines) {
        const cleaned = line.replace(/^[•\-*▪]\s*/, "").trim();
        if (!cleaned) continue;
        const colonIdx = cleaned.indexOf(":");
        const groupTitle =
          colonIdx > 1 && colonIdx < 32
            ? cleaned.slice(0, colonIdx).trim()
            : "Core Skills";
        const body =
          colonIdx > 1 && colonIdx < 32
            ? cleaned.slice(colonIdx + 1).trim()
            : cleaned;
        const tags = body
          .split(/[,|•·/]+/)
          .map((t) => t.trim())
          .filter(Boolean);
        const item: ResumeBankItem = {
          id: createResumeUid("bit"),
          kind: "skills",
          title: groupTitle,
          subtitle: "",
          location: "",
          dateText: "",
          defaultVariantId: "",
          createdAt: now,
          updatedAt: now,
          variants: [
            {
              id: createResumeUid("var"),
              name: "Imported",
              summary: tags.length <= 1 ? body : "",
              bullets: [],
              tags: tags.length > 1 ? tags : [],
              updatedAt: now,
            },
          ],
        };
        item.defaultVariantId = item.variants[0].id;
        items.push(item);
        secEntries.push(buildResumeEntryFromBankItem(item));
      }
    } else {
      // Structured multi-entry blocks (Experience, Projects, Education, etc.)
      let activeItem: {
        title: string;
        subtitle: string;
        dateText: string;
        summaryLines: string[];
        bullets: ResumeBulletItem[];
      } | null = null;

      const flushActive = () => {
        if (!activeItem) return;
        const varId = createResumeUid("var");
        const item: ResumeBankItem = {
          id: createResumeUid("bit"),
          kind: sec.kind,
          title: activeItem.title || "Untitled Entry",
          subtitle: activeItem.subtitle,
          location: "",
          dateText: activeItem.dateText,
          defaultVariantId: varId,
          createdAt: now,
          updatedAt: now,
          variants: [
            {
              id: varId,
              name: "Imported",
              summary: activeItem.summaryLines.join(" "),
              bullets: activeItem.bullets,
              tags: [],
              updatedAt: now,
            },
          ],
        };
        items.push(item);
        secEntries.push(buildResumeEntryFromBankItem(item));
        activeItem = null;
      };

      for (const line of sec.lines) {
        const isBullet = /^[•\-*▪◦–]\s+/.test(line);
        if (isBullet) {
          const bulletText = line.replace(/^[•\-*▪◦–]\s+/, "").trim();
          if (!activeItem) {
            activeItem = {
              title: sec.heading,
              subtitle: "",
              dateText: "",
              summaryLines: [],
              bullets: [],
            };
          }
          if (bulletText) {
            activeItem.bullets.push({
              id: createResumeUid("blt"),
              text: bulletText,
            });
          }
          continue;
        }

        const dateMatch = line.match(DATE_RANGE_REGEX);
        const hasSeparator = /[|—–]/.test(line);

        if (
          !activeItem ||
          dateMatch ||
          (hasSeparator && activeItem.bullets.length > 0) ||
          (activeItem.bullets.length > 0 && line.length < 75)
        ) {
          flushActive();
          let dateText = "";
          let cleanHeader = line;
          if (dateMatch) {
            dateText = dateMatch[0].trim();
            cleanHeader = line.replace(dateMatch[0], "").replace(/[|—–,\s]+$/, "").trim();
          }
          const parts = cleanHeader
            .split(/\s*[|—–]\s*|\s+at\s+/i)
            .map((p) => p.trim())
            .filter(Boolean);
          activeItem = {
            title: parts[0] || cleanHeader || sec.heading,
            subtitle: parts.slice(1).join(" · "),
            dateText,
            summaryLines: [],
            bullets: [],
          };
        } else if (!activeItem.subtitle && line.length < 75 && activeItem.bullets.length === 0) {
          activeItem.subtitle = line;
        } else {
          activeItem.summaryLines.push(line);
        }
      }
      flushActive();
    }

    if (secEntries.length > 0) {
      resumeSections.push({
        id: createResumeUid("rsec"),
        kind: sec.kind,
        heading: sec.heading,
        visible: true,
        columnPlacement: SECTION_KIND_DEFAULT_COLUMN[sec.kind],
        entries: secEntries,
      });
    }
  }

  const resume = normalizeResumeRecord({
    id: createResumeUid("res"),
    title: baseTitle,
    targetRole: candidateHeadline.split(/[·|]/)[0]?.trim() || "",
    companyName: "",
    status: "drafting",
    archived: false,
    style: { ...DEFAULT_RESUME_STYLE },
    sections: resumeSections,
    snapshots: [],
    createdAt: now,
    updatedAt: now,
  });

  return {
    resumeTitle: baseTitle,
    targetRole: resume.targetRole,
    companyName: "",
    header,
    items,
    resume,
    rawText,
  };
}

export function formatResumeAsPlainText(
  resolved: ResolvedResumeData,
  resume: ResumeRecord,
): string {
  const lines: string[] = [];
  if (resolved.header) {
    lines.push(resolved.header.fullName.toUpperCase());
    if (resolved.header.headline) lines.push(resolved.header.headline);
    const contact = [
      resolved.header.location,
      resolved.header.email,
      resolved.header.phone,
      resolved.header.website,
      ...resolved.header.links.map((l) => `${l.label}: ${l.url}`),
    ]
      .filter(Boolean)
      .join(" | ");
    if (contact) lines.push(contact);
    lines.push("");
  }

  for (const sec of resolved.sections) {
    if (!sec.section.visible) continue;
    const visEntries = sec.entries.filter((e) => e.entry.visible);
    if (visEntries.length === 0) continue;

    lines.push(sec.section.heading.toUpperCase());
    lines.push("-".repeat(Math.min(40, sec.section.heading.length + 4)));

    for (const item of visEntries) {
      if (sec.section.kind === "summary") {
        if (item.summary) lines.push(item.summary);
        continue;
      }
      const meta = [item.subtitle, item.location, item.dateText]
        .filter(Boolean)
        .join(" | ");
      lines.push(meta ? `${item.title} — ${meta}` : item.title);
      if (item.summary) lines.push(item.summary);
      for (const b of item.visibleBullets) {
        lines.push(`• ${b.text}`);
      }
      if (item.tags.length > 0 && sec.section.kind === "skills") {
        lines.push(item.tags.join(", "));
      }
      lines.push("");
    }
    lines.push("");
  }

  if (lines.length === 0) {
    lines.push(resume.title);
  }
  return lines.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

export function formatResumeAsMarkdown(
  resolved: ResolvedResumeData,
  resume: ResumeRecord,
): string {
  const lines: string[] = [];
  if (resolved.header) {
    lines.push(`# ${resolved.header.fullName}`);
    if (resolved.header.headline) lines.push(`*${resolved.header.headline}*`);
    const contact = [
      resolved.header.location,
      resolved.header.email,
      resolved.header.phone,
      resolved.header.website,
      ...resolved.header.links.map((l) => `[${l.label}](${l.url})`),
    ]
      .filter(Boolean)
      .join(" · ");
    if (contact) lines.push("", contact);
    lines.push("");
  } else {
    lines.push(`# ${resume.title}`, "");
  }

  for (const sec of resolved.sections) {
    if (!sec.section.visible) continue;
    const visEntries = sec.entries.filter((e) => e.entry.visible);
    if (visEntries.length === 0) continue;

    lines.push(`## ${sec.section.heading}`, "");
    for (const item of visEntries) {
      if (sec.section.kind === "summary") {
        if (item.summary) lines.push(item.summary, "");
        continue;
      }
      const right = [item.location, item.dateText].filter(Boolean).join(" · ");
      const headerLine = [
        `**${item.title}**`,
        item.subtitle ? `*${item.subtitle}*` : "",
        right,
      ]
        .filter(Boolean)
        .join(" — ");
      lines.push(`### ${headerLine}`);
      if (item.summary) lines.push(item.summary);
      for (const b of item.visibleBullets) {
        lines.push(`- ${b.text}`);
      }
      if (item.tags.length > 0) {
        lines.push(
          sec.section.kind === "skills"
            ? item.tags.join(", ")
            : `Tags: ${item.tags.join(", ")}`,
        );
      }
      lines.push("");
    }
  }

  return lines.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

export function buildResumePortableBundle(
  resumes: ResumeRecord[],
  bank: ResumeCareerBank,
  mode: "single" | "full",
): ResumePortableBundle {
  return {
    kansoResumeBundle: 1,
    exportedAt: new Date().toISOString(),
    mode,
    bank,
    resumes,
  };
}

export function parseResumePortableBundle(rawJson: string): {
  bank: ResumeCareerBank;
  resumes: ResumeRecord[];
} {
  const parsed = JSON.parse(rawJson) as Record<string, unknown>;
  if (!parsed || typeof parsed !== "object") {
    throw new Error("Invalid JSON file.");
  }

  if (parsed.kansoResumeBundle === 1) {
    const bank = normalizeResumeCareerBank(
      parsed.bank as Partial<ResumeCareerBank>,
    );
    const resumes = Array.isArray(parsed.resumes)
      ? parsed.resumes.map((r) => normalizeResumeRecord(r as ResumeRecord))
      : [];
    if (resumes.length === 0 && bank.items.length === 0) {
      throw new Error("Resume bundle contains no resumes or career pieces.");
    }
    return { bank, resumes };
  }

  if (typeof parsed.title === "string" && Array.isArray(parsed.sections)) {
    return {
      bank: normalizeResumeCareerBank(null),
      resumes: [normalizeResumeRecord(parsed as unknown as ResumeRecord)],
    };
  }

  throw new Error("Unrecognized Resume JSON schema.");
}

export function downloadTextFile(
  filename: string,
  content: string,
  mimeType = "text/plain;charset=utf-8",
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function triggerResumePrint(title: string): boolean {
  if (typeof window === "undefined" || typeof window.print !== "function") {
    return false;
  }
  const prevTitle = document.title;
  const safeName =
    title
      .trim()
      .replace(/[^\w\s-]/g, "")
      .replace(/\s+/g, "_") || "Resume";
  document.title = safeName;

  const restore = () => {
    document.title = prevTitle;
    window.removeEventListener("afterprint", restore);
  };
  window.addEventListener("afterprint", restore);
  window.setTimeout(restore, 60_000);

  window.print();
  return true;
}
