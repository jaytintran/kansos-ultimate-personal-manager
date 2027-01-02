export type ViewId =
  | "search"
  | "focus"
  | "timeline"
  | "habits"
  | "achievements"
  | "level-up"
  | "notes"
  | "ai-vault"
  | "events"
  | "lists"
  | "library"
  | "streamer"
  | "audio"
  | "contacts"
  | "finance"
  | "languages"
  | "dossier";

export type ThemeId =
  | "paper"
  | "neon"
  | "cyberpunk"
  | "nordic"
  | "emerald"
  | "swiss"
  | "brutalist"
  | "glass"
  | "pixel"
  | "chaos"
  | "terminal"
  | "bento";
export type ColorMode = "light" | "dark";
export type TimelineDisplayMode =
  | "default"
  | "compact"
  | "flat"
  | "cards"
  | "rail"
  | "journal"
  | "time-of-day"
  | "minimal";

export type TimelineHabitDisplayMode =
  | "circles"
  | "cards"
  | "checklist"
  | "week-matrix"
  | "split-chips"
  | "hidden";

export type EntryType = "log" | "task" | "event" | "note" | "timeblock";
export type FocusBucket = "anchor" | "x-active" | "completed" | null;
export type EntrySource =
  | "timeline"
  | "focus-anchor"
  | "focus-active"
  | "custom-tab"
  | "autofocus"
  | "habit"
  | "achievement";

export type AutofocusEntryType = "t" | "m" | "i" | "w" | "c";
export type AutofocusResolution =
  | "completed"
  | "reentered"
  | "promoted"
  | "dismissed";

export type AutofocusBucket = "main" | "crossed" | "dismissed";

export interface AutofocusLogEntry {
  id: string;
  text: string;
  loggedAt: string;
}

export interface TaskSubtask {
  id: string;
  text: string;
  done: boolean;
  dismissed?: boolean;
  sourceType?: "t" | "i";
}

export type TimelineChecklistDisplayMode = "capped" | "expanded" | "badge";

export interface AutofocusPromotedTarget {
  kind: "list_item" | "note";
  id: string;
  title: string;
  listId?: string;
}

export type FocusMode = "standard" | "autofocus";

export type EventCategory = "official" | "personal";
export type EventAttendance = "attended" | "missed" | "universal" | null;

export type NoteStatus =
  | "inbox"
  | "draft"
  | "active"
  | "evergreen"
  | "archived";
export type NoteEditorWidth = "normal" | "full";
export type NoteEditorFont = "sans" | "serif" | "mono";

export interface NoteNotebook {
  id: string;
  name: string;
  icon: string;
  color?: string;
  parentId?: string | null;
  createdAt: string;
  updatedAt?: string;
}

export type NoteSpaceLayout = "bento" | "map" | "kanban" | "split" | "feed";

export interface NoteSpace {
  id: string;
  name: string;
  description?: string;
  icon: string;
  notebookIds: string[];
  pinnedNoteIds: string[];
  filterTags?: string[];
  filterStatuses?: NoteStatus[];
  defaultLayout?: NoteSpaceLayout;
  pagesPerCard?: number;
  showPinnedStrip?: boolean;
  sortOrder?: number;
  createdAt: string;
  updatedAt?: string;
}

export interface BookNoteLink {
  bookId: string | null;
  bookTitle: string;
  bookAuthor?: string;
  bookFormat?: LibraryBookFormat;
  unitIndex: number; // 0-based chapter/spine index for EPUB/MOBI, 1-based page number for PDF
  scrollRatio: number; // 0..1 within chapter/page
  locationLabel: string; // e.g., "Page 42" or "Chapter 3 · p. 18"
  quote?: string;
  bookRemoved?: boolean;
}

export interface BookJumpRequest {
  bookId: string;
  unitIndex: number;
  scrollRatio: number;
  nonce: number;
}

export interface ListItemNoteLink {
  listItemId: string | null;
  itemTitle: string;
  listId?: string;
  listTitle?: string;
  listColor?: string;
  quote?: string;
  itemRemoved?: boolean;
}

export type NoteJumpScopePayload =
  | { kind: "all" }
  | { kind: "notebooks" }
  | { kind: "timeline" }
  | { kind: "book_notes" }
  | { kind: "list_notes" }
  | { kind: "unfiled" }
  | { kind: "archive" }
  | { kind: "notebook"; notebookId: string }
  | { kind: "space"; spaceId: string };

export interface NoteSearchHighlightPayload {
  query: string;
  targetMatchIndex: number;
  targetSnippetText?: string;
  targetSnippetOrdinal?: number;
}

export interface NoteJumpRequest {
  noteId?: string;
  scope?: NoteJumpScopePayload;
  newTab?: boolean;
  searchHighlight?: NoteSearchHighlightPayload;
  nonce: number;
}

