import {
  aiVaultDb,
  computeSha256Hex,
  CONTACT_PHOTO_WIRE_PREFIX,
  contactBodiesDb,
  contactPhotoDb,
  extractNoteImageId,
  isLocalNoteImageUri,
  listItemBodiesDb,
  noteBodiesDb,
  noteImageDb,
  type StoredNoteImage,
} from "../lib/db";
import {
  computeContactBioDerivedFields,
  computeEntryDerivedFields,
  computeListItemDerivedFields,
  extractReferencedNoteImageIds,
  shouldExternalizeContactBio,
  shouldExternalizeEntryBody,
  shouldExternalizeListItemBody,
} from "../lib/bodyStore";
import {
  type BookSyncConfig,
  isBookSyncConfigured,
  loadBookSyncConfig,
  normalizeWorkerUrl,
} from "../lib/bookSync";
import type {
  AiChatBodyRecord,
  ContactBodyRecord,
  ContactRecord,
  Entry,
  GistPayloadDiagnostics,
  GistWorkspaceSectionKey,
  KansoWorkspace,
  ListItemBodyRecord,
  NoteBodyRecord,
  R2ObjectBreakdown,
  R2PayloadDiagnostics,
  R2WorkspaceItemCounts,
  R2WorkspaceManifest,
  R2WorkspaceObjectKind,
  R2WorkspaceObjectManifestEntry,
  R2WorkspaceSectionManifestEntry,
  R2WorkspaceSyncConfig,
} from "../types";
import {
  assembleWorkspaceFromSections,
  buildLocalSlimWorkspaceSlices,
  buildWorkspaceSectionsData,
  canonicalContactBody,
  canonicalListItemBody,
  canonicalNoteBody,
  canonicalNoteImage,
  computeTextSha256,
  type GistPullDeltaSummary,
  type GistPullValidBodyIds,
  readStreamToUint8,
  stableStringify,
  stripAiTurnThinking,
  validateWorkspacePayload,
  WORKSPACE_SECTION_KEYS,
  type WorkspaceSectionsDataMap,
} from "./gist";
import { saveLastRemoteSettingsSnapshot } from "../lib/syncScope";
import { collectR2SyncedViewPreferences } from "./viewPreferences";
import { DEFAULT_DOSSIER_BIO, normalizeDossierBio } from "../lib/dossierUtils";
import {
  isCompassEmpty,
  normalizeLevelUpCompass,
} from "../lib/compassUtils";
import { normalizeLevelUpConfig } from "../lib/levelUpUtils";
import type {
  CompassNorthStarKey,
  LevelUpCompass,
  LevelUpConfig,
} from "../types/levelUp";

const R2_HASH_CACHE_STORAGE_KEY = "kanso_r2_hash_cache_v1";
const R2_BATCH_CONCURRENCY = 6;

export interface R2PushResult {
  updatedAt: string;
  uploadedSectionCount: number;
  uploadedObjectCount: number;
  deletedObjectCount: number;
  skippedNoChanges: boolean;
  diagnostics: R2PayloadDiagnostics;
}

export interface R2PullPreview {
  remoteUpdatedAt: string;
  workspace: KansoWorkspace;
  noteBodies: NoteBodyRecord[];
  listItemBodies: ListItemBodyRecord[];
  contactBodies: ContactBodyRecord[];
  noteImages: StoredNoteImage[];
  aiBodies: AiChatBodyRecord[];
  syncedKinds: {
    noteBodies: boolean;
    aiChats: boolean;
  };
  applyMode: "delta";
  validBodyIds: GistPullValidBodyIds;
  isLegacyV1: false;
  deltaSummary: {
    isDelta: true;
    downloadedSections: number;
    totalSections: number;
    downloadedObjects: number;
    totalObjects: number;
    downloadedBytes: number;
  };
  warnings: string[];
  diagnostics: R2PayloadDiagnostics;
  summary: {
    entries: number;
    notes: number;
    noteBodies: number;
    listItemBodies: number;
    noteImages: number;
    aiChats: number;
    aiChatBodies: number;
    habits: number;
    lists: number;
    listItems: number;
    scratchpads: number;
    customTabs: number;
    books: number;
    audioTracks: number;
    streams: number;
    contacts: number;
    financeTransactions: number;
    languageItems: number;
    objectCount: number;
    compressedBytes: number;
    uncompressedBytes: number;
  };
}

export interface R2UnifiedConnectionResult {
  ok: boolean;
  workerSupportsWorkspace: boolean;
  directR2?: boolean;
  bookFilesCount: number;
  bookCoversCount: number;
  hasWorkspaceSnapshot: boolean;
  workspaceUpdatedAt: string | null;
  workspaceSectionCount: number;
  workspaceObjectCount: number;
  error?: string;
}

export interface R2OrphanCleanupResult {
  scannedKeys: number;
  deletedCount: number;
  deletedKeys: string[];
}

export interface R2WorkspacePushConflictInfo {
  reason: "fresh-device" | "remote-newer";
  cloudUpdatedAt: string | null;
  localLastSyncedAt: string | null;
  cloudCounts: R2WorkspaceItemCounts;
  localCounts: R2WorkspaceItemCounts;
  manifest: R2WorkspaceManifest;
}

export interface R2MergedWorkspaceResult {
  mergedWorkspace: KansoWorkspace;
  filteredPulledBodies: {
    noteBodies: NoteBodyRecord[];
    listItemBodies: ListItemBodyRecord[];
    contactBodies: ContactBodyRecord[];
    noteImages: StoredNoteImage[];
    aiBodies: AiChatBodyRecord[];
    syncedKinds: {
      noteBodies: boolean;
      aiChats: boolean;
    };
  };
}

// ============================================================================
// Worker Auth & Concurrency Helpers
// ============================================================================

function assertR2Configured(workerConfig?: BookSyncConfig): {
  baseUrl: string;
  token: string;
} {
  const cfg = workerConfig ?? loadBookSyncConfig();
  const baseUrl = normalizeWorkerUrl(cfg.workerUrl);
  const token = (cfg.token || "").trim();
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

export function isR2WorkspaceConfigured(workerConfig?: BookSyncConfig): boolean {
  return isBookSyncConfigured(workerConfig ?? loadBookSyncConfig());
}

async function runWithConcurrency<T>(
  tasks: Array<() => Promise<T>>,
  concurrency = R2_BATCH_CONCURRENCY,
): Promise<T[]> {
  if (tasks.length === 0) return [];
  const results = new Array<T>(tasks.length);
  let cursor = 0;

  const workers = Array.from(
    { length: Math.min(concurrency, tasks.length) },
    async () => {
      while (true) {
        const index = cursor++;
        if (index >= tasks.length) break;
        results[index] = await tasks[index]();
      }
    },
  );

  await Promise.all(workers);
  return results;
}

function nativeWebFetch(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<Response> {
  if (typeof window !== "undefined") {
    const capFetch = (
      window as Window & { CapacitorWebFetch?: typeof fetch }
    ).CapacitorWebFetch;
    if (typeof capFetch === "function") {
      return capFetch.call(window, input, init);
    }
  }
  return fetch(input, init);
}

async function r2Fetch(
  baseUrl: string,
  token: string,
  path: string,
  init?: RequestInit,
): Promise<Response> {
  const headers = new Headers(init?.headers || {});
  headers.set("Authorization", `Bearer ${token}`);
  return nativeWebFetch(`${baseUrl}${path}`, {
    ...init,
    headers,
    cache: "no-store",
  });
}

async function parseErrorDetail(res: Response): Promise<string> {
  try {
    const text = await res.text();
    if (!text) return `HTTP ${res.status}`;
    try {
      const parsed = JSON.parse(text) as { error?: string };
      if (parsed?.error) return `${parsed.error} (HTTP ${res.status})`;
    } catch {
      // Plain text response
    }
    return `${text.slice(0, 180)} (HTTP ${res.status})`;
  } catch {
    return `HTTP ${res.status}`;
  }
}

// ============================================================================
// Raw Gzip Binary Compression & Decompression (No Base64 / JSON Wrapper)
// ============================================================================

export async function compressJsonRaw(jsonText: string): Promise<{
  bytes: Uint8Array;
  encoding: "gzip" | "json";
  rawBytes: number;
  compressedBytes: number;
}> {
  const encoder = new TextEncoder();
  const rawBytesArr = encoder.encode(jsonText);
  const rawBytes = rawBytesArr.byteLength;

  if (typeof CompressionStream !== "undefined") {
    try {
      const cs = new CompressionStream("gzip");
      const readPromise = readStreamToUint8(cs.readable);
      const writer = cs.writable.getWriter();
      const copy = new Uint8Array(rawBytesArr.byteLength);
      copy.set(rawBytesArr);
      await writer.write(copy);
      await writer.close();
      const compressed = await readPromise;
      return {
        bytes: compressed,
        encoding: "gzip",
        rawBytes,
        compressedBytes: compressed.byteLength,
      };
    } catch {
      // Fall back to raw UTF-8 JSON below if gzip stream fails
    }
  }

  return {
    bytes: rawBytesArr,
    encoding: "json",
    rawBytes,
    compressedBytes: rawBytes,
  };
}

export async function decompressPayloadBytes(
  bytes: Uint8Array,
  contentType?: string | null,
): Promise<string> {
  const isGzipMagic =
    bytes.byteLength >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b;

  if (isGzipMagic) {
    if (typeof DecompressionStream === "undefined") {
      throw new Error(
        "This browser does not support DecompressionStream ('gzip') required to read compressed R2 workspace payloads.",
      );
    }
    const ds = new DecompressionStream("gzip");
    const readPromise = readStreamToUint8(ds.readable);
    const writer = ds.writable.getWriter();
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    await writer.write(copy);
    await writer.close();
    const outBytes = await readPromise;
    return new TextDecoder().decode(outBytes);
  }

  const rawText = new TextDecoder().decode(bytes);
  const trimmed = rawText.trim();
  if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
    return rawText;
  }

  if (contentType && contentType.toLowerCase().includes("gzip")) {
    throw new Error(
      "R2 workspace payload has gzip Content-Type but an invalid gzip header. Re-push workspace (Force Full Sync) from a clean device to repair it.",
    );
  }

  return rawText;
}

// ============================================================================
// Persistent Local SHA-256 Hash Cache (Signature -> SHA-256 & Byte Metrics)
// ============================================================================

interface R2HashCacheEntry {
  sig: string;
  sha256: string;
  rawBytes: number;
  compressedBytes: number;
  encoding: "gzip" | "json";
}

type R2HashCacheMap = Record<string, R2HashCacheEntry>;

function loadR2HashCache(): R2HashCacheMap {
  if (typeof localStorage === "undefined") return {};
  try {
    const raw = localStorage.getItem(R2_HASH_CACHE_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") return {};
    return parsed as R2HashCacheMap;
  } catch {
    return {};
  }
}

function saveR2HashCache(cache: R2HashCacheMap): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(R2_HASH_CACHE_STORAGE_KEY, JSON.stringify(cache));
  } catch {
    // Non-fatal quota / private browsing error
  }
}

