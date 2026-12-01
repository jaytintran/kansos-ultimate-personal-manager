import {
  aiVaultDb,
  computeSha256Hex,
  listItemBodiesDb,
  noteBodiesDb,
  noteImageDb,
  type StoredNoteImage,
} from "../lib/db";
import {
  computeEntryDerivedFields,
  computeListItemDerivedFields,
  extractReferencedNoteImageIds,
  shouldExternalizeEntryBody,
  shouldExternalizeListItemBody,
} from "../lib/bodyStore";
import { stripHtmlToText } from "./noteMarkdown";
import type {
  AiChatBodyRecord,
  Entry,
  GistPayloadDiagnostics,
  GistShardBreakdown,
  GistShardKind,
  GistShardManifestEntry,
  GistSyncConfig,
  GistSyncManifest,
  KansoWorkspace,
  ListItemBodyRecord,
  NoteBodyRecord,
} from "../types";
import { DEFAULT_STREAMER_TAB_LAYOUT } from "./streamerLocalLayout";
import { collectSyncedViewPreferences } from "./viewPreferences";

const SHARD_MAP_STORAGE_KEY = "kanso_gist_shard_map_v1";
const TARGET_TEXT_SHARD_RAW_BYTES = 450_000;
const TARGET_IMAGE_SHARD_RAW_BYTES = 350_000;
const MAX_COMPRESSED_B64_BYTES = 680_000;

export function isBookLinkedNote(entry: Entry): boolean {
  return entry.type === "note" && Boolean(entry.bookLink);
}

export function getGistFilenamePrefix(filename: string): string {
  const clean = (filename || "kanso-workspace.json").trim();
  const stripped = clean.replace(/\.json$/i, "");
  return stripped || "kanso-workspace";
}

export interface KansoGistEnvelopeV2 {
  kansoFormat: "kanso-gist-v2";
  encoding: "gzip+base64" | "utf8";
  updatedAt: string;
  payload: string;
  manifest: GistSyncManifest;
}

export interface KansoGistShardEnvelopeV2 {
  kansoFormat: "kanso-gist-shard-v2";
  kind: GistShardKind;
  encoding: "gzip+base64" | "utf8";
  updatedAt: string;
  payload: string;
}

interface NotesShardPayload {
  noteBodies: NoteBodyRecord[];
  listItemBodies: ListItemBodyRecord[];
}

interface ImagesShardPayload {
  images: StoredNoteImage[];
}

interface AiShardPayload {
  chats: AiChatBodyRecord[];
}

export interface GistPushResult {
  gistId: string;
  htmlUrl: string;
  updatedAt: string;
  createdNew: boolean;
  diagnostics: GistPayloadDiagnostics;
  uploadedShardCount: number;
  deletedShardCount: number;
}

export interface GistPullPreview {
  gistId: string;
  htmlUrl: string;
  remoteUpdatedAt: string;
  workspace: KansoWorkspace;
  noteBodies: NoteBodyRecord[];
  listItemBodies: ListItemBodyRecord[];
  noteImages: StoredNoteImage[];
  aiBodies: AiChatBodyRecord[];
  syncedKinds: {
    noteBodies: boolean;
    aiChats: boolean;
  };
  isLegacyV1: boolean;
  warnings: string[];
  diagnostics: GistPayloadDiagnostics;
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
    shardCount: number;
    compressedBytes: number;
    uncompressedBytes: number;
  };
}

export interface ExportedWorkspaceBodies {
  version: 1;
  noteBodies: NoteBodyRecord[];
  listItemBodies: ListItemBodyRecord[];
  noteImages: StoredNoteImage[];
  aiBodies: AiChatBodyRecord[];
}

export function validateWorkspacePayload(
  data: unknown,
): data is KansoWorkspace {
  if (!data || typeof data !== "object") return false;
  const obj = data as Record<string, unknown>;
  return (
    Array.isArray(obj.entries) &&
    Array.isArray(obj.habits) &&
    Array.isArray(obj.lists) &&
    Array.isArray(obj.listItems) &&
    typeof obj.settings === "object" &&
    obj.settings !== null
  );
}

// ============================================================================
// Compression (Native CompressionStream gzip + chunked Base64)
// ============================================================================

function uint8ToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  let binary = "";
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode.apply(null, Array.from(slice));
  }
  return btoa(binary);
}

function base64ToUint8(base64: string): Uint8Array {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function readStreamToUint8(
  stream: ReadableStream<Uint8Array>,
): Promise<Uint8Array> {
  const response = new Response(stream);
  const buf = await response.arrayBuffer();
  return new Uint8Array(buf);
}

export async function compressStringToBase64(text: string): Promise<{
  encoding: "gzip+base64" | "utf8";
  payload: string;
  rawBytes: number;
  encodedBytes: number;
}> {
  const encoder = new TextEncoder();
  const rawBytesArr = encoder.encode(text);
  const rawBytes = rawBytesArr.byteLength;

  if (typeof CompressionStream !== "undefined") {
    try {
      const cs = new CompressionStream("gzip");
      const readPromise = readStreamToUint8(cs.readable);
      const writer = cs.writable.getWriter();
      await writer.write(rawBytesArr);
      await writer.close();
      const compressed = await readPromise;
      const b64 = uint8ToBase64(compressed);
      return {
        encoding: "gzip+base64",
        payload: b64,
        rawBytes,
        encodedBytes: b64.length,
      };
    } catch {
      // Fallback below if gzip stream fails
    }
  }

  return {
    encoding: "utf8",
    payload: text,
    rawBytes,
    encodedBytes: rawBytes,
  };
}

export async function decompressPayloadString(
  encoding: string | undefined,
  payload: string,
): Promise<string> {
  if (encoding === "gzip+base64") {
    if (typeof DecompressionStream === "undefined") {
      throw new Error(
        "This browser does not support DecompressionStream ('gzip') required to read compressed Kanso Gists.",
      );
    }
    const bytes = base64ToUint8(payload);
    const ds = new DecompressionStream("gzip");
    const readPromise = readStreamToUint8(ds.readable);
    const writer = ds.writable.getWriter();
    const cleanBuf = new Uint8Array(bytes.byteLength);
    cleanBuf.set(bytes);
    await writer.write(cleanBuf);
    await writer.close();
    const outBytes = await readPromise;
    return new TextDecoder().decode(outBytes);
  }
  return payload;
}

async function computeTextSha256(text: string): Promise<string> {
  const buf = new TextEncoder().encode(text).buffer;
  return computeSha256Hex(buf);
}

// ============================================================================
// Persistent Shard Bucket Assignment Map
// ============================================================================

type ShardBucketMap = Record<GistShardKind, Record<string, number>>;

function loadShardBucketMap(): ShardBucketMap {
  const empty: ShardBucketMap = { notes: {}, images: {}, ai: {} };
  if (typeof localStorage === "undefined") return empty;
  try {
    const raw = localStorage.getItem(SHARD_MAP_STORAGE_KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as Partial<ShardBucketMap>;
    return {
      notes: parsed.notes && typeof parsed.notes === "object" ? parsed.notes : {},
      images:
        parsed.images && typeof parsed.images === "object" ? parsed.images : {},
      ai: parsed.ai && typeof parsed.ai === "object" ? parsed.ai : {},
    };
  } catch {
    return empty;
  }
}

function saveShardBucketMap(map: ShardBucketMap): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(SHARD_MAP_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Non-fatal
  }
}

export function clearShardBucketMap(): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.removeItem(SHARD_MAP_STORAGE_KEY);
  } catch {
    // Non-fatal
  }
}

