import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Clock,
  CloudDownload,
  CloudUpload,
  Copy,
  Database,
  Download,
  Eraser,
  Eye,
  EyeOff,
  FileText,
  HardDrive,
  Headphones,
  HelpCircle,
  Keyboard,
  Languages,
  Layers,
  ListTodo,
  MonitorPlay,
  Moon,
  Palette,
  RefreshCw,
  Server,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  Users,
  Wallet,
  WifiOff,
  X,
  Zap,
} from "lucide-react";
import { useBookSync } from "../context/BookSyncContext";
import { useGistSyncStatus, useWorkspace } from "../context/WorkspaceContext";
import { DEFAULT_AUDIO_STATE } from "../data/seedData";
import { useOnlineStatus } from "../hooks/useOnlineStatus";
import { pruneMissingBookVoicePreferences } from "../hooks/useVoicePreferences";
import { exportAudioBackupZip } from "../lib/audioBackup";
import { findOrphanedMissingAudioIds } from "../lib/audioFileLoader";
import { clampAutofocusPageSize } from "../lib/autofocusUtils";
import { exportLibraryBackupZip } from "../lib/backup";
import { findOrphanedMissingBookIds } from "../lib/bookFileLoader";
import { CLOUDFLARE_R2_WORKER_TEMPLATE } from "../lib/bookSync";
import {
  audioCoverDb,
  audioDb,
  bookCoverDb,
  libraryDb,
  type AudioFileAuditEntry,
  type BookFileAuditEntry,
  type IndexedDbBreakdownAudit,
} from "../lib/db";
import {
  PENDING_DELTA_KEY,
  THEME_CACHE_KEY,
} from "../lib/workspaceBootStorage";
import { resolveWorkspaceFontStacks } from "../lib/fonts";
import { formatFileSize } from "../lib/formatters";
import {
  DEFAULT_TIMELINE_PARSER_RULES,
  resolveTimelineParserRules,
} from "../lib/completionParserRules";
import {
  normalizeTimelineDisplayMode,
  normalizeTimelineHabitDisplayMode,
  TIMELINE_DISPLAY_MODES,
  TIMELINE_HABIT_DISPLAY_MODES,
} from "../lib/timelineDisplayModes";
import {
  AutoPullCheckMode,
  AutoPullIndicatorStyle,
  AutoPushIndicatorStyle,
  EntryType,
  GistPayloadDiagnostics,
  LogTimestampMode,
  R2PayloadDiagnostics,
  TimelineContentLength,
  ViewId,
} from "../types";
import { BACK_PRIORITY, useBackHandler } from "../utils/androidBackNav";
import {
  getAndroidImportMode,
  getAndroidLinkedFolders,
  getAudioAndroidImportMode,
  getAudioAndroidLinkedFolders,
  isAndroidCapacitor,
  setAndroidImportMode,
  setAudioAndroidImportMode,
  useAndroidPowerPrefs,
  type AndroidImportStorageMode,
} from "../utils/androidSaf";
import {
  computeGistPayloadDiagnostics,
  downloadWorkspaceJson,
  extractImportedBackupBodies,
  GistPullPreview,
  pullWorkspaceFromGist,
  pushWorkspaceToGist,
  validateWorkspacePayload,
} from "../utils/gist";
import {
  cleanupOrphanedR2Objects,
  computeR2PayloadDiagnostics,
  pullWorkspaceFromR2,
  type R2PullPreview,
  type R2UnifiedConnectionResult,
  testR2UnifiedConnection,
} from "../utils/r2Sync";
import { useTimelineLocalPrefs } from "../utils/timelineLocalPrefs";
import { KansoLogo } from "./KansoLogo";
import { AudioSyncSettingsSection } from "./audio/AudioSyncSettingsSection";
import { BookSyncSettingsSection } from "./library/BookSyncSettingsSection";
import { R2SetupGuideModal } from "./R2SetupGuideModal";
import { EventComposerStylePicker } from "./events/EventComposerStylePicker";
import { ListItemComposerStylePicker } from "./lists/ListItemComposerStylePicker";
import {
  ListItemComposerPreferences,
  loadListItemComposerPrefs,
  saveListItemComposerPrefs,
  subscribeListItemComposerPrefs,
} from "../lib/listItemComposerPrefs";
import { ParserRulesPanel } from "./ParserRulesPanel";
import {
  THEME_DESCRIPTORS,
  ThemeSettingsPanel,
} from "./settings/ThemeSettingsPanel";
import { ViewsSettingsPanel } from "./settings/ViewsSettingsPanel";
import { StorageSettingsPanel } from "./settings/StorageSettingsPanel";
import { ShortcutsSettingsPanel } from "./settings/ShortcutsSettingsPanel";
import { SyncScopeSettingsPanel } from "./settings/SyncScopeSettingsPanel";
import { UI_STYLE_DESCRIPTORS } from "./settings/UiStyleSettingsPanel";
import {
  EventComposerPreferences,
  loadEventComposerPrefs,
  saveEventComposerPrefs,
  subscribeEventComposerPrefs,
} from "../lib/eventComposerPrefs";
import {
  loadShowMobileHeader,
  saveShowMobileHeader,
  subscribeShowMobileHeader,
} from "../lib/mobileHeaderPref";
import {
  loadMobileNavMode,
  saveMobileNavMode,
  subscribeMobileNavMode,
  type MobileNavMode,
} from "../lib/mobileNavModePref";
import { resolveNavigationConfig } from "../lib/viewNavigation";

export type SettingsModalTab =
  | "workspace"
  | "appearance"
  | "views"
  | "sync"
  | "storage";

type GeneralSubTab = "interface" | "shortcuts" | "system";
type ViewsSubTab = "navigation" | "focus" | "timeline" | "notes";
type SyncSubTab = "provider" | "scope" | "automation" | "media" | "backup";

interface SettingsSyncModalProps {
  open: boolean;
  initialTab?: SettingsModalTab;
  onClose: () => void;
}

const STARTUP_VIEW_OPTIONS: { id: ViewId; label: string }[] = [
  { id: "focus", label: "Focus" },
  { id: "timeline", label: "Timeline" },
  { id: "habits", label: "Habits" },
  { id: "notes", label: "Notes" },
  { id: "ai-vault", label: "AI Vault" },
  { id: "events", label: "Events" },
  { id: "lists", label: "Lists" },
  { id: "dossier", label: "Dossier" },
  { id: "library", label: "Library" },
  { id: "streamer", label: "Streamer" },
  { id: "audio", label: "Audio" },
  { id: "contacts", label: "Contacts" },
  { id: "finance", label: "Finance" },
  { id: "achievements", label: "Achievements" },
];

const TIMELINE_DEFAULT_TYPES: { id: EntryType; label: string }[] = [
  { id: "task", label: "Task" },
  { id: "log", label: "Log" },
  { id: "event", label: "Event" },
  { id: "timeblock", label: "Block" },
  { id: "note", label: "Note" },
];

const TIMELINE_CONTENT_LENGTH_OPTIONS: {
  id: TimelineContentLength;
  label: string;
}[] = [
  { id: "hidden", label: "Hide" },
  { id: "2", label: "2 lines" },
  { id: "4", label: "4 lines" },
  { id: "6", label: "6 lines" },
  { id: "8", label: "8 lines" },
  { id: "full", label: "Full" },
];

const LOG_TIMESTAMP_MODE_OPTIONS: {
  id: LogTimestampMode;
  label: string;
}[] = [
  { id: "created-only", label: "Created only" },
  { id: "full", label: "All timestamps" },
];

const LOCAL_STORAGE_KEY_LABELS: Record<string, string> = {
  kanso_workspace_v1: "Legacy Workspace Snapshot (Fallback Only)",
  [THEME_CACHE_KEY]: "Boot Theme & Typography Cache",
  [PENDING_DELTA_KEY]: "Pending Tab-Close Sync Delta",
  kanso_sync_provider_v1: "Active Cloud Sync Provider",
  kanso_r2_sync_config_v1: "Cloudflare R2 Workspace Sync Metadata",
  kanso_r2_hash_cache_v1: "Cloudflare R2 Local SHA-256 Hash Cache",
  kanso_book_sync_config_v1: "Cloudflare R2 Worker URL, Token & Book Sync Config",
  kanso_gist_config_v1: "GitHub Gist Sync Config & Token",
  kanso_sync_scope_v1: "Sync Scope (Cloud vs. Per-Device Rules)",
  kanso_habits_view_mode_v1: "Habits View Mode",
  kanso_habits_range_v1: "Habits Matrix Range",
  kanso_notes_sort_v1: "Notes Sort Order",
  kanso_notes_view_mode_v1: "Notes Layout Mode",
  kanso_ai_vault_prefs_v1: "AI Vault Preferences",
  kanso_lists_prefs_v1: "Lists View Preferences",
  kanso_lists_composer_prefs_v1: "Lists New-Item UI Preferences",
  kanso_events_filters_v1: "Events Filter State",
  kanso_events_composer_prefs_v1: "Events New-Event UI Preferences",
  kanso_streamer_vault_sort_v1: "Streamer Vault Sort Order",
  kanso_streamer_tab_layouts_v1: "Streamer Per-Tab Card Layout (Local)",
  kanso_library_studio_prefs_v1: "Library & Reader Preferences",
  kanso_library_voice_prefs_v1: "Audiobook Voice Preferences",
  kanso_android_import_mode_v1: "Android Library Import Mode",
  kanso_android_linked_folders_v1: "Android Linked Device Folders",
  kanso_audio_studio_prefs_v1: "Audio Studio Preferences",
  kanso_audio_android_import_mode_v1: "Android Audio Import Mode",
  kanso_audio_android_linked_folders_v1: "Android Linked Audio Folders",
  kanso_contacts_prefs_v1: "Contacts View Preferences",
  kanso_finance_prefs_v1: "Finance View Preferences",
  kanso_languages_prefs_v1: "Languages View Preferences",
  kanso_dossier_prefs_v1: "Dossier View Preferences",
  kanso_desktop_sidebar_collapsed_v1: "Desktop Sidebar Rail State",
  kanso_show_mobile_header_v1: "Mobile Top Header Visibility",
  kanso_timeline_local_prefs_v1: "Timeline Display & Habit Mode (Local)",
};

function measureJsonBytes(value: unknown): number {
  try {
    return new Blob([JSON.stringify(value ?? null)]).size;
  } catch {
    return 0;
  }
}

interface QuotaInfo {
  usage: number | null;
  quota: number | null;
  persisted: boolean | null;
}

interface LocalStorageEntryInfo {
  key: string;
  label: string;
  bytes: number;
}

