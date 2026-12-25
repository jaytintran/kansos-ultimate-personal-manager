import { useEffect, useState } from "react";
import type { StreamItem } from "../types";
import { isAudioStreamItem } from "./streamerAudio";

const DB_NAME = "kanso_stream_thumbs_v1";
const DB_VERSION = 1;
const STORE_NAME = "thumbs";
const TARGET_MAX_WIDTH = 320;
const WEBP_QUALITY = 0.76;
const JPEG_QUALITY = 0.78;
const CACHE_EVENT = "kanso:stream-thumb-cache-changed";

export interface StreamThumbRecord {
  streamId: string;
  blob: Blob;
  mimeType: string;
  bytes: number;
  updatedAt: number;
}

export interface StreamThumbCacheStats {
  cachedCount: number;
  uncachedCount: number;
  totalBytes: number;
}

export interface StreamThumbCacheProgress {
  done: number;
  total: number;
  cached: number;
  failed: number;
}

// Local-only in-memory object URL map (no LRU cap per user preference)
const objectUrlMap = new Map<string, string>();
const knownBytesMap = new Map<string, number>();
const missingIds = new Set<string>();
const inFlightMap = new Map<string, Promise<string | null>>();
let dbPromise: Promise<IDBDatabase | null> | null = null;
let hydratedKeys = false;
let hydratePromise: Promise<void> | null = null;
let supportsWebpCache: boolean | null = null;

function notifyCacheChanged() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(CACHE_EVENT));
}

export function subscribeStreamThumbCache(listener: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = () => listener();
  window.addEventListener(CACHE_EVENT, handler);
  return () => window.removeEventListener(CACHE_EVENT, handler);
}

function openThumbDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: "streamId" });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

function detectWebpEncodingSupport(): boolean {
  if (supportsWebpCache !== null) return supportsWebpCache;
  if (typeof document === "undefined") {
    supportsWebpCache = false;
    return false;
  }
  try {
    const canvas = document.createElement("canvas");
    canvas.width = 2;
    canvas.height = 2;
    supportsWebpCache = canvas.toDataURL("image/webp").startsWith("data:image/webp");
  } catch {
    supportsWebpCache = false;
  }
  return supportsWebpCache;
}

export function isYouTubeCacheableStream(stream: StreamItem): boolean {
  if (isAudioStreamItem(stream)) return false;
  return Boolean(stream.videoId || stream.thumbnailUrl);
}

function getCandidateThumbUrls(stream: StreamItem): string[] {
  const urls: string[] = [];
  if (stream.videoId) {
    // mqdefault.jpg is 320x180 — exact target resolution with no letterbox bars
    urls.push(`https://i.ytimg.com/vi/${stream.videoId}/mqdefault.jpg`);
  }
  if (stream.thumbnailUrl) {
    urls.push(stream.thumbnailUrl);
  }
  if (stream.videoId) {
    urls.push(`https://i.ytimg.com/vi/${stream.videoId}/hqdefault.jpg`);
  }
  return Array.from(new Set(urls.filter(Boolean)));
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number,
): Promise<Blob | null> {
  return new Promise((resolve) => {
    try {
      canvas.toBlob((blob) => resolve(blob), mimeType, quality);
    } catch {
      resolve(null);
    }
  });
}

async function downscaleBlobToThumb(sourceBlob: Blob): Promise<Blob | null> {
  if (typeof document === "undefined") return null;

  let drawSource: CanvasImageSource | null = null;
  let width = 0;
  let height = 0;
  let cleanup: (() => void) | null = null;

  try {
    if (typeof createImageBitmap === "function") {
      const bitmap = await createImageBitmap(sourceBlob);
      drawSource = bitmap;
      width = bitmap.width;
      height = bitmap.height;
      cleanup = () => {
        try {
          bitmap.close();
        } catch {
          // ignore
        }
      };
    } else {
      const tempUrl = URL.createObjectURL(sourceBlob);
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error("img decode failed"));
        el.src = tempUrl;
      });
      drawSource = img;
      width = img.naturalWidth || img.width;
      height = img.naturalHeight || img.height;
      cleanup = () => URL.revokeObjectURL(tempUrl);
    }

    if (!drawSource || width <= 0 || height <= 0) return null;

    const scale = Math.min(1, TARGET_MAX_WIDTH / width);
    const outW = Math.max(1, Math.round(width * scale));
    const outH = Math.max(1, Math.round(height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    ctx.drawImage(drawSource, 0, 0, outW, outH);

    const preferWebp = detectWebpEncodingSupport();
    const primary = preferWebp
      ? await canvasToBlob(canvas, "image/webp", WEBP_QUALITY)
      : await canvasToBlob(canvas, "image/jpeg", JPEG_QUALITY);
    if (primary && primary.size > 0) return primary;

    return await canvasToBlob(canvas, "image/jpeg", JPEG_QUALITY);
  } catch {
    return null;
  } finally {
    cleanup?.();
  }
}

