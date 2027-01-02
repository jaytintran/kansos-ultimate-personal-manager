// Device-local persistence for Split Mode navigation state across Notes, Lists, and AI Vault.
// Strictly excluded from SYNCED_VIEW_PREFERENCE_KEYS (never synced via Cloudflare R2).

const MAX_STORED_SCOPES = 120;

export const NOTES_SPLIT_NAV_MEMORY_KEY = "kanso_notes_split_nav_memory_v1";
export const LISTS_SPLIT_NAV_MEMORY_KEY = "kanso_lists_split_nav_memory_v1";
export const AI_VAULT_SPLIT_NAV_MEMORY_KEY = "kanso_ai_vault_split_nav_memory_v1";

export interface NotesSplitNavSnapshot {
  drillNotebookId: string | null;
  previewNotebookId: string | null;
  selectedSpaceId: string | null;
  selectedFacetKey: string | null;
  inlineEditorNoteId: string | null;
  expandedNbIds: Record<string, boolean>;
  lens?: string;
  rightLayout?: string;
  rightGroupBy?: string;
  rightThenBy?: string;
  folderGroupDepth?: "path" | "branch";
}

export interface ListsSplitNavSnapshot {
  drillSublistId?: string | null;
  previewBucketKey: string | null;
  inlineEditorItemId: string | null;
  expandedSublistIds: Record<string, boolean>;
  lens?: string;
  rightLayout?: string;
  rightGroupBy?: string;
  sublistGroupDepth?: "path" | "branch";
}

export interface AiVaultSplitNavSnapshot {
  drillFolderId?: string | null;
  previewBucketKey: string | null;
  inlineEditorChatId: string | null;
  expandedFolderIds: Record<string, boolean>;
  lens?: string;
  rightLayout?: string;
  rightGroupBy?: string;
  rightThenBy?: string;
  folderGroupDepth?: "path" | "branch";
  includeNested?: boolean;
}

function readMap<T>(storageKey: string): Record<string, T> {
  if (typeof localStorage === "undefined") return {};
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, T>;
    }
    return {};
  } catch {
    return {};
  }
}

export function loadSplitNavSnapshot<T>(
  storageKey: string,
  scopeKey: string,
): T | null {
  if (!scopeKey) return null;
  const map = readMap<T>(storageKey);
  return map[scopeKey] ?? null;
}

export function saveSplitNavSnapshot<T>(
  storageKey: string,
  scopeKey: string,
  snapshot: T,
): void {
  if (!scopeKey || typeof localStorage === "undefined") return;
  try {
    const map = readMap<T>(storageKey);
    // Refresh insertion order for simple LRU capping
    if (scopeKey in map) delete map[scopeKey];
    map[scopeKey] = snapshot;
    const keys = Object.keys(map);
    if (keys.length > MAX_STORED_SCOPES) {
      const overflow = keys.length - MAX_STORED_SCOPES;
      for (let i = 0; i < overflow; i += 1) {
        delete map[keys[i]];
      }
    }
    localStorage.setItem(storageKey, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Walks up parent links to resolve a valid container id if the remembered
 * node was deleted or moved outside the allowed root boundary.
 */
export function resolveValidAncestorId<T extends { id: string; parentId?: string | null }>(
  targetId: string | null | undefined,
  byId: Map<string, T>,
  stopAtRootId?: string | null,
): string | null {
  if (!targetId) return null;
  const visited = new Set<string>();
  let currId: string | null | undefined = targetId;
  while (currId && !visited.has(currId)) {
    visited.add(currId);
    const node = byId.get(currId);
    if (!node) return null;
    if (stopAtRootId && currId === stopAtRootId) return null;
    if (!stopAtRootId) return currId;
    // Verify currId actually descends from stopAtRootId
    let walk: string | null | undefined = node.parentId ?? null;
    const walkSeen = new Set<string>();
    while (walk && !walkSeen.has(walk)) {
      walkSeen.add(walk);
      if (walk === stopAtRootId) return currId;
      walk = byId.get(walk)?.parentId ?? null;
    }
    currId = node.parentId ?? null;
  }
  return null;
}

/**
 * When a remembered node itself is missing (deleted), falls back to the
 * nearest existing ancestor from a supplied parent chain map if available.
 */
export function resolveValidContainerOrNull<T extends { id: string; parentId?: string | null }>(
  targetId: string | null | undefined,
  byId: Map<string, T>,
  stopAtRootId?: string | null,
): string | null {
  return resolveValidAncestorId(targetId, byId, stopAtRootId);
}
