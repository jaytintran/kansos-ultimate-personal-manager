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
  const colonMatch = trimmedStart.match(/^([tmiwc]):\s*([\s\S]*)$/i);
  if (colonMatch) {
    return {
      detectedType: colonMatch[1].toLowerCase() as AutofocusEntryType,
      strippedText: colonMatch[2],
    };
  }
  const spaceMatch = trimmedStart.match(/^([tmiwc])[ \t]+([\s\S]*)$/);
  if (spaceMatch) {
    return {
      detectedType: spaceMatch[1].toLowerCase() as AutofocusEntryType,
      strippedText: spaceMatch[2],
    };
  }
  const upperNonIMatch = trimmedStart.match(/^([TMWC])[ \t]+([\s\S]*)$/);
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

export function isAutofocusDurationEligibleType(
  type: AutofocusEntryType,
): boolean {
  return type === "t" || type === "m" || type === "i";
}

export function formatDurationMinutesCompact(
  minutes: number | null | undefined,
): string | null {
  if (typeof minutes !== "number" || !Number.isFinite(minutes) || minutes <= 0) {
    return null;
  }
  const rounded = Math.round(minutes);
  const hrs = Math.floor(rounded / 60);
  const mins = rounded % 60;
  if (hrs > 0 && mins > 0) return `${hrs}h ${mins}m`;
  if (hrs > 0) return `${hrs}h`;
  return `${mins}m`;
}

export function parseDurationTextInput(raw: string): number | null {
  const trimmed = raw.trim().replace(/^~/, "").trim();
  if (!trimmed) return null;

  const compound = trimmed.match(
    /^(\d+)\s*h(?:rs?|ours?)?\s*(\d+)\s*m(?:ins?|inutes?)?$/i,
  );
  if (compound) {
    const total = parseInt(compound[1], 10) * 60 + parseInt(compound[2], 10);
    return total > 0 && total <= 24 * 60 ? total : null;
  }

  const single = trimmed.match(
    /^(\d+(?:\.\d+)?)\s*(m|min|mins|minute|minutes|h|hr|hrs|hour|hours)$/i,
  );
  if (single) {
    const qty = parseFloat(single[1]);
    const unit = single[2].toLowerCase();
    const total = Math.round(unit.startsWith("h") ? qty * 60 : qty);
    return total > 0 && total <= 24 * 60 ? total : null;
  }

  const plainMins = trimmed.match(/^(\d+)$/);
  if (plainMins) {
    const total = parseInt(plainMins[1], 10);
    return total > 0 && total <= 24 * 60 ? total : null;
  }

  return null;
}

export function resolveEntryCompletedAt(
  entry: Pick<
    Entry,
    | "source"
    | "type"
    | "autofocusType"
    | "durationMinutes"
    | "scheduledAt"
    | "createdAt"
  >,
  nowDate: Date = new Date(),
): {
  completedAtIso: string;
  usedDurationCap: boolean;
  anchorIso: string | null;
  anchorKind: "scheduled" | "created" | null;
} {
  const isDurationEligible =
    entry.source === "autofocus"
      ? isAutofocusDurationEligibleType(entry.autofocusType ?? "t")
      : entry.type === "task";
  const nowMs = nowDate.getTime();
  const durationMins =
    typeof entry.durationMinutes === "number" &&
    Number.isFinite(entry.durationMinutes) &&
    entry.durationMinutes > 0
      ? Math.round(entry.durationMinutes)
      : null;

  if (!isDurationEligible || !durationMins) {
    return {
      completedAtIso: nowDate.toISOString(),
      usedDurationCap: false,
      anchorIso: null,
      anchorKind: null,
    };
  }

  let anchorMs: number | null = null;
  let anchorIso: string | null = null;
  let anchorKind: "scheduled" | "created" | null = null;

  if (entry.scheduledAt) {
    const ms = new Date(entry.scheduledAt).getTime();
    if (Number.isFinite(ms)) {
      anchorMs = ms;
      anchorIso = entry.scheduledAt;
      anchorKind = "scheduled";
    }
  }
  if (anchorMs === null && entry.createdAt) {
    const ms = new Date(entry.createdAt).getTime();
    if (Number.isFinite(ms)) {
      anchorMs = ms;
      anchorIso = entry.createdAt;
      anchorKind = "created";
    }
  }

  if (anchorMs === null) {
    return {
      completedAtIso: nowDate.toISOString(),
      usedDurationCap: false,
      anchorIso: null,
      anchorKind: null,
    };
  }

  const targetMs = anchorMs + durationMins * 60_000;
  if (targetMs < nowMs) {
    return {
      completedAtIso: new Date(targetMs).toISOString(),
      usedDurationCap: true,
      anchorIso,
      anchorKind,
    };
  }

  return {
    completedAtIso: nowDate.toISOString(),
    usedDurationCap: false,
    anchorIso,
    anchorKind,
  };
}

