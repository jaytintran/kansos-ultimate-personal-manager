import type React from "react";

export type ReaderFontFamily = "auto" | "sans" | "serif" | "mono";
export type ReaderHeadingWeight = 500 | 600 | 700;
export type ReaderDisplayPresetId = "compact" | "balanced" | "editorial";

export interface ReaderDisplayPrefs {
  fontFamily: ReaderFontFamily;
  fontSize: number; // px (13..22)
  lineHeight: number; // unitless (1.35..2.1)
  letterSpacing: number; // em (-0.03..0.05)
  headingScale: number; // multiplier (0.85..1.35)
  headingWeight: ReaderHeadingWeight; // 500 | 600 | 700
  headingTopSpacing: number; // multiplier (0.6..1.6)
  paragraphGap: number; // rem (0.25..1.25)
  turnSpacing: number; // px (8..36) — used in AI Vault conversation turns
  pageWidth: number; // px (560..1080)
}

export const NOTES_DISPLAY_PREFS_STORAGE_KEY = "kanso_notes_display_prefs_v1";
export const NOTES_DISPLAY_PREFS_SYNC_EVENT =
  "kanso:notes-display-prefs-change";
export const AI_VAULT_DISPLAY_PREFS_STORAGE_KEY =
  "kanso_ai_vault_display_prefs_v1";
export const AI_VAULT_DISPLAY_PREFS_SYNC_EVENT =
  "kanso:ai-vault-display-prefs-change";

export const DEFAULT_AI_VAULT_DISPLAY_PREFS: ReaderDisplayPrefs = {
  fontFamily: "auto",
  fontSize: 16,
  lineHeight: 1.72,
  letterSpacing: 0,
  headingScale: 1,
  headingWeight: 700,
  headingTopSpacing: 1,
  paragraphGap: 0.55,
  turnSpacing: 20,
  pageWidth: 740,
};

export const DEFAULT_NOTES_DISPLAY_PREFS: ReaderDisplayPrefs = {
  fontFamily: "auto",
  fontSize: 16,
  lineHeight: 1.6,
  letterSpacing: 0,
  headingScale: 1,
  headingWeight: 700,
  headingTopSpacing: 1,
  paragraphGap: 0.45,
  turnSpacing: 20,
  pageWidth: 800,
};

export interface ReaderDisplayPreset {
  id: ReaderDisplayPresetId;
  label: string;
  values: Omit<ReaderDisplayPrefs, "fontFamily" | "pageWidth">;
}

export const READER_DISPLAY_PRESETS: ReaderDisplayPreset[] = [
  {
    id: "compact",
    label: "Compact",
    values: {
      fontSize: 14,
      lineHeight: 1.5,
      letterSpacing: -0.005,
      headingScale: 0.9,
      headingWeight: 600,
      headingTopSpacing: 0.75,
      paragraphGap: 0.35,
      turnSpacing: 12,
    },
  },
  {
    id: "balanced",
    label: "Balanced",
    values: {
      fontSize: 16,
      lineHeight: 1.72,
      letterSpacing: 0,
      headingScale: 1,
      headingWeight: 700,
      headingTopSpacing: 1,
      paragraphGap: 0.55,
      turnSpacing: 20,
    },
  },
  {
    id: "editorial",
    label: "Editorial",
    values: {
      fontSize: 18,
      lineHeight: 1.85,
      letterSpacing: 0.005,
      headingScale: 1.15,
      headingWeight: 700,
      headingTopSpacing: 1.25,
      paragraphGap: 0.8,
      turnSpacing: 28,
    },
  },
];

