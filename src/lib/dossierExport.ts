import type {
  BioCustomSection,
  BioHeaderProfile,
  BioProjectItem,
  BioSkillGroup,
  BioSummaryItem,
  BioTimelineEntry,
  DossierBio,
  DossierResume,
  ResumeCustomItem,
  ResumeExperienceItem,
  ResumeProjectItem,
  ResumeSkillItem,
  ResumeSummaryItem,
} from "../types/dossier";
import {
  dossierUid,
  getOrderedVisibleSkillGroups,
  normalizeDossierBio,
} from "./dossierUtils";

export function resumeToMarkdown(resume: DossierResume): string {
  const lines: string[] = [];
  const h = resume.header;
  lines.push(`# ${h.fullName || resume.title}`);
  if (h.headline) lines.push(`*${h.headline}*`);
  const contactParts = [h.email, h.phone, h.location, h.website].filter(Boolean);
  if (h.links?.length) {
    for (const l of h.links) {
      if (l.url) contactParts.push(`[${l.label || l.url}](${l.url})`);
    }
  }
  if (contactParts.length) lines.push(contactParts.join(" · "));
  lines.push("");

  for (const sec of resume.sections) {
    if (sec.hidden) continue;
    const visibleItems = sec.items.filter((i) => !i.hidden);
    if (visibleItems.length === 0) continue;
    lines.push(`## ${sec.title}`);

    if (sec.kind === "summary") {
      for (const item of visibleItems as ResumeSummaryItem[]) {
        if (item.text.trim()) lines.push(item.text.trim());
        lines.push("");
      }
    } else if (sec.kind === "experience" || sec.kind === "education") {
      for (const item of visibleItems as ResumeExperienceItem[]) {
        const dates = [item.startDate, item.current ? "Present" : item.endDate]
          .filter(Boolean)
          .join(" – ");
        lines.push(
          `### ${item.title}${item.organization ? ` — ${item.organization}` : ""}${dates ? ` (${dates})` : ""}`,
        );
        if (item.location) lines.push(`*${item.location}*`);
        if (item.summary) lines.push(item.summary);
        for (const b of item.bullets) {
          if (!b.hidden && b.text.trim()) lines.push(`- ${b.text.trim()}`);
        }
        lines.push("");
      }
    } else if (sec.kind === "projects") {
      for (const item of visibleItems as ResumeProjectItem[]) {
        lines.push(
          `### ${item.name}${item.roleOrContext ? ` — ${item.roleOrContext}` : ""}${item.timeframe ? ` (${item.timeframe})` : ""}`,
        );
        if (item.techStack.length) lines.push(`Stack: ${item.techStack.join(", ")}`);
        if (item.summary) lines.push(item.summary);
        for (const b of item.bullets) {
          if (!b.hidden && b.text.trim()) lines.push(`- ${b.text.trim()}`);
        }
        lines.push("");
      }
    } else if (sec.kind === "skills") {
      const groups = getOrderedVisibleSkillGroups(sec);
      if (groups.length === 0) continue;
      for (const [cat, list] of groups) {
        lines.push(`- **${cat}**: ${list.map((s) => s.name).join(", ")}`);
      }
      lines.push("");
    } else if (sec.kind === "custom") {
      const cfg = sec.customConfig ?? {};
      const showDates = cfg.showDates ?? true;
      const showSubtitles = cfg.showSubtitles ?? true;
      const showBullets = cfg.showBullets ?? true;
      for (const item of visibleItems as ResumeCustomItem[]) {
        if (item.structure === "entries") {
          lines.push(
            `### ${item.title || ""}${showSubtitles && item.subtitle ? ` — ${item.subtitle}` : ""}${showDates && item.dates ? ` (${item.dates})` : ""}`,
          );
          if (showBullets) {
            for (const b of item.bullets ?? []) {
              if (!b.hidden && b.text.trim()) lines.push(`- ${b.text.trim()}`);
            }
          }
        } else if (item.structure === "tags") {
          lines.push(
            `- ${showSubtitles && item.groupName ? `**${item.groupName}**: ` : ""}${(item.tagNames ?? []).join(", ")}`,
          );
        } else if (item.structure === "prose") {
          if (item.heading) lines.push(`### ${item.heading}`);
          if (item.body) lines.push(item.body);
        } else {
          lines.push(
            `- **${item.label || ""}**${showSubtitles && item.value ? `: ${item.value}` : ""}${showDates && item.detail ? ` (${item.detail})` : ""}`,
          );
        }
      }
      lines.push("");
    }
  }

  return lines.join("\n").trim() + "\n";
}

