import type {
  KeyboardShortcutActionId,
  KeyboardShortcutsMap,
} from "../types";

export type ShortcutScope = "global" | "navigation" | "editor";

export interface KeyboardShortcutDefinition {
  id: KeyboardShortcutActionId;
  label: string;
  description: string;
  scope: ShortcutScope;
  /** Normalized canonical combo, e.g. "mod+shift+f". "mod" = Ctrl (Win/Linux) or Cmd (Mac). */
  defaultBinding: string;
  /** Human-readable scope tags for conflict checks & UI badges. */
  appliesTo: string;
}

export const SHORTCUT_SCOPE_META: Record<
  ShortcutScope,
  { label: string; description: string }
> = {
  global: {
    label: "Global",
    description: "Works anywhere inside the app.",
  },
  navigation: {
    label: "Navigation & Tabs",
    description: "Quick switchers, view search, and tabs.",
  },
  editor: {
    label: "Reading & Editing",
    description: "Inner-text search inside open notes, list items, and books.",
  },
};

export const KEYBOARD_SHORTCUT_DEFINITIONS: KeyboardShortcutDefinition[] = [
  {
    id: "globalSearch",
    label: "Global Master Search",
    description: "Search across all views, notes, lists, books, and logs.",
    scope: "global",
    defaultBinding: "mod+shift+f",
    appliesTo: "Everywhere",
  },
  {
    id: "openSettings",
    label: "Open Settings",
    description: "Toggle the Settings, Sync, and Storage modal.",
    scope: "global",
    defaultBinding: "mod+,",
    appliesTo: "Everywhere",
  },
  {
    id: "viewQuickSwitcher",
    label: "View Quick Switcher",
    description:
      "Open Quick Switcher (Notes, Lists, AI Vault, Library) or focus inline search (Timeline).",
    scope: "navigation",
    defaultBinding: "mod+k",
    appliesTo: "Notes, Lists, AI Vault, Library, Timeline",
  },
  {
    id: "newTab",
    label: "New Tab Hub",
    description: "Open the new-tab picker inside tabbed workspaces.",
    scope: "navigation",
    defaultBinding: "mod+t",
    appliesTo: "Lists, AI Vault",
  },
  {
    id: "findInItem",
    label: "Find in Current Item",
    description:
      "Open the floating find bar to search text inside an open note, list item, or book.",
    scope: "editor",
    defaultBinding: "mod+f",
    appliesTo: "Notes, List Items, Book Reader",
  },
];

export const KEYBOARD_SHORTCUT_MAP: Record<
  KeyboardShortcutActionId,
  KeyboardShortcutDefinition
> = KEYBOARD_SHORTCUT_DEFINITIONS.reduce(
  (acc, def) => {
    acc[def.id] = def;
    return acc;
  },
  {} as Record<KeyboardShortcutActionId, KeyboardShortcutDefinition>,
);

/** Live in-memory mirror of synced workspace.settings.keyboardShortcuts for editors & deep components. */
let activeShortcutsSnapshot: KeyboardShortcutsMap = {};
const shortcutListeners = new Set<() => void>();

export function setActiveKeyboardShortcuts(map?: KeyboardShortcutsMap): void {
  activeShortcutsSnapshot = map ? { ...map } : {};
  shortcutListeners.forEach((fn) => fn());
}

export function getActiveKeyboardShortcuts(): KeyboardShortcutsMap {
  return activeShortcutsSnapshot;
}

export function subscribeKeyboardShortcuts(listener: () => void): () => void {
  shortcutListeners.add(listener);
  return () => {
    shortcutListeners.delete(listener);
  };
}

export function isMacPlatform(): boolean {
  if (typeof navigator === "undefined") return false;
  const plat =
    (navigator as Navigator & { userAgentData?: { platform?: string } })
      .userAgentData?.platform ||
    navigator.platform ||
    navigator.userAgent ||
    "";
  return /mac|iphone|ipad|ipod/i.test(plat);
}

