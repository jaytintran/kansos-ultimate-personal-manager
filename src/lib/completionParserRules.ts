import type {
  BornCompletedCreatedAtMode,
  CompletionParserRules,
  EntryType,
  TimelineParserRules,
} from "../types";

export const DEFAULT_AUTOFOCUS_PARSER_RULES: CompletionParserRules = {
  dateTimeParserEnabled: true,
  completionEnabled: true,
  timedSuffixEnabled: true,
  untimedLowercaseEnabled: true,
  capitalizedRetainedEnabled: true,
  backcalculateTimedDuration: true,
  backcalculateUntimedDuration: false,
  autoDeriveGapDuration: false,
  createdAtMode: "explicit-start",
};

export const DEFAULT_TIMELINE_PARSER_RULES: TimelineParserRules = {
  dateTimeParserEnabled: true,
  completionEnabled: true,
  timedSuffixEnabled: true,
  untimedLowercaseEnabled: true,
  capitalizedRetainedEnabled: true,
  backcalculateTimedDuration: true,
  backcalculateUntimedDuration: true,
  autoDeriveGapDuration: false,
  createdAtMode: "explicit-start",
  allowTimeblockCompletion: false,
  mirrorCompletedToScheduledForTask: false,
};

function sanitizeCreatedAtMode(
  raw: unknown,
  fallback: BornCompletedCreatedAtMode,
): BornCompletedCreatedAtMode {
  if (
    raw === "now" ||
    raw === "explicit-start" ||
    raw === "any-start" ||
    raw === "completed-at"
  ) {
    return raw;
  }
  return fallback;
}

export function resolveAutofocusParserRules(
  raw?: Partial<CompletionParserRules>,
): CompletionParserRules {
  const d = DEFAULT_AUTOFOCUS_PARSER_RULES;
  if (!raw) return { ...d };
  return {
    dateTimeParserEnabled:
      typeof raw.dateTimeParserEnabled === "boolean"
        ? raw.dateTimeParserEnabled
        : d.dateTimeParserEnabled,
    completionEnabled:
      typeof raw.completionEnabled === "boolean"
        ? raw.completionEnabled
        : d.completionEnabled,
    timedSuffixEnabled:
      typeof raw.timedSuffixEnabled === "boolean"
        ? raw.timedSuffixEnabled
        : d.timedSuffixEnabled,
    untimedLowercaseEnabled:
      typeof raw.untimedLowercaseEnabled === "boolean"
        ? raw.untimedLowercaseEnabled
        : d.untimedLowercaseEnabled,
    capitalizedRetainedEnabled:
      typeof raw.capitalizedRetainedEnabled === "boolean"
        ? raw.capitalizedRetainedEnabled
        : d.capitalizedRetainedEnabled,
    backcalculateTimedDuration:
      typeof raw.backcalculateTimedDuration === "boolean"
        ? raw.backcalculateTimedDuration
        : d.backcalculateTimedDuration,
    backcalculateUntimedDuration:
      typeof raw.backcalculateUntimedDuration === "boolean"
        ? raw.backcalculateUntimedDuration
        : d.backcalculateUntimedDuration,
    autoDeriveGapDuration:
      typeof raw.autoDeriveGapDuration === "boolean"
        ? raw.autoDeriveGapDuration
        : d.autoDeriveGapDuration,
    createdAtMode: sanitizeCreatedAtMode(raw.createdAtMode, d.createdAtMode),
  };
}

export function resolveTimelineParserRules(
  raw?: Partial<TimelineParserRules>,
): TimelineParserRules {
  const d = DEFAULT_TIMELINE_PARSER_RULES;
  if (!raw) return { ...d };
  return {
    dateTimeParserEnabled:
      typeof raw.dateTimeParserEnabled === "boolean"
        ? raw.dateTimeParserEnabled
        : d.dateTimeParserEnabled,
    completionEnabled:
      typeof raw.completionEnabled === "boolean"
        ? raw.completionEnabled
        : d.completionEnabled,
    timedSuffixEnabled:
      typeof raw.timedSuffixEnabled === "boolean"
        ? raw.timedSuffixEnabled
        : d.timedSuffixEnabled,
    untimedLowercaseEnabled:
      typeof raw.untimedLowercaseEnabled === "boolean"
        ? raw.untimedLowercaseEnabled
        : d.untimedLowercaseEnabled,
    capitalizedRetainedEnabled:
      typeof raw.capitalizedRetainedEnabled === "boolean"
        ? raw.capitalizedRetainedEnabled
        : d.capitalizedRetainedEnabled,
    backcalculateTimedDuration:
      typeof raw.backcalculateTimedDuration === "boolean"
        ? raw.backcalculateTimedDuration
        : d.backcalculateTimedDuration,
    backcalculateUntimedDuration:
      typeof raw.backcalculateUntimedDuration === "boolean"
        ? raw.backcalculateUntimedDuration
        : d.backcalculateUntimedDuration,
    autoDeriveGapDuration:
      typeof raw.autoDeriveGapDuration === "boolean"
        ? raw.autoDeriveGapDuration
        : d.autoDeriveGapDuration,
    createdAtMode: sanitizeCreatedAtMode(raw.createdAtMode, d.createdAtMode),
    allowTimeblockCompletion:
      typeof raw.allowTimeblockCompletion === "boolean"
        ? raw.allowTimeblockCompletion
        : d.allowTimeblockCompletion,
    mirrorCompletedToScheduledForTask:
      typeof raw.mirrorCompletedToScheduledForTask === "boolean"
        ? raw.mirrorCompletedToScheduledForTask
        : d.mirrorCompletedToScheduledForTask,
  };
}

