import type {
  BookRecord,
  BookmarkRecord,
  CategoryRecord,
  FolderRecord,
  HighlightRecord,
  ViewFolderRecord,
} from "../types/library";
import { writeBufferToAndroidTree } from "../utils/androidSaf";
import {
  auditLocalBookAvailability,
  resolveBookFileBuffer,
} from "./bookFileLoader";
import { computeSha256Hex, libraryDb } from "./db";

export type AndroidBookPullTarget = "ask" | "indexeddb" | "android-uri";

export interface BookSyncConfig {
  workerUrl: string;
  token: string;
  /** Opt-in toggle: sync Library folders, categories, metadata, covers, progress & annotations via R2. */
  syncMetadata: boolean;
  androidPullTarget: AndroidBookPullTarget;
  androidPullFolderUri?: string;
  androidPullFolderName?: string;
  lastPushedAt: number | null;
  lastPulledAt: number | null;
  lastRemoteManifestUpdatedAt?: number | null;
}

export interface BookSyncProgress {
  direction: "push" | "pull" | "download";
  phase:
    | "preparing"
    | "checking"
    | "uploading"
    | "downloading"
    | "metadata"
    | "cancelling"
    | "done";
  message: string;
  currentItem: number;
  totalItems: number;
  currentBookTitle?: string;
  bytesTransferred: number;
  totalBytes: number;
}

export interface R2ManifestFileEntry {
  fileHash: string;
  size: number;
  format: BookRecord["format"];
  fileName: string;
  uploadedAt: number;
}

export interface R2ManifestCoverEntry {
  coverKey: string;
  size: number;
  contentType: string;
  uploadedAt: number;
}

export type R2SyncedBookMeta = Omit<
  BookRecord,
  "coverDataUrl" | "storageMode" | "externalUri"
> & {
  coverKey?: string | null;
};

export interface R2ManifestLibrary {
  updatedAt: number;
  books: R2SyncedBookMeta[];
  libraryFolders: FolderRecord[];
  libraryCategories: CategoryRecord[];
  libraryViewFolders: ViewFolderRecord[];
  bookBookmarks: BookmarkRecord[];
  bookHighlights: HighlightRecord[];
  deletedBookIds?: Record<string, number>;
}

export interface R2Manifest {
  version: 1;
  updatedAt: number;
  files: Record<string, R2ManifestFileEntry>;
  covers: Record<string, R2ManifestCoverEntry>;
  library?: R2ManifestLibrary | null;
}

export interface BookSyncSnapshotInput {
  books: BookRecord[];
  libraryFolders: FolderRecord[];
  libraryCategories: CategoryRecord[];
  libraryViewFolders: ViewFolderRecord[];
  bookBookmarks: BookmarkRecord[];
  bookHighlights: HighlightRecord[];
}

export interface BookSyncConflictCounts {
  books: number;
  files: number;
  folders: number;
  highlights: number;
}

export interface BookPushConflictInfo {
  reason: "fresh-device" | "remote-newer";
  cloudUpdatedAt: number | null;
  localLastSyncedAt: number | null;
  cloudCounts: BookSyncConflictCounts;
  localCounts: BookSyncConflictCounts;
  manifest: R2Manifest;
}

export interface BookPushResult {
  uploadedFilesCount: number;
  skippedDuplicateFilesCount: number;
  uploadedCoversCount: number;
  metadataSynced: boolean;
  resolvedFileHashes: Record<string, string>;
  updatedAt: number;
}

export interface BookPullResult {
  downloadedFilesCount: number;
  alreadyLocalCount: number;
  missingRemoteCount: number;
  metadataMerged: boolean;
  mergedLibrary?: BookSyncSnapshotInput;
  updatedBookPatches: Map<string, Partial<BookRecord>>;
  updatedAt: number;
  remoteManifestUpdatedAt: number;
}

export interface ResolvedAndroidPullDestination {
  mode: "indexeddb" | "android-uri";
  folderUri?: string;
  folderName?: string;
}

export const BOOK_SYNC_CONFIG_KEY = "kanso_book_sync_config_v1";

export const DEFAULT_BOOK_SYNC_CONFIG: BookSyncConfig = {
  workerUrl: "",
  token: "",
  syncMetadata: false,
  androidPullTarget: "ask",
  lastPushedAt: null,
  lastPulledAt: null,
  lastRemoteManifestUpdatedAt: null,
};

export const CLOUDFLARE_R2_WORKER_TEMPLATE = `// Cloudflare Worker for Kanso Sync (Workspace + Library Books via R2)
// Bind an R2 bucket as BOOKS_BUCKET and set an AUTH_TOKEN secret.

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, PUT, DELETE, HEAD, OPTIONS",
  "Access-Control-Allow-Headers": "Authorization, Content-Type",
  "Access-Control-Max-Age": "86400",
};

const WORKSPACE_KINDS = new Set(["note", "li", "img", "ai", "contact"]);

function withCors(response) {
  const headers = new Headers(response.headers);
  for (const [k, v] of Object.entries(CORS_HEADERS)) {
    headers.set(k, v);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

function unauthorized() {
  return withCors(
    Response.json({ error: "Unauthorized" }, { status: 401 })
  );
}

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const expectedToken = (env.AUTH_TOKEN || "").trim();
    const authHeader = request.headers.get("Authorization") || "";
    const providedToken = authHeader.startsWith("Bearer ")
      ? authHeader.slice(7).trim()
      : "";

    if (!expectedToken || providedToken !== expectedToken) {
      return unauthorized();
    }

    const url = new URL(request.url);
    const path = url.pathname.replace(/\\/+$/, "") || "/";

    if (path === "/health") {
      return withCors(Response.json({ ok: true, workspaceV1: true }));
    }

    // List workspace objects in R2 for orphan cleanup
    if (path === "/workspace/list" && request.method === "GET") {
      const keys = [];
      let cursor = undefined;
      do {
        const listed = await env.BOOKS_BUCKET.list({
          prefix: "workspace/",
          cursor,
        });
        for (const obj of listed.objects || []) {
          keys.push(obj.key);
        }
        cursor = listed.truncated ? listed.cursor : undefined;
      } while (cursor);
      return withCors(Response.json({ keys }));
    }

    let key = null;
    let isManifest = false;

    if (path === "/manifest") {
      key = "manifest.json";
      isManifest = true;
    } else if (path.startsWith("/files/")) {
      const hash = path.slice("/files/".length);
      if (!/^[a-zA-Z0-9_-]{8,128}$/.test(hash)) {
        return withCors(Response.json({ error: "Invalid file key" }, { status: 400 }));
      }
      key = \`files/\${hash}\`;
    } else if (path.startsWith("/covers/")) {
      const coverKey = path.slice("/covers/".length);
      if (!/^[a-zA-Z0-9_-]{8,128}$/.test(coverKey)) {
        return withCors(Response.json({ error: "Invalid cover key" }, { status: 400 }));
      }
      key = \`covers/\${coverKey}\`;
    } else if (path === "/workspace/manifest") {
      key = "workspace/manifest.json";
      isManifest = true;
    } else if (path.startsWith("/workspace/sections/")) {
      const sec = decodeURIComponent(path.slice("/workspace/sections/".length));
      if (!/^[a-zA-Z0-9_-]{1,64}$/.test(sec)) {
        return withCors(Response.json({ error: "Invalid section key" }, { status: 400 }));
      }
      key = \`workspace/sections/\${sec}.bin\`;
    } else if (path.startsWith("/workspace/objects/")) {
      const rest = path.slice("/workspace/objects/".length);
      const slashIdx = rest.indexOf("/");
      if (slashIdx <= 0) {
        return withCors(Response.json({ error: "Invalid object path" }, { status: 400 }));
      }
      const kind = rest.slice(0, slashIdx);
      const id = decodeURIComponent(rest.slice(slashIdx + 1));
      if (!WORKSPACE_KINDS.has(kind) || !/^[a-zA-Z0-9_.:-]{1,180}$/.test(id)) {
        return withCors(Response.json({ error: "Invalid object key" }, { status: 400 }));
      }
      key = \`workspace/objects/\${kind}/\${id}.bin\`;
    } else {
      return withCors(Response.json({ error: "Not found" }, { status: 404 }));
    }

    if (request.method === "HEAD") {
      const head = await env.BOOKS_BUCKET.head(key);
      if (!head) return withCors(new Response(null, { status: 404 }));
      return withCors(
        new Response(null, {
          status: 200,
          headers: {
            "Content-Length": String(head.size),
            "Content-Type": head.httpMetadata?.contentType || "application/octet-stream",
          },
        })
      );
    }

    if (request.method === "GET") {
      const obj = await env.BOOKS_BUCKET.get(key);
      if (!obj) {
        return withCors(Response.json({ error: "Not found" }, { status: 404 }));
      }
      const headers = {
        "Content-Type": obj.httpMetadata?.contentType || "application/octet-stream",
        "Content-Length": String(obj.size),
      };
      if (isManifest) {
        headers["Cache-Control"] = "no-store";
      }
      return withCors(new Response(obj.body, { status: 200, headers }));
    }

    if (request.method === "PUT") {
      const contentType = request.headers.get("Content-Type") || "application/octet-stream";
      await env.BOOKS_BUCKET.put(key, request.body, {
        httpMetadata: { contentType },
      });
      return withCors(Response.json({ ok: true, key }));
    }

    if (request.method === "DELETE") {
      await env.BOOKS_BUCKET.delete(key);
      return withCors(Response.json({ ok: true, deleted: key }));
    }

    return withCors(Response.json({ error: "Method not allowed" }, { status: 405 }));
  },
};
`;

