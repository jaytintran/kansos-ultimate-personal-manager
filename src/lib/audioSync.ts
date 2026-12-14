import type {
  AudioFolderRecord,
  AudioFormat,
  AudioMixPreset,
  AudioPlaylistRecord,
  AudioTrackRecord,
} from "../types/audio";
import {
  checkAndroidAudioUris,
  isAndroidCapacitor,
  writeBufferToAndroidTree,
} from "../utils/androidSaf";
import { resolveAudioFileBuffer } from "./audioFileLoader";
import { getAudioMimeType } from "./audioMetadata";
import {
  assertConfigured,
  assertNotAborted,
  compressManifestJson,
  computeStringHash,
  decodeManifestResponse,
  deleteObjectFromR2,
  downloadBinaryWithProgress,
  fetchWorkerCapabilities,
  getCoverFromR2,
  loadBookSyncConfig,
  nativeFetch,
  putCoverToR2,
  requestPresignedUrlsBatch,
  runWithConcurrency,
  uploadBinaryWithProgress,
  uploadBookMultipartDirect,
  type AndroidBookPullTarget,
  type BookSyncConfig,
  type BookSyncProgress,
  type PresignRequestItem,
  type R2ManifestCoverEntry,
  type ResolvedAndroidPullDestination,
} from "./bookSync";
import {
  externalizeAudioCoverAsync,
  externalizeAudioCoversBatch,
  resolveAudioCoverDataUrl,
} from "./coverStore";
import { computeSha256Hex, audioDb } from "./db";

export type AndroidAudioPullTarget = AndroidBookPullTarget;

export interface AudioSyncConfig {
  workerUrl: string;
  token: string;
  /** Sync Audio folders, playlists, mix presets, track metadata & covers via R2. */
  syncMetadata: boolean;
  androidPullTarget: AndroidAudioPullTarget;
  androidPullFolderUri?: string;
  androidPullFolderName?: string;
  lastPushedAt: number | null;
  lastPulledAt: number | null;
  lastRemoteManifestUpdatedAt?: number | null;
}

export interface R2ManifestAudioFileEntry {
  fileHash: string;
  size: number;
  format: AudioFormat;
  mimeType: string;
  fileName: string;
  uploadedAt: number;
}

export type R2SyncedAudioTrackMeta = Omit<
  AudioTrackRecord,
  "coverDataUrl" | "storageMode" | "externalUri"
> & {
  coverKey?: string | null;
};

export interface R2ManifestAudioLibrary {
  updatedAt: number;
  tracks: R2SyncedAudioTrackMeta[];
  audioFolders: AudioFolderRecord[];
  audioPlaylists: AudioPlaylistRecord[];
  audioMixPresets: AudioMixPreset[];
  deletedTrackIds?: Record<string, number>;
}

export interface AudioR2Manifest {
  version: 1;
  updatedAt: number;
  files: Record<string, R2ManifestAudioFileEntry>;
  covers: Record<string, R2ManifestCoverEntry>;
  audio?: R2ManifestAudioLibrary | null;
}

export interface AudioSyncSnapshotInput {
  tracks: AudioTrackRecord[];
  audioFolders: AudioFolderRecord[];
  audioPlaylists: AudioPlaylistRecord[];
  audioMixPresets: AudioMixPreset[];
}

export interface AudioSyncConflictCounts {
  tracks: number;
  files: number;
  folders: number;
  playlists: number;
}

export interface AudioPushConflictInfo {
  reason: "fresh-device" | "remote-newer";
  cloudUpdatedAt: number | null;
  localLastSyncedAt: number | null;
  cloudCounts: AudioSyncConflictCounts;
  localCounts: AudioSyncConflictCounts;
  manifest: AudioR2Manifest;
}

export interface AudioPushResult {
  uploadedFilesCount: number;
  skippedDuplicateFilesCount: number;
  uploadedCoversCount: number;
  metadataSynced: boolean;
  resolvedFileHashes: Record<string, string>;
  updatedAt: number;
}

export interface AudioPullResult {
  downloadedFilesCount: number;
  alreadyLocalCount: number;
  missingRemoteCount: number;
  metadataMerged: boolean;
  mergedAudio?: AudioSyncSnapshotInput;
  updatedTrackPatches: Map<string, Partial<AudioTrackRecord>>;
  updatedAt: number;
  remoteManifestUpdatedAt: number;
}

export const AUDIO_SYNC_CONFIG_KEY = "kanso_audio_sync_config_v1";
export const AUDIO_SYNC_CONFIG_CHANGED_EVENT =
  "kanso:audio-sync-config-changed";

// Uses the existing /covers/* route on deployed Workers (accepted by ^[a-zA-Z0-9_-]{8,128}$
// and untouched by workspace orphan cleanup or book cover deletion). Zero Worker redeploy required.
const AUDIO_MANIFEST_PATH = "/covers/kanso_audio_manifest_v1";
const AUDIO_COVER_KEY_PREFIX = "audio_cov_";

export const DEFAULT_AUDIO_SYNC_CONFIG: AudioSyncConfig = {
  workerUrl: "",
  token: "",
  syncMetadata: true,
  androidPullTarget: "ask",
  lastPushedAt: null,
  lastPulledAt: null,
  lastRemoteManifestUpdatedAt: null,
};

/**
 * Resolves effective Cloudflare Worker URL & token for Audio Sync.
 * Falls back cleanly to the shared Cloudflare R2 Book/Workspace Worker config
 * so users who already set up R2 don't need to re-enter credentials.
 */
export function resolveAudioWorkerConfig(
  config: Pick<AudioSyncConfig, "workerUrl" | "token"> &
    Partial<Pick<AudioSyncConfig, "syncMetadata">>,
): BookSyncConfig {
  const bookCfg = loadBookSyncConfig();
  const workerUrl = config.workerUrl?.trim() || bookCfg.workerUrl?.trim() || "";
  const token = config.token?.trim() || bookCfg.token?.trim() || "";
  return {
    ...bookCfg,
    workerUrl,
    token,
    syncMetadata: config.syncMetadata ?? true,
  };
}

