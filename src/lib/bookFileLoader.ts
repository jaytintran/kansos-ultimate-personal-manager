import type { BookRecord } from "../types/library";
import {
  checkAndroidBookUris,
  isAndroidCapacitor,
  readAndroidUriAsArrayBuffer,
} from "../utils/androidSaf";
import { libraryDb } from "./db";

export class BookFileMissingError extends Error {
  bookId: string;
  reason: "not-on-device" | "uri-unreadable";

  constructor(
    bookId: string,
    reason: "not-on-device" | "uri-unreadable",
    message: string,
  ) {
    super(message);
    this.name = "BookFileMissingError";
    this.bookId = bookId;
    this.reason = reason;
  }
}

/**
 * Resolves the raw e-book ArrayBuffer for a BookRecord from either:
 * 1) Persisted Android SAF content:// URI (zero-copy, Android Capacitor only)
 * 2) Local IndexedDB `book_files` store (or built-in sample generator)
 */
export async function resolveBookFileBuffer(
  book: BookRecord,
): Promise<ArrayBuffer> {
  if (book.storageMode === "android-uri" && book.externalUri) {
    if (isAndroidCapacitor()) {
      try {
        return await readAndroidUriAsArrayBuffer(
          book.externalUri,
          book.fileSize,
        );
      } catch {
        // Fallback to IndexedDB if a cached blob also exists locally
        const cached = await libraryDb.getBookFile(book.id);
        if (cached?.data) return cached.data;
        throw new BookFileMissingError(
          book.id,
          "uri-unreadable",
          `The linked file "${book.fileName}" could not be read from device storage. It may have been moved, renamed, or deleted.`,
        );
      }
    }
  }

  const stored = await libraryDb.getBookFile(book.id);
  if (stored?.data) {
    return stored.data;
  }

  throw new BookFileMissingError(
    book.id,
    "not-on-device",
    `The file "${book.fileName}" is not on this device yet. Link it from your storage to start reading.`,
  );
}

export interface LocalBookAvailabilityAudit {
  missingIds: Set<string>;
  brokenAndroidIds: Set<string>;
  localAvailableIds: Set<string>;
}

/**
 * Audits local binary availability for all non-sample books across both Web and Android.
 * - `missingIds`: books with neither an IndexedDB blob nor a readable Android SAF URI (Cloud-only or missing)
 * - `brokenAndroidIds`: subset of `missingIds` whose `storageMode === "android-uri"`
 * - `localAvailableIds`: non-sample books whose binary is currently readable on this device
 */
export async function auditLocalBookAvailability(
  books: BookRecord[],
): Promise<LocalBookAvailabilityAudit> {
  const missingIds = new Set<string>();
  const brokenAndroidIds = new Set<string>();
  const localAvailableIds = new Set<string>();
  if (books.length === 0) {
    return { missingIds, brokenAndroidIds, localAvailableIds };
  }

  const idbIds = await libraryDb
    .getBookFileIds()
    .catch(() => new Set<string>());

  const androidUrisToCheck: string[] = [];
  if (isAndroidCapacitor()) {
    for (const book of books) {
      if (book.storageMode === "android-uri" && book.externalUri) {
        androidUrisToCheck.push(book.externalUri);
      }
    }
  }

  const uriStatusMap =
    androidUrisToCheck.length > 0
      ? await checkAndroidBookUris(androidUrisToCheck)
      : {};

  for (const book of books) {
    if (
      book.isBuiltInSample ||
      book.id === "book-sample-pdf" ||
      book.id === "book-sample-epub"
    ) {
      continue;
    }
    if (idbIds.has(book.id)) {
      localAvailableIds.add(book.id);
      continue;
    }
    if (
      isAndroidCapacitor() &&
      book.storageMode === "android-uri" &&
      book.externalUri &&
      uriStatusMap[book.externalUri] === true
    ) {
      localAvailableIds.add(book.id);
      continue;
    }
    missingIds.add(book.id);
    if (isAndroidCapacitor() && book.storageMode === "android-uri") {
      brokenAndroidIds.add(book.id);
    }
  }

  return { missingIds, brokenAndroidIds, localAvailableIds };
}

/**
 * Returns all non-sample book IDs missing a local binary copy on this device
 * (either synced as Cloud-only metadata, offloaded, or unreachable Android SAF link).
 */
export async function findMissingBookIds(
  books: BookRecord[],
): Promise<Set<string>> {
  const audit = await auditLocalBookAvailability(books);
  return audit.missingIds;
}

/**
 * Finds all non-sample book cards in the workspace whose local binary file is
 * missing on this device (neither stored in IndexedDB nor backed by a readable
 * Android SAF URI). Used for one-click cleanup of legacy Gist-synced ghost cards.
 */
export async function findOrphanedMissingBookIds(
  books: BookRecord[],
): Promise<Set<string>> {
  const audit = await auditLocalBookAvailability(books);
  return audit.missingIds;
}

