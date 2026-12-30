import { VIEW_PREFERENCE_SYNC_EVENT } from "../utils/viewPreferences";

export type DesktopNewListItemUiMode =
  | "quick-bar"
  | "modal"
  | "drawer"
  | "full-tab"
  | "instant";

export type MobileNewListItemUiMode =
  | "sheet"
  | "quick-dock"
  | "modal"
  | "full-tab"
  | "instant";

export interface ListItemComposerPreferences {
  desktopMode: DesktopNewListItemUiMode;
  mobileMode: MobileNewListItemUiMode;
  keepAdding: boolean;
}

export const LIST_ITEM_COMPOSER_PREFS_STORAGE_KEY =
  "kanso_lists_composer_prefs_v1";
export const LIST_ITEM_COMPOSER_PREFS_CHANGED_EVENT =
  "kanso:list-item-composer-prefs-changed";

export interface NewListItemUiOption<T extends string> {
  id: T;
  label: string;
  shortLabel: string;
  description: string;
}

export const DESKTOP_NEW_LIST_ITEM_OPTIONS: NewListItemUiOption<DesktopNewListItemUiMode>[] =
  [
    {
      id: "quick-bar",
      label: "Quick Capture Bar",
      shortLabel: "Quick Bar",
      description:
        "Keyboard-first floating bar with smart URL/#tag detection, link preview, and duplicate warnings.",
    },
    {
      id: "modal",
      label: "Focused Studio Modal",
      shortLabel: "Modal",
      description:
        "Centered dialog with list-aware fields for URLs, books, tags, dates, and notes. Saves only when confirmed.",
    },
    {
      id: "drawer",
      label: "Slide-Over Side Drawer",
      shortLabel: "Drawer",
      description:
        "Right-edge panel that keeps your Grid, Table, or Kanban visible while adding metadata.",
    },
    {
      id: "full-tab",
      label: "Full Tab Editor",
      shortLabel: "Full Tab",
      description:
        "Open a distraction-free full editor before inserting the item—no orphan cards if you cancel.",
    },
    {
      id: "instant",
      label: "Instant Untitled Item",
      shortLabel: "Instant",
      description:
        "Immediately create an Untitled Item and jump straight into the Inspector (classic flow).",
    },
  ];

export const MOBILE_NEW_LIST_ITEM_OPTIONS: NewListItemUiOption<MobileNewListItemUiMode>[] =
  [
    {
      id: "sheet",
      label: "Thumb Bottom Sheet",
      shortLabel: "Sheet",
      description:
        "Ergonomic slide-up sheet with URL paste, list/status chips, tags, and a sticky Save bar.",
    },
    {
      id: "quick-dock",
      label: "Quick Thumb Dock",
      shortLabel: "Quick Dock",
      description:
        "Compact one-handed capture bar with smart URL and #tag detection plus live link preview.",
    },
    {
      id: "modal",
      label: "Centered Card Dialog",
      shortLabel: "Card",
      description:
        "Elevated centered dialog with structured fields tailored to your list type.",
    },
    {
      id: "full-tab",
      label: "Full-Screen Editor",
      shortLabel: "Full Screen",
      description:
        "Open a clean full-screen editor directly without creating a placeholder card first.",
    },
    {
      id: "instant",
      label: "Instant Untitled Item",
      shortLabel: "Instant",
      description:
        "Immediately create an Untitled Item and open it straight in a tab (classic flow).",
    },
  ];

const VALID_DESKTOP_MODES = new Set<DesktopNewListItemUiMode>([
  "quick-bar",
  "modal",
  "drawer",
  "full-tab",
  "instant",
]);

const VALID_MOBILE_MODES = new Set<MobileNewListItemUiMode>([
  "sheet",
  "quick-dock",
  "modal",
  "full-tab",
  "instant",
]);

export const DEFAULT_LIST_ITEM_COMPOSER_PREFS: ListItemComposerPreferences = {
  desktopMode: "modal",
  mobileMode: "sheet",
  keepAdding: false,
};

export function loadListItemComposerPrefs(): ListItemComposerPreferences {
  try {
    const raw = localStorage.getItem(LIST_ITEM_COMPOSER_PREFS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_LIST_ITEM_COMPOSER_PREFS };
    const parsed = JSON.parse(raw) as Partial<ListItemComposerPreferences>;
    return {
      desktopMode:
        parsed.desktopMode && VALID_DESKTOP_MODES.has(parsed.desktopMode)
          ? parsed.desktopMode
          : DEFAULT_LIST_ITEM_COMPOSER_PREFS.desktopMode,
      mobileMode:
        parsed.mobileMode && VALID_MOBILE_MODES.has(parsed.mobileMode)
          ? parsed.mobileMode
          : DEFAULT_LIST_ITEM_COMPOSER_PREFS.mobileMode,
      keepAdding: Boolean(parsed.keepAdding),
    };
  } catch {
    return { ...DEFAULT_LIST_ITEM_COMPOSER_PREFS };
  }
}

export function saveListItemComposerPrefs(
  next: ListItemComposerPreferences,
): ListItemComposerPreferences {
  const normalized: ListItemComposerPreferences = {
    desktopMode: VALID_DESKTOP_MODES.has(next.desktopMode)
      ? next.desktopMode
      : DEFAULT_LIST_ITEM_COMPOSER_PREFS.desktopMode,
    mobileMode: VALID_MOBILE_MODES.has(next.mobileMode)
      ? next.mobileMode
      : DEFAULT_LIST_ITEM_COMPOSER_PREFS.mobileMode,
    keepAdding: Boolean(next.keepAdding),
  };
  try {
    localStorage.setItem(
      LIST_ITEM_COMPOSER_PREFS_STORAGE_KEY,
      JSON.stringify(normalized),
    );
  } catch {
    // Ignore storage errors
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent(LIST_ITEM_COMPOSER_PREFS_CHANGED_EVENT),
    );
  }
  return normalized;
}

export function subscribeListItemComposerPrefs(
  onUpdate: (prefs: ListItemComposerPreferences) => void,
): () => void {
  if (typeof window === "undefined") return () => {};
  const handleUpdate = () => onUpdate(loadListItemComposerPrefs());
  window.addEventListener(
    LIST_ITEM_COMPOSER_PREFS_CHANGED_EVENT,
    handleUpdate,
  );
  window.addEventListener(VIEW_PREFERENCE_SYNC_EVENT, handleUpdate);
  return () => {
    window.removeEventListener(
      LIST_ITEM_COMPOSER_PREFS_CHANGED_EVENT,
      handleUpdate,
    );
    window.removeEventListener(VIEW_PREFERENCE_SYNC_EVENT, handleUpdate);
  };
}