export function bioToMarkdown(bio: DossierBio): string {
  const lines: string[] = ["# Personal Career Bio", ""];
  if (bio.headers.length) {
    lines.push("## Headers");
    for (const h of bio.headers) {
      lines.push(`### ${h.label}: ${h.fullName}`);
      if (h.headline) lines.push(`*${h.headline}*`);
      lines.push([h.email, h.phone, h.location, h.website].filter(Boolean).join(" · "));
      lines.push("");
    }
  }
  if (bio.summaries.length) {
    lines.push("## Summaries");
    for (const s of bio.summaries) {
      lines.push(`### ${s.titleTag}${s.targetRole ? ` (${s.targetRole})` : ""}`);
      lines.push(s.text);
      lines.push("");
    }
  }
  if (bio.timelineEntries.length) {
    lines.push("## Experience & Education");
    for (const e of bio.timelineEntries) {
      lines.push(`### [${e.kind}] ${e.title} — ${e.organization} (${e.startDate} – ${e.current ? "Present" : e.endDate})`);
      if (e.summary) lines.push(e.summary);
      for (const b of e.bullets) lines.push(`- ${b.text}`);
      lines.push("");
    }
  }
  if (bio.projects.length) {
    lines.push("## Projects");
    for (const p of bio.projects) {
      lines.push(`### ${p.name} (${p.timeframe})`);
      if (p.techStack.length) lines.push(`Stack: ${p.techStack.join(", ")}`);
      if (p.summary) lines.push(p.summary);
      for (const b of p.bullets) lines.push(`- ${b.text}`);
      lines.push("");
    }
  }
  if (bio.skillGroups.length) {
    lines.push("## Skills");
    for (const g of bio.skillGroups) {
      lines.push(`- **${g.category}**: ${g.skills.map((s) => s.name).join(", ")}`);
    }
    lines.push("");
  }
  for (const cs of bio.customSections) {
    lines.push(`## ${cs.title}`);
    for (const e of cs.entries) {
      lines.push(`### ${e.title}${e.subtitle ? ` — ${e.subtitle}` : ""}`);
      for (const b of e.bullets) lines.push(`- ${b.text}`);
    }
    for (const t of cs.tags) {
      lines.push(`- **${t.groupName}**: ${t.items.map((x) => x.name).join(", ")}`);
    }
    for (const p of cs.prose) {
      if (p.heading) lines.push(`### ${p.heading}`);
      lines.push(p.body);
    }
    for (const k of cs.kv) {
      lines.push(`- **${k.label}**: ${k.value}`);
    }
    lines.push("");
  }
  return lines.join("\n").trim() + "\n";
}