export type ListJumpScopePayload =
  | { kind: "smart"; status: ListItemStatus }
  | { kind: "list"; listId: string }
  | { kind: "space"; spaceId: string };

export interface ListItemJumpRequest {
  listItemId?: string;
  scope?: ListJumpScopePayload;
  revealInList?: boolean;
  newTab?: boolean;
  nonce: number;
}

export interface Entry {
  id: string;
  type: EntryType;
  title: string;
  content: string; // Tiptap HTML / markdown-compatible rich text
  createdAt: string; // ISO string
  scheduledAt: string | null; // ISO string
  scheduledAllDay?: boolean; // true when scheduled for a date without a specific time ("All Day | Anytime")
  completedAt: string | null; // ISO string
  endAt: string | null; // ISO string (for timeblocks / events)
  completed: boolean;
  focusBucket: FocusBucket;
  source?: EntrySource;
  tabId?: string | null;
  tags: string[];
  pinned?: boolean;
  paletteIndex?: number | null;
  sortOrder?: number;
  location?: string;
  isAchievement?: boolean;
  eventCategory?: EventCategory;
  attendance?: EventAttendance;
  listIds?: string[];
  habitId?: string | null;
  habitDateKey?: string | null;
  sourceEntryId?: string | null;
  // Optional legacy/note fields preserved for backward compatibility
  parentId?: string | null;
  notebookId?: string | null;
  icon?: string;
  coverPreset?: string | null;
  noteStatus?: NoteStatus;
  favorite?: boolean;
  archived?: boolean;
  syncToTimeline?: boolean;
  editorWidth?: NoteEditorWidth;
  editorFont?: NoteEditorFont;
  bookLink?: BookNoteLink | null;
  listItemLinks?: ListItemNoteLink[];
  bodyExternalized?: boolean;
  contentPreview?: string;
  wordCount?: number;
  wikilinkIds?: string[];
  wikilinkTitles?: string[];
  coreProof?: boolean;
  proofTakeaway?: string;
  proofImageUrl?: string;
  proofUrl?: string;
  identityLabels?: string[];
  // Autofocus Focus-mode fields
  autofocusType?: AutofocusEntryType;
  autofocusSeq?: number;
  autofocusLineageId?: string;
  autofocusResolution?: AutofocusResolution;
  autofocusBucket?: AutofocusBucket;
  autofocusLogs?: AutofocusLogEntry[];
  durationMinutes?: number | null;
  autofocusAttribution?: string;
  autofocusPromotedTarget?: AutofocusPromotedTarget | null;
  subtasks?: TaskSubtask[];
  updatedAt?: string;
}

export interface ScratchpadCard {
  id: string;
  title?: string;
  content: string;
  paletteIndex: number; // 0..4
  pinned: boolean;
  archived?: boolean;
  labels?: string[];
  sortOrder?: number;
  createdAt: string;
  updatedAt: string;
}

export interface CustomFocusTab {
  id: string;
  name: string;
  color: string;
  createdAt: string;
  updatedAt: string;
}

export type HabitFrequencyType =
  | "daily"
  | "weekdays"
  | "bi-weekly"
  | "weekly"
  | "monthly"
  | "custom";

export type HabitTimeOfDay = "morning" | "afternoon" | "evening" | "anytime";
export type HabitStatus = "active" | "paused" | "archived";

export interface Habit {
  id: string;
  title: string;
  purpose?: string;
  icon: string; // Lucide icon name key
  color: string; // Hex accent color
  frequencyType: HabitFrequencyType;
  customDays?: number[]; // 0 = Sun .. 6 = Sat
  weeklyTarget?: number; // 1..7
  timeOfDay?: HabitTimeOfDay;
  status?: HabitStatus; // Defaults to 'active'
  createdAt: string;
  updatedAt?: string;
  completions: Record<string, boolean>; // YYYY-MM-DD -> true
  missedDates?: Record<string, boolean>; // YYYY-MM-DD -> true
}

export interface HabitLog {
  id: string;
  habitId: string;
  dateKey: string;
  entryId: string;
  createdAt: string;
  updatedAt: string;
}

export type ListItemStatus =
  | "inbox"
  | "processing"
  | "done"
  | "evergreen"
  | "maybe-later"
  | "dropped";
export type ListCollectionType = "checklist" | "reference" | "bookmark";

export type ListItemUrlDisplay = "off" | "domain" | "full" | "icon";

export type ListSpaceLayout = "bento" | "map" | "kanban" | "split" | "feed";

export interface ListSpace {
  id: string;
  name: string;
  description?: string;
  icon: string;
  listIds: string[];
  pinnedItemIds: string[];
  filterTags?: string[];
  filterStatuses?: ListItemStatus[];
  defaultLayout?: ListSpaceLayout;
  itemsPerCard?: number;
  showPinnedStrip?: boolean;
  sortOrder?: number;
  createdAt: string;
  updatedAt?: string;
}

