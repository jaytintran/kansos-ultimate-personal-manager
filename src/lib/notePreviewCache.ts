import { getEffectiveEntryContent } from "./bodyStore";
import type { Entry, NoteBodyRecord } from "../types";
import {
  countWordsFromHtml,
  formatCompactDayHeading,
  stripHtmlToText,
  toLocalDateKey,
} from "../utils/date";

export interface CachedNoteMeta {
  html: string;
  previewText: string;
  wordCount: number;
  updatedDay: string;
}

interface InternalCachedEntry extends CachedNoteMeta {
  updatedAtKey: string;
  rawPreviewKey: string;
  rawWordCountKey: number | undefined;
  bodyUpdatedKey: string | undefined;
}

const MAX_CACHE_ENTRIES = 1500;
const noteMetaCache = new Map<string, InternalCachedEntry>();
const dayHeadingCache = new Map<string, string>();

function getCachedDayHeading(isoOrDate: string): string {
  const dateKey = toLocalDateKey(isoOrDate);
  const existing = dayHeadingCache.get(dateKey);
  if (existing !== undefined) return existing;
  const formatted = formatCompactDayHeading(dateKey);
  if (dayHeadingCache.size >= 400) {
    const oldest = dayHeadingCache.keys().next().value;
    if (oldest !== undefined) dayHeadingCache.delete(oldest);
  }
  dayHeadingCache.set(dateKey, formatted);
  return formatted;
}

function setBoundedMeta(noteId: string, value: InternalCachedEntry): void {
  if (noteMetaCache.has(noteId)) {
    noteMetaCache.delete(noteId);
  } else if (noteMetaCache.size >= MAX_CACHE_ENTRIES) {
    const oldest = noteMetaCache.keys().next().value;
    if (oldest !== undefined) noteMetaCache.delete(oldest);
  }
  noteMetaCache.set(noteId, value);
}

export function getNoteEffectiveMeta(
  note: Entry,
  noteBodiesMap?: Map<string, NoteBodyRecord>,
): CachedNoteMeta {
  const html = getEffectiveEntryContent(note);
  const bodyRec = noteBodiesMap?.get(note.id);
  const updatedAtKey = note.updatedAt || note.createdAt || "";
  const rawPreviewKey = note.contentPreview || "";
  const rawWordCountKey =
    typeof note.wordCount === "number" ? note.wordCount : undefined;
  const bodyUpdatedKey = bodyRec?.updatedAt;

  const cached = noteMetaCache.get(note.id);
  if (
    cached &&
    cached.html === html &&
    cached.updatedAtKey === updatedAtKey &&
    cached.rawPreviewKey === rawPreviewKey &&
    cached.rawWordCountKey === rawWordCountKey &&
    cached.bodyUpdatedKey === bodyUpdatedKey
  ) {
    return cached;
  }

  const wordCount =
    rawWordCountKey !== undefined
      ? rawWordCountKey
      : countWordsFromHtml(html);

  const previewText =
    bodyRec?.searchText ||
    stripHtmlToText(html) ||
    rawPreviewKey.trim() ||
    "";

  const updatedDay = getCachedDayHeading(updatedAtKey);

  const next: InternalCachedEntry = {
    html,
    previewText,
    wordCount,
    updatedDay,
    updatedAtKey,
    rawPreviewKey,
    rawWordCountKey,
    bodyUpdatedKey,
  };
  setBoundedMeta(note.id, next);
  return next;
}

export function getCachedNoteWordCount(
  note: Entry,
  noteBodiesMap?: Map<string, NoteBodyRecord>,
): number {
  if (typeof note.wordCount === "number") return note.wordCount;
  return getNoteEffectiveMeta(note, noteBodiesMap).wordCount;
}
