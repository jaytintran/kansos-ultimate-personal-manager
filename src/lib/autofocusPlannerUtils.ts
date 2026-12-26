import type { Entry } from "../types";
import { toLocalDateKey } from "../utils/date";

export type AutofocusPlannerTab = "day" | "days";

export type AutofocusPlannerBlockStyle =
  | "crisp-card"
  | "soft-tint"
  | "outlined-ticket"
  | "solid-accent"
  | "left-dot";

export type AutofocusPlannerNoDurationStyle =
  | "time-pin"
  | "guide-line"
  | "notched-ticket"
  | "hollow-dashed"
  | "bookmark-ribbon";

export const PLANNER_BLOCK_STYLE_OPTIONS: ReadonlyArray<{
  id: AutofocusPlannerBlockStyle;
  label: string;
  hint: string;
}> = [
  { id: "crisp-card", label: "Crisp flat card", hint: "Clean fill + left bar" },
  { id: "soft-tint", label: "Minimal soft tint", hint: "Rounded Ellie-style pill" },
  { id: "outlined-ticket", label: "Outlined ticket", hint: "Hairline border, airy fill" },
  { id: "solid-accent", label: "Solid accent block", hint: "Bold high-contrast bar" },
  { id: "left-dot", label: "Left-dot row", hint: "Ultra-minimal stem & dot" },
];

export const PLANNER_NO_DURATION_STYLE_OPTIONS: ReadonlyArray<{
  id: AutofocusPlannerNoDurationStyle;
  label: string;
  hint: string;
}> = [
  { id: "time-pin", label: "Time-pin tag", hint: "Dot + compact pill on line" },
  { id: "guide-line", label: "Guide-line marker", hint: "Full-width line + time pill" },
  { id: "notched-ticket", label: "Notched ticket", hint: "Ticket edge + Any length" },
  { id: "hollow-dashed", label: "Hollow dashed", hint: "Empty dashed outline" },
  { id: "bookmark-ribbon", label: "Bookmark ribbon", hint: "Slim folded start marker" },
];

const VALID_BLOCK_STYLES = new Set<AutofocusPlannerBlockStyle>(
  PLANNER_BLOCK_STYLE_OPTIONS.map((o) => o.id),
);
const VALID_NO_DURATION_STYLES = new Set<AutofocusPlannerNoDurationStyle>(
  PLANNER_NO_DURATION_STYLE_OPTIONS.map((o) => o.id),
);

export interface AutofocusPlannerPrefs {
  open: boolean;
  width: number;
  tab: AutofocusPlannerTab;
  blockStyle: AutofocusPlannerBlockStyle;
  noDurationStyle: AutofocusPlannerNoDurationStyle;
  showCompleted: boolean;
}

const PLANNER_PREFS_KEY = "kanso:autofocus-planner-prefs-v1";
export const PLANNER_MIN_WIDTH = 280;
export const PLANNER_MAX_WIDTH = 560;
export const PLANNER_DEFAULT_WIDTH = 344;
export const PLANNER_SNAP_MINUTES = 15;
export const PLANNER_TOTAL_MINUTES = 24 * 60;
/** Pixel height per 15-minute slot on the 24h Day rail (48px per hour → 1152px total) */
export const PLANNER_SLOT_HEIGHT_PX = 12;
export const PLANNER_MINUTE_PX = PLANNER_SLOT_HEIGHT_PX / PLANNER_SNAP_MINUTES;
export const PLANNER_RAIL_HEIGHT_PX =
  PLANNER_TOTAL_MINUTES * PLANNER_MINUTE_PX;