/** Normalize a key string into canonical lowercase form (e.g. " " -> "space"). */
function normalizeKeyToken(rawKey: string): string | null {
  const k = rawKey.toLowerCase();
  if (
    k === "control" ||
    k === "ctrl" ||
    k === "meta" ||
    k === "os" ||
    k === "command" ||
    k === "cmd" ||
    k === "shift" ||
    k === "alt" ||
    k === "option" ||
    k === "dead" ||
    k === "process" ||
    k === "unidentified"
  ) {
    return null;
  }
  if (k === " ") return "space";
  if (k === "escape" || k === "esc") return "escape";
  return k;
}

/** Canonicalize a stored shortcut string so modifier ordering is always deterministic. */
export function canonicalizeShortcut(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== "string") return null;
  const parts = raw
    .toLowerCase()
    .split("+")
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length === 0) return null;
  let mod = false;
  let alt = false;
  let shift = false;
  let key: string | null = null;
  for (const part of parts) {
    if (part === "mod" || part === "ctrl" || part === "control" || part === "cmd" || part === "meta") {
      mod = true;
    } else if (part === "alt" || part === "option") {
      alt = true;
    } else if (part === "shift") {
      shift = true;
    } else {
      key = normalizeKeyToken(part);
    }
  }
  if (!key) return null;
  const tokens: string[] = [];
  if (mod) tokens.push("mod");
  if (alt) tokens.push("alt");
  if (shift) tokens.push("shift");
  tokens.push(key);
  return tokens.join("+");
}

/** Resolve the effective binding for an action (returns null if explicitly unbound). */
export function resolveShortcutBinding(
  actionId: KeyboardShortcutActionId,
  overrides?: KeyboardShortcutsMap,
): string | null {
  const source = overrides ?? activeShortcutsSnapshot;
  if (source && Object.prototype.hasOwnProperty.call(source, actionId)) {
    const val = source[actionId];
    if (val === null || val === "") return null;
    return canonicalizeShortcut(val);
  }
  return KEYBOARD_SHORTCUT_MAP[actionId].defaultBinding;
}

/** Record a KeyboardEvent as a canonical shortcut string (requires at least one modifier for safety, or F-keys). */
export function shortcutFromKeyboardEvent(e: KeyboardEvent): string | null {
  const key = normalizeKeyToken(e.key);
  if (!key) return null;
  const hasMod = e.ctrlKey || e.metaKey;
  const hasAlt = e.altKey;
  const hasShift = e.shiftKey;
  const isFunctionKey = /^f([1-9]|1[0-2])$/i.test(key);
  if (!hasMod && !hasAlt && !isFunctionKey) return null;
  const tokens: string[] = [];
  if (hasMod) tokens.push("mod");
  if (hasAlt) tokens.push("alt");
  if (hasShift) tokens.push("shift");
  tokens.push(key);
  return tokens.join("+");
}

/** Test whether a KeyboardEvent matches a canonical shortcut string. */
export function matchesShortcut(
  e: KeyboardEvent,
  binding: string | null | undefined,
): boolean {
  const canonical = canonicalizeShortcut(binding);
  if (!canonical) return false;
  const parts = canonical.split("+");
  const targetKey = parts[parts.length - 1];
  const needMod = parts.includes("mod");
  const needAlt = parts.includes("alt");
  const needShift = parts.includes("shift");

  const hasMod = e.ctrlKey || e.metaKey;
  if (hasMod !== needMod) return false;
  if (e.altKey !== needAlt) return false;
  if (e.shiftKey !== needShift) return false;

  const eventKey = normalizeKeyToken(e.key);
  if (eventKey === targetKey) return true;

  // Fallback for shifted punctuation / layout variance using e.code for single letters
  if (targetKey.length === 1 && /^[a-z]$/.test(targetKey)) {
    return e.code.toLowerCase() === `key${targetKey}`;
  }
  return false;
}

