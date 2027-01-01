import type { WorkspaceSettings } from "../types";
import { CUSTOM_SMART_VIEWS_STORAGE_KEY } from "./customSmartViews";

export const SYNC_SCOPE_STORAGE_KEY = "kanso_sync_scope_v1";
export const SYNC_SCOPE_CHANGE_EVENT = "kanso:sync-scope-changed";
export const LAST_REMOTE_SETTINGS_KEY = "kanso_last_remote_settings_v1";
export const LAST_REMOTE_VIEW_PREFS_KEY = "kanso_last_remote_view_prefs_v1";

export type SyncScopePolicy = "cloud" | "device";

export interface SyncScopeMetadata {
  localOnlySettingKeys: (keyof WorkspaceSettings)[];
  localOnlyViewPrefKeys: string[];
  updatedAt?: string;
}

export interface SyncScopeState {
  /** Whether the local-only toggle choices themselves sync across devices or stay per-device */
  policy: SyncScopePolicy;
  localOnlySettingKeys: (keyof WorkspaceSettings)[];
  localOnlyViewPrefKeys: string[];
  updatedAt?: string;
}

export interface SyncScopeItemDescriptor {
  id: string;
  label: string;
  description: string;
  kind: "setting" | "viewPref";
  settingKeys?: (keyof WorkspaceSettings)[];
  viewPrefKey?: string;
}

export interface SyncScopeGroupDescriptor {
  id: string;
  label: string;
  description: string;
  items: SyncScopeItemDescriptor[];
}

export const ALL_CONTROLLABLE_VIEW_PREF_KEYS: Array<{
  key: string;
  label: string;
  description: string;
}> = [
  {
    key: "kanso_habits_view_mode_v1",
    label: "Habits View Mode",
    description: "Matrix, list, or card layout in Habits",
  },
  {
    key: "kanso_habits_range_v1",
    label: "Habits Matrix Range",
    description: "Date window shown in the Habits matrix",
  },
  {
    key: "kanso_notes_sort_v1",
    label: "Notes Sort Order",
    description: "Default sorting inside Notes",
  },
  {
    key: "kanso_notes_view_mode_v1",
    label: "Notes Layout Mode",
    description: "Grid, list, or split view in Notes",
  },
  {
    key: "kanso_notes_visible_props_v1",
    label: "Notes Visible Properties",
    description: "Metadata fields shown on note cards",
  },
  {
    key: "kanso_lists_prefs_v1",
    label: "Lists Display Preferences",
    description: "Card style, view mode, and field visibility in Lists",
  },
  {
    key: "kanso_lists_composer_prefs_v1",
    label: "Lists New-Item Composer UI",
    description: "Preferred composer style when adding list items",
  },
  {
    key: "kanso_events_filters_v1",
    label: "Events Filter State",
    description: "Active filters and display mode in Events",
  },
  {
    key: "kanso_events_composer_prefs_v1",
    label: "Events New-Event Composer UI",
    description: "Preferred composer style when creating events",
  },
  {
    key: "kanso_streamer_vault_sort_v1",
    label: "Streamer Vault Sort Order",
    description: "Sort order in Streamer Vault",
  },
  {
    key: "kanso_streamer_channels_prefs_v1",
    label: "Streamer Channels Preferences",
    description: "Display layout for Streamer channels",
  },
  {
    key: "kanso_library_studio_prefs_v1",
    label: "Library & Reader Display",
    description: "Grid, cover size, and reader layout prefs",
  },
  {
    key: "kanso_audio_studio_prefs_v1",
    label: "Audio Studio Display",
    description: "Audio library grid/table and layout prefs",
  },
  {
    key: "kanso_contacts_prefs_v1",
    label: "Contacts View Preferences",
    description: "Layout and filter preferences in Contacts",
  },
  {
    key: "kanso_finance_prefs_v1",
    label: "Finance View Preferences",
    description: "Layout and display preferences in Finance",
  },
  {
    key: "kanso_languages_prefs_v1",
    label: "Languages View Preferences",
    description: "Display preferences in Languages",
  },
  {
    key: "kanso_dossier_prefs_v1",
    label: "Dossier View Preferences",
    description: "Resume/bio display preferences in Dossier",
  },
  {
    key: CUSTOM_SMART_VIEWS_STORAGE_KEY,
    label: "Custom Smart Views",
    description: "Custom smart views for Notes, Lists, and AI Vault",
  },
];