export function clearR2HashCache(): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.removeItem(R2_HASH_CACHE_STORAGE_KEY);
  } catch {
    // Ignore
  }
}

function makeTextSignature(prefix: string, text: string): string {
  const len = text.length;
  const head = text.slice(0, 64);
  const tail = len > 64 ? text.slice(-64) : "";
  return `${prefix}|${len}|${head}|${tail}`;
}

function makeNoteBodySig(rec: NoteBodyRecord): string {
  return `${rec.updatedAt}|${makeTextSignature("note", rec.content)}|${rec.searchText?.length ?? 0}`;
}

function makeListItemBodySig(rec: ListItemBodyRecord): string {
  return `${rec.updatedAt}|${makeTextSignature("li", rec.content)}|${rec.searchText?.length ?? 0}`;
}

function makeContactBodySig(rec: ContactBodyRecord): string {
  return `${rec.updatedAt}|${makeTextSignature("contact", rec.bioHtml)}|${rec.searchText?.length ?? 0}`;
}

function makeImageSig(img: StoredNoteImage): string {
  return `${img.createdAt}|${img.mimeType}|${img.byteLength}|${makeTextSignature("img", img.dataUrl)}`;
}

function makeAiBodySig(rec: AiChatBodyRecord): string {
  const turns = rec.turns || [];
  const lastTurn = turns[turns.length - 1];
  return `${rec.updatedAt}|${turns.length}|${rec.annotations?.length ?? 0}|${rec.searchText?.length ?? 0}|${lastTurn?.createdAt ?? ""}|${lastTurn?.contentHtml?.length ?? 0}`;
}

// ============================================================================
// Object & Section Builders
// ============================================================================

interface LocalPreparedObject {
  key: string; // `${kind}:${id}`
  kind: R2WorkspaceObjectKind;
  id: string;
  sig: string;
  sha256: string;
  rawBytes: number;
  compressedBytes: number;
  encoding: "gzip" | "json";
  updatedAt: string;
  getJson: () => string;
  prebuiltBytes?: Uint8Array;
}

interface LocalPreparedSection {
  section: GistWorkspaceSectionKey;
  sig: string;
  sha256: string;
  rawBytes: number;
  compressedBytes: number;
  encoding: "gzip" | "json";
  rawJson: string;
  prebuiltBytes?: Uint8Array;
}

interface PreparedR2Snapshot {
  updatedAt: string;
  syncedKinds: {
    noteBodies: boolean;
    aiChats: boolean;
  };
  sections: Record<GistWorkspaceSectionKey, LocalPreparedSection>;
  objects: Map<string, LocalPreparedObject>;
  nextCache: R2HashCacheMap;
  diagnostics: R2PayloadDiagnostics;
}

function emptyR2Breakdown(): R2ObjectBreakdown {
  return {
    objectCount: 0,
    uncompressedBytes: 0,
    compressedBytes: 0,
  };
}

async function resolveCachedHashAndMetrics(params: {
  cacheKey: string;
  sig: string;
  cache: R2HashCacheMap;
  produceJson: () => string;
  skipCompressionIfCached?: boolean;
}): Promise<{
  sha256: string;
  rawBytes: number;
  compressedBytes: number;
  encoding: "gzip" | "json";
  prebuiltBytes?: Uint8Array;
}> {
  const cached = params.cache[params.cacheKey];
  if (cached && cached.sig === params.sig && cached.sha256) {
    return {
      sha256: cached.sha256,
      rawBytes: cached.rawBytes,
      compressedBytes: cached.compressedBytes,
      encoding: cached.encoding,
    };
  }

  const json = params.produceJson();
  const [sha256, compressed] = await Promise.all([
    computeTextSha256(json),
    compressJsonRaw(json),
  ]);

  return {
    sha256,
    rawBytes: compressed.rawBytes,
    compressedBytes: compressed.compressedBytes,
    encoding: compressed.encoding,
    prebuiltBytes: compressed.bytes,
  };
}