export function getTimelineCompletionTypes(
  rules: TimelineParserRules,
): EntryType[] {
  if (!rules.completionEnabled) return [];
  return rules.allowTimeblockCompletion
    ? ["task", "event", "timeblock"]
    : ["task", "event"];
}

export function areAutofocusParserRulesCustomized(
  rules: CompletionParserRules,
): boolean {
  const d = DEFAULT_AUTOFOCUS_PARSER_RULES;
  return (
    rules.dateTimeParserEnabled !== d.dateTimeParserEnabled ||
    rules.completionEnabled !== d.completionEnabled ||
    rules.timedSuffixEnabled !== d.timedSuffixEnabled ||
    rules.untimedLowercaseEnabled !== d.untimedLowercaseEnabled ||
    rules.capitalizedRetainedEnabled !== d.capitalizedRetainedEnabled ||
    rules.backcalculateTimedDuration !== d.backcalculateTimedDuration ||
    rules.backcalculateUntimedDuration !== d.backcalculateUntimedDuration ||
    rules.autoDeriveGapDuration !== d.autoDeriveGapDuration ||
    rules.createdAtMode !== d.createdAtMode
  );
}

export function areTimelineParserRulesCustomized(
  rules: TimelineParserRules,
): boolean {
  const d = DEFAULT_TIMELINE_PARSER_RULES;
  return (
    rules.dateTimeParserEnabled !== d.dateTimeParserEnabled ||
    rules.completionEnabled !== d.completionEnabled ||
    rules.timedSuffixEnabled !== d.timedSuffixEnabled ||
    rules.untimedLowercaseEnabled !== d.untimedLowercaseEnabled ||
    rules.capitalizedRetainedEnabled !== d.capitalizedRetainedEnabled ||
    rules.backcalculateTimedDuration !== d.backcalculateTimedDuration ||
    rules.backcalculateUntimedDuration !== d.backcalculateUntimedDuration ||
    rules.autoDeriveGapDuration !== d.autoDeriveGapDuration ||
    rules.createdAtMode !== d.createdAtMode ||
    rules.allowTimeblockCompletion !== d.allowTimeblockCompletion ||
    rules.mirrorCompletedToScheduledForTask !==
      d.mirrorCompletedToScheduledForTask
  );
}

export const CREATED_AT_MODE_OPTIONS: ReadonlyArray<{
  id: BornCompletedCreatedAtMode;
  label: string;
  tooltip: string;
}> = [
  {
    id: "explicit-start",
    label: "Explicit start time only",
    tooltip:
      "Uses the start time only when you typed it directly. Example: 'Sleep at 1am done at 10am' sets Created = 1:00 AM, while 'Done workout at 6pm 2h' (submitted at 7pm) keeps Created = 7:00 PM because 4:00 PM was back-calculated. Date-only inputs like 'yesterday done' also stay at now.",
  },
  {
    id: "now",
    label: "Capture time (now)",
    tooltip:
      "Always records Created as the exact moment you submit the item, regardless of any scheduled or completed times you typed.",
  },
  {
    id: "completed-at",
    label: "Completion time",
    tooltip:
      "Sets Created to match the Done/Completed timestamp (e.g., 'Call dentist done at 10am' sets Created = 10:00 AM).",
  },
  {
    id: "any-start",
    label: "Any start time (incl. back-calculated)",
    tooltip:
      "Uses the scheduled start time whenever one exists, including starts back-calculated from a duration (e.g., 'Done workout at 6pm 2h' sets Created = 4:00 PM).",
  },
];