export interface ListCollection {
  id: string;
  title: string;
  icon: string;
  color?: string;
  listType?: ListCollectionType;
  parentId?: string | null;
  createdAt: string;
  updatedAt?: string;
}

export interface ListItem {
  id: string;
  listId: string;
  title: string;
  provider?: string;
  platform?: string;
  topics?: string[];
  /** @deprecated Migrated automatically into `provider`. */
  subtitle?: string;
  resourceType?: string;
  status: ListItemStatus;
  tags?: string[];
  content: string; // Tiptap rich markdown content (empty when externalized to list_item_bodies)
  bodyExternalized?: boolean;
  contentPreview?: string;
  wordCount?: number;
  url?: string;
  coverUrl?: string;
  faviconUrl?: string;
  scheduledAt: string | null;
  completedAt?: string | null;
  sortOrder?: number;
  coreProof?: boolean;
  proofTakeaway?: string;
  proofImageUrl?: string;
  proofUrl?: string;
  identityLabels?: string[];
  favorite?: boolean;
  priority?: "low" | "medium" | "high" | "urgent" | null;
  rating?: number | null;
  createdAt: string;
  updatedAt: string;
}

// ==========================================================================
// Shared UI Target Types (Polymorphic DetailSheet & Universal Context Menu)
// ==========================================================================

export type DetailSheetMode =
  | "note"
  | "event"
  | "task"
  | "log"
  | "habit"
  | "list_item";

export interface DetailSheetTarget {
  mode: DetailSheetMode;
  id?: string;
  draft?: Partial<Entry> & Partial<Habit> & Partial<ListItem>;
}

export type ContextMenuRecord =
  | { kind: "entry"; entry: Entry }
  | { kind: "list_item"; item: ListItem }
  | { kind: "ai_chat"; chat: AiChatRecord }
  | { kind: "ai_chat_folder"; folder: AiChatFolder }
  | { kind: "ai_chat_topic"; topic: string; count: number }
  | { kind: "ai_chat_tag"; tag: string; count: number }
  | {
      kind: "ai_chat_turn";
      chat: AiChatRecord;
      turn: AiConversationTurn;
      turnIndex: number;
      totalTurns: number;
      roleBadge: string;
      roleLabel: string;
      isEditing: boolean;
    };


// ==========================================================================
// Library (Offline EPUB, PDF & MOBI Manager + Studio Reader)
// ==========================================================================

import type {
  BookFormat as LibraryBookFormat,
  BookRecord as LibraryBookRecord,
  BookmarkRecord as LibraryBookmarkRecord,
  CategoryRecord as LibraryCategoryRecord,
  FolderRecord as LibraryFolderRecord,
  HighlightRecord as LibraryHighlightRecord,
  ReadingStatus as LibraryReadingStatus,
  ViewFolderRecord as LibraryViewFolderRecord,
} from "./types/library";

export type BookFormat = LibraryBookFormat;
export type BookReadingStatus = LibraryReadingStatus;
export type BookRecord = LibraryBookRecord;
export type BookBookmark = LibraryBookmarkRecord;
export type LibraryFolder = LibraryFolderRecord;
export type LibraryCategory = LibraryCategoryRecord;
export type LibraryViewFolder = LibraryViewFolderRecord;
export type BookHighlight = LibraryHighlightRecord;

export interface EpubReaderPrefs {
  fontSize: number; // 14..26
  fontFamily: "serif" | "sans" | "mono";
  lineHeight: number; // 1.4..2.0
}

// ==========================================================================
// Audio (Offline Multi-Track Mixer + Local Audio Shelf)
// ==========================================================================

import type {
  AudioEqPreset,
  AudioFolderRecord,
  AudioFormat,
  AudioMixPreset,
  AudioMixSlot,
  AudioPlaylistRecord,
  AudioRepeatMode,
  AudioStorageMode,
  AudioStudioState,
  AudioTrackRecord,
} from "./types/audio";

export type {
  AudioEqPreset,
  AudioFolderRecord,
  AudioFormat,
  AudioMixPreset,
  AudioMixSlot,
  AudioPlaylistRecord,
  AudioRepeatMode,
  AudioStorageMode,
  AudioStudioState,
  AudioTrackRecord,
};

// ==========================================================================
// Streamer (Multi-YouTube Grid + Saved URLs Manager + Presets)
// ==========================================================================

export type StreamLayoutMode =
  | "auto"
  | "1"
  | "2"
  | "1x1"
  | "2x2"
  | "3x2"
  | "3x3"
  | "4x4"
  | "5x5"
  | "6x6"
  | "7x7"
  | "8x8"
  | "custom"
  | "spotlight";

export type StreamViewMode = "grid" | "mixer" | "table" | "audio";
export type StreamGridDensity = "comfortable" | "compact";
export type StreamMobileGridCols = 1 | 2 | 3;
export type StreamSizingMode = "fit" | "canvas";

