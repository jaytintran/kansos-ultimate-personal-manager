import { BornCompletedCreatedAtMode, EntryType } from '../types';
import { formatShortDate, formatTime, parseLocalDateKey, toLocalDateKey } from './date';

export interface NlpTokenBadge {
  kind: 'type' | 'date' | 'time' | 'range' | 'duration' | 'tag' | 'done' | 'created';
  label: string;
}

export interface NlpParseResult {
  raw: string;
  cleanTitle: string;
  detectedType: EntryType | null;
  tags: string[];
  scheduledAt: string | null;
  endAt: string | null;
  durationMinutes: number | null;
  completed: boolean;
  completedAt: string | null;
  suggestedCreatedAt: string | null;
  hasExplicitCompletionTime: boolean;
  titleIsEmpty: boolean;
  hasExplicitDate: boolean;
  hasExplicitTime: boolean;
  hasTimeRange: boolean;
  resolvedDateKey: string | null;
  matchedPhrases: string[];
  tokens: NlpTokenBadge[];
  previewLabel: string | null;
}

const WEEKDAYS: Record<string, number> = {
  sunday: 0,
  sun: 0,
  monday: 1,
  mon: 1,
  tuesday: 2,
  tue: 2,
  tues: 2,
  wednesday: 3,
  wed: 3,
  thursday: 4,
  thu: 4,
  thur: 4,
  thurs: 4,
  friday: 5,
  fri: 5,
  saturday: 6,
  sat: 6,
};

const MONTHS: Record<string, number> = {
  january: 0,
  jan: 0,
  february: 1,
  feb: 1,
  march: 2,
  mar: 2,
  april: 3,
  apr: 3,
  may: 4,
  june: 5,
  jun: 5,
  july: 6,
  jul: 6,
  august: 7,
  aug: 7,
  september: 8,
  sept: 8,
  sep: 8,
  october: 9,
  oct: 9,
  november: 10,
  nov: 10,
  december: 11,
  dec: 11,
};

const MONTH_PATTERN =
  'january|jan|february|feb|march|mar|april|apr|may|june|jun|july|jul|august|aug|september|sept|sep|october|oct|november|nov|december|dec';

const TYPE_FLAGS: Record<string, EntryType> = {
  '/task': 'task',
  '/log': 'log',
  '/note': 'note',
  '/event': 'event',
  '/timeblock': 'timeblock',
  '/block': 'timeblock',
};

function parseClockToken(
  hourStr: string,
  minuteStr: string | undefined,
  meridiem: string | undefined
): { hours: number; minutes: number } | null {
  let hours = parseInt(hourStr, 10);
  const minutes = minuteStr ? parseInt(minuteStr, 10) : 0;
  if (Number.isNaN(hours) || Number.isNaN(minutes) || minutes < 0 || minutes > 59) {
    return null;
  }
  if (meridiem) {
    const m = meridiem.toLowerCase();
    if (hours < 1 || hours > 12) return null;
    if (m === 'pm' && hours !== 12) hours += 12;
    if (m === 'am' && hours === 12) hours = 0;
  } else {
    if (hours < 0 || hours > 23) return null;
  }
  return { hours, minutes };
}

function resolveCalendarDate(
  day: number,
  monthIndex: number,
  explicitYear: number | undefined,
  todayMidnight: Date
): Date | null {
  if (monthIndex < 0 || monthIndex > 11 || day < 1 || day > 31) return null;

  let year = explicitYear ?? todayMidnight.getFullYear();
  if (year < 100) year += 2000;

  const candidate = new Date(year, monthIndex, day, 0, 0, 0, 0);
  if (candidate.getMonth() !== monthIndex || candidate.getDate() !== day) {
    return null;
  }

  if (explicitYear === undefined && candidate.getTime() < todayMidnight.getTime()) {
    const nextYearCandidate = new Date(year + 1, monthIndex, day, 0, 0, 0, 0);
    if (nextYearCandidate.getMonth() === monthIndex && nextYearCandidate.getDate() === day) {
      return nextYearCandidate;
    }
  }

  return candidate;
}

function addMonthsClamped(base: Date, monthsToAdd: number): Date {
  const targetYear = base.getFullYear();
  const targetMonth = base.getMonth() + monthsToAdd;
  const maxDay = new Date(targetYear, targetMonth + 1, 0).getDate();
  const clampedDay = Math.min(base.getDate(), maxDay);
  return new Date(targetYear, targetMonth, clampedDay, 0, 0, 0, 0);
}

