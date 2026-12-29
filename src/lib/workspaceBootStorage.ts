import type { KansoWorkspace, WorkspaceSettings } from "../types";
import { syncNativeStatusBar } from "../utils/nativeStatusBar";
import { applyWorkspaceFonts, normalizeFontSettings } from "./fonts";

export const THEME_CACHE_KEY = "kanso_theme_cache_v1";
export const PENDING_DELTA_KEY = "kanso_pending_delta_v1";

const MAX_PENDING_DELTA_BYTES = 512 * 1024;

export interface CachedBootTheme {
  theme: WorkspaceSettings["theme"];
  colorMode: WorkspaceSettings["colorMode"];
  uiStyle?: WorkspaceSettings["uiStyle"];
  fontBody?: WorkspaceSettings["fontBody"];
  fontDisplay?: WorkspaceSettings["fontDisplay"];
  fontNotes?: WorkspaceSettings["fontNotes"];
  fontMono?: WorkspaceSettings["fontMono"];
}

export function loadCachedBootTheme(
  legacyWorkspaceKey = "kanso_workspace_v1",
): CachedBootTheme | null {
  if (typeof localStorage === "undefined") return null;
  try {
    const raw = localStorage.getItem(THEME_CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<CachedBootTheme>;
      if (parsed && parsed.theme && parsed.colorMode) {
        return {
          theme: parsed.theme,
          colorMode: parsed.colorMode,
          uiStyle: parsed.uiStyle,
          fontBody: parsed.fontBody,
          fontDisplay: parsed.fontDisplay,
          fontNotes: parsed.fontNotes,
          fontMono: parsed.fontMono,
        };
      }
    }
    // Bootstrap from legacy workspace key on first post-migration load
    const legacyRaw = localStorage.getItem(legacyWorkspaceKey);
    if (legacyRaw) {
      const parsedWs = JSON.parse(legacyRaw) as {
        settings?: Partial<WorkspaceSettings>;
      };
      if (parsedWs?.settings?.theme && parsedWs?.settings?.colorMode) {
        const boot: CachedBootTheme = {
          theme: parsedWs.settings.theme,
          colorMode: parsedWs.settings.colorMode,
          uiStyle: parsedWs.settings.uiStyle,
          fontBody: parsedWs.settings.fontBody,
          fontDisplay: parsedWs.settings.fontDisplay,
          fontNotes: parsedWs.settings.fontNotes,
          fontMono: parsedWs.settings.fontMono,
        };
        localStorage.setItem(THEME_CACHE_KEY, JSON.stringify(boot));
        return boot;
      }
    }
  } catch {
    // Ignore storage read errors
  }
  return null;
}

