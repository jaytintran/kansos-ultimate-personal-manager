import { buildListTreeIndex, getDescendantListIds } from "./listTree";
import type {
  ListCollection,
  ListCollectionType,
  ListItem,
  ListItemStatus,
  ListSpace,
} from "../types";

export const DEFAULT_LIST_COLOR = "#4f46e5";

export function normalizeListCollectionType(
  raw?: string | null,
): ListCollectionType {
  if (raw === "reference" || raw === "resources") {
    return "reference";
  }
  return "checklist";
}

export function isReferenceList(
  list?: Pick<ListCollection, "listType"> | null,
): boolean {
  return normalizeListCollectionType(list?.listType) === "reference";
}

export function migrateListCollections(
  lists: ListCollection[],
): ListCollection[] {
  return lists.map((list) => {
    const normalizedType = normalizeListCollectionType(list.listType);
    if (list.listType === normalizedType) return list;
    return {
      ...list,
      listType: normalizedType,
    };
  });
}

export function resolveSpaceOrListIcon(
  rawIcon?: string,
  fallback = "LayoutGrid",
): string {
  if (!rawIcon || !rawIcon.trim()) return fallback;
  return rawIcon;
}

export interface ResolvedListSpace {
  space: ListSpace;
  directPickedListIds: Set<string>;
  includedListIds: Set<string>;
  entryLists: ListCollection[];
  includedLists: ListCollection[];
  explicitPinnedItems: ListItem[];
  pinnedItemIdSet: Set<string>;
  ruleMatchedItems: ListItem[];
  standaloneExtraItems: ListItem[];
  allMatchedItems: ListItem[];
  pinnedStripItems: ListItem[];
  hasDynamicRules: boolean;
}

export function resolveListSpace(params: {
  space: ListSpace;
  lists: ListCollection[];
  listMap: Map<string, ListCollection>;
  allItems: ListItem[];
}): ResolvedListSpace {
  const { space, lists, listMap, allItems } = params;
  const { childrenMap } = buildListTreeIndex(lists);

  const directPickedListIds = new Set<string>(
    (space.listIds || []).filter((id) => listMap.has(id)),
  );

  // Automatically include all nested descendant sublists of picked lists
  const includedListIds = new Set<string>();
  for (const listId of directPickedListIds) {
    const desc = getDescendantListIds(listId, childrenMap);
    for (const d of desc) {
      includedListIds.add(d);
    }
  }

  const includedLists = lists.filter((l) => includedListIds.has(l.id));
  const entryLists = includedLists.filter(
    (l) => !l.parentId || !includedListIds.has(l.parentId),
  );

  const itemById = new Map(allItems.map((it) => [it.id, it]));
  const explicitPinnedItems: ListItem[] = [];
  const pinnedItemIdSet = new Set<string>();
  for (const itemId of space.pinnedItemIds || []) {
    const found = itemById.get(itemId);
    if (found && !pinnedItemIdSet.has(found.id)) {
      pinnedItemIdSet.add(found.id);
      explicitPinnedItems.push(found);
    }
  }

  const cleanTags = (space.filterTags || [])
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean);
  const filterTagSet = new Set(cleanTags);
  const filterStatuses = (space.filterStatuses || []).filter(
    (s): s is ListItemStatus => Boolean(s),
  );
  const filterStatusSet = new Set<ListItemStatus>(filterStatuses);
  const hasDynamicRules = filterTagSet.size > 0 || filterStatusSet.size > 0;

  const ruleMatchedItems: ListItem[] = [];
  if (hasDynamicRules) {
    for (const item of allItems) {
      const tagOk =
        filterTagSet.size === 0 ||
        (item.tags || []).some((t) =>
          filterTagSet.has(t.trim().toLowerCase()),
        );
      const statusOk =
        filterStatusSet.size === 0 || filterStatusSet.has(item.status);
      if (tagOk && statusOk) {
        ruleMatchedItems.push(item);
      }
    }
  }

  const allMatchedMap = new Map<string, ListItem>();
  for (const item of allItems) {
    if (includedListIds.has(item.listId)) {
      allMatchedMap.set(item.id, item);
    }
  }
  for (const item of explicitPinnedItems) {
    allMatchedMap.set(item.id, item);
  }
  for (const item of ruleMatchedItems) {
    allMatchedMap.set(item.id, item);
  }

  const allMatchedItems = Array.from(allMatchedMap.values());
  const standaloneExtraItems = allMatchedItems.filter(
    (item) => !includedListIds.has(item.listId),
  );

  return {
    space,
    directPickedListIds,
    includedListIds,
    entryLists,
    includedLists,
    explicitPinnedItems,
    pinnedItemIdSet,
    ruleMatchedItems,
    standaloneExtraItems,
    allMatchedItems,
    pinnedStripItems: explicitPinnedItems,
    hasDynamicRules,
  };
}