/** Convenience helper combining resolve + match. */
export function matchesActionShortcut(
  e: KeyboardEvent,
  actionId: KeyboardShortcutActionId,
  overrides?: KeyboardShortcutsMap,
): boolean {
  return matchesShortcut(e, resolveShortcutBinding(actionId, overrides));
}

function formatKeyLabel(key: string): string {
  const mac = isMacPlatform();
  switch (key) {
    case "space":
      return "Space";
    case "escape":
      return "Esc";
    case "enter":
      return mac ? "↩" : "Enter";
    case "arrowup":
      return "↑";
    case "arrowdown":
      return "↓";
    case "arrowleft":
      return "←";
    case "arrowright":
      return "→";
    case "backspace":
      return mac ? "⌫" : "Backspace";
    case "tab":
      return mac ? "⇥" : "Tab";
    default:
      return key.length === 1 ? key.toUpperCase() : key[0].toUpperCase() + key.slice(1);
  }
}

/** Format a canonical binding for display using platform-native symbols. */
export function formatShortcutDisplay(
  binding: string | null | undefined,
): string {
  const canonical = canonicalizeShortcut(binding);
  if (!canonical) return "Unbound";
  const mac = isMacPlatform();
  const parts = canonical.split("+");
  const labels = parts.map((p) => {
    if (p === "mod") return mac ? "⌘" : "Ctrl";
    if (p === "alt") return mac ? "⌥" : "Alt";
    if (p === "shift") return mac ? "⇧" : "Shift";
    return formatKeyLabel(p);
  });
  return mac ? labels.join("") : labels.join("+");
}

/** Return display parts as individual keycap tokens. */
export function formatShortcutTokens(
  binding: string | null | undefined,
): string[] {
  const canonical = canonicalizeShortcut(binding);
  if (!canonical) return [];
  const mac = isMacPlatform();
  return canonical.split("+").map((p) => {
    if (p === "mod") return mac ? "⌘" : "Ctrl";
    if (p === "alt") return mac ? "⌥" : "Alt";
    if (p === "shift") return mac ? "⇧" : "Shift";
    return formatKeyLabel(p);
  });
}

/** Return all other actions that currently share the given binding. */
export function findShortcutConflicts(
  actionId: KeyboardShortcutActionId,
  candidateBinding: string | null | undefined,
  overrides?: KeyboardShortcutsMap,
): KeyboardShortcutDefinition[] {
  const canonical = canonicalizeShortcut(candidateBinding);
  if (!canonical) return [];
  return KEYBOARD_SHORTCUT_DEFINITIONS.filter((def) => {
    if (def.id === actionId) return false;
    return resolveShortcutBinding(def.id, overrides) === canonical;
  });
}

const HIGH_RISK_BROWSER_COMBOS = new Set([
  "mod+w",
  "mod+n",
  "mod+q",
  "mod+r",
  "mod+shift+n",
  "mod+shift+w",
  "mod+shift+t",
]);

export function getBrowserRiskWarning(
  binding: string | null | undefined,
): string | null {
  const canonical = canonicalizeShortcut(binding);
  if (!canonical) return null;
  if (HIGH_RISK_BROWSER_COMBOS.has(canonical)) {
    return "Reserved by most browsers — may close or reload the tab instead.";
  }
  return null;
}

/** Count how many shortcuts differ from their default binding. */
export function countCustomShortcuts(overrides?: KeyboardShortcutsMap): number {
  if (!overrides) return 0;
  let count = 0;
  for (const def of KEYBOARD_SHORTCUT_DEFINITIONS) {
    if (!Object.prototype.hasOwnProperty.call(overrides, def.id)) continue;
    const effective = resolveShortcutBinding(def.id, overrides);
    if (effective !== def.defaultBinding) count += 1;
  }
  return count;
}

/** Event dispatched inside the active view when the user presses Find in Current Item. */
export const FIND_IN_ITEM_EVENT = "kanso:find-in-item";

export function dispatchFindInItem(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(FIND_IN_ITEM_EVENT));
}