export function normalizeWorkerUrl(rawUrl: string): string {
  const trimmed = (rawUrl || "").trim();
  if (!trimmed) return "";
  return trimmed.replace(/\/+$/, "");
}

export function isBookSyncConfigured(
  config: Pick<BookSyncConfig, "workerUrl" | "token">,
): boolean {
  const url = normalizeWorkerUrl(config.workerUrl);
  const token = (config.token || "").trim();
  return Boolean(url && token && /^https?:\/\//i.test(url));
}

export function loadBookSyncConfig(): BookSyncConfig {
  if (typeof localStorage === "undefined") {
    return { ...DEFAULT_BOOK_SYNC_CONFIG };
  }
  try {
    const raw = localStorage.getItem(BOOK_SYNC_CONFIG_KEY);
    if (!raw) return { ...DEFAULT_BOOK_SYNC_CONFIG };
    const parsed = JSON.parse(raw) as Partial<BookSyncConfig>;
    return {
      workerUrl: typeof parsed.workerUrl === "string" ? parsed.workerUrl : "",
      token: typeof parsed.token === "string" ? parsed.token : "",
      syncMetadata: Boolean(parsed.syncMetadata),
      androidPullTarget:
        parsed.androidPullTarget === "indexeddb" ||
        parsed.androidPullTarget === "android-uri" ||
        parsed.androidPullTarget === "ask"
          ? parsed.androidPullTarget
          : "ask",
      androidPullFolderUri:
        typeof parsed.androidPullFolderUri === "string"
          ? parsed.androidPullFolderUri
          : undefined,
      androidPullFolderName:
        typeof parsed.androidPullFolderName === "string"
          ? parsed.androidPullFolderName
          : undefined,
      lastPushedAt:
        typeof parsed.lastPushedAt === "number" ? parsed.lastPushedAt : null,
      lastPulledAt:
        typeof parsed.lastPulledAt === "number" ? parsed.lastPulledAt : null,
      lastRemoteManifestUpdatedAt:
        typeof parsed.lastRemoteManifestUpdatedAt === "number"
          ? parsed.lastRemoteManifestUpdatedAt
          : null,
    };
  } catch {
    return { ...DEFAULT_BOOK_SYNC_CONFIG };
  }
}

export const BOOK_SYNC_CONFIG_CHANGED_EVENT = "kanso:book-sync-config-changed";

export function saveBookSyncConfig(config: BookSyncConfig): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(BOOK_SYNC_CONFIG_KEY, JSON.stringify(config));
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent(BOOK_SYNC_CONFIG_CHANGED_EVENT, { detail: config }),
      );
    }
  } catch {
    // Ignore localStorage quota/private-mode errors
  }
}

function isBuiltInSampleBook(book: BookRecord): boolean {
  return (
    Boolean(book.isBuiltInSample) ||
    book.id === "book-sample-pdf" ||
    book.id === "book-sample-epub"
  );
}

function getBookMimeType(format: BookRecord["format"]): string {
  switch (format) {
    case "epub":
      return "application/epub+zip";
    case "pdf":
      return "application/pdf";
    case "mobi":
    default:
      return "application/x-mobipocket-ebook";
  }
}

function assertConfigured(config: BookSyncConfig): {
  baseUrl: string;
  token: string;
} {
  const baseUrl = normalizeWorkerUrl(config.workerUrl);
  const token = (config.token || "").trim();
  if (!baseUrl || !/^https?:\/\//i.test(baseUrl)) {
    throw new Error(
      "Enter a valid Cloudflare Worker URL starting with https:// (or http://).",
    );
  }
  if (!token) {
    throw new Error("Enter your Cloudflare Worker Bearer Token.");
  }
  return { baseUrl, token };
}

function assertNotAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new DOMException("Sync cancelled by user.", "AbortError");
  }
}

async function computeStringHash(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return computeSha256Hex(copy.buffer);
}

function createEmptyManifest(): R2Manifest {
  return {
    version: 1,
    updatedAt: 0,
    files: {},
    covers: {},
    library: null,
  };
}

export async function testR2BookSyncConnection(
  config: BookSyncConfig,
): Promise<{ ok: true; fileCount: number; hasLibrarySnapshot: boolean }> {
  const manifest = await fetchR2Manifest(config);
  return {
    ok: true,
    fileCount: Object.keys(manifest.files).length,
    hasLibrarySnapshot: Boolean(manifest.library),
  };
}