export function isAudioSyncConfigured(
  config: Pick<AudioSyncConfig, "workerUrl" | "token">,
): boolean {
  const effective = resolveAudioWorkerConfig(config);
  const url = effective.workerUrl.trim().replace(/\/+$/, "");
  const token = effective.token.trim();
  return Boolean(url && token && /^https?:\/\//i.test(url));
}

export function loadAudioSyncConfig(): AudioSyncConfig {
  if (typeof localStorage === "undefined") {
    return { ...DEFAULT_AUDIO_SYNC_CONFIG };
  }
  try {
    const raw = localStorage.getItem(AUDIO_SYNC_CONFIG_KEY);
    if (!raw) return { ...DEFAULT_AUDIO_SYNC_CONFIG };
    const parsed = JSON.parse(raw) as Partial<AudioSyncConfig>;
    return {
      workerUrl: typeof parsed.workerUrl === "string" ? parsed.workerUrl : "",
      token: typeof parsed.token === "string" ? parsed.token : "",
      syncMetadata:
        typeof parsed.syncMetadata === "boolean" ? parsed.syncMetadata : true,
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
    return { ...DEFAULT_AUDIO_SYNC_CONFIG };
  }
}

export function saveAudioSyncConfig(config: AudioSyncConfig): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(AUDIO_SYNC_CONFIG_KEY, JSON.stringify(config));
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent(AUDIO_SYNC_CONFIG_CHANGED_EVENT, { detail: config }),
      );
    }
  } catch {
    // Ignore quota/private mode errors
  }
}

function createEmptyAudioManifest(): AudioR2Manifest {
  return {
    version: 1,
    updatedAt: 0,
    files: {},
    covers: {},
    audio: null,
  };
}

export async function auditLocalAudioAvailability(
  tracks: AudioTrackRecord[],
): Promise<{ localAvailableIds: Set<string> }> {
  const localAvailableIds = new Set<string>();
  if (tracks.length === 0) return { localAvailableIds };

  const idbIds = await audioDb
    .getAudioFileIds()
    .catch(() => new Set<string>());

  const urisToCheck: string[] = [];
  if (isAndroidCapacitor()) {
    for (const track of tracks) {
      if (track.storageMode === "android-uri" && track.externalUri) {
        urisToCheck.push(track.externalUri);
      }
    }
  }

  const statusMap =
    urisToCheck.length > 0 ? await checkAndroidAudioUris(urisToCheck) : {};

  for (const track of tracks) {
    if (idbIds.has(track.id)) {
      localAvailableIds.add(track.id);
      continue;
    }
    if (
      isAndroidCapacitor() &&
      track.storageMode === "android-uri" &&
      track.externalUri &&
      statusMap[track.externalUri] === true
    ) {
      localAvailableIds.add(track.id);
    }
  }

  return { localAvailableIds };
}