function clampNum(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

export function sanitizeReaderDisplayPrefs(
  raw: Partial<ReaderDisplayPrefs> | null | undefined,
  defaults: ReaderDisplayPrefs,
): ReaderDisplayPrefs {
  if (!raw || typeof raw !== "object") return { ...defaults };
  const fontFamily: ReaderFontFamily =
    raw.fontFamily === "auto" ||
    raw.fontFamily === "serif" ||
    raw.fontFamily === "mono" ||
    raw.fontFamily === "sans"
      ? raw.fontFamily
      : defaults.fontFamily;
  const headingWeight: ReaderHeadingWeight =
    raw.headingWeight === 500 || raw.headingWeight === 600 || raw.headingWeight === 700
      ? raw.headingWeight
      : defaults.headingWeight;

  return {
    fontFamily,
    fontSize: Math.round(clampNum(raw.fontSize, 13, 22, defaults.fontSize)),
    lineHeight: Number(clampNum(raw.lineHeight, 1.35, 2.1, defaults.lineHeight).toFixed(2)),
    letterSpacing: Number(clampNum(raw.letterSpacing, -0.03, 0.05, defaults.letterSpacing).toFixed(3)),
    headingScale: Number(clampNum(raw.headingScale, 0.85, 1.35, defaults.headingScale).toFixed(2)),
    headingWeight,
    headingTopSpacing: Number(clampNum(raw.headingTopSpacing, 0.6, 1.6, defaults.headingTopSpacing).toFixed(2)),
    paragraphGap: Number(clampNum(raw.paragraphGap, 0.25, 1.25, defaults.paragraphGap).toFixed(2)),
    turnSpacing: Math.round(clampNum(raw.turnSpacing, 8, 36, defaults.turnSpacing)),
    pageWidth: Math.round(clampNum(raw.pageWidth, 560, 1080, defaults.pageWidth)),
  };
}

export function migrateLegacyAiDisplayPrefs(legacy: {
  displayPrefs?: Partial<ReaderDisplayPrefs>;
  readerFont?: "sans" | "serif" | "mono";
  readerWidth?: "normal" | "wide";
}): ReaderDisplayPrefs {
  if (legacy.displayPrefs) {
    return sanitizeReaderDisplayPrefs(
      legacy.displayPrefs,
      DEFAULT_AI_VAULT_DISPLAY_PREFS,
    );
  }
  return sanitizeReaderDisplayPrefs(
    {
      fontFamily: legacy.readerFont ?? DEFAULT_AI_VAULT_DISPLAY_PREFS.fontFamily,
      pageWidth:
        legacy.readerWidth === "wide"
          ? 1000
          : DEFAULT_AI_VAULT_DISPLAY_PREFS.pageWidth,
    },
    DEFAULT_AI_VAULT_DISPLAY_PREFS,
  );
}

export function detectDisplayPreset(
  prefs: ReaderDisplayPrefs,
): ReaderDisplayPresetId | null {
  for (const preset of READER_DISPLAY_PRESETS) {
    const v = preset.values;
    if (
      prefs.fontSize === v.fontSize &&
      Math.abs(prefs.lineHeight - v.lineHeight) < 0.005 &&
      Math.abs(prefs.letterSpacing - v.letterSpacing) < 0.001 &&
      Math.abs(prefs.headingScale - v.headingScale) < 0.005 &&
      prefs.headingWeight === v.headingWeight &&
      Math.abs(prefs.headingTopSpacing - v.headingTopSpacing) < 0.005 &&
      Math.abs(prefs.paragraphGap - v.paragraphGap) < 0.005 &&
      prefs.turnSpacing === v.turnSpacing
    ) {
      return preset.id;
    }
  }
  return null;
}

export function loadNotesDisplayPrefs(): ReaderDisplayPrefs {
  try {
    const raw = localStorage.getItem(NOTES_DISPLAY_PREFS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_NOTES_DISPLAY_PREFS };
    return sanitizeReaderDisplayPrefs(
      JSON.parse(raw) as Partial<ReaderDisplayPrefs>,
      DEFAULT_NOTES_DISPLAY_PREFS,
    );
  } catch {
    return { ...DEFAULT_NOTES_DISPLAY_PREFS };
  }
}

export function saveNotesDisplayPrefs(prefs: ReaderDisplayPrefs): ReaderDisplayPrefs {
  const sanitized = sanitizeReaderDisplayPrefs(prefs, DEFAULT_NOTES_DISPLAY_PREFS);
  try {
    localStorage.setItem(
      NOTES_DISPLAY_PREFS_STORAGE_KEY,
      JSON.stringify(sanitized),
    );
  } catch {
    // ignore storage quota errors
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent<ReaderDisplayPrefs>(NOTES_DISPLAY_PREFS_SYNC_EVENT, {
        detail: sanitized,
      }),
    );
  }
  return sanitized;
}

export function loadAiVaultDisplayPrefs(
  fallback?: Partial<ReaderDisplayPrefs> | null,
): ReaderDisplayPrefs {
  const base = fallback
    ? sanitizeReaderDisplayPrefs(fallback, DEFAULT_AI_VAULT_DISPLAY_PREFS)
    : { ...DEFAULT_AI_VAULT_DISPLAY_PREFS };
  try {
    const raw = localStorage.getItem(AI_VAULT_DISPLAY_PREFS_STORAGE_KEY);
    if (!raw) return base;
    return sanitizeReaderDisplayPrefs(
      JSON.parse(raw) as Partial<ReaderDisplayPrefs>,
      base,
    );
  } catch {
    return base;
  }
}