export const SettingsSyncModal: React.FC<SettingsSyncModalProps> = ({
  open,
  initialTab = "workspace",
  onClose,
}) => {
  const {
    workspace,
    storageMode,
    syncProvider,
    setSyncProvider,
    r2SyncConfig,
    updateR2SyncConfig,
    isR2WorkspaceConfigured,
    gistConfig,
    quickPushWorkspace,
    quickPullWorkspace,
    quickPushR2,
    quickPullR2,
    openWorkspaceR2PushConflictPrompt,
    quickPushGist,
    quickPullGist,
    rebuildAndCompactGistShards,
    updateSettings,
    updateGistConfig,
    replaceWorkspace,
    purgeWorkspaceSection,
    deleteBook,
    deleteBooks,
    deleteAudioTracks,
    clearWorkspaceData,
    restoreSampleData,
    pushToast,
  } = useWorkspace();
  const {
    gistSyncBusy,
    autoPushStatus,
    dismissAutoPushNotice,
    autoPullStatus,
    dismissAutoPullNotice,
    checkAutoPullNow,
  } = useGistSyncStatus();
  const {
    bookSyncConfig,
    updateBookSyncConfig,
    syncBusy: bookSyncBusy,
    clearSyncError: clearBookSyncError,
  } = useBookSync();
  const isOnline = useOnlineStatus();
  const [timelineLocalPrefs, updateTimelineLocalPrefs] =
    useTimelineLocalPrefs();

  const [tab, setTab] = useState<SettingsModalTab>(initialTab);
  const [generalSubTab, setGeneralSubTab] =
    useState<GeneralSubTab>("interface");
  const [viewsSubTab, setViewsSubTab] = useState<ViewsSubTab>("navigation");
  const [syncSubTab, setSyncSubTab] = useState<SyncSubTab>("provider");
  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(() =>
    typeof window !== "undefined"
      ? window.matchMedia("(max-width: 639px)").matches
      : false,
  );
  const [mobileView, setMobileView] = useState<"hub" | "detail">(() =>
    initialTab === "workspace" || initialTab === "appearance" ? "hub" : "detail",
  );
  const [mobileSlideDir, setMobileSlideDir] = useState<1 | -1>(1);
  const [showToken, setShowToken] = useState(false);
  const [showR2Token, setShowR2Token] = useState(false);
  const [syncBusyLocal, setSyncBusyLocal] = useState<"push" | "pull" | null>(
    null,
  );
  const [syncError, setSyncError] = useState<string | null>(null);
  const [pullPreview, setPullPreview] = useState<GistPullPreview | null>(null);
  const [syncDiagnostics, setSyncDiagnostics] =
    useState<GistPayloadDiagnostics | null>(null);
  const [diagnosticsLoading, setDiagnosticsLoading] = useState(false);
  const [compactingShards, setCompactingShards] = useState(false);

  // Cloudflare R2 Workspace Sync UI state
  const [r2Testing, setR2Testing] = useState(false);
  const [r2TestResult, setR2TestResult] =
    useState<R2UnifiedConnectionResult | null>(null);
  const [r2SyncError, setR2SyncError] = useState<string | null>(null);
  const [r2PullPreview, setR2PullPreview] = useState<R2PullPreview | null>(
    null,
  );
  const [r2Diagnostics, setR2Diagnostics] =
    useState<R2PayloadDiagnostics | null>(null);
  const [r2DiagnosticsLoading, setR2DiagnosticsLoading] = useState(false);
  const [r2ForcePushing, setR2ForcePushing] = useState(false);
  const [r2CleaningOrphans, setR2CleaningOrphans] = useState(false);
  const [showR2SetupGuide, setShowR2SetupGuide] = useState(false);
  const [showR2GuideModal, setShowR2GuideModal] = useState(false);
  const [showR2WorkerTemplate, setShowR2WorkerTemplate] = useState(false);
  const [copiedR2Template, setCopiedR2Template] = useState(false);
  const [legacyGistExpanded, setLegacyGistExpanded] = useState(
    () => syncProvider === "gist",
  );
  const [confirmClear, setConfirmClear] = useState(false);
  const [orphanedMissingBookIds, setOrphanedMissingBookIds] = useState<
    string[]
  >([]);
  const [cleaningMissingBooks, setCleaningMissingBooks] = useState(false);
  const [orphanedMissingAudioIds, setOrphanedMissingAudioIds] = useState<
    string[]
  >([]);
  const [cleaningMissingAudio, setCleaningMissingAudio] = useState(false);

  // Storage Tab State
  const [storageLoading, setStorageLoading] = useState(false);
  const [auditEntries, setAuditEntries] = useState<BookFileAuditEntry[]>([]);
  const [audioAuditEntries, setAudioAuditEntries] = useState<
    AudioFileAuditEntry[]
  >([]);
  const [idbBreakdown, setIdbBreakdown] =
    useState<IndexedDbBreakdownAudit | null>(null);
  const [quota, setQuota] = useState<QuotaInfo>({
    usage: null,
    quota: null,
    persisted: null,
  });
  const [localKeys, setLocalKeys] = useState<LocalStorageEntryInfo[]>([]);
  const [confirmActionKey, setConfirmActionKey] = useState<string | null>(null);
  const [storageBusyKey, setStorageBusyKey] = useState<string | null>(null);
  const isAndroidApp = useMemo(() => isAndroidCapacitor(), []);
  const [androidImportMode, setAndroidImportModeState] =
    useState<AndroidImportStorageMode>(() =>
      isAndroidCapacitor() ? getAndroidImportMode() : "ask",
    );
  const [androidLinkedFolderCount, setAndroidLinkedFolderCount] = useState<number>(
    () => (isAndroidCapacitor() ? getAndroidLinkedFolders().length : 0),
  );
  const [androidAudioImportMode, setAndroidAudioImportModeState] =
    useState<AndroidImportStorageMode>(() =>
      isAndroidCapacitor() ? getAudioAndroidImportMode() : "ask",
    );
  const [androidAudioLinkedFolderCount, setAndroidAudioLinkedFolderCount] =
    useState<number>(() =>
      isAndroidCapacitor() ? getAudioAndroidLinkedFolders().length : 0,
    );
  const [androidPowerPrefs, updateAndroidPowerPrefs] = useAndroidPowerPrefs();
  const [eventComposerPrefs, setEventComposerPrefs] =
    useState<EventComposerPreferences>(loadEventComposerPrefs);
  const [listItemComposerPrefs, setListItemComposerPrefs] =
    useState<ListItemComposerPreferences>(loadListItemComposerPrefs);
  const [showMobileHeader, setShowMobileHeader] = useState<boolean>(
    loadShowMobileHeader,
  );
  const [mobileNavMode, setMobileNavMode] = useState<MobileNavMode>(
    loadMobileNavMode,
  );

  useEffect(() => {
    return subscribeShowMobileHeader(setShowMobileHeader);
  }, []);
  useEffect(() => {
    return subscribeMobileNavMode(setMobileNavMode);
  }, []);
  useEffect(() => {
    return subscribeListItemComposerPrefs(setListItemComposerPrefs);
  }, []);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const refreshStorageAudit = useCallback(async () => {
    setStorageLoading(true);
    try {
      const [entries, audioEntries, breakdown, estimate, persisted] =
        await Promise.all([
          libraryDb.auditStorageFiles(),
          audioDb.auditAudioFiles(),
          libraryDb.auditIndexedDbBreakdown().catch(() => null),
          typeof navigator !== "undefined" && navigator.storage?.estimate
            ? navigator.storage.estimate().catch(() => null)
            : Promise.resolve(null),
          typeof navigator !== "undefined" && navigator.storage?.persisted
            ? navigator.storage.persisted().catch(() => null)
            : Promise.resolve(null),
        ]);
      setAuditEntries(entries);
      setAudioAuditEntries(audioEntries);
      setIdbBreakdown(breakdown);
      setQuota({
        usage: typeof estimate?.usage === "number" ? estimate.usage : null,
        quota: typeof estimate?.quota === "number" ? estimate.quota : null,
        persisted,
      });

      const foundKeys: LocalStorageEntryInfo[] = [];
      if (typeof localStorage !== "undefined") {
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (!k) continue;
          if (!k.startsWith("kanso")) continue;
          const val = localStorage.getItem(k) ?? "";
          foundKeys.push({
            key: k,
            label: LOCAL_STORAGE_KEY_LABELS[k] || k,
            bytes: new Blob([val]).size,
          });
        }
        foundKeys.sort((a, b) => b.bytes - a.bytes);
      }
      setLocalKeys(foundKeys);
    } catch {
      // Ignore audit error
    } finally {
      setStorageLoading(false);
    }
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(max-width: 639px)");
    const sync = () => setIsMobileViewport(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      setMobileView(
        initialTab === "workspace" || initialTab === "appearance"
          ? "hub"
          : "detail",
      );
      setMobileSlideDir(1);
      setSyncError(null);
      setPullPreview(null);
      setR2SyncError(null);
      setR2PullPreview(null);
      setConfirmClear(false);
      setConfirmActionKey(null);
      setLegacyGistExpanded(syncProvider === "gist");
      if (isAndroidApp) {
        setAndroidImportModeState(getAndroidImportMode());
        setAndroidLinkedFolderCount(getAndroidLinkedFolders().length);
        setAndroidAudioImportModeState(getAudioAndroidImportMode());
        setAndroidAudioLinkedFolderCount(
          getAudioAndroidLinkedFolders().length,
        );
      }
    }
  }, [open, initialTab, isAndroidApp, syncProvider]);

  const refreshSyncDiagnostics = useCallback(async () => {
    setDiagnosticsLoading(true);
    try {
      const diag = await computeGistPayloadDiagnostics(workspace, gistConfig);
      setSyncDiagnostics(diag);
    } catch {
      // Ignore diagnostics calculation errors
    } finally {
      setDiagnosticsLoading(false);
    }
  }, [workspace, gistConfig]);

  const refreshR2Diagnostics = useCallback(async () => {
    setR2DiagnosticsLoading(true);
    try {
      const diag = await computeR2PayloadDiagnostics(workspace, r2SyncConfig);
      setR2Diagnostics(diag);
    } catch {
      // Ignore diagnostics calculation errors
    } finally {
      setR2DiagnosticsLoading(false);
    }
  }, [workspace, r2SyncConfig]);

  useEffect(() => {
    if (open && tab === "storage") {
      void refreshStorageAudit();
    }
    if (open && tab === "sync") {
      if (syncProvider === "r2") {
        void refreshR2Diagnostics();
      } else {
        void refreshSyncDiagnostics();
      }
    }
  }, [
    open,
    tab,
    syncProvider,
    refreshStorageAudit,
    refreshSyncDiagnostics,
    refreshR2Diagnostics,
  ]);

  useEffect(() => {
    if (!open || tab !== "storage") return;
    let cancelled = false;
    void findOrphanedMissingBookIds(workspace.books)
      .then((ids) => {
        if (!cancelled) setOrphanedMissingBookIds(Array.from(ids));
      })
      .catch(() => {
        if (!cancelled) setOrphanedMissingBookIds([]);
      });
    void findOrphanedMissingAudioIds(workspace.audioTracks ?? [])
      .then((ids) => {
        if (!cancelled) setOrphanedMissingAudioIds(Array.from(ids));
      })
      .catch(() => {
        if (!cancelled) setOrphanedMissingAudioIds([]);
      });
    return () => {
      cancelled = true;
    };
  }, [open, tab, workspace.books, workspace.audioTracks]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    return subscribeEventComposerPrefs(setEventComposerPrefs);
  }, []);

  const effectiveBusy = gistSyncBusy ?? syncBusyLocal;

  const bookMap = useMemo(
    () => new Map(workspace.books.map((b) => [b.id, b])),
    [workspace.books],
  );

  const orphanBlobs = useMemo(
    () => auditEntries.filter((entry) => !bookMap.has(entry.bookId)),
    [auditEntries, bookMap],
  );

  const orphanBytes = useMemo(
    () => orphanBlobs.reduce((acc, e) => acc + e.byteLength, 0),
    [orphanBlobs],
  );

  const totalIndexedDbBytes = useMemo(
    () => auditEntries.reduce((acc, e) => acc + e.byteLength, 0),
    [auditEntries],
  );

  const audioTrackMap = useMemo(
    () => new Map((workspace.audioTracks ?? []).map((t) => [t.id, t])),
    [workspace.audioTracks],
  );

  const audioOrphanBlobs = useMemo(
    () => audioAuditEntries.filter((entry) => !audioTrackMap.has(entry.trackId)),
    [audioAuditEntries, audioTrackMap],
  );

  const audioOrphanBytes = useMemo(
    () => audioOrphanBlobs.reduce((acc, e) => acc + e.byteLength, 0),
    [audioOrphanBlobs],
  );

  const totalAudioIndexedDbBytes = useMemo(
    () => audioAuditEntries.reduce((acc, e) => acc + e.byteLength, 0),
    [audioAuditEntries],
  );

  const totalLocalStorageBytes = useMemo(
    () => localKeys.reduce((acc, k) => acc + k.bytes, 0),
    [localKeys],
  );

  const orphanBookCoverIds = useMemo(
    () =>
      (idbBreakdown?.bookCoverIds ?? []).filter((id) => !bookMap.has(id)),
    [idbBreakdown, bookMap],
  );

  const orphanAudioCoverIds = useMemo(
    () =>
      (idbBreakdown?.audioCoverIds ?? []).filter(
        (id) => !audioTrackMap.has(id),
      ),
    [idbBreakdown, audioTrackMap],
  );

  const isStorageTabActive = open && tab === "storage";

  const workspaceJsonBytes = useMemo(() => {
    if (!isStorageTabActive) return 0;
    if (idbBreakdown && idbBreakdown.workspaceSnapshotBytes > 0) {
      return idbBreakdown.workspaceSnapshotBytes;
    }
    return (
      localKeys.find((k) => k.key === "kanso_workspace_v1")?.bytes ??
      measureJsonBytes(workspace)
    );
  }, [isStorageTabActive, idbBreakdown, localKeys, workspace]);

  const domainMetrics = useMemo(() => {
    if (!isStorageTabActive) {
      return {
        entriesCount: 0,
        completedTasks: 0,
        archivedNotes: 0,
        entriesBytes: 0,
        focusCount: 0,
        focusBytes: 0,
        habitsCount: 0,
        habitsBytes: 0,
        listsCount: 0,
        listsBytes: 0,
        streamerCount: 0,
        streamerBytes: 0,
        libraryMetaCount: 0,
        libraryMetaBytes: 0,
        audioMetaCount: 0,
        audioMetaBytes: 0,
        contactsCount: 0,
        contactsBytes: 0,
        financeCount: 0,
        financeBytes: 0,
        languagesCount: 0,
        languagesBytes: 0,
        dossierCount: 0,
        dossierBytes: 0,
      };
    }

    const entries = workspace.entries;
    const completedTasks = entries.filter(
      (e) => e.type === "task" && e.completed,
    ).length;
    const archivedNotes = entries.filter(
      (e) =>
        e.type === "note" && (e.archived || e.noteStatus === "archived"),
    ).length;

    return {
      entriesCount: entries.length,
      completedTasks,
      archivedNotes,
      entriesBytes: measureJsonBytes(entries),
      focusCount:
        (workspace.scratchpads?.length ?? 0) +
        (workspace.customTabs?.length ?? 0),
      focusBytes:
        measureJsonBytes(workspace.scratchpads) +
        measureJsonBytes(workspace.customTabs),
      habitsCount:
        workspace.habits.length + (workspace.habitLogs?.length ?? 0),
      habitsBytes:
        measureJsonBytes(workspace.habits) +
        measureJsonBytes(workspace.habitLogs),
      listsCount: workspace.lists.length + workspace.listItems.length,
      listsBytes:
        measureJsonBytes(workspace.lists) +
        measureJsonBytes(workspace.listItems),
      streamerCount:
        workspace.streams.length +
        (workspace.streamFolders?.length ?? 0) +
        workspace.streamPresets.length,
      streamerBytes:
        measureJsonBytes(workspace.streams) +
        measureJsonBytes(workspace.streamFolders) +
        measureJsonBytes(workspace.streamChannels) +
        measureJsonBytes(workspace.streamPresets) +
        measureJsonBytes(workspace.streamerState),
      libraryMetaCount:
        workspace.books.length +
        (workspace.bookBookmarks?.length ?? 0) +
        (workspace.bookHighlights?.length ?? 0),
      libraryMetaBytes:
        measureJsonBytes(workspace.books) +
        measureJsonBytes(workspace.libraryFolders) +
        measureJsonBytes(workspace.libraryCategories) +
        measureJsonBytes(workspace.libraryViewFolders) +
        measureJsonBytes(workspace.bookBookmarks) +
        measureJsonBytes(workspace.bookHighlights),
      audioMetaCount:
        (workspace.audioTracks?.length ?? 0) +
        (workspace.audioPlaylists?.length ?? 0) +
        (workspace.audioMixPresets?.length ?? 0),
      audioMetaBytes:
        measureJsonBytes(workspace.audioTracks) +
        measureJsonBytes(workspace.audioFolders) +
        measureJsonBytes(workspace.audioPlaylists) +
        measureJsonBytes(workspace.audioMixPresets) +
        measureJsonBytes(workspace.audioState),
      contactsCount:
        (workspace.contacts?.length ?? 0) +
        (workspace.contactCircles?.length ?? 0),
      contactsBytes:
        measureJsonBytes(workspace.contacts) +
        measureJsonBytes(workspace.contactCircles),
      financeCount:
        (workspace.financeTransactions?.length ?? 0) +
        (workspace.financeSubscriptions?.length ?? 0) +
        (workspace.financeAccounts?.length ?? 0),
      financeBytes:
        measureJsonBytes(workspace.financeAccounts) +
        measureJsonBytes(workspace.financeCategories) +
        measureJsonBytes(workspace.financeTransactions) +
        measureJsonBytes(workspace.financeSubscriptions),
      languagesCount:
        (workspace.languages?.length ?? 0) +
        (workspace.languageItems?.length ?? 0) +
        (workspace.languageDecks?.length ?? 0),
      languagesBytes:
        measureJsonBytes(workspace.languages) +
        measureJsonBytes(workspace.languageDecks) +
        measureJsonBytes(workspace.languageItems) +
        measureJsonBytes(workspace.languageDailyStats),
      dossierCount:
        (workspace.dossierResumes?.length ?? 0) +
        (workspace.dossierFolders?.length ?? 0) +
        (workspace.dossierBio?.headers?.length ?? 0) +
        (workspace.dossierBio?.summaries?.length ?? 0) +
        (workspace.dossierBio?.timelineEntries?.length ?? 0) +
        (workspace.dossierBio?.projects?.length ?? 0),
      dossierBytes:
        measureJsonBytes(workspace.dossierResumes) +
        measureJsonBytes(workspace.dossierFolders) +
        measureJsonBytes(workspace.dossierBio),
    };
  }, [isStorageTabActive, workspace]);

  const resolvedNav = useMemo(
    () => resolveNavigationConfig(workspace.settings.navigation),
    [workspace.settings.navigation],
  );

  const resolvedFontStacks = useMemo(
    () => resolveWorkspaceFontStacks(workspace.settings),
    [workspace.settings],
  );

  const syncSummary = useMemo(() => {
    if (syncProvider === "r2") {
      return isR2WorkspaceConfigured
        ? "Cloudflare R2 · Connected"
        : "Cloudflare R2 · Not configured";
    }
    return gistConfig.token && gistConfig.gistId
      ? "GitHub Gist · Connected"
      : "GitHub Gist · Not configured";
  }, [syncProvider, isR2WorkspaceConfigured, gistConfig.token, gistConfig.gistId]);

  useBackHandler(open && showR2GuideModal, BACK_PRIORITY.CONFIRM, () => {
    setShowR2GuideModal(false);
  });

  useBackHandler(open && Boolean(pullPreview), BACK_PRIORITY.CONFIRM, () => {
    setPullPreview(null);
  });

  useBackHandler(open && Boolean(r2PullPreview), BACK_PRIORITY.CONFIRM, () => {
    setR2PullPreview(null);
  });

  useBackHandler(
    open && Boolean(confirmActionKey),
    BACK_PRIORITY.CONFIRM,
    () => {
      setConfirmActionKey(null);
    },
  );

  useBackHandler(open && confirmClear, BACK_PRIORITY.CONFIRM, () => {
    setConfirmClear(false);
  });

  useBackHandler(open, BACK_PRIORITY.MODAL, () => {
    if (isMobileViewport && mobileView === "detail") {
      setMobileSlideDir(-1);
      setMobileView("hub");
      return true;
    }
    onClose();
    return true;
  });

  if (!open) return null;

  const handlePush = async () => {
    setSyncError(null);
    setPullPreview(null);
    setSyncBusyLocal("push");
    try {
      const result = await pushWorkspaceToGist(workspace, gistConfig);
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
          ? `Created private Gist (${result.gistId.slice(0, 8)}…) and pushed`
          : result.skippedNoChanges
            ? "Already up to date with GitHub Gist"
            : `Pushed ${changedFilesCount} updated file${changedFilesCount === 1 ? "" : "s"} to GitHub Gist`,
        "success",
      );
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : "Push failed.");
    } finally {
      setSyncBusyLocal(null);
    }
  };

  const handleFetchPullPreview = async () => {
    setSyncError(null);
    setPullPreview(null);
    setSyncBusyLocal("pull");
    try {
      const preview = await pullWorkspaceFromGist(gistConfig, workspace);
      setPullPreview(preview);
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : "Pull failed.");
    } finally {
      setSyncBusyLocal(null);
    }
  };

  const handleConfirmReplacePull = () => {
    if (!pullPreview) return;
    replaceWorkspace(
      pullPreview.workspace,
      "Replaced local workspace from GitHub Gist (Library & Audio preserved)",
      {
        preserveLocalLibrary: true,
        pulledBodies: {
          noteBodies: pullPreview.noteBodies,
          listItemBodies: pullPreview.listItemBodies,
          contactBodies: pullPreview.contactBodies,
          noteImages: pullPreview.noteImages,
          aiBodies: pullPreview.aiBodies,
          syncedKinds: pullPreview.syncedKinds,
          applyMode: pullPreview.applyMode,
          validBodyIds: pullPreview.validBodyIds,
          isLegacyV1: pullPreview.isLegacyV1,
        },
      },
    );
    updateGistConfig({
      lastSyncedAt: pullPreview.remoteUpdatedAt,
      lastRemoteUpdatedAt: pullPreview.remoteUpdatedAt,
      lastDirection: "pull",
    });
    setPullPreview(null);
  };

  const handleRebuildAndCompactShards = async () => {
    setSyncError(null);
    setCompactingShards(true);
    try {
      await rebuildAndCompactGistShards();
      await refreshSyncDiagnostics();
    } finally {
      setCompactingShards(false);
    }
  };

  const handleTestR2Connection = async () => {
    setR2Testing(true);
    setR2TestResult(null);
    setR2SyncError(null);
    clearBookSyncError();
    const res = await testR2UnifiedConnection(bookSyncConfig);
    setR2TestResult(res);
    setR2Testing(false);
  };

  const handleCopyR2Template = async () => {
    try {
      await navigator.clipboard.writeText(CLOUDFLARE_R2_WORKER_TEMPLATE);
      setCopiedR2Template(true);
      window.setTimeout(() => setCopiedR2Template(false), 2000);
    } catch {
      // Clipboard access denied
    }
  };

  const handleFetchR2PullPreview = async () => {
    setR2SyncError(null);
    setR2PullPreview(null);
    setSyncBusyLocal("pull");
    try {
      const preview = await pullWorkspaceFromR2(bookSyncConfig, workspace);
      setR2PullPreview(preview);
    } catch (err) {
      setR2SyncError(err instanceof Error ? err.message : "R2 pull failed.");
    } finally {
      setSyncBusyLocal(null);
    }
  };

  const handleConfirmR2ReplacePull = () => {
    if (!r2PullPreview) return;
    replaceWorkspace(
      r2PullPreview.workspace,
      "Replaced local workspace from Cloudflare R2 (Library & Audio preserved)",
      {
        preserveLocalLibrary: true,
        pulledBodies: {
          noteBodies: r2PullPreview.noteBodies,
          listItemBodies: r2PullPreview.listItemBodies,
          contactBodies: r2PullPreview.contactBodies,
          noteImages: r2PullPreview.noteImages,
          aiBodies: r2PullPreview.aiBodies,
          syncedKinds: r2PullPreview.syncedKinds,
          applyMode: r2PullPreview.applyMode,
          validBodyIds: r2PullPreview.validBodyIds,
          isLegacyV1: r2PullPreview.isLegacyV1,
        },
      },
    );
    updateR2SyncConfig({
      lastSyncedAt: r2PullPreview.remoteUpdatedAt,
      lastRemoteUpdatedAt: r2PullPreview.remoteUpdatedAt,
      lastDirection: "pull",
    });
    setR2PullPreview(null);
  };

  const handleR2ForceFullPush = async () => {
    setR2SyncError(null);
    setR2ForcePushing(true);
    try {
      await quickPushR2({ forceFull: true });
      await refreshR2Diagnostics();
    } finally {
      setR2ForcePushing(false);
    }
  };

  const handleCleanupOrphanedR2Objects = async () => {
    setR2SyncError(null);
    setR2CleaningOrphans(true);
    try {
      const res = await cleanupOrphanedR2Objects(bookSyncConfig);
      pushToast(
        res.deletedCount > 0
          ? `Cleaned ${res.deletedCount} orphaned R2 ${res.deletedCount === 1 ? "object" : "objects"} (scanned ${res.scannedKeys})`
          : `No orphaned R2 objects found (scanned ${res.scannedKeys})`,
        "success",
      );
    } catch (err) {
      setR2SyncError(
        err instanceof Error ? err.message : "Failed to clean orphaned R2 objects.",
      );
    } finally {
      setR2CleaningOrphans(false);
    }
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!validateWorkspacePayload(parsed)) {
        setSyncError(
          "Selected JSON file is not a valid Kanso workspace backup.",
        );
        return;
      }
      const extracted = extractImportedBackupBodies(parsed);
      replaceWorkspace(
        extracted.workspace,
        "Workspace imported from JSON backup",
        {
          pulledBodies: {
            noteBodies: extracted.noteBodies,
            listItemBodies: extracted.listItemBodies,
            contactBodies: extracted.contactBodies,
            noteImages: extracted.noteImages,
            aiBodies: extracted.aiBodies,
            syncedKinds: {
              noteBodies: true,
              aiChats:
                extracted.hasAiBodiesSection || extracted.aiBodies.length > 0,
            },
            isLegacyV1: false,
          },
        },
      );
      setSyncError(null);
    } catch {
      setSyncError("Failed to read JSON backup file.");
    } finally {
      e.target.value = "";
    }
  };

  const handleRequestPersistence = async () => {
    if (typeof navigator === "undefined" || !navigator.storage?.persist) return;
    try {
      const granted = await navigator.storage.persist();
      setQuota((q) => ({ ...q, persisted: granted }));
      pushToast(
        granted
          ? "Persistent browser storage granted"
          : "Browser kept standard storage policy",
        granted ? "success" : "neutral",
      );
    } catch {
      pushToast("Could not request persistent storage", "error");
    }
  };

  const handleCleanOrphans = async () => {
    if (orphanBlobs.length === 0) return;
    setStorageBusyKey("clean-orphans");
    try {
      await libraryDb.deleteOrphanBookFiles(orphanBlobs.map((o) => o.bookId));
      pushToast(
        `Cleaned ${orphanBlobs.length} orphaned ${orphanBlobs.length === 1 ? "file" : "files"} (${formatFileSize(orphanBytes)})`,
        "success",
      );
      await refreshStorageAudit();
    } catch {
      pushToast("Failed to clean orphaned files", "error");
    } finally {
      setStorageBusyKey(null);
      setConfirmActionKey(null);
    }
  };

  const handleDeleteStoredBookOrBlob = async (bookId: string) => {
    setStorageBusyKey(`blob-${bookId}`);
    try {
      if (bookMap.has(bookId)) {
        await deleteBook(bookId);
      } else {
        await libraryDb.deleteBookData(bookId);
        pruneMissingBookVoicePreferences(new Set(bookMap.keys()));
        pushToast("Removed orphaned file from IndexedDB", "success");
      }
      await refreshStorageAudit();
    } catch {
      pushToast("Failed to delete stored file", "error");
    } finally {
      setStorageBusyKey(null);
      setConfirmActionKey(null);
    }
  };

  const handleClearAllBookFiles = async () => {
    setStorageBusyKey("clear-all-blobs");
    try {
      await libraryDb.clearBookFiles();
      pruneMissingBookVoicePreferences(new Set());
      pushToast("Cleared all stored ebook binary files from IndexedDB", "success");
      await refreshStorageAudit();
    } catch {
      pushToast("Failed to clear IndexedDB files", "error");
    } finally {
      setStorageBusyKey(null);
      setConfirmActionKey(null);
    }
  };

  const handleCleanAudioOrphans = async () => {
    if (audioOrphanBlobs.length === 0) return;
    setStorageBusyKey("clean-audio-orphans");
    try {
      await audioDb.deleteOrphanAudioFiles(
        audioOrphanBlobs.map((o) => o.trackId),
      );
      pushToast(
        `Cleaned ${audioOrphanBlobs.length} orphaned audio ${audioOrphanBlobs.length === 1 ? "file" : "files"} (${formatFileSize(audioOrphanBytes)})`,
        "success",
      );
      await refreshStorageAudit();
    } catch {
      pushToast("Failed to clean orphaned audio files", "error");
    } finally {
      setStorageBusyKey(null);
      setConfirmActionKey(null);
    }
  };

  const handleCleanCoverOrphans = async () => {
    const totalOrphanCovers =
      orphanBookCoverIds.length + orphanAudioCoverIds.length;
    if (totalOrphanCovers === 0) return;
    setStorageBusyKey("clean-cover-orphans");
    try {
      await Promise.all([
        orphanBookCoverIds.length > 0
          ? bookCoverDb.deleteCovers(orphanBookCoverIds)
          : Promise.resolve(),
        orphanAudioCoverIds.length > 0
          ? audioCoverDb.deleteCovers(orphanAudioCoverIds)
          : Promise.resolve(),
      ]);
      pushToast(
        `Cleaned ${totalOrphanCovers} orphaned cover ${totalOrphanCovers === 1 ? "image" : "images"}`,
        "success",
      );
      await refreshStorageAudit();
    } catch {
      pushToast("Failed to clean orphaned cover images", "error");
    } finally {
      setStorageBusyKey(null);
      setConfirmActionKey(null);
    }
  };

  const handleBackupWorkspaceJson = async () => {
    setStorageBusyKey("export-workspace-json");
    try {
      await downloadWorkspaceJson(workspace);
    } catch (err) {
      pushToast(
        err instanceof Error
          ? err.message
          : "Failed to export workspace JSON",
        "error",
      );
    } finally {
      setStorageBusyKey(null);
    }
  };

  const handleDeleteStoredAudioOrBlob = async (trackId: string) => {
    setStorageBusyKey(`audioblob-${trackId}`);
    try {
      if (audioTrackMap.has(trackId)) {
        await deleteAudioTracks([trackId]);
      } else {
        await audioDb.deleteAudioFile(trackId);
        pushToast("Removed orphaned audio file from IndexedDB", "success");
      }
      await refreshStorageAudit();
    } catch {
      pushToast("Failed to delete stored audio file", "error");
    } finally {
      setStorageBusyKey(null);
      setConfirmActionKey(null);
    }
  };

  const handleClearAllAudioFiles = async () => {
    setStorageBusyKey("clear-all-audio-blobs");
    try {
      await audioDb.clearAllAudioFiles();
      pushToast("Cleared all stored audio binary files from IndexedDB", "success");
      await refreshStorageAudit();
    } catch {
      pushToast("Failed to clear audio files from IndexedDB", "error");
    } finally {
      setStorageBusyKey(null);
      setConfirmActionKey(null);
    }
  };

  const handleExportInAppAudioZip = async () => {
    const inAppCount = audioAuditEntries.filter((entry) => {
      const tr = audioTrackMap.get(entry.trackId);
      return tr && tr.storageMode !== "android-uri";
    }).length;
    if (inAppCount === 0) {
      pushToast("No in-app audio files found in IndexedDB to export", "neutral");
      return;
    }
    setStorageBusyKey("export-audio-zip");
    try {
      const blob = await exportAudioBackupZip({
        tracks: workspace.audioTracks ?? [],
        folders: workspace.audioFolders ?? [],
        playlists: workspace.audioPlaylists ?? [],
        presets: workspace.audioMixPresets ?? [],
        inAppOnly: true,
      });
      const dateStr = new Date().toISOString().slice(0, 10);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `kanso-audio-inapp-backup-${dateStr}.zip`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      pushToast(
        `Exported ${inAppCount} in-app audio ${inAppCount === 1 ? "track" : "tracks"} & metadata ZIP`,
        "success",
      );
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : "Failed to export Audio ZIP",
        "error",
      );
    } finally {
      setStorageBusyKey(null);
    }
  };

  const handleExportInAppLibraryZip = async () => {
    const inAppCount = auditEntries.filter((entry) => {
      const book = bookMap.get(entry.bookId);
      return book && book.storageMode !== "android-uri";
    }).length;
    if (inAppCount === 0) {
      pushToast("No in-app ebook files found in IndexedDB to export", "neutral");
      return;
    }
    setStorageBusyKey("export-library-zip");
    try {
      const blob = await exportLibraryBackupZip({
        books: workspace.books,
        folders: workspace.libraryFolders ?? [],
        categories: workspace.libraryCategories ?? [],
        viewFolders: workspace.libraryViewFolders ?? [],
        bookmarks: workspace.bookBookmarks ?? [],
        highlights: workspace.bookHighlights ?? [],
        inAppOnly: true,
      });
      const dateStr = new Date().toISOString().slice(0, 10);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `kanso-library-inapp-backup-${dateStr}.zip`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      pushToast(
        `Exported ${inAppCount} in-app ${inAppCount === 1 ? "book" : "books"} & metadata ZIP`,
        "success",
      );
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : "Failed to export Library ZIP",
        "error",
      );
    } finally {
      setStorageBusyKey(null);
    }
  };

  const handleCleanUpMissingBookCards = async () => {
    if (orphanedMissingBookIds.length === 0 || cleaningMissingBooks) return;
    setCleaningMissingBooks(true);
    try {
      const count = orphanedMissingBookIds.length;
      await deleteBooks(orphanedMissingBookIds, "keep");
      setOrphanedMissingBookIds([]);
      pushToast(
        `Cleaned up ${count} old missing book ${count === 1 ? "card" : "cards"}`,
        "success",
      );
    } catch {
      pushToast("Failed to clean up missing book cards", "error");
    } finally {
      setCleaningMissingBooks(false);
    }
  };

  const handleCleanUpMissingAudioCards = async () => {
    if (orphanedMissingAudioIds.length === 0 || cleaningMissingAudio) return;
    setCleaningMissingAudio(true);
    try {
      const count = orphanedMissingAudioIds.length;
      await deleteAudioTracks(orphanedMissingAudioIds);
      setOrphanedMissingAudioIds([]);
      pushToast(
        `Cleaned up ${count} missing audio ${count === 1 ? "track" : "tracks"}`,
        "success",
      );
    } catch {
      pushToast("Failed to clean up missing audio cards", "error");
    } finally {
      setCleaningMissingAudio(false);
    }
  };

  const handleRemoveLocalStorageKey = (key: string) => {
    try {
      localStorage.removeItem(key);
      if (key === "kanso_gist_config_v1") {
        updateGistConfig({
          token: "",
          gistId: "",
          filename: "kanso-workspace.json",
          lastSyncedAt: null,
          lastDirection: null,
        });
      }
      pushToast(`Cleared ${LOCAL_STORAGE_KEY_LABELS[key] || key}`, "success");
      void refreshStorageAudit();
    } catch {
      pushToast("Failed to remove key", "error");
    } finally {
      setConfirmActionKey(null);
    }
  };

  const handleClearViewPreferences = () => {
    const viewKeys = localKeys
      .map((k) => k.key)
      .filter(
        (k) =>
          k !== "kanso_workspace_v1" &&
          k !== "kanso_gist_config_v1" &&
          k !== THEME_CACHE_KEY &&
          k !== PENDING_DELTA_KEY,
      );
    for (const k of viewKeys) {
      localStorage.removeItem(k);
    }
    pushToast(
      `Reset ${viewKeys.length} view preference ${viewKeys.length === 1 ? "key" : "keys"}`,
      "success",
    );
    setConfirmActionKey(null);
    void refreshStorageAudit();
  };

  const quotaPct =
    quota.quota && quota.quota > 0 && quota.usage !== null
      ? Math.min(100, Math.max(0.5, (quota.usage / quota.quota) * 100))
      : null;

  const lsBudgetPct = Math.min(
    100,
    Math.max(1, (totalLocalStorageBytes / (5 * 1024 * 1024)) * 100),
  );

  const showNavCounts = workspace.settings.showNavCounts ?? true;
  const defaultView = workspace.settings.defaultView ?? "focus";
  const defaultTimelineType = workspace.settings.defaultTimelineType ?? "task";
  const timelineContentLength = timelineLocalPrefs.contentLength;
  const logTimestampMode =
    workspace.settings.logTimestampMode ?? "created-only";
  const defaultNoteTimelineSync =
    workspace.settings.defaultNoteTimelineSync ?? false;
  const showCompletedHabitsOnTimeline =
    workspace.settings.showCompletedHabitsOnTimeline ?? true;

  const renderConfirmButton = (
    actionKey: string,
    label: string,
    onConfirm: () => void,
    disabled?: boolean,
  ) => {
    if (confirmActionKey === actionKey) {
      return (
        <div className="inline-flex items-center gap-1 shrink-0">
          <button
            type="button"
            disabled={disabled}
            onClick={onConfirm}
            className="h-7 px-2.5 rounded-lg text-[11px] font-semibold text-white inline-flex items-center gap-1 disabled:opacity-50"
            style={{ backgroundColor: "var(--danger)" }}
          >
            <Check className="w-3 h-3" />
            <span>Confirm</span>
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => setConfirmActionKey(null)}
            className="h-7 w-7 flex items-center justify-center rounded-lg border text-xs"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-muted)",
            }}
            aria-label="Cancel"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      );
    }
    return (
      <button
        type="button"
        disabled={disabled}
        onClick={() => setConfirmActionKey(actionKey)}
        className="h-7 px-2.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1 transition-colors hover:bg-[var(--bg-surface-hover)] disabled:opacity-40 shrink-0"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
          color: "var(--danger)",
        }}
      >
        <Trash2 className="w-3 h-3" />
        <span>{label}</span>
      </button>
    );
  };

  const activeThemeName =
    THEME_DESCRIPTORS.find((t) => t.id === workspace.settings.theme)?.name ??
    "Paper";
  const defaultViewLabel =
    STARTUP_VIEW_OPTIONS.find((v) => v.id === defaultView)?.label ?? "Focus";
  const visibleViewsCount = resolvedNav.enabledViews.length;
  const focusMode =
    workspace.settings.focusMode === "autofocus" ? "autofocus" : "standard";
  const autofocusPageSize = clampAutofocusPageSize(
    workspace.settings.autofocusPageSize,
  );

  const settingsNavItems: Array<{
    id: SettingsModalTab;
    label: string;
    summary: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      id: "workspace",
      label: "General",
      summary: "Interface · Shortcuts · System",
      icon: SlidersHorizontal,
    },
    {
      id: "appearance",
      label: "Appearance",
      summary: `${
        (
          UI_STYLE_DESCRIPTORS.find(
            (s) => s.id === (workspace.settings.uiStyle ?? "editorial"),
          ) ?? UI_STYLE_DESCRIPTORS[0]
        ).name
      } · ${activeThemeName} · ${workspace.settings.colorMode === "dark" ? "Dark" : "Light"} · ${workspace.settings.timeFormat}`,
      icon: Palette,
    },
    {
      id: "views",
      label: "Views",
      summary: `${visibleViewsCount} visible · Focus · Timeline · Notes`,
      icon: Layers,
    },
    {
      id: "sync",
      label: "Sync",
      summary: syncSummary,
      icon: RefreshCw,
    },
    {
      id: "storage",
      label: "Storage",
      summary: `${workspace.entries.length} entries · ${workspace.books.length} books · ${workspace.audioTracks?.length ?? 0} audio`,
      icon: HardDrive,
    },
  ];

  const activeNavMeta =
    settingsNavItems.find((n) => n.id === tab) ?? settingsNavItems[0];

  const openMobileTab = (nextTab: SettingsModalTab) => {
    setMobileSlideDir(1);
    setTab(nextTab);
    setMobileView("detail");
  };

  const backToMobileHub = () => {
    setMobileSlideDir(-1);
    setMobileView("hub");
  };

  const showMobileHub = isMobileViewport && mobileView === "hub";
  const showMobileDetail = isMobileViewport && mobileView === "detail";

  return (
    <div
      className="fixed inset-0 z-50 flex items-stretch sm:items-center justify-center sm:p-4 overscroll-none"
      role="dialog"
      aria-modal="true"
      aria-label="Kanso Settings, Sync, and Storage"
    >
      <div
        className="hidden sm:block fixed inset-0 bg-black/45 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <div
        className="relative z-10 w-full h-dvh sm:h-[min(86dvh,780px)] sm:max-w-4xl lg:max-w-5xl rounded-none sm:rounded-2xl border-0 sm:border overflow-hidden overscroll-none flex flex-col pt-safe pb-safe sm:pt-0 sm:pb-0"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-subtle)",
          boxShadow: "var(--shadow-popover)",
        }}
      >
        {/* Mobile Sticky Header (Hub vs Drill-In Detail) */}
        <div
          className="sm:hidden sticky top-0 z-20 flex items-center justify-between px-3 py-2 border-b shrink-0 min-h-[56px]"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          {showMobileDetail ? (
            <button
              type="button"
              onClick={backToMobileHub}
              className="h-11 min-w-[44px] px-2 -ml-1 rounded-xl inline-flex items-center gap-1.5 text-sm font-medium hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
              style={{ color: "var(--accent)" }}
              aria-label="Back to Settings"
            >
              <ArrowLeft className="w-4 h-4 shrink-0" />
              <span>Settings</span>
            </button>
          ) : (
            <div className="flex items-center gap-2.5 pl-1 min-w-0">
              <KansoLogo size={20} />
              <h2 className="font-display text-base font-bold truncate">
                Settings
              </h2>
            </div>
          )}

          {showMobileDetail && (
            <h2 className="font-display text-sm font-bold truncate px-2">
              {activeNavMeta.label}
            </h2>
          )}

          <button
            type="button"
            onClick={onClose}
            className="h-11 w-11 flex items-center justify-center rounded-xl hover:bg-[var(--bg-surface-subtle)] cursor-pointer shrink-0"
            style={{ color: "var(--text-muted)" }}
            aria-label="Close settings"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Desktop Modal Header */}
        <div
          className="hidden sm:flex items-center justify-between px-5 py-3.5 border-b shrink-0"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <KansoLogo size={20} />
            <h2 className="font-display text-base font-bold truncate">
              Settings
            </h2>
            <ChevronRight
              className="w-3.5 h-3.5 shrink-0 opacity-45"
              style={{ color: "var(--text-muted)" }}
            />
            <span
              className="text-xs font-medium truncate"
              style={{ color: "var(--text-muted)" }}
            >
              {activeNavMeta.label}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="h-8 w-8 flex items-center justify-center rounded-lg hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
            style={{ color: "var(--text-muted)" }}
            aria-label="Close settings"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Main Workspace Shell: Desktop Left Sidebar Rail + Scrollable Body */}
        <div className="flex-1 min-h-0 flex overflow-hidden">
          {/* Desktop Left Sidebar Navigation Rail */}
          <aside
            className="hidden sm:flex flex-col w-52 lg:w-56 shrink-0 border-r p-3 gap-1 overflow-y-auto"
            style={{
              backgroundColor: "var(--bg-sidebar)",
              borderColor: "var(--border-subtle)",
            }}
            role="tablist"
            aria-orientation="vertical"
            aria-label="Settings sections"
          >
            {settingsNavItems.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setTab(item.id)}
                  className="w-full px-3 py-2.5 rounded-xl flex items-center gap-2.5 text-left transition-colors cursor-pointer"
                  style={{
                    backgroundColor: active
                      ? "var(--accent-soft)"
                      : "transparent",
                    color: active ? "var(--accent)" : "var(--text-secondary)",
                  }}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div
                      className="text-xs font-semibold truncate"
                      style={{
                        color: active
                          ? "var(--accent)"
                          : "var(--text-primary)",
                      }}
                    >
                      {item.label}
                    </div>
                  </div>
                </button>
              );
            })}
          </aside>

          {/* Scrollable Body */}
          <div className="flex-1 min-w-0 overflow-y-auto overflow-x-hidden overscroll-none p-4 sm:p-6">
          <AnimatePresence mode="wait" initial={false}>
            {showMobileHub ? (
              <motion.div
                key="mobile-settings-hub"
                initial={{ x: mobileSlideDir < 0 ? -24 : 0, opacity: 0 }}
                animate={{ x: 0, opacity: 1 }}
                exit={{ x: -24, opacity: 0 }}
                transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                className="space-y-2.5"
              >
                {settingsNavItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => openMobileTab(item.id)}
                      className="w-full min-h-[68px] p-3.5 rounded-xl border flex items-center justify-between gap-3 text-left transition-colors active:scale-[0.99] cursor-pointer"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                      }}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                          style={{
                            backgroundColor: "var(--accent-soft)",
                            color: "var(--accent)",
                          }}
                        >
                          <Icon className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-semibold">
                            {item.label}
                          </div>
                          <div
                            className="text-xs truncate mt-0.5"
                            style={{ color: "var(--text-muted)" }}
                          >
                            {item.summary}
                          </div>
                        </div>
                      </div>
                      <ChevronRight
                        className="w-4 h-4 shrink-0"
                        style={{ color: "var(--text-muted)" }}
                      />
                    </button>
                  );
                })}
              </motion.div>
            ) : (
              <motion.div
                key={isMobileViewport ? `mobile-detail-${tab}` : "desktop-body"}
                initial={
                  isMobileViewport
                    ? { x: mobileSlideDir > 0 ? 24 : -24, opacity: 0 }
                    : false
                }
                animate={{ x: 0, opacity: 1 }}
                exit={isMobileViewport ? { x: 24, opacity: 0 } : undefined}
                transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                className="space-y-5"
              >
          {/* ================= VIEWS TAB ================= */}
          {tab === "views" && (
            <div className="space-y-4">
              <div
                className="grid grid-cols-2 sm:grid-cols-4 gap-1 p-1 rounded-xl border"
                style={{
                  backgroundColor: "var(--bg-surface-subtle)",
                  borderColor: "var(--border-subtle)",
                }}
                role="tablist"
                aria-label="Views settings sections"
              >
                {(
                  [
                    { id: "navigation", label: "Navigation", icon: Layers },
                    { id: "focus", label: "Focus", icon: Zap },
                    { id: "timeline", label: "Timeline", icon: Clock },
                    { id: "notes", label: "Notes & Events", icon: FileText },
                  ] as Array<{
                    id: ViewsSubTab;
                    label: string;
                    icon: React.ComponentType<{ className?: string }>;
                  }>
                ).map((sub) => {
                  const Icon = sub.icon;
                  const active = viewsSubTab === sub.id;
                  return (
                    <button
                      key={sub.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setViewsSubTab(sub.id)}
                      className="h-8 px-2.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
                      style={{
                        backgroundColor: active
                          ? "var(--bg-surface)"
                          : "transparent",
                        color: active
                          ? "var(--accent)"
                          : "var(--text-secondary)",
                        boxShadow: active
                          ? "0 1px 2px rgba(0,0,0,0.06)"
                          : "none",
                      }}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{sub.label}</span>
                    </button>
                  );
                })}
              </div>

              {viewsSubTab === "navigation" && (
                <ViewsSettingsPanel
                  navigation={workspace.settings.navigation}
                  mobileTabStripStyle={workspace.settings.mobileTabStripStyle}
                  defaultView={defaultView}
                  onUpdateNavigation={(nextNav) =>
                    updateSettings({ navigation: nextNav })
                  }
                  onUpdateMobileTabStripStyle={(nextStyle) =>
                    updateSettings({ mobileTabStripStyle: nextStyle })
                  }
                  onToast={pushToast}
                />
              )}
            </div>
          )}

          {/* ================= APPEARANCE TAB ================= */}
          {tab === "appearance" && (
            <ThemeSettingsPanel
              settings={workspace.settings}
              onUpdateSettings={updateSettings}
            />
          )}

          {/* ================= CLOUD SYNC TAB (R2 + LEGACY GIST) ================= */}
          {tab === "sync" && (
            <div className="space-y-5">
              {/* Sync Sub-Tabs */}
              <div
                className="grid grid-cols-2 sm:grid-cols-5 gap-1 p-1 rounded-xl border"
                style={{
                  backgroundColor: "var(--bg-surface-subtle)",
                  borderColor: "var(--border-subtle)",
                }}
                role="tablist"
                aria-label="Sync settings sections"
              >
                {(
                  [
                    { id: "provider", label: "Provider", icon: Server },
                    { id: "scope", label: "Scope", icon: ShieldCheck },
                    { id: "automation", label: "Automation", icon: RefreshCw },
                    { id: "media", label: "Media", icon: BookOpen },
                    { id: "backup", label: "Backup", icon: Download },
                  ] as Array<{
                    id: SyncSubTab;
                    label: string;
                    icon: React.ComponentType<{ className?: string }>;
                  }>
                ).map((sub) => {
                  const Icon = sub.icon;
                  const active = syncSubTab === sub.id;
                  return (
                    <button
                      key={sub.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setSyncSubTab(sub.id)}
                      className="h-8 px-2.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
                      style={{
                        backgroundColor: active
                          ? "var(--bg-surface)"
                          : "transparent",
                        color: active
                          ? "var(--accent)"
                          : "var(--text-secondary)",
                        boxShadow: active
                          ? "0 1px 2px rgba(0,0,0,0.06)"
                          : "none",
                      }}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{sub.label}</span>
                    </button>
                  );
                })}
              </div>

              {syncSubTab === "scope" && (
                <SyncScopeSettingsPanel onToast={pushToast} />
              )}

              {/* Top Active Provider Selector */}
              {syncSubTab === "provider" && (
              <>
              <div
                className="p-3.5 rounded-xl border space-y-2.5"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold">
                      Active Workspace Sync Provider
                    </div>
                    <p
                      className="text-[11px] mt-0.5 leading-snug"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Quick Push/Pull buttons and Auto-Sync automatically route to
                      your selected provider.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSyncProvider("r2");
                      setSyncError(null);
                      setPullPreview(null);
                      setLegacyGistExpanded(false);
                    }}
                    className="p-3 rounded-xl border text-left transition-colors cursor-pointer flex items-start justify-between gap-2"
                    style={{
                      backgroundColor:
                        syncProvider === "r2"
                          ? "var(--accent-soft)"
                          : "var(--bg-canvas)",
                      borderColor:
                        syncProvider === "r2"
                          ? "var(--accent)"
                          : "var(--border-subtle)",
                    }}
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-1.5">
                        <Zap
                          className="w-3.5 h-3.5 shrink-0"
                          style={{
                            color:
                              syncProvider === "r2"
                                ? "var(--accent)"
                                : "var(--text-secondary)",
                          }}
                        />
                        <span
                          className="text-xs font-semibold"
                          style={{
                            color:
                              syncProvider === "r2"
                                ? "var(--accent)"
                                : "var(--text-primary)",
                          }}
                        >
                          Cloudflare R2
                        </span>
                        <span
                          className="text-[10px] font-medium px-1.5 py-0.5 rounded"
                          style={{
                            backgroundColor: "var(--bg-surface)",
                            color: "var(--accent)",
                          }}
                        >
                          Recommended
                        </span>
                      </div>
                      <p
                        className="text-[11px] leading-snug"
                        style={{ color: "var(--text-muted)" }}
                      >
                        True per-note, image &amp; AI partial sync with raw gzip
                        and parallel batches.
                      </p>
                    </div>
                    {syncProvider === "r2" && (
                      <Check
                        className="w-4 h-4 shrink-0 mt-0.5"
                        style={{ color: "var(--accent)" }}
                      />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setSyncProvider("gist");
                      setR2SyncError(null);
                      setR2PullPreview(null);
                      setLegacyGistExpanded(true);
                    }}
                    className="p-3 rounded-xl border text-left transition-colors cursor-pointer flex items-start justify-between gap-2"
                    style={{
                      backgroundColor:
                        syncProvider === "gist"
                          ? "var(--accent-soft)"
                          : "var(--bg-canvas)",
                      borderColor:
                        syncProvider === "gist"
                          ? "var(--accent)"
                          : "var(--border-subtle)",
                    }}
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-1.5">
                        <Server
                          className="w-3.5 h-3.5 shrink-0"
                          style={{
                            color:
                              syncProvider === "gist"
                                ? "var(--accent)"
                                : "var(--text-secondary)",
                          }}
                        />
                        <span
                          className="text-xs font-semibold"
                          style={{
                            color:
                              syncProvider === "gist"
                                ? "var(--accent)"
                                : "var(--text-primary)",
                          }}
                        >
                          Legacy: GitHub Gist
                        </span>
                      </div>
                      <p
                        className="text-[11px] leading-snug"
                        style={{ color: "var(--text-muted)" }}
                      >
                        Existing multi-file Gist v3 shards with Base64
                        compression.
                      </p>
                    </div>
                    {syncProvider === "gist" && (
                      <Check
                        className="w-4 h-4 shrink-0 mt-0.5"
                        style={{ color: "var(--accent)" }}
                      />
                    )}
                  </button>
                </div>
              </div>

              {/* ================= CLOUDFLARE R2 WORKSPACE SYNC ================= */}
              {syncProvider === "r2" && (
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <p
                      className="text-xs leading-relaxed"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      Sync your entire workspace directly to your private
                      Cloudflare R2 bucket in 9 domain sections plus individual
                      gzipped objects for every note, rich list item, image, and AI
                      chat transcript. Only changed items are transferred.
                    </p>
                    <button
                      type="button"
                      onClick={() => setShowR2GuideModal(true)}
                      className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 shrink-0 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-strong)",
                        color: "var(--text-primary)",
                      }}
                    >
                      <HelpCircle
                        className="w-3.5 h-3.5 shrink-0"
                        style={{ color: "var(--accent)" }}
                      />
                      <span>R2 Setup Guide</span>
                    </button>
                  </div>

                  <div
                    className="p-3 rounded-xl border flex items-start gap-2.5 text-xs leading-relaxed"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-secondary)",
                    }}
                  >
                    <BookOpen
                      className="w-4 h-4 shrink-0 mt-0.5"
                      style={{ color: "var(--accent)" }}
                    />
                    <div>
                      <span
                        className="font-semibold"
                        style={{ color: "var(--text-primary)" }}
                      >
                        Workspace Sync &amp; Book files stay separate:
                      </span>{" "}
                      Sharing the same Worker URL &amp; bucket lets you manage
                      one endpoint, while heavy EPUB/PDF/Audio binaries remain
                      strictly separate from quick Workspace Push/Pull.
                    </div>
                  </div>

                  {/* Shared Worker URL & Token (Device-Local) */}
                  <div
                    className="p-3.5 rounded-xl border space-y-3"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    <div className="space-y-1">
                      <label
                        htmlFor="r2-ws-worker-url"
                        className="text-xs font-medium"
                        style={{ color: "var(--text-secondary)" }}
                      >
                        Shared Cloudflare Worker Endpoint URL (Device-Local)
                      </label>
                      <input
                        id="r2-ws-worker-url"
                        type="url"
                        value={bookSyncConfig.workerUrl}
                        onChange={(e) => {
                          setR2TestResult(null);
                          setR2SyncError(null);
                          clearBookSyncError();
                          updateBookSyncConfig({ workerUrl: e.target.value });
                        }}
                        placeholder="https://kanso-books.yourname.workers.dev"
                        className="w-full h-9 px-3 rounded-lg border text-xs font-mono outline-none"
                        style={{
                          backgroundColor: "var(--bg-canvas)",
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-primary)",
                        }}
                      />
                    </div>

                    <div className="space-y-1">
                      <label
                        htmlFor="r2-ws-worker-token"
                        className="text-xs font-medium"
                        style={{ color: "var(--text-secondary)" }}
                      >
                        Worker Bearer Token (Device-Local)
                      </label>
                      <div className="flex items-center gap-1.5">
                        <input
                          id="r2-ws-worker-token"
                          type={showR2Token ? "text" : "password"}
                          value={bookSyncConfig.token}
                          onChange={(e) => {
                            setR2TestResult(null);
                            setR2SyncError(null);
                            clearBookSyncError();
                            updateBookSyncConfig({ token: e.target.value });
                          }}
                          placeholder="AUTH_TOKEN secret"
                          className="flex-1 h-9 px-3 rounded-lg border text-xs font-mono outline-none"
                          style={{
                            backgroundColor: "var(--bg-canvas)",
                            borderColor: "var(--border-subtle)",
                            color: "var(--text-primary)",
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => setShowR2Token((v) => !v)}
                          aria-label={
                            showR2Token
                              ? "Hide bearer token"
                              : "Show bearer token"
                          }
                          className="h-9 w-9 rounded-lg border flex items-center justify-center shrink-0 cursor-pointer"
                          style={{
                            backgroundColor: "var(--bg-canvas)",
                            borderColor: "var(--border-subtle)",
                            color: "var(--text-secondary)",
                          }}
                        >
                          {showR2Token ? (
                            <EyeOff className="w-3.5 h-3.5" />
                          ) : (
                            <Eye className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          disabled={
                            !isR2WorkspaceConfigured ||
                            r2Testing ||
                            effectiveBusy !== null ||
                            Boolean(bookSyncBusy)
                          }
                          onClick={() => void handleTestR2Connection()}
                          className="h-9 px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-50 shrink-0 cursor-pointer"
                          style={{
                            backgroundColor: "var(--bg-canvas)",
                            borderColor: "var(--border-subtle)",
                            color: "var(--text-primary)",
                          }}
                        >
                          <RefreshCw
                            className={`w-3.5 h-3.5 ${r2Testing ? "animate-spin" : ""}`}
                          />
                          <span>{r2Testing ? "Testing…" : "Test"}</span>
                        </button>
                      </div>
                    </div>

                    {r2TestResult && (
                      <div
                        className="text-xs px-2.5 py-2 rounded-lg border space-y-1"
                        style={{
                          backgroundColor:
                            r2TestResult.ok &&
                            r2TestResult.workerSupportsWorkspace
                              ? "var(--accent-soft)"
                              : "color-mix(in srgb, var(--danger) 10%, transparent)",
                          borderColor:
                            r2TestResult.ok &&
                            r2TestResult.workerSupportsWorkspace
                              ? "var(--accent)"
                              : "var(--danger)",
                          color:
                            r2TestResult.ok &&
                            r2TestResult.workerSupportsWorkspace
                              ? "var(--accent)"
                              : "var(--danger)",
                        }}
                      >
                        <div className="flex items-start gap-2">
                          {r2TestResult.ok &&
                          r2TestResult.workerSupportsWorkspace ? (
                            <Check className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          ) : (
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          )}
                          <span>
                            {!r2TestResult.ok
                              ? r2TestResult.error || "Connection failed."
                              : !r2TestResult.workerSupportsWorkspace
                                ? `Worker reachable (${r2TestResult.bookFilesCount} books), but it is missing Workspace Sync routes. Update your Worker with the template below and click Deploy.`
                                : `Connected · ${r2TestResult.directR2 ? "Direct-to-R2 active" : "Worker-proxied"} · ${r2TestResult.hasWorkspaceSnapshot ? `Workspace snapshot (${r2TestResult.workspaceSectionCount} sections, ${r2TestResult.workspaceObjectCount} objects)` : "No workspace snapshot pushed yet"} · ${r2TestResult.bookFilesCount} book ${r2TestResult.bookFilesCount === 1 ? "file" : "files"}`}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Scope Toggles for R2 Partial Objects */}
                  <div
                    className="p-3.5 rounded-xl border space-y-3"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    <div className="text-xs font-semibold">
                      Partial Object Sync Scope
                    </div>

                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-0.5 min-w-0">
                        <div
                          className="text-xs font-medium"
                          style={{ color: "var(--text-primary)" }}
                        >
                          Sync Note Bodies &amp; Pasted Images
                        </div>
                        <p
                          className="text-[11px] leading-relaxed"
                          style={{ color: "var(--text-muted)" }}
                        >
                          Store each externalized Note, rich list item, and pasted
                          note image as its own compressed R2 object.
                        </p>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={r2SyncConfig.syncNoteBodies !== false}
                        aria-label="Sync Note Bodies in R2"
                        onClick={() =>
                          updateR2SyncConfig({
                            syncNoteBodies:
                              r2SyncConfig.syncNoteBodies === false,
                          })
                        }
                        className="h-6 w-10 rounded-full p-0.5 transition-colors flex items-center shrink-0 cursor-pointer"
                        style={{
                          backgroundColor:
                            r2SyncConfig.syncNoteBodies !== false
                              ? "var(--accent)"
                              : "var(--border-strong)",
                          justifyContent:
                            r2SyncConfig.syncNoteBodies !== false
                              ? "flex-end"
                              : "flex-start",
                        }}
                      >
                        <span className="w-5 h-5 rounded-full bg-white shadow-xs" />
                      </button>
                    </div>

                    <div
                      className="pt-2.5 border-t flex items-start justify-between gap-3"
                      style={{ borderColor: "var(--border-subtle)" }}
                    >
                      <div className="space-y-0.5 min-w-0">
                        <div
                          className="text-xs font-medium"
                          style={{ color: "var(--text-primary)" }}
                        >
                          Sync AI Chat Transcripts
                        </div>
                        <p
                          className="text-[11px] leading-relaxed"
                          style={{ color: "var(--text-muted)" }}
                        >
                          Sync each AI Vault conversation individually in R2
                          (thinking traces stay local per device).
                        </p>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={Boolean(r2SyncConfig.syncAiChats)}
                        aria-label="Sync AI Chat Transcripts in R2"
                        onClick={() =>
                          updateR2SyncConfig({
                            syncAiChats: !r2SyncConfig.syncAiChats,
                          })
                        }
                        className="h-6 w-10 rounded-full p-0.5 transition-colors flex items-center shrink-0 cursor-pointer"
                        style={{
                          backgroundColor: r2SyncConfig.syncAiChats
                            ? "var(--accent)"
                            : "var(--border-strong)",
                          justifyContent: r2SyncConfig.syncAiChats
                            ? "flex-end"
                            : "flex-start",
                        }}
                      >
                        <span className="w-5 h-5 rounded-full bg-white shadow-xs" />
                      </button>
                    </div>
                  </div>

                  {/* R2 Manual Push / Pull / Preview Controls */}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      disabled={
                        !isR2WorkspaceConfigured ||
                        effectiveBusy !== null ||
                        r2ForcePushing
                      }
                      onClick={() => {
                        setR2SyncError(null);
                        void quickPushR2();
                      }}
                      title={!isOnline ? "Offline — internet connection required to push workspace" : undefined}
                      className="h-10 px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                      style={{
                        backgroundColor: "var(--accent)",
                        color: "var(--accent-fg)",
                      }}
                    >
                      <CloudUpload className="w-4 h-4" />
                      <span>
                        {effectiveBusy === "push" ? "Pushing..." : "Push Now"}
                      </span>
                      {!isOnline && effectiveBusy !== "push" && (
                        <WifiOff className="w-3 h-3 shrink-0 opacity-90" aria-label="Offline" />
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={
                        !isR2WorkspaceConfigured ||
                        effectiveBusy !== null ||
                        r2ForcePushing
                      }
                      onClick={() => {
                        setR2SyncError(null);
                        void quickPullR2();
                      }}
                      title={!isOnline ? "Offline — internet connection required to pull workspace" : undefined}
                      className="h-10 px-3.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-strong)",
                        color: "var(--text-primary)",
                      }}
                    >
                      <CloudDownload className="w-4 h-4" />
                      <span>
                        {effectiveBusy === "pull"
                          ? "Pulling..."
                          : "Instant Pull"}
                      </span>
                      {!isOnline && effectiveBusy !== "pull" && (
                        <WifiOff className="w-3 h-3 shrink-0 text-amber-500 dark:text-amber-400" aria-label="Offline" />
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={
                        !isR2WorkspaceConfigured ||
                        effectiveBusy !== null ||
                        r2ForcePushing
                      }
                      onClick={() => void handleFetchR2PullPreview()}
                      className="h-10 px-3 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-secondary)",
                      }}
                    >
                      <span>Preview Remote</span>
                    </button>
                  </div>

                  {r2SyncConfig.lastSyncedAt && (
                    <div
                      className="text-xs font-mono tabular-nums"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Last R2 {r2SyncConfig.lastDirection || "sync"}:{" "}
                      {new Date(r2SyncConfig.lastSyncedAt).toLocaleString()}
                    </div>
                  )}

                  {r2SyncError && (
                    <div
                      className="p-3 rounded-xl border text-xs"
                      style={{
                        backgroundColor: "var(--bg-surface-subtle)",
                        borderColor: "var(--danger)",
                        color: "var(--danger)",
                      }}
                    >
                      {r2SyncError}
                    </div>
                  )}

                  {/* R2 Pull Confirmation Preview */}
                  {r2PullPreview && (
                    <div
                      className="p-4 rounded-xl border space-y-3"
                      style={{
                        backgroundColor: "var(--bg-surface-subtle)",
                        borderColor: "var(--accent)",
                      }}
                    >
                      <div className="text-xs font-semibold">
                        Remote R2 Snapshot Ready (Delta Sync)
                      </div>
                      <div
                        className="text-xs space-y-1"
                        style={{ color: "var(--text-secondary)" }}
                      >
                        <div className="font-mono tabular-nums">
                          Updated:{" "}
                          {new Date(
                            r2PullPreview.remoteUpdatedAt,
                          ).toLocaleString()}
                          {` · ${r2PullPreview.summary.objectCount} objects (${formatFileSize(r2PullPreview.summary.compressedBytes)})`}
                          {` · Fetched ${r2PullPreview.deltaSummary.downloadedSections}/${r2PullPreview.deltaSummary.totalSections} sections, ${r2PullPreview.deltaSummary.downloadedObjects}/${r2PullPreview.deltaSummary.totalObjects} objects (${formatFileSize(r2PullPreview.deltaSummary.downloadedBytes)})`}
                        </div>
                        <div className="font-mono tabular-nums">
                          {r2PullPreview.summary.entries} entries (
                          {r2PullPreview.summary.noteBodies} note bodies,{" "}
                          {r2PullPreview.summary.noteImages} images) ·{" "}
                          {r2PullPreview.summary.habits} habits ·{" "}
                          {r2PullPreview.summary.lists} lists (
                          {r2PullPreview.summary.listItems} items,{" "}
                          {r2PullPreview.summary.listItemBodies} rich bodies) ·{" "}
                          {r2PullPreview.summary.aiChats} AI chats (
                          {r2PullPreview.summary.aiChatBodies} transcripts) ·{" "}
                          {r2PullPreview.summary.contacts} contacts ·{" "}
                          {r2PullPreview.summary.financeTransactions}{" "}
                          transactions · {r2PullPreview.summary.languageItems}{" "}
                          language items · {r2PullPreview.summary.scratchpads}{" "}
                          pads · {r2PullPreview.summary.customTabs} tabs
                        </div>
                        {r2PullPreview.warnings.length > 0 && (
                          <div
                            className="pt-1 text-[11px] space-y-0.5"
                            style={{ color: "var(--warning)" }}
                          >
                            {r2PullPreview.warnings.map((w, idx) => (
                              <div key={idx}>Warning: {w}</div>
                            ))}
                          </div>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={handleConfirmR2ReplacePull}
                          className="h-8 px-3 rounded-lg text-xs font-semibold cursor-pointer"
                          style={{
                            backgroundColor: "var(--accent)",
                            color: "var(--accent-fg)",
                          }}
                        >
                          Replace Local with R2
                        </button>
                        <button
                          type="button"
                          onClick={() => setR2PullPreview(null)}
                          className="h-8 px-3 rounded-lg text-xs cursor-pointer"
                          style={{ color: "var(--text-muted)" }}
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}

                  {/* R2 Payload & Object Diagnostics */}
                  <div
                    className="p-3.5 rounded-xl border space-y-2.5"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-xs font-semibold">
                        <Database
                          className="w-3.5 h-3.5"
                          style={{ color: "var(--accent)" }}
                        />
                        <span>R2 Sync Payload &amp; Object Diagnostics</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          disabled={r2DiagnosticsLoading}
                          onClick={() => void refreshR2Diagnostics()}
                          className="h-7 px-2 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1 hover:bg-[var(--bg-surface-hover)] disabled:opacity-50 cursor-pointer"
                          style={{
                            borderColor: "var(--border-subtle)",
                            color: "var(--text-secondary)",
                          }}
                        >
                          <RefreshCw
                            className={`w-3 h-3 ${r2DiagnosticsLoading ? "animate-spin" : ""}`}
                          />
                          <span>Refresh</span>
                        </button>
                        <button
                          type="button"
                          disabled={
                            !isR2WorkspaceConfigured ||
                            r2ForcePushing ||
                            effectiveBusy !== null
                          }
                          onClick={() => void handleR2ForceFullPush()}
                          className="h-7 px-2.5 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 hover:bg-[var(--bg-surface-hover)] disabled:opacity-50 cursor-pointer"
                          style={{
                            borderColor: "var(--border-strong)",
                            color: "var(--text-primary)",
                          }}
                          title="Recompute hashes and upload every section and object from scratch"
                        >
                          <Layers className="w-3 h-3" />
                          <span>
                            {r2ForcePushing
                              ? "Syncing..."
                              : "Force Full Re-sync"}
                          </span>
                        </button>
                        <button
                          type="button"
                          disabled={
                            !isR2WorkspaceConfigured ||
                            r2CleaningOrphans ||
                            effectiveBusy !== null
                          }
                          onClick={() => void handleCleanupOrphanedR2Objects()}
                          className="h-7 px-2.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1 hover:bg-[var(--bg-surface-hover)] disabled:opacity-50 cursor-pointer"
                          style={{
                            borderColor: "var(--border-subtle)",
                            color: "var(--text-secondary)",
                          }}
                          title="Scan R2 workspace keys and remove any orphaned blobs not referenced by the active manifest"
                        >
                          <Eraser className="w-3 h-3" />
                          <span>
                            {r2CleaningOrphans
                              ? "Cleaning..."
                              : "Clean Orphans"}
                          </span>
                        </button>
                      </div>
                    </div>

                    {r2Diagnostics ? (
                      <div
                        className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] font-mono tabular-nums"
                        style={{ color: "var(--text-secondary)" }}
                      >
                        <div
                          className="p-2 rounded-lg border"
                          style={{
                            backgroundColor: "var(--bg-surface-subtle)",
                            borderColor: "var(--border-subtle)",
                          }}
                        >
                          <div
                            className="text-[10px] font-sans"
                            style={{ color: "var(--text-muted)" }}
                          >
                            Sections ({r2Diagnostics.sectionCount})
                          </div>
                          <div className="font-semibold text-[var(--text-primary)]">
                            {formatFileSize(
                              r2Diagnostics.workspaceCompressedBytes,
                            )}
                          </div>
                          <div
                            className="text-[10px]"
                            style={{ color: "var(--text-muted)" }}
                          >
                            raw{" "}
                            {formatFileSize(
                              r2Diagnostics.workspaceUncompressedBytes,
                            )}
                          </div>
                        </div>

                        <div
                          className="p-2 rounded-lg border"
                          style={{
                            backgroundColor: "var(--bg-surface-subtle)",
                            borderColor: "var(--border-subtle)",
                          }}
                        >
                          <div
                            className="text-[10px] font-sans"
                            style={{ color: "var(--text-muted)" }}
                          >
                            Note Objects ({r2Diagnostics.notes.objectCount})
                          </div>
                          <div className="font-semibold text-[var(--text-primary)]">
                            {formatFileSize(
                              r2Diagnostics.notes.compressedBytes,
                            )}
                          </div>
                          <div
                            className="text-[10px]"
                            style={{ color: "var(--text-muted)" }}
                          >
                            raw{" "}
                            {formatFileSize(
                              r2Diagnostics.notes.uncompressedBytes,
                            )}
                          </div>
                        </div>

                        <div
                          className="p-2 rounded-lg border"
                          style={{
                            backgroundColor: "var(--bg-surface-subtle)",
                            borderColor: "var(--border-subtle)",
                          }}
                        >
                          <div
                            className="text-[10px] font-sans"
                            style={{ color: "var(--text-muted)" }}
                          >
                            Image Objects ({r2Diagnostics.images.objectCount})
                          </div>
                          <div className="font-semibold text-[var(--text-primary)]">
                            {formatFileSize(
                              r2Diagnostics.images.compressedBytes,
                            )}
                          </div>
                          <div
                            className="text-[10px]"
                            style={{ color: "var(--text-muted)" }}
                          >
                            raw{" "}
                            {formatFileSize(
                              r2Diagnostics.images.uncompressedBytes,
                            )}
                          </div>
                        </div>

                        <div
                          className="p-2 rounded-lg border"
                          style={{
                            backgroundColor: "var(--bg-surface-subtle)",
                            borderColor: "var(--border-subtle)",
                          }}
                        >
                          <div
                            className="text-[10px] font-sans"
                            style={{ color: "var(--text-muted)" }}
                          >
                            AI Objects ({r2Diagnostics.ai.objectCount})
                          </div>
                          <div className="font-semibold text-[var(--text-primary)]">
                            {formatFileSize(r2Diagnostics.ai.compressedBytes)}
                          </div>
                          <div
                            className="text-[10px]"
                            style={{ color: "var(--text-muted)" }}
                          >
                            raw{" "}
                            {formatFileSize(r2Diagnostics.ai.uncompressedBytes)}
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div
                        className="text-[11px]"
                        style={{ color: "var(--text-muted)" }}
                      >
                        Calculating raw gzip payload metrics...
                      </div>
                    )}

                    {r2Diagnostics && (
                      <div
                        className="text-[11px] font-mono tabular-nums flex flex-wrap items-center justify-between gap-2 pt-0.5"
                        style={{ color: "var(--text-muted)" }}
                      >
                        <span>
                          Total R2 payload:{" "}
                          <strong className="text-[var(--text-primary)]">
                            {formatFileSize(r2Diagnostics.totalCompressedBytes)}
                          </strong>{" "}
                          (raw{" "}
                          {formatFileSize(r2Diagnostics.totalUncompressedBytes)}
                          )
                        </span>
                        <span style={{ color: "var(--accent)" }}>
                          {r2Diagnostics.savingsPercent}% raw gzip savings
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Collapsible Step-by-Step Guide & Worker Template */}
                  <div
                    className="rounded-xl border overflow-hidden"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => setShowR2SetupGuide((v) => !v)}
                      aria-expanded={showR2SetupGuide}
                      className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs font-medium cursor-pointer"
                      style={{ color: "var(--text-primary)" }}
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <HelpCircle
                          className="w-3.5 h-3.5 shrink-0"
                          style={{ color: "var(--accent)" }}
                        />
                        <span>R2 Step-by-Step Setup Guide</span>
                      </span>
                      {showR2SetupGuide ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>

                    {showR2SetupGuide && (
                      <div
                        className="px-3.5 pb-3.5 pt-2.5 border-t space-y-2 text-[11px] leading-relaxed"
                        style={{
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-secondary)",
                        }}
                      >
                        <ol className="space-y-1.5 list-decimal pl-4">
                          <li>
                            Use your existing Cloudflare Worker + R2 bucket (bound as{" "}
                            <code className="font-mono">BOOKS_BUCKET</code> with{" "}
                            <code className="font-mono">AUTH_TOKEN</code> secret), or
                            create a new R2 bucket and Worker in the Cloudflare Dashboard.
                          </li>
                          <li>
                            Expand{" "}
                            <button
                              type="button"
                              onClick={() => setShowR2WorkerTemplate(true)}
                              className="underline font-medium cursor-pointer"
                              style={{ color: "var(--accent)" }}
                            >
                              Unified Cloudflare Worker Setup Template
                            </button>{" "}
                            below, copy the script, paste it in your Worker&apos;s{" "}
                            <span className="font-medium">Edit code</span> view, and click{" "}
                            <span className="font-medium">Deploy</span>.
                          </li>
                          <li>
                            For Direct-to-R2 fast book transfers without a custom
                            domain, create an R2 API Token (Object Read &amp; Write),
                            add <code className="font-mono">R2_ACCOUNT_ID</code>,{" "}
                            <code className="font-mono">R2_BUCKET_NAME</code>,{" "}
                            <code className="font-mono">R2_ACCESS_KEY_ID</code>, and{" "}
                            <code className="font-mono">R2_SECRET_ACCESS_KEY</code>{" "}
                            to your Worker, and add your app origin +{" "}
                            <code className="font-mono">ExposeHeaders: [&quot;ETag&quot;]</code>{" "}
                            to the bucket&apos;s CORS Policy.
                          </li>
                          <li>
                            Paste your Worker URL and Bearer Token above on each device,
                            click <span className="font-medium">Test</span>, then click{" "}
                            <span className="font-medium">Push Now</span> on your primary
                            device and <span className="font-medium">Instant Pull</span>{" "}
                            on secondary devices.
                          </li>
                        </ol>
                      </div>
                    )}
                  </div>

                  <div
                    className="rounded-xl border overflow-hidden"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => setShowR2WorkerTemplate((v) => !v)}
                      aria-expanded={showR2WorkerTemplate}
                      className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs font-medium cursor-pointer"
                      style={{ color: "var(--text-primary)" }}
                    >
                      <span>Unified Cloudflare Worker Setup Template</span>
                      {showR2WorkerTemplate ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>

                    {showR2WorkerTemplate && (
                      <div
                        className="px-3.5 pb-3.5 pt-2 border-t space-y-2.5"
                        style={{ borderColor: "var(--border-subtle)" }}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <p
                            className="text-[11px] leading-relaxed"
                            style={{ color: "var(--text-muted)" }}
                          >
                            Supports both Workspace Sync (
                            <code className="font-mono">/workspace/*</code>) and Book
                            Sync (<code className="font-mono">/files/*</code>,{" "}
                            <code className="font-mono">/covers/*</code>) using{" "}
                            <code className="font-mono">BOOKS_BUCKET</code> &amp;{" "}
                            <code className="font-mono">AUTH_TOKEN</code>.
                          </p>
                          <button
                            type="button"
                            onClick={() => void handleCopyR2Template()}
                            className="h-7 px-2.5 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 shrink-0 cursor-pointer"
                            style={{
                              backgroundColor: "var(--bg-canvas)",
                              borderColor: "var(--border-strong)",
                              color: "var(--text-primary)",
                            }}
                          >
                            {copiedR2Template ? (
                              <>
                                <Check className="w-3 h-3 text-[var(--accent)]" />
                                <span>Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" />
                                <span>Copy Script</span>
                              </>
                            )}
                          </button>
                        </div>
                        <pre
                          className="p-2.5 rounded-lg border text-[10px] font-mono overflow-x-auto max-h-56 leading-relaxed"
                          style={{
                            backgroundColor: "var(--bg-canvas)",
                            borderColor: "var(--border-subtle)",
                            color: "var(--text-secondary)",
                          }}
                        >
                          {CLOUDFLARE_R2_WORKER_TEMPLATE}
                        </pre>
                      </div>
                    )}
                  </div>
                </div>
              )}
              </>
              )}

              {/* ================= SHARED AUTOMATION: AUTO-PUSH & AUTO-PULL ================= */}
              {syncSubTab === "automation" && (
              <>
              <div
                className="space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className="text-xs font-semibold"
                        style={{ color: "var(--text-primary)" }}
                      >
                        Safe Hybrid Auto-Push
                      </span>
                      {gistConfig.autoPushEnabled &&
                        (syncProvider === "r2"
                          ? isR2WorkspaceConfigured
                          : Boolean(
                              gistConfig.token.trim() &&
                                gistConfig.gistId.trim(),
                            )) && (
                          <span
                            className="text-[11px] font-mono tabular-nums"
                            style={{
                              color:
                                autoPushStatus.phase === "conflict" ||
                                autoPushStatus.phase === "error"
                                  ? "var(--danger)"
                                  : "var(--accent)",
                            }}
                          >
                            ·{" "}
                            {autoPushStatus.phase === "pending" &&
                            autoPushStatus.secondsRemaining !== null
                              ? `${autoPushStatus.secondsRemaining}s`
                              : autoPushStatus.phase === "checking"
                                ? "Checking..."
                                : autoPushStatus.phase === "pushing"
                                  ? "Pushing..."
                                  : autoPushStatus.phase === "conflict"
                                    ? "Paused (Pull needed)"
                                    : autoPushStatus.phase === "offline"
                                      ? "Offline"
                                      : "Ready"}
                          </span>
                        )}
                    </div>
                    <p
                      className="text-[11px] leading-relaxed"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Waits for an idle pause after you edit, checks the remote{" "}
                      {syncProvider === "r2" ? "R2 manifest" : "Gist"} timestamp
                      first, and automatically pauses if another device pushed
                      newer changes.
                    </p>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={Boolean(gistConfig.autoPushEnabled)}
                    aria-label="Enable Safe Hybrid Auto-Push"
                    onClick={() =>
                      updateGistConfig({
                        autoPushEnabled: !gistConfig.autoPushEnabled,
                      })
                    }
                    className="h-6 w-10 rounded-full p-0.5 transition-colors flex items-center shrink-0 cursor-pointer"
                    style={{
                      backgroundColor: gistConfig.autoPushEnabled
                        ? "var(--accent)"
                        : "var(--border-strong)",
                      justifyContent: gistConfig.autoPushEnabled
                        ? "flex-end"
                        : "flex-start",
                    }}
                  >
                    <span className="w-5 h-5 rounded-full bg-white shadow-xs" />
                  </button>
                </div>

                {gistConfig.autoPushEnabled &&
                  (syncProvider === "r2"
                    ? !isR2WorkspaceConfigured
                    : !gistConfig.token.trim() || !gistConfig.gistId.trim()) && (
                    <div
                      className="p-2.5 rounded-xl border text-[11px] leading-relaxed"
                      style={{
                        backgroundColor: "var(--bg-surface-subtle)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-secondary)",
                      }}
                    >
                      {syncProvider === "r2"
                        ? "Enter your Cloudflare Worker URL & Bearer Token above and push once to activate Auto-Push."
                        : !gistConfig.token.trim()
                          ? "Add your GitHub Personal Access Token below in Legacy GitHub Gist and push once to activate Auto-Push."
                          : "Click Push Now once (or paste an existing Gist ID) in Legacy GitHub Gist so Auto-Push knows which Gist to update."}
                    </div>
                  )}

                {autoPushStatus.phase === "conflict" && (
                  <div
                    className="p-3 rounded-xl border space-y-2"
                    style={{
                      backgroundColor: "var(--bg-surface-subtle)",
                      borderColor: "var(--danger)",
                    }}
                  >
                    <div
                      className="text-xs font-semibold flex items-center gap-1.5"
                      style={{ color: "var(--danger)" }}
                    >
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        Auto-Push Paused — Remote{" "}
                        {syncProvider === "r2" ? "Cloudflare R2" : "Gist"} Is
                        Newer
                      </span>
                    </div>
                    <p
                      className="text-[11px] leading-relaxed"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      Another device updated your{" "}
                      {syncProvider === "r2" ? "Cloudflare R2 workspace" : "Gist"}
                      {autoPushStatus.conflictRemoteUpdatedAt
                        ? ` at ${new Date(autoPushStatus.conflictRemoteUpdatedAt).toLocaleString()}`
                        : ""}
                      . Pull first so your other device&apos;s changes aren&apos;t
                      overwritten.
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      {syncProvider === "r2" ? (
                        <button
                          type="button"
                          disabled={effectiveBusy !== null}
                          onClick={() =>
                            void openWorkspaceR2PushConflictPrompt()
                          }
                          className="h-8 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                          style={{
                            backgroundColor: "var(--accent)",
                            color: "var(--accent-fg)",
                          }}
                        >
                          <AlertTriangle className="w-3.5 h-3.5" />
                          <span>Resolve Conflict</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={effectiveBusy !== null}
                          onClick={() => void quickPullWorkspace()}
                          className="h-8 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                          style={{
                            backgroundColor: "var(--accent)",
                            color: "var(--accent-fg)",
                          }}
                        >
                          <CloudDownload className="w-3.5 h-3.5" />
                          <span>Instant Pull Now</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={dismissAutoPushNotice}
                        className="h-8 px-2.5 rounded-lg border text-xs cursor-pointer"
                        style={{
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-secondary)",
                        }}
                      >
                        Dismiss
                      </button>
                    </div>
                  </div>
                )}

                {gistConfig.autoPushEnabled && (
                  <div
                    className="p-3.5 rounded-xl border space-y-4"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    {/* Delay in Seconds */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor="auto-push-delay-input"
                          className="text-xs font-medium"
                          style={{ color: "var(--text-primary)" }}
                        >
                          Idle Delay Before Pushing
                        </label>
                        <div className="flex items-center gap-1.5">
                          <input
                            id="auto-push-delay-input"
                            type="number"
                            min={5}
                            max={600}
                            value={gistConfig.autoPushDelaySeconds ?? 30}
                            onChange={(e) => {
                              const parsed = parseInt(e.target.value, 10);
                              if (Number.isNaN(parsed)) return;
                              updateGistConfig({
                                autoPushDelaySeconds: Math.max(
                                  5,
                                  Math.min(600, parsed),
                                ),
                              });
                            }}
                            className="w-16 h-7 px-2 rounded-lg border text-xs font-mono tabular-nums text-right outline-none focus:border-[var(--accent)]"
                            style={{
                              backgroundColor: "var(--bg-canvas)",
                              borderColor: "var(--border-subtle)",
                              color: "var(--text-primary)",
                            }}
                          />
                          <span
                            className="text-[11px]"
                            style={{ color: "var(--text-muted)" }}
                          >
                            sec
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {[10, 20, 30, 60, 120].map((sec) => {
                          const currentDelay =
                            gistConfig.autoPushDelaySeconds ?? 30;
                          const active = currentDelay === sec;
                          return (
                            <button
                              key={sec}
                              type="button"
                              onClick={() =>
                                updateGistConfig({ autoPushDelaySeconds: sec })
                              }
                              className="h-7 px-2.5 rounded-lg border text-xs font-mono tabular-nums transition-colors cursor-pointer"
                              style={{
                                backgroundColor: active
                                  ? "var(--accent-soft)"
                                  : "var(--bg-canvas)",
                                borderColor: active
                                  ? "var(--accent)"
                                  : "var(--border-subtle)",
                                color: active
                                  ? "var(--accent)"
                                  : "var(--text-secondary)",
                              }}
                            >
                              {sec < 60 ? `${sec}s` : `${sec / 60}m (${sec}s)`}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Indication Toggle */}
                    <div
                      className="pt-3 border-t space-y-2.5"
                      style={{ borderColor: "var(--border-subtle)" }}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div
                            className="text-xs font-medium"
                            style={{ color: "var(--text-primary)" }}
                          >
                            Auto-Push Indication
                          </div>
                          <div
                            className="text-[11px]"
                            style={{ color: "var(--text-muted)" }}
                          >
                            Show countdown, pushing state, and sync confirmation
                          </div>
                        </div>

                        <button
                          type="button"
                          role="switch"
                          aria-checked={
                            gistConfig.autoPushIndicatorEnabled !== false
                          }
                          aria-label="Toggle Auto-Push Indication"
                          onClick={() =>
                            updateGistConfig({
                              autoPushIndicatorEnabled:
                                gistConfig.autoPushIndicatorEnabled === false,
                            })
                          }
                          className="h-6 w-10 rounded-full p-0.5 transition-colors flex items-center shrink-0 cursor-pointer"
                          style={{
                            backgroundColor:
                              gistConfig.autoPushIndicatorEnabled !== false
                                ? "var(--accent)"
                                : "var(--border-strong)",
                            justifyContent:
                              gistConfig.autoPushIndicatorEnabled !== false
                                ? "flex-end"
                                : "flex-start",
                          }}
                        >
                          <span className="w-5 h-5 rounded-full bg-white shadow-xs" />
                        </button>
                      </div>

                      {gistConfig.autoPushIndicatorEnabled !== false && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-0.5">
                          {(
                            [
                              {
                                id: "push-button",
                                label: "Push Button Dot & Label",
                                desc: "Live dot & countdown directly inside the Push button",
                              },
                              {
                                id: "sidebar-line",
                                label: "Sidebar Status Line",
                                desc: "Subtle countdown & sync text above sidebar buttons",
                              },
                              {
                                id: "floating-card",
                                label: "Floating Corner Card",
                                desc: "Compact corner card during countdown and push",
                              },
                              {
                                id: "toast",
                                label: "Completion Toast",
                                desc: "Non-intrusive popup toast when auto-push finishes",
                              },
                            ] as {
                              id: AutoPushIndicatorStyle;
                              label: string;
                              desc: string;
                            }[]
                          ).map((opt) => {
                            const selected =
                              (gistConfig.autoPushIndicatorStyle ??
                                "push-button") === opt.id;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() =>
                                  updateGistConfig({
                                    autoPushIndicatorStyle: opt.id,
                                  })
                                }
                                className="p-2.5 rounded-xl border text-left transition-colors cursor-pointer flex items-start justify-between gap-2"
                                style={{
                                  backgroundColor: selected
                                    ? "var(--accent-soft)"
                                    : "var(--bg-canvas)",
                                  borderColor: selected
                                    ? "var(--accent)"
                                    : "var(--border-subtle)",
                                }}
                              >
                                <div className="min-w-0">
                                  <div
                                    className="text-xs font-semibold truncate"
                                    style={{
                                      color: selected
                                        ? "var(--accent)"
                                        : "var(--text-primary)",
                                    }}
                                  >
                                    {opt.label}
                                  </div>
                                  <div
                                    className="text-[11px] leading-snug mt-0.5"
                                    style={{ color: "var(--text-muted)" }}
                                  >
                                    {opt.desc}
                                  </div>
                                </div>
                                {selected && (
                                  <Check
                                    className="w-3.5 h-3.5 shrink-0 mt-0.5"
                                    style={{ color: "var(--accent)" }}
                                  />
                                )}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Clean-State Auto-Pull on Resume & Boot */}
              <div
                className="pt-4 border-t space-y-3"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className="text-xs font-semibold"
                        style={{ color: "var(--text-primary)" }}
                      >
                        Clean-State Auto-Pull
                      </span>
                      {gistConfig.autoPullEnabled &&
                        (syncProvider === "r2"
                          ? isR2WorkspaceConfigured
                          : Boolean(gistConfig.gistId.trim())) && (
                          <span
                            className="text-[11px] font-mono tabular-nums"
                            style={{
                              color:
                                autoPullStatus.phase === "conflict" ||
                                autoPullStatus.phase === "error"
                                  ? "var(--danger)"
                                  : "var(--accent)",
                            }}
                          >
                            ·{" "}
                            {autoPullStatus.phase === "checking"
                              ? "Checking..."
                              : autoPullStatus.phase === "pulling"
                                ? "Pulling..."
                                : autoPullStatus.phase === "pulled"
                                  ? "Synced"
                                  : autoPullStatus.phase === "conflict"
                                    ? "Paused (Local edits)"
                                    : autoPullStatus.phase === "offline"
                                      ? "Offline"
                                      : autoPullStatus.phase === "error"
                                        ? "Error"
                                        : "Ready"}
                          </span>
                        )}
                    </div>
                    <p
                      className="text-[11px] leading-relaxed"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Checks for newer{" "}
                      {syncProvider === "r2" ? "Cloudflare R2" : "Gist"} updates
                      on launch, app resume, and reconnect. Automatically pulls
                      only when this device has no unpushed local edits.
                    </p>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={Boolean(gistConfig.autoPullEnabled)}
                    aria-label="Enable Clean-State Auto-Pull"
                    onClick={() =>
                      updateGistConfig({
                        autoPullEnabled: !gistConfig.autoPullEnabled,
                      })
                    }
                    className="h-6 w-10 rounded-full p-0.5 transition-colors flex items-center shrink-0 cursor-pointer"
                    style={{
                      backgroundColor: gistConfig.autoPullEnabled
                        ? "var(--accent)"
                        : "var(--border-strong)",
                      justifyContent: gistConfig.autoPullEnabled
                        ? "flex-end"
                        : "flex-start",
                    }}
                  >
                    <span className="w-5 h-5 rounded-full bg-white shadow-xs" />
                  </button>
                </div>

                {gistConfig.autoPullEnabled &&
                  (syncProvider === "r2"
                    ? !isR2WorkspaceConfigured
                    : !gistConfig.gistId.trim()) && (
                    <div
                      className="p-2.5 rounded-xl border text-[11px] leading-relaxed"
                      style={{
                        backgroundColor: "var(--bg-surface-subtle)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-secondary)",
                      }}
                    >
                      {syncProvider === "r2"
                        ? "Enter your Cloudflare Worker URL & Bearer Token above so Auto-Pull can check R2 for updates."
                        : "Paste your existing Gist ID in Legacy GitHub Gist below (or push once from your primary device) so Auto-Pull knows which Gist to watch."}
                    </div>
                  )}

                {autoPullStatus.phase === "conflict" && (
                  <div
                    className="p-3 rounded-xl border space-y-2"
                    style={{
                      backgroundColor: "var(--bg-surface-subtle)",
                      borderColor: "var(--danger)",
                    }}
                  >
                    <div
                      className="text-xs font-semibold flex items-center gap-1.5"
                      style={{ color: "var(--danger)" }}
                    >
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span>Auto-Pull Paused — Unpushed Local Edits</span>
                    </div>
                    <p
                      className="text-[11px] leading-relaxed"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      Remote {syncProvider === "r2" ? "R2 workspace" : "Gist"}{" "}
                      was updated
                      {autoPullStatus.remoteUpdatedAt
                        ? ` at ${new Date(autoPullStatus.remoteUpdatedAt).toLocaleString()}`
                        : ""}
                      , so Auto-Pull paused to protect your unpushed local
                      changes on this device.
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={effectiveBusy !== null}
                        onClick={() => void quickPullWorkspace()}
                        className="h-8 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        style={{
                          backgroundColor: "var(--accent)",
                          color: "var(--accent-fg)",
                        }}
                      >
                        <CloudDownload className="w-3.5 h-3.5" />
                        <span>Pull &amp; Overwrite Local</span>
                      </button>
                      {(syncProvider === "r2"
                        ? isR2WorkspaceConfigured
                        : Boolean(gistConfig.token.trim())) && (
                        <button
                          type="button"
                          disabled={effectiveBusy !== null}
                          onClick={() => void quickPushWorkspace()}
                          className="h-8 px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                          style={{
                            borderColor: "var(--border-subtle)",
                            color: "var(--text-primary)",
                          }}
                        >
                          <CloudUpload className="w-3.5 h-3.5" />
                          <span>Push Local Instead</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={dismissAutoPullNotice}
                        className="h-8 px-2.5 rounded-lg border text-xs cursor-pointer"
                        style={{
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-secondary)",
                        }}
                      >
                        Dismiss
                      </button>
                    </div>
                  </div>
                )}

                {gistConfig.autoPullEnabled && (
                  <div
                    className="p-3.5 rounded-xl border space-y-4"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    {/* When to Check (Boot / Resume Sensitivity) */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className="text-xs font-medium"
                          style={{ color: "var(--text-primary)" }}
                        >
                          When to Check for Remote Updates
                        </span>
                        {(syncProvider === "r2"
                          ? isR2WorkspaceConfigured
                          : Boolean(gistConfig.gistId.trim())) && (
                          <button
                            type="button"
                            disabled={effectiveBusy !== null}
                            onClick={() => void checkAutoPullNow()}
                            className="h-7 px-2.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1.5 hover:bg-[var(--bg-surface-hover)] disabled:opacity-40 cursor-pointer"
                            style={{
                              borderColor: "var(--border-subtle)",
                              color: "var(--text-secondary)",
                            }}
                          >
                            <RefreshCw
                              className={`w-3 h-3 ${
                                autoPullStatus.phase === "checking"
                                  ? "animate-spin"
                                  : ""
                              }`}
                            />
                            <span>Check Now</span>
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        {(
                          [
                            {
                              id: "boot-only",
                              label: "Boot & Reconnect",
                              desc: "Only on app launch and coming back online",
                            },
                            {
                              id: "resume-cooldown",
                              label: "Resume + Cooldown",
                              desc: "Launch, reconnect, and app resume after cooldown",
                            },
                            {
                              id: "resume-always",
                              label: "Every Resume",
                              desc: "Immediately whenever Kanso regains focus",
                            },
                          ] as {
                            id: AutoPullCheckMode;
                            label: string;
                            desc: string;
                          }[]
                        ).map((opt) => {
                          const selected =
                            (gistConfig.autoPullCheckMode ??
                              "resume-cooldown") === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() =>
                                updateGistConfig({
                                  autoPullCheckMode: opt.id,
                                })
                              }
                              className="p-2.5 rounded-xl border text-left transition-colors cursor-pointer flex items-start justify-between gap-2"
                              style={{
                                backgroundColor: selected
                                  ? "var(--accent-soft)"
                                  : "var(--bg-canvas)",
                                borderColor: selected
                                  ? "var(--accent)"
                                  : "var(--border-subtle)",
                              }}
                            >
                              <div className="min-w-0">
                                <div
                                  className="text-xs font-semibold truncate"
                                  style={{
                                    color: selected
                                      ? "var(--accent)"
                                      : "var(--text-primary)",
                                  }}
                                >
                                  {opt.label}
                                </div>
                                <div
                                  className="text-[11px] leading-snug mt-0.5"
                                  style={{ color: "var(--text-muted)" }}
                                >
                                  {opt.desc}
                                </div>
                              </div>
                              {selected && (
                                <Check
                                  className="w-3.5 h-3.5 shrink-0 mt-0.5"
                                  style={{ color: "var(--accent)" }}
                                />
                              )}
                            </button>
                          );
                        })}
                      </div>

                      {(gistConfig.autoPullCheckMode ?? "resume-cooldown") ===
                        "resume-cooldown" && (
                        <div className="pt-1.5 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <label
                              htmlFor="auto-pull-cooldown-input"
                              className="text-[11px] font-medium"
                              style={{ color: "var(--text-secondary)" }}
                            >
                              Minimum Cooldown Between Resume Checks
                            </label>
                            <div className="flex items-center gap-1.5">
                              <input
                                id="auto-pull-cooldown-input"
                                type="number"
                                min={5}
                                max={600}
                                value={gistConfig.autoPullCooldownSeconds ?? 15}
                                onChange={(e) => {
                                  const parsed = parseInt(e.target.value, 10);
                                  if (Number.isNaN(parsed)) return;
                                  updateGistConfig({
                                    autoPullCooldownSeconds: Math.max(
                                      5,
                                      Math.min(600, parsed),
                                    ),
                                  });
                                }}
                                className="w-16 h-7 px-2 rounded-lg border text-xs font-mono tabular-nums text-right outline-none focus:border-[var(--accent)]"
                                style={{
                                  backgroundColor: "var(--bg-canvas)",
                                  borderColor: "var(--border-subtle)",
                                  color: "var(--text-primary)",
                                }}
                              />
                              <span
                                className="text-[11px]"
                                style={{ color: "var(--text-muted)" }}
                              >
                                sec
                              </span>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            {[10, 15, 30, 60, 120].map((sec) => {
                              const currentCooldown =
                                gistConfig.autoPullCooldownSeconds ?? 15;
                              const active = currentCooldown === sec;
                              return (
                                <button
                                  key={sec}
                                  type="button"
                                  onClick={() =>
                                    updateGistConfig({
                                      autoPullCooldownSeconds: sec,
                                    })
                                  }
                                  className="h-7 px-2.5 rounded-lg border text-xs font-mono tabular-nums transition-colors cursor-pointer"
                                  style={{
                                    backgroundColor: active
                                      ? "var(--accent-soft)"
                                      : "var(--bg-canvas)",
                                    borderColor: active
                                      ? "var(--accent)"
                                      : "var(--border-subtle)",
                                    color: active
                                      ? "var(--accent)"
                                      : "var(--text-secondary)",
                                  }}
                                >
                                  {sec < 60
                                    ? `${sec}s`
                                    : `${sec / 60}m (${sec}s)`}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Auto-Pull Indication Toggle & Style Options */}
                    <div
                      className="pt-3 border-t space-y-2.5"
                      style={{ borderColor: "var(--border-subtle)" }}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div
                            className="text-xs font-medium"
                            style={{ color: "var(--text-primary)" }}
                          >
                            Auto-Pull Indication
                          </div>
                          <div
                            className="text-[11px]"
                            style={{ color: "var(--text-muted)" }}
                          >
                            Show checking, pulling state, and sync confirmation
                          </div>
                        </div>

                        <button
                          type="button"
                          role="switch"
                          aria-checked={
                            gistConfig.autoPullIndicatorEnabled !== false
                          }
                          aria-label="Toggle Auto-Pull Indication"
                          onClick={() =>
                            updateGistConfig({
                              autoPullIndicatorEnabled:
                                gistConfig.autoPullIndicatorEnabled === false,
                            })
                          }
                          className="h-6 w-10 rounded-full p-0.5 transition-colors flex items-center shrink-0 cursor-pointer"
                          style={{
                            backgroundColor:
                              gistConfig.autoPullIndicatorEnabled !== false
                                ? "var(--accent)"
                                : "var(--border-strong)",
                            justifyContent:
                              gistConfig.autoPullIndicatorEnabled !== false
                                ? "flex-end"
                                : "flex-start",
                          }}
                        >
                          <span className="w-5 h-5 rounded-full bg-white shadow-xs" />
                        </button>
                      </div>

                      {gistConfig.autoPullIndicatorEnabled !== false && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-0.5">
                          {(
                            [
                              {
                                id: "pull-button",
                                label: "Pull Button Dot & Label",
                                desc: "Live dot & status directly inside the Pull button",
                              },
                              {
                                id: "sidebar-line",
                                label: "Sidebar Status Line",
                                desc: "Subtle check & pull text above sidebar buttons",
                              },
                              {
                                id: "floating-card",
                                label: "Floating Corner Card",
                                desc: "Compact corner card during check and pull",
                              },
                              {
                                id: "toast",
                                label: "Completion Toast",
                                desc: "Non-intrusive popup toast when auto-pull finishes",
                              },
                            ] as {
                              id: AutoPullIndicatorStyle;
                              label: string;
                              desc: string;
                            }[]
                          ).map((opt) => {
                            const selected =
                              (gistConfig.autoPullIndicatorStyle ??
                                "pull-button") === opt.id;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() =>
                                  updateGistConfig({
                                    autoPullIndicatorStyle: opt.id,
                                  })
                                }
                                className="p-2.5 rounded-xl border text-left transition-colors cursor-pointer flex items-start justify-between gap-2"
                                style={{
                                  backgroundColor: selected
                                    ? "var(--accent-soft)"
                                    : "var(--bg-canvas)",
                                  borderColor: selected
                                    ? "var(--accent)"
                                    : "var(--border-subtle)",
                                }}
                              >
                                <div className="min-w-0">
                                  <div
                                    className="text-xs font-semibold truncate"
                                    style={{
                                      color: selected
                                        ? "var(--accent)"
                                        : "var(--text-primary)",
                                    }}
                                  >
                                    {opt.label}
                                  </div>
                                  <div
                                    className="text-[11px] leading-snug mt-0.5"
                                    style={{ color: "var(--text-muted)" }}
                                  >
                                    {opt.desc}
                                  </div>
                                </div>
                                {selected && (
                                  <Check
                                    className="w-3.5 h-3.5 shrink-0 mt-0.5"
                                    style={{ color: "var(--accent)" }}
                                  />
                                )}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {autoPullStatus.lastCheckedAt && (
                      <div
                        className="pt-2 border-t text-[11px] font-mono tabular-nums"
                        style={{
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-muted)",
                        }}
                      >
                        Last remote check:{" "}
                        {new Date(autoPullStatus.lastCheckedAt).toLocaleString()}
                      </div>
                    )}
                  </div>
                )}
              </div>
              </>
              )}

              {/* Book Sync & Audio Sync (Cloudflare R2) */}
              {syncSubTab === "media" && (
              <div className="space-y-5">
              {/* Book Sync (Cloudflare R2 — Separate from Workspace Sync) */}
              <BookSyncSettingsSection
                hideWorkerConfig={syncProvider === "r2"}
              />

              {/* Audio Sync (Cloudflare R2 — Disabled during Gist Sync) */}
              <AudioSyncSettingsSection
                hideWorkerConfig={syncProvider === "r2"}
              />
              </div>
              )}

              {/* ================= COLLAPSIBLE LEGACY: GITHUB GIST SYNC ================= */}
              {syncSubTab === "provider" && (
              <div
                className="rounded-xl border overflow-hidden"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor:
                    syncProvider === "gist"
                      ? "var(--accent)"
                      : "var(--border-subtle)",
                }}
              >
                <button
                  type="button"
                  onClick={() => setLegacyGistExpanded((v) => !v)}
                  aria-expanded={legacyGistExpanded}
                  className="w-full px-3.5 py-3 flex items-center justify-between gap-2 text-left cursor-pointer"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Server
                      className="w-4 h-4 shrink-0"
                      style={{
                        color:
                          syncProvider === "gist"
                            ? "var(--accent)"
                            : "var(--text-muted)",
                      }}
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className="text-xs font-semibold"
                          style={{ color: "var(--text-primary)" }}
                        >
                          Legacy: GitHub Gist Sync
                        </span>
                        <span
                          className="text-[10px] font-medium px-1.5 py-0.5 rounded"
                          style={{
                            backgroundColor:
                              syncProvider === "gist"
                                ? "var(--accent-soft)"
                                : "var(--bg-canvas)",
                            color:
                              syncProvider === "gist"
                                ? "var(--accent)"
                                : "var(--text-muted)",
                          }}
                        >
                          {syncProvider === "gist"
                            ? "Active Provider"
                            : gistConfig.token.trim() || gistConfig.gistId.trim()
                              ? "Configured · Standby"
                              : "Legacy"}
                        </span>
                      </div>
                      <p
                        className="text-[11px] truncate mt-0.5"
                        style={{ color: "var(--text-muted)" }}
                      >
                        Original compressed multi-file Gist v3 shard sync (kept
                        intact for backward compatibility).
                      </p>
                    </div>
                  </div>
                  {legacyGistExpanded ? (
                    <ChevronUp
                      className="w-4 h-4 shrink-0"
                      style={{ color: "var(--text-muted)" }}
                    />
                  ) : (
                    <ChevronDown
                      className="w-4 h-4 shrink-0"
                      style={{ color: "var(--text-muted)" }}
                    />
                  )}
                </button>

                {legacyGistExpanded && (
                  <div
                    className="p-3.5 border-t space-y-4"
                    style={{
                      borderColor: "var(--border-subtle)",
                      backgroundColor: "var(--bg-canvas)",
                    }}
                  >
                    {syncProvider !== "gist" && (
                      <div
                        className="p-2.5 rounded-xl border flex flex-wrap items-center justify-between gap-2 text-[11px]"
                        style={{
                          backgroundColor: "var(--bg-surface)",
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-secondary)",
                        }}
                      >
                        <span>
                          Cloudflare R2 is currently active for quick Push/Pull &amp;
                          Auto-Sync. You can still manually trigger Legacy Gist
                          below or switch back.
                        </span>
                        <button
                          type="button"
                          onClick={() => setSyncProvider("gist")}
                          className="h-7 px-2.5 rounded-lg border text-[11px] font-semibold cursor-pointer"
                          style={{
                            borderColor: "var(--accent)",
                            color: "var(--accent)",
                            backgroundColor: "var(--accent-soft)",
                          }}
                        >
                          Use Legacy Gist
                        </button>
                      </div>
                    )}

                    <p
                      className="text-xs leading-relaxed"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      Connect a GitHub Personal Access Token with the{" "}
                      <span className="font-mono">gist</span> scope to sync
                      your workspace using compressed multi-file Gist shards
                      (replace-only on pull).
                    </p>

                    <div
                      className="p-3 rounded-xl border flex items-start gap-2.5 text-xs leading-relaxed"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-secondary)",
                      }}
                    >
                      <BookOpen
                        className="w-4 h-4 shrink-0 mt-0.5"
                        style={{ color: "var(--accent)" }}
                      />
                      <div>
                        <span
                          className="font-semibold"
                          style={{ color: "var(--text-primary)" }}
                        >
                          Library binaries &amp; Audio stay local per device:
                        </span>{" "}
                        Library book files, folders, highlights/bookmarks, and
                        Audio tracks &amp; mixes remain local on each device
                        (book-linked Notes do sync). Pulling from Gist leaves
                        your local Library &amp; Audio untouched.
                      </div>
                    </div>

                    <div className="space-y-3">
                      <div className="space-y-1">
                        <label
                          className="text-xs font-medium block"
                          style={{ color: "var(--text-secondary)" }}
                        >
                          GitHub Personal Access Token (gist scope)
                        </label>
                        <div className="relative flex items-center">
                          <input
                            type={showToken ? "text" : "password"}
                            autoCapitalize="off"
                            value={gistConfig.token}
                            onChange={(e) =>
                              updateGistConfig({ token: e.target.value })
                            }
                            placeholder="ghp_... or github_pat_..."
                            className="w-full pl-3 pr-10 py-2 rounded-xl border text-xs font-mono outline-none"
                            style={{
                              backgroundColor: "var(--bg-surface)",
                              borderColor: "var(--border-subtle)",
                              color: "var(--text-primary)",
                            }}
                          />
                          <button
                            type="button"
                            onClick={() => setShowToken((s) => !s)}
                            className="absolute right-2 h-7 w-7 flex items-center justify-center rounded-md"
                            style={{ color: "var(--text-muted)" }}
                            aria-label={showToken ? "Hide token" : "Show token"}
                          >
                            {showToken ? (
                              <EyeOff className="w-3.5 h-3.5" />
                            ) : (
                              <Eye className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <label
                            className="text-xs font-medium block"
                            style={{ color: "var(--text-secondary)" }}
                          >
                            Gist ID (optional on first push)
                          </label>
                          <input
                            type="text"
                            autoCapitalize="off"
                            value={gistConfig.gistId}
                            onChange={(e) =>
                              updateGistConfig({ gistId: e.target.value })
                            }
                            placeholder="Auto-filled on first push"
                            className="w-full px-3 py-2 rounded-xl border text-xs font-mono outline-none"
                            style={{
                              backgroundColor: "var(--bg-surface)",
                              borderColor: "var(--border-subtle)",
                              color: "var(--text-primary)",
                            }}
                          />
                        </div>
                        <div className="space-y-1">
                          <label
                            className="text-xs font-medium block"
                            style={{ color: "var(--text-secondary)" }}
                          >
                            Backup Filename
                          </label>
                          <input
                            type="text"
                            autoCapitalize="off"
                            value={gistConfig.filename}
                            onChange={(e) =>
                              updateGistConfig({ filename: e.target.value })
                            }
                            placeholder="kanso-workspace.json"
                            className="w-full px-3 py-2 rounded-xl border text-xs font-mono outline-none"
                            style={{
                              backgroundColor: "var(--bg-surface)",
                              borderColor: "var(--border-subtle)",
                              color: "var(--text-primary)",
                            }}
                          />
                        </div>
                      </div>
                    </div>

                    {/* Sync Content Scope Toggles */}
                    <div
                      className="p-3.5 rounded-xl border space-y-3"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                      }}
                    >
                      <div className="text-xs font-semibold">
                        Sharded Body Sync
                      </div>

                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-0.5 min-w-0">
                          <div
                            className="text-xs font-medium"
                            style={{ color: "var(--text-primary)" }}
                          >
                            Sync Note Bodies
                          </div>
                          <p
                            className="text-[11px] leading-relaxed"
                            style={{ color: "var(--text-muted)" }}
                          >
                            Sync full Note HTML, book-linked notes, long entry
                            details (&gt;2k chars), list item rich notes, and
                            pasted note images across compressed shards.
                          </p>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={gistConfig.syncNoteBodies !== false}
                          aria-label="Sync Note Bodies"
                          onClick={() =>
                            updateGistConfig({
                              syncNoteBodies: gistConfig.syncNoteBodies === false,
                            })
                          }
                          className="h-6 w-10 rounded-full p-0.5 transition-colors flex items-center shrink-0 cursor-pointer"
                          style={{
                            backgroundColor:
                              gistConfig.syncNoteBodies !== false
                                ? "var(--accent)"
                                : "var(--border-strong)",
                            justifyContent:
                              gistConfig.syncNoteBodies !== false
                                ? "flex-end"
                                : "flex-start",
                          }}
                        >
                          <span className="w-5 h-5 rounded-full bg-white shadow-xs" />
                        </button>
                      </div>

                      <div
                        className="pt-2.5 border-t flex items-start justify-between gap-3"
                        style={{ borderColor: "var(--border-subtle)" }}
                      >
                        <div className="space-y-0.5 min-w-0">
                          <div
                            className="text-xs font-medium"
                            style={{ color: "var(--text-primary)" }}
                          >
                            Sync AI Chat Transcripts
                          </div>
                          <p
                            className="text-[11px] leading-relaxed"
                            style={{ color: "var(--text-muted)" }}
                          >
                            Include AI Vault conversation turns &amp; annotations
                            in dedicated compressed shards. Model thinking traces
                            remain local per device.
                          </p>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={Boolean(gistConfig.syncAiChats)}
                          aria-label="Sync AI Chat Transcripts"
                          onClick={() =>
                            updateGistConfig({
                              syncAiChats: !gistConfig.syncAiChats,
                            })
                          }
                          className="h-6 w-10 rounded-full p-0.5 transition-colors flex items-center shrink-0 cursor-pointer"
                          style={{
                            backgroundColor: gistConfig.syncAiChats
                              ? "var(--accent)"
                              : "var(--border-strong)",
                            justifyContent: gistConfig.syncAiChats
                              ? "flex-end"
                              : "flex-start",
                          }}
                        >
                          <span className="w-5 h-5 rounded-full bg-white shadow-xs" />
                        </button>
                      </div>
                    </div>

                    {/* Manual Legacy Gist Push & Pull Buttons */}
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        disabled={effectiveBusy !== null || compactingShards}
                        onClick={() => void quickPushGist()}
                        title={!isOnline ? "Offline — internet connection required to push Gist" : undefined}
                        className="h-10 px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
                        style={{
                          backgroundColor: "var(--accent)",
                          color: "var(--accent-fg)",
                        }}
                      >
                        <CloudUpload className="w-4 h-4" />
                        <span>
                          {effectiveBusy === "push"
                            ? "Pushing..."
                            : "Push Gist Now"}
                        </span>
                        {!isOnline && effectiveBusy !== "push" && (
                          <WifiOff className="w-3 h-3 shrink-0 opacity-90" aria-label="Offline" />
                        )}
                      </button>

                      <button
                        type="button"
                        disabled={effectiveBusy !== null || compactingShards}
                        onClick={() => void quickPullGist()}
                        title={!isOnline ? "Offline — internet connection required to pull Gist" : undefined}
                        className="h-10 px-3.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
                        style={{
                          backgroundColor: "var(--bg-surface)",
                          borderColor: "var(--border-strong)",
                          color: "var(--text-primary)",
                        }}
                      >
                        <CloudDownload className="w-4 h-4" />
                        <span>
                          {effectiveBusy === "pull"
                            ? "Pulling..."
                            : "Pull Gist Now"}
                        </span>
                        {!isOnline && effectiveBusy !== "pull" && (
                          <WifiOff className="w-3 h-3 shrink-0 text-amber-500 dark:text-amber-400" aria-label="Offline" />
                        )}
                      </button>

                      <button
                        type="button"
                        disabled={effectiveBusy !== null || compactingShards}
                        onClick={() => void handleFetchPullPreview()}
                        className="h-10 px-3 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-50"
                        style={{
                          backgroundColor: "var(--bg-surface)",
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-secondary)",
                        }}
                      >
                        <span>Preview Remote</span>
                      </button>
                    </div>

                    {gistConfig.lastSyncedAt && (
                      <div
                        className="text-xs font-mono tabular-nums"
                        style={{ color: "var(--text-muted)" }}
                      >
                        Last Gist {gistConfig.lastDirection || "sync"}:{" "}
                        {new Date(gistConfig.lastSyncedAt).toLocaleString()}
                      </div>
                    )}

                    {/* Sync Payload & Shard Diagnostics */}
                    <div
                      className="p-3.5 rounded-xl border space-y-2.5"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 text-xs font-semibold">
                          <Database
                            className="w-3.5 h-3.5"
                            style={{ color: "var(--accent)" }}
                          />
                          <span>Gist Payload &amp; Shard Diagnostics</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={diagnosticsLoading}
                            onClick={() => void refreshSyncDiagnostics()}
                            className="h-7 px-2 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1 hover:bg-[var(--bg-surface-hover)] disabled:opacity-50 cursor-pointer"
                            style={{
                              borderColor: "var(--border-subtle)",
                              color: "var(--text-secondary)",
                            }}
                          >
                            <RefreshCw
                              className={`w-3 h-3 ${diagnosticsLoading ? "animate-spin" : ""}`}
                            />
                            <span>Refresh</span>
                          </button>
                          <button
                            type="button"
                            disabled={
                              compactingShards ||
                              effectiveBusy !== null ||
                              !gistConfig.token.trim()
                            }
                            onClick={() => void handleRebuildAndCompactShards()}
                            className="h-7 px-2.5 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 hover:bg-[var(--bg-surface-hover)] disabled:opacity-50 cursor-pointer"
                            style={{
                              borderColor: "var(--border-strong)",
                              color: "var(--text-primary)",
                            }}
                            title="Re-pack all shards from scratch and delete obsolete shard files from the Gist"
                          >
                            <Layers className="w-3 h-3" />
                            <span>
                              {compactingShards
                                ? "Compacting..."
                                : "Rebuild & Compact Shards"}
                            </span>
                          </button>
                        </div>
                      </div>

                      {syncDiagnostics ? (
                        <div
                          className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] font-mono tabular-nums"
                          style={{ color: "var(--text-secondary)" }}
                        >
                          <div
                            className="p-2 rounded-lg border"
                            style={{
                              backgroundColor: "var(--bg-surface-subtle)",
                              borderColor: "var(--border-subtle)",
                            }}
                          >
                            <div
                              className="text-[10px] font-sans"
                              style={{ color: "var(--text-muted)" }}
                            >
                              Workspace Index
                            </div>
                            <div className="font-semibold text-[var(--text-primary)]">
                              {formatFileSize(
                                syncDiagnostics.workspaceCompressedBytes,
                              )}
                            </div>
                            <div
                              className="text-[10px]"
                              style={{ color: "var(--text-muted)" }}
                            >
                              raw{" "}
                              {formatFileSize(
                                syncDiagnostics.workspaceUncompressedBytes,
                              )}
                            </div>
                          </div>

                          <div
                            className="p-2 rounded-lg border"
                            style={{
                              backgroundColor: "var(--bg-surface-subtle)",
                              borderColor: "var(--border-subtle)",
                            }}
                          >
                            <div
                              className="text-[10px] font-sans"
                              style={{ color: "var(--text-muted)" }}
                            >
                              Note Shards ({syncDiagnostics.notes.shardCount})
                            </div>
                            <div className="font-semibold text-[var(--text-primary)]">
                              {formatFileSize(
                                syncDiagnostics.notes.compressedBytes,
                              )}
                            </div>
                            <div
                              className="text-[10px]"
                              style={{ color: "var(--text-muted)" }}
                            >
                              {syncDiagnostics.notes.itemCount} bodies
                            </div>
                          </div>

                          <div
                            className="p-2 rounded-lg border"
                            style={{
                              backgroundColor: "var(--bg-surface-subtle)",
                              borderColor: "var(--border-subtle)",
                            }}
                          >
                            <div
                              className="text-[10px] font-sans"
                              style={{ color: "var(--text-muted)" }}
                            >
                              Image Shards ({syncDiagnostics.images.shardCount})
                            </div>
                            <div className="font-semibold text-[var(--text-primary)]">
                              {formatFileSize(
                                syncDiagnostics.images.compressedBytes,
                              )}
                            </div>
                            <div
                              className="text-[10px]"
                              style={{ color: "var(--text-muted)" }}
                            >
                              {syncDiagnostics.images.itemCount} images
                            </div>
                          </div>

                          <div
                            className="p-2 rounded-lg border"
                            style={{
                              backgroundColor: "var(--bg-surface-subtle)",
                              borderColor: "var(--border-subtle)",
                            }}
                          >
                            <div
                              className="text-[10px] font-sans"
                              style={{ color: "var(--text-muted)" }}
                            >
                              AI Shards ({syncDiagnostics.ai.shardCount})
                            </div>
                            <div className="font-semibold text-[var(--text-primary)]">
                              {formatFileSize(
                                syncDiagnostics.ai.compressedBytes,
                              )}
                            </div>
                            <div
                              className="text-[10px]"
                              style={{ color: "var(--text-muted)" }}
                            >
                              {syncDiagnostics.ai.itemCount} chats
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div
                          className="text-[11px]"
                          style={{ color: "var(--text-muted)" }}
                        >
                          Click Refresh to calculate Gist gzip payload size.
                        </div>
                      )}

                      {syncDiagnostics && (
                        <div
                          className="text-[11px] font-mono tabular-nums flex flex-wrap items-center justify-between gap-2 pt-0.5"
                          style={{ color: "var(--text-muted)" }}
                        >
                          <span>
                            Total Gist payload:{" "}
                            <strong className="text-[var(--text-primary)]">
                              {formatFileSize(
                                syncDiagnostics.totalCompressedBytes,
                              )}
                            </strong>{" "}
                            (raw{" "}
                            {formatFileSize(
                              syncDiagnostics.totalUncompressedBytes,
                            )}
                            )
                          </span>
                          <span style={{ color: "var(--accent)" }}>
                            {syncDiagnostics.savingsPercent}% gzip savings
                          </span>
                        </div>
                      )}
                    </div>

                    {syncError && (
                      <div
                        className="p-3 rounded-xl border text-xs"
                        style={{
                          backgroundColor: "var(--bg-surface-subtle)",
                          borderColor: "var(--danger)",
                          color: "var(--danger)",
                        }}
                      >
                        {syncError}
                      </div>
                    )}

                    {/* Legacy Gist Pull Confirmation Preview */}
                    {pullPreview && (
                      <div
                        className="p-4 rounded-xl border space-y-3"
                        style={{
                          backgroundColor: "var(--bg-surface-subtle)",
                          borderColor: "var(--accent)",
                        }}
                      >
                        <div className="text-xs font-semibold">
                          Remote Gist Snapshot Ready{" "}
                          {pullPreview.formatVersion === 3
                            ? "(Delta v3)"
                            : pullPreview.isLegacyV1
                              ? "(Legacy v1)"
                              : "(Compressed v2)"}
                        </div>
                        <div
                          className="text-xs space-y-1"
                          style={{ color: "var(--text-secondary)" }}
                        >
                          <div className="font-mono tabular-nums">
                            Updated:{" "}
                            {new Date(
                              pullPreview.remoteUpdatedAt,
                            ).toLocaleString()}
                            {pullPreview.summary.shardCount > 0
                              ? ` · ${pullPreview.summary.shardCount} shards (${formatFileSize(pullPreview.summary.compressedBytes)})`
                              : ""}
                            {pullPreview.deltaSummary.isDelta
                              ? ` · Fetched ${pullPreview.deltaSummary.downloadedSections}/${pullPreview.deltaSummary.totalSections} sections, ${pullPreview.deltaSummary.downloadedShards}/${pullPreview.deltaSummary.totalShards} shards (${formatFileSize(pullPreview.deltaSummary.downloadedBytes)})`
                              : ""}
                          </div>
                          <div className="font-mono tabular-nums">
                            {pullPreview.summary.entries} entries (
                            {pullPreview.summary.noteBodies} note bodies,{" "}
                            {pullPreview.summary.noteImages} images) ·{" "}
                            {pullPreview.summary.habits} habits ·{" "}
                            {pullPreview.summary.lists} lists (
                            {pullPreview.summary.listItems} items,{" "}
                            {pullPreview.summary.listItemBodies} rich bodies) ·{" "}
                            {pullPreview.summary.aiChats} AI chats (
                            {pullPreview.summary.aiChatBodies} transcripts) ·{" "}
                            {pullPreview.summary.contacts} contacts ·{" "}
                            {pullPreview.summary.financeTransactions}{" "}
                            transactions · {pullPreview.summary.languageItems}{" "}
                            language items · {pullPreview.summary.scratchpads}{" "}
                            pads · {pullPreview.summary.customTabs} tabs
                          </div>
                          {pullPreview.warnings.length > 0 && (
                            <div
                              className="pt-1 text-[11px] space-y-0.5"
                              style={{ color: "var(--warning)" }}
                            >
                              {pullPreview.warnings.map((w, idx) => (
                                <div key={idx}>Warning: {w}</div>
                              ))}
                            </div>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={handleConfirmReplacePull}
                            className="h-8 px-3 rounded-lg text-xs font-semibold"
                            style={{
                              backgroundColor: "var(--accent)",
                              color: "var(--accent-fg)",
                            }}
                          >
                            Replace Local with Gist
                          </button>
                          <button
                            type="button"
                            onClick={() => setPullPreview(null)}
                            className="h-8 px-3 rounded-lg text-xs"
                            style={{ color: "var(--text-muted)" }}
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
              )}

              {/* Local Offline JSON Export / Import */}
              {syncSubTab === "backup" && (
              <div
                className="space-y-2.5"
              >
                <div
                  className="text-xs font-semibold"
                  style={{ color: "var(--text-secondary)" }}
                >
                  Offline Local JSON Backup
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void downloadWorkspaceJson(workspace)}
                    className="h-9 px-3.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-primary)",
                    }}
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export JSON</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="h-9 px-3.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-primary)",
                    }}
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Import JSON</span>
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="application/json"
                    onChange={handleImportJson}
                    className="hidden"
                  />
                </div>
              </div>
              )}

              {/* Hidden fallback trigger for direct modal push */}
              <button
                type="button"
                onClick={handlePush}
                className="hidden"
                aria-hidden="true"
                tabIndex={-1}
              />
            </div>
          )}

          {/* ================= GENERAL / WORKSPACE + PER-VIEW DEFAULTS ================= */}
          {tab === "workspace" && (
            <div className="space-y-5">
              {/* General Sub-Tabs */}
              <div
                className="grid grid-cols-3 gap-1 p-1 rounded-xl border"
                style={{
                  backgroundColor: "var(--bg-surface-subtle)",
                  borderColor: "var(--border-subtle)",
                }}
                role="tablist"
                aria-label="General settings sections"
              >
                {(
                  [
                    {
                      id: "interface",
                      label: "Interface",
                      icon: SlidersHorizontal,
                    },
                    { id: "shortcuts", label: "Shortcuts", icon: Keyboard },
                    { id: "system", label: "System", icon: HardDrive },
                  ] as Array<{
                    id: GeneralSubTab;
                    label: string;
                    icon: React.ComponentType<{ className?: string }>;
                  }>
                ).map((sub) => {
                  const Icon = sub.icon;
                  const active = generalSubTab === sub.id;
                  return (
                    <button
                      key={sub.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setGeneralSubTab(sub.id)}
                      className="h-8 px-2.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
                      style={{
                        backgroundColor: active
                          ? "var(--bg-surface)"
                          : "transparent",
                        color: active
                          ? "var(--accent)"
                          : "var(--text-secondary)",
                        boxShadow: active
                          ? "0 1px 2px rgba(0,0,0,0.06)"
                          : "none",
                      }}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{sub.label}</span>
                    </button>
                  );
                })}
              </div>

              {generalSubTab === "shortcuts" && (
                <ShortcutsSettingsPanel
                  shortcuts={workspace.settings.keyboardShortcuts}
                  onUpdateShortcuts={(next) =>
                    updateSettings({ keyboardShortcuts: next })
                  }
                  onToast={pushToast}
                />
              )}
            </div>
          )}

          {(tab === "workspace" || tab === "views") && (
            <div className="space-y-5">
              {/* Focus View Mode (Views -> Focus) */}
              {tab === "views" && viewsSubTab === "focus" && (
              <>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold">
                    Focus View Mode
                  </div>
                  <div
                    className="text-xs"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Switch between Standard (Anchors + X-Active) and Mark Forster’s paged Autofocus ledger with re-entry logging.
                  </div>
                </div>
                <div
                  className="inline-flex items-center p-1 rounded-xl border shrink-0 self-start sm:self-auto"
                  style={{
                    backgroundColor: "var(--bg-surface-subtle)",
                    borderColor: "var(--border-subtle)",
                  }}
                  role="radiogroup"
                  aria-label="Focus View Mode"
                >
                  {(
                    [
                      { id: "standard" as const, label: "Standard" },
                      { id: "autofocus" as const, label: "Autofocus" },
                    ] as const
                  ).map((opt) => {
                    const selected = focusMode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() => updateSettings({ focusMode: opt.id })}
                        className="h-9 sm:h-7 px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
                        style={{
                          backgroundColor: selected
                            ? "var(--bg-surface)"
                            : "transparent",
                          color: selected
                            ? "var(--text-primary)"
                            : "var(--text-muted)",
                          boxShadow: selected
                            ? "0 1px 2px rgba(0,0,0,0.06)"
                            : "none",
                        }}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Autofocus Page Size */}
              {focusMode === "autofocus" && (
                <div
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-4 border-t"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <div>
                    <div className="text-sm font-semibold">
                      Autofocus Items per Page
                    </div>
                    <div
                      className="text-xs"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Fixed virtual page capacity (10–50 items). Crossing out items leaves them in place so page numbers stay stable.
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        updateSettings({
                          autofocusPageSize: clampAutofocusPageSize(
                            autofocusPageSize - 1,
                          ),
                        })
                      }
                      className="h-11 w-11 sm:h-8 sm:w-8 rounded-lg border font-mono text-sm cursor-pointer"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                      }}
                      aria-label="Decrease Autofocus page size"
                    >
                      -
                    </button>
                    <input
                      type="number"
                      min={10}
                      max={50}
                      value={autofocusPageSize}
                      onChange={(e) => {
                        const n = Number(e.target.value);
                        if (!Number.isNaN(n)) {
                          updateSettings({
                            autofocusPageSize: clampAutofocusPageSize(n),
                          });
                        }
                      }}
                      className="w-14 h-11 sm:h-8 text-center rounded-lg border font-mono tabular-nums text-sm font-bold outline-none"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-primary)",
                      }}
                      aria-label="Autofocus items per page"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        updateSettings({
                          autofocusPageSize: clampAutofocusPageSize(
                            autofocusPageSize + 1,
                          ),
                        })
                      }
                      className="h-11 w-11 sm:h-8 sm:w-8 rounded-lg border font-mono text-sm cursor-pointer"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                      }}
                      aria-label="Increase Autofocus page size"
                    >
                      +
                    </button>
                  </div>
                </div>
              )}

              {/* X-Active Cap */}
              <div
                className="flex items-center justify-between gap-4 pt-4 border-t"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <div>
                  <div className="text-sm font-semibold">
                    X-Active Queue Limit
                  </div>
                  <div
                    className="text-xs"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Maximum unscheduled tasks allowed simultaneously in Standard Focus view.
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      updateSettings({
                        xActiveLimit: Math.max(
                          1,
                          workspace.settings.xActiveLimit - 1,
                        ),
                      })
                    }
                    className="h-11 w-11 sm:h-8 sm:w-8 rounded-lg border font-mono text-sm cursor-pointer"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                    }}
                    aria-label="Decrease limit"
                  >
                    -
                  </button>
                  <span className="w-8 text-center font-mono tabular-nums text-sm font-bold">
                    {workspace.settings.xActiveLimit}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      updateSettings({
                        xActiveLimit: Math.min(
                          10,
                          workspace.settings.xActiveLimit + 1,
                        ),
                      })
                    }
                    className="h-11 w-11 sm:h-8 sm:w-8 rounded-lg border font-mono text-sm cursor-pointer"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                    }}
                    aria-label="Increase limit"
                  >
                    +
                  </button>
                </div>
              </div>

              {/* Focus View Habit Strip Display Mode */}
              <div
                className="space-y-2.5 pt-4 border-t"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-1">
                  <div>
                    <div className="text-sm font-semibold">
                      Habit Strip Display
                    </div>
                    <div
                      className="text-xs"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Choose how habits appear in Focus view (separate from Timeline).
                    </div>
                  </div>
                  <div
                    className="text-[11px]"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {
                      (
                        TIMELINE_HABIT_DISPLAY_MODES.find(
                          (m) =>
                            m.id ===
                            normalizeTimelineHabitDisplayMode(
                              workspace.settings.focusHabitDisplayMode,
                            ),
                        ) ?? TIMELINE_HABIT_DISPLAY_MODES[0]
                      ).description.replace("in Timeline", "in Focus")
                    }
                  </div>
                </div>
                <div
                  className="grid grid-cols-2 sm:grid-cols-3 gap-1 p-1 rounded-xl border w-full"
                  style={{
                    backgroundColor: "var(--bg-surface-subtle)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  {TIMELINE_HABIT_DISPLAY_MODES.map((mode) => {
                    const active =
                      normalizeTimelineHabitDisplayMode(
                        workspace.settings.focusHabitDisplayMode,
                      ) === mode.id;
                    return (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() =>
                          updateSettings({ focusHabitDisplayMode: mode.id })
                        }
                        title={mode.description.replace("in Timeline", "in Focus")}
                        className="min-h-[38px] sm:min-h-0 px-2.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors whitespace-nowrap truncate"
                        style={{
                          backgroundColor: active
                            ? "var(--bg-surface)"
                            : "transparent",
                          color: active
                            ? "var(--text-primary)"
                            : "var(--text-muted)",
                        }}
                      >
                        {mode.label}
                      </button>
                    );
                  })}
                </div>
              </div>
              </>
              )}

              {/* Default Startup View (General -> Interface) */}
              {tab === "workspace" && generalSubTab === "interface" && (
              <div
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div>
                  <div className="text-sm font-semibold">
                    Default Startup View
                  </div>
                  <div
                    className="text-xs"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Choose which workspace module opens automatically on launch.
                  </div>
                </div>
                <select
                  value={defaultView}
                  onChange={(e) =>
                    updateSettings({ defaultView: e.target.value as ViewId })
                  }
                  className="h-11 sm:h-9 w-full sm:w-auto px-3 rounded-xl border text-xs font-medium outline-none cursor-pointer self-start sm:self-auto"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }}
                >
                  {STARTUP_VIEW_OPTIONS.map((v) => {
                    const isHidden = resolvedNav.hiddenSet.has(v.id);
                    return (
                      <option key={v.id} value={v.id}>
                        {v.label}
                        {isHidden ? " (Hidden)" : ""}
                      </option>
                    );
                  })}
                </select>
              </div>
              )}

              {/* Timeline Display Mode (Views -> Timeline) */}
              {tab === "views" && viewsSubTab === "timeline" && (
              <>
              <div
                className="flex flex-col gap-3"
              >
                <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1">
                  <div>
                    <div className="flex items-center gap-2">
                      <div className="text-sm font-semibold">
                        Timeline Display Mode
                      </div>
                      <span
                        className="text-[10px] font-mono px-1.5 py-0.5 rounded"
                        style={{
                          backgroundColor: "var(--bg-surface-subtle)",
                          color: "var(--text-muted)",
                        }}
                      >
                        Local · not synced
                      </span>
                    </div>
                    <div
                      className="text-xs"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Choose row layout and density in Timeline view (saved per
                      device; also in Timeline D/C → Display).
                    </div>
                  </div>
                  <div
                    className="text-[11px]"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {
                      (
                        TIMELINE_DISPLAY_MODES.find(
                          (m) =>
                            m.id ===
                            normalizeTimelineDisplayMode(
                              timelineLocalPrefs.displayMode,
                            ),
                        ) ?? TIMELINE_DISPLAY_MODES[0]
                      ).description
                    }
                  </div>
                </div>
                <div
                  className="grid grid-cols-2 sm:grid-cols-4 gap-1 p-1 rounded-xl border w-full"
                  style={{
                    backgroundColor: "var(--bg-surface-subtle)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  {TIMELINE_DISPLAY_MODES.map((mode) => {
                    const active =
                      normalizeTimelineDisplayMode(
                        timelineLocalPrefs.displayMode,
                      ) === mode.id;
                    return (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() =>
                          updateTimelineLocalPrefs({ displayMode: mode.id })
                        }
                        title={mode.description}
                        className="min-h-[38px] sm:min-h-0 px-2.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors"
                        style={{
                          backgroundColor: active
                            ? "var(--bg-surface)"
                            : "transparent",
                          color: active
                            ? "var(--text-primary)"
                            : "var(--text-muted)",
                        }}
                      >
                        {mode.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Timeline Habit Display Mode */}
              <div
                className="flex flex-col gap-3 pt-4 border-t"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1">
                  <div>
                    <div className="text-sm font-semibold">
                      Timeline Habit Display Mode
                    </div>
                    <div
                      className="text-xs"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Choose how habits appear at the top of Timeline view
                      (saved per device).
                    </div>
                  </div>
                  <div
                    className="text-[11px]"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {
                      (
                        TIMELINE_HABIT_DISPLAY_MODES.find(
                          (m) =>
                            m.id ===
                            normalizeTimelineHabitDisplayMode(
                              timelineLocalPrefs.habitDisplayMode,
                            ),
                        ) ?? TIMELINE_HABIT_DISPLAY_MODES[0]
                      ).description
                    }
                  </div>
                </div>
                <div
                  className="grid grid-cols-2 sm:grid-cols-3 gap-1 p-1 rounded-xl border w-full"
                  style={{
                    backgroundColor: "var(--bg-surface-subtle)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  {TIMELINE_HABIT_DISPLAY_MODES.map((mode) => {
                    const active =
                      normalizeTimelineHabitDisplayMode(
                        timelineLocalPrefs.habitDisplayMode,
                      ) === mode.id;
                    return (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() =>
                          updateTimelineLocalPrefs({
                            habitDisplayMode: mode.id,
                          })
                        }
                        title={mode.description}
                        className="min-h-[38px] sm:min-h-0 px-2.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors whitespace-nowrap truncate"
                        style={{
                          backgroundColor: active
                            ? "var(--bg-surface)"
                            : "transparent",
                          color: active
                            ? "var(--text-primary)"
                            : "var(--text-muted)",
                        }}
                      >
                        {mode.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Default Timeline Composer Type */}
              <div
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-4 border-t"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <div>
                  <div className="text-sm font-semibold">
                    Default Timeline Entry Type
                  </div>
                  <div
                    className="text-xs"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Pre-selected type when capturing items in Timeline view.
                  </div>
                </div>
                <div
                  className="grid grid-cols-3 sm:inline-flex sm:flex-wrap items-center gap-1 p-1 rounded-lg border w-full sm:w-auto"
                  style={{
                    backgroundColor: "var(--bg-surface-subtle)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  {TIMELINE_DEFAULT_TYPES.map((item) => {
                    const active = defaultTimelineType === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() =>
                          updateSettings({ defaultTimelineType: item.id })
                        }
                        className="min-h-[40px] sm:min-h-0 px-2.5 py-1.5 sm:py-1 rounded-md text-xs font-medium cursor-pointer"
                        style={{
                          backgroundColor: active
                            ? "var(--bg-surface)"
                            : "transparent",
                          color: active
                            ? "var(--text-primary)"
                            : "var(--text-muted)",
                        }}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Timeline Entry Content Length */}
              <div
                className="flex flex-col gap-3 pt-4 border-t"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <div>
                  <div className="text-sm font-semibold">
                    Timeline Entry Content
                  </div>
                  <div
                    className="text-xs"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Control how much entry body or preview text is shown on the
                    Timeline, or hide it completely (saved per device).
                  </div>
                </div>
                <div
                  className="grid grid-cols-3 sm:inline-flex sm:flex-wrap items-center gap-1 p-1 rounded-lg border w-full sm:w-auto self-start"
                  style={{
                    backgroundColor: "var(--bg-surface-subtle)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  {TIMELINE_CONTENT_LENGTH_OPTIONS.map((opt) => {
                    const active = timelineContentLength === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          updateTimelineLocalPrefs({ contentLength: opt.id })
                        }
                        className="min-h-[40px] sm:min-h-0 px-2.5 py-1.5 sm:py-1 rounded-md text-xs font-medium cursor-pointer"
                        style={{
                          backgroundColor: active
                            ? "var(--bg-surface)"
                            : "transparent",
                          color: active
                            ? "var(--text-primary)"
                            : "var(--text-muted)",
                        }}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Timeline Task Checklist */}
              <div
                className="flex flex-col gap-3 pt-4 border-t"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold">
                      Timeline Task Checklist
                    </div>
                    <div
                      className="text-xs"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Show interactive task checklist items below the entry body
                      on the Timeline (saved per device).
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={timelineLocalPrefs.showTaskChecklist}
                    aria-label="Toggle Timeline Task Checklist"
                    onClick={() =>
                      updateTimelineLocalPrefs({
                        showTaskChecklist: !timelineLocalPrefs.showTaskChecklist,
                      })
                    }
                    className="relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer"
                    style={{
                      backgroundColor: timelineLocalPrefs.showTaskChecklist
                        ? "var(--accent)"
                        : "var(--border-strong)",
                    }}
                  >
                    <span
                      className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${
                        timelineLocalPrefs.showTaskChecklist
                          ? "translate-x-6"
                          : "translate-x-1"
                      }`}
                    />
                  </button>
                </div>
                {timelineLocalPrefs.showTaskChecklist && (
                  <div
                    className="grid grid-cols-3 sm:inline-flex items-center gap-1 p-1 rounded-lg border w-full sm:w-auto self-start"
                    style={{
                      backgroundColor: "var(--bg-surface-subtle)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    {(
                      [
                        { id: "capped", label: "Capped (3)" },
                        { id: "expanded", label: "Show All" },
                        { id: "badge", label: "Badge Only" },
                      ] as const
                    ).map((opt) => {
                      const active =
                        timelineLocalPrefs.checklistDisplayMode === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            updateTimelineLocalPrefs({
                              checklistDisplayMode: opt.id,
                            })
                          }
                          className="min-h-[40px] sm:min-h-0 px-2.5 py-1.5 sm:py-1 rounded-md text-xs font-medium cursor-pointer whitespace-nowrap"
                          style={{
                            backgroundColor: active
                              ? "var(--bg-surface)"
                              : "transparent",
                            color: active
                              ? "var(--text-primary)"
                              : "var(--text-muted)",
                          }}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Log Entry Timestamps Mode */}
              <div
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-4 border-t"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <div>
                  <div className="flex items-center gap-2">
                    <div className="text-sm font-semibold">
                      Log Entry Timestamps
                    </div>
                    <span
                      className="text-[10px] font-mono px-1.5 py-0.5 rounded"
                      style={{
                        backgroundColor: "var(--accent-soft)",
                        color: "var(--accent)",
                      }}
                    >
                      Synced
                    </span>
                  </div>
                  <div
                    className="text-xs"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Choose whether Log entries only track Created At, or also
                    allow Scheduled and Completed timestamps. Also editable in
                    Timeline D/C → Controls.
                  </div>
                </div>
                <div
                  className="grid grid-cols-2 sm:inline-flex sm:flex-wrap items-center gap-1 p-1 rounded-lg border w-full sm:w-auto shrink-0"
                  style={{
                    backgroundColor: "var(--bg-surface-subtle)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  {LOG_TIMESTAMP_MODE_OPTIONS.map((opt) => {
                    const active = logTimestampMode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          updateSettings({ logTimestampMode: opt.id })
                        }
                        className="min-h-[40px] sm:min-h-0 px-2.5 py-1.5 sm:py-1 rounded-md text-xs font-medium cursor-pointer whitespace-nowrap"
                        style={{
                          backgroundColor: active
                            ? "var(--bg-surface)"
                            : "transparent",
                          color: active
                            ? "var(--text-primary)"
                            : "var(--text-muted)",
                        }}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Timeline Parser & Completion Rules (synced) */}
              <div
                className="flex flex-col gap-3 pt-4 border-t"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <div>
                  <div className="flex items-center gap-2">
                    <div className="text-sm font-semibold">
                      Timeline Parser &amp; Completion Rules
                    </div>
                    <span
                      className="text-[10px] font-mono px-1.5 py-0.5 rounded"
                      style={{
                        backgroundColor: "var(--accent-soft)",
                        color: "var(--accent)",
                      }}
                    >
                      Synced
                    </span>
                  </div>
                  <div
                    className="text-xs"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Configure how Timeline parses dates, durations, done
                    shorthand, and Created Time (also in Timeline D/C →
                    Controls).
                  </div>
                </div>
                <ParserRulesPanel
                  scope="timeline"
                  compact={false}
                  rules={resolveTimelineParserRules(
                    workspace.settings.timelineParserRules,
                  )}
                  onChange={(patch) =>
                    updateSettings({
                      timelineParserRules: {
                        ...resolveTimelineParserRules(
                          workspace.settings.timelineParserRules,
                        ),
                        ...patch,
                      },
                    })
                  }
                  onReset={() =>
                    updateSettings({
                      timelineParserRules: { ...DEFAULT_TIMELINE_PARSER_RULES },
                    })
                  }
                />
              </div>
              </>
              )}

              {/* Show Sidebar Item Counts (General -> Interface) */}
              {tab === "workspace" && generalSubTab === "interface" && (
              <>
              {/* Search Experience (Dedicated View vs Classic Modal) */}
              <div
                className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <div className="min-w-0">
                  <div className="text-sm font-semibold">
                    Search Experience
                  </div>
                  <div
                    className="text-xs"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Choose whether Search appears as a dedicated view tab or
                    opens the classic quick modal (and what Ctrl+Shift+F opens).
                  </div>
                </div>
                <div
                  role="radiogroup"
                  aria-label="Search experience mode"
                  className="inline-flex p-0.5 rounded-lg border shrink-0"
                  style={{
                    backgroundColor: "var(--bg-surface-subtle)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  {(
                    [
                      { id: "view", label: "Dedicated View" },
                      { id: "modal", label: "Classic Modal" },
                    ] as const
                  ).map((opt) => {
                    const currentMode =
                      workspace.settings.searchPresentationMode ?? "view";
                    const active = currentMode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() =>
                          updateSettings({ searchPresentationMode: opt.id })
                        }
                        className="h-7 px-2.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors cursor-pointer"
                        style={{
                          backgroundColor: active
                            ? "var(--bg-elevated)"
                            : "transparent",
                          color: active
                            ? "var(--text-primary)"
                            : "var(--text-muted)",
                        }}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div
                className="flex items-center justify-between gap-4 pt-4 border-t"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <div>
                  <div className="text-sm font-semibold">
                    Sidebar Navigation Counts
                  </div>
                  <div
                    className="text-xs"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Display item badges next to views in the sidebar and More
                    menu.
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={showNavCounts}
                  onClick={() =>
                    updateSettings({ showNavCounts: !showNavCounts })
                  }
                  className="h-6 w-11 rounded-full p-0.5 transition-colors flex items-center shrink-0"
                  style={{
                    backgroundColor: showNavCounts
                      ? "var(--accent)"
                      : "var(--border-strong)",
                    justifyContent: showNavCounts ? "flex-end" : "flex-start",
                  }}
                >
                  <span className="w-5 h-5 rounded-full bg-white shadow-xs" />
                </button>
              </div>

              {/* Mobile-Only Navigation Mode (Local Device Only) */}
              <div
                className="lg:hidden flex items-center justify-between gap-4 pt-4 border-t"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <div className="min-w-0">
                  <div className="text-sm font-semibold">
                    Mobile Navigation
                  </div>
                  <div
                    className="text-xs"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Choose between the bottom tab bar or a slide-out navigation
                    drawer. Stored on this device only.
                  </div>
                </div>
                <div
                  role="radiogroup"
                  aria-label="Mobile navigation mode"
                  className="inline-flex p-0.5 rounded-lg border shrink-0"
                  style={{
                    backgroundColor: "var(--bg-surface-subtle)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  {(
                    [
                      { id: "bottom-bar", label: "Bottom bar" },
                      { id: "top-drawer", label: "Top drawer" },
                    ] as const
                  ).map((opt) => {
                    const active = mobileNavMode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => {
                          const next = saveMobileNavMode(opt.id);
                          setMobileNavMode(next);
                        }}
                        className="h-7 px-2.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors cursor-pointer"
                        style={{
                          backgroundColor: active
                            ? "var(--bg-elevated)"
                            : "transparent",
                          color: active
                            ? "var(--text-primary)"
                            : "var(--text-muted)",
                        }}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Mobile-Only Top Header Visibility (Local Device Only) */}
              <div
                className="lg:hidden flex items-center justify-between gap-4 pt-4 border-t"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <div>
                  <div className="text-sm font-semibold">
                    Mobile Top Header
                  </div>
                  <div
                    className="text-xs"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Show the Kanso logo, quick sync, and settings bar at the top
                    on mobile. In Top drawer mode, the menu button moves into
                    this bar. Stored on this device only.
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={showMobileHeader}
                  onClick={() => {
                    const next = saveShowMobileHeader(!showMobileHeader);
                    setShowMobileHeader(next);
                  }}
                  className="h-6 w-11 rounded-full p-0.5 transition-colors flex items-center shrink-0 cursor-pointer"
                  style={{
                    backgroundColor: showMobileHeader
                      ? "var(--accent)"
                      : "var(--border-strong)",
                    justifyContent: showMobileHeader ? "flex-end" : "flex-start",
                  }}
                >
                  <span className="w-5 h-5 rounded-full bg-white shadow-xs" />
                </button>
              </div>
              </>
              )}

              {/* Default Note Timeline Sync (Views -> Notes & Events) */}
              {tab === "views" && viewsSubTab === "notes" && (
              <div
                className="flex items-center justify-between gap-4"
              >
                <div>
                  <div className="text-sm font-semibold">
                    Auto-Sync New Notes to Timeline
                  </div>
                  <div
                    className="text-xs"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Show newly created notes on the daily Timeline spine by
                    default.
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={defaultNoteTimelineSync}
                  onClick={() =>
                    updateSettings({
                      defaultNoteTimelineSync: !defaultNoteTimelineSync,
                    })
                  }
                  className="h-6 w-11 rounded-full p-0.5 transition-colors flex items-center shrink-0"
                  style={{
                    backgroundColor: defaultNoteTimelineSync
                      ? "var(--accent)"
                      : "var(--border-strong)",
                    justifyContent: defaultNoteTimelineSync
                      ? "flex-end"
                      : "flex-start",
                  }}
                >
                  <span className="w-5 h-5 rounded-full bg-white shadow-xs" />
                </button>
              </div>
              )}

              {/* Show Completed Habits on Timeline (Views -> Timeline) */}
              {tab === "views" && viewsSubTab === "timeline" && (
              <div
                className="flex items-center justify-between gap-4 pt-4 border-t"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <div>
                  <div className="text-sm font-semibold">
                    Show Completed Habits on Timeline
                  </div>
                  <div
                    className="text-xs"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Log completed habits on the daily Timeline at their
                    completed time without creating duplicates when toggled.
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={showCompletedHabitsOnTimeline}
                  onClick={() =>
                    updateSettings({
                      showCompletedHabitsOnTimeline:
                        !showCompletedHabitsOnTimeline,
                    })
                  }
                  className="h-6 w-11 rounded-full p-0.5 transition-colors flex items-center shrink-0 cursor-pointer"
                  style={{
                    backgroundColor: showCompletedHabitsOnTimeline
                      ? "var(--accent)"
                      : "var(--border-strong)",
                    justifyContent: showCompletedHabitsOnTimeline
                      ? "flex-end"
                      : "flex-start",
                  }}
                >
                  <span className="w-5 h-5 rounded-full bg-white shadow-xs" />
                </button>
              </div>
              )}

              {/* New Event Composer UI Style (Views -> Notes & Events) */}
              {tab === "views" && viewsSubTab === "notes" && (
              <div
                className="space-y-3 pt-4 border-t"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <div>
                  <div className="text-sm font-semibold">
                    New Event Composer Style
                  </div>
                  <div
                    className="text-xs mt-0.5"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Choose how the + New Event composer opens on Desktop and
                    Mobile.
                  </div>
                </div>
                <EventComposerStylePicker
                  prefs={eventComposerPrefs}
                  onChangePrefs={(next) => {
                    const saved = saveEventComposerPrefs(next);
                    setEventComposerPrefs(saved);
                    pushToast("Updated New Event UI style", "success");
                  }}
                />
              </div>
              )}

              {/* New List Item Composer UI Style (Views -> Notes & Events) */}
              {tab === "views" && viewsSubTab === "notes" && (
              <div
                className="space-y-3 pt-4 border-t"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <div>
                  <div className="text-sm font-semibold">
                    New List Item Composer Style
                  </div>
                  <div
                    className="text-xs mt-0.5"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Choose how + New Item opens in Lists View on Desktop and
                    Mobile.
                  </div>
                </div>
                <ListItemComposerStylePicker
                  prefs={listItemComposerPrefs}
                  onChangePrefs={(next) => {
                    const saved = saveListItemComposerPrefs(next);
                    setListItemComposerPrefs(saved);
                    pushToast("Updated New List Item UI style", "success");
                  }}
                />
              </div>
              )}

              {/* System Sub-Tab: Android Storage Preferences + Workspace Data / Reset */}
              {tab === "workspace" && generalSubTab === "system" && (
              <>
              {/* Android Capacitor-only Library & Audio File Storage Preferences */}
              {isAndroidApp && (
                <>
                  <div
                    className="flex flex-col gap-3 pt-4 border-t"
                    style={{ borderColor: "var(--border-subtle)" }}
                  >
                    <div>
                      <div className="text-sm font-semibold">
                        Android E-Book Storage Mode
                      </div>
                      <div
                        className="text-xs mt-0.5"
                        style={{ color: "var(--text-muted)" }}
                      >
                        Choose whether imported e-books read directly from device
                        storage (0 B in app) or copy into app storage.
                        {androidLinkedFolderCount > 0
                          ? ` · ${androidLinkedFolderCount} linked folder${androidLinkedFolderCount === 1 ? "" : "s"}`
                          : ""}
                      </div>
                    </div>
                    <div
                      className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg border self-start"
                      style={{
                        backgroundColor: "var(--bg-surface-subtle)",
                        borderColor: "var(--border-subtle)",
                      }}
                    >
                      {(
                        [
                          { id: "ask", label: "Ask every time" },
                          { id: "always-link", label: "Always Link" },
                          { id: "always-copy", label: "Always Copy" },
                        ] as const
                      ).map((opt) => {
                        const active = androidImportMode === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => {
                              setAndroidImportMode(opt.id);
                              setAndroidImportModeState(opt.id);
                            }}
                            className="px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer"
                            style={{
                              backgroundColor: active
                                ? "var(--bg-surface)"
                                : "transparent",
                              color: active
                                ? "var(--text-primary)"
                                : "var(--text-muted)",
                            }}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div
                    className="flex flex-col gap-3 pt-4 border-t"
                    style={{ borderColor: "var(--border-subtle)" }}
                  >
                    <div>
                      <div className="text-sm font-semibold">
                        Android Audio Storage Mode
                      </div>
                      <div
                        className="text-xs mt-0.5"
                        style={{ color: "var(--text-muted)" }}
                      >
                        Choose whether imported audio files stream directly from
                        device storage or copy into app storage.
                        {androidAudioLinkedFolderCount > 0
                          ? ` · ${androidAudioLinkedFolderCount} linked folder${androidAudioLinkedFolderCount === 1 ? "" : "s"}`
                          : ""}
                      </div>
                    </div>
                    <div
                      className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg border self-start"
                      style={{
                        backgroundColor: "var(--bg-surface-subtle)",
                        borderColor: "var(--border-subtle)",
                      }}
                    >
                      {(
                        [
                          { id: "ask", label: "Ask every time" },
                          { id: "always-link", label: "Always Link" },
                          { id: "always-copy", label: "Always Copy" },
                        ] as const
                      ).map((opt) => {
                        const active = androidAudioImportMode === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => {
                              setAudioAndroidImportMode(opt.id);
                              setAndroidAudioImportModeState(opt.id);
                            }}
                            className="px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer"
                            style={{
                              backgroundColor: active
                                ? "var(--bg-surface)"
                                : "transparent",
                              color: active
                                ? "var(--text-primary)"
                                : "var(--text-muted)",
                            }}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div
                    className="flex flex-col gap-3 pt-4 border-t"
                    style={{ borderColor: "var(--border-subtle)" }}
                  >
                    <div>
                      <div className="text-sm font-semibold">
                        Android Background & Overnight Playback
                      </div>
                      <div
                        className="text-xs mt-0.5"
                        style={{ color: "var(--text-muted)" }}
                      >
                        Device-local optimizations to reduce overnight heat and
                        battery drain while keeping audio playback running.
                      </div>
                    </div>

                    <div className="space-y-2">
                      {(
                        [
                          {
                            key: "mobileStreamerAudioOnly" as const,
                            label: "Default Mobile Streamer to Audio-Only",
                            desc: "Open Streamer YouTube slots in Audio-Only thumbnail mode on phones/tablets to stop battery drain and overheating.",
                          },
                          {
                            key: "manualLowPower" as const,
                            label: "Manual Low-Power Mode (Streamer)",
                            desc: "Hide YouTube video frames on Streamer cards and show static thumbnails even while unlocked.",
                          },
                          {
                            key: "autoLowPowerOnLock" as const,
                            label: "Auto Low-Power on Screen Lock",
                            desc: "Automatically hide Streamer video frames and lower stream quality when the phone locks.",
                          },
                          {
                            key: "throttleBackgroundUi" as const,
                            label: "Throttle Background UI Updates",
                            desc: "Pause animations and throttle progress ticks to every 30s while the screen is off, syncing on unlock.",
                          },
                          {
                            key: "showOvernightNotice" as const,
                            label: "Show Overnight Pause Notice",
                            desc: "Display a banner with the exact pause time and reason if a Sleep Timer or safeguard stops playback.",
                          },
                        ] as const
                      ).map((item) => {
                        const checked = androidPowerPrefs[item.key];
                        return (
                          <button
                            key={item.key}
                            type="button"
                            role="switch"
                            aria-checked={checked}
                            onClick={() =>
                              updateAndroidPowerPrefs({
                                [item.key]: !checked,
                              })
                            }
                            className="w-full min-h-[44px] p-3 rounded-xl border flex items-center justify-between gap-3 text-left transition-colors cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                            style={{
                              backgroundColor: "var(--bg-surface)",
                              borderColor: checked
                                ? "var(--accent)"
                                : "var(--border-subtle)",
                            }}
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-semibold">
                                {item.label}
                              </div>
                              <div
                                className="text-[11px] mt-0.5 leading-snug"
                                style={{ color: "var(--text-muted)" }}
                              >
                                {item.desc}
                              </div>
                            </div>
                            <span
                              aria-hidden="true"
                              className="w-9 h-5 rounded-full p-0.5 transition-colors shrink-0 flex items-center"
                              style={{
                                backgroundColor: checked
                                  ? "var(--accent)"
                                  : "var(--border-strong)",
                                justifyContent: checked
                                  ? "flex-end"
                                  : "flex-start",
                              }}
                            >
                              <span
                                className="w-4 h-4 rounded-full shadow-xs"
                                style={{ backgroundColor: "#ffffff" }}
                              />
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}

              {/* Sample Data & Reset */}
              <div
                className="pt-4 border-t space-y-3"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <div>
                  <div className="text-sm font-semibold">Workspace Data</div>
                  <div
                    className="text-xs mt-0.5"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Clear preloaded sample entries to start fresh, or restore
                    sample data anytime.
                  </div>
                </div>

                {/* One-click Cleanup for Old Missing Book Cards */}
                <div
                  className="p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor:
                      orphanedMissingBookIds.length > 0
                        ? "var(--accent)"
                        : "var(--border-subtle)",
                  }}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold">
                      Old Missing Book Cards
                    </div>
                    <div
                      className="text-[11px] mt-0.5"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {orphanedMissingBookIds.length > 0
                        ? `${orphanedMissingBookIds.length} ${orphanedMissingBookIds.length === 1 ? "book card has" : "book cards have"} no local file on this device (from earlier cross-device sync).`
                        : "All local Library book cards have valid files or device links."}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={
                      orphanedMissingBookIds.length === 0 ||
                      cleaningMissingBooks
                    }
                    onClick={() => void handleCleanUpMissingBookCards()}
                    className="h-8 px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 shrink-0 disabled:opacity-45 cursor-pointer"
                    style={{
                      backgroundColor: "var(--bg-surface-subtle)",
                      borderColor:
                        orphanedMissingBookIds.length > 0
                          ? "var(--danger)"
                          : "var(--border-subtle)",
                      color:
                        orphanedMissingBookIds.length > 0
                          ? "var(--danger)"
                          : "var(--text-muted)",
                    }}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>
                      {cleaningMissingBooks
                        ? "Cleaning…"
                        : orphanedMissingBookIds.length > 0
                          ? `Clean Up Missing Cards (${orphanedMissingBookIds.length})`
                          : "No Missing Cards"}
                    </span>
                  </button>
                </div>

                {/* One-click Cleanup for Missing Audio Track Cards */}
                <div
                  className="p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor:
                      orphanedMissingAudioIds.length > 0
                        ? "var(--accent)"
                        : "var(--border-subtle)",
                  }}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold">
                      Missing Audio Track Cards
                    </div>
                    <div
                      className="text-[11px] mt-0.5"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {orphanedMissingAudioIds.length > 0
                        ? `${orphanedMissingAudioIds.length} ${orphanedMissingAudioIds.length === 1 ? "audio track has" : "audio tracks have"} no readable file or device link.`
                        : "All local Audio track cards have valid files or device links."}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={
                      orphanedMissingAudioIds.length === 0 ||
                      cleaningMissingAudio
                    }
                    onClick={() => void handleCleanUpMissingAudioCards()}
                    className="h-8 px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 shrink-0 disabled:opacity-45 cursor-pointer"
                    style={{
                      backgroundColor: "var(--bg-surface-subtle)",
                      borderColor:
                        orphanedMissingAudioIds.length > 0
                          ? "var(--danger)"
                          : "var(--border-subtle)",
                      color:
                        orphanedMissingAudioIds.length > 0
                          ? "var(--danger)"
                          : "var(--text-muted)",
                    }}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>
                      {cleaningMissingAudio
                        ? "Cleaning…"
                        : orphanedMissingAudioIds.length > 0
                          ? `Clean Up Audio (${orphanedMissingAudioIds.length})`
                          : "No Missing Audio"}
                    </span>
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  {!confirmClear ? (
                    <button
                      type="button"
                      onClick={() => setConfirmClear(true)}
                      className="h-9 px-3.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--danger)",
                        color: "var(--danger)",
                      }}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Clear Sample / All Data</span>
                    </button>
                  ) : (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          clearWorkspaceData();
                          setConfirmClear(false);
                        }}
                        className="h-9 px-3.5 rounded-lg text-xs font-semibold text-white"
                        style={{ backgroundColor: "var(--danger)" }}
                      >
                        Confirm Clear Everything
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmClear(false)}
                        className="h-9 px-3 rounded-lg border text-xs"
                        style={{
                          backgroundColor: "var(--bg-surface)",
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-secondary)",
                        }}
                      >
                        Cancel
                      </button>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      restoreSampleData();
                      setConfirmClear(false);
                    }}
                    className="h-9 px-3.5 rounded-lg border text-xs font-medium"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-secondary)",
                    }}
                  >
                    Restore Sample Data
                  </button>
                </div>
              </div>
              </>
              )}
            </div>
          )}

          {/* ================= STORAGE TAB ================= */}
          {tab === "storage" && (
            <StorageSettingsPanel
              workspace={workspace}
              storageMode={storageMode}
              storageLoading={storageLoading}
              storageBusyKey={storageBusyKey}
              confirmActionKey={confirmActionKey}
              setConfirmActionKey={setConfirmActionKey}
              quota={quota}
              quotaPct={quotaPct}
              lsBudgetPct={lsBudgetPct}
              workspaceJsonBytes={workspaceJsonBytes}
              totalLocalStorageBytes={totalLocalStorageBytes}
              totalIndexedDbBytes={totalIndexedDbBytes}
              totalAudioIndexedDbBytes={totalAudioIndexedDbBytes}
              idbBreakdown={idbBreakdown}
              localKeys={localKeys}
              auditEntries={auditEntries}
              audioAuditEntries={audioAuditEntries}
              orphanBlobs={orphanBlobs}
              orphanBytes={orphanBytes}
              audioOrphanBlobs={audioOrphanBlobs}
              audioOrphanBytes={audioOrphanBytes}
              orphanBookCoverCount={orphanBookCoverIds.length}
              orphanAudioCoverCount={orphanAudioCoverIds.length}
              bookMap={bookMap}
              audioTrackMap={audioTrackMap}
              domainMetrics={domainMetrics}
              orphanedMissingBookIds={orphanedMissingBookIds}
              orphanedMissingAudioIds={orphanedMissingAudioIds}
              cleaningMissingBooks={cleaningMissingBooks}
              cleaningMissingAudio={cleaningMissingAudio}
              onRefreshAudit={refreshStorageAudit}
              onRequestPersistence={handleRequestPersistence}
              onBackupWorkspaceJson={handleBackupWorkspaceJson}
              onExportLibraryZip={handleExportInAppLibraryZip}
              onExportAudioZip={handleExportInAppAudioZip}
              onCleanBookOrphans={handleCleanOrphans}
              onCleanAudioOrphans={handleCleanAudioOrphans}
              onCleanCoverOrphans={handleCleanCoverOrphans}
              onDeleteBookOrBlob={handleDeleteStoredBookOrBlob}
              onDeleteAudioOrBlob={handleDeleteStoredAudioOrBlob}
              onClearAllBookFiles={handleClearAllBookFiles}
              onClearAllAudioFiles={handleClearAllAudioFiles}
              onCleanUpMissingBookCards={handleCleanUpMissingBookCards}
              onCleanUpMissingAudioCards={handleCleanUpMissingAudioCards}
              onRemoveLocalStorageKey={handleRemoveLocalStorageKey}
              onClearViewPreferences={handleClearViewPreferences}
              onPurgeDoneTasks={() => {
                purgeWorkspaceSection(
                  `Purged ${domainMetrics.completedTasks} completed tasks`,
                  (prev) => ({
                    ...prev,
                    entries: prev.entries.filter(
                      (e) => !(e.type === "task" && e.completed),
                    ),
                  }),
                );
              }}
              onPurgeArchivedNotes={() => {
                purgeWorkspaceSection(
                  `Purged ${domainMetrics.archivedNotes} archived notes`,
                  (prev) => ({
                    ...prev,
                    entries: prev.entries.filter(
                      (e) =>
                        !(
                          e.type === "note" &&
                          (e.archived || e.noteStatus === "archived")
                        ),
                    ),
                  }),
                );
              }}
              onPurgeAllEntries={() => {
                purgeWorkspaceSection("Cleared all entries", (prev) => ({
                  ...prev,
                  entries: [],
                  habitLogs: [],
                }));
              }}
              onPurgeFocus={() => {
                purgeWorkspaceSection(
                  "Cleared scratchpads & custom focus tabs",
                  (prev) => ({
                    ...prev,
                    scratchpads: [],
                    customTabs: [],
                    entries: prev.entries.filter(
                      (e) => e.source !== "custom-tab",
                    ),
                  }),
                );
              }}
              onPurgeHabits={() => {
                purgeWorkspaceSection(
                  "Cleared habits and habit logs",
                  (prev) => ({
                    ...prev,
                    habits: [],
                    habitLogs: [],
                    entries: prev.entries.filter((e) => !e.habitId),
                  }),
                );
              }}
              onPurgeLists={() => {
                purgeWorkspaceSection(
                  "Cleared all lists & items",
                  (prev) => ({
                    ...prev,
                    lists: [],
                    listItems: [],
                    entries: prev.entries.map((e) => ({
                      ...e,
                      listIds: [],
                    })),
                  }),
                );
              }}
              onPurgeStreamer={() => {
                purgeWorkspaceSection(
                  "Cleared Streamer vault & playlists",
                  (prev) => ({
                    ...prev,
                    streams: [],
                    streamFolders: [],
                    streamChannels: {},
                    streamTopicIcons: {},
                    streamPresets: [],
                    streamPlaylistFolders: [],
                    streamerState: {
                      ...prev.streamerState,
                      activeSlots: [],
                      activeStreamIds: [],
                      spotlightStreamId: null,
                      activePresetId: null,
                      openPresetIds: [],
                      activeTabKey: "scratch",
                      scratchTabOpen: false,
                    },
                  }),
                );
              }}
              onPurgeLibraryAll={() => {
                void (async () => {
                  await libraryDb.clearBookFiles();
                  await libraryDb.replaceAllAnnotations([], []);
                  await bookCoverDb.clearAllCovers();
                  pruneMissingBookVoicePreferences(new Set());
                  purgeWorkspaceSection(
                    "Cleared Library books, covers, annotations & files",
                    (prev) => ({
                      ...prev,
                      books: [],
                      libraryFolders: [],
                      libraryCategories: [],
                      libraryViewFolders: [],
                      bookBookmarks: [],
                      bookHighlights: [],
                    }),
                  );
                  await refreshStorageAudit();
                })();
              }}
              onPurgeAudioAll={() => {
                void (async () => {
                  await audioDb.clearAllAudioFiles();
                  await audioCoverDb.clearAllCovers();
                  purgeWorkspaceSection(
                    "Cleared Audio tracks, covers, playlists, presets & files",
                    (prev) => ({
                      ...prev,
                      audioTracks: [],
                      audioFolders: [],
                      audioPlaylists: [],
                      audioMixPresets: [],
                      audioState: {
                        ...(prev.audioState ?? DEFAULT_AUDIO_STATE),
                        activeSlots: [],
                        primaryTrackId: null,
                        queueTrackIds: [],
                        activePresetId: null,
                      },
                    }),
                  );
                  await refreshStorageAudit();
                })();
              }}
              onPurgeContacts={() => {
                purgeWorkspaceSection(
                  "Cleared Contacts & relationship circles",
                  (prev) => ({
                    ...prev,
                    contacts: [],
                    entries: prev.entries.filter(
                      (e) => !e.id.startsWith("bday-"),
                    ),
                  }),
                );
              }}
              onPurgeFinance={() => {
                purgeWorkspaceSection(
                  "Cleared Finance transactions, accounts & subscriptions",
                  (prev) => ({
                    ...prev,
                    financeAccounts: [],
                    financeTransactions: [],
                    financeSubscriptions: [],
                  }),
                );
              }}
              onPurgeLanguages={() => {
                purgeWorkspaceSection(
                  "Cleared Languages profiles, decks & items",
                  (prev) => ({
                    ...prev,
                    languages: [],
                    languageDecks: [],
                    languageItems: [],
                    languageDailyStats: [],
                    languageActiveId: null,
                  }),
                );
              }}
              onPurgeDossier={() => {
                purgeWorkspaceSection(
                  "Cleared Dossier Bio & Resumes",
                  (prev) => ({
                    ...prev,
                    dossierFolders: [],
                    dossierResumes: [],
                    dossierBio: {
                      headers: [],
                      summaries: [],
                      timelineTracks: prev.dossierBio?.timelineTracks ?? [],
                      timelineEntries: [],
                      projects: [],
                      skillTracks: prev.dossierBio?.skillTracks ?? [],
                      skillGroups: [],
                      customSections: [],
                    },
                  }),
                );
              }}
            />
          )}
              </motion.div>
            )}
          </AnimatePresence>
          </div>
        </div>
      </div>

      <R2SetupGuideModal
        open={showR2GuideModal}
        onClose={() => setShowR2GuideModal(false)}
      />
    </div>
  );
};
