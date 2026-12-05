import { TimelineDisplayMode, TimelineHabitDisplayMode } from "../types";

export interface TimelineDisplayModeOption {
  id: TimelineDisplayMode;
  label: string;
  description: string;
}

export const TIMELINE_DISPLAY_MODES: TimelineDisplayModeOption[] = [
  {
    id: "default",
    label: "Default",
    description: "Spine rail and entry icons",
  },
  {
    id: "compact",
    label: "Compact",
    description: "Tight rows and small nodes",
  },
  {
    id: "flat",
    label: "Flat",
    description: "Clean rows with dividers",
  },
  {
    id: "cards",
    label: "Cards",
    description: "Clean bordered surface cards",
  },
  {
    id: "rail",
    label: "Time Rail",
    description: "Left timestamp gutter",
  },
  {
    id: "journal",
    label: "Journal",
    description: "Airy editorial prose",
  },
  {
    id: "time-of-day",
    label: "Time of Day",
    description: "Morning to Night bands",
  },
  {
    id: "minimal",
    label: "Minimal",
    description: "Single-line title and time",
  },
];

const VALID_MODES = new Set<TimelineDisplayMode>(
  TIMELINE_DISPLAY_MODES.map((m) => m.id),
);

export function normalizeTimelineDisplayMode(
  value: unknown,
): TimelineDisplayMode {
  if (typeof value === "string" && VALID_MODES.has(value as TimelineDisplayMode)) {
    return value as TimelineDisplayMode;
  }
  return "default";
}

export interface TimelineHabitDisplayModeOption {
  id: TimelineHabitDisplayMode;
  label: string;
  description: string;
}

export const TIMELINE_HABIT_DISPLAY_MODES: TimelineHabitDisplayModeOption[] = [
  {
    id: "circles",
    label: "Circles",
    description: "Icon strip with 7-day popover",
  },
  {
    id: "cards",
    label: "Compact Cards",
    description: "Compact pills cycling status on tap",
  },
  {
    id: "checklist",
    label: "Checklist Rows",
    description: "Rows with status box and streak count",
  },
  {
    id: "week-matrix",
    label: "Weekly 7-Day Matrix",
    description: "Inline 7-day dots ending on selected day",
  },
  {
    id: "split-chips",
    label: "Split Chips",
    description: "Chips with separate Check and Dismiss",
  },
  {
    id: "hidden",
    label: "Hidden",
    description: "Hide habits section in Timeline",
  },
];

const VALID_HABIT_MODES = new Set<TimelineHabitDisplayMode>(
  TIMELINE_HABIT_DISPLAY_MODES.map((m) => m.id),
);

export function normalizeTimelineHabitDisplayMode(
  value: unknown,
): TimelineHabitDisplayMode {
  if (
    typeof value === "string" &&
    VALID_HABIT_MODES.has(value as TimelineHabitDisplayMode)
  ) {
    return value as TimelineHabitDisplayMode;
  }
  return "circles";
}

export type TimeOfDayBucket = "morning" | "afternoon" | "evening" | "night";

export const TIME_OF_DAY_SECTIONS: {
  id: TimeOfDayBucket;
  label: string;
  startHour: number;
  endHour: number;
}[] = [
  { id: "morning", label: "Morning", startHour: 5, endHour: 12 },
  { id: "afternoon", label: "Afternoon", startHour: 12, endHour: 17 },
  { id: "evening", label: "Evening", startHour: 17, endHour: 21 },
  { id: "night", label: "Night", startHour: 21, endHour: 5 },
];

function formatHourBoundary(hour: number, timeFormat: "12h" | "24h"): string {
  const h = ((hour % 24) + 24) % 24;
  if (timeFormat === "24h") {
    return `${String(h).padStart(2, "0")}:00`;
  }
  const suffix = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12} ${suffix}`;
}

export function formatTimeOfDayRange(
  section: { startHour: number; endHour: number },
  timeFormat: "12h" | "24h" = "12h",
): string {
  return `${formatHourBoundary(section.startHour, timeFormat)} – ${formatHourBoundary(section.endHour, timeFormat)}`;
}

export function getTimeOfDayBucket(timestampMs: number): TimeOfDayBucket {
  const hour = new Date(timestampMs).getHours();
  if (hour >= 5 && hour < 12) return "morning";
  if (hour >= 12 && hour < 17) return "afternoon";
  if (hour >= 17 && hour < 21) return "evening";
  return "night";
}
