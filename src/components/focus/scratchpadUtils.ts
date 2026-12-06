import { ScratchpadCard } from "../../types";

export const SCRATCHPAD_LIGHT = [
  { name: "Butter", bg: "#fef9c3", border: "#fde047", text: "#422006" },
  { name: "Mint", bg: "#dcfce7", border: "#86efac", text: "#052e16" },
  { name: "Sky", bg: "#dbeafe", border: "#93c5fd", text: "#172554" },
  { name: "Rose", bg: "#fce7f3", border: "#f9a8d4", text: "#500724" },
  { name: "Lavender", bg: "#f3e8ff", border: "#d8b4fe", text: "#3b0764" },
];

export const SCRATCHPAD_DARK = [
  { name: "Butter", bg: "#2e2814", border: "#655217", text: "#fef08a" },
  { name: "Mint", bg: "#12291c", border: "#1e5b38", text: "#bbf7d0" },
  { name: "Sky", bg: "#13233a", border: "#21487a", text: "#bfdbfe" },
  { name: "Rose", bg: "#321626", border: "#72264d", text: "#fbcfe8" },
  { name: "Lavender", bg: "#251738", border: "#572d87", text: "#e9d5ff" },
];

export const CHECKLIST_LINE_RE = /^(\s*)-\s*\[([ xX]?)\](.*)$/;

export type ScratchpadPreviewLine =
  | {
      kind: "checkbox";
      lineIdx: number;
      checked: boolean;
      text: string;
    }
  | {
      kind: "plain";
      lineIdx: number;
      text: string;
    };

export function parseScratchpadPreviewLines(
  content: string,
): ScratchpadPreviewLine[] {
  if (!content) return [];
  const lines = content.split(/\r?\n/);
  return lines.map((line, lineIdx) => {
    const m = line.match(CHECKLIST_LINE_RE);
    if (m) {
      const checked = (m[2] || "").toLowerCase() === "x";
      const rawAfter = m[3] || "";
      const text = rawAfter.startsWith(" ") ? rawAfter.slice(1) : rawAfter;
      return {
        kind: "checkbox",
        lineIdx,
        checked,
        text,
      };
    }
    return {
      kind: "plain",
      lineIdx,
      text: line,
    };
  });
}

export function toggleScratchpadCheckboxLine(
  content: string,
  lineIdx: number,
): string {
  const lines = content.split(/\r?\n/);
  const line = lines[lineIdx];
  if (line === undefined) return content;
  const m = line.match(CHECKLIST_LINE_RE);
  if (!m) return content;
  const isChecked = (m[2] || "").toLowerCase() === "x";
  const after = m[3] || "";
  const normalizedAfter = after.startsWith(" ")
    ? after
    : after
      ? ` ${after}`
      : " ";
  lines[lineIdx] = `${m[1]}- [${isChecked ? " " : "x"}]${normalizedAfter}`;
  return lines.join("\n");
}

export function isChecklistContent(content: string): boolean {
  if (!content) return false;
  const nonEmpty = content
    .split(/\r?\n/)
    .filter((line) => line.trim().length > 0);
  if (nonEmpty.length === 0) {
    return CHECKLIST_LINE_RE.test(content);
  }
  return nonEmpty.some((line) => CHECKLIST_LINE_RE.test(line));
}

export function toggleChecklistConversion(content: string): string {
  const lines = content.split(/\r?\n/);
  const hasAny = lines.some((l) => CHECKLIST_LINE_RE.test(l));
  if (hasAny) {
    return lines
      .map((line) => {
        const m = line.match(CHECKLIST_LINE_RE);
        if (!m) return line;
        const after = m[3] || "";
        const text = after.startsWith(" ") ? after.slice(1) : after;
        return `${m[1] || ""}${text}`;
      })
      .join("\n");
  }
  if (lines.length === 1 && lines[0].trim() === "") {
    return "- [ ] ";
  }
  return lines
    .map((line) => {
      if (!line.trim()) return "- [ ] ";
      return `- [ ] ${line}`;
    })
    .join("\n");
}

export function normalizeScratchpadLabel(raw: string): string {
  return raw.trim().replace(/^#+/, "").replace(/\s+/g, " ").slice(0, 32);
}

export function getAllScratchpadLabels(
  scratchpads: ScratchpadCard[],
): string[] {
  const set = new Set<string>();
  for (const card of scratchpads) {
    for (const raw of card.labels ?? []) {
      const clean = normalizeScratchpadLabel(raw);
      if (clean) set.add(clean);
    }
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b));
}

export function hasPromotableScratchpadContent(card: {
  title?: string;
  content: string;
}): boolean {
  return Boolean(card.title?.trim() || card.content.trim());
}