export function readAutofocusPlannerPrefs(): AutofocusPlannerPrefs {
  const fallback: AutofocusPlannerPrefs = {
    open: false,
    width: PLANNER_DEFAULT_WIDTH,
    tab: "day",
    blockStyle: "crisp-card",
    noDurationStyle: "time-pin",
    showCompleted: true,
  };
  if (typeof localStorage === "undefined") return fallback;
  try {
    const raw = localStorage.getItem(PLANNER_PREFS_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<AutofocusPlannerPrefs>;
    const w =
      typeof parsed.width === "number" && Number.isFinite(parsed.width)
        ? Math.max(PLANNER_MIN_WIDTH, Math.min(PLANNER_MAX_WIDTH, Math.round(parsed.width)))
        : PLANNER_DEFAULT_WIDTH;
    const blockStyle =
      parsed.blockStyle && VALID_BLOCK_STYLES.has(parsed.blockStyle)
        ? parsed.blockStyle
        : fallback.blockStyle;
    const noDurationStyle =
      parsed.noDurationStyle && VALID_NO_DURATION_STYLES.has(parsed.noDurationStyle)
        ? parsed.noDurationStyle
        : fallback.noDurationStyle;
    return {
      open: Boolean(parsed.open),
      width: w,
      tab: parsed.tab === "days" ? "days" : "day",
      blockStyle,
      noDurationStyle,
      showCompleted:
        typeof parsed.showCompleted === "boolean" ? parsed.showCompleted : true,
    };
  } catch {
    return fallback;
  }
}

export function saveAutofocusPlannerPrefs(prefs: AutofocusPlannerPrefs): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(PLANNER_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage errors
  }
}

export function parseDateKeyLocal(dateKey: string): Date {
  const [y, m, d] = dateKey.split("-").map((n) => parseInt(n, 10));
  return new Date(y || 2026, (m || 1) - 1, d || 1, 0, 0, 0, 0);
}

export function addDaysToDateKey(dateKey: string, deltaDays: number): string {
  const dt = parseDateKeyLocal(dateKey);
  dt.setDate(dt.getDate() + deltaDays);
  return toLocalDateKey(dt);
}

/** Format strictly as "<Weekday> <DD/MM>" (e.g., "Saturday 26/12") */
export function formatPlannerDayHeading(dateKey: string): string {
  const dt = parseDateKeyLocal(dateKey);
  const weekday = dt.toLocaleDateString(undefined, { weekday: "long" });
  const dd = String(dt.getDate()).padStart(2, "0");
  const mm = String(dt.getMonth() + 1).padStart(2, "0");
  return `${weekday} ${dd}/${mm}`;
}

export function makeLocalDateTimeIso(dateKey: string, totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(PLANNER_TOTAL_MINUTES - 1, Math.round(totalMinutes)));
  const dt = parseDateKeyLocal(dateKey);
  dt.setHours(Math.floor(clamped / 60), clamped % 60, 0, 0);
  return dt.toISOString();
}

export function makeAllDayDateIso(dateKey: string): string {
  const dt = parseDateKeyLocal(dateKey);
  dt.setHours(0, 0, 0, 0);
  return dt.toISOString();
}

export function snapMinutes(rawMinutes: number, snap = PLANNER_SNAP_MINUTES): number {
  return Math.max(
    0,
    Math.min(PLANNER_TOTAL_MINUTES - snap, Math.round(rawMinutes / snap) * snap),
  );
}

export function getIsoMinutesInDay(iso: string): number {
  const dt = new Date(iso);
  if (!Number.isFinite(dt.getTime())) return 0;
  return dt.getHours() * 60 + dt.getMinutes();
}