export interface StackSlot {
  slotId: string;
  streamId: string;
  volume: number; // 0..100
  muted: boolean;
  loopMode: "infinite" | "count";
  loopCount: number; // finite loop target >= 1
  playbackRate?: number; // 0.25..2
  /** When defined, this slot acts as a Queue Folder Card playing stream IDs sequentially. */
  queueStreamIds?: string[];
  /** Optional custom display title for the Queue Folder Card. */
  queueLabel?: string;
  /** Index inside queueStreamIds currently active/loaded. */
  activeQueueIndex?: number;
  /** When true, next track picks a random index different from current. */
  shuffle?: boolean;
}

export interface StreamFolder {
  id: string;
  name: string;
  parentId: string | null;
  icon?: string;
  description?: string;
  sortOrder?: number;
  createdAt: string;
}

export interface StreamPlaylistFolder {
  id: string;
  name: string;
  parentId: string | null;
  icon?: string;
  color?: string;
  sortOrder?: number;
  createdAt: string;
}

export interface StreamChannelMeta {
  pinned?: boolean;
  icon?: string;
  color?: string;
  defaultTopic?: string;
  sortOrder?: number;
}

export interface StreamItem {
  id: string;
  sourceType?: "youtube" | "audio";
  audioTrackId?: string;
  audioFileHash?: string;
  audioFileName?: string;
  audioFormat?: AudioFormat;
  url: string;
  videoId: string;
  title: string;
  channel: string;
  customLabel: string;
  thumbnailUrl: string;
  category: string;
  tags: string[];
  favorite: boolean;
  notes: string;
  affirmations?: string;
  folderIds?: string[];
  rating?: number; // 0..5
  listenCount?: number;
  lastListenedAt?: string | null;
  lastProgressPct?: number | null; // 0..100 integer progress of most recent listen (synced via R2)
  startSeconds?: number; // parsed from ?t= / ?start=
  resumeSeconds?: number; // saved playback position (auto-saved for videos > 45 min)
  durationSeconds?: number; // cached YouTube or audio duration
  sortOrder?: number;
  addedAt: string;
}

export interface StreamPreset {
  id: string;
  name: string;
  icon?: string;
  category?: string;
  folderId?: string | null;
  layoutMode: StreamLayoutMode;
  customRows: number;
  customCols: number;
  viewMode?: StreamViewMode;
  sizingMode?: StreamSizingMode;
  playerMode?: "clean" | "native";
  masterVolume?: number;
  streamIds: string[];
  slots?: StackSlot[];
  spotlightStreamId: string | null;
  pinned?: boolean;
  sortOrder?: number;
  createdAt: string;
}

export interface StreamerState {
  activeStreamIds: string[];
  activeSlots?: StackSlot[];
  layoutMode: StreamLayoutMode;
  viewMode?: StreamViewMode;
  sizingMode?: StreamSizingMode;
  playerMode?: "clean" | "native";
  masterVolume?: number;
  sidebarOpen?: boolean;
  customRows: number;
  customCols: number;
  spotlightStreamId: string | null;
  activePresetId: string | null;
  openPresetIds?: string[];
  previewPresetId?: string | null;
  activeTabKey?: string | null;
  scratchTabOpen?: boolean;
  playlistCategoriesMigrated?: boolean;
}

// ==========================================================================
// Workspace Settings, Gist Sync & Envelope
// ==========================================================================

export interface WorkspaceNavigationSettings {
  hiddenViews?: ViewId[];
  desktopGroups?: ViewId[][];
  mobilePrimary?: ViewId[];
  mobileMore?: ViewId[];
  mobilePrimarySlots?: number;
}

export type AppFontId =
  | "dm-sans"
  | "inter"
  | "manrope"
  | "ibm-plex-sans"
  | "geist"
  | "be-vietnam-pro"
  | "system";

export type DisplayFontId =
  | "match"
  | "plus-jakarta-sans"
  | "bricolage-grotesque"
  | "source-serif-4"
  | "newsreader";

export type NotesFontId =
  | "match"
  | "source-serif-4"
  | "literata"
  | "newsreader"
  | "ibm-plex-mono";

export type MonoFontId =
  | "jetbrains-mono"
  | "ibm-plex-mono"
  | "system-mono";

export type TimelineContentLength =
  | "hidden"
  | "2"
  | "4"
  | "6"
  | "8"
  | "full";

export type LogTimestampMode = "created-only" | "full";

export type BornCompletedCreatedAtMode =
  | "now"
  | "explicit-start"
  | "any-start"
  | "completed-at";