export function parseBioImportPayload(rawText: string): DossierBio | null {
  const trimmed = rawText.trim();
  if (!trimmed) return null;

  // 1. Try JSON first
  if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
    try {
      const parsed = JSON.parse(trimmed) as { dossierBio?: unknown } | unknown;
      if (parsed && typeof parsed === "object" && "dossierBio" in parsed) {
        return normalizeDossierBio((parsed as { dossierBio: unknown }).dossierBio);
      }
      return normalizeDossierBio(parsed);
    } catch {
      // Fall through to markdown parser
    }
  }

  // 2. Simple Markdown Bio importer
  const now = new Date().toISOString();
  const headers: BioHeaderProfile[] = [];
  const summaries: BioSummaryItem[] = [];
  const timelineEntries: BioTimelineEntry[] = [];
  const projects: BioProjectItem[] = [];
  const skillGroups: BioSkillGroup[] = [];
  const customSections: BioCustomSection[] = [];

  const lines = trimmed.split(/\r?\n/);
  let currentSection = "summary";
  let activeTitle = "";
  let bufferBullets: string[] = [];
  let bufferParagraphs: string[] = [];

  const flushItem = () => {
    if (!activeTitle && bufferBullets.length === 0 && bufferParagraphs.length === 0) return;
    if (currentSection === "summary") {
      summaries.push({
        id: dossierUid("sum"),
        titleTag: activeTitle || "Imported Summary",
        targetRole: "",
        text: bufferParagraphs.join(" ").trim() || bufferBullets.join(" "),
        updatedAt: now,
      });
    } else if (currentSection === "experience" || currentSection === "education") {
      const parts = activeTitle.split(/\s+—\s+|\s+@\s+|\s+at\s+/i);
      timelineEntries.push({
        id: dossierUid("tl"),
        kind: currentSection === "education" ? "education" : "experience",
        trackId: currentSection === "education" ? "track-education" : "track-tech",
        title: parts[0]?.trim() || activeTitle,
        organization: parts[1]?.trim() || "",
        location: "",
        startDate: "",
        endDate: "",
        summary: bufferParagraphs.join(" ").trim(),
        bullets: bufferBullets.map((t) => ({ id: dossierUid("bb"), text: t })),
        tags: [],
        updatedAt: now,
      });
    } else if (currentSection === "projects") {
      projects.push({
        id: dossierUid("prj"),
        name: activeTitle || "Imported Project",
        roleOrContext: "",
        timeframe: "",
        summary: bufferParagraphs.join(" ").trim(),
        links: [],
        techStack: [],
        bullets: bufferBullets.map((t) => ({ id: dossierUid("bb"), text: t })),
        updatedAt: now,
      });
    } else if (currentSection === "header") {
      headers.push({
        id: dossierUid("hdr"),
        label: "Imported Header",
        fullName: activeTitle || "Full Name",
        headline: bufferParagraphs[0] || "",
        email: "",
        phone: "",
        location: "",
        website: "",
        links: [],
        updatedAt: now,
      });
    }
    activeTitle = "";
    bufferBullets = [];
    bufferParagraphs = [];
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    if (line.startsWith("## ")) {
      flushItem();
      const heading = line.slice(3).toLowerCase();
      if (heading.includes("header") || heading.includes("contact")) currentSection = "header";
      else if (heading.includes("summary") || heading.includes("about")) currentSection = "summary";
      else if (heading.includes("education")) currentSection = "education";
      else if (heading.includes("experience") || heading.includes("work")) currentSection = "experience";
      else if (heading.includes("project")) currentSection = "projects";
      else if (heading.includes("skill")) currentSection = "skills";
      else currentSection = "summary";
      continue;
    }
    if (line.startsWith("### ")) {
      flushItem();
      activeTitle = line.slice(4).trim();
      continue;
    }
    if (line.startsWith("- ") || line.startsWith("* ")) {
      const content = line.slice(2).trim();
      if (currentSection === "skills") {
        const match = content.match(/^\*\*(.+?)\*\*:\s*(.+)$/);
        if (match) {
          skillGroups.push({
            id: dossierUid("skg"),
            category: match[1].trim(),
            skills: match[2].split(/[,;]+/).map((s) => s.trim()).filter(Boolean).map((name) => ({ id: dossierUid("sk"), name })),
            updatedAt: now,
          });
        } else {
          skillGroups.push({
            id: dossierUid("skg"),
            category: "Skills",
            skills: content.split(/[,;]+/).map((s) => s.trim()).filter(Boolean).map((name) => ({ id: dossierUid("sk"), name })),
            updatedAt: now,
          });
        }
      } else {
        bufferBullets.push(content);
      }
      continue;
    }
    bufferParagraphs.push(line);
  }
  flushItem();

  return normalizeDossierBio({
    headers,
    summaries,
    timelineEntries,
    projects,
    skillGroups,
    customSections,
  });
}

export function triggerDownloadText(filename: string, content: string, mime = "text/plain;charset=utf-8"): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