export function saveAiVaultDisplayPrefs(
  prefs: ReaderDisplayPrefs,
): ReaderDisplayPrefs {
  const sanitized = sanitizeReaderDisplayPrefs(
    prefs,
    DEFAULT_AI_VAULT_DISPLAY_PREFS,
  );
  try {
    localStorage.setItem(
      AI_VAULT_DISPLAY_PREFS_STORAGE_KEY,
      JSON.stringify(sanitized),
    );
  } catch {
    // ignore storage quota errors
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent<ReaderDisplayPrefs>(AI_VAULT_DISPLAY_PREFS_SYNC_EVENT, {
        detail: sanitized,
      }),
    );
  }
  return sanitized;
}

export type AiVaultPropertiesMode = "collapsed" | "expanded" | "hidden";

export interface AiVaultLayoutPrefs {
  centerThreadInViewport: boolean;
  propertiesMode: AiVaultPropertiesMode;
  floatingOutlineVisible: boolean;
}

export const AI_VAULT_LAYOUT_PREFS_STORAGE_KEY =
  "kanso_ai_vault_layout_prefs_v1";
export const AI_VAULT_LAYOUT_PREFS_SYNC_EVENT =
  "kanso:ai-vault-layout-prefs-change";

export const DEFAULT_AI_VAULT_LAYOUT_PREFS: AiVaultLayoutPrefs = {
  centerThreadInViewport: false,
  propertiesMode: "collapsed",
  floatingOutlineVisible: true,
};

function sanitizeAiVaultPropertiesMode(raw: unknown): AiVaultPropertiesMode {
  return raw === "expanded" || raw === "hidden" || raw === "collapsed"
    ? raw
    : DEFAULT_AI_VAULT_LAYOUT_PREFS.propertiesMode;
}

export function loadAiVaultLayoutPrefs(): AiVaultLayoutPrefs {
  try {
    const raw = localStorage.getItem(AI_VAULT_LAYOUT_PREFS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_AI_VAULT_LAYOUT_PREFS };
    const parsed = JSON.parse(raw) as Partial<AiVaultLayoutPrefs>;
    return {
      centerThreadInViewport: Boolean(parsed?.centerThreadInViewport),
      propertiesMode: sanitizeAiVaultPropertiesMode(parsed?.propertiesMode),
      floatingOutlineVisible:
        typeof parsed?.floatingOutlineVisible === "boolean"
          ? parsed.floatingOutlineVisible
          : true,
    };
  } catch {
    return { ...DEFAULT_AI_VAULT_LAYOUT_PREFS };
  }
}

export function saveAiVaultLayoutPrefs(
  prefs: AiVaultLayoutPrefs,
): AiVaultLayoutPrefs {
  const sanitized: AiVaultLayoutPrefs = {
    centerThreadInViewport: Boolean(prefs.centerThreadInViewport),
    propertiesMode: sanitizeAiVaultPropertiesMode(prefs.propertiesMode),
    floatingOutlineVisible:
      typeof prefs.floatingOutlineVisible === "boolean"
        ? prefs.floatingOutlineVisible
        : true,
  };
  try {
    localStorage.setItem(
      AI_VAULT_LAYOUT_PREFS_STORAGE_KEY,
      JSON.stringify(sanitized),
    );
  } catch {
    // ignore storage quota errors
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent<AiVaultLayoutPrefs>(AI_VAULT_LAYOUT_PREFS_SYNC_EVENT, {
        detail: sanitized,
      }),
    );
  }
  return sanitized;
}

export function resolveReaderFontFamilyCss(
  fontFamily: ReaderFontFamily,
  mode: "ai" | "notes",
): string {
  if (fontFamily === "serif") {
    return "var(--kanso-font-serif, 'Source Serif 4', Georgia, Cambria, 'Times New Roman', serif)";
  }
  if (fontFamily === "mono") {
    return "var(--kanso-font-mono, 'JetBrains Mono', ui-monospace, SFMono-Regular, monospace)";
  }
  if (fontFamily === "sans") {
    return "var(--kanso-font-body, 'DM Sans', -apple-system, BlinkMacSystemFont, sans-serif)";
  }
  if (mode === "notes") {
    return "var(--kanso-font-notes, var(--kanso-font-body, 'DM Sans', -apple-system, BlinkMacSystemFont, sans-serif))";
  }
  return "var(--kanso-font-body, 'DM Sans', -apple-system, BlinkMacSystemFont, sans-serif)";
}