export interface CompletionParserRules {
  /** Master toggle for date/time/duration NLP parsing (independent from completion shorthand). */
  dateTimeParserEnabled: boolean;
  /** Master toggle for done/completed/finished shorthand parsing. */
  completionEnabled: boolean;
  /** Timed suffix: "done at <time>", "completed at <time>", "finished at <time>". */
  timedSuffixEnabled: boolean;
  /** Untimed lowercase: "done: ...", "completed: ...", trailing "done"/"completed". */
  untimedLowercaseEnabled: boolean;
  /** Capitalized retained leading: "Done ...", "Completed ...", "Finished ...". */
  capitalizedRetainedEnabled: boolean;
  /** Timed "done at 5pm" + "2h" back-calculates a 3:00–5:00 PM window instead of duration only. */
  backcalculateTimedDuration: boolean;
  /** Untimed "done" + "2h" back-calculates now - 2h to now instead of duration only. */
  backcalculateUntimedDuration: boolean;
  /** Explicit "at 2pm done at 2:30pm" auto-derives durationMinutes from the gap. */
  autoDeriveGapDuration: boolean;
  /** Which timestamp drives createdAt for born-completed items. */
  createdAtMode: BornCompletedCreatedAtMode;
}

export interface TimelineParserRules extends CompletionParserRules {
  /** Allow completion shorthand on Timeline timeblock entries. */
  allowTimeblockCompletion: boolean;
  /** When a Timeline task has "done at <time>" and no start time, also set scheduledAt = completedAt. */
  mirrorCompletedToScheduledForTask: boolean;
}

export type KeyboardShortcutActionId =
  | "globalSearch"
  | "openSettings"
  | "viewQuickSwitcher"
  | "newTab"
  | "findInItem";

export type KeyboardShortcutsMap = Partial<
  Record<KeyboardShortcutActionId, string | null>
>;

export type UiStyleId =
  | "editorial"
  | "swiss"
  | "brutalist"
  | "glass"
  | "pixel"
  | "chaos"
  | "terminal"
  | "bento";

export const UI_STYLE_DEFAULT_THEME: Record<UiStyleId, ThemeId> = {
  editorial: "paper",
  swiss: "swiss",
  brutalist: "brutalist",
  glass: "glass",
  pixel: "pixel",
  chaos: "chaos",
  terminal: "terminal",
  bento: "bento",
};

export interface WorkspaceSettings {
  theme: ThemeId;
  colorMode: ColorMode;
  uiStyle?: UiStyleId;
  xActiveLimit: number;
  focusMode?: FocusMode;
  autofocusPageSize?: number;
  focusHabitDisplayMode?: TimelineHabitDisplayMode;
  timeFormat: "12h" | "24h";
  timelineDisplayMode?: TimelineDisplayMode;
  timelineContentLength?: TimelineContentLength;
  logTimestampMode?: LogTimestampMode;
  autofocusParserRules?: Partial<CompletionParserRules>;
  timelineParserRules?: Partial<TimelineParserRules>;
  defaultView?: ViewId;
  showNavCounts?: boolean;
  defaultTimelineType?: EntryType;
  defaultNoteTimelineSync?: boolean;
  showCompletedHabitsOnTimeline?: boolean;
  epubPrefs?: EpubReaderPrefs;
  navigation?: WorkspaceNavigationSettings;
  mobileTabStripStyle?: "bottom-cards" | "classic";
  fontBody?: AppFontId;
  fontDisplay?: DisplayFontId;
  fontNotes?: NotesFontId;
  fontMono?: MonoFontId;
  keyboardShortcuts?: KeyboardShortcutsMap;
  searchPresentationMode?: SearchPresentationMode;
  savedSearchSpaces?: SavedSearchSpace[];
}

export type SearchPresentationMode = "view" | "modal";

export interface SearchSpaceFilters {
  types: string[];
  tags: string[];
  statuses: string[];
  sources: string[];
  pinnedOnly?: boolean;
  linksOnly?: boolean;
  quotesOnly?: boolean;
}

export interface SavedSearchSpace {
  id: string;
  label: string;
  icon: string;
  query: string;
  scopeMode: "notes_lists" | "all";
  filters: SearchSpaceFilters;
  builtIn?: boolean;
  createdAt: string;
}

export type AutoPushIndicatorStyle =
  | "push-button"
  | "sidebar-line"
  | "floating-card"
  | "toast";

export type AutoPullIndicatorStyle =
  | "pull-button"
  | "sidebar-line"
  | "floating-card"
  | "toast";

export type AutoPullCheckMode =
  | "boot-only"
  | "resume-cooldown"
  | "resume-always";

export interface GistSyncConfig {
  token: string;
  gistId: string;
  filename: string;
  lastSyncedAt: string | null;
  lastRemoteUpdatedAt?: string | null;
  lastDirection: "push" | "pull" | "full" | null;
  autoPushEnabled?: boolean;
  autoPushDelaySeconds?: number;
  autoPushIndicatorEnabled?: boolean;
  autoPushIndicatorStyle?: AutoPushIndicatorStyle;
  autoPullEnabled?: boolean;
  autoPullCheckMode?: AutoPullCheckMode;
  autoPullCooldownSeconds?: number;
  autoPullIndicatorEnabled?: boolean;
  autoPullIndicatorStyle?: AutoPullIndicatorStyle;
  syncNoteBodies?: boolean;
  syncAiChats?: boolean;
}