interface PackableItem<T> {
  key: string;
  id: string;
  rawBytes: number;
  data: T;
}

function packIntoSizeBoundedBuckets<T>(
  items: PackableItem<T>[],
  previousAssignment: Record<string, number>,
  targetRawBytes: number,
  forceCompact: boolean,
): { buckets: PackableItem<T>[][]; nextAssignment: Record<string, number> } {
  if (items.length === 0) {
    return { buckets: [], nextAssignment: {} };
  }

  const bucketsMap = new Map<number, PackableItem<T>[]>();
  const bucketSizes = new Map<number, number>();
  const overflowBuckets: PackableItem<T>[][] = [];
  const remaining: PackableItem<T>[] = [];
  let maxBucketNum = 0;

  if (!forceCompact) {
    for (const item of items) {
      if (item.rawBytes > targetRawBytes) {
        overflowBuckets.push([item]);
        continue;
      }
      const prevIdx = previousAssignment[item.key];
      if (typeof prevIdx === "number" && prevIdx >= 1) {
        const currentSize = bucketSizes.get(prevIdx) ?? 0;
        if (currentSize + item.rawBytes <= targetRawBytes) {
          const list = bucketsMap.get(prevIdx) ?? [];
          list.push(item);
          bucketsMap.set(prevIdx, list);
          bucketSizes.set(prevIdx, currentSize + item.rawBytes);
          if (prevIdx > maxBucketNum) maxBucketNum = prevIdx;
          continue;
        }
      }
      remaining.push(item);
    }
  } else {
    for (const item of items) {
      if (item.rawBytes > targetRawBytes) {
        overflowBuckets.push([item]);
      } else {
        remaining.push(item);
      }
    }
  }

  // Sort new/overflow-eligible items stably by key for deterministic packing
  remaining.sort((a, b) => a.key.localeCompare(b.key));

  for (const item of remaining) {
    let placed = false;
    const sortedBucketKeys = Array.from(bucketsMap.keys()).sort((a, b) => a - b);
    for (const bIdx of sortedBucketKeys) {
      const currentSize = bucketSizes.get(bIdx) ?? 0;
      if (currentSize + item.rawBytes <= targetRawBytes) {
        bucketsMap.get(bIdx)!.push(item);
        bucketSizes.set(bIdx, currentSize + item.rawBytes);
        placed = true;
        break;
      }
    }
    if (!placed) {
      maxBucketNum += 1;
      bucketsMap.set(maxBucketNum, [item]);
      bucketSizes.set(maxBucketNum, item.rawBytes);
    }
  }

  const orderedBuckets: PackableItem<T>[][] = [];
  for (const bIdx of Array.from(bucketsMap.keys()).sort((a, b) => a - b)) {
    const list = bucketsMap.get(bIdx)!;
    if (list.length > 0) orderedBuckets.push(list);
  }
  for (const ov of overflowBuckets) {
    orderedBuckets.push(ov);
  }

  const nextAssignment: Record<string, number> = {};
  orderedBuckets.forEach((bucket, idx) => {
    const bucketNumber = idx + 1;
    for (const item of bucket) {
      nextAssignment[item.key] = bucketNumber;
    }
  });

  return { buckets: orderedBuckets, nextAssignment };
}

function stripAiTurnThinking(record: AiChatBodyRecord): AiChatBodyRecord {
  return {
    ...record,
    turns: (record.turns || []).map((turn) => {
      if (!("thinkingText" in turn) || turn.thinkingText === undefined) {
        return turn;
      }
      const { thinkingText: _omitted, ...rest } = turn;
      return rest;
    }),
  };
}

// ============================================================================
// Bundle Builder & Diagnostics
// ============================================================================

interface BuiltShardFile {
  filename: string;
  content: string;
  manifestEntry: GistShardManifestEntry;
}

interface BuiltGistBundle {
  mainFilename: string;
  mainContent: string;
  manifest: GistSyncManifest;
  shards: BuiltShardFile[];
  diagnostics: GistPayloadDiagnostics;
  updatedAt: string;
}

function emptyBreakdown(): GistShardBreakdown {
  return {
    shardCount: 0,
    uncompressedBytes: 0,
    compressedBytes: 0,
    itemCount: 0,
  };
}