export function resolveAutofocusCompletedAt(
  entry: Pick<
    Entry,
    "autofocusType" | "durationMinutes" | "scheduledAt" | "createdAt"
  >,
  nowDate: Date = new Date(),
): {
  completedAtIso: string;
  usedDurationCap: boolean;
  anchorIso: string | null;
  anchorKind: "scheduled" | "created" | null;
} {
  return resolveEntryCompletedAt(
    {
      source: "autofocus",
      type: "task",
      ...entry,
    },
    nowDate,
  );
}

export type AutofocusTimestampPlacement = "hidden" | "right" | "below";
export type AutofocusRowDensity = "compact" | "comfortable" | "spacious";
export type AutofocusLeftHandleMode = "numbers" | "grip" | "hidden";
export type AutofocusRowTextSize = "xs" | "sm" | "default" | "lg";
export type AutofocusDisplayScope = "main" | "archive";
export type AutofocusDisplayZone = "right" | "below";

export interface AutofocusZoneFields {
  createdAt: boolean;
  scheduledAt: boolean;
  crossedAt: boolean;
  dismissedAt: boolean;
  duration: boolean;
  promoted: boolean;
  attribution: boolean;
  tags: boolean;
  achievement: boolean;
}

export interface AutofocusTabDisplayProfile {
  rowDensity: AutofocusRowDensity;
  leftHandleMode: AutofocusLeftHandleMode;
  rowTextSize: AutofocusRowTextSize;
  showTypeTags: boolean;
  showRightIcons: boolean;
  uniformBelowHeight: boolean;
  swipeRowsEnabled: boolean;
  showChecklistBadge: boolean;
  checklistExpandedByDefault: boolean;
  showChecklistSection: boolean;
  right: AutofocusZoneFields;
  below: AutofocusZoneFields;
}

export interface AutofocusDisplaySettings {
  main: AutofocusTabDisplayProfile;
  archive: AutofocusTabDisplayProfile;
  groupArchiveByDate: boolean;
}

const AUTOFOCUS_DISPLAY_SETTINGS_V1_KEY = "kanso.autofocus.displaySettings.v1";
const AUTOFOCUS_DISPLAY_SETTINGS_KEY = "kanso.autofocus.displaySettings.v2";

export function createDefaultZoneFields(
  zone: AutofocusDisplayZone,
): AutofocusZoneFields {
  if (zone === "right") {
    return {
      createdAt: false,
      scheduledAt: true,
      crossedAt: true,
      dismissedAt: true,
      duration: true,
      promoted: false,
      attribution: false,
      tags: false,
      achievement: true,
    };
  }
  return {
    createdAt: false,
    scheduledAt: false,
    crossedAt: false,
    dismissedAt: false,
    duration: false,
    promoted: true,
    attribution: true,
    tags: true,
    achievement: false,
  };
}

export function createDefaultTabDisplayProfile(
  scope: AutofocusDisplayScope,
): AutofocusTabDisplayProfile {
  const isNarrow =
    typeof window !== "undefined" ? window.innerWidth < 640 : false;
  const right = createDefaultZoneFields("right");
  const below = createDefaultZoneFields("below");
  if (scope === "archive") {
    right.scheduledAt = false;
  }
  return {
    rowDensity: "comfortable",
    leftHandleMode: "numbers",
    rowTextSize: "default",
    showTypeTags: true,
    showRightIcons: !isNarrow,
    uniformBelowHeight: false,
    swipeRowsEnabled: true,
    showChecklistBadge: true,
    checklistExpandedByDefault: false,
    showChecklistSection: true,
    right,
    below,
  };
}