export interface NoteBodyRecord {
  noteId: string;
  content: string;
  searchText: string;
  updatedAt: string;
}

export interface ListItemBodyRecord {
  itemId: string;
  content: string;
  searchText: string;
  updatedAt: string;
}

export type GistShardKind = "notes" | "images" | "ai";

export type GistWorkspaceSectionKey =
  | "core"
  | "entries"
  | "habits"
  | "lists"
  | "streamer"
  | "aiMeta"
  | "contacts"
  | "finance"
  | "languages"
  | "dossier"
  | "levelUp";

export interface GistSectionManifestEntry {
  filename: string;
  section: GistWorkspaceSectionKey;
  sha256: string;
  uncompressedBytes: number;
  compressedBytes: number;
  updatedAt: string;
}

export interface GistShardManifestEntry {
  filename: string;
  kind: GistShardKind;
  sha256: string;
  itemIds: string[];
  uncompressedBytes: number;
  compressedBytes: number;
  updatedAt: string;
}

export interface GistSyncManifest {
  version: 2;
  filenamePrefix: string;
  syncedKinds: {
    noteBodies: boolean;
    aiChats: boolean;
  };
  shards: Record<string, GistShardManifestEntry>;
}

export interface GistSyncManifestV3 {
  version: 3;
  filenamePrefix: string;
  syncedKinds: {
    noteBodies: boolean;
    aiChats: boolean;
  };
  sections: Record<GistWorkspaceSectionKey, GistSectionManifestEntry>;
  shards: Record<string, GistShardManifestEntry>;
}

export interface GistShardBreakdown {
  shardCount: number;
  uncompressedBytes: number;
  compressedBytes: number;
  itemCount: number;
}

export interface GistPayloadDiagnostics {
  workspaceUncompressedBytes: number;
  workspaceCompressedBytes: number;
  notes: GistShardBreakdown;
  images: GistShardBreakdown;
  ai: GistShardBreakdown;
  totalUncompressedBytes: number;
  totalCompressedBytes: number;
  savingsPercent: number;
  computedAt: string;
}

export type WorkspaceSyncProvider = "r2" | "gist";

export interface R2WorkspaceSyncConfig {
  lastSyncedAt: string | null;
  lastRemoteUpdatedAt?: string | null;
  lastDirection: "push" | "pull" | "full" | null;
  syncNoteBodies?: boolean;
  syncAiChats?: boolean;
}

export type R2WorkspaceObjectKind = "note" | "li" | "img" | "ai" | "contact";

export interface R2WorkspaceSectionManifestEntry {
  section: GistWorkspaceSectionKey;
  sha256: string;
  rawBytes: number;
  compressedBytes: number;
  encoding: "gzip" | "json";
  updatedAt: string;
}

export interface R2WorkspaceObjectManifestEntry {
  key: string;
  kind: R2WorkspaceObjectKind;
  id: string;
  sha256: string;
  rawBytes: number;
  compressedBytes: number;
  encoding: "gzip" | "json";
  updatedAt: string;
}

export interface R2WorkspaceItemCounts {
  entries: number;
  notes: number;
  lists: number;
  listItems: number;
  habits: number;
  streams: number;
  aiChats: number;
  contacts: number;
}

export interface R2WorkspaceManifest {
  version: 1;
  updatedAt: string;
  syncedKinds: {
    noteBodies: boolean;
    aiChats: boolean;
  };
  itemCounts?: R2WorkspaceItemCounts;
  sections: Record<GistWorkspaceSectionKey, R2WorkspaceSectionManifestEntry>;
  objects: Record<string, R2WorkspaceObjectManifestEntry>;
}

export interface R2ObjectBreakdown {
  objectCount: number;
  uncompressedBytes: number;
  compressedBytes: number;
}

export interface R2PayloadDiagnostics {
  sectionCount: number;
  workspaceUncompressedBytes: number;
  workspaceCompressedBytes: number;
  notes: R2ObjectBreakdown;
  images: R2ObjectBreakdown;
  ai: R2ObjectBreakdown;
  totalUncompressedBytes: number;
  totalCompressedBytes: number;
  savingsPercent: number;
  computedAt: string;
}

// ==========================================================================
// Contacts (Personal CRM) & Finance (Standalone Personal Financial Tracker)
// ==========================================================================

import type {
  ContactAddress,
  ContactBodyRecord,
  ContactCircle,
  ContactClosenessTier,
  ContactCustomField,
  ContactLabeledValue,
  ContactRecord,
  ContactRelationshipLink,
} from "./types/contacts";

import type {
  FinanceAccount,
  FinanceAccountType,
  FinanceBillingCycle,
  FinanceCategory,
  FinanceCategoryKind,
  FinanceCurrency,
  FinanceSettings,
  FinanceSubscription,
  FinanceTransaction,
  FinanceTransactionType,
} from "./types/finance";

