import type { BookVoiceOverride } from "../types/library";
import {
  applyMergedCustomSmartViewsFromSync,
  CUSTOM_SMART_VIEWS_STORAGE_KEY,
} from "../lib/customSmartViews";
import {
  filterViewPrefsForPull,
  filterViewPrefsForPush,
  loadSyncScopeState,
} from "../lib/syncScope";

export const VIEW_PREFERENCE_SYNC_EVENT = "kanso:view-prefs-synced";

export const SYNCED_VIEW_PREFERENCE_KEYS = [
  "kanso_habits_view_mode_v1",
  "kanso_habits_range_v1",
  "kanso_notes_sort_v1",
  "kanso_notes_view_mode_v1",
  "kanso_notes_visible_props_v1",
  "kanso_lists_prefs_v1",
  "kanso_lists_composer_prefs_v1",
  "kanso_events_filters_v1",
  "kanso_events_composer_prefs_v1",
  "kanso_streamer_vault_sort_v1",
  "kanso_streamer_channels_prefs_v1",
  "kanso_library_studio_prefs_v1",
  "kanso_audio_studio_prefs_v1",
  "kanso_contacts_prefs_v1",
  "kanso_finance_prefs_v1",
  "kanso_languages_prefs_v1",
  "kanso_dossier_prefs_v1",
  CUSTOM_SMART_VIEWS_STORAGE_KEY,
] as const;

const VOICE_PREFS_KEY = "kanso_library_voice_prefs_v1";

interface VoicePrefsShape {
  defaultVoice?: Partial<BookVoiceOverride>;
  skipNoise?: boolean;
  tapToRead?: boolean;
  perBook?: Record<string, BookVoiceOverride>;
}

/**
 * Collects device-agnostic app & view preferences from localStorage for Gist/R2 sync.
 * Excludes hardware-specific voice URIs, per-book voice overrides, credentials,
 * Android SAF storage URIs, and any keys marked local-only in Sync Scope.
 */
export function collectSyncedViewPreferences(): Record<string, string> {
  const result: Record<string, string> = {};
  if (typeof localStorage === "undefined") return result;

  for (const key of SYNCED_VIEW_PREFERENCE_KEYS) {
    try {
      const val = localStorage.getItem(key);
      if (val !== null) {
        result[key] = val;
      }
    } catch {
      // Ignore storage access errors
    }
  }

  try {
    const rawVoice = localStorage.getItem(VOICE_PREFS_KEY);
    if (rawVoice) {
      const parsed = JSON.parse(rawVoice) as VoicePrefsShape;
      const sanitizedVoice: VoicePrefsShape = {
        defaultVoice: {
          tone: parsed.defaultVoice?.tone ?? "warm",
          rate:
            typeof parsed.defaultVoice?.rate === "number"
              ? parsed.defaultVoice.rate
              : 1.0,
        },
        skipNoise: parsed.skipNoise ?? true,
        tapToRead: parsed.tapToRead ?? true,
      };
      result[VOICE_PREFS_KEY] = JSON.stringify(sanitizedVoice);
    }
  } catch {
    // Ignore malformed voice prefs
  }

  return result;
}

/**
 * Collects view preferences filtered by the active Sync Scope rules.
 * Preserves remote cloud values for any key marked local-only.
 */
export function collectR2SyncedViewPreferences(): Record<string, string> {
  const full = collectSyncedViewPreferences();
  return filterViewPrefsForPush(full);
}

/**
 * Removes all view preference keys marked local-only in Sync Scope from an
 * incoming snapshot so pulling never overwrites device-local layout.
 */
export function stripR2LocalDisplayPreferences(
  incoming?: Record<string, string> | null,
): Record<string, string> | undefined {
  return filterViewPrefsForPull(incoming);
}

/**
 * Applies synced view preferences pulled from Gist/R2 into localStorage and notifies
 * mounted views so they refresh their UI state immediately.
 * Respects local-only view preference keys configured in Sync Scope.
 */
export function applySyncedViewPreferences(
  incoming?: Record<string, unknown> | null,
): void {
  if (typeof localStorage === "undefined" || !incoming || typeof incoming !== "object") {
    return;
  }

  const allowedSet = new Set<string>(SYNCED_VIEW_PREFERENCE_KEYS);
  const scopeState = loadSyncScopeState();
  const localOnlySet = new Set<string>(scopeState.localOnlyViewPrefKeys);

  for (const [key, value] of Object.entries(incoming)) {
    if (allowedSet.has(key) && !localOnlySet.has(key) && typeof value === "string") {
      try {
        if (key === CUSTOM_SMART_VIEWS_STORAGE_KEY) {
          applyMergedCustomSmartViewsFromSync(value);
        } else {
          localStorage.setItem(key, value);
        }
      } catch {
        // Ignore quota errors
      }
    }
  }

  const incomingVoiceRaw = incoming[VOICE_PREFS_KEY];
  if (typeof incomingVoiceRaw === "string") {
    try {
      const incomingVoice = JSON.parse(incomingVoiceRaw) as VoicePrefsShape;
      let existingLocal: VoicePrefsShape = {};
      const currentRaw = localStorage.getItem(VOICE_PREFS_KEY);
      if (currentRaw) {
        existingLocal = JSON.parse(currentRaw) as VoicePrefsShape;
      }
      const mergedVoice = {
        defaultVoice: {
          deviceVoiceUri: existingLocal.defaultVoice?.deviceVoiceUri ?? "",
          tone:
            incomingVoice.defaultVoice?.tone ??
            existingLocal.defaultVoice?.tone ??
            "warm",
          rate:
            typeof incomingVoice.defaultVoice?.rate === "number"
              ? incomingVoice.defaultVoice.rate
              : (existingLocal.defaultVoice?.rate ?? 1.0),
        },
        skipNoise:
          typeof incomingVoice.skipNoise === "boolean"
            ? incomingVoice.skipNoise
            : (existingLocal.skipNoise ?? true),
        tapToRead:
          typeof incomingVoice.tapToRead === "boolean"
            ? incomingVoice.tapToRead
            : (existingLocal.tapToRead ?? true),
        perBook: existingLocal.perBook ?? {},
      };
      localStorage.setItem(VOICE_PREFS_KEY, JSON.stringify(mergedVoice));
    } catch {
      // Ignore malformed voice prefs
    }
  }

  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(VIEW_PREFERENCE_SYNC_EVENT));
  }
}
