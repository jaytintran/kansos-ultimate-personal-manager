import type {
  AppFontId,
  DisplayFontId,
  MonoFontId,
  NotesFontId,
  WorkspaceSettings,
} from "../types";

export interface FontOption<TId extends string = string> {
  id: TId;
  label: string;
  category: string;
  description: string;
  cssStack: string;
  sample: string;
  badge?: string;
}

export interface FontPairingPreset {
  id: string;
  name: string;
  tagline: string;
  fontBody: AppFontId;
  fontDisplay: DisplayFontId;
  fontNotes: NotesFontId;
  fontMono: MonoFontId;
}

export const DEFAULT_FONT_BODY: AppFontId = "dm-sans";
export const DEFAULT_FONT_DISPLAY: DisplayFontId = "plus-jakarta-sans";
export const DEFAULT_FONT_NOTES: NotesFontId = "match";
export const DEFAULT_FONT_MONO: MonoFontId = "jetbrains-mono";

export const APP_FONT_OPTIONS: FontOption<AppFontId>[] = [
  {
    id: "dm-sans",
    label: "DM Sans",
    category: "Geometric Sans",
    description: "Warm, balanced default for calm daily scanning",
    cssStack: "'DM Sans', -apple-system, BlinkMacSystemFont, sans-serif",
    sample: "Focus on one meaningful task",
    badge: "Default",
  },
  {
    id: "inter",
    label: "Inter",
    category: "UI Precision",
    description: "Ultra-legible neutral sans for dense lists & tables",
    cssStack: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
    sample: "Focus on one meaningful task",
  },
  {
    id: "geist",
    label: "Geist",
    category: "Modern Neo-Grotesque",
    description: "Razor-sharp modern UI proportions with crisp tabular numerals",
    cssStack: "'Geist', -apple-system, BlinkMacSystemFont, sans-serif",
    sample: "Focus on one meaningful task",
  },
  {
    id: "manrope",
    label: "Manrope",
    category: "Clean Neo-Grotesque",
    description: "Refined geometric proportions with airy Nordic poise",
    cssStack: "'Manrope', -apple-system, BlinkMacSystemFont, sans-serif",
    sample: "Focus on one meaningful task",
  },
  {
    id: "ibm-plex-sans",
    label: "IBM Plex Sans",
    category: "Humanist Technical",
    description: "Structured, disciplined clarity for finance & systems",
    cssStack: "'IBM Plex Sans', -apple-system, BlinkMacSystemFont, sans-serif",
    sample: "Focus on one meaningful task",
  },
  {
    id: "be-vietnam-pro",
    label: "Be Vietnam Pro",
    category: "Multilingual Sans",
    description: "Crisp humanist sans with balanced Latin & Vietnamese diacritics",
    cssStack: "'Be Vietnam Pro', -apple-system, BlinkMacSystemFont, sans-serif",
    sample: "Focus on one meaningful task",
  },
  {
    id: "system",
    label: "System Default",
    category: "Native OS",
    description: "Uses your device native UI font with zero webfont load",
    cssStack:
      "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
    sample: "Focus on one meaningful task",
  },
];

export const DISPLAY_FONT_OPTIONS: FontOption<DisplayFontId>[] = [
  {
    id: "match",
    label: "Match App Font",
    category: "Unified",
    description: "Inherits your primary App Interface font",
    cssStack: "inherit",
    sample: "Today's Focus & Notes",
  },
  {
    id: "plus-jakarta-sans",
    label: "Plus Jakarta Sans",
    category: "Geometric Display",
    description: "Kanso's crisp default for headings, view titles & modals",
    cssStack:
      "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif",
    sample: "Today's Focus & Notes",
    badge: "Default",
  },
  {
    id: "bricolage-grotesque",
    label: "Bricolage Grotesque",
    category: "Expressive Grotesk",
    description: "Distinctive editorial personality for headings & titles",
    cssStack:
      "'Bricolage Grotesque', -apple-system, BlinkMacSystemFont, sans-serif",
    sample: "Today's Focus & Notes",
  },
  {
    id: "source-serif-4",
    label: "Source Serif 4",
    category: "Editorial Serif",
    description: "Warm literary headings for Paper & journaling themes",
    cssStack: "'Source Serif 4', Georgia, Cambria, 'Times New Roman', serif",
    sample: "Today's Focus & Notes",
  },
  {
    id: "newsreader",
    label: "Newsreader",
    category: "Magazine Serif",
    description: "High-craft editorial serif headers paired with sans UI",
    cssStack: "'Newsreader', Georgia, Cambria, 'Times New Roman', serif",
    sample: "Today's Focus & Notes",
  },
];