export function buildReaderTypographyStyle(
  prefs: ReaderDisplayPrefs,
  mode: "ai" | "notes",
): React.CSSProperties {
  return {
    "--kanso-reader-font-family": resolveReaderFontFamilyCss(
      prefs.fontFamily,
      mode,
    ),
    "--kanso-reader-font-size": `${prefs.fontSize}px`,
    "--kanso-reader-line-height": String(prefs.lineHeight),
    "--kanso-reader-letter-spacing": `${prefs.letterSpacing}em`,
    "--kanso-reader-para-gap": `${prefs.paragraphGap}rem`,
    "--kanso-reader-heading-scale": String(prefs.headingScale),
    "--kanso-reader-heading-weight": String(prefs.headingWeight),
    "--kanso-reader-heading-top": String(prefs.headingTopSpacing),
  } as React.CSSProperties;
}

export type NotesPageStyle = "clean" | "paper" | "minimal";
export type NotesWidthMode = "reading" | "full";
export type NotesTitleSize = "compact" | "standard" | "large";
export type NotesPropertiesDisplayMode =
  | "remember"
  | "collapsed"
  | "expanded"
  | "hidden";

export interface NotesPageDisplayPrefs {
  pageStyle: NotesPageStyle;
  centerNoteInViewport: boolean;
  widthMode: NotesWidthMode;
  unifyWidthGlobally: boolean;
  unifyPastedStyles: boolean;
  showPageIcon: boolean;
  titleSize: NotesTitleSize;
  propertiesMode: NotesPropertiesDisplayMode;
  showSubPages: boolean;
  showBacklinks: boolean;
  desktopTocVisible: boolean;
  desktopTocMode: "full" | "compact";
}

export const NOTES_PAGE_DISPLAY_PREFS_STORAGE_KEY =
  "kanso_notes_page_display_prefs_v1";
export const NOTES_PAGE_DISPLAY_PREFS_SYNC_EVENT =
  "kanso:notes-page-display-prefs-change";
const LEGACY_TOC_VISIBLE_STORAGE_KEY = "kanso_note_tab_toc_visible_v1";
const LEGACY_TOC_MODE_STORAGE_KEY = "kanso_note_tab_toc_mode_v1";
export const NOTES_FULL_WIDTH_MAP_STORAGE_KEY =
  "kanso_note_tab_full_width_map_v1";

export const DEFAULT_NOTES_PAGE_DISPLAY_PREFS: NotesPageDisplayPrefs = {
  pageStyle: "clean",
  centerNoteInViewport: true,
  widthMode: "reading",
  unifyWidthGlobally: true,
  unifyPastedStyles: true,
  showPageIcon: true,
  titleSize: "standard",
  propertiesMode: "remember",
  showSubPages: false,
  showBacklinks: true,
  desktopTocVisible: true,
  desktopTocMode: "full",
};

function readLegacyTocDefaults(): {
  desktopTocVisible: boolean;
  desktopTocMode: "full" | "compact";
} {
  try {
    const visibleRaw = localStorage.getItem(LEGACY_TOC_VISIBLE_STORAGE_KEY);
    const modeRaw = localStorage.getItem(LEGACY_TOC_MODE_STORAGE_KEY);
    return {
      desktopTocVisible: visibleRaw !== "false",
      desktopTocMode: modeRaw === "compact" ? "compact" : "full",
    };
  } catch {
    return { desktopTocVisible: true, desktopTocMode: "full" };
  }
}