/**
 * Deterministic natural-language parser for all Kanso input bars.
 * Recognizes:
 * - Type flags: /task, /log, /note, /event, /timeblock
 * - Hashtags: #tag
 * - Times: at 3pm, at 3:30pm, 9:00am, at 14:00, at noon, at midnight, at 1pm30
 * - Relative durations: in 30 mins, in 2 hours, in 3 weeks
 * - Dates: today, tonight, tomorrow, in 2 days, next monday, this friday, 15/11, Nov 15
 * - Time blocks & durations: from 1pm to 3pm, from 1pm30 to 2pm, for 2h30m, ~2h, 2h, 30m, 15m, <from 1pm to 3pm>
 */
export function extractUrlFromListInput(input: string): {
  url: string | null;
  strippedText: string;
  fallbackTitle: string | null;
} {
  const urlMatch = input.match(/(?:https?:\/\/|www\.)[^\s<>()]+/i);
  if (!urlMatch) {
    return { url: null, strippedText: input, fallbackTitle: null };
  }
  const rawToken = urlMatch[0].replace(/[.,;!?)]+$/, "");
  const normalized = /^www\./i.test(rawToken)
    ? `https://${rawToken}`
    : rawToken;
  try {
    const parsedUrl = new URL(normalized);
    if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") {
      return { url: null, strippedText: input, fallbackTitle: null };
    }
    const strippedText = input
      .replace(urlMatch[0], " ")
      .replace(/\s{2,}/g, " ")
      .trim();
    const host = parsedUrl.hostname.replace(/^www\./i, "");
    const path =
      parsedUrl.pathname && parsedUrl.pathname !== "/"
        ? parsedUrl.pathname.replace(/\/$/, "")
        : "";
    const shortPath = path.length > 28 ? `${path.slice(0, 26)}…` : path;
    return {
      url: parsedUrl.toString(),
      strippedText,
      fallbackTitle: `${host}${shortPath}`,
    };
  } catch {
    return { url: null, strippedText: input, fallbackTitle: null };
  }
}