export const NOTES_FONT_OPTIONS: FontOption<NotesFontId>[] = [
  {
    id: "match",
    label: "Match App Font",
    category: "Unified",
    description: "Follows your App Interface font across Notes",
    cssStack: "inherit",
    sample: "Write quietly without distractions.",
    badge: "Default",
  },
  {
    id: "source-serif-4",
    label: "Source Serif 4",
    category: "Editorial Serif",
    description: "Warm magazine & essay readability in the note editor",
    cssStack: "'Source Serif 4', Georgia, Cambria, 'Times New Roman', serif",
    sample: "Write quietly without distractions.",
  },
  {
    id: "literata",
    label: "Literata",
    category: "Book Serif",
    description: "Comfortable, open serif crafted for long writing sessions",
    cssStack: "'Literata', Georgia, Cambria, 'Times New Roman', serif",
    sample: "Write quietly without distractions.",
  },
  {
    id: "newsreader",
    label: "Newsreader",
    category: "Editorial Serif",
    description: "Crisp literary contrast with graceful italics",
    cssStack: "'Newsreader', Georgia, Cambria, 'Times New Roman', serif",
    sample: "Write quietly without distractions.",
  },
  {
    id: "ibm-plex-mono",
    label: "IBM Plex Mono",
    category: "Typewriter Mono",
    description: "Structured plaintext markdown & distraction-free draftsman feel",
    cssStack: "'IBM Plex Mono', ui-monospace, SFMono-Regular, monospace",
    sample: "Write quietly without distractions.",
  },
];

export const MONO_FONT_OPTIONS: FontOption<MonoFontId>[] = [
  {
    id: "jetbrains-mono",
    label: "JetBrains Mono",
    category: "Code Mono",
    description: "Tall x-height & crisp syntax clarity for code & math",
    cssStack: "'JetBrains Mono', ui-monospace, SFMono-Regular, monospace",
    sample: "const focus = calm(08);",
    badge: "Default",
  },
  {
    id: "ibm-plex-mono",
    label: "IBM Plex Mono",
    category: "Technical Mono",
    description: "Precision monospace built for code blocks, terminal & snippets",
    cssStack: "'IBM Plex Mono', ui-monospace, SFMono-Regular, monospace",
    sample: "const focus = calm(08);",
  },
  {
    id: "system-mono",
    label: "System Mono",
    category: "Native OS",
    description: "Uses SF Mono / Cascadia / Consolas from your OS",
    cssStack: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
    sample: "const focus = calm(08);",
  },
];

export const FONT_PAIRING_PRESETS: FontPairingPreset[] = [
  {
    id: "kanso-default",
    name: "Kanso Default",
    tagline: "DM Sans + Plus Jakarta Sans + JetBrains Mono",
    fontBody: "dm-sans",
    fontDisplay: "plus-jakarta-sans",
    fontNotes: "match",
    fontMono: "jetbrains-mono",
  },
  {
    id: "editorial-paper",
    name: "Editorial Studio",
    tagline: "Inter UI + Newsreader Titles + Source Serif Notes",
    fontBody: "inter",
    fontDisplay: "newsreader",
    fontNotes: "source-serif-4",
    fontMono: "ibm-plex-mono",
  },
  {
    id: "modern-atelier",
    name: "Modern Atelier",
    tagline: "Manrope + Bricolage Grotesque + Literata",
    fontBody: "manrope",
    fontDisplay: "bricolage-grotesque",
    fontNotes: "literata",
    fontMono: "ibm-plex-mono",
  },
  {
    id: "technical-focus",
    name: "Technical Focus",
    tagline: "Geist UI + Unified Headings + JetBrains Mono",
    fontBody: "geist",
    fontDisplay: "match",
    fontNotes: "match",
    fontMono: "jetbrains-mono",
  },
];