export const SYNC_SCOPE_GROUPS: SyncScopeGroupDescriptor[] = [
  {
    id: "appearance",
    label: "Appearance",
    description: "UI style, theme, light/dark mode, typography, and clock format",
    items: [
      {
        id: "uiStyle",
        label: "UI Style",
        description: "Surface language (Editorial, Swiss, Glass, etc.)",
        kind: "setting",
        settingKeys: ["uiStyle"],
      },
      {
        id: "theme",
        label: "Theme & Light/Dark Mode",
        description: "Color theme palette and light/dark polarity together",
        kind: "setting",
        settingKeys: ["theme", "colorMode"],
      },
      {
        id: "typography",
        label: "Typography",
        description: "Body, display, notes, and monospace fonts",
        kind: "setting",
        settingKeys: ["fontBody", "fontDisplay", "fontNotes", "fontMono"],
      },
      {
        id: "timeFormat",
        label: "Clock Format",
        description: "12-hour vs 24-hour time display",
        kind: "setting",
        settingKeys: ["timeFormat"],
      },
    ],
  },
  {
    id: "navigation",
    label: "Navigation",
    description: "View order, visibility, mobile navigation bar, and tab strip style",
    items: [
      {
        id: "navigation",
        label: "Sidebar & Mobile Views",
        description: "Enabled views, order, groups, and mobile primary slots",
        kind: "setting",
        settingKeys: ["navigation"],
      },
      {
        id: "mobileTabStripStyle",
        label: "Mobile Tab Strip Style",
        description: "Bottom cards vs classic tab strip on mobile",
        kind: "setting",
        settingKeys: ["mobileTabStripStyle"],
      },
    ],
  },
  {
    id: "startup",
    label: "Startup & Nav Counts",
    description: "Default opening view and navigation item badges",
    items: [
      {
        id: "defaultView",
        label: "Default Startup View",
        description: "Which view opens first when launching Kanso",
        kind: "setting",
        settingKeys: ["defaultView"],
      },
      {
        id: "showNavCounts",
        label: "Navigation Item Counts",
        description: "Show numeric item counts beside nav links",
        kind: "setting",
        settingKeys: ["showNavCounts"],
      },
    ],
  },
  {
    id: "shortcuts",
    label: "Keyboard Shortcuts",
    description: "Custom hotkey bindings across desktop views",
    items: [
      {
        id: "keyboardShortcuts",
        label: "Keyboard Shortcuts",
        description: "Custom key bindings for actions and navigation",
        kind: "setting",
        settingKeys: ["keyboardShortcuts"],
      },
    ],
  },
  {
    id: "behavior",
    label: "Focus, Timeline & Note Defaults",
    description: "Mode defaults, limits, and timeline display preferences",
    items: [
      {
        id: "focusMode",
        label: "Focus Mode",
        description: "Standard vs Autofocus mode",
        kind: "setting",
        settingKeys: ["focusMode"],
      },
      {
        id: "xActiveLimit",
        label: "Active Focus Limit",
        description: "Max number of active focus items",
        kind: "setting",
        settingKeys: ["xActiveLimit"],
      },
      {
        id: "autofocusPageSize",
        label: "Autofocus Page Size",
        description: "Items per page in Autofocus mode",
        kind: "setting",
        settingKeys: ["autofocusPageSize"],
      },
      {
        id: "focusHabitDisplayMode",
        label: "Focus Habit Display",
        description: "How habits appear inside Focus",
        kind: "setting",
        settingKeys: ["focusHabitDisplayMode"],
      },
      {
        id: "timelineDisplayMode",
        label: "Timeline Display Mode",
        description: "Timeline layout density (local by default)",
        kind: "setting",
        settingKeys: ["timelineDisplayMode"],
      },
      {
        id: "timelineContentLength",
        label: "Timeline Content Length",
        description: "Preview line clamp on timeline cards (local by default)",
        kind: "setting",
        settingKeys: ["timelineContentLength"],
      },
      {
        id: "defaultTimelineType",
        label: "Default Timeline Entry Type",
        description: "Task, Log, Event, Block, or Note",
        kind: "setting",
        settingKeys: ["defaultTimelineType"],
      },
      {
        id: "logTimestampMode",
        label: "Log Timestamp Mode",
        description: "Created-only vs full timestamps",
        kind: "setting",
        settingKeys: ["logTimestampMode"],
      },
      {
        id: "defaultNoteTimelineSync",
        label: "Default Note Timeline Sync",
        description: "Auto-show newly created notes on the timeline",
        kind: "setting",
        settingKeys: ["defaultNoteTimelineSync"],
      },
      {
        id: "showCompletedHabitsOnTimeline",
        label: "Completed Habits on Timeline",
        description: "Show checked-off habits on the timeline spine",
        kind: "setting",
        settingKeys: ["showCompletedHabitsOnTimeline"],
      },
    ],
  },
  {
    id: "parsersSearch",
    label: "Parser Rules, Search & Smart Views",
    description: "NLP completion/timeline rules, saved search views, and custom smart views",
    items: [
      {
        id: "autofocusParserRules",
        label: "Autofocus Parser Rules",
        description: "Custom parsing triggers for Autofocus",
        kind: "setting",
        settingKeys: ["autofocusParserRules"],
      },
      {
        id: "timelineParserRules",
        label: "Timeline Parser Rules",
        description: "Custom completion parser rules for Timeline",
        kind: "setting",
        settingKeys: ["timelineParserRules"],
      },
      {
        id: "searchPresentationMode",
        label: "Search Presentation Mode",
        description: "Open search as a full view vs modal overlay",
        kind: "setting",
        settingKeys: ["searchPresentationMode"],
      },
      {
        id: "savedSearchSpaces",
        label: "Saved Search Spaces",
        description: "Pinned custom search queries and filter sets",
        kind: "setting",
        settingKeys: ["savedSearchSpaces"],
      },
      {
        id: "customSmartViews",
        label: "Custom Smart Views",
        description: "Saved smart views created in Notes, Lists, and AI Vault (merges by ID & updated date)",
        kind: "viewPref",
        viewPrefKey: CUSTOM_SMART_VIEWS_STORAGE_KEY,
      },
    ],
  },
  {
    id: "reader",
    label: "EPUB Reader Preferences",
    description: "Font, margins, line spacing, and reading theme in Library",
    items: [
      {
        id: "epubPrefs",
        label: "EPUB Reader Preferences",
        description: "Reader layout, fonts, and spacing",
        kind: "setting",
        settingKeys: ["epubPrefs"],
      },
    ],
  },
  {
    id: "viewPrefs",
    label: "Per-View Display Preferences",
    description: "Display popovers, sort orders, and column layouts stored in localStorage",
    items: ALL_CONTROLLABLE_VIEW_PREF_KEYS.filter(
      (vp) => vp.key !== CUSTOM_SMART_VIEWS_STORAGE_KEY,
    ).map((vp) => ({
      id: vp.key,
      label: vp.label,
      description: vp.description,
      kind: "viewPref" as const,
      viewPrefKey: vp.key,
    })),
  },
];