async function fetchAndDownscaleStreamThumb(
  stream: StreamItem,
): Promise<StreamThumbRecord | null> {
  const candidates = getCandidateThumbUrls(stream);
  for (const url of candidates) {
    try {
      const res = await fetch(url, { mode: "cors", credentials: "omit" });
      if (!res.ok) continue;
      const rawBlob = await res.blob();
      if (!rawBlob || rawBlob.size === 0) continue;
      const scaled = await downscaleBlobToThumb(rawBlob);
      if (!scaled || scaled.size === 0) continue;
      return {
        streamId: stream.id,
        blob: scaled,
        mimeType: scaled.type || "image/webp",
        bytes: scaled.size,
        updatedAt: Date.now(),
      };
    } catch {
      // try next candidate
    }
  }
  return null;
}

async function readThumbRecordFromDb(
  streamId: string,
): Promise<StreamThumbRecord | null> {
  const db = await openThumbDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).get(streamId);
      req.onsuccess = () => {
        const val = req.result as StreamThumbRecord | undefined;
        resolve(val && val.blob ? val : null);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function writeThumbRecordToDb(record: StreamThumbRecord): Promise<boolean> {
  const db = await openThumbDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put(record);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
      tx.onabort = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

async function hydrateMetadataIndex(): Promise<void> {
  if (hydratedKeys) return;
  if (hydratePromise) return hydratePromise;
  hydratePromise = (async () => {
    const db = await openThumbDb();
    if (!db) {
      hydratedKeys = true;
      return;
    }
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, "readonly");
        const req = tx.objectStore(STORE_NAME).openCursor();
        req.onsuccess = () => {
          const cursor = req.result;
          if (!cursor) {
            resolve();
            return;
          }
          const rec = cursor.value as Partial<StreamThumbRecord>;
          if (typeof rec?.streamId === "string") {
            const bytes =
              typeof rec.bytes === "number"
                ? rec.bytes
                : rec.blob instanceof Blob
                  ? rec.blob.size
                  : 0;
            knownBytesMap.set(rec.streamId, bytes);
            missingIds.delete(rec.streamId);
          }
          cursor.continue();
        };
        req.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
    hydratedKeys = true;
    notifyCacheChanged();
  })();
  return hydratePromise;
}

export function getCachedStreamThumbUrlSync(streamId: string): string | null {
  return objectUrlMap.get(streamId) ?? null;
}

export async function getOrLoadCachedStreamThumbUrl(
  streamId: string,
): Promise<string | null> {
  const existing = objectUrlMap.get(streamId);
  if (existing) return existing;
  if (missingIds.has(streamId)) return null;

  const rec = await readThumbRecordFromDb(streamId);
  if (!rec) {
    missingIds.add(streamId);
    return null;
  }

  const nextUrl = URL.createObjectURL(rec.blob);
  objectUrlMap.set(streamId, nextUrl);
  knownBytesMap.set(streamId, rec.bytes || rec.blob.size);
  missingIds.delete(streamId);
  return nextUrl;
}

export async function cacheStreamThumb(
  stream: StreamItem,
  options?: { force?: boolean; silent?: boolean },
): Promise<string | null> {
  if (!isYouTubeCacheableStream(stream)) return null;

  if (!options?.force) {
    const existingUrl = await getOrLoadCachedStreamThumbUrl(stream.id);
    if (existingUrl) return existingUrl;
  }

  const pending = inFlightMap.get(stream.id);
  if (pending) return pending;

  const work = (async () => {
    try {
      const record = await fetchAndDownscaleStreamThumb(stream);
      if (!record) return null;
      const saved = await writeThumbRecordToDb(record);
      if (!saved) return null;

      const prevUrl = objectUrlMap.get(stream.id);
      if (prevUrl) {
        try {
          URL.revokeObjectURL(prevUrl);
        } catch {
          // ignore
        }
      }
      const nextUrl = URL.createObjectURL(record.blob);
      objectUrlMap.set(stream.id, nextUrl);
      knownBytesMap.set(stream.id, record.bytes);
      missingIds.delete(stream.id);
      if (!options?.silent) {
        notifyCacheChanged();
      }
      return nextUrl;
    } finally {
      inFlightMap.delete(stream.id);
    }
  })();

  inFlightMap.set(stream.id, work);
  return work;
}

export async function getStreamThumbCacheStats(
  streams: StreamItem[],
): Promise<StreamThumbCacheStats> {
  await hydrateMetadataIndex();
  const cacheable = streams.filter(isYouTubeCacheableStream);
  let cachedCount = 0;
  let totalBytes = 0;
  for (const st of cacheable) {
    const bytes = knownBytesMap.get(st.id);
    if (bytes !== undefined) {
      cachedCount += 1;
      totalBytes += bytes;
    }
  }
  return {
    cachedCount,
    uncachedCount: Math.max(0, cacheable.length - cachedCount),
    totalBytes,
  };
}

export async function cacheAllStreamThumbs(
  streams: StreamItem[],
  onProgress?: (progress: StreamThumbCacheProgress) => void,
): Promise<StreamThumbCacheProgress> {
  await hydrateMetadataIndex();
  const targets = streams.filter(
    (st) => isYouTubeCacheableStream(st) && !knownBytesMap.has(st.id),
  );
  const total = targets.length;
  const progress: StreamThumbCacheProgress = {
    done: 0,
    total,
    cached: 0,
    failed: 0,
  };
  onProgress?.({ ...progress });
  if (total === 0) return progress;

  const concurrency = 4;
  let cursor = 0;

  const worker = async () => {
    while (cursor < targets.length) {
      const idx = cursor++;
      const stream = targets[idx];
      const result = await cacheStreamThumb(stream, { silent: true });
      progress.done += 1;
      if (result) {
        progress.cached += 1;
      } else {
        progress.failed += 1;
      }
      onProgress?.({ ...progress });
    }
  };

  await Promise.all(
    Array.from({ length: Math.min(concurrency, total) }, () => worker()),
  );
  notifyCacheChanged();
  return progress;
}

export async function deleteAllStreamThumbs(): Promise<void> {
  for (const url of objectUrlMap.values()) {
    try {
      URL.revokeObjectURL(url);
    } catch {
      // ignore
    }
  }
  objectUrlMap.clear();
  knownBytesMap.clear();
  missingIds.clear();
  hydratedKeys = true;

  const db = await openThumbDb();
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, "readwrite");
        tx.objectStore(STORE_NAME).clear();
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }
  notifyCacheChanged();
}