async function prepareR2WorkspaceSnapshot(
  workspace: KansoWorkspace,
  r2Config: Pick<R2WorkspaceSyncConfig, "syncNoteBodies" | "syncAiChats">,
  options?: { forceRecompute?: boolean },
): Promise<PreparedR2Snapshot> {
  const syncNoteBodies = r2Config.syncNoteBodies !== false;
  const syncAiChats = Boolean(r2Config.syncAiChats);
  const updatedAt = new Date().toISOString();
  const cache: R2HashCacheMap = options?.forceRecompute ? {} : loadR2HashCache();

  const existingNoteBodiesMap = new Map<string, NoteBodyRecord>();
  const existingListBodiesMap = new Map<string, ListItemBodyRecord>();
  const existingContactBodiesMap = new Map<string, ContactBodyRecord>();
  const existingImagesMap = new Map<string, StoredNoteImage>();
  let aiChatBodies: AiChatBodyRecord[] = [];

  if (syncNoteBodies) {
    const [noteBodies, listBodies, contactBodies, allImages, allContactPhotos] =
      await Promise.all([
        noteBodiesDb.getAllBodies(),
        listItemBodiesDb.getAllBodies(),
        contactBodiesDb.getAllBodies(),
        noteImageDb.listAllImages(),
        contactPhotoDb.listAllRecords(),
      ]);
    for (const r of noteBodies) existingNoteBodiesMap.set(r.noteId, r);
    for (const r of listBodies) existingListBodiesMap.set(r.itemId, r);
    for (const r of contactBodies) existingContactBodiesMap.set(r.contactId, r);
    for (const img of allImages) existingImagesMap.set(img.id, img);
    for (const photo of allContactPhotos) {
      const wireId = `${CONTACT_PHOTO_WIRE_PREFIX}${photo.contactId}`;
      existingImagesMap.set(wireId, {
        id: wireId,
        dataUrl: photo.dataUrl,
        mimeType: photo.dataUrl.startsWith("data:image/webp")
          ? "image/webp"
          : "image/jpeg",
        byteLength: photo.dataUrl.length,
        createdAt: photo.updatedAt || Date.now(),
      });
    }
  }

  if (syncAiChats) {
    aiChatBodies = await aiVaultDb.getAllBodies();
  }

  const referencedImageIds = new Set<string>();
  const collectImagesFromHtml = (html: string) => {
    for (const id of extractReferencedNoteImageIds(html)) {
      referencedImageIds.add(id);
    }
  };
  const collectDirectImageUri = (uri: string | undefined | null) => {
    if (isLocalNoteImageUri(uri)) {
      const id = extractNoteImageId(uri!).trim();
      if (id) referencedImageIds.add(id);
    }
  };

  interface PendingObjInput {
    key: string;
    kind: R2WorkspaceObjectKind;
    id: string;
    sig: string;
    updatedAt: string;
    getJson: () => string;
  }

  const pendingObjects: PendingObjInput[] = [];

  const slimEntries: Entry[] = workspace.entries.map((entry) => {
    if (syncNoteBodies && entry.proofImageUrl) {
      collectDirectImageUri(entry.proofImageUrl);
    }
    const inlineHtml = entry.content || "";
    const dbRec = existingNoteBodiesMap.get(entry.id);
    const effectiveHtml =
      inlineHtml.length > 0 ? inlineHtml : dbRec?.content || "";
    const isExt =
      Boolean(entry.bodyExternalized) ||
      shouldExternalizeEntryBody(entry.type, effectiveHtml);

    if (isExt) {
      const derived = computeEntryDerivedFields(effectiveHtml);
      if (syncNoteBodies && effectiveHtml.length > 0) {
        collectImagesFromHtml(effectiveHtml);
        const rec = canonicalNoteBody({
          noteId: entry.id,
          content: effectiveHtml,
          searchText: dbRec?.searchText ?? derived.searchText,
          updatedAt:
            dbRec?.updatedAt || entry.updatedAt || entry.createdAt || updatedAt,
        });
        const key = `note:${entry.id}`;
        pendingObjects.push({
          key,
          kind: "note",
          id: entry.id,
          sig: makeNoteBodySig(rec),
          updatedAt: rec.updatedAt,
          getJson: () => JSON.stringify(rec),
        });
      }
      return {
        ...entry,
        content: "",
        bodyExternalized: true,
        contentPreview: entry.contentPreview ?? derived.contentPreview,
        wordCount: entry.wordCount ?? derived.wordCount,
        wikilinkIds: entry.wikilinkIds ?? derived.wikilinkIds,
        wikilinkTitles: entry.wikilinkTitles ?? derived.wikilinkTitles,
      };
    }

    if (syncNoteBodies && inlineHtml) {
      collectImagesFromHtml(inlineHtml);
    }
    return entry;
  });

  const slimListItems = workspace.listItems.map((item) => {
    if (syncNoteBodies && item.proofImageUrl) {
      collectDirectImageUri(item.proofImageUrl);
    }
    const inlineHtml = item.content || "";
    const dbRec = existingListBodiesMap.get(item.id);
    const effectiveHtml =
      inlineHtml.length > 0 ? inlineHtml : dbRec?.content || "";
    const isExt =
      Boolean(item.bodyExternalized) ||
      shouldExternalizeListItemBody(effectiveHtml);

    if (isExt) {
      const derived = computeListItemDerivedFields(effectiveHtml);
      if (syncNoteBodies && effectiveHtml.length > 0) {
        collectImagesFromHtml(effectiveHtml);
        const rec = canonicalListItemBody({
          itemId: item.id,
          content: effectiveHtml,
          searchText: dbRec?.searchText ?? derived.searchText,
          updatedAt:
            dbRec?.updatedAt || item.updatedAt || item.createdAt || updatedAt,
        });
        const key = `li:${item.id}`;
        pendingObjects.push({
          key,
          kind: "li",
          id: item.id,
          sig: makeListItemBodySig(rec),
          updatedAt: rec.updatedAt,
          getJson: () => JSON.stringify(rec),
        });
      }
      return {
        ...item,
        content: "",
        bodyExternalized: true,
        contentPreview: item.contentPreview ?? derived.contentPreview,
        wordCount: item.wordCount ?? derived.wordCount,
      };
    }

    return item;
  });

  const slimContacts: ContactRecord[] = (workspace.contacts ?? []).map((contact) => {
    const inlineBio = contact.bioHtml || "";
    const dbRec = existingContactBodiesMap.get(contact.id);
    const effectiveBio = inlineBio.length > 0 ? inlineBio : dbRec?.bioHtml || "";
    const isExt =
      Boolean(contact.bodyExternalized) || shouldExternalizeContactBio(effectiveBio);

    if (isExt) {
      const derived = computeContactBioDerivedFields(effectiveBio);
      if (syncNoteBodies && effectiveBio.length > 0) {
        collectImagesFromHtml(effectiveBio);
        const rec = canonicalContactBody({
          contactId: contact.id,
          bioHtml: effectiveBio,
          searchText: dbRec?.searchText ?? derived.searchText,
          updatedAt:
            dbRec?.updatedAt || contact.updatedAt || contact.createdAt || updatedAt,
        });
        // Wire-compatible with deployed R2 Workers using kind="note" and id="contact:<id>"
        const wireId = `contact:${contact.id}`;
        pendingObjects.push({
          key: wireId,
          kind: "note",
          id: wireId,
          sig: makeContactBodySig(rec),
          updatedAt: rec.updatedAt,
          getJson: () => JSON.stringify(rec),
        });
      }
      if (syncNoteBodies) {
        const photoWireId = `${CONTACT_PHOTO_WIRE_PREFIX}${contact.id}`;
        if (existingImagesMap.has(photoWireId)) {
          referencedImageIds.add(photoWireId);
        }
      }
      return {
        ...contact,
        hasLocalPhoto:
          contact.hasLocalPhoto ||
          existingImagesMap.has(`${CONTACT_PHOTO_WIRE_PREFIX}${contact.id}`),
        bioHtml: "",
        bodyExternalized: true,
        bioPreview: contact.bioPreview ?? derived.bioPreview,
        bioWordCount: contact.bioWordCount ?? derived.bioWordCount,
      };
    }

    if (syncNoteBodies) {
      if (inlineBio) collectImagesFromHtml(inlineBio);
      const photoWireId = `${CONTACT_PHOTO_WIRE_PREFIX}${contact.id}`;
      if (existingImagesMap.has(photoWireId)) {
        referencedImageIds.add(photoWireId);
      }
    }
    const photoWireId = `${CONTACT_PHOTO_WIRE_PREFIX}${contact.id}`;
    return existingImagesMap.has(photoWireId) && !contact.hasLocalPhoto
      ? { ...contact, hasLocalPhoto: true }
      : contact;
  });

  if (workspace.levelUpCompass && syncNoteBodies) {
    const cmp = workspace.levelUpCompass;
    if (cmp.meaning?.bodyHtml) collectImagesFromHtml(cmp.meaning.bodyHtml);
    if (cmp.meaning?.summary) collectImagesFromHtml(cmp.meaning.summary);
    for (const card of cmp.coreCards ?? []) {
      if (card.bodyHtml) collectImagesFromHtml(card.bodyHtml);
      if (card.summary) collectImagesFromHtml(card.summary);
    }
    if (cmp.northStars?.purpose?.bodyHtml) {
      collectImagesFromHtml(cmp.northStars.purpose.bodyHtml);
    }
    if (cmp.northStars?.vision?.bodyHtml) {
      collectImagesFromHtml(cmp.northStars.vision.bodyHtml);
    }
    if (cmp.northStars?.mission?.bodyHtml) {
      collectImagesFromHtml(cmp.northStars.mission.bodyHtml);
    }
    for (const photo of cmp.northStars?.vision?.visionPhotos ?? []) {
      collectDirectImageUri(photo.imageUrl);
    }
    for (const fb of cmp.feedbackEntries ?? []) {
      if (fb.reflection) collectImagesFromHtml(fb.reflection);
    }
  }

  if (syncNoteBodies) {
    for (const imgId of Array.from(referencedImageIds).sort()) {
      const img = existingImagesMap.get(imgId);
      if (!img) continue;
      const canonicalImg = canonicalNoteImage(img);
      const key = `img:${canonicalImg.id}`;
      pendingObjects.push({
        key,
        kind: "img",
        id: canonicalImg.id,
        sig: makeImageSig(canonicalImg),
        updatedAt: new Date(canonicalImg.createdAt || Date.now()).toISOString(),
        getJson: () => JSON.stringify(canonicalImg),
      });
    }
  }

  const validChatIds = new Set((workspace.aiChats ?? []).map((c) => c.id));
  if (syncAiChats) {
    for (const body of aiChatBodies) {
      if (!body?.chatId || !validChatIds.has(body.chatId)) continue;
      const sanitized = stripAiTurnThinking(body);
      const key = `ai:${sanitized.chatId}`;
      pendingObjects.push({
        key,
        kind: "ai",
        id: sanitized.chatId,
        sig: makeAiBodySig(sanitized),
        updatedAt: sanitized.updatedAt || updatedAt,
        getJson: () => JSON.stringify(sanitized),
      });
    }
  }

  const sectionsMap = buildWorkspaceSectionsData({
    workspace,
    slimEntries,
    slimListItems,
    slimContacts,
    viewPreferences: collectR2SyncedViewPreferences(),
  });

  const nextCache: R2HashCacheMap = {};
  const preparedSections = {} as Record<
    GistWorkspaceSectionKey,
    LocalPreparedSection
  >;

  await Promise.all(
    WORKSPACE_SECTION_KEYS.map(async (sectionKey) => {
      const rawJson = stableStringify(sectionsMap[sectionKey]);
      const sig = makeTextSignature(`sec:${sectionKey}`, rawJson);
      const resolved = await resolveCachedHashAndMetrics({
        cacheKey: `sec:${sectionKey}`,
        sig,
        cache,
        produceJson: () => rawJson,
      });
      nextCache[`sec:${sectionKey}`] = {
        sig,
        sha256: resolved.sha256,
        rawBytes: resolved.rawBytes,
        compressedBytes: resolved.compressedBytes,
        encoding: resolved.encoding,
      };
      preparedSections[sectionKey] = {
        section: sectionKey,
        sig,
        sha256: resolved.sha256,
        rawBytes: resolved.rawBytes,
        compressedBytes: resolved.compressedBytes,
        encoding: resolved.encoding,
        rawJson,
        prebuiltBytes: resolved.prebuiltBytes,
      };
    }),
  );

  const preparedObjectsMap = new Map<string, LocalPreparedObject>();
  const resolvedObjects = await runWithConcurrency(
    pendingObjects.map((item) => async () => {
      const resolved = await resolveCachedHashAndMetrics({
        cacheKey: `obj:${item.key}`,
        sig: item.sig,
        cache,
        produceJson: item.getJson,
      });
      nextCache[`obj:${item.key}`] = {
        sig: item.sig,
        sha256: resolved.sha256,
        rawBytes: resolved.rawBytes,
        compressedBytes: resolved.compressedBytes,
        encoding: resolved.encoding,
      };
      return {
        ...item,
        sha256: resolved.sha256,
        rawBytes: resolved.rawBytes,
        compressedBytes: resolved.compressedBytes,
        encoding: resolved.encoding,
        prebuiltBytes: resolved.prebuiltBytes,
      } satisfies LocalPreparedObject;
    }),
    12,
  );

  for (const obj of resolvedObjects) {
    preparedObjectsMap.set(obj.key, obj);
  }

  // Build payload & object diagnostics
  let workspaceUncompressedBytes = 0;
  let workspaceCompressedBytes = 0;
  for (const secKey of WORKSPACE_SECTION_KEYS) {
    workspaceUncompressedBytes += preparedSections[secKey].rawBytes;
    workspaceCompressedBytes += preparedSections[secKey].compressedBytes;
  }

  const notesBreakdown = emptyR2Breakdown();
  const imagesBreakdown = emptyR2Breakdown();
  const aiBreakdown = emptyR2Breakdown();

  for (const obj of preparedObjectsMap.values()) {
    if (obj.kind === "note" || obj.kind === "li") {
      notesBreakdown.objectCount += 1;
      notesBreakdown.uncompressedBytes += obj.rawBytes;
      notesBreakdown.compressedBytes += obj.compressedBytes;
    } else if (obj.kind === "img") {
      imagesBreakdown.objectCount += 1;
      imagesBreakdown.uncompressedBytes += obj.rawBytes;
      imagesBreakdown.compressedBytes += obj.compressedBytes;
    } else if (obj.kind === "ai") {
      aiBreakdown.objectCount += 1;
      aiBreakdown.uncompressedBytes += obj.rawBytes;
      aiBreakdown.compressedBytes += obj.compressedBytes;
    }
  }

  const totalUncompressedBytes =
    workspaceUncompressedBytes +
    notesBreakdown.uncompressedBytes +
    imagesBreakdown.uncompressedBytes +
    aiBreakdown.uncompressedBytes;
  const totalCompressedBytes =
    workspaceCompressedBytes +
    notesBreakdown.compressedBytes +
    imagesBreakdown.compressedBytes +
    aiBreakdown.compressedBytes;
  const savingsPercent =
    totalUncompressedBytes > 0
      ? Math.max(
          0,
          Math.round(
            ((totalUncompressedBytes - totalCompressedBytes) /
              totalUncompressedBytes) *
              100,
          ),
        )
      : 0;

  return {
    updatedAt,
    syncedKinds: {
      noteBodies: syncNoteBodies,
      aiChats: syncAiChats,
    },
    sections: preparedSections,
    objects: preparedObjectsMap,
    nextCache,
    diagnostics: {
      sectionCount: WORKSPACE_SECTION_KEYS.length,
      workspaceUncompressedBytes,
      workspaceCompressedBytes,
      notes: notesBreakdown,
      images: imagesBreakdown,
      ai: aiBreakdown,
      totalUncompressedBytes,
      totalCompressedBytes,
      savingsPercent,
      computedAt: updatedAt,
    },
  };
}

export async function computeR2PayloadDiagnostics(
  workspace: KansoWorkspace,
  r2Config: Pick<R2WorkspaceSyncConfig, "syncNoteBodies" | "syncAiChats">,
): Promise<R2PayloadDiagnostics> {
  const prepared = await prepareR2WorkspaceSnapshot(workspace, r2Config);
  saveR2HashCache(prepared.nextCache);
  return prepared.diagnostics;
}

// ============================================================================
// Worker Remote Operations
// ============================================================================

async function fetchRemoteWorkspaceManifest(
  baseUrl: string,
  token: string,
): Promise<R2WorkspaceManifest | null> {
  const res = await r2Fetch(baseUrl, token, "/workspace/manifest");
  if (res.status === 404) return null;
  if (res.status === 401) {
    throw new Error("Worker rejected Bearer token (HTTP 401 Unauthorized).");
  }
  if (!res.ok) {
    throw new Error(
      `Failed to fetch workspace manifest: ${await parseErrorDetail(res)}`,
    );
  }
  const parsed = (await res.json()) as Partial<R2WorkspaceManifest>;
  if (!parsed || parsed.version !== 1 || !parsed.sections) {
    throw new Error("Remote R2 workspace manifest has an invalid format.");
  }
  return {
    version: 1,
    updatedAt: parsed.updatedAt || new Date().toISOString(),
    syncedKinds: {
      noteBodies: parsed.syncedKinds?.noteBodies ?? true,
      aiChats: Boolean(parsed.syncedKinds?.aiChats),
    },
    itemCounts: parsed.itemCounts,
    sections: parsed.sections,
    objects:
      parsed.objects && typeof parsed.objects === "object"
        ? parsed.objects
        : {},
  };
}