const APP_FONT_SET = new Set<string>(APP_FONT_OPTIONS.map((f) => f.id));
const DISPLAY_FONT_SET = new Set<string>(DISPLAY_FONT_OPTIONS.map((f) => f.id));
const NOTES_FONT_SET = new Set<string>(NOTES_FONT_OPTIONS.map((f) => f.id));
const MONO_FONT_SET = new Set<string>(MONO_FONT_OPTIONS.map((f) => f.id));

const SERIF_FONT_STACKS: Record<string, string> = {
  "source-serif-4":
    "'Source Serif 4', Georgia, Cambria, 'Times New Roman', serif",
  literata: "'Literata', Georgia, Cambria, 'Times New Roman', serif",
  newsreader: "'Newsreader', Georgia, Cambria, 'Times New Roman', serif",
};

export function normalizeFontSettings(
  settings?: Partial<WorkspaceSettings> | null,
): {
  fontBody: AppFontId;
  fontDisplay: DisplayFontId;
  fontNotes: NotesFontId;
  fontMono: MonoFontId;
} {
  const fontBody =
    settings?.fontBody && APP_FONT_SET.has(settings.fontBody)
      ? settings.fontBody
      : DEFAULT_FONT_BODY;
  const fontDisplay =
    settings?.fontDisplay && DISPLAY_FONT_SET.has(settings.fontDisplay)
      ? settings.fontDisplay
      : DEFAULT_FONT_DISPLAY;
  const fontNotes =
    settings?.fontNotes && NOTES_FONT_SET.has(settings.fontNotes)
      ? settings.fontNotes
      : DEFAULT_FONT_NOTES;
  const fontMono =
    settings?.fontMono && MONO_FONT_SET.has(settings.fontMono)
      ? settings.fontMono
      : DEFAULT_FONT_MONO;
  return { fontBody, fontDisplay, fontNotes, fontMono };
}

export function resolveWorkspaceFontStacks(
  settings?: Partial<WorkspaceSettings> | null,
) {
  const normalized = normalizeFontSettings(settings);
  const bodyOption =
    APP_FONT_OPTIONS.find((f) => f.id === normalized.fontBody) ??
    APP_FONT_OPTIONS[0];
  const displayOption =
    DISPLAY_FONT_OPTIONS.find((f) => f.id === normalized.fontDisplay) ??
    DISPLAY_FONT_OPTIONS[1];
  const notesOption =
    NOTES_FONT_OPTIONS.find((f) => f.id === normalized.fontNotes) ??
    NOTES_FONT_OPTIONS[0];
  const monoOption =
    MONO_FONT_OPTIONS.find((f) => f.id === normalized.fontMono) ??
    MONO_FONT_OPTIONS[0];

  const bodyStack = bodyOption.cssStack;
  const displayStack =
    displayOption.id === "match" ? bodyStack : displayOption.cssStack;
  const notesStack =
    notesOption.id === "match" ? bodyStack : notesOption.cssStack;
  const monoStack = monoOption.cssStack;
  const serifStack =
    SERIF_FONT_STACKS[notesOption.id] ??
    SERIF_FONT_STACKS[displayOption.id] ??
    SERIF_FONT_STACKS["source-serif-4"];

  return {
    ...normalized,
    bodyOption,
    displayOption,
    notesOption,
    monoOption,
    bodyStack,
    displayStack,
    notesStack,
    serifStack,
    monoStack,
  };
}

export function applyWorkspaceFonts(
  settings?: Partial<WorkspaceSettings> | null,
) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  const { bodyStack, displayStack, notesStack, serifStack, monoStack } =
    resolveWorkspaceFontStacks(settings);
  root.style.setProperty("--kanso-font-body", bodyStack);
  root.style.setProperty("--kanso-font-display", displayStack);
  root.style.setProperty("--kanso-font-notes", notesStack);
  root.style.setProperty("--kanso-font-serif", serifStack);
  root.style.setProperty("--kanso-font-mono", monoStack);
  root.style.setProperty("--font-sans", bodyStack);
  root.style.setProperty("--font-serif", serifStack);
  root.style.setProperty("--font-mono", monoStack);
}
