import { useEffect, useState } from "react";
import type { KansoWorkspace } from "../types";
import type { AudioTrackRecord } from "../types/audio";
import type { BookRecord } from "../types/library";
import {
  AUDIO_COVER_CHANGE_EVENT,
  audioCoverDb,
  BOOK_COVER_CHANGE_EVENT,
  bookCoverDb,
  buildAudioCoverUri,
  buildBookCoverUri,
  extractAudioCoverId,
  extractBookCoverId,
  isLocalAudioCoverUri,
  isLocalBookCoverUri,
  libraryDb,
  type StoredAudioCover,
  type StoredBookCover,
} from "./db";

class CoverLruCache {
  private map = new Map<string, string>();
  constructor(private readonly maxEntries: number) {}

  get(key: string): string | undefined {
    if (!this.map.has(key)) return undefined;
    const val = this.map.get(key)!;
    this.map.delete(key);
    this.map.set(key, val);
    return val;
  }

  set(key: string, val: string): void {
    if (this.map.has(key)) {
      this.map.delete(key);
    } else if (this.map.size >= this.maxEntries) {
      const oldestKey = this.map.keys().next().value;
      if (oldestKey !== undefined) {
        this.map.delete(oldestKey);
      }
    }
    this.map.set(key, val);
  }

  delete(key: string): void {
    this.map.delete(key);
  }

  clear(): void {
    this.map.clear();
  }
}

const bookCoverCache = new CoverLruCache(240);
const audioCoverCache = new CoverLruCache(240);

export function isDataImageUrl(src: string | undefined | null): src is string {
  return Boolean(typeof src === "string" && src.startsWith("data:image/"));
}

export function clearAllCoverCaches(): void {
  bookCoverCache.clear();
  audioCoverCache.clear();
}

export function deleteCachedBookCover(bookId: string): void {
  bookCoverCache.delete(bookId);
}

export function deleteCachedAudioCover(trackId: string): void {
  audioCoverCache.delete(trackId);
}

/**
 * Synchronously caches an inline data:image/* book cover, schedules its IndexedDB save,
 * and returns the lightweight `kanso-idb-cover://book/<id>` pointer.
 * Remote http(s) URLs and null values are returned unchanged.
 */
export function externalizeBookCoverSync(
  bookId: string,
  coverDataUrl: string | null | undefined,
): string | null {
  if (!coverDataUrl) return null;
  if (!bookId || !isDataImageUrl(coverDataUrl)) {
    return coverDataUrl;
  }
  bookCoverCache.set(bookId, coverDataUrl);
  void bookCoverDb.saveCover(bookId, coverDataUrl).catch(() => {
    // Non-fatal: cache still serves the cover for the active session
  });
  return buildBookCoverUri(bookId);
}

/**
 * Synchronously caches an inline data:image/* audio cover, schedules its IndexedDB save,
 * and returns the lightweight `kanso-idb-cover://audio/<id>` pointer.
 * Remote http(s) URLs and null values are returned unchanged.
 */
export function externalizeAudioCoverSync(
  trackId: string,
  coverDataUrl: string | null | undefined,
): string | null {
  if (!coverDataUrl) return null;
  if (!trackId || !isDataImageUrl(coverDataUrl)) {
    return coverDataUrl;
  }
  audioCoverCache.set(trackId, coverDataUrl);
  void audioCoverDb.saveCover(trackId, coverDataUrl).catch(() => {
    // Non-fatal
  });
  return buildAudioCoverUri(trackId);
}

export async function externalizeAudioCoverAsync(
  trackId: string,
  coverDataUrl: string | null | undefined,
): Promise<string | null> {
  if (!coverDataUrl) return null;
  if (!trackId || !isDataImageUrl(coverDataUrl)) {
    return coverDataUrl;
  }
  audioCoverCache.set(trackId, coverDataUrl);
  try {
    await audioCoverDb.saveCover(trackId, coverDataUrl);
  } catch {
    // Non-fatal: cache still serves the cover for the active session
  }
  return buildAudioCoverUri(trackId);
}