export async function fetchR2Manifest(
  config: BookSyncConfig,
  signal?: AbortSignal,
): Promise<R2Manifest> {
  const { baseUrl, token } = assertConfigured(config);
  const res = await fetch(`${baseUrl}/manifest`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${token}`,
    },
    signal,
  });

  if (res.status === 404) {
    return createEmptyManifest();
  }
  if (res.status === 401 || res.status === 403) {
    throw new Error("Cloudflare Worker rejected the token (401 Unauthorized).");
  }
  if (!res.ok) {
    throw new Error(`Failed to fetch R2 manifest (${res.status}).`);
  }

  const parsed = (await res.json()) as Partial<R2Manifest> | null;
  if (!parsed || typeof parsed !== "object") {
    return createEmptyManifest();
  }

  return {
    version: 1,
    updatedAt: typeof parsed.updatedAt === "number" ? parsed.updatedAt : 0,
    files:
      parsed.files && typeof parsed.files === "object" ? parsed.files : {},
    covers:
      parsed.covers && typeof parsed.covers === "object" ? parsed.covers : {},
    library: parsed.library ?? null,
  };
}

async function saveR2Manifest(
  config: BookSyncConfig,
  manifest: R2Manifest,
  signal?: AbortSignal,
): Promise<void> {
  const { baseUrl, token } = assertConfigured(config);
  const res = await fetch(`${baseUrl}/manifest`, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(manifest),
    signal,
  });
  if (res.status === 401 || res.status === 403) {
    throw new Error("Cloudflare Worker rejected the token (401 Unauthorized).");
  }
  if (!res.ok) {
    throw new Error(`Failed to update R2 manifest (${res.status}).`);
  }
}

function uploadBinaryWithProgress(
  url: string,
  token: string,
  data: ArrayBuffer | Uint8Array,
  contentType: string,
  onProgress: (loadedBytes: number) => void,
  signal?: AbortSignal,
): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException("Sync cancelled by user.", "AbortError"));
      return;
    }

    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url, true);
    xhr.setRequestHeader("Authorization", `Bearer ${token}`);
    xhr.setRequestHeader("Content-Type", contentType);

    const onAbort = () => {
      try {
        xhr.abort();
      } catch {
        // Ignore abort errors
      }
    };

    if (signal) {
      signal.addEventListener("abort", onAbort, { once: true });
    }

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable) {
        onProgress(ev.loaded);
      }
    };

    xhr.onload = () => {
      signal?.removeEventListener("abort", onAbort);
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress(data.byteLength);
        resolve();
      } else if (xhr.status === 401 || xhr.status === 403) {
        reject(
          new Error("Cloudflare Worker rejected the token (401 Unauthorized)."),
        );
      } else {
        reject(new Error(`Upload failed (${xhr.status}).`));
      }
    };

    xhr.onerror = () => {
      signal?.removeEventListener("abort", onAbort);
      reject(new Error("Network error while uploading book file to R2."));
    };

    xhr.onabort = () => {
      signal?.removeEventListener("abort", onAbort);
      reject(new DOMException("Sync cancelled by user.", "AbortError"));
    };

    const payloadBytes =
      data instanceof ArrayBuffer ? data : new Uint8Array(data).buffer;
    xhr.send(payloadBytes);
  });
}

function downloadBinaryWithProgress(
  url: string,
  token: string,
  expectedSize: number,
  onProgress: (loadedBytes: number) => void,
  signal?: AbortSignal,
): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException("Sync cancelled by user.", "AbortError"));
      return;
    }

    const xhr = new XMLHttpRequest();
    xhr.open("GET", url, true);
    xhr.responseType = "arraybuffer";
    xhr.setRequestHeader("Authorization", `Bearer ${token}`);

    const onAbort = () => {
      try {
        xhr.abort();
      } catch {
        // Ignore abort errors
      }
    };

    if (signal) {
      signal.addEventListener("abort", onAbort, { once: true });
    }

    xhr.onprogress = (ev) => {
      const cap = ev.lengthComputable
        ? ev.total
        : expectedSize > 0
          ? expectedSize
          : ev.loaded;
      onProgress(Math.min(ev.loaded, cap));
    };

    xhr.onload = () => {
      signal?.removeEventListener("abort", onAbort);
      if (xhr.status >= 200 && xhr.status < 300) {
        const buf = xhr.response as ArrayBuffer;
        onProgress(buf?.byteLength ?? expectedSize);
        resolve(buf);
      } else if (xhr.status === 404) {
        reject(new Error("Book file not found in R2 bucket (404)."));
      } else if (xhr.status === 401 || xhr.status === 403) {
        reject(
          new Error("Cloudflare Worker rejected the token (401 Unauthorized)."),
        );
      } else {
        reject(new Error(`Download failed (${xhr.status}).`));
      }
    };

    xhr.onerror = () => {
      signal?.removeEventListener("abort", onAbort);
      reject(new Error("Network error while downloading book file from R2."));
    };

    xhr.onabort = () => {
      signal?.removeEventListener("abort", onAbort);
      reject(new DOMException("Sync cancelled by user.", "AbortError"));
    };

    xhr.send();
  });
}

async function putCoverToR2(
  config: BookSyncConfig,
  coverKey: string,
  coverDataUrl: string,
  signal?: AbortSignal,
): Promise<void> {
  const { baseUrl, token } = assertConfigured(config);
  const res = await fetch(`${baseUrl}/covers/${encodeURIComponent(coverKey)}`, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "text/plain; charset=utf-8",
    },
    body: coverDataUrl,
    signal,
  });
  if (!res.ok) {
    throw new Error(`Failed to upload cover (${res.status}).`);
  }
}

async function getCoverFromR2(
  config: BookSyncConfig,
  coverKey: string,
  signal?: AbortSignal,
): Promise<string | null> {
  const { baseUrl, token } = assertConfigured(config);
  const res = await fetch(`${baseUrl}/covers/${encodeURIComponent(coverKey)}`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${token}`,
    },
    signal,
  });
  if (res.status === 404) return null;
  if (!res.ok) {
    throw new Error(`Failed to download cover (${res.status}).`);
  }
  const text = await res.text();
  return text.startsWith("data:") ? text : null;
}