async function buildEncodedShardFiles<T>(params: {
  kind: GistShardKind;
  prefix: string;
  buckets: PackableItem<T>[][];
  serializeBucket: (items: PackableItem<T>[]) => string;
  updatedAt: string;
}): Promise<{ files: BuiltShardFile[]; breakdown: GistShardBreakdown }> {
  const { kind, prefix, buckets, serializeBucket, updatedAt } = params;
  const files: BuiltShardFile[] = [];
  const breakdown = emptyBreakdown();

  // Split any multi-item bucket whose compressed Base64 exceeds MAX_COMPRESSED_B64_BYTES
  const finalBuckets: PackableItem<T>[][] = [];
  const queue = [...buckets];

  while (queue.length > 0) {
    const bucket = queue.shift()!;
    if (bucket.length === 0) continue;
    const json = serializeBucket(bucket);
    const compressed = await compressStringToBase64(json);

    if (
      compressed.encodedBytes > MAX_COMPRESSED_B64_BYTES &&
      bucket.length > 1
    ) {
      const mid = Math.ceil(bucket.length / 2);
      queue.unshift(bucket.slice(mid));
      queue.unshift(bucket.slice(0, mid));
      continue;
    }
    finalBuckets.push(bucket);
  }

  for (let i = 0; i < finalBuckets.length; i++) {
    const bucket = finalBuckets[i];
    const pad = String(i + 1).padStart(2, "0");
    const filename = `${prefix}.${kind}-${pad}.json`;
    const json = serializeBucket(bucket);
    const compressed = await compressStringToBase64(json);
    const sha256 = await computeTextSha256(json);

    const envelope: KansoGistShardEnvelopeV2 = {
      kansoFormat: "kanso-gist-shard-v2",
      kind,
      encoding: compressed.encoding,
      updatedAt,
      payload: compressed.payload,
    };
    const content = JSON.stringify(envelope);

    files.push({
      filename,
      content,
      manifestEntry: {
        filename,
        kind,
        sha256,
        itemIds: bucket.map((b) => b.id),
        uncompressedBytes: compressed.rawBytes,
        compressedBytes: content.length,
        updatedAt,
      },
    });

    breakdown.shardCount += 1;
    breakdown.itemCount += bucket.length;
    breakdown.uncompressedBytes += compressed.rawBytes;
    breakdown.compressedBytes += content.length;
  }

  return { files, breakdown };
}