export async function externalizeAudioCoversBatch(
  entries: Array<{ trackId: string; coverDataUrl: string }>,
): Promise<Map<string, string>> {
  const result = new Map<string, string>();
  const recordsToSave: StoredAudioCover[] = [];
  const now = Date.now();

  for (const { trackId, coverDataUrl } of entries) {
    if (!trackId || !coverDataUrl) continue;
    if (!isDataImageUrl(coverDataUrl)) {
      result.set(trackId, coverDataUrl);
      continue;
    }
    audioCoverCache.set(trackId, coverDataUrl);
    recordsToSave.push({
      trackId,
      dataUrl: coverDataUrl,
      byteLength: coverDataUrl.length,
      updatedAt: now,
    });
    result.set(trackId, buildAudioCoverUri(trackId));
  }

  if (recordsToSave.length > 0) {
    try {
      await audioCoverDb.saveManyCovers(recordsToSave);
    } catch {
      // Non-fatal: cache still serves covers for the active session
    }
  }

  return result;
}

export async function resolveBookCoverDataUrl(
  coverDataUrl: string | null | undefined,
): Promise<string | null> {
  if (!coverDataUrl) return null;
  if (!isLocalBookCoverUri(coverDataUrl)) return coverDataUrl;
  const bookId = extractBookCoverId(coverDataUrl);
  if (!bookId) return null;
  const cached = bookCoverCache.get(bookId);
  if (cached) return cached;
  const fromDb = await bookCoverDb.getCover(bookId);
  if (fromDb) {
    bookCoverCache.set(bookId, fromDb);
    return fromDb;
  }
  return null;
}

export async function resolveAudioCoverDataUrl(
  coverDataUrl: string | null | undefined,
): Promise<string | null> {
  if (!coverDataUrl) return null;
  if (!isLocalAudioCoverUri(coverDataUrl)) return coverDataUrl;
  const trackId = extractAudioCoverId(coverDataUrl);
  if (!trackId) return null;
  const cached = audioCoverCache.get(trackId);
  if (cached) return cached;
  const fromDb = await audioCoverDb.getCover(trackId);
  if (fromDb) {
    audioCoverCache.set(trackId, fromDb);
    return fromDb;
  }
  return null;
}

export async function migrateInlineCoversToIndexedDb(params: {
  books: BookRecord[];
  audioTracks?: AudioTrackRecord[];
}): Promise<{
  books: BookRecord[];
  audioTracks: AudioTrackRecord[];
  changed: boolean;
}> {
  const bookRecordsToSave: StoredBookCover[] = [];
  const audioRecordsToSave: StoredAudioCover[] = [];
  let changed = false;
  const now = Date.now();

  const nextBooks = params.books.map((book) => {
    if (!isDataImageUrl(book.coverDataUrl)) return book;
    bookCoverCache.set(book.id, book.coverDataUrl);
    bookRecordsToSave.push({
      bookId: book.id,
      dataUrl: book.coverDataUrl,
      byteLength: book.coverDataUrl.length,
      updatedAt: now,
    });
    changed = true;
    return {
      ...book,
      coverDataUrl: buildBookCoverUri(book.id),
    };
  });

  const inputTracks = Array.isArray(params.audioTracks)
    ? params.audioTracks
    : [];
  const nextTracks = inputTracks.map((track) => {
    if (!isDataImageUrl(track.coverDataUrl)) return track;
    audioCoverCache.set(track.id, track.coverDataUrl);
    audioRecordsToSave.push({
      trackId: track.id,
      dataUrl: track.coverDataUrl,
      byteLength: track.coverDataUrl.length,
      updatedAt: now,
    });
    changed = true;
    return {
      ...track,
      coverDataUrl: buildAudioCoverUri(track.id),
    };
  });

  if (bookRecordsToSave.length > 0) {
    await bookCoverDb.saveManyCovers(bookRecordsToSave);
  }
  if (audioRecordsToSave.length > 0) {
    await audioCoverDb.saveManyCovers(audioRecordsToSave);
  }

  return {
    books: nextBooks,
    audioTracks: nextTracks,
    changed,
  };
}