export async function fetchAudioR2Manifest(
  config: AudioSyncConfig,
  signal?: AbortSignal,
  options?: { allowCorruptFallback?: boolean },
): Promise<AudioR2Manifest> {
  const { baseUrl, token } = assertConfigured(resolveAudioWorkerConfig(config));
  const res = await nativeFetch(`${baseUrl}${AUDIO_MANIFEST_PATH}`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${token}`,
    },
    cache: "no-store",
    signal,
  });

  if (res.status === 404) {
    return createEmptyAudioManifest();
  }
  if (res.status === 401 || res.status === 403) {
    throw new Error("Cloudflare Worker rejected the token (401 Unauthorized).");
  }
  if (!res.ok) {
    throw new Error(`Failed to fetch R2 audio manifest (${res.status}).`);
  }

  let parsed: Partial<AudioR2Manifest> | null = null;
  try {
    const text = await decodeManifestResponse(res);
    parsed = text ? (JSON.parse(text) as Partial<AudioR2Manifest> | null) : null;
  } catch (err) {
    if (options?.allowCorruptFallback) {
      console.warn(
        "[AudioSync] Recovering from corrupted R2 audio manifest by treating remote as empty:",
        err,
      );
      return createEmptyAudioManifest();
    }
    if (err instanceof Error) {
      throw new Error(err.message.replace(/^CORRUPT_R2_GZIP_MANIFEST:\s*/, ""));
    }
    throw err;
  }

  if (!parsed || typeof parsed !== "object") {
    return createEmptyAudioManifest();
  }

  return {
    version: 1,
    updatedAt: typeof parsed.updatedAt === "number" ? parsed.updatedAt : 0,
    files:
      parsed.files && typeof parsed.files === "object" ? parsed.files : {},
    covers:
      parsed.covers && typeof parsed.covers === "object" ? parsed.covers : {},
    audio: parsed.audio ?? null,
  };
}

async function saveAudioR2Manifest(
  config: AudioSyncConfig,
  manifest: AudioR2Manifest,
  signal?: AbortSignal,
): Promise<void> {
  const { baseUrl, token } = assertConfigured(resolveAudioWorkerConfig(config));
  const compressed = await compressManifestJson(JSON.stringify(manifest));
  const res = await nativeFetch(`${baseUrl}${AUDIO_MANIFEST_PATH}`, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": compressed.contentType,
    },
    body: compressed.body,
    signal,
  });
  if (res.status === 401 || res.status === 403) {
    throw new Error("Cloudflare Worker rejected the token (401 Unauthorized).");
  }
  if (!res.ok) {
    throw new Error(`Failed to update R2 audio manifest (${res.status}).`);
  }
}

export async function testR2AudioSyncConnection(
  config: AudioSyncConfig,
): Promise<{
  ok: true;
  fileCount: number;
  hasAudioSnapshot: boolean;
  directR2: boolean;
  multipart: boolean;
}> {
  const workerCfg = resolveAudioWorkerConfig(config);
  const [manifest, caps] = await Promise.all([
    fetchAudioR2Manifest(config),
    fetchWorkerCapabilities(workerCfg),
  ]);
  return {
    ok: true,
    fileCount: Object.keys(manifest.files).length,
    hasAudioSnapshot: Boolean(manifest.audio),
    directR2: caps.directR2,
    multipart: caps.multipart,
  };
}

export function computeLocalAudioConflictCounts(
  snapshot: AudioSyncSnapshotInput,
): AudioSyncConflictCounts {
  const files = snapshot.tracks.filter(
    (t) =>
      Boolean(t.fileHash) ||
      t.storageMode === "indexeddb" ||
      t.storageMode === "android-uri",
  ).length;
  return {
    tracks: snapshot.tracks.length,
    files,
    folders: snapshot.audioFolders.length,
    playlists: snapshot.audioPlaylists.length,
  };
}

export async function inspectAudioPushConflict(
  snapshot: AudioSyncSnapshotInput,
  config: AudioSyncConfig,
  signal?: AbortSignal,
): Promise<{ conflict: AudioPushConflictInfo | null; manifest: AudioR2Manifest }> {
  const manifest = await fetchAudioR2Manifest(config, signal, {
    allowCorruptFallback: true,
  });
  const remoteFileCount = Object.keys(manifest.files).length;
  const remoteAudio = manifest.audio ?? null;
  const hasCloudBackup =
    manifest.updatedAt > 0 ||
    remoteFileCount > 0 ||
    (remoteAudio?.tracks.length ?? 0) > 0;

  if (!hasCloudBackup) {
    return { conflict: null, manifest };
  }

  const cloudCounts: AudioSyncConflictCounts = {
    tracks: remoteAudio?.tracks.length ?? remoteFileCount,
    files: remoteFileCount,
    folders: remoteAudio?.audioFolders.length ?? 0,
    playlists: remoteAudio?.audioPlaylists.length ?? 0,
  };
  const localCounts = computeLocalAudioConflictCounts(snapshot);

  const hasSyncedBefore = Boolean(
    config.lastPushedAt || config.lastPulledAt || config.lastRemoteManifestUpdatedAt,
  );

  if (!hasSyncedBefore) {
    return {
      conflict: {
        reason: "fresh-device",
        cloudUpdatedAt: manifest.updatedAt > 0 ? manifest.updatedAt : null,
        localLastSyncedAt: null,
        cloudCounts,
        localCounts,
        manifest,
      },
      manifest,
    };
  }

  const knownRemoteMs = config.lastRemoteManifestUpdatedAt ?? 0;
  if (manifest.updatedAt > knownRemoteMs + 1000) {
    return {
      conflict: {
        reason: "remote-newer",
        cloudUpdatedAt: manifest.updatedAt,
        localLastSyncedAt: config.lastPushedAt ?? config.lastPulledAt ?? null,
        cloudCounts,
        localCounts,
        manifest,
      },
      manifest,
    };
  }

  return { conflict: null, manifest };
}

const MULTIPART_THRESHOLD_BYTES = 16 * 1024 * 1024;
const AUDIO_UPLOAD_CONCURRENCY_PROXY = 3;
const AUDIO_UPLOAD_CONCURRENCY_DIRECT = 5;
const AUDIO_DOWNLOAD_CONCURRENCY_DIRECT = 3;
const COVER_UPLOAD_CONCURRENCY_PROXY = 8;
const COVER_UPLOAD_CONCURRENCY_DIRECT = 12;
const COVER_DOWNLOAD_CONCURRENCY_DIRECT = 10;
const MANIFEST_CHECKPOINT_INTERVAL = 12;

export async function pushAudioToR2(
  snapshot: AudioSyncSnapshotInput,
  config: AudioSyncConfig,
  options?: {
    signal?: AbortSignal;
    onProgress?: (p: BookSyncProgress) => void;
    onTrackHashResolved?: (trackId: string, fileHash: string) => void;
    prefetchedManifest?: AudioR2Manifest;
  },
): Promise<AudioPushResult> {
  const { signal, onProgress, onTrackHashResolved, prefetchedManifest } =
    options ?? {};
  const workerCfg = resolveAudioWorkerConfig(config);
  const { baseUrl, token } = assertConfigured(workerCfg);
  assertNotAborted(signal);

  onProgress?.({
    direction: "push",
    phase: "checking",
    message: "Checking R2 manifest and local audio files...",
    currentItem: 0,
    totalItems: 0,
    bytesTransferred: 0,
    totalBytes: 0,
  });

  const [manifest, availability, workerCaps] = await Promise.all([
    prefetchedManifest
      ? Promise.resolve({
          ...prefetchedManifest,
          files: { ...prefetchedManifest.files },
          covers: { ...prefetchedManifest.covers },
        })
      : fetchAudioR2Manifest(config, signal, { allowCorruptFallback: true }),
    auditLocalAudioAvailability(snapshot.tracks),
    fetchWorkerCapabilities(workerCfg, signal),
  ]);
  assertNotAborted(signal);

  const useDirectR2 = workerCaps.directR2;
  const useMultipart = workerCaps.directR2 && workerCaps.multipart;

  const resolvedFileHashes: Record<string, string> = {};

  type AudioUploadJob =
    | {
        kind: "known-hash";
        track: AudioTrackRecord;
        fileHash: string;
        estimatedSize: number;
      }
    | {
        kind: "needs-hash";
        track: AudioTrackRecord;
        estimatedSize: number;
      };

  const uploadJobs: AudioUploadJob[] = [];
  const claimedHashes = new Set<string>();
  const trackHashByTrackId = new Map<string, string>();
  let skippedDuplicateFilesCount = 0;

  for (const track of snapshot.tracks) {
    assertNotAborted(signal);
    if (!availability.localAvailableIds.has(track.id)) {
      if (track.fileHash) {
        trackHashByTrackId.set(track.id, track.fileHash);
      }
      continue;
    }

    const knownHash = track.fileHash?.trim() || "";
    if (knownHash) {
      trackHashByTrackId.set(track.id, knownHash);
      if (manifest.files[knownHash] || claimedHashes.has(knownHash)) {
        skippedDuplicateFilesCount += 1;
        continue;
      }
      claimedHashes.add(knownHash);
      uploadJobs.push({
        kind: "known-hash",
        track,
        fileHash: knownHash,
        estimatedSize: Math.max(0, track.fileSize || 0),
      });
    } else {
      uploadJobs.push({
        kind: "needs-hash",
        track,
        estimatedSize: Math.max(0, track.fileSize || 0),
      });
    }
  }

  interface QueuedCoverUpload {
    coverKey: string;
    coverDataUrl: string;
  }
  const coverKeyByTrackId = new Map<string, string>();
  const queuedCovers: QueuedCoverUpload[] = [];
  const queuedCoverSet = new Set<string>();

  if (config.syncMetadata) {
    const coverEntries = await Promise.all(
      snapshot.tracks.map(async (track) => {
        if (!track.coverDataUrl) return null;
        const resolvedCover = await resolveAudioCoverDataUrl(track.coverDataUrl);
        if (!resolvedCover) return null;
        const rawHash = await computeStringHash(resolvedCover);
        const coverKey = `${AUDIO_COVER_KEY_PREFIX}${rawHash}`;
        return { trackId: track.id, coverKey, coverDataUrl: resolvedCover };
      }),
    );
    assertNotAborted(signal);
    for (const entry of coverEntries) {
      if (!entry) continue;
      coverKeyByTrackId.set(entry.trackId, entry.coverKey);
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

  const presignedFilePutUrls = new Map<string, string>();
  const presignedCoverPutUrls = new Map<string, string>();

  if (useDirectR2) {
    const presignItems: PresignRequestItem[] = [];
    for (const job of uploadJobs) {
      if (
        job.kind === "known-hash" &&
        job.estimatedSize <= MULTIPART_THRESHOLD_BYTES
      ) {
        presignItems.push({
          target: "file",
          key: job.fileHash,
          method: "PUT",
        });
      }
    }
    for (const cov of queuedCovers) {
      presignItems.push({
        target: "cover",
        key: cov.coverKey,
        method: "PUT",
      });
    }
    if (presignItems.length > 0) {
      const signedUrls = await requestPresignedUrlsBatch(
        workerCfg,
        presignItems,
        signal,
      );
      presignItems.forEach((item, idx) => {
        if (item.target === "file") {
          presignedFilePutUrls.set(item.key, signedUrls[idx]);
        } else {
          presignedCoverPutUrls.set(item.key, signedUrls[idx]);
        }
      });
    }
  }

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
    const snapshotManifest: AudioR2Manifest = {
      ...manifest,
      updatedAt: Date.now(),
      files: { ...manifest.files },
      covers: { ...manifest.covers },
    };
    checkpointChain = checkpointChain
      .then(async () => {
        if (signal?.aborted) return;
        await saveAudioR2Manifest(config, snapshotManifest, signal);
      })
      .catch(() => {
        // Non-fatal checkpoint error; final manifest save is authoritative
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

  const emitAudioUploadProgress = (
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
      message = `Uploading ${activeCount} audio files (${finishedJobCount}/${uploadJobs.length})...`;
    } else if (latestTitle) {
      message = `Uploading "${latestTitle}"...`;
    } else {
      const firstActive = activeTitles.values().next().value;
      message = firstActive
        ? `Uploading "${firstActive}"...`
        : `Uploading audio (${finishedJobCount}/${uploadJobs.length})...`;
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
      useDirectR2
        ? AUDIO_UPLOAD_CONCURRENCY_DIRECT
        : AUDIO_UPLOAD_CONCURRENCY_PROXY,
      signal,
      async (job, jobIdx, workerSignal) => {
        activeTitles.set(jobIdx, job.track.title);
        emitAudioUploadProgress(job.track.title, true);

        let { buffer } = await resolveAudioFileBuffer(job.track);
        assertNotAborted(workerSignal);

        let fileHash = "";
        let claimedHere = false;

        try {
          if (job.kind === "known-hash") {
            fileHash = job.fileHash;
          } else {
            fileHash = await computeSha256Hex(buffer);
            assertNotAborted(workerSignal);
            resolvedFileHashes[job.track.id] = fileHash;
            trackHashByTrackId.set(job.track.id, fileHash);
            onTrackHashResolved?.(job.track.id, fileHash);

            if (manifest.files[fileHash] || claimedHashes.has(fileHash)) {
              jobProgress[jobIdx] = { loaded: 0, total: 0 };
              skippedDuplicateFilesCount += 1;
              finishedJobCount += 1;
              activeTitles.delete(jobIdx);
              emitAudioUploadProgress(undefined, true);
              return;
            }
            claimedHashes.add(fileHash);
            claimedHere = true;
          }

          const byteLength = buffer.byteLength;
          jobProgress[jobIdx] = { loaded: 0, total: byteLength };
          emitAudioUploadProgress(job.track.title, true);

          const mimeType = getAudioMimeType(
            job.track.format,
            job.track.mimeType,
          );

          if (useMultipart && byteLength > MULTIPART_THRESHOLD_BYTES) {
            await uploadBookMultipartDirect(
              workerCfg,
              fileHash,
              buffer,
              mimeType,
              (loaded) => {
                jobProgress[jobIdx].loaded = Math.min(loaded, byteLength);
                emitAudioUploadProgress(job.track.title, false);
              },
              workerSignal,
            );
          } else if (useDirectR2) {
            let directUrl = presignedFilePutUrls.get(fileHash);
            if (!directUrl) {
              const [signed] = await requestPresignedUrlsBatch(
                workerCfg,
                [{ target: "file", key: fileHash, method: "PUT" }],
                workerSignal,
              );
              directUrl = signed;
            }
            await uploadBinaryWithProgress(
              directUrl,
              null,
              buffer,
              mimeType,
              (loaded) => {
                jobProgress[jobIdx].loaded = Math.min(loaded, byteLength);
                emitAudioUploadProgress(job.track.title, false);
              },
              workerSignal,
              { isDirectR2: true },
            );
          } else {
            await uploadBinaryWithProgress(
              `${baseUrl}/files/${encodeURIComponent(fileHash)}`,
              token,
              buffer,
              mimeType,
              (loaded) => {
                jobProgress[jobIdx].loaded = Math.min(loaded, byteLength);
                emitAudioUploadProgress(job.track.title, false);
              },
              workerSignal,
            );
          }

          manifest.files[fileHash] = {
            fileHash,
            size: byteLength,
            format: job.track.format,
            mimeType,
            fileName: job.track.fileName,
            uploadedAt: Date.now(),
          };
          jobProgress[jobIdx] = { loaded: byteLength, total: byteLength };
          finishedJobCount += 1;
          uploadedFilesCount += 1;
          unsavedManifestFiles += 1;
          activeTitles.delete(jobIdx);
          emitAudioUploadProgress(job.track.title, true);

          if (
            uploadJobs.length > MANIFEST_CHECKPOINT_INTERVAL &&
            unsavedManifestFiles >= MANIFEST_CHECKPOINT_INTERVAL
          ) {
            unsavedManifestFiles = 0;
            enqueueManifestCheckpoint();
          }
        } catch (err) {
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
      const partialManifest: AudioR2Manifest = {
        ...manifest,
        updatedAt: Date.now(),
        files: { ...manifest.files },
        covers: { ...manifest.covers },
      };
      await saveAudioR2Manifest(config, partialManifest).catch(() => {});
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
      message: `Uploading track covers (0/${queuedCovers.length})...`,
      currentItem: uploadJobs.length,
      totalItems,
      bytesTransferred: totalFileBytes,
      totalBytes: totalFileBytes,
    });

    await runWithConcurrency(
      queuedCovers,
      useDirectR2 ? COVER_UPLOAD_CONCURRENCY_DIRECT : COVER_UPLOAD_CONCURRENCY_PROXY,
      signal,
      async (cov, _idx, workerSignal) => {
        await putCoverToR2(
          workerCfg,
          cov.coverKey,
          cov.coverDataUrl,
          workerSignal,
          presignedCoverPutUrls.get(cov.coverKey),
        );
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
          message: `Uploading track covers (${completedCovers}/${queuedCovers.length})...`,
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
      message: "Syncing Audio metadata, folders, playlists & presets...",
      currentItem: totalItems,
      totalItems,
      bytesTransferred: totalFileBytes,
      totalBytes: totalFileBytes,
    });

    const sanitizedTracks: R2SyncedAudioTrackMeta[] = snapshot.tracks.map(
      (track) => {
        const {
          coverDataUrl: _inlineCover,
          storageMode: _localMode,
          externalUri: _localUri,
          ...rest
        } = track;
        const resolvedHash = trackHashByTrackId.get(track.id) ?? track.fileHash;
        return {
          ...rest,
          fileHash: resolvedHash,
          coverKey: coverKeyByTrackId.get(track.id) ?? null,
        };
      },
    );

    const cutoff = now - 90 * 24 * 60 * 60 * 1000;
    const localTrackIdSet = new Set(sanitizedTracks.map((t) => t.id));
    const preservedDeletedIds: Record<string, number> = {};
    if (manifest.audio?.deletedTrackIds) {
      for (const [id, deletedAt] of Object.entries(
        manifest.audio.deletedTrackIds,
      )) {
        if (deletedAt >= cutoff && !localTrackIdSet.has(id)) {
          preservedDeletedIds[id] = deletedAt;
        }
      }
    }

    manifest.audio = {
      updatedAt: now,
      tracks: sanitizedTracks,
      audioFolders: snapshot.audioFolders,
      audioPlaylists: snapshot.audioPlaylists,
      audioMixPresets: snapshot.audioMixPresets,
      deletedTrackIds: preservedDeletedIds,
    };
  }

  await saveAudioR2Manifest(config, manifest, signal);

  onProgress?.({
    direction: "push",
    phase: "done",
    message: "Audio sync push complete",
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

function mergeAudioMetadataFromManifest(
  local: AudioSyncSnapshotInput,
  remoteAudio: R2ManifestAudioLibrary,
): {
  mergedTracks: AudioTrackRecord[];
  mergedFolders: AudioFolderRecord[];
  mergedPlaylists: AudioPlaylistRecord[];
  mergedMixPresets: AudioMixPreset[];
  neededCovers: Array<{ trackId: string; coverKey: string }>;
  idRemap: Map<string, string>;
} {
  const localById = new Map(local.tracks.map((t) => [t.id, t]));
  const localByHash = new Map<string, AudioTrackRecord>();
  for (const t of local.tracks) {
    if (t.fileHash && !localByHash.has(t.fileHash)) {
      localByHash.set(t.fileHash, t);
    }
  }

  const matchedLocalIds = new Set<string>();
  const idRemap = new Map<string, string>();
  const neededCovers: Array<{ trackId: string; coverKey: string }> = [];
  const mergedTracks: AudioTrackRecord[] = [];

  for (const remote of remoteAudio.tracks) {
    const matchedLocal =
      localById.get(remote.id) ??
      (remote.fileHash ? localByHash.get(remote.fileHash) : undefined);

    if (matchedLocal) {
      matchedLocalIds.add(matchedLocal.id);
      if (matchedLocal.id !== remote.id) {
        idRemap.set(remote.id, matchedLocal.id);
      }

      const localPlayedTs = matchedLocal.lastPlayedAt ?? 0;
      const remotePlayedTs = remote.lastPlayedAt ?? 0;
      const keepLocalPlayback = localPlayedTs > remotePlayedTs;

      const localMetaTs = matchedLocal.updatedAt ?? 0;
      const remoteMetaTs = remote.updatedAt ?? 0;
      const keepLocalMeta = localMetaTs > remoteMetaTs;

      const targetId = matchedLocal.id;
      const { coverKey, ...cleanRemote } = remote;

      const merged: AudioTrackRecord = {
        ...(keepLocalMeta ? matchedLocal : cleanRemote),
        id: targetId,
        fileHash: matchedLocal.fileHash || cleanRemote.fileHash,
        storageMode: matchedLocal.storageMode,
        externalUri: matchedLocal.externalUri,
        coverDataUrl: keepLocalMeta
          ? matchedLocal.coverDataUrl
          : !coverKey && remoteMetaTs > localMetaTs
            ? null
            : matchedLocal.coverDataUrl,
        waveformPeaks:
          matchedLocal.waveformPeaks && matchedLocal.waveformPeaks.length > 0
            ? matchedLocal.waveformPeaks
            : remote.waveformPeaks,
        currentPositionSeconds: keepLocalPlayback
          ? matchedLocal.currentPositionSeconds
          : remote.currentPositionSeconds,
        playCount: Math.max(matchedLocal.playCount, remote.playCount),
        lastPlayedAt: keepLocalPlayback
          ? matchedLocal.lastPlayedAt
          : remote.lastPlayedAt,
      };

      mergedTracks.push(merged);
      if (!keepLocalMeta && coverKey) {
        neededCovers.push({ trackId: targetId, coverKey });
      }
    } else {
      const { coverKey, ...cleanRemote } = remote;
      const created: AudioTrackRecord = {
        ...cleanRemote,
        coverDataUrl: null,
        storageMode: undefined,
        externalUri: undefined,
      };
      mergedTracks.push(created);
      if (coverKey) {
        neededCovers.push({ trackId: created.id, coverKey });
      }
    }
  }

  const deletedMap = remoteAudio.deletedTrackIds ?? {};
  const keptLocalOnlyTracks: AudioTrackRecord[] = [];
  for (const localTrack of local.tracks) {
    if (matchedLocalIds.has(localTrack.id)) continue;
    const deletedAt = deletedMap[localTrack.id];
    if (typeof deletedAt === "number" && localTrack.addedAt <= deletedAt) {
      continue;
    }
    keptLocalOnlyTracks.push(localTrack);
  }

  const finalTracks = [...mergedTracks, ...keptLocalOnlyTracks];

  // Folders: mirror remote + preserve any folder referenced by unpushed local tracks
  const folderMap = new Map<string, AudioFolderRecord>();
  for (const f of remoteAudio.audioFolders) folderMap.set(f.id, f);
  const keptFolderIds = new Set<string>();
  for (const t of keptLocalOnlyTracks) {
    if (t.folderId) keptFolderIds.add(t.folderId);
    for (const fid of t.folderIds ?? []) keptFolderIds.add(fid);
  }
  for (const f of local.audioFolders) {
    if (keptFolderIds.has(f.id) && !folderMap.has(f.id)) {
      folderMap.set(f.id, f);
    }
  }

  const validTrackIdSet = new Set(finalTracks.map((t) => t.id));

  // Playlists: remote first + remap IDs + preserve unpushed local playlists
  const playlistMap = new Map<string, AudioPlaylistRecord>();
  for (const pl of remoteAudio.audioPlaylists) {
    playlistMap.set(pl.id, {
      ...pl,
      trackIds: Array.from(
        new Set(
          pl.trackIds
            .map((tid) => idRemap.get(tid) ?? tid)
            .filter((tid) => validTrackIdSet.has(tid)),
        ),
      ),
    });
  }
  for (const localPl of local.audioPlaylists) {
    const existing = playlistMap.get(localPl.id);
    if (!existing) {
      // Preserve local playlist if it still references at least one valid track or is newer
      const validIds = localPl.trackIds.filter((tid) => validTrackIdSet.has(tid));
      if (validIds.length > 0 || local.tracks.length > 0) {
        playlistMap.set(localPl.id, { ...localPl, trackIds: validIds });
      }
    } else if (localPl.updatedAt > existing.updatedAt) {
      playlistMap.set(localPl.id, {
        ...localPl,
        trackIds: Array.from(
          new Set(
            localPl.trackIds.filter((tid) => validTrackIdSet.has(tid)),
          ),
        ),
      });
    }
  }

  // Mix Presets: remote + preserve local presets not in remote
  const presetMap = new Map<string, AudioMixPreset>();
  for (const preset of remoteAudio.audioMixPresets) {
    const remappedSlots = preset.slots
      .map((sl) => ({
        ...sl,
        trackId: idRemap.get(sl.trackId) ?? sl.trackId,
      }))
      .filter((sl) => validTrackIdSet.has(sl.trackId));
    if (remappedSlots.length > 0) {
      presetMap.set(preset.id, { ...preset, slots: remappedSlots });
    }
  }
  for (const localPreset of local.audioMixPresets) {
    if (!presetMap.has(localPreset.id)) {
      const validSlots = localPreset.slots.filter((sl) =>
        validTrackIdSet.has(sl.trackId),
      );
      if (validSlots.length > 0) {
        presetMap.set(localPreset.id, { ...localPreset, slots: validSlots });
      }
    }
  }

  return {
    mergedTracks: finalTracks,
    mergedFolders: Array.from(folderMap.values()),
    mergedPlaylists: Array.from(playlistMap.values()),
    mergedMixPresets: Array.from(presetMap.values()),
    neededCovers,
    idRemap,
  };
}

async function storeDownloadedAudioBuffer(
  track: {
    id: string;
    fileName: string;
    format: AudioFormat;
    mimeType?: string;
  },
  fileHash: string,
  buffer: ArrayBuffer,
  destination: ResolvedAndroidPullDestination,
): Promise<Partial<AudioTrackRecord>> {
  const resolvedMime = getAudioMimeType(track.format, track.mimeType);
  if (destination.mode === "android-uri" && destination.folderUri) {
    const saved = await writeBufferToAndroidTree(
      destination.folderUri,
      track.fileName,
      resolvedMime,
      buffer,
    );
    return {
      storageMode: "android-uri",
      externalUri: saved.uri,
      fileHash,
      fileSize: buffer.byteLength,
      mimeType: resolvedMime,
    };
  }

  await audioDb.saveAudioFile(track.id, buffer, resolvedMime, fileHash);
  return {
    storageMode: "indexeddb",
    externalUri: undefined,
    fileHash,
    fileSize: buffer.byteLength,
    mimeType: resolvedMime,
  };
}

export async function pullAudioFromR2(
  snapshot: AudioSyncSnapshotInput,
  config: AudioSyncConfig,
  destination: ResolvedAndroidPullDestination,
  options?: {
    signal?: AbortSignal;
    onProgress?: (p: BookSyncProgress) => void;
    prefetchedManifest?: AudioR2Manifest;
  },
): Promise<AudioPullResult> {
  const { signal, onProgress, prefetchedManifest } = options ?? {};
  const workerCfg = resolveAudioWorkerConfig(config);
  const { baseUrl, token } = assertConfigured(workerCfg);
  assertNotAborted(signal);

  onProgress?.({
    direction: "pull",
    phase: "checking",
    message: "Fetching R2 audio manifest...",
    currentItem: 0,
    totalItems: 0,
    bytesTransferred: 0,
    totalBytes: 0,
  });

  const [manifest, workerCaps] = await Promise.all([
    prefetchedManifest
      ? Promise.resolve(prefetchedManifest)
      : fetchAudioR2Manifest(config, signal),
    fetchWorkerCapabilities(workerCfg, signal),
  ]);
  assertNotAborted(signal);
  const useDirectR2 = workerCaps.directR2;

  let workingSnapshot: AudioSyncSnapshotInput = snapshot;
  let metadataMerged = false;
  const updatedTrackPatches = new Map<string, Partial<AudioTrackRecord>>();

  if (config.syncMetadata && manifest.audio) {
    const merged = mergeAudioMetadataFromManifest(snapshot, manifest.audio);
    metadataMerged = true;

    const coverByTrackId = new Map<string, string>();
    const coversToFetch: Array<{ trackId: string; coverKey: string }> = [];
    for (const item of merged.neededCovers) {
      const targetTrack = merged.mergedTracks.find(
        (t) => t.id === item.trackId,
      );
      if (targetTrack?.coverDataUrl) {
        const resolvedExisting = await resolveAudioCoverDataUrl(
          targetTrack.coverDataUrl,
        );
        if (resolvedExisting) {
          const currentHash = `${AUDIO_COVER_KEY_PREFIX}${await computeStringHash(resolvedExisting)}`;
          if (currentHash === item.coverKey) continue;
        }
      }
      coversToFetch.push(item);
    }

    const uniqueCoverKeys = Array.from(
      new Set(coversToFetch.map((c) => c.coverKey)),
    );
    const presignedCoverGetUrls = new Map<string, string>();
    if (useDirectR2 && uniqueCoverKeys.length > 0) {
      const signed = await requestPresignedUrlsBatch(
        workerCfg,
        uniqueCoverKeys.map((key) => ({ target: "cover", key, method: "GET" })),
        signal,
      );
      uniqueCoverKeys.forEach((key, idx) =>
        presignedCoverGetUrls.set(key, signed[idx]),
      );
    }

    const coverCache = new Map<string, string | null>();
    let completedCoverFetches = 0;
    await runWithConcurrency(
      uniqueCoverKeys,
      useDirectR2 ? COVER_DOWNLOAD_CONCURRENCY_DIRECT : 4,
      signal,
      async (coverKey, _idx, workerSignal) => {
        const fetched = await getCoverFromR2(
          workerCfg,
          coverKey,
          workerSignal,
          presignedCoverGetUrls.get(coverKey),
        ).catch(() => null);
        coverCache.set(coverKey, fetched);
        completedCoverFetches += 1;
        onProgress?.({
          direction: "pull",
          phase: "metadata",
          message: `Fetching track covers (${completedCoverFetches}/${uniqueCoverKeys.length})...`,
          currentItem: completedCoverFetches,
          totalItems: uniqueCoverKeys.length,
          bytesTransferred: 0,
          totalBytes: 0,
        });
      },
    );

    const coverEntriesToPersist: Array<{
      trackId: string;
      coverDataUrl: string;
    }> = [];
    for (const { trackId, coverKey } of coversToFetch) {
      const resolvedCover = coverCache.get(coverKey);
      if (resolvedCover) {
        coverEntriesToPersist.push({ trackId, coverDataUrl: resolvedCover });
      }
    }
    const persistedPointers = await externalizeAudioCoversBatch(
      coverEntriesToPersist,
    );
    for (const [trackId, pointer] of persistedPointers.entries()) {
      coverByTrackId.set(trackId, pointer);
    }

    const tracksWithCovers = merged.mergedTracks.map((t) =>
      coverByTrackId.has(t.id)
        ? { ...t, coverDataUrl: coverByTrackId.get(t.id) ?? t.coverDataUrl }
        : t,
    );

    workingSnapshot = {
      tracks: tracksWithCovers,
      audioFolders: merged.mergedFolders,
      audioPlaylists: merged.mergedPlaylists,
      audioMixPresets: merged.mergedMixPresets,
    };
  }

  const availability = await auditLocalAudioAvailability(
    workingSnapshot.tracks,
  );
  assertNotAborted(signal);

  const alreadyLocalCount = availability.localAvailableIds.size;

  interface QueuedDownload {
    track: AudioTrackRecord;
    fileHash: string;
    size: number;
  }

  const downloads: QueuedDownload[] = [];
  let missingRemoteCount = 0;

  for (const track of workingSnapshot.tracks) {
    if (availability.localAvailableIds.has(track.id)) continue;
    const hash = track.fileHash?.trim();
    const remoteEntry = hash ? manifest.files[hash] : undefined;
    if (hash && remoteEntry) {
      downloads.push({
        track,
        fileHash: hash,
        size: remoteEntry.size || track.fileSize || 0,
      });
    } else {
      missingRemoteCount += 1;
    }
  }

  const presignedFileGetUrls = new Map<string, string>();
  if (useDirectR2 && downloads.length > 0) {
    const uniqueHashes = Array.from(new Set(downloads.map((d) => d.fileHash)));
    const signed = await requestPresignedUrlsBatch(
      workerCfg,
      uniqueHashes.map((key) => ({ target: "file", key, method: "GET" })),
      signal,
    );
    uniqueHashes.forEach((key, idx) =>
      presignedFileGetUrls.set(key, signed[idx]),
    );
  }

  const totalDownloadBytes = downloads.reduce((sum, d) => sum + d.size, 0);
  const downloadLoaded = downloads.map(() => 0);
  let downloadedFilesCount = 0;
  let lastPullProgressAt = 0;

  const emitPullProgress = (latestTitle?: string, force = false) => {
    if (!onProgress) return;
    const now = Date.now();
    if (!force && now - lastPullProgressAt < 80) return;
    lastPullProgressAt = now;
    let bytesTransferred = 0;
    for (let i = 0; i < downloadLoaded.length; i++) {
      bytesTransferred += downloadLoaded[i];
    }
    onProgress({
      direction: "pull",
      phase: "downloading",
      message: latestTitle
        ? `Downloading "${latestTitle}"...`
        : `Downloading audio (${downloadedFilesCount}/${downloads.length})...`,
      currentItem: Math.min(downloads.length, downloadedFilesCount + 1),
      totalItems: downloads.length,
      currentBookTitle: latestTitle,
      bytesTransferred,
      totalBytes: totalDownloadBytes,
    });
  };

  await runWithConcurrency(
    downloads,
    useDirectR2 ? AUDIO_DOWNLOAD_CONCURRENCY_DIRECT : 1,
    signal,
    async (item, idx, workerSignal) => {
      const directUrl = presignedFileGetUrls.get(item.fileHash);
      const buffer = await downloadBinaryWithProgress(
        directUrl || `${baseUrl}/files/${encodeURIComponent(item.fileHash)}`,
        directUrl ? null : token,
        item.size,
        (loaded) => {
          downloadLoaded[idx] = Math.min(
            loaded,
            item.size > 0 ? item.size : loaded,
          );
          emitPullProgress(item.track.title, false);
        },
        workerSignal,
        { isDirectR2: Boolean(directUrl) },
      );

      assertNotAborted(workerSignal);
      const patch = await storeDownloadedAudioBuffer(
        item.track,
        item.fileHash,
        buffer,
        destination,
      );
      updatedTrackPatches.set(item.track.id, patch);

      downloadLoaded[idx] = item.size > 0 ? item.size : buffer.byteLength;
      downloadedFilesCount += 1;
      emitPullProgress(item.track.title, true);
    },
  );

  if (metadataMerged) {
    workingSnapshot = {
      ...workingSnapshot,
      tracks: workingSnapshot.tracks.map((t) => {
        const patch = updatedTrackPatches.get(t.id);
        return patch ? { ...t, ...patch } : t;
      }),
    };
  }

  onProgress?.({
    direction: "pull",
    phase: "done",
    message: "Audio sync pull complete",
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
    mergedAudio: metadataMerged ? workingSnapshot : undefined,
    updatedTrackPatches,
    updatedAt: Date.now(),
    remoteManifestUpdatedAt: manifest.updatedAt,
  };
}

export interface AudioDownloadTargetRef {
  id: string;
  title: string;
  fileName?: string;
  format?: AudioFormat;
  mimeType?: string;
  fileSize?: number;
  fileHash?: string;
  coverDataUrl?: string | null;
}

export async function downloadSingleAudioTrackFromR2(
  target: AudioDownloadTargetRef,
  config: AudioSyncConfig,
  destination: ResolvedAndroidPullDestination,
  options?: {
    signal?: AbortSignal;
    onProgress?: (p: BookSyncProgress) => void;
  },
): Promise<{
  patch: Partial<AudioTrackRecord>;
  remoteMeta?: R2SyncedAudioTrackMeta;
}> {
  const { signal, onProgress } = options ?? {};
  const workerCfg = resolveAudioWorkerConfig(config);
  const { baseUrl, token } = assertConfigured(workerCfg);
  assertNotAborted(signal);

  onProgress?.({
    direction: "download",
    phase: "checking",
    message: `Checking R2 for "${target.title}"...`,
    currentItem: 1,
    totalItems: 1,
    currentBookTitle: target.title,
    bytesTransferred: 0,
    totalBytes: target.fileSize || 0,
  });

  const [manifest, workerCaps] = await Promise.all([
    fetchAudioR2Manifest(config, signal),
    fetchWorkerCapabilities(workerCfg, signal),
  ]);
  assertNotAborted(signal);

  const remoteMeta = manifest.audio?.tracks.find(
    (rt) =>
      rt.id === target.id ||
      (target.fileHash && rt.fileHash === target.fileHash),
  );

  const resolvedHash =
    target.fileHash?.trim() || remoteMeta?.fileHash?.trim() || "";
  if (!resolvedHash) {
    throw new Error(
      `No cloud audio file found for "${target.title}". Push Audio from your source device first.`,
    );
  }

  const remoteFile = manifest.files[resolvedHash];
  if (!remoteFile) {
    throw new Error(
      `"${target.title}" has not been pushed to Cloudflare R2 yet.`,
    );
  }

  const resolvedFileName =
    target.fileName ||
    remoteMeta?.fileName ||
    remoteFile.fileName ||
    `${target.title}.${target.format || remoteFile.format || "mp3"}`;
  const resolvedFormat: AudioFormat =
    target.format || remoteMeta?.format || remoteFile.format || "mp3";
  const resolvedMime =
    target.mimeType || remoteMeta?.mimeType || remoteFile.mimeType;
  const expectedSize = remoteFile.size || target.fileSize || 0;

  let directFileUrl: string | undefined;
  let directCoverKey: string | undefined;
  let directCoverUrl: string | undefined;

  if (remoteMeta?.coverKey) {
    let matchesLocalCover = false;
    if (target.coverDataUrl) {
      const resolvedExisting = await resolveAudioCoverDataUrl(
        target.coverDataUrl,
      );
      if (resolvedExisting) {
        const currentHash = `${AUDIO_COVER_KEY_PREFIX}${await computeStringHash(resolvedExisting)}`;
        matchesLocalCover = currentHash === remoteMeta.coverKey;
      }
    }
    if (!matchesLocalCover) {
      directCoverKey = remoteMeta.coverKey;
    }
  }

  if (workerCaps.directR2) {
    const items: PresignRequestItem[] = [
      { target: "file", key: resolvedHash, method: "GET" },
    ];
    if (directCoverKey) {
      items.push({ target: "cover", key: directCoverKey, method: "GET" });
    }
    const signed = await requestPresignedUrlsBatch(workerCfg, items, signal);
    directFileUrl = signed[0];
    if (directCoverKey) directCoverUrl = signed[1];
  }

  const buffer = await downloadBinaryWithProgress(
    directFileUrl || `${baseUrl}/files/${encodeURIComponent(resolvedHash)}`,
    directFileUrl ? null : token,
    expectedSize,
    (loaded) => {
      onProgress?.({
        direction: "download",
        phase: "downloading",
        message: `Downloading "${target.title}"...`,
        currentItem: 1,
        totalItems: 1,
        currentBookTitle: target.title,
        bytesTransferred: loaded,
        totalBytes: expectedSize,
      });
    },
    signal,
    { isDirectR2: Boolean(directFileUrl) },
  );

  assertNotAborted(signal);
  const patch = await storeDownloadedAudioBuffer(
    {
      id: target.id,
      fileName: resolvedFileName,
      format: resolvedFormat,
      mimeType: resolvedMime,
    },
    resolvedHash,
    buffer,
    destination,
  );

  if (directCoverKey) {
    const cover = await getCoverFromR2(
      workerCfg,
      directCoverKey,
      signal,
      directCoverUrl,
    ).catch(() => null);
    if (cover) {
      patch.coverDataUrl =
        (await externalizeAudioCoverAsync(target.id, cover)) ?? cover;
    }
  }

  onProgress?.({
    direction: "download",
    phase: "done",
    message: `Downloaded "${target.title}"`,
    currentItem: 1,
    totalItems: 1,
    currentBookTitle: target.title,
    bytesTransferred: buffer.byteLength,
    totalBytes: buffer.byteLength,
  });

  return { patch, remoteMeta };
}

export async function deleteAudioTracksFromR2(
  deletedTracks: AudioTrackRecord[],
  remainingLocalTracks: AudioTrackRecord[],
  config: AudioSyncConfig,
): Promise<{ deletedFileCount: number; deletedCoverCount: number }> {
  if (!isAudioSyncConfigured(config) || deletedTracks.length === 0) {
    return { deletedFileCount: 0, deletedCoverCount: 0 };
  }

  const workerCfg = resolveAudioWorkerConfig(config);
  const manifest = await fetchAudioR2Manifest(config, undefined, {
    allowCorruptFallback: true,
  });
  const deletedIdSet = new Set(deletedTracks.map((t) => t.id));
  const remainingHashes = new Set<string>();
  const remainingCoverKeys = new Set<string>();

  for (const t of remainingLocalTracks) {
    if (t.fileHash) remainingHashes.add(t.fileHash);
    if (t.coverDataUrl) {
      const resolvedCover = await resolveAudioCoverDataUrl(t.coverDataUrl);
      if (resolvedCover) {
        const ck = `${AUDIO_COVER_KEY_PREFIX}${await computeStringHash(resolvedCover)}`;
        remainingCoverKeys.add(ck);
      }
    }
  }

  if (manifest.audio) {
    for (const rt of manifest.audio.tracks) {
      if (deletedIdSet.has(rt.id)) continue;
      if (rt.fileHash) remainingHashes.add(rt.fileHash);
      if (rt.coverKey) remainingCoverKeys.add(rt.coverKey);
    }
  }

  let deletedFileCount = 0;
  let deletedCoverCount = 0;
  const candidateHashesToDelete = new Set<string>();
  const candidateCoversToDelete = new Set<string>();

  for (const t of deletedTracks) {
    if (t.fileHash && !remainingHashes.has(t.fileHash)) {
      candidateHashesToDelete.add(t.fileHash);
    }
    if (t.coverDataUrl) {
      const resolvedCover = await resolveAudioCoverDataUrl(t.coverDataUrl);
      if (resolvedCover) {
        const ck = `${AUDIO_COVER_KEY_PREFIX}${await computeStringHash(resolvedCover)}`;
        if (!remainingCoverKeys.has(ck)) candidateCoversToDelete.add(ck);
      }
    }
    const remoteMatch = manifest.audio?.tracks.find((rt) => rt.id === t.id);
    if (remoteMatch?.fileHash && !remainingHashes.has(remoteMatch.fileHash)) {
      candidateHashesToDelete.add(remoteMatch.fileHash);
    }
    if (remoteMatch?.coverKey && !remainingCoverKeys.has(remoteMatch.coverKey)) {
      candidateCoversToDelete.add(remoteMatch.coverKey);
    }
  }

  for (const hash of candidateHashesToDelete) {
    await deleteObjectFromR2(workerCfg, `/files/${encodeURIComponent(hash)}`);
    delete manifest.files[hash];
    deletedFileCount += 1;
  }

  for (const coverKey of candidateCoversToDelete) {
    await deleteObjectFromR2(
      workerCfg,
      `/covers/${encodeURIComponent(coverKey)}`,
    );
    delete manifest.covers[coverKey];
    deletedCoverCount += 1;
  }

  const now = Date.now();
  manifest.updatedAt = now;
  if (manifest.audio) {
    const deletedMap = { ...(manifest.audio.deletedTrackIds ?? {}) };
    for (const id of deletedIdSet) {
      deletedMap[id] = now;
    }
    manifest.audio = {
      ...manifest.audio,
      updatedAt: now,
      tracks: manifest.audio.tracks.filter((rt) => !deletedIdSet.has(rt.id)),
      audioPlaylists: manifest.audio.audioPlaylists.map((pl) => ({
        ...pl,
        trackIds: pl.trackIds.filter((tid) => !deletedIdSet.has(tid)),
      })),
      audioMixPresets: manifest.audio.audioMixPresets
        .map((p) => ({
          ...p,
          slots: p.slots.filter((sl) => !deletedIdSet.has(sl.trackId)),
        }))
        .filter((p) => p.slots.length > 0),
      deletedTrackIds: deletedMap,
    };
  }

  await saveAudioR2Manifest(config, manifest);
  return { deletedFileCount, deletedCoverCount };
}
