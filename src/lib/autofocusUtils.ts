import type {
  AutofocusBucket,
  AutofocusEntryType,
  AutofocusLogEntry,
  Entry,
} from "../types";
import { stripHtmlToText } from "../utils/date";

export interface AutofocusTypeMeta {
  code: AutofocusEntryType;
  label: string;
  plural: string;
  shortHint: string;
  placeholder: string;
  accentCss: string;
}

export const AUTOFOCUS_TYPE_ORDER: AutofocusEntryType[] = [
  "t",
  "m",
  "i",
  "w",
  "c",
];

export const AUTOFOCUS_TYPE_META: Record<AutofocusEntryType, AutofocusTypeMeta> =
  {
    t: {
      code: "t",
      label: "Task",
      plural: "Tasks",
      shortHint: "Actionable task",
      placeholder: "t Review solar panel quote #home tomorrow...",
      accentCss: "var(--accent)",
    },
    m: {
      code: "m",
      label: "Media",
      plural: "Media",
      shortHint: "Books, films, games, links",
      placeholder: "m Thinking in Systems — Donella Meadows #books...",
      accentCss: "var(--color-entity-blue)",
    },
    i: {
      code: "i",
      label: "Info",
      plural: "Information",
      shortHint: "Facts, curiosities, research",
      placeholder: "i Look up how to install off-grid solar panel...",
      accentCss: "var(--warning)",
    },
    w: {
      code: "w",
      label: "Note",
      plural: "Notes",
      shortHint: "Draft ideas & writing",
      placeholder: "w Draft outline on slow productivity rituals...",
      accentCss: "var(--success)",
    },
    c: {
      code: "c",
      label: "Commonplace",
      plural: "Commonplacing",
      shortHint: "Quotes, passages, insights",
      placeholder:
        "c The obstacle is the way — Marcus Aurelius...",
      accentCss: "var(--color-entity-purple, #8b5cf6)",
    },
  };

export function clampAutofocusPageSize(raw: number | undefined | null): number {
  if (typeof raw !== "number" || !Number.isFinite(raw)) return 20;
  return Math.max(10, Math.min(50, Math.round(raw)));
}

/**
 * Detects an explicit leading type prefix (`t `, `m `, `i `, `w `, `c ` or `t:`, `m:`, `i:`, `w:`, `c:`).
 * Note: capital `I ` without a colon is intentionally NOT matched so English sentences like
 * "I need to call Sam" keep the active selector type instead of flipping to Info.
 */
export function detectAutofocusPrefix(rawInput: string): {
  detectedType: AutofocusEntryType | null;
  strippedText: string;
} {
  const trimmedStart = rawInput.trimStart();
  const colonMatch = trimmedStart.match(/^([tmiwc]):\s*(.*)$/i);
  if (colonMatch) {
    return {
      detectedType: colonMatch[1].toLowerCase() as AutofocusEntryType,
      strippedText: colonMatch[2],
    };
  }
  const spaceMatch = trimmedStart.match(/^([tmiwc])\s+(.*)$/);
  if (spaceMatch) {
    return {
      detectedType: spaceMatch[1].toLowerCase() as AutofocusEntryType,
      strippedText: spaceMatch[2],
    };
  }
  const upperNonIMatch = trimmedStart.match(/^([TMWC])\s+(.*)$/);
  if (upperNonIMatch) {
    return {
      detectedType: upperNonIMatch[1].toLowerCase() as AutofocusEntryType,
      strippedText: upperNonIMatch[2],
    };
  }
  return { detectedType: null, strippedText: rawInput };
}

/**
 * Splits trailing attribution (` — Author` or ` -- Source`) when appropriate.
 */
export function splitAutofocusAttribution(
  text: string,
  type: AutofocusEntryType,
  explicitAttribution?: string,
): { cleanBody: string; attribution: string } {
  const manual = explicitAttribution?.trim() || "";
  if (manual) {
    return { cleanBody: text.trim(), attribution: manual };
  }
  if (type !== "c" && type !== "m") {
    return { cleanBody: text.trim(), attribution: "" };
  }
  const match = text.match(/^(.*?)\s+(?:—|--)\s+([^—]+)$/);
  if (match && match[1].trim() && match[2].trim()) {
    return {
      cleanBody: match[1].trim(),
      attribution: match[2].trim(),
    };
  }
  return { cleanBody: text.trim(), attribution: "" };
}

export function escapeAutofocusHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function textToAutofocusHtml(text: string): string {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return "";
  return lines.map((l) => `<p>${escapeAutofocusHtml(l)}</p>`).join("");
}

export function formatAutofocusPromotionHtml(options: {
  title: string;
  attribution?: string;
  logs?: AutofocusLogEntry[];
  extraContentHtml?: string;
}): string {
  const blocks: string[] = [];
  if (options.attribution?.trim()) {
    blocks.push(
      `<blockquote><p>${escapeAutofocusHtml(options.title)}</p></blockquote><p>— ${escapeAutofocusHtml(options.attribution.trim())}</p>`,
    );
  }
  if (options.extraContentHtml && stripHtmlToText(options.extraContentHtml)) {
    blocks.push(options.extraContentHtml);
  }
  const logs = options.logs ?? [];
  if (logs.length > 0) {
    const items = logs
      .map((l) => {
        const dateLabel = new Date(l.loggedAt).toLocaleString(undefined, {
          month: "short",
          day: "numeric",
          hour: "numeric",
          minute: "2-digit",
        });
        return `<li><strong>${escapeAutofocusHtml(dateLabel)}</strong> — ${escapeAutofocusHtml(l.text)}</li>`;
      })
      .join("");
    blocks.push(`<h3>Autofocus Log</h3><ul>${items}</ul>`);
  }
  return blocks.join("");
}

