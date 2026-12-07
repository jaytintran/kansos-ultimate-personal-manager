import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  BookOpen,
  Briefcase,
  Check,
  ChevronDown,
  ChevronRight,
  Database,
  Download,
  FileText,
  HardDrive,
  Headphones,
  Languages,
  ListTodo,
  MonitorPlay,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
  Wallet,
  X,
} from "lucide-react";
import type { AudioFileAuditEntry, BookFileAuditEntry } from "../../lib/db";
import { formatFileSize } from "../../lib/formatters";
import type { KansoWorkspace } from "../../types";
import type { AudioTrackRecord } from "../../types/audio";
import type { BookRecord } from "../../types/library";

export interface StorageQuotaInfo {
  usage: number | null;
  quota: number | null;
  persisted: boolean | null;
}

export interface StorageLocalKeyInfo {
  key: string;
  label: string;
  bytes: number;
}

export interface StorageDomainMetrics {
  entriesCount: number;
  completedTasks: number;
  archivedNotes: number;
  entriesBytes: number;
  focusCount: number;
  focusBytes: number;
  habitsCount: number;
  habitsBytes: number;
  listsCount: number;
  listsBytes: number;
  streamerCount: number;
  streamerBytes: number;
  libraryMetaCount: number;
  libraryMetaBytes: number;
  audioMetaCount: number;
  audioMetaBytes: number;
  contactsCount: number;
  contactsBytes: number;
  financeCount: number;
  financeBytes: number;
  languagesCount: number;
  languagesBytes: number;
  dossierCount: number;
  dossierBytes: number;
}

export interface StorageModuleAction {
  key: string;
  label: string;
  onConfirm: () => void;
}

interface StorageModuleDescriptor {
  id: string;
  label: string;
  summary: string;
  bytes: number;
  count: number;
  icon: React.FC<{ className?: string; style?: React.CSSProperties }>;
  actions: StorageModuleAction[];
}

export interface StorageSettingsPanelProps {
  workspace: KansoWorkspace;
  storageLoading: boolean;
  storageBusyKey: string | null;
  confirmActionKey: string | null;
  setConfirmActionKey: (key: string | null) => void;
  quota: StorageQuotaInfo;
  quotaPct: number | null;
  lsBudgetPct: number;
  workspaceJsonBytes: number;
  totalLocalStorageBytes: number;
  totalIndexedDbBytes: number;
  totalAudioIndexedDbBytes: number;
  localKeys: StorageLocalKeyInfo[];
  auditEntries: BookFileAuditEntry[];
  audioAuditEntries: AudioFileAuditEntry[];
  orphanBlobs: BookFileAuditEntry[];
  orphanBytes: number;
  audioOrphanBlobs: AudioFileAuditEntry[];
  audioOrphanBytes: number;
  bookMap: Map<string, BookRecord>;
  audioTrackMap: Map<string, AudioTrackRecord>;
  domainMetrics: StorageDomainMetrics;
  orphanedMissingBookIds: string[];
  orphanedMissingAudioIds: string[];
  cleaningMissingBooks: boolean;
  cleaningMissingAudio: boolean;
  onRefreshAudit: () => Promise<void>;
  onRequestPersistence: () => Promise<void>;
  onBackupWorkspaceJson: () => void;
  onExportLibraryZip: () => Promise<void>;
  onExportAudioZip: () => Promise<void>;
  onCleanBookOrphans: () => Promise<void>;
  onCleanAudioOrphans: () => Promise<void>;
  onDeleteBookOrBlob: (bookId: string) => Promise<void>;
  onDeleteAudioOrBlob: (trackId: string) => Promise<void>;
  onClearAllBookFiles: () => Promise<void>;
  onClearAllAudioFiles: () => Promise<void>;
  onCleanUpMissingBookCards: () => Promise<void>;
  onCleanUpMissingAudioCards: () => Promise<void>;
  onRemoveLocalStorageKey: (key: string) => void;
  onClearViewPreferences: () => void;
  onPurgeDoneTasks: () => void;
  onPurgeArchivedNotes: () => void;
  onPurgeAllEntries: () => void;
  onPurgeFocus: () => void;
  onPurgeHabits: () => void;
  onPurgeLists: () => void;
  onPurgeStreamer: () => void;
  onPurgeLibraryAll: () => void;
  onPurgeAudioAll: () => void;
  onPurgeContacts: () => void;
  onPurgeFinance: () => void;
  onPurgeLanguages: () => void;
  onPurgeDossier: () => void;
}

type StorageSubTab = "overview" | "modules" | "media";
type MediaTypeFilter = "all" | "ebooks" | "audio";

