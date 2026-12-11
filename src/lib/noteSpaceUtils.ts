import { getNotebookDescendantIds } from "./noteGraphUtils";
import type { Entry, NoteNotebook, NoteSpace, NoteStatus } from "../types";

const LEGACY_EMOJI_ICON_MAP: Record<string, string> = {
  "📚": "BookOpen",
  "🌿": "Leaf",
  "✍️": "PenLine",
  "📓": "NotebookPen",
  "📝": "FileText",
};

export function resolveSpaceOrNotebookIcon(
  rawIcon?: string,
  fallback = "LayoutGrid",
): string {
  if (!rawIcon) return fallback;
  return LEGACY_EMOJI_ICON_MAP[rawIcon] || rawIcon;
}

export interface ResolvedNoteSpace {
  space: NoteSpace;
  directPickedNotebookIds: Set<string>;
  includedNotebookIds: Set<string>;
  entryNotebooks: NoteNotebook[];
  includedNotebooks: NoteNotebook[];
  explicitPinnedNotes: Entry[];
  pinnedNoteIdSet: Set<string>;
  ruleMatchedNotes: Entry[];
  standaloneExtraNotes: Entry[];
  allMatchedNotes: Entry[];
  pinnedStripNotes: Entry[];
  hasDynamicRules: boolean;
}

export function resolveNoteSpace(params: {
  space: NoteSpace;
  notebooks: NoteNotebook[];
  notebookMap: Map<string, NoteNotebook>;
  allNotes: Entry[];
}): ResolvedNoteSpace {
  const { space, notebooks, notebookMap, allNotes } = params;

  const directPickedNotebookIds = new Set<string>(
    (space.notebookIds || []).filter((id) => notebookMap.has(id)),
  );

  const includedNotebookIds = new Set<string>();
  for (const nbId of directPickedNotebookIds) {
    includedNotebookIds.add(nbId);
    const desc = getNotebookDescendantIds(nbId, notebooks);
    for (const d of desc) {
      includedNotebookIds.add(d);
    }
  }

  const includedNotebooks = notebooks.filter((nb) =>
    includedNotebookIds.has(nb.id),
  );

  const entryNotebooks = includedNotebooks.filter(
    (nb) => !nb.parentId || !includedNotebookIds.has(nb.parentId),
  );

  const noteById = new Map(allNotes.map((n) => [n.id, n]));
  const explicitPinnedNotes: Entry[] = [];
  const pinnedNoteIdSet = new Set<string>();
  for (const noteId of space.pinnedNoteIds || []) {
    const found = noteById.get(noteId);
    if (found && !pinnedNoteIdSet.has(found.id)) {
      pinnedNoteIdSet.add(found.id);
      explicitPinnedNotes.push(found);
    }
  }

  const cleanTags = (space.filterTags || [])
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean);
  const filterTagSet = new Set(cleanTags);
  const filterStatuses = (space.filterStatuses || []).filter(
    (s): s is NoteStatus => Boolean(s),
  );
  const filterStatusSet = new Set<NoteStatus>(filterStatuses);
  const hasDynamicRules = filterTagSet.size > 0 || filterStatusSet.size > 0;

  const ruleMatchedNotes: Entry[] = [];
  if (hasDynamicRules) {
    for (const n of allNotes) {
      const tagOk =
        filterTagSet.size === 0 ||
        (n.tags || []).some((t) => filterTagSet.has(t.trim().toLowerCase()));
      const effectiveStatus: NoteStatus = n.noteStatus ?? "active";
      const statusOk =
        filterStatusSet.size === 0 || filterStatusSet.has(effectiveStatus);
      if (tagOk && statusOk) {
        ruleMatchedNotes.push(n);
      }
    }
  }

  const allMatchedMap = new Map<string, Entry>();
  for (const n of allNotes) {
    if (n.notebookId && includedNotebookIds.has(n.notebookId)) {
      allMatchedMap.set(n.id, n);
    }
  }
  for (const n of explicitPinnedNotes) {
    allMatchedMap.set(n.id, n);
  }
  for (const n of ruleMatchedNotes) {
    allMatchedMap.set(n.id, n);
  }

  const allMatchedNotes = Array.from(allMatchedMap.values());
  const standaloneExtraNotes = allMatchedNotes.filter(
    (n) => !n.notebookId || !includedNotebookIds.has(n.notebookId),
  );

  const pinnedStripMap = new Map<string, Entry>();
  for (const n of explicitPinnedNotes) {
    pinnedStripMap.set(n.id, n);
  }
  for (const n of allMatchedNotes) {
    if (n.pinned && !pinnedStripMap.has(n.id)) {
      pinnedStripMap.set(n.id, n);
    }
  }
  const pinnedStripNotes = Array.from(pinnedStripMap.values());

  return {
    space,
    directPickedNotebookIds,
    includedNotebookIds,
    entryNotebooks,
    includedNotebooks,
    explicitPinnedNotes,
    pinnedNoteIdSet,
    ruleMatchedNotes,
    standaloneExtraNotes,
    allMatchedNotes,
    pinnedStripNotes,
    hasDynamicRules,
  };
}