export function parseNlpInput(
  input: string,
  baseDateKey?: string,
  timeFormat: '12h' | '24h' = '12h',
  options?: {
    disableDateTime?: boolean;
    disableDuration?: boolean;
    enableCompletion?: boolean;
    enableTimedCompletion?: boolean;
    enableUntimedLowercaseCompletion?: boolean;
    enableCapitalizedRetainedCompletion?: boolean;
    backcalculateDurationFromTimedDone?: boolean;
    backcalculateDurationFromUntimedDone?: boolean;
    autoDeriveGapDuration?: boolean;
    createdAtMode?: BornCompletedCreatedAtMode;
  }
): NlpParseResult {
  const raw = input;
  if (!input.trim()) {
    return {
      raw,
      cleanTitle: '',
      detectedType: null,
      tags: [],
      scheduledAt: null,
      endAt: null,
      durationMinutes: null,
      completed: false,
      completedAt: null,
      suggestedCreatedAt: null,
      hasExplicitCompletionTime: false,
      titleIsEmpty: true,
      hasExplicitDate: false,
      hasExplicitTime: false,
      hasTimeRange: false,
      resolvedDateKey: null,
      matchedPhrases: [],
      tokens: [],
      previewLabel: null,
    };
  }

  let working = input;
  const matchedPhrases: string[] = [];
  const tokens: NlpTokenBadge[] = [];
  let detectedType: EntryType | null = null;
  const tags: string[] = [];

  // 0a. Type flags: /task, /log, /note, /event, /timeblock
  const typeFlagRe = /(?:^|\s)(\/(?:task|log|note|event|timeblock|block))(?=\s|$)/i;
  const typeMatch = working.match(typeFlagRe);
  if (typeMatch) {
    const flag = typeMatch[1].toLowerCase();
    detectedType = TYPE_FLAGS[flag] ?? null;
    if (detectedType) {
      matchedPhrases.push(typeMatch[1]);
      tokens.push({ kind: 'type', label: detectedType === 'timeblock' ? 'Time Block' : detectedType });
      working = working.replace(typeMatch[0], ' ');
    }
  }

  // 0b. Hashtags: #tag
  const tagRe = /(?:^|\s)#([a-zA-Z0-9_-]+)/g;
  working = working.replace(tagRe, (full, tagName: string) => {
    const clean = tagName.toLowerCase();
    if (!tags.includes(clean)) {
      tags.push(clean);
      tokens.push({ kind: 'tag', label: `#${clean}` });
    }
    matchedPhrases.push(`#${tagName}`);
    return ' ';
  });

  // 0c. Unwrap bracket time-block syntax: <from 1pm to 3pm>
  if (!options?.disableDateTime) {
    working = working.replace(/<\s*(from\s+[^>]+)\s*>/gi, ' $1 ');
  }

  const now = new Date();
  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  const baseDate = baseDateKey ? parseLocalDateKey(baseDateKey) : new Date(todayMidnight);
  let targetDate = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate());
  let hasExplicitDay = false;
  let startClock: { hours: number; minutes: number } | null = null;
  let endClock: { hours: number; minutes: number } | null = null;
  let durationMinutes: number | null = null;
  let isCompleted = false;
  let completedClock: { hours: number; minutes: number } | null = null;
  let hasExplicitCompletionTime = false;
  let retainedLeadingCompletion = false;
  let blockedTrailingTimedDone = false;

  if (!options?.disableDateTime) {

  // 1. Relative time offset: "in 30m", "in 2h", "in 45 mins", "in 1.5 hours"
  const relativeTimeRe =
    /\bin\s+(\d+(?:\.\d+)?)\s*(m|min|mins|minute|minutes|h|hr|hrs|hour|hours)\b/i;
  const relTimeMatch = working.match(relativeTimeRe);
  if (relTimeMatch) {
    const qty = parseFloat(relTimeMatch[1]);
    const unit = relTimeMatch[2].toLowerCase();
    const offsetMs = unit.startsWith('h') ? qty * 60 * 60 * 1000 : qty * 60 * 1000;
    const future = new Date(now.getTime() + offsetMs);
    targetDate = new Date(future.getFullYear(), future.getMonth(), future.getDate());
    startClock = { hours: future.getHours(), minutes: future.getMinutes() };
    hasExplicitDay = true;
    matchedPhrases.push(relTimeMatch[0]);
    working = working.replace(relTimeMatch[0], ' ');
  }

  // 2. Date expressions (run if relative time wasn't matched)
  if (!relTimeMatch) {
    // 2a. Relative multi-day/week/month offset: "in 3 days", "in 2 weeks", "in 1 month"
    const relDateRe = /\bin\s+(\d+)\s*(d|day|days|w|wk|wks|week|weeks|mo|mos|month|months)\b/i;
    const relDateMatch = working.match(relDateRe);
    if (relDateMatch) {
      const qty = parseInt(relDateMatch[1], 10);
      const unit = relDateMatch[2].toLowerCase();
      if (unit.startsWith('mo')) {
        targetDate = addMonthsClamped(todayMidnight, qty);
      } else if (unit.startsWith('w')) {
        const d = new Date(todayMidnight);
        d.setDate(d.getDate() + qty * 7);
        targetDate = d;
      } else {
        const d = new Date(todayMidnight);
        d.setDate(d.getDate() + qty);
        targetDate = d;
      }
      hasExplicitDay = true;
      matchedPhrases.push(relDateMatch[0]);
      working = working.replace(relDateMatch[0], ' ');
    }

    // 2b. "next week" / "next month"
    if (!hasExplicitDay) {
      const nextPeriodRe = /\bnext\s+(week|month)\b/i;
      const periodMatch = working.match(nextPeriodRe);
      if (periodMatch) {
        const unit = periodMatch[1].toLowerCase();
        if (unit === 'week') {
          const d = new Date(todayMidnight);
          d.setDate(d.getDate() + 7);
          targetDate = d;
        } else {
          targetDate = addMonthsClamped(todayMidnight, 1);
        }
        hasExplicitDay = true;
        matchedPhrases.push(periodMatch[0]);
        working = working.replace(periodMatch[0], ' ');
      }
    }

    // 2c. Numeric DD/MM(/YYYY): "15/11", "on 22/11", "05/12/2026"
    if (!hasExplicitDay) {
      const ddmmyyyyRe = /\b(?:on\s+)?(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/i;
      const slashMatch = working.match(ddmmyyyyRe);
      if (slashMatch) {
        const day = parseInt(slashMatch[1], 10);
        const month = parseInt(slashMatch[2], 10) - 1;
        const explicitYear = slashMatch[3] ? parseInt(slashMatch[3], 10) : undefined;
        const resolved = resolveCalendarDate(day, month, explicitYear, todayMidnight);
        if (resolved) {
          targetDate = resolved;
          hasExplicitDay = true;
          matchedPhrases.push(slashMatch[0]);
          working = working.replace(slashMatch[0], ' ');
        }
      }
    }

    // 2d. Day + Month: "15 Nov", "23rd Dec"
    if (!hasExplicitDay) {
      const dayMonthRe = new RegExp(
        `\\b(?:on\\s+)?(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?(${MONTH_PATTERN})(?:[\\s,]+(\\d{4}))?\\b`,
        'i'
      );
      const dmMatch = working.match(dayMonthRe);
      if (dmMatch) {
        const day = parseInt(dmMatch[1], 10);
        const monthIndex = MONTHS[dmMatch[2].toLowerCase()];
        const explicitYear = dmMatch[3] ? parseInt(dmMatch[3], 10) : undefined;
        const resolved = resolveCalendarDate(day, monthIndex, explicitYear, todayMidnight);
        if (resolved) {
          targetDate = resolved;
          hasExplicitDay = true;
          matchedPhrases.push(dmMatch[0]);
          working = working.replace(dmMatch[0], ' ');
        }
      }
    }

    // 2e. Month + Day: "Nov 15", "December 23rd"
    if (!hasExplicitDay) {
      const monthDayRe = new RegExp(
        `\\b(?:on\\s+)?(${MONTH_PATTERN})\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:[\\s,]+(\\d{4}))?\\b`,
        'i'
      );
      const mdMatch = working.match(monthDayRe);
      if (mdMatch) {
        const monthIndex = MONTHS[mdMatch[1].toLowerCase()];
        const day = parseInt(mdMatch[2], 10);
        const explicitYear = mdMatch[3] ? parseInt(mdMatch[3], 10) : undefined;
        const resolved = resolveCalendarDate(day, monthIndex, explicitYear, todayMidnight);
        if (resolved) {
          targetDate = resolved;
          hasExplicitDay = true;
          matchedPhrases.push(mdMatch[0]);
          working = working.replace(mdMatch[0], ' ');
        }
      }
    }

    // 2f. Day keywords: "tonight", "tomorrow", "tmr", "yesterday", "today"
    if (!hasExplicitDay) {
      const dayKeywordRe = /\b(tonight|tomorrow|tmr|yesterday|today)\b/i;
      const dayMatch = working.match(dayKeywordRe);
      if (dayMatch) {
        const token = dayMatch[1].toLowerCase();
        const d = new Date(todayMidnight);
        if (token === 'tomorrow' || token === 'tmr') d.setDate(d.getDate() + 1);
        if (token === 'yesterday') d.setDate(d.getDate() - 1);
        if (token === 'tonight' && !startClock) {
          startClock = { hours: 20, minutes: 0 };
        }
        targetDate = d;
        hasExplicitDay = true;
        matchedPhrases.push(dayMatch[0]);
        working = working.replace(dayMatch[0], ' ');
      }
    }

    // 2g. Weekday keywords: "next monday", "this friday", "on thu"
    if (!hasExplicitDay) {
      const weekdayRe =
        /\b(next|this|on)\s+(sunday|sun|monday|mon|tuesday|tues|tue|wednesday|wed|thursday|thurs|thur|thu|friday|fri|saturday|sat)\b/i;
      const wdMatch = working.match(weekdayRe);
      if (wdMatch) {
        const prefix = wdMatch[1].toLowerCase();
        const wanted = WEEKDAYS[wdMatch[2].toLowerCase()];
        const d = new Date(todayMidnight);
        let diff = (wanted - d.getDay() + 7) % 7;
        if (prefix === 'next') {
          diff = diff === 0 ? 7 : diff;
        } else if (prefix === 'on' && diff === 0) {
          diff = 7;
        }
        d.setDate(d.getDate() + diff);
        targetDate = d;
        hasExplicitDay = true;
        matchedPhrases.push(wdMatch[0]);
        working = working.replace(wdMatch[0], ' ');
      }
    }
  }

  // 2.5. Opt-in timed completion phrase:
  // "done at 3pm", "completed at 14:00", "finished at noon", "done yesterday at 3pm"
  // Runs after date extraction (so dates before/inside/after combine with targetDate)
  // and before normal time/range extraction (so remaining "at 2pm" or "from 2pm to 4pm" sets scheduledAt/endAt).
  if (options?.enableCompletion && options?.enableTimedCompletion !== false) {
    const timedDoneRe =
      /\b(?:done|completed|finished)\s+at\s+(?:(noon|midnight)|(\d{1,2})(?::(\d{2}))?\s*(am|pm)?(\d{2})?)\b/i;
    const timedDoneMatch = working.match(timedDoneRe);
    if (timedDoneMatch) {
      const namedWord = timedDoneMatch[1]?.toLowerCase();
      let parsedCompleted: { hours: number; minutes: number } | null = null;
      if (namedWord) {
        parsedCompleted =
          namedWord === 'noon' ? { hours: 12, minutes: 0 } : { hours: 0, minutes: 0 };
      } else if (timedDoneMatch[3] || timedDoneMatch[4]) {
        const mins = timedDoneMatch[3] || (timedDoneMatch[4] ? timedDoneMatch[5] : undefined);
        parsedCompleted = parseClockToken(timedDoneMatch[2], mins, timedDoneMatch[4]);
      }
      if (parsedCompleted) {
        isCompleted = true;
        completedClock = parsedCompleted;
        hasExplicitCompletionTime = true;
        matchedPhrases.push(timedDoneMatch[0]);
        working = working.replace(timedDoneMatch[0], ' ');
      }
    }
  } else if (options?.enableCompletion && options?.enableTimedCompletion === false) {
    // Prevent "Read ch 3 done at 4pm" from losing "at 4pm" in step 4b and then
    // falsely triggering the trailing untimed "done" rule in step 6.5.
    blockedTrailingTimedDone =
      /\b(?:done|completed|finished)\s+at\s+(?:noon|midnight|\d{1,2}(?::\d{2})?\s*(?:am|pm)?\d{0,2})[.,]?\s*$/i.test(
        working,
      );
  }

  // 2.5b. Case-sensitive leading "Done ...", "Completed ...", "Finished ..." (when Date/Time is enabled)
  if (
    options?.enableCompletion &&
    options?.enableCapitalizedRetainedCompletion !== false
  ) {
    const retainedLeadingRe = /^(?:Done|Completed|Finished)(?::\s*|\s+)(?=\S)/;
    if (retainedLeadingRe.test(working.trimStart())) {
      retainedLeadingCompletion = true;
      isCompleted = true;
      const m = working.trimStart().match(retainedLeadingRe);
      if (m) {
        matchedPhrases.push(m[0].trim());
      }
    }
  }

  // 3. Time range including 1pm30 form:
  // "from 1pm to 3pm", "from 1pm30 to 2pm", "from 8:30am to 10:45am", "2pm-3:30pm", "14:00 - 15:30"
  if (!startClock) {
    const rangeRe =
      /(?:\bfrom\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)?(\d{2})?\s*(?:to|-|–)\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)?(\d{2})?\b/i;
    const rangeMatch = working.match(rangeRe);
    if (
      rangeMatch &&
      (rangeMatch[3] || rangeMatch[7] || rangeMatch[2] || rangeMatch[6])
    ) {
      const startMeridiem = rangeMatch[3] || rangeMatch[7];
      const endMeridiem = rangeMatch[7] || rangeMatch[3];
      const startMin = rangeMatch[2] || (rangeMatch[3] ? rangeMatch[4] : undefined);
      const endMin = rangeMatch[6] || (rangeMatch[7] ? rangeMatch[8] : undefined);
      const parsedStart = parseClockToken(rangeMatch[1], startMin, startMeridiem);
      const parsedEnd = parseClockToken(rangeMatch[5], endMin, endMeridiem);
      if (parsedStart && parsedEnd) {
        startClock = parsedStart;
        endClock = parsedEnd;
        matchedPhrases.push(rangeMatch[0]);
        working = working.replace(rangeMatch[0], ' ');
      }
    }
  }

  // 4a. "at noon" / "at midnight" / standalone "noon" / "midnight"
  if (!startClock) {
    const namedClockRe = /\b(?:at\s+)?(noon|midnight)\b/i;
    const namedMatch = working.match(namedClockRe);
    if (namedMatch) {
      const word = namedMatch[1].toLowerCase();
      startClock = word === 'noon' ? { hours: 12, minutes: 0 } : { hours: 0, minutes: 0 };
      matchedPhrases.push(namedMatch[0]);
      working = working.replace(namedMatch[0], ' ');
    }
  }

  // 4b. Explicit "at <time>" or "@ <time>" including "at 1pm30"
  if (!startClock) {
    const atTimeRe = /(?:\bat\s+|@\s*)(\d{1,2})(?::(\d{2}))?\s*(am|pm)?(\d{2})?\b/i;
    const atMatch = working.match(atTimeRe);
    if (atMatch && (atMatch[3] || atMatch[2])) {
      const mins = atMatch[2] || (atMatch[3] ? atMatch[4] : undefined);
      const parsed = parseClockToken(atMatch[1], mins, atMatch[3]);
      if (parsed) {
        startClock = parsed;
        matchedPhrases.push(atMatch[0]);
        working = working.replace(atMatch[0], ' ');
      }
    }
  }

  // 5. Standalone clock with explicit am/pm (including 1pm30) or 24h HH:MM
  if (!startClock) {
    const bareMeridiemRe = /\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)(\d{2})?\b/i;
    const bareMatch = working.match(bareMeridiemRe);
    if (bareMatch) {
      const mins = bareMatch[2] || bareMatch[4];
      const parsed = parseClockToken(bareMatch[1], mins, bareMatch[3]);
      if (parsed) {
        startClock = parsed;
        matchedPhrases.push(bareMatch[0]);
        working = working.replace(bareMatch[0], ' ');
      }
    } else {
      const bare24hRe = /\b([01]?\d|2[0-3]):([0-5]\d)\b/;
      const match24 = working.match(bare24hRe);
      if (match24) {
        const parsed = parseClockToken(match24[1], match24[2], undefined);
        if (parsed) {
          startClock = parsed;
          matchedPhrases.push(match24[0]);
          working = working.replace(match24[0], ' ');
        }
      }
    }
  }

  // 6. Duration tokens: "for 2h30m", "~2h30m", "2h30m", "for 45m", "~2h", "2h", "30m", "15m", "1.5h"
  if (!options?.disableDuration) {
    const compoundDurRe =
      /(?:^|\s)((?:for\s+)?~?(\d+)\s*h(?:rs?|ours?)?\s*(\d+)\s*m(?:ins?|inutes?)?)(?=$|\s|[.,;!?)\]])/i;
    const compoundMatch = working.match(compoundDurRe);
    if (compoundMatch) {
      const candidateMins =
        parseInt(compoundMatch[2], 10) * 60 + parseInt(compoundMatch[3], 10);
      if (candidateMins > 0 && candidateMins <= 24 * 60) {
        durationMinutes = candidateMins;
        matchedPhrases.push(compoundMatch[1]);
        working = working.replace(compoundMatch[0], ' ');
      }
    } else {
      const durationRe =
        /(?:^|\s)((?:for\s+)?~?(\d+(?:\.\d+)?)\s*(m|min|mins|minute|minutes|h|hr|hrs|hour|hours))(?=$|\s|[.,;!?)\]])/i;
      const durMatch = working.match(durationRe);
      if (durMatch) {
        const qty = parseFloat(durMatch[2]);
        const unit = durMatch[3].toLowerCase();
        const candidateMins = Math.round(unit.startsWith('h') ? qty * 60 : qty);
        if (candidateMins > 0 && candidateMins <= 24 * 60) {
          durationMinutes = candidateMins;
          matchedPhrases.push(durMatch[1]);
          working = working.replace(durMatch[0], ' ');
        }
      }
    }
  }
  // 6.4. For retained leading "Done/Completed/Finished ..." without an explicit "done at"
  // phrase, treat a single non-range clock time (e.g. "Done reading Dune at 3pm") as completedAt.
  if (
    retainedLeadingCompletion &&
    !hasExplicitCompletionTime &&
    startClock &&
    !endClock
  ) {
    completedClock = startClock;
    hasExplicitCompletionTime = true;
    startClock = null;
  }
  }

  // Independent completion triggers when Date/Time parser is disabled:
  if (
    options?.disableDateTime &&
    options?.enableCompletion &&
    options?.enableCapitalizedRetainedCompletion !== false &&
    !retainedLeadingCompletion
  ) {
    const retainedLeadingRe = /^(?:Done|Completed|Finished)(?::\s*|\s+)(?=\S)/;
    if (retainedLeadingRe.test(working.trimStart())) {
      retainedLeadingCompletion = true;
      isCompleted = true;
      const m = working.trimStart().match(retainedLeadingRe);
      if (m) {
        matchedPhrases.push(m[0].trim());
      }
    }
  }

  // 6.5. Opt-in untimed completion keywords (runs independently of Date/Time parser toggle):
  // Trigger only when leading with a colon ("done: Buy milk", "completed: Send report")
  // or sitting at the end ("Buy milk done", "Read Dune 2h done", "Buy milk — done", "Buy milk (done)").
  if (
    options?.enableCompletion &&
    options?.enableUntimedLowercaseCompletion !== false &&
    !completedClock
  ) {
    const trimmedForDone = working.trim();
    const leadingDoneRe = /^(?:done|completed)\s*:\s*/i;
    const trailingDoneRe = /(?:^|\s|,\s*)(?:[—–-]\s*)?\(?(?:done|completed)\)?[.,]?\s*$/i;
    const leadingMatch = !retainedLeadingCompletion
      ? trimmedForDone.match(leadingDoneRe)
      : null;
    if (leadingMatch) {
      isCompleted = true;
      matchedPhrases.push(leadingMatch[0].trim());
      working = trimmedForDone.replace(leadingDoneRe, ' ');
    } else if (
      !blockedTrailingTimedDone &&
      (!isCompleted || !retainedLeadingCompletion || trailingDoneRe.test(working))
    ) {
      const trailingMatch = working.match(trailingDoneRe);
      if (trailingMatch) {
        isCompleted = true;
        matchedPhrases.push(trailingMatch[0].trim());
        working = working.replace(trailingDoneRe, ' ');
      }
    }
  }

  let scheduledAt: string | null = null;
  let endAt: string | null = null;
  let completedAt: string | null = null;
  const hasExplicitTime = Boolean(startClock);

  let completedDate: Date | null = null;
  if (isCompleted) {
    if (completedClock) {
      completedDate = new Date(
        targetDate.getFullYear(),
        targetDate.getMonth(),
        targetDate.getDate(),
        completedClock.hours,
        completedClock.minutes,
        0,
        0
      );
    } else if (hasExplicitDay) {
      completedDate = new Date(
        targetDate.getFullYear(),
        targetDate.getMonth(),
        targetDate.getDate(),
        now.getHours(),
        now.getMinutes(),
        now.getSeconds(),
        now.getMilliseconds()
      );
    } else {
      completedDate = new Date(now.getTime());
    }
    completedAt = completedDate.toISOString();
  }

  if (startClock) {
    const startDate = new Date(
      targetDate.getFullYear(),
      targetDate.getMonth(),
      targetDate.getDate(),
      startClock.hours,
      startClock.minutes,
      0,
      0
    );
    scheduledAt = startDate.toISOString();

    if (endClock) {
      const endDate = new Date(
        targetDate.getFullYear(),
        targetDate.getMonth(),
        targetDate.getDate(),
        endClock.hours,
        endClock.minutes,
        0,
        0
      );
      if (endDate.getTime() <= startDate.getTime()) {
        endDate.setDate(endDate.getDate() + 1);
      }
      endAt = endDate.toISOString();
    } else if (durationMinutes) {
      endAt = new Date(startDate.getTime() + durationMinutes * 60 * 1000).toISOString();
    } else if (options?.autoDeriveGapDuration && isCompleted && completedDate) {
      const diffMins = Math.round((completedDate.getTime() - startDate.getTime()) / 60_000);
      if (diffMins > 0 && diffMins <= 24 * 60) {
        durationMinutes = diffMins;
      }
    }
  } else if (isCompleted && completedDate) {
    const allowBackcalcTimed = options?.backcalculateDurationFromTimedDone !== false;
    const allowBackcalcUntimed = Boolean(options?.backcalculateDurationFromUntimedDone);
    const shouldBackcalculate =
      Boolean(durationMinutes) &&
      (hasExplicitCompletionTime ? allowBackcalcTimed : allowBackcalcUntimed);
    if (shouldBackcalculate && durationMinutes) {
      endAt = completedDate.toISOString();
      scheduledAt = new Date(
        completedDate.getTime() - durationMinutes * 60 * 1000
      ).toISOString();
    }
  } else if (hasExplicitDay) {
    const startDate = new Date(
      targetDate.getFullYear(),
      targetDate.getMonth(),
      targetDate.getDate(),
      9,
      0,
      0,
      0
    );
    scheduledAt = startDate.toISOString();
    if (durationMinutes) {
      endAt = new Date(startDate.getTime() + durationMinutes * 60 * 1000).toISOString();
    }
  }

  let suggestedCreatedAt: string | null = null;
  if (isCompleted) {
    const mode: BornCompletedCreatedAtMode = options?.createdAtMode ?? 'now';
    if (mode === 'explicit-start' && hasExplicitTime && scheduledAt) {
      suggestedCreatedAt = scheduledAt;
    } else if (mode === 'any-start' && scheduledAt) {
      suggestedCreatedAt = scheduledAt;
    } else if (mode === 'completed-at' && completedAt) {
      suggestedCreatedAt = completedAt;
    }
  }

  const strippedTitle = working.replace(/\s{2,}/g, ' ').trim();
  const titleIsEmpty = strippedTitle.length === 0;
  const cleanTitle =
    strippedTitle || (options?.enableCompletion && isCompleted ? '' : input.trim());
  const resolvedDateKey = scheduledAt
    ? toLocalDateKey(scheduledAt)
    : completedAt
      ? toLocalDateKey(completedAt)
      : null;
  const hasTimeRange = Boolean(scheduledAt && endAt);

  const todayKey = toLocalDateKey(now);
  let previewLabel: string | null = null;
  let emittedDateBadge = false;
  if (scheduledAt) {
    const schedKey = toLocalDateKey(scheduledAt);
    const dayStr = schedKey === todayKey ? 'Today' : formatShortDate(schedKey);
    const startStr = formatTime(scheduledAt, timeFormat);
    if (hasExplicitDay || schedKey !== (baseDateKey || todayKey)) {
      tokens.push({ kind: 'date', label: dayStr });
      emittedDateBadge = true;
    }
    if (endAt) {
      const rangeStr = `${startStr} – ${formatTime(endAt, timeFormat)}`;
      tokens.push({ kind: 'range', label: rangeStr });
      previewLabel = `${dayStr} · ${rangeStr}`;
    } else if (hasExplicitTime) {
      tokens.push({ kind: 'time', label: startStr });
      previewLabel = `${dayStr} · ${startStr}`;
    } else {
      previewLabel = `${dayStr} · ${startStr}`;
    }
  }
  if (isCompleted && completedAt) {
    const compKey = toLocalDateKey(completedAt);
    const compDayStr = compKey === todayKey ? 'Today' : formatShortDate(compKey);
    if (!emittedDateBadge && (hasExplicitDay || compKey !== (baseDateKey || todayKey))) {
      tokens.push({ kind: 'date', label: compDayStr });
    }
    const doneLabel = hasExplicitCompletionTime
      ? `Done · ${formatTime(completedAt, timeFormat)}`
      : compKey === todayKey
        ? 'Done · Now'
        : 'Done';
    tokens.push({ kind: 'done', label: doneLabel });
    if (!previewLabel) {
      previewLabel = doneLabel;
    }
  }
  if (isCompleted && suggestedCreatedAt) {
    const createdKey = toLocalDateKey(suggestedCreatedAt);
    const createdTimeStr = formatTime(suggestedCreatedAt, timeFormat);
    const createdLabel =
      createdKey === todayKey
        ? `Created · ${createdTimeStr}`
        : `Created · ${formatShortDate(createdKey)} ${createdTimeStr}`;
    tokens.push({ kind: 'created', label: createdLabel });
  }
  if (durationMinutes && !endClock) {
    const hrs = Math.floor(durationMinutes / 60);
    const mins = durationMinutes % 60;
    const durLabel = hrs > 0 && mins > 0 ? `${hrs}h ${mins}m` : hrs > 0 ? `${hrs}h` : `${mins}m`;
    tokens.push({ kind: 'duration', label: durLabel });
    if (!previewLabel) {
      previewLabel = durLabel;
    }
  }

  return {
    raw,
    cleanTitle,
    detectedType,
    tags,
    scheduledAt,
    endAt,
    durationMinutes,
    completed: isCompleted,
    completedAt,
    suggestedCreatedAt,
    hasExplicitCompletionTime,
    titleIsEmpty,
    hasExplicitDate: hasExplicitDay,
    hasExplicitTime,
    hasTimeRange,
    resolvedDateKey,
    matchedPhrases,
    tokens,
    previewLabel,
  };
}