export function sanitizeNotesPageDisplayPrefs(
  raw: Partial<NotesPageDisplayPrefs> | null | undefined,
  defaults: NotesPageDisplayPrefs = DEFAULT_NOTES_PAGE_DISPLAY_PREFS,
): NotesPageDisplayPrefs {
  if (!raw || typeof raw !== "object") {
    return { ...defaults };
  }
  const pageStyle: NotesPageStyle =
    raw.pageStyle === "paper" ||
    raw.pageStyle === "minimal" ||
    raw.pageStyle === "clean"
      ? raw.pageStyle
      : defaults.pageStyle;
  const widthMode: NotesWidthMode =
    raw.widthMode === "full" || raw.widthMode === "reading"
      ? raw.widthMode
      : defaults.widthMode;
  const titleSize: NotesTitleSize =
    raw.titleSize === "compact" ||
    raw.titleSize === "large" ||
    raw.titleSize === "standard"
      ? raw.titleSize
      : defaults.titleSize;
  const propertiesMode: NotesPropertiesDisplayMode =
    raw.propertiesMode === "collapsed" ||
    raw.propertiesMode === "expanded" ||
    raw.propertiesMode === "hidden" ||
    raw.propertiesMode === "remember"
      ? raw.propertiesMode
      : defaults.propertiesMode;
  const desktopTocMode: "full" | "compact" =
    raw.desktopTocMode === "compact" || raw.desktopTocMode === "full"
      ? raw.desktopTocMode
      : defaults.desktopTocMode;

  return {
    pageStyle,
    centerNoteInViewport:
      typeof raw.centerNoteInViewport === "boolean"
        ? raw.centerNoteInViewport
        : defaults.centerNoteInViewport,
    widthMode,
    unifyWidthGlobally:
      typeof raw.unifyWidthGlobally === "boolean"
        ? raw.unifyWidthGlobally
        : defaults.unifyWidthGlobally,
    unifyPastedStyles:
      typeof raw.unifyPastedStyles === "boolean"
        ? raw.unifyPastedStyles
        : defaults.unifyPastedStyles,
    showPageIcon:
      typeof raw.showPageIcon === "boolean"
        ? raw.showPageIcon
        : defaults.showPageIcon,
    titleSize,
    propertiesMode,
    showSubPages:
      typeof raw.showSubPages === "boolean"
        ? raw.showSubPages
        : defaults.showSubPages,
    showBacklinks:
      typeof raw.showBacklinks === "boolean"
        ? raw.showBacklinks
        : defaults.showBacklinks,
    desktopTocVisible:
      typeof raw.desktopTocVisible === "boolean"
        ? raw.desktopTocVisible
        : defaults.desktopTocVisible,
    desktopTocMode,
  };
}

export function loadNotesPageDisplayPrefs(): NotesPageDisplayPrefs {
  const legacyToc = readLegacyTocDefaults();
  const baseDefaults: NotesPageDisplayPrefs = {
    ...DEFAULT_NOTES_PAGE_DISPLAY_PREFS,
    desktopTocVisible: legacyToc.desktopTocVisible,
    desktopTocMode: legacyToc.desktopTocMode,
  };
  try {
    const raw = localStorage.getItem(NOTES_PAGE_DISPLAY_PREFS_STORAGE_KEY);
    if (!raw) return baseDefaults;
    return sanitizeNotesPageDisplayPrefs(
      JSON.parse(raw) as Partial<NotesPageDisplayPrefs>,
      baseDefaults,
    );
  } catch {
    return baseDefaults;
  }
}

export function saveNotesPageDisplayPrefs(
  prefs: NotesPageDisplayPrefs,
): NotesPageDisplayPrefs {
  const sanitized = sanitizeNotesPageDisplayPrefs(
    prefs,
    DEFAULT_NOTES_PAGE_DISPLAY_PREFS,
  );
  try {
    localStorage.setItem(
      NOTES_PAGE_DISPLAY_PREFS_STORAGE_KEY,
      JSON.stringify(sanitized),
    );
    localStorage.setItem(
      LEGACY_TOC_VISIBLE_STORAGE_KEY,
      String(sanitized.desktopTocVisible),
    );
    localStorage.setItem(LEGACY_TOC_MODE_STORAGE_KEY, sanitized.desktopTocMode);
  } catch {
    // ignore storage quota errors
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent<NotesPageDisplayPrefs>(
        NOTES_PAGE_DISPLAY_PREFS_SYNC_EVENT,
        { detail: sanitized },
      ),
    );
  }
  return sanitized;
}

export function clearNoteWidthOverrides(): void {
  try {
    localStorage.removeItem(NOTES_FULL_WIDTH_MAP_STORAGE_KEY);
  } catch {
    // ignore
  }
}

// ============================================================================
// Lists Item Note Editor Typography (Device-local, excluded from R2 sync)
// ============================================================================

export const LISTS_EDITOR_DISPLAY_PREFS_STORAGE_KEY =
  "kanso_lists_editor_display_prefs_v1";
export const LISTS_EDITOR_DISPLAY_PREFS_SYNC_EVENT =
  "kanso:lists-editor-display-prefs-change";

