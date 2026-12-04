import { TimelineDisplayMode } from "../types";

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

export type TimeOfDayBucket = "morning" | "afternoon" | "evening" | "night";

export const TIME_OF_DAY_SECTIONS: {
  id: TimeOfDayBucket;
  label: string;
}[] = [
  { id: "morning", label: "Morning" },
  { id: "afternoon", label: "Afternoon" },
  { id: "evening", label: "Evening" },
  { id: "night", label: "Night" },
];

export function getTimeOfDayBucket(timestampMs: number): TimeOfDayBucket {
  const hour = new Date(timestampMs).getHours();
  if (hour >= 5 && hour < 12) return "morning";
  if (hour >= 12 && hour < 17) return "afternoon";
  if (hour >= 17 && hour < 21) return "evening";
  return "night";
}