export function getDefaultAutofocusDisplaySettings(): AutofocusDisplaySettings {
  return {
    main: createDefaultTabDisplayProfile("main"),
    archive: createDefaultTabDisplayProfile("archive"),
    groupArchiveByDate: false,
  };
}

function sanitizeZoneFields(
  raw: unknown,
  fallback: AutofocusZoneFields,
): AutofocusZoneFields {
  if (!raw || typeof raw !== "object") return { ...fallback };
  const obj = raw as Partial<AutofocusZoneFields>;
  return {
    createdAt:
      typeof obj.createdAt === "boolean" ? obj.createdAt : fallback.createdAt,
    scheduledAt:
      typeof obj.scheduledAt === "boolean"
        ? obj.scheduledAt
        : fallback.scheduledAt,
    crossedAt:
      typeof obj.crossedAt === "boolean" ? obj.crossedAt : fallback.crossedAt,
    dismissedAt:
      typeof obj.dismissedAt === "boolean"
        ? obj.dismissedAt
        : fallback.dismissedAt,
    duration:
      typeof obj.duration === "boolean" ? obj.duration : fallback.duration,
    promoted:
      typeof obj.promoted === "boolean" ? obj.promoted : fallback.promoted,
    attribution:
      typeof obj.attribution === "boolean"
        ? obj.attribution
        : fallback.attribution,
    tags: typeof obj.tags === "boolean" ? obj.tags : fallback.tags,
    achievement:
      typeof obj.achievement === "boolean"
        ? obj.achievement
        : fallback.achievement,
  };
}

function sanitizeTabDisplayProfile(
  raw: unknown,
  fallback: AutofocusTabDisplayProfile,
): AutofocusTabDisplayProfile {
  if (!raw || typeof raw !== "object") {
    return {
      ...fallback,
      right: { ...fallback.right },
      below: { ...fallback.below },
    };
  }
  const obj = raw as Partial<AutofocusTabDisplayProfile>;
  return {
    rowDensity:
      obj.rowDensity === "compact" ||
      obj.rowDensity === "comfortable" ||
      obj.rowDensity === "spacious"
        ? obj.rowDensity
        : fallback.rowDensity,
    leftHandleMode:
      obj.leftHandleMode === "numbers" ||
      obj.leftHandleMode === "grip" ||
      obj.leftHandleMode === "hidden"
        ? obj.leftHandleMode
        : fallback.leftHandleMode,
    rowTextSize:
      obj.rowTextSize === "xs" ||
      obj.rowTextSize === "sm" ||
      obj.rowTextSize === "default" ||
      obj.rowTextSize === "lg"
        ? obj.rowTextSize
        : fallback.rowTextSize,
    showTypeTags:
      typeof obj.showTypeTags === "boolean"
        ? obj.showTypeTags
        : fallback.showTypeTags,
    showRightIcons:
      typeof obj.showRightIcons === "boolean"
        ? obj.showRightIcons
        : fallback.showRightIcons,
    uniformBelowHeight:
      typeof obj.uniformBelowHeight === "boolean"
        ? obj.uniformBelowHeight
        : fallback.uniformBelowHeight,
    swipeRowsEnabled:
      typeof obj.swipeRowsEnabled === "boolean"
        ? obj.swipeRowsEnabled
        : fallback.swipeRowsEnabled,
    showChecklistBadge:
      typeof obj.showChecklistBadge === "boolean"
        ? obj.showChecklistBadge
        : fallback.showChecklistBadge,
    checklistExpandedByDefault:
      typeof obj.checklistExpandedByDefault === "boolean"
        ? obj.checklistExpandedByDefault
        : fallback.checklistExpandedByDefault,
    showChecklistSection:
      typeof obj.showChecklistSection === "boolean"
        ? obj.showChecklistSection
        : fallback.showChecklistSection,
    right: sanitizeZoneFields(obj.right, fallback.right),
    below: sanitizeZoneFields(obj.below, fallback.below),
  };
}

export function hasAnyTimestampEnabled(fields: AutofocusZoneFields): boolean {
  return (
    fields.createdAt ||
    fields.scheduledAt ||
    fields.crossedAt ||
    fields.dismissedAt
  );
}

