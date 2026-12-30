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
import { hydrateWorkspaceForPortableExport } from "../lib/coverStore";
import {
  filterSettingsForPush,
  filterViewPrefsForPush,
  getSyncScopeMetadataForPush,
  type SyncScopeMetadata,
} from "../lib/syncScope";
import { stripHtmlToText } from "./noteMarkdown";
import type {
  AiChatBodyRecord,
  ContactBodyRecord,
  ContactRecord,
  Entry,
  GistPayloadDiagnostics,
  GistSectionManifestEntry,
  GistShardBreakdown,
  GistShardKind,
  GistShardManifestEntry,
  GistSyncConfig,
  GistSyncManifest,
  GistSyncManifestV3,
  GistWorkspaceSectionKey,
  KansoWorkspace,
  LibraryFolderOrderEntry,
  ListItem,
  ListItemBodyRecord,
  NoteBodyRecord,
} from "../types";
import { DEFAULT_STREAMER_TAB_LAYOUT } from "./streamerLocalLayout";
import {
  DEFAULT_STREAMER_MASTER_VOLUME,
  stripSlotToSyncDefaults,
} from "./streamerLocalAudio";
import { collectSyncedViewPreferences } from "./viewPreferences";

const SHARD_MAP_STORAGE_KEY = "kanso_gist_shard_map_v1";
const TARGET_TEXT_SHARD_RAW_BYTES = 450_000;
const TARGET_IMAGE_SHARD_RAW_BYTES = 350_000;
const MAX_COMPRESSED_B64_BYTES = 680_000;

export const WORKSPACE_SECTION_KEYS: GistWorkspaceSectionKey[] = [
  "core",
  "entries",
  "habits",
  "lists",
  "streamer",
  "aiMeta",
  "contacts",
  "finance",
  "languages",
  "dossier",
  "levelUp",
];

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

export interface KansoGistEnvelopeV3 {
  kansoFormat: "kanso-gist-v3";
  updatedAt: string;
  manifest: GistSyncManifestV3;
}

export interface KansoGistSectionEnvelopeV3 {
  kansoFormat: "kanso-gist-section-v3";
  section: GistWorkspaceSectionKey;
  encoding: "gzip+base64" | "utf8";
  updatedAt: string;
  payload: string;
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
  contactBodies?: ContactBodyRecord[];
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
  uploadedSectionCount: number;
  uploadedShardCount: number;
  deletedShardCount: number;
  skippedNoChanges?: boolean;
}

export interface GistPullValidBodyIds {
  noteIds: string[];
  listItemIds: string[];
  contactIds?: string[];
  imageIds: string[];
  aiChatIds: string[];
}

export interface GistPullDeltaSummary {
  isDelta: boolean;
  downloadedSections: number;
  totalSections: number;
  downloadedShards: number;
  totalShards: number;
  downloadedBytes: number;
}