export const DEFAULT_LOCAL_ONLY_SETTING_KEYS: (keyof WorkspaceSettings)[] = [
  "uiStyle",
  "theme",
  "colorMode",
  "fontBody",
  "fontDisplay",
  "fontNotes",
  "fontMono",
  "timeFormat",
  "navigation",
  "mobileTabStripStyle",
  "timelineDisplayMode",
  "timelineContentLength",
];

export const DEFAULT_LOCAL_ONLY_VIEW_PREF_KEYS: string[] =
  ALL_CONTROLLABLE_VIEW_PREF_KEYS.map((vp) => vp.key).filter(
    (key) => key !== CUSTOM_SMART_VIEWS_STORAGE_KEY,
  );

export const DEFAULT_SYNC_SCOPE_STATE: SyncScopeState = {
  policy: "cloud",
  localOnlySettingKeys: [...DEFAULT_LOCAL_ONLY_SETTING_KEYS],
  localOnlyViewPrefKeys: [...DEFAULT_LOCAL_ONLY_VIEW_PREF_KEYS],
};

function uniqueStrings<T extends string>(arr: T[]): T[] {
  return Array.from(new Set(arr));
}

function normalizeSettingKeys(raw: unknown): (keyof WorkspaceSettings)[] {
  if (!Array.isArray(raw)) return [...DEFAULT_LOCAL_ONLY_SETTING_KEYS];
  return uniqueStrings(
    raw.filter((k): k is keyof WorkspaceSettings => typeof k === "string" && k.length > 0),
  );
}