export async function hydrateWorkspaceForPortableExport(
  workspace: KansoWorkspace,
): Promise<KansoWorkspace> {
  const [books, audioTracks, dbBookmarks, dbHighlights] = await Promise.all([
    Promise.all(
      workspace.books.map(async (b) => {
        if (!isLocalBookCoverUri(b.coverDataUrl)) return b;
        const resolved = await resolveBookCoverDataUrl(b.coverDataUrl);
        return resolved ? { ...b, coverDataUrl: resolved } : { ...b, coverDataUrl: null };
      }),
    ),
    Promise.all(
      (workspace.audioTracks ?? []).map(async (t) => {
        if (!isLocalAudioCoverUri(t.coverDataUrl)) return t;
        const resolved = await resolveAudioCoverDataUrl(t.coverDataUrl);
        return resolved ? { ...t, coverDataUrl: resolved } : { ...t, coverDataUrl: null };
      }),
    ),
    (workspace.bookBookmarks?.length ?? 0) > 0
      ? Promise.resolve(workspace.bookBookmarks!)
      : libraryDb.getAllBookmarks().catch(() => []),
    (workspace.bookHighlights?.length ?? 0) > 0
      ? Promise.resolve(workspace.bookHighlights!)
      : libraryDb.getAllHighlights().catch(() => []),
  ]);

  return {
    ...workspace,
    books,
    audioTracks,
    bookBookmarks: dbBookmarks,
    bookHighlights: dbHighlights,
  };
}

export function useResolvedBookCover(
  coverDataUrl: string | null | undefined,
): string | null {
  const isIdb = isLocalBookCoverUri(coverDataUrl);
  const bookId = isIdb && coverDataUrl ? extractBookCoverId(coverDataUrl) : "";

  const [resolved, setResolved] = useState<string | null>(() => {
    if (!coverDataUrl) return null;
    if (!isIdb) return coverDataUrl;
    return bookCoverCache.get(bookId) ?? null;
  });

  useEffect(() => {
    if (!coverDataUrl) {
      setResolved(null);
      return;
    }
    if (!isIdb) {
      setResolved(coverDataUrl);
      return;
    }

    const cached = bookCoverCache.get(bookId);
    if (cached) {
      setResolved(cached);
    } else {
      setResolved(null);
    }

    let cancelled = false;
    const load = async () => {
      const dataUrl = await bookCoverDb.getCover(bookId);
      if (cancelled) return;
      if (dataUrl) {
        bookCoverCache.set(bookId, dataUrl);
      }
      setResolved(dataUrl);
    };

    if (!cached) {
      void load();
    }

    const onChanged = (e: Event) => {
      const detail = (e as CustomEvent<{ bookId?: string }>).detail;
      if (!detail?.bookId || detail.bookId === bookId) {
        bookCoverCache.delete(bookId);
        void load();
      }
    };

    window.addEventListener(BOOK_COVER_CHANGE_EVENT, onChanged);
    return () => {
      cancelled = true;
      window.removeEventListener(BOOK_COVER_CHANGE_EVENT, onChanged);
    };
  }, [coverDataUrl, isIdb, bookId]);

  return resolved;
}

export function useResolvedAudioCover(
  coverDataUrl: string | null | undefined,
): string | null {
  const isIdb = isLocalAudioCoverUri(coverDataUrl);
  const trackId = isIdb && coverDataUrl ? extractAudioCoverId(coverDataUrl) : "";

  const [resolved, setResolved] = useState<string | null>(() => {
    if (!coverDataUrl) return null;
    if (!isIdb) return coverDataUrl;
    return audioCoverCache.get(trackId) ?? null;
  });

  useEffect(() => {
    if (!coverDataUrl) {
      setResolved(null);
      return;
    }
    if (!isIdb) {
      setResolved(coverDataUrl);
      return;
    }

    const cached = audioCoverCache.get(trackId);
    if (cached) {
      setResolved(cached);
    } else {
      setResolved(null);
    }

    let cancelled = false;
    const load = async () => {
      const dataUrl = await audioCoverDb.getCover(trackId);
      if (cancelled) return;
      if (dataUrl) {
        audioCoverCache.set(trackId, dataUrl);
      }
      setResolved(dataUrl);
    };

    if (!cached) {
      void load();
    }

    const onChanged = (e: Event) => {
      const detail = (e as CustomEvent<{ trackId?: string }>).detail;
      if (!detail?.trackId || detail.trackId === trackId) {
        audioCoverCache.delete(trackId);
        void load();
      }
    };

    window.addEventListener(AUDIO_COVER_CHANGE_EVENT, onChanged);
    return () => {
      cancelled = true;
      window.removeEventListener(AUDIO_COVER_CHANGE_EVENT, onChanged);
    };
  }, [coverDataUrl, isIdb, trackId]);

  return resolved;
}