export interface AutofocusVirtualPage {
  pageNumber: number;
  items: Entry[];
  activeCount: number;
  completedCount: number;
  totalCount: number;
}

export function getAutofocusBucket(entry: Entry): AutofocusBucket {
  if (entry.autofocusBucket === "crossed") return "crossed";
  if (entry.autofocusBucket === "dismissed") return "dismissed";
  return "main";
}

export function getSortedAutofocusEntries(
  entries: Entry[],
  bucket?: AutofocusBucket,
): Entry[] {
  return entries
    .filter(
      (e) =>
        e.source === "autofocus" &&
        !e.archived &&
        (!bucket || getAutofocusBucket(e) === bucket),
    )
    .sort((a, b) => {
      const seqA =
        typeof a.autofocusSeq === "number" && Number.isFinite(a.autofocusSeq)
          ? a.autofocusSeq
          : null;
      const seqB =
        typeof b.autofocusSeq === "number" && Number.isFinite(b.autofocusSeq)
          ? b.autofocusSeq
          : null;
      if (seqA !== null && seqB !== null && seqA !== seqB) {
        return seqA - seqB;
      }
      if (seqA !== null && seqB === null) return -1;
      if (seqA === null && seqB !== null) return 1;
      const timeDiff =
        new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      if (timeDiff !== 0) return timeDiff;
      return a.id.localeCompare(b.id);
    });
}

export function computeAutofocusVirtualPages(
  sortedEntries: Entry[],
  pageSize: number,
): AutofocusVirtualPage[] {
  const safeSize = clampAutofocusPageSize(pageSize);
  if (sortedEntries.length === 0) {
    return [
      {
        pageNumber: 1,
        items: [],
        activeCount: 0,
        completedCount: 0,
        totalCount: 0,
      },
    ];
  }
  const pages: AutofocusVirtualPage[] = [];
  for (let i = 0; i < sortedEntries.length; i += safeSize) {
    const slice = sortedEntries.slice(i, i + safeSize);
    let activeCount = 0;
    let completedCount = 0;
    for (const item of slice) {
      if (item.completed) completedCount += 1;
      else activeCount += 1;
    }
    pages.push({
      pageNumber: Math.floor(i / safeSize) + 1,
      items: slice,
      activeCount,
      completedCount,
      totalCount: slice.length,
    });
  }
  return pages;
}

export function getAutofocusEntryType(entry: Entry): AutofocusEntryType {
  return entry.autofocusType ?? "t";
}

export type AutofocusTimestampPlacement = "hidden" | "right" | "below";
export type AutofocusRowDensity = "compact" | "comfortable" | "spacious";

export interface AutofocusDisplaySettings {
  timestampPlacement: AutofocusTimestampPlacement;
  showTypeTags: boolean;
  showRightIcons: boolean;
  rowDensity: AutofocusRowDensity;
  groupArchiveByDate: boolean;
}

const AUTOFOCUS_DISPLAY_SETTINGS_KEY = "kanso.autofocus.displaySettings.v1";

export function getDefaultAutofocusDisplaySettings(): AutofocusDisplaySettings {
  const isNarrow =
    typeof window !== "undefined" ? window.innerWidth < 640 : false;
  return {
    timestampPlacement: "right",
    showTypeTags: true,
    showRightIcons: !isNarrow,
    rowDensity: "comfortable",
    groupArchiveByDate: false,
  };
}

export function readAutofocusDisplaySettings(): AutofocusDisplaySettings {
  const defaults = getDefaultAutofocusDisplaySettings();
  try {
    const raw = localStorage.getItem(AUTOFOCUS_DISPLAY_SETTINGS_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<AutofocusDisplaySettings> | null;
    if (!parsed || typeof parsed !== "object") return defaults;
    return {
      timestampPlacement:
        parsed.timestampPlacement === "hidden" ||
        parsed.timestampPlacement === "right" ||
        parsed.timestampPlacement === "below"
          ? parsed.timestampPlacement
          : defaults.timestampPlacement,
      showTypeTags:
        typeof parsed.showTypeTags === "boolean"
          ? parsed.showTypeTags
          : defaults.showTypeTags,
      showRightIcons:
        typeof parsed.showRightIcons === "boolean"
          ? parsed.showRightIcons
          : defaults.showRightIcons,
      rowDensity:
        parsed.rowDensity === "compact" ||
        parsed.rowDensity === "comfortable" ||
        parsed.rowDensity === "spacious"
          ? parsed.rowDensity
          : defaults.rowDensity,
      groupArchiveByDate:
        typeof parsed.groupArchiveByDate === "boolean"
          ? parsed.groupArchiveByDate
          : defaults.groupArchiveByDate,
    };
  } catch {
    return defaults;
  }
}

export function saveAutofocusDisplaySettings(
  settings: AutofocusDisplaySettings,
): void {
  try {
    localStorage.setItem(
      AUTOFOCUS_DISPLAY_SETTINGS_KEY,
      JSON.stringify(settings),
    );
  } catch {
    // Ignore storage error
  }
}