async function deleteObjectFromR2(
  config: BookSyncConfig,
  path: string,
): Promise<void> {
  const { baseUrl, token } = assertConfigured(config);
  const res = await fetch(`${baseUrl}${path}`, {
    method: "DELETE",
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
  if (!res.ok && res.status !== 404) {
    throw new Error(`Failed to delete ${path} from R2 (${res.status}).`);
  }
}

const BOOK_UPLOAD_CONCURRENCY = 4;
const COVER_UPLOAD_CONCURRENCY = 8;
const MANIFEST_CHECKPOINT_INTERVAL = 5;

async function runWithConcurrency<T>(
  items: T[],
  concurrency: number,
  signal: AbortSignal | undefined,
  worker: (item: T, index: number, workerSignal: AbortSignal) => Promise<void>,
): Promise<void> {
  if (items.length === 0) return;
  assertNotAborted(signal);

  const poolController = new AbortController();
  const onParentAbort = () => poolController.abort();
  if (signal) {
    if (signal.aborted) {
      poolController.abort();
    } else {
      signal.addEventListener("abort", onParentAbort, { once: true });
    }
  }

  let nextIndex = 0;
  let firstError: unknown = null;
  const workerCount = Math.max(1, Math.min(concurrency, items.length));

  const runSlot = async () => {
    while (true) {
      if (firstError !== null || poolController.signal.aborted) return;
      const idx = nextIndex;
      nextIndex += 1;
      if (idx >= items.length) return;
      try {
        await worker(items[idx], idx, poolController.signal);
      } catch (err) {
        if (firstError === null) {
          firstError = err;
          poolController.abort();
        }
        return;
      }
    }
  };

  try {
    await Promise.all(Array.from({ length: workerCount }, () => runSlot()));
    if (firstError !== null) {
      if (signal?.aborted) {
        assertNotAborted(signal);
      }
      throw firstError;
    }
    assertNotAborted(signal);
  } finally {
    signal?.removeEventListener("abort", onParentAbort);
  }
}

export function computeLocalBookConflictCounts(
  snapshot: BookSyncSnapshotInput,
): BookSyncConflictCounts {
  const nonSampleBooks = snapshot.books.filter((b) => !isBuiltInSampleBook(b));
  const files = nonSampleBooks.filter(
    (b) => Boolean(b.fileHash) || b.storageMode === "indexeddb" || b.storageMode === "android-uri",
  ).length;
  return {
    books: nonSampleBooks.length,
    files,
    folders: snapshot.libraryFolders.length,
    highlights: snapshot.bookHighlights.length,
  };
}

export async function inspectBookPushConflict(
  snapshot: BookSyncSnapshotInput,
  config: BookSyncConfig,
  signal?: AbortSignal,
): Promise<{ conflict: BookPushConflictInfo | null; manifest: R2Manifest }> {
  const manifest = await fetchR2Manifest(config, signal);
  const remoteFileCount = Object.keys(manifest.files).length;
  const remoteLib = manifest.library ?? null;
  const hasCloudBackup =
    manifest.updatedAt > 0 ||
    remoteFileCount > 0 ||
    Boolean(remoteLib && remoteLib.books.length > 0);

  if (!hasCloudBackup) {
    return { conflict: null, manifest };
  }

  const fallbackLastSync = Math.max(
    config.lastPushedAt ?? 0,
    config.lastPulledAt ?? 0,
  );
  const knownRemoteMs =
    typeof config.lastRemoteManifestUpdatedAt === "number" &&
    config.lastRemoteManifestUpdatedAt > 0
      ? config.lastRemoteManifestUpdatedAt
      : fallbackLastSync > 0
        ? fallbackLastSync
        : null;

  const cloudCounts: BookSyncConflictCounts = {
    books: remoteLib ? remoteLib.books.length : remoteFileCount,
    files: remoteFileCount,
    folders: remoteLib ? remoteLib.libraryFolders.length : 0,
    highlights: remoteLib ? remoteLib.bookHighlights.length : 0,
  };
  const localCounts = computeLocalBookConflictCounts(snapshot);

  if (knownRemoteMs === null) {
    return {
      manifest,
      conflict: {
        reason: "fresh-device",
        cloudUpdatedAt: manifest.updatedAt > 0 ? manifest.updatedAt : null,
        localLastSyncedAt: null,
        cloudCounts,
        localCounts,
        manifest,
      },
    };
  }

  if (manifest.updatedAt > knownRemoteMs + 1000) {
    return {
      manifest,
      conflict: {
        reason: "remote-newer",
        cloudUpdatedAt: manifest.updatedAt,
        localLastSyncedAt: knownRemoteMs,
        cloudCounts,
        localCounts,
        manifest,
      },
    };
  }

  return { conflict: null, manifest };
}

export async function pushLibraryToR2(
  snapshot: BookSyncSnapshotInput,
  config: BookSyncConfig,
  options?: {
    signal?: AbortSignal;
    onProgress?: (p: BookSyncProgress) => void;
    onBookHashResolved?: (bookId: string, fileHash: string) => void;
    prefetchedManifest?: R2Manifest;
  },
): Promise<BookPushResult> {
  const { signal, onProgress, onBookHashResolved, prefetchedManifest } =
    options ?? {};
  const { baseUrl, token } = assertConfigured(config);
  assertNotAborted(signal);

  onProgress?.({
    direction: "push",
    phase: "checking",
    message: "Checking R2 manifest and local book files...",
    currentItem: 0,
    totalItems: 0,
    bytesTransferred: 0,
    totalBytes: 0,
  });

  const [manifest, availability] = await Promise.all([
    prefetchedManifest
      ? Promise.resolve({
          ...prefetchedManifest,
          files: { ...prefetchedManifest.files },
          covers: { ...prefetchedManifest.covers },
        })
      : fetchR2Manifest(config, signal),
    auditLocalBookAvailability(snapshot.books),
  ]);
  assertNotAborted(signal);

  const nonSampleBooks = snapshot.books.filter((b) => !isBuiltInSampleBook(b));
  const resolvedFileHashes: Record<string, string> = {};

  type BookUploadJob =
    | {
        kind: "known-hash";
        book: BookRecord;
        fileHash: string;
        estimatedSize: number;
      }
    | {
        kind: "needs-hash";
        book: BookRecord;
        estimatedSize: number;
      };

  const uploadJobs: BookUploadJob[] = [];
  const claimedHashes = new Set<string>();
  const bookHashByBookId = new Map<string, string>();
  let skippedDuplicateFilesCount = 0;

  // Plan uploads without reading book bytes into RAM upfront
  for (const book of nonSampleBooks) {
    assertNotAborted(signal);
    if (!availability.localAvailableIds.has(book.id)) {
      if (book.fileHash) {
        bookHashByBookId.set(book.id, book.fileHash);
      }
      continue;
    }

    const knownHash = book.fileHash?.trim() || "";
    if (knownHash) {
      bookHashByBookId.set(book.id, knownHash);
      if (manifest.files[knownHash] || claimedHashes.has(knownHash)) {
        skippedDuplicateFilesCount += 1;
        continue;
      }
      claimedHashes.add(knownHash);
      uploadJobs.push({
        kind: "known-hash",
        book,
        fileHash: knownHash,
        estimatedSize: Math.max(0, book.fileSize || 0),
      });
    } else {
      uploadJobs.push({
        kind: "needs-hash",
        book,
        estimatedSize: Math.max(0, book.fileSize || 0),
      });
    }
  }

  // Deduplicated cover uploads (only when metadata sync is enabled)
  interface QueuedCoverUpload {
    coverKey: string;
    coverDataUrl: string;
  }
  const coverKeyByBookId = new Map<string, string>();
  const queuedCovers: QueuedCoverUpload[] = [];
  const queuedCoverSet = new Set<string>();

  if (config.syncMetadata) {
    const coverEntries = await Promise.all(
      nonSampleBooks.map(async (book) => {
        if (!book.coverDataUrl) return null;
        const coverKey = await computeStringHash(book.coverDataUrl);
        return { bookId: book.id, coverKey, coverDataUrl: book.coverDataUrl };
      }),
    );
    assertNotAborted(signal);
    for (const entry of coverEntries) {
      if (!entry) continue;
      coverKeyByBookId.set(entry.bookId, entry.coverKey);
      if (!manifest.covers[entry.coverKey] && !queuedCoverSet.has(entry.coverKey)) {
        queuedCoverSet.add(entry.coverKey);
        queuedCovers.push({
          coverKey: entry.coverKey,
          coverDataUrl: entry.coverDataUrl,
        });
      }
    }
  }

  const totalItems =
    uploadJobs.length + queuedCovers.length + (config.syncMetadata ? 1 : 0);

  const jobProgress = uploadJobs.map((job) => ({
    loaded: 0,
    total: job.estimatedSize,
  }));
  const activeTitles = new Map<number, string>();
  let finishedJobCount = 0;
  let uploadedFilesCount = 0;
  let uploadedCoversCount = 0;
  let lastProgressEmitAt = 0;

  let unsavedManifestFiles = 0;
  let checkpointChain: Promise<void> = Promise.resolve();
  const enqueueManifestCheckpoint = () => {
    if (signal?.aborted) return;
    const snapshotManifest: R2Manifest = {
      ...manifest,
      updatedAt: Date.now(),
      files: { ...manifest.files },
      covers: { ...manifest.covers },
    };
    checkpointChain = checkpointChain
      .then(async () => {
        if (signal?.aborted) return;
        await saveR2Manifest(config, snapshotManifest, signal);
      })
      .catch(() => {
        // Ignore non-fatal checkpoint failures; final manifest save is authoritative
      });
  };

  const computeByteTotals = () => {
    let bytesTransferred = 0;
    let totalBytes = 0;
    for (const p of jobProgress) {
      bytesTransferred += p.loaded;
      totalBytes += p.total;
    }
    return { bytesTransferred, totalBytes };
  };

  const emitBookUploadProgress = (
    latestTitle?: string,
    force = false,
  ): void => {
    if (!onProgress) return;
    const now = Date.now();
    if (!force && now - lastProgressEmitAt < 80) return;
    lastProgressEmitAt = now;

    const { bytesTransferred, totalBytes } = computeByteTotals();
    const activeCount = activeTitles.size;
    const currentItem = Math.min(
      uploadJobs.length,
      finishedJobCount + activeCount,
    );

    let message: string;
    if (activeCount > 1) {
      message = `Uploading ${activeCount} books (${finishedJobCount}/${uploadJobs.length})...`;
    } else if (latestTitle) {
      message = `Uploading "${latestTitle}"...`;
    } else {
      const firstActive = activeTitles.values().next().value;
      message = firstActive
        ? `Uploading "${firstActive}"...`
        : `Uploading books (${finishedJobCount}/${uploadJobs.length})...`;
    }

    onProgress({
      direction: "push",
      phase: "uploading",
      message,
      currentItem,
      totalItems,
      currentBookTitle: latestTitle,
      bytesTransferred,
      totalBytes,
    });
  };

  try {
    await runWithConcurrency(
      uploadJobs,
      BOOK_UPLOAD_CONCURRENCY,
      signal,
      async (job, jobIdx, workerSignal) => {
        activeTitles.set(jobIdx, job.book.title);
        emitBookUploadProgress(job.book.title, true);

        // Read/stream book bytes only when this upload slot starts
        let buffer: ArrayBuffer | null = await resolveBookFileBuffer(job.book);
        assertNotAborted(workerSignal);

        let fileHash = "";
        let claimedHere = false;

        try {
          if (job.kind === "known-hash") {
            fileHash = job.fileHash;
          } else {
            fileHash = await computeSha256Hex(buffer);
            assertNotAborted(workerSignal);
            resolvedFileHashes[job.book.id] = fileHash;
            bookHashByBookId.set(job.book.id, fileHash);
            onBookHashResolved?.(job.book.id, fileHash);

            if (manifest.files[fileHash] || claimedHashes.has(fileHash)) {
              buffer = null;
              jobProgress[jobIdx] = { loaded: 0, total: 0 };
              skippedDuplicateFilesCount += 1;
              finishedJobCount += 1;
              activeTitles.delete(jobIdx);
              emitBookUploadProgress(undefined, true);
              return;
            }
            claimedHashes.add(fileHash);
            claimedHere = true;
          }

          const byteLength = buffer.byteLength;
          jobProgress[jobIdx] = { loaded: 0, total: byteLength };
          emitBookUploadProgress(job.book.title, true);

          await uploadBinaryWithProgress(
            `${baseUrl}/files/${encodeURIComponent(fileHash)}`,
            token,
            buffer,
            getBookMimeType(job.book.format),
            (loaded) => {
              jobProgress[jobIdx].loaded = Math.min(loaded, byteLength);
              emitBookUploadProgress(job.book.title, false);
            },
            workerSignal,
          );

          buffer = null;

          manifest.files[fileHash] = {
            fileHash,
            size: byteLength,
            format: job.book.format,
            fileName: job.book.fileName,
            uploadedAt: Date.now(),
          };
          jobProgress[jobIdx] = { loaded: byteLength, total: byteLength };
          finishedJobCount += 1;
          uploadedFilesCount += 1;
          unsavedManifestFiles += 1;
          activeTitles.delete(jobIdx);
          emitBookUploadProgress(job.book.title, true);

          if (unsavedManifestFiles >= MANIFEST_CHECKPOINT_INTERVAL) {
            unsavedManifestFiles = 0;
            enqueueManifestCheckpoint();
          }
        } catch (err) {
          buffer = null;
          activeTitles.delete(jobIdx);
          if (claimedHere && fileHash) {
            claimedHashes.delete(fileHash);
          }
          throw err;
        }
      },
    );
  } catch (err) {
    await checkpointChain.catch(() => {});
    if (unsavedManifestFiles > 0) {
      const partialManifest: R2Manifest = {
        ...manifest,
        updatedAt: Date.now(),
        files: { ...manifest.files },
        covers: { ...manifest.covers },
      };
      await saveR2Manifest(config, partialManifest).catch(() => {});
    }
    throw err;
  }
  await checkpointChain.catch(() => {});

  const finalByteTotals = computeByteTotals();
  const totalFileBytes = finalByteTotals.totalBytes;

  if (queuedCovers.length > 0) {
    let completedCovers = 0;
    onProgress?.({
      direction: "push",
      phase: "uploading",
      message: `Uploading book covers (0/${queuedCovers.length})...`,
      currentItem: uploadJobs.length,
      totalItems,
      bytesTransferred: totalFileBytes,
      totalBytes: totalFileBytes,
    });

    await runWithConcurrency(
      queuedCovers,
      COVER_UPLOAD_CONCURRENCY,
      signal,
      async (cov, _idx, workerSignal) => {
        await putCoverToR2(config, cov.coverKey, cov.coverDataUrl, workerSignal);
        manifest.covers[cov.coverKey] = {
          coverKey: cov.coverKey,
          size: cov.coverDataUrl.length,
          contentType: "text/plain; charset=utf-8",
          uploadedAt: Date.now(),
        };
        completedCovers += 1;
        uploadedCoversCount += 1;
        onProgress?.({
          direction: "push",
          phase: "uploading",
          message: `Uploading book covers (${completedCovers}/${queuedCovers.length})...`,
          currentItem: uploadJobs.length + completedCovers,
          totalItems,
          bytesTransferred: totalFileBytes,
          totalBytes: totalFileBytes,
        });
      },
    );
  }

  const now = Date.now();
  manifest.updatedAt = now;

  if (config.syncMetadata) {
    onProgress?.({
      direction: "push",
      phase: "metadata",
      message: "Syncing Library metadata, folders & annotations...",
      currentItem: totalItems,
      totalItems,
      bytesTransferred: totalFileBytes,
      totalBytes: totalFileBytes,
    });

    const sanitizedBooks: R2SyncedBookMeta[] = nonSampleBooks.map((book) => {
      const {
        coverDataUrl: _inlineCover,
        storageMode: _localMode,
        externalUri: _localUri,
        ...rest
      } = book;
      const resolvedHash = bookHashByBookId.get(book.id) ?? book.fileHash;
      return {
        ...rest,
        fileHash: resolvedHash,
        coverKey: coverKeyByBookId.get(book.id) ?? null,
      };
    });

    // Preserve tombstones older than 90 days pruned, minus any book ID active locally
    const cutoff = now - 90 * 24 * 60 * 60 * 1000;
    const localBookIdSet = new Set(sanitizedBooks.map((b) => b.id));
    const preservedDeletedIds: Record<string, number> = {};
    if (manifest.library?.deletedBookIds) {
      for (const [id, deletedAt] of Object.entries(
        manifest.library.deletedBookIds,
      )) {
        if (deletedAt >= cutoff && !localBookIdSet.has(id)) {
          preservedDeletedIds[id] = deletedAt;
        }
      }
    }

    manifest.library = {
      updatedAt: now,
      books: sanitizedBooks,
      libraryFolders: snapshot.libraryFolders,
      libraryCategories: snapshot.libraryCategories,
      libraryViewFolders: snapshot.libraryViewFolders,
      bookBookmarks: snapshot.bookBookmarks,
      bookHighlights: snapshot.bookHighlights,
      deletedBookIds: preservedDeletedIds,
    };
  }

  await saveR2Manifest(config, manifest, signal);

  onProgress?.({
    direction: "push",
    phase: "done",
    message: "Book sync push complete",
    currentItem: totalItems,
    totalItems,
    bytesTransferred: totalFileBytes,
    totalBytes: totalFileBytes,
  });

  return {
    uploadedFilesCount,
    skippedDuplicateFilesCount,
    uploadedCoversCount,
    metadataSynced: config.syncMetadata,
    resolvedFileHashes,
    updatedAt: now,
  };
}

function mergeLibraryMetadataFromManifest(
  local: BookSyncSnapshotInput,
  remoteLib: R2ManifestLibrary,
): {
  mergedBooks: BookRecord[];
  mergedFolders: FolderRecord[];
  mergedCategories: CategoryRecord[];
  mergedViewFolders: ViewFolderRecord[];
  mergedBookmarks: BookmarkRecord[];
  mergedHighlights: HighlightRecord[];
  neededCovers: Array<{ bookId: string; coverKey: string }>;
  idRemap: Map<string, string>;
} {
  const sampleBooks = local.books.filter(isBuiltInSampleBook);
  const localNonSample = local.books.filter((b) => !isBuiltInSampleBook(b));

  const localById = new Map(localNonSample.map((b) => [b.id, b]));
  const localByHash = new Map<string, BookRecord>();
  for (const b of localNonSample) {
    if (b.fileHash && !localByHash.has(b.fileHash)) {
      localByHash.set(b.fileHash, b);
    }
  }

  const matchedLocalIds = new Set<string>();
  const idRemap = new Map<string, string>();
  const neededCovers: Array<{ bookId: string; coverKey: string }> = [];

  const mergedNonSample: BookRecord[] = [];

  for (const remote of remoteLib.books) {
    const matchedLocal =
      localById.get(remote.id) ??
      (remote.fileHash ? localByHash.get(remote.fileHash) : undefined);

    if (matchedLocal) {
      matchedLocalIds.add(matchedLocal.id);
      if (matchedLocal.id !== remote.id) {
        idRemap.set(remote.id, matchedLocal.id);
      }

      const localReadTs = matchedLocal.lastReadAt ?? 0;
      const remoteReadTs = remote.lastReadAt ?? 0;
      const keepLocalProgress = localReadTs > remoteReadTs;

      const targetId = matchedLocal.id;
      const { coverKey, ...cleanRemote } = remote;

      const merged: BookRecord = {
        ...cleanRemote,
        id: targetId,
        storageMode: matchedLocal.storageMode,
        externalUri: matchedLocal.externalUri,
        coverDataUrl: matchedLocal.coverDataUrl,
        progress: keepLocalProgress ? matchedLocal.progress : remote.progress,
        currentLocation: keepLocalProgress
          ? matchedLocal.currentLocation
          : remote.currentLocation,
        lastReadAt: keepLocalProgress
          ? matchedLocal.lastReadAt
          : remote.lastReadAt,
        status: keepLocalProgress ? matchedLocal.status : remote.status,
      };

      mergedNonSample.push(merged);
      if (coverKey) {
        neededCovers.push({ bookId: targetId, coverKey });
      }
    } else {
      const { coverKey, ...cleanRemote } = remote;
      const created: BookRecord = {
        ...cleanRemote,
        coverDataUrl: null,
        storageMode: undefined,
        externalUri: undefined,
      };
      mergedNonSample.push(created);
      if (coverKey) {
        neededCovers.push({ bookId: created.id, coverKey });
      }
    }
  }

  // Keep any unpushed local books that weren't tombstoned by remote deletions
  const deletedMap = remoteLib.deletedBookIds ?? {};
  const keptLocalOnlyBooks: BookRecord[] = [];
  for (const localBook of localNonSample) {
    if (matchedLocalIds.has(localBook.id)) continue;
    const deletedAt = deletedMap[localBook.id];
    if (typeof deletedAt === "number" && localBook.addedAt <= deletedAt) {
      continue;
    }
    keptLocalOnlyBooks.push(localBook);
  }

  const mergedBooks = [...mergedNonSample, ...keptLocalOnlyBooks, ...sampleBooks];

  // Folders, categories & viewFolders mirror remote + preserve folders referenced by unpushed local books
  const folderMap = new Map<string, FolderRecord>();
  for (const f of remoteLib.libraryFolders) folderMap.set(f.id, f);
  const keptFolderIds = new Set<string>();
  for (const b of keptLocalOnlyBooks) {
    if (b.folderId) keptFolderIds.add(b.folderId);
    for (const fid of b.folderIds ?? []) keptFolderIds.add(fid);
  }
  for (const f of local.libraryFolders) {
    if (keptFolderIds.has(f.id) && !folderMap.has(f.id)) {
      folderMap.set(f.id, f);
    }
  }

  const categoryMap = new Map<string, CategoryRecord>();
  for (const c of remoteLib.libraryCategories) categoryMap.set(c.id, c);
  for (const b of keptLocalOnlyBooks) {
    if (b.categoryId && !categoryMap.has(b.categoryId)) {
      const localCat = local.libraryCategories.find((c) => c.id === b.categoryId);
      if (localCat) categoryMap.set(localCat.id, localCat);
    }
  }

  const validBookIdSet = new Set(mergedBooks.map((b) => b.id));
  const mergedViewFolders: ViewFolderRecord[] = remoteLib.libraryViewFolders.map(
    (vf) => ({
      ...vf,
      bookIds: Array.from(
        new Set(
          vf.bookIds
            .map((bid) => idRemap.get(bid) ?? bid)
            .filter((bid) => validBookIdSet.has(bid)),
        ),
      ),
    }),
  );

  // Union-merge bookmarks & highlights by ID
  const bookmarkMap = new Map<string, BookmarkRecord>();
  for (const bm of local.bookBookmarks) {
    if (validBookIdSet.has(bm.bookId)) {
      bookmarkMap.set(bm.id, bm);
    }
  }
  for (const bm of remoteLib.bookBookmarks) {
    const resolvedBookId = idRemap.get(bm.bookId) ?? bm.bookId;
    if (validBookIdSet.has(resolvedBookId) && !bookmarkMap.has(bm.id)) {
      bookmarkMap.set(bm.id, { ...bm, bookId: resolvedBookId });
    }
  }

  const highlightMap = new Map<string, HighlightRecord>();
  for (const hl of local.bookHighlights) {
    if (validBookIdSet.has(hl.bookId)) {
      highlightMap.set(hl.id, hl);
    }
  }
  for (const hl of remoteLib.bookHighlights) {
    const resolvedBookId = idRemap.get(hl.bookId) ?? hl.bookId;
    if (validBookIdSet.has(resolvedBookId) && !highlightMap.has(hl.id)) {
      highlightMap.set(hl.id, { ...hl, bookId: resolvedBookId });
    }
  }

  return {
    mergedBooks,
    mergedFolders: Array.from(folderMap.values()),
    mergedCategories: Array.from(categoryMap.values()),
    mergedViewFolders,
    mergedBookmarks: Array.from(bookmarkMap.values()),
    mergedHighlights: Array.from(highlightMap.values()),
    neededCovers,
    idRemap,
  };
}

async function storeDownloadedBookBuffer(
  book: BookRecord,
  fileHash: string,
  buffer: ArrayBuffer,
  destination: ResolvedAndroidPullDestination,
): Promise<Partial<BookRecord>> {
  if (destination.mode === "android-uri" && destination.folderUri) {
    const saved = await writeBufferToAndroidTree(
      destination.folderUri,
      book.fileName,
      getBookMimeType(book.format),
      buffer,
    );
    return {
      storageMode: "android-uri",
      externalUri: saved.uri,
      fileHash,
      fileSize: buffer.byteLength,
    };
  }

  await libraryDb.saveBookFile(book.id, buffer, fileHash);
  return {
    storageMode: "indexeddb",
    externalUri: undefined,
    fileHash,
    fileSize: buffer.byteLength,
  };
}

export async function pullLibraryFromR2(
  snapshot: BookSyncSnapshotInput,
  config: BookSyncConfig,
  destination: ResolvedAndroidPullDestination,
  options?: {
    signal?: AbortSignal;
    onProgress?: (p: BookSyncProgress) => void;
    prefetchedManifest?: R2Manifest;
  },
): Promise<BookPullResult> {
  const { signal, onProgress, prefetchedManifest } = options ?? {};
  const { baseUrl, token } = assertConfigured(config);
  assertNotAborted(signal);

  onProgress?.({
    direction: "pull",
    phase: "checking",
    message: "Fetching R2 manifest...",
    currentItem: 0,
    totalItems: 0,
    bytesTransferred: 0,
    totalBytes: 0,
  });

  const manifest = prefetchedManifest ?? (await fetchR2Manifest(config, signal));
  assertNotAborted(signal);

  let workingSnapshot: BookSyncSnapshotInput = snapshot;
  let metadataMerged = false;
  const updatedBookPatches = new Map<string, Partial<BookRecord>>();

  if (config.syncMetadata && manifest.library) {
    const merged = mergeLibraryMetadataFromManifest(snapshot, manifest.library);
    metadataMerged = true;

    // Fetch only missing or changed cover images from R2 covers/
    const coverByBookId = new Map<string, string>();
    const coversToFetch: Array<{ bookId: string; coverKey: string }> = [];
    for (const item of merged.neededCovers) {
      const targetBook = merged.mergedBooks.find((b) => b.id === item.bookId);
      if (targetBook?.coverDataUrl) {
        const currentHash = await computeStringHash(targetBook.coverDataUrl);
        if (currentHash === item.coverKey) continue;
      }
      coversToFetch.push(item);
    }

    const coverCache = new Map<string, string | null>();
    for (let i = 0; i < coversToFetch.length; i++) {
      assertNotAborted(signal);
      const { bookId, coverKey } = coversToFetch[i];
      onProgress?.({
        direction: "pull",
        phase: "metadata",
        message: `Fetching covers (${i + 1}/${coversToFetch.length})...`,
        currentItem: i + 1,
        totalItems: coversToFetch.length,
        bytesTransferred: 0,
        totalBytes: 0,
      });
      if (!coverCache.has(coverKey)) {
        const fetched = await getCoverFromR2(config, coverKey, signal).catch(
          () => null,
        );
        coverCache.set(coverKey, fetched);
      }
      const resolvedCover = coverCache.get(coverKey);
      if (resolvedCover) {
        coverByBookId.set(bookId, resolvedCover);
      }
    }

    const booksWithCovers = merged.mergedBooks.map((b) =>
      coverByBookId.has(b.id)
        ? { ...b, coverDataUrl: coverByBookId.get(b.id) ?? b.coverDataUrl }
        : b,
    );

    await libraryDb.replaceAllAnnotations(
      merged.mergedBookmarks,
      merged.mergedHighlights,
    );

    workingSnapshot = {
      books: booksWithCovers,
      libraryFolders: merged.mergedFolders,
      libraryCategories: merged.mergedCategories,
      libraryViewFolders: merged.mergedViewFolders,
      bookBookmarks: merged.mergedBookmarks,
      bookHighlights: merged.mergedHighlights,
    };
  }

  const availability = await auditLocalBookAvailability(workingSnapshot.books);
  assertNotAborted(signal);

  const nonSampleBooks = workingSnapshot.books.filter(
    (b) => !isBuiltInSampleBook(b),
  );
  const alreadyLocalCount = availability.localAvailableIds.size;

  interface QueuedDownload {
    book: BookRecord;
    fileHash: string;
    size: number;
  }

  const downloads: QueuedDownload[] = [];
  let missingRemoteCount = 0;

  for (const book of nonSampleBooks) {
    if (availability.localAvailableIds.has(book.id)) continue;
    const hash = book.fileHash?.trim();
    const remoteEntry = hash ? manifest.files[hash] : undefined;
    if (hash && remoteEntry) {
      downloads.push({
        book,
        fileHash: hash,
        size: remoteEntry.size || book.fileSize || 0,
      });
    } else {
      missingRemoteCount += 1;
    }
  }

  const totalDownloadBytes = downloads.reduce((sum, d) => sum + d.size, 0);
  let completedBytes = 0;
  let downloadedFilesCount = 0;

  for (let i = 0; i < downloads.length; i++) {
    assertNotAborted(signal);
    const item = downloads[i];
    const buffer = await downloadBinaryWithProgress(
      `${baseUrl}/files/${encodeURIComponent(item.fileHash)}`,
      token,
      item.size,
      (loaded) => {
        onProgress?.({
          direction: "pull",
          phase: "downloading",
          message: `Downloading "${item.book.title}"...`,
          currentItem: i + 1,
          totalItems: downloads.length,
          currentBookTitle: item.book.title,
          bytesTransferred: completedBytes + loaded,
          totalBytes: totalDownloadBytes,
        });
      },
      signal,
    );

    assertNotAborted(signal);
    const patch = await storeDownloadedBookBuffer(
      item.book,
      item.fileHash,
      buffer,
      destination,
    );
    updatedBookPatches.set(item.book.id, patch);

    completedBytes += item.size > 0 ? item.size : buffer.byteLength;
    downloadedFilesCount += 1;
  }

  if (metadataMerged) {
    workingSnapshot = {
      ...workingSnapshot,
      books: workingSnapshot.books.map((b) => {
        const patch = updatedBookPatches.get(b.id);
        return patch ? { ...b, ...patch } : b;
      }),
    };
  }

  onProgress?.({
    direction: "pull",
    phase: "done",
    message: "Book sync pull complete",
    currentItem: downloads.length,
    totalItems: downloads.length,
    bytesTransferred: totalDownloadBytes,
    totalBytes: totalDownloadBytes,
  });

  return {
    downloadedFilesCount,
    alreadyLocalCount,
    missingRemoteCount,
    metadataMerged,
    mergedLibrary: metadataMerged ? workingSnapshot : undefined,
    updatedBookPatches,
    updatedAt: Date.now(),
    remoteManifestUpdatedAt: manifest.updatedAt,
  };
}

export async function downloadSingleBookFromR2(
  book: BookRecord,
  config: BookSyncConfig,
  destination: ResolvedAndroidPullDestination,
  options?: {
    signal?: AbortSignal;
    onProgress?: (p: BookSyncProgress) => void;
  },
): Promise<Partial<BookRecord>> {
  const { signal, onProgress } = options ?? {};
  const { baseUrl, token } = assertConfigured(config);
  assertNotAborted(signal);

  onProgress?.({
    direction: "download",
    phase: "checking",
    message: `Checking R2 for "${book.title}"...`,
    currentItem: 1,
    totalItems: 1,
    currentBookTitle: book.title,
    bytesTransferred: 0,
    totalBytes: book.fileSize || 0,
  });

  const manifest = await fetchR2Manifest(config, signal);
  assertNotAborted(signal);

  let resolvedHash = book.fileHash?.trim() || "";
  if (!resolvedHash && manifest.library) {
    const remoteMeta = manifest.library.books.find((rb) => rb.id === book.id);
    if (remoteMeta?.fileHash) resolvedHash = remoteMeta.fileHash;
  }

  if (!resolvedHash) {
    throw new Error(
      `No SHA-256 hash recorded for "${book.title}". Push it from your source device first.`,
    );
  }

  const remoteFile = manifest.files[resolvedHash];
  const expectedSize = remoteFile?.size || book.fileSize || 0;

  const buffer = await downloadBinaryWithProgress(
    `${baseUrl}/files/${encodeURIComponent(resolvedHash)}`,
    token,
    expectedSize,
    (loaded) => {
      onProgress?.({
        direction: "download",
        phase: "downloading",
        message: `Downloading "${book.title}"...`,
        currentItem: 1,
        totalItems: 1,
        currentBookTitle: book.title,
        bytesTransferred: loaded,
        totalBytes: expectedSize,
      });
    },
    signal,
  );

  assertNotAborted(signal);
  const patch = await storeDownloadedBookBuffer(
    book,
    resolvedHash,
    buffer,
    destination,
  );

  // Also pull cover if missing locally and present in remote library
  if (!book.coverDataUrl && manifest.library) {
    const remoteMeta = manifest.library.books.find(
      (rb) => rb.id === book.id || rb.fileHash === resolvedHash,
    );
    if (remoteMeta?.coverKey) {
      const cover = await getCoverFromR2(config, remoteMeta.coverKey, signal).catch(
        () => null,
      );
      if (cover) patch.coverDataUrl = cover;
    }
  }

  onProgress?.({
    direction: "download",
    phase: "done",
    message: `Downloaded "${book.title}"`,
    currentItem: 1,
    totalItems: 1,
    currentBookTitle: book.title,
    bytesTransferred: buffer.byteLength,
    totalBytes: buffer.byteLength,
  });

  return patch;
}

export async function deleteBooksFromR2(
  deletedBooks: BookRecord[],
  remainingLocalBooks: BookRecord[],
  config: BookSyncConfig,
): Promise<{ deletedFileCount: number; deletedCoverCount: number }> {
  if (!isBookSyncConfigured(config) || deletedBooks.length === 0) {
    return { deletedFileCount: 0, deletedCoverCount: 0 };
  }

  const nonSampleDeleted = deletedBooks.filter((b) => !isBuiltInSampleBook(b));
  if (nonSampleDeleted.length === 0) {
    return { deletedFileCount: 0, deletedCoverCount: 0 };
  }

  const manifest = await fetchR2Manifest(config);
  const deletedIdSet = new Set(nonSampleDeleted.map((b) => b.id));
  const remainingHashes = new Set<string>();
  const remainingCoverKeys = new Set<string>();

  for (const b of remainingLocalBooks) {
    if (b.fileHash) remainingHashes.add(b.fileHash);
    if (b.coverDataUrl) {
      remainingCoverKeys.add(await computeStringHash(b.coverDataUrl));
    }
  }

  if (manifest.library) {
    for (const rb of manifest.library.books) {
      if (deletedIdSet.has(rb.id)) continue;
      if (rb.fileHash) remainingHashes.add(rb.fileHash);
      if (rb.coverKey) remainingCoverKeys.add(rb.coverKey);
    }
  }

  let deletedFileCount = 0;
  let deletedCoverCount = 0;
  const candidateHashesToDelete = new Set<string>();
  const candidateCoversToDelete = new Set<string>();

  for (const b of nonSampleDeleted) {
    if (b.fileHash && !remainingHashes.has(b.fileHash)) {
      candidateHashesToDelete.add(b.fileHash);
    }
    if (b.coverDataUrl) {
      const ck = await computeStringHash(b.coverDataUrl);
      if (!remainingCoverKeys.has(ck)) candidateCoversToDelete.add(ck);
    }
    const remoteMatch = manifest.library?.books.find((rb) => rb.id === b.id);
    if (remoteMatch?.fileHash && !remainingHashes.has(remoteMatch.fileHash)) {
      candidateHashesToDelete.add(remoteMatch.fileHash);
    }
    if (remoteMatch?.coverKey && !remainingCoverKeys.has(remoteMatch.coverKey)) {
      candidateCoversToDelete.add(remoteMatch.coverKey);
    }
  }

  for (const hash of candidateHashesToDelete) {
    await deleteObjectFromR2(config, `/files/${encodeURIComponent(hash)}`);
    delete manifest.files[hash];
    deletedFileCount += 1;
  }

  for (const coverKey of candidateCoversToDelete) {
    await deleteObjectFromR2(config, `/covers/${encodeURIComponent(coverKey)}`);
    delete manifest.covers[coverKey];
    deletedCoverCount += 1;
  }

  const now = Date.now();
  manifest.updatedAt = now;
  if (manifest.library) {
    const deletedMap = { ...(manifest.library.deletedBookIds ?? {}) };
    for (const id of deletedIdSet) {
      deletedMap[id] = now;
    }
    manifest.library = {
      ...manifest.library,
      updatedAt: now,
      books: manifest.library.books.filter((rb) => !deletedIdSet.has(rb.id)),
      bookBookmarks: manifest.library.bookBookmarks.filter(
        (bm) => !deletedIdSet.has(bm.bookId),
      ),
      bookHighlights: manifest.library.bookHighlights.filter(
        (hl) => !deletedIdSet.has(hl.bookId),
      ),
      libraryViewFolders: manifest.library.libraryViewFolders.map((vf) => ({
        ...vf,
        bookIds: vf.bookIds.filter((bid) => !deletedIdSet.has(bid)),
      })),
      deletedBookIds: deletedMap,
    };
  }

  await saveR2Manifest(config, manifest);
  return { deletedFileCount, deletedCoverCount };
}