export function formatMinutesLabel(
  minutes: number,
  timeFormat: "12h" | "24h" = "24h",
): string {
  const clamped = Math.max(0, Math.min(PLANNER_TOTAL_MINUTES, Math.round(minutes)));
  const h = Math.floor(clamped / 60) % 24;
  const m = clamped % 60;
  if (timeFormat === "24h") {
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
  }
  const suffix = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${suffix}`;
}

export function isEntryAllDayScheduled(entry: Entry): boolean {
  return Boolean(entry.scheduledAt && entry.scheduledAllDay);
}

export function getEntryScheduledDayKey(entry: Entry): string | null {
  if (!entry.scheduledAt) return null;
  const dt = new Date(entry.scheduledAt);
  if (!Number.isFinite(dt.getTime())) return null;
  return toLocalDateKey(dt);
}

export function getEntryDurationMinutes(entry: Entry): number | null {
  if (typeof entry.durationMinutes === "number" && entry.durationMinutes > 0) {
    return Math.round(entry.durationMinutes);
  }
  if (entry.scheduledAt && entry.endAt) {
    const startMs = new Date(entry.scheduledAt).getTime();
    const endMs = new Date(entry.endAt).getTime();
    if (Number.isFinite(startMs) && Number.isFinite(endMs) && endMs > startMs) {
      return Math.round((endMs - startMs) / 60000);
    }
  }
  return null;
}

export interface PlannerTimedBlock {
  entry: Entry;
  startMin: number;
  endMin: number;
  hasDuration: boolean;
  /** Layout span in minutes (no-duration markers still reserve 26m visually for hit-testing) */
  layoutEndMin: number;
  col: number;
  totalCols: number;
}

/** Side-by-side column overlap layout for timed blocks & open-ended no-duration markers */
export function computeDayRailLayout(entries: Entry[]): PlannerTimedBlock[] {
  const raw = entries
    .filter((e) => Boolean(e.scheduledAt && !e.scheduledAllDay))
    .map((entry) => {
      const startMin = getIsoMinutesInDay(entry.scheduledAt!);
      const dur = getEntryDurationMinutes(entry);
      const hasDuration = dur !== null && dur > 0;
      const actualEnd = hasDuration
        ? Math.min(PLANNER_TOTAL_MINUTES, startMin + Math.max(PLANNER_SNAP_MINUTES, dur!))
        : startMin;
      const layoutEndMin = hasDuration
        ? Math.max(actualEnd, startMin + 22)
        : Math.min(PLANNER_TOTAL_MINUTES, startMin + 28);
      return {
        entry,
        startMin,
        endMin: actualEnd,
        hasDuration,
        layoutEndMin,
        col: 0,
        totalCols: 1,
      };
    })
    .sort((a, b) => a.startMin - b.startMin || b.layoutEndMin - a.layoutEndMin);

  if (raw.length === 0) return raw;

  // Partition into overlap clusters
  let cluster: PlannerTimedBlock[] = [];
  let clusterEnd = -1;

  const flushCluster = () => {
    if (cluster.length === 0) return;
    const colEnds: number[] = [];
    for (const item of cluster) {
      let placed = -1;
      for (let c = 0; c < colEnds.length; c++) {
        if (colEnds[c] <= item.startMin) {
          placed = c;
          break;
        }
      }
      if (placed === -1) {
        placed = colEnds.length;
        colEnds.push(item.layoutEndMin);
      } else {
        colEnds[placed] = item.layoutEndMin;
      }
      item.col = placed;
    }
    const maxCols = Math.max(1, colEnds.length);
    for (const item of cluster) {
      item.totalCols = maxCols;
    }
    cluster = [];
    clusterEnd = -1;
  };

  for (const item of raw) {
    if (cluster.length === 0 || item.startMin < clusterEnd) {
      cluster.push(item);
      clusterEnd = Math.max(clusterEnd, item.layoutEndMin);
    } else {
      flushCluster();
      cluster.push(item);
      clusterEnd = item.layoutEndMin;
    }
  }
  flushCluster();
  return raw;
}

export function isAutofocusEntryEligibleForPlanner(entry: Entry | null | undefined): boolean {
  if (!entry) return false;
  if (entry.archived || entry.completed) return false;
  if (entry.source === "autofocus") {
    return (entry.autofocusType ?? "t") === "t";
  }
  return entry.type === "task" || entry.type === "timeblock" || entry.type === "event";
}