async function checkWorkerHealth(
  baseUrl: string,
  token: string,
): Promise<{ ok: boolean; workspaceV1: boolean; directR2: boolean }> {
  const res = await r2Fetch(baseUrl, token, "/health");
  if (res.status === 401) {
    throw new Error("Worker rejected Bearer token (HTTP 401 Unauthorized).");
  }
  if (!res.ok) {
    throw new Error(`Worker health check failed: ${await parseErrorDetail(res)}`);
  }
  const json = (await res.json()) as {
    ok?: boolean;
    workspaceV1?: boolean;
    directR2?: boolean;
  };
  return {
    ok: Boolean(json?.ok),
    workspaceV1: Boolean(json?.workspaceV1),
    directR2: Boolean(json?.directR2),
  };
}

export async function testR2UnifiedConnection(
  workerConfig?: BookSyncConfig,
): Promise<R2UnifiedConnectionResult> {
  try {
    const { baseUrl, token } = assertR2Configured(workerConfig);
    const health = await checkWorkerHealth(baseUrl, token);
    if (!health.ok) {
      return {
        ok: false,
        workerSupportsWorkspace: false,
        directR2: false,
        bookFilesCount: 0,
        bookCoversCount: 0,
        hasWorkspaceSnapshot: false,
        workspaceUpdatedAt: null,
        workspaceSectionCount: 0,
        workspaceObjectCount: 0,
        error: "Worker /health did not return ok: true.",
      };
    }

    const [bookManifestRes, workspaceManifest] = await Promise.all([
      r2Fetch(baseUrl, token, "/manifest").catch(() => null),
      health.workspaceV1
        ? fetchRemoteWorkspaceManifest(baseUrl, token).catch(() => null)
        : Promise.resolve(null),
    ]);

    let bookFilesCount = 0;
    let bookCoversCount = 0;
    if (bookManifestRes && bookManifestRes.ok) {
      try {
        const rawBytes = new Uint8Array(await bookManifestRes.arrayBuffer());
        const text = await decompressPayloadBytes(
          rawBytes,
          bookManifestRes.headers.get("Content-Type"),
        );
        const bm = JSON.parse(text) as {
          files?: Record<string, unknown>;
          covers?: Record<string, unknown>;
        };
        bookFilesCount = Object.keys(bm.files || {}).length;
        bookCoversCount = Object.keys(bm.covers || {}).length;
      } catch {
        // Ignore non-JSON book manifest
      }
    }

    return {
      ok: true,
      workerSupportsWorkspace: health.workspaceV1,
      directR2: health.directR2,
      bookFilesCount,
      bookCoversCount,
      hasWorkspaceSnapshot: Boolean(workspaceManifest),
      workspaceUpdatedAt: workspaceManifest?.updatedAt ?? null,
      workspaceSectionCount: workspaceManifest
        ? Object.keys(workspaceManifest.sections || {}).length
        : 0,
      workspaceObjectCount: workspaceManifest
        ? Object.keys(workspaceManifest.objects || {}).length
        : 0,
    };
  } catch (err) {
    return {
      ok: false,
      workerSupportsWorkspace: false,
      directR2: false,
      bookFilesCount: 0,
      bookCoversCount: 0,
      hasWorkspaceSnapshot: false,
      workspaceUpdatedAt: null,
      workspaceSectionCount: 0,
      workspaceObjectCount: 0,
      error: err instanceof Error ? err.message : "Failed to reach Worker.",
    };
  }
}

export async function fetchRemoteR2UpdatedAt(
  workerConfig?: BookSyncConfig,
): Promise<string | null> {
  const { baseUrl, token } = assertR2Configured(workerConfig);
  const manifest = await fetchRemoteWorkspaceManifest(baseUrl, token);
  return manifest?.updatedAt ?? null;
}

// ============================================================================
// Partial Push to Cloudflare R2 (Batches of 6 + Deletion Pruning)
// ============================================================================

export async function pushWorkspaceToR2(
  workspace: KansoWorkspace,
  r2Config: Pick<R2WorkspaceSyncConfig, "syncNoteBodies" | "syncAiChats">,
  workerConfig?: BookSyncConfig,
  options?: {
    forceFull?: boolean;
    prefetchedManifest?: R2WorkspaceManifest | null;
  },
): Promise<R2PushResult> {
  const { baseUrl, token } = assertR2Configured(workerConfig);
  const forceFull = Boolean(options?.forceFull);

  const [health, remoteManifest, prepared] = await Promise.all([
    checkWorkerHealth(baseUrl, token),
    options && "prefetchedManifest" in options
      ? Promise.resolve(options.prefetchedManifest ?? null)
      : fetchRemoteWorkspaceManifest(baseUrl, token),
    prepareR2WorkspaceSnapshot(workspace, r2Config, {
      forceRecompute: forceFull,
    }),
  ]);

  if (!health.workspaceV1) {
    throw new Error(
      "Your Cloudflare Worker is running an older Book-Sync-only script. Update it with the latest Worker template in Settings → Sync and redeploy.",
    );
  }

  const sectionsToUpload: LocalPreparedSection[] = [];
  const manifestSections = {} as Record<
    GistWorkspaceSectionKey,
    R2WorkspaceSectionManifestEntry
  >;

  for (const secKey of WORKSPACE_SECTION_KEYS) {
    const localSec = prepared.sections[secKey];
    const remoteSec = remoteManifest?.sections?.[secKey];
    const changed =
      forceFull || !remoteSec || remoteSec.sha256 !== localSec.sha256;
    if (changed) {
      sectionsToUpload.push(localSec);
    }
    manifestSections[secKey] = {
      section: secKey,
      sha256: localSec.sha256,
      rawBytes: localSec.rawBytes,
      compressedBytes: localSec.compressedBytes,
      encoding: localSec.encoding,
      updatedAt: changed
        ? prepared.updatedAt
        : remoteSec?.updatedAt || prepared.updatedAt,
    };
  }

  const objectsToUpload: LocalPreparedObject[] = [];
  const manifestObjects: Record<string, R2WorkspaceObjectManifestEntry> = {};

  for (const [objKey, localObj] of prepared.objects.entries()) {
    const remoteObj = remoteManifest?.objects?.[objKey];
    const changed =
      forceFull || !remoteObj || remoteObj.sha256 !== localObj.sha256;
    if (changed) {
      objectsToUpload.push(localObj);
    }
    manifestObjects[objKey] = {
      key: objKey,
      kind: localObj.kind,
      id: localObj.id,
      sha256: localObj.sha256,
      rawBytes: localObj.rawBytes,
      compressedBytes: localObj.compressedBytes,
      encoding: localObj.encoding,
      updatedAt: changed
        ? prepared.updatedAt
        : remoteObj?.updatedAt || localObj.updatedAt || prepared.updatedAt,
    };
  }

  const obsoleteRemoteObjects: R2WorkspaceObjectManifestEntry[] = [];
  if (remoteManifest?.objects) {
    for (const [remoteKey, remoteObj] of Object.entries(
      remoteManifest.objects,
    )) {
      if (!prepared.objects.has(remoteKey) && remoteObj?.kind && remoteObj?.id) {
        obsoleteRemoteObjects.push(remoteObj);
      }
    }
  }

  const kindsUnchanged =
    Boolean(remoteManifest) &&
    remoteManifest!.syncedKinds.noteBodies === prepared.syncedKinds.noteBodies &&
    remoteManifest!.syncedKinds.aiChats === prepared.syncedKinds.aiChats;

  if (
    !forceFull &&
    kindsUnchanged &&
    sectionsToUpload.length === 0 &&
    objectsToUpload.length === 0 &&
    obsoleteRemoteObjects.length === 0
  ) {
    saveR2HashCache(prepared.nextCache);
    return {
      updatedAt: remoteManifest!.updatedAt,
      uploadedSectionCount: 0,
      uploadedObjectCount: 0,
      deletedObjectCount: 0,
      skippedNoChanges: true,
      diagnostics: prepared.diagnostics,
    };
  }

  // Upload changed sections and changed objects in parallel batches of 6
  const uploadTasks: Array<() => Promise<void>> = [];

  for (const sec of sectionsToUpload) {
    uploadTasks.push(async () => {
      const payload = sec.prebuiltBytes
        ? { bytes: sec.prebuiltBytes, encoding: sec.encoding }
        : await compressJsonRaw(sec.rawJson);
      const copy = new Uint8Array(payload.bytes.byteLength);
      copy.set(payload.bytes);
      const res = await r2Fetch(
        baseUrl,
        token,
        `/workspace/sections/${encodeURIComponent(sec.section)}`,
        {
          method: "PUT",
          headers: {
            "Content-Type":
              payload.encoding === "gzip"
                ? "application/gzip"
                : "application/json",
          },
          body: new Blob([copy.buffer]),
        },
      );
      if (!res.ok) {
        throw new Error(
          `Failed to upload section "${sec.section}": ${await parseErrorDetail(res)}`,
        );
      }
      prepared.nextCache[`sec:${sec.section}`] = {
        sig: sec.sig,
        sha256: sec.sha256,
        rawBytes: sec.rawBytes,
        compressedBytes: payload.bytes.byteLength,
        encoding: payload.encoding,
      };
      manifestSections[sec.section].compressedBytes = payload.bytes.byteLength;
      manifestSections[sec.section].encoding = payload.encoding;
    });
  }

  for (const obj of objectsToUpload) {
    uploadTasks.push(async () => {
      const payload = obj.prebuiltBytes
        ? { bytes: obj.prebuiltBytes, encoding: obj.encoding }
        : await compressJsonRaw(obj.getJson());
      const copy = new Uint8Array(payload.bytes.byteLength);
      copy.set(payload.bytes);
      const res = await r2Fetch(
        baseUrl,
        token,
        `/workspace/objects/${obj.kind}/${encodeURIComponent(obj.id)}`,
        {
          method: "PUT",
          headers: {
            "Content-Type":
              payload.encoding === "gzip"
                ? "application/gzip"
                : "application/json",
          },
          body: new Blob([copy.buffer]),
        },
      );
      if (!res.ok) {
        throw new Error(
          `Failed to upload ${obj.kind} object "${obj.id}": ${await parseErrorDetail(res)}`,
        );
      }
      prepared.nextCache[`obj:${obj.key}`] = {
        sig: obj.sig,
        sha256: obj.sha256,
        rawBytes: obj.rawBytes,
        compressedBytes: payload.bytes.byteLength,
        encoding: payload.encoding,
      };
      manifestObjects[obj.key].compressedBytes = payload.bytes.byteLength;
      manifestObjects[obj.key].encoding = payload.encoding;
    });
  }

  if (uploadTasks.length > 0) {
    await runWithConcurrency(uploadTasks, R2_BATCH_CONCURRENCY);
  }

  // Delete obsolete remote objects in parallel batches of 6
  if (obsoleteRemoteObjects.length > 0) {
    await runWithConcurrency(
      obsoleteRemoteObjects.map((obs) => async () => {
        const res = await r2Fetch(
          baseUrl,
          token,
          `/workspace/objects/${obs.kind}/${encodeURIComponent(obs.id)}`,
          { method: "DELETE" },
        );
        if (!res.ok && res.status !== 404) {
          throw new Error(
            `Failed to prune deleted object "${obs.key}": ${await parseErrorDetail(res)}`,
          );
        }
      }),
      R2_BATCH_CONCURRENCY,
    );
  }

  // Commit manifest last so readers never observe half-written snapshots
  const nextManifest: R2WorkspaceManifest = {
    version: 1,
    updatedAt: prepared.updatedAt,
    syncedKinds: prepared.syncedKinds,
    itemCounts: computeWorkspaceItemCounts(workspace),
    sections: manifestSections,
    objects: manifestObjects,
  };

  const manifestRes = await r2Fetch(baseUrl, token, "/workspace/manifest", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(nextManifest),
  });
  if (!manifestRes.ok) {
    throw new Error(
      `Failed to commit R2 workspace manifest: ${await parseErrorDetail(manifestRes)}`,
    );
  }

  saveR2HashCache(prepared.nextCache);

  return {
    updatedAt: prepared.updatedAt,
    uploadedSectionCount: sectionsToUpload.length,
    uploadedObjectCount: objectsToUpload.length,
    deletedObjectCount: obsoleteRemoteObjects.length,
    skippedNoChanges: false,
    diagnostics: prepared.diagnostics,
  };
}

