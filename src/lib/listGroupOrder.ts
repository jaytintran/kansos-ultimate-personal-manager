import type { ListsGroupOrderKind, ListsScopeGroupPrefs } from "../types";

export function isGroupOrderKind(value: string): value is ListsGroupOrderKind {
  return (
    value === "status" ||
    value === "sublist" ||
    value === "tag" ||
    value === "topic" ||
    value === "date" ||
    value === "provider" ||
    value === "platform"
  );
}

/**
 * Applies a saved custom group key order while appending any newly discovered
 * groups at the end in their original default sequential order.
 */
export function applyCustomGroupOrder<T extends { key: string }>(
  groups: T[],
  savedOrder?: string[],
): T[] {
  if (!savedOrder || savedOrder.length === 0 || groups.length <= 1) {
    return groups;
  }
  const indexByKey = new Map<string, number>();
  savedOrder.forEach((key, idx) => {
    if (!indexByKey.has(key)) {
      indexByKey.set(key, idx);
    }
  });
  const ordered: Array<{ item: T; customIdx: number | undefined; origIdx: number }> =
    groups.map((item, origIdx) => ({
      item,
      customIdx: indexByKey.get(item.key),
      origIdx,
    }));
  ordered.sort((a, b) => {
    if (a.customIdx !== undefined && b.customIdx !== undefined) {
      return a.customIdx - b.customIdx;
    }
    if (a.customIdx !== undefined) return -1;
    if (b.customIdx !== undefined) return 1;
    return a.origIdx - b.origIdx;
  });
  return ordered.map((entry) => entry.item);
}

export function getHiddenGroupSet(
  prefs: ListsScopeGroupPrefs | undefined,
  kind: ListsGroupOrderKind,
): Set<string> {
  return new Set(prefs?.hidden?.[kind] ?? []);
}

export function getCollapsedGroupSet(
  prefs: ListsScopeGroupPrefs | undefined,
  kind: ListsGroupOrderKind,
): Set<string> {
  return new Set(prefs?.collapsed?.[kind] ?? []);
}

export function getSavedGroupOrder(
  prefs: ListsScopeGroupPrefs | undefined,
  kind: ListsGroupOrderKind,
): string[] {
  return prefs?.order?.[kind] ?? [];
}

export function setGroupOrder(
  prev: ListsScopeGroupPrefs,
  kind: ListsGroupOrderKind,
  orderedKeys: string[],
): ListsScopeGroupPrefs {
  return {
    ...prev,
    order: {
      ...(prev.order ?? {}),
      [kind]: orderedKeys,
    },
  };
}

export function resetGroupOrder(
  prev: ListsScopeGroupPrefs,
  kind: ListsGroupOrderKind,
): ListsScopeGroupPrefs {
  const nextOrder = { ...(prev.order ?? {}) };
  delete nextOrder[kind];
  return {
    ...prev,
    order: nextOrder,
  };
}

export function toggleGroupHiddenKey(
  prev: ListsScopeGroupPrefs,
  kind: ListsGroupOrderKind,
  key: string,
): ListsScopeGroupPrefs {
  const current = new Set(prev.hidden?.[kind] ?? []);
  if (current.has(key)) current.delete(key);
  else current.add(key);
  return {
    ...prev,
    hidden: {
      ...(prev.hidden ?? {}),
      [kind]: Array.from(current),
    },
  };
}

export function showAllGroupKeys(
  prev: ListsScopeGroupPrefs,
  kind: ListsGroupOrderKind,
): ListsScopeGroupPrefs {
  const nextHidden = { ...(prev.hidden ?? {}) };
  delete nextHidden[kind];
  return {
    ...prev,
    hidden: nextHidden,
  };
}

export function toggleGroupCollapsedKey(
  prev: ListsScopeGroupPrefs,
  kind: ListsGroupOrderKind,
  key: string,
): ListsScopeGroupPrefs {
  const current = new Set(prev.collapsed?.[kind] ?? []);
  if (current.has(key)) current.delete(key);
  else current.add(key);
  return {
    ...prev,
    collapsed: {
      ...(prev.collapsed ?? {}),
      [kind]: Array.from(current),
    },
  };
}

export function moveKeyInArray(
  keys: string[],
  draggedKey: string,
  targetKey: string,
  position: "before" | "after" = "before",
): string[] {
  if (!draggedKey || !targetKey || draggedKey === targetKey) return keys;
  const remaining = keys.filter((k) => k !== draggedKey);
  const targetIdx = remaining.indexOf(targetKey);
  if (targetIdx === -1) return keys;
  const insertIdx = position === "before" ? targetIdx : targetIdx + 1;
  return [
    ...remaining.slice(0, insertIdx),
    draggedKey,
    ...remaining.slice(insertIdx),
  ];
}

export function normalizeKanbanGroupKey(col: {
  id: string;
  status?: string;
  listId?: string;
  tag?: string;
}): string {
  if (col.status) return col.status;
  if (col.listId) return col.id.startsWith("sublist:") ? col.id : `sublist:${col.listId}`;
  if (col.tag) return col.tag;
  return col.id;
}