export async function buildGistPayloadBundle(
  workspace: KansoWorkspace,
  config: GistSyncConfig,
  options?: { forceCompact?: boolean; persistShardMap?: boolean },
): Promise<BuiltGistBundle> {
  const mainFilename = (config.filename || "kanso-workspace.json").trim();
  const prefix = getGistFilenamePrefix(mainFilename);
  const syncNoteBodies = config.syncNoteBodies !== false;
  const syncAiChats = Boolean(config.syncAiChats);
  const forceCompact = Boolean(options?.forceCompact);
  const updatedAt = new Date().toISOString();

  const existingNoteBodiesMap = new Map<string, NoteBodyRecord>();
  const existingListBodiesMap = new Map<string, ListItemBodyRecord>();
  const existingImagesMap = new Map<string, StoredNoteImage>();
  let aiChatBodies: AiChatBodyRecord[] = [];

  if (syncNoteBodies) {
    const [noteBodies, listBodies, allImages] = await Promise.all([
      noteBodiesDb.getAllBodies(),
      listItemBodiesDb.getAllBodies(),
      noteImageDb.listAllImages(),
    ]);
    for (const r of noteBodies) existingNoteBodiesMap.set(r.noteId, r);
    for (const r of listBodies) existingListBodiesMap.set(r.itemId, r);
    for (const img of allImages) existingImagesMap.set(img.id, img);
  }

  if (syncAiChats) {
    aiChatBodies = await aiVaultDb.getAllBodies();
  }

  // Collect note/entry bodies + slim entries for main workspace payload
  type NoteShardItem =
    | { kind: "note"; record: NoteBodyRecord }
    | { kind: "listItem"; record: ListItemBodyRecord };

  const noteShardPackItems: PackableItem<NoteShardItem>[] = [];
  const referencedImageIds = new Set<string>();

  const collectImagesFromHtml = (html: string) => {
    for (const id of extractReferencedNoteImageIds(html)) {
      referencedImageIds.add(id);
    }
  };

  const slimEntries: Entry[] = workspace.entries.map((entry) => {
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
        const rec: NoteBodyRecord = {
          noteId: entry.id,
          content: effectiveHtml,
          searchText: dbRec?.searchText ?? derived.searchText,
          updatedAt:
            dbRec?.updatedAt || entry.updatedAt || entry.createdAt || updatedAt,
        };
        noteShardPackItems.push({
          key: `note:${entry.id}`,
          id: `note:${entry.id}`,
          rawBytes: new TextEncoder().encode(JSON.stringify(rec)).byteLength,
          data: { kind: "note", record: rec },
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
        const rec: ListItemBodyRecord = {
          itemId: item.id,
          content: effectiveHtml,
          searchText: dbRec?.searchText ?? derived.searchText,
          updatedAt:
            dbRec?.updatedAt || item.updatedAt || item.createdAt || updatedAt,
        };
        noteShardPackItems.push({
          key: `li:${item.id}`,
          id: `li:${item.id}`,
          rawBytes: new TextEncoder().encode(JSON.stringify(rec)).byteLength,
          data: { kind: "listItem", record: rec },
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

  // Image items referenced by synced notes / list items
  const imagePackItems: PackableItem<StoredNoteImage>[] = [];
  if (syncNoteBodies) {
    for (const imgId of Array.from(referencedImageIds).sort()) {
      const img = existingImagesMap.get(imgId);
      if (!img) continue;
      imagePackItems.push({
        key: img.id,
        id: img.id,
        rawBytes: new TextEncoder().encode(JSON.stringify(img)).byteLength,
        data: img,
      });
    }
  }

  // AI chat body items (thinkingText excluded & local-only)
  const validChatIds = new Set((workspace.aiChats ?? []).map((c) => c.id));
  const aiPackItems: PackableItem<AiChatBodyRecord>[] = [];
  if (syncAiChats) {
    for (const body of aiChatBodies) {
      if (!body?.chatId || !validChatIds.has(body.chatId)) continue;
      const sanitized = stripAiTurnThinking(body);
      aiPackItems.push({
        key: sanitized.chatId,
        id: sanitized.chatId,
        rawBytes: new TextEncoder().encode(JSON.stringify(sanitized)).byteLength,
        data: sanitized,
      });
    }
  }

  const prevMap = loadShardBucketMap();
  const packedNotes = packIntoSizeBoundedBuckets(
    noteShardPackItems,
    prevMap.notes,
    TARGET_TEXT_SHARD_RAW_BYTES,
    forceCompact,
  );
  const packedImages = packIntoSizeBoundedBuckets(
    imagePackItems,
    prevMap.images,
    TARGET_IMAGE_SHARD_RAW_BYTES,
    forceCompact,
  );
  const packedAi = packIntoSizeBoundedBuckets(
    aiPackItems,
    prevMap.ai,
    TARGET_TEXT_SHARD_RAW_BYTES,
    forceCompact,
  );

  if (options?.persistShardMap) {
    saveShardBucketMap({
      notes: syncNoteBodies ? packedNotes.nextAssignment : prevMap.notes,
      images: syncNoteBodies ? packedImages.nextAssignment : prevMap.images,
      ai: syncAiChats ? packedAi.nextAssignment : prevMap.ai,
    });
  }

  const [notesBuilt, imagesBuilt, aiBuilt] = await Promise.all([
    buildEncodedShardFiles({
      kind: "notes",
      prefix,
      buckets: packedNotes.buckets,
      updatedAt,
      serializeBucket: (items) => {
        const noteBodies: NoteBodyRecord[] = [];
        const listItemBodies: ListItemBodyRecord[] = [];
        for (const item of items) {
          if (item.data.kind === "note") noteBodies.push(item.data.record);
          else listItemBodies.push(item.data.record);
        }
        const payload: NotesShardPayload = { noteBodies, listItemBodies };
        return JSON.stringify(payload);
      },
    }),
    buildEncodedShardFiles({
      kind: "images",
      prefix,
      buckets: packedImages.buckets,
      updatedAt,
      serializeBucket: (items) => {
        const payload: ImagesShardPayload = {
          images: items.map((it) => it.data),
        };
        return JSON.stringify(payload);
      },
    }),
    buildEncodedShardFiles({
      kind: "ai",
      prefix,
      buckets: packedAi.buckets,
      updatedAt,
      serializeBucket: (items) => {
        const payload: AiShardPayload = {
          chats: items.map((it) => it.data),
        };
        return JSON.stringify(payload);
      },
    }),
  ]);

  const allShardFiles = [
    ...notesBuilt.files,
    ...imagesBuilt.files,
    ...aiBuilt.files,
  ];
  const manifestShards: Record<string, GistShardManifestEntry> = {};
  for (const s of allShardFiles) {
    manifestShards[s.filename] = s.manifestEntry;
  }

  const manifest: GistSyncManifest = {
    version: 2,
    filenamePrefix: prefix,
    syncedKinds: {
      noteBodies: syncNoteBodies,
      aiChats: syncAiChats,
    },
    shards: manifestShards,
  };

  // Library binaries/books/annotations and Audio stay device-local.
  // Book-linked notes ARE synced alongside standard notes.
  // Streamer per-tab card rendering layout (viewMode, layoutMode, customRows/Cols,
  // sizingMode, playerMode) also stays device-local so desktop and mobile stay independent.
  const sanitizedStreamPresets = Array.isArray(workspace.streamPresets)
    ? workspace.streamPresets.map((preset) => ({
        ...preset,
        ...DEFAULT_STREAMER_TAB_LAYOUT,
      }))
    : [];
  const sanitizedStreamerState = workspace.streamerState
    ? {
        ...workspace.streamerState,
        ...DEFAULT_STREAMER_TAB_LAYOUT,
      }
    : workspace.streamerState;

  const mainWorkspacePayload: KansoWorkspace = {
    ...workspace,
    entries: slimEntries,
    listItems: slimListItems,
    streamPresets: sanitizedStreamPresets,
    streamerState: sanitizedStreamerState,
    books: [],
    libraryFolders: [],
    libraryCategories: [],
    libraryViewFolders: [],
    bookBookmarks: [],
    bookHighlights: [],
    audioTracks: [],
    audioFolders: [],
    audioPlaylists: [],
    audioMixPresets: [],
    audioState: undefined,
    viewPreferences: collectSyncedViewPreferences(),
    updatedAt,
  };

  const mainRawJson = JSON.stringify(mainWorkspacePayload);
  const compressedMain = await compressStringToBase64(mainRawJson);
  const envelope: KansoGistEnvelopeV2 = {
    kansoFormat: "kanso-gist-v2",
    encoding: compressedMain.encoding,
    updatedAt,
    payload: compressedMain.payload,
    manifest,
  };
  const mainContent = JSON.stringify(envelope);

  const totalUncompressedBytes =
    compressedMain.rawBytes +
    notesBuilt.breakdown.uncompressedBytes +
    imagesBuilt.breakdown.uncompressedBytes +
    aiBuilt.breakdown.uncompressedBytes;
  const totalCompressedBytes =
    mainContent.length +
    notesBuilt.breakdown.compressedBytes +
    imagesBuilt.breakdown.compressedBytes +
    aiBuilt.breakdown.compressedBytes;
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
    mainFilename,
    mainContent,
    manifest,
    shards: allShardFiles,
    updatedAt,
    diagnostics: {
      workspaceUncompressedBytes: compressedMain.rawBytes,
      workspaceCompressedBytes: mainContent.length,
      notes: notesBuilt.breakdown,
      images: imagesBuilt.breakdown,
      ai: aiBuilt.breakdown,
      totalUncompressedBytes,
      totalCompressedBytes,
      savingsPercent,
      computedAt: updatedAt,
    },
  };
}

export async function computeGistPayloadDiagnostics(
  workspace: KansoWorkspace,
  config: GistSyncConfig,
): Promise<GistPayloadDiagnostics> {
  const bundle = await buildGistPayloadBundle(workspace, config, {
    persistShardMap: false,
  });
  return bundle.diagnostics;
}

// ============================================================================
// Gist API Helpers
// ============================================================================

interface GitHubGistFileEntry {
  content?: string;
  raw_url?: string;
  truncated?: boolean;
}

async function readGitHubGistFileText(
  file: GitHubGistFileEntry,
  token: string,
): Promise<string> {
  if (!file.truncated && typeof file.content === "string") {
    return file.content;
  }
  if (!file.raw_url) {
    return file.content || "";
  }
  const rawHeaders: HeadersInit = {};
  if (token.trim()) {
    rawHeaders.Authorization = `Bearer ${token.trim()}`;
  }
  const rawRes = await fetch(file.raw_url, {
    cache: "no-store",
    headers: rawHeaders,
  });
  if (!rawRes.ok) {
    throw new Error(`HTTP ${rawRes.status} downloading raw Gist file`);
  }
  return rawRes.text();
}

function isManagedShardFilename(filename: string, prefix: string): boolean {
  const escaped = prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`^${escaped}\\.(notes|images|ai)-\\d+\\.json$`, "i").test(
    filename,
  );
}

// ============================================================================
// Push & Pull
// ============================================================================

export async function pushWorkspaceToGist(
  workspace: KansoWorkspace,
  config: GistSyncConfig,
  options?: { forceCompact?: boolean },
): Promise<GistPushResult> {
  if (!navigator.onLine) {
    throw new Error(
      "You appear to be offline. Reconnect to push to GitHub Gist.",
    );
  }
  const token = config.token.trim();
  if (!token) {
    throw new Error(
      "Add a GitHub Personal Access Token (gist scope) before pushing.",
    );
  }

  const bundle = await buildGistPayloadBundle(workspace, config, {
    forceCompact: options?.forceCompact,
    persistShardMap: true,
  });

  const gistId = config.gistId.trim();
  const headers: HeadersInit = {
    Accept: "application/vnd.github+json",
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
    "X-GitHub-Api-Version": "2022-11-28",
  };

  let existingRemoteFilenames = new Set<string>();
  let prevRemoteManifest: GistSyncManifest | null = null;

  if (gistId) {
    try {
      const inspectRes = await fetch(
        `https://api.github.com/gists/${encodeURIComponent(gistId)}`,
        {
          method: "GET",
          cache: "no-store",
          headers: {
            Accept: "application/vnd.github+json",
            Authorization: `Bearer ${token}`,
            "X-GitHub-Api-Version": "2022-11-28",
          },
        },
      );
      if (inspectRes.ok) {
        const inspectJson = await inspectRes.json();
        const remoteFiles: Record<string, GitHubGistFileEntry> =
          inspectJson.files || {};
        existingRemoteFilenames = new Set(Object.keys(remoteFiles));
        const mainFile = remoteFiles[bundle.mainFilename];
        if (mainFile) {
          try {
            const rawMain = await readGitHubGistFileText(mainFile, token);
            const parsedMain = JSON.parse(rawMain) as Partial<KansoGistEnvelopeV2>;
            if (
              parsedMain?.kansoFormat === "kanso-gist-v2" &&
              parsedMain.manifest?.version === 2
            ) {
              prevRemoteManifest = parsedMain.manifest;
            }
          } catch {
            // Ignore corrupt/legacy remote manifest; push all shards cleanly
          }
        }
      }
    } catch {
      // Non-fatal; proceed to upload all shards
    }
  }

  const filesPatch: Record<string, { content: string } | null> = {
    [bundle.mainFilename]: {
      content: bundle.mainContent,
    },
  };

  let uploadedShardCount = 0;
  const newShardNameSet = new Set(bundle.shards.map((s) => s.filename));

  for (const shard of bundle.shards) {
    const existsRemotely = existingRemoteFilenames.has(shard.filename);
    const prevHash = prevRemoteManifest?.shards?.[shard.filename]?.sha256;
    if (
      !options?.forceCompact &&
      existsRemotely &&
      prevHash &&
      prevHash === shard.manifestEntry.sha256
    ) {
      continue;
    }
    filesPatch[shard.filename] = { content: shard.content };
    uploadedShardCount += 1;
  }

  // Delete obsolete shard files no longer referenced by the new manifest
  let deletedShardCount = 0;
  if (gistId) {
    const prefix = bundle.manifest.filenamePrefix;
    const candidateOldShards = new Set<string>(
      Object.keys(prevRemoteManifest?.shards ?? {}),
    );
    for (const remoteName of existingRemoteFilenames) {
      if (isManagedShardFilename(remoteName, prefix)) {
        candidateOldShards.add(remoteName);
      }
    }
    for (const oldName of candidateOldShards) {
      if (!newShardNameSet.has(oldName) && existingRemoteFilenames.has(oldName)) {
        filesPatch[oldName] = null;
        deletedShardCount += 1;
      }
    }
  }

  const body = {
    description: "Kanso — Personal Productivity Workspace Backup",
    public: false,
    files: filesPatch,
  };

  const url = gistId
    ? `https://api.github.com/gists/${encodeURIComponent(gistId)}`
    : "https://api.github.com/gists";

  const response = await fetch(url, {
    method: gistId ? "PATCH" : "POST",
    headers,
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    if (response.status === 401) {
      throw new Error(
        "GitHub rejected the token (401). Verify your PAT has the gist scope.",
      );
    }
    if (response.status === 404) {
      throw new Error(
        "Gist ID not found (404). Clear the Gist ID to create a new private Gist.",
      );
    }
    const errText = await response.text().catch(() => "");
    throw new Error(
      `GitHub Gist push failed (${response.status}). ${errText.slice(0, 120)}`,
    );
  }

  const json = await response.json();
  return {
    gistId: json.id,
    htmlUrl: json.html_url,
    updatedAt: json.updated_at || bundle.updatedAt,
    createdNew: !gistId,
    diagnostics: bundle.diagnostics,
    uploadedShardCount,
    deletedShardCount,
  };
}

export async function fetchRemoteGistUpdatedAt(
  config: GistSyncConfig,
): Promise<string | null> {
  if (!navigator.onLine) {
    throw new Error(
      "You appear to be offline. Reconnect to check GitHub Gist.",
    );
  }
  const token = config.token.trim();
  const gistId = config.gistId.trim();
  if (!gistId) return null;

  const headers: HeadersInit = {
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(
    `https://api.github.com/gists/${encodeURIComponent(gistId)}`,
    {
      method: "GET",
      cache: "no-store",
      headers,
    },
  );

  if (!response.ok) {
    if (response.status === 401) {
      throw new Error(
        "GitHub rejected the token (401). Verify your PAT has the gist scope.",
      );
    }
    if (response.status === 404) {
      throw new Error(
        "Gist ID not found (404). Clear the Gist ID to create a new private Gist.",
      );
    }
    throw new Error(`GitHub Gist check failed (${response.status}).`);
  }

  const json = await response.json();
  return typeof json?.updated_at === "string" ? json.updated_at : null;
}

async function runWithConcurrency<T>(
  tasks: (() => Promise<T>)[],
  concurrency = 4,
): Promise<T[]> {
  const results: T[] = new Array(tasks.length);
  let nextIdx = 0;

  const worker = async () => {
    while (nextIdx < tasks.length) {
      const idx = nextIdx++;
      results[idx] = await tasks[idx]();
    }
  };

  const count = Math.min(concurrency, tasks.length);
  await Promise.all(Array.from({ length: count }, () => worker()));
  return results;
}

export async function pullWorkspaceFromGist(
  config: GistSyncConfig,
): Promise<GistPullPreview> {
  if (!navigator.onLine) {
    throw new Error(
      "You appear to be offline. Reconnect to pull from GitHub Gist.",
    );
  }
  const gistId = config.gistId.trim();
  if (!gistId) {
    throw new Error("Enter a Gist ID to pull from GitHub Gist.");
  }

  const token = config.token.trim();
  const headers: HeadersInit = {
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(
    `https://api.github.com/gists/${encodeURIComponent(gistId)}`,
    {
      method: "GET",
      cache: "no-store",
      headers,
    },
  );

  if (!response.ok) {
    if (response.status === 401) {
      throw new Error(
        "Unauthorized (401). Check your GitHub Personal Access Token.",
      );
    }
    if (response.status === 404) {
      throw new Error(
        "Gist not found (404). Verify the Gist ID and token permissions.",
      );
    }
    throw new Error(`GitHub Gist pull failed (${response.status}).`);
  }

  const json = await response.json();
  const filename = (config.filename || "kanso-workspace.json").trim();
  const files: Record<string, GitHubGistFileEntry> = json.files || {};
  const fileEntries = Object.entries(files);
  const targetFile =
    files[filename] ||
    (fileEntries.length === 1 ? fileEntries[0][1] : undefined);

  if (!targetFile) {
    throw new Error(
      `Could not find "${filename}" inside the target Gist (${fileEntries.length} file(s) found).`,
    );
  }

  let mainText: string;
  try {
    mainText = await readGitHubGistFileText(targetFile, token);
  } catch (err) {
    throw new Error(
      `Failed to download full Gist payload (${err instanceof Error ? err.message : "network error"}).`,
    );
  }

  let parsedRaw: unknown;
  try {
    parsedRaw = JSON.parse(mainText);
  } catch {
    throw new Error(`Could not parse JSON inside "${filename}".`);
  }

  // Handle V2 Compressed + Sharded Gist Envelope
  if (
    parsedRaw &&
    typeof parsedRaw === "object" &&
    (parsedRaw as Partial<KansoGistEnvelopeV2>).kansoFormat === "kanso-gist-v2"
  ) {
    const envelope = parsedRaw as KansoGistEnvelopeV2;
    let decodedMainJson: string;
    try {
      decodedMainJson = await decompressPayloadString(
        envelope.encoding,
        envelope.payload,
      );
    } catch (err) {
      throw new Error(
        `Could not decompress "${filename}": ${err instanceof Error ? err.message : "corrupt gzip payload"}.`,
      );
    }

    let workspaceObj: unknown;
    try {
      workspaceObj = JSON.parse(decodedMainJson);
    } catch {
      throw new Error(`Could not parse decoded workspace JSON inside "${filename}".`);
    }

    if (!validateWorkspacePayload(workspaceObj)) {
      throw new Error("Gist file does not match a valid Kanso workspace schema.");
    }

    const manifest: GistSyncManifest = envelope.manifest ?? {
      version: 2,
      filenamePrefix: getGistFilenamePrefix(filename),
      syncedKinds: { noteBodies: true, aiChats: false },
      shards: {},
    };

    const noteBodies: NoteBodyRecord[] = [];
    const listItemBodies: ListItemBodyRecord[] = [];
    const noteImages: StoredNoteImage[] = [];
    const aiBodies: AiChatBodyRecord[] = [];
    const warnings: string[] = [];

    const notesBreakdown = emptyBreakdown();
    const imagesBreakdown = emptyBreakdown();
    const aiBreakdown = emptyBreakdown();

    const shardEntries = Object.values(manifest.shards || {});
    const tasks = shardEntries.map((shardMeta) => async () => {
      const fileObj = files[shardMeta.filename];
      if (!fileObj) {
        warnings.push(
          `Missing shard "${shardMeta.filename}" — affected bodies were left empty.`,
        );
        return;
      }
      try {
        const rawShardText = await readGitHubGistFileText(fileObj, token);
        const shardEnv = JSON.parse(
          rawShardText,
        ) as Partial<KansoGistShardEnvelopeV2>;
        if (
          shardEnv?.kansoFormat !== "kanso-gist-shard-v2" ||
          typeof shardEnv.payload !== "string"
        ) {
          warnings.push(
            `Invalid shard envelope in "${shardMeta.filename}" — affected bodies were left empty.`,
          );
          return;
        }
        const decodedShardJson = await decompressPayloadString(
          shardEnv.encoding,
          shardEnv.payload,
        );
        const payload = JSON.parse(decodedShardJson);

        const bd =
          shardMeta.kind === "notes"
            ? notesBreakdown
            : shardMeta.kind === "images"
              ? imagesBreakdown
              : aiBreakdown;
        bd.shardCount += 1;
        bd.uncompressedBytes +=
          shardMeta.uncompressedBytes || decodedShardJson.length;
        bd.compressedBytes += shardMeta.compressedBytes || rawShardText.length;

        if (shardMeta.kind === "notes") {
          const typed = payload as Partial<NotesShardPayload>;
          const nb = Array.isArray(typed.noteBodies) ? typed.noteBodies : [];
          const lb = Array.isArray(typed.listItemBodies)
            ? typed.listItemBodies
            : [];
          noteBodies.push(...nb);
          listItemBodies.push(...lb);
          bd.itemCount += nb.length + lb.length;
        } else if (shardMeta.kind === "images") {
          const typed = payload as Partial<ImagesShardPayload>;
          const imgs = Array.isArray(typed.images) ? typed.images : [];
          noteImages.push(...imgs);
          bd.itemCount += imgs.length;
        } else if (shardMeta.kind === "ai") {
          const typed = payload as Partial<AiShardPayload>;
          const chats = Array.isArray(typed.chats) ? typed.chats : [];
          aiBodies.push(...chats);
          bd.itemCount += chats.length;
        }
      } catch (err) {
        warnings.push(
          `Failed to decode shard "${shardMeta.filename}" (${
            err instanceof Error ? err.message : "corrupt data"
          }) — affected bodies were left empty.`,
        );
      }
    });

    await runWithConcurrency(tasks, 4);

    // Update local shard bucket assignment map to mirror pulled layout cleanly
    const pulledNotesAssign: Record<string, number> = {};
    const pulledImagesAssign: Record<string, number> = {};
    const pulledAiAssign: Record<string, number> = {};
    let nIdx = 0;
    let iIdx = 0;
    let aIdx = 0;
    for (const s of shardEntries) {
      if (s.kind === "notes") {
        nIdx += 1;
        for (const id of s.itemIds) pulledNotesAssign[id] = nIdx;
      } else if (s.kind === "images") {
        iIdx += 1;
        for (const id of s.itemIds) pulledImagesAssign[id] = iIdx;
      } else if (s.kind === "ai") {
        aIdx += 1;
        for (const id of s.itemIds) pulledAiAssign[id] = aIdx;
      }
    }
    saveShardBucketMap({
      notes: pulledNotesAssign,
      images: pulledImagesAssign,
      ai: pulledAiAssign,
    });

    const totalUncompressedBytes =
      decodedMainJson.length +
      notesBreakdown.uncompressedBytes +
      imagesBreakdown.uncompressedBytes +
      aiBreakdown.uncompressedBytes;
    const totalCompressedBytes =
      mainText.length +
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
      gistId: json.id,
      htmlUrl: json.html_url,
      remoteUpdatedAt:
        json.updated_at || workspaceObj.updatedAt || new Date().toISOString(),
      workspace: workspaceObj,
      noteBodies,
      listItemBodies,
      noteImages,
      aiBodies,
      syncedKinds: {
        noteBodies: manifest.syncedKinds?.noteBodies ?? true,
        aiChats: Boolean(manifest.syncedKinds?.aiChats),
      },
      isLegacyV1: false,
      warnings,
      diagnostics: {
        workspaceUncompressedBytes: decodedMainJson.length,
        workspaceCompressedBytes: mainText.length,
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
        noteBodies: noteBodies.length,
        listItemBodies: listItemBodies.length,
        noteImages: noteImages.length,
        aiChats: Array.isArray(workspaceObj.aiChats)
          ? workspaceObj.aiChats.length
          : 0,
        aiChatBodies: aiBodies.length,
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
        shardCount: shardEntries.length,
        compressedBytes: totalCompressedBytes,
        uncompressedBytes: totalUncompressedBytes,
      },
    };
  }

  // Legacy V1 Plain Single-File JSON Gist (backward compatible migration on pull)
  if (!validateWorkspacePayload(parsedRaw)) {
    throw new Error("Gist file does not match a valid Kanso workspace schema.");
  }

  const legacyBodies = extractLegacyInlineBodies(parsedRaw);
  const rawBytes = mainText.length;

  return {
    gistId: json.id,
    htmlUrl: json.html_url,
    remoteUpdatedAt:
      json.updated_at || parsedRaw.updatedAt || new Date().toISOString(),
    workspace: legacyBodies.slimWorkspace,
    noteBodies: legacyBodies.noteBodies,
    listItemBodies: legacyBodies.listItemBodies,
    noteImages: [],
    aiBodies: [],
    syncedKinds: {
      noteBodies: true,
      aiChats: false,
    },
    isLegacyV1: true,
    warnings: [],
    diagnostics: {
      workspaceUncompressedBytes: rawBytes,
      workspaceCompressedBytes: rawBytes,
      notes: emptyBreakdown(),
      images: emptyBreakdown(),
      ai: emptyBreakdown(),
      totalUncompressedBytes: rawBytes,
      totalCompressedBytes: rawBytes,
      savingsPercent: 0,
      computedAt: new Date().toISOString(),
    },
    summary: {
      entries: legacyBodies.slimWorkspace.entries.length,
      notes: legacyBodies.slimWorkspace.entries.filter((e) => e.type === "note")
        .length,
      noteBodies: legacyBodies.noteBodies.length,
      listItemBodies: legacyBodies.listItemBodies.length,
      noteImages: 0,
      aiChats: Array.isArray(parsedRaw.aiChats) ? parsedRaw.aiChats.length : 0,
      aiChatBodies: 0,
      habits: parsedRaw.habits.length,
      lists: parsedRaw.lists.length,
      listItems: parsedRaw.listItems.length,
      scratchpads: Array.isArray(parsedRaw.scratchpads)
        ? parsedRaw.scratchpads.length
        : 0,
      customTabs: Array.isArray(parsedRaw.customTabs)
        ? parsedRaw.customTabs.length
        : 0,
      books: 0,
      audioTracks: 0,
      streams: Array.isArray(parsedRaw.streams) ? parsedRaw.streams.length : 0,
      contacts: Array.isArray(parsedRaw.contacts) ? parsedRaw.contacts.length : 0,
      financeTransactions: Array.isArray(parsedRaw.financeTransactions)
        ? parsedRaw.financeTransactions.length
        : 0,
      languageItems: Array.isArray(parsedRaw.languageItems)
        ? parsedRaw.languageItems.length
        : 0,
      shardCount: 0,
      compressedBytes: rawBytes,
      uncompressedBytes: rawBytes,
    },
  };
}

export function extractLegacyInlineBodies(ws: KansoWorkspace): {
  slimWorkspace: KansoWorkspace;
  noteBodies: NoteBodyRecord[];
  listItemBodies: ListItemBodyRecord[];
} {
  const noteBodies: NoteBodyRecord[] = [];
  const listItemBodies: ListItemBodyRecord[] = [];
  const fallbackNow = new Date().toISOString();

  const slimEntries = ws.entries.map((entry) => {
    const html = entry.content || "";
    if (!shouldExternalizeEntryBody(entry.type, html)) {
      return entry;
    }
    const derived = computeEntryDerivedFields(html);
    if (html.length > 0) {
      noteBodies.push({
        noteId: entry.id,
        content: html,
        searchText: derived.searchText,
        updatedAt: entry.updatedAt || entry.createdAt || fallbackNow,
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
  });

  const slimListItems = ws.listItems.map((item) => {
    const html = item.content || "";
    if (!shouldExternalizeListItemBody(html)) {
      return item;
    }
    const derived = computeListItemDerivedFields(html);
    listItemBodies.push({
      itemId: item.id,
      content: html,
      searchText: derived.searchText,
      updatedAt: item.updatedAt || item.createdAt || fallbackNow,
    });
    return {
      ...item,
      content: "",
      bodyExternalized: true,
      contentPreview: item.contentPreview ?? derived.contentPreview,
      wordCount: item.wordCount ?? derived.wordCount,
    };
  });

  return {
    slimWorkspace: {
      ...ws,
      entries: slimEntries,
      listItems: slimListItems,
    },
    noteBodies,
    listItemBodies,
  };
}

// ============================================================================
// Self-Contained Local JSON Backup Export & Import Helpers
// ============================================================================

export async function downloadWorkspaceJson(
  workspace: KansoWorkspace,
): Promise<void> {
  const [noteBodies, listItemBodies, noteImages, aiBodies] = await Promise.all([
    noteBodiesDb.getAllBodies(),
    listItemBodiesDb.getAllBodies(),
    noteImageDb.listAllImages(),
    aiVaultDb.getAllBodies(),
  ]);

  const payload = {
    ...workspace,
    viewPreferences: collectSyncedViewPreferences(),
    _kansoExportedBodies: {
      version: 1 as const,
      noteBodies,
      listItemBodies,
      noteImages,
      aiBodies,
    } satisfies ExportedWorkspaceBodies,
  };

  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const stamp = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `kanso-backup-${stamp}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function extractImportedBackupBodies(parsed: unknown): {
  workspace: KansoWorkspace;
  noteBodies: NoteBodyRecord[];
  listItemBodies: ListItemBodyRecord[];
  noteImages: StoredNoteImage[];
  aiBodies: AiChatBodyRecord[];
  hasAiBodiesSection: boolean;
} {
  const raw = parsed as KansoWorkspace & {
    _kansoExportedBodies?: Partial<ExportedWorkspaceBodies>;
  };
  const { _kansoExportedBodies: bundled, ...workspaceClean } = raw;

  if (bundled && typeof bundled === "object") {
    const noteBodies = Array.isArray(bundled.noteBodies)
      ? bundled.noteBodies
      : [];
    const listItemBodies = Array.isArray(bundled.listItemBodies)
      ? bundled.listItemBodies
      : [];
    const noteImages = Array.isArray(bundled.noteImages)
      ? bundled.noteImages
      : [];
    const aiBodies = Array.isArray(bundled.aiBodies) ? bundled.aiBodies : [];

    // Also merge any inline legacy bodies if missing from bundled arrays
    const legacy = extractLegacyInlineBodies(workspaceClean);
    const noteIdSet = new Set(noteBodies.map((r) => r.noteId));
    const listIdSet = new Set(listItemBodies.map((r) => r.itemId));

    return {
      workspace: legacy.slimWorkspace,
      noteBodies: [
        ...noteBodies,
        ...legacy.noteBodies.filter((r) => !noteIdSet.has(r.noteId)),
      ],
      listItemBodies: [
        ...listItemBodies,
        ...legacy.listItemBodies.filter((r) => !listIdSet.has(r.itemId)),
      ],
      noteImages,
      aiBodies,
      hasAiBodiesSection: Array.isArray(bundled.aiBodies),
    };
  }

  const legacy = extractLegacyInlineBodies(workspaceClean);
  return {
    workspace: legacy.slimWorkspace,
    noteBodies: legacy.noteBodies,
    listItemBodies: legacy.listItemBodies,
    noteImages: [],
    aiBodies: [],
    hasAiBodiesSection: false,
  };
}

export { stripHtmlToText };