// ============================================================================
// Partial Pull from Cloudflare R2 (Batches of 6 + Local Hash Cache)
// ============================================================================

async function fetchAndDecodeR2Json<T>(
  baseUrl: string,
  token: string,
  path: string,
): Promise<{ data: T; downloadedBytes: number }> {
  const res = await r2Fetch(baseUrl, token, path);
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} downloading ${path}`);
  }
  const buf = await res.arrayBuffer();
  const bytes = new Uint8Array(buf);
  const text = await decompressPayloadBytes(
    bytes,
    res.headers.get("Content-Type"),
  );
  return {
    data: JSON.parse(text) as T,
    downloadedBytes: bytes.byteLength,
  };
}

export async function pullWorkspaceFromR2(
  workerConfig?: BookSyncConfig,
  localWorkspace?: KansoWorkspace,
  options?: { prefetchedManifest?: R2WorkspaceManifest | null },
): Promise<R2PullPreview> {
  const { baseUrl, token } = assertR2Configured(workerConfig);
  const manifest =
    options?.prefetchedManifest ??
    (await fetchRemoteWorkspaceManifest(baseUrl, token));
  if (!manifest) {
    throw new Error(
      "No Kanso workspace snapshot found in Cloudflare R2 yet. Push from your primary device first.",
    );
  }

  const cache = loadR2HashCache();
  let localSections: WorkspaceSectionsDataMap | null = null;
  const localSectionHashes: Partial<Record<GistWorkspaceSectionKey, string>> =
    {};

  if (localWorkspace) {
    const { slimEntries, slimListItems, slimContacts } =
      buildLocalSlimWorkspaceSlices(localWorkspace);
    localSections = buildWorkspaceSectionsData({
      workspace: localWorkspace,
      slimEntries,
      slimListItems,
      slimContacts,
      viewPreferences: collectR2SyncedViewPreferences(),
    });
    await Promise.all(
      WORKSPACE_SECTION_KEYS.map(async (secKey) => {
        const rawJson = stableStringify(localSections![secKey]);
        const sig = makeTextSignature(`sec:${secKey}`, rawJson);
        const cached = cache[`sec:${secKey}`];
        if (cached && cached.sig === sig && cached.sha256) {
          localSectionHashes[secKey] = cached.sha256;
        } else {
          localSectionHashes[secKey] = await computeTextSha256(rawJson);
        }
      }),
    );
  }

  const resolvedSections = {} as WorkspaceSectionsDataMap;
  const sectionsToFetch: R2WorkspaceSectionManifestEntry[] = [];
  let workspaceUncompressedBytes = 0;
  let workspaceCompressedBytes = 0;

  for (const secKey of WORKSPACE_SECTION_KEYS) {
    const secMeta = manifest.sections?.[secKey];
    if (!secMeta) {
      if (localSections) {
        resolvedSections[secKey] = localSections[secKey] as never;
      }
      continue;
    }
    workspaceUncompressedBytes += secMeta.rawBytes || 0;
    workspaceCompressedBytes += secMeta.compressedBytes || 0;

    if (
      localSections &&
      localSectionHashes[secKey] &&
      localSectionHashes[secKey] === secMeta.sha256
    ) {
      resolvedSections[secKey] = localSections[secKey] as never;
    } else {
      sectionsToFetch.push(secMeta);
    }
  }

  // Determine which remote objects actually differ from local IndexedDB
  const syncNoteBodies = manifest.syncedKinds?.noteBodies ?? true;
  const syncAiChats = Boolean(manifest.syncedKinds?.aiChats);
  const remoteEntries = Object.values(manifest.objects || {});

  const localNoteMap = new Map<string, NoteBodyRecord>();
  const localListItemMap = new Map<string, ListItemBodyRecord>();
  const localContactMap = new Map<string, ContactBodyRecord>();
  const localImageMap = new Map<string, StoredNoteImage>();
  const localAiMap = new Map<string, AiChatBodyRecord>();

  if (syncNoteBodies) {
    const [notes, listItems, contacts, images, contactPhotos] = await Promise.all([
      noteBodiesDb.getAllBodies(),
      listItemBodiesDb.getAllBodies(),
      contactBodiesDb.getAllBodies(),
      noteImageDb.listAllImages(),
      contactPhotoDb.listAllRecords(),
    ]);
    for (const r of notes) localNoteMap.set(r.noteId, canonicalNoteBody(r));
    for (const r of listItems)
      localListItemMap.set(r.itemId, canonicalListItemBody(r));
    for (const r of contacts)
      localContactMap.set(r.contactId, canonicalContactBody(r));
    for (const img of images) localImageMap.set(img.id, canonicalNoteImage(img));
    for (const photo of contactPhotos) {
      const wireId = `${CONTACT_PHOTO_WIRE_PREFIX}${photo.contactId}`;
      localImageMap.set(
        wireId,
        canonicalNoteImage({
          id: wireId,
          dataUrl: photo.dataUrl,
          mimeType: photo.dataUrl.startsWith("data:image/webp")
            ? "image/webp"
            : "image/jpeg",
          byteLength: photo.dataUrl.length,
          createdAt: photo.updatedAt || 0,
        }),
      );
    }
  }
  if (syncAiChats) {
    const ais = await aiVaultDb.getAllBodies();
    for (const a of ais) localAiMap.set(a.chatId, stripAiTurnThinking(a));
  }

  const objectsToFetch: R2WorkspaceObjectManifestEntry[] = [];
  const nextCache: R2HashCacheMap = { ...cache };

  await runWithConcurrency(
    remoteEntries.map((entry) => async () => {
      let localSig: string | null = null;
      let produceJson: (() => string) | null = null;

      const isContactObj =
        entry.kind === "contact" ||
        (entry.kind === "note" && entry.id.startsWith("contact:"));

      if (isContactObj) {
        const contactId =
          entry.kind === "contact" ? entry.id : entry.id.slice("contact:".length);
        const rec = localContactMap.get(contactId);
        if (rec) {
          localSig = makeContactBodySig(rec);
          produceJson = () => JSON.stringify(rec);
        }
      } else if (entry.kind === "note") {
        const rec = localNoteMap.get(entry.id);
        if (rec) {
          localSig = makeNoteBodySig(rec);
          produceJson = () => JSON.stringify(rec);
        }
      } else if (entry.kind === "li") {
        const rec = localListItemMap.get(entry.id);
        if (rec) {
          localSig = makeListItemBodySig(rec);
          produceJson = () => JSON.stringify(rec);
        }
      } else if (entry.kind === "img") {
        const img = localImageMap.get(entry.id);
        if (img) {
          localSig = makeImageSig(img);
          produceJson = () => JSON.stringify(img);
        }
      } else if (entry.kind === "ai") {
        const ai = localAiMap.get(entry.id);
        if (ai) {
          localSig = makeAiBodySig(ai);
          produceJson = () => JSON.stringify(ai);
        }
      }

      if (!localSig || !produceJson) {
        objectsToFetch.push(entry);
        return;
      }

      const cached = cache[`obj:${entry.key}`];
      let localHash: string;
      if (cached && cached.sig === localSig && cached.sha256) {
        localHash = cached.sha256;
      } else {
        localHash = await computeTextSha256(produceJson());
        nextCache[`obj:${entry.key}`] = {
          sig: localSig,
          sha256: localHash,
          rawBytes: entry.rawBytes,
          compressedBytes: entry.compressedBytes,
          encoding: entry.encoding,
        };
      }

      if (localHash !== entry.sha256) {
        objectsToFetch.push(entry);
      }
    }),
    12,
  );

  let downloadedSectionCount = 0;
  let downloadedObjectCount = 0;
  let downloadedBytes = 0;
  const warnings: string[] = [];

  const noteBodies: NoteBodyRecord[] = [];
  const listItemBodies: ListItemBodyRecord[] = [];
  const contactBodies: ContactBodyRecord[] = [];
  const noteImages: StoredNoteImage[] = [];
  const aiBodies: AiChatBodyRecord[] = [];

  const fetchTasks: Array<() => Promise<void>> = [];

  for (const secMeta of sectionsToFetch) {
    fetchTasks.push(async () => {
      const { data, downloadedBytes: bytesLen } =
        await fetchAndDecodeR2Json<Record<string, unknown>>(
          baseUrl,
          token,
          `/workspace/sections/${encodeURIComponent(secMeta.section)}`,
        );
      resolvedSections[secMeta.section] = data as never;
      downloadedSectionCount += 1;
      downloadedBytes += bytesLen;
    });
  }

  for (const objMeta of objectsToFetch) {
    fetchTasks.push(async () => {
      try {
        const { data, downloadedBytes: bytesLen } =
          await fetchAndDecodeR2Json<unknown>(
            baseUrl,
            token,
            `/workspace/objects/${objMeta.kind}/${encodeURIComponent(objMeta.id)}`,
          );
        downloadedObjectCount += 1;
        downloadedBytes += bytesLen;

        const isContactObj =
          objMeta.kind === "contact" ||
          (objMeta.kind === "note" && objMeta.id.startsWith("contact:"));

        if (isContactObj) {
          const rec = data as ContactBodyRecord;
          if (rec?.contactId) {
            contactBodies.push(rec);
            nextCache[`obj:${objMeta.key}`] = {
              sig: makeContactBodySig(canonicalContactBody(rec)),
              sha256: objMeta.sha256,
              rawBytes: objMeta.rawBytes,
              compressedBytes: objMeta.compressedBytes,
              encoding: objMeta.encoding,
            };
          }
        } else if (objMeta.kind === "note") {
          const rec = data as NoteBodyRecord;
          if (rec?.noteId) {
            noteBodies.push(rec);
            nextCache[`obj:${objMeta.key}`] = {
              sig: makeNoteBodySig(canonicalNoteBody(rec)),
              sha256: objMeta.sha256,
              rawBytes: objMeta.rawBytes,
              compressedBytes: objMeta.compressedBytes,
              encoding: objMeta.encoding,
            };
          }
        } else if (objMeta.kind === "li") {
          const rec = data as ListItemBodyRecord;
          if (rec?.itemId) {
            listItemBodies.push(rec);
            nextCache[`obj:${objMeta.key}`] = {
              sig: makeListItemBodySig(canonicalListItemBody(rec)),
              sha256: objMeta.sha256,
              rawBytes: objMeta.rawBytes,
              compressedBytes: objMeta.compressedBytes,
              encoding: objMeta.encoding,
            };
          }
        } else if (objMeta.kind === "img") {
          const img = data as StoredNoteImage;
          if (img?.id && img?.dataUrl) {
            noteImages.push(img);
            nextCache[`obj:${objMeta.key}`] = {
              sig: makeImageSig(canonicalNoteImage(img)),
              sha256: objMeta.sha256,
              rawBytes: objMeta.rawBytes,
              compressedBytes: objMeta.compressedBytes,
              encoding: objMeta.encoding,
            };
          }
        } else if (objMeta.kind === "ai") {
          const chat = data as AiChatBodyRecord;
          if (chat?.chatId) {
            aiBodies.push(chat);
            nextCache[`obj:${objMeta.key}`] = {
              sig: makeAiBodySig(stripAiTurnThinking(chat)),
              sha256: objMeta.sha256,
              rawBytes: objMeta.rawBytes,
              compressedBytes: objMeta.compressedBytes,
              encoding: objMeta.encoding,
            };
          }
        }
      } catch (err) {
        warnings.push(
          `Skipped ${objMeta.key}: ${err instanceof Error ? err.message : "download failed"}`,
        );
      }
    });
  }

  if (fetchTasks.length > 0) {
    await runWithConcurrency(fetchTasks, R2_BATCH_CONCURRENCY);
  }

  const workspaceObj = assembleWorkspaceFromSections(
    resolvedSections,
    manifest.updatedAt,
  );
  if (!validateWorkspacePayload(workspaceObj)) {
    throw new Error(
      "Reconstructed R2 workspace does not match a valid Kanso schema.",
    );
  }
  saveLastRemoteSettingsSnapshot(
    workspaceObj.settings,
    workspaceObj.viewPreferences,
  );

  saveR2HashCache(nextCache);

  const notesBreakdown = emptyR2Breakdown();
  const imagesBreakdown = emptyR2Breakdown();
  const aiBreakdown = emptyR2Breakdown();
  const noteIds: string[] = [];
  const listItemIds: string[] = [];
  const contactIds: string[] = [];
  const imageIds: string[] = [];
  const aiChatIds: string[] = [];

  for (const entry of remoteEntries) {
    if (
      entry.kind === "contact" ||
      (entry.kind === "note" && entry.id.startsWith("contact:"))
    ) {
      contactIds.push(
        entry.kind === "contact" ? entry.id : entry.id.slice("contact:".length),
      );
      notesBreakdown.objectCount += 1;
      notesBreakdown.uncompressedBytes += entry.rawBytes || 0;
      notesBreakdown.compressedBytes += entry.compressedBytes || 0;
    } else if (entry.kind === "note") {
      noteIds.push(entry.id);
      notesBreakdown.objectCount += 1;
      notesBreakdown.uncompressedBytes += entry.rawBytes || 0;
      notesBreakdown.compressedBytes += entry.compressedBytes || 0;
    } else if (entry.kind === "li") {
      listItemIds.push(entry.id);
      notesBreakdown.objectCount += 1;
      notesBreakdown.uncompressedBytes += entry.rawBytes || 0;
      notesBreakdown.compressedBytes += entry.compressedBytes || 0;
    } else if (entry.kind === "img") {
      imageIds.push(entry.id);
      imagesBreakdown.objectCount += 1;
      imagesBreakdown.uncompressedBytes += entry.rawBytes || 0;
      imagesBreakdown.compressedBytes += entry.compressedBytes || 0;
    } else if (entry.kind === "ai") {
      aiChatIds.push(entry.id);
      aiBreakdown.objectCount += 1;
      aiBreakdown.uncompressedBytes += entry.rawBytes || 0;
      aiBreakdown.compressedBytes += entry.compressedBytes || 0;
    }
  }

  const totalUncompressedBytes =
    workspaceUncompressedBytes +
    notesBreakdown.uncompressedBytes +
    imagesBreakdown.uncompressedBytes +
    aiBreakdown.uncompressedBytes;
  const totalCompressedBytes =
    workspaceCompressedBytes +
    notesBreakdown.compressedBytes +
    imagesBreakdown.compressedBytes +
    aiBreakdown.compressedBytes;
  const savingsPercent =
    totalUncompressedBytes > 0
      ? Math.max(
          0,
          Math.round(
            ((totalUncompressedBytes - totalCompressedBytes) /
              totalUncompressedBytes) *
              100,
          ),
        )
      : 0;

  return {
    remoteUpdatedAt: manifest.updatedAt,
    workspace: workspaceObj,
    noteBodies,
    listItemBodies,
    contactBodies,
    noteImages,
    aiBodies,
    syncedKinds: {
      noteBodies: syncNoteBodies,
      aiChats: syncAiChats,
    },
    applyMode: "delta",
    validBodyIds: {
      noteIds,
      listItemIds,
      contactIds,
      imageIds,
      aiChatIds,
    },
    isLegacyV1: false,
    deltaSummary: {
      isDelta: true,
      downloadedSections: downloadedSectionCount,
      totalSections: WORKSPACE_SECTION_KEYS.length,
      downloadedObjects: downloadedObjectCount,
      totalObjects: remoteEntries.length,
      downloadedBytes,
    },
    warnings,
    diagnostics: {
      sectionCount: WORKSPACE_SECTION_KEYS.length,
      workspaceUncompressedBytes,
      workspaceCompressedBytes,
      notes: notesBreakdown,
      images: imagesBreakdown,
      ai: aiBreakdown,
      totalUncompressedBytes,
      totalCompressedBytes,
      savingsPercent,
      computedAt: new Date().toISOString(),
    },
    summary: {
      entries: workspaceObj.entries.length,
      notes: workspaceObj.entries.filter((e) => e.type === "note").length,
      noteBodies: noteIds.length,
      listItemBodies: listItemIds.length,
      noteImages: imageIds.length,
      aiChats: Array.isArray(workspaceObj.aiChats)
        ? workspaceObj.aiChats.length
        : 0,
      aiChatBodies: aiChatIds.length,
      habits: workspaceObj.habits.length,
      lists: workspaceObj.lists.length,
      listItems: workspaceObj.listItems.length,
      scratchpads: Array.isArray(workspaceObj.scratchpads)
        ? workspaceObj.scratchpads.length
        : 0,
      customTabs: Array.isArray(workspaceObj.customTabs)
        ? workspaceObj.customTabs.length
        : 0,
      books: 0,
      audioTracks: 0,
      streams: Array.isArray(workspaceObj.streams)
        ? workspaceObj.streams.length
        : 0,
      contacts: Array.isArray(workspaceObj.contacts)
        ? workspaceObj.contacts.length
        : 0,
      financeTransactions: Array.isArray(workspaceObj.financeTransactions)
        ? workspaceObj.financeTransactions.length
        : 0,
      languageItems: Array.isArray(workspaceObj.languageItems)
        ? workspaceObj.languageItems.length
        : 0,
      objectCount: remoteEntries.length,
      compressedBytes: totalCompressedBytes,
      uncompressedBytes: totalUncompressedBytes,
    },
  };
}

// ============================================================================
// Orphaned R2 Key Cleanup (Manifest vs Actual Bucket Listing)
// ============================================================================

export async function cleanupOrphanedR2Objects(
  workerConfig?: BookSyncConfig,
): Promise<R2OrphanCleanupResult> {
  const { baseUrl, token } = assertR2Configured(workerConfig);
  const [listRes, manifest] = await Promise.all([
    r2Fetch(baseUrl, token, "/workspace/list"),
    fetchRemoteWorkspaceManifest(baseUrl, token),
  ]);

  if (listRes.status === 404) {
    throw new Error(
      "Your Worker does not expose /workspace/list yet. Redeploy the updated Cloudflare Worker Template to clean orphaned R2 objects.",
    );
  }
  if (!listRes.ok) {
    throw new Error(
      `Failed to list R2 workspace keys: ${await parseErrorDetail(listRes)}`,
    );
  }

  const listJson = (await listRes.json()) as { keys?: string[] };
  const bucketKeys = Array.isArray(listJson.keys) ? listJson.keys : [];

  const activeKeys = new Set<string>(["workspace/manifest.json"]);
  if (manifest) {
    for (const secKey of WORKSPACE_SECTION_KEYS) {
      if (manifest.sections?.[secKey]) {
        activeKeys.add(`workspace/sections/${secKey}.bin`);
      }
    }
    for (const entry of Object.values(manifest.objects || {})) {
      if (entry?.kind && entry?.id) {
        activeKeys.add(`workspace/objects/${entry.kind}/${entry.id}.bin`);
      }
    }
  }

  const orphanKeys = bucketKeys.filter((key) => !activeKeys.has(key));
  const deletedKeys: string[] = [];

  if (orphanKeys.length > 0) {
    await runWithConcurrency(
      orphanKeys.map((fullKey) => async () => {
        let route: string | null = null;
        const secMatch = /^workspace\/sections\/([^/]+)\.bin$/.exec(fullKey);
        const objMatch =
          /^workspace\/objects\/(note|li|img|ai|contact)\/(.+)\.bin$/.exec(
            fullKey,
          );
        if (secMatch) {
          route = `/workspace/sections/${encodeURIComponent(secMatch[1])}`;
        } else if (objMatch) {
          route = `/workspace/objects/${objMatch[1]}/${encodeURIComponent(objMatch[2])}`;
        }
        if (!route) return;
        const res = await r2Fetch(baseUrl, token, route, { method: "DELETE" });
        if (res.ok || res.status === 404) {
          deletedKeys.push(fullKey);
        }
      }),
      R2_BATCH_CONCURRENCY,
    );
  }

  return {
    scannedKeys: bucketKeys.length,
    deletedCount: deletedKeys.length,
    deletedKeys,
  };
}

// ============================================================================
// Pre-Push Conflict Inspection & Safe Pull-Then-Push Merge
// ============================================================================

export function computeWorkspaceItemCounts(
  workspace: KansoWorkspace,
): R2WorkspaceItemCounts {
  const entriesList = Array.isArray(workspace.entries) ? workspace.entries : [];
  let notes = 0;
  let entries = 0;
  for (const item of entriesList) {
    if (item.type === "note") notes += 1;
    else entries += 1;
  }
  return {
    entries,
    notes,
    lists: Array.isArray(workspace.lists) ? workspace.lists.length : 0,
    listItems: Array.isArray(workspace.listItems)
      ? workspace.listItems.length
      : 0,
    habits: Array.isArray(workspace.habits) ? workspace.habits.length : 0,
    streams: Array.isArray(workspace.streams) ? workspace.streams.length : 0,
    aiChats: Array.isArray(workspace.aiChats) ? workspace.aiChats.length : 0,
    contacts: Array.isArray(workspace.contacts) ? workspace.contacts.length : 0,
  };
}

async function resolveRemoteWorkspaceCounts(
  baseUrl: string,
  token: string,
  manifest: R2WorkspaceManifest,
): Promise<R2WorkspaceItemCounts> {
  if (manifest.itemCounts) {
    return manifest.itemCounts;
  }

  // Fallback for existing manifests without cached itemCounts: fetch lightweight metadata slices in parallel
  const fetchSec = async <T,>(section: GistWorkspaceSectionKey): Promise<T | null> => {
    if (!manifest.sections?.[section]) return null;
    try {
      const { data } = await fetchAndDecodeR2Json<T>(
        baseUrl,
        token,
        `/workspace/sections/${encodeURIComponent(section)}`,
      );
      return data;
    } catch {
      return null;
    }
  };

  const [entriesSec, listsSec, habitsSec, streamerSec, aiMetaSec, contactsSec] =
    await Promise.all([
      fetchSec<WorkspaceSectionsDataMap["entries"]>("entries"),
      fetchSec<WorkspaceSectionsDataMap["lists"]>("lists"),
      fetchSec<WorkspaceSectionsDataMap["habits"]>("habits"),
      fetchSec<WorkspaceSectionsDataMap["streamer"]>("streamer"),
      fetchSec<WorkspaceSectionsDataMap["aiMeta"]>("aiMeta"),
      fetchSec<WorkspaceSectionsDataMap["contacts"]>("contacts"),
    ]);

  const rawEntries = Array.isArray(entriesSec?.entries) ? entriesSec.entries : [];
  let notes = 0;
  let entries = 0;
  for (const item of rawEntries) {
    if (item?.type === "note") notes += 1;
    else entries += 1;
  }

  return {
    entries,
    notes,
    lists: Array.isArray(listsSec?.lists) ? listsSec.lists.length : 0,
    listItems: Array.isArray(listsSec?.listItems) ? listsSec.listItems.length : 0,
    habits: Array.isArray(habitsSec?.habits) ? habitsSec.habits.length : 0,
    streams: Array.isArray(streamerSec?.streams) ? streamerSec.streams.length : 0,
    aiChats: Array.isArray(aiMetaSec?.aiChats) ? aiMetaSec.aiChats.length : 0,
    contacts: Array.isArray(contactsSec?.contacts)
      ? contactsSec.contacts.length
      : 0,
  };
}

export async function inspectR2WorkspacePushConflict(
  localWorkspace: KansoWorkspace,
  workerConfig?: BookSyncConfig,
  r2Config?: Pick<R2WorkspaceSyncConfig, "lastSyncedAt" | "lastRemoteUpdatedAt">,
): Promise<{
  conflict: R2WorkspacePushConflictInfo | null;
  manifest: R2WorkspaceManifest | null;
}> {
  const { baseUrl, token } = assertR2Configured(workerConfig);
  const manifest = await fetchRemoteWorkspaceManifest(baseUrl, token);
  if (!manifest) {
    return { conflict: null, manifest: null };
  }

  const knownSyncStr =
    r2Config?.lastRemoteUpdatedAt || r2Config?.lastSyncedAt || null;
  const knownMs = knownSyncStr ? Date.parse(knownSyncStr) : NaN;
  const remoteMs = manifest.updatedAt ? Date.parse(manifest.updatedAt) : NaN;

  const isFreshDevice = !knownSyncStr || Number.isNaN(knownMs);
  const isRemoteNewer =
    !isFreshDevice && !Number.isNaN(remoteMs) && remoteMs > knownMs + 1000;

  if (!isFreshDevice && !isRemoteNewer) {
    return { conflict: null, manifest };
  }

  const [cloudCounts, localCounts] = await Promise.all([
    resolveRemoteWorkspaceCounts(baseUrl, token, manifest),
    Promise.resolve(computeWorkspaceItemCounts(localWorkspace)),
  ]);

  return {
    manifest,
    conflict: {
      reason: isFreshDevice ? "fresh-device" : "remote-newer",
      cloudUpdatedAt: manifest.updatedAt || null,
      localLastSyncedAt: knownSyncStr,
      cloudCounts,
      localCounts,
      manifest,
    },
  };
}

function getRecordTimestampMs(record: unknown): number {
  if (!record || typeof record !== "object") return 0;
  const r = record as Record<string, unknown>;
  const candidates = [
    r.updatedAt,
    r.lastTurnAt,
    r.lastPlayedAt,
    r.completedAt,
    r.addedAt,
    r.createdAt,
  ];
  let best = 0;
  for (const c of candidates) {
    if (typeof c === "number" && Number.isFinite(c) && c > best) {
      best = c;
    } else if (typeof c === "string" && c) {
      const parsed = Date.parse(c);
      if (!Number.isNaN(parsed) && parsed > best) {
        best = parsed;
      }
    }
  }
  return best;
}

function mergeArrayByIdNewer<T extends { id: string }>(
  remoteArr: T[] | undefined,
  localArr: T[] | undefined,
  onKeepLocal?: (id: string) => void,
): T[] {
  const remote = Array.isArray(remoteArr) ? remoteArr : [];
  const local = Array.isArray(localArr) ? localArr : [];
  const map = new Map<string, T>();
  const remoteTsMap = new Map<string, number>();

  for (const item of remote) {
    if (!item?.id) continue;
    map.set(item.id, item);
    remoteTsMap.set(item.id, getRecordTimestampMs(item));
  }

  for (const localItem of local) {
    if (!localItem?.id) continue;
    if (!map.has(localItem.id)) {
      map.set(localItem.id, localItem);
      onKeepLocal?.(localItem.id);
      continue;
    }
    const localTs = getRecordTimestampMs(localItem);
    const remoteTs = remoteTsMap.get(localItem.id) ?? 0;
    if (localTs > remoteTs) {
      map.set(localItem.id, localItem);
      onKeepLocal?.(localItem.id);
    }
  }

  return Array.from(map.values());
}

function mergeHabitsNewer(
  remoteArr: KansoWorkspace["habits"],
  localArr: KansoWorkspace["habits"],
): KansoWorkspace["habits"] {
  const remote = Array.isArray(remoteArr) ? remoteArr : [];
  const local = Array.isArray(localArr) ? localArr : [];
  const map = new Map<string, KansoWorkspace["habits"][number]>();
  for (const h of remote) {
    if (h?.id) map.set(h.id, h);
  }
  for (const localHabit of local) {
    if (!localHabit?.id) continue;
    const remoteHabit = map.get(localHabit.id);
    if (!remoteHabit) {
      map.set(localHabit.id, localHabit);
      continue;
    }
    const localTs = getRecordTimestampMs(localHabit);
    const remoteTs = getRecordTimestampMs(remoteHabit);
    const base = localTs > remoteTs ? localHabit : remoteHabit;
    map.set(localHabit.id, {
      ...base,
      completions: {
        ...(remoteHabit.completions ?? {}),
        ...(localHabit.completions ?? {}),
      },
      missedDates:
        remoteHabit.missedDates || localHabit.missedDates
          ? {
              ...(remoteHabit.missedDates ?? {}),
              ...(localHabit.missedDates ?? {}),
            }
          : undefined,
    });
  }
  return Array.from(map.values());
}

function mergeStringArrayUnique(
  first: string[] | undefined,
  second: string[] | undefined,
): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const val of [...(Array.isArray(first) ? first : []), ...(Array.isArray(second) ? second : [])]) {
    if (typeof val !== "string" || !val) continue;
    const key = val.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(val);
    }
  }
  return out;
}

function mergeByIdWithSortOrder<T extends { id: string; sortOrder: number }>(
  olderArr: T[] | undefined,
  newerArr: T[] | undefined,
): T[] {
  const map = new Map<string, T>();
  for (const item of Array.isArray(olderArr) ? olderArr : []) {
    if (item?.id) map.set(item.id, item);
  }
  for (const item of Array.isArray(newerArr) ? newerArr : []) {
    if (item?.id) map.set(item.id, item);
  }
  return Array.from(map.values()).sort(
    (a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0),
  );
}

function mergeLevelUpConfigSmart(
  remoteConfig: LevelUpConfig | undefined,
  localConfig: LevelUpConfig | undefined,
  localOverallNewer: boolean,
): LevelUpConfig {
  if (!remoteConfig && !localConfig) return normalizeLevelUpConfig(undefined);
  if (!remoteConfig) return normalizeLevelUpConfig(localConfig);
  if (!localConfig) return normalizeLevelUpConfig(remoteConfig);

  const older = localOverallNewer ? remoteConfig : localConfig;
  const newer = localOverallNewer ? localConfig : remoteConfig;
  const familyKeys = new Set([
    ...Object.keys(older.domainsByFamily ?? {}),
    ...Object.keys(newer.domainsByFamily ?? {}),
  ]);
  const mergedDomainsByFamily: Record<string, string[]> = {};
  for (const family of familyKeys) {
    mergedDomainsByFamily[family] = mergeStringArrayUnique(
      newer.domainsByFamily?.[family],
      older.domainsByFamily?.[family],
    );
  }

  return normalizeLevelUpConfig({
    ...older,
    ...newer,
    customResourceFormats: mergeStringArrayUnique(
      newer.customResourceFormats,
      older.customResourceFormats,
    ),
    customFamilies: mergeStringArrayUnique(
      newer.customFamilies,
      older.customFamilies,
    ),
    slotLimitByFamily: {
      ...(older.slotLimitByFamily ?? {}),
      ...(newer.slotLimitByFamily ?? {}),
    },
    domainsByFamily: mergedDomainsByFamily,
  });
}

function mergeLevelUpCompassSmart(
  remoteRaw: LevelUpCompass | undefined,
  localRaw: LevelUpCompass | undefined,
  localOverallNewer: boolean,
): LevelUpCompass | undefined {
  if (!remoteRaw && !localRaw) return undefined;
  const remote = remoteRaw ? normalizeLevelUpCompass(remoteRaw) : undefined;
  const local = localRaw ? normalizeLevelUpCompass(localRaw) : undefined;
  if (!remote) return local;
  if (!local) return remote;

  const remoteEmpty = isCompassEmpty(remote);
  const localEmpty = isCompassEmpty(local);
  if (localEmpty && !remoteEmpty) return remote;
  if (remoteEmpty && !localEmpty) return local;

  const older = localOverallNewer ? remote : local;
  const newer = localOverallNewer ? local : remote;

  const localMeaningTs = getRecordTimestampMs(local.meaning);
  const remoteMeaningTs = getRecordTimestampMs(remote.meaning);
  const useLocalMeaning =
    localMeaningTs > remoteMeaningTs ||
    (localMeaningTs === remoteMeaningTs && localOverallNewer);

  const starKeys: CompassNorthStarKey[] = ["purpose", "vision", "mission"];
  const mergedNorthStars = {} as LevelUpCompass["northStars"];
  for (const key of starKeys) {
    const ls = local.northStars[key];
    const rs = remote.northStars[key];
    const lTs = getRecordTimestampMs(ls);
    const rTs = getRecordTimestampMs(rs);
    const base =
      lTs > rTs || (lTs === rTs && localOverallNewer) ? ls : rs;
    if (key === "vision") {
      mergedNorthStars[key] = {
        ...base,
        visionCategories: mergeByIdWithSortOrder(
          older.northStars.vision.visionCategories,
          newer.northStars.vision.visionCategories,
        ),
        visionPhotos: mergeArrayByIdNewer(
          rs.visionPhotos,
          ls.visionPhotos,
        ),
      };
    } else {
      mergedNorthStars[key] = base;
    }
  }

  return normalizeLevelUpCompass({
    meaning: useLocalMeaning ? local.meaning : remote.meaning,
    categories: mergeByIdWithSortOrder(older.categories, newer.categories),
    coreCards: mergeArrayByIdNewer(remote.coreCards, local.coreCards),
    northStars: mergedNorthStars,
    strategyLinks: mergeArrayByIdNewer(
      remote.strategyLinks,
      local.strategyLinks,
    ),
    feedbackEntries: mergeArrayByIdNewer(
      remote.feedbackEntries,
      local.feedbackEntries,
    ),
    updatedAt: new Date().toISOString(),
  });
}

export function mergeR2WorkspaceForPullThenPush(
  localWorkspace: KansoWorkspace,
  pullPreview: R2PullPreview,
): R2MergedWorkspaceResult {
  const remote = pullPreview.workspace;
  const newerLocalNoteIds = new Set<string>();
  const newerLocalListItemIds = new Set<string>();
  const newerLocalContactIds = new Set<string>();
  const newerLocalAiChatIds = new Set<string>();

  const mergedEntries = mergeArrayByIdNewer(
    remote.entries,
    localWorkspace.entries,
    (id) => {
      newerLocalNoteIds.add(id);
    },
  );
  const mergedListItems = mergeArrayByIdNewer(
    remote.listItems,
    localWorkspace.listItems,
    (id) => {
      newerLocalListItemIds.add(id);
    },
  );
  const mergedAiChats = mergeArrayByIdNewer(
    remote.aiChats,
    localWorkspace.aiChats,
    (id) => {
      newerLocalAiChatIds.add(id);
    },
  );

  const localWorkspaceMs = Date.parse(localWorkspace.updatedAt || "");
  const remoteWorkspaceMs = Date.parse(remote.updatedAt || "");
  const localOverallNewer =
    !Number.isNaN(localWorkspaceMs) &&
    (Number.isNaN(remoteWorkspaceMs) || localWorkspaceMs > remoteWorkspaceMs);

  const mergedStreamTopicOrder = Array.from(
    new Set([
      ...(localWorkspace.streamTopicOrder ?? []),
      ...(remote.streamTopicOrder ?? []),
    ]),
  );

  const mergedWorkspace: KansoWorkspace = {
    ...(localOverallNewer ? remote : localWorkspace),
    ...(localOverallNewer ? localWorkspace : remote),
    version: Math.max(localWorkspace.version || 3, remote.version || 3),
    updatedAt: new Date().toISOString(),
    entries: mergedEntries,
    scratchpads: mergeArrayByIdNewer(
      remote.scratchpads,
      localWorkspace.scratchpads,
    ),
    customTabs: mergeArrayByIdNewer(
      remote.customTabs,
      localWorkspace.customTabs,
    ),
    noteNotebooks: mergeArrayByIdNewer(
      remote.noteNotebooks,
      localWorkspace.noteNotebooks,
    ),
    noteSpaces: mergeArrayByIdNewer(
      remote.noteSpaces,
      localWorkspace.noteSpaces,
    ),
    aiChats: mergedAiChats,
    aiChatFolders: mergeArrayByIdNewer(
      remote.aiChatFolders,
      localWorkspace.aiChatFolders,
    ),
    habits: mergeHabitsNewer(remote.habits, localWorkspace.habits),
    habitLogs: mergeArrayByIdNewer(remote.habitLogs, localWorkspace.habitLogs),
    lists: mergeArrayByIdNewer(remote.lists, localWorkspace.lists),
    listItems: mergedListItems,
    listSpaces: mergeArrayByIdNewer(
      remote.listSpaces,
      localWorkspace.listSpaces,
    ),
    listGroupPrefs: {
      ...(remote.listGroupPrefs ?? {}),
      ...(localWorkspace.listGroupPrefs ?? {}),
    },
    // Keep local Library books/audio untouched; synced shelf orders merged cleanly
    books: localWorkspace.books,
    libraryFolders: localWorkspace.libraryFolders,
    libraryCategories: localWorkspace.libraryCategories,
    libraryViewFolders: localWorkspace.libraryViewFolders,
    bookBookmarks: localWorkspace.bookBookmarks,
    bookHighlights: localWorkspace.bookHighlights,
    libraryFolderOrder: {
      ...(remote.libraryFolderOrder ?? {}),
      ...(localWorkspace.libraryFolderOrder ?? {}),
    },
    libraryCategoryOrder: {
      ...(remote.libraryCategoryOrder ?? {}),
      ...(localWorkspace.libraryCategoryOrder ?? {}),
    },
    libraryTagOrder:
      localOverallNewer && localWorkspace.libraryTagOrder?.length
        ? localWorkspace.libraryTagOrder
        : remote.libraryTagOrder ?? localWorkspace.libraryTagOrder,
    streams: mergeArrayByIdNewer(remote.streams, localWorkspace.streams),
    streamFolders: mergeArrayByIdNewer(
      remote.streamFolders,
      localWorkspace.streamFolders,
    ),
    streamPlaylistFolders: mergeArrayByIdNewer(
      remote.streamPlaylistFolders,
      localWorkspace.streamPlaylistFolders,
    ),
    streamTopicIcons: {
      ...(remote.streamTopicIcons ?? {}),
      ...(localWorkspace.streamTopicIcons ?? {}),
    },
    streamTopicOrder: mergedStreamTopicOrder,
    streamChannels: {
      ...(remote.streamChannels ?? {}),
      ...(localWorkspace.streamChannels ?? {}),
    },
    streamPresets: mergeArrayByIdNewer(
      remote.streamPresets,
      localWorkspace.streamPresets,
    ),
    audioTracks: localWorkspace.audioTracks,
    audioFolders: localWorkspace.audioFolders,
    audioPlaylists: localWorkspace.audioPlaylists,
    audioMixPresets: localWorkspace.audioMixPresets,
    audioState: localWorkspace.audioState,
    contacts: mergeArrayByIdNewer(
      remote.contacts,
      localWorkspace.contacts,
      (id) => {
        newerLocalContactIds.add(id);
      },
    ),
    contactCircles: mergeArrayByIdNewer(
      remote.contactCircles,
      localWorkspace.contactCircles,
    ),
    financeAccounts: mergeArrayByIdNewer(
      remote.financeAccounts,
      localWorkspace.financeAccounts,
    ),
    financeCategories: mergeArrayByIdNewer(
      remote.financeCategories,
      localWorkspace.financeCategories,
    ),
    financeTransactions: mergeArrayByIdNewer(
      remote.financeTransactions,
      localWorkspace.financeTransactions,
    ),
    financeSubscriptions: mergeArrayByIdNewer(
      remote.financeSubscriptions,
      localWorkspace.financeSubscriptions,
    ),
    financeSettings: localOverallNewer
      ? localWorkspace.financeSettings ?? remote.financeSettings
      : remote.financeSettings ?? localWorkspace.financeSettings,
    languages: mergeArrayByIdNewer(remote.languages, localWorkspace.languages),
    languageDecks: mergeArrayByIdNewer(
      remote.languageDecks,
      localWorkspace.languageDecks,
    ),
    languageItems: mergeArrayByIdNewer(
      remote.languageItems,
      localWorkspace.languageItems,
    ),
    languageDailyStats: (() => {
      const statsMap = new Map<
        string,
        NonNullable<KansoWorkspace["languageDailyStats"]>[number]
      >();
      for (const s of [
        ...(remote.languageDailyStats ?? []),
        ...(localWorkspace.languageDailyStats ?? []),
      ]) {
        const key = `${s.dateKey}::${s.languageId}`;
        const prev = statsMap.get(key);
        if (!prev) {
          statsMap.set(key, s);
        } else {
          statsMap.set(key, {
            dateKey: s.dateKey,
            languageId: s.languageId,
            reviewedCount: Math.max(prev.reviewedCount || 0, s.reviewedCount || 0),
            capturedCount: Math.max(prev.capturedCount || 0, s.capturedCount || 0),
          });
        }
      }
      return Array.from(statsMap.values());
    })(),
    dossierBio: normalizeDossierBio(
      remote.dossierBio ?? localWorkspace.dossierBio ?? DEFAULT_DOSSIER_BIO,
    ),
    dossierFolders: mergeArrayByIdNewer(remote.dossierFolders, localWorkspace.dossierFolders),
    dossierResumes: mergeArrayByIdNewer(remote.dossierResumes, localWorkspace.dossierResumes),
    levelUpResources: mergeArrayByIdNewer(
      remote.levelUpResources,
      localWorkspace.levelUpResources,
    ),
    levelUpSkills: mergeArrayByIdNewer(
      remote.levelUpSkills,
      localWorkspace.levelUpSkills,
    ),
    levelUpConfig: mergeLevelUpConfigSmart(
      remote.levelUpConfig,
      localWorkspace.levelUpConfig,
      localOverallNewer,
    ),
    levelUpCompass: mergeLevelUpCompassSmart(
      remote.levelUpCompass,
      localWorkspace.levelUpCompass,
      localOverallNewer,
    ),
  };

  return {
    mergedWorkspace,
    filteredPulledBodies: {
      noteBodies: pullPreview.noteBodies.filter(
        (b) => !newerLocalNoteIds.has(b.noteId),
      ),
      listItemBodies: pullPreview.listItemBodies.filter(
        (b) => !newerLocalListItemIds.has(b.itemId),
      ),
      contactBodies: pullPreview.contactBodies.filter(
        (b) => !newerLocalContactIds.has(b.contactId),
      ),
      noteImages: pullPreview.noteImages.filter((img) => {
        if (!img.id.startsWith(CONTACT_PHOTO_WIRE_PREFIX)) return true;
        const cid = img.id.slice(CONTACT_PHOTO_WIRE_PREFIX.length);
        return !newerLocalContactIds.has(cid);
      }),
      aiBodies: pullPreview.aiBodies.filter(
        (b) => !newerLocalAiChatIds.has(b.chatId),
      ),
      syncedKinds: pullPreview.syncedKinds,
    },
  };
}

export type { GistPayloadDiagnostics, GistPullDeltaSummary };