import type {
  LanguageCefrLevel,
  LanguageDailyStat,
  LanguageDeck,
  LanguageExample,
  LanguageItem,
  LanguageItemType,
  LanguageMasteryStage,
  LanguagePreset,
  LanguageProfile,
  LanguageRegister,
  LanguageSrsRating,
  LanguageSrsState,
} from "./types/languages";

import type {
  AiChatBodyRecord,
  AiChatFolder,
  AiChatRecord,
  AiConversationTurn,
  AiMarginAnnotation,
  AiMarginAnnotationColor,
  AiPlatform,
  AiReadingFont,
  AiReadingWidth,
  AiTurnRole,
  AiTurnSource,
  AiVaultJumpRequest,
} from "./types/aiVault";

import type {
  BioCustomEntryItem,
  BioCustomKvItem,
  BioCustomProseItem,
  BioCustomSection,
  BioCustomStructure,
  BioCustomTagItem,
  BioHeaderProfile,
  BioLink,
  BioProjectItem,
  BioSkillGroup,
  BioSkillToken,
  BioSummaryItem,
  BioTimelineEntry,
  BioTimelineEntryKind,
  BioTimelineTrack,
  DossierBio,
  DossierFolder,
  DossierOverviewGroupBy,
  DossierOverviewMode,
  DossierOverviewSortBy,
  DossierResume,
  DossierSubView,
  ResumeBulletItem,
  ResumeCustomItem,
  ResumeDisplayConfig,
  ResumeExperienceItem,
  ResumeFontPairingId,
  ResumeFormatConfig,
  ResumeHeaderAlign,
  ResumeHeaderData,
  ResumeHeaderStyle,
  ResumeInkTone,
  ResumeJobApplication,
  ResumeJobStatus,
  ResumeMarginPreset,
  ResumePaperSize,
  ResumeProjectItem,
  ResumeSection,
  ResumeSectionItem,
  ResumeSectionKind,
  ResumeSkillItem,
  ResumeSummaryItem,
  ResumeTemplateId,
} from "./types/dossier";

export type {
  AiChatBodyRecord,
  AiChatFolder,
  AiChatRecord,
  AiConversationTurn,
  AiMarginAnnotation,
  AiMarginAnnotationColor,
  AiPlatform,
  AiReadingFont,
  AiReadingWidth,
  AiTurnRole,
  AiTurnSource,
  AiVaultJumpRequest,
  ContactAddress,
  ContactBodyRecord,
  ContactCircle,
  ContactClosenessTier,
  ContactCustomField,
  ContactLabeledValue,
  ContactRecord,
  ContactRelationshipLink,
  FinanceAccount,
  FinanceAccountType,
  FinanceBillingCycle,
  FinanceCategory,
  FinanceCategoryKind,
  FinanceCurrency,
  FinanceSettings,
  FinanceSubscription,
  FinanceTransaction,
  FinanceTransactionType,
  LanguageCefrLevel,
  LanguageDailyStat,
  LanguageDeck,
  LanguageExample,
  LanguageItem,
  LanguageItemType,
  LanguageMasteryStage,
  LanguagePreset,
  LanguageProfile,
  LanguageRegister,
  LanguageSrsRating,
  LanguageSrsState,
  BioCustomEntryItem,
  BioCustomKvItem,
  BioCustomProseItem,
  BioCustomSection,
  BioCustomStructure,
  BioCustomTagItem,
  BioHeaderProfile,
  BioLink,
  BioProjectItem,
  BioSkillGroup,
  BioSkillToken,
  BioSummaryItem,
  BioTimelineEntry,
  BioTimelineEntryKind,
  BioTimelineTrack,
  DossierBio,
  DossierFolder,
  DossierOverviewGroupBy,
  DossierOverviewMode,
  DossierOverviewSortBy,
  DossierResume,
  DossierSubView,
  ResumeBulletItem,
  ResumeCustomItem,
  ResumeDisplayConfig,
  ResumeExperienceItem,
  ResumeFontPairingId,
  ResumeFormatConfig,
  ResumeHeaderAlign,
  ResumeHeaderData,
  ResumeHeaderStyle,
  ResumeInkTone,
  ResumeJobApplication,
  ResumeJobStatus,
  ResumeMarginPreset,
  ResumePaperSize,
  ResumeProjectItem,
  ResumeSection,
  ResumeSectionItem,
  ResumeSectionKind,
  ResumeSkillItem,
  ResumeSummaryItem,
  ResumeTemplateId,
};

export interface LibraryFolderOrderEntry {
  sortOrder: number;
  parentId?: string | null;
}