export async function pruneOrphanedStreamThumbs(
  validStreamIds: Set<string>,
): Promise<number> {
  await hydrateMetadataIndex();
  const orphanIds: string[] = [];
  for (const id of knownBytesMap.keys()) {
    if (!validStreamIds.has(id)) {
      orphanIds.push(id);
    }
  }
  if (orphanIds.length === 0) return 0;

  for (const id of orphanIds) {
    knownBytesMap.delete(id);
    missingIds.delete(id);
    const url = objectUrlMap.get(id);
    if (url) {
      try {
        URL.revokeObjectURL(url);
      } catch {
        // ignore
      }
      objectUrlMap.delete(id);
    }
  }

  const db = await openThumbDb();
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, "readwrite");
        const store = tx.objectStore(STORE_NAME);
        for (const id of orphanIds) {
          store.delete(id);
        }
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }
  notifyCacheChanged();
  return orphanIds.length;
}

export function formatCacheBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 KB";
  const kb = bytes / 1024;
  if (kb < 1024) {
    return `${kb < 10 ? kb.toFixed(1) : Math.round(kb)} KB`;
  }
  const mb = kb / 1024;
  return `${mb < 10 ? mb.toFixed(2) : mb.toFixed(1)} MB`;
}

/**
 * Resolves a stream's thumbnail using the local-only IndexedDB cache when available.
 * Never downloads automatically if uncached (caching is controlled via "Manage Thumbnails Cache").
 */
export function useCachedStreamThumb(
  stream: StreamItem | null | undefined,
): string {
  const streamId = stream?.id ?? "";
  const isYt = Boolean(stream && isYouTubeCacheableStream(stream));
  const remoteFallback = isYt
    ? stream?.thumbnailUrl ||
      (stream?.videoId ? `https://i.ytimg.com/vi/${stream.videoId}/hqdefault.jpg` : "")
    : "";

  const [cachedUrl, setCachedUrl] = useState<string | null>(() =>
    streamId && isYt ? getCachedStreamThumbUrlSync(streamId) : null,
  );

  useEffect(() => {
    if (!streamId || !isYt) {
      setCachedUrl(null);
      return;
    }
    let active = true;
    const syncHit = getCachedStreamThumbUrlSync(streamId);
    setCachedUrl(syncHit);

    const load = () => {
      void getOrLoadCachedStreamThumbUrl(streamId).then((url) => {
        if (active) setCachedUrl(url);
      });
    };

    if (!syncHit) {
      load();
    }
    const unsub = subscribeStreamThumbCache(() => {
      if (!active) return;
      const next = getCachedStreamThumbUrlSync(streamId);
      if (next !== null) {
        setCachedUrl(next);
      } else if (!knownBytesMap.has(streamId)) {
        setCachedUrl(null);
      } else {
        load();
      }
    });

    return () => {
      active = false;
      unsub();
    };
  }, [streamId, isYt]);

  return cachedUrl || remoteFallback;
}