export const DEFAULT_LISTS_EDITOR_DISPLAY_PREFS: ReaderDisplayPrefs = {
  ...DEFAULT_NOTES_DISPLAY_PREFS,
  fontSize: 14,
  lineHeight: 1.55,
  headingScale: 0.95,
};

export function loadListsEditorDisplayPrefs(): ReaderDisplayPrefs {
  try {
    const raw = localStorage.getItem(LISTS_EDITOR_DISPLAY_PREFS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_LISTS_EDITOR_DISPLAY_PREFS };
    return sanitizeReaderDisplayPrefs(
      JSON.parse(raw) as Partial<ReaderDisplayPrefs>,
      DEFAULT_LISTS_EDITOR_DISPLAY_PREFS,
    );
  } catch {
    return { ...DEFAULT_LISTS_EDITOR_DISPLAY_PREFS };
  }
}

export function saveListsEditorDisplayPrefs(
  prefs: ReaderDisplayPrefs,
): ReaderDisplayPrefs {
  const sanitized = sanitizeReaderDisplayPrefs(
    prefs,
    DEFAULT_LISTS_EDITOR_DISPLAY_PREFS,
  );
  try {
    localStorage.setItem(
      LISTS_EDITOR_DISPLAY_PREFS_STORAGE_KEY,
      JSON.stringify(sanitized),
    );
  } catch {
    // ignore storage errors
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent<ReaderDisplayPrefs>(
        LISTS_EDITOR_DISPLAY_PREFS_SYNC_EVENT,
        { detail: sanitized },
      ),
    );
  }
  return sanitized;
}

// ============================================================================
// Lists Quick-Edit Modal Pane Widths (Device-local, excluded from R2 sync)
// ============================================================================

export interface ListsQuickEditLayoutPrefs {
  leftPaneWidth: number; // px (520..1100)
  rightPaneWidth: number; // px (280..520)
}

export const LISTS_QUICK_EDIT_LAYOUT_PREFS_STORAGE_KEY =
  "kanso_lists_quick_edit_layout_prefs_v1";
export const LISTS_QUICK_EDIT_LAYOUT_PREFS_SYNC_EVENT =
  "kanso:lists-quick-edit-layout-prefs-change";

export const DEFAULT_LISTS_QUICK_EDIT_LAYOUT_PREFS: ListsQuickEditLayoutPrefs = {
  leftPaneWidth: 760,
  rightPaneWidth: 360,
};

export function sanitizeListsQuickEditLayoutPrefs(
  raw: Partial<ListsQuickEditLayoutPrefs> | null | undefined,
): ListsQuickEditLayoutPrefs {
  if (!raw || typeof raw !== "object") {
    return { ...DEFAULT_LISTS_QUICK_EDIT_LAYOUT_PREFS };
  }
  return {
    leftPaneWidth: Math.round(
      clampNum(
        raw.leftPaneWidth,
        520,
        1100,
        DEFAULT_LISTS_QUICK_EDIT_LAYOUT_PREFS.leftPaneWidth,
      ),
    ),
    rightPaneWidth: Math.round(
      clampNum(
        raw.rightPaneWidth,
        280,
        520,
        DEFAULT_LISTS_QUICK_EDIT_LAYOUT_PREFS.rightPaneWidth,
      ),
    ),
  };
}

export function loadListsQuickEditLayoutPrefs(): ListsQuickEditLayoutPrefs {
  try {
    const raw = localStorage.getItem(LISTS_QUICK_EDIT_LAYOUT_PREFS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_LISTS_QUICK_EDIT_LAYOUT_PREFS };
    return sanitizeListsQuickEditLayoutPrefs(
      JSON.parse(raw) as Partial<ListsQuickEditLayoutPrefs>,
    );
  } catch {
    return { ...DEFAULT_LISTS_QUICK_EDIT_LAYOUT_PREFS };
  }
}

export function saveListsQuickEditLayoutPrefs(
  prefs: ListsQuickEditLayoutPrefs,
): ListsQuickEditLayoutPrefs {
  const sanitized = sanitizeListsQuickEditLayoutPrefs(prefs);
  try {
    localStorage.setItem(
      LISTS_QUICK_EDIT_LAYOUT_PREFS_STORAGE_KEY,
      JSON.stringify(sanitized),
    );
  } catch {
    // ignore storage errors
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent<ListsQuickEditLayoutPrefs>(
        LISTS_QUICK_EDIT_LAYOUT_PREFS_SYNC_EVENT,
        { detail: sanitized },
      ),
    );
  }
  return sanitized;
}