export interface KansoWorkspace {
  version: number;
  updatedAt: string;
  entries: Entry[];
  scratchpads?: ScratchpadCard[];
  customTabs?: CustomFocusTab[];
  noteNotebooks?: NoteNotebook[];
  noteSpaces?: NoteSpace[];
  aiChats?: AiChatRecord[];
  aiChatFolders?: AiChatFolder[];
  habits: Habit[];
  habitLogs?: HabitLog[];
  lists: ListCollection[];
  listItems: ListItem[];
  listSpaces?: ListSpace[];
  books: BookRecord[];
  libraryFolders?: LibraryFolder[];
  libraryCategories?: LibraryCategory[];
  libraryFolderOrder?: Record<string, LibraryFolderOrderEntry>;
  libraryCategoryOrder?: Record<string, number>;
  libraryTagOrder?: string[];
  libraryViewFolders?: LibraryViewFolder[];
  bookBookmarks?: BookBookmark[];
  bookHighlights?: BookHighlight[];
  streams: StreamItem[];
  streamFolders?: StreamFolder[];
  streamPlaylistFolders?: StreamPlaylistFolder[];
  streamTopicIcons?: Record<string, string>;
  streamTopicOrder?: string[];
  streamSavedTopics?: string[];
  streamSavedTags?: string[];
  streamChannels?: Record<string, StreamChannelMeta>;
  streamPresets: StreamPreset[];
  streamerState: StreamerState;
  audioTracks?: AudioTrackRecord[];
  audioFolders?: AudioFolderRecord[];
  audioPlaylists?: AudioPlaylistRecord[];
  audioMixPresets?: AudioMixPreset[];
  audioState?: AudioStudioState;
  contacts?: ContactRecord[];
  contactCircles?: ContactCircle[];
  financeAccounts?: FinanceAccount[];
  financeCategories?: FinanceCategory[];
  financeTransactions?: FinanceTransaction[];
  financeSubscriptions?: FinanceSubscription[];
  financeSettings?: FinanceSettings;
  languages?: LanguageProfile[];
  languageDecks?: LanguageDeck[];
  languageItems?: LanguageItem[];
  languageDailyStats?: LanguageDailyStat[];
  languageActiveId?: string | null;
  dossierBio?: DossierBio;
  dossierFolders?: DossierFolder[];
  dossierResumes?: DossierResume[];
  achievementIdentities?: string[];
  levelUpResources?: LevelUpResource[];
  levelUpSkills?: LevelUpSkillNode[];
  levelUpConfig?: LevelUpConfig;
  levelUpCompass?: LevelUpCompass;
  listGroupPrefs?: Record<string, ListsScopeGroupPrefs>;
  syncScopeMetadata?: import("./lib/syncScope").SyncScopeMetadata;
  settings: WorkspaceSettings;
  viewPreferences?: Record<string, string>;
}

export type ListsGroupOrderKind =
  | "status"
  | "sublist"
  | "tag"
  | "topic"
  | "date"
  | "provider"
  | "platform";

export interface ListsScopeGroupPrefs {
  order?: Partial<Record<ListsGroupOrderKind, string[]>>;
  hidden?: Partial<Record<ListsGroupOrderKind, string[]>>;
  collapsed?: Partial<Record<ListsGroupOrderKind, string[]>>;
}

import type {
  LevelUpCompass,
  LevelUpConfig,
  LevelUpResource,
  LevelUpSkillNode,
} from "./types/levelUp";
export type {
  BuiltinResourceFormat,
  CompassCodeCard,
  CompassCodeCategory,
  CompassFeedbackEntry,
  CompassFeedbackRoute,
  CompassLensMode,
  CompassMeaningAnchor,
  CompassMissionMode,
  CompassNorthStar,
  CompassNorthStarKey,
  CompassPurposeBullet,
  CompassPurposeSection,
  CompassStrategyLink,
  CompassStrategyRole,
  CompassVisionCategory,
  CompassVisionPhoto,
  LevelUpCompass,
  LevelUpChecklistItem,
  LevelUpConfig,
  LevelUpFamily,
  LevelUpLinkedRefKind,
  LevelUpProofOfWork,
  LevelUpResource,
  LevelUpResourceLinkedRef,
  LevelUpResourceMode,
  LevelUpResourceStatus,
  LevelUpResourceType,
  LevelUpSkillLevel,
  LevelUpSkillNode,
  LevelUpSkillStatus,
} from "./types/levelUp";

export type AchievementViewMode =
  | "evidence-wall"
  | "identity-pillars"
  | "timeline"
  | "calendar"
  | "trophy-shelf"
  | "monthly-digest"
  | "table";

export interface EvidenceCardFieldVisibility {
  takeaway: boolean;
  image: boolean;
  sourceUrl: boolean;
  identitiesAndTags: boolean;
  sourceAndTime: boolean;
  notesPreview: boolean;
}

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface ToastMessage {
  id: string;
  text: string;
  title?: string;
  tone?: "neutral" | "success" | "error" | "warning";
  kind?: "default" | "offline" | "sync-error" | "sync";
  action?: ToastAction;
}