export function saveCachedBootTheme(settings: WorkspaceSettings): void {
  if (typeof localStorage === "undefined") return;
  try {
    const payload: CachedBootTheme = {
      theme: settings.theme,
      colorMode: settings.colorMode,
      uiStyle: settings.uiStyle,
      fontBody: settings.fontBody,
      fontDisplay: settings.fontDisplay,
      fontNotes: settings.fontNotes,
      fontMono: settings.fontMono,
    };
    localStorage.setItem(THEME_CACHE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore quota errors
  }
}

export function applyBootThemeToDocument(
  settings: Partial<WorkspaceSettings> | CachedBootTheme,
): void {
  if (typeof document === "undefined") return;
  const theme = settings.theme ?? "paper";
  const colorMode = settings.colorMode ?? "light";
  const uiStyle = settings.uiStyle ?? "editorial";
  const root = document.documentElement;
  root.setAttribute("data-theme", theme);
  root.setAttribute("data-ui-style", uiStyle);
  if (colorMode === "dark") {
    root.classList.add("dark");
  } else {
    root.classList.remove("dark");
  }
  void syncNativeStatusBar(theme, colorMode);
  applyWorkspaceFonts(
    normalizeFontSettings({
      fontBody: settings.fontBody,
      fontDisplay: settings.fontDisplay,
      fontNotes: settings.fontNotes,
      fontMono: settings.fontMono,
    }),
  );
}

interface ArrayIdDiff {
  kind: "array-diff";
  upserts: Array<{ id: string; item: Record<string, unknown> }>;
  deletes: string[];
  orderIds?: string[];
}

export interface PendingWorkspaceDelta {
  savedAt: number;
  updatedAt: string;
  fields: Record<string, unknown>;
}

function isIdRecordArray(val: unknown): val is Array<{ id: string }> {
  return (
    Array.isArray(val) &&
    val.every(
      (item) =>
        Boolean(item) &&
        typeof item === "object" &&
        typeof (item as { id?: unknown }).id === "string",
    )
  );
}

function computeArrayIdDiff(
  prevArr: Array<{ id: string }>,
  nextArr: Array<{ id: string }>,
): ArrayIdDiff {
  const prevMap = new Map<string, { id: string }>();
  for (const item of prevArr) prevMap.set(item.id, item);

  const nextIds = new Set<string>();
  const upserts: Array<{ id: string; item: Record<string, unknown> }> = [];
  for (const item of nextArr) {
    nextIds.add(item.id);
    const prevItem = prevMap.get(item.id);
    if (prevItem !== item) {
      upserts.push({
        id: item.id,
        item: item as unknown as Record<string, unknown>,
      });
    }
  }

  const deletes: string[] = [];
  for (const item of prevArr) {
    if (!nextIds.has(item.id)) deletes.push(item.id);
  }

  const orderChanged =
    prevArr.length !== nextArr.length ||
    prevArr.some((item, idx) => nextArr[idx]?.id !== item.id);

  return {
    kind: "array-diff",
    upserts,
    deletes,
    ...(orderChanged ? { orderIds: nextArr.map((i) => i.id) } : {}),
  };
}

/**
 * Computes and stores a compact pending delta in localStorage while an IndexedDB
 * commit is still in flight. Cleared as soon as IndexedDB commits.
 */
export function savePendingWorkspaceDelta(
  committedBase: KansoWorkspace,
  latest: KansoWorkspace,
): void {
  if (typeof localStorage === "undefined") return;
  try {
    const fields: Record<string, unknown> = {};
    const keys = new Set<string>([
      ...Object.keys(committedBase),
      ...Object.keys(latest),
    ]);

    for (const key of keys) {
      if (key === "bookBookmarks" || key === "bookHighlights") continue;
      const prevVal = (committedBase as unknown as Record<string, unknown>)[key];
      const nextVal = (latest as unknown as Record<string, unknown>)[key];
      if (prevVal === nextVal) continue;

      if (isIdRecordArray(prevVal) && isIdRecordArray(nextVal)) {
        fields[key] = computeArrayIdDiff(prevVal, nextVal);
      } else {
        fields[key] = nextVal ?? null;
      }
    }

    if (Object.keys(fields).length === 0) return;

    const payload: PendingWorkspaceDelta = {
      savedAt: Date.now(),
      updatedAt: latest.updatedAt,
      fields,
    };
    const serialized = JSON.stringify(payload);
    if (serialized.length > MAX_PENDING_DELTA_BYTES) {
      // Never risk filling localStorage with an oversized delta; retain updatedAt marker
      const minimal: PendingWorkspaceDelta = {
        savedAt: payload.savedAt,
        updatedAt: payload.updatedAt,
        fields: {},
      };
      localStorage.setItem(PENDING_DELTA_KEY, JSON.stringify(minimal));
      return;
    }
    localStorage.setItem(PENDING_DELTA_KEY, serialized);
  } catch {
    // Non-fatal: never block user interaction
  }
}

export function loadPendingWorkspaceDelta(): PendingWorkspaceDelta | null {
  if (typeof localStorage === "undefined") return null;
  try {
    const raw = localStorage.getItem(PENDING_DELTA_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PendingWorkspaceDelta>;
    if (!parsed || typeof parsed.updatedAt !== "string" || !parsed.fields) {
      return null;
    }
    return {
      savedAt: typeof parsed.savedAt === "number" ? parsed.savedAt : 0,
      updatedAt: parsed.updatedAt,
      fields: parsed.fields,
    };
  } catch {
    return null;
  }
}

export function clearPendingWorkspaceDelta(): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.removeItem(PENDING_DELTA_KEY);
  } catch {
    // Ignore
  }
}

export function applyPendingWorkspaceDelta(
  base: KansoWorkspace,
  delta: PendingWorkspaceDelta,
): { workspace: KansoWorkspace; applied: boolean } {
  const baseTime = Date.parse(base.updatedAt || "") || 0;
  const deltaTime = Date.parse(delta.updatedAt || "") || 0;
  if (deltaTime < baseTime || Object.keys(delta.fields).length === 0) {
    return { workspace: base, applied: false };
  }

  const next = { ...base } as unknown as Record<string, unknown>;
  for (const [key, value] of Object.entries(delta.fields)) {
    if (
      value &&
      typeof value === "object" &&
      (value as Partial<ArrayIdDiff>).kind === "array-diff"
    ) {
      const diff = value as ArrayIdDiff;
      const currentArr = Array.isArray(next[key])
        ? (next[key] as Array<{ id: string }>)
        : [];
      const deleteSet = new Set(diff.deletes || []);
      const upsertMap = new Map<string, Record<string, unknown>>();
      for (const u of diff.upserts || []) {
        if (u?.id) upsertMap.set(u.id, u.item);
      }

      const mergedMap = new Map<string, unknown>();
      for (const item of currentArr) {
        if (!item?.id || deleteSet.has(item.id)) continue;
        mergedMap.set(item.id, upsertMap.get(item.id) ?? item);
      }
      for (const [id, item] of upsertMap.entries()) {
        if (!mergedMap.has(id)) mergedMap.set(id, item);
      }

      if (Array.isArray(diff.orderIds) && diff.orderIds.length > 0) {
        const ordered: unknown[] = [];
        const seen = new Set<string>();
        for (const id of diff.orderIds) {
          if (mergedMap.has(id) && !seen.has(id)) {
            ordered.push(mergedMap.get(id));
            seen.add(id);
          }
        }
        for (const [id, item] of mergedMap.entries()) {
          if (!seen.has(id)) ordered.push(item);
        }
        next[key] = ordered;
      } else {
        next[key] = Array.from(mergedMap.values());
      }
    } else {
      next[key] = value;
    }
  }

  next.updatedAt = delta.updatedAt;
  return {
    workspace: next as unknown as KansoWorkspace,
    applied: true,
  };
}