export function readAutofocusDisplaySettings(): AutofocusDisplaySettings {
  const defaults = getDefaultAutofocusDisplaySettings();
  try {
    const rawV2 = localStorage.getItem(AUTOFOCUS_DISPLAY_SETTINGS_KEY);
    if (rawV2) {
      const parsed = JSON.parse(rawV2) as Partial<AutofocusDisplaySettings> | null;
      if (parsed && typeof parsed === "object") {
        return {
          main: sanitizeTabDisplayProfile(parsed.main, defaults.main),
          archive: sanitizeTabDisplayProfile(parsed.archive, defaults.archive),
          groupArchiveByDate:
            typeof parsed.groupArchiveByDate === "boolean"
              ? parsed.groupArchiveByDate
              : defaults.groupArchiveByDate,
        };
      }
    }

    // Migrate legacy v1 settings if present
    const rawV1 = localStorage.getItem(AUTOFOCUS_DISPLAY_SETTINGS_V1_KEY);
    if (!rawV1) return defaults;
    const legacy = JSON.parse(rawV1) as {
      timestampPlacement?: AutofocusTimestampPlacement;
      showTypeTags?: boolean;
      showRightIcons?: boolean;
      rowDensity?: AutofocusRowDensity;
      groupArchiveByDate?: boolean;
    } | null;
    if (!legacy || typeof legacy !== "object") return defaults;

    const migrateProfile = (
      base: AutofocusTabDisplayProfile,
      isArchive: boolean,
    ): AutofocusTabDisplayProfile => {
      const placement = legacy.timestampPlacement ?? "right";
      const right = { ...base.right };
      const below = { ...base.below };
      if (placement === "hidden") {
        right.scheduledAt = false;
        right.crossedAt = false;
        right.dismissedAt = false;
      } else if (placement === "below") {
        right.scheduledAt = false;
        right.crossedAt = false;
        right.dismissedAt = false;
        below.scheduledAt = !isArchive;
        below.crossedAt = true;
        below.dismissedAt = true;
      }
      return {
        rowDensity:
          legacy.rowDensity === "compact" ||
          legacy.rowDensity === "comfortable" ||
          legacy.rowDensity === "spacious"
            ? legacy.rowDensity
            : base.rowDensity,
        showTypeTags:
          typeof legacy.showTypeTags === "boolean"
            ? legacy.showTypeTags
            : base.showTypeTags,
        showRightIcons:
          typeof legacy.showRightIcons === "boolean"
            ? legacy.showRightIcons
            : base.showRightIcons,
        uniformBelowHeight: placement === "below",
        swipeRowsEnabled: base.swipeRowsEnabled,
        leftHandleMode: base.leftHandleMode,
        rowTextSize: base.rowTextSize,
        showChecklistBadge: base.showChecklistBadge,
        checklistExpandedByDefault: base.checklistExpandedByDefault,
        showChecklistSection: base.showChecklistSection,
        right,
        below,
      };
    };

    return {
      main: migrateProfile(defaults.main, false),
      archive: migrateProfile(defaults.archive, true),
      groupArchiveByDate:
        typeof legacy.groupArchiveByDate === "boolean"
          ? legacy.groupArchiveByDate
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

export function canHoldTaskChecklist(entry: {
  type: string;
  source?: string | null;
  autofocusType?: AutofocusEntryType;
}): boolean {
  if (entry.type !== "task") return false;
  if (entry.source === "autofocus") {
    return (entry.autofocusType ?? "t") === "t";
  }
  return true;
}

export function canAbsorbIntoAutofocusTask(entry: {
  source?: string | null;
  completed?: boolean;
  autofocusType?: AutofocusEntryType;
}): boolean {
  if (entry.source !== "autofocus" || entry.completed) return false;
  const afType = entry.autofocusType ?? "t";
  return afType === "t" || afType === "i";
}

export function getTaskSubtaskCounts(
  subtasks?: Array<{ done: boolean; dismissed?: boolean }>,
): { total: number; done: number; dismissed: number; open: number } {
  const list = subtasks ?? [];
  let done = 0;
  let dismissed = 0;
  let open = 0;
  for (const item of list) {
    if (item.dismissed) {
      dismissed += 1;
    } else if (item.done) {
      done += 1;
    } else {
      open += 1;
    }
  }
  return { total: list.length, done, dismissed, open };
}
