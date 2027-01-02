import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  createEmptyWorkspace,
  createSeedWorkspace,
  DEFAULT_AUDIO_STATE,
  DEFAULT_CONTACT_CIRCLES,
  DEFAULT_FINANCE_CATEGORIES,
  DEFAULT_FINANCE_SETTINGS,
  DEFAULT_STREAMER_STATE,
} from "../data/seedData";
import { applyStreamAutoRules } from "../utils/streamAutoRules";
import {
  AiChatBodyRecord,
  AiChatFolder,
  AiChatRecord,
  AudioEqPreset,
  AutofocusBucket,
  AutofocusEntryType,
  AutofocusLogEntry,
  AutofocusPromotedTarget,
  AudioFolderRecord,
  AudioMixPreset,
  AudioMixSlot,
  AudioPlaylistRecord,
  AudioStudioState,
  AudioTrackRecord,
  BookBookmark,
  BookHighlight,
  BookNoteLink,
  BookRecord,
  ContactBodyRecord,
  ContactCircle,
  ContactRecord,
  CustomFocusTab,
  Entry,
  EntrySource,
  EntryType,
  EventAttendance,
  FinanceAccount,
  FinanceCategory,
  FinanceSettings,
  FinanceSubscription,
  FinanceTransaction,
  FocusBucket,
  GistSyncConfig,
  Habit,
  HabitLog,
  KansoWorkspace,
  LanguageDailyStat,
  LanguageDeck,
  LanguageItem,
  LanguageProfile,
  LanguageSrsRating,
  LibraryCategory,
  LibraryFolder,
  LibraryFolderOrderEntry,
  LibraryViewFolder,
  ListCollection,
  ListCollectionType,
  ListItem,
  ListItemBodyRecord,
  ListItemNoteLink,
  ListItemStatus,
  ListSpace,
  ListSpaceLayout,
  ListsScopeGroupPrefs,
  NoteBodyRecord,
  NoteNotebook,
  NoteSpace,
  NoteSpaceLayout,
  NoteStatus,
  R2WorkspaceManifest,
  R2WorkspaceSyncConfig,
  DossierBio,
  DossierFolder,
  DossierResume,
  LevelUpCompass,
  LevelUpConfig,
  LevelUpFamily,
  LevelUpResource,
  LevelUpSkillNode,
  ScratchpadCard,
  StackSlot,
  StreamChannelMeta,
  StreamFolder,
  StreamItem,
  StreamLayoutMode,
  StreamPlaylistFolder,
  StreamPreset,
  StreamViewMode,
  StreamerState,
  TaskSubtask,
  ToastMessage,
  WorkspaceSettings,
  WorkspaceSyncProvider,
} from "../types";
import {
  DEFAULT_LIST_COLOR,
  isReferenceList,
  migrateListCollections,
  normalizeListCollectionType,
} from "../lib/listSpaceUtils";
import { pruneBookVoicePreferences, pruneMissingBookVoicePreferences } from "../hooks/useVoicePreferences";
import {
  findDuplicateContact,
  getContactDisplayName,
  getDeterministicAvatarColor,
  getNextOccurrenceInfo,
  inferInverseRelation,
  mergeContactMissingFields,
} from "../lib/contactUtils";
import { normalizeTimelineDisplayMode } from "../lib/timelineDisplayModes";
import { normalizeIdentityKey } from "../utils/achievementEvidence";
import {
  aiVaultDb,
  audioCoverDb,
  audioDb,
  bookCoverDb,
  contactBodiesDb,
  contactPhotoDb,
  isIndexedDbAvailable,
  libraryDb,
  listCoverDb,
  listItemBodiesDb,
  noteBodiesDb,
  noteImageDb,
  type StoredNoteImage,
} from "../lib/db";
import { KansoLogo } from "../components/KansoLogo";
import {
  clearAllCoverCaches,
  deleteCachedAudioCover,
  deleteCachedBookCover,
  externalizeAudioCoverSync,
  externalizeBookCoverSync,
  isDataImageUrl,
  migrateInlineCoversToIndexedDb,
} from "../lib/coverStore";
import {
  applyBootThemeToDocument,
  applyPendingWorkspaceDelta,
  clearPendingWorkspaceDelta,
  loadCachedBootTheme,
  loadPendingWorkspaceDelta,
  saveCachedBootTheme,
  savePendingWorkspaceDelta,
} from "../lib/workspaceBootStorage";
import {
  applyPulledAiBodies,
  applyPulledContactBodies,
  applyPulledListItemBodies,
  applyPulledNoteBodies,
  applyPulledNoteImages,
  buildContentPreview,
  clearAllBodyCaches,
  computeContactBioDerivedFields,
  computeEntryDerivedFields,
  computeListItemDerivedFields,
  deleteCachedContactBody,
  deleteCachedListItemBody,
  deleteCachedNoteBody,
  getEffectiveEntryContent,
  migrateInlineBodiesToIndexedDb,
  resolveEntryContent,
  saveContactBody,
  saveListItemBody,
  saveNoteBody,
  shouldExternalizeContactBio,
  shouldExternalizeEntryBody,
  shouldExternalizeListItemBody,
  SYNC_BODY_DIRTY_EVENT,
  type SyncDirtyKind,
} from "../lib/bodyStore";
import {
  clampAutofocusPageSize,
  detectAutofocusPrefix,
  formatAutofocusPromotionHtml,
  formatDurationMinutesCompact,
  getAutofocusBucket,
  getSortedAutofocusEntries,
  isAutofocusDurationEligibleType,
  resolveAutofocusCompletedAt,
  resolveEntryCompletedAt,
  splitAutofocusAttribution,
  textToAutofocusHtml,
} from "../lib/autofocusUtils";
import {
  getTimelineCompletionTypes,
  resolveAutofocusParserRules,
  resolveTimelineParserRules,
} from "../lib/completionParserRules";
import {
  deleteAudioTracksFromR2,
  isAudioSyncConfigured,
  loadAudioSyncConfig,
  type AudioSyncSnapshotInput,
  type R2SyncedAudioTrackMeta,
} from "../lib/audioSync";
import {
  BOOK_SYNC_CONFIG_CHANGED_EVENT,
  deleteBooksFromR2,
  isBookSyncConfigured,
  loadBookSyncConfig,
  type BookSyncSnapshotInput,
} from "../lib/bookSync";
import { advanceSubscriptionDueDate } from "../lib/financeUtils";
import {
  compressCoverDataUrl,
  wouldCreateLibraryFolderCycle,
} from "../lib/formatters";
import { applySm2Review, createInitialSrsState } from "../lib/languageUtils";
import {
  cloneDossierSafe,
  createEmptyResumeSections,
  DEFAULT_DOSSIER_BIO,
  DEFAULT_RESUME_DISPLAY,
  DEFAULT_RESUME_FORMAT,
  dossierUid,
  normalizeDossierBio,
  normalizeDossierFolder,
  normalizeDossierResume,
} from "../lib/dossierUtils";
import {
  computeResourceProgress,
  createDefaultLevelUpConfig,
  createEmptyFamilyStarterSkills,
  createSeedLevelUpData,
  getAllLevelUpFamilies,
  getFamilySlotLimit,
  levelUpUid,
  migrateLevelUpResourceFamilies,
  normalizeLevelUpConfig,
  normalizeLevelUpResource,
  normalizeLevelUpSkill,
} from "../lib/levelUpUtils";
import {
  ARCHITECT_AI_SEED_PACK_ID,
  mergeArchitectAiSeedPack,
  type ApplySeedPackResult,
} from "../lib/architectSkillSeed";
import {
  getFamilySeedPackById,
  mergeFamilySeedPack,
  mergeMissingEmptyFamilySeedPacks,
} from "../lib/familySeeds";
import {
  createDefaultCompass,
  normalizeLevelUpCompass,
} from "../lib/compassUtils";
import { applyWorkspaceFonts, normalizeFontSettings } from "../lib/fonts";
import { normalizeLibraryWorkspaceData } from "../lib/migrateLibrary";
import {
  buildListTreeIndex,
  getDescendantListIds,
  wouldCreateListCycle,
} from "../lib/listTree";
import { sanitizeNavigationSettings } from "../lib/viewNavigation";
import {
  buildDateAtTime,
  formatTime,
  getEntryDayKey,
  getTodayKey,
  isVisibleOnTimeline,
  parseLocalDateKey,
  stripHtmlToText,
  toLocalDateKey,
} from "../utils/date";
import {
  releaseAndroidUri,
  useAndroidBackgroundState,
} from "../utils/androidSaf";
import { BACK_PRIORITY, useBackHandler } from "../utils/androidBackNav";
import {
  fetchRemoteGistUpdatedAt,
  type GistPullValidBodyIds,
  pullWorkspaceFromGist,
  pushWorkspaceToGist,
} from "../utils/gist";
import { formatSyncFailure, isDeviceOffline } from "../lib/syncErrors";
import {
  R2PushConflictModal,
  type R2ConflictAction,
} from "../components/R2PushConflictModal";
import {
  fetchRemoteR2UpdatedAt,
  inspectR2WorkspacePushConflict,
  mergeR2WorkspaceForPullThenPush,
  pullWorkspaceFromR2,
  pushWorkspaceToR2,
  type R2WorkspacePushConflictInfo,
} from "../utils/r2Sync";
import { syncNativeStatusBar } from "../utils/nativeStatusBar";
import { extractUrlFromListInput, parseNlpInput } from "../utils/nlp";
import { removeListItemBookLinks } from "../utils/listBookLinks";
import {
  buildListItemNoteLink,
  normalizeListItemNoteLinks,
} from "../utils/listItemLinks";
import {
  removeStreamerTabLocalLayout,
  resolveStreamerTabLocalLayout,
  seedStreamerLocalTabLayouts,
  setStreamerTabLocalLayout,
  type StreamerLocalTabLayout,
} from "../utils/streamerLocalLayout";
import {
  DEFAULT_STREAMER_MASTER_VOLUME,
  extractSlotAudioSettings,
  loadStreamerLocalAudioPrefs,
  loadStreamerLocalSidebarOpen,
  removeStreamerLocalSlotsForTab,
  resolveStreamerLocalMasterVolume,
  resolveStreamerLocalSlotAudio,
  seedStreamerLocalAudioPrefs,
  setStreamerLocalMasterVolume,
  setStreamerLocalSidebarOpen,
  setStreamerLocalSlotAudio,
  setStreamerLocalSlotsAudioBatch,
  stripSlotToSyncDefaults,
  type StreamerLocalAudioPrefs,
} from "../utils/streamerLocalAudio";
import {
  areStreamerLocalTabsEqual,
  EMPTY_STREAMER_LOCAL_TABS,
  isMobileStreamerDevice,
  loadStreamerLocalTabs,
  reconcileStreamerLocalTabs,
  saveStreamerLocalTabs,
  saveStreamerLocalTabsFromState,
  seedStreamerLocalTabs,
  type StreamerLocalTabsState,
} from "../utils/streamerLocalTabs";
import {
  applyIncomingSyncScopeMetadata,
  isSettingKeyLocalOnly,
  mergeSettingsOnPull,
  saveLastRemoteSettingsSnapshot,
} from "../lib/syncScope";
import { applySyncedViewPreferences } from "../utils/viewPreferences";

const STORAGE_WORKSPACE_KEY = "kanso_workspace_v1";
const STORAGE_GIST_KEY = "kanso_gist_config_v1";
const STORAGE_GIST_DIRTY_KEY = "kanso_gist_dirty_v1";
const STORAGE_SYNC_PROVIDER_KEY = "kanso_sync_provider_v1";
const STORAGE_R2_SYNC_KEY = "kanso_r2_sync_config_v1";
const AUDIO_METADATA_EDIT_KEYS = new Set<keyof AudioTrackRecord>([
  "title",
  "fileName",
  "artist",
  "album",
  "trackNumber",
  "year",
  "genre",
  "sourceUrl",
  "notes",
  "isFavorite",
  "folderId",
  "folderIds",
  "tags",
  "coverDataUrl",
  "coverPaletteIndex",
  "coverStyle",
  "sortOrder",
]);
const VIEW_PREFERENCE_STORAGE_KEYS = [
  "kanso_habits_view_mode_v1",
  "kanso_habits_range_v1",
  "kanso_notes_sort_v1",
  "kanso_notes_view_mode_v1",
  "kanso_ai_vault_prefs_v1",
  "kanso_lists_prefs_v1",
  "kanso_events_filters_v1",
  "kanso_library_studio_prefs_v1",
  "kanso_library_voice_prefs_v1",
  "kanso_streamer_vault_sort_v1",
  "kanso_audio_studio_prefs_v1",
  "kanso_contacts_prefs_v1",
  "kanso_finance_prefs_v1",
  "kanso_languages_prefs_v1",
  "kanso_dossier_prefs_v1",
] as const;

const DEFAULT_GIST_CONFIG: GistSyncConfig = {
  token: "",
  gistId: "",
  filename: "kanso-workspace.json",
  lastSyncedAt: null,
  lastRemoteUpdatedAt: null,
  lastDirection: null,
  autoPushEnabled: false,
  autoPushDelaySeconds: 30,
  autoPushIndicatorEnabled: true,
  autoPushIndicatorStyle: "push-button",
  autoPullEnabled: false,
  autoPullCheckMode: "resume-cooldown",
  autoPullCooldownSeconds: 15,
  autoPullIndicatorEnabled: true,
  autoPullIndicatorStyle: "pull-button",
  syncNoteBodies: true,
  syncAiChats: false,
};

const DEFAULT_R2_SYNC_CONFIG: R2WorkspaceSyncConfig = {
  lastSyncedAt: null,
  lastRemoteUpdatedAt: null,
  lastDirection: null,
  syncNoteBodies: true,
  syncAiChats: false,
};

function prepareEntryForState(entry: Entry, markDirty = true): Entry {
  if (!shouldExternalizeEntryBody(entry.type, entry.content)) {
    return entry;
  }
  const html = entry.content || "";
  if (html.length > 0) {
    const derived = computeEntryDerivedFields(html);
    void saveNoteBody(
      entry.id,
      html,
      entry.updatedAt || entry.createdAt,
      markDirty,
    );
    return {
      ...entry,
      content: "",
      bodyExternalized: true,
      contentPreview: derived.contentPreview,
      wordCount: derived.wordCount,
      wikilinkIds: derived.wikilinkIds,
      wikilinkTitles: derived.wikilinkTitles,
    };
  }
  if (!entry.bodyExternalized) {
    return {
      ...entry,
      content: "",
      bodyExternalized: true,
      contentPreview: entry.contentPreview ?? "",
      wordCount: entry.wordCount ?? 0,
      wikilinkIds: entry.wikilinkIds ?? [],
      wikilinkTitles: entry.wikilinkTitles ?? [],
    };
  }
  return entry;
}

export interface PulledBodiesPayload {
  noteBodies?: NoteBodyRecord[];
  listItemBodies?: ListItemBodyRecord[];
  contactBodies?: ContactBodyRecord[];
  noteImages?: StoredNoteImage[];
  aiBodies?: AiChatBodyRecord[];
  syncedKinds?: {
    noteBodies: boolean;
    aiChats: boolean;
  };
  applyMode?: "replace" | "delta";
  validBodyIds?: GistPullValidBodyIds;
  isLegacyV1?: boolean;
}

function loadInitialGistDirtyFlag(): boolean {
  try {
    return localStorage.getItem(STORAGE_GIST_DIRTY_KEY) === "1";
  } catch {
    return false;
  }
}

function persistGistDirtyFlag(dirty: boolean): void {
  try {
    if (dirty) {
      localStorage.setItem(STORAGE_GIST_DIRTY_KEY, "1");
    } else {
      localStorage.removeItem(STORAGE_GIST_DIRTY_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export function clampAutoPushDelaySeconds(seconds?: number): number {
  if (typeof seconds !== "number" || !Number.isFinite(seconds)) return 30;
  return Math.max(5, Math.min(600, Math.round(seconds)));
}

export function clampAutoPullCooldownSeconds(seconds?: number): number {
  if (typeof seconds !== "number" || !Number.isFinite(seconds)) return 15;
  return Math.max(5, Math.min(600, Math.round(seconds)));
}

function hasSyncableEntriesChanged(prevEntries: Entry[], nextEntries: Entry[]): boolean {
  if (prevEntries === nextEntries) return false;
  if (prevEntries.length !== nextEntries.length) return true;
  for (let i = 0; i < prevEntries.length; i++) {
    if (prevEntries[i] !== nextEntries[i]) return true;
  }
  return false;
}

function haveSyncableSettingsChanged(
  prev: WorkspaceSettings,
  next: WorkspaceSettings,
): boolean {
  if (prev === next) return false;
  const keys = new Set([
    ...Object.keys(prev),
    ...Object.keys(next),
  ]) as Set<keyof WorkspaceSettings>;
  for (const key of keys) {
    if (isSettingKeyLocalOnly(key)) {
      continue;
    }
    if (prev[key] !== next[key]) return true;
  }
  return false;
}

function haveSyncableStreamerStateChanged(
  prev: StreamerState,
  next: StreamerState,
): boolean {
  if (prev === next) return false;
  return (
    prev.activeSlots !== next.activeSlots ||
    prev.activeStreamIds !== next.activeStreamIds ||
    prev.spotlightStreamId !== next.spotlightStreamId ||
    prev.playlistCategoriesMigrated !== next.playlistCategoriesMigrated
  );
}

function hasSyncableWorkspaceChanged(
  prev: KansoWorkspace,
  next: KansoWorkspace,
): boolean {
  if (prev === next) return false;
  if (
    prev.habits !== next.habits ||
    prev.habitLogs !== next.habitLogs ||
    prev.lists !== next.lists ||
    prev.listItems !== next.listItems ||
    prev.listSpaces !== next.listSpaces ||
    prev.listGroupPrefs !== next.listGroupPrefs ||
    prev.scratchpads !== next.scratchpads ||
    prev.customTabs !== next.customTabs ||
    prev.noteNotebooks !== next.noteNotebooks ||
    prev.noteSpaces !== next.noteSpaces ||
    prev.aiChats !== next.aiChats ||
    prev.aiChatFolders !== next.aiChatFolders ||
    prev.streams !== next.streams ||
    prev.streamFolders !== next.streamFolders ||
    prev.streamPlaylistFolders !== next.streamPlaylistFolders ||
    haveSyncableStreamerStateChanged(prev.streamerState, next.streamerState) ||
    prev.streamPresets !== next.streamPresets ||
    prev.streamTopicIcons !== next.streamTopicIcons ||
    prev.streamTopicOrder !== next.streamTopicOrder ||
    prev.streamSavedTopics !== next.streamSavedTopics ||
    prev.streamSavedTags !== next.streamSavedTags ||
    prev.streamChannels !== next.streamChannels ||
    prev.contacts !== next.contacts ||
    prev.contactCircles !== next.contactCircles ||
    prev.financeAccounts !== next.financeAccounts ||
    prev.financeCategories !== next.financeCategories ||
    prev.financeTransactions !== next.financeTransactions ||
    prev.financeSubscriptions !== next.financeSubscriptions ||
    prev.financeSettings !== next.financeSettings ||
    prev.languages !== next.languages ||
    prev.languageDecks !== next.languageDecks ||
    prev.languageItems !== next.languageItems ||
    prev.languageDailyStats !== next.languageDailyStats ||
    prev.languageActiveId !== next.languageActiveId ||
    prev.dossierBio !== next.dossierBio ||
    prev.dossierFolders !== next.dossierFolders ||
    prev.dossierResumes !== next.dossierResumes ||
    prev.levelUpResources !== next.levelUpResources ||
    prev.levelUpSkills !== next.levelUpSkills ||
    prev.levelUpConfig !== next.levelUpConfig ||
    prev.levelUpCompass !== next.levelUpCompass ||
    prev.libraryFolderOrder !== next.libraryFolderOrder ||
    prev.libraryCategoryOrder !== next.libraryCategoryOrder ||
    prev.libraryTagOrder !== next.libraryTagOrder ||
    haveSyncableSettingsChanged(prev.settings, next.settings) ||
    prev.viewPreferences !== next.viewPreferences
  ) {
    return true;
  }
  return hasSyncableEntriesChanged(prev.entries, next.entries);
}

function sanitizeLibraryTagOrder(raw: unknown): string[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== "string") continue;
    const trimmed = item.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    out.push(trimmed);
  }
  return out;
}

function sanitizeLibraryFolderOrderMap(
  raw: unknown,
): Record<string, LibraryFolderOrderEntry> | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const out: Record<string, LibraryFolderOrderEntry> = {};
  for (const [id, entry] of Object.entries(raw as Record<string, unknown>)) {
    if (!id || !entry || typeof entry !== "object") continue;
    const rec = entry as Partial<LibraryFolderOrderEntry>;
    if (typeof rec.sortOrder !== "number" || !Number.isFinite(rec.sortOrder)) {
      continue;
    }
    out[id] = {
      sortOrder: rec.sortOrder,
      ...(rec.parentId === null || typeof rec.parentId === "string"
        ? { parentId: rec.parentId }
        : {}),
    };
  }
  return out;
}

function sanitizeLibraryCategoryOrderMap(
  raw: unknown,
): Record<string, number> | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const out: Record<string, number> = {};
  for (const [id, val] of Object.entries(raw as Record<string, unknown>)) {
    if (id && typeof val === "number" && Number.isFinite(val)) {
      out[id] = val;
    }
  }
  return out;
}

function extractLibraryFolderOrderMap(
  folders: LibraryFolder[],
): Record<string, LibraryFolderOrderEntry> {
  const out: Record<string, LibraryFolderOrderEntry> = {};
  for (const folder of folders) {
    if (
      typeof folder.sortOrder === "number" &&
      Number.isFinite(folder.sortOrder)
    ) {
      out[folder.id] = {
        sortOrder: folder.sortOrder,
        parentId: folder.parentId ?? null,
      };
    }
  }
  return out;
}

function extractLibraryCategoryOrderMap(
  categories: LibraryCategory[],
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const cat of categories) {
    if (typeof cat.sortOrder === "number" && Number.isFinite(cat.sortOrder)) {
      out[cat.id] = cat.sortOrder;
    }
  }
  return out;
}

function applySyncedLibraryFolderOrder(
  folders: LibraryFolder[],
  orderMap?: Record<string, LibraryFolderOrderEntry>,
): LibraryFolder[] {
  if (!orderMap || Object.keys(orderMap).length === 0) return folders;
  const idSet = new Set(folders.map((f) => f.id));
  let next = folders.map((f) => {
    const entry = orderMap[f.id];
    if (!entry) return f;
    return {
      ...f,
      sortOrder: entry.sortOrder,
    };
  });
  for (const [id, entry] of Object.entries(orderMap)) {
    if (entry.parentId === undefined) continue;
    const candidateParent =
      entry.parentId && idSet.has(entry.parentId) ? entry.parentId : null;
    const current = next.find((f) => f.id === id);
    if (!current || (current.parentId ?? null) === candidateParent) continue;
    if (!wouldCreateLibraryFolderCycle(id, candidateParent, next)) {
      next = next.map((f) =>
        f.id === id ? { ...f, parentId: candidateParent } : f,
      );
    }
  }
  return next;
}

function applySyncedLibraryCategoryOrder(
  categories: LibraryCategory[],
  orderMap?: Record<string, number>,
): LibraryCategory[] {
  if (!orderMap || Object.keys(orderMap).length === 0) return categories;
  return categories.map((c) => {
    const order = orderMap[c.id];
    if (typeof order === "number" && Number.isFinite(order)) {
      return { ...c, sortOrder: order };
    }
    return c;
  });
}

function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function createDefaultSlot(
  streamId: string,
  overrides?: Partial<Omit<StackSlot, "slotId" | "streamId">>,
): StackSlot {
  const queueIds =
    Array.isArray(overrides?.queueStreamIds) && overrides!.queueStreamIds.length >= 1
      ? [...overrides!.queueStreamIds]
      : undefined;
  const activeQueueIndex = queueIds
    ? Math.max(0, Math.min(queueIds.length - 1, Math.floor(overrides?.activeQueueIndex ?? 0)))
    : undefined;
  return {
    slotId: uid("slot"),
    streamId: queueIds ? queueIds[activeQueueIndex!] : streamId,
    volume: overrides?.volume ?? 100,
    muted: overrides?.muted ?? false,
    loopMode: overrides?.loopMode ?? "infinite",
    loopCount: Math.max(1, overrides?.loopCount ?? 10),
    playbackRate: overrides?.playbackRate ?? 1,
    ...(queueIds ? { queueStreamIds: queueIds, activeQueueIndex } : {}),
    ...(typeof overrides?.queueLabel === "string" && overrides.queueLabel.trim()
      ? { queueLabel: overrides.queueLabel.trim() }
      : {}),
    ...(typeof overrides?.shuffle === "boolean" ? { shuffle: overrides.shuffle } : {}),
  };
}

function normalizeStackSlotsList(
  rawSlots: StackSlot[] | undefined,
  rawStreamIds: string[] | undefined,
  validStreamIds: Set<string>,
): StackSlot[] {
  if (Array.isArray(rawSlots) && rawSlots.length > 0) {
    const out: StackSlot[] = [];
    for (const sl of rawSlots) {
      if (!sl) continue;
      if (Array.isArray(sl.queueStreamIds) && sl.queueStreamIds.length >= 1) {
        const cleanQueueIds = sl.queueStreamIds.filter((id) =>
          validStreamIds.has(id),
        );
        if (cleanQueueIds.length === 0) continue;
        const safeIdx =
          typeof sl.activeQueueIndex === "number" &&
          Number.isFinite(sl.activeQueueIndex)
            ? Math.max(0, Math.min(cleanQueueIds.length - 1, Math.floor(sl.activeQueueIndex)))
            : 0;
        out.push({
          slotId: sl.slotId || uid("slot"),
          streamId: cleanQueueIds[safeIdx],
          volume:
            typeof sl.volume === "number"
              ? Math.max(0, Math.min(100, Math.round(sl.volume)))
              : 100,
          muted: Boolean(sl.muted),
          loopMode: sl.loopMode === "count" ? "count" : "infinite",
          loopCount:
            typeof sl.loopCount === "number" && sl.loopCount >= 1
              ? Math.round(sl.loopCount)
              : 10,
          playbackRate: typeof sl.playbackRate === "number" ? sl.playbackRate : 1,
          queueStreamIds: cleanQueueIds,
          activeQueueIndex: safeIdx,
          ...(typeof sl.queueLabel === "string" && sl.queueLabel.trim()
            ? { queueLabel: sl.queueLabel.trim() }
            : {}),
          ...(typeof sl.shuffle === "boolean" ? { shuffle: sl.shuffle } : {}),
        });
        continue;
      }
      if (!validStreamIds.has(sl.streamId)) continue;
      out.push({
        slotId: sl.slotId || uid("slot"),
        streamId: sl.streamId,
        volume:
          typeof sl.volume === "number"
            ? Math.max(0, Math.min(100, Math.round(sl.volume)))
            : 100,
        muted: Boolean(sl.muted),
        loopMode: sl.loopMode === "count" ? "count" : "infinite",
        loopCount:
          typeof sl.loopCount === "number" && sl.loopCount >= 1
            ? Math.round(sl.loopCount)
            : 10,
        playbackRate: typeof sl.playbackRate === "number" ? sl.playbackRate : 1,
      });
    }
    return out;
  }
  if (Array.isArray(rawStreamIds) && rawStreamIds.length > 0) {
    return rawStreamIds
      .filter((sid) => validStreamIds.has(sid))
      .map((sid) => createDefaultSlot(sid));
  }
  return [];
}

function slugifyPlaylistCategory(label: string): string {
  return (
    label
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "folder"
  );
}

function isLegacyOdyseeStream(raw: unknown): boolean {
  if (!raw || typeof raw !== "object") return true;
  const item = raw as {
    sourcePlatform?: string;
    videoId?: string;
    url?: string;
  };
  if (item.sourcePlatform === "odysee") return true;
  if (typeof item.videoId === "string" && item.videoId.startsWith("odysee:")) {
    return true;
  }
  if (typeof item.url === "string" && /(odysee\.com|lbry:\/\/)/i.test(item.url)) {
    return true;
  }
  return false;
}

function sanitizeYouTubeStreams(rawStreams: unknown): StreamItem[] {
  if (!Array.isArray(rawStreams)) return [];
  const cleaned: StreamItem[] = [];
  for (const entry of rawStreams) {
    if (isLegacyOdyseeStream(entry)) continue;
    const rawObj = entry as Record<string, unknown>;
    const {
      sourcePlatform: _sp,
      streamMediaUrl: _smu,
      embedUrl: _eu,
      ...rest
    } = rawObj;
    cleaned.push(rest as unknown as StreamItem);
  }
  return cleaned;
}

function normalizeStreamerWorkspace(params: {
  rawFolders?: StreamPlaylistFolder[];
  rawPresets?: StreamPreset[];
  rawState?: Partial<StreamerState>;
  validStreamIds: Set<string>;
  preserveSidebarOpen?: boolean;
  preserveLocalLayoutsByKey?: Record<string, Partial<StreamerLocalTabLayout>>;
  preserveLocalAudioPrefs?: StreamerLocalAudioPrefs;
  preserveLocalTabs?: StreamerLocalTabsState | null;
}): {
  streamPlaylistFolders: StreamPlaylistFolder[];
  streamPresets: StreamPreset[];
  streamerState: StreamerState;
} {
  const {
    rawFolders,
    rawPresets,
    rawState,
    validStreamIds,
    preserveSidebarOpen,
    preserveLocalLayoutsByKey,
    preserveLocalAudioPrefs,
    preserveLocalTabs,
  } = params;
  const nowIso = new Date().toISOString();

  // 1. Normalize dedicated playlist folders
  const folderDrafts: StreamPlaylistFolder[] = Array.isArray(rawFolders)
    ? rawFolders
        .filter((f) => f && typeof f.id === "string" && f.id.trim())
        .map((f) => ({
          id: f.id,
          name: (f.name || "Untitled Folder").trim() || "Untitled Folder",
          parentId: typeof f.parentId === "string" ? f.parentId : null,
          icon: typeof f.icon === "string" && f.icon.trim() ? f.icon.trim() : undefined,
          color:
            typeof f.color === "string" && f.color.trim()
              ? f.color.trim()
              : undefined,
          sortOrder:
            typeof f.sortOrder === "number" && Number.isFinite(f.sortOrder)
              ? f.sortOrder
              : undefined,
          createdAt: f.createdAt || nowIso,
        }))
    : [];

  const folderIdSet = new Set(folderDrafts.map((f) => f.id));
  const folders: StreamPlaylistFolder[] = folderDrafts.map((f) => ({
    ...f,
    parentId:
      f.parentId && f.parentId !== f.id && folderIdSet.has(f.parentId)
        ? f.parentId
        : null,
  }));

  const folderByLowerName = new Map<string, StreamPlaylistFolder>();
  for (const f of folders) {
    folderByLowerName.set(f.name.trim().toLowerCase(), f);
  }

  // 2. Normalize presets & idempotently migrate legacy categories into playlist folders
  const shouldMigrateCategories = !rawState?.playlistCategoriesMigrated;
  const sourcePresets = Array.isArray(rawPresets) ? rawPresets : [];

  const presets: StreamPreset[] = sourcePresets
    .filter((p) => p && typeof p.id === "string" && p.id.trim())
    .map((p) => {
      const rawNormalizedSlots = normalizeStackSlotsList(
        p.slots,
        p.streamIds,
        validStreamIds,
      );
      const normalizedSlots = preserveLocalAudioPrefs
        ? rawNormalizedSlots.map((sl) =>
            resolveStreamerLocalSlotAudio(p.id, sl, preserveLocalAudioPrefs),
          )
        : rawNormalizedSlots;
      let resolvedFolderId: string | null =
        typeof p.folderId === "string" && folderIdSet.has(p.folderId)
          ? p.folderId
          : null;

      if (shouldMigrateCategories && !resolvedFolderId) {
        const legacyCat = (p.category || "").trim();
        if (legacyCat && legacyCat.toLowerCase() !== "general") {
          const existing = folderByLowerName.get(legacyCat.toLowerCase());
          if (existing) {
            resolvedFolderId = existing.id;
          } else {
            const baseSlug = slugifyPlaylistCategory(legacyCat);
            let candidateId = `spfold-mig-${baseSlug}`;
            let suffix = 2;
            while (folderIdSet.has(candidateId)) {
              candidateId = `spfold-mig-${baseSlug}-${suffix++}`;
            }
            const createdFolder: StreamPlaylistFolder = {
              id: candidateId,
              name: legacyCat,
              parentId: null,
              sortOrder: folders.length,
              createdAt: nowIso,
            };
            folders.push(createdFolder);
            folderIdSet.add(createdFolder.id);
            folderByLowerName.set(legacyCat.toLowerCase(), createdFolder);
            resolvedFolderId = createdFolder.id;
          }
        }
      }

      const streamIds = normalizedSlots.map((sl) => sl.streamId);
      const localLayout = preserveLocalLayoutsByKey?.[p.id]
        ? resolveStreamerTabLocalLayout(p.id, p, preserveLocalLayoutsByKey)
        : null;
      return {
        ...p,
        name: (p.name || "Untitled").trim() || "Untitled",
        icon: typeof p.icon === "string" && p.icon.trim() ? p.icon.trim() : undefined,
        folderId: resolvedFolderId,
        layoutMode: localLayout ? localLayout.layoutMode : p.layoutMode || "auto",
        customRows: localLayout
          ? localLayout.customRows
          : typeof p.customRows === "number" && p.customRows >= 1
            ? p.customRows
            : 2,
        customCols: localLayout
          ? localLayout.customCols
          : typeof p.customCols === "number" && p.customCols >= 1
            ? p.customCols
            : 2,
        viewMode: localLayout ? localLayout.viewMode : p.viewMode || "grid",
        sizingMode: localLayout ? localLayout.sizingMode : p.sizingMode || "fit",
        playerMode: localLayout
          ? localLayout.playerMode
          : p.playerMode === "native"
            ? "native"
            : "clean",
        slots: normalizedSlots,
        streamIds,
        spotlightStreamId:
          p.spotlightStreamId && streamIds.includes(p.spotlightStreamId)
            ? p.spotlightStreamId
            : streamIds[0] || null,
      };
    });

  // 3. Normalize Scratch Mix & Multi-Tab State
  const merged = { ...DEFAULT_STREAMER_STATE, ...(rawState || {}) };
  const rawScratchSlots = normalizeStackSlotsList(
    merged.activeSlots,
    merged.activeStreamIds,
    validStreamIds,
  );
  const scratchSlots = preserveLocalAudioPrefs
    ? rawScratchSlots.map((sl) =>
        resolveStreamerLocalSlotAudio("scratch", sl, preserveLocalAudioPrefs),
      )
    : rawScratchSlots;
  const scratchStreamIds = scratchSlots.map((s) => s.streamId);
  const presetIdSet = new Set(presets.map((p) => p.id));

  let openPresetIds: string[];
  let previewPresetId: string | null = null;
  let scratchTabOpen: boolean;
  let activeTabKey: string | null;

  if (preserveLocalTabs) {
    const reconciled = reconcileStreamerLocalTabs(
      preserveLocalTabs,
      presetIdSet,
    );
    openPresetIds = reconciled.openPresetIds;
    previewPresetId = reconciled.previewPresetId;
    scratchTabOpen = reconciled.scratchTabOpen;
    activeTabKey = reconciled.activeTabKey;
  } else {
    if (Array.isArray(rawState?.openPresetIds)) {
      const seen = new Set<string>();
      openPresetIds = [];
      for (const id of rawState.openPresetIds) {
        if (typeof id === "string" && presetIdSet.has(id) && !seen.has(id)) {
          seen.add(id);
          openPresetIds.push(id);
        }
      }
    } else if (
      merged.activePresetId &&
      presetIdSet.has(merged.activePresetId)
    ) {
      openPresetIds = [merged.activePresetId];
    } else {
      openPresetIds = [];
    }

    previewPresetId =
      typeof rawState?.previewPresetId === "string" &&
      openPresetIds.includes(rawState.previewPresetId)
        ? rawState.previewPresetId
        : null;

    if (typeof rawState?.scratchTabOpen === "boolean") {
      scratchTabOpen = rawState.scratchTabOpen;
    } else if (Array.isArray(rawState?.openPresetIds)) {
      scratchTabOpen = scratchSlots.length > 0;
    } else {
      scratchTabOpen = scratchSlots.length > 0 || openPresetIds.length === 0;
    }

    const candidateKey =
      rawState?.activeTabKey !== undefined
        ? rawState.activeTabKey
        : merged.activePresetId && openPresetIds.includes(merged.activePresetId)
          ? merged.activePresetId
          : scratchTabOpen
            ? "scratch"
            : openPresetIds[0] ?? null;

    if (candidateKey === "scratch") {
      activeTabKey = scratchTabOpen ? "scratch" : openPresetIds[0] ?? null;
    } else if (
      typeof candidateKey === "string" &&
      openPresetIds.includes(candidateKey)
    ) {
      activeTabKey = candidateKey;
    } else {
      activeTabKey = openPresetIds[0] ?? (scratchTabOpen ? "scratch" : null);
    }
  }

  const activePresetId =
    activeTabKey && activeTabKey !== "scratch" ? activeTabKey : null;

  const localScratchLayout = preserveLocalLayoutsByKey?.["scratch"]
    ? resolveStreamerTabLocalLayout("scratch", merged, preserveLocalLayoutsByKey)
    : null;

  return {
    streamPlaylistFolders: folders,
    streamPresets: presets,
    streamerState: {
      ...merged,
      ...(localScratchLayout ? localScratchLayout : {}),
      activeSlots: scratchSlots,
      activeStreamIds: scratchStreamIds,
      spotlightStreamId:
        merged.spotlightStreamId && scratchStreamIds.includes(merged.spotlightStreamId)
          ? merged.spotlightStreamId
          : scratchStreamIds[0] || null,
      viewMode: localScratchLayout
        ? localScratchLayout.viewMode
        : merged.viewMode || "grid",
      sizingMode: localScratchLayout
        ? localScratchLayout.sizingMode
        : merged.sizingMode || "fit",
      playerMode: localScratchLayout
        ? localScratchLayout.playerMode
        : merged.playerMode === "native"
          ? "native"
          : "clean",
      masterVolume: preserveLocalAudioPrefs
        ? resolveStreamerLocalMasterVolume(
            merged.masterVolume,
            preserveLocalAudioPrefs,
          )
        : typeof merged.masterVolume === "number"
          ? Math.max(0, Math.min(100, Math.round(merged.masterVolume)))
          : DEFAULT_STREAMER_MASTER_VOLUME,
      sidebarOpen:
        preserveSidebarOpen !== undefined
          ? preserveSidebarOpen
          : loadStreamerLocalSidebarOpen(merged.sidebarOpen ?? true),
      openPresetIds,
      previewPresetId,
      activeTabKey,
      activePresetId,
      scratchTabOpen,
      playlistCategoriesMigrated: true,
    },
  };
}

function createDefaultAudioSlot(
  trackId: string,
  overrides?: Partial<Omit<AudioMixSlot, "slotId" | "trackId">>,
): AudioMixSlot {
  return {
    slotId: uid("aslot"),
    trackId,
    volume:
      typeof overrides?.volume === "number"
        ? Math.max(0, Math.min(100, Math.round(overrides.volume)))
        : 85,
    muted: Boolean(overrides?.muted),
    solo: Boolean(overrides?.solo),
    loop: Boolean(overrides?.loop),
    loopCount:
      typeof overrides?.loopCount === "number" &&
      Number.isFinite(overrides.loopCount) &&
      overrides.loopCount >= 1
        ? Math.floor(overrides.loopCount)
        : null,
    playbackRate:
      typeof overrides?.playbackRate === "number"
        ? Math.max(0.5, Math.min(3, overrides.playbackRate))
        : 1,
    abLoopStart: overrides?.abLoopStart ?? null,
    abLoopEnd: overrides?.abLoopEnd ?? null,
  };
}

function normalizeAudioState(
  raw: Partial<AudioStudioState> | undefined,
  validTrackIds: Set<string>,
): AudioStudioState {
  const merged = { ...DEFAULT_AUDIO_STATE, ...(raw || {}) };
  const slots = Array.isArray(merged.activeSlots)
    ? merged.activeSlots
        .filter((sl) => sl && validTrackIds.has(sl.trackId))
        .map((sl) =>
          createDefaultAudioSlot(sl.trackId, {
            volume: sl.volume,
            muted: sl.muted,
            solo: sl.solo,
            loop: sl.loop,
            loopCount: sl.loopCount,
            playbackRate: sl.playbackRate,
            abLoopStart: sl.abLoopStart,
            abLoopEnd: sl.abLoopEnd,
          }),
        )
    : [];
  const primaryTrackId =
    merged.primaryTrackId && validTrackIds.has(merged.primaryTrackId)
      ? merged.primaryTrackId
      : slots[0]?.trackId || null;
  const queueTrackIds = Array.isArray(merged.queueTrackIds)
    ? merged.queueTrackIds.filter((id) => validTrackIds.has(id))
    : [];
  const rawQueueIndex =
    typeof merged.queueIndex === "number" && Number.isFinite(merged.queueIndex)
      ? Math.floor(merged.queueIndex)
      : null;
  const queueIndex =
    queueTrackIds.length === 0 || rawQueueIndex === null
      ? null
      : Math.max(0, Math.min(queueTrackIds.length - 1, rawQueueIndex));
  const rawQueueSlot = merged.queueSlot;
  const queueSlot =
    rawQueueSlot && validTrackIds.has(rawQueueSlot.trackId)
      ? {
          ...createDefaultAudioSlot(rawQueueSlot.trackId, {
            volume: rawQueueSlot.volume,
            muted: rawQueueSlot.muted,
            solo: false,
            loop: false,
            playbackRate: rawQueueSlot.playbackRate,
            abLoopStart: rawQueueSlot.abLoopStart,
            abLoopEnd: rawQueueSlot.abLoopEnd,
          }),
          slotId: "__queuer__",
        }
      : null;
  return {
    ...merged,
    activeSlots: slots,
    primaryTrackId,
    queueTrackIds,
    queueIndex,
    queueSlot,
    clickMode: merged.clickMode === "queue" ? "queue" : "mix",
    masterVolume:
      typeof merged.masterVolume === "number"
        ? Math.max(0, Math.min(100, Math.round(merged.masterVolume)))
        : 100,
    eqPreset: merged.eqPreset || "flat",
    shuffle: Boolean(merged.shuffle),
    repeatMode:
      merged.repeatMode === "one" || merged.repeatMode === "all"
        ? merged.repeatMode
        : "off",
    activePresetId: merged.activePresetId || null,
    mixerExpanded: Boolean(merged.mixerExpanded),
  };
}

function migrateEntries(rawEntries: Entry[]): Entry[] {
  return rawEntries.map((e) => {
    let source: EntrySource | undefined = e.source;
    if (!source) {
      if (e.focusBucket === "anchor") source = "focus-anchor";
      else if (e.focusBucket === "x-active") source = "focus-active";
      else if (e.habitId) source = "habit";
      else source = "timeline";
    }
    return {
      ...e,
      source,
      tags: Array.isArray(e.tags) ? e.tags : [],
      listIds: Array.isArray(e.listIds) ? e.listIds : [],
      listItemLinks: Array.isArray(e.listItemLinks)
        ? normalizeListItemNoteLinks(e.listItemLinks)
        : undefined,
    };
  });
}

function purgeLegacyDeleted<T>(list: T[] | undefined): T[] {
  return (list ?? []).filter((i) => {
    const r = i as { deletedAt?: unknown; trashedAt?: unknown };
    return !r.deletedAt && !r.trashedAt;
  });
}

function migrateListItems(items: ListItem[]): ListItem[] {
  return items.map((item) => {
    const legacySubtitle = (item.subtitle ?? "").trim();
    const existingProvider = (item.provider ?? "").trim();
    const provider = existingProvider || legacySubtitle || "";
    const topics = Array.isArray(item.topics) ? item.topics : [];
    const tags = Array.isArray(item.tags) ? item.tags : [];
    return {
      ...item,
      provider,
      topics,
      tags,
    };
  });
}

function purgeWorkspace(ws: KansoWorkspace): KansoWorkspace {
  return {
    ...ws,
    entries: purgeLegacyDeleted(ws.entries),
    scratchpads: purgeLegacyDeleted(ws.scratchpads),
    customTabs: purgeLegacyDeleted(ws.customTabs),
    habits: purgeLegacyDeleted(ws.habits),
    habitLogs: purgeLegacyDeleted(ws.habitLogs),
    lists: migrateListCollections(purgeLegacyDeleted(ws.lists)),
    listItems: migrateListItems(purgeLegacyDeleted(ws.listItems)),
    listSpaces: Array.isArray(ws.listSpaces) ? ws.listSpaces : [],
  };
}

function normalizeParsedWorkspace(
  parsed: Partial<KansoWorkspace> | null | undefined,
): KansoWorkspace | null {
  if (!parsed || !Array.isArray(parsed.entries) || !parsed.settings) {
    return null;
  }
  const empty = createEmptyWorkspace();
  const seed = createSeedWorkspace();
  const hasBooksField = Array.isArray(parsed.books);
  const hasStreamsField = Array.isArray(parsed.streams);
  const hasScratchpadsField = Array.isArray(parsed.scratchpads);
  const hasCustomTabsField = Array.isArray(parsed.customTabs);
  const normalizedLib = hasBooksField
    ? normalizeLibraryWorkspaceData({
        books: parsed.books,
        libraryFolders: parsed.libraryFolders,
        libraryCategories: parsed.libraryCategories,
        libraryViewFolders: parsed.libraryViewFolders,
        bookBookmarks: parsed.bookBookmarks,
        bookHighlights: parsed.bookHighlights,
      })
    : {
        books: seed.books,
        libraryFolders: seed.libraryFolders ?? [],
        libraryCategories: seed.libraryCategories ?? [],
        libraryViewFolders: seed.libraryViewFolders ?? [],
        bookBookmarks: seed.bookBookmarks ?? [],
        bookHighlights: seed.bookHighlights ?? [],
      };
  const hasContactsField = Array.isArray(parsed.contacts);
  const hasFinanceField =
    Array.isArray(parsed.financeAccounts) ||
    Array.isArray(parsed.financeTransactions) ||
    Array.isArray(parsed.financeSubscriptions);
  const hasLanguagesField = Array.isArray(parsed.languages);
  const hasDossierField =
    Array.isArray(parsed.dossierResumes) ||
    Array.isArray(parsed.dossierFolders) ||
    Boolean(parsed.dossierBio && typeof parsed.dossierBio === "object");
  const hasLevelUpField =
    Array.isArray(parsed.levelUpResources) ||
    Array.isArray(parsed.levelUpSkills) ||
    Boolean(parsed.levelUpConfig && typeof parsed.levelUpConfig === "object");
  const parsedFolderOrder = sanitizeLibraryFolderOrderMap(
    parsed.libraryFolderOrder,
  );
  const parsedCategoryOrder = sanitizeLibraryCategoryOrderMap(
    parsed.libraryCategoryOrder,
  );
  const parsedTagOrder = sanitizeLibraryTagOrder(parsed.libraryTagOrder);
  const resolvedFolders = applySyncedLibraryFolderOrder(
    normalizedLib.libraryFolders,
    parsedFolderOrder,
  );
  const resolvedCategories = applySyncedLibraryCategoryOrder(
    normalizedLib.libraryCategories,
    parsedCategoryOrder,
  );

  return purgeWorkspace({
    ...empty,
    ...parsed,
    version: 3,
    entries: migrateEntries(parsed.entries),
    scratchpads: hasScratchpadsField
      ? parsed.scratchpads!
      : (seed.scratchpads ?? []),
    customTabs: hasCustomTabsField
      ? parsed.customTabs!
      : (seed.customTabs ?? []),
    habitLogs: Array.isArray(parsed.habitLogs) ? parsed.habitLogs : [],
    habits: Array.isArray(parsed.habits)
      ? parsed.habits.map((h) => ({
          ...h,
          completions:
            h.completions && typeof h.completions === "object"
              ? h.completions
              : {},
          missedDates:
            h.missedDates && typeof h.missedDates === "object"
              ? h.missedDates
              : {},
        }))
      : seed.habits,
    noteNotebooks: Array.isArray(parsed.noteNotebooks)
      ? parsed.noteNotebooks
      : (seed.noteNotebooks ?? []),
    noteSpaces: Array.isArray(parsed.noteSpaces)
      ? parsed.noteSpaces
      : (seed.noteSpaces ?? []),
    listSpaces: Array.isArray(parsed.listSpaces)
      ? parsed.listSpaces
      : (seed.listSpaces ?? []),
    aiChats: Array.isArray(parsed.aiChats) ? parsed.aiChats : [],
    aiChatFolders: Array.isArray(parsed.aiChatFolders)
      ? parsed.aiChatFolders
      : [],
    books: normalizedLib.books,
    libraryFolders: resolvedFolders,
    libraryCategories: resolvedCategories,
    libraryFolderOrder: parsedFolderOrder,
    libraryCategoryOrder: parsedCategoryOrder,
    libraryTagOrder: parsedTagOrder,
    libraryViewFolders: normalizedLib.libraryViewFolders,
    bookBookmarks: normalizedLib.bookBookmarks,
    bookHighlights: normalizedLib.bookHighlights,
    streams: sanitizeYouTubeStreams(
      hasStreamsField ? parsed.streams! : seed.streams,
    ),
    streamFolders: Array.isArray(parsed.streamFolders)
      ? parsed.streamFolders
      : hasStreamsField
        ? []
        : (seed.streamFolders ?? []),
    streamTopicIcons:
      parsed.streamTopicIcons && typeof parsed.streamTopicIcons === "object"
        ? parsed.streamTopicIcons
        : {},
    streamTopicOrder: Array.isArray(parsed.streamTopicOrder)
      ? parsed.streamTopicOrder.filter(
          (t): t is string => typeof t === "string" && t.trim().length > 0,
        )
      : undefined,
    streamSavedTopics: Array.isArray(parsed.streamSavedTopics)
      ? parsed.streamSavedTopics.filter(
          (t): t is string => typeof t === "string" && t.trim().length > 0,
        )
      : undefined,
    streamSavedTags: Array.isArray(parsed.streamSavedTags)
      ? parsed.streamSavedTags.filter(
          (t): t is string => typeof t === "string" && t.trim().length > 0,
        )
      : undefined,
    streamChannels:
      parsed.streamChannels && typeof parsed.streamChannels === "object"
        ? parsed.streamChannels
        : {},
    ...normalizeStreamerWorkspace({
      rawFolders: Array.isArray(parsed.streamPlaylistFolders)
        ? parsed.streamPlaylistFolders
        : hasStreamsField
          ? []
          : (seed.streamPlaylistFolders ?? []),
      rawPresets: Array.isArray(parsed.streamPresets)
        ? parsed.streamPresets
        : hasStreamsField
          ? []
          : seed.streamPresets,
      rawState: parsed.streamerState
        ? parsed.streamerState
        : hasStreamsField
          ? { ...DEFAULT_STREAMER_STATE }
          : seed.streamerState,
      validStreamIds: new Set(
        sanitizeYouTubeStreams(
          hasStreamsField ? parsed.streams! : seed.streams,
        ).map((s) => s.id),
      ),
      preserveLocalTabs: loadStreamerLocalTabs(),
    }),
    audioTracks: Array.isArray(parsed.audioTracks) ? parsed.audioTracks : [],
    audioFolders: Array.isArray(parsed.audioFolders) ? parsed.audioFolders : [],
    audioPlaylists: Array.isArray(parsed.audioPlaylists)
      ? parsed.audioPlaylists
      : [],
    audioMixPresets: Array.isArray(parsed.audioMixPresets)
      ? parsed.audioMixPresets
      : [],
    audioState: normalizeAudioState(
      parsed.audioState,
      new Set(
        (Array.isArray(parsed.audioTracks) ? parsed.audioTracks : []).map(
          (t) => t.id,
        ),
      ),
    ),
    contacts: hasContactsField
      ? parsed.contacts!
      : (seed.contacts ?? []),
    contactCircles: Array.isArray(parsed.contactCircles)
      ? parsed.contactCircles
      : DEFAULT_CONTACT_CIRCLES.map((c) => ({ ...c })),
    financeAccounts: Array.isArray(parsed.financeAccounts)
      ? parsed.financeAccounts
      : hasFinanceField
        ? []
        : (seed.financeAccounts ?? []),
    financeCategories: Array.isArray(parsed.financeCategories)
      ? parsed.financeCategories
      : DEFAULT_FINANCE_CATEGORIES.map((c) => ({ ...c })),
    financeTransactions: Array.isArray(parsed.financeTransactions)
      ? parsed.financeTransactions
      : hasFinanceField
        ? []
        : (seed.financeTransactions ?? []),
    financeSubscriptions: Array.isArray(parsed.financeSubscriptions)
      ? parsed.financeSubscriptions
      : hasFinanceField
        ? []
        : (seed.financeSubscriptions ?? []),
    financeSettings: {
      ...DEFAULT_FINANCE_SETTINGS,
      ...(parsed.financeSettings || {}),
    },
    languages: hasLanguagesField
      ? parsed.languages!
      : (seed.languages ?? []),
    languageDecks: Array.isArray(parsed.languageDecks)
      ? parsed.languageDecks
      : hasLanguagesField
        ? []
        : (seed.languageDecks ?? []),
    languageItems: Array.isArray(parsed.languageItems)
      ? parsed.languageItems
      : hasLanguagesField
        ? []
        : (seed.languageItems ?? []),
    languageDailyStats: Array.isArray(parsed.languageDailyStats)
      ? parsed.languageDailyStats
      : hasLanguagesField
        ? []
        : (seed.languageDailyStats ?? []),
    languageActiveId:
      typeof parsed.languageActiveId === "string" || parsed.languageActiveId === null
        ? parsed.languageActiveId
        : hasLanguagesField
          ? (parsed.languages![0]?.id ?? null)
          : (seed.languageActiveId ?? seed.languages?.[0]?.id ?? null),
    dossierBio: hasDossierField
      ? normalizeDossierBio(parsed.dossierBio)
      : normalizeDossierBio(seed.dossierBio ?? DEFAULT_DOSSIER_BIO),
    dossierFolders: hasDossierField
      ? (Array.isArray(parsed.dossierFolders) ? parsed.dossierFolders : []).map(
          normalizeDossierFolder,
        )
      : (seed.dossierFolders ?? []).map(normalizeDossierFolder),
    dossierResumes: hasDossierField
      ? (Array.isArray(parsed.dossierResumes) ? parsed.dossierResumes : []).map(
          normalizeDossierResume,
        )
      : (seed.dossierResumes ?? []).map(normalizeDossierResume),
    ...(() => {
      const levelUpSkills = hasLevelUpField
        ? (Array.isArray(parsed.levelUpSkills) ? parsed.levelUpSkills : []).map(
            (s) => normalizeLevelUpSkill(s),
          )
        : (seed.levelUpSkills ?? []).map((s) => normalizeLevelUpSkill(s));
      const rawLevelUpResources = hasLevelUpField
        ? (Array.isArray(parsed.levelUpResources)
            ? parsed.levelUpResources
            : []
          ).map((r) => normalizeLevelUpResource(r))
        : (seed.levelUpResources ?? []).map((r) => normalizeLevelUpResource(r));
      const levelUpResources = migrateLevelUpResourceFamilies(
        rawLevelUpResources,
        levelUpSkills,
      );
      const baseLevelUpConfig = hasLevelUpField
        ? normalizeLevelUpConfig(parsed.levelUpConfig)
        : normalizeLevelUpConfig(seed.levelUpConfig);
      const needsArchitectPack = !(
        baseLevelUpConfig.appliedSeedPacks ?? []
      ).includes(ARCHITECT_AI_SEED_PACK_ID);
      const mergedPack = needsArchitectPack
        ? mergeArchitectAiSeedPack(levelUpSkills, baseLevelUpConfig)
        : null;
      const afterArchitectSkills = mergedPack
        ? mergedPack.skills
        : levelUpSkills;
      const afterArchitectConfig = mergedPack
        ? mergedPack.config
        : baseLevelUpConfig;
      const mergedExtra = mergeMissingEmptyFamilySeedPacks(
        afterArchitectSkills,
        afterArchitectConfig,
      );
      const levelUpCompass = parsed.levelUpCompass
        ? normalizeLevelUpCompass(parsed.levelUpCompass)
        : createDefaultCompass();
      return {
        levelUpResources,
        levelUpSkills: mergedExtra.skills,
        levelUpConfig: mergedExtra.config,
        levelUpCompass,
      };
    })(),
    settings: {
      ...empty.settings,
      ...parsed.settings,
      ...normalizeFontSettings(parsed.settings),
      timelineDisplayMode: normalizeTimelineDisplayMode(
        parsed.settings.timelineDisplayMode,
      ),
      timelineContentLength: parsed.settings.timelineContentLength || "4",
      logTimestampMode: parsed.settings.logTimestampMode || "created-only",
      epubPrefs: {
        ...empty.settings.epubPrefs!,
        ...(parsed.settings.epubPrefs || {}),
      },
      navigation: sanitizeNavigationSettings(parsed.settings.navigation),
    },
  } as KansoWorkspace);
}

function loadInitialWorkspaceState(): {
  workspace: KansoWorkspace;
  fromLocalStorage: boolean;
} {
  try {
    const raw = localStorage.getItem(STORAGE_WORKSPACE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<KansoWorkspace>;
      const normalized = normalizeParsedWorkspace(parsed);
      if (normalized) {
        if (loadStreamerLocalTabs() === null) {
          seedStreamerLocalTabs(normalized.streamerState);
        }
        return { workspace: normalized, fromLocalStorage: true };
      }
    }
  } catch {
    // Fallback to seed data
  }
  const seeded = createSeedWorkspace();
  const storedLocalTabs = loadStreamerLocalTabs();
  if (storedLocalTabs !== null) {
    const reconciled = reconcileStreamerLocalTabs(
      storedLocalTabs,
      new Set(seeded.streamPresets.map((p) => p.id)),
    );
    seeded.streamerState = {
      ...seeded.streamerState,
      openPresetIds: reconciled.openPresetIds,
      previewPresetId: reconciled.previewPresetId,
      scratchTabOpen: reconciled.scratchTabOpen,
      activeTabKey: reconciled.activeTabKey,
      activePresetId:
        reconciled.activeTabKey && reconciled.activeTabKey !== "scratch"
          ? reconciled.activeTabKey
          : null,
    };
  } else if (isMobileStreamerDevice()) {
    saveStreamerLocalTabs(EMPTY_STREAMER_LOCAL_TABS, false);
    seeded.streamerState = {
      ...seeded.streamerState,
      openPresetIds: [],
      previewPresetId: null,
      scratchTabOpen: false,
      activeTabKey: null,
      activePresetId: null,
    };
  }
  return { workspace: seeded, fromLocalStorage: false };
}

const OVERSIZED_DATA_IMAGE_URI_REGEX =
  /(["'(])data:image\/[^"')\s]{32000,}(["')])/gi;

function stripOversizedInlineNoteImages(content: string): string {
  if (!content || content.length < 32_000 || !content.includes("data:image/")) {
    return content;
  }
  return content.replace(OVERSIZED_DATA_IMAGE_URI_REGEX, "$1$2");
}

function toPersistedWorkspaceSnapshot(ws: KansoWorkspace): KansoWorkspace {
  let booksChanged = false;
  const books = ws.books.map((b) => {
    if (!isDataImageUrl(b.coverDataUrl)) return b;
    booksChanged = true;
    return {
      ...b,
      coverDataUrl: externalizeBookCoverSync(b.id, b.coverDataUrl),
    };
  });

  let tracksChanged = false;
  const audioTracks = (ws.audioTracks ?? []).map((t) => {
    if (!isDataImageUrl(t.coverDataUrl)) return t;
    tracksChanged = true;
    return {
      ...t,
      coverDataUrl: externalizeAudioCoverSync(t.id, t.coverDataUrl),
    };
  });

  return {
    ...ws,
    ...(booksChanged ? { books } : {}),
    ...(tracksChanged ? { audioTracks } : {}),
    // Stored strictly in IndexedDB stores (`bookmarks` & `highlights`), hydrated in memory on boot
    bookBookmarks: [],
    bookHighlights: [],
  };
}

function persistWorkspaceToLocalStorage(
  ws: KansoWorkspace,
): "full" | "compact" | "failed" {
  try {
    localStorage.setItem(STORAGE_WORKSPACE_KEY, JSON.stringify(ws));
    return "full";
  } catch {
    // Stage-1 retry without inline book/audio cover data URLs so localStorage metadata cache fits within ~5 MB quota
    const compactWs: KansoWorkspace = {
      ...ws,
      books: ws.books.map((b) =>
        b.coverDataUrl ? { ...b, coverDataUrl: null } : b,
      ),
      audioTracks: (ws.audioTracks ?? []).map((t) =>
        t.coverDataUrl ? { ...t, coverDataUrl: null } : t,
      ),
    };
    try {
      localStorage.setItem(STORAGE_WORKSPACE_KEY, JSON.stringify(compactWs));
      return "compact";
    } catch {
      // Stage-2 silent fallback: strip oversized legacy inline data:image/* strings from note HTML in localStorage only
      try {
        const ultraCompactWs: KansoWorkspace = {
          ...compactWs,
          entries: compactWs.entries.map((entry) => {
            const stripped = stripOversizedInlineNoteImages(entry.content);
            return stripped !== entry.content
              ? { ...entry, content: stripped }
              : entry;
          }),
        };
        localStorage.setItem(
          STORAGE_WORKSPACE_KEY,
          JSON.stringify(ultraCompactWs),
        );
        return "compact";
      } catch {
        return "failed";
      }
    }
  }
}

function loadInitialGistConfig(): GistSyncConfig {
  try {
    const raw = localStorage.getItem(STORAGE_GIST_KEY);
    if (raw) {
      return { ...DEFAULT_GIST_CONFIG, ...JSON.parse(raw) };
    }
  } catch {
    // Ignore
  }
  return DEFAULT_GIST_CONFIG;
}

function loadInitialSyncProvider(gistCfg: GistSyncConfig): WorkspaceSyncProvider {
  try {
    const saved = localStorage.getItem(STORAGE_SYNC_PROVIDER_KEY);
    if (saved === "r2" || saved === "gist") {
      return saved;
    }
  } catch {
    // Ignore
  }
  if (gistCfg.token.trim() || gistCfg.gistId.trim()) {
    return "gist";
  }
  return "r2";
}

function loadInitialR2SyncConfig(gistCfg: GistSyncConfig): R2WorkspaceSyncConfig {
  try {
    const raw = localStorage.getItem(STORAGE_R2_SYNC_KEY);
    if (raw) {
      return { ...DEFAULT_R2_SYNC_CONFIG, ...JSON.parse(raw) };
    }
  } catch {
    // Ignore
  }
  return {
    ...DEFAULT_R2_SYNC_CONFIG,
    syncNoteBodies: gistCfg.syncNoteBodies !== false,
    syncAiChats: Boolean(gistCfg.syncAiChats),
  };
}

interface ToastContextValue {
  toasts: ToastMessage[];
  dismissToast: (id: string) => void;
}

export type AutoPushPhase =
  | "idle"
  | "pending"
  | "checking"
  | "pushing"
  | "synced"
  | "conflict"
  | "offline"
  | "error";

export interface AutoPushStatus {
  phase: AutoPushPhase;
  secondsRemaining: number | null;
  hasPendingChanges: boolean;
  lastAutoPushedAt: string | null;
  conflictRemoteUpdatedAt: string | null;
  message: string | null;
}

export type AutoPullPhase =
  | "idle"
  | "checking"
  | "pulling"
  | "pulled"
  | "conflict"
  | "offline"
  | "error";

export interface AutoPullStatus {
  phase: AutoPullPhase;
  hasRemoteUpdate: boolean;
  lastCheckedAt: string | null;
  lastAutoPulledAt: string | null;
  remoteUpdatedAt: string | null;
  message: string | null;
}

interface GistSyncStatusContextValue {
  syncProvider: WorkspaceSyncProvider;
  isR2WorkspaceConfigured: boolean;
  gistSyncBusy: "push" | "pull" | null;
  autoPushStatus: AutoPushStatus;
  dismissAutoPushNotice: () => void;
  autoPullStatus: AutoPullStatus;
  dismissAutoPullNotice: () => void;
  checkAutoPullNow: () => Promise<void>;
}

interface WorkspaceContextValue {
  workspace: KansoWorkspace;
  storageMode: "indexeddb" | "localstorage-fallback";
  syncProvider: WorkspaceSyncProvider;
  setSyncProvider: (provider: WorkspaceSyncProvider) => void;
  r2SyncConfig: R2WorkspaceSyncConfig;
  updateR2SyncConfig: (patch: Partial<R2WorkspaceSyncConfig>) => void;
  isR2WorkspaceConfigured: boolean;
  gistConfig: GistSyncConfig;
  setSuppressFocusActionToasts: (suppress: boolean) => void;
  pushToast: (
    text: string,
    tone?: ToastMessage["tone"],
    options?: {
      title?: string;
      kind?: ToastMessage["kind"];
      action?: ToastMessage["action"];
      durationMs?: number;
    },
  ) => void;

  // Focus & Entry actions
  addFocusItem: (
    bucket: Exclude<FocusBucket, null> | "custom-tab",
    rawText: string,
    tabId?: string,
  ) => boolean;
  addAutofocusItem: (
    rawText: string,
    options?: {
      typeOverride?: AutofocusEntryType;
      attribution?: string;
      disableDateTimeParser?: boolean;
    },
  ) => Entry | null;
  reenterAutofocusItem: (
    entryId: string,
    logText: string,
  ) => { crossedOut: Entry; reentered: Entry } | null;
  completeAutofocusItem: (entryId: string, noteText?: string) => void;
  bulkCompleteAutofocusItems: (entryIds: string[]) => number;
  dismissAutofocusItem: (entryId: string) => void;
  dismissAutofocusPage: (entryIds: string[]) => number;
  restoreAutofocusItem: (entryId: string) => void;
  bulkRestoreAutofocusItems: (entryIds: string[]) => number;
  bulkScheduleAutofocusItems: (
    entryIds: string[],
    patch: { scheduledAt: string | null; endAt?: string | null },
  ) => number;
  moveAutofocusToBucket: (targetBucket: "crossed" | "dismissed") => number;
  moveAutofocusItemToBucket: (
    entryId: string,
    targetBucket: AutofocusBucket,
  ) => boolean;
  addAutofocusLogNote: (
    entryId: string,
    text: string,
    loggedAt?: string,
  ) => void;
  updateAutofocusLog: (
    entryId: string,
    logId: string,
    updates: { text?: string; loggedAt?: string },
  ) => void;
  deleteAutofocusLog: (entryId: string, logId: string) => void;
  nestAutofocusItemsIntoTask: (
    sourceIds: string[],
    targetId: string,
  ) => number;
  addTaskSubtask: (
    entryId: string,
    text: string,
    sourceType?: "t" | "i",
  ) => void;
  toggleTaskSubtask: (entryId: string, subtaskId: string) => void;
  updateTaskSubtask: (entryId: string, subtaskId: string, text: string) => void;
  deleteTaskSubtask: (entryId: string, subtaskId: string) => void;
  popOutTaskSubtask: (
    entryId: string,
    subtaskId: string,
    asType?: "t" | "i",
  ) => Entry | null;
  promoteAutofocusItem: (
    entryId: string,
    options: { target: "list" | "note" | "commonplacing"; listId?: string },
  ) => AutofocusPromotedTarget | null;
  reorderAutofocusItem: (
    draggedId: string,
    targetId: string,
    position: "before" | "after",
    filteredIds?: string[],
  ) => void;
  applyAutofocusBucketOrder: (
    bucket: AutofocusBucket,
    orderedIds: string[],
  ) => void;
  moveAutofocusItemToTarget: (
    entryId: string,
    destination:
      | { kind: "page-bottom"; pageNumber?: number }
      | { kind: "list-bottom" }
      | { kind: "page-top"; pageNumber?: number }
      | { kind: "list-top" },
    filteredIds?: string[],
  ) => void;
  bulkMoveAutofocusItemsToTarget: (
    entryIds: string[],
    destination:
      | { kind: "page-bottom"; pageNumber?: number }
      | { kind: "list-bottom" }
      | { kind: "page-top"; pageNumber?: number }
      | { kind: "list-top" },
    filteredIds?: string[],
  ) => void;
  deleteAutofocusItemWithUndo: (
    entryId: string,
    options?: { keepOnTimeline?: boolean },
  ) => void;
  bulkDeleteAutofocusItems: (
    entryIds: string[],
    options?: { keepOnTimeline?: boolean },
  ) => number;
  moveFocusItem: (
    entryId: string,
    targetBucket: "anchor" | "x-active" | "custom-tab" | "timeline",
    options?: { tabId?: string; swapOutEntryId?: string; silent?: boolean },
  ) => { ok: boolean; reason?: "capacity" | "not_found" };
  clearFocusDayFromView: (dateKey: string) => void;
  clearAllFocusFromView: () => void;
  deleteFocusDayEntries: (dateKey: string) => void;
  deleteAllFocusCompletedEntries: () => void;
  addTimelineEntry: (
    type: EntryType,
    rawText: string,
    activeDateKey: string,
    extra?: Partial<Entry>,
  ) => Entry | null;
  createEntry: (draft: Partial<Entry>) => Entry;
  addAchievementEntry: (
    rawText: string,
    defaultType?: EntryType,
    extra?: {
      title?: string;
      content?: string;
      scheduledAt?: string;
      tags?: string[];
      proofTakeaway?: string;
      coreProof?: boolean;
      identityLabels?: string[];
    },
  ) => Entry | null;
  addAchievementIdentity: (rawLabel: string) => string | null;
  removeAchievementIdentity: (key: string) => void;
  updateEntry: (id: string, patch: Partial<Entry>) => void;
  toggleEntryCompleted: (id: string) => void;
  toggleEntryAchievement: (id: string) => void;
  cycleEventAttendance: (id: string) => void;
  setEventAttendance: (id: string, attendance: EventAttendance) => void;
  deleteEntry: (id: string) => void;
  duplicateEntry: (id: string) => Entry | null;
  moveEntryToDate: (id: string, dateKey: string) => void;

  // Scratchpad actions
  addScratchpad: (
    paletteIndex?: number,
    initial?: Partial<
      Pick<
        ScratchpadCard,
        "title" | "content" | "pinned" | "archived" | "labels" | "sortOrder"
      >
    >,
  ) => ScratchpadCard;
  updateScratchpad: (id: string, patch: Partial<ScratchpadCard>) => void;
  batchUpdateScratchpads: (
    ids: string[],
    patchOrUpdater:
      | Partial<ScratchpadCard>
      | ((card: ScratchpadCard) => Partial<ScratchpadCard>),
  ) => void;
  reorderScratchpads: (sortOrderById: Record<string, number>) => void;
  deleteScratchpad: (id: string) => void;
  deleteScratchpads: (ids: string[]) => void;
  duplicateScratchpads: (ids: string[]) => ScratchpadCard[];
  sendScratchpadToTimeline: (id: string) => Entry | null;
  sendScratchpadToXActive: (
    id: string,
    swapOutEntryId?: string,
  ) => { ok: boolean; reason?: "capacity" | "not_found"; entry?: Entry };

  // Custom Focus Tabs actions
  addCustomTab: (name: string, color: string) => CustomFocusTab;
  updateCustomTab: (id: string, patch: Partial<CustomFocusTab>) => void;
  deleteCustomTab: (id: string) => void;

  // Notes & Notebooks actions
  addNotePage: (options?: {
    title?: string;
    content?: string;
    notebookId?: string | null;
    parentId?: string | null;
    icon?: string;
    coverPreset?: string | null;
    noteStatus?: NoteStatus;
    tags?: string[];
    pinned?: boolean;
    favorite?: boolean;
    syncToTimeline?: boolean;
    scheduledAt?: string | null;
    bookLink?: BookNoteLink | null;
    listItemLinks?: ListItemNoteLink[];
  }) => Entry;
  duplicateNotePage: (id: string) => Entry | null;
  deleteNotePage: (id: string, childMode?: "promote" | "cascade") => void;
  archiveNotePage: (
    id: string,
    archived: boolean,
    childMode?: "promote" | "cascade",
  ) => void;
  addNoteNotebook: (
    name: string,
    icon?: string,
    parentId?: string | null,
    color?: string,
  ) => NoteNotebook;
  updateNoteNotebook: (id: string, patch: Partial<NoteNotebook>) => void;
  deleteNoteNotebook: (id: string) => void;
  reorderNoteNotebooks: (
    draggedId: string,
    targetId: string,
    position: "before" | "after",
  ) => void;
  reorderNoteEntries: (sortOrderById: Record<string, number>) => void;
  addNoteSpace: (input: {
    name: string;
    description?: string;
    icon?: string;
    notebookIds?: string[];
    pinnedNoteIds?: string[];
    filterTags?: string[];
    filterStatuses?: NoteStatus[];
    defaultLayout?: NoteSpaceLayout;
    pagesPerCard?: number;
    showPinnedStrip?: boolean;
  }) => NoteSpace;
  updateNoteSpace: (id: string, patch: Partial<NoteSpace>) => void;
  deleteNoteSpace: (id: string) => void;
  reorderNoteSpaces: (
    draggedId: string,
    targetId: string,
    position: "before" | "after",
  ) => void;
  addItemToNoteSpace: (
    spaceId: string,
    item: { notebookId?: string; noteId?: string | string[] },
  ) => void;

  // AI Vault actions (Gist-synced metadata + IndexedDB heavy turn bodies)
  addAiChat: (
    chat: Omit<AiChatRecord, "id" | "createdAt" | "updatedAt"> & {
      id?: string;
    },
  ) => AiChatRecord;
  updateAiChat: (id: string, patch: Partial<AiChatRecord>) => void;
  bulkUpdateAiChats: (chatIds: string[], patch: Partial<AiChatRecord>) => void;
  reorderAiChats: (sortOrderById: Record<string, number>) => void;
  deleteAiChat: (id: string) => void;
  addAiChatFolder: (
    name: string,
    parentId?: string | null,
    icon?: string,
  ) => AiChatFolder;
  updateAiChatFolder: (id: string, patch: Partial<AiChatFolder>) => void;
  deleteAiChatFolder: (id: string) => void;
  reorderAiChatFolders: (
    draggedId: string,
    targetId: string,
    position: "before" | "after" | "inside",
  ) => void;
  toggleAiChatNoteLink: (chatId: string, noteId: string) => void;
  toggleAiChatBookLink: (chatId: string, bookId: string) => void;

  // Habit actions
  addHabit: (habit: Omit<Habit, "id" | "createdAt" | "completions">) => Habit;
  updateHabit: (id: string, patch: Partial<Habit>) => void;
  deleteHabit: (id: string) => void;
  toggleHabitCompletion: (habitId: string, dateKey: string) => void;
  setHabitDayStatus: (
    habitId: string,
    dateKey: string,
    status: "empty" | "done" | "missed",
  ) => void;
  cycleHabitDayStatus: (habitId: string, dateKey: string) => void;
  reorderHabits: (
    draggedId: string,
    targetId: string,
    position: "before" | "after",
  ) => void;

  // Lists actions
  addList: (
    title: string,
    icon: string,
    color?: string,
    listType?: ListCollectionType,
    parentId?: string | null,
  ) => ListCollection;
  updateList: (id: string, patch: Partial<ListCollection>) => void;
  renameList: (id: string, title: string, icon?: string) => void;
  deleteList: (
    id: string,
    moveItemsToListId?: string,
    linkedNotesBehavior?: "keep" | "delete",
  ) => void;
  reorderLists: (
    draggedId: string,
    targetId: string,
    position: "before" | "after" | "inside",
  ) => void;
  reorderSublistSiblings: (orderedIds: string[]) => void;
  updateListGroupPrefs: (
    scopeKey: string,
    updater: (prev: ListsScopeGroupPrefs) => ListsScopeGroupPrefs,
  ) => void;
  addListItem: (
    listId: string,
    rawText: string,
    status?: ListItemStatus,
  ) => ListItem | null;
  updateListItem: (id: string, patch: Partial<ListItem>) => void;
  batchMutateListTaxonomy: (
    kind: "tags" | "topics" | "provider" | "platform",
    action: "rename" | "merge" | "remove",
    sourceValue: string,
    targetValue?: string,
  ) => number;
  reorderListItems: (
    sortOrderById: Record<string, number>,
    statusPatch?: { id: string; status: ListItemStatus },
  ) => void;
  deleteListItem: (
    id: string,
    linkedNotesBehavior?: "keep" | "delete",
  ) => void;
  deleteListItems: (
    ids: string[],
    linkedNotesBehavior?: "keep" | "delete",
  ) => void;
  linkNoteToListItem: (
    noteId: string,
    itemId: string,
    quote?: string,
  ) => void;
  unlinkNoteFromListItem: (noteId: string, itemId: string) => void;
  updateNoteListItemLinkQuote: (
    noteId: string,
    itemId: string,
    quote: string,
  ) => void;
  addListSpace: (input: {
    name: string;
    description?: string;
    icon?: string;
    listIds?: string[];
    pinnedItemIds?: string[];
    filterTags?: string[];
    filterStatuses?: ListItemStatus[];
    defaultLayout?: ListSpaceLayout;
    itemsPerCard?: number;
    showPinnedStrip?: boolean;
  }) => ListSpace;
  updateListSpace: (id: string, patch: Partial<ListSpace>) => void;
  deleteListSpace: (id: string) => void;
  reorderListSpaces: (
    draggedId: string,
    targetId: string,
    position: "before" | "after",
  ) => void;
  addItemToListSpace: (
    spaceId: string,
    item: { listId?: string; itemId?: string | string[] },
  ) => void;

  // Library Studio actions (Gist-synced metadata + IndexedDB annotations)
  addBook: (
    book: Omit<BookRecord, "id" | "addedAt"> & {
      id?: string;
      addedAt?: number;
    },
  ) => BookRecord;
  updateBook: (id: string, patch: Partial<BookRecord>) => void;
  deleteBook: (id: string) => Promise<void>;
  deleteBooks: (
    ids: string[],
    linkedNotesBehavior?: "keep" | "delete",
  ) => Promise<void>;
  offloadBooksLocalFiles: (ids: string[]) => Promise<number>;
  applyBookSyncPulledLibrary: (snapshot: BookSyncSnapshotInput) => void;
  updateLibraryState: (
    updater: (prev: {
      books: BookRecord[];
      libraryFolders: LibraryFolder[];
      libraryCategories: LibraryCategory[];
      libraryViewFolders: LibraryViewFolder[];
      bookBookmarks: BookBookmark[];
      bookHighlights: BookHighlight[];
    }) => Partial<{
      books: BookRecord[];
      libraryFolders: LibraryFolder[];
      libraryCategories: LibraryCategory[];
      libraryViewFolders: LibraryViewFolder[];
      bookBookmarks: BookBookmark[];
      bookHighlights: BookHighlight[];
    }>,
  ) => void;
  reorderLibraryTags: (orderedTags: string[]) => void;
  syncLibraryAnnotationsFromDb: () => Promise<void>;
  sendBookExcerptToNotes: (
    bookTitle: string,
    excerptText: string,
    locationLabel?: string,
    linkMeta?: Partial<BookNoteLink>,
  ) => Entry;

  // Streamer actions
  addStream: (
    stream: Omit<StreamItem, "id" | "addedAt">,
    addToGrid?: boolean,
  ) => StreamItem;
  importAudioTracksToStreamer: (
    tracks: AudioTrackRecord[],
    options?: { addToGrid?: boolean; targetTabKey?: string | null },
  ) => StreamItem[];
  updateStream: (id: string, patch: Partial<StreamItem>) => void;
  deleteStream: (id: string) => void;
  toggleStreamInGrid: (id: string) => void;
  loadStreamsToGrid: (
    streamIds: string[],
    mode?: "replace" | "append",
    label?: string,
  ) => void;
  addStreamSlot: (
    streamId: string,
    overrides?: Partial<Omit<StackSlot, "slotId" | "streamId">>,
    targetTabKey?: string | null,
  ) => StackSlot | null;
  updateStreamSlot: (
    slotId: string,
    patch: Partial<StackSlot>,
    targetTabKey?: string | null,
  ) => void;
  updateAllStreamSlots: (
    updater: (slot: StackSlot) => StackSlot,
    targetTabKey?: string | null,
  ) => void;
  removeStreamSlot: (slotId: string, targetTabKey?: string | null) => void;
  transferStreamSlotBetweenTabs: (params: {
    sourceTabKey: string;
    slotId: string;
    targetTabKey: string;
    mode: "move" | "copy";
  }) => void;
  clearStreamSlots: (targetTabKey?: string | null) => void;
  reorderActiveSlots: (
    fromIndex: number,
    toIndex: number,
    targetTabKey?: string | null,
  ) => void;
  replaceTabSlots: (
    updater: (slots: StackSlot[]) => StackSlot[],
    targetTabKey?: string | null,
  ) => void;
  incrementStreamListen: (id: string) => void;
  addStreamFolder: (
    name: string,
    parentId?: string | null,
    description?: string,
  ) => StreamFolder;
  updateStreamFolder: (id: string, patch: Partial<StreamFolder>) => void;
  reorderStreamFolders: (
    draggedId: string,
    targetId: string,
    position: "before" | "after" | "inside",
  ) => void;
  deleteStreamFolder: (id: string) => void;
  addStreamPlaylistFolder: (
    name: string,
    parentId?: string | null,
    icon?: string,
    color?: string,
  ) => StreamPlaylistFolder;
  updateStreamPlaylistFolder: (
    id: string,
    patch: Partial<StreamPlaylistFolder>,
  ) => void;
  reorderStreamPlaylistFolders: (
    draggedId: string,
    targetId: string,
    position: "before" | "after" | "inside",
  ) => void;
  deleteStreamPlaylistFolder: (id: string) => void;
  setStreamTopicIcon: (topic: string, icon: string | undefined) => void;
  createStreamTopic: (topic: string) => boolean;
  renameStreamTopic: (fromTopic: string, targetTopic: string) => number;
  deleteStreamTopic: (topic: string) => number;
  reorderStreamTopics: (orderedTopics: string[]) => void;
  resetStreamTopicOrder: () => void;
  createStreamTag: (tag: string) => boolean;
  renameStreamTag: (fromTag: string, targetTag: string) => number;
  deleteStreamTag: (tag: string) => number;
  updateStreamChannelMeta: (
    channelName: string,
    patch: Partial<StreamChannelMeta>,
  ) => void;
  reorderStreamChannels: (orderedChannelNames: string[]) => void;
  renameOrMergeStreamChannels: (
    fromNames: string[],
    targetName: string,
  ) => number;
  batchUpdateStreamChannels: (
    channelNames: string[],
    update: {
      topic?: string;
      tags?: string[];
      tagsMode?: "append" | "replace";
    },
  ) => number;
  deleteStreamChannels: (channelNames: string[]) => number;
  reorderActiveStreams: (
    fromIndex: number,
    toIndex: number,
    targetTabKey?: string | null,
  ) => void;
  reorderVaultStreams: (sortOrderById: Record<string, number>) => void;
  updateStreamerState: (patch: Partial<StreamerState>) => void;
  updateActiveTabSettings: (
    patch: Partial<
      Pick<
        StreamPreset,
        | "layoutMode"
        | "customRows"
        | "customCols"
        | "viewMode"
        | "sizingMode"
        | "playerMode"
        | "spotlightStreamId"
      >
    >,
    targetTabKey?: string | null,
  ) => void;
  openStreamPlaylistTab: (
    presetId: string,
    options?: { preview?: boolean },
  ) => void;
  promoteStreamPreviewTab: (presetId?: string) => void;
  openScratchMixTab: () => void;
  closeStreamTab: (tabKey: string) => void;
  closeOtherStreamTabs: (keepTabKey: string) => void;
  closeAllStreamTabs: () => void;
  reorderStreamTabs: (
    draggedPresetId: string,
    targetPresetId: string,
    position: "before" | "after",
  ) => void;
  createNewStreamPlaylistTab: (options?: {
    name?: string;
    folderId?: string | null;
    fromScratch?: boolean;
    streamIds?: string[];
    slots?: StackSlot[];
    viewMode?: StreamViewMode;
    layoutMode?: StreamLayoutMode;
    customCols?: number;
    playerMode?: "clean" | "native";
  }) => StreamPreset;
  moveStreamPlaylistToFolder: (
    presetId: string,
    folderId: string | null,
  ) => void;
  saveStreamPreset: (name: string, folderIdOrCategory?: string | null) => StreamPreset;
  loadStreamPreset: (presetId: string, mode?: "replace" | "append") => void;
  updateStreamPreset: (
    presetId: string,
    patch: Partial<
      Pick<
        StreamPreset,
        | "name"
        | "icon"
        | "category"
        | "folderId"
        | "pinned"
        | "sortOrder"
        | "layoutMode"
        | "customRows"
        | "customCols"
        | "viewMode"
        | "sizingMode"
        | "playerMode"
      >
    >,
  ) => void;
  updateStreamPresetMix: (presetId: string) => void;
  reorderStreamPresets: (orderedPresetIds: string[]) => void;
  reorderStreamPlaylistRow: (
    draggedId: string,
    targetId: string,
    position: "before" | "after",
    preserveFolder?: boolean,
  ) => void;
  deleteStreamPreset: (presetId: string) => void;

  // Audio Studio actions (device-local files + multi-track mixer)
  addAudioTrack: (
    track: Omit<AudioTrackRecord, "id" | "addedAt"> & {
      id?: string;
      addedAt?: number;
    },
  ) => AudioTrackRecord;
  updateAudioTrack: (id: string, patch: Partial<AudioTrackRecord>) => void;
  upsertPulledAudioTrack: (
    trackId: string,
    patch: Partial<AudioTrackRecord>,
    remoteMeta?: R2SyncedAudioTrackMeta,
  ) => void;
  applyAudioSyncPulled: (snapshot: AudioSyncSnapshotInput) => void;
  deleteAudioTracks: (ids: string[]) => Promise<void>;
  updateAudioFolder: (id: string, patch: Partial<AudioFolderRecord>) => void;
  addAudioFolder: (
    name: string,
    parentId?: string | null,
    color?: AudioFolderRecord["color"],
  ) => AudioFolderRecord;
  deleteAudioFolder: (id: string) => void;
  addAudioPlaylist: (
    name: string,
    trackIds?: string[],
    description?: string,
    color?: AudioPlaylistRecord["color"],
  ) => AudioPlaylistRecord;
  updateAudioPlaylist: (
    id: string,
    patch: Partial<AudioPlaylistRecord>,
  ) => void;
  deleteAudioPlaylist: (id: string) => void;
  addTracksToPlaylist: (playlistId: string, trackIds: string[]) => void;
  removeTrackFromPlaylist: (playlistId: string, trackId: string) => void;
  reorderPlaylistTracks: (
    playlistId: string,
    fromIndex: number,
    toIndex: number,
  ) => void;
  reorderAudioTracks: (sortOrderById: Record<string, number>) => void;
  updateAudioState: (
    patch:
      | Partial<AudioStudioState>
      | ((prev: AudioStudioState) => AudioStudioState),
  ) => void;
  playAudioTrack: (trackId: string, options?: { replaceMix?: boolean }) => void;
  addAudioMixSlot: (
    trackId: string,
    overrides?: Partial<Omit<AudioMixSlot, "slotId" | "trackId">>,
  ) => AudioMixSlot | null;
  updateAudioMixSlot: (slotId: string, patch: Partial<AudioMixSlot>) => void;
  updateAllAudioMixSlots: (
    updater: (slot: AudioMixSlot) => AudioMixSlot,
  ) => void;
  removeAudioMixSlot: (slotId: string) => void;
  clearAudioMixSlots: () => void;
  reorderAudioMixSlots: (fromIndex: number, toIndex: number) => void;
  saveAudioMixPreset: (
    name: string,
    category?: string,
    slotsOverride?: AudioMixSlot[],
  ) => AudioMixPreset;
  loadAudioMixPreset: (presetId: string) => void;
  deleteAudioMixPreset: (presetId: string) => void;
  recordAudioPlay: (trackId: string) => void;
  setAudioEqPreset: (eqPreset: AudioEqPreset) => void;

  // Contacts CRM
  addContact: (draft?: Partial<ContactRecord>) => ContactRecord;
  updateContact: (id: string, patch: Partial<ContactRecord>) => void;
  deleteContact: (id: string) => void;
  bulkUpdateContacts: (
    ids: string[],
    updater:
      | Partial<ContactRecord>
      | ((contact: ContactRecord) => Partial<ContactRecord>),
  ) => void;
  bulkDeleteContacts: (ids: string[]) => void;
  importContacts: (
    incoming: Partial<ContactRecord>[],
    options?: { duplicateStrategy?: "skip" | "merge" },
  ) => { added: number; merged: number; skipped: number };
  addContactCircle: (name: string, color: string, description?: string) => ContactCircle;
  updateContactCircle: (id: string, patch: Partial<ContactCircle>) => void;
  deleteContactCircle: (id: string) => void;

  // Personal Finance (Strictly Standalone)
  addFinanceAccount: (
    draft: Omit<FinanceAccount, "id" | "createdAt" | "updatedAt">,
  ) => FinanceAccount;
  updateFinanceAccount: (id: string, patch: Partial<FinanceAccount>) => void;
  deleteFinanceAccount: (id: string) => void;
  addFinanceCategory: (
    draft: Omit<FinanceCategory, "id" | "createdAt" | "updatedAt">,
  ) => FinanceCategory;
  updateFinanceCategory: (id: string, patch: Partial<FinanceCategory>) => void;
  deleteFinanceCategory: (id: string) => void;
  addFinanceTransaction: (
    draft: Omit<FinanceTransaction, "id" | "createdAt" | "updatedAt">,
  ) => FinanceTransaction;
  updateFinanceTransaction: (
    id: string,
    patch: Partial<FinanceTransaction>,
  ) => void;
  deleteFinanceTransaction: (id: string) => void;
  importFinanceTransactions: (
    drafts: Omit<FinanceTransaction, "id" | "createdAt" | "updatedAt">[],
  ) => number;
  addFinanceSubscription: (
    draft: Omit<FinanceSubscription, "id" | "createdAt" | "updatedAt">,
  ) => FinanceSubscription;
  updateFinanceSubscription: (
    id: string,
    patch: Partial<FinanceSubscription>,
  ) => void;
  deleteFinanceSubscription: (id: string) => void;
  logFinanceSubscriptionNow: (id: string, dateKey?: string) => void;
  skipFinanceSubscriptionCycle: (id: string) => void;
  runDueFinanceSubscriptions: () => number;
  updateFinanceSettings: (patch: Partial<FinanceSettings>) => void;

  // Languages (Standalone Absorption Studio)
  setActiveLanguageId: (languageId: string | null) => void;
  addLanguageProfile: (
    draft: Omit<LanguageProfile, "id" | "createdAt" | "updatedAt">,
  ) => LanguageProfile;
  updateLanguageProfile: (id: string, patch: Partial<LanguageProfile>) => void;
  deleteLanguageProfile: (id: string) => void;
  addLanguageDeck: (
    draft: Omit<LanguageDeck, "id" | "createdAt">,
  ) => LanguageDeck;
  updateLanguageDeck: (id: string, patch: Partial<LanguageDeck>) => void;
  deleteLanguageDeck: (id: string) => void;
  addLanguageItem: (
    draft: Omit<LanguageItem, "id" | "srs" | "createdAt" | "updatedAt"> & {
      srs?: LanguageItem["srs"];
    },
  ) => LanguageItem;
  updateLanguageItem: (id: string, patch: Partial<LanguageItem>) => void;
  deleteLanguageItem: (id: string) => void;
  reviewLanguageItem: (id: string, rating: LanguageSrsRating) => void;
  importLanguageItems: (
    languageId: string,
    drafts: Array<
      Omit<LanguageItem, "id" | "languageId" | "srs" | "createdAt" | "updatedAt">
    >,
  ) => number;

  // Settings, Sync & Reset
  quickPushWorkspace: () => Promise<boolean>;
  quickPullWorkspace: () => Promise<boolean>;
  quickPushR2: (options?: {
    forceFull?: boolean;
    bypassConflictCheck?: boolean;
  }) => Promise<boolean>;
  quickPullR2: () => Promise<boolean>;
  openWorkspaceR2PushConflictPrompt: () => Promise<boolean>;
  quickPushGist: () => Promise<boolean>;
  quickPullGist: () => Promise<boolean>;
  rebuildAndCompactGistShards: () => Promise<boolean>;

  // Dossier (Bio & Resume) actions
  updateDossierBio: (updater: (prev: DossierBio) => DossierBio) => void;
  updateDossierState: (
    updater: (prev: { bio: DossierBio; resumes: DossierResume[] }) => {
      bio?: DossierBio;
      resumes?: DossierResume[];
    },
  ) => void;
  addDossierResume: (
    draft?: Partial<Omit<DossierResume, "id" | "createdAt" | "updatedAt">>,
  ) => DossierResume;
  updateDossierResume: (
    id: string,
    patchOrUpdater:
      | Partial<DossierResume>
      | ((prev: DossierResume) => DossierResume),
  ) => void;
  duplicateDossierResume: (id: string, newTitle?: string) => DossierResume | null;
  deleteDossierResume: (id: string) => void;
  addDossierFolder: (name: string, icon?: string) => DossierFolder;
  updateDossierFolder: (id: string, patch: Partial<DossierFolder>) => void;
  deleteDossierFolder: (id: string) => void;
  reorderDossierFolders: (
    draggedId: string,
    targetId: string,
    position: "before" | "after",
  ) => void;
  moveDossierResumeToFolder: (resumeId: string, folderId: string | null) => void;

  upsertLevelUpResource: (
    draft: Partial<LevelUpResource> & { title: string },
  ) => LevelUpResource;
  deleteLevelUpResource: (id: string) => void;
  activateLevelUpResource: (
    resourceId: string,
    options?: {
      swapOutId?: string;
      swapAction?: "backlog" | "dropped";
      dropReason?: string;
      targetSlot?: number;
    },
  ) => boolean;
  logLevelUpSession: (
    resourceId: string,
    options?: {
      checkItemId?: string;
      manualProgressPercent?: number;
      logToTimeline?: boolean;
      sessionNote?: string;
    },
  ) => void;
  completeLevelUpResource: (resourceId: string) => void;
  dropLevelUpResource: (resourceId: string, dropReason?: string) => void;
  moveLevelUpResourceToBacklog: (resourceId: string) => void;
  upsertLevelUpSkill: (
    draft: Partial<LevelUpSkillNode> & { name: string },
  ) => LevelUpSkillNode;
  deleteLevelUpSkill: (id: string) => void;
  createLevelUpFamily: (
    name: string,
    initialDomain?: string,
  ) => { created: boolean; family: string };
  reorderLevelUpFamilies: (orderedFamilies: string[]) => void;
  reorderLevelUpDomains: (family: LevelUpFamily, orderedDomains: string[]) => void;
  moveLevelUpDomain: (
    fromFamily: LevelUpFamily,
    domainName: string,
    toFamily: LevelUpFamily,
    targetIndex?: number,
  ) => { moved: boolean; domain: string; reason?: string };
  batchUpdateLevelUpSkills: (
    updates: Array<{ id: string; patch: Partial<LevelUpSkillNode> }>,
  ) => void;
  updateLevelUpConfig: (patch: Partial<LevelUpConfig>) => void;
  updateLevelUpCompass: (
    updater: LevelUpCompass | ((prev: LevelUpCompass) => LevelUpCompass),
  ) => void;
  loadLevelUpStarterData: () => void;
  loadArchitectAiSkillPack: () => Omit<ApplySeedPackResult, "skills" | "config">;
  loadFamilySkillPack: (
    packId: string,
  ) => Omit<ApplySeedPackResult, "skills" | "config"> & { family: string };
  mirrorProofOfWorkToAchievement: (
    skillId: string,
    proofId: string,
  ) => { mirrored: boolean; entryId?: string };
  sendLevelUpNextStepToFocus: (resourceId: string) => Entry | null;

  updateSettings: (patch: Partial<WorkspaceSettings>) => void;
  updateGistConfig: (patch: Partial<GistSyncConfig>) => void;
  replaceWorkspace: (
    next: KansoWorkspace,
    toastMessage?: string,
    options?: {
      preserveLocalLibrary?: boolean;
      pulledBodies?: PulledBodiesPayload;
      toastKind?: ToastMessage["kind"];
    },
  ) => void;
  purgeWorkspaceSection: (
    toastMessage: string,
    updater: (prev: KansoWorkspace) => KansoWorkspace,
  ) => void;
  clearWorkspaceData: () => void;
  restoreSampleData: () => void;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);
const ToastContext = createContext<ToastContextValue | null>(null);
const GistSyncStatusContext =
  createContext<GistSyncStatusContextValue | null>(null);

export const WorkspaceProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const bootThemeRef = useRef<ReturnType<typeof loadCachedBootTheme> | null>(
    null,
  );
  if (bootThemeRef.current === null) {
    bootThemeRef.current = loadCachedBootTheme(STORAGE_WORKSPACE_KEY);
    if (bootThemeRef.current) {
      applyBootThemeToDocument(bootThemeRef.current);
    }
  }

  const [isWorkspaceHydrated, setIsWorkspaceHydrated] = useState(false);
  const [storageMode, setStorageMode] = useState<
    "indexeddb" | "localstorage-fallback"
  >("indexeddb");
  const [workspace, setWorkspace] = useState<KansoWorkspace>(() => {
    const empty = createEmptyWorkspace();
    const boot = bootThemeRef.current;
    if (!boot) return empty;
    return {
      ...empty,
      settings: {
        ...empty.settings,
        theme: boot.theme,
        colorMode: boot.colorMode,
        ...(boot.fontBody ? { fontBody: boot.fontBody } : {}),
        ...(boot.fontDisplay ? { fontDisplay: boot.fontDisplay } : {}),
        ...(boot.fontNotes ? { fontNotes: boot.fontNotes } : {}),
        ...(boot.fontMono ? { fontMono: boot.fontMono } : {}),
      },
    };
  });
  const [gistConfig, setGistConfig] = useState<GistSyncConfig>(
    loadInitialGistConfig,
  );
  const [syncProvider, setSyncProviderState] = useState<WorkspaceSyncProvider>(
    () => loadInitialSyncProvider(loadInitialGistConfig()),
  );
  const [r2SyncConfig, setR2SyncConfig] = useState<R2WorkspaceSyncConfig>(
    () => loadInitialR2SyncConfig(loadInitialGistConfig()),
  );
  const [r2WorkerConfigured, setR2WorkerConfigured] = useState<boolean>(() =>
    isBookSyncConfigured(loadBookSyncConfig()),
  );
  const [gistSyncBusy, setGistSyncBusy] = useState<"push" | "pull" | null>(
    null,
  );
  const [autoPushStatus, setAutoPushStatus] = useState<AutoPushStatus>({
    phase: "idle",
    secondsRemaining: null,
    hasPendingChanges: false,
    lastAutoPushedAt: null,
    conflictRemoteUpdatedAt: null,
    message: null,
  });
  const [autoPullStatus, setAutoPullStatus] = useState<AutoPullStatus>({
    phase: "idle",
    hasRemoteUpdate: false,
    lastCheckedAt: null,
    lastAutoPulledAt: null,
    remoteUpdatedAt: null,
    message: null,
  });
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [r2PushConflictPrompt, setR2PushConflictPrompt] = useState<{
    conflict: R2WorkspacePushConflictInfo;
    busyAction: R2ConflictAction | null;
    forceFull?: boolean;
    resolve: (ok: boolean) => void;
  } | null>(null);
  const r2ConflictModalOpenRef = useRef(false);

  const latestWorkspaceRef = useRef<KansoWorkspace>(workspace);
  latestWorkspaceRef.current = workspace;
  const committedWorkspaceRef = useRef<KansoWorkspace>(workspace);
  const isWorkspaceHydratedRef = useRef(isWorkspaceHydrated);
  isWorkspaceHydratedRef.current = isWorkspaceHydrated;
  const storageModeRef = useRef(storageMode);
  storageModeRef.current = storageMode;
  const latestGistConfigRef = useRef<GistSyncConfig>(gistConfig);
  latestGistConfigRef.current = gistConfig;
  const latestSyncProviderRef = useRef<WorkspaceSyncProvider>(syncProvider);
  latestSyncProviderRef.current = syncProvider;
  const latestR2SyncConfigRef = useRef<R2WorkspaceSyncConfig>(r2SyncConfig);
  latestR2SyncConfigRef.current = r2SyncConfig;
  const latestR2WorkerConfiguredRef = useRef<boolean>(r2WorkerConfigured);
  latestR2WorkerConfiguredRef.current = r2WorkerConfigured;
  const latestGistSyncBusyRef = useRef<"push" | "pull" | null>(gistSyncBusy);
  latestGistSyncBusyRef.current = gistSyncBusy;
  const isAndroidBackgrounded = useAndroidBackgroundState();
  const isAndroidBackgroundedRef = useRef(isAndroidBackgrounded);
  isAndroidBackgroundedRef.current = isAndroidBackgrounded;
  const wasAndroidBackgroundedRef = useRef(false);
  const hasUserMutatedRef = useRef(false);
  const skipInitialPersistRef = useRef(true);
  const quotaToastShownRef = useRef(false);
  const idbWriteQueueRef = useRef<Promise<boolean>>(Promise.resolve(true));
  const persistTimerRef = useRef<number | null>(null);
  const prevSyncableWsRef = useRef<KansoWorkspace>(workspace);
  const suppressAutoPushDirtyRef = useRef(false);
  const autoPushDirtyRef = useRef(loadInitialGistDirtyFlag());
  const autoPushConflictRef = useRef(false);
  const autoPushDeadlineRef = useRef<number | null>(null);
  const autoPushTimerRef = useRef<number | null>(null);
  const autoPushTickRef = useRef<number | null>(null);
  const autoPushSyncedClearRef = useRef<number | null>(null);
  const autoPushConflictToastShownRef = useRef(false);
  const autoPullRetryTimerRef = useRef<number | null>(null);
  const autoPullPulledClearRef = useRef<number | null>(null);
  const lastAutoPullCheckAtRef = useRef<number>(0);
  const lastAutoPullConflictRemoteRef = useRef<string | null>(null);
  const initialAutoPullCheckedRef = useRef(false);

  const toastTimersRef = useRef<Map<string, number>>(new Map());
  const suppressFocusActionToastsRef = useRef(false);

  const setSuppressFocusActionToasts = useCallback((suppress: boolean) => {
    suppressFocusActionToastsRef.current = suppress;
  }, []);

  const dismissToast = useCallback((id: string) => {
    const timer = toastTimersRef.current.get(id);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      toastTimersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (
      text: string,
      tone: ToastMessage["tone"] = "neutral",
      options?: {
        title?: string;
        kind?: ToastMessage["kind"];
        action?: ToastMessage["action"];
        durationMs?: number;
      },
    ) => {
      const isSyncOrError =
        tone === "error" ||
        tone === "warning" ||
        options?.kind === "offline" ||
        options?.kind === "sync-error" ||
        options?.kind === "sync";
      if (suppressFocusActionToastsRef.current && !isSyncOrError) {
        return;
      }
      const id = uid("toast");
      const durationMs =
        options?.durationMs ??
        (options?.action
          ? 7500
          : tone === "error" || tone === "warning"
            ? 5000
            : 3400);
      setToasts((prev) => [
        ...prev.slice(-3),
        {
          id,
          text,
          tone,
          title: options?.title,
          kind: options?.kind,
          action: options?.action,
        },
      ]);
      const timer = window.setTimeout(() => {
        toastTimersRef.current.delete(id);
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, durationMs);
      toastTimersRef.current.set(id, timer);
    },
    [],
  );

  const enqueueIdbWorkspaceSave = useCallback((ws: KansoWorkspace) => {
    const task = idbWriteQueueRef.current
      .catch(() => true)
      .then(async () => {
        try {
          await libraryDb.saveWorkspaceSnapshot(ws);
          return true;
        } catch {
          return false;
        }
      });
    idbWriteQueueRef.current = task;
    return task;
  }, []);

  // Debounce durable persistence (350ms) to IndexedDB primary (with localStorage pending delta protection) or compact localStorage fallback
  useEffect(() => {
    if (!isWorkspaceHydrated) return;
    if (skipInitialPersistRef.current) {
      skipInitialPersistRef.current = false;
      return;
    }

    saveCachedBootTheme(workspace.settings);

    if (storageMode === "indexeddb") {
      savePendingWorkspaceDelta(committedWorkspaceRef.current, workspace);
    }

    if (persistTimerRef.current !== null) {
      window.clearTimeout(persistTimerRef.current);
    }
    persistTimerRef.current = window.setTimeout(() => {
      persistTimerRef.current = null;
      const snapshot = latestWorkspaceRef.current;
      const persisted = toPersistedWorkspaceSnapshot(snapshot);
      if (storageModeRef.current === "indexeddb") {
        void enqueueIdbWorkspaceSave(persisted).then((idbOk) => {
          if (idbOk) {
            committedWorkspaceRef.current = snapshot;
            if (latestWorkspaceRef.current === snapshot) {
              clearPendingWorkspaceDelta();
            }
          } else if (!quotaToastShownRef.current) {
            quotaToastShownRef.current = true;
            pushToast(
              "Browser storage is full — free up space in Settings → Storage.",
              "error",
            );
          }
        });
      } else {
        const lsResult = persistWorkspaceToLocalStorage(persisted);
        if (lsResult === "failed" && !quotaToastShownRef.current) {
          quotaToastShownRef.current = true;
          pushToast(
            "Browser storage is full — free up space in Settings → Storage.",
            "error",
          );
        }
      }
    }, 350);
    return () => {
      if (persistTimerRef.current !== null) {
        window.clearTimeout(persistTimerRef.current);
        persistTimerRef.current = null;
      }
    };
  }, [workspace, isWorkspaceHydrated, storageMode, enqueueIdbWorkspaceSave, pushToast]);

  // Flush pending delta synchronously and trigger IndexedDB commit if tab is hidden, closed, or refreshed
  useEffect(() => {
    const flushNow = (alsoIdb: boolean) => {
      if (!isWorkspaceHydratedRef.current) return;
      if (persistTimerRef.current !== null) {
        window.clearTimeout(persistTimerRef.current);
        persistTimerRef.current = null;
      }
      const snapshot = latestWorkspaceRef.current;
      saveCachedBootTheme(snapshot.settings);
      if (storageModeRef.current === "indexeddb") {
        savePendingWorkspaceDelta(committedWorkspaceRef.current, snapshot);
        if (alsoIdb) {
          const persisted = toPersistedWorkspaceSnapshot(snapshot);
          void enqueueIdbWorkspaceSave(persisted).then((ok) => {
            if (ok) {
              committedWorkspaceRef.current = snapshot;
              if (latestWorkspaceRef.current === snapshot) {
                clearPendingWorkspaceDelta();
              }
            }
          });
        }
      } else {
        persistWorkspaceToLocalStorage(toPersistedWorkspaceSnapshot(snapshot));
      }
    };
    const handlePageHide = () => flushNow(true);
    const handleBeforeUnload = () => flushNow(false);
    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        flushNow(true);
      }
    };
    window.addEventListener("pagehide", handlePageHide);
    window.addEventListener("beforeunload", handleBeforeUnload);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      window.removeEventListener("pagehide", handlePageHide);
      window.removeEventListener("beforeunload", handleBeforeUnload);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [enqueueIdbWorkspaceSave]);

  // Persist gist, R2 workspace sync, and active provider configs locally
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_GIST_KEY, JSON.stringify(gistConfig));
    } catch {
      // Ignore
    }
  }, [gistConfig]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_R2_SYNC_KEY, JSON.stringify(r2SyncConfig));
    } catch {
      // Ignore
    }
  }, [r2SyncConfig]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_SYNC_PROVIDER_KEY, syncProvider);
    } catch {
      // Ignore
    }
  }, [syncProvider]);

  useEffect(() => {
    const syncR2Ready = () => {
      setR2WorkerConfigured(isBookSyncConfigured(loadBookSyncConfig()));
    };
    window.addEventListener(BOOK_SYNC_CONFIG_CHANGED_EVENT, syncR2Ready);
    window.addEventListener("storage", syncR2Ready);
    return () => {
      window.removeEventListener(BOOK_SYNC_CONFIG_CHANGED_EVENT, syncR2Ready);
      window.removeEventListener("storage", syncR2Ready);
    };
  }, []);

  const clearAutoPushTimers = useCallback(() => {
    if (autoPushTimerRef.current !== null) {
      window.clearTimeout(autoPushTimerRef.current);
      autoPushTimerRef.current = null;
    }
    if (autoPushTickRef.current !== null) {
      window.clearInterval(autoPushTickRef.current);
      autoPushTickRef.current = null;
    }
    if (autoPushSyncedClearRef.current !== null) {
      window.clearTimeout(autoPushSyncedClearRef.current);
      autoPushSyncedClearRef.current = null;
    }
    autoPushDeadlineRef.current = null;
  }, []);

  const dismissAutoPushNotice = useCallback(() => {
    autoPushConflictRef.current = false;
    autoPushConflictToastShownRef.current = false;
    setAutoPushStatus((prev) => ({
      ...prev,
      phase: "idle",
      secondsRemaining: null,
      conflictRemoteUpdatedAt: null,
      message: null,
    }));
  }, []);

  const scheduleAutoPushCountdownRef = useRef<(delaySec?: number) => void>(
    () => {},
  );

  const runSafeAutoPush = useCallback(async () => {
    const cfg = latestGistConfigRef.current;
    const provider = latestSyncProviderRef.current;
    const r2Cfg = latestR2SyncConfigRef.current;
    const isProviderReady =
      provider === "r2"
        ? latestR2WorkerConfiguredRef.current
        : Boolean(cfg.token.trim() && cfg.gistId.trim());

    if (!cfg.autoPushEnabled || !isProviderReady) {
      clearAutoPushTimers();
      return;
    }
    if (isAndroidBackgroundedRef.current) {
      clearAutoPushTimers();
      return;
    }
    if (autoPushConflictRef.current) return;

    if (typeof navigator !== "undefined" && !navigator.onLine) {
      clearAutoPushTimers();
      setAutoPushStatus((prev) => ({
        ...prev,
        phase: "offline",
        secondsRemaining: null,
        hasPendingChanges: true,
        message: "Offline — waiting to reconnect",
      }));
      return;
    }

    if (latestGistSyncBusyRef.current !== null) {
      scheduleAutoPushCountdownRef.current(2);
      return;
    }

    const providerLabel = provider === "r2" ? "Cloudflare R2" : "Gist";
    clearAutoPushTimers();
    latestGistSyncBusyRef.current = "push";
    setGistSyncBusy("push");
    setAutoPushStatus((prev) => ({
      ...prev,
      phase: "checking",
      secondsRemaining: null,
      hasPendingChanges: true,
      message:
        provider === "r2" ? "Checking remote R2..." : "Checking remote Gist...",
    }));

    try {
      const workerCfg = provider === "r2" ? loadBookSyncConfig() : undefined;
      const remoteUpdatedAt =
        provider === "r2"
          ? await fetchRemoteR2UpdatedAt(workerCfg)
          : await fetchRemoteGistUpdatedAt(cfg);
      const knownSyncStr =
        provider === "r2"
          ? r2Cfg.lastRemoteUpdatedAt || r2Cfg.lastSyncedAt
          : cfg.lastRemoteUpdatedAt || cfg.lastSyncedAt;
      const remoteMs = remoteUpdatedAt ? Date.parse(remoteUpdatedAt) : NaN;
      const knownMs = knownSyncStr ? Date.parse(knownSyncStr) : NaN;

      if (
        !Number.isNaN(remoteMs) &&
        !Number.isNaN(knownMs) &&
        remoteMs > knownMs + 1000
      ) {
        autoPushConflictRef.current = true;
        autoPushDirtyRef.current = true;
        persistGistDirtyFlag(true);
        setAutoPushStatus((prev) => ({
          ...prev,
          phase: "conflict",
          secondsRemaining: null,
          hasPendingChanges: true,
          conflictRemoteUpdatedAt: remoteUpdatedAt,
          message: `Remote ${providerLabel} is newer. Pull before pushing.`,
        }));
        if (!autoPushConflictToastShownRef.current) {
          autoPushConflictToastShownRef.current = true;
          pushToast(
            `Auto-push paused: remote ${providerLabel} has newer changes. Pull before pushing.`,
            "error",
          );
        }
        return;
      }

      setAutoPushStatus((prev) => ({
        ...prev,
        phase: "pushing",
        secondsRemaining: null,
        hasPendingChanges: true,
        message: "Auto-pushing...",
      }));

      const snapshot = latestWorkspaceRef.current;
      let updatedAt: string;
      let changedFilesCount: number;
      let skippedNoChanges = false;

      if (provider === "r2") {
        const result = await pushWorkspaceToR2(snapshot, r2Cfg, workerCfg);
        updatedAt = result.updatedAt;
        skippedNoChanges = result.skippedNoChanges;
        changedFilesCount =
          result.uploadedSectionCount +
          result.uploadedObjectCount +
          result.deletedObjectCount;
        setR2SyncConfig((prev) => ({
          ...prev,
          lastSyncedAt: result.updatedAt,
          lastRemoteUpdatedAt: result.updatedAt,
          lastDirection: "push",
        }));
      } else {
        const result = await pushWorkspaceToGist(snapshot, cfg);
        updatedAt = result.updatedAt;
        skippedNoChanges = Boolean(result.skippedNoChanges);
        changedFilesCount =
          result.uploadedSectionCount +
          result.uploadedShardCount +
          result.deletedShardCount;
        setGistConfig((prev) => ({
          ...prev,
          gistId: result.gistId,
          lastSyncedAt: result.updatedAt,
          lastRemoteUpdatedAt: result.updatedAt,
          lastDirection: "push",
        }));
      }

      const editedDuringPush = hasSyncableWorkspaceChanged(
        snapshot,
        latestWorkspaceRef.current,
      );

      autoPushConflictRef.current = false;
      autoPushConflictToastShownRef.current = false;
      lastAutoPullConflictRemoteRef.current = null;
      setAutoPullStatus((prev) =>
        prev.phase === "conflict"
          ? {
              ...prev,
              phase: "idle",
              hasRemoteUpdate: false,
              remoteUpdatedAt: updatedAt,
              message: null,
            }
          : prev,
      );

      if (editedDuringPush) {
        autoPushDirtyRef.current = true;
        persistGistDirtyFlag(true);
        scheduleAutoPushCountdownRef.current();
        return;
      }

      autoPushDirtyRef.current = false;
      persistGistDirtyFlag(false);
      const unitLabel = provider === "r2" ? "part" : "file";
      setAutoPushStatus({
        phase: "synced",
        secondsRemaining: null,
        hasPendingChanges: false,
        lastAutoPushedAt: updatedAt,
        conflictRemoteUpdatedAt: null,
        message: skippedNoChanges
          ? "Up to date"
          : `Auto-pushed (${changedFilesCount} ${unitLabel}${changedFilesCount === 1 ? "" : "s"})`,
      });

      if (
        !skippedNoChanges &&
        cfg.autoPushIndicatorEnabled !== false &&
        cfg.autoPushIndicatorStyle === "toast"
      ) {
        pushToast(
          `Auto-pushed ${changedFilesCount} updated ${unitLabel}${changedFilesCount === 1 ? "" : "s"} to ${provider === "r2" ? "Cloudflare R2" : "GitHub Gist"}`,
          "success",
        );
      }

      autoPushSyncedClearRef.current = window.setTimeout(() => {
        autoPushSyncedClearRef.current = null;
        setAutoPushStatus((prev) =>
          prev.phase === "synced"
            ? { ...prev, phase: "idle", message: null }
            : prev,
        );
      }, 5000);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Auto-push failed.";
      setAutoPushStatus((prev) => ({
        ...prev,
        phase: "error",
        secondsRemaining: null,
        hasPendingChanges: autoPushDirtyRef.current,
        message: msg,
      }));
      pushToast(`Auto-push failed: ${msg}`, "error");
    } finally {
      latestGistSyncBusyRef.current = null;
      setGistSyncBusy(null);
    }
  }, [clearAutoPushTimers, pushToast]);

  const scheduleAutoPushCountdown = useCallback(
    (overrideDelaySec?: number) => {
      const cfg = latestGistConfigRef.current;
      const provider = latestSyncProviderRef.current;
      const isProviderReady =
        provider === "r2"
          ? latestR2WorkerConfiguredRef.current
          : Boolean(cfg.token.trim() && cfg.gistId.trim());
      if (!cfg.autoPushEnabled || !isProviderReady || autoPushConflictRef.current) {
        return;
      }

      if (isAndroidBackgroundedRef.current) {
        clearAutoPushTimers();
        setAutoPushStatus((prev) =>
          prev.phase === "pending" &&
          prev.secondsRemaining === null &&
          prev.hasPendingChanges &&
          prev.message === "Paused while in background"
            ? prev
            : {
                ...prev,
                phase: "pending",
                secondsRemaining: null,
                hasPendingChanges: true,
                conflictRemoteUpdatedAt: null,
                message: "Paused while in background",
              },
        );
        return;
      }

      if (typeof navigator !== "undefined" && !navigator.onLine) {
        clearAutoPushTimers();
        setAutoPushStatus((prev) => ({
          ...prev,
          phase: "offline",
          secondsRemaining: null,
          hasPendingChanges: true,
          message: "Offline — waiting to reconnect",
        }));
        return;
      }

      const delaySec =
        overrideDelaySec ?? clampAutoPushDelaySeconds(cfg.autoPushDelaySeconds);
      clearAutoPushTimers();
      const deadline = Date.now() + delaySec * 1000;
      autoPushDeadlineRef.current = deadline;

      setAutoPushStatus((prev) => ({
        ...prev,
        phase: "pending",
        secondsRemaining: delaySec,
        hasPendingChanges: true,
        conflictRemoteUpdatedAt: null,
        message: `Auto-push in ${delaySec}s`,
      }));

      autoPushTickRef.current = window.setInterval(() => {
        if (autoPushDeadlineRef.current === null) return;
        const remaining = Math.max(
          0,
          Math.ceil((autoPushDeadlineRef.current - Date.now()) / 1000),
        );
        setAutoPushStatus((prev) => {
          if (prev.phase !== "pending") return prev;
          if (prev.secondsRemaining === remaining) return prev;
          return {
            ...prev,
            secondsRemaining: remaining,
            message: `Auto-push in ${remaining}s`,
          };
        });
      }, 1000);

      autoPushTimerRef.current = window.setTimeout(() => {
        void runSafeAutoPush();
      }, delaySec * 1000);
    },
    [clearAutoPushTimers, runSafeAutoPush],
  );

  scheduleAutoPushCountdownRef.current = scheduleAutoPushCountdown;

  // Detect syncable workspace changes for Safe Hybrid Auto-Push
  useEffect(() => {
    const prevWs = prevSyncableWsRef.current;
    prevSyncableWsRef.current = workspace;

    if (suppressAutoPushDirtyRef.current) {
      suppressAutoPushDirtyRef.current = false;
      return;
    }
    if (!hasUserMutatedRef.current) return;
    if (!hasSyncableWorkspaceChanged(prevWs, workspace)) return;

    autoPushDirtyRef.current = true;
    persistGistDirtyFlag(true);
    const cfg = latestGistConfigRef.current;
    const provider = latestSyncProviderRef.current;
    const isProviderReady =
      provider === "r2"
        ? latestR2WorkerConfiguredRef.current
        : Boolean(cfg.token.trim() && cfg.gistId.trim());
    if (!cfg.autoPushEnabled || !isProviderReady) {
      return;
    }
    if (autoPushConflictRef.current) {
      setAutoPushStatus((prev) => ({
        ...prev,
        hasPendingChanges: true,
      }));
      return;
    }
    scheduleAutoPushCountdown();
  }, [workspace, scheduleAutoPushCountdown]);

  // Listen to body edits (Note/ListItem bodies, pasted Note Images, AI Vault transcripts) for Auto-Push
  useEffect(() => {
    const handleSyncBodyDirty = (e: Event) => {
      if (suppressAutoPushDirtyRef.current) return;
      const detail = (
        e as CustomEvent<{ kind?: SyncDirtyKind; id?: string }>
      ).detail;
      const cfg = latestGistConfigRef.current;
      const provider = latestSyncProviderRef.current;
      const r2Cfg = latestR2SyncConfigRef.current;
      const syncAi =
        provider === "r2" ? Boolean(r2Cfg.syncAiChats) : Boolean(cfg.syncAiChats);
      const syncNotes =
        provider === "r2"
          ? r2Cfg.syncNoteBodies !== false
          : cfg.syncNoteBodies !== false;
      if (detail?.kind === "ai" && !syncAi) return;
      if (
        (detail?.kind === "note" ||
          detail?.kind === "listItem" ||
          detail?.kind === "image") &&
        !syncNotes
      ) {
        return;
      }

      hasUserMutatedRef.current = true;
      autoPushDirtyRef.current = true;
      persistGistDirtyFlag(true);
      const isProviderReady =
        provider === "r2"
          ? latestR2WorkerConfiguredRef.current
          : Boolean(cfg.token.trim() && cfg.gistId.trim());
      if (!cfg.autoPushEnabled || !isProviderReady) {
        return;
      }
      if (autoPushConflictRef.current) {
        setAutoPushStatus((prev) => ({
          ...prev,
          hasPendingChanges: true,
        }));
        return;
      }
      scheduleAutoPushCountdown();
    };

    window.addEventListener(SYNC_BODY_DIRTY_EVENT, handleSyncBodyDirty);
    return () =>
      window.removeEventListener(SYNC_BODY_DIRTY_EVENT, handleSyncBodyDirty);
  }, [scheduleAutoPushCountdown]);

  // React to Auto-Push config toggles / delay updates & online/offline changes
  useEffect(() => {
    const isActive =
      Boolean(gistConfig.autoPushEnabled) &&
      (syncProvider === "r2"
        ? r2WorkerConfigured
        : Boolean(gistConfig.token.trim()) && Boolean(gistConfig.gistId.trim()));

    if (!isActive) {
      clearAutoPushTimers();
      autoPushConflictRef.current = false;
      autoPushConflictToastShownRef.current = false;
      setAutoPushStatus((prev) =>
        prev.phase === "idle" && !prev.hasPendingChanges && !prev.message
          ? prev
          : {
              phase: "idle",
              secondsRemaining: null,
              hasPendingChanges: false,
              lastAutoPushedAt: prev.lastAutoPushedAt,
              conflictRemoteUpdatedAt: null,
              message: null,
            },
      );
      return;
    }

    if (
      autoPushDirtyRef.current &&
      !autoPushConflictRef.current &&
      latestGistSyncBusyRef.current === null
    ) {
      scheduleAutoPushCountdown();
    }
  }, [
    syncProvider,
    r2WorkerConfigured,
    gistConfig.autoPushEnabled,
    gistConfig.autoPushDelaySeconds,
    gistConfig.token,
    gistConfig.gistId,
    clearAutoPushTimers,
    scheduleAutoPushCountdown,
  ]);

  useEffect(() => {
    const handleOnline = () => {
      if (isAndroidBackgroundedRef.current) return;
      const cfg = latestGistConfigRef.current;
      const provider = latestSyncProviderRef.current;
      const isProviderReady =
        provider === "r2"
          ? latestR2WorkerConfiguredRef.current
          : Boolean(cfg.token.trim() && cfg.gistId.trim());
      if (
        cfg.autoPushEnabled &&
        isProviderReady &&
        autoPushDirtyRef.current &&
        !autoPushConflictRef.current
      ) {
        scheduleAutoPushCountdown(
          Math.min(5, clampAutoPushDelaySeconds(cfg.autoPushDelaySeconds)),
        );
      }
    };
    const handleOffline = () => {
      const cfg = latestGistConfigRef.current;
      if (
        cfg.autoPushEnabled &&
        autoPushDirtyRef.current &&
        !autoPushConflictRef.current
      ) {
        clearAutoPushTimers();
        setAutoPushStatus((prev) => ({
          ...prev,
          phase: "offline",
          secondsRemaining: null,
          hasPendingChanges: true,
          message: "Offline — waiting to reconnect",
        }));
      }
    };
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      clearAutoPushTimers();
    };
  }, [clearAutoPushTimers, scheduleAutoPushCountdown]);

  const clearAutoPullTimers = useCallback(() => {
    if (autoPullRetryTimerRef.current !== null) {
      window.clearTimeout(autoPullRetryTimerRef.current);
      autoPullRetryTimerRef.current = null;
    }
    if (autoPullPulledClearRef.current !== null) {
      window.clearTimeout(autoPullPulledClearRef.current);
      autoPullPulledClearRef.current = null;
    }
  }, []);

  const dismissAutoPullNotice = useCallback(() => {
    lastAutoPullConflictRemoteRef.current = null;
    setAutoPullStatus((prev) => ({
      ...prev,
      phase: "idle",
      hasRemoteUpdate: false,
      message: null,
    }));
  }, []);

  const replaceWorkspaceRef = useRef<
    (
      next: KansoWorkspace,
      toastMessage?: string,
      options?: {
        preserveLocalLibrary?: boolean;
        pulledBodies?: PulledBodiesPayload;
      },
    ) => void
  >(() => {});

  const runSafeAutoPullCheck = useCallback(
    async (trigger: "boot" | "resume" | "reconnect" | "manual") => {
      const cfg = latestGistConfigRef.current;
      const provider = latestSyncProviderRef.current;
      const r2Cfg = latestR2SyncConfigRef.current;
      const isPullReady =
        provider === "r2"
          ? latestR2WorkerConfiguredRef.current
          : Boolean(cfg.gistId.trim());

      if (!cfg.autoPullEnabled || !isPullReady) {
        clearAutoPullTimers();
        return;
      }
      if (trigger !== "manual" && isAndroidBackgroundedRef.current) {
        clearAutoPullTimers();
        return;
      }

      const mode = cfg.autoPullCheckMode ?? "resume-cooldown";
      if (trigger === "resume") {
        if (mode === "boot-only") return;
        const elapsedMs = Date.now() - lastAutoPullCheckAtRef.current;
        if (mode === "resume-cooldown") {
          const cooldownMs =
            clampAutoPullCooldownSeconds(cfg.autoPullCooldownSeconds) * 1000;
          if (elapsedMs < cooldownMs) return;
        } else if (elapsedMs < 2000) {
          // Deduplicate paired focus + visibilitychange events on the same resume
          return;
        }
      }

      if (typeof navigator !== "undefined" && !navigator.onLine) {
        setAutoPullStatus((prev) => ({
          ...prev,
          phase: "offline",
          message: "Offline — will check on reconnect",
        }));
        return;
      }

      if (latestGistSyncBusyRef.current !== null) {
        if (
          (trigger === "boot" || trigger === "reconnect" || trigger === "manual") &&
          autoPullRetryTimerRef.current === null
        ) {
          autoPullRetryTimerRef.current = window.setTimeout(() => {
            autoPullRetryTimerRef.current = null;
            void runSafeAutoPullCheck(trigger);
          }, 2500);
        }
        return;
      }

      if (autoPullRetryTimerRef.current !== null) {
        window.clearTimeout(autoPullRetryTimerRef.current);
        autoPullRetryTimerRef.current = null;
      }
      if (autoPullPulledClearRef.current !== null) {
        window.clearTimeout(autoPullPulledClearRef.current);
        autoPullPulledClearRef.current = null;
      }

      const shortLabel = provider === "r2" ? "R2" : "Gist";
      const fullLabel = provider === "r2" ? "Cloudflare R2" : "GitHub Gist";

      lastAutoPullCheckAtRef.current = Date.now();
      latestGistSyncBusyRef.current = "pull";
      setGistSyncBusy("pull");
      setAutoPullStatus((prev) => ({
        ...prev,
        phase: "checking",
        message: `Checking ${shortLabel}...`,
      }));

      try {
        const workerCfg = provider === "r2" ? loadBookSyncConfig() : undefined;
        const remoteUpdatedAt =
          provider === "r2"
            ? await fetchRemoteR2UpdatedAt(workerCfg)
            : await fetchRemoteGistUpdatedAt(cfg);
        const nowIso = new Date().toISOString();
        const knownSyncStr =
          provider === "r2"
            ? r2Cfg.lastRemoteUpdatedAt || r2Cfg.lastSyncedAt
            : cfg.lastRemoteUpdatedAt || cfg.lastSyncedAt;
        const remoteMs = remoteUpdatedAt ? Date.parse(remoteUpdatedAt) : NaN;
        const knownMs = knownSyncStr ? Date.parse(knownSyncStr) : NaN;

        const remoteIsNewer =
          !Number.isNaN(remoteMs) &&
          (Number.isNaN(knownMs) || remoteMs > knownMs + 1000);

        if (!remoteIsNewer) {
          setAutoPullStatus((prev) => ({
            ...prev,
            phase: "idle",
            hasRemoteUpdate: false,
            lastCheckedAt: nowIso,
            remoteUpdatedAt: remoteUpdatedAt ?? prev.remoteUpdatedAt,
            message: null,
          }));
          return;
        }

        // Local has unpushed edits or active conflict -> pause and warn safely
        if (autoPushDirtyRef.current || autoPushConflictRef.current) {
          autoPushConflictRef.current = true;
          setAutoPullStatus((prev) => ({
            ...prev,
            phase: "conflict",
            hasRemoteUpdate: true,
            lastCheckedAt: nowIso,
            remoteUpdatedAt,
            message: `Remote ${shortLabel} is newer — local edits kept safe`,
          }));
          if (lastAutoPullConflictRemoteRef.current !== remoteUpdatedAt) {
            lastAutoPullConflictRemoteRef.current = remoteUpdatedAt;
            pushToast(
              `Auto-pull paused: remote ${shortLabel} is newer, but this device has unpushed local edits.`,
              "error",
            );
          }
          return;
        }

        setAutoPullStatus((prev) => ({
          ...prev,
          phase: "pulling",
          hasRemoteUpdate: true,
          lastCheckedAt: nowIso,
          remoteUpdatedAt,
          message: "Auto-pulling...",
        }));

        const preview =
          provider === "r2"
            ? await pullWorkspaceFromR2(workerCfg, latestWorkspaceRef.current)
            : await pullWorkspaceFromGist(cfg, latestWorkspaceRef.current);

        // Guard against edits made while the pull request was in flight
        if (autoPushDirtyRef.current) {
          autoPushConflictRef.current = true;
          setAutoPullStatus((prev) => ({
            ...prev,
            phase: "conflict",
            hasRemoteUpdate: true,
            lastCheckedAt: new Date().toISOString(),
            remoteUpdatedAt: preview.remoteUpdatedAt,
            message: `Remote ${shortLabel} is newer — local edits kept safe`,
          }));
          if (lastAutoPullConflictRemoteRef.current !== preview.remoteUpdatedAt) {
            lastAutoPullConflictRemoteRef.current = preview.remoteUpdatedAt;
            pushToast(
              "Auto-pull paused: local edits were made while fetching remote updates.",
              "error",
            );
          }
          return;
        }

        autoPushDirtyRef.current = false;
        persistGistDirtyFlag(false);
        autoPushConflictRef.current = false;
        autoPushConflictToastShownRef.current = false;
        lastAutoPullConflictRemoteRef.current = null;
        clearAutoPushTimers();

        replaceWorkspaceRef.current(preview.workspace, undefined, {
          preserveLocalLibrary: true,
          pulledBodies: {
            noteBodies: preview.noteBodies,
            listItemBodies: preview.listItemBodies,
            contactBodies: preview.contactBodies,
            noteImages: preview.noteImages,
            aiBodies: preview.aiBodies,
            syncedKinds: preview.syncedKinds,
            applyMode: preview.applyMode,
            validBodyIds: preview.validBodyIds,
            isLegacyV1: preview.isLegacyV1,
          },
        });

        if (provider === "r2") {
          setR2SyncConfig((prev) => ({
            ...prev,
            lastSyncedAt: preview.remoteUpdatedAt,
            lastRemoteUpdatedAt: preview.remoteUpdatedAt,
            lastDirection: "pull",
          }));
        } else {
          setGistConfig((prev) => ({
            ...prev,
            lastSyncedAt: preview.remoteUpdatedAt,
            lastRemoteUpdatedAt: preview.remoteUpdatedAt,
            lastDirection: "pull",
          }));
        }

        setAutoPushStatus((prev) => ({
          phase: "idle",
          secondsRemaining: null,
          hasPendingChanges: false,
          lastAutoPushedAt: prev.lastAutoPushedAt,
          conflictRemoteUpdatedAt: null,
          message: null,
        }));

        setAutoPullStatus({
          phase: "pulled",
          hasRemoteUpdate: false,
          lastCheckedAt: new Date().toISOString(),
          lastAutoPulledAt: preview.remoteUpdatedAt,
          remoteUpdatedAt: preview.remoteUpdatedAt,
          message: "Auto-pulled",
        });

        if (
          cfg.autoPullIndicatorEnabled !== false &&
          cfg.autoPullIndicatorStyle === "toast"
        ) {
          pushToast(
            `Auto-pulled latest workspace from ${fullLabel}`,
            "success",
          );
        }

        autoPullPulledClearRef.current = window.setTimeout(() => {
          autoPullPulledClearRef.current = null;
          setAutoPullStatus((prev) =>
            prev.phase === "pulled"
              ? { ...prev, phase: "idle", message: null }
              : prev,
          );
        }, 5000);
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : "Auto-pull check failed.";
        setAutoPullStatus((prev) => ({
          ...prev,
          phase: "error",
          lastCheckedAt: new Date().toISOString(),
          message: msg,
        }));
        if (
          cfg.autoPullIndicatorEnabled !== false &&
          cfg.autoPullIndicatorStyle === "toast"
        ) {
          pushToast(`Auto-pull failed: ${msg}`, "error");
        }
      } finally {
        latestGistSyncBusyRef.current = null;
        setGistSyncBusy(null);
      }
    },
    [clearAutoPullTimers, clearAutoPushTimers, pushToast],
  );

  const checkAutoPullNow = useCallback(async () => {
    await runSafeAutoPullCheck("manual");
  }, [runSafeAutoPullCheck]);

  // Trigger Clean-State Auto-Pull on initial boot / toggle enable, app resume, and reconnect
  useEffect(() => {
    if (!isWorkspaceHydrated) return;
    const isActive =
      Boolean(gistConfig.autoPullEnabled) &&
      (syncProvider === "r2"
        ? r2WorkerConfigured
        : Boolean(gistConfig.gistId.trim()));

    if (!isActive) {
      initialAutoPullCheckedRef.current = false;
      clearAutoPullTimers();
      lastAutoPullConflictRemoteRef.current = null;
      setAutoPullStatus((prev) =>
        prev.phase === "idle" && !prev.hasRemoteUpdate && !prev.message
          ? prev
          : {
              phase: "idle",
              hasRemoteUpdate: false,
              lastCheckedAt: prev.lastCheckedAt,
              lastAutoPulledAt: prev.lastAutoPulledAt,
              remoteUpdatedAt: prev.remoteUpdatedAt,
              message: null,
            },
      );
      return;
    }

    if (!initialAutoPullCheckedRef.current && !isAndroidBackgroundedRef.current) {
      initialAutoPullCheckedRef.current = true;
      void runSafeAutoPullCheck("boot");
    }

    const handleVisibilityChange = () => {
      if (
        document.visibilityState === "visible" &&
        !isAndroidBackgroundedRef.current
      ) {
        void runSafeAutoPullCheck("resume");
      }
    };
    const handleFocus = () => {
      if (isAndroidBackgroundedRef.current) return;
      void runSafeAutoPullCheck("resume");
    };
    const handleOnline = () => {
      if (isAndroidBackgroundedRef.current) return;
      void runSafeAutoPullCheck("reconnect");
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("focus", handleFocus);
    window.addEventListener("online", handleOnline);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("focus", handleFocus);
      window.removeEventListener("online", handleOnline);
      clearAutoPullTimers();
    };
  }, [
    isWorkspaceHydrated,
    syncProvider,
    r2WorkerConfigured,
    gistConfig.autoPullEnabled,
    gistConfig.gistId,
    gistConfig.autoPullCheckMode,
    gistConfig.autoPullCooldownSeconds,
    clearAutoPullTimers,
    runSafeAutoPullCheck,
  ]);

  // Pause sync polling/countdowns while Android is backgrounded and resume on foreground return
  useEffect(() => {
    const wasBackgrounded = wasAndroidBackgroundedRef.current;
    wasAndroidBackgroundedRef.current = isAndroidBackgrounded;

    if (isAndroidBackgrounded) {
      clearAutoPushTimers();
      clearAutoPullTimers();
      return;
    }

    if (wasBackgrounded && !isAndroidBackgrounded) {
      const cfg = latestGistConfigRef.current;
      const provider = latestSyncProviderRef.current;
      const isPushReady =
        provider === "r2"
          ? latestR2WorkerConfiguredRef.current
          : Boolean(cfg.token.trim() && cfg.gistId.trim());
      if (
        cfg.autoPushEnabled &&
        isPushReady &&
        autoPushDirtyRef.current &&
        !autoPushConflictRef.current &&
        latestGistSyncBusyRef.current === null
      ) {
        scheduleAutoPushCountdown(
          Math.min(5, clampAutoPushDelaySeconds(cfg.autoPushDelaySeconds)),
        );
      }

      const isPullReady =
        provider === "r2"
          ? latestR2WorkerConfiguredRef.current
          : Boolean(cfg.gistId.trim());
      if (cfg.autoPullEnabled && isPullReady) {
        void runSafeAutoPullCheck(
          initialAutoPullCheckedRef.current ? "resume" : "boot",
        );
        initialAutoPullCheckedRef.current = true;
      }
    }
  }, [
    isAndroidBackgrounded,
    clearAutoPushTimers,
    clearAutoPullTimers,
    scheduleAutoPushCountdown,
    runSafeAutoPullCheck,
  ]);

  // Apply theme, UI style & light/dark mode to <html> and sync native Android StatusBar
  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute("data-theme", workspace.settings.theme);
    root.setAttribute("data-ui-style", workspace.settings.uiStyle ?? "editorial");
    if (workspace.settings.colorMode === "dark") {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
    void syncNativeStatusBar(
      workspace.settings.theme,
      workspace.settings.colorMode,
    );
  }, [
    workspace.settings.theme,
    workspace.settings.colorMode,
    workspace.settings.uiStyle,
  ]);

  // Apply typography CSS variables to <html>
  useEffect(() => {
    applyWorkspaceFonts(workspace.settings);
  }, [
    workspace.settings.fontBody,
    workspace.settings.fontDisplay,
    workspace.settings.fontNotes,
    workspace.settings.fontMono,
  ]);

  // Primary startup hydration from IndexedDB (migrating legacy localStorage + inline covers/bodies & deduplicating annotations)
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const idbAvailable = await isIndexedDbAvailable();
        if (cancelled) return;

        if (!idbAvailable) {
          const fallback = loadInitialWorkspaceState();
          committedWorkspaceRef.current = fallback.workspace;
          prevSyncableWsRef.current = fallback.workspace;
          suppressAutoPushDirtyRef.current = true;
          saveCachedBootTheme(fallback.workspace.settings);
          setStorageMode("localstorage-fallback");
          setWorkspace(fallback.workspace);
          setIsWorkspaceHydrated(true);
          return;
        }

        const [snapshot, dbBookmarks, dbHighlights] = await Promise.all([
          libraryDb.loadWorkspaceSnapshot().catch(() => null),
          libraryDb.getAllBookmarks().catch(() => []),
          libraryDb.getAllHighlights().catch(() => []),
        ]);
        if (cancelled) return;

        let lsWs: KansoWorkspace | null = null;
        let hasLegacyLsKey = false;
        try {
          const rawLs =
            typeof localStorage !== "undefined"
              ? localStorage.getItem(STORAGE_WORKSPACE_KEY)
              : null;
          if (rawLs) {
            hasLegacyLsKey = true;
            const parsedLs = JSON.parse(rawLs) as Partial<KansoWorkspace>;
            lsWs = normalizeParsedWorkspace(parsedLs);
          }
        } catch {
          lsWs = null;
        }

        const idbWs = snapshot?.workspace
          ? normalizeParsedWorkspace(snapshot.workspace as Partial<KansoWorkspace>)
          : null;

        let baseWorkspace: KansoWorkspace;
        if (idbWs && lsWs) {
          const lsTime = Date.parse(lsWs.updatedAt || "") || 0;
          const idbTime = Date.parse(idbWs.updatedAt || "") || 0;
          const lsMissingCovers = lsWs.books.some(
            (b) =>
              !b.coverDataUrl &&
              idbWs.books.some((hb) => hb.id === b.id && Boolean(hb.coverDataUrl)),
          );
          const lsEntryMap = new Map(lsWs.entries.map((e) => [e.id, e]));
          const lsMissingInlineImages = idbWs.entries.some((he) => {
            if (!he.content || !he.content.includes("data:image/")) {
              return false;
            }
            const lsEntry = lsEntryMap.get(he.id);
            return !lsEntry || he.content.length > lsEntry.content.length + 1024;
          });
          const preferIdb =
            idbTime > lsTime ||
            (idbTime === lsTime &&
              (lsMissingCovers ||
                lsMissingInlineImages ||
                idbWs.books.length >= lsWs.books.length));
          baseWorkspace = preferIdb ? idbWs : lsWs;
        } else if (idbWs) {
          baseWorkspace = idbWs;
        } else if (lsWs) {
          baseWorkspace = lsWs;
        } else {
          baseWorkspace = loadInitialWorkspaceState().workspace;
        }

        const pendingDelta = loadPendingWorkspaceDelta();
        if (pendingDelta) {
          const applied = applyPendingWorkspaceDelta(baseWorkspace, pendingDelta);
          if (applied.applied) {
            baseWorkspace =
              normalizeParsedWorkspace(applied.workspace) ?? applied.workspace;
          }
        }

        // One-time compaction of any legacy uncompressed book covers (> 100 KB) before moving to IDB
        const oversizedBooks = baseWorkspace.books.filter(
          (b) =>
            typeof b.coverDataUrl === "string" && b.coverDataUrl.length > 100_000,
        );
        if (oversizedBooks.length > 0 && !cancelled) {
          const compacted = await Promise.all(
            oversizedBooks.map(async (b) => ({
              id: b.id,
              original: b.coverDataUrl!,
              compressed: await compressCoverDataUrl(b.coverDataUrl!),
            })),
          );
          if (!cancelled) {
            const patchMap = new Map(
              compacted
                .filter(
                  (c) => c.compressed && c.compressed.length < c.original.length,
                )
                .map((c) => [c.id, c.compressed]),
            );
            if (patchMap.size > 0) {
              baseWorkspace = {
                ...baseWorkspace,
                books: baseWorkspace.books.map((b) => {
                  const nextCover = patchMap.get(b.id);
                  return nextCover ? { ...b, coverDataUrl: nextCover } : b;
                }),
              };
            }
          }
        }

        const wsBookmarks = baseWorkspace.bookBookmarks ?? [];
        const wsHighlights = baseWorkspace.bookHighlights ?? [];

        if (dbBookmarks.length === 0 && wsBookmarks.length > 0) {
          for (const bm of wsBookmarks) await libraryDb.saveBookmark(bm);
        }
        if (dbHighlights.length === 0 && wsHighlights.length > 0) {
          for (const hl of wsHighlights) await libraryDb.saveHighlight(hl);
        }

        const hydratedBookmarks =
          dbBookmarks.length > 0 ? dbBookmarks : wsBookmarks;
        const hydratedHighlights =
          dbHighlights.length > 0 ? dbHighlights : wsHighlights;

        const [migratedBodies, migratedCovers] = await Promise.all([
          migrateInlineBodiesToIndexedDb({
            entries: baseWorkspace.entries,
            listItems: baseWorkspace.listItems,
            contacts: baseWorkspace.contacts,
          }),
          migrateInlineCoversToIndexedDb({
            books: baseWorkspace.books,
            audioTracks: baseWorkspace.audioTracks,
          }),
        ]);
        if (cancelled) return;

        const effectiveWorkspace: KansoWorkspace = {
          ...baseWorkspace,
          ...(migratedBodies.changed
            ? {
                entries: migratedBodies.entries,
                listItems: migratedBodies.listItems,
                contacts: migratedBodies.contacts,
              }
            : {}),
          ...(migratedCovers.changed
            ? {
                books: migratedCovers.books,
                audioTracks: migratedCovers.audioTracks,
              }
            : {}),
          bookBookmarks: hydratedBookmarks,
          bookHighlights: hydratedHighlights,
        };

        if (loadStreamerLocalTabs() === null) {
          seedStreamerLocalTabs(effectiveWorkspace.streamerState);
        }
        seedStreamerLocalAudioPrefs(
          effectiveWorkspace.streamerState,
          effectiveWorkspace.streamPresets,
        );

        const persistedSnapshot = toPersistedWorkspaceSnapshot(effectiveWorkspace);
        const shouldSaveIdb =
          !idbWs ||
          hasLegacyLsKey ||
          Boolean(pendingDelta) ||
          migratedBodies.changed ||
          migratedCovers.changed ||
          (idbWs.bookBookmarks?.length ?? 0) > 0 ||
          (idbWs.bookHighlights?.length ?? 0) > 0;

        let verifiedIdb = true;
        if (shouldSaveIdb) {
          verifiedIdb = await libraryDb.saveWorkspaceSnapshotAndVerify(
            persistedSnapshot,
          );
        }
        if (cancelled) return;

        if (verifiedIdb) {
          if (hasLegacyLsKey && typeof localStorage !== "undefined") {
            try {
              localStorage.removeItem(STORAGE_WORKSPACE_KEY);
            } catch {
              // Ignore
            }
          }
          clearPendingWorkspaceDelta();
          committedWorkspaceRef.current = effectiveWorkspace;
          saveCachedBootTheme(effectiveWorkspace.settings);
          setStorageMode("indexeddb");
        } else {
          setStorageMode("localstorage-fallback");
          persistWorkspaceToLocalStorage(persistedSnapshot);
        }

        prevSyncableWsRef.current = effectiveWorkspace;
        suppressAutoPushDirtyRef.current = true;
        setWorkspace(effectiveWorkspace);
        setIsWorkspaceHydrated(true);
      } catch {
        if (cancelled) return;
        const fallback = loadInitialWorkspaceState();
        committedWorkspaceRef.current = fallback.workspace;
        prevSyncableWsRef.current = fallback.workspace;
        suppressAutoPushDirtyRef.current = true;
        saveCachedBootTheme(fallback.workspace.settings);
        setStorageMode("localstorage-fallback");
        setWorkspace(fallback.workspace);
        setIsWorkspaceHydrated(true);
      }
    })();
    return () => {
      cancelled = true;
    };
    // Run once on initial mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const mutateWorkspace = useCallback(
    (updater: (prev: KansoWorkspace) => KansoWorkspace) => {
      hasUserMutatedRef.current = true;
      setWorkspace((prev) => {
        const next = updater(prev);
        return { ...next, updatedAt: new Date().toISOString() };
      });
    },
    [],
  );

  const mutateLocalWorkspace = useCallback(
    (updater: (prev: KansoWorkspace) => KansoWorkspace) => {
      setWorkspace((prev) => updater(prev));
    },
    [],
  );

  const addFocusItem = useCallback(
    (
      bucket: Exclude<FocusBucket, null> | "custom-tab",
      rawText: string,
      tabId?: string,
    ): boolean => {
      const trimmed = rawText.trim();
      if (!trimmed) return false;

      const currentWs = latestWorkspaceRef.current;
      const todayKey = getTodayKey();
      const parsed = parseNlpInput(
        trimmed,
        todayKey,
        currentWs.settings.timeFormat,
        { disableDuration: bucket === "completed" },
      );
      const nowIso = new Date().toISOString();

      if (bucket === "x-active") {
        const activeCount = currentWs.entries.filter(
          (e) =>
            (e.source === "focus-active" || e.focusBucket === "x-active") &&
            !e.completed,
        ).length;
        if (activeCount >= currentWs.settings.xActiveLimit) {
          return false;
        }
      }

      if (bucket === "anchor") {
        const anchorEntry: Entry = {
          id: uid("ent"),
          type: "task",
          title: parsed.cleanTitle,
          content: "",
          createdAt: nowIso,
          updatedAt: nowIso,
          scheduledAt: parsed.scheduledAt || nowIso,
          completedAt: null,
          endAt: parsed.endAt,
          ...(parsed.durationMinutes
            ? { durationMinutes: parsed.durationMinutes }
            : {}),
          completed: false,
          focusBucket: "anchor",
          source: "focus-anchor",
          tags: parsed.tags,
          listIds: [],
        };
        mutateWorkspace((prev) => ({
          ...prev,
          entries: [anchorEntry, ...prev.entries],
        }));
        return true;
      }

      if (bucket === "x-active") {
        const xEntry: Entry = {
          id: uid("ent"),
          type: "task",
          title: parsed.cleanTitle,
          content: "",
          createdAt: nowIso,
          updatedAt: nowIso,
          scheduledAt: parsed.scheduledAt,
          completedAt: null,
          endAt: parsed.endAt,
          ...(parsed.durationMinutes
            ? { durationMinutes: parsed.durationMinutes }
            : {}),
          completed: false,
          focusBucket: "x-active",
          source: "focus-active",
          tags: parsed.tags,
          listIds: [],
        };
        mutateWorkspace((prev) => ({
          ...prev,
          entries: [xEntry, ...prev.entries],
        }));
        return true;
      }

      if (bucket === "custom-tab") {
        const customEntry: Entry = {
          id: uid("ent"),
          type: "task",
          title: parsed.cleanTitle,
          content: "",
          createdAt: nowIso,
          updatedAt: nowIso,
          scheduledAt: parsed.scheduledAt,
          completedAt: null,
          endAt: parsed.endAt,
          ...(parsed.durationMinutes
            ? { durationMinutes: parsed.durationMinutes }
            : {}),
          completed: false,
          focusBucket: null,
          source: "custom-tab",
          tabId: tabId ?? null,
          tags: parsed.tags,
          listIds: [],
        };
        mutateWorkspace((prev) => ({
          ...prev,
          entries: [customEntry, ...prev.entries],
        }));
        return true;
      }

      // bucket === 'completed': Log Done creates a born-completed log entry appearing in both Focus & Timeline
      const finishedTime = parsed.scheduledAt || nowIso;
      const logEntry: Entry = {
        id: uid("ent"),
        type: "log",
        title: parsed.cleanTitle,
        content: "",
        createdAt: finishedTime,
        updatedAt: nowIso,
        scheduledAt: parsed.scheduledAt,
        completedAt: finishedTime,
        endAt: parsed.endAt,
        completed: true,
        focusBucket: "completed",
        source: "timeline",
        tags: parsed.tags,
        listIds: [],
      };

      mutateWorkspace((prev) => ({
        ...prev,
        entries: [logEntry, ...prev.entries],
      }));
      pushToast(
        `Logged at ${formatTime(finishedTime, currentWs.settings.timeFormat)}`,
        "success",
      );
      return true;
    },
    [mutateWorkspace, pushToast],
  );

  const addAutofocusItem = useCallback(
    (
      rawText: string,
      options?: {
        typeOverride?: AutofocusEntryType;
        attribution?: string;
        disableDateTimeParser?: boolean;
      },
    ): Entry | null => {
      const { detectedType, strippedText } = detectAutofocusPrefix(rawText);
      const effectiveText = strippedText.trim();
      if (!effectiveText) return null;

      const currentWs = latestWorkspaceRef.current;
      const afType: AutofocusEntryType =
        detectedType ?? options?.typeOverride ?? "t";
      const isDurationEligible = isAutofocusDurationEligibleType(afType);
      const afRules = resolveAutofocusParserRules(
        currentWs.settings.autofocusParserRules,
      );
      const effectiveDisableDateTime =
        Boolean(options?.disableDateTimeParser) || !afRules.dateTimeParserEnabled;
      const parsed = parseNlpInput(
        effectiveText,
        getTodayKey(),
        currentWs.settings.timeFormat,
        {
          disableDateTime: effectiveDisableDateTime,
          disableDuration: !isDurationEligible,
          enableCompletion: afRules.completionEnabled,
          enableTimedCompletion: afRules.timedSuffixEnabled,
          enableUntimedLowercaseCompletion: afRules.untimedLowercaseEnabled,
          enableCapitalizedRetainedCompletion:
            afRules.capitalizedRetainedEnabled,
          backcalculateDurationFromTimedDone:
            afRules.backcalculateTimedDuration,
          backcalculateDurationFromUntimedDone:
            afRules.backcalculateUntimedDuration,
          autoDeriveGapDuration: afRules.autoDeriveGapDuration,
          createdAtMode: afRules.createdAtMode,
        },
      );
      if (parsed.completed && parsed.titleIsEmpty) return null;
      const { cleanBody, attribution } = splitAutofocusAttribution(
        parsed.cleanTitle || effectiveText,
        afType,
        options?.attribution,
      );
      if (!cleanBody) return null;

      const nowIso = new Date().toISOString();
      const createdAtIso =
        parsed.completed && parsed.suggestedCreatedAt
          ? parsed.suggestedCreatedAt
          : nowIso;
      const existingAf = currentWs.entries.filter(
        (e) => e.source === "autofocus",
      );
      const initialMaxSeq = existingAf.reduce((max, item, idx) => {
        const seq =
          typeof item.autofocusSeq === "number" &&
          Number.isFinite(item.autofocusSeq)
            ? item.autofocusSeq
            : idx + 1;
        return Math.max(max, seq);
      }, 0);
      const createdEntry: Entry = {
        id: uid("ent"),
        type: "task",
        title: cleanBody,
        content: "",
        createdAt: createdAtIso,
        updatedAt: nowIso,
        scheduledAt: parsed.scheduledAt,
        completedAt: parsed.completed ? parsed.completedAt ?? nowIso : null,
        endAt: parsed.endAt,
        completed: parsed.completed,
        focusBucket: null,
        source: "autofocus",
        tags: parsed.tags,
        listIds: [],
        autofocusType: afType,
        autofocusSeq: initialMaxSeq + 1,
        autofocusLineageId: uid("af"),
        autofocusBucket: "main",
        autofocusLogs: [],
        ...(isDurationEligible && parsed.durationMinutes
          ? { durationMinutes: parsed.durationMinutes }
          : {}),
        ...(attribution ? { autofocusAttribution: attribution } : {}),
      };
      mutateWorkspace((prev) => {
        const prevAf = prev.entries.filter((e) => e.source === "autofocus");
        const prevMaxSeq = prevAf.reduce((max, item, idx) => {
          const seq =
            typeof item.autofocusSeq === "number" &&
            Number.isFinite(item.autofocusSeq)
              ? item.autofocusSeq
              : idx + 1;
          return Math.max(max, seq);
        }, 0);
        const entryToInsert: Entry =
          prevMaxSeq + 1 !== createdEntry.autofocusSeq
            ? { ...createdEntry, autofocusSeq: prevMaxSeq + 1 }
            : createdEntry;
        return {
          ...prev,
          entries: [...prev.entries, entryToInsert],
        };
      });
      return createdEntry;
    },
    [mutateWorkspace],
  );

  const reenterAutofocusItem = useCallback(
    (
      entryId: string,
      logText: string,
    ): { crossedOut: Entry; reentered: Entry } | null => {
      const currentWs = latestWorkspaceRef.current;
      const target = currentWs.entries.find(
        (e) => e.id === entryId && e.source === "autofocus",
      );
      if (!target) return null;

      const nowDate = new Date();
      const nowIso = nowDate.toISOString();
      const { completedAtIso } = resolveAutofocusCompletedAt(target, nowDate);
      const trimmedLog = logText.trim();
      const nextLogEntry: AutofocusLogEntry | null = trimmedLog
        ? { id: uid("aflog"), text: trimmedLog, loggedAt: nowIso }
        : null;
      const nextLogs: AutofocusLogEntry[] = nextLogEntry
        ? [...(target.autofocusLogs ?? []), nextLogEntry]
        : [...(target.autofocusLogs ?? [])];
      const lineageId = target.autofocusLineageId || uid("af");

      const crossedOutRaw: Entry = {
        ...target,
        completed: true,
        completedAt: completedAtIso,
        autofocusResolution: "reentered",
        autofocusLineageId: lineageId,
        autofocusLogs: nextLogs,
        content: trimmedLog
          ? textToAutofocusHtml(trimmedLog)
          : target.content,
        contentPreview: trimmedLog
          ? buildContentPreview(trimmedLog, 200)
          : target.contentPreview,
        updatedAt: nowIso,
      };
      const crossedOut = prepareEntryForState(crossedOutRaw, true);

      let reenteredResult: Entry | null = null;
      mutateWorkspace((prev) => {
        const liveTarget =
          prev.entries.find(
            (e) => e.id === entryId && e.source === "autofocus",
          ) ?? target;
        const { completedAtIso: liveCompletedAtIso } =
          resolveAutofocusCompletedAt(liveTarget, nowDate);
        const liveLineageId = liveTarget.autofocusLineageId || lineageId;
        const liveNextLogs: AutofocusLogEntry[] = nextLogEntry
          ? [...(liveTarget.autofocusLogs ?? []), nextLogEntry]
          : [...(liveTarget.autofocusLogs ?? [])];
        const existingSubtasks = liveTarget.subtasks ?? [];
        const keptOnOld = existingSubtasks.filter(
          (s) => s.done || s.dismissed,
        );
        const movedToNew = existingSubtasks
          .filter((s) => !s.done && !s.dismissed)
          .map((s) => ({ ...s, done: false, dismissed: false }));
        const liveCrossedOut = prepareEntryForState(
          {
            ...liveTarget,
            completed: true,
            completedAt: liveCompletedAtIso,
            autofocusResolution: "reentered",
            autofocusLineageId: liveLineageId,
            autofocusLogs: liveNextLogs,
            subtasks: keptOnOld.length > 0 ? keptOnOld : undefined,
            content: trimmedLog
              ? textToAutofocusHtml(trimmedLog)
              : liveTarget.content,
            contentPreview: trimmedLog
              ? buildContentPreview(trimmedLog, 200)
              : liveTarget.contentPreview,
            updatedAt: nowIso,
          },
          true,
        );
        const existingAf = prev.entries.filter((e) => e.source === "autofocus");
        const maxSeq = existingAf.reduce((max, item, idx) => {
          const seq =
            typeof item.autofocusSeq === "number" &&
            Number.isFinite(item.autofocusSeq)
              ? item.autofocusSeq
              : idx + 1;
          return Math.max(max, seq);
        }, 0);
        const reentered: Entry = {
          id: uid("ent"),
          type: "task",
          title: liveTarget.title,
          content: "",
          contentPreview: "",
          createdAt: nowIso,
          updatedAt: nowIso,
          scheduledAt: null,
          completedAt: null,
          endAt: null,
          durationMinutes: null,
          completed: false,
          focusBucket: null,
          source: "autofocus",
          tags: [...liveTarget.tags],
          listIds: [...(liveTarget.listIds ?? [])],
          autofocusType: liveTarget.autofocusType ?? "t",
          autofocusSeq: maxSeq + 1,
          autofocusLineageId: liveLineageId,
          autofocusLogs: liveNextLogs,
          ...(movedToNew.length > 0 ? { subtasks: movedToNew } : {}),
          ...(liveTarget.autofocusAttribution
            ? { autofocusAttribution: liveTarget.autofocusAttribution }
            : {}),
        };
        reenteredResult = reentered;
        return {
          ...prev,
          entries: [
            ...prev.entries.map((e) => (e.id === entryId ? liveCrossedOut : e)),
            reentered,
          ],
        };
      });

      pushToast(
        trimmedLog
          ? "Re-entered to end of list · logged to Timeline"
          : "Re-entered to end of list",
        "success",
      );
      return reenteredResult
        ? { crossedOut, reentered: reenteredResult }
        : null;
    },
    [mutateWorkspace, pushToast],
  );

  const completeAutofocusItem = useCallback(
    (entryId: string, noteText?: string) => {
      const currentWs = latestWorkspaceRef.current;
      const target = currentWs.entries.find(
        (e) => e.id === entryId && e.source === "autofocus",
      );
      if (!target) return;
      const nowDate = new Date();
      const nowIso = nowDate.toISOString();
      const { completedAtIso, usedDurationCap, anchorIso } =
        resolveAutofocusCompletedAt(target, nowDate);
      const trimmedNote = noteText?.trim() || "";
      mutateWorkspace((prev) => {
        const liveTarget =
          prev.entries.find(
            (e) => e.id === entryId && e.source === "autofocus",
          ) ?? target;
        const { completedAtIso: liveCompletedAtIso } =
          resolveAutofocusCompletedAt(liveTarget, nowDate);
        const liveLogs = trimmedNote
          ? [
              ...(liveTarget.autofocusLogs ?? []),
              { id: uid("aflog"), text: trimmedNote, loggedAt: nowIso },
            ]
          : liveTarget.autofocusLogs ?? [];
        const nextSubtasks = liveTarget.subtasks?.length
          ? liveTarget.subtasks.map((s) =>
              s.done || s.dismissed ? s : { ...s, done: true },
            )
          : liveTarget.subtasks;
        const updated = prepareEntryForState(
          {
            ...liveTarget,
            completed: true,
            completedAt: liveCompletedAtIso,
            autofocusResolution: "completed",
            autofocusLogs: liveLogs,
            ...(nextSubtasks ? { subtasks: nextSubtasks } : {}),
            ...(trimmedNote
              ? {
                  content: textToAutofocusHtml(trimmedNote),
                  contentPreview: buildContentPreview(trimmedNote, 200),
                }
              : {}),
            updatedAt: nowIso,
          },
          true,
        );
        return {
          ...prev,
          entries: prev.entries.map((e) => (e.id === entryId ? updated : e)),
        };
      });
      const afType = target.autofocusType ?? "t";
      const timeLabel = formatTime(completedAtIso, currentWs.settings.timeFormat);
      const durLabel = formatDurationMinutesCompact(target.durationMinutes);
      pushToast(
        usedDurationCap && anchorIso && durLabel
          ? `Crossed out at ${timeLabel} (${formatTime(anchorIso, currentWs.settings.timeFormat)} + ${durLabel}) · synced to Timeline`
          : afType === "w" || afType === "c"
            ? `Crossed out at ${timeLabel}`
            : `Crossed out at ${timeLabel} · synced to Timeline`,
        "success",
      );
    },
    [mutateWorkspace, pushToast],
  );

  const bulkCompleteAutofocusItems = useCallback(
    (entryIds: string[]): number => {
      const targetSet = new Set(entryIds);
      if (targetSet.size === 0) return 0;
      const currentWs = latestWorkspaceRef.current;
      const matchedIds = new Set(
        currentWs.entries
          .filter(
            (e) =>
              targetSet.has(e.id) &&
              e.source === "autofocus" &&
              !e.archived &&
              !e.completed,
          )
          .map((e) => e.id),
      );
      if (matchedIds.size === 0) return 0;
      const nowDate = new Date();
      const nowIso = nowDate.toISOString();
      mutateWorkspace((prev) => ({
        ...prev,
        entries: prev.entries.map((e) => {
          if (!matchedIds.has(e.id)) return e;
          const { completedAtIso } = resolveAutofocusCompletedAt(e, nowDate);
          const nextSubtasks = e.subtasks?.length
            ? e.subtasks.map((s) =>
                s.done || s.dismissed ? s : { ...s, done: true },
              )
            : e.subtasks;
          return prepareEntryForState(
            {
              ...e,
              completed: true,
              completedAt: completedAtIso,
              autofocusResolution: "completed",
              ...(nextSubtasks ? { subtasks: nextSubtasks } : {}),
              updatedAt: nowIso,
            },
            true,
          );
        }),
      }));
      return matchedIds.size;
    },
    [mutateWorkspace],
  );

  const dismissAutofocusItem = useCallback(
    (entryId: string) => {
      const currentWs = latestWorkspaceRef.current;
      const target = currentWs.entries.find(
        (e) => e.id === entryId && e.source === "autofocus" && !e.completed,
      );
      if (!target) return;

      const snapshot = {
        scheduledAt: target.scheduledAt ?? null,
        endAt: target.endAt ?? null,
        completedAt: target.completedAt ?? null,
        autofocusResolution: target.autofocusResolution,
        subtasks: target.subtasks ? target.subtasks.map((s) => ({ ...s })) : undefined,
      };
      const nowIso = new Date().toISOString();

      mutateWorkspace((prev) => ({
        ...prev,
        entries: prev.entries.map((e) =>
          e.id === entryId && e.source === "autofocus" && !e.completed
            ? {
                ...e,
                completed: true,
                completedAt: nowIso,
                scheduledAt: null,
                endAt: null,
                autofocusResolution: "dismissed" as const,
                ...(e.subtasks?.length
                  ? {
                      subtasks: e.subtasks.map((s) =>
                        s.done || s.dismissed ? s : { ...s, dismissed: true },
                      ),
                    }
                  : {}),
                updatedAt: nowIso,
              }
            : e,
        ),
      }));

      const shortTitle =
        target.title.length > 42
          ? `${target.title.slice(0, 39)}...`
          : target.title;

      pushToast(`Dismissed "${shortTitle}"`, "neutral", {
        action: {
          label: "Undo",
          onClick: () => {
            const undoIso = new Date().toISOString();
            mutateWorkspace((prev) => ({
              ...prev,
              entries: prev.entries.map((e) =>
                e.id === entryId
                  ? {
                      ...e,
                      completed: false,
                      completedAt: snapshot.completedAt,
                      scheduledAt: snapshot.scheduledAt,
                      endAt: snapshot.endAt,
                      autofocusResolution: snapshot.autofocusResolution,
                      subtasks: snapshot.subtasks,
                      updatedAt: undoIso,
                    }
                  : e,
              ),
            }));
            pushToast(`Restored "${shortTitle}"`, "success");
          },
        },
      });
    },
    [mutateWorkspace, pushToast],
  );

  const dismissAutofocusPage = useCallback(
    (entryIds: string[]): number => {
      const targetSet = new Set(entryIds);
      if (targetSet.size === 0) return 0;
      const currentWs = latestWorkspaceRef.current;
      const snapshots = new Map<
        string,
        {
          scheduledAt: string | null;
          endAt: string | null;
          completedAt: string | null;
          autofocusResolution: Entry["autofocusResolution"];
          subtasks: TaskSubtask[] | undefined;
        }
      >();
      for (const e of currentWs.entries) {
        if (targetSet.has(e.id) && e.source === "autofocus" && !e.completed) {
          snapshots.set(e.id, {
            scheduledAt: e.scheduledAt ?? null,
            endAt: e.endAt ?? null,
            completedAt: e.completedAt ?? null,
            autofocusResolution: e.autofocusResolution,
            subtasks: e.subtasks ? e.subtasks.map((s) => ({ ...s })) : undefined,
          });
        }
      }
      if (snapshots.size === 0) return 0;

      const nowIso = new Date().toISOString();
      const dismissedCount = snapshots.size;
      mutateWorkspace((prev) => ({
        ...prev,
        entries: prev.entries.map((e) =>
          snapshots.has(e.id)
            ? {
                ...e,
                completed: true,
                completedAt: nowIso,
                scheduledAt: null,
                endAt: null,
                autofocusResolution: "dismissed" as const,
                ...(e.subtasks?.length
                  ? {
                      subtasks: e.subtasks.map((s) =>
                        s.done || s.dismissed ? s : { ...s, dismissed: true },
                      ),
                    }
                  : {}),
                updatedAt: nowIso,
              }
            : e,
        ),
      }));

      pushToast(
        `Dismissed ${dismissedCount} open ${dismissedCount === 1 ? "item" : "items"}`,
        "neutral",
        {
          action: {
            label: "Undo",
            onClick: () => {
              const undoIso = new Date().toISOString();
              mutateWorkspace((prev) => ({
                ...prev,
                entries: prev.entries.map((e) => {
                  const snap = snapshots.get(e.id);
                  if (!snap) return e;
                  return {
                    ...e,
                    completed: false,
                    completedAt: snap.completedAt,
                    scheduledAt: snap.scheduledAt,
                    endAt: snap.endAt,
                    autofocusResolution: snap.autofocusResolution,
                    subtasks: snap.subtasks,
                    updatedAt: undoIso,
                  };
                }),
              }));
              pushToast(
                `Restored ${dismissedCount} ${dismissedCount === 1 ? "item" : "items"}`,
                "success",
              );
            },
          },
        },
      );
      return dismissedCount;
    },
    [mutateWorkspace, pushToast],
  );

  const nestAutofocusItemsIntoTask = useCallback(
    (sourceIds: string[], targetId: string): number => {
      const uniqueSourceIds = Array.from(
        new Set(sourceIds.filter((id) => id && id !== targetId)),
      );
      if (uniqueSourceIds.length === 0) return 0;
      const nowIso = new Date().toISOString();
      let absorbedCount = 0;
      const removedIds: string[] = [];

      mutateWorkspace((prev) => {
        const target = prev.entries.find(
          (e) =>
            e.id === targetId &&
            e.source === "autofocus" &&
            !e.completed &&
            (e.autofocusType ?? "t") === "t",
        );
        if (!target) return prev;

        const absorbed: TaskSubtask[] = [];
        for (const id of uniqueSourceIds) {
          const src = prev.entries.find((e) => e.id === id);
          if (!src || src.source !== "autofocus" || src.completed) continue;
          const afType = src.autofocusType ?? "t";
          if (afType !== "t" && afType !== "i") continue;
          const cleanTitle = src.title.trim();
          if (cleanTitle) {
            absorbed.push({
              id: uid("sub"),
              text: cleanTitle,
              done: false,
              sourceType: afType,
            });
          }
          removedIds.push(id);
        }
        if (removedIds.length === 0) return prev;
        absorbedCount = absorbed.length;
        const removeSet = new Set(removedIds);
        const nextSubtasks = [...(target.subtasks ?? []), ...absorbed];
        return {
          ...prev,
          entries: prev.entries
            .filter((e) => !removeSet.has(e.id))
            .map((e) =>
              e.id === targetId
                ? {
                    ...e,
                    subtasks: nextSubtasks.length > 0 ? nextSubtasks : undefined,
                    updatedAt: nowIso,
                  }
                : e,
            ),
        };
      });

      if (removedIds.length > 0) {
        queueMicrotask(() => {
          for (const doomedId of removedIds) deleteCachedNoteBody(doomedId);
          void noteBodiesDb.deleteBodies(removedIds);
        });
      }
      return absorbedCount;
    },
    [mutateWorkspace],
  );

  const addTaskSubtask = useCallback(
    (entryId: string, text: string, sourceType: "t" | "i" = "t") => {
      const clean = text.trim();
      if (!clean) return;
      const nowIso = new Date().toISOString();
      mutateWorkspace((prev) => ({
        ...prev,
        entries: prev.entries.map((e) => {
          if (e.id !== entryId) return e;
          const nextSubtasks: TaskSubtask[] = [
            ...(e.subtasks ?? []),
            {
              id: uid("sub"),
              text: clean,
              done: false,
              sourceType,
            },
          ];
          return { ...e, subtasks: nextSubtasks, updatedAt: nowIso };
        }),
      }));
    },
    [mutateWorkspace],
  );

  const toggleTaskSubtask = useCallback(
    (entryId: string, subtaskId: string) => {
      const nowIso = new Date().toISOString();
      mutateWorkspace((prev) => ({
        ...prev,
        entries: prev.entries.map((e) => {
          if (e.id !== entryId || !e.subtasks?.length) return e;
          const nextSubtasks = e.subtasks.map((s) =>
            s.id === subtaskId
              ? { ...s, done: !s.done, dismissed: false }
              : s,
          );
          return { ...e, subtasks: nextSubtasks, updatedAt: nowIso };
        }),
      }));
    },
    [mutateWorkspace],
  );

  const updateTaskSubtask = useCallback(
    (entryId: string, subtaskId: string, text: string) => {
      const clean = text.trim();
      if (!clean) return;
      const nowIso = new Date().toISOString();
      mutateWorkspace((prev) => ({
        ...prev,
        entries: prev.entries.map((e) => {
          if (e.id !== entryId || !e.subtasks?.length) return e;
          const nextSubtasks = e.subtasks.map((s) =>
            s.id === subtaskId ? { ...s, text: clean } : s,
          );
          return { ...e, subtasks: nextSubtasks, updatedAt: nowIso };
        }),
      }));
    },
    [mutateWorkspace],
  );

  const deleteTaskSubtask = useCallback(
    (entryId: string, subtaskId: string) => {
      const nowIso = new Date().toISOString();
      mutateWorkspace((prev) => ({
        ...prev,
        entries: prev.entries.map((e) => {
          if (e.id !== entryId || !e.subtasks?.length) return e;
          const nextSubtasks = e.subtasks.filter((s) => s.id !== subtaskId);
          return {
            ...e,
            subtasks: nextSubtasks.length > 0 ? nextSubtasks : undefined,
            updatedAt: nowIso,
          };
        }),
      }));
    },
    [mutateWorkspace],
  );

  const popOutTaskSubtask = useCallback(
    (
      entryId: string,
      subtaskId: string,
      asType?: "t" | "i",
    ): Entry | null => {
      const nowIso = new Date().toISOString();
      let created: Entry | null = null;
      mutateWorkspace((prev) => {
        const parent = prev.entries.find((e) => e.id === entryId);
        const sub = parent?.subtasks?.find((s) => s.id === subtaskId);
        if (!parent || !sub) return prev;
        const resolvedType: "t" | "i" = asType ?? sub.sourceType ?? "t";
        const existingAf = prev.entries.filter((e) => e.source === "autofocus");
        const maxSeq = existingAf.reduce((max, item, idx) => {
          const seq =
            typeof item.autofocusSeq === "number" &&
            Number.isFinite(item.autofocusSeq)
              ? item.autofocusSeq
              : idx + 1;
          return Math.max(max, seq);
        }, 0);
        const newEntry: Entry = {
          id: uid("ent"),
          type: "task",
          title: sub.text,
          content: "",
          contentPreview: "",
          createdAt: nowIso,
          updatedAt: nowIso,
          scheduledAt: null,
          completedAt: null,
          endAt: null,
          durationMinutes: null,
          completed: false,
          focusBucket: null,
          source: "autofocus",
          tags: [],
          listIds: [],
          autofocusType: resolvedType,
          autofocusSeq: maxSeq + 1,
          autofocusLineageId: uid("af"),
          autofocusBucket: "main",
          autofocusLogs: [],
        };
        created = newEntry;
        const nextSubtasks = (parent.subtasks ?? []).filter(
          (s) => s.id !== subtaskId,
        );
        return {
          ...prev,
          entries: [
            ...prev.entries.map((e) =>
              e.id === entryId
                ? {
                    ...e,
                    subtasks: nextSubtasks.length > 0 ? nextSubtasks : undefined,
                    updatedAt: nowIso,
                  }
                : e,
            ),
            newEntry,
          ],
        };
      });
      if (created) {
        const outEntry: Entry = created;
        pushToast(
          `Popped out as [${outEntry.autofocusType}] "${outEntry.title}"`,
          "success",
        );
      }
      return created;
    },
    [mutateWorkspace, pushToast],
  );

  const restoreAutofocusItem = useCallback(
    (entryId: string) => {
      const nowIso = new Date().toISOString();
      mutateWorkspace((prev) => ({
        ...prev,
        entries: prev.entries.map((e) =>
          e.id === entryId && e.source === "autofocus"
            ? {
                ...e,
                completed: false,
                completedAt: null,
                isAchievement: false,
                autofocusResolution: undefined,
                autofocusBucket: "main" as AutofocusBucket,
                ...(e.subtasks?.length
                  ? {
                      subtasks: e.subtasks.map(
                        ({ dismissed: _dismissed, ...s }) => ({
                          ...s,
                          done: false,
                        }),
                      ),
                    }
                  : {}),
                updatedAt: nowIso,
              }
            : e,
        ),
      }));
    },
    [mutateWorkspace],
  );

  const bulkRestoreAutofocusItems = useCallback(
    (entryIds: string[]): number => {
      const targetSet = new Set(entryIds);
      if (targetSet.size === 0) return 0;
      const currentWs = latestWorkspaceRef.current;
      const matchedIds = new Set(
        currentWs.entries
          .filter(
            (e) =>
              targetSet.has(e.id) &&
              e.source === "autofocus" &&
              !e.archived &&
              e.completed,
          )
          .map((e) => e.id),
      );
      if (matchedIds.size === 0) return 0;
      const nowIso = new Date().toISOString();
      mutateWorkspace((prev) => ({
        ...prev,
        entries: prev.entries.map((e) =>
          matchedIds.has(e.id)
            ? {
                ...e,
                completed: false,
                completedAt: null,
                isAchievement: false,
                autofocusResolution: undefined,
                autofocusBucket: "main" as AutofocusBucket,
                ...(e.subtasks?.length
                  ? {
                      subtasks: e.subtasks.map(
                        ({ dismissed: _dismissed, ...s }) => ({
                          ...s,
                          done: false,
                        }),
                      ),
                    }
                  : {}),
                updatedAt: nowIso,
              }
            : e,
        ),
      }));
      return matchedIds.size;
    },
    [mutateWorkspace],
  );

  const bulkScheduleAutofocusItems = useCallback(
    (
      entryIds: string[],
      patch: { scheduledAt: string | null; endAt?: string | null },
    ): number => {
      const targetSet = new Set(entryIds);
      if (targetSet.size === 0) return 0;
      const currentWs = latestWorkspaceRef.current;
      const matchedIds = new Set(
        currentWs.entries
          .filter(
            (e) =>
              targetSet.has(e.id) &&
              e.source === "autofocus" &&
              !e.archived &&
              !e.completed &&
              (e.autofocusType ?? "t") === "t",
          )
          .map((e) => e.id),
      );
      if (matchedIds.size === 0) return 0;
      const nowIso = new Date().toISOString();
      mutateWorkspace((prev) => ({
        ...prev,
        entries: prev.entries.map((e) => {
          if (!matchedIds.has(e.id)) return e;
          if (!patch.scheduledAt) {
            return {
              ...e,
              scheduledAt: null,
              endAt: null,
              updatedAt: nowIso,
            };
          }
          let nextEndAt: string | null = e.endAt ?? null;
          if (e.scheduledAt && e.endAt) {
            const duration =
              new Date(e.endAt).getTime() - new Date(e.scheduledAt).getTime();
            if (duration > 0) {
              nextEndAt = new Date(
                new Date(patch.scheduledAt).getTime() + duration,
              ).toISOString();
            }
          }
          return {
            ...e,
            scheduledAt: patch.scheduledAt,
            endAt: nextEndAt,
            updatedAt: nowIso,
          };
        }),
      }));
      return matchedIds.size;
    },
    [mutateWorkspace],
  );

  const moveAutofocusToBucket = useCallback(
    (targetBucket: "crossed" | "dismissed"): number => {
      const currentWs = latestWorkspaceRef.current;
      const matchingIds = new Set(
        currentWs.entries
          .filter((e) => {
            if (e.source !== "autofocus" || e.archived || !e.completed) {
              return false;
            }
            if (getAutofocusBucket(e) !== "main") return false;
            return targetBucket === "dismissed"
              ? e.autofocusResolution === "dismissed"
              : e.autofocusResolution !== "dismissed";
          })
          .map((e) => e.id),
      );
      if (matchingIds.size === 0) return 0;
      const nowIso = new Date().toISOString();
      mutateWorkspace((prev) => ({
        ...prev,
        entries: prev.entries.map((e) =>
          matchingIds.has(e.id)
            ? {
                ...e,
                autofocusBucket: targetBucket,
                updatedAt: nowIso,
              }
            : e,
        ),
      }));
      return matchingIds.size;
    },
    [mutateWorkspace],
  );

  const moveAutofocusItemToBucket = useCallback(
    (entryId: string, targetBucket: AutofocusBucket): boolean => {
      const target = latestWorkspaceRef.current.entries.find(
        (e) => e.id === entryId && e.source === "autofocus",
      );
      if (!target || getAutofocusBucket(target) === targetBucket) return false;
      const nowIso = new Date().toISOString();
      mutateWorkspace((prev) => ({
        ...prev,
        entries: prev.entries.map((e) =>
          e.id === entryId
            ? { ...e, autofocusBucket: targetBucket, updatedAt: nowIso }
            : e,
        ),
      }));
      return true;
    },
    [mutateWorkspace],
  );

  const addAutofocusLogNote = useCallback(
    (entryId: string, text: string, loggedAt?: string) => {
      const trimmed = text.trim();
      if (!trimmed) return;
      const target = latestWorkspaceRef.current.entries.find(
        (e) => e.id === entryId && e.source === "autofocus",
      );
      if (!target) return;
      const nowIso = new Date().toISOString();
      const newLog: AutofocusLogEntry = {
        id: uid("aflog"),
        text: trimmed,
        loggedAt: loggedAt || nowIso,
      };
      const lineageId = target.autofocusLineageId;
      mutateWorkspace((prev) => ({
        ...prev,
        entries: prev.entries.map((e) => {
          const sameLineage = lineageId
            ? e.autofocusLineageId === lineageId
            : e.id === entryId;
          if (!sameLineage) return e;
          const nextLogs = [...(e.autofocusLogs ?? []), newLog].sort(
            (a, b) =>
              new Date(a.loggedAt).getTime() - new Date(b.loggedAt).getTime(),
          );
          return {
            ...e,
            autofocusLogs: nextLogs,
            updatedAt: nowIso,
          };
        }),
      }));
    },
    [mutateWorkspace],
  );

  const updateAutofocusLog = useCallback(
    (
      entryId: string,
      logId: string,
      updates: { text?: string; loggedAt?: string },
    ) => {
      const target = latestWorkspaceRef.current.entries.find(
        (e) => e.id === entryId && e.source === "autofocus",
      );
      if (!target) return;
      const oldLog = (target.autofocusLogs ?? []).find((l) => l.id === logId);
      if (!oldLog) return;
      const nextText =
        updates.text !== undefined ? updates.text.trim() : oldLog.text;
      if (!nextText) return;
      const nextLoggedAt = updates.loggedAt ?? oldLog.loggedAt;
      const nowIso = new Date().toISOString();
      const lineageId = target.autofocusLineageId;

      mutateWorkspace((prev) => ({
        ...prev,
        entries: prev.entries.map((e) => {
          const sameLineage = lineageId
            ? e.autofocusLineageId === lineageId
            : e.id === entryId;
          if (!sameLineage) return e;
          const logs = e.autofocusLogs ?? [];
          if (!logs.some((l) => l.id === logId)) return e;
          const nextLogs = logs
            .map((l) =>
              l.id === logId ? { ...l, text: nextText, loggedAt: nextLoggedAt } : l,
            )
            .sort(
              (a, b) =>
                new Date(a.loggedAt).getTime() - new Date(b.loggedAt).getTime(),
            );
          const existingPlain = stripHtmlToText(
            getEffectiveEntryContent(e) || e.contentPreview || "",
          ).trim();
          const shouldSyncContent =
            e.completed &&
            e.autofocusResolution === "reentered" &&
            (existingPlain === oldLog.text.trim() ||
              e.completedAt === oldLog.loggedAt);
          if (shouldSyncContent) {
            const syncedHtml = textToAutofocusHtml(nextText);
            return prepareEntryForState(
              {
                ...e,
                autofocusLogs: nextLogs,
                content: syncedHtml,
                contentPreview: buildContentPreview(nextText, 200),
                ...(updates.loggedAt ? { completedAt: nextLoggedAt } : {}),
                updatedAt: nowIso,
              },
              true,
            );
          }
          return {
            ...e,
            autofocusLogs: nextLogs,
            updatedAt: nowIso,
          };
        }),
      }));
    },
    [mutateWorkspace],
  );

  const deleteAutofocusLog = useCallback(
    (entryId: string, logId: string) => {
      const target = latestWorkspaceRef.current.entries.find(
        (e) => e.id === entryId && e.source === "autofocus",
      );
      if (!target) return;
      const nowIso = new Date().toISOString();
      const lineageId = target.autofocusLineageId;
      mutateWorkspace((prev) => ({
        ...prev,
        entries: prev.entries.map((e) => {
          const sameLineage = lineageId
            ? e.autofocusLineageId === lineageId
            : e.id === entryId;
          if (!sameLineage) return e;
          const logs = e.autofocusLogs ?? [];
          if (!logs.some((l) => l.id === logId)) return e;
          return {
            ...e,
            autofocusLogs: logs.filter((l) => l.id !== logId),
            updatedAt: nowIso,
          };
        }),
      }));
    },
    [mutateWorkspace],
  );

  const promoteAutofocusItem = useCallback(
    (
      entryId: string,
      options: { target: "list" | "note" | "commonplacing"; listId?: string },
    ): AutofocusPromotedTarget | null => {
      const currentWs = latestWorkspaceRef.current;
      const target = currentWs.entries.find(
        (e) => e.id === entryId && e.source === "autofocus",
      );
      if (!target) return null;

      const nowIso = new Date().toISOString();
      const extraContentHtml = getEffectiveEntryContent(target);
      const formattedHtml = formatAutofocusPromotionHtml({
        title: target.title,
        attribution: target.autofocusAttribution,
        logs: target.autofocusLogs,
        extraContentHtml,
      });

      let promotedTarget: AutofocusPromotedTarget | null = null;
      let createdCommonplacingList = false;

      if (options.target === "note") {
        const noteEntry = prepareEntryForState(
          {
            id: uid("ent"),
            type: "note",
            title: target.title,
            content: formattedHtml,
            createdAt: nowIso,
            updatedAt: nowIso,
            scheduledAt: null,
            completedAt: null,
            endAt: null,
            completed: false,
            focusBucket: null,
            tags: [...target.tags],
            pinned: false,
            parentId: null,
            notebookId: null,
            icon: target.autofocusType === "c" ? "❝" : "📝",
            coverPreset: null,
            noteStatus: "draft",
            favorite: false,
            archived: false,
            syncToTimeline: false,
            editorWidth: "normal",
            editorFont: "sans",
          },
          true,
        );
        promotedTarget = {
          kind: "note",
          id: noteEntry.id,
          title: noteEntry.title,
        };
        mutateWorkspace((prev) => ({
          ...prev,
          entries: [
            noteEntry,
            ...prev.entries.map((e) =>
              e.id === entryId
                ? {
                    ...e,
                    completed: true,
                    completedAt: nowIso,
                    autofocusResolution: "promoted" as const,
                    autofocusPromotedTarget: promotedTarget,
                    updatedAt: nowIso,
                  }
                : e,
            ),
          ],
        }));
        pushToast(`Saved "${noteEntry.title}" to Notes`, "success");
        return promotedTarget;
      }

      // Promote to List ("list" or "commonplacing")
      let destList: ListCollection | undefined;
      if (options.target === "commonplacing") {
        destList = currentWs.lists.find(
          (l) =>
            l.listType === "reference" &&
            l.title.trim().toLowerCase() === "commonplacing",
        );
        if (!destList) {
          destList = {
            id: uid("list"),
            title: "Commonplacing",
            icon: "BookOpen",
            color: "#8b5cf6",
            listType: "reference",
            parentId: null,
            createdAt: nowIso,
            updatedAt: nowIso,
          };
          createdCommonplacingList = true;
        }
      } else {
        destList = currentWs.lists.find((l) => l.id === options.listId);
        if (!destList) return null;
      }

      const effectiveStatus: ListItemStatus = isReferenceList(destList)
        ? "evergreen"
        : "inbox";
      const { url, strippedText, fallbackTitle } = extractUrlFromListInput(
        target.title,
      );
      const itemTitle = url
        ? strippedText || fallbackTitle || target.title
        : target.title;
      const newItemId = uid("li");
      const hasBody = Boolean(
        formattedHtml && formattedHtml.replace(/<[^>]+>/g, "").trim(),
      );
      const derived = hasBody
        ? computeListItemDerivedFields(formattedHtml)
        : null;
      if (hasBody) {
        void saveListItemBody(newItemId, formattedHtml, nowIso, true);
      }
      const newItem: ListItem = {
        id: newItemId,
        listId: destList.id,
        title: itemTitle,
        subtitle: target.autofocusAttribution || "",
        status: effectiveStatus,
        tags: [...target.tags],
        content: "",
        ...(hasBody && derived
          ? {
              bodyExternalized: true,
              contentPreview: derived.contentPreview,
              wordCount: derived.wordCount,
            }
          : {}),
        url: url ?? undefined,
        scheduledAt: target.scheduledAt,
        completedAt: null,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      promotedTarget = {
        kind: "list_item",
        id: newItem.id,
        title: destList.title,
        listId: destList.id,
      };

      mutateWorkspace((prev) => ({
        ...prev,
        lists: createdCommonplacingList
          ? [...prev.lists, destList!]
          : prev.lists,
        listItems: [newItem, ...prev.listItems],
        entries: prev.entries.map((e) =>
          e.id === entryId
            ? {
                ...e,
                completed: true,
                completedAt: nowIso,
                autofocusResolution: "promoted" as const,
                autofocusPromotedTarget: promotedTarget,
                updatedAt: nowIso,
              }
            : e,
        ),
      }));

      pushToast(
        createdCommonplacingList
          ? 'Created Reference list "Commonplacing" and added entry'
          : `Added to "${destList.title}"`,
        "success",
      );
      return promotedTarget;
    },
    [mutateWorkspace, pushToast],
  );

  const reorderAutofocusItem = useCallback(
    (
      draggedId: string,
      targetId: string,
      position: "before" | "after",
      filteredIds?: string[],
    ) => {
      if (!draggedId || !targetId || draggedId === targetId) return;
      const nowIso = new Date().toISOString();
      mutateWorkspace((prev) => {
        const allSorted = getSortedAutofocusEntries(prev.entries);
        const draggedEntry = allSorted.find((e) => e.id === draggedId);
        if (!draggedEntry) return prev;

        const targetBucket = getAutofocusBucket(draggedEntry);
        const filterSet =
          filteredIds && filteredIds.length > 0 ? new Set(filteredIds) : null;

        const slotIndices: number[] = [];
        const subset: Entry[] = [];
        allSorted.forEach((entry, idx) => {
          const matches = filterSet
            ? filterSet.has(entry.id)
            : getAutofocusBucket(entry) === targetBucket;
          if (matches) {
            slotIndices.push(idx);
            subset.push(entry);
          }
        });

        const dragged = subset.find((e) => e.id === draggedId);
        if (!dragged || !subset.some((e) => e.id === targetId)) return prev;
        const remaining = subset.filter((e) => e.id !== draggedId);
        const targetIdx = remaining.findIndex((e) => e.id === targetId);
        if (targetIdx === -1) return prev;
        const insertIdx = position === "before" ? targetIdx : targetIdx + 1;
        const nextSubset = [
          ...remaining.slice(0, insertIdx),
          dragged,
          ...remaining.slice(insertIdx),
        ];
        if (nextSubset.every((e, i) => e.id === subset[i]?.id)) return prev;

        const nextMaster = [...allSorted];
        slotIndices.forEach((slotIdx, j) => {
          nextMaster[slotIdx] = nextSubset[j];
        });

        const seqMap = new Map<string, number>();
        nextMaster.forEach((e, idx) => seqMap.set(e.id, idx + 1));
        return {
          ...prev,
          entries: prev.entries.map((e) => {
            const nextSeq = seqMap.get(e.id);
            if (nextSeq === undefined || nextSeq === e.autofocusSeq) return e;
            return {
              ...e,
              autofocusSeq: nextSeq,
              ...(e.id === draggedId ? { updatedAt: nowIso } : {}),
            };
          }),
        };
      });
    },
    [mutateWorkspace],
  );

  const applyAutofocusBucketOrder = useCallback(
    (bucket: AutofocusBucket, orderedIds: string[]) => {
      if (orderedIds.length <= 1) return;
      mutateWorkspace((prev) => {
        const allSorted = getSortedAutofocusEntries(prev.entries);
        const byId = new Map(allSorted.map((e) => [e.id, e]));
        const orderSet = new Set<string>();
        const orderedEntries: Entry[] = [];
        for (const id of orderedIds) {
          const found = byId.get(id);
          if (found && getAutofocusBucket(found) === bucket && !orderSet.has(id)) {
            orderSet.add(id);
            orderedEntries.push(found);
          }
        }
        if (orderedEntries.length <= 1) return prev;

        const slotIndices: number[] = [];
        allSorted.forEach((entry, idx) => {
          if (orderSet.has(entry.id)) {
            slotIndices.push(idx);
          }
        });
        if (slotIndices.length !== orderedEntries.length) return prev;

        const nextMaster = [...allSorted];
        slotIndices.forEach((slotIdx, j) => {
          nextMaster[slotIdx] = orderedEntries[j];
        });

        let changed = false;
        const seqMap = new Map<string, number>();
        nextMaster.forEach((e, idx) => seqMap.set(e.id, idx + 1));
        const nextEntries = prev.entries.map((e) => {
          const nextSeq = seqMap.get(e.id);
          if (nextSeq === undefined || nextSeq === e.autofocusSeq) return e;
          changed = true;
          return { ...e, autofocusSeq: nextSeq };
        });
        return changed ? { ...prev, entries: nextEntries } : prev;
      });
    },
    [mutateWorkspace],
  );

  const moveAutofocusItemToTarget = useCallback(
    (
      entryId: string,
      destination:
        | { kind: "page-bottom"; pageNumber?: number }
        | { kind: "list-bottom" }
        | { kind: "page-top"; pageNumber?: number }
        | { kind: "list-top" },
      filteredIds?: string[],
    ) => {
      if (!entryId) return;
      const nowIso = new Date().toISOString();
      let toastMessage: string | null = null;
      mutateWorkspace((prev) => {
        const allSorted = getSortedAutofocusEntries(prev.entries);
        const draggedEntry = allSorted.find((e) => e.id === entryId);
        if (!draggedEntry) return prev;

        const targetBucket = getAutofocusBucket(draggedEntry);
        const filterSet =
          filteredIds && filteredIds.length > 0 ? new Set(filteredIds) : null;

        const slotIndices: number[] = [];
        const subset: Entry[] = [];
        allSorted.forEach((entry, idx) => {
          const matches = filterSet
            ? filterSet.has(entry.id)
            : getAutofocusBucket(entry) === targetBucket;
          if (matches) {
            slotIndices.push(idx);
            subset.push(entry);
          }
        });

        const draggedIdx = subset.findIndex((e) => e.id === entryId);
        if (draggedIdx === -1) return prev;
        const dragged = subset[draggedIdx];
        const remaining = subset.filter((e) => e.id !== entryId);
        const pageSize = clampAutofocusPageSize(
          prev.settings.autofocusPageSize,
        );

        let nextSubset: Entry[];
        const isTop =
          destination.kind === "list-top" || destination.kind === "page-top";

        if (destination.kind === "list-bottom") {
          nextSubset = [...remaining, dragged];
          const destPage = Math.max(1, Math.ceil(nextSubset.length / pageSize));
          toastMessage =
            destPage > 1
              ? `Moved to bottom of list (Page ${destPage})`
              : "Moved to bottom of list";
        } else if (destination.kind === "list-top") {
          nextSubset = [dragged, ...remaining];
          toastMessage = "Moved to top of list";
        } else if (destination.kind === "page-top") {
          const targetPage =
            destination.pageNumber ?? Math.floor(draggedIdx / pageSize) + 1;
          const insertIdx = Math.max(
            0,
            Math.min((targetPage - 1) * pageSize, remaining.length),
          );
          nextSubset = [
            ...remaining.slice(0, insertIdx),
            dragged,
            ...remaining.slice(insertIdx),
          ];
          toastMessage = `Moved to top of Page ${targetPage}`;
        } else {
          const targetPage =
            destination.pageNumber ?? Math.floor(draggedIdx / pageSize) + 1;
          const insertIdx = Math.max(
            0,
            Math.min(targetPage * pageSize - 1, remaining.length),
          );
          nextSubset = [
            ...remaining.slice(0, insertIdx),
            dragged,
            ...remaining.slice(insertIdx),
          ];
          toastMessage = `Moved to bottom of Page ${targetPage}`;
        }

        if (nextSubset.every((e, i) => e.id === subset[i]?.id)) {
          toastMessage = isTop ? "Already at top" : "Already at bottom";
          return prev;
        }

        const nextMaster = [...allSorted];
        slotIndices.forEach((slotIdx, j) => {
          nextMaster[slotIdx] = nextSubset[j];
        });

        const seqMap = new Map<string, number>();
        nextMaster.forEach((e, idx) => seqMap.set(e.id, idx + 1));
        return {
          ...prev,
          entries: prev.entries.map((e) => {
            const nextSeq = seqMap.get(e.id);
            if (nextSeq === undefined || nextSeq === e.autofocusSeq) return e;
            return {
              ...e,
              autofocusSeq: nextSeq,
              ...(e.id === entryId ? { updatedAt: nowIso } : {}),
            };
          }),
        };
      });
      if (toastMessage) {
        pushToast(toastMessage, "neutral");
      }
    },
    [mutateWorkspace, pushToast],
  );

  const bulkMoveAutofocusItemsToTarget = useCallback(
    (
      entryIds: string[],
      destination:
        | { kind: "page-bottom"; pageNumber?: number }
        | { kind: "list-bottom" }
        | { kind: "page-top"; pageNumber?: number }
        | { kind: "list-top" },
      filteredIds?: string[],
    ) => {
      const selectedSet = new Set(entryIds);
      if (selectedSet.size === 0) return;
      const nowIso = new Date().toISOString();
      mutateWorkspace((prev) => {
        const allSorted = getSortedAutofocusEntries(prev.entries);
        const firstSelected = allSorted.find((e) => selectedSet.has(e.id));
        if (!firstSelected) return prev;

        const targetBucket = getAutofocusBucket(firstSelected);
        const filterSet =
          filteredIds && filteredIds.length > 0 ? new Set(filteredIds) : null;

        const slotIndices: number[] = [];
        const subset: Entry[] = [];
        allSorted.forEach((entry, idx) => {
          const matches = filterSet
            ? filterSet.has(entry.id)
            : getAutofocusBucket(entry) === targetBucket;
          if (matches) {
            slotIndices.push(idx);
            subset.push(entry);
          }
        });

        const moved = subset.filter((e) => selectedSet.has(e.id));
        if (moved.length === 0) return prev;
        const remaining = subset.filter((e) => !selectedSet.has(e.id));
        const pageSize = clampAutofocusPageSize(
          prev.settings.autofocusPageSize,
        );

        let nextSubset: Entry[];
        if (destination.kind === "list-bottom") {
          nextSubset = [...remaining, ...moved];
        } else if (destination.kind === "list-top") {
          nextSubset = [...moved, ...remaining];
        } else if (destination.kind === "page-top") {
          const firstIdx = subset.findIndex((e) => selectedSet.has(e.id));
          const targetPage =
            destination.pageNumber ?? Math.floor(firstIdx / pageSize) + 1;
          const insertIdx = Math.max(
            0,
            Math.min((targetPage - 1) * pageSize, remaining.length),
          );
          nextSubset = [
            ...remaining.slice(0, insertIdx),
            ...moved,
            ...remaining.slice(insertIdx),
          ];
        } else {
          const firstIdx = subset.findIndex((e) => selectedSet.has(e.id));
          const targetPage =
            destination.pageNumber ?? Math.floor(firstIdx / pageSize) + 1;
          const insertIdx = Math.max(
            0,
            Math.min(targetPage * pageSize - moved.length, remaining.length),
          );
          nextSubset = [
            ...remaining.slice(0, insertIdx),
            ...moved,
            ...remaining.slice(insertIdx),
          ];
        }

        if (nextSubset.every((e, i) => e.id === subset[i]?.id)) {
          return prev;
        }

        const nextMaster = [...allSorted];
        slotIndices.forEach((slotIdx, j) => {
          nextMaster[slotIdx] = nextSubset[j];
        });

        const seqMap = new Map<string, number>();
        nextMaster.forEach((e, idx) => seqMap.set(e.id, idx + 1));
        return {
          ...prev,
          entries: prev.entries.map((e) => {
            const nextSeq = seqMap.get(e.id);
            if (nextSeq === undefined || nextSeq === e.autofocusSeq) return e;
            return {
              ...e,
              autofocusSeq: nextSeq,
              ...(selectedSet.has(e.id) ? { updatedAt: nowIso } : {}),
            };
          }),
        };
      });
    },
    [mutateWorkspace],
  );

  const moveFocusItem = useCallback(
    (
      entryId: string,
      targetBucket: "anchor" | "x-active" | "custom-tab" | "timeline",
      options?: { tabId?: string; swapOutEntryId?: string; silent?: boolean },
    ): { ok: boolean; reason?: "capacity" | "not_found" } => {
      const currentWs = latestWorkspaceRef.current;
      const entry = currentWs.entries.find((e) => e.id === entryId);
      if (!entry) return { ok: false, reason: "not_found" };

      const alreadyXActive =
        (entry.source === "focus-active" || entry.focusBucket === "x-active") &&
        !entry.completed;

      if (targetBucket === "x-active" && !alreadyXActive) {
        const activeCount = currentWs.entries.filter(
          (e) =>
            (e.source === "focus-active" || e.focusBucket === "x-active") &&
            !e.completed,
        ).length;
        if (
          activeCount >= currentWs.settings.xActiveLimit &&
          !options?.swapOutEntryId
        ) {
          pushToast(
            `X-Active is at ${currentWs.settings.xActiveLimit}-task capacity — choose one to swap`,
            "neutral",
          );
          return { ok: false, reason: "capacity" };
        }
      }

      const nowIso = new Date().toISOString();
      const prevWasCustomTab = entry.source === "custom-tab" && entry.tabId;
      const prevWasAnchor =
        entry.source === "focus-anchor" || entry.focusBucket === "anchor";

      mutateWorkspace((prev) => ({
        ...prev,
        entries: prev.entries.map((e) => {
          if (e.id === entryId) {
            if (targetBucket === "anchor") {
              return {
                ...e,
                focusBucket: "anchor",
                source: "focus-anchor",
                tabId: null,
                scheduledAt: e.scheduledAt || nowIso,
                updatedAt: nowIso,
              };
            }
            if (targetBucket === "x-active") {
              return {
                ...e,
                completed: false,
                completedAt: null,
                focusBucket: "x-active",
                source: "focus-active",
                tabId: null,
                updatedAt: nowIso,
              };
            }
            if (targetBucket === "custom-tab") {
              return {
                ...e,
                focusBucket: null,
                source: "custom-tab",
                tabId: options?.tabId ?? null,
                updatedAt: nowIso,
              };
            }
            return {
              ...e,
              focusBucket: null,
              source: "timeline",
              tabId: null,
              updatedAt: nowIso,
            };
          }
          if (options?.swapOutEntryId && e.id === options.swapOutEntryId) {
            if (prevWasCustomTab) {
              return {
                ...e,
                focusBucket: null,
                source: "custom-tab",
                tabId: entry.tabId ?? null,
                updatedAt: nowIso,
              };
            }
            if (prevWasAnchor) {
              return {
                ...e,
                focusBucket: "anchor",
                source: "focus-anchor",
                tabId: null,
                scheduledAt: e.scheduledAt || nowIso,
                updatedAt: nowIso,
              };
            }
            return {
              ...e,
              focusBucket: null,
              source: "timeline",
              tabId: null,
              updatedAt: nowIso,
            };
          }
          return e;
        }),
      }));

      if (!options?.silent) {
        if (targetBucket === "x-active") {
          pushToast(
            options?.swapOutEntryId
              ? "Swapped task into X-Active"
              : "Moved to X-Active",
            "success",
          );
        } else if (targetBucket === "anchor") {
          pushToast("Moved to Daily Anchors", "success");
        } else if (targetBucket === "custom-tab") {
          const tabName = currentWs.customTabs?.find(
            (t) => t.id === options?.tabId,
          )?.name;
          pushToast(tabName ? `Moved to ${tabName}` : "Moved to custom tab");
        } else {
          pushToast("Moved to Timeline tasks");
        }
      }

      return { ok: true };
    },
    [mutateWorkspace, pushToast],
  );

  const isFocusCompletedEntry = useCallback((entry: Entry): boolean => {
    if (!entry.completed || entry.archived || entry.noteStatus === "archived") {
      return false;
    }
    return (
      entry.focusBucket !== null ||
      entry.source === "focus-anchor" ||
      entry.source === "focus-active" ||
      entry.source === "custom-tab"
    );
  }, []);

  const clearFocusDayFromView = useCallback(
    (dateKey: string) => {
      const nowIso = new Date().toISOString();
      let clearedCount = 0;
      mutateWorkspace((prev) => ({
        ...prev,
        entries: prev.entries.map((entry) => {
          if (!isFocusCompletedEntry(entry)) return entry;
          const dayKey = getEntryDayKey(entry);
          if (dayKey !== dateKey) return entry;
          clearedCount += 1;
          return {
            ...entry,
            source: "timeline",
            focusBucket: null,
            tabId: null,
            updatedAt: nowIso,
          };
        }),
      }));
      if (clearedCount > 0) {
        pushToast(
          `Cleared ${clearedCount} ${clearedCount === 1 ? "item" : "items"} from Focus View (kept in Timeline)`,
        );
      }
    },
    [isFocusCompletedEntry, mutateWorkspace, pushToast],
  );

  const clearAllFocusFromView = useCallback(() => {
    const nowIso = new Date().toISOString();
    let clearedCount = 0;
    mutateWorkspace((prev) => ({
      ...prev,
      entries: prev.entries.map((entry) => {
        if (!isFocusCompletedEntry(entry)) return entry;
        clearedCount += 1;
        return {
          ...entry,
          source: "timeline",
          focusBucket: null,
          tabId: null,
          updatedAt: nowIso,
        };
      }),
    }));
    if (clearedCount > 0) {
      pushToast(
        `Cleared ${clearedCount} ${clearedCount === 1 ? "item" : "items"} from Focus View (kept in Timeline)`,
      );
    }
  }, [isFocusCompletedEntry, mutateWorkspace, pushToast]);

  const addTimelineEntry = useCallback(
    (
      type: EntryType,
      rawText: string,
      activeDateKey: string,
      extra?: Partial<Entry>,
    ): Entry | null => {
      const trimmed = rawText.trim();
      if (!trimmed) return null;

      const tlRules = resolveTimelineParserRules(
        latestWorkspaceRef.current.settings.timelineParserRules,
      );
      const initialParsed = parseNlpInput(
        trimmed,
        activeDateKey,
        latestWorkspaceRef.current.settings.timeFormat,
        {
          disableDateTime: !tlRules.dateTimeParserEnabled,
        },
      );
      const effectiveType: EntryType = initialParsed.detectedType || type;
      const isDurationBlocked =
        effectiveType === "note" || effectiveType === "log";
      const allowedCompletionTypes = getTimelineCompletionTypes(tlRules);
      const isCompletionEnabled = allowedCompletionTypes.includes(effectiveType);
      const parsed =
        isDurationBlocked || isCompletionEnabled
          ? parseNlpInput(
              trimmed,
              activeDateKey,
              latestWorkspaceRef.current.settings.timeFormat,
              {
                disableDateTime: !tlRules.dateTimeParserEnabled,
                disableDuration: isDurationBlocked,
                enableCompletion: isCompletionEnabled,
                enableTimedCompletion: tlRules.timedSuffixEnabled,
                enableUntimedLowercaseCompletion:
                  tlRules.untimedLowercaseEnabled,
                enableCapitalizedRetainedCompletion:
                  tlRules.capitalizedRetainedEnabled,
                backcalculateDurationFromTimedDone:
                  tlRules.backcalculateTimedDuration,
                backcalculateDurationFromUntimedDone:
                  tlRules.backcalculateUntimedDuration,
                autoDeriveGapDuration: tlRules.autoDeriveGapDuration,
                createdAtMode: tlRules.createdAtMode,
              },
            )
          : initialParsed;
      if (isCompletionEnabled && parsed.completed && parsed.titleIsEmpty) {
        return null;
      }
      const now = new Date();
      const nowIso = now.toISOString();
      const todayKey = getTodayKey();
      const logCreatedOnly =
        (latestWorkspaceRef.current.settings.logTimestampMode ??
          "created-only") === "created-only";

      const defaultIsoForDay =
        activeDateKey === todayKey
          ? nowIso
          : buildDateAtTime(activeDateKey, now.getHours(), now.getMinutes());

      const isBornCompleted = isCompletionEnabled && parsed.completed;
      const bornCompletedAt = isBornCompleted
        ? parsed.completedAt ?? nowIso
        : null;

      let scheduledAt = parsed.scheduledAt;
      let endAt = parsed.endAt;

      if (effectiveType === "timeblock") {
        if (isBornCompleted && bornCompletedAt && !scheduledAt) {
          endAt = endAt || bornCompletedAt;
          scheduledAt = new Date(
            new Date(endAt).getTime() -
              (parsed.durationMinutes ?? 60) * 60 * 1000,
          ).toISOString();
        } else {
          scheduledAt = scheduledAt || defaultIsoForDay;
          if (!endAt) {
            endAt = new Date(
              new Date(scheduledAt).getTime() +
                (parsed.durationMinutes ?? 60) * 60 * 1000,
            ).toISOString();
          }
        }
      } else if (effectiveType === "event") {
        if (isBornCompleted) {
          scheduledAt = scheduledAt || bornCompletedAt;
        } else {
          scheduledAt = scheduledAt || defaultIsoForDay;
          if (!endAt && parsed.durationMinutes) {
            endAt = new Date(
              new Date(scheduledAt).getTime() + parsed.durationMinutes * 60 * 1000,
            ).toISOString();
          }
        }
      } else if (
        effectiveType === "task" &&
        isBornCompleted &&
        tlRules.mirrorCompletedToScheduledForTask &&
        !scheduledAt
      ) {
        scheduledAt = bornCompletedAt;
      }

      const isLog = effectiveType === "log";
      const logCreatedAt =
        parsed.hasExplicitTime && parsed.scheduledAt
          ? parsed.scheduledAt
          : parsed.hasExplicitDate && parsed.resolvedDateKey
            ? parsed.resolvedDateKey === todayKey
              ? nowIso
              : buildDateAtTime(
                  parsed.resolvedDateKey,
                  now.getHours(),
                  now.getMinutes(),
                )
            : defaultIsoForDay;

      const entryCreatedAt = isLog
        ? logCreatedAt
        : isBornCompleted && parsed.suggestedCreatedAt
          ? parsed.suggestedCreatedAt
          : defaultIsoForDay;

      const newEntry: Entry = {
        id: uid("ent"),
        type: effectiveType,
        title: parsed.cleanTitle,
        content: "",
        createdAt: entryCreatedAt,
        updatedAt: nowIso,
        scheduledAt: isLog ? null : scheduledAt,
        completedAt: isLog
          ? logCreatedOnly
            ? null
            : logCreatedAt
          : bornCompletedAt,
        endAt: isLog ? null : endAt,
        ...(parsed.durationMinutes
          ? { durationMinutes: parsed.durationMinutes }
          : {}),
        completed: isLog ? !logCreatedOnly : isBornCompleted,
        focusBucket: null,
        source: extra?.source ?? "timeline",
        tags: parsed.tags,
        listIds: [],
        syncToTimeline: effectiveType === "note" ? true : undefined,
        eventCategory: effectiveType === "event" ? "personal" : undefined,
        attendance: effectiveType === "event" ? null : undefined,
        ...extra,
      };

      const preparedEntry = prepareEntryForState(newEntry, true);

      mutateWorkspace((prev) => ({
        ...prev,
        entries: [preparedEntry, ...prev.entries],
      }));

      return preparedEntry;
    },
    [mutateWorkspace],
  );

  const createEntry = useCallback(
    (draft: Partial<Entry>): Entry => {
      const nowIso = new Date().toISOString();
      const type: EntryType = draft.type || "note";
      const logCreatedOnly =
        (latestWorkspaceRef.current.settings.logTimestampMode ??
          "created-only") === "created-only";
      const isLogCreatedOnly = type === "log" && logCreatedOnly;
      const rawEntry: Entry = {
        id: uid("ent"),
        type,
        title:
          draft.title?.trim() ||
          (type === "note" ? "Untitled Note" : "Untitled"),
        content: draft.content ?? "",
        createdAt: draft.createdAt ?? nowIso,
        updatedAt: nowIso,
        scheduledAt: isLogCreatedOnly ? null : (draft.scheduledAt ?? null),
        completedAt:
          draft.completedAt ??
          (type === "log" ? (logCreatedOnly ? null : nowIso) : null),
        endAt: isLogCreatedOnly ? null : (draft.endAt ?? null),
        completed:
          draft.completed ?? (type === "log" ? !logCreatedOnly : false),
        focusBucket: draft.focusBucket ?? null,
        source: draft.source ?? "timeline",
        tabId: draft.tabId ?? null,
        tags: draft.tags ?? [],
        pinned: draft.pinned ?? false,
        location: draft.location ?? "",
        isAchievement: draft.isAchievement ?? false,
        eventCategory:
          type === "event"
            ? (draft.eventCategory ?? "personal")
            : draft.eventCategory,
        attendance:
          type === "event" ? (draft.attendance ?? null) : draft.attendance,
        listIds: draft.listIds ?? [],
        syncToTimeline:
          draft.syncToTimeline ?? (type === "note" ? false : undefined),
        ...draft,
      };
      const entry = prepareEntryForState(rawEntry, true);
      mutateWorkspace((prev) => ({
        ...prev,
        entries: [entry, ...prev.entries],
      }));
      return entry;
    },
    [mutateWorkspace],
  );

  const addAchievementEntry = useCallback(
    (
      rawText: string,
      defaultType: EntryType = "log",
      extra?: {
        title?: string;
        content?: string;
        scheduledAt?: string;
        tags?: string[];
        proofTakeaway?: string;
        coreProof?: boolean;
        identityLabels?: string[];
      },
    ): Entry | null => {
      const explicitTitle = extra?.title?.trim();
      const trimmed = rawText.trim();
      if (!explicitTitle && !trimmed) return null;
      const nowIso = new Date().toISOString();
      const parsed = explicitTitle
        ? null
        : parseNlpInput(
            trimmed,
            getTodayKey(),
            latestWorkspaceRef.current.settings.timeFormat,
          );
      const finishedIso =
        extra?.scheduledAt || parsed?.scheduledAt || nowIso;
      const resolvedType: EntryType =
        parsed?.detectedType && parsed.detectedType !== "note"
          ? parsed.detectedType
          : defaultType !== "note"
            ? defaultType
            : "log";
      const cleanTakeaway = extra?.proofTakeaway?.trim() || undefined;
      const cleanContent = extra?.content?.trim() ?? "";
      const resolvedTags = extra?.tags
        ? Array.from(
            new Set(
              extra.tags
                .map((t) => t.trim().replace(/^#/, ""))
                .filter(Boolean),
            ),
          )
        : (parsed?.tags ?? []);
      const entry: Entry = {
        id: uid("ent"),
        type: resolvedType,
        title: explicitTitle || parsed?.cleanTitle || trimmed,
        content: cleanContent,
        createdAt: finishedIso,
        updatedAt: nowIso,
        scheduledAt: extra?.scheduledAt ?? parsed?.scheduledAt ?? null,
        completedAt: finishedIso,
        endAt: parsed?.endAt ?? null,
        completed: true,
        focusBucket: null,
        source: "achievement",
        isAchievement: true,
        coreProof: extra?.coreProof ?? false,
        ...(cleanTakeaway ? { proofTakeaway: cleanTakeaway } : {}),
        ...(extra?.identityLabels?.length
          ? { identityLabels: extra.identityLabels }
          : {}),
        eventCategory: resolvedType === "event" ? "personal" : undefined,
        attendance: resolvedType === "event" ? "attended" : undefined,
        tags: resolvedTags,
        listIds: [],
      };
      mutateWorkspace((prev) => ({
        ...prev,
        entries: [entry, ...prev.entries],
      }));
      pushToast("Achievement recorded", "success");
      return entry;
    },
    [mutateWorkspace, pushToast],
  );

  const addAchievementIdentity = useCallback(
    (rawLabel: string): string | null => {
      const key = normalizeIdentityKey(rawLabel);
      if (!key) return null;
      mutateWorkspace((prev) => {
        const current = prev.achievementIdentities ?? [];
        if (current.includes(key)) return prev;
        return {
          ...prev,
          achievementIdentities: [...current, key],
        };
      });
      return key;
    },
    [mutateWorkspace],
  );

  const removeAchievementIdentity = useCallback(
    (key: string) => {
      const cleanKey = normalizeIdentityKey(key);
      if (!cleanKey) return;
      mutateWorkspace((prev) => ({
        ...prev,
        achievementIdentities: (prev.achievementIdentities ?? []).filter(
          (item) => normalizeIdentityKey(item) !== cleanKey,
        ),
        entries: prev.entries.map((entry) =>
          entry.identityLabels?.some((k) => normalizeIdentityKey(k) === cleanKey)
            ? {
                ...entry,
                identityLabels: entry.identityLabels.filter(
                  (k) => normalizeIdentityKey(k) !== cleanKey,
                ),
              }
            : entry,
        ),
        listItems: prev.listItems.map((item) =>
          item.identityLabels?.some((k) => normalizeIdentityKey(k) === cleanKey)
            ? {
                ...item,
                identityLabels: item.identityLabels.filter(
                  (k) => normalizeIdentityKey(k) !== cleanKey,
                ),
              }
            : item,
        ),
      }));
    },
    [mutateWorkspace],
  );

  const updateEntry = useCallback(
    (id: string, patch: Partial<Entry>) => {
      const nowIso = new Date().toISOString();
      mutateWorkspace((prev) => ({
        ...prev,
        entries: prev.entries.map((entry) => {
          if (entry.id !== id) return entry;
          const updatedAt = patch.updatedAt ?? nowIso;
          if (patch.content === undefined) {
            return {
              ...entry,
              ...patch,
              updatedAt,
            };
          }

          const nextType = patch.type ?? entry.type;
          const incomingHtml = patch.content ?? "";
          if (shouldExternalizeEntryBody(nextType, incomingHtml)) {
            const derived = computeEntryDerivedFields(incomingHtml);
            void saveNoteBody(id, incomingHtml, updatedAt, true);
            return {
              ...entry,
              ...patch,
              content: "",
              bodyExternalized: true,
              contentPreview: derived.contentPreview,
              wordCount: derived.wordCount,
              wikilinkIds: derived.wikilinkIds,
              wikilinkTitles: derived.wikilinkTitles,
              updatedAt,
            };
          }

          if (entry.bodyExternalized) {
            void noteBodiesDb.deleteBody(id);
            deleteCachedNoteBody(id);
          }
          return {
            ...entry,
            ...patch,
            content: incomingHtml,
            bodyExternalized: false,
            contentPreview: undefined,
            wordCount: undefined,
            wikilinkIds: undefined,
            wikilinkTitles: undefined,
            updatedAt,
          };
        }),
      }));
    },
    [mutateWorkspace],
  );

  const toggleEntryCompleted = useCallback(
    (id: string) => {
      const currentWs = latestWorkspaceRef.current;
      const target = currentWs.entries.find((e) => e.id === id);
      if (!target) return;

      const nextCompleted = !target.completed;
      const nowDate = new Date();
      const nowIso = nowDate.toISOString();

      // If reopening an X-Active task, verify capacity
      if (
        !nextCompleted &&
        (target.source === "focus-active" || target.focusBucket === "x-active")
      ) {
        const activeCount = currentWs.entries.filter(
          (e) =>
            (e.source === "focus-active" || e.focusBucket === "x-active") &&
            !e.completed,
        ).length;
        if (activeCount >= currentWs.settings.xActiveLimit) {
          pushToast(
            `Cannot reopen: X-Active already has ${currentWs.settings.xActiveLimit} active tasks.`,
            "error",
          );
          return;
        }
      }

      const { completedAtIso, usedDurationCap, anchorIso } = nextCompleted
        ? resolveEntryCompletedAt(target, nowDate)
        : { completedAtIso: nowIso, usedDurationCap: false, anchorIso: null };

      mutateWorkspace((prev) => ({
        ...prev,
        entries: prev.entries.map((e) => {
          if (e.id !== id) return e;
          const liveCompletedAtIso = nextCompleted
            ? resolveEntryCompletedAt(e, nowDate).completedAtIso
            : null;
          return {
            ...e,
            completed: nextCompleted,
            completedAt: liveCompletedAtIso,
            // Un-completing a task auto-clears isAchievement
            isAchievement: nextCompleted ? e.isAchievement : false,
            ...(e.subtasks?.length
              ? {
                  subtasks: nextCompleted
                    ? e.subtasks.map((s) =>
                        s.done || s.dismissed ? s : { ...s, done: true },
                      )
                    : e.subtasks.map(({ dismissed: _dismissed, ...s }) => ({
                        ...s,
                        done: false,
                      })),
                }
              : {}),
            ...(e.source === "autofocus"
              ? {
                  autofocusResolution: nextCompleted
                    ? e.autofocusResolution ?? ("completed" as const)
                    : undefined,
                  autofocusBucket: nextCompleted
                    ? e.autofocusBucket ?? "main"
                    : ("main" as AutofocusBucket),
                }
              : {}),
            updatedAt: nowIso,
          };
        }),
      }));

      if (nextCompleted) {
        const timeLabel = formatTime(
          completedAtIso,
          currentWs.settings.timeFormat,
        );
        const durLabel = formatDurationMinutesCompact(target.durationMinutes);
        if (usedDurationCap && anchorIso && durLabel) {
          pushToast(
            `Completed at ${timeLabel} (${formatTime(anchorIso, currentWs.settings.timeFormat)} + ${durLabel})`,
            "success",
          );
        } else if (
          target.focusBucket !== null ||
          target.source === "focus-anchor" ||
          target.source === "focus-active" ||
          target.source === "custom-tab" ||
          target.source === "autofocus"
        ) {
          pushToast(`Completed at ${timeLabel}`, "success");
        }
      }
    },
    [mutateWorkspace, pushToast],
  );

  const toggleEntryAchievement = useCallback(
    (id: string) => {
      const target = latestWorkspaceRef.current.entries.find((e) => e.id === id);
      if (!target) return;
      const eligible =
        target.type === "log" ||
        target.type === "event" ||
        (target.type === "task" && target.completed);
      if (!eligible) return;
      const nextVal = !target.isAchievement;
      const nowIso = new Date().toISOString();
      const logCreatedOnly =
        (latestWorkspaceRef.current.settings.logTimestampMode ??
          "created-only") === "created-only";
      updateEntry(id, {
        isAchievement: nextVal,
        ...(target.type === "log" && logCreatedOnly
          ? {}
          : {
              completedAt: nextVal
                ? target.completedAt || nowIso
                : target.completedAt,
            }),
      });
      pushToast(
        nextVal ? "Marked as Achievement" : "Removed from Achievements",
        "success",
      );
    },
    [updateEntry, pushToast],
  );

  const setEventAttendance = useCallback(
    (id: string, attendance: EventAttendance) => {
      const target = latestWorkspaceRef.current.entries.find((e) => e.id === id);
      if (!target) return;
      const nowIso = new Date().toISOString();
      // Universal: anchor on scheduled/created time, mark completed false
      if (attendance === "universal") {
        updateEntry(id, {
          attendance,
          completed: false,
          completedAt: null,
        });
        return;
      }
      updateEntry(id, {
        attendance,
        completed: attendance === "attended",
        completedAt:
          attendance === "attended" ? target.completedAt || nowIso : null,
      });
    },
    [updateEntry],
  );

  const cycleEventAttendance = useCallback(
    (id: string) => {
      const target = latestWorkspaceRef.current.entries.find((e) => e.id === id);
      if (!target) return;
      // Cycle: null → attended → missed → universal → null
      const next: EventAttendance =
        !target.attendance
          ? "attended"
          : target.attendance === "attended"
            ? "missed"
            : target.attendance === "missed"
              ? "universal"
              : null;
      setEventAttendance(id, next);
    },
    [setEventAttendance],
  );

  const deleteEntriesBatch = useCallback(
    (ids: string[]): number => {
      if (ids.length === 0) return 0;
      const nowIso = new Date().toISOString();
      const deletedIds: string[] = [];
      mutateWorkspace((prev) => {
        // Cascade to child sub-notes (parentId hierarchy)
        const doomedIds = new Set<string>(ids);
        let added = true;
        while (added) {
          added = false;
          for (const e of prev.entries) {
            if (e.parentId && doomedIds.has(e.parentId) && !doomedIds.has(e.id)) {
              doomedIds.add(e.id);
              added = true;
            }
          }
        }
        deletedIds.push(...Array.from(doomedIds));

        // Cascade to linked HabitLog records and habit.completions[dateKey]
        const deletedHabitPairs = new Map<string, Set<string>>();
        const recordHabitPair = (
          habitId: string | undefined,
          dateKey: string | undefined,
        ) => {
          if (!habitId || !dateKey) return;
          let set = deletedHabitPairs.get(habitId);
          if (!set) {
            set = new Set<string>();
            deletedHabitPairs.set(habitId, set);
          }
          set.add(dateKey);
        };

        for (const e of prev.entries) {
          if (doomedIds.has(e.id) && e.habitId && e.habitDateKey) {
            recordHabitPair(e.habitId, e.habitDateKey);
          }
        }
        for (const hl of prev.habitLogs ?? []) {
          if (doomedIds.has(hl.entryId)) {
            recordHabitPair(hl.habitId, hl.dateKey);
          }
        }

        const nextHabits =
          deletedHabitPairs.size > 0
            ? prev.habits.map((h) => {
                const datesToClear = deletedHabitPairs.get(h.id);
                if (!datesToClear) return h;
                const nextCompletions = { ...h.completions };
                let changed = false;
                for (const d of datesToClear) {
                  if (d in nextCompletions) {
                    delete nextCompletions[d];
                    changed = true;
                  }
                }
                return changed
                  ? { ...h, completions: nextCompletions, updatedAt: nowIso }
                  : h;
              })
            : prev.habits;

        return {
          ...prev,
          entries: prev.entries.filter((e) => !doomedIds.has(e.id)),
          habitLogs: (prev.habitLogs ?? []).filter(
            (hl) => !doomedIds.has(hl.entryId),
          ),
          habits: nextHabits,
        };
      });
      queueMicrotask(() => {
        for (const doomedId of deletedIds) deleteCachedNoteBody(doomedId);
        void noteBodiesDb.deleteBodies(deletedIds);
      });
      return ids.length;
    },
    [mutateWorkspace],
  );

  const deleteEntry = useCallback(
    (id: string) => {
      deleteEntriesBatch([id]);
    },
    [deleteEntriesBatch],
  );

  const deleteAutofocusItemWithUndo = useCallback(
    (entryId: string, options?: { keepOnTimeline?: boolean }) => {
      const target = latestWorkspaceRef.current.entries.find(
        (e) => e.id === entryId,
      );
      if (!target) return;
      const nowIso = new Date().toISOString();
      const keepOnTimeline = Boolean(
        options?.keepOnTimeline && isVisibleOnTimeline(target),
      );
      const snapshot: Entry = { ...target };

      if (keepOnTimeline) {
        mutateWorkspace((prev) => ({
          ...prev,
          entries: prev.entries.map((e) =>
            e.id === entryId
              ? {
                  ...e,
                  source: undefined,
                  focusBucket: null,
                  autofocusType: undefined,
                  autofocusSeq: undefined,
                  autofocusLineageId: undefined,
                  autofocusResolution: undefined,
                  autofocusBucket: undefined,
                  autofocusLogs: undefined,
                  autofocusAttribution: undefined,
                  autofocusPromotedTarget: undefined,
                  updatedAt: nowIso,
                }
              : e,
          ),
        }));
        const shortTitle =
          snapshot.title.length > 42
            ? `${snapshot.title.slice(0, 39)}...`
            : snapshot.title;
        pushToast(`Removed "${shortTitle}" from Autofocus (kept on Timeline)`, "neutral");
        return;
      }

      let capturedBodyHtml = getEffectiveEntryContent(target);
      const bodyReady =
        target.bodyExternalized && !capturedBodyHtml
          ? resolveEntryContent(target).then((html) => {
              if (html) capturedBodyHtml = html;
            })
          : Promise.resolve();

      deleteEntriesBatch([entryId]);
      const shortTitle =
        snapshot.title.length > 42
          ? `${snapshot.title.slice(0, 39)}...`
          : snapshot.title;
      pushToast(`Deleted "${shortTitle}"`, "neutral", {
        action: {
          label: "Undo",
          onClick: () => {
            void bodyReady.then(() => {
              const restored = prepareEntryForState(
                capturedBodyHtml
                  ? { ...snapshot, content: capturedBodyHtml }
                  : snapshot,
                true,
              );
              mutateWorkspace((prev) => {
                if (prev.entries.some((e) => e.id === restored.id)) {
                  return prev;
                }
                return {
                  ...prev,
                  entries: [restored, ...prev.entries],
                };
              });
              pushToast(`Restored "${shortTitle}"`, "success");
            });
          },
        },
      });
    },
    [deleteEntriesBatch, mutateWorkspace, pushToast],
  );

  const bulkDeleteAutofocusItems = useCallback(
    (entryIds: string[], options?: { keepOnTimeline?: boolean }): number => {
      const targetSet = new Set(entryIds);
      if (targetSet.size === 0) return 0;
      const matchingEntries = latestWorkspaceRef.current.entries.filter(
        (e) => targetSet.has(e.id) && e.source === "autofocus",
      );
      if (matchingEntries.length === 0) return 0;

      if (options?.keepOnTimeline) {
        const keepIds = new Set(
          matchingEntries
            .filter((e) => isVisibleOnTimeline(e))
            .map((e) => e.id),
        );
        const removeIds = matchingEntries
          .filter((e) => !keepIds.has(e.id))
          .map((e) => e.id);
        const nowIso = new Date().toISOString();
        if (keepIds.size > 0) {
          mutateWorkspace((prev) => ({
            ...prev,
            entries: prev.entries.map((e) =>
              keepIds.has(e.id)
                ? {
                    ...e,
                    source: undefined,
                    focusBucket: null,
                    autofocusType: undefined,
                    autofocusSeq: undefined,
                    autofocusLineageId: undefined,
                    autofocusResolution: undefined,
                    autofocusBucket: undefined,
                    autofocusLogs: undefined,
                    autofocusAttribution: undefined,
                    autofocusPromotedTarget: undefined,
                    updatedAt: nowIso,
                  }
                : e,
            ),
          }));
        }
        if (removeIds.length > 0) {
          deleteEntriesBatch(removeIds);
        }
        return matchingEntries.length;
      }

      return deleteEntriesBatch(matchingEntries.map((e) => e.id));
    },
    [deleteEntriesBatch, mutateWorkspace],
  );

  const deleteFocusDayEntries = useCallback(
    (dateKey: string) => {
      const targetIds = latestWorkspaceRef.current.entries
        .filter((e) => isFocusCompletedEntry(e) && getEntryDayKey(e) === dateKey)
        .map((e) => e.id);
      const count = deleteEntriesBatch(targetIds);
      if (count > 0) {
        pushToast(
          `Deleted ${count} completed ${count === 1 ? "entry" : "entries"}`,
          "neutral",
        );
      }
    },
    [deleteEntriesBatch, isFocusCompletedEntry, pushToast],
  );

  const deleteAllFocusCompletedEntries = useCallback(() => {
    const targetIds = latestWorkspaceRef.current.entries
      .filter((e) => isFocusCompletedEntry(e))
      .map((e) => e.id);
    const count = deleteEntriesBatch(targetIds);
    if (count > 0) {
      pushToast(
        `Deleted ${count} completed ${count === 1 ? "entry" : "entries"} from database`,
        "neutral",
      );
    }
  }, [deleteEntriesBatch, isFocusCompletedEntry, pushToast]);

  const duplicateEntry = useCallback(
    (id: string): Entry | null => {
      const original = latestWorkspaceRef.current.entries.find((e) => e.id === id);
      if (!original) return null;
      const nowIso = new Date().toISOString();
      const copy: Entry = {
        ...original,
        id: uid("ent"),
        title: `${original.title} (Copy)`,
        createdAt: nowIso,
        updatedAt: nowIso,
        focusBucket:
          original.focusBucket === "x-active" ? null : original.focusBucket,
        source:
          original.source === "focus-active" ? "timeline" : original.source,
      };
      mutateWorkspace((prev) => ({
        ...prev,
        entries: [copy, ...prev.entries],
      }));
      if (original.bodyExternalized) {
        void resolveEntryContent(original).then((html) => {
          if (html) void saveNoteBody(copy.id, html, nowIso, true);
        });
      }
      pushToast("Entry duplicated");
      return copy;
    },
    [mutateWorkspace, pushToast],
  );

  const moveEntryToDate = useCallback(
    (id: string, dateKey: string) => {
      const target = latestWorkspaceRef.current.entries.find((e) => e.id === id);
      if (!target) return;

      const shiftIsoToDay = (iso: string | null): string | null => {
        if (!iso) return null;
        const oldDate = new Date(iso);
        const nextDate = parseLocalDateKey(dateKey);
        nextDate.setHours(
          oldDate.getHours(),
          oldDate.getMinutes(),
          oldDate.getSeconds(),
          0,
        );
        return nextDate.toISOString();
      };

      const logCreatedOnly =
        (latestWorkspaceRef.current.settings.logTimestampMode ??
          "created-only") === "created-only";
      const patch: Partial<Entry> = {};
      if (target.type === "log" && logCreatedOnly) {
        patch.createdAt =
          shiftIsoToDay(target.createdAt) || buildDateAtTime(dateKey, 9, 0);
      } else if (target.completedAt && target.completed) {
        patch.completedAt = shiftIsoToDay(target.completedAt);
      } else if (target.scheduledAt) {
        patch.scheduledAt = shiftIsoToDay(target.scheduledAt);
        if (target.endAt) {
          const duration =
            new Date(target.endAt).getTime() -
            new Date(target.scheduledAt).getTime();
          patch.endAt = new Date(
            new Date(patch.scheduledAt!).getTime() +
              Math.max(duration, 15 * 60 * 1000),
          ).toISOString();
        }
      } else {
        patch.createdAt =
          shiftIsoToDay(target.createdAt) || buildDateAtTime(dateKey, 9, 0);
      }

      updateEntry(id, patch);
      pushToast(`Moved to ${toLocalDateKey(dateKey)}`);
    },
    [updateEntry, pushToast],
  );

  // Scratchpad actions
  const addScratchpad = useCallback(
    (
      paletteIndex = 0,
      initial?: Partial<
        Pick<
          ScratchpadCard,
          "title" | "content" | "pinned" | "archived" | "labels" | "sortOrder"
        >
      >,
    ): ScratchpadCard => {
      const nowIso = new Date().toISOString();
      const card: ScratchpadCard = {
        id: uid("pad"),
        title: initial?.title?.trim() ? initial.title.trim() : undefined,
        content: initial?.content ?? "",
        paletteIndex: ((paletteIndex % 5) + 5) % 5,
        pinned: Boolean(initial?.pinned),
        archived: initial?.archived ? true : undefined,
        labels:
          initial?.labels && initial.labels.length > 0
            ? Array.from(new Set(initial.labels))
            : undefined,
        sortOrder: initial?.sortOrder,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      mutateWorkspace((prev) => ({
        ...prev,
        scratchpads: [card, ...(prev.scratchpads ?? [])],
      }));
      return card;
    },
    [mutateWorkspace],
  );

  const updateScratchpad = useCallback(
    (id: string, patch: Partial<ScratchpadCard>) => {
      const nowIso = new Date().toISOString();
      mutateWorkspace((prev) => ({
        ...prev,
        scratchpads: (prev.scratchpads ?? []).map((c) =>
          c.id === id ? { ...c, ...patch, updatedAt: nowIso } : c,
        ),
      }));
    },
    [mutateWorkspace],
  );

  const batchUpdateScratchpads = useCallback(
    (
      ids: string[],
      patchOrUpdater:
        | Partial<ScratchpadCard>
        | ((card: ScratchpadCard) => Partial<ScratchpadCard>),
    ) => {
      const targetSet = new Set(ids);
      if (targetSet.size === 0) return;
      const nowIso = new Date().toISOString();
      mutateWorkspace((prev) => ({
        ...prev,
        scratchpads: (prev.scratchpads ?? []).map((c) => {
          if (!targetSet.has(c.id)) return c;
          const patch =
            typeof patchOrUpdater === "function"
              ? patchOrUpdater(c)
              : patchOrUpdater;
          return { ...c, ...patch, updatedAt: nowIso };
        }),
      }));
    },
    [mutateWorkspace],
  );

  const reorderScratchpads = useCallback(
    (sortOrderById: Record<string, number>) => {
      const nowIso = new Date().toISOString();
      mutateWorkspace((prev) => ({
        ...prev,
        scratchpads: (prev.scratchpads ?? []).map((c) =>
          typeof sortOrderById[c.id] === "number"
            ? { ...c, sortOrder: sortOrderById[c.id], updatedAt: nowIso }
            : c,
        ),
      }));
    },
    [mutateWorkspace],
  );

  const deleteScratchpad = useCallback(
    (id: string) => {
      mutateWorkspace((prev) => ({
        ...prev,
        scratchpads: (prev.scratchpads ?? []).filter((c) => c.id !== id),
      }));
    },
    [mutateWorkspace],
  );

  const deleteScratchpads = useCallback(
    (ids: string[]) => {
      const targetSet = new Set(ids);
      if (targetSet.size === 0) return;
      mutateWorkspace((prev) => ({
        ...prev,
        scratchpads: (prev.scratchpads ?? []).filter(
          (c) => !targetSet.has(c.id),
        ),
      }));
    },
    [mutateWorkspace],
  );

  const duplicateScratchpads = useCallback(
    (ids: string[]): ScratchpadCard[] => {
      const targetSet = new Set(ids);
      if (targetSet.size === 0) return [];
      const current = latestWorkspaceRef.current.scratchpads ?? [];
      const sources = current.filter((c) => targetSet.has(c.id));
      if (sources.length === 0) return [];
      const nowIso = new Date().toISOString();
      const clones: ScratchpadCard[] = sources.map((src) => ({
        id: uid("pad"),
        title: src.title,
        content: src.content,
        paletteIndex: src.paletteIndex,
        pinned: false,
        archived: src.archived ? true : undefined,
        labels: src.labels ? [...src.labels] : undefined,
        createdAt: nowIso,
        updatedAt: nowIso,
      }));
      mutateWorkspace((prev) => ({
        ...prev,
        scratchpads: [...clones, ...(prev.scratchpads ?? [])],
      }));
      pushToast(
        clones.length === 1
          ? "Created copy of sticky note"
          : `Created ${clones.length} copies`,
        "success",
      );
      return clones;
    },
    [mutateWorkspace, pushToast],
  );

  const scratchpadBodyToHtml = (lines: string[]): string =>
    lines
      .map((raw) => {
        const m = raw.match(/^(\s*)-\s*\[([ xX]?)\](.*)$/);
        const displayLine = m
          ? `${(m[2] || "").toLowerCase() === "x" ? "☑" : "☐"} ${(m[3] || "").trim()}`
          : raw;
        const escaped = displayLine
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;");
        return `<p>${escaped}</p>`;
      })
      .join("");

  const sendScratchpadToTimeline = useCallback(
    (id: string): Entry | null => {
      const card = (latestWorkspaceRef.current.scratchpads ?? []).find(
        (c) => c.id === id,
      );
      if (!card) return null;
      const explicitTitle = card.title?.trim() || "";
      const rawLines = card.content
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      if (!explicitTitle && rawLines.length === 0) {
        return null;
      }
      const stripCheckPrefix = (s: string) =>
        s.replace(/^-\s*\[[ xX]?\]\s*/, "").trim();
      const title =
        explicitTitle.slice(0, 120) ||
        stripCheckPrefix(rawLines[0] || "").slice(0, 120) ||
        "Scratchpad Note";
      const bodyLines = explicitTitle
        ? rawLines
        : rawLines.length > 1
          ? rawLines.slice(1)
          : [];
      const htmlContent = scratchpadBodyToHtml(bodyLines);
      const tags = Array.from(
        new Set(["scratchpad", ...(card.labels ?? []).map((l) => l.trim()).filter(Boolean)]),
      );
      const nowIso = new Date().toISOString();
      const noteEntry = prepareEntryForState(
        {
          id: uid("ent"),
          type: "note",
          title,
          content: htmlContent,
          createdAt: nowIso,
          updatedAt: nowIso,
          scheduledAt: null,
          completedAt: null,
          endAt: null,
          completed: false,
          focusBucket: null,
          source: "timeline",
          syncToTimeline: true,
          tags,
          listIds: [],
        },
        true,
      );
      mutateWorkspace((prev) => ({
        ...prev,
        entries: [noteEntry, ...prev.entries],
        scratchpads: (prev.scratchpads ?? []).filter((c) => c.id !== id),
      }));
      pushToast("Sent sticky note to Timeline", "success");
      return noteEntry;
    },
    [mutateWorkspace, pushToast],
  );

  const sendScratchpadToXActive = useCallback(
    (
      id: string,
      swapOutEntryId?: string,
    ): { ok: boolean; reason?: "capacity" | "not_found"; entry?: Entry } => {
      const currentWs = latestWorkspaceRef.current;
      const card = (currentWs.scratchpads ?? []).find((c) => c.id === id);
      if (!card) return { ok: false, reason: "not_found" };
      const explicitTitle = card.title?.trim() || "";
      const rawLines = card.content
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      if (!explicitTitle && rawLines.length === 0) {
        return { ok: false, reason: "not_found" };
      }

      const activeCount = currentWs.entries.filter(
        (e) =>
          (e.source === "focus-active" || e.focusBucket === "x-active") &&
          !e.completed,
      ).length;
      if (activeCount >= currentWs.settings.xActiveLimit && !swapOutEntryId) {
        pushToast(
          `X-Active is at ${currentWs.settings.xActiveLimit}-task capacity — choose one to swap`,
          "neutral",
        );
        return { ok: false, reason: "capacity" };
      }

      const stripCheckPrefix = (s: string) =>
        s.replace(/^-\s*\[[ xX]?\]\s*/, "").trim();
      const titleSource =
        explicitTitle.slice(0, 120) ||
        stripCheckPrefix(rawLines[0] || "").slice(0, 120) ||
        "Scratchpad Task";
      const parsed = parseNlpInput(
        titleSource,
        getTodayKey(),
        currentWs.settings.timeFormat,
      );
      const bodyLines = explicitTitle ? rawLines : rawLines.slice(1);
      const htmlContent = scratchpadBodyToHtml(bodyLines);
      const mergedTags = Array.from(
        new Set([
          ...parsed.tags,
          ...(card.labels ?? []).map((l) => l.trim()).filter(Boolean),
        ]),
      );
      const nowIso = new Date().toISOString();
      const xEntry = prepareEntryForState(
        {
          id: uid("ent"),
          type: "task",
          title: parsed.cleanTitle || titleSource,
          content: htmlContent,
          createdAt: nowIso,
          updatedAt: nowIso,
          scheduledAt: parsed.scheduledAt,
          completedAt: null,
          endAt: parsed.endAt,
          completed: false,
          focusBucket: "x-active",
          source: "focus-active",
          tags: mergedTags,
          listIds: [],
        },
        true,
      );

      mutateWorkspace((prev) => ({
        ...prev,
        entries: [
          xEntry,
          ...prev.entries.map((e) =>
            swapOutEntryId && e.id === swapOutEntryId
              ? {
                  ...e,
                  focusBucket: null,
                  source: "timeline" as const,
                  tabId: null,
                  updatedAt: nowIso,
                }
              : e,
          ),
        ],
        scratchpads: (prev.scratchpads ?? []).filter((c) => c.id !== id),
      }));
      pushToast(
        swapOutEntryId
          ? "Swapped sticky note into X-Active"
          : "Promoted sticky note to X-Active",
        "success",
      );
      return { ok: true, entry: xEntry };
    },
    [mutateWorkspace, pushToast],
  );

  // Custom Focus Tabs actions
  const addCustomTab = useCallback(
    (name: string, color: string): CustomFocusTab => {
      const nowIso = new Date().toISOString();
      const tab: CustomFocusTab = {
        id: uid("ftab"),
        name: name.trim() || "Focus Tab",
        color,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      mutateWorkspace((prev) => ({
        ...prev,
        customTabs: [...(prev.customTabs ?? []), tab],
      }));
      pushToast(`Tab "${tab.name}" created`, "success");
      return tab;
    },
    [mutateWorkspace, pushToast],
  );

  const updateCustomTab = useCallback(
    (id: string, patch: Partial<CustomFocusTab>) => {
      const nowIso = new Date().toISOString();
      mutateWorkspace((prev) => ({
        ...prev,
        customTabs: (prev.customTabs ?? []).map((t) =>
          t.id === id ? { ...t, ...patch, updatedAt: nowIso } : t,
        ),
      }));
    },
    [mutateWorkspace],
  );

  const deleteCustomTab = useCallback(
    (id: string) => {
      const doomedIds: string[] = [];
      mutateWorkspace((prev) => {
        for (const e of prev.entries) {
          if (e.tabId === id) doomedIds.push(e.id);
        }
        return {
          ...prev,
          customTabs: (prev.customTabs ?? []).filter((t) => t.id !== id),
          entries: prev.entries.filter((e) => e.tabId !== id),
        };
      });
      if (doomedIds.length > 0) {
        queueMicrotask(() => {
          for (const did of doomedIds) deleteCachedNoteBody(did);
          void noteBodiesDb.deleteBodies(doomedIds);
        });
      }
      pushToast("Custom tab and its tasks deleted");
    },
    [mutateWorkspace, pushToast],
  );

  // Notes & Notebooks actions
  const addNotePage = useCallback(
    (options?: {
      title?: string;
      content?: string;
      notebookId?: string | null;
      parentId?: string | null;
      icon?: string;
      coverPreset?: string | null;
      noteStatus?: NoteStatus;
      tags?: string[];
      pinned?: boolean;
      favorite?: boolean;
      syncToTimeline?: boolean;
      scheduledAt?: string | null;
      bookLink?: BookNoteLink | null;
      listItemLinks?: ListItemNoteLink[];
    }): Entry => {
      const nowIso = new Date().toISOString();
      const note = prepareEntryForState(
        {
          id: uid("ent"),
          type: "note",
          title: options?.title ?? "Untitled Note",
          content: options?.content ?? "",
          createdAt: nowIso,
          updatedAt: nowIso,
          scheduledAt: options?.scheduledAt ?? null,
          completedAt: null,
          endAt: null,
          completed: false,
          focusBucket: null,
          tags: options?.tags ?? [],
          pinned: options?.pinned ?? false,
          parentId: options?.parentId ?? null,
          notebookId: options?.notebookId ?? null,
          icon: options?.icon ?? "📝",
          coverPreset: options?.coverPreset ?? null,
          noteStatus: options?.noteStatus ?? "draft",
          favorite: options?.favorite ?? false,
          archived: false,
          syncToTimeline:
            options?.syncToTimeline ?? Boolean(options?.scheduledAt),
          editorWidth: "normal",
          editorFont: "sans",
          bookLink: options?.bookLink ?? null,
          listItemLinks: options?.listItemLinks
            ? normalizeListItemNoteLinks(options.listItemLinks)
            : undefined,
        },
        true,
      );
      mutateWorkspace((prev) => ({
        ...prev,
        entries: [note, ...prev.entries],
      }));
      return note;
    },
    [mutateWorkspace],
  );

  const duplicateNotePage = useCallback(
    (id: string): Entry | null => {
      const orig = latestWorkspaceRef.current.entries.find(
        (e) => e.id === id && e.type === "note",
      );
      if (!orig) return null;
      const nowIso = new Date().toISOString();
      const copy: Entry = {
        ...orig,
        id: uid("ent"),
        title: orig.title ? `${orig.title} (Copy)` : "Untitled Note (Copy)",
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      mutateWorkspace((prev) => ({
        ...prev,
        entries: [copy, ...prev.entries],
      }));
      if (orig.bodyExternalized) {
        void resolveEntryContent(orig).then((html) => {
          if (html) void saveNoteBody(copy.id, html, nowIso, true);
        });
      }
      pushToast("Note duplicated", "success");
      return copy;
    },
    [mutateWorkspace, pushToast],
  );

  const deleteNotePage = useCallback(
    (id: string, childMode: "promote" | "cascade" = "cascade") => {
      if (childMode === "cascade") {
        deleteEntry(id);
        pushToast("Note deleted");
        return;
      }
      const nowIso = new Date().toISOString();
      mutateWorkspace((prev) => {
        const target = prev.entries.find((e) => e.id === id);
        const fallbackParentId = target?.parentId ?? null;
        return {
          ...prev,
          entries: prev.entries
            .filter((e) => e.id !== id)
            .map((e) =>
              e.parentId === id
                ? { ...e, parentId: fallbackParentId, updatedAt: nowIso }
                : e,
            ),
        };
      });
      deleteCachedNoteBody(id);
      void noteBodiesDb.deleteBody(id);
      pushToast("Note deleted · Sub-pages promoted up", "success");
    },
    [deleteEntry, mutateWorkspace, pushToast],
  );

  const archiveNotePage = useCallback(
    (
      id: string,
      archived: boolean,
      childMode: "promote" | "cascade" = "promote",
    ) => {
      const nowIso = new Date().toISOString();
      mutateWorkspace((prev) => {
        const target = prev.entries.find((e) => e.id === id);
        const fallbackParentId = target?.parentId ?? null;

        const branchIds = new Set<string>([id]);
        if (childMode === "cascade") {
          let added = true;
          while (added) {
            added = false;
            for (const e of prev.entries) {
              if (
                e.parentId &&
                branchIds.has(e.parentId) &&
                !branchIds.has(e.id)
              ) {
                branchIds.add(e.id);
                added = true;
              }
            }
          }
        }

        return {
          ...prev,
          entries: prev.entries.map((e) => {
            if (branchIds.has(e.id)) {
              return {
                ...e,
                archived,
                noteStatus: archived
                  ? "archived"
                  : e.noteStatus === "archived"
                    ? "active"
                    : (e.noteStatus ?? "active"),
                updatedAt: nowIso,
              };
            }
            if (archived && childMode === "promote" && e.parentId === id) {
              return {
                ...e,
                parentId: fallbackParentId,
                updatedAt: nowIso,
              };
            }
            return e;
          }),
        };
      });
      pushToast(
        archived
          ? childMode === "cascade"
            ? "Moved branch to Archive"
            : "Moved note to Archive"
          : "Restored from Archive",
      );
    },
    [mutateWorkspace, pushToast],
  );


  const addNoteNotebook = useCallback(
    (
      name: string,
      icon = "📓",
      parentId: string | null = null,
      color?: string,
    ): NoteNotebook => {
      const trimmed = name.trim() || "Untitled Notebook";
      const created: NoteNotebook = {
        id: uid("nb"),
        name: trimmed,
        icon,
        ...(color ? { color } : {}),
        parentId: parentId ?? null,
        createdAt: new Date().toISOString(),
      };
      mutateWorkspace((prev) => ({
        ...prev,
        noteNotebooks: [...(prev.noteNotebooks ?? []), created],
      }));
      pushToast(
        parentId
          ? `Sub-notebook "${trimmed}" created`
          : `Notebook "${trimmed}" created`,
        "success",
      );
      return created;
    },
    [mutateWorkspace, pushToast],
  );

  const updateNoteNotebook = useCallback(
    (id: string, patch: Partial<NoteNotebook>) => {
      mutateWorkspace((prev) => ({
        ...prev,
        noteNotebooks: (prev.noteNotebooks ?? []).map((nb) =>
          nb.id === id ? { ...nb, ...patch } : nb,
        ),
      }));
    },
    [mutateWorkspace],
  );

  const deleteNoteNotebook = useCallback(
    (id: string) => {
      const nowIso = new Date().toISOString();
      mutateWorkspace((prev) => {
        const currentNotebooks = prev.noteNotebooks ?? [];
        const target = currentNotebooks.find((nb) => nb.id === id);
        const fallbackParentId = target?.parentId ?? null;
        return {
          ...prev,
          noteNotebooks: currentNotebooks
            .filter((nb) => nb.id !== id)
            .map((nb) =>
              nb.parentId === id ? { ...nb, parentId: fallbackParentId } : nb,
            ),
          entries: prev.entries.map((e) =>
            e.type === "note" && e.notebookId === id
              ? { ...e, notebookId: fallbackParentId, updatedAt: nowIso }
              : e,
          ),
        };
      });
      pushToast("Notebook deleted (notes preserved)");
    },
    [mutateWorkspace, pushToast],
  );

  const reorderNoteNotebooks = useCallback(
    (draggedId: string, targetId: string, position: "before" | "after") => {
      if (!draggedId || !targetId || draggedId === targetId) return;
      mutateWorkspace((prev) => {
        const current = prev.noteNotebooks ?? [];
        const dragged = current.find((nb) => nb.id === draggedId);
        if (!dragged || !current.some((nb) => nb.id === targetId)) return prev;
        const remaining = current.filter((nb) => nb.id !== draggedId);
        const targetIdx = remaining.findIndex((nb) => nb.id === targetId);
        if (targetIdx === -1) return prev;
        const insertIdx = position === "before" ? targetIdx : targetIdx + 1;
        const nextNotebooks = [
          ...remaining.slice(0, insertIdx),
          dragged,
          ...remaining.slice(insertIdx),
        ];
        if (nextNotebooks.every((nb, idx) => nb.id === current[idx]?.id)) {
          return prev;
        }
        return {
          ...prev,
          noteNotebooks: nextNotebooks,
        };
      });
    },
    [mutateWorkspace],
  );

  const reorderNoteEntries = useCallback(
    (sortOrderById: Record<string, number>) => {
      if (Object.keys(sortOrderById).length === 0) return;
      mutateWorkspace((prev) => ({
        ...prev,
        entries: prev.entries.map((e) => {
          const nextOrder = sortOrderById[e.id];
          if (typeof nextOrder !== "number" || e.sortOrder === nextOrder) {
            return e;
          }
          return { ...e, sortOrder: nextOrder };
        }),
      }));
    },
    [mutateWorkspace],
  );

  const addNoteSpace = useCallback(
    (input: {
      name: string;
      description?: string;
      icon?: string;
      notebookIds?: string[];
      pinnedNoteIds?: string[];
      filterTags?: string[];
      filterStatuses?: NoteStatus[];
      defaultLayout?: NoteSpaceLayout;
      pagesPerCard?: number;
      showPinnedStrip?: boolean;
    }): NoteSpace => {
      const trimmed = input.name.trim() || "Untitled Space";
      const nowIso = new Date().toISOString();
      const created: NoteSpace = {
        id: uid("sp"),
        name: trimmed,
        description: input.description?.trim() || undefined,
        icon: input.icon || "LayoutGrid",
        notebookIds: Array.from(new Set(input.notebookIds ?? [])),
        pinnedNoteIds: Array.from(new Set(input.pinnedNoteIds ?? [])),
        filterTags: Array.from(new Set(input.filterTags ?? [])),
        filterStatuses: Array.from(new Set(input.filterStatuses ?? [])),
        defaultLayout: input.defaultLayout ?? "bento",
        pagesPerCard: input.pagesPerCard ?? 5,
        showPinnedStrip: input.showPinnedStrip ?? true,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      mutateWorkspace((prev) => ({
        ...prev,
        noteSpaces: [...(prev.noteSpaces ?? []), created],
      }));
      pushToast(`Space "${trimmed}" created`, "success");
      return created;
    },
    [mutateWorkspace, pushToast],
  );

  const updateNoteSpace = useCallback(
    (id: string, patch: Partial<NoteSpace>) => {
      const nowIso = new Date().toISOString();
      mutateWorkspace((prev) => ({
        ...prev,
        noteSpaces: (prev.noteSpaces ?? []).map((sp) =>
          sp.id === id ? { ...sp, ...patch, updatedAt: nowIso } : sp,
        ),
      }));
    },
    [mutateWorkspace],
  );

  const deleteNoteSpace = useCallback(
    (id: string) => {
      mutateWorkspace((prev) => ({
        ...prev,
        noteSpaces: (prev.noteSpaces ?? []).filter((sp) => sp.id !== id),
      }));
      pushToast("Space deleted (notebooks and notes preserved)");
    },
    [mutateWorkspace, pushToast],
  );

  const reorderNoteSpaces = useCallback(
    (draggedId: string, targetId: string, position: "before" | "after") => {
      if (!draggedId || !targetId || draggedId === targetId) return;
      mutateWorkspace((prev) => {
        const current = prev.noteSpaces ?? [];
        const dragged = current.find((sp) => sp.id === draggedId);
        if (!dragged || !current.some((sp) => sp.id === targetId)) return prev;
        const remaining = current.filter((sp) => sp.id !== draggedId);
        const targetIdx = remaining.findIndex((sp) => sp.id === targetId);
        if (targetIdx === -1) return prev;
        const insertIdx = position === "before" ? targetIdx : targetIdx + 1;
        const nextSpaces = [
          ...remaining.slice(0, insertIdx),
          dragged,
          ...remaining.slice(insertIdx),
        ];
        if (nextSpaces.every((sp, idx) => sp.id === current[idx]?.id)) {
          return prev;
        }
        return {
          ...prev,
          noteSpaces: nextSpaces,
        };
      });
    },
    [mutateWorkspace],
  );

  const addItemToNoteSpace = useCallback(
    (
      spaceId: string,
      item: { notebookId?: string; noteId?: string | string[] },
    ) => {
      const noteIdsToAdd = item.noteId
        ? Array.isArray(item.noteId)
          ? item.noteId
          : [item.noteId]
        : [];
      if (!item.notebookId && noteIdsToAdd.length === 0) return;

      let targetSpaceName = "";
      let didChange = false;
      const nowIso = new Date().toISOString();

      mutateWorkspace((prev) => {
        const spaces = prev.noteSpaces ?? [];
        const target = spaces.find((sp) => sp.id === spaceId);
        if (!target) return prev;
        targetSpaceName = target.name;

        const nextNotebookIds = item.notebookId
          ? Array.from(new Set([...(target.notebookIds ?? []), item.notebookId]))
          : target.notebookIds ?? [];
        const nextPinnedIds =
          noteIdsToAdd.length > 0
            ? Array.from(new Set([...(target.pinnedNoteIds ?? []), ...noteIdsToAdd]))
            : target.pinnedNoteIds ?? [];

        if (
          nextNotebookIds.length === (target.notebookIds ?? []).length &&
          nextPinnedIds.length === (target.pinnedNoteIds ?? []).length
        ) {
          return prev;
        }

        didChange = true;
        return {
          ...prev,
          noteSpaces: spaces.map((sp) =>
            sp.id === spaceId
              ? {
                  ...sp,
                  notebookIds: nextNotebookIds,
                  pinnedNoteIds: nextPinnedIds,
                  updatedAt: nowIso,
                }
              : sp,
          ),
        };
      });

      if (didChange && targetSpaceName) {
        if (item.notebookId) {
          pushToast(`Added notebook to "${targetSpaceName}"`, "success");
        } else {
          pushToast(
            noteIdsToAdd.length > 1
              ? `Pinned ${noteIdsToAdd.length} pages to "${targetSpaceName}"`
              : `Pinned page to "${targetSpaceName}"`,
            "success",
          );
        }
      } else if (targetSpaceName) {
        pushToast(`Already in "${targetSpaceName}"`, "neutral");
      }
    },
    [mutateWorkspace, pushToast],
  );

  // ========================================================================
  // AI Vault CRUD & Bidirectional Links
  // ========================================================================

  const addAiChat = useCallback(
    (
      draft: Omit<AiChatRecord, "id" | "createdAt" | "updatedAt"> & {
        id?: string;
      },
    ): AiChatRecord => {
      const nowIso = new Date().toISOString();
      const created: AiChatRecord = {
        ...draft,
        id: draft.id || uid("aichat"),
        title: (draft.title || "").trim() || "Untitled AI Chat",
        tags: Array.isArray(draft.tags) ? draft.tags : [],
        linkedNoteIds: Array.isArray(draft.linkedNoteIds)
          ? draft.linkedNoteIds
          : [],
        linkedBookIds: Array.isArray(draft.linkedBookIds)
          ? draft.linkedBookIds
          : [],
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      mutateWorkspace((prev) => ({
        ...prev,
        aiChats: [created, ...(prev.aiChats ?? [])],
      }));
      return created;
    },
    [mutateWorkspace],
  );

  const updateAiChat = useCallback(
    (id: string, patch: Partial<AiChatRecord>) => {
      const nowIso = new Date().toISOString();
      mutateWorkspace((prev) => ({
        ...prev,
        aiChats: (prev.aiChats ?? []).map((c) =>
          c.id === id ? { ...c, ...patch, updatedAt: nowIso } : c,
        ),
      }));
    },
    [mutateWorkspace],
  );

  const bulkUpdateAiChats = useCallback(
    (chatIds: string[], patch: Partial<AiChatRecord>) => {
      if (chatIds.length === 0) return;
      const idSet = new Set(chatIds);
      const nowIso = new Date().toISOString();
      mutateWorkspace((prev) => ({
        ...prev,
        aiChats: (prev.aiChats ?? []).map((c) =>
          idSet.has(c.id) ? { ...c, ...patch, updatedAt: nowIso } : c,
        ),
      }));
    },
    [mutateWorkspace],
  );

  const reorderAiChats = useCallback(
    (sortOrderById: Record<string, number>) => {
      if (Object.keys(sortOrderById).length === 0) return;
      mutateWorkspace((prev) => ({
        ...prev,
        aiChats: (prev.aiChats ?? []).map((c) => {
          const nextOrder = sortOrderById[c.id];
          if (typeof nextOrder !== "number" || c.sortOrder === nextOrder) {
            return c;
          }
          return { ...c, sortOrder: nextOrder };
        }),
      }));
    },
    [mutateWorkspace],
  );

  const deleteAiChat = useCallback(
    (id: string) => {
      mutateWorkspace((prev) => ({
        ...prev,
        aiChats: (prev.aiChats ?? []).filter((c) => c.id !== id),
      }));
      void aiVaultDb.deleteBody(id);
      pushToast("AI chat deleted");
    },
    [mutateWorkspace, pushToast],
  );

  const addAiChatFolder = useCallback(
    (
      name: string,
      parentId: string | null = null,
      icon = "Folder",
    ): AiChatFolder => {
      const trimmed = name.trim() || "New Folder";
      const created: AiChatFolder = {
        id: uid("aifolder"),
        name: trimmed,
        parentId: parentId || null,
        icon,
        createdAt: new Date().toISOString(),
      };
      mutateWorkspace((prev) => {
        const existing = prev.aiChatFolders ?? [];
        const siblings = existing.filter(
          (f) => (f.parentId ?? null) === (parentId ?? null),
        );
        const hasCustomOrder = siblings.some(
          (f) => typeof f.sortOrder === "number",
        );
        const nextFolder = hasCustomOrder
          ? {
              ...created,
              sortOrder:
                siblings.reduce(
                  (max, f) =>
                    typeof f.sortOrder === "number" && f.sortOrder > max
                      ? f.sortOrder
                      : max,
                  -1,
                ) + 1,
            }
          : created;
        return {
          ...prev,
          aiChatFolders: [...existing, nextFolder],
        };
      });
      pushToast(`Folder "${trimmed}" created`, "success");
      return created;
    },
    [mutateWorkspace, pushToast],
  );

  const updateAiChatFolder = useCallback(
    (id: string, patch: Partial<AiChatFolder>) => {
      mutateWorkspace((prev) => ({
        ...prev,
        aiChatFolders: (prev.aiChatFolders ?? []).map((f) =>
          f.id === id ? { ...f, ...patch } : f,
        ),
      }));
    },
    [mutateWorkspace],
  );

  const deleteAiChatFolder = useCallback(
    (id: string) => {
      mutateWorkspace((prev) => {
        const currentFolders = prev.aiChatFolders ?? [];
        const doomed = currentFolders.find((f) => f.id === id);
        if (!doomed) return prev;
        const nextParentId = doomed.parentId ?? null;
        return {
          ...prev,
          aiChatFolders: currentFolders
            .filter((f) => f.id !== id)
            .map((f) =>
              f.parentId === id ? { ...f, parentId: nextParentId } : f,
            ),
          aiChats: (prev.aiChats ?? []).map((c) =>
            c.folderId === id ? { ...c, folderId: nextParentId } : c,
          ),
        };
      });
      pushToast("Folder deleted (chats moved up)");
    },
    [mutateWorkspace, pushToast],
  );

  const reorderAiChatFolders = useCallback(
    (
      draggedId: string,
      targetId: string,
      position: "before" | "after" | "inside",
    ) => {
      if (!draggedId || !targetId || draggedId === targetId) return;
      mutateWorkspace((prev) => {
        const existing = prev.aiChatFolders ?? [];
        const dragged = existing.find((f) => f.id === draggedId);
        const target = existing.find((f) => f.id === targetId);
        if (!dragged || !target) return prev;

        // Guard against dropping a folder into its own descendant
        if (position === "inside") {
          let cursor: string | null = target.parentId ?? null;
          const seen = new Set<string>([target.id]);
          while (cursor) {
            if (cursor === draggedId) return prev;
            if (seen.has(cursor)) break;
            seen.add(cursor);
            cursor =
              existing.find((f) => f.id === cursor)?.parentId ?? null;
          }
        }

        const newParentId =
          position === "inside" ? target.id : (target.parentId ?? null);

        const sortSibling = (a: AiChatFolder, b: AiChatFolder) => {
          const ao =
            typeof a.sortOrder === "number" ? a.sortOrder : Number.MAX_SAFE_INTEGER;
          const bo =
            typeof b.sortOrder === "number" ? b.sortOrder : Number.MAX_SAFE_INTEGER;
          if (ao !== bo) return ao - bo;
          return a.name.localeCompare(b.name);
        };

        const destSiblings = existing
          .filter(
            (f) =>
              f.id !== draggedId && (f.parentId ?? null) === newParentId,
          )
          .sort(sortSibling);

        if (position === "inside") {
          destSiblings.push({ ...dragged, parentId: newParentId });
        } else {
          const targetIdx = destSiblings.findIndex((f) => f.id === targetId);
          if (targetIdx === -1) return prev;
          const insertIdx = position === "before" ? targetIdx : targetIdx + 1;
          destSiblings.splice(insertIdx, 0, {
            ...dragged,
            parentId: newParentId,
          });
        }

        const orderById = new Map<string, { parentId: string | null; sortOrder: number }>();
        destSiblings.forEach((f, idx) => {
          orderById.set(f.id, { parentId: newParentId, sortOrder: idx });
        });

        return {
          ...prev,
          aiChatFolders: existing.map((f) => {
            const update = orderById.get(f.id);
            return update
              ? { ...f, parentId: update.parentId, sortOrder: update.sortOrder }
              : f;
          }),
        };
      });
    },
    [mutateWorkspace],
  );

  const toggleAiChatNoteLink = useCallback(
    (chatId: string, noteId: string) => {
      const nowIso = new Date().toISOString();
      mutateWorkspace((prev) => ({
        ...prev,
        aiChats: (prev.aiChats ?? []).map((c) => {
          if (c.id !== chatId) return c;
          const current = Array.isArray(c.linkedNoteIds) ? c.linkedNoteIds : [];
          const exists = current.includes(noteId);
          return {
            ...c,
            linkedNoteIds: exists
              ? current.filter((id) => id !== noteId)
              : [...current, noteId],
            updatedAt: nowIso,
          };
        }),
      }));
    },
    [mutateWorkspace],
  );

  const toggleAiChatBookLink = useCallback(
    (chatId: string, bookId: string) => {
      const nowIso = new Date().toISOString();
      mutateWorkspace((prev) => ({
        ...prev,
        aiChats: (prev.aiChats ?? []).map((c) => {
          if (c.id !== chatId) return c;
          const current = Array.isArray(c.linkedBookIds) ? c.linkedBookIds : [];
          const exists = current.includes(bookId);
          return {
            ...c,
            linkedBookIds: exists
              ? current.filter((id) => id !== bookId)
              : [...current, bookId],
            updatedAt: nowIso,
          };
        }),
      }));
    },
    [mutateWorkspace],
  );

  // Habits
  const addHabit = useCallback(
    (habit: Omit<Habit, "id" | "createdAt" | "completions">): Habit => {
      const nowIso = new Date().toISOString();
      const newHabit: Habit = {
        ...habit,
        id: uid("hab"),
        createdAt: nowIso,
        updatedAt: nowIso,
        completions: {},
      };
      mutateWorkspace((prev) => ({
        ...prev,
        habits: [...prev.habits, newHabit],
      }));
      pushToast(`Habit "${habit.title}" created`, "success");
      return newHabit;
    },
    [mutateWorkspace, pushToast],
  );

  const updateHabit = useCallback(
    (id: string, patch: Partial<Habit>) => {
      const nowIso = new Date().toISOString();
      mutateWorkspace((prev) => ({
        ...prev,
        habits: prev.habits.map((h) =>
          h.id === id ? { ...h, ...patch, updatedAt: nowIso } : h,
        ),
      }));
    },
    [mutateWorkspace],
  );

  const deleteHabit = useCallback(
    (id: string) => {
      mutateWorkspace((prev) => ({
        ...prev,
        habits: prev.habits.filter((h) => h.id !== id),
        habitLogs: (prev.habitLogs ?? []).filter((hl) => hl.habitId !== id),
        entries: prev.entries.filter((e) => e.habitId !== id),
      }));
      pushToast("Habit deleted");
    },
    [mutateWorkspace, pushToast],
  );

  const setHabitDayStatus = useCallback(
    (
      habitId: string,
      dateKey: string,
      status: "empty" | "done" | "missed",
    ) => {
      const now = new Date();
      const nowIso = now.toISOString();
      const todayKey = getTodayKey();
      const logIso =
        dateKey === todayKey
          ? nowIso
          : buildDateAtTime(dateKey, now.getHours(), now.getMinutes());

      mutateWorkspace((prev) => {
        const habit = prev.habits.find((h) => h.id === habitId);
        if (!habit) return prev;

        const nextHabits = prev.habits.map((h) => {
          if (h.id !== habitId) return h;
          const nextCompletions = { ...h.completions };
          const nextMissed = { ...(h.missedDates ?? {}) };
          if (status === "done") {
            nextCompletions[dateKey] = true;
            delete nextMissed[dateKey];
          } else if (status === "missed") {
            delete nextCompletions[dateKey];
            nextMissed[dateKey] = true;
          } else {
            delete nextCompletions[dateKey];
            delete nextMissed[dateKey];
          }
          return {
            ...h,
            completions: nextCompletions,
            missedDates: nextMissed,
            updatedAt: nowIso,
          };
        });

        if (status !== "done") {
          // Missed or empty: remove matching HabitLog and linked Timeline entry so unchecked/missed habits stay removed from Timeline
          const logCreatedOnly =
            (prev.settings.logTimestampMode ?? "created-only") !== "full";
          return {
            ...prev,
            habits: nextHabits,
            habitLogs: (prev.habitLogs ?? []).filter(
              (hl) => !(hl.habitId === habitId && hl.dateKey === dateKey),
            ),
            entries: prev.entries.filter((e) => {
              if (e.habitId !== habitId) return true;
              if (e.habitDateKey) return e.habitDateKey !== dateKey;
              return getEntryDayKey(e, { logCreatedOnly }) !== dateKey;
            }),
          };
        }

        if (prev.settings.showCompletedHabitsOnTimeline === false) {
          return {
            ...prev,
            habits: nextHabits,
          };
        }

        const logCreatedOnly =
          (prev.settings.logTimestampMode ?? "created-only") !== "full";
        const alreadyHasEntry = prev.entries.some(
          (e) =>
            e.habitId === habitId &&
            (e.habitDateKey
              ? e.habitDateKey === dateKey
              : getEntryDayKey(e, { logCreatedOnly }) === dateKey),
        );
        if (alreadyHasEntry) {
          return {
            ...prev,
            habits: nextHabits,
          };
        }

        // Turning ON: create linked Timeline log entry + HabitLog record
        const entryId = uid("ent");
        const linkedEntry: Entry = {
          id: entryId,
          type: "log",
          title: `Completed habit: ${habit.title}`,
          content: "",
          createdAt: logIso,
          updatedAt: nowIso,
          scheduledAt: null,
          completedAt: logIso,
          endAt: null,
          completed: true,
          focusBucket: null,
          source: "habit",
          habitId,
          habitDateKey: dateKey,
          tags: ["habit"],
          listIds: [],
        };
        const habitLog: HabitLog = {
          id: uid("hlog"),
          habitId,
          dateKey,
          entryId,
          createdAt: nowIso,
          updatedAt: nowIso,
        };

        return {
          ...prev,
          habits: nextHabits,
          habitLogs: [habitLog, ...(prev.habitLogs ?? [])],
          entries: [linkedEntry, ...prev.entries],
        };
      });
    },
    [mutateWorkspace],
  );

  const toggleHabitCompletion = useCallback(
    (habitId: string, dateKey: string) => {
      const targetHabit = latestWorkspaceRef.current.habits.find(
        (h) => h.id === habitId,
      );
      if (!targetHabit) return;
      const wasDone = Boolean(targetHabit.completions[dateKey]);
      setHabitDayStatus(habitId, dateKey, wasDone ? "empty" : "done");
    },
    [setHabitDayStatus],
  );

  const cycleHabitDayStatus = useCallback(
    (habitId: string, dateKey: string) => {
      const targetHabit = latestWorkspaceRef.current.habits.find(
        (h) => h.id === habitId,
      );
      if (!targetHabit) return;
      const isDone = Boolean(targetHabit.completions[dateKey]);
      const isMissed = Boolean(targetHabit.missedDates?.[dateKey]);
      const nextStatus: "empty" | "done" | "missed" = isDone
        ? "missed"
        : isMissed
          ? "empty"
          : "done";
      setHabitDayStatus(habitId, dateKey, nextStatus);
    },
    [setHabitDayStatus],
  );

  const reorderHabits = useCallback(
    (draggedId: string, targetId: string, position: "before" | "after") => {
      if (!draggedId || !targetId || draggedId === targetId) return;
      mutateWorkspace((prev) => {
        const current = prev.habits ?? [];
        const dragged = current.find((h) => h.id === draggedId);
        if (!dragged || !current.some((h) => h.id === targetId)) return prev;
        const remaining = current.filter((h) => h.id !== draggedId);
        const targetIdx = remaining.findIndex((h) => h.id === targetId);
        if (targetIdx === -1) return prev;
        const insertIdx = position === "before" ? targetIdx : targetIdx + 1;
        const nextHabits = [
          ...remaining.slice(0, insertIdx),
          dragged,
          ...remaining.slice(insertIdx),
        ];
        if (nextHabits.every((h, idx) => h.id === current[idx]?.id)) {
          return prev;
        }
        return {
          ...prev,
          habits: nextHabits,
        };
      });
    },
    [mutateWorkspace],
  );

  // Lists
  const addList = useCallback(
    (
      title: string,
      icon: string,
      color = DEFAULT_LIST_COLOR,
      listType: ListCollectionType = "checklist",
      parentId: string | null = null,
    ): ListCollection => {
      const nowIso = new Date().toISOString();
      const validParentId =
        parentId && latestWorkspaceRef.current.lists.some((l) => l.id === parentId)
          ? parentId
          : null;
      const created: ListCollection = {
        id: uid("list"),
        title: title.trim() || "Untitled List",
        icon,
        color: color || DEFAULT_LIST_COLOR,
        listType: normalizeListCollectionType(listType),
        parentId: validParentId,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      mutateWorkspace((prev) => ({
        ...prev,
        lists: [...prev.lists, created],
      }));
      pushToast(
        validParentId
          ? `Created sublist "${created.title}"`
          : `Created list "${created.title}"`,
        "success",
      );
      return created;
    },
    [mutateWorkspace, pushToast],
  );

  const updateList = useCallback(
    (id: string, patch: Partial<ListCollection>) => {
      const nowIso = new Date().toISOString();
      mutateWorkspace((prev) => {
        const { byId } = buildListTreeIndex(prev.lists);
        const sanitizedPatch = { ...patch };
        if (sanitizedPatch.parentId !== undefined) {
          const nextParent = sanitizedPatch.parentId || null;
          if (
            nextParent &&
            (!byId.has(nextParent) ||
              wouldCreateListCycle(id, nextParent, byId))
          ) {
            delete sanitizedPatch.parentId;
          } else {
            sanitizedPatch.parentId = nextParent;
          }
        }
        return {
          ...prev,
          lists: prev.lists.map((l) =>
            l.id === id ? { ...l, ...sanitizedPatch, updatedAt: nowIso } : l,
          ),
        };
      });
    },
    [mutateWorkspace],
  );

  const renameList = useCallback(
    (id: string, title: string, icon?: string) => {
      updateList(id, { title: title.trim() || undefined, icon });
    },
    [updateList],
  );

  const applyListItemDeletionToEntries = useCallback(
    (
      entries: Entry[],
      deletedItemIds: Set<string>,
      linkedNotesBehavior: "keep" | "delete",
      nowIso: string,
    ): Entry[] => {
      if (deletedItemIds.size === 0) return entries;

      if (linkedNotesBehavior === "delete") {
        const directDeletedNoteIds = new Set<string>();
        for (const e of entries) {
          if (e.type !== "note") continue;
          const links = e.listItemLinks || [];
          const touchesDeleted = links.some(
            (l) => l.listItemId && deletedItemIds.has(l.listItemId),
          );
          if (!touchesDeleted) continue;
          const hasSurvivingItem = links.some(
            (l) => l.listItemId && !deletedItemIds.has(l.listItemId),
          );
          const hasBookLink = Boolean(e.bookLink);
          if (!hasSurvivingItem && !hasBookLink) {
            directDeletedNoteIds.add(e.id);
          }
        }

        // Also cascade direct/nested sub-pages under deleted notes
        let added = true;
        while (added) {
          added = false;
          for (const e of entries) {
            if (
              e.type === "note" &&
              e.parentId &&
              directDeletedNoteIds.has(e.parentId) &&
              !directDeletedNoteIds.has(e.id)
            ) {
              directDeletedNoteIds.add(e.id);
              added = true;
            }
          }
        }

        return entries
          .filter((e) => !directDeletedNoteIds.has(e.id))
          .map((e) => {
            if (e.type !== "note" || !e.listItemLinks?.length) return e;
            const filtered = e.listItemLinks.filter(
              (l) => !(l.listItemId && deletedItemIds.has(l.listItemId)),
            );
            if (filtered.length === e.listItemLinks.length) return e;
            return {
              ...e,
              listItemLinks: filtered.length > 0 ? filtered : undefined,
              updatedAt: nowIso,
            };
          });
      }

      return entries.map((e) => {
        if (e.type !== "note" || !e.listItemLinks?.length) return e;
        let changed = false;
        const nextLinks = e.listItemLinks.map((l) => {
          if (l.listItemId && deletedItemIds.has(l.listItemId)) {
            changed = true;
            return {
              ...l,
              listItemId: null,
              itemRemoved: true,
            };
          }
          return l;
        });
        if (!changed) return e;
        return {
          ...e,
          listItemLinks: nextLinks,
          updatedAt: nowIso,
        };
      });
    },
    [],
  );

  const deleteList = useCallback(
    (
      id: string,
      moveItemsToListId?: string,
      linkedNotesBehavior: "keep" | "delete" = "keep",
    ) => {
      const nowIso = new Date().toISOString();
      let deletedIds: string[] = [];
      let movedItems = false;
      let deletedSublistCount = 0;

      mutateWorkspace((prev) => {
        const { childrenMap } = buildListTreeIndex(prev.lists);
        const subtreeIds = getDescendantListIds(id, childrenMap);
        const subtreeSet = new Set(subtreeIds);
        deletedSublistCount = Math.max(0, subtreeIds.length - 1);

        const targetMoveId =
          moveItemsToListId &&
          !subtreeSet.has(moveItemsToListId) &&
          prev.lists.some((l) => l.id === moveItemsToListId)
            ? moveItemsToListId
            : null;
        movedItems = Boolean(targetMoveId);

        if (!targetMoveId) {
          deletedIds = prev.listItems
            .filter((item) => subtreeSet.has(item.listId))
            .map((item) => item.id);
        }
        const deleteSet = new Set(deletedIds);
        const entriesWithoutListId = prev.entries.map((entry) =>
          entry.listIds && entry.listIds.some((lid) => subtreeSet.has(lid))
            ? {
                ...entry,
                listIds: entry.listIds.filter((lid) => !subtreeSet.has(lid)),
                updatedAt: nowIso,
              }
            : entry,
        );
        const finalEntries = targetMoveId
          ? entriesWithoutListId
          : applyListItemDeletionToEntries(
              entriesWithoutListId,
              deleteSet,
              linkedNotesBehavior,
              nowIso,
            );

        return {
          ...prev,
          lists: prev.lists.filter((l) => !subtreeSet.has(l.id)),
          listItems: targetMoveId
            ? prev.listItems.map((item) =>
                subtreeSet.has(item.listId)
                  ? { ...item, listId: targetMoveId, updatedAt: nowIso }
                  : item,
              )
            : prev.listItems.filter((item) => !subtreeSet.has(item.listId)),
          listSpaces: (prev.listSpaces ?? []).map((sp) => ({
            ...sp,
            listIds: (sp.listIds ?? []).filter((lid) => !subtreeSet.has(lid)),
            pinnedItemIds: deleteSet.size > 0
              ? (sp.pinnedItemIds ?? []).filter((iid) => !deleteSet.has(iid))
              : (sp.pinnedItemIds ?? []),
          })),
          entries: finalEntries,
        };
      });
      if (deletedIds.length > 0) {
        queueMicrotask(() => {
          removeListItemBookLinks(deletedIds);
          for (const did of deletedIds) deleteCachedListItemBody(did);
          void listItemBodiesDb.deleteBodies(deletedIds);
        });
      }
      pushToast(
        movedItems
          ? "Items moved and list deleted"
          : deletedSublistCount > 0
            ? "List and sublists deleted"
            : "List deleted",
      );
    },
    [mutateWorkspace, pushToast, applyListItemDeletionToEntries],
  );

  const addListItem = useCallback(
    (
      listId: string,
      rawText: string,
      status: ListItemStatus = "inbox",
    ): ListItem | null => {
      const trimmed = rawText.trim();
      if (!trimmed) return null;
      const targetList = latestWorkspaceRef.current.lists.find(
        (l) => l.id === listId,
      );
      const effectiveStatus: ListItemStatus = isReferenceList(targetList)
        ? "evergreen"
        : status;
      const { url, strippedText, fallbackTitle } =
        extractUrlFromListInput(trimmed);
      const parsed = parseNlpInput(
        url ? strippedText : trimmed,
        getTodayKey(),
        latestWorkspaceRef.current.settings.timeFormat,
      );
      const finalTitle =
        (parsed.cleanTitle || "").trim() || fallbackTitle || trimmed;
      const nowIso = new Date().toISOString();
      const item: ListItem = {
        id: uid("li"),
        listId,
        title: finalTitle,
        provider: "",
        topics: [],
        status: effectiveStatus,
        tags: parsed.tags,
        content: "",
        url: url ?? undefined,
        scheduledAt: parsed.scheduledAt,
        completedAt: effectiveStatus === "done" ? nowIso : null,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      mutateWorkspace((prev) => ({
        ...prev,
        listItems: [item, ...prev.listItems],
      }));
      return item;
    },
    [mutateWorkspace],
  );

  const batchMutateListTaxonomy = useCallback(
    (
      kind: "tags" | "topics" | "provider" | "platform",
      action: "rename" | "merge" | "remove",
      sourceValue: string,
      targetValue?: string,
    ): number => {
      const sourceLower = sourceValue.trim().toLowerCase();
      const nextClean = (targetValue ?? "").trim();
      const isAssignAction = action === "rename" || action === "merge";
      if (!sourceLower) return 0;
      if (isAssignAction && !nextClean) return 0;

      let touched = 0;
      const nowIso = new Date().toISOString();
      mutateWorkspace((prev) => ({
        ...prev,
        listItems: prev.listItems.map((item) => {
          if (kind === "provider") {
            const current = (item.provider ?? item.subtitle ?? "").trim();
            if (current.toLowerCase() !== sourceLower) return item;
            touched += 1;
            return {
              ...item,
              provider: isAssignAction ? nextClean : "",
              subtitle: undefined,
              updatedAt: nowIso,
            };
          }
          if (kind === "platform") {
            const current = (item.platform ?? "").trim();
            if (current.toLowerCase() !== sourceLower) return item;
            touched += 1;
            return {
              ...item,
              platform: isAssignAction ? nextClean : "",
              updatedAt: nowIso,
            };
          }

          const arr = Array.isArray(item[kind]) ? (item[kind] as string[]) : [];
          if (!arr.some((v) => v.trim().toLowerCase() === sourceLower)) {
            return item;
          }
          touched += 1;
          const seen = new Set<string>();
          const nextArr: string[] = [];
          for (const raw of arr) {
            const trimmed = raw.trim();
            if (!trimmed) continue;
            const lower = trimmed.toLowerCase();
            if (lower === sourceLower) {
              if (isAssignAction) {
                const targetLower = nextClean.toLowerCase();
                if (!seen.has(targetLower)) {
                  seen.add(targetLower);
                  nextArr.push(nextClean);
                }
              }
              continue;
            }
            if (!seen.has(lower)) {
              seen.add(lower);
              nextArr.push(trimmed);
            }
          }
          return {
            ...item,
            [kind]: nextArr,
            updatedAt: nowIso,
          };
        }),
      }));
      return touched;
    },
    [mutateWorkspace],
  );

  const updateListItem = useCallback(
    (id: string, patch: Partial<ListItem>) => {
      const nowIso = new Date().toISOString();
      mutateWorkspace((prev) => ({
        ...prev,
        listItems: prev.listItems.map((item) => {
          if (item.id !== id) return item;
          const targetListId = patch.listId ?? item.listId;
          const movingIntoReference =
            patch.listId !== undefined &&
            patch.listId !== item.listId &&
            prev.lists.find((l) => l.id === targetListId)?.listType ===
              "reference";
          const effectivePatch: Partial<ListItem> = movingIntoReference
            ? { ...patch, status: "evergreen" }
            : patch;
          let completedAt = item.completedAt ?? null;
          if (effectivePatch.completedAt !== undefined) {
            completedAt = effectivePatch.completedAt;
          } else if (effectivePatch.status === "done" && item.status !== "done") {
            completedAt = nowIso;
          } else if (effectivePatch.status && effectivePatch.status !== "done") {
            completedAt = null;
          }
          if (effectivePatch.content === undefined) {
            return { ...item, ...effectivePatch, completedAt, updatedAt: nowIso };
          }
          const incomingHtml = effectivePatch.content ?? "";
          if (shouldExternalizeListItemBody(incomingHtml)) {
            const derived = computeListItemDerivedFields(incomingHtml);
            void saveListItemBody(id, incomingHtml, nowIso, true);
            return {
              ...item,
              ...effectivePatch,
              content: "",
              bodyExternalized: true,
              contentPreview: derived.contentPreview,
              wordCount: derived.wordCount,
              completedAt,
              updatedAt: nowIso,
            };
          }
          if (item.bodyExternalized) {
            void listItemBodiesDb.deleteBody(id);
            deleteCachedListItemBody(id);
          }
          return {
            ...item,
            ...patch,
            content: "",
            bodyExternalized: false,
            contentPreview: "",
            wordCount: 0,
            completedAt,
            updatedAt: nowIso,
          };
        }),
      }));
    },
    [mutateWorkspace],
  );

  const reorderLists = useCallback(
    (
      draggedId: string,
      targetId: string,
      position: "before" | "after" | "inside",
    ) => {
      if (!draggedId || !targetId || draggedId === targetId) return;
      const nowIso = new Date().toISOString();
      mutateWorkspace((prev) => {
        const current = prev.lists ?? [];
        const { byId } = buildListTreeIndex(current);
        const dragged = byId.get(draggedId);
        const target = byId.get(targetId);
        if (!dragged || !target) return prev;

        const nextParentId =
          position === "inside" ? target.id : (target.parentId ?? null);

        if (
          nextParentId &&
          wouldCreateListCycle(draggedId, nextParentId, byId)
        ) {
          return prev;
        }

        const updatedDragged: ListCollection =
          (dragged.parentId ?? null) === nextParentId
            ? dragged
            : { ...dragged, parentId: nextParentId, updatedAt: nowIso };

        if (position === "inside") {
          const nextLists = current.map((l) =>
            l.id === draggedId ? updatedDragged : l,
          );
          return {
            ...prev,
            lists: nextLists,
          };
        }

        const remaining = current.filter((l) => l.id !== draggedId);
        const targetIdx = remaining.findIndex((l) => l.id === targetId);
        if (targetIdx === -1) return prev;
        const insertIdx = position === "before" ? targetIdx : targetIdx + 1;
        const nextLists = [
          ...remaining.slice(0, insertIdx),
          updatedDragged,
          ...remaining.slice(insertIdx),
        ];
        if (
          (dragged.parentId ?? null) === nextParentId &&
          nextLists.every((l, idx) => l.id === current[idx]?.id)
        ) {
          return prev;
        }
        return {
          ...prev,
          lists: nextLists,
        };
      });
    },
    [mutateWorkspace],
  );

  const reorderSublistSiblings = useCallback(
    (orderedIds: string[]) => {
      if (orderedIds.length < 2) return;
      mutateWorkspace((prev) => {
        const current = prev.lists ?? [];
        const idSet = new Set(orderedIds);
        const presentOrdered = orderedIds
          .map((id) => current.find((l) => l.id === id))
          .filter((l): l is ListCollection => Boolean(l));
        if (presentOrdered.length < 2) return prev;
        let cursor = 0;
        const nextLists = current.map((l) => {
          if (!idSet.has(l.id)) return l;
          return presentOrdered[cursor++] ?? l;
        });
        if (nextLists.every((l, idx) => l.id === current[idx]?.id)) {
          return prev;
        }
        return {
          ...prev,
          lists: nextLists,
        };
      });
    },
    [mutateWorkspace],
  );

  const updateListGroupPrefs = useCallback(
    (
      scopeKey: string,
      updater: (prev: ListsScopeGroupPrefs) => ListsScopeGroupPrefs,
    ) => {
      mutateWorkspace((prev) => {
        const existingMap = prev.listGroupPrefs ?? {};
        const prevScope = existingMap[scopeKey] ?? {};
        const nextScope = updater(prevScope);
        return {
          ...prev,
          listGroupPrefs: {
            ...existingMap,
            [scopeKey]: nextScope,
          },
        };
      });
    },
    [mutateWorkspace],
  );

  const reorderListItems = useCallback(
    (
      sortOrderById: Record<string, number>,
      statusPatch?: { id: string; status: ListItemStatus },
    ) => {
      if (Object.keys(sortOrderById).length === 0 && !statusPatch) return;
      const nowIso = new Date().toISOString();
      mutateWorkspace((prev) => ({
        ...prev,
        listItems: prev.listItems.map((item) => {
          const nextOrder = sortOrderById[item.id];
          const isStatusTarget =
            statusPatch &&
            statusPatch.id === item.id &&
            item.status !== statusPatch.status;
          if (typeof nextOrder !== "number" && !isStatusTarget) return item;

          let nextItem = item;
          if (
            typeof nextOrder === "number" &&
            item.sortOrder !== nextOrder
          ) {
            nextItem = { ...nextItem, sortOrder: nextOrder };
          }
          if (isStatusTarget && statusPatch) {
            const completedAt =
              statusPatch.status === "done"
                ? nowIso
                : item.status === "done"
                  ? null
                  : (item.completedAt ?? null);
            nextItem = {
              ...nextItem,
              status: statusPatch.status,
              completedAt,
              updatedAt: nowIso,
            };
          }
          return nextItem;
        }),
      }));
    },
    [mutateWorkspace],
  );

  const deleteListItems = useCallback(
    (ids: string[], linkedNotesBehavior: "keep" | "delete" = "keep") => {
      const uniqueIds = Array.from(new Set(ids.filter(Boolean)));
      if (uniqueIds.length === 0) return;
      const deleteSet = new Set(uniqueIds);
      const nowIso = new Date().toISOString();
      removeListItemBookLinks(uniqueIds);
      void listCoverDb.deleteCovers(uniqueIds);
      for (const id of uniqueIds) deleteCachedListItemBody(id);
      void listItemBodiesDb.deleteBodies(uniqueIds);
      const deletedNoteIds: string[] = [];
      mutateWorkspace((prev) => {
        const nextEntries = applyListItemDeletionToEntries(
          prev.entries,
          deleteSet,
          linkedNotesBehavior,
          nowIso,
        );
        if (linkedNotesBehavior === "delete") {
          const nextEntrySet = new Set(nextEntries.map((e) => e.id));
          for (const e of prev.entries) {
            if (!nextEntrySet.has(e.id)) deletedNoteIds.push(e.id);
          }
        }
        return {
          ...prev,
          listItems: prev.listItems.filter((item) => !deleteSet.has(item.id)),
          listSpaces: (prev.listSpaces ?? []).map((sp) => ({
            ...sp,
            pinnedItemIds: (sp.pinnedItemIds ?? []).filter(
              (iid) => !deleteSet.has(iid),
            ),
          })),
          entries: nextEntries,
        };
      });
      if (deletedNoteIds.length > 0) {
        queueMicrotask(() => {
          for (const nid of deletedNoteIds) deleteCachedNoteBody(nid);
          void noteBodiesDb.deleteBodies(deletedNoteIds);
        });
      }
    },
    [mutateWorkspace, applyListItemDeletionToEntries],
  );

  const deleteListItem = useCallback(
    (id: string, linkedNotesBehavior: "keep" | "delete" = "keep") => {
      deleteListItems([id], linkedNotesBehavior);
    },
    [deleteListItems],
  );

  const linkNoteToListItem = useCallback(
    (noteId: string, itemId: string, quote?: string) => {
      if (!noteId || !itemId) return;
      const nowIso = new Date().toISOString();
      mutateWorkspace((prev) => {
        const item = prev.listItems.find((i) => i.id === itemId);
        if (!item) return prev;
        const parentList =
          prev.lists.find((l) => l.id === item.listId) ?? null;
        return {
          ...prev,
          entries: prev.entries.map((entry) => {
            if (entry.id !== noteId || entry.type !== "note") return entry;
            const currentLinks = normalizeListItemNoteLinks(
              entry.listItemLinks,
            );
            const existingIdx = currentLinks.findIndex(
              (l) => l.listItemId === itemId,
            );
            if (existingIdx !== -1) {
              if (quote === undefined) return entry;
              const updatedLinks = currentLinks.map((l, idx) =>
                idx === existingIdx
                  ? { ...l, quote: quote.trim() || undefined }
                  : l,
              );
              return {
                ...entry,
                listItemLinks: updatedLinks,
                updatedAt: nowIso,
              };
            }
            const nextLink = buildListItemNoteLink(item, parentList, quote);
            return {
              ...entry,
              listItemLinks: [...currentLinks, nextLink],
              updatedAt: nowIso,
            };
          }),
        };
      });
    },
    [mutateWorkspace],
  );

  const unlinkNoteFromListItem = useCallback(
    (noteId: string, itemId: string) => {
      if (!noteId || !itemId) return;
      const nowIso = new Date().toISOString();
      mutateWorkspace((prev) => ({
        ...prev,
        entries: prev.entries.map((entry) => {
          if (entry.id !== noteId || entry.type !== "note") return entry;
          const currentLinks = normalizeListItemNoteLinks(entry.listItemLinks);
          const nextLinks = currentLinks.filter(
            (l) => l.listItemId !== itemId,
          );
          if (nextLinks.length === currentLinks.length) return entry;
          return {
            ...entry,
            listItemLinks: nextLinks.length > 0 ? nextLinks : undefined,
            updatedAt: nowIso,
          };
        }),
      }));
    },
    [mutateWorkspace],
  );

  const updateNoteListItemLinkQuote = useCallback(
    (noteId: string, itemId: string, quote: string) => {
      if (!noteId || !itemId) return;
      const nowIso = new Date().toISOString();
      mutateWorkspace((prev) => ({
        ...prev,
        entries: prev.entries.map((entry) => {
          if (entry.id !== noteId || entry.type !== "note") return entry;
          const currentLinks = normalizeListItemNoteLinks(entry.listItemLinks);
          let changed = false;
          const nextLinks = currentLinks.map((l) => {
            if (l.listItemId !== itemId) return l;
            changed = true;
            return {
              ...l,
              quote: quote.trim() ? quote : undefined,
            };
          });
          if (!changed) return entry;
          return {
            ...entry,
            listItemLinks: nextLinks,
            updatedAt: nowIso,
          };
        }),
      }));
    },
    [mutateWorkspace],
  );

  const addListSpace = useCallback(
    (input: {
      name: string;
      description?: string;
      icon?: string;
      listIds?: string[];
      pinnedItemIds?: string[];
      filterTags?: string[];
      filterStatuses?: ListItemStatus[];
      defaultLayout?: ListSpaceLayout;
      itemsPerCard?: number;
      showPinnedStrip?: boolean;
    }): ListSpace => {
      const nowIso = new Date().toISOString();
      const trimmed = input.name.trim() || "Untitled Space";
      const created: ListSpace = {
        id: uid("lspace"),
        name: trimmed,
        description: input.description?.trim() || undefined,
        icon: input.icon || "LayoutGrid",
        listIds: Array.from(new Set(input.listIds ?? [])),
        pinnedItemIds: Array.from(new Set(input.pinnedItemIds ?? [])),
        filterTags: Array.from(new Set(input.filterTags ?? [])),
        filterStatuses: Array.from(new Set(input.filterStatuses ?? [])),
        defaultLayout: input.defaultLayout ?? "bento",
        itemsPerCard: input.itemsPerCard ?? 5,
        showPinnedStrip: input.showPinnedStrip ?? true,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      mutateWorkspace((prev) => ({
        ...prev,
        listSpaces: [...(prev.listSpaces ?? []), created],
      }));
      pushToast(`Space "${trimmed}" created`, "success");
      return created;
    },
    [mutateWorkspace, pushToast],
  );

  const updateListSpace = useCallback(
    (id: string, patch: Partial<ListSpace>) => {
      const nowIso = new Date().toISOString();
      mutateWorkspace((prev) => ({
        ...prev,
        listSpaces: (prev.listSpaces ?? []).map((sp) =>
          sp.id === id ? { ...sp, ...patch, updatedAt: nowIso } : sp,
        ),
      }));
    },
    [mutateWorkspace],
  );

  const deleteListSpace = useCallback(
    (id: string) => {
      mutateWorkspace((prev) => ({
        ...prev,
        listSpaces: (prev.listSpaces ?? []).filter((sp) => sp.id !== id),
      }));
      pushToast("Space deleted (lists and items preserved)");
    },
    [mutateWorkspace, pushToast],
  );

  const reorderListSpaces = useCallback(
    (draggedId: string, targetId: string, position: "before" | "after") => {
      if (!draggedId || !targetId || draggedId === targetId) return;
      mutateWorkspace((prev) => {
        const current = prev.listSpaces ?? [];
        const dragged = current.find((sp) => sp.id === draggedId);
        if (!dragged || !current.some((sp) => sp.id === targetId)) return prev;
        const remaining = current.filter((sp) => sp.id !== draggedId);
        const targetIdx = remaining.findIndex((sp) => sp.id === targetId);
        if (targetIdx === -1) return prev;
        const insertIdx = position === "before" ? targetIdx : targetIdx + 1;
        const nextSpaces = [
          ...remaining.slice(0, insertIdx),
          dragged,
          ...remaining.slice(insertIdx),
        ];
        if (nextSpaces.every((sp, idx) => sp.id === current[idx]?.id)) {
          return prev;
        }
        return {
          ...prev,
          listSpaces: nextSpaces,
        };
      });
    },
    [mutateWorkspace],
  );

  const addItemToListSpace = useCallback(
    (
      spaceId: string,
      item: { listId?: string; itemId?: string | string[] },
    ) => {
      const itemIdsToAdd = item.itemId
        ? Array.isArray(item.itemId)
          ? item.itemId
          : [item.itemId]
        : [];
      if (!item.listId && itemIdsToAdd.length === 0) return;

      let targetSpaceName = "";
      let didChange = false;
      const nowIso = new Date().toISOString();

      mutateWorkspace((prev) => {
        const spaces = prev.listSpaces ?? [];
        const target = spaces.find((sp) => sp.id === spaceId);
        if (!target) return prev;
        targetSpaceName = target.name;

        const nextListIds = item.listId
          ? Array.from(new Set([...(target.listIds ?? []), item.listId]))
          : target.listIds ?? [];
        const nextPinnedIds =
          itemIdsToAdd.length > 0
            ? Array.from(
                new Set([...(target.pinnedItemIds ?? []), ...itemIdsToAdd]),
              )
            : target.pinnedItemIds ?? [];

        if (
          nextListIds.length === (target.listIds ?? []).length &&
          nextPinnedIds.length === (target.pinnedItemIds ?? []).length
        ) {
          return prev;
        }

        didChange = true;
        return {
          ...prev,
          listSpaces: spaces.map((sp) =>
            sp.id === spaceId
              ? {
                  ...sp,
                  listIds: nextListIds,
                  pinnedItemIds: nextPinnedIds,
                  updatedAt: nowIso,
                }
              : sp,
          ),
        };
      });

      if (didChange && targetSpaceName) {
        if (item.listId) {
          pushToast(`Added list to "${targetSpaceName}"`, "success");
        } else {
          pushToast(
            itemIdsToAdd.length > 1
              ? `Pinned ${itemIdsToAdd.length} items to "${targetSpaceName}"`
              : `Pinned item to "${targetSpaceName}"`,
            "success",
          );
        }
      } else if (targetSpaceName) {
        pushToast(`Already in "${targetSpaceName}"`, "neutral");
      }
    },
    [mutateWorkspace, pushToast],
  );

  // Library Studio (Ebook Manager & Reader)
  const addBook = useCallback(
    (
      book: Omit<BookRecord, "id" | "addedAt"> & {
        id?: string;
        addedAt?: number;
      },
    ): BookRecord => {
      const bookId = book.id || uid("book");
      const created: BookRecord = {
        ...book,
        id: bookId,
        coverDataUrl: externalizeBookCoverSync(bookId, book.coverDataUrl),
        addedAt: book.addedAt ?? Date.now(),
      };
      mutateWorkspace((prev) => ({
        ...prev,
        books: [created, ...prev.books],
      }));
      return created;
    },
    [mutateWorkspace],
  );

  const updateBook = useCallback(
    (id: string, patch: Partial<BookRecord>) => {
      let nextPatch = patch;
      if ("coverDataUrl" in patch) {
        if (!patch.coverDataUrl) {
          deleteCachedBookCover(id);
          void bookCoverDb.deleteCover(id).catch(() => undefined);
        } else if (isDataImageUrl(patch.coverDataUrl)) {
          nextPatch = {
            ...patch,
            coverDataUrl: externalizeBookCoverSync(id, patch.coverDataUrl),
          };
        }
      }
      mutateWorkspace((prev) => ({
        ...prev,
        books: prev.books.map((b) =>
          b.id === id ? { ...b, ...nextPatch } : b,
        ),
      }));
    },
    [mutateWorkspace],
  );

  const deleteBooks = useCallback(
    async (
      ids: string[],
      linkedNotesBehavior: "keep" | "delete" = "keep",
    ): Promise<void> => {
      const uniqueIds = Array.from(new Set(ids.filter(Boolean)));
      if (uniqueIds.length === 0) return;
      const deleteSet = new Set(uniqueIds);
      const snapshotBooks = latestWorkspaceRef.current.books;
      const booksToDeleteRemote = snapshotBooks.filter((b) =>
        deleteSet.has(b.id),
      );
      const remainingAfterDelete = snapshotBooks.filter(
        (b) => !deleteSet.has(b.id),
      );

      for (const bid of uniqueIds) deleteCachedBookCover(bid);
      await Promise.all([
        libraryDb.deleteBooksData(uniqueIds),
        bookCoverDb.deleteCovers(uniqueIds).catch(() => undefined),
      ]);
      pruneBookVoicePreferences(uniqueIds);
      const nowIso = new Date().toISOString();
      const deletedLinkedNoteIds: string[] = [];
      mutateWorkspace((prev) => {
        const directDeletedNoteIds = new Set<string>();
        if (linkedNotesBehavior === "delete") {
          for (const e of prev.entries) {
            if (e.bookLink?.bookId && deleteSet.has(e.bookLink.bookId)) {
              directDeletedNoteIds.add(e.id);
            }
          }
        }
        const nextEntries =
          linkedNotesBehavior === "delete"
            ? prev.entries.filter((e) => {
                const doomed =
                  directDeletedNoteIds.has(e.id) ||
                  Boolean(e.parentId && directDeletedNoteIds.has(e.parentId));
                if (doomed) deletedLinkedNoteIds.push(e.id);
                return !doomed;
              })
            : prev.entries.map((e) => {
                if (e.bookLink?.bookId && deleteSet.has(e.bookLink.bookId)) {
                  return {
                    ...e,
                    bookLink: {
                      ...e.bookLink,
                      bookId: null,
                      bookRemoved: true,
                    },
                    updatedAt: nowIso,
                  };
                }
                return e;
              });

        const deletedBooks = prev.books.filter((b) => deleteSet.has(b.id));
        const remainingUris = new Set(
          prev.books
            .filter((b) => !deleteSet.has(b.id) && b.externalUri)
            .map((b) => b.externalUri!),
        );
        for (const b of deletedBooks) {
          if (b.externalUri && !remainingUris.has(b.externalUri)) {
            void releaseAndroidUri(b.externalUri);
          }
        }

        return {
          ...prev,
          books: prev.books.filter((b) => !deleteSet.has(b.id)),
          bookBookmarks: (prev.bookBookmarks ?? []).filter(
            (bm) => !deleteSet.has(bm.bookId),
          ),
          bookHighlights: (prev.bookHighlights ?? []).filter(
            (hl) => !deleteSet.has(hl.bookId),
          ),
          libraryViewFolders: (prev.libraryViewFolders ?? []).map((vf) => ({
            ...vf,
            bookIds: vf.bookIds.filter((bid) => !deleteSet.has(bid)),
          })),
          entries: nextEntries,
        };
      });
      if (deletedLinkedNoteIds.length > 0) {
        queueMicrotask(() => {
          for (const nid of deletedLinkedNoteIds) deleteCachedNoteBody(nid);
          void noteBodiesDb.deleteBodies(deletedLinkedNoteIds);
        });
      }
      pushToast(
        uniqueIds.length === 1
          ? "Book removed from Library"
          : `Removed ${uniqueIds.length} books from Library`,
      );

      const bookSyncCfg = loadBookSyncConfig();
      if (isBookSyncConfigured(bookSyncCfg) && booksToDeleteRemote.length > 0) {
        void deleteBooksFromR2(
          booksToDeleteRemote,
          remainingAfterDelete,
          bookSyncCfg,
        ).catch((err) => {
          pushToast(
            err instanceof Error
              ? `Cloud delete failed: ${err.message}`
              : "Failed to delete book from R2",
            "error",
          );
        });
      }
    },
    [mutateWorkspace, pushToast],
  );

  const offloadBooksLocalFiles = useCallback(
    async (ids: string[]): Promise<number> => {
      const uniqueIds = Array.from(new Set(ids.filter(Boolean)));
      if (uniqueIds.length === 0) return 0;

      const currentBooks = latestWorkspaceRef.current.books;
      const offloadTargets = currentBooks.filter(
        (b) =>
          uniqueIds.includes(b.id) &&
          !b.isBuiltInSample &&
          b.id !== "book-sample-pdf" &&
          b.id !== "book-sample-epub",
      );
      if (offloadTargets.length === 0) return 0;

      const offloadSet = new Set(offloadTargets.map((b) => b.id));
      await libraryDb.deleteOrphanBookFiles(Array.from(offloadSet));

      mutateWorkspace((prev) => {
        const remainingUris = new Set(
          prev.books
            .filter((b) => !offloadSet.has(b.id) && b.externalUri)
            .map((b) => b.externalUri!),
        );
        for (const b of prev.books) {
          if (
            offloadSet.has(b.id) &&
            b.externalUri &&
            !remainingUris.has(b.externalUri)
          ) {
            void releaseAndroidUri(b.externalUri);
          }
        }
        return {
          ...prev,
          books: prev.books.map((b) =>
            offloadSet.has(b.id)
              ? {
                  ...b,
                  storageMode: undefined,
                  externalUri: undefined,
                }
              : b,
          ),
        };
      });

      pushToast(
        offloadTargets.length === 1
          ? "Offloaded local copy — card & reading progress kept"
          : `Offloaded ${offloadTargets.length} local book files`,
        "success",
      );
      return offloadTargets.length;
    },
    [mutateWorkspace, pushToast],
  );

  const applyBookSyncPulledLibrary = useCallback(
    (snapshot: BookSyncSnapshotInput) => {
      const externalizedBooks = snapshot.books.map((b) =>
        isDataImageUrl(b.coverDataUrl)
          ? { ...b, coverDataUrl: externalizeBookCoverSync(b.id, b.coverDataUrl) }
          : b,
      );
      mutateWorkspace((prev) => {
        const nextFolders = applySyncedLibraryFolderOrder(
          snapshot.libraryFolders,
          prev.libraryFolderOrder,
        );
        const nextCategories = applySyncedLibraryCategoryOrder(
          snapshot.libraryCategories,
          prev.libraryCategoryOrder,
        );
        return {
          ...prev,
          books: externalizedBooks,
          libraryFolders: nextFolders,
          libraryCategories: nextCategories,
          libraryFolderOrder: extractLibraryFolderOrderMap(nextFolders),
          libraryCategoryOrder: extractLibraryCategoryOrderMap(nextCategories),
          libraryViewFolders: snapshot.libraryViewFolders,
          bookBookmarks: snapshot.bookBookmarks,
          bookHighlights: snapshot.bookHighlights,
        };
      });
    },
    [mutateWorkspace],
  );

  const deleteBook = useCallback(
    async (id: string): Promise<void> => {
      await deleteBooks([id], "keep");
    },
    [deleteBooks],
  );

  const updateLibraryState = useCallback(
    (
      updater: (prev: {
        books: BookRecord[];
        libraryFolders: LibraryFolder[];
        libraryCategories: LibraryCategory[];
        libraryViewFolders: LibraryViewFolder[];
        bookBookmarks: BookBookmark[];
        bookHighlights: BookHighlight[];
      }) => Partial<{
        books: BookRecord[];
        libraryFolders: LibraryFolder[];
        libraryCategories: LibraryCategory[];
        libraryViewFolders: LibraryViewFolder[];
        bookBookmarks: BookBookmark[];
        bookHighlights: BookHighlight[];
      }>,
    ) => {
      mutateWorkspace((prev) => {
        const rawPatch = updater({
          books: prev.books,
          libraryFolders: prev.libraryFolders ?? [],
          libraryCategories: prev.libraryCategories ?? [],
          libraryViewFolders: prev.libraryViewFolders ?? [],
          bookBookmarks: prev.bookBookmarks ?? [],
          bookHighlights: prev.bookHighlights ?? [],
        });
        const patch = rawPatch.books
          ? {
              ...rawPatch,
              books: rawPatch.books.map((b) =>
                isDataImageUrl(b.coverDataUrl)
                  ? {
                      ...b,
                      coverDataUrl: externalizeBookCoverSync(
                        b.id,
                        b.coverDataUrl,
                      ),
                    }
                  : b,
              ),
            }
          : rawPatch;
        const nextFolders = patch.libraryFolders ?? prev.libraryFolders ?? [];
        const nextCategories =
          patch.libraryCategories ?? prev.libraryCategories ?? [];
        return {
          ...prev,
          ...patch,
          ...(patch.libraryFolders
            ? { libraryFolderOrder: extractLibraryFolderOrderMap(nextFolders) }
            : {}),
          ...(patch.libraryCategories
            ? {
                libraryCategoryOrder:
                  extractLibraryCategoryOrderMap(nextCategories),
              }
            : {}),
        };
      });
    },
    [mutateWorkspace],
  );

  const reorderLibraryTags = useCallback(
    (orderedTags: string[]) => {
      const cleaned = sanitizeLibraryTagOrder(orderedTags) ?? [];
      mutateWorkspace((prev) => ({
        ...prev,
        libraryTagOrder: cleaned,
      }));
    },
    [mutateWorkspace],
  );

  const syncLibraryAnnotationsFromDb = useCallback(async () => {
    try {
      const [dbBookmarks, dbHighlights] = await Promise.all([
        libraryDb.getAllBookmarks(),
        libraryDb.getAllHighlights(),
      ]);
      mutateWorkspace((prev) => ({
        ...prev,
        bookBookmarks: dbBookmarks,
        bookHighlights: dbHighlights,
      }));
    } catch {
      // Ignore transient IndexedDB read errors
    }
  }, [mutateWorkspace]);

  const sendBookExcerptToNotes = useCallback(
    (
      bookTitle: string,
      excerptText: string,
      locationLabel?: string,
      linkMeta?: Partial<BookNoteLink>,
    ): Entry => {
      const nowIso = new Date().toISOString();
      const slugTag = bookTitle
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "")
        .slice(0, 24);
      const safeExcerpt = excerptText
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");
      const resolvedLocation =
        linkMeta?.locationLabel || locationLabel || "Book Excerpt";
      const bookLink: BookNoteLink | null = linkMeta?.bookId
        ? {
            bookId: linkMeta.bookId,
            bookTitle: linkMeta.bookTitle || bookTitle,
            bookAuthor: linkMeta.bookAuthor,
            bookFormat: linkMeta.bookFormat,
            unitIndex: linkMeta.unitIndex ?? 0,
            scrollRatio: linkMeta.scrollRatio ?? 0,
            locationLabel: resolvedLocation,
            quote: linkMeta.quote ?? excerptText.slice(0, 280),
            bookRemoved: false,
          }
        : null;
      const noteEntry = prepareEntryForState(
        {
          id: uid("ent"),
          type: "note",
          title: `Excerpt — ${bookTitle}`,
          icon: "📖",
          noteStatus: "inbox",
          syncToTimeline: false,
          content: `<blockquote><p>${safeExcerpt}</p></blockquote><p>${
            resolvedLocation
              ? `<em>Source: ${bookTitle} (${resolvedLocation})</em>`
              : `<em>Source: ${bookTitle}</em>`
          }</p>`,
          createdAt: nowIso,
          updatedAt: nowIso,
          scheduledAt: null,
          completedAt: null,
          endAt: null,
          completed: false,
          focusBucket: null,
          tags: ["reading", ...(slugTag ? [slugTag] : [])],
          bookLink,
        },
        true,
      );
      mutateWorkspace((prev) => ({
        ...prev,
        entries: [noteEntry, ...prev.entries],
      }));
      pushToast("Excerpt sent to Kanso Notes", "success");
      return noteEntry;
    },
    [mutateWorkspace, pushToast],
  );

  const resolveTargetPresetIndex = (
    prev: KansoWorkspace,
    targetTabKey?: string | null,
  ): number => {
    const resolvedKey =
      targetTabKey !== undefined
        ? targetTabKey
        : prev.streamerState.activeTabKey ?? null;
    if (!resolvedKey || resolvedKey === "scratch") return -1;
    return prev.streamPresets.findIndex((p) => p.id === resolvedKey);
  };

  const applySlotsUpdateToTab = (
    prev: KansoWorkspace,
    targetTabKey: string | null | undefined,
    updater: (slots: StackSlot[]) => StackSlot[],
    options?: { openScratchIfClosed?: boolean; spotlightFallback?: string | null },
  ): KansoWorkspace => {
    const presetIdx = resolveTargetPresetIndex(prev, targetTabKey);
    if (presetIdx !== -1) {
      const targetPreset = prev.streamPresets[presetIdx];
      const currentSlots = targetPreset.slots ?? [];
      const nextSlots = updater(currentSlots);
      const nextIds = nextSlots.map((sl) => sl.streamId);
      const nextSpotlight = nextIds.includes(targetPreset.spotlightStreamId || "")
        ? targetPreset.spotlightStreamId
        : options?.spotlightFallback && nextIds.includes(options.spotlightFallback)
          ? options.spotlightFallback
          : nextIds[0] || null;
      const nextPresets = [...prev.streamPresets];
      nextPresets[presetIdx] = {
        ...targetPreset,
        slots: nextSlots,
        streamIds: nextIds,
        spotlightStreamId: nextSpotlight,
      };
      return { ...prev, streamPresets: nextPresets };
    }

    const currentSlots = prev.streamerState.activeSlots ?? [];
    const nextSlots = updater(currentSlots);
    const nextIds = nextSlots.map((sl) => sl.streamId);
    const nextSpotlight = nextIds.includes(
      prev.streamerState.spotlightStreamId || "",
    )
      ? prev.streamerState.spotlightStreamId
      : options?.spotlightFallback && nextIds.includes(options.spotlightFallback)
        ? options.spotlightFallback
        : nextIds[0] || null;
    const shouldOpenScratch =
      options?.openScratchIfClosed && nextSlots.length > 0;
    const nextStreamerState: StreamerState = {
      ...prev.streamerState,
      activeSlots: nextSlots,
      activeStreamIds: nextIds,
      spotlightStreamId: nextSpotlight,
      activePresetId: shouldOpenScratch
        ? null
        : prev.streamerState.activePresetId,
      scratchTabOpen: shouldOpenScratch
        ? true
        : prev.streamerState.scratchTabOpen,
      activeTabKey: shouldOpenScratch
        ? "scratch"
        : prev.streamerState.activeTabKey,
    };
    if (shouldOpenScratch) {
      saveStreamerLocalTabsFromState(nextStreamerState, false);
    }
    return {
      ...prev,
      streamerState: nextStreamerState,
    };
  };

  // Streamer (Multi-YouTube Grid + Saved URLs Vault + Folders + Presets)
  const addStream = useCallback(
    (
      stream: Omit<StreamItem, "id" | "addedAt">,
      addToGrid = true,
    ): StreamItem => {
      const nowIso = new Date().toISOString();
      const { stream: ruledStream } = applyStreamAutoRules(stream);
      const created: StreamItem = {
        ...ruledStream,
        affirmations: ruledStream.affirmations ?? "",
        folderIds: ruledStream.folderIds ?? [],
        rating: ruledStream.rating ?? 0,
        listenCount: ruledStream.listenCount ?? (addToGrid ? 1 : 0),
        lastListenedAt: ruledStream.lastListenedAt ?? (addToGrid ? nowIso : null),
        id: uid("str"),
        addedAt: nowIso,
      };
      mutateWorkspace((prev) => {
        const withStream = {
          ...prev,
          streams: [created, ...prev.streams],
        };
        if (!addToGrid) return withStream;
        const activeKey = prev.streamerState.activeTabKey ?? null;
        return applySlotsUpdateToTab(
          withStream,
          activeKey,
          (slots) => [...slots, createDefaultSlot(created.id)],
          {
            openScratchIfClosed: !activeKey || activeKey === "scratch",
            spotlightFallback: created.id,
          },
        );
      });
      pushToast(`Saved "${created.customLabel || created.title}"`, "success");
      return created;
    },
    [mutateWorkspace, pushToast],
  );

  const importAudioTracksToStreamer = useCallback(
    (
      tracks: AudioTrackRecord[],
      options?: { addToGrid?: boolean; targetTabKey?: string | null },
    ): StreamItem[] => {
      if (tracks.length === 0) return [];
      const addToGrid = options?.addToGrid !== false;
      const nowIso = new Date().toISOString();
      const resultItems: StreamItem[] = [];
      let createdCount = 0;

      mutateWorkspace((prev) => {
        const nextStreams = [...prev.streams];
        const slotsToAddIds: string[] = [];

        for (const track of tracks) {
          const existing = nextStreams.find(
            (s) =>
              s.sourceType === "audio" &&
              (s.audioTrackId === track.id ||
                (track.fileHash && s.audioFileHash === track.fileHash)),
          );
          if (existing) {
            const idx = nextStreams.findIndex((s) => s.id === existing.id);
            const updated: StreamItem = {
              ...existing,
              audioTrackId: track.id,
              audioFileHash: track.fileHash ?? existing.audioFileHash,
              audioFileName: track.fileName || existing.audioFileName,
              audioFormat: track.format || existing.audioFormat,
              durationSeconds:
                track.durationSeconds > 0
                  ? Math.round(track.durationSeconds)
                  : existing.durationSeconds,
              ...(addToGrid
                ? {
                    listenCount: (existing.listenCount ?? 0) + 1,
                    lastListenedAt: nowIso,
                  }
                : {}),
            };
            if (idx !== -1) nextStreams[idx] = updated;
            resultItems.push(updated);
            slotsToAddIds.push(updated.id);
          } else {
            const created: StreamItem = {
              id: uid("str"),
              sourceType: "audio",
              audioTrackId: track.id,
              audioFileHash: track.fileHash,
              audioFileName: track.fileName,
              audioFormat: track.format,
              url: "",
              videoId: "",
              title: track.title || track.fileName.replace(/\.[^.]+$/, ""),
              channel: track.artist || "Local Audio",
              customLabel: "",
              thumbnailUrl: "",
              category: track.genre || "Audio",
              tags: Array.isArray(track.tags) ? [...track.tags] : [],
              favorite: Boolean(track.isFavorite),
              notes: track.notes || "",
              affirmations: "",
              folderIds: [],
              rating: 0,
              listenCount: addToGrid ? 1 : 0,
              lastListenedAt: addToGrid ? nowIso : null,
              durationSeconds:
                track.durationSeconds > 0
                  ? Math.round(track.durationSeconds)
                  : undefined,
              addedAt: nowIso,
            };
            nextStreams.unshift(created);
            resultItems.push(created);
            slotsToAddIds.push(created.id);
            createdCount += 1;
          }
        }

        const withStreams = {
          ...prev,
          streams: nextStreams,
        };

        if (!addToGrid || slotsToAddIds.length === 0) {
          return withStreams;
        }

        const activeKey =
          options?.targetTabKey !== undefined
            ? options.targetTabKey
            : prev.streamerState.activeTabKey ?? null;

        return applySlotsUpdateToTab(
          withStreams,
          activeKey,
          (slots) => {
            const nextSlots = [...slots];
            for (const sid of slotsToAddIds) {
              if (!nextSlots.some((sl) => sl.streamId === sid)) {
                nextSlots.push(createDefaultSlot(sid));
              }
            }
            return nextSlots;
          },
          {
            openScratchIfClosed: !activeKey || activeKey === "scratch",
            spotlightFallback: slotsToAddIds[0] || null,
          },
        );
      });

      if (resultItems.length === 1) {
        const item = resultItems[0];
        pushToast(
          addToGrid
            ? `Added "${item.title}" to Streamer grid & Vault`
            : `Imported "${item.title}" to Streamer Vault`,
          "success",
        );
      } else if (resultItems.length > 1) {
        pushToast(
          addToGrid
            ? `Added ${resultItems.length} audio tracks to Streamer grid & Vault`
            : `Imported ${createdCount > 0 ? createdCount : resultItems.length} audio tracks to Streamer Vault`,
          "success",
        );
      }

      return resultItems;
    },
    [mutateWorkspace, pushToast],
  );

  const updateStream = useCallback(
    (id: string, patch: Partial<StreamItem>) => {
      mutateWorkspace((prev) => ({
        ...prev,
        streams: prev.streams.map((s) =>
          s.id === id ? { ...s, ...patch } : s,
        ),
      }));
    },
    [mutateWorkspace],
  );

  const deleteStream = useCallback(
    (id: string) => {
      mutateWorkspace((prev) => {
        const currentSlots = prev.streamerState.activeSlots ?? [];
        const nextSlots = currentSlots.filter((sl) => sl.streamId !== id);
        const nextActive = nextSlots.map((sl) => sl.streamId);
        const nextPresets = prev.streamPresets.map((p) => {
          const filteredSlots = (p.slots ?? []).filter(
            (sl) => sl.streamId !== id,
          );
          const filteredIds = p.streamIds.filter((sid) => sid !== id);
          return {
            ...p,
            streamIds: filteredIds,
            slots: p.slots ? filteredSlots : undefined,
            spotlightStreamId:
              p.spotlightStreamId === id
                ? filteredIds[0] || null
                : p.spotlightStreamId,
          };
        });
        return {
          ...prev,
          streams: prev.streams.filter((s) => s.id !== id),
          streamPresets: nextPresets,
          streamerState: {
            ...prev.streamerState,
            activeSlots: nextSlots,
            activeStreamIds: nextActive,
            spotlightStreamId:
              prev.streamerState.spotlightStreamId === id
                ? nextActive[0] || null
                : prev.streamerState.spotlightStreamId,
          },
        };
      });
      pushToast("Stream removed from vault");
    },
    [mutateWorkspace, pushToast],
  );

  const toggleStreamInGrid = useCallback(
    (id: string) => {
      const nowIso = new Date().toISOString();
      mutateWorkspace((prev) => {
        const activeKey = prev.streamerState.activeTabKey ?? null;
        const presetIdx = resolveTargetPresetIndex(prev, activeKey);
        const currentSlots =
          presetIdx !== -1
            ? prev.streamPresets[presetIdx].slots ?? []
            : prev.streamerState.activeSlots ?? [];
        const exists = currentSlots.some((sl) => sl.streamId === id);

        const nextWithStreams = exists
          ? prev
          : {
              ...prev,
              streams: prev.streams.map((s) =>
                s.id === id
                  ? {
                      ...s,
                      listenCount: (s.listenCount ?? 0) + 1,
                      lastListenedAt: nowIso,
                    }
                  : s,
              ),
            };

        return applySlotsUpdateToTab(
          nextWithStreams,
          activeKey,
          (slots) =>
            exists
              ? slots.filter((sl) => sl.streamId !== id)
              : [...slots, createDefaultSlot(id)],
          {
            openScratchIfClosed: !exists && (!activeKey || activeKey === "scratch"),
            spotlightFallback: id,
          },
        );
      });
    },
    [mutateWorkspace],
  );

  const loadStreamsToGrid = useCallback(
    (
      streamIds: string[],
      mode: "replace" | "append" = "replace",
      label?: string,
    ) => {
      const currentStreams = latestWorkspaceRef.current.streams;
      const validUniqueIds = Array.from(
        new Set(
          streamIds.filter((sid) => currentStreams.some((s) => s.id === sid)),
        ),
      );
      if (validUniqueIds.length === 0) {
        pushToast("No saved streams to load in this selection", "error");
        return;
      }

      const nowIso = new Date().toISOString();
      mutateWorkspace((prev) => {
        const activeKey = prev.streamerState.activeTabKey ?? null;
        const presetIdx = resolveTargetPresetIndex(prev, activeKey);
        const currentSlots =
          presetIdx !== -1
            ? prev.streamPresets[presetIdx].slots ?? []
            : prev.streamerState.activeSlots ?? [];
        const existingSet = new Set(currentSlots.map((sl) => sl.streamId));
        const newlyAddedSet = new Set(
          mode === "append"
            ? validUniqueIds.filter((sid) => !existingSet.has(sid))
            : validUniqueIds,
        );

        const updatedPrev = {
          ...prev,
          streams: prev.streams.map((s) =>
            newlyAddedSet.has(s.id)
              ? {
                  ...s,
                  listenCount: (s.listenCount ?? 0) + 1,
                  lastListenedAt: nowIso,
                }
              : s,
          ),
        };

        return applySlotsUpdateToTab(
          updatedPrev,
          activeKey,
          (slots) => {
            if (mode === "append") {
              const curSet = new Set(slots.map((sl) => sl.streamId));
              return [
                ...slots,
                ...validUniqueIds
                  .filter((sid) => !curSet.has(sid))
                  .map((sid) => createDefaultSlot(sid)),
              ];
            }
            return validUniqueIds.map((sid) => createDefaultSlot(sid));
          },
          {
            openScratchIfClosed: !activeKey || activeKey === "scratch",
            spotlightFallback: validUniqueIds[0] || null,
          },
        );
      });

      const actionWord = mode === "append" ? "Added" : "Loaded";
      const targetText = label ? ` from "${label}"` : "";
      pushToast(
        `${actionWord} ${validUniqueIds.length} ${validUniqueIds.length === 1 ? "stream" : "streams"}${targetText}`,
        "success",
      );
    },
    [mutateWorkspace, pushToast],
  );

  const addStreamSlot = useCallback(
    (
      streamId: string,
      overrides?: Partial<Omit<StackSlot, "slotId" | "streamId">>,
      targetTabKey?: string | null,
    ): StackSlot | null => {
      const currentWs = latestWorkspaceRef.current;
      const target = currentWs.streams.find((s) => s.id === streamId);
      if (!target) return null;
      const rawNewSlot = createDefaultSlot(streamId, overrides);
      const syncNewSlot = stripSlotToSyncDefaults(rawNewSlot);
      const presetIdx = resolveTargetPresetIndex(currentWs, targetTabKey);
      const actualTabKey =
        presetIdx !== -1 ? currentWs.streamPresets[presetIdx].id : "scratch";
      if (
        overrides &&
        (overrides.volume !== undefined ||
          overrides.muted !== undefined ||
          overrides.loopMode !== undefined ||
          overrides.loopCount !== undefined ||
          overrides.playbackRate !== undefined)
      ) {
        setStreamerLocalSlotAudio(
          actualTabKey,
          rawNewSlot.slotId,
          extractSlotAudioSettings(rawNewSlot),
        );
      }
      const nowIso = new Date().toISOString();
      mutateWorkspace((prev) => {
        const resolvedKey =
          targetTabKey !== undefined
            ? targetTabKey
            : prev.streamerState.activeTabKey ?? null;
        const withListen = {
          ...prev,
          streams: prev.streams.map((s) =>
            s.id === streamId
              ? {
                  ...s,
                  listenCount: (s.listenCount ?? 0) + 1,
                  lastListenedAt: nowIso,
                }
              : s,
          ),
        };
        return applySlotsUpdateToTab(
          withListen,
          resolvedKey,
          (slots) => [...slots, syncNewSlot],
          {
            openScratchIfClosed: !resolvedKey || resolvedKey === "scratch",
            spotlightFallback: streamId,
          },
        );
      });
      return rawNewSlot;
    },
    [mutateWorkspace],
  );

  const updateStreamSlot = useCallback(
    (
      slotId: string,
      patch: Partial<StackSlot>,
      targetTabKey?: string | null,
    ) => {
      const ws = latestWorkspaceRef.current;
      let resolvedKey: string;
      let currentSlot: StackSlot | undefined;

      if (targetTabKey !== undefined) {
        const presetIdx = resolveTargetPresetIndex(ws, targetTabKey);
        if (presetIdx !== -1) {
          resolvedKey = ws.streamPresets[presetIdx].id;
          currentSlot = (ws.streamPresets[presetIdx].slots ?? []).find(
            (sl) => sl.slotId === slotId,
          );
        } else {
          resolvedKey = "scratch";
          currentSlot = (ws.streamerState.activeSlots ?? []).find(
            (sl) => sl.slotId === slotId,
          );
        }
      } else {
        const ownerPreset = ws.streamPresets.find((p) =>
          (p.slots ?? []).some((sl) => sl.slotId === slotId),
        );
        if (ownerPreset) {
          resolvedKey = ownerPreset.id;
          currentSlot = (ownerPreset.slots ?? []).find(
            (sl) => sl.slotId === slotId,
          );
        } else {
          resolvedKey = "scratch";
          currentSlot = (ws.streamerState.activeSlots ?? []).find(
            (sl) => sl.slotId === slotId,
          );
        }
      }

      const { volume, muted, loopMode, loopCount, playbackRate, ...syncPatch } =
        patch;
      const localAudioPatch = {
        ...(volume !== undefined ? { volume } : {}),
        ...(muted !== undefined ? { muted } : {}),
        ...(loopMode !== undefined ? { loopMode } : {}),
        ...(loopCount !== undefined ? { loopCount } : {}),
        ...(playbackRate !== undefined ? { playbackRate } : {}),
      };

      if (Object.keys(localAudioPatch).length > 0) {
        setStreamerLocalSlotAudio(
          resolvedKey,
          slotId,
          localAudioPatch,
          currentSlot,
        );
      }

      if (Object.keys(syncPatch).length === 0) {
        return;
      }

      mutateWorkspace((prev) =>
        applySlotsUpdateToTab(prev, resolvedKey, (slots) =>
          slots.map((sl) =>
            sl.slotId === slotId ? { ...sl, ...syncPatch } : sl,
          ),
        ),
      );
    },
    [mutateWorkspace],
  );

  const updateAllStreamSlots = useCallback(
    (
      updater: (slot: StackSlot) => StackSlot,
      targetTabKey?: string | null,
    ) => {
      const ws = latestWorkspaceRef.current;
      const presetIdx = resolveTargetPresetIndex(ws, targetTabKey);
      const resolvedKey =
        presetIdx !== -1 ? ws.streamPresets[presetIdx].id : "scratch";
      const rawSlots =
        presetIdx !== -1
          ? ws.streamPresets[presetIdx].slots ?? []
          : ws.streamerState.activeSlots ?? [];
      if (rawSlots.length === 0) return;

      const localPrefs = loadStreamerLocalAudioPrefs();
      const resolvedSlots = rawSlots.map((sl) =>
        resolveStreamerLocalSlotAudio(resolvedKey, sl, localPrefs),
      );
      const nextResolved = resolvedSlots.map(updater);

      const audioUpdates: Array<{
        slotId: string;
        patch: Partial<StackSlot>;
        seed: StackSlot;
      }> = [];
      let structuralChanged = nextResolved.length !== resolvedSlots.length;

      for (let i = 0; i < nextResolved.length; i++) {
        const nextSl = nextResolved[i];
        const prevSl = resolvedSlots[i];
        if (!prevSl || prevSl.slotId !== nextSl.slotId || prevSl.streamId !== nextSl.streamId) {
          structuralChanged = true;
        }
        if (
          !prevSl ||
          nextSl.volume !== prevSl.volume ||
          nextSl.muted !== prevSl.muted ||
          nextSl.loopMode !== prevSl.loopMode ||
          nextSl.loopCount !== prevSl.loopCount ||
          nextSl.playbackRate !== prevSl.playbackRate
        ) {
          audioUpdates.push({
            slotId: nextSl.slotId,
            patch: {
              volume: nextSl.volume,
              muted: nextSl.muted,
              loopMode: nextSl.loopMode,
              loopCount: nextSl.loopCount,
              playbackRate: nextSl.playbackRate,
            },
            seed: prevSl ?? nextSl,
          });
        }
      }

      if (audioUpdates.length > 0) {
        setStreamerLocalSlotsAudioBatch(resolvedKey, audioUpdates);
      }

      if (!structuralChanged) {
        return;
      }

      const nextSyncSlots = nextResolved.map(stripSlotToSyncDefaults);
      mutateWorkspace((prev) =>
        applySlotsUpdateToTab(prev, resolvedKey, () => nextSyncSlots),
      );
    },
    [mutateWorkspace],
  );

  const removeStreamSlot = useCallback(
    (slotId: string, targetTabKey?: string | null) => {
      const ws = latestWorkspaceRef.current;
      const resolvedKey =
        targetTabKey !== undefined
          ? resolveTargetPresetIndex(ws, targetTabKey) !== -1
            ? ws.streamPresets[resolveTargetPresetIndex(ws, targetTabKey)].id
            : "scratch"
          : (ws.streamPresets.find((p) =>
              (p.slots ?? []).some((sl) => sl.slotId === slotId),
            )?.id ?? "scratch");
      removeStreamerLocalSlotsForTab(resolvedKey, [slotId]);

      mutateWorkspace((prev) => {
        const ownerPreset =
          targetTabKey !== undefined
            ? null
            : prev.streamPresets.find((p) =>
                (p.slots ?? []).some((sl) => sl.slotId === slotId),
              );
        const targetKey =
          targetTabKey !== undefined
            ? targetTabKey
            : ownerPreset
              ? ownerPreset.id
              : "scratch";
        return applySlotsUpdateToTab(prev, targetKey, (slots) =>
          slots.filter((sl) => sl.slotId !== slotId),
        );
      });
    },
    [mutateWorkspace],
  );

  const transferStreamSlotBetweenTabs = useCallback(
    ({
      sourceTabKey,
      slotId,
      targetTabKey,
      mode,
    }: {
      sourceTabKey: string;
      slotId: string;
      targetTabKey: string;
      mode: "move" | "copy";
    }) => {
      if (!sourceTabKey || !targetTabKey || !slotId) return;
      if (mode === "move" && sourceTabKey === targetTabKey) return;

      const currentWs = latestWorkspaceRef.current;
      const resolvePresetSlotsSnapshot = (preset: StreamPreset): StackSlot[] =>
        Array.isArray(preset.slots) && preset.slots.length > 0
          ? preset.slots
          : preset.streamIds.map((sid, idx) => ({
              slotId: `${preset.id}-s-${idx}`,
              streamId: sid,
              volume: 100,
              muted: false,
              loopMode: "infinite" as const,
              loopCount: 1,
            }));
      const sourcePresetSnapshot =
        sourceTabKey !== "scratch"
          ? currentWs.streamPresets.find((p) => p.id === sourceTabKey)
          : null;
      if (sourceTabKey !== "scratch" && !sourcePresetSnapshot) return;
      if (
        targetTabKey !== "scratch" &&
        !currentWs.streamPresets.some((p) => p.id === targetTabKey)
      ) {
        return;
      }

      const sourceSlotsSnapshot =
        sourceTabKey === "scratch"
          ? currentWs.streamerState.activeSlots ?? []
          : resolvePresetSlotsSnapshot(sourcePresetSnapshot!);
      const rawSourceSlot = sourceSlotsSnapshot.find(
        (sl) => sl.slotId === slotId,
      );
      if (!rawSourceSlot) return;

      const resolvedSourceSlot = resolveStreamerLocalSlotAudio(
        sourceTabKey,
        rawSourceSlot,
      );
      const newSlotId = uid("slot");
      setStreamerLocalSlotAudio(
        targetTabKey,
        newSlotId,
        extractSlotAudioSettings(resolvedSourceSlot),
      );
      if (mode === "move") {
        removeStreamerLocalSlotsForTab(sourceTabKey, [slotId]);
      }

      mutateWorkspace((prev) => {
        const resolvePresetSlots = (preset: StreamPreset): StackSlot[] =>
          Array.isArray(preset.slots) && preset.slots.length > 0
            ? preset.slots
            : preset.streamIds.map((sid, idx) => ({
                slotId: `${preset.id}-s-${idx}`,
                streamId: sid,
                volume: 100,
                muted: false,
                loopMode: "infinite" as const,
                loopCount: 1,
              }));

        const sourcePreset =
          sourceTabKey !== "scratch"
            ? prev.streamPresets.find((p) => p.id === sourceTabKey)
            : null;
        if (sourceTabKey !== "scratch" && !sourcePreset) return prev;

        const targetPreset =
          targetTabKey !== "scratch"
            ? prev.streamPresets.find((p) => p.id === targetTabKey)
            : null;
        if (targetTabKey !== "scratch" && !targetPreset) return prev;

        const sourceSlots =
          sourceTabKey === "scratch"
            ? prev.streamerState.activeSlots ?? []
            : resolvePresetSlots(sourcePreset!);

        const sourceSlot = sourceSlots.find((sl) => sl.slotId === slotId);
        if (!sourceSlot) return prev;

        const clonedSlot = stripSlotToSyncDefaults({
          ...createDefaultSlot(sourceSlot.streamId, {
            queueStreamIds: sourceSlot.queueStreamIds,
            queueLabel: sourceSlot.queueLabel,
            activeQueueIndex: sourceSlot.activeQueueIndex,
            shuffle: sourceSlot.shuffle,
          }),
          slotId: newSlotId,
        });

        let nextState = prev;

        if (mode === "move") {
          const nextSourceSlots = sourceSlots.filter(
            (sl) => sl.slotId !== slotId,
          );
          nextState = applySlotsUpdateToTab(
            nextState,
            sourceTabKey,
            () => nextSourceSlots,
          );
        }

        const latestTargetSlots =
          targetTabKey === "scratch"
            ? nextState.streamerState.activeSlots ?? []
            : resolvePresetSlots(
                nextState.streamPresets.find((p) => p.id === targetTabKey)!,
              );

        nextState = applySlotsUpdateToTab(
          nextState,
          targetTabKey,
          () => [...latestTargetSlots, clonedSlot],
          {
            openScratchIfClosed: false,
            spotlightFallback: sourceSlot.streamId,
          },
        );

        return nextState;
      });
    },
    [mutateWorkspace],
  );

  const clearStreamSlots = useCallback(
    (targetTabKey?: string | null) => {
      const ws = latestWorkspaceRef.current;
      const presetIdx = resolveTargetPresetIndex(ws, targetTabKey);
      const resolvedKey =
        presetIdx !== -1 ? ws.streamPresets[presetIdx].id : "scratch";
      removeStreamerLocalSlotsForTab(resolvedKey);
      mutateWorkspace((prev) =>
        applySlotsUpdateToTab(prev, targetTabKey, () => []),
      );
      pushToast("Cleared streams in tab");
    },
    [mutateWorkspace, pushToast],
  );

  const reorderActiveSlots = useCallback(
    (
      fromIndex: number,
      toIndex: number,
      targetTabKey?: string | null,
    ) => {
      mutateWorkspace((prev) =>
        applySlotsUpdateToTab(prev, targetTabKey, (slots) => {
          const list = [...slots];
          if (
            fromIndex < 0 ||
            toIndex < 0 ||
            fromIndex >= list.length ||
            toIndex >= list.length ||
            fromIndex === toIndex
          ) {
            return slots;
          }
          const [moved] = list.splice(fromIndex, 1);
          list.splice(toIndex, 0, moved);
          return list;
        }),
      );
    },
    [mutateWorkspace],
  );

  const replaceTabSlots = useCallback(
    (
      updater: (slots: StackSlot[]) => StackSlot[],
      targetTabKey?: string | null,
    ) => {
      const ws = latestWorkspaceRef.current;
      const presetIdx = resolveTargetPresetIndex(ws, targetTabKey);
      const resolvedKey =
        presetIdx !== -1 ? ws.streamPresets[presetIdx].id : "scratch";
      const localPrefs = loadStreamerLocalAudioPrefs();
      const rawSlots =
        presetIdx !== -1
          ? ws.streamPresets[presetIdx].slots ?? []
          : ws.streamerState.activeSlots ?? [];
      const resolvedCurrent = rawSlots.map((sl) =>
        resolveStreamerLocalSlotAudio(resolvedKey, sl, localPrefs),
      );
      const nextResolved = updater(resolvedCurrent);

      const audioUpdates: Array<{
        slotId: string;
        patch: Partial<StackSlot>;
        seed: StackSlot;
      }> = [];
      for (const nextSl of nextResolved) {
        audioUpdates.push({
          slotId: nextSl.slotId,
          patch: extractSlotAudioSettings(nextSl),
          seed: nextSl,
        });
      }
      if (audioUpdates.length > 0) {
        setStreamerLocalSlotsAudioBatch(resolvedKey, audioUpdates);
      }

      const nextSyncSlots = nextResolved.map(stripSlotToSyncDefaults);
      mutateWorkspace((prev) =>
        applySlotsUpdateToTab(prev, resolvedKey, () => nextSyncSlots),
      );
    },
    [mutateWorkspace],
  );

  const incrementStreamListen = useCallback(
    (id: string) => {
      const nowIso = new Date().toISOString();
      mutateWorkspace((prev) => ({
        ...prev,
        streams: prev.streams.map((s) =>
          s.id === id
            ? {
                ...s,
                listenCount: (s.listenCount ?? 0) + 1,
                lastListenedAt: nowIso,
              }
            : s,
        ),
      }));
    },
    [mutateWorkspace],
  );

  const addStreamFolder = useCallback(
    (
      name: string,
      parentId: string | null = null,
      description = "",
    ): StreamFolder => {
      const trimmed = name.trim() || "Untitled Folder";
      const created: StreamFolder = {
        id: uid("sfold"),
        name: trimmed,
        parentId,
        description: description.trim() || undefined,
        createdAt: new Date().toISOString(),
      };
      mutateWorkspace((prev) => {
        const siblings = (prev.streamFolders ?? []).filter(
          (f) => (f.parentId ?? null) === (parentId ?? null),
        );
        const orderedOrders = siblings
          .map((f) => f.sortOrder)
          .filter((n): n is number => typeof n === "number" && Number.isFinite(n));
        const nextCreated =
          orderedOrders.length > 0
            ? { ...created, sortOrder: Math.max(...orderedOrders) + 1 }
            : created;
        return {
          ...prev,
          streamFolders: [...(prev.streamFolders ?? []), nextCreated],
        };
      });
      pushToast(`Created folder "${trimmed}"`, "success");
      return created;
    },
    [mutateWorkspace, pushToast],
  );

  const updateStreamFolder = useCallback(
    (id: string, patch: Partial<StreamFolder>) => {
      mutateWorkspace((prev) => ({
        ...prev,
        streamFolders: (prev.streamFolders ?? []).map((f) =>
          f.id === id ? { ...f, ...patch } : f,
        ),
      }));
    },
    [mutateWorkspace],
  );

  const reorderStreamFolders = useCallback(
    (
      draggedId: string,
      targetId: string,
      position: "before" | "after" | "inside",
    ) => {
      if (!draggedId || !targetId || draggedId === targetId) return;
      const compareFolders = (a: StreamFolder, b: StreamFolder) => {
        const ao =
          typeof a.sortOrder === "number" && Number.isFinite(a.sortOrder)
            ? a.sortOrder
            : null;
        const bo =
          typeof b.sortOrder === "number" && Number.isFinite(b.sortOrder)
            ? b.sortOrder
            : null;
        if (ao !== null && bo !== null && ao !== bo) return ao - bo;
        if (ao !== null && bo === null) return -1;
        if (ao === null && bo !== null) return 1;
        return a.name.localeCompare(b.name);
      };

      mutateWorkspace((prev) => {
        const current = prev.streamFolders ?? [];
        const byId = new Map(current.map((f) => [f.id, f]));
        const dragged = byId.get(draggedId);
        const target = byId.get(targetId);
        if (!dragged || !target) return prev;

        const nextParentId =
          position === "inside" ? target.id : (target.parentId ?? null);

        // Guard against cycles
        let cursor: string | null | undefined = nextParentId;
        const seen = new Set<string>();
        while (cursor && !seen.has(cursor)) {
          if (cursor === draggedId) return prev;
          seen.add(cursor);
          cursor = byId.get(cursor)?.parentId ?? null;
        }

        const updatedDragged: StreamFolder =
          (dragged.parentId ?? null) === nextParentId
            ? dragged
            : { ...dragged, parentId: nextParentId };

        const siblings = current
          .filter(
            (f) =>
              f.id !== draggedId &&
              (f.parentId && byId.has(f.parentId) ? f.parentId : null) ===
                nextParentId,
          )
          .sort(compareFolders);

        if (position === "inside") {
          siblings.push(updatedDragged);
        } else {
          const targetIdx = siblings.findIndex((f) => f.id === targetId);
          if (targetIdx === -1) return prev;
          const insertIdx = position === "before" ? targetIdx : targetIdx + 1;
          siblings.splice(insertIdx, 0, updatedDragged);
        }

        const orderBySiblingId = new Map<string, number>();
        siblings.forEach((f, idx) => orderBySiblingId.set(f.id, idx));

        const nextFolders = current.map((f) => {
          const base = f.id === draggedId ? updatedDragged : f;
          const nextOrder = orderBySiblingId.get(base.id);
          if (nextOrder !== undefined) {
            return { ...base, sortOrder: nextOrder };
          }
          return base;
        });

        return {
          ...prev,
          streamFolders: nextFolders,
        };
      });
    },
    [mutateWorkspace],
  );

  const setStreamTopicIcon = useCallback(
    (topic: string, icon: string | undefined) => {
      const normalizedKey = topic.trim().toLowerCase();
      if (!normalizedKey) return;
      mutateWorkspace((prev) => {
        const nextMap = { ...(prev.streamTopicIcons ?? {}) };
        if (icon && icon.trim()) {
          nextMap[normalizedKey] = icon.trim();
        } else {
          delete nextMap[normalizedKey];
        }
        return {
          ...prev,
          streamTopicIcons: nextMap,
        };
      });
    },
    [mutateWorkspace],
  );

  const renameStreamTopic = useCallback(
    (fromTopic: string, targetTopic: string): number => {
      const sourceLabel = fromTopic.trim() || "Uncategorized";
      const resolvedTarget = targetTopic.trim() || "Uncategorized";
      if (sourceLabel === resolvedTarget) return 0;

      const storedCategory =
        resolvedTarget === "Uncategorized" ? "" : resolvedTarget;
      let affectedCount = 0;

      mutateWorkspace((prev) => {
        const nextStreams = prev.streams.map((s) => {
          const cat = s.category.trim() || "Uncategorized";
          if (cat !== sourceLabel) return s;
          affectedCount++;
          if (s.category === storedCategory) return s;
          return { ...s, category: storedCategory };
        });

        const nextIcons = { ...(prev.streamTopicIcons ?? {}) };
        const fromKey = sourceLabel.toLowerCase();
        const toKey = resolvedTarget.toLowerCase();
        if (nextIcons[fromKey]) {
          if (!nextIcons[toKey]) {
            nextIcons[toKey] = nextIcons[fromKey];
          }
          delete nextIcons[fromKey];
        }

        let nextTopicOrder = prev.streamTopicOrder;
        if (Array.isArray(prev.streamTopicOrder) && prev.streamTopicOrder.length > 0) {
          const seen = new Set<string>();
          const updated: string[] = [];
          for (const raw of prev.streamTopicOrder) {
            const mapped =
              raw.trim().toLowerCase() === fromKey ? resolvedTarget : raw;
            const mappedKey = mapped.trim().toLowerCase();
            if (!mappedKey || seen.has(mappedKey)) continue;
            seen.add(mappedKey);
            updated.push(mapped);
          }
          nextTopicOrder = updated;
        }

        const nextChannels = { ...(prev.streamChannels ?? {}) };
        let channelsChanged = false;
        for (const [chName, meta] of Object.entries(nextChannels)) {
          if (meta.defaultTopic?.trim() === sourceLabel) {
            const updated = { ...meta };
            if (storedCategory) updated.defaultTopic = storedCategory;
            else delete updated.defaultTopic;
            nextChannels[chName] = updated;
            channelsChanged = true;
          }
        }

        const nextSavedTopics = Array.isArray(prev.streamSavedTopics)
          ? Array.from(
              new Map(
                prev.streamSavedTopics
                  .map((t) =>
                    t.trim().toLowerCase() === fromKey ? resolvedTarget : t.trim(),
                  )
                  .filter((t) => t && t.toLowerCase() !== "uncategorized")
                  .map((t) => [t.toLowerCase(), t]),
              ).values(),
            )
          : undefined;

        return {
          ...prev,
          streams: nextStreams,
          streamTopicIcons: nextIcons,
          streamTopicOrder: nextTopicOrder,
          streamSavedTopics: nextSavedTopics,
          streamChannels: channelsChanged ? nextChannels : prev.streamChannels,
        };
      });

      return affectedCount;
    },
    [mutateWorkspace],
  );

  const createStreamTopic = useCallback(
    (topic: string): boolean => {
      const trimmed = topic.trim();
      if (!trimmed || trimmed.toLowerCase() === "uncategorized") return false;
      const lower = trimmed.toLowerCase();
      let created = false;
      mutateWorkspace((prev) => {
        const existsOnStream = prev.streams.some(
          (s) => s.category.trim().toLowerCase() === lower,
        );
        const existingSaved = prev.streamSavedTopics ?? [];
        const existsInSaved = existingSaved.some(
          (t) => t.trim().toLowerCase() === lower,
        );
        if (existsOnStream || existsInSaved) return prev;
        created = true;
        return {
          ...prev,
          streamSavedTopics: [...existingSaved, trimmed],
        };
      });
      return created;
    },
    [mutateWorkspace],
  );

  const deleteStreamTopic = useCallback(
    (topic: string): number => {
      const target = topic.trim();
      if (!target || target.toLowerCase() === "uncategorized") return 0;
      const lower = target.toLowerCase();
      let affectedCount = 0;

      mutateWorkspace((prev) => {
        const nextStreams = prev.streams.map((s) => {
          if (s.category.trim().toLowerCase() !== lower) return s;
          affectedCount++;
          return { ...s, category: "" };
        });

        const nextIcons = { ...(prev.streamTopicIcons ?? {}) };
        delete nextIcons[lower];

        const nextTopicOrder = Array.isArray(prev.streamTopicOrder)
          ? prev.streamTopicOrder.filter((t) => t.trim().toLowerCase() !== lower)
          : undefined;

        const nextSavedTopics = Array.isArray(prev.streamSavedTopics)
          ? prev.streamSavedTopics.filter((t) => t.trim().toLowerCase() !== lower)
          : undefined;

        const nextChannels = { ...(prev.streamChannels ?? {}) };
        let channelsChanged = false;
        for (const [chName, meta] of Object.entries(nextChannels)) {
          if (meta.defaultTopic?.trim().toLowerCase() === lower) {
            const updated = { ...meta };
            delete updated.defaultTopic;
            nextChannels[chName] = updated;
            channelsChanged = true;
          }
        }

        return {
          ...prev,
          streams: nextStreams,
          streamTopicIcons: nextIcons,
          streamTopicOrder: nextTopicOrder,
          streamSavedTopics: nextSavedTopics,
          streamChannels: channelsChanged ? nextChannels : prev.streamChannels,
        };
      });

      return affectedCount;
    },
    [mutateWorkspace],
  );

  const createStreamTag = useCallback(
    (tag: string): boolean => {
      const normalized = tag.trim().replace(/^#+/, "").toLowerCase();
      if (!normalized) return false;
      let created = false;
      mutateWorkspace((prev) => {
        const existsOnStream = prev.streams.some((s) =>
          s.tags.some((t) => t.trim().toLowerCase() === normalized),
        );
        const existingSaved = prev.streamSavedTags ?? [];
        const existsInSaved = existingSaved.some(
          (t) => t.trim().toLowerCase() === normalized,
        );
        if (existsOnStream || existsInSaved) return prev;
        created = true;
        return {
          ...prev,
          streamSavedTags: [...existingSaved, normalized],
        };
      });
      return created;
    },
    [mutateWorkspace],
  );

  const renameStreamTag = useCallback(
    (fromTag: string, targetTag: string): number => {
      const source = fromTag.trim().replace(/^#+/, "").toLowerCase();
      const target = targetTag.trim().replace(/^#+/, "").toLowerCase();
      if (!source || !target || source === target) return 0;
      let affectedCount = 0;

      mutateWorkspace((prev) => {
        const nextStreams = prev.streams.map((s) => {
          const hasSource = s.tags.some((t) => t.trim().toLowerCase() === source);
          if (!hasSource) return s;
          affectedCount++;
          const seen = new Set<string>();
          const nextTags: string[] = [];
          for (const raw of s.tags) {
            const norm = raw.trim().toLowerCase();
            if (!norm) continue;
            const mapped = norm === source ? target : norm;
            if (!seen.has(mapped)) {
              seen.add(mapped);
              nextTags.push(mapped);
            }
          }
          return { ...s, tags: nextTags };
        });

        const existingSaved = prev.streamSavedTags ?? [];
        const nextSavedTags = Array.from(
          new Set(
            existingSaved
              .map((t) => {
                const norm = t.trim().toLowerCase();
                return norm === source ? target : norm;
              })
              .filter(Boolean),
          ),
        );

        return {
          ...prev,
          streams: nextStreams,
          streamSavedTags: nextSavedTags.length > 0 ? nextSavedTags : undefined,
        };
      });

      return affectedCount;
    },
    [mutateWorkspace],
  );

  const deleteStreamTag = useCallback(
    (tag: string): number => {
      const target = tag.trim().replace(/^#+/, "").toLowerCase();
      if (!target) return 0;
      let affectedCount = 0;

      mutateWorkspace((prev) => {
        const nextStreams = prev.streams.map((s) => {
          const hasTarget = s.tags.some((t) => t.trim().toLowerCase() === target);
          if (!hasTarget) return s;
          affectedCount++;
          return {
            ...s,
            tags: s.tags.filter((t) => t.trim().toLowerCase() !== target),
          };
        });

        const nextSavedTags = Array.isArray(prev.streamSavedTags)
          ? prev.streamSavedTags.filter((t) => t.trim().toLowerCase() !== target)
          : undefined;

        return {
          ...prev,
          streams: nextStreams,
          streamSavedTags:
            nextSavedTags && nextSavedTags.length > 0 ? nextSavedTags : undefined,
        };
      });

      return affectedCount;
    },
    [mutateWorkspace],
  );

  const reorderStreamTopics = useCallback(
    (orderedTopics: string[]) => {
      const cleaned = orderedTopics
        .map((t) => t.trim())
        .filter((t) => t.length > 0);
      mutateWorkspace((prev) => ({
        ...prev,
        streamTopicOrder: cleaned,
      }));
    },
    [mutateWorkspace],
  );

  const resetStreamTopicOrder = useCallback(() => {
    mutateWorkspace((prev) => {
      if (!prev.streamTopicOrder || prev.streamTopicOrder.length === 0) {
        return prev;
      }
      return {
        ...prev,
        streamTopicOrder: undefined,
      };
    });
  }, [mutateWorkspace]);

  const updateStreamChannelMeta = useCallback(
    (channelName: string, patch: Partial<StreamChannelMeta>) => {
      const key = channelName.trim() || "Unknown Channel";
      mutateWorkspace((prev) => {
        const nextMap = { ...(prev.streamChannels ?? {}) };
        const merged: StreamChannelMeta = {
          ...(nextMap[key] ?? {}),
          ...patch,
        };
        if (!merged.pinned) delete merged.pinned;
        if (!merged.icon?.trim()) delete merged.icon;
        else merged.icon = merged.icon.trim();
        if (!merged.color?.trim()) delete merged.color;
        else merged.color = merged.color.trim();
        if (!merged.defaultTopic?.trim()) delete merged.defaultTopic;
        else merged.defaultTopic = merged.defaultTopic.trim();
        if (
          typeof merged.sortOrder !== "number" ||
          !Number.isFinite(merged.sortOrder)
        ) {
          delete merged.sortOrder;
        }
        if (Object.keys(merged).length === 0) {
          delete nextMap[key];
        } else {
          nextMap[key] = merged;
        }
        return {
          ...prev,
          streamChannels: nextMap,
        };
      });
    },
    [mutateWorkspace],
  );

  const reorderStreamChannels = useCallback(
    (orderedChannelNames: string[]) => {
      if (orderedChannelNames.length === 0) return;
      mutateWorkspace((prev) => {
        const nextMap = { ...(prev.streamChannels ?? {}) };
        let changed = false;
        orderedChannelNames.forEach((rawName, idx) => {
          const key = rawName.trim() || "Unknown Channel";
          const current = nextMap[key] ?? {};
          if (current.sortOrder !== idx) {
            nextMap[key] = { ...current, sortOrder: idx };
            changed = true;
          }
        });
        if (!changed) return prev;
        return {
          ...prev,
          streamChannels: nextMap,
        };
      });
    },
    [mutateWorkspace],
  );

  const renameOrMergeStreamChannels = useCallback(
    (fromNames: string[], targetName: string): number => {
      const fromSet = new Set(
        fromNames.map((n) => n.trim() || "Unknown Channel"),
      );
      if (fromSet.size === 0) return 0;
      const resolvedTarget = targetName.trim() || "Unknown Channel";
      const storedChannel =
        resolvedTarget === "Unknown Channel" ? "" : resolvedTarget;
      let affectedCount = 0;

      mutateWorkspace((prev) => {
        const nextStreams = prev.streams.map((s) => {
          const ch = s.channel.trim() || "Unknown Channel";
          if (!fromSet.has(ch)) return s;
          affectedCount++;
          if (s.channel === storedChannel) return s;
          return { ...s, channel: storedChannel };
        });

        const nextChannels = { ...(prev.streamChannels ?? {}) };
        const combinedMeta: StreamChannelMeta = {
          ...(nextChannels[resolvedTarget] ?? {}),
        };
        for (const sourceName of fromSet) {
          const srcMeta = nextChannels[sourceName];
          if (!srcMeta) continue;
          if (srcMeta.pinned) combinedMeta.pinned = true;
          if (!combinedMeta.icon && srcMeta.icon)
            combinedMeta.icon = srcMeta.icon;
          if (!combinedMeta.color && srcMeta.color)
            combinedMeta.color = srcMeta.color;
          if (!combinedMeta.defaultTopic && srcMeta.defaultTopic) {
            combinedMeta.defaultTopic = srcMeta.defaultTopic;
          }
          if (
            typeof combinedMeta.sortOrder !== "number" &&
            typeof srcMeta.sortOrder === "number"
          ) {
            combinedMeta.sortOrder = srcMeta.sortOrder;
          }
          if (sourceName !== resolvedTarget) {
            delete nextChannels[sourceName];
          }
        }
        if (Object.keys(combinedMeta).length > 0) {
          nextChannels[resolvedTarget] = combinedMeta;
        }

        return {
          ...prev,
          streams: nextStreams,
          streamChannels: nextChannels,
        };
      });

      return affectedCount;
    },
    [mutateWorkspace],
  );

  const batchUpdateStreamChannels = useCallback(
    (
      channelNames: string[],
      update: {
        topic?: string;
        tags?: string[];
        tagsMode?: "append" | "replace";
      },
    ): number => {
      const targetSet = new Set(
        channelNames.map((n) => n.trim() || "Unknown Channel"),
      );
      if (targetSet.size === 0) return 0;
      let affectedCount = 0;

      mutateWorkspace((prev) => {
        const nextStreams = prev.streams.map((s) => {
          const ch = s.channel.trim() || "Unknown Channel";
          if (!targetSet.has(ch)) return s;
          affectedCount++;
          let nextCategory = s.category;
          let nextTags = s.tags;
          if (typeof update.topic === "string") {
            nextCategory = update.topic.trim() || "General";
          }
          if (Array.isArray(update.tags)) {
            const cleanIncoming = update.tags
              .map((t) => t.trim().toLowerCase())
              .filter(Boolean);
            nextTags =
              update.tagsMode === "replace"
                ? Array.from(new Set(cleanIncoming))
                : Array.from(new Set([...s.tags, ...cleanIncoming]));
          }
          return {
            ...s,
            category: nextCategory,
            tags: nextTags,
          };
        });
        return {
          ...prev,
          streams: nextStreams,
        };
      });

      return affectedCount;
    },
    [mutateWorkspace],
  );

  const deleteStreamChannels = useCallback(
    (channelNames: string[]): number => {
      const targetSet = new Set(
        channelNames.map((n) => n.trim() || "Unknown Channel"),
      );
      if (targetSet.size === 0) return 0;
      let deletedCount = 0;

      mutateWorkspace((prev) => {
        const removedIds = new Set<string>();
        const remainingStreams = prev.streams.filter((s) => {
          const ch = s.channel.trim() || "Unknown Channel";
          if (targetSet.has(ch)) {
            removedIds.add(s.id);
            deletedCount++;
            return false;
          }
          return true;
        });

        const currentSlots = prev.streamerState.activeSlots ?? [];
        const nextSlots = currentSlots.filter(
          (sl) => !removedIds.has(sl.streamId),
        );
        const nextActive = nextSlots.map((sl) => sl.streamId);
        const nextPresets = prev.streamPresets.map((p) => {
          const filteredSlots = (p.slots ?? []).filter(
            (sl) => !removedIds.has(sl.streamId),
          );
          const filteredIds = p.streamIds.filter((sid) => !removedIds.has(sid));
          return {
            ...p,
            streamIds: filteredIds,
            slots: p.slots ? filteredSlots : undefined,
            spotlightStreamId:
              p.spotlightStreamId && removedIds.has(p.spotlightStreamId)
                ? filteredIds[0] || null
                : p.spotlightStreamId,
          };
        });

        const nextChannels = { ...(prev.streamChannels ?? {}) };
        for (const name of targetSet) {
          delete nextChannels[name];
        }

        return {
          ...prev,
          streams: remainingStreams,
          streamChannels: nextChannels,
          streamPresets: nextPresets,
          streamerState: {
            ...prev.streamerState,
            activeSlots: nextSlots,
            activeStreamIds: nextActive,
            spotlightStreamId:
              prev.streamerState.spotlightStreamId &&
              removedIds.has(prev.streamerState.spotlightStreamId)
                ? nextActive[0] || null
                : prev.streamerState.spotlightStreamId,
          },
        };
      });

      return deletedCount;
    },
    [mutateWorkspace],
  );

  const deleteStreamFolder = useCallback(
    (id: string) => {
      mutateWorkspace((prev) => {
        const folders = prev.streamFolders ?? [];
        const target = folders.find((f) => f.id === id);
        const fallbackParent = target?.parentId ?? null;
        return {
          ...prev,
          streamFolders: folders
            .filter((f) => f.id !== id)
            .map((f) =>
              f.parentId === id ? { ...f, parentId: fallbackParent } : f,
            ),
          streams: prev.streams.map((s) =>
            s.folderIds?.includes(id)
              ? { ...s, folderIds: s.folderIds.filter((fid) => fid !== id) }
              : s,
          ),
        };
      });
      pushToast("Folder deleted");
    },
    [mutateWorkspace, pushToast],
  );

  const reorderActiveStreams = reorderActiveSlots;

  const reorderVaultStreams = useCallback(
    (sortOrderById: Record<string, number>) => {
      if (Object.keys(sortOrderById).length === 0) return;
      mutateWorkspace((prev) => ({
        ...prev,
        streams: prev.streams.map((s) => {
          const nextOrder = sortOrderById[s.id];
          if (typeof nextOrder !== "number" || s.sortOrder === nextOrder) {
            return s;
          }
          return { ...s, sortOrder: nextOrder };
        }),
      }));
    },
    [mutateWorkspace],
  );

  const addStreamPlaylistFolder = useCallback(
    (
      name: string,
      parentId: string | null = null,
      icon?: string,
      color?: string,
    ): StreamPlaylistFolder => {
      const trimmed = name.trim() || "Untitled Folder";
      const created: StreamPlaylistFolder = {
        id: uid("spfold"),
        name: trimmed,
        parentId,
        icon: icon?.trim() || undefined,
        color: color?.trim() || undefined,
        createdAt: new Date().toISOString(),
      };
      mutateWorkspace((prev) => {
        const siblings = (prev.streamPlaylistFolders ?? []).filter(
          (f) => (f.parentId ?? null) === (parentId ?? null),
        );
        const orderedOrders = siblings
          .map((f) => f.sortOrder)
          .filter((n): n is number => typeof n === "number" && Number.isFinite(n));
        const nextCreated =
          orderedOrders.length > 0
            ? { ...created, sortOrder: Math.max(...orderedOrders) + 1 }
            : created;
        return {
          ...prev,
          streamPlaylistFolders: [...(prev.streamPlaylistFolders ?? []), nextCreated],
        };
      });
      pushToast(`Created playlist folder "${trimmed}"`, "success");
      return created;
    },
    [mutateWorkspace, pushToast],
  );

  const updateStreamPlaylistFolder = useCallback(
    (id: string, patch: Partial<StreamPlaylistFolder>) => {
      mutateWorkspace((prev) => ({
        ...prev,
        streamPlaylistFolders: (prev.streamPlaylistFolders ?? []).map((f) =>
          f.id === id ? { ...f, ...patch } : f,
        ),
      }));
    },
    [mutateWorkspace],
  );

  const reorderStreamPlaylistFolders = useCallback(
    (
      draggedId: string,
      targetId: string,
      position: "before" | "after" | "inside",
    ) => {
      if (!draggedId || !targetId || draggedId === targetId) return;
      const compareFolders = (a: StreamPlaylistFolder, b: StreamPlaylistFolder) => {
        const ao =
          typeof a.sortOrder === "number" && Number.isFinite(a.sortOrder)
            ? a.sortOrder
            : null;
        const bo =
          typeof b.sortOrder === "number" && Number.isFinite(b.sortOrder)
            ? b.sortOrder
            : null;
        if (ao !== null && bo !== null && ao !== bo) return ao - bo;
        if (ao !== null && bo === null) return -1;
        if (ao === null && bo !== null) return 1;
        return a.name.localeCompare(b.name);
      };

      mutateWorkspace((prev) => {
        const current = prev.streamPlaylistFolders ?? [];
        const byId = new Map(current.map((f) => [f.id, f]));
        const dragged = byId.get(draggedId);
        const target = byId.get(targetId);
        if (!dragged || !target) return prev;

        const nextParentId =
          position === "inside" ? target.id : (target.parentId ?? null);

        let cursor: string | null | undefined = nextParentId;
        const seen = new Set<string>();
        while (cursor && !seen.has(cursor)) {
          if (cursor === draggedId) return prev;
          seen.add(cursor);
          cursor = byId.get(cursor)?.parentId ?? null;
        }

        const updatedDragged: StreamPlaylistFolder =
          (dragged.parentId ?? null) === nextParentId
            ? dragged
            : { ...dragged, parentId: nextParentId };

        const siblings = current
          .filter(
            (f) =>
              f.id !== draggedId &&
              (f.parentId && byId.has(f.parentId) ? f.parentId : null) ===
                nextParentId,
          )
          .sort(compareFolders);

        if (position === "inside") {
          siblings.push(updatedDragged);
        } else {
          const targetIdx = siblings.findIndex((f) => f.id === targetId);
          if (targetIdx === -1) return prev;
          const insertIdx = position === "before" ? targetIdx : targetIdx + 1;
          siblings.splice(insertIdx, 0, updatedDragged);
        }

        const orderBySiblingId = new Map<string, number>();
        siblings.forEach((f, idx) => orderBySiblingId.set(f.id, idx));

        const nextFolders = current.map((f) => {
          const base = f.id === draggedId ? updatedDragged : f;
          const nextOrder = orderBySiblingId.get(base.id);
          if (nextOrder !== undefined) {
            return { ...base, sortOrder: nextOrder };
          }
          return base;
        });

        return {
          ...prev,
          streamPlaylistFolders: nextFolders,
        };
      });
    },
    [mutateWorkspace],
  );

  const deleteStreamPlaylistFolder = useCallback(
    (id: string) => {
      mutateWorkspace((prev) => {
        const folders = prev.streamPlaylistFolders ?? [];
        const target = folders.find((f) => f.id === id);
        const fallbackParent = target?.parentId ?? null;
        return {
          ...prev,
          streamPlaylistFolders: folders
            .filter((f) => f.id !== id)
            .map((f) =>
              f.parentId === id ? { ...f, parentId: fallbackParent } : f,
            ),
          streamPresets: prev.streamPresets.map((p) =>
            p.folderId === id ? { ...p, folderId: fallbackParent } : p,
          ),
        };
      });
      pushToast("Playlist folder deleted");
    },
    [mutateWorkspace, pushToast],
  );

  const updateStreamerState = useCallback(
    (patch: Partial<StreamerState>) => {
      const { masterVolume, sidebarOpen, ...syncPatch } = patch;
      if (masterVolume !== undefined) {
        setStreamerLocalMasterVolume(masterVolume);
      }
      if (sidebarOpen !== undefined) {
        setStreamerLocalSidebarOpen(sidebarOpen);
      }
      if (Object.keys(syncPatch).length === 0) {
        return;
      }
      mutateWorkspace((prev) => ({
        ...prev,
        streamerState: { ...prev.streamerState, ...syncPatch },
      }));
    },
    [mutateWorkspace],
  );

  const updateActiveTabSettings = useCallback(
    (
      patch: Partial<
        Pick<
          StreamPreset,
          | "layoutMode"
          | "customRows"
          | "customCols"
          | "viewMode"
          | "sizingMode"
          | "playerMode"
          | "spotlightStreamId"
        >
      >,
      targetTabKey?: string | null,
    ) => {
      const {
        layoutMode,
        customRows,
        customCols,
        viewMode,
        sizingMode,
        playerMode,
        spotlightStreamId,
      } = patch;

      const localLayoutPatch: Partial<StreamerLocalTabLayout> = {};
      if (layoutMode !== undefined) localLayoutPatch.layoutMode = layoutMode;
      if (customRows !== undefined) localLayoutPatch.customRows = customRows;
      if (customCols !== undefined) localLayoutPatch.customCols = customCols;
      if (viewMode !== undefined) localLayoutPatch.viewMode = viewMode;
      if (sizingMode !== undefined) localLayoutPatch.sizingMode = sizingMode;
      if (playerMode !== undefined) localLayoutPatch.playerMode = playerMode;

      if (Object.keys(localLayoutPatch).length > 0) {
        const ws = latestWorkspaceRef.current;
        const resolvedKey =
          (targetTabKey !== undefined
            ? targetTabKey
            : ws.streamerState.activeTabKey) || "scratch";
        const fallbackPreset =
          resolvedKey !== "scratch"
            ? ws.streamPresets.find((p) => p.id === resolvedKey)
            : undefined;
        setStreamerTabLocalLayout(
          resolvedKey,
          localLayoutPatch,
          fallbackPreset ?? ws.streamerState,
        );
      }

      if (spotlightStreamId !== undefined) {
        mutateWorkspace((prev) => {
          const presetIdx = resolveTargetPresetIndex(prev, targetTabKey);
          if (presetIdx !== -1) {
            const nextPresets = [...prev.streamPresets];
            nextPresets[presetIdx] = {
              ...nextPresets[presetIdx],
              spotlightStreamId,
            };
            return { ...prev, streamPresets: nextPresets };
          }
          return {
            ...prev,
            streamerState: {
              ...prev.streamerState,
              spotlightStreamId,
            },
          };
        });
      }
    },
    [mutateWorkspace],
  );

  const openStreamPlaylistTab = useCallback(
    (presetId: string, options?: { preview?: boolean }) => {
      mutateLocalWorkspace((prev) => {
        if (!prev.streamPresets.some((p) => p.id === presetId)) return prev;
        const currentOpen = prev.streamerState.openPresetIds ?? [];
        const currentPreview = prev.streamerState.previewPresetId ?? null;
        const currentActive = prev.streamerState.activeTabKey ?? null;
        const isPreviewRequest =
          Boolean(options?.preview) && !isMobileStreamerDevice();

        let nextOpen: string[];
        let nextPreview: string | null;

        if (isPreviewRequest) {
          if (currentOpen.includes(presetId)) {
            // Already open (permanent or already the active preview tab): just focus it
            nextOpen = currentOpen;
            nextPreview = currentPreview;
          } else if (currentActive && currentActive === currentPreview) {
            // Replace the active preview tab in place
            const oldIdx = currentOpen.indexOf(currentPreview);
            nextOpen = currentOpen.filter((id) => id !== currentPreview);
            const insertIdx =
              oldIdx >= 0 ? Math.min(oldIdx, nextOpen.length) : nextOpen.length;
            nextOpen.splice(insertIdx, 0, presetId);
            nextPreview = presetId;
          } else {
            // Remove any old preview tab elsewhere and insert immediately after the active tab
            nextOpen = currentPreview
              ? currentOpen.filter((id) => id !== currentPreview)
              : [...currentOpen];
            let insertIdx = nextOpen.length;
            if (currentActive === "scratch") {
              insertIdx = 0;
            } else if (currentActive) {
              const activeIdx = nextOpen.indexOf(currentActive);
              if (activeIdx !== -1) insertIdx = activeIdx + 1;
            }
            nextOpen.splice(insertIdx, 0, presetId);
            nextPreview = presetId;
          }
        } else {
          if (currentOpen.includes(presetId)) {
            nextOpen = currentOpen;
            nextPreview = currentPreview === presetId ? null : currentPreview;
          } else {
            nextOpen = [...currentOpen];
            let insertIdx = nextOpen.length;
            if (currentActive === "scratch") {
              insertIdx = 0;
            } else if (currentActive) {
              const activeIdx = nextOpen.indexOf(currentActive);
              if (activeIdx !== -1) insertIdx = activeIdx + 1;
            }
            nextOpen.splice(insertIdx, 0, presetId);
            nextPreview = currentPreview;
          }
        }

        const nextStreamerState: StreamerState = {
          ...prev.streamerState,
          openPresetIds: nextOpen,
          previewPresetId: nextPreview,
          activeTabKey: presetId,
          activePresetId: presetId,
        };
        saveStreamerLocalTabsFromState(nextStreamerState, false);
        return {
          ...prev,
          streamerState: nextStreamerState,
        };
      });
    },
    [mutateLocalWorkspace],
  );

  const promoteStreamPreviewTab = useCallback(
    (presetId?: string) => {
      mutateLocalWorkspace((prev) => {
        const currentPreview = prev.streamerState.previewPresetId ?? null;
        if (!currentPreview) return prev;
        if (presetId && currentPreview !== presetId) return prev;
        const nextStreamerState: StreamerState = {
          ...prev.streamerState,
          previewPresetId: null,
        };
        saveStreamerLocalTabsFromState(nextStreamerState, false);
        return {
          ...prev,
          streamerState: nextStreamerState,
        };
      });
    },
    [mutateLocalWorkspace],
  );

  const openScratchMixTab = useCallback(() => {
    mutateLocalWorkspace((prev) => {
      const nextStreamerState: StreamerState = {
        ...prev.streamerState,
        scratchTabOpen: true,
        activeTabKey: "scratch",
        activePresetId: null,
      };
      saveStreamerLocalTabsFromState(nextStreamerState, false);
      return {
        ...prev,
        streamerState: nextStreamerState,
      };
    });
  }, [mutateLocalWorkspace]);

  const closeStreamTab = useCallback(
    (tabKey: string) => {
      mutateLocalWorkspace((prev) => {
        const currentOpen = prev.streamerState.openPresetIds ?? [];
        const currentPreview = prev.streamerState.previewPresetId ?? null;
        const currentScratch = Boolean(prev.streamerState.scratchTabOpen);
        const currentActive = prev.streamerState.activeTabKey ?? null;

        if (tabKey === "scratch") {
          const nextActive =
            currentActive === "scratch"
              ? currentOpen[0] ?? null
              : currentActive;
          const nextStreamerState: StreamerState = {
            ...prev.streamerState,
            scratchTabOpen: false,
            activeTabKey: nextActive,
            activePresetId:
              nextActive && nextActive !== "scratch" ? nextActive : null,
          };
          saveStreamerLocalTabsFromState(nextStreamerState, false);
          return {
            ...prev,
            streamerState: nextStreamerState,
          };
        }

        const closedIdx = currentOpen.indexOf(tabKey);
        if (closedIdx === -1) return prev;
        const nextOpen = currentOpen.filter((id) => id !== tabKey);
        const nextPreview = currentPreview === tabKey ? null : currentPreview;
        let nextActive = currentActive;
        if (currentActive === tabKey) {
          nextActive =
            nextOpen[closedIdx - 1] ??
            nextOpen[closedIdx] ??
            (currentScratch ? "scratch" : null);
        }
        const nextStreamerState: StreamerState = {
          ...prev.streamerState,
          openPresetIds: nextOpen,
          previewPresetId: nextPreview,
          activeTabKey: nextActive,
          activePresetId:
            nextActive && nextActive !== "scratch" ? nextActive : null,
        };
        saveStreamerLocalTabsFromState(nextStreamerState, false);
        return {
          ...prev,
          streamerState: nextStreamerState,
        };
      });
    },
    [mutateLocalWorkspace],
  );

  const closeOtherStreamTabs = useCallback(
    (keepTabKey: string) => {
      mutateLocalWorkspace((prev) => {
        if (keepTabKey === "scratch") {
          const nextStreamerState: StreamerState = {
            ...prev.streamerState,
            openPresetIds: [],
            previewPresetId: null,
            scratchTabOpen: true,
            activeTabKey: "scratch",
            activePresetId: null,
          };
          saveStreamerLocalTabsFromState(nextStreamerState, false);
          return {
            ...prev,
            streamerState: nextStreamerState,
          };
        }
        if (!prev.streamPresets.some((p) => p.id === keepTabKey)) return prev;
        const currentPreview = prev.streamerState.previewPresetId ?? null;
        const nextStreamerState: StreamerState = {
          ...prev.streamerState,
          openPresetIds: [keepTabKey],
          previewPresetId: currentPreview === keepTabKey ? keepTabKey : null,
          scratchTabOpen: false,
          activeTabKey: keepTabKey,
          activePresetId: keepTabKey,
        };
        saveStreamerLocalTabsFromState(nextStreamerState, false);
        return {
          ...prev,
          streamerState: nextStreamerState,
        };
      });
    },
    [mutateLocalWorkspace],
  );

  const closeAllStreamTabs = useCallback(() => {
    mutateLocalWorkspace((prev) => {
      const nextStreamerState: StreamerState = {
        ...prev.streamerState,
        openPresetIds: [],
        previewPresetId: null,
        scratchTabOpen: false,
        activeTabKey: null,
        activePresetId: null,
      };
      saveStreamerLocalTabsFromState(nextStreamerState, false);
      return {
        ...prev,
        streamerState: nextStreamerState,
      };
    });
  }, [mutateLocalWorkspace]);

  const reorderStreamTabs = useCallback(
    (
      draggedPresetId: string,
      targetPresetId: string,
      position: "before" | "after",
    ) => {
      if (!draggedPresetId || !targetPresetId || draggedPresetId === targetPresetId) {
        return;
      }
      mutateLocalWorkspace((prev) => {
        const currentOpen = [...(prev.streamerState.openPresetIds ?? [])];
        const fromIdx = currentOpen.indexOf(draggedPresetId);
        if (fromIdx === -1) return prev;
        currentOpen.splice(fromIdx, 1);
        const targetIdx = currentOpen.indexOf(targetPresetId);
        if (targetIdx === -1) return prev;
        const insertIdx = position === "before" ? targetIdx : targetIdx + 1;
        currentOpen.splice(insertIdx, 0, draggedPresetId);
        const nextStreamerState: StreamerState = {
          ...prev.streamerState,
          openPresetIds: currentOpen,
        };
        saveStreamerLocalTabsFromState(nextStreamerState, false);
        return {
          ...prev,
          streamerState: nextStreamerState,
        };
      });
    },
    [mutateLocalWorkspace],
  );

  const createNewStreamPlaylistTab = useCallback(
    (options?: {
      name?: string;
      folderId?: string | null;
      fromScratch?: boolean;
      streamIds?: string[];
      slots?: StackSlot[];
      viewMode?: StreamViewMode;
      layoutMode?: StreamLayoutMode;
      customCols?: number;
      playerMode?: "clean" | "native";
    }): StreamPreset => {
      const ws = latestWorkspaceRef.current;
      const resolvedName = options?.name?.trim() || "Untitled";
      const scratch = ws.streamerState;
      const createdId = uid("preset");
      const localAudio = loadStreamerLocalAudioPrefs();
      const validIdsSet = new Set(ws.streams.map((s) => s.id));
      const explicitStreamIds = Array.isArray(options?.streamIds)
        ? Array.from(new Set(options.streamIds)).filter((id) =>
            validIdsSet.has(id),
          )
        : [];
      const explicitSlots = Array.isArray(options?.slots)
        ? options.slots.filter((sl) => sl && validIdsSet.has(sl.streamId))
        : [];
      const preparedFromSlots = options?.fromScratch
        ? (scratch.activeSlots ?? []).map((sl) => {
            const resolvedAudio = resolveStreamerLocalSlotAudio(
              "scratch",
              sl,
              localAudio,
            );
            return {
              newSlotId: uid("slot"),
              resolvedAudio,
              syncSlot: stripSlotToSyncDefaults({
                ...sl,
                slotId: "",
              }),
            };
          })
        : explicitSlots.length > 0
          ? explicitSlots.map((sl) => {
              const resolvedAudio = extractSlotAudioSettings(sl);
              return {
                newSlotId: uid("slot"),
                resolvedAudio,
                syncSlot: stripSlotToSyncDefaults({
                  ...sl,
                  slotId: "",
                }),
              };
            })
          : [];
      const sourceSlots: StackSlot[] =
        preparedFromSlots.length > 0
          ? preparedFromSlots.map((entry) => ({
              ...entry.syncSlot,
              slotId: entry.newSlotId,
            }))
          : explicitStreamIds.map((sid) => createDefaultSlot(sid));
      if (preparedFromSlots.length > 0) {
        setStreamerLocalSlotsAudioBatch(
          createdId,
          preparedFromSlots.map((entry) => ({
            slotId: entry.newSlotId,
            patch: extractSlotAudioSettings(entry.resolvedAudio),
          })),
        );
        if (options?.fromScratch) {
          removeStreamerLocalSlotsForTab("scratch");
        }
      }
      const baseLayout = options?.fromScratch
        ? resolveStreamerTabLocalLayout("scratch", scratch)
        : resolveStreamerTabLocalLayout(null);
      const nextLocalLayout = {
        ...baseLayout,
        ...(options?.viewMode ? { viewMode: options.viewMode } : {}),
        ...(options?.layoutMode ? { layoutMode: options.layoutMode } : {}),
        ...(typeof options?.customCols === "number"
          ? { customCols: options.customCols }
          : {}),
        ...(options?.playerMode ? { playerMode: options.playerMode } : {}),
      };
      if (
        options?.fromScratch ||
        options?.viewMode ||
        options?.layoutMode ||
        typeof options?.customCols === "number" ||
        options?.playerMode
      ) {
        setStreamerTabLocalLayout(createdId, nextLocalLayout);
      }
      const created: StreamPreset = {
        id: createdId,
        name: resolvedName,
        folderId: options?.folderId ?? null,
        layoutMode: nextLocalLayout.layoutMode,
        customRows: nextLocalLayout.customRows,
        customCols: nextLocalLayout.customCols,
        viewMode: nextLocalLayout.viewMode,
        sizingMode: nextLocalLayout.sizingMode,
        playerMode: nextLocalLayout.playerMode,
        streamIds: sourceSlots.map((sl) => sl.streamId),
        slots: sourceSlots,
        spotlightStreamId: options?.fromScratch
          ? scratch.spotlightStreamId
          : sourceSlots[0]?.streamId ?? null,
        createdAt: new Date().toISOString(),
      };
      mutateWorkspace((prev) => {
        const currentOpen = prev.streamerState.openPresetIds ?? [];
        const nextStreamerState: StreamerState = {
          ...prev.streamerState,
          openPresetIds: [...currentOpen, created.id],
          activeTabKey: created.id,
          activePresetId: created.id,
          ...(options?.fromScratch
            ? {
                activeSlots: [],
                activeStreamIds: [],
                spotlightStreamId: null,
                scratchTabOpen: false,
              }
            : {}),
        };
        saveStreamerLocalTabsFromState(nextStreamerState, false);
        return {
          ...prev,
          streamPresets: [created, ...prev.streamPresets],
          streamerState: nextStreamerState,
        };
      });
      if (
        options?.fromScratch ||
        explicitSlots.length > 0 ||
        explicitStreamIds.length > 0
      ) {
        pushToast(`Saved playlist "${resolvedName}"`, "success");
      }
      return created;
    },
    [mutateWorkspace, pushToast],
  );

  const moveStreamPlaylistToFolder = useCallback(
    (presetId: string, folderId: string | null) => {
      mutateWorkspace((prev) => ({
        ...prev,
        streamPresets: prev.streamPresets.map((p) =>
          p.id === presetId ? { ...p, folderId } : p,
        ),
      }));
    },
    [mutateWorkspace],
  );

  const saveStreamPreset = useCallback(
    (name: string, folderIdOrCategory?: string | null): StreamPreset => {
      const ws = latestWorkspaceRef.current;
      const activeKey = ws.streamerState.activeTabKey ?? null;
      const activePreset =
        activeKey && activeKey !== "scratch"
          ? ws.streamPresets.find((p) => p.id === activeKey) ?? null
          : null;

      const sourceTabKey = activePreset ? activePreset.id : "scratch";
      const localAudio = loadStreamerLocalAudioPrefs();
      const rawSourceSlots = activePreset
        ? activePreset.slots ?? []
        : ws.streamerState.activeSlots ?? [];
      const createdId = uid("preset");
      const preparedSlots = rawSourceSlots.map((sl) => {
        const newSlotId = uid("slot");
        const resolvedAudio = resolveStreamerLocalSlotAudio(
          sourceTabKey,
          sl,
          localAudio,
        );
        return {
          newSlotId,
          resolvedAudio,
          syncSlot: stripSlotToSyncDefaults({ ...sl, slotId: newSlotId }),
        };
      });
      const sourceSlots = preparedSlots.map((entry) => entry.syncSlot);
      if (preparedSlots.length > 0) {
        setStreamerLocalSlotsAudioBatch(
          createdId,
          preparedSlots.map((entry) => ({
            slotId: entry.newSlotId,
            patch: extractSlotAudioSettings(entry.resolvedAudio),
          })),
        );
      }
      if (!activePreset) {
        removeStreamerLocalSlotsForTab("scratch");
      }

      const trimmed = name.trim() || "Untitled";
      let resolvedFolderId: string | null = null;
      if (folderIdOrCategory) {
        const folders = ws.streamPlaylistFolders ?? [];
        const byId = folders.find((f) => f.id === folderIdOrCategory);
        if (byId) {
          resolvedFolderId = byId.id;
        } else {
          const byName = folders.find(
            (f) => f.name.trim().toLowerCase() === folderIdOrCategory.trim().toLowerCase(),
          );
          resolvedFolderId = byName?.id ?? null;
        }
      } else if (activePreset) {
        resolvedFolderId = activePreset.folderId ?? null;
      }

      const sourceLayout = resolveStreamerTabLocalLayout(
        activePreset ? activePreset.id : "scratch",
        activePreset ?? ws.streamerState,
      );
      setStreamerTabLocalLayout(createdId, sourceLayout);

      const created: StreamPreset = {
        id: createdId,
        name: trimmed,
        folderId: resolvedFolderId,
        layoutMode: sourceLayout.layoutMode,
        customRows: sourceLayout.customRows,
        customCols: sourceLayout.customCols,
        viewMode: sourceLayout.viewMode,
        sizingMode: sourceLayout.sizingMode,
        playerMode: sourceLayout.playerMode,
        streamIds: sourceSlots.map((sl) => sl.streamId),
        slots: sourceSlots,
        spotlightStreamId: activePreset
          ? activePreset.spotlightStreamId
          : ws.streamerState.spotlightStreamId,
        createdAt: new Date().toISOString(),
      };
      mutateWorkspace((prev) => {
        const currentOpen = prev.streamerState.openPresetIds ?? [];
        const promoteFromScratch = !activePreset;
        const nextStreamerState: StreamerState = {
          ...prev.streamerState,
          openPresetIds: [...currentOpen, created.id],
          activeTabKey: created.id,
          activePresetId: created.id,
          ...(promoteFromScratch
            ? {
                activeSlots: [],
                activeStreamIds: [],
                spotlightStreamId: null,
                scratchTabOpen: false,
              }
            : {}),
        };
        saveStreamerLocalTabsFromState(nextStreamerState, false);
        return {
          ...prev,
          streamPresets: [created, ...prev.streamPresets],
          streamerState: nextStreamerState,
        };
      });
      pushToast(`Saved playlist "${trimmed}"`, "success");
      return created;
    },
    [mutateWorkspace, pushToast],
  );

  const loadStreamPreset = useCallback(
    (presetId: string, mode: "replace" | "append" = "replace") => {
      const currentWs = latestWorkspaceRef.current;
      const preset = currentWs.streamPresets.find((p) => p.id === presetId);
      if (!preset) return;
      const validIdsSet = new Set(currentWs.streams.map((s) => s.id));
      const localAudio = loadStreamerLocalAudioPrefs();
      const preparedSlots =
        Array.isArray(preset.slots) && preset.slots.length > 0
          ? preset.slots
              .filter((sl) => validIdsSet.has(sl.streamId))
              .map((sl) => {
                const newSlotId = uid("slot");
                const resolvedAudio = resolveStreamerLocalSlotAudio(
                  presetId,
                  sl,
                  localAudio,
                );
                return {
                  newSlotId,
                  resolvedAudio,
                  syncSlot: stripSlotToSyncDefaults({ ...sl, slotId: newSlotId }),
                };
              })
          : preset.streamIds
              .filter((sid) => validIdsSet.has(sid))
              .map((sid) => {
                const syncSlot = stripSlotToSyncDefaults(createDefaultSlot(sid));
                return {
                  newSlotId: syncSlot.slotId,
                  resolvedAudio: syncSlot,
                  syncSlot,
                };
              });
      const restoredSlots: StackSlot[] = preparedSlots.map(
        (entry) => entry.syncSlot,
      );

      if (mode === "append") {
        if (restoredSlots.length === 0) {
          pushToast(`"${preset.name}" has no saved tracks to layer`, "error");
          return;
        }
        const activeKeySnapshot = currentWs.streamerState.activeTabKey ?? null;
        const targetPresetIdx = resolveTargetPresetIndex(
          currentWs,
          activeKeySnapshot,
        );
        const targetLocalKey =
          targetPresetIdx !== -1
            ? currentWs.streamPresets[targetPresetIdx].id
            : "scratch";
        setStreamerLocalSlotsAudioBatch(
          targetLocalKey,
          preparedSlots.map((entry) => ({
            slotId: entry.newSlotId,
            patch: extractSlotAudioSettings(entry.resolvedAudio),
          })),
        );
        mutateWorkspace((prev) => {
          const activeKey = prev.streamerState.activeTabKey ?? null;
          return applySlotsUpdateToTab(
            prev,
            activeKey,
            (slots) => [...slots, ...restoredSlots],
            {
              openScratchIfClosed: !activeKey || activeKey === "scratch",
              spotlightFallback: restoredSlots[0]?.streamId || null,
            },
          );
        });
        pushToast(
          `Layered playlist "${preset.name}" (+${restoredSlots.length} ${restoredSlots.length === 1 ? "track" : "tracks"})`,
          "success",
        );
        return;
      }

      openStreamPlaylistTab(presetId);
    },
    [mutateWorkspace, openStreamPlaylistTab, pushToast],
  );

  const updateStreamPreset = useCallback(
    (
      presetId: string,
      patch: Partial<
        Pick<
          StreamPreset,
          | "name"
          | "icon"
          | "category"
          | "folderId"
          | "pinned"
          | "sortOrder"
          | "layoutMode"
          | "customRows"
          | "customCols"
          | "viewMode"
          | "sizingMode"
          | "playerMode"
        >
      >,
    ) => {
      mutateWorkspace((prev) => ({
        ...prev,
        streamPresets: prev.streamPresets.map((p) => {
          if (p.id !== presetId) return p;
          return {
            ...p,
            ...patch,
            name:
              typeof patch.name === "string"
                ? patch.name.trim() || p.name
                : p.name,
            category:
              typeof patch.category === "string"
                ? patch.category.trim() || "General"
                : p.category,
          };
        }),
      }));
    },
    [mutateWorkspace],
  );

  const updateStreamPresetMix = useCallback(
    (presetId: string) => {
      const ws = latestWorkspaceRef.current;
      const targetName = ws.streamPresets.find((p) => p.id === presetId)?.name;
      const scratchLocal = resolveStreamerTabLocalLayout(
        "scratch",
        ws.streamerState,
      );
      setStreamerTabLocalLayout(presetId, scratchLocal);
      const localAudio = loadStreamerLocalAudioPrefs();
      const scratchSlots = ws.streamerState.activeSlots ?? [];
      const prepared = scratchSlots.map((sl) => {
        const newSlotId = uid("slot");
        const resolvedAudio = resolveStreamerLocalSlotAudio(
          "scratch",
          sl,
          localAudio,
        );
        return {
          newSlotId,
          resolvedAudio,
          syncSlot: stripSlotToSyncDefaults({ ...sl, slotId: newSlotId }),
        };
      });
      removeStreamerLocalSlotsForTab(presetId);
      if (prepared.length > 0) {
        setStreamerLocalSlotsAudioBatch(
          presetId,
          prepared.map((entry) => ({
            slotId: entry.newSlotId,
            patch: extractSlotAudioSettings(entry.resolvedAudio),
          })),
        );
      }
      const nextSyncSlots = prepared.map((entry) => entry.syncSlot);
      mutateWorkspace((prev) => {
        const currentStreamer = prev.streamerState;
        return {
          ...prev,
          streamPresets: prev.streamPresets.map((p) =>
            p.id === presetId
              ? {
                  ...p,
                  ...scratchLocal,
                  streamIds: nextSyncSlots.map((sl) => sl.streamId),
                  slots: nextSyncSlots,
                  spotlightStreamId: currentStreamer.spotlightStreamId,
                }
              : p,
          ),
        };
      });
      if (targetName) {
        pushToast(`Updated mix for "${targetName}"`, "success");
      }
    },
    [mutateWorkspace, pushToast],
  );

  const reorderStreamPresets = useCallback(
    (orderedPresetIds: string[]) => {
      if (orderedPresetIds.length === 0) return;
      const indexById = new Map<string, number>();
      orderedPresetIds.forEach((id, idx) => indexById.set(id, idx));
      mutateWorkspace((prev) => {
        let nextOrder = orderedPresetIds.length;
        return {
          ...prev,
          streamPresets: prev.streamPresets.map((p) => {
            const idx = indexById.get(p.id);
            return {
              ...p,
              sortOrder: idx !== undefined ? idx : nextOrder++,
            };
          }),
        };
      });
    },
    [mutateWorkspace],
  );

  const reorderStreamPlaylistRow = useCallback(
    (
      draggedId: string,
      targetId: string,
      position: "before" | "after",
      preserveFolder = false,
    ) => {
      if (!draggedId || !targetId || draggedId === targetId) return;
      const comparePresets = (a: StreamPreset, b: StreamPreset) => {
        const ao =
          typeof a.sortOrder === "number" && Number.isFinite(a.sortOrder)
            ? a.sortOrder
            : null;
        const bo =
          typeof b.sortOrder === "number" && Number.isFinite(b.sortOrder)
            ? b.sortOrder
            : null;
        if (ao !== null && bo !== null && ao !== bo) return ao - bo;
        if (ao !== null && bo === null) return -1;
        if (ao === null && bo !== null) return 1;
        return a.name.localeCompare(b.name);
      };

      mutateWorkspace((prev) => {
        const byId = new Map(prev.streamPresets.map((p) => [p.id, p]));
        const dragged = byId.get(draggedId);
        const target = byId.get(targetId);
        if (!dragged || !target) return prev;

        const nextFolderId = preserveFolder
          ? (dragged.folderId ?? null)
          : (target.folderId ?? null);

        const updatedDragged: StreamPreset =
          (dragged.folderId ?? null) === nextFolderId
            ? dragged
            : { ...dragged, folderId: nextFolderId };

        const sortedOthers = prev.streamPresets
          .filter((p) => p.id !== draggedId)
          .sort(comparePresets);

        const targetIdx = sortedOthers.findIndex((p) => p.id === targetId);
        if (targetIdx === -1) return prev;

        const insertIdx = position === "before" ? targetIdx : targetIdx + 1;
        sortedOthers.splice(insertIdx, 0, updatedDragged);

        const orderById = new Map<string, number>();
        sortedOthers.forEach((p, idx) => orderById.set(p.id, idx));

        return {
          ...prev,
          streamPresets: prev.streamPresets.map((p) => {
            const base = p.id === draggedId ? updatedDragged : p;
            const sortOrder = orderById.get(base.id);
            return sortOrder !== undefined ? { ...base, sortOrder } : base;
          }),
        };
      });
    },
    [mutateWorkspace],
  );

  const deleteStreamPreset = useCallback(
    (presetId: string) => {
      mutateWorkspace((prev) => {
        const currentOpen = prev.streamerState.openPresetIds ?? [];
        const closedIdx = currentOpen.indexOf(presetId);
        const nextOpen = currentOpen.filter((id) => id !== presetId);
        const nextPreview =
          prev.streamerState.previewPresetId === presetId
            ? null
            : prev.streamerState.previewPresetId ?? null;
        let nextActiveTab = prev.streamerState.activeTabKey ?? null;
        if (nextActiveTab === presetId) {
          nextActiveTab =
            nextOpen[closedIdx - 1] ??
            nextOpen[closedIdx] ??
            (prev.streamerState.scratchTabOpen ? "scratch" : null);
        }
        const nextStreamerState: StreamerState = {
          ...prev.streamerState,
          openPresetIds: nextOpen,
          previewPresetId: nextPreview,
          activeTabKey: nextActiveTab,
          activePresetId:
            nextActiveTab && nextActiveTab !== "scratch"
              ? nextActiveTab
              : null,
        };
        saveStreamerLocalTabsFromState(nextStreamerState, false);
        return {
          ...prev,
          streamPresets: prev.streamPresets.filter((p) => p.id !== presetId),
          streamerState: nextStreamerState,
        };
      });
      removeStreamerTabLocalLayout(presetId);
      removeStreamerLocalSlotsForTab(presetId);
      pushToast("Playlist deleted");
    },
    [mutateWorkspace, pushToast],
  );

  // Audio Studio actions (100% local per device, matching Library rules)
  const addAudioTrack = useCallback(
    (
      track: Omit<AudioTrackRecord, "id" | "addedAt"> & {
        id?: string;
        addedAt?: number;
      },
    ): AudioTrackRecord => {
      const trackId = track.id || uid("aud");
      const created: AudioTrackRecord = {
        ...track,
        id: trackId,
        coverDataUrl: externalizeAudioCoverSync(trackId, track.coverDataUrl),
        addedAt: track.addedAt ?? Date.now(),
        tags: Array.isArray(track.tags) ? track.tags : [],
        folderIds: Array.isArray(track.folderIds)
          ? track.folderIds
          : track.folderId
            ? [track.folderId]
            : [],
        currentPositionSeconds: track.currentPositionSeconds ?? 0,
        playCount: track.playCount ?? 0,
        lastPlayedAt: track.lastPlayedAt ?? null,
      };
      mutateWorkspace((prev) => ({
        ...prev,
        audioTracks: [created, ...(prev.audioTracks ?? [])],
      }));
      return created;
    },
    [mutateWorkspace],
  );

  const updateAudioTrack = useCallback(
    (id: string, patch: Partial<AudioTrackRecord>) => {
      let nextPatch = patch;
      if ("coverDataUrl" in patch) {
        if (!patch.coverDataUrl) {
          deleteCachedAudioCover(id);
          void audioCoverDb.deleteCover(id).catch(() => undefined);
        } else if (isDataImageUrl(patch.coverDataUrl)) {
          nextPatch = {
            ...patch,
            coverDataUrl: externalizeAudioCoverSync(id, patch.coverDataUrl),
          };
        }
      }
      const touchesMetadata = (
        Object.keys(patch) as Array<keyof AudioTrackRecord>
      ).some((k) => AUDIO_METADATA_EDIT_KEYS.has(k));
      if (touchesMetadata && nextPatch.updatedAt === undefined) {
        nextPatch = { ...nextPatch, updatedAt: Date.now() };
      }
      mutateWorkspace((prev) => ({
        ...prev,
        audioTracks: (prev.audioTracks ?? []).map((t) =>
          t.id === id ? { ...t, ...nextPatch } : t,
        ),
      }));
    },
    [mutateWorkspace],
  );

  const upsertPulledAudioTrack = useCallback(
    (
      trackId: string,
      patch: Partial<AudioTrackRecord>,
      remoteMeta?: R2SyncedAudioTrackMeta,
    ) => {
      const nextPatch =
        "coverDataUrl" in patch && isDataImageUrl(patch.coverDataUrl)
          ? {
              ...patch,
              coverDataUrl: externalizeAudioCoverSync(
                trackId,
                patch.coverDataUrl,
              ),
            }
          : patch;
      mutateWorkspace((prev) => {
        const tracks = prev.audioTracks ?? [];
        const existingIdx = tracks.findIndex((t) => t.id === trackId);
        let nextTracks: AudioTrackRecord[];
        if (existingIdx !== -1) {
          nextTracks = tracks.map((t, i) => {
            if (i !== existingIdx) return t;
            if (!remoteMeta) return { ...t, ...nextPatch };
            const localMetaTs = t.updatedAt ?? t.addedAt ?? 0;
            const remoteMetaTs = remoteMeta.updatedAt ?? remoteMeta.addedAt ?? 0;
            const keepLocalMeta = localMetaTs > remoteMetaTs;
            const localPlayedTs = t.lastPlayedAt ?? 0;
            const remotePlayedTs = remoteMeta.lastPlayedAt ?? 0;
            const keepLocalPlayback = localPlayedTs > remotePlayedTs;
            const { coverKey: _ck, ...cleanRemote } = remoteMeta;
            return {
              ...(keepLocalMeta ? t : { ...t, ...cleanRemote }),
              id: t.id,
              storageMode: t.storageMode,
              externalUri: t.externalUri,
              coverDataUrl: nextPatch.coverDataUrl ?? t.coverDataUrl,
              waveformPeaks:
                t.waveformPeaks && t.waveformPeaks.length > 0
                  ? t.waveformPeaks
                  : remoteMeta.waveformPeaks,
              currentPositionSeconds: keepLocalPlayback
                ? t.currentPositionSeconds
                : remoteMeta.currentPositionSeconds,
              playCount: Math.max(t.playCount, remoteMeta.playCount),
              lastPlayedAt: keepLocalPlayback
                ? t.lastPlayedAt
                : remoteMeta.lastPlayedAt,
              ...nextPatch,
            };
          });
        } else if (remoteMeta) {
          const { coverKey: _ck, ...cleanRemote } = remoteMeta;
          const created: AudioTrackRecord = {
            ...cleanRemote,
            coverDataUrl: null,
            ...nextPatch,
          };
          nextTracks = [created, ...tracks];
        } else {
          return prev;
        }
        return {
          ...prev,
          audioTracks: nextTracks,
        };
      });
    },
    [mutateWorkspace],
  );

  const applyAudioSyncPulled = useCallback(
    (snapshot: AudioSyncSnapshotInput) => {
      const externalizedTracks = snapshot.tracks.map((t) =>
        isDataImageUrl(t.coverDataUrl)
          ? {
              ...t,
              coverDataUrl: externalizeAudioCoverSync(t.id, t.coverDataUrl),
            }
          : t,
      );
      mutateWorkspace((prev) => {
        const validIds = new Set(externalizedTracks.map((t) => t.id));
        const currentState = prev.audioState ?? { ...DEFAULT_AUDIO_STATE };
        const nextSlots = currentState.activeSlots.filter((sl) =>
          validIds.has(sl.trackId),
        );
        const nextQueue = currentState.queueTrackIds.filter((tid) =>
          validIds.has(tid),
        );
        const nextPrimary =
          currentState.primaryTrackId && validIds.has(currentState.primaryTrackId)
            ? currentState.primaryTrackId
            : nextSlots[0]?.trackId || null;

        return {
          ...prev,
          audioTracks: externalizedTracks,
          audioFolders: snapshot.audioFolders,
          audioPlaylists: snapshot.audioPlaylists,
          audioMixPresets: snapshot.audioMixPresets,
          audioState: {
            ...currentState,
            activeSlots: nextSlots,
            queueTrackIds: nextQueue,
            primaryTrackId: nextPrimary,
          },
        };
      });
    },
    [mutateWorkspace],
  );

  const deleteAudioTracks = useCallback(
    async (ids: string[]): Promise<void> => {
      const uniqueIds = Array.from(new Set(ids.filter(Boolean)));
      if (uniqueIds.length === 0) return;
      const deleteSet = new Set(uniqueIds);
      const currentTracks = latestWorkspaceRef.current.audioTracks ?? [];
      const tracksToDeleteRemote = currentTracks.filter((t) =>
        deleteSet.has(t.id),
      );
      const remainingAfterDelete = currentTracks.filter(
        (t) => !deleteSet.has(t.id),
      );

      for (const tid of uniqueIds) deleteCachedAudioCover(tid);
      await Promise.all([
        audioDb.deleteAudioFiles(uniqueIds).catch(() => undefined),
        audioCoverDb.deleteCovers(uniqueIds).catch(() => undefined),
      ]);

      mutateWorkspace((prev) => {
        const tracks = prev.audioTracks ?? [];
        const deletedTracks = tracks.filter((t) => deleteSet.has(t.id));
        const remainingUris = new Set(
          tracks
            .filter((t) => !deleteSet.has(t.id) && t.externalUri)
            .map((t) => t.externalUri!),
        );
        for (const t of deletedTracks) {
          if (t.externalUri && !remainingUris.has(t.externalUri)) {
            void releaseAndroidUri(t.externalUri);
          }
        }

        const currentState = prev.audioState ?? { ...DEFAULT_AUDIO_STATE };
        const nextSlots = currentState.activeSlots.filter(
          (sl) => !deleteSet.has(sl.trackId),
        );
        const nextQueue = currentState.queueTrackIds.filter(
          (tid) => !deleteSet.has(tid),
        );
        const nextQueueIndex =
          nextQueue.length === 0 || currentState.queueIndex == null
            ? null
            : Math.min(currentState.queueIndex, nextQueue.length - 1);
        const nextQueueSlot =
          currentState.queueSlot && !deleteSet.has(currentState.queueSlot.trackId)
            ? currentState.queueSlot
            : nextQueueIndex !== null && nextQueue[nextQueueIndex]
              ? {
                  ...createDefaultAudioSlot(nextQueue[nextQueueIndex], {
                    loop: false,
                  }),
                  slotId: "__queuer__",
                }
              : null;
        const nextPrimary =
          currentState.primaryTrackId && !deleteSet.has(currentState.primaryTrackId)
            ? currentState.primaryTrackId
            : nextSlots[0]?.trackId || null;

        const nextPlaylists = (prev.audioPlaylists ?? []).map((pl) => ({
          ...pl,
          trackIds: pl.trackIds.filter((tid) => !deleteSet.has(tid)),
          updatedAt: Date.now(),
        }));
        const nextPresets = (prev.audioMixPresets ?? [])
          .map((p) => ({
            ...p,
            slots: p.slots.filter((sl) => !deleteSet.has(sl.trackId)),
          }))
          .filter((p) => p.slots.length > 0);

        return {
          ...prev,
          audioTracks: tracks.filter((t) => !deleteSet.has(t.id)),
          audioPlaylists: nextPlaylists,
          audioMixPresets: nextPresets,
          audioState: {
            ...currentState,
            activeSlots: nextSlots,
            queueTrackIds: nextQueue,
            queueIndex: nextQueueIndex,
            queueSlot: nextQueueSlot,
            primaryTrackId: nextPrimary,
          },
        };
      });

      pushToast(
        uniqueIds.length === 1
          ? "Track removed from Audio"
          : `Removed ${uniqueIds.length} tracks from Audio`,
      );

      const audioSyncCfg = loadAudioSyncConfig();
      if (
        latestSyncProviderRef.current !== "gist" &&
        isAudioSyncConfigured(audioSyncCfg) &&
        tracksToDeleteRemote.length > 0
      ) {
        void deleteAudioTracksFromR2(
          tracksToDeleteRemote,
          remainingAfterDelete,
          audioSyncCfg,
        ).catch((err) => {
          pushToast(
            err instanceof Error
              ? `Cloud delete failed: ${err.message}`
              : "Failed to delete audio from R2",
            "error",
          );
        });
      }
    },
    [mutateWorkspace, pushToast],
  );

  const addAudioFolder = useCallback(
    (
      name: string,
      parentId: string | null = null,
      color: AudioFolderRecord["color"] = "slate",
    ): AudioFolderRecord => {
      const created: AudioFolderRecord = {
        id: uid("afld"),
        name: name.trim() || "Untitled Folder",
        parentId,
        color,
        createdAt: Date.now(),
      };
      mutateWorkspace((prev) => ({
        ...prev,
        audioFolders: [...(prev.audioFolders ?? []), created],
      }));
      pushToast(`Created folder "${created.name}"`, "success");
      return created;
    },
    [mutateWorkspace, pushToast],
  );

  const updateAudioFolder = useCallback(
    (id: string, patch: Partial<AudioFolderRecord>) => {
      mutateWorkspace((prev) => ({
        ...prev,
        audioFolders: (prev.audioFolders ?? []).map((f) =>
          f.id === id ? { ...f, ...patch } : f,
        ),
      }));
    },
    [mutateWorkspace],
  );

  const deleteAudioFolder = useCallback(
    (id: string) => {
      mutateWorkspace((prev) => {
        const folders = prev.audioFolders ?? [];
        const target = folders.find((f) => f.id === id);
        const fallbackParent = target?.parentId ?? null;
        return {
          ...prev,
          audioFolders: folders
            .filter((f) => f.id !== id)
            .map((f) =>
              f.parentId === id ? { ...f, parentId: fallbackParent } : f,
            ),
          audioTracks: (prev.audioTracks ?? []).map((t) => {
            const nextFolderIds = (t.folderIds ?? (t.folderId ? [t.folderId] : []))
              .filter((fid) => fid !== id);
            return {
              ...t,
              folderIds: nextFolderIds,
              folderId: nextFolderIds[0] ?? null,
            };
          }),
        };
      });
      pushToast("Folder deleted");
    },
    [mutateWorkspace, pushToast],
  );

  const addAudioPlaylist = useCallback(
    (
      name: string,
      trackIds: string[] = [],
      description = "",
      color: AudioPlaylistRecord["color"] = "ochre",
    ): AudioPlaylistRecord => {
      const now = Date.now();
      const created: AudioPlaylistRecord = {
        id: uid("apl"),
        name: name.trim() || "Untitled Playlist",
        description: description.trim() || undefined,
        color,
        trackIds: Array.from(new Set(trackIds.filter(Boolean))),
        createdAt: now,
        updatedAt: now,
      };
      mutateWorkspace((prev) => ({
        ...prev,
        audioPlaylists: [...(prev.audioPlaylists ?? []), created],
      }));
      pushToast(`Created playlist "${created.name}"`, "success");
      return created;
    },
    [mutateWorkspace, pushToast],
  );

  const updateAudioPlaylist = useCallback(
    (id: string, patch: Partial<AudioPlaylistRecord>) => {
      mutateWorkspace((prev) => ({
        ...prev,
        audioPlaylists: (prev.audioPlaylists ?? []).map((pl) =>
          pl.id === id ? { ...pl, ...patch, updatedAt: Date.now() } : pl,
        ),
      }));
    },
    [mutateWorkspace],
  );

  const deleteAudioPlaylist = useCallback(
    (id: string) => {
      mutateWorkspace((prev) => ({
        ...prev,
        audioPlaylists: (prev.audioPlaylists ?? []).filter((pl) => pl.id !== id),
      }));
      pushToast("Playlist deleted");
    },
    [mutateWorkspace, pushToast],
  );

  const addTracksToPlaylist = useCallback(
    (playlistId: string, trackIds: string[]) => {
      if (trackIds.length === 0) return;
      mutateWorkspace((prev) => ({
        ...prev,
        audioPlaylists: (prev.audioPlaylists ?? []).map((pl) => {
          if (pl.id !== playlistId) return pl;
          const existing = new Set(pl.trackIds);
          const merged = [
            ...pl.trackIds,
            ...trackIds.filter((tid) => !existing.has(tid)),
          ];
          return { ...pl, trackIds: merged, updatedAt: Date.now() };
        }),
      }));
    },
    [mutateWorkspace],
  );

  const removeTrackFromPlaylist = useCallback(
    (playlistId: string, trackId: string) => {
      mutateWorkspace((prev) => ({
        ...prev,
        audioPlaylists: (prev.audioPlaylists ?? []).map((pl) =>
          pl.id === playlistId
            ? {
                ...pl,
                trackIds: pl.trackIds.filter((id) => id !== trackId),
                updatedAt: Date.now(),
              }
            : pl,
        ),
      }));
    },
    [mutateWorkspace],
  );

  const reorderPlaylistTracks = useCallback(
    (playlistId: string, fromIndex: number, toIndex: number) => {
      mutateWorkspace((prev) => ({
        ...prev,
        audioPlaylists: (prev.audioPlaylists ?? []).map((pl) => {
          if (pl.id !== playlistId) return pl;
          const list = [...pl.trackIds];
          if (
            fromIndex < 0 ||
            toIndex < 0 ||
            fromIndex >= list.length ||
            toIndex >= list.length ||
            fromIndex === toIndex
          ) {
            return pl;
          }
          const [moved] = list.splice(fromIndex, 1);
          list.splice(toIndex, 0, moved);
          return { ...pl, trackIds: list, updatedAt: Date.now() };
        }),
      }));
    },
    [mutateWorkspace],
  );

  const reorderAudioTracks = useCallback(
    (sortOrderById: Record<string, number>) => {
      if (Object.keys(sortOrderById).length === 0) return;
      mutateWorkspace((prev) => ({
        ...prev,
        audioTracks: (prev.audioTracks ?? []).map((t) => {
          const nextOrder = sortOrderById[t.id];
          if (typeof nextOrder !== "number" || t.sortOrder === nextOrder) {
            return t;
          }
          return { ...t, sortOrder: nextOrder };
        }),
      }));
    },
    [mutateWorkspace],
  );

  const updateAudioState = useCallback(
    (
      patch:
        | Partial<AudioStudioState>
        | ((prev: AudioStudioState) => AudioStudioState),
    ) => {
      mutateWorkspace((prev) => {
        const current = prev.audioState ?? { ...DEFAULT_AUDIO_STATE };
        const nextState =
          typeof patch === "function" ? patch(current) : { ...current, ...patch };
        return {
          ...prev,
          audioState: nextState,
        };
      });
    },
    [mutateWorkspace],
  );

  const playAudioTrack = useCallback(
    (trackId: string, options?: { replaceMix?: boolean }) => {
      const now = Date.now();
      mutateWorkspace((prev) => {
        const tracks = prev.audioTracks ?? [];
        const exists = tracks.some((t) => t.id === trackId);
        if (!exists) return prev;
        const current = prev.audioState ?? { ...DEFAULT_AUDIO_STATE };
        const existingSlot = current.activeSlots.find(
          (sl) => sl.trackId === trackId,
        );
        let nextSlots: AudioMixSlot[];
        if (options?.replaceMix) {
          nextSlots = [
            existingSlot ||
              createDefaultAudioSlot(trackId, {
                volume: current.activeSlots[0]?.volume ?? 90,
                loop: current.activeSlots[0]?.loop ?? false,
              }),
          ];
        } else if (existingSlot) {
          nextSlots = current.activeSlots;
        } else {
          nextSlots = [...current.activeSlots, createDefaultAudioSlot(trackId)];
        }
        return {
          ...prev,
          audioTracks: tracks.map((t) =>
            t.id === trackId
              ? { ...t, playCount: (t.playCount ?? 0) + 1, lastPlayedAt: now }
              : t,
          ),
          audioState: {
            ...current,
            activeSlots: nextSlots,
            primaryTrackId: trackId,
            activePresetId: null,
          },
        };
      });
    },
    [mutateWorkspace],
  );

  const addAudioMixSlot = useCallback(
    (
      trackId: string,
      overrides?: Partial<Omit<AudioMixSlot, "slotId" | "trackId">>,
    ): AudioMixSlot | null => {
      const tracks = latestWorkspaceRef.current.audioTracks ?? [];
      if (!tracks.some((t) => t.id === trackId)) return null;
      const newSlot = createDefaultAudioSlot(trackId, overrides);
      const now = Date.now();
      mutateWorkspace((prev) => {
        const current = prev.audioState ?? { ...DEFAULT_AUDIO_STATE };
        const nextSlots = [...current.activeSlots, newSlot];
        return {
          ...prev,
          audioTracks: (prev.audioTracks ?? []).map((t) =>
            t.id === trackId
              ? { ...t, playCount: (t.playCount ?? 0) + 1, lastPlayedAt: now }
              : t,
          ),
          audioState: {
            ...current,
            activeSlots: nextSlots,
            primaryTrackId: current.primaryTrackId || trackId,
            activePresetId: null,
          },
        };
      });
      return newSlot;
    },
    [mutateWorkspace],
  );

  const updateAudioMixSlot = useCallback(
    (slotId: string, patch: Partial<AudioMixSlot>) => {
      mutateWorkspace((prev) => {
        const current = prev.audioState ?? { ...DEFAULT_AUDIO_STATE };
        if (slotId === "__queuer__" && current.queueSlot) {
          return {
            ...prev,
            audioState: {
              ...current,
              queueSlot: { ...current.queueSlot, ...patch, slotId: "__queuer__", loop: false },
            },
          };
        }
        return {
          ...prev,
          audioState: {
            ...current,
            activeSlots: current.activeSlots.map((sl) =>
              sl.slotId === slotId ? { ...sl, ...patch } : sl,
            ),
          },
        };
      });
    },
    [mutateWorkspace],
  );

  const updateAllAudioMixSlots = useCallback(
    (updater: (slot: AudioMixSlot) => AudioMixSlot) => {
      mutateWorkspace((prev) => {
        const current = prev.audioState ?? { ...DEFAULT_AUDIO_STATE };
        return {
          ...prev,
          audioState: {
            ...current,
            activeSlots: current.activeSlots.map(updater),
          },
        };
      });
    },
    [mutateWorkspace],
  );

  const removeAudioMixSlot = useCallback(
    (slotId: string) => {
      mutateWorkspace((prev) => {
        const current = prev.audioState ?? { ...DEFAULT_AUDIO_STATE };
        const removed = current.activeSlots.find((sl) => sl.slotId === slotId);
        const nextSlots = current.activeSlots.filter(
          (sl) => sl.slotId !== slotId,
        );
        const stillHasPrimary =
          current.primaryTrackId &&
          nextSlots.some((sl) => sl.trackId === current.primaryTrackId);
        const nextPrimary = stillHasPrimary
          ? current.primaryTrackId
          : removed && current.primaryTrackId === removed.trackId
            ? nextSlots[0]?.trackId || null
            : nextSlots[0]?.trackId || null;
        return {
          ...prev,
          audioState: {
            ...current,
            activeSlots: nextSlots,
            primaryTrackId: nextPrimary,
            activePresetId: null,
          },
        };
      });
    },
    [mutateWorkspace],
  );

  const clearAudioMixSlots = useCallback(() => {
    mutateWorkspace((prev) => ({
      ...prev,
      audioState: {
        ...(prev.audioState ?? DEFAULT_AUDIO_STATE),
        activeSlots: [],
        primaryTrackId: null,
        activePresetId: null,
      },
    }));
    pushToast("Cleared active audio mixer");
  }, [mutateWorkspace, pushToast]);

  const reorderAudioMixSlots = useCallback(
    (fromIndex: number, toIndex: number) => {
      mutateWorkspace((prev) => {
        const current = prev.audioState ?? { ...DEFAULT_AUDIO_STATE };
        const list = [...current.activeSlots];
        if (
          fromIndex < 0 ||
          toIndex < 0 ||
          fromIndex >= list.length ||
          toIndex >= list.length ||
          fromIndex === toIndex
        ) {
          return prev;
        }
        const [moved] = list.splice(fromIndex, 1);
        list.splice(toIndex, 0, moved);
        return {
          ...prev,
          audioState: {
            ...current,
            activeSlots: list,
          },
        };
      });
    },
    [mutateWorkspace],
  );

  const saveAudioMixPreset = useCallback(
    (
      name: string,
      category = "General",
      slotsOverride?: AudioMixSlot[],
    ): AudioMixPreset => {
      const current = latestWorkspaceRef.current.audioState ?? DEFAULT_AUDIO_STATE;
      const trimmed = name.trim() || "Untitled Mix";
      const sourceSlots = slotsOverride ?? current.activeSlots;
      const created: AudioMixPreset = {
        id: uid("amix"),
        name: trimmed,
        category: category.trim() || "General",
        masterVolume: current.masterVolume,
        eqPreset: current.eqPreset,
        slots: sourceSlots.map((sl) => ({ ...sl })),
        createdAt: Date.now(),
      };
      mutateWorkspace((prev) => ({
        ...prev,
        audioMixPresets: [created, ...(prev.audioMixPresets ?? [])],
        audioState: {
          ...(prev.audioState ?? DEFAULT_AUDIO_STATE),
          activePresetId: created.id,
        },
      }));
      pushToast(`Saved mix preset "${trimmed}"`, "success");
      return created;
    },
    [mutateWorkspace, pushToast],
  );

  const loadAudioMixPreset = useCallback(
    (presetId: string) => {
      const currentWs = latestWorkspaceRef.current;
      const preset = (currentWs.audioMixPresets ?? []).find(
        (p) => p.id === presetId,
      );
      if (!preset) return;
      const validIds = new Set((currentWs.audioTracks ?? []).map((t) => t.id));
      const restoredSlots = preset.slots
        .filter((sl) => validIds.has(sl.trackId))
        .map((sl) => ({ ...sl, slotId: uid("aslot") }));
      mutateWorkspace((prev) => ({
        ...prev,
        audioState: {
          ...(prev.audioState ?? DEFAULT_AUDIO_STATE),
          activeSlots: restoredSlots,
          primaryTrackId: restoredSlots[0]?.trackId || null,
          masterVolume: preset.masterVolume ?? 100,
          eqPreset: preset.eqPreset || "flat",
          activePresetId: preset.id,
          mixerExpanded: false,
        },
      }));
      pushToast(`Loaded mix "${preset.name}"`, "success");
    },
    [mutateWorkspace, pushToast],
  );

  const deleteAudioMixPreset = useCallback(
    (presetId: string) => {
      mutateWorkspace((prev) => ({
        ...prev,
        audioMixPresets: (prev.audioMixPresets ?? []).filter(
          (p) => p.id !== presetId,
        ),
        audioState: {
          ...(prev.audioState ?? DEFAULT_AUDIO_STATE),
          activePresetId:
            prev.audioState?.activePresetId === presetId
              ? null
              : prev.audioState?.activePresetId ?? null,
        },
      }));
      pushToast("Mix preset deleted");
    },
    [mutateWorkspace, pushToast],
  );

  const recordAudioPlay = useCallback(
    (trackId: string) => {
      const now = Date.now();
      mutateWorkspace((prev) => ({
        ...prev,
        audioTracks: (prev.audioTracks ?? []).map((t) =>
          t.id === trackId
            ? { ...t, playCount: (t.playCount ?? 0) + 1, lastPlayedAt: now }
            : t,
        ),
      }));
    },
    [mutateWorkspace],
  );

  const setAudioEqPreset = useCallback(
    (eqPreset: AudioEqPreset) => {
      mutateWorkspace((prev) => ({
        ...prev,
        audioState: {
          ...(prev.audioState ?? DEFAULT_AUDIO_STATE),
          eqPreset,
        },
      }));
    },
    [mutateWorkspace],
  );

  // =========================================================================
  // Contacts CRM & Birthday Timeline Sync
  // =========================================================================

  const applyBirthdayEntrySync = (
    entries: Entry[],
    contact: ContactRecord,
  ): Entry[] => {
    const linkedId = `bday-${contact.id}`;
    const filtered = entries.filter((e) => e.id !== linkedId);
    if (contact.archived || !contact.syncBirthdayToTimeline || !contact.birthday) {
      return filtered;
    }
    const info = getNextOccurrenceInfo(contact.birthday);
    if (!info) return filtered;
    const displayName = getContactDisplayName(contact);
    const existing = entries.find((e) => e.id === linkedId);
    const ageText =
      info.turningAge !== null ? ` (Turns ${info.turningAge})` : "";
    const nowIso = new Date().toISOString();
    const syncedEntry: Entry = {
      id: linkedId,
      type: "event",
      title: `${displayName}'s Birthday${ageText}`,
      content: `<p>Synced from Contacts (${displayName}).</p>`,
      createdAt: existing?.createdAt || nowIso,
      updatedAt: nowIso,
      scheduledAt: buildDateAtTime(info.nextDateKey, 9, 0),
      completedAt: null,
      endAt: buildDateAtTime(info.nextDateKey, 10, 0),
      completed: false,
      focusBucket: null,
      source: "timeline",
      eventCategory: "personal",
      attendance: existing?.attendance ?? null,
      tags: ["birthday", "contacts"],
      sourceEntryId: contact.id,
    };
    return [syncedEntry, ...filtered];
  };

  const applyReciprocalLinksForContact = (
    contacts: ContactRecord[],
    prevContact: ContactRecord | null,
    nextContact: ContactRecord,
    relationshipsChanged: boolean,
    nameChanged: boolean,
    nowIso: string,
  ): ContactRecord[] => {
    const nextDisplayName = getContactDisplayName(nextContact);
    const desiredPeerLinkMap = new Map<
      string,
      { relation: string; inverseRelation: string }
    >();
    for (const rel of nextContact.relationships) {
      if (!rel.targetContactId || rel.targetContactId === nextContact.id) continue;
      desiredPeerLinkMap.set(rel.targetContactId, {
        relation: rel.inverseRelation?.trim() || inferInverseRelation(rel.relation),
        inverseRelation: rel.relation,
      });
    }

    const removedPeerIds = new Set<string>();
    if (relationshipsChanged && prevContact) {
      for (const oldRel of prevContact.relationships) {
        if (
          oldRel.targetContactId &&
          !desiredPeerLinkMap.has(oldRel.targetContactId)
        ) {
          removedPeerIds.add(oldRel.targetContactId);
        }
      }
    }

    return contacts.map((peer) => {
      if (peer.id === nextContact.id) return peer;

      const desired = desiredPeerLinkMap.get(peer.id);
      const hasExistingReciprocal = peer.relationships.some(
        (r) => r.targetContactId === nextContact.id,
      );

      // Remove broken reciprocal link when source contact removed the link
      if (removedPeerIds.has(peer.id) && hasExistingReciprocal) {
        return {
          ...peer,
          relationships: peer.relationships.filter(
            (r) => r.targetContactId !== nextContact.id,
          ),
          updatedAt: nowIso,
        };
      }

      if (relationshipsChanged && desired) {
        if (hasExistingReciprocal) {
          let peerMutated = false;
          const nextRels = peer.relationships.map((r) => {
            if (r.targetContactId !== nextContact.id) return r;
            if (
              r.relation === desired.relation &&
              r.inverseRelation === desired.inverseRelation &&
              r.targetName === nextDisplayName
            ) {
              return r;
            }
            peerMutated = true;
            return {
              ...r,
              targetName: nextDisplayName,
              relation: desired.relation,
              inverseRelation: desired.inverseRelation,
            };
          });
          return peerMutated
            ? { ...peer, relationships: nextRels, updatedAt: nowIso }
            : peer;
        }
        return {
          ...peer,
          relationships: [
            ...peer.relationships,
            {
              id: uid("rel"),
              targetContactId: nextContact.id,
              targetName: nextDisplayName,
              relation: desired.relation,
              inverseRelation: desired.inverseRelation,
            },
          ],
          updatedAt: nowIso,
        };
      }

      // Sync targetName on linked peers when this contact's display name changed
      if (nameChanged && hasExistingReciprocal) {
        let peerMutated = false;
        const nextRels = peer.relationships.map((r) => {
          if (r.targetContactId !== nextContact.id) return r;
          if (r.targetName === nextDisplayName) return r;
          peerMutated = true;
          return { ...r, targetName: nextDisplayName };
        });
        return peerMutated
          ? { ...peer, relationships: nextRels, updatedAt: nowIso }
          : peer;
      }

      return peer;
    });
  };

  const addContact = useCallback(
    (draft: Partial<ContactRecord> = {}): ContactRecord => {
      const id = draft.id || uid("cnt");
      const nowIso = new Date().toISOString();
      const firstName = draft.firstName ?? "";
      const lastName = draft.lastName ?? "";
      const seedName = `${firstName} ${lastName} ${draft.company || ""} ${id}`.trim();
      const initialBio = draft.bioHtml ?? "";
      const externalize = shouldExternalizeContactBio(initialBio);
      const derivedBio = externalize
        ? computeContactBioDerivedFields(initialBio)
        : null;
      if (externalize) {
        void saveContactBody(id, initialBio, nowIso, true);
      }
      const created: ContactRecord = {
        id,
        firstName,
        lastName,
        nickname: draft.nickname,
        company: draft.company,
        jobTitle: draft.jobTitle,
        circleIds: Array.isArray(draft.circleIds) ? draft.circleIds : [],
        closeness: draft.closeness ?? "regular",
        customCadenceDays: draft.customCadenceDays ?? null,
        cadencePaused: Boolean(draft.cadencePaused),
        archived: Boolean(draft.archived),
        timeZone: draft.timeZone,
        tags: Array.isArray(draft.tags) ? draft.tags : [],
        favorite: Boolean(draft.favorite),
        phones: Array.isArray(draft.phones) ? draft.phones : [],
        emails: Array.isArray(draft.emails) ? draft.emails : [],
        socialHandles: Array.isArray(draft.socialHandles) ? draft.socialHandles : [],
        addresses: Array.isArray(draft.addresses) ? draft.addresses : [],
        customFields: Array.isArray(draft.customFields) ? draft.customFields : [],
        relationships: Array.isArray(draft.relationships) ? draft.relationships : [],
        checkInLogs: Array.isArray(draft.checkInLogs) ? draft.checkInLogs : [],
        birthday: draft.birthday ?? null,
        anniversary: draft.anniversary ?? null,
        syncBirthdayToTimeline: Boolean(draft.syncBirthdayToTimeline),
        lastContactedAt: draft.lastContactedAt ?? null,
        bioHtml: "",
        bodyExternalized: externalize,
        bioPreview: derivedBio?.bioPreview ?? "",
        bioWordCount: derivedBio?.bioWordCount ?? 0,
        avatarColor: draft.avatarColor || getDeterministicAvatarColor(seedName),
        hasLocalPhoto: Boolean(draft.hasLocalPhoto),
        createdAt: draft.createdAt || nowIso,
        updatedAt: nowIso,
      };
      mutateWorkspace((prev) => {
        const withNew = [created, ...(prev.contacts ?? [])];
        const nextContacts =
          created.relationships.length > 0
            ? applyReciprocalLinksForContact(
                withNew,
                null,
                created,
                true,
                false,
                nowIso,
              )
            : withNew;
        return {
          ...prev,
          contacts: nextContacts,
          entries: applyBirthdayEntrySync(prev.entries, created),
        };
      });
      return created;
    },
    [mutateWorkspace],
  );

  const updateContact = useCallback(
    (id: string, patch: Partial<ContactRecord>) => {
      const nowIso = new Date().toISOString();
      mutateWorkspace((prev) => {
        let prevRecord: ContactRecord | null = null;
        let updatedRecord: ContactRecord | null = null;
        const mappedContacts = (prev.contacts ?? []).map((c) => {
          if (c.id !== id) return c;
          prevRecord = c;
          if (patch.bioHtml === undefined) {
            updatedRecord = {
              ...c,
              ...patch,
              updatedAt: nowIso,
            };
            return updatedRecord;
          }
          const incomingBio = patch.bioHtml ?? "";
          if (shouldExternalizeContactBio(incomingBio)) {
            const derived = computeContactBioDerivedFields(incomingBio);
            void saveContactBody(id, incomingBio, nowIso, true);
            updatedRecord = {
              ...c,
              ...patch,
              bioHtml: "",
              bodyExternalized: true,
              bioPreview: derived.bioPreview,
              bioWordCount: derived.bioWordCount,
              updatedAt: nowIso,
            };
            return updatedRecord;
          }
          if (c.bodyExternalized) {
            void contactBodiesDb.deleteBody(id);
            deleteCachedContactBody(id);
          }
          updatedRecord = {
            ...c,
            ...patch,
            bioHtml: "",
            bodyExternalized: false,
            bioPreview: "",
            bioWordCount: 0,
            updatedAt: nowIso,
          };
          return updatedRecord;
        });

        const nameChanged =
          prevRecord !== null &&
          updatedRecord !== null &&
          getContactDisplayName(prevRecord) !== getContactDisplayName(updatedRecord);
        const relationshipsChanged = patch.relationships !== undefined;

        const nextContacts =
          updatedRecord && (relationshipsChanged || nameChanged)
            ? applyReciprocalLinksForContact(
                mappedContacts,
                prevRecord,
                updatedRecord,
                relationshipsChanged,
                nameChanged,
                nowIso,
              )
            : mappedContacts;

        const nextEntries = updatedRecord
          ? applyBirthdayEntrySync(prev.entries, updatedRecord)
          : prev.entries;
        return {
          ...prev,
          contacts: nextContacts,
          entries: nextEntries,
        };
      });
    },
    [mutateWorkspace],
  );

  const deleteContact = useCallback(
    (id: string) => {
      void contactPhotoDb.deletePhoto(id);
      void contactBodiesDb.deleteBody(id);
      deleteCachedContactBody(id);
      mutateWorkspace((prev) => ({
        ...prev,
        contacts: (prev.contacts ?? [])
          .filter((c) => c.id !== id)
          .map((c) => ({
            ...c,
            relationships: c.relationships.filter((r) => r.targetContactId !== id),
          })),
        entries: prev.entries.filter((e) => e.id !== `bday-${id}`),
      }));
      pushToast("Contact deleted");
    },
    [mutateWorkspace, pushToast],
  );

  const bulkUpdateContacts = useCallback(
    (
      ids: string[],
      updater:
        | Partial<ContactRecord>
        | ((contact: ContactRecord) => Partial<ContactRecord>),
    ) => {
      if (ids.length === 0) return;
      const targetSet = new Set(ids);
      const nowIso = new Date().toISOString();
      mutateWorkspace((prev) => {
        const updatedContacts: ContactRecord[] = [];
        const nextContacts = (prev.contacts ?? []).map((c) => {
          if (!targetSet.has(c.id)) return c;
          const patch = typeof updater === "function" ? updater(c) : updater;
          const next = { ...c, ...patch, updatedAt: nowIso };
          updatedContacts.push(next);
          return next;
        });
        let nextEntries = prev.entries;
        for (const c of updatedContacts) {
          nextEntries = applyBirthdayEntrySync(nextEntries, c);
        }
        return {
          ...prev,
          contacts: nextContacts,
          entries: nextEntries,
        };
      });
    },
    [mutateWorkspace],
  );

  const bulkDeleteContacts = useCallback(
    (ids: string[]) => {
      if (ids.length === 0) return;
      const idSet = new Set(ids);
      for (const id of ids) {
        void contactPhotoDb.deletePhoto(id);
        deleteCachedContactBody(id);
      }
      void contactBodiesDb.deleteBodies(ids);
      mutateWorkspace((prev) => ({
        ...prev,
        contacts: (prev.contacts ?? [])
          .filter((c) => !idSet.has(c.id))
          .map((c) => ({
            ...c,
            relationships: c.relationships.filter(
              (r) => !r.targetContactId || !idSet.has(r.targetContactId),
            ),
          })),
        entries: prev.entries.filter((e) => {
          if (!e.id.startsWith("bday-")) return true;
          const cid = e.id.slice("bday-".length);
          return !idSet.has(cid);
        }),
      }));
      pushToast(
        ids.length === 1
          ? "Contact deleted"
          : `Deleted ${ids.length} contacts`,
      );
    },
    [mutateWorkspace, pushToast],
  );

  const importContacts = useCallback(
    (
      incoming: Partial<ContactRecord>[],
      options?: { duplicateStrategy?: "skip" | "merge" },
    ): { added: number; merged: number; skipped: number } => {
      if (incoming.length === 0) return { added: 0, merged: 0, skipped: 0 };
      const strategy = options?.duplicateStrategy ?? "skip";
      const nowIso = new Date().toISOString();
      let added = 0;
      let merged = 0;
      let skipped = 0;

      mutateWorkspace((prev) => {
        const working = [...(prev.contacts ?? [])];
        const additions: ContactRecord[] = [];

        for (const item of incoming) {
          const dup = findDuplicateContact(item, working);
          if (dup) {
            if (strategy === "skip") {
              skipped += 1;
              continue;
            }
            const patch = mergeContactMissingFields(dup.match, item);
            if (!patch) {
              skipped += 1;
              continue;
            }
            const idx = working.findIndex((c) => c.id === dup.match.id);
            if (idx >= 0) {
              let nextRec: ContactRecord = {
                ...working[idx],
                ...patch,
                updatedAt: nowIso,
              };
              if (patch.bioHtml !== undefined) {
                const rawBio = patch.bioHtml;
                const externalize = shouldExternalizeContactBio(rawBio);
                if (externalize) {
                  const derived = computeContactBioDerivedFields(rawBio);
                  void saveContactBody(dup.match.id, rawBio, nowIso, false);
                  nextRec = {
                    ...nextRec,
                    bioHtml: "",
                    bodyExternalized: true,
                    bioPreview: derived.bioPreview,
                    bioWordCount: derived.bioWordCount,
                  };
                }
              }
              working[idx] = nextRec;
              merged += 1;
            }
            continue;
          }

          const id = uid("cnt");
          const rawBio = item.bioHtml ?? "";
          const externalize = shouldExternalizeContactBio(rawBio);
          const derivedBio = externalize
            ? computeContactBioDerivedFields(rawBio)
            : null;
          if (externalize) {
            void saveContactBody(id, rawBio, nowIso, false);
          }
          const candidate: ContactRecord = {
            id,
            firstName: item.firstName ?? "",
            lastName: item.lastName ?? "",
            nickname: item.nickname,
            company: item.company,
            jobTitle: item.jobTitle,
            circleIds: Array.isArray(item.circleIds) ? item.circleIds : [],
            closeness: item.closeness ?? "regular",
            customCadenceDays: item.customCadenceDays ?? null,
            cadencePaused: Boolean(item.cadencePaused),
            archived: Boolean(item.archived),
            timeZone: item.timeZone,
            tags: Array.isArray(item.tags) ? item.tags : [],
            favorite: Boolean(item.favorite),
            phones: Array.isArray(item.phones) ? item.phones : [],
            emails: Array.isArray(item.emails) ? item.emails : [],
            socialHandles: Array.isArray(item.socialHandles) ? item.socialHandles : [],
            addresses: Array.isArray(item.addresses) ? item.addresses : [],
            customFields: Array.isArray(item.customFields) ? item.customFields : [],
            relationships: Array.isArray(item.relationships) ? item.relationships : [],
            checkInLogs: Array.isArray(item.checkInLogs) ? item.checkInLogs : [],
            birthday: item.birthday ?? null,
            anniversary: item.anniversary ?? null,
            syncBirthdayToTimeline: false,
            lastContactedAt: item.lastContactedAt ?? null,
            bioHtml: "",
            bodyExternalized: externalize,
            bioPreview: derivedBio?.bioPreview ?? "",
            bioWordCount: derivedBio?.bioWordCount ?? 0,
            avatarColor:
              item.avatarColor ||
              getDeterministicAvatarColor(
                `${item.firstName || ""} ${item.lastName || ""} ${id}`,
              ),
            createdAt: nowIso,
            updatedAt: nowIso,
          };
          additions.push(candidate);
          working.unshift(candidate);
          added += 1;
        }

        return {
          ...prev,
          contacts: working,
        };
      });
      return { added, merged, skipped };
    },
    [mutateWorkspace],
  );

  const addContactCircle = useCallback(
    (name: string, color: string, description?: string): ContactCircle => {
      const nowIso = new Date().toISOString();
      const circle: ContactCircle = {
        id: uid("cir"),
        name: name.trim() || "Circle",
        color,
        description,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      mutateWorkspace((prev) => ({
        ...prev,
        contactCircles: [...(prev.contactCircles ?? []), circle],
      }));
      return circle;
    },
    [mutateWorkspace],
  );

  const updateContactCircle = useCallback(
    (id: string, patch: Partial<ContactCircle>) => {
      mutateWorkspace((prev) => ({
        ...prev,
        contactCircles: (prev.contactCircles ?? []).map((c) =>
          c.id === id
            ? { ...c, ...patch, updatedAt: new Date().toISOString() }
            : c,
        ),
      }));
    },
    [mutateWorkspace],
  );

  const deleteContactCircle = useCallback(
    (id: string) => {
      mutateWorkspace((prev) => ({
        ...prev,
        contactCircles: (prev.contactCircles ?? []).filter((c) => c.id !== id),
        contacts: (prev.contacts ?? []).map((c) => ({
          ...c,
          circleIds: c.circleIds.filter((cid) => cid !== id),
        })),
      }));
      pushToast("Circle removed");
    },
    [mutateWorkspace, pushToast],
  );

  // =========================================================================
  // Personal Finance Tracker (Strictly Standalone)
  // =========================================================================

  const addFinanceAccount = useCallback(
    (
      draft: Omit<FinanceAccount, "id" | "createdAt" | "updatedAt">,
    ): FinanceAccount => {
      const nowIso = new Date().toISOString();
      const account: FinanceAccount = {
        ...draft,
        id: uid("facc"),
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      mutateWorkspace((prev) => ({
        ...prev,
        financeAccounts: [...(prev.financeAccounts ?? []), account],
      }));
      return account;
    },
    [mutateWorkspace],
  );

  const updateFinanceAccount = useCallback(
    (id: string, patch: Partial<FinanceAccount>) => {
      mutateWorkspace((prev) => ({
        ...prev,
        financeAccounts: (prev.financeAccounts ?? []).map((a) =>
          a.id === id
            ? { ...a, ...patch, updatedAt: new Date().toISOString() }
            : a,
        ),
      }));
    },
    [mutateWorkspace],
  );

  const deleteFinanceAccount = useCallback(
    (id: string) => {
      mutateWorkspace((prev) => ({
        ...prev,
        financeAccounts: (prev.financeAccounts ?? []).filter((a) => a.id !== id),
        financeTransactions: (prev.financeTransactions ?? []).filter(
          (tx) => tx.accountId !== id && tx.toAccountId !== id,
        ),
        financeSubscriptions: (prev.financeSubscriptions ?? []).filter(
          (s) => s.accountId !== id,
        ),
      }));
      pushToast("Account deleted");
    },
    [mutateWorkspace, pushToast],
  );

  const addFinanceCategory = useCallback(
    (
      draft: Omit<FinanceCategory, "id" | "createdAt" | "updatedAt">,
    ): FinanceCategory => {
      const nowIso = new Date().toISOString();
      const cat: FinanceCategory = {
        ...draft,
        id: uid("fcat"),
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      mutateWorkspace((prev) => ({
        ...prev,
        financeCategories: [...(prev.financeCategories ?? []), cat],
      }));
      return cat;
    },
    [mutateWorkspace],
  );

  const updateFinanceCategory = useCallback(
    (id: string, patch: Partial<FinanceCategory>) => {
      mutateWorkspace((prev) => ({
        ...prev,
        financeCategories: (prev.financeCategories ?? []).map((c) =>
          c.id === id
            ? { ...c, ...patch, updatedAt: new Date().toISOString() }
            : c,
        ),
      }));
    },
    [mutateWorkspace],
  );

  const deleteFinanceCategory = useCallback(
    (id: string) => {
      mutateWorkspace((prev) => ({
        ...prev,
        financeCategories: (prev.financeCategories ?? []).filter(
          (c) => c.id !== id,
        ),
        financeTransactions: (prev.financeTransactions ?? []).map((tx) =>
          tx.categoryId === id ? { ...tx, categoryId: null } : tx,
        ),
      }));
      pushToast("Category deleted");
    },
    [mutateWorkspace, pushToast],
  );

  const addFinanceTransaction = useCallback(
    (
      draft: Omit<FinanceTransaction, "id" | "createdAt" | "updatedAt">,
    ): FinanceTransaction => {
      const nowIso = new Date().toISOString();
      const tx: FinanceTransaction = {
        ...draft,
        id: uid("ftx"),
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      mutateWorkspace((prev) => ({
        ...prev,
        financeTransactions: [tx, ...(prev.financeTransactions ?? [])],
      }));
      return tx;
    },
    [mutateWorkspace],
  );

  const updateFinanceTransaction = useCallback(
    (id: string, patch: Partial<FinanceTransaction>) => {
      mutateWorkspace((prev) => ({
        ...prev,
        financeTransactions: (prev.financeTransactions ?? []).map((tx) =>
          tx.id === id
            ? { ...tx, ...patch, updatedAt: new Date().toISOString() }
            : tx,
        ),
      }));
    },
    [mutateWorkspace],
  );

  const deleteFinanceTransaction = useCallback(
    (id: string) => {
      mutateWorkspace((prev) => ({
        ...prev,
        financeTransactions: (prev.financeTransactions ?? []).filter(
          (tx) => tx.id !== id,
        ),
      }));
      pushToast("Transaction deleted");
    },
    [mutateWorkspace, pushToast],
  );

  const importFinanceTransactions = useCallback(
    (
      drafts: Omit<FinanceTransaction, "id" | "createdAt" | "updatedAt">[],
    ): number => {
      if (drafts.length === 0) return 0;
      const nowIso = new Date().toISOString();
      let inserted = 0;
      mutateWorkspace((prev) => {
        const existing = prev.financeTransactions ?? [];
        const sigs = new Set(
          existing.map(
            (tx) =>
              `${tx.dateKey}|${tx.type}|${tx.amount}|${tx.currency}|${tx.accountId}|${(tx.merchant || "").toLowerCase()}`,
          ),
        );
        const additions: FinanceTransaction[] = [];
        for (const d of drafts) {
          const sig = `${d.dateKey}|${d.type}|${d.amount}|${d.currency}|${d.accountId}|${(d.merchant || "").toLowerCase()}`;
          if (!sigs.has(sig)) {
            sigs.add(sig);
            additions.push({
              ...d,
              id: uid("ftx"),
              createdAt: nowIso,
              updatedAt: nowIso,
            });
          }
        }
        inserted = additions.length;
        return {
          ...prev,
          financeTransactions: [...additions, ...existing],
        };
      });
      return inserted;
    },
    [mutateWorkspace],
  );

  const addFinanceSubscription = useCallback(
    (
      draft: Omit<FinanceSubscription, "id" | "createdAt" | "updatedAt">,
    ): FinanceSubscription => {
      const nowIso = new Date().toISOString();
      const sub: FinanceSubscription = {
        ...draft,
        id: uid("fsub"),
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      mutateWorkspace((prev) => ({
        ...prev,
        financeSubscriptions: [sub, ...(prev.financeSubscriptions ?? [])],
      }));
      return sub;
    },
    [mutateWorkspace],
  );

  const updateFinanceSubscription = useCallback(
    (id: string, patch: Partial<FinanceSubscription>) => {
      mutateWorkspace((prev) => ({
        ...prev,
        financeSubscriptions: (prev.financeSubscriptions ?? []).map((s) =>
          s.id === id
            ? { ...s, ...patch, updatedAt: new Date().toISOString() }
            : s,
        ),
      }));
    },
    [mutateWorkspace],
  );

  const deleteFinanceSubscription = useCallback(
    (id: string) => {
      mutateWorkspace((prev) => ({
        ...prev,
        financeSubscriptions: (prev.financeSubscriptions ?? []).filter(
          (s) => s.id !== id,
        ),
      }));
      pushToast("Subscription removed");
    },
    [mutateWorkspace, pushToast],
  );

  const logFinanceSubscriptionNow = useCallback(
    (id: string, dateKey?: string) => {
      const nowIso = new Date().toISOString();
      const effectiveDate = dateKey || getTodayKey();
      let loggedName = "";
      mutateWorkspace((prev) => {
        const sub = (prev.financeSubscriptions ?? []).find((s) => s.id === id);
        if (!sub) return prev;
        loggedName = sub.name;
        const tx: FinanceTransaction = {
          id: uid("ftx"),
          type: "expense",
          amount: sub.amount,
          currency: sub.currency,
          accountId: sub.accountId,
          categoryId: sub.categoryId,
          merchant: sub.name,
          note: `Subscription renewal (${sub.billingCycle})`,
          dateKey: effectiveDate,
          timeHHMM: "09:00",
          subscriptionId: sub.id,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        const nextDue = advanceSubscriptionDueDate(
          sub.nextDueDate <= effectiveDate ? sub.nextDueDate : effectiveDate,
          sub.billingCycle,
        );
        return {
          ...prev,
          financeTransactions: [tx, ...(prev.financeTransactions ?? [])],
          financeSubscriptions: (prev.financeSubscriptions ?? []).map((s) =>
            s.id === id
              ? {
                  ...s,
                  lastLoggedDate: effectiveDate,
                  nextDueDate: nextDue > effectiveDate ? nextDue : advanceSubscriptionDueDate(effectiveDate, sub.billingCycle),
                  updatedAt: nowIso,
                }
              : s,
          ),
        };
      });
      if (loggedName) pushToast(`Logged "${loggedName}" renewal`, "success");
    },
    [mutateWorkspace, pushToast],
  );

  const skipFinanceSubscriptionCycle = useCallback(
    (id: string) => {
      mutateWorkspace((prev) => ({
        ...prev,
        financeSubscriptions: (prev.financeSubscriptions ?? []).map((s) =>
          s.id === id
            ? {
                ...s,
                nextDueDate: advanceSubscriptionDueDate(
                  s.nextDueDate,
                  s.billingCycle,
                ),
                updatedAt: new Date().toISOString(),
              }
            : s,
        ),
      }));
      pushToast("Skipped to next billing cycle");
    },
    [mutateWorkspace, pushToast],
  );

  const runDueFinanceSubscriptions = useCallback((): number => {
    const today = getTodayKey();
    const nowIso = new Date().toISOString();
    let count = 0;
    mutateWorkspace((prev) => {
      const subs = prev.financeSubscriptions ?? [];
      const existingTxs = prev.financeTransactions ?? [];
      const newTxs: FinanceTransaction[] = [];
      let changed = false;

      const updatedSubs = subs.map((sub) => {
        if (!sub.active || !sub.autoLog || sub.nextDueDate > today) {
          return sub;
        }
        let cursorDue = sub.nextDueDate;
        let guard = 0;
        let lastLogged = sub.lastLoggedDate ?? null;
        while (cursorDue <= today && guard < 12) {
          guard++;
          const alreadyLogged = existingTxs.some(
            (tx) => tx.subscriptionId === sub.id && tx.dateKey === cursorDue,
          ) || newTxs.some((tx) => tx.subscriptionId === sub.id && tx.dateKey === cursorDue);
          if (!alreadyLogged) {
            newTxs.push({
              id: uid("ftx"),
              type: "expense",
              amount: sub.amount,
              currency: sub.currency,
              accountId: sub.accountId,
              categoryId: sub.categoryId,
              merchant: sub.name,
              note: `Auto-logged subscription (${sub.billingCycle})`,
              dateKey: cursorDue,
              timeHHMM: "09:00",
              subscriptionId: sub.id,
              createdAt: nowIso,
              updatedAt: nowIso,
            });
            count++;
            lastLogged = cursorDue;
          }
          cursorDue = advanceSubscriptionDueDate(cursorDue, sub.billingCycle);
          changed = true;
        }
        return changed
          ? {
              ...sub,
              nextDueDate: cursorDue,
              lastLoggedDate: lastLogged,
              updatedAt: nowIso,
            }
          : sub;
      });

      if (!changed && newTxs.length === 0) return prev;
      return {
        ...prev,
        financeTransactions: [...newTxs, ...existingTxs],
        financeSubscriptions: updatedSubs,
      };
    });
    return count;
  }, [mutateWorkspace]);

  const updateFinanceSettings = useCallback(
    (patch: Partial<FinanceSettings>) => {
      mutateWorkspace((prev) => ({
        ...prev,
        financeSettings: {
          ...(prev.financeSettings ?? DEFAULT_FINANCE_SETTINGS),
          ...patch,
        },
      }));
    },
    [mutateWorkspace],
  );

  // ==========================================================================
  // Languages (Standalone Absorption Studio)
  // ==========================================================================

  const setActiveLanguageId = useCallback(
    (languageId: string | null) => {
      mutateWorkspace((prev) => ({
        ...prev,
        languageActiveId: languageId,
      }));
    },
    [mutateWorkspace],
  );

  const addLanguageProfile = useCallback(
    (
      draft: Omit<LanguageProfile, "id" | "createdAt" | "updatedAt">,
    ): LanguageProfile => {
      const now = new Date().toISOString();
      const profile: LanguageProfile = {
        ...draft,
        id: uid("lang"),
        createdAt: now,
        updatedAt: now,
      };
      mutateWorkspace((prev) => ({
        ...prev,
        languages: [...(prev.languages ?? []), profile],
        languageActiveId: profile.id,
      }));
      return profile;
    },
    [mutateWorkspace],
  );

  const updateLanguageProfile = useCallback(
    (id: string, patch: Partial<LanguageProfile>) => {
      const now = new Date().toISOString();
      mutateWorkspace((prev) => ({
        ...prev,
        languages: (prev.languages ?? []).map((lang) =>
          lang.id === id ? { ...lang, ...patch, updatedAt: now } : lang,
        ),
      }));
    },
    [mutateWorkspace],
  );

  const deleteLanguageProfile = useCallback(
    (id: string) => {
      mutateWorkspace((prev) => {
        const nextLanguages = (prev.languages ?? []).filter((l) => l.id !== id);
        const nextActiveId =
          prev.languageActiveId === id
            ? (nextLanguages[0]?.id ?? null)
            : prev.languageActiveId;
        return {
          ...prev,
          languages: nextLanguages,
          languageDecks: (prev.languageDecks ?? []).filter(
            (d) => d.languageId !== id,
          ),
          languageItems: (prev.languageItems ?? []).filter(
            (item) => item.languageId !== id,
          ),
          languageDailyStats: (prev.languageDailyStats ?? []).filter(
            (s) => s.languageId !== id,
          ),
          languageActiveId: nextActiveId,
        };
      });
    },
    [mutateWorkspace],
  );

  const addLanguageDeck = useCallback(
    (draft: Omit<LanguageDeck, "id" | "createdAt">): LanguageDeck => {
      const deck: LanguageDeck = {
        ...draft,
        id: uid("ldeck"),
        createdAt: new Date().toISOString(),
      };
      mutateWorkspace((prev) => ({
        ...prev,
        languageDecks: [...(prev.languageDecks ?? []), deck],
      }));
      return deck;
    },
    [mutateWorkspace],
  );

  const updateLanguageDeck = useCallback(
    (id: string, patch: Partial<LanguageDeck>) => {
      mutateWorkspace((prev) => ({
        ...prev,
        languageDecks: (prev.languageDecks ?? []).map((d) =>
          d.id === id ? { ...d, ...patch } : d,
        ),
      }));
    },
    [mutateWorkspace],
  );

  const deleteLanguageDeck = useCallback(
    (id: string) => {
      mutateWorkspace((prev) => ({
        ...prev,
        languageDecks: (prev.languageDecks ?? []).filter((d) => d.id !== id),
        languageItems: (prev.languageItems ?? []).map((item) => ({
          ...item,
          deckIds: item.deckIds.filter((did) => did !== id),
        })),
      }));
    },
    [mutateWorkspace],
  );

  const addLanguageItem = useCallback(
    (
      draft: Omit<LanguageItem, "id" | "srs" | "createdAt" | "updatedAt"> & {
        srs?: LanguageItem["srs"];
      },
    ): LanguageItem => {
      const now = new Date().toISOString();
      const todayKey = getTodayKey();
      const item: LanguageItem = {
        ...draft,
        id: uid("litem"),
        srs: draft.srs ?? createInitialSrsState(todayKey),
        createdAt: now,
        updatedAt: now,
      };
      mutateWorkspace((prev) => {
        const stats = [...(prev.languageDailyStats ?? [])];
        const idx = stats.findIndex(
          (s) => s.dateKey === todayKey && s.languageId === item.languageId,
        );
        if (idx >= 0) {
          stats[idx] = {
            ...stats[idx],
            capturedCount: stats[idx].capturedCount + 1,
          };
        } else {
          stats.push({
            dateKey: todayKey,
            languageId: item.languageId,
            reviewedCount: 0,
            capturedCount: 1,
          });
        }
        return {
          ...prev,
          languageItems: [item, ...(prev.languageItems ?? [])],
          languageDailyStats: stats,
        };
      });
      return item;
    },
    [mutateWorkspace],
  );

  const updateLanguageItem = useCallback(
    (id: string, patch: Partial<LanguageItem>) => {
      const now = new Date().toISOString();
      mutateWorkspace((prev) => ({
        ...prev,
        languageItems: (prev.languageItems ?? []).map((item) =>
          item.id === id ? { ...item, ...patch, updatedAt: now } : item,
        ),
      }));
    },
    [mutateWorkspace],
  );

  const deleteLanguageItem = useCallback(
    (id: string) => {
      mutateWorkspace((prev) => ({
        ...prev,
        languageItems: (prev.languageItems ?? []).filter(
          (item) => item.id !== id,
        ),
      }));
    },
    [mutateWorkspace],
  );

  const reviewLanguageItem = useCallback(
    (id: string, rating: LanguageSrsRating) => {
      const now = new Date().toISOString();
      const todayKey = getTodayKey();
      mutateWorkspace((prev) => {
        const existing = prev.languageItems ?? [];
        const target = existing.find((it) => it.id === id);
        if (!target) return prev;

        const nextSrs = applySm2Review(
          target.srs ?? createInitialSrsState(todayKey),
          rating,
          todayKey,
        );

        const nextItems = existing.map((it) =>
          it.id === id ? { ...it, srs: nextSrs, updatedAt: now } : it,
        );

        const stats = [...(prev.languageDailyStats ?? [])];
        const statIdx = stats.findIndex(
          (s) => s.dateKey === todayKey && s.languageId === target.languageId,
        );
        if (statIdx >= 0) {
          stats[statIdx] = {
            ...stats[statIdx],
            reviewedCount: stats[statIdx].reviewedCount + 1,
          };
        } else {
          stats.push({
            dateKey: todayKey,
            languageId: target.languageId,
            reviewedCount: 1,
            capturedCount: 0,
          });
        }

        return {
          ...prev,
          languageItems: nextItems,
          languageDailyStats: stats,
        };
      });
    },
    [mutateWorkspace],
  );

  const importLanguageItems = useCallback(
    (
      languageId: string,
      drafts: Array<
        Omit<
          LanguageItem,
          "id" | "languageId" | "srs" | "createdAt" | "updatedAt"
        >
      >,
    ): number => {
      if (drafts.length === 0) return 0;
      const now = new Date().toISOString();
      const todayKey = getTodayKey();
      const additions: LanguageItem[] = drafts.map((d) => ({
        ...d,
        id: uid("litem"),
        languageId,
        srs: createInitialSrsState(todayKey),
        createdAt: now,
        updatedAt: now,
      }));
      mutateWorkspace((prev) => {
        const stats = [...(prev.languageDailyStats ?? [])];
        const idx = stats.findIndex(
          (s) => s.dateKey === todayKey && s.languageId === languageId,
        );
        if (idx >= 0) {
          stats[idx] = {
            ...stats[idx],
            capturedCount: stats[idx].capturedCount + additions.length,
          };
        } else {
          stats.push({
            dateKey: todayKey,
            languageId,
            reviewedCount: 0,
            capturedCount: additions.length,
          });
        }
        return {
          ...prev,
          languageItems: [...additions, ...(prev.languageItems ?? [])],
          languageDailyStats: stats,
        };
      });
      return additions.length;
    },
    [mutateWorkspace],
  );

  // Dossier (Bio & Resume) actions
  const updateDossierBio = useCallback(
    (updater: (prev: DossierBio) => DossierBio) => {
      mutateWorkspace((prev) => ({
        ...prev,
        dossierBio: normalizeDossierBio(
          updater(prev.dossierBio ?? DEFAULT_DOSSIER_BIO),
        ),
      }));
    },
    [mutateWorkspace],
  );

  const updateDossierState = useCallback(
    (
      updater: (prev: { bio: DossierBio; resumes: DossierResume[] }) => {
        bio?: DossierBio;
        resumes?: DossierResume[];
      },
    ) => {
      mutateWorkspace((prev) => {
        const currentBio = prev.dossierBio ?? DEFAULT_DOSSIER_BIO;
        const currentResumes = prev.dossierResumes ?? [];
        const res = updater({ bio: currentBio, resumes: currentResumes });
        return {
          ...prev,
          ...(res.bio ? { dossierBio: normalizeDossierBio(res.bio) } : {}),
          ...(res.resumes
            ? { dossierResumes: res.resumes.map(normalizeDossierResume) }
            : {}),
        };
      });
    },
    [mutateWorkspace],
  );

  const addDossierResume = useCallback(
    (
      draft?: Partial<Omit<DossierResume, "id" | "createdAt" | "updatedAt">>,
    ): DossierResume => {
      const now = new Date().toISOString();
      const record: DossierResume = normalizeDossierResume({
        id: dossierUid("res"),
        folderId: draft?.folderId ?? null,
        title: draft?.title?.trim() || "Untitled Resume",
        targetRole: draft?.targetRole?.trim() || "",
        tags: draft?.tags ?? [],
        header: draft?.header ?? {
          linkWithBio: false,
          fullName: "",
          headline: "",
          email: "",
          phone: "",
          location: "",
          website: "",
          links: [],
        },
        sections: draft?.sections ?? createEmptyResumeSections(),
        display: draft?.display
          ? { ...DEFAULT_RESUME_DISPLAY, ...draft.display }
          : { ...DEFAULT_RESUME_DISPLAY },
        format: draft?.format
          ? { ...DEFAULT_RESUME_FORMAT, ...draft.format }
          : { ...DEFAULT_RESUME_FORMAT },
        jobs: draft?.jobs ?? [],
        createdAt: now,
        updatedAt: now,
      });

      mutateWorkspace((prev) => ({
        ...prev,
        dossierResumes: [record, ...(prev.dossierResumes ?? [])],
      }));
      return record;
    },
    [mutateWorkspace],
  );

  const updateDossierResume = useCallback(
    (
      id: string,
      patchOrUpdater:
        | Partial<DossierResume>
        | ((prev: DossierResume) => DossierResume),
    ) => {
      const now = new Date().toISOString();
      mutateWorkspace((prev) => ({
        ...prev,
        dossierResumes: (prev.dossierResumes ?? []).map((r) => {
          if (r.id !== id) return r;
          const next =
            typeof patchOrUpdater === "function"
              ? patchOrUpdater(r)
              : { ...r, ...patchOrUpdater };
          return { ...next, id: r.id, updatedAt: now };
        }),
      }));
    },
    [mutateWorkspace],
  );

  const duplicateDossierResume = useCallback(
    (id: string, newTitle?: string): DossierResume | null => {
      const source = (workspace.dossierResumes ?? []).find((r) => r.id === id);
      if (!source) return null;
      const now = new Date().toISOString();
      const clone: DossierResume = normalizeDossierResume({
        ...cloneDossierSafe(source),
        id: dossierUid("res"),
        title: newTitle?.trim() || `${source.title} (Copy)`,
        jobs: [],
        createdAt: now,
        updatedAt: now,
        lastExportedAt: undefined,
      });
      mutateWorkspace((prev) => ({
        ...prev,
        dossierResumes: [clone, ...(prev.dossierResumes ?? [])],
      }));
      return clone;
    },
    [mutateWorkspace, workspace.dossierResumes],
  );

  const deleteDossierResume = useCallback(
    (id: string) => {
      mutateWorkspace((prev) => ({
        ...prev,
        dossierResumes: (prev.dossierResumes ?? []).filter((r) => r.id !== id),
      }));
    },
    [mutateWorkspace],
  );

  const addDossierFolder = useCallback(
    (name: string, icon = "Folder"): DossierFolder => {
      const now = new Date().toISOString();
      const trimmed = name.trim() || "Untitled Folder";
      const created: DossierFolder = normalizeDossierFolder({
        id: dossierUid("dfld"),
        name: trimmed,
        icon,
        createdAt: now,
        updatedAt: now,
      });
      mutateWorkspace((prev) => ({
        ...prev,
        dossierFolders: [...(prev.dossierFolders ?? []), created],
      }));
      pushToast(`Folder "${trimmed}" created`, "success");
      return created;
    },
    [mutateWorkspace, pushToast],
  );

  const updateDossierFolder = useCallback(
    (id: string, patch: Partial<DossierFolder>) => {
      const now = new Date().toISOString();
      mutateWorkspace((prev) => ({
        ...prev,
        dossierFolders: (prev.dossierFolders ?? []).map((f) =>
          f.id === id ? { ...f, ...patch, id: f.id, updatedAt: now } : f,
        ),
      }));
    },
    [mutateWorkspace],
  );

  const deleteDossierFolder = useCallback(
    (id: string) => {
      const now = new Date().toISOString();
      mutateWorkspace((prev) => ({
        ...prev,
        dossierFolders: (prev.dossierFolders ?? []).filter((f) => f.id !== id),
        dossierResumes: (prev.dossierResumes ?? []).map((r) =>
          r.folderId === id ? { ...r, folderId: null, updatedAt: now } : r,
        ),
      }));
      pushToast("Folder deleted (resumes preserved)", "neutral");
    },
    [mutateWorkspace, pushToast],
  );

  const reorderDossierFolders = useCallback(
    (draggedId: string, targetId: string, position: "before" | "after") => {
      if (!draggedId || !targetId || draggedId === targetId) return;
      mutateWorkspace((prev) => {
        const current = prev.dossierFolders ?? [];
        const dragged = current.find((f) => f.id === draggedId);
        if (!dragged || !current.some((f) => f.id === targetId)) return prev;
        const remaining = current.filter((f) => f.id !== draggedId);
        const targetIdx = remaining.findIndex((f) => f.id === targetId);
        if (targetIdx === -1) return prev;
        const insertIdx = position === "before" ? targetIdx : targetIdx + 1;
        const nextFolders = [
          ...remaining.slice(0, insertIdx),
          dragged,
          ...remaining.slice(insertIdx),
        ];
        if (nextFolders.every((f, idx) => f.id === current[idx]?.id)) {
          return prev;
        }
        return {
          ...prev,
          dossierFolders: nextFolders,
        };
      });
    },
    [mutateWorkspace],
  );

  const moveDossierResumeToFolder = useCallback(
    (resumeId: string, folderId: string | null) => {
      const now = new Date().toISOString();
      mutateWorkspace((prev) => ({
        ...prev,
        dossierResumes: (prev.dossierResumes ?? []).map((r) =>
          r.id === resumeId ? { ...r, folderId, updatedAt: now } : r,
        ),
      }));
    },
    [mutateWorkspace],
  );

  // ========================================================================
  // Level-Up (3-Slot Anti-Hoarding Resources + Skill Tree)
  // ========================================================================
  const upsertLevelUpResource = useCallback(
    (draft: Partial<LevelUpResource> & { title: string }): LevelUpResource => {
      const now = new Date().toISOString();
      const existing = draft.id
        ? (workspace.levelUpResources ?? []).find((r) => r.id === draft.id)
        : undefined;
      const merged = normalizeLevelUpResource(
        {
          ...existing,
          ...draft,
          family:
            draft.family !== undefined
              ? draft.family
              : existing?.family !== undefined
                ? existing.family
                : null,
          id: existing?.id ?? draft.id ?? levelUpUid("lur"),
          createdAt: existing?.createdAt ?? draft.createdAt ?? now,
          updatedAt: now,
        },
        { preserveWhitespace: true },
      );
      mutateWorkspace((prev) => {
        const list = prev.levelUpResources ?? [];
        const cfg = prev.levelUpConfig ?? createDefaultLevelUpConfig();
        let finalResource = merged;

        // If active resource changed family, ensure it respects the destination family's slot limit
        const prevFamily = existing ? (existing.family ?? null) : undefined;
        const nextFamily = merged.family ?? null;
        if (merged.status === "active" && prevFamily !== nextFamily) {
          const limit = getFamilySlotLimit(cfg, nextFamily);
          const sameFamilyActive = list.filter(
            (r) =>
              r.id !== merged.id &&
              r.status === "active" &&
              (r.family ?? null) === nextFamily,
          );
          const usedSlots = new Set<number>(
            sameFamilyActive
              .map((r) => r.slotIndex)
              .filter((s): s is number => typeof s === "number" && s >= 1),
          );
          let assigned: number | null = null;
          if (
            merged.slotIndex &&
            merged.slotIndex <= limit &&
            !usedSlots.has(merged.slotIndex)
          ) {
            assigned = merged.slotIndex;
          } else {
            for (let candidate = 1; candidate <= limit; candidate++) {
              if (!usedSlots.has(candidate)) {
                assigned = candidate;
                break;
              }
            }
          }
          finalResource = assigned
            ? { ...merged, slotIndex: assigned }
            : { ...merged, status: "backlog", slotIndex: null };
        }

        const idx = list.findIndex((r) => r.id === finalResource.id);
        const nextList =
          idx >= 0
            ? list.map((r) => (r.id === finalResource.id ? finalResource : r))
            : [finalResource, ...list];
        return { ...prev, levelUpResources: nextList };
      });
      return merged;
    },
    [mutateWorkspace, workspace.levelUpResources],
  );

  const deleteLevelUpResource = useCallback(
    (id: string) => {
      mutateWorkspace((prev) => ({
        ...prev,
        levelUpResources: (prev.levelUpResources ?? []).filter(
          (r) => r.id !== id,
        ),
      }));
    },
    [mutateWorkspace],
  );

  const activateLevelUpResource = useCallback(
    (
      resourceId: string,
      options?: {
        swapOutId?: string;
        swapAction?: "backlog" | "dropped";
        dropReason?: string;
        targetSlot?: number;
      },
    ): boolean => {
      const now = new Date().toISOString();
      let activated = false;
      mutateWorkspace((prev) => {
        const list = prev.levelUpResources ?? [];
        const cfg = prev.levelUpConfig ?? createDefaultLevelUpConfig();
        const target = list.find((r) => r.id === resourceId);
        if (!target) return prev;
        if (target.status === "active" && target.slotIndex) {
          activated = true;
          return prev;
        }

        const targetFamily = target.family ?? null;
        const slotLimit = getFamilySlotLimit(cfg, targetFamily);
        const active = list.filter(
          (r) => r.status === "active" && (r.family ?? null) === targetFamily,
        );
        const usedSlots = new Set<number>(
          active
            .map((r) => r.slotIndex)
            .filter((s): s is number => typeof s === "number" && s >= 1),
        );

        let slot: number | null = null;
        if (
          options?.targetSlot &&
          options.targetSlot >= 1 &&
          options.targetSlot <= slotLimit &&
          !usedSlots.has(options.targetSlot)
        ) {
          slot = options.targetSlot;
        } else {
          for (let candidate = 1; candidate <= slotLimit; candidate++) {
            if (!usedSlots.has(candidate)) {
              slot = candidate;
              break;
            }
          }
        }

        let swapOutTarget: LevelUpResource | undefined;
        if (!slot && options?.swapOutId) {
          swapOutTarget = active.find((r) => r.id === options.swapOutId);
          slot = swapOutTarget?.slotIndex ?? 1;
        }

        if (!slot) {
          return prev;
        }

        activated = true;
        const nextList = list.map((r) => {
          if (swapOutTarget && r.id === swapOutTarget.id) {
            const swapAction = options?.swapAction ?? "backlog";
            if (swapAction === "dropped") {
              return {
                ...r,
                status: "dropped" as const,
                slotIndex: null,
                droppedAt: now,
                dropReason: options?.dropReason?.trim() || r.dropReason || null,
                updatedAt: now,
              };
            }
            return {
              ...r,
              status: "backlog" as const,
              slotIndex: null,
              updatedAt: now,
            };
          }
          if (r.id === resourceId) {
            return {
              ...r,
              status: "active" as const,
              slotIndex: slot,
              startedAt: r.startedAt || now,
              completedAt: null,
              droppedAt: null,
              updatedAt: now,
            };
          }
          return r;
        });

        return { ...prev, levelUpResources: nextList };
      });
      return activated;
    },
    [mutateWorkspace],
  );

  const logLevelUpSession = useCallback(
    (
      resourceId: string,
      options?: {
        checkItemId?: string;
        manualProgressPercent?: number;
        logToTimeline?: boolean;
        sessionNote?: string;
      },
    ) => {
      const now = new Date().toISOString();
      mutateWorkspace((prev) => {
        const list = prev.levelUpResources ?? [];
        const target = list.find((r) => r.id === resourceId);
        if (!target) return prev;

        const nextChecklist = options?.checkItemId
          ? target.checklist.map((item) =>
              item.id === options.checkItemId
                ? { ...item, completed: !item.completed }
                : item,
            )
          : target.checklist;

        const nextManual =
          typeof options?.manualProgressPercent === "number"
            ? Math.max(0, Math.min(100, Math.round(options.manualProgressPercent)))
            : target.manualProgressPercent;

        const updated: LevelUpResource = {
          ...target,
          checklist: nextChecklist,
          manualProgressPercent: nextManual,
          progressPercent: computeResourceProgress({
            checklist: nextChecklist,
            manualProgressPercent: nextManual,
          }),
          lastSessionAt: now,
          updatedAt: now,
        };

        let nextEntries = prev.entries;
        if (options?.logToTimeline) {
          const checkedLabel = options.checkItemId
            ? target.checklist.find((c) => c.id === options.checkItemId)?.label
            : undefined;
          const details: string[] = [];
          if (checkedLabel) details.push(`Completed: ${checkedLabel}`);
          if (options.sessionNote?.trim()) details.push(options.sessionNote.trim());
          const bodyHtml = details.length
            ? `<p>${details.map((d) => d.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")).join("</p><p>")}</p>`
            : "";
          const logEntry: Entry = {
            id: levelUpUid("ent"),
            type: "log",
            title: `Level-Up session: ${target.title}`,
            content: bodyHtml,
            contentPreview: details.join(" · ").slice(0, 140),
            createdAt: now,
            updatedAt: now,
            scheduledAt: now,
            completedAt: now,
            endAt: null,
            completed: true,
            focusBucket: null,
            source: "timeline",
            tags: ["level-up", target.mode],
          };
          nextEntries = [logEntry, ...prev.entries];
        }

        return {
          ...prev,
          entries: nextEntries,
          levelUpResources: list.map((r) => (r.id === resourceId ? updated : r)),
        };
      });
    },
    [mutateWorkspace],
  );

  const completeLevelUpResource = useCallback(
    (resourceId: string) => {
      const now = new Date().toISOString();
      mutateWorkspace((prev) => ({
        ...prev,
        levelUpResources: (prev.levelUpResources ?? []).map((r) => {
          if (r.id !== resourceId) return r;
          const nextChecklist = r.checklist.map((c) => ({ ...c, completed: true }));
          return {
            ...r,
            status: "completed" as const,
            slotIndex: null,
            checklist: nextChecklist,
            manualProgressPercent: 100,
            progressPercent: 100,
            completedAt: now,
            lastSessionAt: now,
            updatedAt: now,
          };
        }),
      }));
    },
    [mutateWorkspace],
  );

  const dropLevelUpResource = useCallback(
    (resourceId: string, dropReason?: string) => {
      const now = new Date().toISOString();
      mutateWorkspace((prev) => ({
        ...prev,
        levelUpResources: (prev.levelUpResources ?? []).map((r) =>
          r.id === resourceId
            ? {
                ...r,
                status: "dropped" as const,
                slotIndex: null,
                dropReason: dropReason?.trim() || r.dropReason || null,
                droppedAt: now,
                updatedAt: now,
              }
            : r,
        ),
      }));
    },
    [mutateWorkspace],
  );

  const moveLevelUpResourceToBacklog = useCallback(
    (resourceId: string) => {
      const now = new Date().toISOString();
      mutateWorkspace((prev) => ({
        ...prev,
        levelUpResources: (prev.levelUpResources ?? []).map((r) =>
          r.id === resourceId
            ? {
                ...r,
                status: "backlog" as const,
                slotIndex: null,
                droppedAt: null,
                completedAt: null,
                updatedAt: now,
              }
            : r,
        ),
      }));
    },
    [mutateWorkspace],
  );

  const upsertLevelUpSkill = useCallback(
    (draft: Partial<LevelUpSkillNode> & { name: string }): LevelUpSkillNode => {
      const now = new Date().toISOString();
      const existing = draft.id
        ? (workspace.levelUpSkills ?? []).find((s) => s.id === draft.id)
        : undefined;
      const merged = normalizeLevelUpSkill(
        {
          ...existing,
          ...draft,
          id: existing?.id ?? draft.id ?? levelUpUid("skn"),
          createdAt: existing?.createdAt ?? draft.createdAt ?? now,
          updatedAt: now,
        },
        { preserveWhitespace: true },
      );
      mutateWorkspace((prev) => {
        const list = prev.levelUpSkills ?? [];
        const idx = list.findIndex((s) => s.id === merged.id);
        const nextList =
          idx >= 0
            ? list.map((s) => (s.id === merged.id ? merged : s))
            : [...list, merged];
        return { ...prev, levelUpSkills: nextList };
      });
      return merged;
    },
    [mutateWorkspace, workspace.levelUpSkills],
  );

  const deleteLevelUpSkill = useCallback(
    (id: string) => {
      const now = new Date().toISOString();
      mutateWorkspace((prev) => ({
        ...prev,
        levelUpSkills: (prev.levelUpSkills ?? [])
          .filter((s) => s.id !== id)
          .map((s) => {
            const hadPrereq = s.prerequisiteIds.includes(id);
            const hadParent = s.parentSkillId === id;
            if (!hadPrereq && !hadParent) return s;
            return {
              ...s,
              ...(hadPrereq
                ? {
                    prerequisiteIds: s.prerequisiteIds.filter(
                      (pid) => pid !== id,
                    ),
                  }
                : {}),
              ...(hadParent ? { parentSkillId: null } : {}),
              updatedAt: now,
            };
          }),
        levelUpResources: (prev.levelUpResources ?? []).map((r) =>
          r.skillIds.includes(id)
            ? {
                ...r,
                skillIds: r.skillIds.filter((sid) => sid !== id),
                updatedAt: now,
              }
            : r,
        ),
      }));
    },
    [mutateWorkspace],
  );

  const createLevelUpFamily = useCallback(
    (
      name: string,
      initialDomain?: string,
    ): { created: boolean; family: string } => {
      const cleanName = name.trim();
      if (!cleanName) return { created: false, family: "" };
      const domain = initialDomain?.trim() || "Foundations";
      let created = false;
      let resolvedFamily = cleanName;
      mutateWorkspace((prev) => {
        const cfg = prev.levelUpConfig ?? createDefaultLevelUpConfig();
        const existingFamilies = getAllLevelUpFamilies(
          cfg,
          prev.levelUpSkills,
          prev.levelUpResources,
        );
        const dup = existingFamilies.find(
          (f) => f.toLowerCase() === cleanName.toLowerCase(),
        );
        if (dup) {
          resolvedFamily = dup;
          return prev;
        }
        created = true;
        const starterSkills = createEmptyFamilyStarterSkills(cleanName, domain);
        const nextConfig = normalizeLevelUpConfig({
          ...cfg,
          customFamilies: [...cfg.customFamilies, cleanName],
          ...(Array.isArray(cfg.familyOrder) && cfg.familyOrder.length > 0
            ? { familyOrder: [...cfg.familyOrder, cleanName] }
            : {}),
          domainsByFamily: {
            ...cfg.domainsByFamily,
            [cleanName]: [domain],
          },
          slotLimitByFamily: {
            ...cfg.slotLimitByFamily,
            [cleanName]: 3,
          },
        });
        return {
          ...prev,
          levelUpConfig: nextConfig,
          levelUpSkills: [...(prev.levelUpSkills ?? []), ...starterSkills],
        };
      });
      return { created, family: resolvedFamily };
    },
    [mutateWorkspace],
  );

  const reorderLevelUpFamilies = useCallback(
    (orderedFamilies: string[]) => {
      mutateWorkspace((prev) => {
        const cfg = prev.levelUpConfig ?? createDefaultLevelUpConfig();
        const currentAll = getAllLevelUpFamilies(
          cfg,
          prev.levelUpSkills,
          prev.levelUpResources,
        );
        const validSet = new Set(currentAll);
        const nextOrder: string[] = [];
        const seen = new Set<string>();
        for (const fam of orderedFamilies) {
          if (validSet.has(fam) && !seen.has(fam)) {
            seen.add(fam);
            nextOrder.push(fam);
          }
        }
        for (const fam of currentAll) {
          if (!seen.has(fam)) {
            seen.add(fam);
            nextOrder.push(fam);
          }
        }
        return {
          ...prev,
          levelUpConfig: normalizeLevelUpConfig({
            ...cfg,
            familyOrder: nextOrder,
          }),
        };
      });
    },
    [mutateWorkspace],
  );

  const reorderLevelUpDomains = useCallback(
    (family: LevelUpFamily, orderedDomains: string[]) => {
      mutateWorkspace((prev) => {
        const cfg = prev.levelUpConfig ?? createDefaultLevelUpConfig();
        const existing = cfg.domainsByFamily[family] ?? [];
        const derivedFromSkills = (prev.levelUpSkills ?? [])
          .filter((s) => s.family === family)
          .map((s) => s.domain);
        const allKnown = Array.from(new Set([...existing, ...derivedFromSkills]));
        const nextList: string[] = [];
        const seen = new Set<string>();
        for (const d of orderedDomains) {
          const clean = d.trim();
          if (clean && !seen.has(clean)) {
            seen.add(clean);
            nextList.push(clean);
          }
        }
        for (const d of allKnown) {
          if (!seen.has(d)) {
            seen.add(d);
            nextList.push(d);
          }
        }
        if (nextList.length === 0) return prev;
        return {
          ...prev,
          levelUpConfig: normalizeLevelUpConfig({
            ...cfg,
            domainsByFamily: {
              ...cfg.domainsByFamily,
              [family]: nextList,
            },
          }),
        };
      });
    },
    [mutateWorkspace],
  );

  const moveLevelUpDomain = useCallback(
    (
      fromFamily: LevelUpFamily,
      domainName: string,
      toFamily: LevelUpFamily,
      targetIndex?: number,
    ): { moved: boolean; domain: string; reason?: string } => {
      const cleanDomain = domainName.trim();
      if (!cleanDomain || fromFamily === toFamily) {
        return { moved: false, domain: cleanDomain };
      }
      const now = new Date().toISOString();
      let moved = false;
      let reason: string | undefined;
      let finalDomain = cleanDomain;
      mutateWorkspace((prev) => {
        const cfg = prev.levelUpConfig ?? createDefaultLevelUpConfig();
        const fromList = (cfg.domainsByFamily[fromFamily] ?? []).filter(
          (d) => d !== cleanDomain,
        );
        const toList = [...(cfg.domainsByFamily[toFamily] ?? [])];
        const collision = toList.find(
          (d) => d.toLowerCase() === cleanDomain.toLowerCase(),
        );
        if (collision) {
          finalDomain = collision;
          reason = "merged";
        } else {
          if (
            typeof targetIndex === "number" &&
            targetIndex >= 0 &&
            targetIndex <= toList.length
          ) {
            toList.splice(targetIndex, 0, cleanDomain);
          } else {
            toList.push(cleanDomain);
          }
        }
        moved = true;
        return {
          ...prev,
          levelUpConfig: normalizeLevelUpConfig({
            ...cfg,
            domainsByFamily: {
              ...cfg.domainsByFamily,
              [fromFamily]: fromList.length > 0 ? fromList : ["Foundations"],
              [toFamily]: toList,
            },
          }),
          levelUpSkills: (prev.levelUpSkills ?? []).map((sk) =>
            sk.family === fromFamily && sk.domain === cleanDomain
              ? {
                  ...sk,
                  family: toFamily,
                  domain: finalDomain,
                  updatedAt: now,
                }
              : sk,
          ),
        };
      });
      return { moved, domain: finalDomain, reason };
    },
    [mutateWorkspace],
  );

  const batchUpdateLevelUpSkills = useCallback(
    (updates: Array<{ id: string; patch: Partial<LevelUpSkillNode> }>) => {
      if (updates.length === 0) return;
      const now = new Date().toISOString();
      const patchMap = new Map(updates.map((u) => [u.id, u.patch]));
      mutateWorkspace((prev) => {
        const currentList = prev.levelUpSkills ?? [];
        const nextList = currentList.map((sk) => {
          const patch = patchMap.get(sk.id);
          if (!patch) return sk;
          return normalizeLevelUpSkill(
            {
              ...sk,
              ...patch,
              id: sk.id,
              updatedAt: now,
            },
            { preserveWhitespace: true },
          );
        });
        return { ...prev, levelUpSkills: nextList };
      });
    },
    [mutateWorkspace],
  );

  const updateLevelUpConfig = useCallback(
    (patch: Partial<LevelUpConfig>) => {
      mutateWorkspace((prev) => ({
        ...prev,
        levelUpConfig: normalizeLevelUpConfig({
          ...(prev.levelUpConfig ?? createDefaultLevelUpConfig()),
          ...patch,
        }),
      }));
    },
    [mutateWorkspace],
  );

  const updateLevelUpCompass = useCallback(
    (updater: LevelUpCompass | ((prev: LevelUpCompass) => LevelUpCompass)) => {
      mutateWorkspace((prev) => {
        const current = prev.levelUpCompass
          ? normalizeLevelUpCompass(prev.levelUpCompass)
          : createDefaultCompass();
        const nextRaw =
          typeof updater === "function" ? updater(current) : updater;
        const normalized = normalizeLevelUpCompass({
          ...nextRaw,
          updatedAt: new Date().toISOString(),
        });
        return {
          ...prev,
          levelUpCompass: normalized,
        };
      });
    },
    [mutateWorkspace],
  );

  const loadLevelUpStarterData = useCallback(() => {
    const seed = createSeedLevelUpData();
    const mergedArchitect = mergeArchitectAiSeedPack(seed.skills, seed.config);
    const mergedAll = mergeMissingEmptyFamilySeedPacks(
      mergedArchitect.skills.filter((s) => s.family === "AI & Technology"),
      mergedArchitect.config,
    );
    mutateWorkspace((prev) => ({
      ...prev,
      levelUpResources: seed.resources,
      levelUpSkills: mergedAll.skills,
      levelUpConfig: mergedAll.config,
    }));
  }, [mutateWorkspace]);

  const loadArchitectAiSkillPack = useCallback((): Omit<
    ApplySeedPackResult,
    "skills" | "config"
  > => {
    const preview = mergeArchitectAiSeedPack(
      workspace.levelUpSkills ?? [],
      normalizeLevelUpConfig(workspace.levelUpConfig),
    );
    mutateWorkspace((prev) => {
      const merged = mergeArchitectAiSeedPack(
        prev.levelUpSkills ?? [],
        normalizeLevelUpConfig(prev.levelUpConfig),
      );
      return {
        ...prev,
        levelUpSkills: merged.skills,
        levelUpConfig: merged.config,
      };
    });
    return {
      addedSkillsCount: preview.addedSkillsCount,
      addedDomainsCount: preview.addedDomainsCount,
      skippedSkillsCount: preview.skippedSkillsCount,
    };
  }, [mutateWorkspace, workspace.levelUpSkills, workspace.levelUpConfig]);

  const loadFamilySkillPack = useCallback(
    (
      packId: string,
    ): Omit<ApplySeedPackResult, "skills" | "config"> & { family: string } => {
      const pack = getFamilySeedPackById(packId);
      if (!pack) {
        return {
          addedSkillsCount: 0,
          addedDomainsCount: 0,
          skippedSkillsCount: 0,
          family: "",
        };
      }
      const preview = mergeFamilySeedPack(
        workspace.levelUpSkills ?? [],
        normalizeLevelUpConfig(workspace.levelUpConfig),
        pack,
      );
      mutateWorkspace((prev) => {
        const merged = mergeFamilySeedPack(
          prev.levelUpSkills ?? [],
          normalizeLevelUpConfig(prev.levelUpConfig),
          pack,
        );
        return {
          ...prev,
          levelUpSkills: merged.skills,
          levelUpConfig: merged.config,
        };
      });
      return {
        addedSkillsCount: preview.addedSkillsCount,
        addedDomainsCount: preview.addedDomainsCount,
        skippedSkillsCount: preview.skippedSkillsCount,
        family: pack.family,
      };
    },
    [mutateWorkspace, workspace.levelUpSkills, workspace.levelUpConfig],
  );

  const mirrorProofOfWorkToAchievement = useCallback(
    (skillId: string, proofId: string): { mirrored: boolean; entryId?: string } => {
      const now = new Date().toISOString();
      const skill = (workspace.levelUpSkills ?? []).find((s) => s.id === skillId);
      const proof = skill?.proofOfWork.find((p) => p.id === proofId);
      if (!skill || !proof) return { mirrored: false };

      if (proof.achievementEntryId) {
        const entryIdToRemove = proof.achievementEntryId;
        mutateWorkspace((prev) => ({
          ...prev,
          entries: prev.entries.filter((e) => e.id !== entryIdToRemove),
          levelUpSkills: (prev.levelUpSkills ?? []).map((s) =>
            s.id === skillId
              ? {
                  ...s,
                  proofOfWork: s.proofOfWork.map((p) =>
                    p.id === proofId
                      ? { ...p, achievementEntryId: undefined }
                      : p,
                  ),
                  updatedAt: now,
                }
              : s,
          ),
        }));
        return { mirrored: false };
      }

      const newEntryId = levelUpUid("ent-ach");
      const entry: Entry = {
        id: newEntryId,
        type: "log",
        title: proof.title,
        content: `<p>Proof of Work for <strong>${skill.name.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")}</strong> (${skill.family} · ${skill.domain}).</p>`,
        contentPreview: `Proof of Work · ${skill.name}`,
        createdAt: proof.completedAt || now,
        updatedAt: now,
        scheduledAt: proof.completedAt || now,
        completedAt: proof.completedAt || now,
        endAt: null,
        completed: true,
        focusBucket: null,
        source: "achievement",
        isAchievement: true,
        coreProof: true,
        proofTakeaway: `Skill proof for ${skill.name} (${skill.level})`,
        proofUrl: proof.url,
        identityLabels: [skill.family],
        tags: ["level-up", skill.domain.toLowerCase().replace(/\s+/g, "-")],
      };

      mutateWorkspace((prev) => ({
        ...prev,
        entries: [entry, ...prev.entries],
        levelUpSkills: (prev.levelUpSkills ?? []).map((s) =>
          s.id === skillId
            ? {
                ...s,
                proofOfWork: s.proofOfWork.map((p) =>
                  p.id === proofId
                    ? { ...p, achievementEntryId: newEntryId }
                    : p,
                ),
                updatedAt: now,
              }
            : s,
        ),
      }));
      return { mirrored: true, entryId: newEntryId };
    },
    [mutateWorkspace, workspace.levelUpSkills],
  );

  const sendLevelUpNextStepToFocus = useCallback(
    (resourceId: string): Entry | null => {
      const resource = (workspace.levelUpResources ?? []).find(
        (r) => r.id === resourceId,
      );
      if (!resource) return null;
      const firstOpen = resource.checklist.find((c) => !c.completed)?.label;
      const taskTitle =
        resource.nextStep?.trim() ||
        firstOpen ||
        `Continue: ${resource.title}`;
      const now = new Date().toISOString();
      const entry: Entry = {
        id: levelUpUid("ent-lu"),
        type: "task",
        title: taskTitle,
        content: `<p>From Level-Up resource: <strong>${resource.title.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")}</strong></p>`,
        contentPreview: `From Level-Up: ${resource.title}`,
        createdAt: now,
        updatedAt: now,
        scheduledAt: null,
        completedAt: null,
        endAt: null,
        completed: false,
        focusBucket: "x-active",
        source: "focus-active",
        tags: ["level-up"],
      };
      mutateWorkspace((prev) => ({
        ...prev,
        entries: [entry, ...prev.entries],
      }));
      return entry;
    },
    [mutateWorkspace, workspace.levelUpResources],
  );

  // Settings & Workspace lifecycle
  const updateSettings = useCallback(
    (patch: Partial<WorkspaceSettings>) => {
      mutateWorkspace((prev) => {
        const nextSettings: WorkspaceSettings = {
          ...prev.settings,
          ...patch,
        };
        if ("navigation" in patch) {
          const sanitized = sanitizeNavigationSettings(patch.navigation);
          if (sanitized) {
            nextSettings.navigation = sanitized;
          } else {
            delete nextSettings.navigation;
          }
        }
        return {
          ...prev,
          settings: nextSettings,
        };
      });
    },
    [mutateWorkspace],
  );

  const updateGistConfig = useCallback(
    (patch: Partial<GistSyncConfig>) => {
      if (patch.lastDirection === "push" || patch.lastDirection === "pull") {
        autoPushDirtyRef.current = false;
        persistGistDirtyFlag(false);
        autoPushConflictRef.current = false;
        autoPushConflictToastShownRef.current = false;
        lastAutoPullConflictRemoteRef.current = null;
        clearAutoPushTimers();
        setAutoPushStatus((prev) => ({
          phase: "idle",
          secondsRemaining: null,
          hasPendingChanges: false,
          lastAutoPushedAt: prev.lastAutoPushedAt,
          conflictRemoteUpdatedAt: null,
          message: null,
        }));
        setAutoPullStatus((prev) => ({
          ...prev,
          phase: "idle",
          hasRemoteUpdate: false,
          message: null,
        }));
      }
      setGistConfig((prev) => ({ ...prev, ...patch }));
      if (
        patch.syncNoteBodies !== undefined ||
        patch.syncAiChats !== undefined
      ) {
        setR2SyncConfig((prev) => ({
          ...prev,
          ...(patch.syncNoteBodies !== undefined
            ? { syncNoteBodies: patch.syncNoteBodies }
            : {}),
          ...(patch.syncAiChats !== undefined
            ? { syncAiChats: patch.syncAiChats }
            : {}),
        }));
      }
    },
    [clearAutoPushTimers],
  );

  const updateR2SyncConfig = useCallback(
    (patch: Partial<R2WorkspaceSyncConfig>) => {
      if (
        patch.lastDirection === "push" ||
        patch.lastDirection === "pull" ||
        patch.lastDirection === "full"
      ) {
        autoPushDirtyRef.current = false;
        persistGistDirtyFlag(false);
        autoPushConflictRef.current = false;
        autoPushConflictToastShownRef.current = false;
        lastAutoPullConflictRemoteRef.current = null;
        clearAutoPushTimers();
        setAutoPushStatus((prev) => ({
          phase: "idle",
          secondsRemaining: null,
          hasPendingChanges: false,
          lastAutoPushedAt: prev.lastAutoPushedAt,
          conflictRemoteUpdatedAt: null,
          message: null,
        }));
        setAutoPullStatus((prev) => ({
          ...prev,
          phase: "idle",
          hasRemoteUpdate: false,
          message: null,
        }));
      }
      setR2SyncConfig((prev) => ({ ...prev, ...patch }));
      if (
        patch.syncNoteBodies !== undefined ||
        patch.syncAiChats !== undefined
      ) {
        setGistConfig((prev) => ({
          ...prev,
          ...(patch.syncNoteBodies !== undefined
            ? { syncNoteBodies: patch.syncNoteBodies }
            : {}),
          ...(patch.syncAiChats !== undefined
            ? { syncAiChats: patch.syncAiChats }
            : {}),
        }));
      }
    },
    [clearAutoPushTimers],
  );

  const setSyncProvider = useCallback(
    (nextProvider: WorkspaceSyncProvider) => {
      if (nextProvider === latestSyncProviderRef.current) return;
      clearAutoPushTimers();
      clearAutoPullTimers();
      autoPushConflictRef.current = false;
      autoPushConflictToastShownRef.current = false;
      lastAutoPullConflictRemoteRef.current = null;
      initialAutoPullCheckedRef.current = false;
      setAutoPushStatus((prev) => ({
        phase: "idle",
        secondsRemaining: null,
        hasPendingChanges: autoPushDirtyRef.current,
        lastAutoPushedAt: prev.lastAutoPushedAt,
        conflictRemoteUpdatedAt: null,
        message: null,
      }));
      setAutoPullStatus((prev) => ({
        ...prev,
        phase: "idle",
        hasRemoteUpdate: false,
        message: null,
      }));
      setSyncProviderState(nextProvider);
    },
    [clearAutoPullTimers, clearAutoPushTimers],
  );

  const replaceWorkspace = useCallback(
    (
      next: KansoWorkspace,
      toastMessage?: string,
      options?: {
        preserveLocalLibrary?: boolean;
        pulledBodies?: PulledBodiesPayload;
        toastKind?: ToastMessage["kind"];
      },
    ) => {
      const preserveLocalLibrary = options?.preserveLocalLibrary ?? false;
      if (preserveLocalLibrary) {
        suppressAutoPushDirtyRef.current = true;
      } else {
        hasUserMutatedRef.current = true;
      }
      const empty = createEmptyWorkspace();
      const { viewPreferences: incomingViewPrefs, ...cleanNext } = next;
      saveLastRemoteSettingsSnapshot(cleanNext.settings, incomingViewPrefs);
      const effectiveScopeState = applyIncomingSyncScopeMetadata(
        cleanNext.syncScopeMetadata,
      );

      const normalizedLib = preserveLocalLibrary
        ? null
        : normalizeLibraryWorkspaceData({
            books: cleanNext.books,
            libraryFolders: cleanNext.libraryFolders,
            libraryCategories: cleanNext.libraryCategories,
            libraryViewFolders: cleanNext.libraryViewFolders,
            bookBookmarks: cleanNext.bookBookmarks,
            bookHighlights: cleanNext.bookHighlights,
          });

      const nextStreams = sanitizeYouTubeStreams(cleanNext.streams);
      const validPulledStreamIds = new Set(nextStreams.map((s) => s.id));

      setWorkspace((prev) => {
        const preservedLocalLayouts = seedStreamerLocalTabLayouts(
          prev.streamerState,
          prev.streamPresets,
        );
        const preservedLocalAudio = seedStreamerLocalAudioPrefs(
          prev.streamerState,
          prev.streamPresets,
        );
        const existingLocalTabs = loadStreamerLocalTabs();
        const tabsToPreserve =
          existingLocalTabs !== null
            ? existingLocalTabs
            : isMobileStreamerDevice()
              ? EMPTY_STREAMER_LOCAL_TABS
              : null;
        const syncedStreamer = normalizeStreamerWorkspace({
          rawFolders: Array.isArray(cleanNext.streamPlaylistFolders)
            ? cleanNext.streamPlaylistFolders
            : [],
          rawPresets: Array.isArray(cleanNext.streamPresets)
            ? cleanNext.streamPresets
            : [],
          rawState: cleanNext.streamerState,
          validStreamIds: validPulledStreamIds,
          preserveSidebarOpen: loadStreamerLocalSidebarOpen(
            prev.streamerState.sidebarOpen ?? true,
          ),
          preserveLocalLayoutsByKey: preservedLocalLayouts,
          preserveLocalAudioPrefs: preservedLocalAudio,
          preserveLocalTabs: tabsToPreserve,
        });
        const resolvedLocalTabs: StreamerLocalTabsState = {
          openPresetIds: syncedStreamer.streamerState.openPresetIds ?? [],
          previewPresetId: syncedStreamer.streamerState.previewPresetId ?? null,
          scratchTabOpen: Boolean(syncedStreamer.streamerState.scratchTabOpen),
          activeTabKey: syncedStreamer.streamerState.activeTabKey ?? null,
        };
        if (
          existingLocalTabs === null ||
          !areStreamerLocalTabsEqual(existingLocalTabs, resolvedLocalTabs)
        ) {
          saveStreamerLocalTabs(resolvedLocalTabs, false);
        }

        const nextEntriesRaw = migrateEntries(
          Array.isArray(cleanNext.entries) ? cleanNext.entries : [],
        );

        const incomingFolderOrder = sanitizeLibraryFolderOrderMap(
          cleanNext.libraryFolderOrder,
        );
        const incomingCategoryOrder = sanitizeLibraryCategoryOrderMap(
          cleanNext.libraryCategoryOrder,
        );
        const incomingTagOrder = sanitizeLibraryTagOrder(
          cleanNext.libraryTagOrder,
        );

        let finalEntries: Entry[];
        let finalBooks: BookRecord[];
        let finalLibraryFolders: LibraryFolder[];
        let finalLibraryCategories: LibraryCategory[];
        let finalLibraryViewFolders: LibraryViewFolder[];
        let finalBookBookmarks: BookBookmark[];
        let finalBookHighlights: BookHighlight[];

        if (preserveLocalLibrary) {
          // Book-linked notes & shelf/tag orders sync across devices; Library books, folders & annotations stay local.
          finalEntries = nextEntriesRaw;
          finalBooks = prev.books;
          finalLibraryFolders = applySyncedLibraryFolderOrder(
            prev.libraryFolders ?? [],
            incomingFolderOrder,
          );
          finalLibraryCategories = applySyncedLibraryCategoryOrder(
            prev.libraryCategories ?? [],
            incomingCategoryOrder,
          );
          finalLibraryViewFolders = prev.libraryViewFolders ?? [];
          finalBookBookmarks = prev.bookBookmarks ?? [];
          finalBookHighlights = prev.bookHighlights ?? [];
        } else {
          const lib = normalizedLib!;
          const localBindingById = new Map<
            string,
            { storageMode: BookRecord["storageMode"]; externalUri?: string }
          >();
          const localBindingByHash = new Map<
            string,
            { storageMode: BookRecord["storageMode"]; externalUri?: string }
          >();
          for (const localBook of prev.books) {
            if (localBook.storageMode === "android-uri" && localBook.externalUri) {
              const binding = {
                storageMode: localBook.storageMode,
                externalUri: localBook.externalUri,
              };
              localBindingById.set(localBook.id, binding);
              if (localBook.fileHash) {
                localBindingByHash.set(localBook.fileHash, binding);
              }
            }
          }

          finalEntries = nextEntriesRaw;
          finalBooks = lib.books.map((remoteBook) => {
            const {
              externalUri: _foreignUri,
              storageMode: _foreignMode,
              ...cleanRemote
            } = remoteBook;
            const localBinding =
              localBindingById.get(remoteBook.id) ??
              (remoteBook.fileHash
                ? localBindingByHash.get(remoteBook.fileHash)
                : undefined);
            const merged = localBinding ? { ...cleanRemote, ...localBinding } : cleanRemote;
            return isDataImageUrl(merged.coverDataUrl)
              ? {
                  ...merged,
                  coverDataUrl: externalizeBookCoverSync(
                    merged.id,
                    merged.coverDataUrl,
                  ),
                }
              : merged;
          });
          finalLibraryFolders = applySyncedLibraryFolderOrder(
            lib.libraryFolders,
            incomingFolderOrder,
          );
          finalLibraryCategories = applySyncedLibraryCategoryOrder(
            lib.libraryCategories,
            incomingCategoryOrder,
          );
          finalLibraryViewFolders = lib.libraryViewFolders;
          finalBookBookmarks = lib.bookBookmarks;
          finalBookHighlights = lib.bookHighlights;
        }

        const nextAudioTracks = preserveLocalLibrary
          ? prev.audioTracks ?? []
          : (Array.isArray(cleanNext.audioTracks) ? cleanNext.audioTracks : []).map(
              (t) =>
                isDataImageUrl(t.coverDataUrl)
                  ? {
                      ...t,
                      coverDataUrl: externalizeAudioCoverSync(
                        t.id,
                        t.coverDataUrl,
                      ),
                    }
                  : t,
            );

        return purgeWorkspace({
          ...empty,
          ...cleanNext,
          version: 3,
          entries: finalEntries,
          scratchpads: Array.isArray(cleanNext.scratchpads)
            ? cleanNext.scratchpads
            : [],
          customTabs: Array.isArray(cleanNext.customTabs)
            ? cleanNext.customTabs
            : [],
          habitLogs: Array.isArray(cleanNext.habitLogs)
            ? cleanNext.habitLogs
            : [],
          noteNotebooks: Array.isArray(cleanNext.noteNotebooks)
            ? cleanNext.noteNotebooks
            : [],
          noteSpaces: Array.isArray(cleanNext.noteSpaces)
            ? cleanNext.noteSpaces
            : [],
          listSpaces: Array.isArray(cleanNext.listSpaces)
            ? cleanNext.listSpaces
            : [],
          listGroupPrefs:
            cleanNext.listGroupPrefs &&
            typeof cleanNext.listGroupPrefs === "object"
              ? cleanNext.listGroupPrefs
              : {},
          aiChats: Array.isArray(cleanNext.aiChats)
            ? cleanNext.aiChats
            : [],
          aiChatFolders: Array.isArray(cleanNext.aiChatFolders)
            ? cleanNext.aiChatFolders
            : [],
          books: finalBooks,
          libraryFolders: finalLibraryFolders,
          libraryCategories: finalLibraryCategories,
          libraryFolderOrder:
            incomingFolderOrder ?? extractLibraryFolderOrderMap(finalLibraryFolders),
          libraryCategoryOrder:
            incomingCategoryOrder ??
            extractLibraryCategoryOrderMap(finalLibraryCategories),
          libraryTagOrder: incomingTagOrder,
          libraryViewFolders: finalLibraryViewFolders,
          bookBookmarks: finalBookBookmarks,
          bookHighlights: finalBookHighlights,
          audioTracks: nextAudioTracks,
          audioFolders: preserveLocalLibrary
            ? prev.audioFolders ?? []
            : Array.isArray(cleanNext.audioFolders)
              ? cleanNext.audioFolders
              : [],
          audioPlaylists: preserveLocalLibrary
            ? prev.audioPlaylists ?? []
            : Array.isArray(cleanNext.audioPlaylists)
              ? cleanNext.audioPlaylists
              : [],
          audioMixPresets: preserveLocalLibrary
            ? prev.audioMixPresets ?? []
            : Array.isArray(cleanNext.audioMixPresets)
              ? cleanNext.audioMixPresets
              : [],
          audioState: preserveLocalLibrary
            ? prev.audioState ?? { ...DEFAULT_AUDIO_STATE }
            : normalizeAudioState(
                cleanNext.audioState,
                new Set(
                  (Array.isArray(cleanNext.audioTracks)
                    ? cleanNext.audioTracks
                    : []
                  ).map((t) => t.id),
                ),
              ),
          streams: nextStreams,
          streamFolders: Array.isArray(cleanNext.streamFolders)
            ? cleanNext.streamFolders
            : [],
          streamPlaylistFolders: syncedStreamer.streamPlaylistFolders,
          streamTopicIcons:
            cleanNext.streamTopicIcons &&
            typeof cleanNext.streamTopicIcons === "object"
              ? cleanNext.streamTopicIcons
              : {},
          streamTopicOrder: Array.isArray(cleanNext.streamTopicOrder)
            ? cleanNext.streamTopicOrder.filter(
                (t): t is string =>
                  typeof t === "string" && t.trim().length > 0,
              )
            : undefined,
          streamSavedTopics: Array.isArray(cleanNext.streamSavedTopics)
            ? cleanNext.streamSavedTopics.filter(
                (t): t is string =>
                  typeof t === "string" && t.trim().length > 0,
              )
            : undefined,
          streamSavedTags: Array.isArray(cleanNext.streamSavedTags)
            ? cleanNext.streamSavedTags.filter(
                (t): t is string =>
                  typeof t === "string" && t.trim().length > 0,
              )
            : undefined,
          streamChannels:
            cleanNext.streamChannels &&
            typeof cleanNext.streamChannels === "object"
              ? cleanNext.streamChannels
              : {},
          streamPresets: syncedStreamer.streamPresets,
          streamerState: syncedStreamer.streamerState,
          contacts: Array.isArray(cleanNext.contacts) ? cleanNext.contacts : [],
          contactCircles: Array.isArray(cleanNext.contactCircles)
            ? cleanNext.contactCircles
            : DEFAULT_CONTACT_CIRCLES.map((c) => ({ ...c })),
          financeAccounts: Array.isArray(cleanNext.financeAccounts)
            ? cleanNext.financeAccounts
            : [],
          financeCategories: Array.isArray(cleanNext.financeCategories)
            ? cleanNext.financeCategories
            : DEFAULT_FINANCE_CATEGORIES.map((c) => ({ ...c })),
          financeTransactions: Array.isArray(cleanNext.financeTransactions)
            ? cleanNext.financeTransactions
            : [],
          financeSubscriptions: Array.isArray(cleanNext.financeSubscriptions)
            ? cleanNext.financeSubscriptions
            : [],
          financeSettings: {
            ...DEFAULT_FINANCE_SETTINGS,
            ...(cleanNext.financeSettings || {}),
          },
          languages: Array.isArray(cleanNext.languages)
            ? cleanNext.languages
            : [],
          languageDecks: Array.isArray(cleanNext.languageDecks)
            ? cleanNext.languageDecks
            : [],
          languageItems: Array.isArray(cleanNext.languageItems)
            ? cleanNext.languageItems
            : [],
          languageDailyStats: Array.isArray(cleanNext.languageDailyStats)
            ? cleanNext.languageDailyStats
            : [],
          languageActiveId:
            typeof cleanNext.languageActiveId === "string" ||
            cleanNext.languageActiveId === null
              ? cleanNext.languageActiveId
              : (Array.isArray(cleanNext.languages)
                  ? cleanNext.languages[0]?.id ?? null
                  : null),
          dossierBio: cleanNext.dossierBio
            ? normalizeDossierBio(cleanNext.dossierBio)
            : normalizeDossierBio(DEFAULT_DOSSIER_BIO),
          dossierFolders: Array.isArray(cleanNext.dossierFolders)
            ? cleanNext.dossierFolders.map(normalizeDossierFolder)
            : [],
          dossierResumes: Array.isArray(cleanNext.dossierResumes)
            ? cleanNext.dossierResumes.map(normalizeDossierResume)
            : [],
          levelUpResources: Array.isArray(cleanNext.levelUpResources)
            ? cleanNext.levelUpResources.map((r) => normalizeLevelUpResource(r))
            : [],
          levelUpSkills: Array.isArray(cleanNext.levelUpSkills)
            ? cleanNext.levelUpSkills.map((s) => normalizeLevelUpSkill(s))
            : [],
          levelUpConfig: normalizeLevelUpConfig(cleanNext.levelUpConfig),
          levelUpCompass: cleanNext.levelUpCompass
            ? normalizeLevelUpCompass(cleanNext.levelUpCompass)
            : createDefaultCompass(),
          settings: (() => {
            const incomingMerged = {
              ...empty.settings,
              ...(cleanNext.settings || {}),
              ...normalizeFontSettings(cleanNext.settings),
              timelineDisplayMode: normalizeTimelineDisplayMode(
                cleanNext.settings?.timelineDisplayMode,
              ),
              timelineContentLength:
                cleanNext.settings?.timelineContentLength || "4",
              logTimestampMode:
                cleanNext.settings?.logTimestampMode || "created-only",
              epubPrefs: {
                ...empty.settings.epubPrefs!,
                ...(cleanNext.settings?.epubPrefs || {}),
              },
              navigation: sanitizeNavigationSettings(
                cleanNext.settings?.navigation,
              ),
            };
            return mergeSettingsOnPull(
              prev.settings,
              incomingMerged,
              effectiveScopeState,
            );
          })(),
        });
      });

      // Apply synced view preferences to localStorage and notify active views
      applySyncedViewPreferences(incomingViewPrefs);

      // Apply decoupled IndexedDB bodies from pulled Gist shards or JSON backup
      if (options?.pulledBodies) {
        const pb = options.pulledBodies;
        const syncNotes = pb.syncedKinds?.noteBodies ?? true;
        const syncAi = Boolean(pb.syncedKinds?.aiChats);
        const bodyMode = pb.applyMode === "delta" ? "merge" : "replace";
        void (async () => {
          try {
            if (syncNotes) {
              await applyPulledNoteBodies(
                pb.noteBodies ?? [],
                bodyMode,
                bodyMode === "merge" ? pb.validBodyIds?.noteIds : undefined,
              );
              await applyPulledListItemBodies(
                pb.listItemBodies ?? [],
                bodyMode,
                bodyMode === "merge" ? pb.validBodyIds?.listItemIds : undefined,
              );
              await applyPulledContactBodies(
                pb.contactBodies ?? [],
                bodyMode,
                bodyMode === "merge" ? pb.validBodyIds?.contactIds : undefined,
              );
              if (!pb.isLegacyV1 || (pb.noteImages && pb.noteImages.length > 0)) {
                await applyPulledNoteImages(
                  pb.noteImages ?? [],
                  bodyMode,
                  bodyMode === "merge" ? pb.validBodyIds?.imageIds : undefined,
                );
              }
            }
            if (syncAi) {
              await applyPulledAiBodies(
                pb.aiBodies ?? [],
                bodyMode,
                bodyMode === "merge" ? pb.validBodyIds?.aiChatIds : undefined,
              );
            }
          } catch {
            // Ignore transient IDB errors
          }
        })();
      }

      if (!preserveLocalLibrary && normalizedLib) {
        const validBookIds = new Set(normalizedLib.books.map((b) => b.id));
        const validAudioIds = new Set(
          (Array.isArray(cleanNext.audioTracks)
            ? cleanNext.audioTracks
            : []
          ).map((t) => t.id),
        );
        pruneMissingBookVoicePreferences(validBookIds);

        void (async () => {
          try {
            await Promise.all([
              libraryDb.replaceAllAnnotations(
                normalizedLib.bookBookmarks,
                normalizedLib.bookHighlights,
              ),
              libraryDb.pruneBookFiles(validBookIds),
              audioDb.pruneAudioFiles(validAudioIds),
              bookCoverDb.pruneCovers(validBookIds),
              audioCoverDb.pruneCovers(validAudioIds),
            ]);
          } catch {
            // Ignore
          }
        })();
      }

      if (toastMessage) {
        pushToast(
          toastMessage,
          "success",
          options?.toastKind ? { kind: options.toastKind } : undefined,
        );
      }
    },
    [pushToast],
  );

  const purgeWorkspaceSection = useCallback(
    (
      toastMessage: string,
      updater: (prev: KansoWorkspace) => KansoWorkspace,
    ) => {
      const removedNoteIds: string[] = [];
      const removedListItemIds: string[] = [];
      const removedContactIds: string[] = [];
      const removedAiChatIds: string[] = [];
      mutateWorkspace((prev) => {
        const next = updater(prev);
        const nextEntrySet = new Set(next.entries.map((e) => e.id));
        for (const e of prev.entries) {
          if (!nextEntrySet.has(e.id)) removedNoteIds.push(e.id);
        }
        const nextListItemSet = new Set(next.listItems.map((i) => i.id));
        for (const i of prev.listItems) {
          if (!nextListItemSet.has(i.id)) removedListItemIds.push(i.id);
        }
        const nextContactSet = new Set((next.contacts ?? []).map((c) => c.id));
        for (const c of prev.contacts ?? []) {
          if (!nextContactSet.has(c.id)) removedContactIds.push(c.id);
        }
        const nextAiSet = new Set((next.aiChats ?? []).map((c) => c.id));
        for (const c of prev.aiChats ?? []) {
          if (!nextAiSet.has(c.id)) removedAiChatIds.push(c.id);
        }
        return next;
      });
      queueMicrotask(() => {
        if (removedNoteIds.length > 0) {
          for (const id of removedNoteIds) deleteCachedNoteBody(id);
          void noteBodiesDb.deleteBodies(removedNoteIds);
        }
        if (removedListItemIds.length > 0) {
          for (const id of removedListItemIds) deleteCachedListItemBody(id);
          void listItemBodiesDb.deleteBodies(removedListItemIds);
        }
        if (removedContactIds.length > 0) {
          for (const id of removedContactIds) deleteCachedContactBody(id);
          void contactBodiesDb.deleteBodies(removedContactIds);
          for (const id of removedContactIds) void contactPhotoDb.deletePhoto(id);
        }
        if (removedAiChatIds.length > 0) {
          for (const id of removedAiChatIds) void aiVaultDb.deleteBody(id);
        }
      });
      if (toastMessage) pushToast(toastMessage, "success");
    },
    [mutateWorkspace, pushToast],
  );

  replaceWorkspaceRef.current = replaceWorkspace;

  const quickPushGistRef = useRef<() => Promise<boolean>>(async () => false);
  const rebuildAndCompactGistShardsRef = useRef<() => Promise<boolean>>(
    async () => false,
  );
  const quickPullGistRef = useRef<() => Promise<boolean>>(async () => false);
  const quickPushR2Ref = useRef<
    (options?: { forceFull?: boolean; bypassConflictCheck?: boolean }) => Promise<boolean>
  >(async () => false);
  const quickPullR2Ref = useRef<() => Promise<boolean>>(async () => false);

  const quickPushGist = useCallback(async (): Promise<boolean> => {
    if (latestGistSyncBusyRef.current !== null) return false;
    if (isDeviceOffline()) {
      const formatted = formatSyncFailure({
        action: "push",
        target: "GitHub Gist",
        offlinePrecheck: true,
      });
      pushToast(formatted.detail, formatted.tone, {
        title: formatted.title,
        kind: formatted.kind,
        action: {
          label: "Retry",
          onClick: () => void quickPushGistRef.current(),
        },
      });
      return false;
    }
    clearAutoPushTimers();
    latestGistSyncBusyRef.current = "push";
    setGistSyncBusy("push");
    try {
      const snapshot = latestWorkspaceRef.current;
      const result = await pushWorkspaceToGist(
        snapshot,
        latestGistConfigRef.current,
      );
      autoPushDirtyRef.current = false;
      persistGistDirtyFlag(false);
      autoPushConflictRef.current = false;
      autoPushConflictToastShownRef.current = false;
      lastAutoPullConflictRemoteRef.current = null;
      updateGistConfig({
        gistId: result.gistId,
        lastSyncedAt: result.updatedAt,
        lastRemoteUpdatedAt: result.updatedAt,
        lastDirection: "push",
      });
      const changedFilesCount =
        result.uploadedSectionCount +
        result.uploadedShardCount +
        result.deletedShardCount;
      pushToast(
        result.createdNew
          ? `Created Gist (${result.gistId.slice(0, 8)}…) & pushed`
          : result.skippedNoChanges
            ? "Already up to date with GitHub Gist"
            : `Pushed ${changedFilesCount} updated file${changedFilesCount === 1 ? "" : "s"} to GitHub Gist`,
        "success",
        { kind: "sync" },
      );
      return true;
    } catch (err) {
      const formatted = formatSyncFailure({
        action: "push",
        target: "GitHub Gist",
        err,
      });
      pushToast(formatted.detail, formatted.tone, {
        title: formatted.title,
        kind: formatted.kind,
        action: {
          label: "Retry",
          onClick: () => void quickPushGistRef.current(),
        },
      });
      return false;
    } finally {
      latestGistSyncBusyRef.current = null;
      setGistSyncBusy(null);
    }
  }, [clearAutoPushTimers, updateGistConfig, pushToast]);
  quickPushGistRef.current = quickPushGist;

  const rebuildAndCompactGistShards = useCallback(async (): Promise<boolean> => {
    if (latestGistSyncBusyRef.current !== null) return false;
    if (isDeviceOffline()) {
      const formatted = formatSyncFailure({
        action: "push",
        target: "GitHub Gist",
        offlinePrecheck: true,
      });
      pushToast(formatted.detail, formatted.tone, {
        title: formatted.title,
        kind: formatted.kind,
        action: {
          label: "Retry",
          onClick: () => void rebuildAndCompactGistShardsRef.current(),
        },
      });
      return false;
    }
    clearAutoPushTimers();
    latestGistSyncBusyRef.current = "push";
    setGistSyncBusy("push");
    try {
      const snapshot = latestWorkspaceRef.current;
      const result = await pushWorkspaceToGist(
        snapshot,
        latestGistConfigRef.current,
        { forceCompact: true },
      );
      autoPushDirtyRef.current = false;
      persistGistDirtyFlag(false);
      autoPushConflictRef.current = false;
      autoPushConflictToastShownRef.current = false;
      lastAutoPullConflictRemoteRef.current = null;
      updateGistConfig({
        gistId: result.gistId,
        lastSyncedAt: result.updatedAt,
        lastRemoteUpdatedAt: result.updatedAt,
        lastDirection: "push",
      });
      pushToast(
        result.deletedShardCount > 0
          ? `Rebuilt & compacted shards (removed ${result.deletedShardCount} obsolete)`
          : "Rebuilt & compacted Gist shards",
        "success",
        { kind: "sync" },
      );
      return true;
    } catch (err) {
      const formatted = formatSyncFailure({
        action: "push",
        target: "GitHub Gist",
        err,
      });
      pushToast(formatted.detail, formatted.tone, {
        title: formatted.title,
        kind: formatted.kind,
        action: {
          label: "Retry",
          onClick: () => void rebuildAndCompactGistShardsRef.current(),
        },
      });
      return false;
    } finally {
      latestGistSyncBusyRef.current = null;
      setGistSyncBusy(null);
    }
  }, [clearAutoPushTimers, updateGistConfig, pushToast]);
  rebuildAndCompactGistShardsRef.current = rebuildAndCompactGistShards;

  const quickPullGist = useCallback(async (): Promise<boolean> => {
    if (latestGistSyncBusyRef.current !== null) return false;
    if (isDeviceOffline()) {
      const formatted = formatSyncFailure({
        action: "pull",
        target: "GitHub Gist",
        offlinePrecheck: true,
      });
      pushToast(formatted.detail, formatted.tone, {
        title: formatted.title,
        kind: formatted.kind,
        action: {
          label: "Retry",
          onClick: () => void quickPullGistRef.current(),
        },
      });
      return false;
    }
    clearAutoPushTimers();
    clearAutoPullTimers();
    latestGistSyncBusyRef.current = "pull";
    setGistSyncBusy("pull");
    try {
      const preview = await pullWorkspaceFromGist(
        latestGistConfigRef.current,
        latestWorkspaceRef.current,
      );
      autoPushDirtyRef.current = false;
      persistGistDirtyFlag(false);
      autoPushConflictRef.current = false;
      autoPushConflictToastShownRef.current = false;
      lastAutoPullConflictRemoteRef.current = null;
      const fetchedParts =
        preview.deltaSummary.downloadedSections +
        preview.deltaSummary.downloadedShards;
      const totalParts =
        preview.deltaSummary.totalSections +
        preview.deltaSummary.totalShards;
      replaceWorkspace(
        preview.workspace,
        preview.warnings.length > 0
          ? `Pulled Gist (${preview.warnings.length} shard warning)`
          : preview.deltaSummary.isDelta
            ? fetchedParts === 0
              ? "Already up to date with GitHub Gist"
              : `Pulled ${fetchedParts}/${totalParts} updated part${fetchedParts === 1 ? "" : "s"} from GitHub Gist`
            : "Pulled workspace from GitHub Gist",
        {
          preserveLocalLibrary: true,
          toastKind: "sync",
          pulledBodies: {
            noteBodies: preview.noteBodies,
            listItemBodies: preview.listItemBodies,
            contactBodies: preview.contactBodies,
            noteImages: preview.noteImages,
            aiBodies: preview.aiBodies,
            syncedKinds: preview.syncedKinds,
            applyMode: preview.applyMode,
            validBodyIds: preview.validBodyIds,
            isLegacyV1: preview.isLegacyV1,
          },
        },
      );
      updateGistConfig({
        lastSyncedAt: preview.remoteUpdatedAt,
        lastRemoteUpdatedAt: preview.remoteUpdatedAt,
        lastDirection: "pull",
      });
      return true;
    } catch (err) {
      const formatted = formatSyncFailure({
        action: "pull",
        target: "GitHub Gist",
        err,
      });
      pushToast(formatted.detail, formatted.tone, {
        title: formatted.title,
        kind: formatted.kind,
        action: {
          label: "Retry",
          onClick: () => void quickPullGistRef.current(),
        },
      });
      return false;
    } finally {
      latestGistSyncBusyRef.current = null;
      setGistSyncBusy(null);
    }
  }, [
    clearAutoPullTimers,
    clearAutoPushTimers,
    replaceWorkspace,
    updateGistConfig,
    pushToast,
  ]);
  quickPullGistRef.current = quickPullGist;

  const executeDirectR2Push = useCallback(
    async (
      snapshot: KansoWorkspace,
      options?: {
        forceFull?: boolean;
        prefetchedManifest?: R2WorkspaceManifest | null;
      },
    ): Promise<boolean> => {
      const result = await pushWorkspaceToR2(
        snapshot,
        latestR2SyncConfigRef.current,
        loadBookSyncConfig(),
        options,
      );
      autoPushDirtyRef.current = false;
      persistGistDirtyFlag(false);
      autoPushConflictRef.current = false;
      autoPushConflictToastShownRef.current = false;
      lastAutoPullConflictRemoteRef.current = null;
      setAutoPushStatus((prev) =>
        prev.phase === "conflict" || prev.phase === "error" || prev.phase === "pending"
          ? {
              ...prev,
              phase: "idle",
              secondsRemaining: null,
              hasPendingChanges: false,
              lastAutoPushedAt: result.updatedAt,
              conflictRemoteUpdatedAt: null,
              message: null,
            }
          : prev,
      );
      updateR2SyncConfig({
        lastSyncedAt: result.updatedAt,
        lastRemoteUpdatedAt: result.updatedAt,
        lastDirection: options?.forceFull ? "full" : "push",
      });
      const changedParts =
        result.uploadedSectionCount + result.uploadedObjectCount;
      const summaryParts: string[] = [];
      if (changedParts > 0) {
        summaryParts.push(
          `${changedParts} updated part${changedParts === 1 ? "" : "s"}`,
        );
      }
      if (result.deletedObjectCount > 0) {
        summaryParts.push(`${result.deletedObjectCount} pruned`);
      }
      pushToast(
        result.skippedNoChanges
          ? "Already up to date with Cloudflare R2"
          : options?.forceFull
            ? `Force-synced ${changedParts} part${changedParts === 1 ? "" : "s"} to Cloudflare R2`
            : `Pushed ${summaryParts.join(" · ")} to Cloudflare R2`,
        "success",
        { kind: "sync" },
      );
      return true;
    },
    [updateR2SyncConfig, pushToast],
  );

  const executeDirectR2Pull = useCallback(
    async (prefetchedManifest?: R2WorkspaceManifest | null): Promise<boolean> => {
      const preview = await pullWorkspaceFromR2(
        loadBookSyncConfig(),
        latestWorkspaceRef.current,
        prefetchedManifest ? { prefetchedManifest } : undefined,
      );
      autoPushDirtyRef.current = false;
      persistGistDirtyFlag(false);
      autoPushConflictRef.current = false;
      autoPushConflictToastShownRef.current = false;
      lastAutoPullConflictRemoteRef.current = null;
      setAutoPushStatus((prev) =>
        prev.phase === "conflict"
          ? {
              ...prev,
              phase: "idle",
              secondsRemaining: null,
              hasPendingChanges: false,
              conflictRemoteUpdatedAt: null,
              message: null,
            }
          : prev,
      );
      const fetchedParts =
        preview.deltaSummary.downloadedSections +
        preview.deltaSummary.downloadedObjects;
      const totalParts =
        preview.deltaSummary.totalSections + preview.deltaSummary.totalObjects;
      replaceWorkspace(
        preview.workspace,
        preview.warnings.length > 0
          ? `Pulled from Cloudflare R2 (${preview.warnings.length} warning)`
          : fetchedParts === 0
            ? "Already up to date with Cloudflare R2"
            : `Pulled ${fetchedParts}/${totalParts} updated part${fetchedParts === 1 ? "" : "s"} from Cloudflare R2`,
        {
          preserveLocalLibrary: true,
          toastKind: "sync",
          pulledBodies: {
            noteBodies: preview.noteBodies,
            listItemBodies: preview.listItemBodies,
            contactBodies: preview.contactBodies,
            noteImages: preview.noteImages,
            aiBodies: preview.aiBodies,
            syncedKinds: preview.syncedKinds,
            applyMode: preview.applyMode,
            validBodyIds: preview.validBodyIds,
            isLegacyV1: preview.isLegacyV1,
          },
        },
      );
      updateR2SyncConfig({
        lastSyncedAt: preview.remoteUpdatedAt,
        lastRemoteUpdatedAt: preview.remoteUpdatedAt,
        lastDirection: "pull",
      });
      return true;
    },
    [replaceWorkspace, updateR2SyncConfig],
  );

  const openR2ConflictDialog = useCallback(
    (
      conflict: R2WorkspacePushConflictInfo,
      forceFull?: boolean,
    ): Promise<boolean> => {
      r2ConflictModalOpenRef.current = true;
      return new Promise<boolean>((resolve) => {
        setR2PushConflictPrompt({
          conflict,
          busyAction: null,
          forceFull,
          resolve,
        });
      });
    },
    [],
  );

  const handleR2PushConflictAction = useCallback(
    async (action: R2ConflictAction) => {
      const activePrompt = r2PushConflictPrompt;
      if (!activePrompt || activePrompt.busyAction !== null) return;

      if (action === "cancel") {
        r2ConflictModalOpenRef.current = false;
        setR2PushConflictPrompt(null);
        activePrompt.resolve(false);
        return;
      }

      clearAutoPushTimers();
      clearAutoPullTimers();
      setR2PushConflictPrompt((prev) =>
        prev ? { ...prev, busyAction: action } : null,
      );
      const busyKind: "push" | "pull" = action === "pull" ? "pull" : "push";
      latestGistSyncBusyRef.current = busyKind;
      setGistSyncBusy(busyKind);

      try {
        if (action === "overwrite") {
          const ok = await executeDirectR2Push(latestWorkspaceRef.current, {
            forceFull: activePrompt.forceFull,
            prefetchedManifest: activePrompt.conflict.manifest,
          });
          r2ConflictModalOpenRef.current = false;
          setR2PushConflictPrompt(null);
          activePrompt.resolve(ok);
          return;
        }

        if (action === "pull") {
          const ok = await executeDirectR2Pull(activePrompt.conflict.manifest);
          r2ConflictModalOpenRef.current = false;
          setR2PushConflictPrompt(null);
          activePrompt.resolve(ok);
          return;
        }

        // action === "pull-and-push"
        const localSnapshot = latestWorkspaceRef.current;
        const preview = await pullWorkspaceFromR2(
          loadBookSyncConfig(),
          localSnapshot,
          { prefetchedManifest: activePrompt.conflict.manifest },
        );
        const { mergedWorkspace, filteredPulledBodies } =
          mergeR2WorkspaceForPullThenPush(localSnapshot, preview);

        if (filteredPulledBodies.syncedKinds.noteBodies) {
          await applyPulledNoteBodies(filteredPulledBodies.noteBodies, "merge");
          await applyPulledListItemBodies(
            filteredPulledBodies.listItemBodies,
            "merge",
          );
          await applyPulledContactBodies(
            filteredPulledBodies.contactBodies,
            "merge",
          );
          if (
            !preview.isLegacyV1 ||
            filteredPulledBodies.noteImages.length > 0
          ) {
            await applyPulledNoteImages(filteredPulledBodies.noteImages, "merge");
          }
        }
        if (filteredPulledBodies.syncedKinds.aiChats) {
          await applyPulledAiBodies(filteredPulledBodies.aiBodies, "merge");
        }

        replaceWorkspace(mergedWorkspace, undefined, {
          preserveLocalLibrary: true,
        });

        const pushRes = await pushWorkspaceToR2(
          mergedWorkspace,
          latestR2SyncConfigRef.current,
          loadBookSyncConfig(),
          {
            forceFull: activePrompt.forceFull,
            prefetchedManifest: activePrompt.conflict.manifest,
          },
        );

        autoPushDirtyRef.current = false;
        persistGistDirtyFlag(false);
        autoPushConflictRef.current = false;
        autoPushConflictToastShownRef.current = false;
        lastAutoPullConflictRemoteRef.current = null;
        setAutoPushStatus((prev) => ({
          ...prev,
          phase: "idle",
          secondsRemaining: null,
          hasPendingChanges: false,
          lastAutoPushedAt: pushRes.updatedAt,
          conflictRemoteUpdatedAt: null,
          message: null,
        }));
        updateR2SyncConfig({
          lastSyncedAt: pushRes.updatedAt,
          lastRemoteUpdatedAt: pushRes.updatedAt,
          lastDirection: activePrompt.forceFull ? "full" : "push",
        });
        pushToast("Pulled, merged & pushed to Cloudflare R2", "success", {
          kind: "sync",
        });

        r2ConflictModalOpenRef.current = false;
        setR2PushConflictPrompt(null);
        activePrompt.resolve(true);
      } catch (err) {
        const formatted = formatSyncFailure({
          action: busyKind,
          target: "Cloudflare R2",
          err,
        });
        pushToast(formatted.detail, formatted.tone, {
          title: formatted.title,
          kind: formatted.kind,
        });
        setR2PushConflictPrompt((prev) =>
          prev ? { ...prev, busyAction: null } : null,
        );
      } finally {
        latestGistSyncBusyRef.current = null;
        setGistSyncBusy(null);
      }
    },
    [
      r2PushConflictPrompt,
      clearAutoPushTimers,
      clearAutoPullTimers,
      executeDirectR2Push,
      executeDirectR2Pull,
      replaceWorkspace,
      updateR2SyncConfig,
      pushToast,
    ],
  );

  useBackHandler(
    Boolean(r2PushConflictPrompt && !r2PushConflictPrompt.busyAction),
    BACK_PRIORITY.CONFIRM,
    () => {
      void handleR2PushConflictAction("cancel");
    },
  );

  const quickPushR2 = useCallback(
    async (options?: {
      forceFull?: boolean;
      bypassConflictCheck?: boolean;
    }): Promise<boolean> => {
      if (
        latestGistSyncBusyRef.current !== null ||
        r2ConflictModalOpenRef.current
      ) {
        return false;
      }
      if (isDeviceOffline()) {
        const formatted = formatSyncFailure({
          action: "push",
          target: "Cloudflare R2",
          offlinePrecheck: true,
        });
        pushToast(formatted.detail, formatted.tone, {
          title: formatted.title,
          kind: formatted.kind,
          action: {
            label: "Retry",
            onClick: () => void quickPushR2Ref.current(options),
          },
        });
        return false;
      }
      clearAutoPushTimers();
      latestGistSyncBusyRef.current = "push";
      setGistSyncBusy("push");

      let handedOffToModal = false;
      try {
        const snapshot = latestWorkspaceRef.current;
        const workerCfg = loadBookSyncConfig();

        if (options?.bypassConflictCheck) {
          return await executeDirectR2Push(snapshot, {
            forceFull: options.forceFull,
          });
        }

        const inspection = await inspectR2WorkspacePushConflict(
          snapshot,
          workerCfg,
          latestR2SyncConfigRef.current,
        );

        if (inspection.conflict) {
          handedOffToModal = true;
          latestGistSyncBusyRef.current = null;
          setGistSyncBusy(null);
          return await openR2ConflictDialog(
            inspection.conflict,
            options?.forceFull,
          );
        }

        return await executeDirectR2Push(snapshot, {
          forceFull: options?.forceFull,
          prefetchedManifest: inspection.manifest,
        });
      } catch (err) {
        const formatted = formatSyncFailure({
          action: "push",
          target: "Cloudflare R2",
          err,
        });
        pushToast(formatted.detail, formatted.tone, {
          title: formatted.title,
          kind: formatted.kind,
          action: {
            label: "Retry",
            onClick: () => void quickPushR2Ref.current(options),
          },
        });
        return false;
      } finally {
        if (!handedOffToModal) {
          latestGistSyncBusyRef.current = null;
          setGistSyncBusy(null);
        }
      }
    },
    [clearAutoPushTimers, executeDirectR2Push, openR2ConflictDialog, pushToast],
  );
  quickPushR2Ref.current = quickPushR2;

  const openWorkspaceR2PushConflictPrompt = useCallback(async (): Promise<boolean> => {
    if (
      latestGistSyncBusyRef.current !== null ||
      r2ConflictModalOpenRef.current
    ) {
      return false;
    }
    const workerCfg = loadBookSyncConfig();
    if (!isBookSyncConfigured(workerCfg)) {
      pushToast(
        "Configure Cloudflare Worker URL and Bearer Token in Settings → Sync first.",
        "error",
      );
      return false;
    }
    if (isDeviceOffline()) {
      const formatted = formatSyncFailure({
        action: "sync",
        target: "Cloudflare R2",
        offlinePrecheck: true,
      });
      pushToast(formatted.detail, formatted.tone, {
        title: formatted.title,
        kind: formatted.kind,
      });
      return false;
    }

    latestGistSyncBusyRef.current = "push";
    setGistSyncBusy("push");
    let handedOffToModal = false;
    try {
      const inspection = await inspectR2WorkspacePushConflict(
        latestWorkspaceRef.current,
        workerCfg,
        latestR2SyncConfigRef.current,
      );
      if (inspection.conflict) {
        handedOffToModal = true;
        latestGistSyncBusyRef.current = null;
        setGistSyncBusy(null);
        return await openR2ConflictDialog(inspection.conflict);
      }

      autoPushConflictRef.current = false;
      setAutoPushStatus((prev) =>
        prev.phase === "conflict"
          ? {
              ...prev,
              phase: "idle",
              secondsRemaining: null,
              conflictRemoteUpdatedAt: null,
              message: null,
            }
          : prev,
      );
      pushToast(
        "Cloudflare R2 is now up to date — no conflict found.",
        "success",
        { kind: "sync" },
      );
      return true;
    } catch (err) {
      const formatted = formatSyncFailure({
        action: "sync",
        target: "Cloudflare R2",
        err,
      });
      pushToast(formatted.detail, formatted.tone, {
        title: formatted.title,
        kind: formatted.kind,
      });
      return false;
    } finally {
      if (!handedOffToModal) {
        latestGistSyncBusyRef.current = null;
        setGistSyncBusy(null);
      }
    }
  }, [openR2ConflictDialog, pushToast]);

  const quickPullR2 = useCallback(async (): Promise<boolean> => {
    if (latestGistSyncBusyRef.current !== null) return false;
    if (isDeviceOffline()) {
      const formatted = formatSyncFailure({
        action: "pull",
        target: "Cloudflare R2",
        offlinePrecheck: true,
      });
      pushToast(formatted.detail, formatted.tone, {
        title: formatted.title,
        kind: formatted.kind,
        action: {
          label: "Retry",
          onClick: () => void quickPullR2Ref.current(),
        },
      });
      return false;
    }
    clearAutoPushTimers();
    clearAutoPullTimers();
    latestGistSyncBusyRef.current = "pull";
    setGistSyncBusy("pull");
    try {
      return await executeDirectR2Pull();
    } catch (err) {
      const formatted = formatSyncFailure({
        action: "pull",
        target: "Cloudflare R2",
        err,
      });
      pushToast(formatted.detail, formatted.tone, {
        title: formatted.title,
        kind: formatted.kind,
        action: {
          label: "Retry",
          onClick: () => void quickPullR2Ref.current(),
        },
      });
      return false;
    } finally {
      latestGistSyncBusyRef.current = null;
      setGistSyncBusy(null);
    }
  }, [clearAutoPullTimers, clearAutoPushTimers, executeDirectR2Pull, pushToast]);
  quickPullR2Ref.current = quickPullR2;

  const quickPushWorkspace = useCallback(async (): Promise<boolean> => {
    return latestSyncProviderRef.current === "r2"
      ? quickPushR2()
      : quickPushGist();
  }, [quickPushR2, quickPushGist]);

  const quickPullWorkspace = useCallback(async (): Promise<boolean> => {
    return latestSyncProviderRef.current === "r2"
      ? quickPullR2()
      : quickPullGist();
  }, [quickPullR2, quickPullGist]);

  const clearWorkspaceData = useCallback(() => {
    hasUserMutatedRef.current = true;
    clearAllBodyCaches();
    clearAllCoverCaches();
    clearPendingWorkspaceDelta();
    void libraryDb.clearAllData();
    if (typeof localStorage !== "undefined") {
      try {
        localStorage.removeItem(STORAGE_WORKSPACE_KEY);
      } catch {
        // Ignore
      }
      for (const key of VIEW_PREFERENCE_STORAGE_KEYS) {
        try {
          localStorage.removeItem(key);
        } catch {
          // Ignore
        }
      }
    }
    saveStreamerLocalTabs(EMPTY_STREAMER_LOCAL_TABS, false);
    setWorkspace((prev) => ({
      ...createEmptyWorkspace(),
      settings: prev.settings,
      updatedAt: new Date().toISOString(),
    }));
    pushToast("Workspace cleared to a blank slate", "success");
  }, [pushToast]);

  const restoreSampleData = useCallback(() => {
    hasUserMutatedRef.current = true;
    clearAllBodyCaches();
    clearAllCoverCaches();
    clearPendingWorkspaceDelta();
    const seeded = createSeedWorkspace();
    const validBookIds = new Set(seeded.books.map((b) => b.id));
    pruneMissingBookVoicePreferences(validBookIds);
    if (isMobileStreamerDevice()) {
      saveStreamerLocalTabs(EMPTY_STREAMER_LOCAL_TABS, false);
      seeded.streamerState = {
        ...seeded.streamerState,
        openPresetIds: [],
        scratchTabOpen: false,
        activeTabKey: null,
        activePresetId: null,
      };
    } else {
      saveStreamerLocalTabsFromState(seeded.streamerState, false);
    }
    setWorkspace((prev) => ({
      ...seeded,
      settings: prev.settings,
      updatedAt: new Date().toISOString(),
    }));
    void (async () => {
      try {
        await Promise.all([
          libraryDb.replaceAllAnnotations(
            seeded.bookBookmarks ?? [],
            seeded.bookHighlights ?? [],
          ),
          libraryDb.pruneBookFiles(validBookIds),
          bookCoverDb.clearAllCovers(),
          audioCoverDb.clearAllCovers(),
          noteBodiesDb.clearAllBodies(),
          listItemBodiesDb.clearAllBodies(),
          contactBodiesDb.clearAllBodies(),
          contactPhotoDb.clearAllPhotos(),
          noteImageDb.replaceAllImages([]),
          aiVaultDb.replaceAllBodies([]),
        ]);
        const [migratedBodies, migratedCovers] = await Promise.all([
          migrateInlineBodiesToIndexedDb({
            entries: seeded.entries,
            listItems: seeded.listItems,
            contacts: seeded.contacts,
          }),
          migrateInlineCoversToIndexedDb({
            books: seeded.books,
            audioTracks: seeded.audioTracks,
          }),
        ]);
        if (migratedBodies.changed || migratedCovers.changed) {
          setWorkspace((prev) => ({
            ...prev,
            ...(migratedBodies.changed
              ? {
                  entries: migratedBodies.entries,
                  listItems: migratedBodies.listItems,
                  contacts: migratedBodies.contacts,
                }
              : {}),
            ...(migratedCovers.changed
              ? {
                  books: migratedCovers.books,
                  audioTracks: migratedCovers.audioTracks,
                }
              : {}),
          }));
        }
      } catch {
        // Ignore transient IDB errors
      }
    })();
    pushToast("Sample workspace data restored", "success");
  }, [pushToast]);

  const toastContextValue = useMemo<ToastContextValue>(
    () => ({ toasts, dismissToast }),
    [toasts, dismissToast],
  );

  const gistSyncStatusValue = useMemo<GistSyncStatusContextValue>(
    () => ({
      syncProvider,
      isR2WorkspaceConfigured: r2WorkerConfigured,
      gistSyncBusy,
      autoPushStatus,
      dismissAutoPushNotice,
      autoPullStatus,
      dismissAutoPullNotice,
      checkAutoPullNow,
    }),
    [
      syncProvider,
      r2WorkerConfigured,
      gistSyncBusy,
      autoPushStatus,
      dismissAutoPushNotice,
      autoPullStatus,
      dismissAutoPullNotice,
      checkAutoPullNow,
    ],
  );

  const workspaceContextValue = useMemo<WorkspaceContextValue>(
    () => ({
      workspace,
      storageMode,
      syncProvider,
      setSyncProvider,
      r2SyncConfig,
      updateR2SyncConfig,
      isR2WorkspaceConfigured: r2WorkerConfigured,
      gistConfig,
      setSuppressFocusActionToasts,
      pushToast,
      addFocusItem,
      addAutofocusItem,
      reenterAutofocusItem,
      completeAutofocusItem,
      bulkCompleteAutofocusItems,
      dismissAutofocusItem,
      dismissAutofocusPage,
      restoreAutofocusItem,
      bulkRestoreAutofocusItems,
      bulkScheduleAutofocusItems,
      moveAutofocusToBucket,
      moveAutofocusItemToBucket,
      addAutofocusLogNote,
      updateAutofocusLog,
      deleteAutofocusLog,
      nestAutofocusItemsIntoTask,
      addTaskSubtask,
      toggleTaskSubtask,
      updateTaskSubtask,
      deleteTaskSubtask,
      popOutTaskSubtask,
      promoteAutofocusItem,
      reorderAutofocusItem,
      applyAutofocusBucketOrder,
      moveAutofocusItemToTarget,
      bulkMoveAutofocusItemsToTarget,
      deleteAutofocusItemWithUndo,
      bulkDeleteAutofocusItems,
      moveFocusItem,
      clearFocusDayFromView,
      clearAllFocusFromView,
      deleteFocusDayEntries,
      deleteAllFocusCompletedEntries,
      addTimelineEntry,
      createEntry,
      addAchievementEntry,
      addAchievementIdentity,
      removeAchievementIdentity,
      updateEntry,
      toggleEntryCompleted,
      toggleEntryAchievement,
      cycleEventAttendance,
      setEventAttendance,
      deleteEntry,
      duplicateEntry,
      moveEntryToDate,
      addScratchpad,
      updateScratchpad,
      batchUpdateScratchpads,
      reorderScratchpads,
      deleteScratchpad,
      deleteScratchpads,
      duplicateScratchpads,
      sendScratchpadToTimeline,
      sendScratchpadToXActive,
      addCustomTab,
      updateCustomTab,
      deleteCustomTab,
      addNotePage,
      duplicateNotePage,
      deleteNotePage,
      archiveNotePage,
      addNoteNotebook,
      updateNoteNotebook,
      deleteNoteNotebook,
      reorderNoteNotebooks,
      reorderNoteEntries,
      addNoteSpace,
      updateNoteSpace,
      deleteNoteSpace,
      reorderNoteSpaces,
      addItemToNoteSpace,
      addAiChat,
      updateAiChat,
      bulkUpdateAiChats,
      reorderAiChats,
      deleteAiChat,
      addAiChatFolder,
      updateAiChatFolder,
      deleteAiChatFolder,
      reorderAiChatFolders,
      toggleAiChatNoteLink,
      toggleAiChatBookLink,
      addHabit,
      updateHabit,
      deleteHabit,
      toggleHabitCompletion,
      setHabitDayStatus,
      cycleHabitDayStatus,
      reorderHabits,
      addList,
      updateList,
      renameList,
      deleteList,
      reorderLists,
      reorderSublistSiblings,
      updateListGroupPrefs,
      addListItem,
      updateListItem,
      batchMutateListTaxonomy,
      reorderListItems,
      deleteListItem,
      deleteListItems,
      linkNoteToListItem,
      unlinkNoteFromListItem,
      updateNoteListItemLinkQuote,
      addListSpace,
      updateListSpace,
      deleteListSpace,
      reorderListSpaces,
      addItemToListSpace,
      addBook,
      updateBook,
      deleteBook,
      deleteBooks,
      offloadBooksLocalFiles,
      applyBookSyncPulledLibrary,
      updateLibraryState,
      reorderLibraryTags,
      syncLibraryAnnotationsFromDb,
      sendBookExcerptToNotes,
      addStream,
      importAudioTracksToStreamer,
      updateStream,
      deleteStream,
      toggleStreamInGrid,
      loadStreamsToGrid,
      addStreamSlot,
      updateStreamSlot,
      updateAllStreamSlots,
      removeStreamSlot,
      transferStreamSlotBetweenTabs,
      clearStreamSlots,
      reorderActiveSlots,
      replaceTabSlots,
      incrementStreamListen,
      addStreamFolder,
      updateStreamFolder,
      reorderStreamFolders,
      deleteStreamFolder,
      addStreamPlaylistFolder,
      updateStreamPlaylistFolder,
      reorderStreamPlaylistFolders,
      deleteStreamPlaylistFolder,
      setStreamTopicIcon,
      createStreamTopic,
      renameStreamTopic,
      deleteStreamTopic,
      reorderStreamTopics,
      resetStreamTopicOrder,
      createStreamTag,
      renameStreamTag,
      deleteStreamTag,
      updateStreamChannelMeta,
      reorderStreamChannels,
      renameOrMergeStreamChannels,
      batchUpdateStreamChannels,
      deleteStreamChannels,
      reorderActiveStreams,
      reorderVaultStreams,
      updateStreamerState,
      updateActiveTabSettings,
      openStreamPlaylistTab,
      promoteStreamPreviewTab,
      openScratchMixTab,
      closeStreamTab,
      closeOtherStreamTabs,
      closeAllStreamTabs,
      reorderStreamTabs,
      createNewStreamPlaylistTab,
      moveStreamPlaylistToFolder,
      saveStreamPreset,
      loadStreamPreset,
      updateStreamPreset,
      updateStreamPresetMix,
      reorderStreamPresets,
      reorderStreamPlaylistRow,
      deleteStreamPreset,
      addAudioTrack,
      updateAudioTrack,
      upsertPulledAudioTrack,
      applyAudioSyncPulled,
      deleteAudioTracks,
      addAudioFolder,
      updateAudioFolder,
      deleteAudioFolder,
      addAudioPlaylist,
      updateAudioPlaylist,
      deleteAudioPlaylist,
      addTracksToPlaylist,
      removeTrackFromPlaylist,
      reorderPlaylistTracks,
      reorderAudioTracks,
      updateAudioState,
      playAudioTrack,
      addAudioMixSlot,
      updateAudioMixSlot,
      updateAllAudioMixSlots,
      removeAudioMixSlot,
      clearAudioMixSlots,
      reorderAudioMixSlots,
      saveAudioMixPreset,
      loadAudioMixPreset,
      deleteAudioMixPreset,
      recordAudioPlay,
      setAudioEqPreset,
      addContact,
      updateContact,
      deleteContact,
      bulkUpdateContacts,
      bulkDeleteContacts,
      importContacts,
      addContactCircle,
      updateContactCircle,
      deleteContactCircle,
      addFinanceAccount,
      updateFinanceAccount,
      deleteFinanceAccount,
      addFinanceCategory,
      updateFinanceCategory,
      deleteFinanceCategory,
      addFinanceTransaction,
      updateFinanceTransaction,
      deleteFinanceTransaction,
      importFinanceTransactions,
      addFinanceSubscription,
      updateFinanceSubscription,
      deleteFinanceSubscription,
      logFinanceSubscriptionNow,
      skipFinanceSubscriptionCycle,
      runDueFinanceSubscriptions,
      updateFinanceSettings,
      setActiveLanguageId,
      addLanguageProfile,
      updateLanguageProfile,
      deleteLanguageProfile,
      addLanguageDeck,
      updateLanguageDeck,
      deleteLanguageDeck,
      addLanguageItem,
      updateLanguageItem,
      deleteLanguageItem,
      reviewLanguageItem,
      importLanguageItems,
      quickPushWorkspace,
      quickPullWorkspace,
      quickPushR2,
      quickPullR2,
      openWorkspaceR2PushConflictPrompt,
      quickPushGist,
      quickPullGist,
      rebuildAndCompactGistShards,
      updateDossierBio,
      updateDossierState,
      addDossierResume,
      updateDossierResume,
      duplicateDossierResume,
      deleteDossierResume,
      addDossierFolder,
      updateDossierFolder,
      deleteDossierFolder,
      reorderDossierFolders,
      moveDossierResumeToFolder,
      upsertLevelUpResource,
      deleteLevelUpResource,
      activateLevelUpResource,
      logLevelUpSession,
      completeLevelUpResource,
      dropLevelUpResource,
      moveLevelUpResourceToBacklog,
      upsertLevelUpSkill,
      deleteLevelUpSkill,
      createLevelUpFamily,
      reorderLevelUpFamilies,
      reorderLevelUpDomains,
      moveLevelUpDomain,
      batchUpdateLevelUpSkills,
      updateLevelUpConfig,
      updateLevelUpCompass,
      loadLevelUpStarterData,
      loadArchitectAiSkillPack,
      loadFamilySkillPack,
      mirrorProofOfWorkToAchievement,
      sendLevelUpNextStepToFocus,
      updateSettings,
      updateGistConfig,
      replaceWorkspace,
      purgeWorkspaceSection,
      clearWorkspaceData,
      restoreSampleData,
    }),
    [
      workspace,
      storageMode,
      syncProvider,
      setSyncProvider,
      r2SyncConfig,
      updateR2SyncConfig,
      r2WorkerConfigured,
      gistConfig,
      setSuppressFocusActionToasts,
      pushToast,
      addFocusItem,
      addAutofocusItem,
      reenterAutofocusItem,
      completeAutofocusItem,
      bulkCompleteAutofocusItems,
      dismissAutofocusItem,
      dismissAutofocusPage,
      restoreAutofocusItem,
      bulkRestoreAutofocusItems,
      bulkScheduleAutofocusItems,
      moveAutofocusToBucket,
      moveAutofocusItemToBucket,
      addAutofocusLogNote,
      updateAutofocusLog,
      deleteAutofocusLog,
      nestAutofocusItemsIntoTask,
      addTaskSubtask,
      toggleTaskSubtask,
      updateTaskSubtask,
      deleteTaskSubtask,
      popOutTaskSubtask,
      promoteAutofocusItem,
      reorderAutofocusItem,
      applyAutofocusBucketOrder,
      moveAutofocusItemToTarget,
      bulkMoveAutofocusItemsToTarget,
      deleteAutofocusItemWithUndo,
      bulkDeleteAutofocusItems,
      moveFocusItem,
      clearFocusDayFromView,
      clearAllFocusFromView,
      deleteFocusDayEntries,
      deleteAllFocusCompletedEntries,
      addTimelineEntry,
      createEntry,
      addAchievementEntry,
      addAchievementIdentity,
      removeAchievementIdentity,
      updateEntry,
      toggleEntryCompleted,
      toggleEntryAchievement,
      cycleEventAttendance,
      setEventAttendance,
      deleteEntry,
      duplicateEntry,
      moveEntryToDate,
      addScratchpad,
      updateScratchpad,
      batchUpdateScratchpads,
      reorderScratchpads,
      deleteScratchpad,
      deleteScratchpads,
      duplicateScratchpads,
      sendScratchpadToTimeline,
      sendScratchpadToXActive,
      addCustomTab,
      updateCustomTab,
      deleteCustomTab,
      addNotePage,
      duplicateNotePage,
      deleteNotePage,
      archiveNotePage,
      addNoteNotebook,
      updateNoteNotebook,
      deleteNoteNotebook,
      reorderNoteNotebooks,
      reorderNoteEntries,
      addNoteSpace,
      updateNoteSpace,
      deleteNoteSpace,
      reorderNoteSpaces,
      addItemToNoteSpace,
      addAiChat,
      updateAiChat,
      bulkUpdateAiChats,
      reorderAiChats,
      deleteAiChat,
      addAiChatFolder,
      updateAiChatFolder,
      deleteAiChatFolder,
      reorderAiChatFolders,
      toggleAiChatNoteLink,
      toggleAiChatBookLink,
      addHabit,
      updateHabit,
      deleteHabit,
      toggleHabitCompletion,
      setHabitDayStatus,
      cycleHabitDayStatus,
      reorderHabits,
      addList,
      updateList,
      renameList,
      deleteList,
      reorderLists,
      reorderSublistSiblings,
      updateListGroupPrefs,
      addListItem,
      updateListItem,
      batchMutateListTaxonomy,
      reorderListItems,
      deleteListItem,
      deleteListItems,
      linkNoteToListItem,
      unlinkNoteFromListItem,
      updateNoteListItemLinkQuote,
      addListSpace,
      updateListSpace,
      deleteListSpace,
      reorderListSpaces,
      addItemToListSpace,
      addBook,
      updateBook,
      deleteBook,
      deleteBooks,
      offloadBooksLocalFiles,
      applyBookSyncPulledLibrary,
      updateLibraryState,
      reorderLibraryTags,
      syncLibraryAnnotationsFromDb,
      sendBookExcerptToNotes,
      addStream,
      importAudioTracksToStreamer,
      updateStream,
      deleteStream,
      toggleStreamInGrid,
      loadStreamsToGrid,
      addStreamSlot,
      updateStreamSlot,
      updateAllStreamSlots,
      removeStreamSlot,
      transferStreamSlotBetweenTabs,
      clearStreamSlots,
      reorderActiveSlots,
      replaceTabSlots,
      incrementStreamListen,
      addStreamFolder,
      updateStreamFolder,
      reorderStreamFolders,
      deleteStreamFolder,
      addStreamPlaylistFolder,
      updateStreamPlaylistFolder,
      reorderStreamPlaylistFolders,
      deleteStreamPlaylistFolder,
      setStreamTopicIcon,
      createStreamTopic,
      renameStreamTopic,
      deleteStreamTopic,
      reorderStreamTopics,
      resetStreamTopicOrder,
      createStreamTag,
      renameStreamTag,
      deleteStreamTag,
      updateStreamChannelMeta,
      reorderStreamChannels,
      renameOrMergeStreamChannels,
      batchUpdateStreamChannels,
      deleteStreamChannels,
      reorderActiveStreams,
      reorderVaultStreams,
      updateStreamerState,
      updateActiveTabSettings,
      openStreamPlaylistTab,
      promoteStreamPreviewTab,
      openScratchMixTab,
      closeStreamTab,
      closeOtherStreamTabs,
      closeAllStreamTabs,
      reorderStreamTabs,
      createNewStreamPlaylistTab,
      moveStreamPlaylistToFolder,
      saveStreamPreset,
      loadStreamPreset,
      updateStreamPreset,
      updateStreamPresetMix,
      reorderStreamPresets,
      reorderStreamPlaylistRow,
      deleteStreamPreset,
      addAudioTrack,
      updateAudioTrack,
      upsertPulledAudioTrack,
      applyAudioSyncPulled,
      deleteAudioTracks,
      addAudioFolder,
      updateAudioFolder,
      deleteAudioFolder,
      addAudioPlaylist,
      updateAudioPlaylist,
      deleteAudioPlaylist,
      addTracksToPlaylist,
      removeTrackFromPlaylist,
      reorderPlaylistTracks,
      reorderAudioTracks,
      updateAudioState,
      playAudioTrack,
      addAudioMixSlot,
      updateAudioMixSlot,
      updateAllAudioMixSlots,
      removeAudioMixSlot,
      clearAudioMixSlots,
      reorderAudioMixSlots,
      saveAudioMixPreset,
      loadAudioMixPreset,
      deleteAudioMixPreset,
      recordAudioPlay,
      setAudioEqPreset,
      addContact,
      updateContact,
      deleteContact,
      bulkUpdateContacts,
      bulkDeleteContacts,
      importContacts,
      addContactCircle,
      updateContactCircle,
      deleteContactCircle,
      addFinanceAccount,
      updateFinanceAccount,
      deleteFinanceAccount,
      addFinanceCategory,
      updateFinanceCategory,
      deleteFinanceCategory,
      addFinanceTransaction,
      updateFinanceTransaction,
      deleteFinanceTransaction,
      importFinanceTransactions,
      addFinanceSubscription,
      updateFinanceSubscription,
      deleteFinanceSubscription,
      logFinanceSubscriptionNow,
      skipFinanceSubscriptionCycle,
      runDueFinanceSubscriptions,
      updateFinanceSettings,
      setActiveLanguageId,
      addLanguageProfile,
      updateLanguageProfile,
      deleteLanguageProfile,
      addLanguageDeck,
      updateLanguageDeck,
      deleteLanguageDeck,
      addLanguageItem,
      updateLanguageItem,
      deleteLanguageItem,
      reviewLanguageItem,
      importLanguageItems,
      quickPushWorkspace,
      quickPullWorkspace,
      quickPushR2,
      quickPullR2,
      openWorkspaceR2PushConflictPrompt,
      quickPushGist,
      quickPullGist,
      rebuildAndCompactGistShards,
      updateDossierBio,
      updateDossierState,
      addDossierResume,
      updateDossierResume,
      duplicateDossierResume,
      deleteDossierResume,
      addDossierFolder,
      updateDossierFolder,
      deleteDossierFolder,
      reorderDossierFolders,
      moveDossierResumeToFolder,
      upsertLevelUpResource,
      deleteLevelUpResource,
      activateLevelUpResource,
      logLevelUpSession,
      completeLevelUpResource,
      dropLevelUpResource,
      moveLevelUpResourceToBacklog,
      upsertLevelUpSkill,
      deleteLevelUpSkill,
      createLevelUpFamily,
      reorderLevelUpFamilies,
      reorderLevelUpDomains,
      moveLevelUpDomain,
      batchUpdateLevelUpSkills,
      updateLevelUpConfig,
      updateLevelUpCompass,
      loadLevelUpStarterData,
      loadArchitectAiSkillPack,
      loadFamilySkillPack,
      mirrorProofOfWorkToAchievement,
      sendLevelUpNextStepToFocus,
      updateSettings,
      updateGistConfig,
      replaceWorkspace,
      purgeWorkspaceSection,
      clearWorkspaceData,
      restoreSampleData,
    ],
  );

  return (
    <WorkspaceContext.Provider value={workspaceContextValue}>
      <GistSyncStatusContext.Provider value={gistSyncStatusValue}>
        <ToastContext.Provider value={toastContextValue}>
          {!isWorkspaceHydrated ? (
            <div className="min-h-screen w-full flex flex-col items-center justify-center bg-[var(--bg-canvas)] text-[var(--text-primary)] select-none px-6">
              <div className="flex flex-col items-center gap-3.5">
                <KansoLogo size={40} />
                <div className="flex items-center gap-2 text-xs font-medium tracking-wide text-[var(--text-muted)]">
                  <span
                    aria-hidden="true"
                    className="w-3.5 h-3.5 rounded-full border-2 border-[var(--border-strong)] border-t-[var(--accent)] animate-spin"
                  />
                  <span>Opening workspace…</span>
                </div>
              </div>
            </div>
          ) : (
            <>
              {children}
              {r2PushConflictPrompt && (
                <R2PushConflictModal
                  isOpen
                  mode="workspace"
                  reason={r2PushConflictPrompt.conflict.reason}
                  cloudTimestamp={r2PushConflictPrompt.conflict.cloudUpdatedAt}
                  localTimestamp={r2PushConflictPrompt.conflict.localLastSyncedAt}
                  cloudCounts={r2PushConflictPrompt.conflict.cloudCounts}
                  localCounts={r2PushConflictPrompt.conflict.localCounts}
                  busyAction={r2PushConflictPrompt.busyAction}
                  onAction={(action) => void handleR2PushConflictAction(action)}
                />
              )}
            </>
          )}
        </ToastContext.Provider>
      </GistSyncStatusContext.Provider>
    </WorkspaceContext.Provider>
  );
};

export function useWorkspace(): WorkspaceContextValue {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error("useWorkspace must be used within a WorkspaceProvider");
  }
  return ctx;
}

export function useWorkspaceToasts(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error(
      "useWorkspaceToasts must be used within a WorkspaceProvider",
    );
  }
  return ctx;
}

export function useGistSyncStatus(): GistSyncStatusContextValue {
  const ctx = useContext(GistSyncStatusContext);
  if (!ctx) {
    throw new Error("useGistSyncStatus must be used within a WorkspaceProvider");
  }
  return ctx;
}