function normalizeViewPrefKeys(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [...DEFAULT_LOCAL_ONLY_VIEW_PREF_KEYS];
  const validSet = new Set(ALL_CONTROLLABLE_VIEW_PREF_KEYS.map((vp) => vp.key));
  return uniqueStrings(
    raw.filter((k): k is string => typeof k === "string" && validSet.has(k)),
  );
}

export function loadSyncScopeState(): SyncScopeState {
  if (typeof localStorage === "undefined") {
    return {
      policy: DEFAULT_SYNC_SCOPE_STATE.policy,
      localOnlySettingKeys: [...DEFAULT_LOCAL_ONLY_SETTING_KEYS],
      localOnlyViewPrefKeys: [...DEFAULT_LOCAL_ONLY_VIEW_PREF_KEYS],
    };
  }
  try {
    const raw = localStorage.getItem(SYNC_SCOPE_STORAGE_KEY);
    if (!raw) {
      return {
        policy: DEFAULT_SYNC_SCOPE_STATE.policy,
        localOnlySettingKeys: [...DEFAULT_LOCAL_ONLY_SETTING_KEYS],
        localOnlyViewPrefKeys: [...DEFAULT_LOCAL_ONLY_VIEW_PREF_KEYS],
      };
    }
    const parsed = JSON.parse(raw) as Partial<SyncScopeState>;
    return {
      policy: parsed.policy === "device" ? "device" : "cloud",
      localOnlySettingKeys: normalizeSettingKeys(parsed.localOnlySettingKeys),
      localOnlyViewPrefKeys: normalizeViewPrefKeys(parsed.localOnlyViewPrefKeys),
      updatedAt: typeof parsed.updatedAt === "string" ? parsed.updatedAt : undefined,
    };
  } catch {
    return {
      policy: DEFAULT_SYNC_SCOPE_STATE.policy,
      localOnlySettingKeys: [...DEFAULT_LOCAL_ONLY_SETTING_KEYS],
      localOnlyViewPrefKeys: [...DEFAULT_LOCAL_ONLY_VIEW_PREF_KEYS],
    };
  }
}

export function saveSyncScopeState(next: SyncScopeState): SyncScopeState {
  const normalized: SyncScopeState = {
    policy: next.policy === "device" ? "device" : "cloud",
    localOnlySettingKeys: uniqueStrings(next.localOnlySettingKeys),
    localOnlyViewPrefKeys: uniqueStrings(next.localOnlyViewPrefKeys),
    updatedAt: next.updatedAt || new Date().toISOString(),
  };
  if (typeof localStorage !== "undefined") {
    try {
      localStorage.setItem(SYNC_SCOPE_STORAGE_KEY, JSON.stringify(normalized));
    } catch {
      // Ignore quota errors
    }
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent<SyncScopeState>(SYNC_SCOPE_CHANGE_EVENT, {
        detail: normalized,
      }),
    );
  }
  return normalized;
}