export const StorageSettingsPanel: React.FC<StorageSettingsPanelProps> = ({
  workspace,
  storageLoading,
  storageBusyKey,
  confirmActionKey,
  setConfirmActionKey,
  quota,
  quotaPct,
  lsBudgetPct,
  workspaceJsonBytes,
  totalLocalStorageBytes,
  totalIndexedDbBytes,
  totalAudioIndexedDbBytes,
  localKeys,
  auditEntries,
  audioAuditEntries,
  orphanBlobs,
  orphanBytes,
  audioOrphanBlobs,
  audioOrphanBytes,
  bookMap,
  audioTrackMap,
  domainMetrics,
  orphanedMissingBookIds,
  orphanedMissingAudioIds,
  cleaningMissingBooks,
  cleaningMissingAudio,
  onRefreshAudit,
  onRequestPersistence,
  onBackupWorkspaceJson,
  onExportLibraryZip,
  onExportAudioZip,
  onCleanBookOrphans,
  onCleanAudioOrphans,
  onDeleteBookOrBlob,
  onDeleteAudioOrBlob,
  onClearAllBookFiles,
  onClearAllAudioFiles,
  onCleanUpMissingBookCards,
  onCleanUpMissingAudioCards,
  onRemoveLocalStorageKey,
  onClearViewPreferences,
  onPurgeDoneTasks,
  onPurgeArchivedNotes,
  onPurgeAllEntries,
  onPurgeFocus,
  onPurgeHabits,
  onPurgeLists,
  onPurgeStreamer,
  onPurgeLibraryAll,
  onPurgeAudioAll,
  onPurgeContacts,
  onPurgeFinance,
  onPurgeLanguages,
  onPurgeDossier,
}) => {
  const [subTab, setSubTab] = useState<StorageSubTab>("overview");
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [moduleSearch, setModuleSearch] = useState("");
  const [moduleSortBySize, setModuleSortBySize] = useState(true);
  const [mediaFilter, setMediaFilter] = useState<MediaTypeFilter>("all");
  const [mediaSearch, setMediaSearch] = useState("");
  const [mediaSortBySize, setMediaSortBySize] = useState(true);

  const otherLocalStorageBytes = Math.max(
    0,
    totalLocalStorageBytes - workspaceJsonBytes,
  );
  const totalTrackedBytes =
    totalLocalStorageBytes + totalIndexedDbBytes + totalAudioIndexedDbBytes;

  const totalOrphanCount = orphanBlobs.length + audioOrphanBlobs.length;
  const totalOrphanBytes = orphanBytes + audioOrphanBytes;
  const totalMediaFilesCount = auditEntries.length + audioAuditEntries.length;

  const inAppBookCount = useMemo(
    () =>
      auditEntries.filter((entry) => {
        const book = bookMap.get(entry.bookId);
        return book && book.storageMode !== "android-uri";
      }).length,
    [auditEntries, bookMap],
  );

  const inAppAudioCount = useMemo(
    () =>
      audioAuditEntries.filter((entry) => {
        const track = audioTrackMap.get(entry.trackId);
        return track && track.storageMode !== "android-uri";
      }).length,
    [audioAuditEntries, audioTrackMap],
  );

  const renderConfirmButton = (
    actionKey: string,
    label: string,
    onConfirm: () => void,
    disabled?: boolean,
    compact?: boolean,
  ) => {
    if (confirmActionKey === actionKey) {
      return (
        <div className="inline-flex items-center gap-1 shrink-0">
          <button
            type="button"
            disabled={disabled}
            onClick={onConfirm}
            className="h-7 px-2.5 rounded-lg text-[11px] font-semibold text-white inline-flex items-center gap-1 disabled:opacity-50 cursor-pointer"
            style={{ backgroundColor: "var(--danger)" }}
          >
            <Check className="w-3 h-3" />
            <span>Confirm</span>
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => setConfirmActionKey(null)}
            className="h-7 w-7 flex items-center justify-center rounded-lg border text-xs cursor-pointer"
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
        className={`${compact ? "h-6.5 px-2" : "h-7 px-2.5"} rounded-lg border text-[11px] font-medium inline-flex items-center gap-1 transition-colors hover:bg-[var(--bg-surface-hover)] disabled:opacity-40 shrink-0 cursor-pointer`}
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

  const modules: StorageModuleDescriptor[] = useMemo(() => {
    const entriesActions: StorageModuleAction[] = [];
    if (domainMetrics.completedTasks > 0) {
      entriesActions.push({
        key: "purge-done-tasks",
        label: "Done Tasks",
        onConfirm: onPurgeDoneTasks,
      });
    }
    if (domainMetrics.archivedNotes > 0) {
      entriesActions.push({
        key: "purge-archived-notes",
        label: "Archived Notes",
        onConfirm: onPurgeArchivedNotes,
      });
    }
    if (domainMetrics.entriesCount > 0) {
      entriesActions.push({
        key: "purge-entries",
        label: "Clear All",
        onConfirm: onPurgeAllEntries,
      });
    }

    return [
      {
        id: "entries",
        label: "Entries (Tasks, Logs, Events, Notes)",
        summary: [
          `${domainMetrics.entriesCount} records`,
          domainMetrics.completedTasks > 0
            ? `${domainMetrics.completedTasks} done tasks`
            : null,
          domainMetrics.archivedNotes > 0
            ? `${domainMetrics.archivedNotes} archived notes`
            : null,
        ]
          .filter(Boolean)
          .join(" · "),
        bytes: domainMetrics.entriesBytes,
        count: domainMetrics.entriesCount,
        icon: FileText,
        actions: entriesActions,
      },
      {
        id: "library",
        label: "Library Catalog, Bookmarks & Highlights",
        summary: `${workspace.books.length} books · ${workspace.bookBookmarks?.length ?? 0} bookmarks · ${workspace.bookHighlights?.length ?? 0} highlights`,
        bytes: domainMetrics.libraryMetaBytes,
        count: domainMetrics.libraryMetaCount,
        icon: BookOpen,
        actions:
          domainMetrics.libraryMetaCount > 0
            ? [
                {
                  key: "purge-library-all",
                  label: "Clear",
                  onConfirm: onPurgeLibraryAll,
                },
              ]
            : [],
      },
      {
        id: "audio",
        label: "Audio Tracks, Playlists & Mix Presets",
        summary: `${workspace.audioTracks?.length ?? 0} tracks · ${workspace.audioPlaylists?.length ?? 0} playlists · ${workspace.audioMixPresets?.length ?? 0} presets`,
        bytes: domainMetrics.audioMetaBytes,
        count: domainMetrics.audioMetaCount,
        icon: Headphones,
        actions:
          domainMetrics.audioMetaCount > 0
            ? [
                {
                  key: "purge-audio-all",
                  label: "Clear",
                  onConfirm: onPurgeAudioAll,
                },
              ]
            : [],
      },
      {
        id: "streamer",
        label: "Streamer Vault & Playlists",
        summary: `${workspace.streams.length} streams · ${workspace.streamPresets.length} playlists`,
        bytes: domainMetrics.streamerBytes,
        count: domainMetrics.streamerCount,
        icon: MonitorPlay,
        actions:
          domainMetrics.streamerCount > 0
            ? [
                {
                  key: "purge-streamer",
                  label: "Clear",
                  onConfirm: onPurgeStreamer,
                },
              ]
            : [],
      },
      {
        id: "lists",
        label: "Lists & List Items",
        summary: `${workspace.lists.length} lists · ${workspace.listItems.length} items`,
        bytes: domainMetrics.listsBytes,
        count: domainMetrics.listsCount,
        icon: ListTodo,
        actions:
          domainMetrics.listsCount > 0
            ? [
                {
                  key: "purge-lists",
                  label: "Clear",
                  onConfirm: onPurgeLists,
                },
              ]
            : [],
      },
      {
        id: "focus",
        label: "Scratchpads & Custom Focus Tabs",
        summary: `${workspace.scratchpads?.length ?? 0} pads · ${workspace.customTabs?.length ?? 0} tabs`,
        bytes: domainMetrics.focusBytes,
        count: domainMetrics.focusCount,
        icon: Sparkles,
        actions:
          domainMetrics.focusCount > 0
            ? [
                {
                  key: "purge-focus",
                  label: "Clear",
                  onConfirm: onPurgeFocus,
                },
              ]
            : [],
      },
      {
        id: "habits",
        label: "Habits & Completion Logs",
        summary: `${workspace.habits.length} habits · ${workspace.habitLogs?.length ?? 0} logs`,
        bytes: domainMetrics.habitsBytes,
        count: domainMetrics.habitsCount,
        icon: Check,
        actions:
          domainMetrics.habitsCount > 0
            ? [
                {
                  key: "purge-habits",
                  label: "Clear",
                  onConfirm: onPurgeHabits,
                },
              ]
            : [],
      },
      {
        id: "finance",
        label: "Finance Ledger, Accounts & Subscriptions",
        summary: `${workspace.financeTransactions?.length ?? 0} tx · ${workspace.financeSubscriptions?.length ?? 0} subs · ${workspace.financeAccounts?.length ?? 0} accounts`,
        bytes: domainMetrics.financeBytes,
        count: domainMetrics.financeCount,
        icon: Wallet,
        actions:
          domainMetrics.financeCount > 0
            ? [
                {
                  key: "purge-finance",
                  label: "Clear",
                  onConfirm: onPurgeFinance,
                },
              ]
            : [],
      },
      {
        id: "contacts",
        label: "Contacts & Relationship Circles",
        summary: `${workspace.contacts?.length ?? 0} contacts · ${workspace.contactCircles?.length ?? 0} circles`,
        bytes: domainMetrics.contactsBytes,
        count: domainMetrics.contactsCount,
        icon: Users,
        actions:
          domainMetrics.contactsCount > 0
            ? [
                {
                  key: "purge-contacts",
                  label: "Clear",
                  onConfirm: onPurgeContacts,
                },
              ]
            : [],
      },
      {
        id: "languages",
        label: "Languages Studio, Decks & SRS Progress",
        summary: `${workspace.languages?.length ?? 0} languages · ${workspace.languageItems?.length ?? 0} items · ${workspace.languageDecks?.length ?? 0} decks`,
        bytes: domainMetrics.languagesBytes,
        count: domainMetrics.languagesCount,
        icon: Languages,
        actions:
          domainMetrics.languagesCount > 0
            ? [
                {
                  key: "purge-languages",
                  label: "Clear",
                  onConfirm: onPurgeLanguages,
                },
              ]
            : [],
      },
      {
        id: "dossier",
        label: "Dossier (Bio & Resumes)",
        summary: `${workspace.dossierResumes?.length ?? 0} resumes · ${(workspace.dossierBio?.timelineEntries?.length ?? 0) + (workspace.dossierBio?.projects?.length ?? 0)} bio entries`,
        bytes: domainMetrics.dossierBytes,
        count: domainMetrics.dossierCount,
        icon: Briefcase,
        actions:
          domainMetrics.dossierCount > 0
            ? [
                {
                  key: "purge-dossier",
                  label: "Clear",
                  onConfirm: onPurgeDossier,
                },
              ]
            : [],
      },
    ];
  }, [
    domainMetrics,
    workspace,
    onPurgeDoneTasks,
    onPurgeArchivedNotes,
    onPurgeAllEntries,
    onPurgeLibraryAll,
    onPurgeAudioAll,
    onPurgeStreamer,
    onPurgeLists,
    onPurgeFocus,
    onPurgeHabits,
    onPurgeFinance,
    onPurgeContacts,
    onPurgeLanguages,
    onPurgeDossier,
  ]);

  const totalModuleBytes = useMemo(
    () => modules.reduce((acc, m) => acc + m.bytes, 0),
    [modules],
  );

  const visibleModules = useMemo(() => {
    const q = moduleSearch.trim().toLowerCase();
    const filtered = q
      ? modules.filter(
          (m) =>
            m.label.toLowerCase().includes(q) ||
            m.summary.toLowerCase().includes(q),
        )
      : modules;
    if (!moduleSortBySize) return filtered;
    return [...filtered].sort((a, b) => b.bytes - a.bytes);
  }, [modules, moduleSearch, moduleSortBySize]);

  const topConsumers = useMemo(
    () => [...modules].sort((a, b) => b.bytes - a.bytes).slice(0, 4),
    [modules],
  );

  const unifiedMediaItems = useMemo(() => {
    type MediaItem = {
      kind: "ebook" | "audio";
      id: string;
      title: string;
      subtitle: string;
      byteLength: number;
      isOrphan: boolean;
    };
    const items: MediaItem[] = [];
    if (mediaFilter === "all" || mediaFilter === "ebooks") {
      for (const entry of auditEntries) {
        const book = bookMap.get(entry.bookId);
        items.push({
          kind: "ebook",
          id: entry.bookId,
          title: book ? book.title : `Orphaned ebook (${entry.bookId})`,
          subtitle: book
            ? `${book.format.toUpperCase()} · ${book.fileName}`
            : "Unlinked IndexedDB blob",
          byteLength: entry.byteLength,
          isOrphan: !book,
        });
      }
    }
    if (mediaFilter === "all" || mediaFilter === "audio") {
      for (const entry of audioAuditEntries) {
        const track = audioTrackMap.get(entry.trackId);
        items.push({
          kind: "audio",
          id: entry.trackId,
          title: track ? track.title : `Orphaned audio (${entry.trackId})`,
          subtitle: track
            ? `${track.format.toUpperCase()} · ${track.fileName}`
            : "Unlinked IndexedDB blob",
          byteLength: entry.byteLength,
          isOrphan: !track,
        });
      }
    }

    const q = mediaSearch.trim().toLowerCase();
    const filtered = q
      ? items.filter(
          (item) =>
            item.title.toLowerCase().includes(q) ||
            item.subtitle.toLowerCase().includes(q),
        )
      : items;

    return filtered.sort((a, b) =>
      mediaSortBySize
        ? b.byteLength - a.byteLength
        : a.title.localeCompare(b.title),
    );
  }, [
    mediaFilter,
    auditEntries,
    audioAuditEntries,
    bookMap,
    audioTrackMap,
    mediaSearch,
    mediaSortBySize,
  ]);

  const segments = useMemo(() => {
    const denom = Math.max(1, totalTrackedBytes);
    return [
      {
        id: "json",
        label: "Workspace JSON",
        bytes: workspaceJsonBytes,
        pct: (workspaceJsonBytes / denom) * 100,
        color: "var(--accent)",
        meta: `${Math.round(lsBudgetPct)}% of ~5 MB LS`,
      },
      {
        id: "ebooks",
        label: "Offline Ebooks",
        bytes: totalIndexedDbBytes,
        pct: (totalIndexedDbBytes / denom) * 100,
        color: "var(--evergreen)",
        meta: `${auditEntries.length} ${auditEntries.length === 1 ? "file" : "files"}`,
      },
      {
        id: "audio",
        label: "Offline Audio",
        bytes: totalAudioIndexedDbBytes,
        pct: (totalAudioIndexedDbBytes / denom) * 100,
        color: "var(--accent-secondary)",
        meta: `${audioAuditEntries.length} ${audioAuditEntries.length === 1 ? "track" : "tracks"}`,
      },
      {
        id: "prefs",
        label: "Prefs & Keys",
        bytes: otherLocalStorageBytes,
        pct: (otherLocalStorageBytes / denom) * 100,
        color: "var(--border-strong)",
        meta: `${Math.max(0, localKeys.length - 1)} ${localKeys.length - 1 === 1 ? "key" : "keys"}`,
      },
    ];
  }, [
    totalTrackedBytes,
    workspaceJsonBytes,
    lsBudgetPct,
    totalIndexedDbBytes,
    auditEntries.length,
    totalAudioIndexedDbBytes,
    audioAuditEntries.length,
    otherLocalStorageBytes,
    localKeys.length,
  ]);

  const lsNearLimit = lsBudgetPct >= 75;
  const quotaNearLimit = quotaPct !== null && quotaPct >= 80;
  const canRequestPersistence =
    typeof navigator !== "undefined" &&
    typeof navigator.storage?.persist === "function";

  const handleCleanAllOrphans = async () => {
    if (orphanBlobs.length > 0) {
      await onCleanBookOrphans();
    }
    if (audioOrphanBlobs.length > 0) {
      await onCleanAudioOrphans();
    }
  };

  return (
    <div className="space-y-4">
      {/* Sub-navigation bar + Scan */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        <div
          className="inline-flex items-center p-1 rounded-xl border gap-1"
          style={{
            backgroundColor: "var(--bg-surface-subtle)",
            borderColor: "var(--border-subtle)",
          }}
          role="tablist"
          aria-label="Storage management sections"
        >
          {(
            [
              { id: "overview", label: "Overview" },
              {
                id: "modules",
                label: "Modules",
                badge: formatFileSize(workspaceJsonBytes),
              },
              {
                id: "media",
                label: "Media Files",
                badge:
                  totalMediaFilesCount > 0 ? String(totalMediaFilesCount) : undefined,
                alert: totalOrphanCount > 0,
              },
            ] as Array<{
              id: StorageSubTab;
              label: string;
              badge?: string;
              alert?: boolean;
            }>
          ).map((item) => {
            const active = subTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setSubTab(item.id);
                  setConfirmActionKey(null);
                }}
                className="h-7 px-2.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                style={{
                  backgroundColor: active ? "var(--bg-surface)" : "transparent",
                  color: active ? "var(--text-primary)" : "var(--text-muted)",
                  boxShadow: active
                    ? "0 1px 2px rgba(0, 0, 0, 0.06)"
                    : undefined,
                }}
              >
                <span>{item.label}</span>
                {item.badge && (
                  <span
                    className="text-[10px] font-mono tabular-nums px-1.5 py-0.5 rounded-md"
                    style={{
                      backgroundColor: active
                        ? "var(--bg-surface-subtle)"
                        : "var(--bg-surface)",
                      color: "var(--text-muted)",
                    }}
                  >
                    {item.badge}
                  </span>
                )}
                {"alert" in item && item.alert && (
                  <span
                    className="w-1.5 h-1.5 rounded-full shrink-0"
                    style={{ backgroundColor: "var(--warning)" }}
                    title={`${totalOrphanCount} orphaned media files`}
                  />
                )}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={storageLoading}
            onClick={() => void onRefreshAudit()}
            className="h-7.5 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[var(--bg-surface-subtle)] disabled:opacity-50 cursor-pointer"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${storageLoading ? "animate-spin" : ""}`}
            />
            <span>{storageLoading ? "Scanning…" : "Scan Storage"}</span>
          </button>
        </div>
      </div>

      {/* ============================================================ */}
      {/* OVERVIEW SUB-TAB                                             */}
      {/* ============================================================ */}
      {subTab === "overview" && (
        <div className="space-y-4">
          {/* Health, Quota & Segmented Breakdown Card */}
          <div
            className="p-4 rounded-xl border space-y-3.5"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <HardDrive
                    className="w-4 h-4 shrink-0"
                    style={{ color: "var(--accent)" }}
                  />
                  <span className="text-sm font-semibold">
                    Local Storage Health
                  </span>
                </div>
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 pt-0.5">
                  <span className="text-xl font-mono tabular-nums font-bold">
                    {formatFileSize(
                      quota.usage !== null ? quota.usage : totalTrackedBytes,
                    )}
                  </span>
                  <span
                    className="text-xs font-mono tabular-nums"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {quota.quota !== null
                      ? `of ${formatFileSize(quota.quota)} browser quota (${quotaPct !== null ? (quotaPct < 0.1 ? "<0.1" : quotaPct.toFixed(1)) : "0"}%)`
                      : "tracked across LocalStorage & IndexedDB"}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {quota.persisted === true ? (
                  <span
                    className="h-7 px-2.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1.5"
                    style={{
                      backgroundColor: "var(--bg-surface-subtle)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--evergreen)",
                    }}
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>Persistence Protected</span>
                  </span>
                ) : quota.persisted === false && canRequestPersistence ? (
                  <button
                    type="button"
                    onClick={() => void onRequestPersistence()}
                    className="h-7 px-2.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    style={{
                      backgroundColor: "var(--accent-soft)",
                      color: "var(--accent)",
                      border: "1px solid var(--border-subtle)",
                    }}
                  >
                    <ShieldAlert className="w-3.5 h-3.5" />
                    <span>Protect Browser Storage</span>
                  </button>
                ) : null}
              </div>
            </div>

            {/* Warning banners for persistence or tight quotas */}
            {(lsNearLimit || quotaNearLimit || quota.persisted === false) && (
              <div className="space-y-1.5">
                {lsNearLimit && (
                  <div
                    className="px-3 py-2 rounded-lg border flex items-center gap-2 text-xs"
                    style={{
                      backgroundColor: "var(--bg-surface-subtle)",
                      borderColor: "var(--warning)",
                      color: "var(--text-primary)",
                    }}
                  >
                    <AlertTriangle
                      className="w-3.5 h-3.5 shrink-0"
                      style={{ color: "var(--warning)" }}
                    />
                    <span>
                      LocalStorage is at{" "}
                      <strong>{Math.round(lsBudgetPct)}%</strong> of the ~5 MB
                      browser cap. Consider backing up and pruning old tasks or
                      notes.
                    </span>
                  </div>
                )}
                {quotaNearLimit && (
                  <div
                    className="px-3 py-2 rounded-lg border flex items-center gap-2 text-xs"
                    style={{
                      backgroundColor: "var(--bg-surface-subtle)",
                      borderColor: "var(--danger)",
                      color: "var(--text-primary)",
                    }}
                  >
                    <AlertTriangle
                      className="w-3.5 h-3.5 shrink-0"
                      style={{ color: "var(--danger)" }}
                    />
                    <span>
                      Browser origin storage quota is over 80% full. Remove unused
                      offline media files to free space.
                    </span>
                  </div>
                )}
                {quota.persisted === false && canRequestPersistence && (
                  <div
                    className="px-3 py-2 rounded-lg border flex items-center justify-between gap-2 text-xs"
                    style={{
                      backgroundColor: "var(--bg-surface-subtle)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-secondary)",
                    }}
                  >
                    <span>
                      Browser storage uses standard eviction policy. Grant
                      persistent storage so your offline data is protected.
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* Visual Multi-Segment Storage Bar */}
            <div className="space-y-2">
              <div
                className="h-3 w-full rounded-lg overflow-hidden flex gap-0.5 p-0.5 border"
                style={{
                  backgroundColor: "var(--bg-surface-subtle)",
                  borderColor: "var(--border-subtle)",
                }}
                aria-label="Storage breakdown by data type"
              >
                {segments.map((seg) =>
                  seg.bytes > 0 ? (
                    <div
                      key={seg.id}
                      className="h-full rounded-sm transition-all"
                      style={{
                        width: `${Math.max(2, seg.pct)}%`,
                        backgroundColor: seg.color,
                      }}
                      title={`${seg.label}: ${formatFileSize(seg.bytes)} (${seg.pct.toFixed(1)}%)`}
                    />
                  ) : null,
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {segments.map((seg) => (
                  <div
                    key={seg.id}
                    className="p-2.5 rounded-lg border space-y-1"
                    style={{
                      backgroundColor: "var(--bg-surface-subtle)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    <div className="flex items-center gap-1.5">
                      <span
                        className="w-2 h-2 rounded-sm shrink-0"
                        style={{ backgroundColor: seg.color }}
                      />
                      <span
                        className="text-[11px] font-medium truncate"
                        style={{ color: "var(--text-secondary)" }}
                      >
                        {seg.label}
                      </span>
                    </div>
                    <div className="text-sm font-mono tabular-nums font-bold">
                      {formatFileSize(seg.bytes)}
                    </div>
                    <div
                      className="text-[10px] font-mono tabular-nums truncate"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {seg.meta}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* One-Click Cleanup & Maintenance */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <div className="text-xs font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>
                Cleanup &amp; Maintenance
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {/* Orphaned Media */}
              <div
                className="p-3 rounded-xl border flex flex-col justify-between gap-2.5"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor:
                    totalOrphanCount > 0
                      ? "var(--warning)"
                      : "var(--border-subtle)",
                }}
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold">
                      Orphaned Blobs
                    </span>
                    <span
                      className="text-[11px] font-mono tabular-nums"
                      style={{
                        color:
                          totalOrphanCount > 0
                            ? "var(--warning)"
                            : "var(--text-muted)",
                      }}
                    >
                      {totalOrphanCount > 0
                        ? formatFileSize(totalOrphanBytes)
                        : "0 B"}
                    </span>
                  </div>
                  <p
                    className="text-[11px]"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {totalOrphanCount > 0
                      ? `${totalOrphanCount} unlinked ${totalOrphanCount === 1 ? "file" : "files"} left in IndexedDB.`
                      : "No orphaned ebook or audio files found."}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={totalOrphanCount === 0 || storageBusyKey !== null}
                  onClick={() => void handleCleanAllOrphans()}
                  className="h-7.5 w-full px-2.5 rounded-lg text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-45 cursor-pointer"
                  style={{
                    backgroundColor:
                      totalOrphanCount > 0
                        ? "var(--accent)"
                        : "var(--bg-surface-subtle)",
                    color:
                      totalOrphanCount > 0
                        ? "var(--accent-fg)"
                        : "var(--text-muted)",
                  }}
                >
                  <Trash2 className="w-3 h-3" />
                  <span>
                    {storageBusyKey === "clean-orphans" ||
                    storageBusyKey === "clean-audio-orphans"
                      ? "Cleaning…"
                      : totalOrphanCount > 0
                        ? `Clean ${totalOrphanCount} Orphans`
                        : "All Clean"}
                  </span>
                </button>
              </div>

              {/* Completed Tasks */}
              <div
                className="p-3 rounded-xl border flex flex-col justify-between gap-2.5"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold">
                      Completed Tasks
                    </span>
                    <span
                      className="text-[11px] font-mono tabular-nums"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {domainMetrics.completedTasks}
                    </span>
                  </div>
                  <p
                    className="text-[11px]"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {domainMetrics.completedTasks > 0
                      ? "Purge finished tasks to trim Workspace JSON."
                      : "No completed tasks pending cleanup."}
                  </p>
                </div>
                {domainMetrics.completedTasks > 0 ? (
                  <div className="flex justify-end">
                    {renderConfirmButton(
                      "overview-purge-done-tasks",
                      `Purge ${domainMetrics.completedTasks} Done`,
                      () => {
                        onPurgeDoneTasks();
                        setConfirmActionKey(null);
                      },
                    )}
                  </div>
                ) : (
                  <div
                    className="h-7 px-2.5 rounded-lg text-[11px] font-medium inline-flex items-center justify-center"
                    style={{
                      backgroundColor: "var(--bg-surface-subtle)",
                      color: "var(--text-muted)",
                    }}
                  >
                    Nothing to purge
                  </div>
                )}
              </div>

              {/* Archived Notes */}
              <div
                className="p-3 rounded-xl border flex flex-col justify-between gap-2.5"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold">
                      Archived Notes
                    </span>
                    <span
                      className="text-[11px] font-mono tabular-nums"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {domainMetrics.archivedNotes}
                    </span>
                  </div>
                  <p
                    className="text-[11px]"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {domainMetrics.archivedNotes > 0
                      ? "Remove archived notes from local storage."
                      : "No archived notes pending cleanup."}
                  </p>
                </div>
                {domainMetrics.archivedNotes > 0 ? (
                  <div className="flex justify-end">
                    {renderConfirmButton(
                      "overview-purge-archived-notes",
                      `Purge ${domainMetrics.archivedNotes} Archived`,
                      () => {
                        onPurgeArchivedNotes();
                        setConfirmActionKey(null);
                      },
                    )}
                  </div>
                ) : (
                  <div
                    className="h-7 px-2.5 rounded-lg text-[11px] font-medium inline-flex items-center justify-center"
                    style={{
                      backgroundColor: "var(--bg-surface-subtle)",
                      color: "var(--text-muted)",
                    }}
                  >
                    Nothing to purge
                  </div>
                )}
              </div>
            </div>

            {/* Unlinked Library/Audio Cards warning if detected */}
            {(orphanedMissingBookIds.length > 0 ||
              orphanedMissingAudioIds.length > 0) && (
              <div
                className="p-3 rounded-xl border flex flex-wrap items-center justify-between gap-2"
                style={{
                  backgroundColor: "var(--bg-surface-subtle)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <div className="text-xs" style={{ color: "var(--text-secondary)" }}>
                  Found{" "}
                  {orphanedMissingBookIds.length > 0 && (
                    <strong>
                      {orphanedMissingBookIds.length} missing book{" "}
                      {orphanedMissingBookIds.length === 1 ? "card" : "cards"}
                    </strong>
                  )}
                  {orphanedMissingBookIds.length > 0 &&
                    orphanedMissingAudioIds.length > 0 &&
                    " and "}
                  {orphanedMissingAudioIds.length > 0 && (
                    <strong>
                      {orphanedMissingAudioIds.length} missing audio{" "}
                      {orphanedMissingAudioIds.length === 1 ? "track" : "tracks"}
                    </strong>
                  )}{" "}
                  without local binary files.
                </div>
                <div className="flex items-center gap-2">
                  {orphanedMissingBookIds.length > 0 && (
                    <button
                      type="button"
                      disabled={cleaningMissingBooks}
                      onClick={() => void onCleanUpMissingBookCards()}
                      className="h-7 px-2.5 rounded-lg border text-[11px] font-medium hover:bg-[var(--bg-surface)] disabled:opacity-50 cursor-pointer"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-primary)",
                      }}
                    >
                      {cleaningMissingBooks
                        ? "Cleaning…"
                        : "Remove Missing Books"}
                    </button>
                  )}
                  {orphanedMissingAudioIds.length > 0 && (
                    <button
                      type="button"
                      disabled={cleaningMissingAudio}
                      onClick={() => void onCleanUpMissingAudioCards()}
                      className="h-7 px-2.5 rounded-lg border text-[11px] font-medium hover:bg-[var(--bg-surface)] disabled:opacity-50 cursor-pointer"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-primary)",
                      }}
                    >
                      {cleaningMissingAudio
                        ? "Cleaning…"
                        : "Remove Missing Audio"}
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Quick Backups */}
          <div className="space-y-2">
            <div
              className="text-xs font-semibold uppercase tracking-wider"
              style={{ color: "var(--text-muted)" }}
            >
              Quick Backups
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <button
                type="button"
                onClick={onBackupWorkspaceJson}
                className="p-3 rounded-xl border text-left hover:bg-[var(--bg-surface-subtle)] transition-colors flex items-center justify-between gap-2 cursor-pointer"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold">Workspace JSON</div>
                  <div
                    className="text-[11px] font-mono tabular-nums"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {formatFileSize(workspaceJsonBytes)}
                  </div>
                </div>
                <Download
                  className="w-4 h-4 shrink-0"
                  style={{ color: "var(--accent)" }}
                />
              </button>

              <button
                type="button"
                disabled={inAppBookCount === 0 || storageBusyKey !== null}
                onClick={() => void onExportLibraryZip()}
                className="p-3 rounded-xl border text-left hover:bg-[var(--bg-surface-subtle)] transition-colors flex items-center justify-between gap-2 disabled:opacity-45 cursor-pointer"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold">
                    {storageBusyKey === "export-library-zip"
                      ? "Exporting Library…"
                      : "Library ZIP"}
                  </div>
                  <div
                    className="text-[11px] font-mono tabular-nums"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {inAppBookCount} {inAppBookCount === 1 ? "book" : "books"} ·{" "}
                    {formatFileSize(totalIndexedDbBytes)}
                  </div>
                </div>
                <Download
                  className="w-4 h-4 shrink-0"
                  style={{ color: "var(--evergreen)" }}
                />
              </button>

              <button
                type="button"
                disabled={inAppAudioCount === 0 || storageBusyKey !== null}
                onClick={() => void onExportAudioZip()}
                className="p-3 rounded-xl border text-left hover:bg-[var(--bg-surface-subtle)] transition-colors flex items-center justify-between gap-2 disabled:opacity-45 cursor-pointer"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold">
                    {storageBusyKey === "export-audio-zip"
                      ? "Exporting Audio…"
                      : "Audio ZIP"}
                  </div>
                  <div
                    className="text-[11px] font-mono tabular-nums"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {inAppAudioCount}{" "}
                    {inAppAudioCount === 1 ? "track" : "tracks"} ·{" "}
                    {formatFileSize(totalAudioIndexedDbBytes)}
                  </div>
                </div>
                <Download
                  className="w-4 h-4 shrink-0"
                  style={{ color: "var(--accent-secondary)" }}
                />
              </button>
            </div>
          </div>

          {/* Top Workspace Modules Preview */}
          <div
            className="p-3.5 rounded-xl border space-y-2.5"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-semibold">
                Largest Workspace Modules
              </div>
              <button
                type="button"
                onClick={() => setSubTab("modules")}
                className="text-[11px] font-medium inline-flex items-center gap-1 hover:underline cursor-pointer"
                style={{ color: "var(--accent)" }}
              >
                <span>View all {modules.length}</span>
                <ChevronRight className="w-3 h-3" />
              </button>
            </div>
            <div className="space-y-2">
              {topConsumers.map((mod) => {
                const Icon = mod.icon;
                const share =
                  totalModuleBytes > 0
                    ? Math.round((mod.bytes / totalModuleBytes) * 100)
                    : 0;
                return (
                  <div key={mod.id} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <Icon
                          className="w-3.5 h-3.5 shrink-0"
                          style={{ color: "var(--text-secondary)" }}
                        />
                        <span className="truncate font-medium">
                          {mod.label}
                        </span>
                      </div>
                      <span
                        className="text-[11px] font-mono tabular-nums shrink-0"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {formatFileSize(mod.bytes)} ({share}%)
                      </span>
                    </div>
                    <div
                      className="h-1.5 w-full rounded-full overflow-hidden"
                      style={{ backgroundColor: "var(--bg-surface-subtle)" }}
                    >
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${Math.max(mod.bytes > 0 ? 2 : 0, share)}%`,
                          backgroundColor: "var(--accent)",
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Collapsible Advanced: Raw LocalStorage Keys & Preferences */}
          <div
            className="rounded-xl border overflow-hidden"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <button
              type="button"
              onClick={() => setAdvancedOpen((v) => !v)}
              className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-[var(--bg-surface-subtle)] transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-2 min-w-0">
                <Database
                  className="w-3.5 h-3.5 shrink-0"
                  style={{ color: "var(--text-muted)" }}
                />
                <span className="text-xs font-semibold">
                  Advanced: Browser LocalStorage Keys &amp; Preferences
                </span>
                <span
                  className="text-[11px] font-mono tabular-nums"
                  style={{ color: "var(--text-muted)" }}
                >
                  ({localKeys.length} keys ·{" "}
                  {formatFileSize(totalLocalStorageBytes)})
                </span>
              </div>
              {advancedOpen ? (
                <ChevronDown
                  className="w-4 h-4 shrink-0"
                  style={{ color: "var(--text-muted)" }}
                />
              ) : (
                <ChevronRight
                  className="w-4 h-4 shrink-0"
                  style={{ color: "var(--text-muted)" }}
                />
              )}
            </button>

            {advancedOpen && (
              <div
                className="border-t divide-y"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <div
                  className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2"
                  style={{
                    backgroundColor: "var(--bg-surface-subtle)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <span
                    className="text-[11px]"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Raw browser keys including saved filters, voice overrides,
                    and sync metadata.
                  </span>
                  {localKeys.some(
                    (k) =>
                      k.key !== "kanso_workspace_v1" &&
                      k.key !== "kanso_gist_config_v1",
                  ) &&
                    renderConfirmButton(
                      "clear-view-prefs",
                      "Reset View Prefs",
                      onClearViewPreferences,
                    )}
                </div>
                {localKeys.map((item) => {
                  const isPrimaryWorkspace = item.key === "kanso_workspace_v1";
                  return (
                    <div
                      key={item.key}
                      className="px-3.5 py-2.5 flex items-center justify-between gap-3"
                      style={{ borderColor: "var(--border-subtle)" }}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-medium truncate">
                          {item.label}
                        </div>
                        <div
                          className="text-[10px] font-mono tabular-nums truncate"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {item.key} · {formatFileSize(item.bytes)}
                        </div>
                      </div>
                      {isPrimaryWorkspace ? (
                        <span
                          className="text-[10px] font-mono px-2 py-0.5 rounded-md border shrink-0"
                          style={{
                            borderColor: "var(--border-subtle)",
                            color: "var(--text-muted)",
                          }}
                        >
                          Active DB
                        </span>
                      ) : (
                        renderConfirmButton(
                          `ls-${item.key}`,
                          "Remove",
                          () => onRemoveLocalStorageKey(item.key),
                        )
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* MODULES SUB-TAB                                              */}
      {/* ============================================================ */}
      {subTab === "modules" && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="relative flex-1 min-w-[180px]">
              <Search
                className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                style={{ color: "var(--text-muted)" }}
              />
              <input
                type="text"
                value={moduleSearch}
                onChange={(e) => setModuleSearch(e.target.value)}
                placeholder="Filter modules..."
                className="w-full h-8 pl-8 pr-2.5 rounded-lg border text-xs outline-none"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              />
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setModuleSortBySize((v) => !v)}
                className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-secondary)",
                }}
              >
                <span>Sort: {moduleSortBySize ? "Largest" : "Default"}</span>
              </button>
              <button
                type="button"
                onClick={onBackupWorkspaceJson}
                className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              >
                <Download className="w-3.5 h-3.5" />
                <span>Backup JSON</span>
              </button>
            </div>
          </div>

          <div
            className="rounded-xl border divide-y overflow-hidden"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
          >
            {visibleModules.length === 0 ? (
              <div
                className="p-5 text-center text-xs"
                style={{ color: "var(--text-muted)" }}
              >
                No modules match "{moduleSearch}".
              </div>
            ) : (
              visibleModules.map((mod) => {
                const Icon = mod.icon;
                const pct =
                  totalModuleBytes > 0
                    ? Math.round((mod.bytes / totalModuleBytes) * 100)
                    : 0;
                return (
                  <div
                    key={mod.id}
                    className="p-3.5 space-y-2"
                    style={{ borderColor: "var(--border-subtle)" }}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <Icon
                          className="w-4 h-4 shrink-0 mt-0.5"
                          style={{ color: "var(--text-secondary)" }}
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold truncate">
                            {mod.label}
                          </div>
                          <div
                            className="text-[11px] font-mono tabular-nums mt-0.5"
                            style={{ color: "var(--text-muted)" }}
                          >
                            {mod.summary} · {formatFileSize(mod.bytes)} ({pct}%)
                          </div>
                        </div>
                      </div>
                      {mod.actions.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5 pl-6 sm:pl-0 shrink-0">
                          {mod.actions.map((act) => (
                            <React.Fragment key={act.key}>
                              {renderConfirmButton(
                                act.key,
                                act.label,
                                () => {
                                  act.onConfirm();
                                  setConfirmActionKey(null);
                                },
                              )}
                            </React.Fragment>
                          ))}
                        </div>
                      )}
                    </div>
                    <div
                      className="h-1 w-full rounded-full overflow-hidden"
                      style={{ backgroundColor: "var(--bg-surface-subtle)" }}
                    >
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${Math.max(mod.bytes > 0 ? 1.5 : 0, pct)}%`,
                          backgroundColor: "var(--accent)",
                        }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* MEDIA FILES SUB-TAB                                          */}
      {/* ============================================================ */}
      {subTab === "media" && (
        <div className="space-y-3">
          {/* Controls bar */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div
              className="inline-flex items-center p-0.5 rounded-lg border gap-0.5"
              style={{
                backgroundColor: "var(--bg-surface-subtle)",
                borderColor: "var(--border-subtle)",
              }}
            >
              {(
                [
                  { id: "all", label: `All (${totalMediaFilesCount})` },
                  { id: "ebooks", label: `Ebooks (${auditEntries.length})` },
                  { id: "audio", label: `Audio (${audioAuditEntries.length})` },
                ] as const
              ).map((f) => {
                const active = mediaFilter === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setMediaFilter(f.id)}
                    className="h-7 px-2.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer"
                    style={{
                      backgroundColor: active
                        ? "var(--bg-surface)"
                        : "transparent",
                      color: active
                        ? "var(--text-primary)"
                        : "var(--text-muted)",
                    }}
                  >
                    {f.label}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {mediaFilter !== "audio" && (
                <button
                  type="button"
                  disabled={inAppBookCount === 0 || storageBusyKey !== null}
                  onClick={() => void onExportLibraryZip()}
                  className="h-7.5 px-2.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1.5 hover:bg-[var(--bg-surface-subtle)] disabled:opacity-45 cursor-pointer"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }}
                >
                  <Download className="w-3 h-3" />
                  <span>
                    {storageBusyKey === "export-library-zip"
                      ? "Exporting…"
                      : "Library ZIP"}
                  </span>
                </button>
              )}
              {mediaFilter !== "ebooks" && (
                <button
                  type="button"
                  disabled={inAppAudioCount === 0 || storageBusyKey !== null}
                  onClick={() => void onExportAudioZip()}
                  className="h-7.5 px-2.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1.5 hover:bg-[var(--bg-surface-subtle)] disabled:opacity-45 cursor-pointer"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }}
                >
                  <Download className="w-3 h-3" />
                  <span>
                    {storageBusyKey === "export-audio-zip"
                      ? "Exporting…"
                      : "Audio ZIP"}
                  </span>
                </button>
              )}
              {mediaFilter === "ebooks" &&
                auditEntries.length > 0 &&
                renderConfirmButton(
                  "clear-all-blobs",
                  "Clear Ebooks",
                  () => void onClearAllBookFiles(),
                  storageBusyKey !== null,
                )}
              {mediaFilter === "audio" &&
                audioAuditEntries.length > 0 &&
                renderConfirmButton(
                  "clear-all-audio-blobs",
                  "Clear Audio",
                  () => void onClearAllAudioFiles(),
                  storageBusyKey !== null,
                )}
            </div>
          </div>

          {/* Search & sort */}
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search
                className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                style={{ color: "var(--text-muted)" }}
              />
              <input
                type="text"
                value={mediaSearch}
                onChange={(e) => setMediaSearch(e.target.value)}
                placeholder="Search offline ebooks and audio files..."
                className="w-full h-8 pl-8 pr-2.5 rounded-lg border text-xs outline-none"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              />
            </div>
            <button
              type="button"
              onClick={() => setMediaSortBySize((v) => !v)}
              className="h-8 px-2.5 rounded-lg border text-xs font-medium shrink-0 cursor-pointer"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              Sort: {mediaSortBySize ? "Largest" : "Name"}
            </button>
          </div>

          {/* Contextual Orphan Alert */}
          {((mediaFilter !== "audio" && orphanBlobs.length > 0) ||
            (mediaFilter !== "ebooks" && audioOrphanBlobs.length > 0)) && (
            <div
              className="p-3 rounded-xl border flex flex-wrap items-center justify-between gap-2"
              style={{
                backgroundColor: "var(--bg-surface-subtle)",
                borderColor: "var(--warning)",
              }}
            >
              <div className="flex items-center gap-2 text-xs">
                <AlertTriangle
                  className="w-4 h-4 shrink-0"
                  style={{ color: "var(--warning)" }}
                />
                <span>
                  {mediaFilter === "ebooks" ? (
                    <>
                      <strong>{orphanBlobs.length}</strong> orphaned ebook{" "}
                      {orphanBlobs.length === 1 ? "file" : "files"} (
                      {formatFileSize(orphanBytes)})
                    </>
                  ) : mediaFilter === "audio" ? (
                    <>
                      <strong>{audioOrphanBlobs.length}</strong> orphaned audio{" "}
                      {audioOrphanBlobs.length === 1 ? "file" : "files"} (
                      {formatFileSize(audioOrphanBytes)})
                    </>
                  ) : (
                    <>
                      <strong>{totalOrphanCount}</strong> orphaned media{" "}
                      {totalOrphanCount === 1 ? "file" : "files"} (
                      {formatFileSize(totalOrphanBytes)}) not linked to any
                      item
                    </>
                  )}
                </span>
              </div>
              <button
                type="button"
                disabled={storageBusyKey !== null}
                onClick={() =>
                  void (mediaFilter === "ebooks"
                    ? onCleanBookOrphans()
                    : mediaFilter === "audio"
                      ? onCleanAudioOrphans()
                      : handleCleanAllOrphans())
                }
                className="h-7 px-2.5 rounded-lg text-[11px] font-semibold disabled:opacity-50 cursor-pointer"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-fg)",
                }}
              >
                {storageBusyKey === "clean-orphans" ||
                storageBusyKey === "clean-audio-orphans"
                  ? "Cleaning…"
                  : "Clean Orphans"}
              </button>
            </div>
          )}

          {/* Media list */}
          {unifiedMediaItems.length === 0 ? (
            <div
              className="p-6 rounded-xl border text-center text-xs"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-muted)",
              }}
            >
              {mediaSearch.trim()
                ? `No stored files match "${mediaSearch}".`
                : "No binary ebook or audio files stored in IndexedDB."}
            </div>
          ) : (
            <div
              className="rounded-xl border divide-y max-h-80 overflow-y-auto"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
            >
              {unifiedMediaItems.map((item) => {
                const actionKey =
                  item.kind === "ebook"
                    ? `blob-${item.id}`
                    : `audioblob-${item.id}`;
                return (
                  <div
                    key={`${item.kind}-${item.id}`}
                    className="px-3.5 py-2.5 flex items-center justify-between gap-3"
                    style={{ borderColor: "var(--border-subtle)" }}
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      {item.kind === "ebook" ? (
                        <BookOpen
                          className="w-4 h-4 shrink-0 mt-0.5"
                          style={{ color: "var(--evergreen)" }}
                        />
                      ) : (
                        <Headphones
                          className="w-4 h-4 shrink-0 mt-0.5"
                          style={{ color: "var(--accent)" }}
                        />
                      )}
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="text-xs font-semibold truncate">
                            {item.title}
                          </span>
                          {item.isOrphan && (
                            <span
                              className="text-[10px] font-medium px-1.5 py-0.5 rounded border shrink-0"
                              style={{
                                borderColor: "var(--warning)",
                                color: "var(--warning)",
                              }}
                            >
                              Orphan
                            </span>
                          )}
                        </div>
                        <div
                          className="text-[11px] font-mono tabular-nums truncate"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {formatFileSize(item.byteLength)} · {item.subtitle}
                        </div>
                      </div>
                    </div>

                    {renderConfirmButton(
                      actionKey,
                      item.isOrphan
                        ? "Delete Blob"
                        : item.kind === "ebook"
                          ? "Delete Book"
                          : "Delete Track",
                      () =>
                        void (item.kind === "ebook"
                          ? onDeleteBookOrBlob(item.id)
                          : onDeleteAudioOrBlob(item.id)),
                      storageBusyKey === actionKey,
                      true,
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
