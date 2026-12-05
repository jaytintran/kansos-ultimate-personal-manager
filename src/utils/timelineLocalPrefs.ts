import { useCallback, useEffect, useState } from "react";
import {
  normalizeTimelineDisplayMode,
  normalizeTimelineHabitDisplayMode,
} from "../lib/timelineDisplayModes";
import type {
  TimelineContentLength,
  TimelineDisplayMode,
  TimelineHabitDisplayMode,
} from "../types";

export const TIMELINE_LOCAL_PREFS_KEY = "kanso_timeline_local_prefs_v1";
export const TIMELINE_LOCAL_PREFS_EVENT = "kanso:timeline-local-prefs-changed";
const LEGACY_HABIT_STRIP_MODE_KEY = "kanso_timeline_habit_strip_mode";

export interface TimelineLocalPrefs {
  displayMode: TimelineDisplayMode;
  contentLength: TimelineContentLength;
  habitDisplayMode: TimelineHabitDisplayMode;
}

export const DEFAULT_TIMELINE_LOCAL_PREFS: TimelineLocalPrefs = {
  displayMode: "default",
  contentLength: "4",
  habitDisplayMode: "circles",
};

const VALID_CONTENT_LENGTHS = new Set<TimelineContentLength>([
  "hidden",
  "2",
  "4",
  "6",
  "8",
  "full",
]);

export function normalizeTimelineContentLength(
  value: unknown,
): TimelineContentLength {
  if (
    typeof value === "string" &&
    VALID_CONTENT_LENGTHS.has(value as TimelineContentLength)
  ) {
    return value as TimelineContentLength;
  }
  return DEFAULT_TIMELINE_LOCAL_PREFS.contentLength;
}

function readLegacyHabitStripMode(): TimelineHabitDisplayMode {
  if (typeof localStorage === "undefined") {
    return DEFAULT_TIMELINE_LOCAL_PREFS.habitDisplayMode;
  }
  try {
    const legacy = localStorage.getItem(LEGACY_HABIT_STRIP_MODE_KEY);
    return normalizeTimelineHabitDisplayMode(legacy);
  } catch {
    return DEFAULT_TIMELINE_LOCAL_PREFS.habitDisplayMode;
  }
}

export function loadTimelineLocalPrefs(): TimelineLocalPrefs {
  if (typeof localStorage === "undefined") {
    return { ...DEFAULT_TIMELINE_LOCAL_PREFS };
  }
  try {
    const raw = localStorage.getItem(TIMELINE_LOCAL_PREFS_KEY);
    if (!raw) {
      return {
        ...DEFAULT_TIMELINE_LOCAL_PREFS,
        habitDisplayMode: readLegacyHabitStripMode(),
      };
    }
    const parsed = JSON.parse(raw) as Partial<TimelineLocalPrefs> | null;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {
        ...DEFAULT_TIMELINE_LOCAL_PREFS,
        habitDisplayMode: readLegacyHabitStripMode(),
      };
    }
    return {
      displayMode: normalizeTimelineDisplayMode(parsed.displayMode),
      contentLength: normalizeTimelineContentLength(parsed.contentLength),
      habitDisplayMode:
        parsed.habitDisplayMode !== undefined
          ? normalizeTimelineHabitDisplayMode(parsed.habitDisplayMode)
          : readLegacyHabitStripMode(),
    };
  } catch {
    return { ...DEFAULT_TIMELINE_LOCAL_PREFS };
  }
}

export function setTimelineLocalPrefs(
  patch: Partial<TimelineLocalPrefs>,
): TimelineLocalPrefs {
  const current = loadTimelineLocalPrefs();
  const next: TimelineLocalPrefs = {
    displayMode:
      patch.displayMode !== undefined
        ? normalizeTimelineDisplayMode(patch.displayMode)
        : current.displayMode,
    contentLength:
      patch.contentLength !== undefined
        ? normalizeTimelineContentLength(patch.contentLength)
        : current.contentLength,
    habitDisplayMode:
      patch.habitDisplayMode !== undefined
        ? normalizeTimelineHabitDisplayMode(patch.habitDisplayMode)
        : current.habitDisplayMode,
  };
  if (typeof localStorage !== "undefined") {
    try {
      localStorage.setItem(TIMELINE_LOCAL_PREFS_KEY, JSON.stringify(next));
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent(TIMELINE_LOCAL_PREFS_EVENT));
      }
    } catch {
      // Ignore storage quota/private mode errors
    }
  }
  return next;
}

export function useTimelineLocalPrefs(): [
  TimelineLocalPrefs,
  (patch: Partial<TimelineLocalPrefs>) => void,
] {
  const [prefs, setPrefs] = useState<TimelineLocalPrefs>(loadTimelineLocalPrefs);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const refresh = () => setPrefs(loadTimelineLocalPrefs());
    window.addEventListener(TIMELINE_LOCAL_PREFS_EVENT, refresh);
    const onStorage = (e: StorageEvent) => {
      if (e.key === null || e.key === TIMELINE_LOCAL_PREFS_KEY) {
        refresh();
      }
    };
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(TIMELINE_LOCAL_PREFS_EVENT, refresh);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  const updatePrefs = useCallback((patch: Partial<TimelineLocalPrefs>) => {
    const next = setTimelineLocalPrefs(patch);
    setPrefs(next);
  }, []);

  return [prefs, updatePrefs];
}