export function resetSyncScopeDefaults(): SyncScopeState {
  const current = loadSyncScopeState();
  return saveSyncScopeState({
    policy: current.policy,
    localOnlySettingKeys: [...DEFAULT_LOCAL_ONLY_SETTING_KEYS],
    localOnlyViewPrefKeys: [...DEFAULT_LOCAL_ONLY_VIEW_PREF_KEYS],
    updatedAt: new Date().toISOString(),
  });
}

export function subscribeSyncScope(
  cb: (next: SyncScopeState) => void,
): () => void {
  if (typeof window === "undefined") return () => {};
  const onEvent = (e: Event) => {
    const detail = (e as CustomEvent<SyncScopeState>).detail;
    cb(detail ?? loadSyncScopeState());
  };
  const onStorage = (e: StorageEvent) => {
    if (e.key === SYNC_SCOPE_STORAGE_KEY) {
      cb(loadSyncScopeState());
    }
  };
  window.addEventListener(SYNC_SCOPE_CHANGE_EVENT, onEvent);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(SYNC_SCOPE_CHANGE_EVENT, onEvent);
    window.removeEventListener("storage", onStorage);
  };
}

export function getSyncScopeMetadataForPush(
  state?: SyncScopeState,
): SyncScopeMetadata | undefined {
  const s = state ?? loadSyncScopeState();
  if (s.policy !== "cloud") return undefined;
  return {
    localOnlySettingKeys: [...s.localOnlySettingKeys],
    localOnlyViewPrefKeys: [...s.localOnlyViewPrefKeys],
    updatedAt: s.updatedAt,
  };
}

/**
 * Applies incoming cloud SyncScopeMetadata if this device's policy is set to "cloud".
 * Returns the resulting effective SyncScopeState to use for filtering the pull payload.
 */
export function applyIncomingSyncScopeMetadata(
  incomingMeta?: SyncScopeMetadata | null,
): SyncScopeState {
  const current = loadSyncScopeState();
  if (
    current.policy !== "cloud" ||
    !incomingMeta ||
    typeof incomingMeta !== "object"
  ) {
    return current;
  }
  const nextLocalSettings = normalizeSettingKeys(
    incomingMeta.localOnlySettingKeys,
  );
  const nextLocalViewPrefs = normalizeViewPrefKeys(
    incomingMeta.localOnlyViewPrefKeys,
  );
  return saveSyncScopeState({
    policy: "cloud",
    localOnlySettingKeys: nextLocalSettings,
    localOnlyViewPrefKeys: nextLocalViewPrefs,
    updatedAt: incomingMeta.updatedAt || current.updatedAt || new Date().toISOString(),
  });
}

export function isSettingKeyLocalOnly(
  key: keyof WorkspaceSettings,
  state?: SyncScopeState,
): boolean {
  const s = state ?? loadSyncScopeState();
  return s.localOnlySettingKeys.includes(key);
}

export function isViewPrefKeyLocalOnly(
  key: string,
  state?: SyncScopeState,
): boolean {
  const s = state ?? loadSyncScopeState();
  return s.localOnlyViewPrefKeys.includes(key);
}

export function saveLastRemoteSettingsSnapshot(
  settings?: Partial<WorkspaceSettings> | null,
  viewPreferences?: Record<string, string> | null,
): void {
  if (typeof localStorage === "undefined") return;
  try {
    if (settings && typeof settings === "object") {
      localStorage.setItem(LAST_REMOTE_SETTINGS_KEY, JSON.stringify(settings));
    }
    if (viewPreferences && typeof viewPreferences === "object") {
      localStorage.setItem(
        LAST_REMOTE_VIEW_PREFS_KEY,
        JSON.stringify(viewPreferences),
      );
    }
  } catch {
    // Ignore quota errors
  }
}