export interface GistPullPreview {
  gistId: string;
  htmlUrl: string;
  remoteUpdatedAt: string;
  workspace: KansoWorkspace;
  noteBodies: NoteBodyRecord[];
  listItemBodies: ListItemBodyRecord[];
  contactBodies?: ContactBodyRecord[];
  noteImages: StoredNoteImage[];
  aiBodies: AiChatBodyRecord[];
  syncedKinds: {
    noteBodies: boolean;
    aiChats: boolean;
  };
  applyMode: "replace" | "delta";
  validBodyIds?: GistPullValidBodyIds;
  formatVersion: 1 | 2 | 3;
  isLegacyV1: boolean;
  deltaSummary: GistPullDeltaSummary;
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
  contactBodies?: ContactBodyRecord[];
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

export async function readStreamToUint8(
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

export async function computeTextSha256(text: string): Promise<string> {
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

export function stripAiTurnThinking(record: AiChatBodyRecord): AiChatBodyRecord {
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
// Canonical Section & Shard Serialization (Deterministic Hashing)
// ============================================================================

export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    const parts = value.map((item) =>
      item === undefined ? "null" : stableStringify(item),
    );
    return `[${parts.join(",")}]`;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort();
  const entries = keys.map(
    (k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`,
  );
  return `{${entries.join(",")}}`;
}

export function canonicalNoteBody(rec: NoteBodyRecord): NoteBodyRecord {
  return {
    noteId: rec.noteId,
    content: rec.content,
    searchText: rec.searchText,
    updatedAt: rec.updatedAt,
  };
}

export function canonicalListItemBody(rec: ListItemBodyRecord): ListItemBodyRecord {
  return {
    itemId: rec.itemId,
    content: rec.content,
    searchText: rec.searchText,
    updatedAt: rec.updatedAt,
  };
}

export function canonicalContactBody(rec: ContactBodyRecord): ContactBodyRecord {
  return {
    contactId: rec.contactId,
    bioHtml: rec.bioHtml,
    searchText: rec.searchText,
    updatedAt: rec.updatedAt,
  };
}

export function canonicalNoteImage(img: StoredNoteImage): StoredNoteImage {
  return {
    id: img.id,
    dataUrl: img.dataUrl,
    mimeType: img.mimeType,
    byteLength: img.byteLength,
    createdAt: img.createdAt,
  };
}

export interface WorkspaceSectionsDataMap {
  core: {
    version: number;
    settings: KansoWorkspace["settings"];
    viewPreferences: Record<string, string>;
    syncScopeMetadata?: SyncScopeMetadata;
    customTabs: NonNullable<KansoWorkspace["customTabs"]>;
    scratchpads: NonNullable<KansoWorkspace["scratchpads"]>;
    libraryFolderOrder?: Record<string, LibraryFolderOrderEntry>;
    libraryCategoryOrder?: Record<string, number>;
    libraryTagOrder?: string[];
  };
  entries: {
    entries: Entry[];
    noteNotebooks: NonNullable<KansoWorkspace["noteNotebooks"]>;
    noteSpaces?: NonNullable<KansoWorkspace["noteSpaces"]>;
  };
  habits: {
    habits: KansoWorkspace["habits"];
    habitLogs: NonNullable<KansoWorkspace["habitLogs"]>;
  };
  lists: {
    lists: KansoWorkspace["lists"];
    listItems: ListItem[];
    listSpaces?: NonNullable<KansoWorkspace["listSpaces"]>;
    listGroupPrefs?: KansoWorkspace["listGroupPrefs"];
  };
  streamer: {
    streams: KansoWorkspace["streams"];
    streamFolders: NonNullable<KansoWorkspace["streamFolders"]>;
    streamPlaylistFolders: NonNullable<KansoWorkspace["streamPlaylistFolders"]>;
    streamTopicIcons: NonNullable<KansoWorkspace["streamTopicIcons"]>;
    streamTopicOrder: NonNullable<KansoWorkspace["streamTopicOrder"]>;
    streamChannels: NonNullable<KansoWorkspace["streamChannels"]>;
    streamPresets: KansoWorkspace["streamPresets"];
    streamerState: KansoWorkspace["streamerState"];
  };
  aiMeta: {
    aiChats: NonNullable<KansoWorkspace["aiChats"]>;
    aiChatFolders: NonNullable<KansoWorkspace["aiChatFolders"]>;
  };
  contacts: {
    contacts: NonNullable<KansoWorkspace["contacts"]>;
    contactCircles: NonNullable<KansoWorkspace["contactCircles"]>;
  };
  finance: {
    financeAccounts: NonNullable<KansoWorkspace["financeAccounts"]>;
    financeCategories: NonNullable<KansoWorkspace["financeCategories"]>;
    financeTransactions: NonNullable<KansoWorkspace["financeTransactions"]>;
    financeSubscriptions: NonNullable<KansoWorkspace["financeSubscriptions"]>;
    financeSettings: KansoWorkspace["financeSettings"] | null;
  };
  languages: {
    languages: NonNullable<KansoWorkspace["languages"]>;
    languageDecks: NonNullable<KansoWorkspace["languageDecks"]>;
    languageItems: NonNullable<KansoWorkspace["languageItems"]>;
    languageDailyStats: NonNullable<KansoWorkspace["languageDailyStats"]>;
    languageActiveId: string | null;
  };
  dossier?: {
    dossierBio?: KansoWorkspace["dossierBio"];
    dossierFolders?: NonNullable<KansoWorkspace["dossierFolders"]>;
    dossierResumes?: NonNullable<KansoWorkspace["dossierResumes"]>;
  };
  levelUp?: {
    levelUpResources?: NonNullable<KansoWorkspace["levelUpResources"]>;
    levelUpSkills?: NonNullable<KansoWorkspace["levelUpSkills"]>;
    levelUpConfig?: KansoWorkspace["levelUpConfig"];
    levelUpCompass?: KansoWorkspace["levelUpCompass"];
  };
}

export function buildWorkspaceSectionsData(params: {
  workspace: KansoWorkspace;
  slimEntries: Entry[];
  slimListItems: ListItem[];
  slimContacts?: ContactRecord[];
  viewPreferences: Record<string, string>;
}): WorkspaceSectionsDataMap {
  const { workspace, slimEntries, slimListItems, slimContacts, viewPreferences } = params;
  const sanitizedStreamPresets = Array.isArray(workspace.streamPresets)
    ? workspace.streamPresets.map((preset) => ({
        ...preset,
        ...DEFAULT_STREAMER_TAB_LAYOUT,
        masterVolume: DEFAULT_STREAMER_MASTER_VOLUME,
        ...(Array.isArray(preset.slots)
          ? { slots: preset.slots.map(stripSlotToSyncDefaults) }
          : {}),
      }))
    : [];
  const sanitizedStreamerState = workspace.streamerState
    ? {
        ...workspace.streamerState,
        ...DEFAULT_STREAMER_TAB_LAYOUT,
        masterVolume: DEFAULT_STREAMER_MASTER_VOLUME,
        sidebarOpen: true,
        openPresetIds: [],
        activeTabKey: null,
        activePresetId: null,
        scratchTabOpen: false,
        ...(Array.isArray(workspace.streamerState.activeSlots)
          ? {
              activeSlots: workspace.streamerState.activeSlots.map(
                stripSlotToSyncDefaults,
              ),
            }
          : {}),
      }
    : workspace.streamerState;

  const syncedSettings = workspace.settings
    ? filterSettingsForPush(workspace.settings)
    : workspace.settings;

  const syncedViewPreferences = filterViewPrefsForPush(viewPreferences);
  const syncScopeMetadata = getSyncScopeMetadataForPush();

  const syncedFolderOrder: Record<string, LibraryFolderOrderEntry> = {
    ...(workspace.libraryFolderOrder ?? {}),
  };
  for (const folder of workspace.libraryFolders ?? []) {
    if (
      typeof folder.sortOrder === "number" &&
      Number.isFinite(folder.sortOrder)
    ) {
      syncedFolderOrder[folder.id] = {
        sortOrder: folder.sortOrder,
        parentId: folder.parentId ?? null,
      };
    }
  }

  const syncedCategoryOrder: Record<string, number> = {
    ...(workspace.libraryCategoryOrder ?? {}),
  };
  for (const cat of workspace.libraryCategories ?? []) {
    if (typeof cat.sortOrder === "number" && Number.isFinite(cat.sortOrder)) {
      syncedCategoryOrder[cat.id] = cat.sortOrder;
    }
  }

  return {
    core: {
      version: workspace.version ?? 3,
      settings: syncedSettings,
      viewPreferences: syncedViewPreferences,
      ...(syncScopeMetadata ? { syncScopeMetadata } : {}),
      customTabs: workspace.customTabs ?? [],
      scratchpads: workspace.scratchpads ?? [],
      libraryFolderOrder: syncedFolderOrder,
      libraryCategoryOrder: syncedCategoryOrder,
      libraryTagOrder: Array.isArray(workspace.libraryTagOrder)
        ? workspace.libraryTagOrder
        : [],
    },
    entries: {
      entries: slimEntries,
      noteNotebooks: workspace.noteNotebooks ?? [],
      noteSpaces: workspace.noteSpaces ?? [],
    },
    habits: {
      habits: workspace.habits ?? [],
      habitLogs: workspace.habitLogs ?? [],
    },
    lists: {
      lists: workspace.lists ?? [],
      listItems: slimListItems,
      listSpaces: workspace.listSpaces ?? [],
      listGroupPrefs: workspace.listGroupPrefs ?? {},
    },
    streamer: {
      streams: workspace.streams ?? [],
      streamFolders: workspace.streamFolders ?? [],
      streamPlaylistFolders: workspace.streamPlaylistFolders ?? [],
      streamTopicIcons: workspace.streamTopicIcons ?? {},
      streamTopicOrder: workspace.streamTopicOrder ?? [],
      streamChannels: workspace.streamChannels ?? {},
      streamPresets: sanitizedStreamPresets,
      streamerState: sanitizedStreamerState,
    },
    aiMeta: {
      aiChats: workspace.aiChats ?? [],
      aiChatFolders: workspace.aiChatFolders ?? [],
    },
    contacts: {
      contacts: slimContacts ?? workspace.contacts ?? [],
      contactCircles: workspace.contactCircles ?? [],
    },
    finance: {
      financeAccounts: workspace.financeAccounts ?? [],
      financeCategories: workspace.financeCategories ?? [],
      financeTransactions: workspace.financeTransactions ?? [],
      financeSubscriptions: workspace.financeSubscriptions ?? [],
      financeSettings: workspace.financeSettings ?? null,
    },
    languages: {
      languages: workspace.languages ?? [],
      languageDecks: workspace.languageDecks ?? [],
      languageItems: workspace.languageItems ?? [],
      languageDailyStats: workspace.languageDailyStats ?? [],
      languageActiveId: workspace.languageActiveId ?? null,
    },
    dossier: {
      dossierBio: workspace.dossierBio,
      dossierFolders: workspace.dossierFolders ?? [],
      dossierResumes: workspace.dossierResumes ?? [],
    },
    levelUp: {
      levelUpResources: workspace.levelUpResources ?? [],
      levelUpSkills: workspace.levelUpSkills ?? [],
      levelUpConfig: workspace.levelUpConfig,
      levelUpCompass: workspace.levelUpCompass,
    },
  };
}

export function buildLocalSlimWorkspaceSlices(workspace: KansoWorkspace): {
  slimEntries: Entry[];
  slimListItems: ListItem[];
  slimContacts: ContactRecord[];
} {
  const slimEntries = workspace.entries.map((entry) => {
    const inlineHtml = entry.content || "";
    const isExt =
      Boolean(entry.bodyExternalized) ||
      shouldExternalizeEntryBody(entry.type, inlineHtml);
    if (isExt && inlineHtml.length > 0) {
      const derived = computeEntryDerivedFields(inlineHtml);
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
    return entry;
  });

  const slimListItems = workspace.listItems.map((item) => {
    const inlineHtml = item.content || "";
    const isExt =
      Boolean(item.bodyExternalized) ||
      shouldExternalizeListItemBody(inlineHtml);
    if (isExt && inlineHtml.length > 0) {
      const derived = computeListItemDerivedFields(inlineHtml);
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

  const slimContacts = (workspace.contacts ?? []).map((contact) => {
    const inlineBio = contact.bioHtml || "";
    const isExt =
      Boolean(contact.bodyExternalized) ||
      shouldExternalizeContactBio(inlineBio);
    if (isExt && inlineBio.length > 0) {
      const derived = computeContactBioDerivedFields(inlineBio);
      return {
        ...contact,
        bioHtml: "",
        bodyExternalized: true,
        bioPreview: contact.bioPreview ?? derived.bioPreview,
        bioWordCount: contact.bioWordCount ?? derived.bioWordCount,
      };
    }
    return contact;
  });

  return { slimEntries, slimListItems, slimContacts };
}

export function assembleWorkspaceFromSections(
  sections: WorkspaceSectionsDataMap,
  updatedAt: string,
): KansoWorkspace {
  return {
    version: sections.core.version ?? 3,
    updatedAt,
    settings: sections.core.settings,
    viewPreferences: sections.core.viewPreferences,
    ...(sections.core.syncScopeMetadata
      ? { syncScopeMetadata: sections.core.syncScopeMetadata }
      : {}),
    customTabs: sections.core.customTabs ?? [],
    scratchpads: sections.core.scratchpads ?? [],
    entries: sections.entries.entries ?? [],
    noteNotebooks: sections.entries.noteNotebooks ?? [],
    noteSpaces: sections.entries.noteSpaces ?? [],
    habits: sections.habits.habits ?? [],
    habitLogs: sections.habits.habitLogs ?? [],
    lists: sections.lists.lists ?? [],
    listItems: sections.lists.listItems ?? [],
    listSpaces: sections.lists.listSpaces ?? [],
    listGroupPrefs: sections.lists.listGroupPrefs ?? {},
    streams: sections.streamer.streams ?? [],
    streamFolders: sections.streamer.streamFolders ?? [],
    streamPlaylistFolders: sections.streamer.streamPlaylistFolders ?? [],
    streamTopicIcons: sections.streamer.streamTopicIcons ?? {},
    streamTopicOrder: sections.streamer.streamTopicOrder ?? [],
    streamChannels: sections.streamer.streamChannels ?? {},
    streamPresets: sections.streamer.streamPresets ?? [],
    streamerState: sections.streamer.streamerState,
    aiChats: sections.aiMeta.aiChats ?? [],
    aiChatFolders: sections.aiMeta.aiChatFolders ?? [],
    contacts: sections.contacts.contacts ?? [],
    contactCircles: sections.contacts.contactCircles ?? [],
    financeAccounts: sections.finance.financeAccounts ?? [],
    financeCategories: sections.finance.financeCategories ?? [],
    financeTransactions: sections.finance.financeTransactions ?? [],
    financeSubscriptions: sections.finance.financeSubscriptions ?? [],
    financeSettings: sections.finance.financeSettings ?? undefined,
    languages: sections.languages?.languages ?? [],
    languageDecks: sections.languages?.languageDecks ?? [],
    languageItems: sections.languages?.languageItems ?? [],
    languageDailyStats: sections.languages?.languageDailyStats ?? [],
    languageActiveId: sections.languages?.languageActiveId ?? null,
    dossierBio: sections.dossier?.dossierBio,
    dossierFolders: sections.dossier?.dossierFolders ?? [],
    dossierResumes: sections.dossier?.dossierResumes ?? [],
    ...(sections.levelUp
      ? {
          levelUpResources: sections.levelUp.levelUpResources ?? [],
          levelUpSkills: sections.levelUp.levelUpSkills ?? [],
          levelUpConfig: sections.levelUp.levelUpConfig,
          levelUpCompass: sections.levelUp.levelUpCompass,
        }
      : {}),
    books: [],
    libraryFolders: [],
    libraryCategories: [],
    libraryFolderOrder: sections.core.libraryFolderOrder ?? {},
    libraryCategoryOrder: sections.core.libraryCategoryOrder ?? {},
    libraryTagOrder: sections.core.libraryTagOrder ?? [],
    libraryViewFolders: [],
    bookBookmarks: [],
    bookHighlights: [],
    audioTracks: [],
    audioFolders: [],
    audioPlaylists: [],
    audioMixPresets: [],
    audioState: undefined,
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

interface BuiltSectionFile {
  section: GistWorkspaceSectionKey;
  filename: string;
  content: string;
  manifestEntry: GistSectionManifestEntry;
}

interface BuiltGistBundle {
  mainFilename: string;
  mainContent: string;
  manifest: GistSyncManifestV3;
  sections: BuiltSectionFile[];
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

  // Collect note/entry/contact bodies + slim entries/contacts for workspace payload
  type NoteShardItem =
    | { kind: "note"; record: NoteBodyRecord }
    | { kind: "listItem"; record: ListItemBodyRecord }
    | { kind: "contact"; record: ContactBodyRecord };

  const noteShardPackItems: PackableItem<NoteShardItem>[] = [];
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

  const slimContacts = (workspace.contacts ?? []).map((contact) => {
    const inlineBio = contact.bioHtml || "";
    const dbRec = existingContactBodiesMap.get(contact.id);
    const effectiveHtml =
      inlineBio.length > 0 ? inlineBio : dbRec?.bioHtml || "";
    const isExt =
      Boolean(contact.bodyExternalized) ||
      shouldExternalizeContactBio(effectiveHtml);

    if (isExt) {
      const derived = computeContactBioDerivedFields(effectiveHtml);
      if (syncNoteBodies && effectiveHtml.length > 0) {
        collectImagesFromHtml(effectiveHtml);
        const rec = canonicalContactBody({
          contactId: contact.id,
          bioHtml: effectiveHtml,
          searchText: dbRec?.searchText ?? derived.searchText,
          updatedAt:
            dbRec?.updatedAt ||
            contact.updatedAt ||
            contact.createdAt ||
            updatedAt,
        });
        noteShardPackItems.push({
          key: `contact:${contact.id}`,
          id: `contact:${contact.id}`,
          rawBytes: new TextEncoder().encode(JSON.stringify(rec)).byteLength,
          data: { kind: "contact", record: rec },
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

    const photoWireId = `${CONTACT_PHOTO_WIRE_PREFIX}${contact.id}`;
    if (syncNoteBodies && existingImagesMap.has(photoWireId)) {
      referencedImageIds.add(photoWireId);
    }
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

  // Image items referenced by synced notes / list items
  const imagePackItems: PackableItem<StoredNoteImage>[] = [];
  if (syncNoteBodies) {
    for (const imgId of Array.from(referencedImageIds).sort()) {
      const img = existingImagesMap.get(imgId);
      if (!img) continue;
      const canonicalImg = canonicalNoteImage(img);
      imagePackItems.push({
        key: canonicalImg.id,
        id: canonicalImg.id,
        rawBytes: new TextEncoder().encode(JSON.stringify(canonicalImg))
          .byteLength,
        data: canonicalImg,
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

  // Build workspace domain sections + heavy content shards in parallel
  const sectionsMap = buildWorkspaceSectionsData({
    workspace,
    slimEntries,
    slimListItems,
    slimContacts,
    viewPreferences: collectSyncedViewPreferences(),
  });

  const [sectionFiles, notesBuilt, imagesBuilt, aiBuilt] = await Promise.all([
    Promise.all(
      WORKSPACE_SECTION_KEYS.map(async (sectionKey): Promise<BuiltSectionFile> => {
        const rawJson = stableStringify(sectionsMap[sectionKey]);
        const [compressed, sha256] = await Promise.all([
          compressStringToBase64(rawJson),
          computeTextSha256(rawJson),
        ]);
        const filename = `${prefix}.ws-${sectionKey}.json`;
        const secEnvelope: KansoGistSectionEnvelopeV3 = {
          kansoFormat: "kanso-gist-section-v3",
          section: sectionKey,
          encoding: compressed.encoding,
          updatedAt,
          payload: compressed.payload,
        };
        const content = JSON.stringify(secEnvelope);
        return {
          section: sectionKey,
          filename,
          content,
          manifestEntry: {
            filename,
            section: sectionKey,
            sha256,
            uncompressedBytes: compressed.rawBytes,
            compressedBytes: content.length,
            updatedAt,
          },
        };
      }),
    ),
    buildEncodedShardFiles({
      kind: "notes",
      prefix,
      buckets: packedNotes.buckets,
      updatedAt,
      serializeBucket: (items) => {
        const noteBodies: NoteBodyRecord[] = [];
        const listItemBodies: ListItemBodyRecord[] = [];
        const contactBodies: ContactBodyRecord[] = [];
        for (const item of items) {
          if (item.data.kind === "note") noteBodies.push(item.data.record);
          else if (item.data.kind === "listItem")
            listItemBodies.push(item.data.record);
          else contactBodies.push(item.data.record);
        }
        const payload: NotesShardPayload =
          contactBodies.length > 0
            ? { noteBodies, listItemBodies, contactBodies }
            : { noteBodies, listItemBodies };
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

  const manifestSections = {} as Record<
    GistWorkspaceSectionKey,
    GistSectionManifestEntry
  >;
  let workspaceUncompressedBytes = 0;
  let workspaceSectionsCompressedBytes = 0;
  for (const s of sectionFiles) {
    manifestSections[s.section] = s.manifestEntry;
    workspaceUncompressedBytes += s.manifestEntry.uncompressedBytes;
    workspaceSectionsCompressedBytes += s.manifestEntry.compressedBytes;
  }

  const allShardFiles = [
    ...notesBuilt.files,
    ...imagesBuilt.files,
    ...aiBuilt.files,
  ];
  const manifestShards: Record<string, GistShardManifestEntry> = {};
  for (const s of allShardFiles) {
    manifestShards[s.filename] = s.manifestEntry;
  }

  const manifest: GistSyncManifestV3 = {
    version: 3,
    filenamePrefix: prefix,
    syncedKinds: {
      noteBodies: syncNoteBodies,
      aiChats: syncAiChats,
    },
    sections: manifestSections,
    shards: manifestShards,
  };

  const envelope: KansoGistEnvelopeV3 = {
    kansoFormat: "kanso-gist-v3",
    updatedAt,
    manifest,
  };
  const mainContent = JSON.stringify(envelope);

  const totalWorkspaceCompressedBytes =
    mainContent.length + workspaceSectionsCompressedBytes;
  const totalUncompressedBytes =
    workspaceUncompressedBytes +
    notesBuilt.breakdown.uncompressedBytes +
    imagesBuilt.breakdown.uncompressedBytes +
    aiBuilt.breakdown.uncompressedBytes;
  const totalCompressedBytes =
    totalWorkspaceCompressedBytes +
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
    sections: sectionFiles,
    shards: allShardFiles,
    updatedAt,
    diagnostics: {
      workspaceUncompressedBytes,
      workspaceCompressedBytes: totalWorkspaceCompressedBytes,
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

function isManagedSectionFilename(filename: string, prefix: string): boolean {
  const escaped = prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`^${escaped}\\.ws-[a-z0-9-]+\\.json$`, "i").test(
    filename,
  );
}

// ============================================================================
// Push & Pull (Incremental Section + Shard Diffing)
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
  let prevRemoteV3Manifest: GistSyncManifestV3 | null = null;
  let prevRemoteV2Manifest: GistSyncManifest | null = null;
  let remoteGistHtmlUrl = "";
  let remoteGistUpdatedAt = "";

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
        remoteGistHtmlUrl = inspectJson.html_url || "";
        remoteGistUpdatedAt = inspectJson.updated_at || "";
        const remoteFiles: Record<string, GitHubGistFileEntry> =
          inspectJson.files || {};
        existingRemoteFilenames = new Set(Object.keys(remoteFiles));
        const mainFile = remoteFiles[bundle.mainFilename];
        if (mainFile) {
          try {
            const rawMain = await readGitHubGistFileText(mainFile, token);
            const parsedMain = JSON.parse(rawMain) as
              | Partial<KansoGistEnvelopeV3>
              | Partial<KansoGistEnvelopeV2>;
            if (
              parsedMain?.kansoFormat === "kanso-gist-v3" &&
              parsedMain.manifest?.version === 3
            ) {
              prevRemoteV3Manifest = parsedMain.manifest;
            } else if (
              parsedMain?.kansoFormat === "kanso-gist-v2" &&
              parsedMain.manifest?.version === 2
            ) {
              prevRemoteV2Manifest = parsedMain.manifest;
            }
          } catch {
            // Ignore corrupt/legacy remote manifest; push all sections/shards cleanly
          }
        }
      }
    } catch {
      // Non-fatal; proceed to upload all sections and shards
    }
  }

  const prevRemoteShards =
    prevRemoteV3Manifest?.shards ?? prevRemoteV2Manifest?.shards ?? {};

  const filesPatch: Record<string, { content: string } | null> = {};

  // 1. Upload only changed or missing workspace sections
  let uploadedSectionCount = 0;
  const newSectionNameSet = new Set(bundle.sections.map((s) => s.filename));

  for (const secFile of bundle.sections) {
    const existsRemotely = existingRemoteFilenames.has(secFile.filename);
    const prevHash =
      prevRemoteV3Manifest?.sections?.[secFile.section]?.sha256;
    if (
      !options?.forceCompact &&
      existsRemotely &&
      prevHash &&
      prevHash === secFile.manifestEntry.sha256
    ) {
      continue;
    }
    filesPatch[secFile.filename] = { content: secFile.content };
    uploadedSectionCount += 1;
  }

  // 2. Upload only changed or missing content shards
  let uploadedShardCount = 0;
  const newShardNameSet = new Set(bundle.shards.map((s) => s.filename));

  for (const shard of bundle.shards) {
    const existsRemotely = existingRemoteFilenames.has(shard.filename);
    const prevHash = prevRemoteShards[shard.filename]?.sha256;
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

  // 3. Delete obsolete section & shard files no longer referenced by the manifest
  let deletedShardCount = 0;
  if (gistId) {
    const prefix = bundle.manifest.filenamePrefix;
    const candidateOldFiles = new Set<string>(Object.keys(prevRemoteShards));
    for (const sec of Object.values(prevRemoteV3Manifest?.sections ?? {})) {
      if (sec?.filename) candidateOldFiles.add(sec.filename);
    }
    for (const remoteName of existingRemoteFilenames) {
      if (
        isManagedShardFilename(remoteName, prefix) ||
        isManagedSectionFilename(remoteName, prefix)
      ) {
        candidateOldFiles.add(remoteName);
      }
    }
    for (const oldName of candidateOldFiles) {
      if (
        !newShardNameSet.has(oldName) &&
        !newSectionNameSet.has(oldName) &&
        existingRemoteFilenames.has(oldName)
      ) {
        filesPatch[oldName] = null;
        deletedShardCount += 1;
      }
    }
  }

  // Skip PATCH entirely if remote v3 Gist already matches every section & shard hash
  if (
    gistId &&
    !options?.forceCompact &&
    prevRemoteV3Manifest !== null &&
    uploadedSectionCount === 0 &&
    uploadedShardCount === 0 &&
    deletedShardCount === 0
  ) {
    return {
      gistId,
      htmlUrl: remoteGistHtmlUrl || `https://gist.github.com/${gistId}`,
      updatedAt: remoteGistUpdatedAt || bundle.updatedAt,
      createdNew: false,
      diagnostics: bundle.diagnostics,
      uploadedSectionCount: 0,
      uploadedShardCount: 0,
      deletedShardCount: 0,
      skippedNoChanges: true,
    };
  }

  // Include tiny manifest index file when creating or patching changes
  filesPatch[bundle.mainFilename] = {
    content: bundle.mainContent,
  };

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
    uploadedSectionCount,
    uploadedShardCount,
    deletedShardCount,
    skippedNoChanges: false,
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

function extractValidBodyIdsFromManifest(
  shards: Record<string, GistShardManifestEntry>,
): GistPullValidBodyIds {
  const noteIds: string[] = [];
  const listItemIds: string[] = [];
  const contactIds: string[] = [];
  const imageIds: string[] = [];
  const aiChatIds: string[] = [];

  for (const shardMeta of Object.values(shards)) {
    const ids = Array.isArray(shardMeta.itemIds) ? shardMeta.itemIds : [];
    if (shardMeta.kind === "notes") {
      for (const id of ids) {
        if (id.startsWith("note:")) noteIds.push(id.slice(5));
        else if (id.startsWith("li:")) listItemIds.push(id.slice(3));
        else if (id.startsWith("contact:")) contactIds.push(id.slice(8));
      }
    } else if (shardMeta.kind === "images") {
      for (const id of ids) {
        if (id) imageIds.push(id);
      }
    } else if (shardMeta.kind === "ai") {
      for (const id of ids) {
        if (id) aiChatIds.push(id);
      }
    }
  }

  return { noteIds, listItemIds, contactIds, imageIds, aiChatIds };
}

function summarizeShardCountsFromManifest(
  shardEntries: GistShardManifestEntry[],
): {
  noteBodiesCount: number;
  listItemBodiesCount: number;
  noteImagesCount: number;
  aiChatBodiesCount: number;
  notesBreakdown: GistShardBreakdown;
  imagesBreakdown: GistShardBreakdown;
  aiBreakdown: GistShardBreakdown;
} {
  let noteBodiesCount = 0;
  let listItemBodiesCount = 0;
  let noteImagesCount = 0;
  let aiChatBodiesCount = 0;

  const notesBreakdown = emptyBreakdown();
  const imagesBreakdown = emptyBreakdown();
  const aiBreakdown = emptyBreakdown();

  for (const shardMeta of shardEntries) {
    const ids = Array.isArray(shardMeta.itemIds) ? shardMeta.itemIds : [];
    const bd =
      shardMeta.kind === "notes"
        ? notesBreakdown
        : shardMeta.kind === "images"
          ? imagesBreakdown
          : aiBreakdown;
    bd.shardCount += 1;
    bd.itemCount += ids.length;
    bd.uncompressedBytes += shardMeta.uncompressedBytes || 0;
    bd.compressedBytes += shardMeta.compressedBytes || 0;

    if (shardMeta.kind === "notes") {
      for (const id of ids) {
        if (id.startsWith("note:")) noteBodiesCount += 1;
        else if (id.startsWith("li:")) listItemBodiesCount += 1;
      }
    } else if (shardMeta.kind === "images") {
      noteImagesCount += ids.length;
    } else if (shardMeta.kind === "ai") {
      aiChatBodiesCount += ids.length;
    }
  }

  return {
    noteBodiesCount,
    listItemBodiesCount,
    noteImagesCount,
    aiChatBodiesCount,
    notesBreakdown,
    imagesBreakdown,
    aiBreakdown,
  };
}

async function resolveChangedShardsOnly(params: {
  shardEntries: GistShardManifestEntry[];
  files: Record<string, GitHubGistFileEntry>;
  token: string;
}): Promise<{
  noteBodies: NoteBodyRecord[];
  listItemBodies: ListItemBodyRecord[];
  contactBodies: ContactBodyRecord[];
  noteImages: StoredNoteImage[];
  aiBodies: AiChatBodyRecord[];
  downloadedShardCount: number;
  downloadedShardBytes: number;
  warnings: string[];
}> {
  const { shardEntries, files, token } = params;
  const warnings: string[] = [];

  const hasNotesShards = shardEntries.some((s) => s.kind === "notes");
  const hasImagesShards = shardEntries.some((s) => s.kind === "images");
  const hasAiShards = shardEntries.some((s) => s.kind === "ai");

  const [
    localNotes,
    localListItems,
    localContacts,
    localImages,
    localContactPhotos,
    localAi,
  ] = await Promise.all([
    hasNotesShards ? noteBodiesDb.getAllBodies() : Promise.resolve([]),
    hasNotesShards ? listItemBodiesDb.getAllBodies() : Promise.resolve([]),
    hasNotesShards ? contactBodiesDb.getAllBodies() : Promise.resolve([]),
    hasImagesShards ? noteImageDb.listAllImages() : Promise.resolve([]),
    hasImagesShards ? contactPhotoDb.listAllRecords() : Promise.resolve([]),
    hasAiShards ? aiVaultDb.getAllBodies() : Promise.resolve([]),
  ]);

  const localNoteMap = new Map<string, NoteBodyRecord>();
  for (const r of localNotes) localNoteMap.set(r.noteId, r);
  const localListMap = new Map<string, ListItemBodyRecord>();
  for (const r of localListItems) localListMap.set(r.itemId, r);
  const localContactMap = new Map<string, ContactBodyRecord>();
  for (const r of localContacts) localContactMap.set(r.contactId, r);
  const localImgMap = new Map<string, StoredNoteImage>();
  for (const img of localImages) localImgMap.set(img.id, img);
  for (const photo of localContactPhotos) {
    const wireId = `${CONTACT_PHOTO_WIRE_PREFIX}${photo.contactId}`;
    localImgMap.set(wireId, {
      id: wireId,
      dataUrl: photo.dataUrl,
      mimeType: photo.dataUrl.startsWith("data:image/webp")
        ? "image/webp"
        : "image/jpeg",
      byteLength: photo.dataUrl.length,
      createdAt: photo.updatedAt || 0,
    });
  }
  const localAiMap = new Map<string, AiChatBodyRecord>();
  for (const c of localAi) localAiMap.set(c.chatId, c);

  const shardsToDownload: GistShardManifestEntry[] = [];

  for (const shardMeta of shardEntries) {
    if (!shardMeta.sha256 || !Array.isArray(shardMeta.itemIds)) {
      shardsToDownload.push(shardMeta);
      continue;
    }

    let matchedLocally = false;

    if (shardMeta.kind === "notes") {
      const noteBodies: NoteBodyRecord[] = [];
      const listItemBodies: ListItemBodyRecord[] = [];
      const contactBodies: ContactBodyRecord[] = [];
      let allPresent = true;
      for (const id of shardMeta.itemIds) {
        if (id.startsWith("note:")) {
          const rec = localNoteMap.get(id.slice(5));
          if (!rec) {
            allPresent = false;
            break;
          }
          noteBodies.push(canonicalNoteBody(rec));
        } else if (id.startsWith("li:")) {
          const rec = localListMap.get(id.slice(3));
          if (!rec) {
            allPresent = false;
            break;
          }
          listItemBodies.push(canonicalListItemBody(rec));
        } else if (id.startsWith("contact:")) {
          const rec = localContactMap.get(id.slice(8));
          if (!rec) {
            allPresent = false;
            break;
          }
          contactBodies.push(canonicalContactBody(rec));
        } else {
          allPresent = false;
          break;
        }
      }
      if (allPresent) {
        const localJson = JSON.stringify(
          contactBodies.length > 0
            ? { noteBodies, listItemBodies, contactBodies }
            : { noteBodies, listItemBodies },
        );
        const localHash = await computeTextSha256(localJson);
        matchedLocally = localHash === shardMeta.sha256;
      }
    } else if (shardMeta.kind === "images") {
      const images: StoredNoteImage[] = [];
      let allPresent = true;
      for (const id of shardMeta.itemIds) {
        const img = localImgMap.get(id);
        if (!img) {
          allPresent = false;
          break;
        }
        images.push(canonicalNoteImage(img));
      }
      if (allPresent) {
        const localJson = JSON.stringify({ images });
        const localHash = await computeTextSha256(localJson);
        matchedLocally = localHash === shardMeta.sha256;
      }
    } else if (shardMeta.kind === "ai") {
      const chats: AiChatBodyRecord[] = [];
      let allPresent = true;
      for (const id of shardMeta.itemIds) {
        const chat = localAiMap.get(id);
        if (!chat) {
          allPresent = false;
          break;
        }
        chats.push(stripAiTurnThinking(chat));
      }
      if (allPresent) {
        const localJson = JSON.stringify({ chats });
        const localHash = await computeTextSha256(localJson);
        matchedLocally = localHash === shardMeta.sha256;
      }
    }

    if (!matchedLocally) {
      shardsToDownload.push(shardMeta);
    }
  }

  const noteBodies: NoteBodyRecord[] = [];
  const listItemBodies: ListItemBodyRecord[] = [];
  const contactBodies: ContactBodyRecord[] = [];
  const noteImages: StoredNoteImage[] = [];
  const aiBodies: AiChatBodyRecord[] = [];
  let downloadedShardCount = 0;
  let downloadedShardBytes = 0;

  const tasks = shardsToDownload.map((shardMeta) => async () => {
    const fileObj = files[shardMeta.filename];
    if (!fileObj) {
      warnings.push(
        `Missing shard "${shardMeta.filename}" — affected bodies were left empty.`,
      );
      return;
    }
    try {
      const rawShardText = await readGitHubGistFileText(fileObj, token);
      downloadedShardCount += 1;
      downloadedShardBytes += rawShardText.length;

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

      if (shardMeta.kind === "notes") {
        const typed = payload as Partial<NotesShardPayload>;
        const nb = Array.isArray(typed.noteBodies) ? typed.noteBodies : [];
        const lb = Array.isArray(typed.listItemBodies)
          ? typed.listItemBodies
          : [];
        const cb = Array.isArray(typed.contactBodies)
          ? typed.contactBodies
          : [];
        noteBodies.push(...nb);
        listItemBodies.push(...lb);
        contactBodies.push(...cb);
      } else if (shardMeta.kind === "images") {
        const typed = payload as Partial<ImagesShardPayload>;
        const imgs = Array.isArray(typed.images) ? typed.images : [];
        noteImages.push(...imgs);
      } else if (shardMeta.kind === "ai") {
        const typed = payload as Partial<AiShardPayload>;
        const chats = Array.isArray(typed.chats) ? typed.chats : [];
        aiBodies.push(...chats);
      }
    } catch (err) {
      warnings.push(
        `Failed to decode shard "${shardMeta.filename}" (${
          err instanceof Error ? err.message : "corrupt data"
        }) — affected bodies were left empty.`,
      );
    }
  });

  if (tasks.length > 0) {
    await runWithConcurrency(tasks, 4);
  }

  return {
    noteBodies,
    listItemBodies,
    contactBodies,
    noteImages,
    aiBodies,
    downloadedShardCount,
    downloadedShardBytes,
    warnings,
  };
}

function persistPulledShardBucketMap(
  shardEntries: GistShardManifestEntry[],
): void {
  const pulledNotesAssign: Record<string, number> = {};
  const pulledImagesAssign: Record<string, number> = {};
  const pulledAiAssign: Record<string, number> = {};
  let nIdx = 0;
  let iIdx = 0;
  let aIdx = 0;
  for (const s of shardEntries) {
    const ids = Array.isArray(s.itemIds) ? s.itemIds : [];
    if (s.kind === "notes") {
      nIdx += 1;
      for (const id of ids) pulledNotesAssign[id] = nIdx;
    } else if (s.kind === "images") {
      iIdx += 1;
      for (const id of ids) pulledImagesAssign[id] = iIdx;
    } else if (s.kind === "ai") {
      aIdx += 1;
      for (const id of ids) pulledAiAssign[id] = aIdx;
    }
  }
  saveShardBucketMap({
    notes: pulledNotesAssign,
    images: pulledImagesAssign,
    ai: pulledAiAssign,
  });
}

export async function pullWorkspaceFromGist(
  config: GistSyncConfig,
  localWorkspace?: KansoWorkspace | null,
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

  // ==========================================================================
  // V3 Section-Sharded + Hash-Diffed Pull
  // ==========================================================================
  if (
    parsedRaw &&
    typeof parsedRaw === "object" &&
    (parsedRaw as Partial<KansoGistEnvelopeV3>).kansoFormat === "kanso-gist-v3"
  ) {
    const envelope = parsedRaw as KansoGistEnvelopeV3;
    const manifest = envelope.manifest;
    if (!manifest || manifest.version !== 3 || !manifest.sections) {
      throw new Error(`Invalid v3 Gist manifest inside "${filename}".`);
    }

    const remoteUpdatedAt =
      json.updated_at || envelope.updatedAt || new Date().toISOString();

    // Build canonical local section payloads when localWorkspace is available
    let localSections: WorkspaceSectionsDataMap | null = null;
    const localSectionHashes: Partial<Record<GistWorkspaceSectionKey, string>> =
      {};

    if (localWorkspace) {
      const { slimEntries, slimListItems } =
        buildLocalSlimWorkspaceSlices(localWorkspace);
      localSections = buildWorkspaceSectionsData({
        workspace: localWorkspace,
        slimEntries,
        slimListItems,
        viewPreferences: collectSyncedViewPreferences(),
      });
      await Promise.all(
        WORKSPACE_SECTION_KEYS.map(async (secKey) => {
          localSectionHashes[secKey] = await computeTextSha256(
            stableStringify(localSections![secKey]),
          );
        }),
      );
    }

    const resolvedSections = {} as WorkspaceSectionsDataMap;
    const sectionsToFetch: GistSectionManifestEntry[] = [];
    let workspaceUncompressedBytes = 0;
    let workspaceSectionsCompressedBytes = 0;

    for (const secKey of WORKSPACE_SECTION_KEYS) {
      const secMeta = manifest.sections[secKey];
      if (!secMeta) {
        if (localSections) {
          resolvedSections[secKey] = localSections[secKey] as never;
        }
        continue;
      }
      workspaceUncompressedBytes += secMeta.uncompressedBytes || 0;
      workspaceSectionsCompressedBytes += secMeta.compressedBytes || 0;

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

    let downloadedSectionCount = 0;
    let downloadedSectionBytes = 0;

    const sectionTasks = sectionsToFetch.map((secMeta) => async () => {
      const fileObj = files[secMeta.filename];
      if (!fileObj) {
        throw new Error(
          `Missing workspace section "${secMeta.filename}" in Gist.`,
        );
      }
      const rawSecText = await readGitHubGistFileText(fileObj, token);
      downloadedSectionCount += 1;
      downloadedSectionBytes += rawSecText.length;

      const secEnv = JSON.parse(
        rawSecText,
      ) as Partial<KansoGistSectionEnvelopeV3>;
      if (
        secEnv?.kansoFormat !== "kanso-gist-section-v3" ||
        typeof secEnv.payload !== "string"
      ) {
        throw new Error(
          `Invalid workspace section envelope in "${secMeta.filename}".`,
        );
      }
      const decodedJson = await decompressPayloadString(
        secEnv.encoding,
        secEnv.payload,
      );
      resolvedSections[secMeta.section] = JSON.parse(decodedJson);
    });

    const shardEntries = Object.values(manifest.shards || {});

    const [, shardResult] = await Promise.all([
      sectionTasks.length > 0
        ? runWithConcurrency(sectionTasks, 4)
        : Promise.resolve([]),
      resolveChangedShardsOnly({
        shardEntries,
        files,
        token,
      }),
    ]);

    const workspaceObj = assembleWorkspaceFromSections(
      resolvedSections,
      envelope.updatedAt || remoteUpdatedAt,
    );
    if (!validateWorkspacePayload(workspaceObj)) {
      throw new Error(
        "Reconstructed Gist workspace does not match a valid Kanso schema.",
      );
    }

    persistPulledShardBucketMap(shardEntries);

    const shardCounts = summarizeShardCountsFromManifest(shardEntries);
    const totalWorkspaceCompressedBytes =
      mainText.length + workspaceSectionsCompressedBytes;
    const totalUncompressedBytes =
      workspaceUncompressedBytes +
      shardCounts.notesBreakdown.uncompressedBytes +
      shardCounts.imagesBreakdown.uncompressedBytes +
      shardCounts.aiBreakdown.uncompressedBytes;
    const totalCompressedBytes =
      totalWorkspaceCompressedBytes +
      shardCounts.notesBreakdown.compressedBytes +
      shardCounts.imagesBreakdown.compressedBytes +
      shardCounts.aiBreakdown.compressedBytes;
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
      remoteUpdatedAt,
      workspace: workspaceObj,
      noteBodies: shardResult.noteBodies,
      listItemBodies: shardResult.listItemBodies,
      contactBodies: shardResult.contactBodies,
      noteImages: shardResult.noteImages,
      aiBodies: shardResult.aiBodies,
      syncedKinds: {
        noteBodies: manifest.syncedKinds?.noteBodies ?? true,
        aiChats: Boolean(manifest.syncedKinds?.aiChats),
      },
      applyMode: "delta",
      validBodyIds: extractValidBodyIdsFromManifest(manifest.shards || {}),
      formatVersion: 3,
      isLegacyV1: false,
      deltaSummary: {
        isDelta: true,
        downloadedSections: downloadedSectionCount,
        totalSections: WORKSPACE_SECTION_KEYS.length,
        downloadedShards: shardResult.downloadedShardCount,
        totalShards: shardEntries.length,
        downloadedBytes:
          mainText.length +
          downloadedSectionBytes +
          shardResult.downloadedShardBytes,
      },
      warnings: shardResult.warnings,
      diagnostics: {
        workspaceUncompressedBytes,
        workspaceCompressedBytes: totalWorkspaceCompressedBytes,
        notes: shardCounts.notesBreakdown,
        images: shardCounts.imagesBreakdown,
        ai: shardCounts.aiBreakdown,
        totalUncompressedBytes,
        totalCompressedBytes,
        savingsPercent,
        computedAt: new Date().toISOString(),
      },
      summary: {
        entries: workspaceObj.entries.length,
        notes: workspaceObj.entries.filter((e) => e.type === "note").length,
        noteBodies: shardCounts.noteBodiesCount,
        listItemBodies: shardCounts.listItemBodiesCount,
        noteImages: shardCounts.noteImagesCount,
        aiChats: Array.isArray(workspaceObj.aiChats)
          ? workspaceObj.aiChats.length
          : 0,
        aiChatBodies: shardCounts.aiChatBodiesCount,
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

  // ==========================================================================
  // V2 Compressed + Sharded Gist Envelope (with Delta Shard Pull!)
  // ==========================================================================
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

    const shardEntries = Object.values(manifest.shards || {});
    const shardResult = await resolveChangedShardsOnly({
      shardEntries,
      files,
      token,
    });

    persistPulledShardBucketMap(shardEntries);

    const shardCounts = summarizeShardCountsFromManifest(shardEntries);
    const totalUncompressedBytes =
      decodedMainJson.length +
      shardCounts.notesBreakdown.uncompressedBytes +
      shardCounts.imagesBreakdown.uncompressedBytes +
      shardCounts.aiBreakdown.uncompressedBytes;
    const totalCompressedBytes =
      mainText.length +
      shardCounts.notesBreakdown.compressedBytes +
      shardCounts.imagesBreakdown.compressedBytes +
      shardCounts.aiBreakdown.compressedBytes;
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
      noteBodies: shardResult.noteBodies,
      listItemBodies: shardResult.listItemBodies,
      contactBodies: shardResult.contactBodies,
      noteImages: shardResult.noteImages,
      aiBodies: shardResult.aiBodies,
      syncedKinds: {
        noteBodies: manifest.syncedKinds?.noteBodies ?? true,
        aiChats: Boolean(manifest.syncedKinds?.aiChats),
      },
      applyMode: "delta",
      validBodyIds: extractValidBodyIdsFromManifest(manifest.shards || {}),
      formatVersion: 2,
      isLegacyV1: false,
      deltaSummary: {
        isDelta: true,
        downloadedSections: 1,
        totalSections: 1,
        downloadedShards: shardResult.downloadedShardCount,
        totalShards: shardEntries.length,
        downloadedBytes: mainText.length + shardResult.downloadedShardBytes,
      },
      warnings: shardResult.warnings,
      diagnostics: {
        workspaceUncompressedBytes: decodedMainJson.length,
        workspaceCompressedBytes: mainText.length,
        notes: shardCounts.notesBreakdown,
        images: shardCounts.imagesBreakdown,
        ai: shardCounts.aiBreakdown,
        totalUncompressedBytes,
        totalCompressedBytes,
        savingsPercent,
        computedAt: new Date().toISOString(),
      },
      summary: {
        entries: workspaceObj.entries.length,
        notes: workspaceObj.entries.filter((e) => e.type === "note").length,
        noteBodies: shardCounts.noteBodiesCount,
        listItemBodies: shardCounts.listItemBodiesCount,
        noteImages: shardCounts.noteImagesCount,
        aiChats: Array.isArray(workspaceObj.aiChats)
          ? workspaceObj.aiChats.length
          : 0,
        aiChatBodies: shardCounts.aiChatBodiesCount,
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
    contactBodies: legacyBodies.contactBodies,
    noteImages: [],
    aiBodies: [],
    syncedKinds: {
      noteBodies: true,
      aiChats: false,
    },
    applyMode: "replace",
    formatVersion: 1,
    isLegacyV1: true,
    deltaSummary: {
      isDelta: false,
      downloadedSections: 1,
      totalSections: 1,
      downloadedShards: 0,
      totalShards: 0,
      downloadedBytes: rawBytes,
    },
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
  contactBodies: ContactBodyRecord[];
} {
  const noteBodies: NoteBodyRecord[] = [];
  const listItemBodies: ListItemBodyRecord[] = [];
  const contactBodies: ContactBodyRecord[] = [];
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

  const slimContacts = (ws.contacts ?? []).map((contact) => {
    const html = contact.bioHtml || "";
    if (!shouldExternalizeContactBio(html)) {
      return contact;
    }
    const derived = computeContactBioDerivedFields(html);
    contactBodies.push({
      contactId: contact.id,
      bioHtml: html,
      searchText: derived.searchText,
      updatedAt: contact.updatedAt || contact.createdAt || fallbackNow,
    });
    return {
      ...contact,
      bioHtml: "",
      bodyExternalized: true,
      bioPreview: contact.bioPreview ?? derived.bioPreview,
      bioWordCount: contact.bioWordCount ?? derived.bioWordCount,
    };
  });

  return {
    slimWorkspace: {
      ...ws,
      entries: slimEntries,
      listItems: slimListItems,
      contacts: slimContacts,
    },
    noteBodies,
    listItemBodies,
    contactBodies,
  };
}

// ============================================================================
// Self-Contained Local JSON Backup Export & Import Helpers
// ============================================================================

export async function downloadWorkspaceJson(
  workspace: KansoWorkspace,
): Promise<void> {
  const [
    hydratedWorkspace,
    noteBodies,
    listItemBodies,
    contactBodies,
    rawNoteImages,
    contactPhotos,
    aiBodies,
  ] = await Promise.all([
    hydrateWorkspaceForPortableExport(workspace),
    noteBodiesDb.getAllBodies(),
    listItemBodiesDb.getAllBodies(),
    contactBodiesDb.getAllBodies(),
    noteImageDb.listAllImages(),
    contactPhotoDb.listAllRecords(),
    aiVaultDb.getAllBodies(),
  ]);

  const noteImages: StoredNoteImage[] = [
    ...rawNoteImages,
    ...contactPhotos.map((photo) => ({
      id: `${CONTACT_PHOTO_WIRE_PREFIX}${photo.contactId}`,
      dataUrl: photo.dataUrl,
      mimeType: photo.dataUrl.startsWith("data:image/webp")
        ? "image/webp"
        : "image/jpeg",
      byteLength: photo.dataUrl.length,
      createdAt: photo.updatedAt || Date.now(),
    })),
  ];

  const payload = {
    ...hydratedWorkspace,
    viewPreferences: collectSyncedViewPreferences(),
    _kansoExportedBodies: {
      version: 1 as const,
      noteBodies,
      listItemBodies,
      contactBodies,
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
  contactBodies: ContactBodyRecord[];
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
    const contactBodies = Array.isArray(bundled.contactBodies)
      ? bundled.contactBodies
      : [];
    const noteImages = Array.isArray(bundled.noteImages)
      ? bundled.noteImages
      : [];
    const aiBodies = Array.isArray(bundled.aiBodies) ? bundled.aiBodies : [];

    // Also merge any inline legacy bodies if missing from bundled arrays
    const legacy = extractLegacyInlineBodies(workspaceClean);
    const noteIdSet = new Set(noteBodies.map((r) => r.noteId));
    const listIdSet = new Set(listItemBodies.map((r) => r.itemId));
    const contactIdSet = new Set(contactBodies.map((r) => r.contactId));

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
      contactBodies: [
        ...contactBodies,
        ...legacy.contactBodies.filter((r) => !contactIdSet.has(r.contactId)),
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
    contactBodies: legacy.contactBodies,
    noteImages: [],
    aiBodies: [],
    hasAiBodiesSection: false,
  };
}

export { stripHtmlToText };