export function loadLastRemoteSettingsSnapshot(): Partial<WorkspaceSettings> | null {
  if (typeof localStorage === "undefined") return null;
  try {
    const raw = localStorage.getItem(LAST_REMOTE_SETTINGS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === "object"
      ? (parsed as Partial<WorkspaceSettings>)
      : null;
  } catch {
    return null;
  }
}

export function loadLastRemoteViewPrefsSnapshot(): Record<string, string> | null {
  if (typeof localStorage === "undefined") return null;
  try {
    const raw = localStorage.getItem(LAST_REMOTE_VIEW_PREFS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === "object"
      ? (parsed as Record<string, string>)
      : null;
  } catch {
    return null;
  }
}

/**
 * Prepares `settings` for cloud push:
 * - For keys marked local-only, preserves the remote cloud value (if known), otherwise omits the key.
 * - For keys marked synced, uses the local device's value.
 */
export function filterSettingsForPush(
  localSettings: WorkspaceSettings,
  remoteSettings?: Partial<WorkspaceSettings> | null,
  state?: SyncScopeState,
): WorkspaceSettings {
  const s = state ?? loadSyncScopeState();
  const localOnlySet = new Set<keyof WorkspaceSettings>(s.localOnlySettingKeys);
  const fallbackRemote = remoteSettings ?? loadLastRemoteSettingsSnapshot() ?? {};

  const out: Record<string, unknown> = { ...localSettings };

  for (const key of localOnlySet) {
    if (key in fallbackRemote && fallbackRemote[key] !== undefined) {
      out[key] = fallbackRemote[key];
    } else {
      delete out[key];
    }
  }

  return out as unknown as WorkspaceSettings;
}

/**
 * Merges incoming pulled `settings` with the current device's local settings:
 * - Keeps the device's own value for every key marked local-only.
 * - Adopts incoming cloud values for every key marked synced.
 */
export function mergeSettingsOnPull(
  localSettings: WorkspaceSettings,
  incomingSettings: Partial<WorkspaceSettings>,
  state?: SyncScopeState,
): WorkspaceSettings {
  const s = state ?? loadSyncScopeState();
  const localOnlySet = new Set<keyof WorkspaceSettings>(s.localOnlySettingKeys);
  const merged: Record<string, unknown> = {
    ...localSettings,
    ...incomingSettings,
  };

  for (const key of localOnlySet) {
    if (key in localSettings && localSettings[key] !== undefined) {
      merged[key] = localSettings[key];
    } else {
      delete merged[key];
    }
  }

  return merged as unknown as WorkspaceSettings;
}

/**
 * Prepares `viewPreferences` for cloud push:
 * - For keys marked local-only, preserves remote cloud value (if known), otherwise omits.
 * - For keys marked synced, sends the local value.
 */
export function filterViewPrefsForPush(
  localViewPrefs: Record<string, string>,
  remoteViewPrefs?: Record<string, string> | null,
  state?: SyncScopeState,
): Record<string, string> {
  const s = state ?? loadSyncScopeState();
  const localOnlySet = new Set<string>(s.localOnlyViewPrefKeys);
  const fallbackRemote = remoteViewPrefs ?? loadLastRemoteViewPrefsSnapshot() ?? {};
  const out: Record<string, string> = {};

  const allKeys = new Set([
    ...Object.keys(localViewPrefs),
    ...Object.keys(fallbackRemote),
  ]);

  for (const key of allKeys) {
    if (localOnlySet.has(key)) {
      if (typeof fallbackRemote[key] === "string") {
        out[key] = fallbackRemote[key];
      }
    } else if (typeof localViewPrefs[key] === "string") {
      out[key] = localViewPrefs[key];
    }
  }

  return out;
}

/**
 * Filters incoming pulled `viewPreferences` so local-only view preference keys
 * are never overwritten on this device.
 */
export function filterViewPrefsForPull(
  incoming?: Record<string, string> | null,
  state?: SyncScopeState,
): Record<string, string> | undefined {
  if (!incoming || typeof incoming !== "object") return undefined;
  const s = state ?? loadSyncScopeState();
  const localOnlySet = new Set<string>(s.localOnlyViewPrefKeys);
  const filtered: Record<string, string> = {};
  for (const [key, value] of Object.entries(incoming)) {
    if (!localOnlySet.has(key) && typeof value === "string") {
      filtered[key] = value;
    }
  }
  return filtered;
}

export function setItemSyncEnabled(
  item: SyncScopeItemDescriptor,
  syncEnabled: boolean,
  current?: SyncScopeState,
): SyncScopeState {
  const s = current ?? loadSyncScopeState();
  const nextSettings = new Set<keyof WorkspaceSettings>(s.localOnlySettingKeys);
  const nextViewPrefs = new Set<string>(s.localOnlyViewPrefKeys);

  if (item.kind === "setting" && item.settingKeys) {
    for (const k of item.settingKeys) {
      if (syncEnabled) {
        nextSettings.delete(k);
      } else {
        nextSettings.add(k);
      }
    }
  } else if (item.kind === "viewPref" && item.viewPrefKey) {
    if (syncEnabled) {
      nextViewPrefs.delete(item.viewPrefKey);
    } else {
      nextViewPrefs.add(item.viewPrefKey);
    }
  }

  return saveSyncScopeState({
    policy: s.policy,
    localOnlySettingKeys: Array.from(nextSettings),
    localOnlyViewPrefKeys: Array.from(nextViewPrefs),
    updatedAt: new Date().toISOString(),
  });
}

export function setGroupSyncEnabled(
  group: SyncScopeGroupDescriptor,
  syncEnabled: boolean,
  current?: SyncScopeState,
): SyncScopeState {
  const s = current ?? loadSyncScopeState();
  const nextSettings = new Set<keyof WorkspaceSettings>(s.localOnlySettingKeys);
  const nextViewPrefs = new Set<string>(s.localOnlyViewPrefKeys);

  for (const item of group.items) {
    if (item.kind === "setting" && item.settingKeys) {
      for (const k of item.settingKeys) {
        if (syncEnabled) nextSettings.delete(k);
        else nextSettings.add(k);
      }
    } else if (item.kind === "viewPref" && item.viewPrefKey) {
      if (syncEnabled) nextViewPrefs.delete(item.viewPrefKey);
      else nextViewPrefs.add(item.viewPrefKey);
    }
  }

  return saveSyncScopeState({
    policy: s.policy,
    localOnlySettingKeys: Array.from(nextSettings),
    localOnlyViewPrefKeys: Array.from(nextViewPrefs),
    updatedAt: new Date().toISOString(),
  });
}

export function getItemSyncState(
  item: SyncScopeItemDescriptor,
  state: SyncScopeState,
): boolean {
  if (item.kind === "setting" && item.settingKeys) {
    return item.settingKeys.every((k) => !state.localOnlySettingKeys.includes(k));
  }
  if (item.kind === "viewPref" && item.viewPrefKey) {
    return !state.localOnlyViewPrefKeys.includes(item.viewPrefKey);
  }
  return true;
}

export function getGroupSyncSummary(
  group: SyncScopeGroupDescriptor,
  state: SyncScopeState,
): { syncedCount: number; totalCount: number; allSynced: boolean; allLocal: boolean } {
  let syncedCount = 0;
  for (const item of group.items) {
    if (getItemSyncState(item, state)) syncedCount += 1;
  }
  const totalCount = group.items.length;
  return {
    syncedCount,
    totalCount,
    allSynced: syncedCount === totalCount,
    allLocal: syncedCount === 0,
  };
}
