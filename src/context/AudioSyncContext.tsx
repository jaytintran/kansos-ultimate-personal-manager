import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  R2PushConflictModal,
  type R2ConflictAction,
} from "../components/R2PushConflictModal";
import { AndroidPullDestinationModal } from "../components/library/AndroidPullDestinationModal";
import {
  downloadSingleAudioTrackFromR2,
  inspectAudioPushConflict,
  isAudioSyncConfigured,
  loadAudioSyncConfig,
  pullAudioFromR2,
  pushAudioToR2,
  saveAudioSyncConfig,
  type AudioDownloadTargetRef,
  type AudioPushConflictInfo,
  type AudioR2Manifest,
  type AudioSyncConfig,
  type AudioSyncSnapshotInput,
} from "../lib/audioSync";
import {
  BOOK_SYNC_CONFIG_CHANGED_EVENT,
  type BookSyncProgress,
  type ResolvedAndroidPullDestination,
} from "../lib/bookSync";
import { isAndroidCapacitor } from "../utils/androidSaf";
import { formatSyncFailure, isDeviceOffline } from "../lib/syncErrors";
import { useWorkspace } from "./WorkspaceContext";

interface AudioSyncContextValue {
  audioSyncConfig: AudioSyncConfig;
  isConfigured: boolean;
  isGistDisabled: boolean;
  updateAudioSyncConfig: (patch: Partial<AudioSyncConfig>) => void;
  syncBusy: "push" | "pull" | "download" | null;
  downloadingTrackIds: Set<string>;
  syncError: string | null;
  lastSyncSummary: string | null;
  pushAudio: () => Promise<boolean>;
  pullAudio: () => Promise<boolean>;
  downloadAudioTrack: (target: AudioDownloadTargetRef) => Promise<boolean>;
  cancelSync: () => void;
  clearSyncError: () => void;
}

const AudioSyncContext = createContext<AudioSyncContextValue | null>(null);

let currentAudioSyncProgress: BookSyncProgress | null = null;
const audioSyncProgressListeners = new Set<() => void>();

function setSharedAudioSyncProgress(
  next:
    | BookSyncProgress
    | null
    | ((prev: BookSyncProgress | null) => BookSyncProgress | null),
) {
  currentAudioSyncProgress =
    typeof next === "function" ? next(currentAudioSyncProgress) : next;
  for (const listener of audioSyncProgressListeners) {
    listener();
  }
}

function subscribeAudioSyncProgress(listener: () => void) {
  audioSyncProgressListeners.add(listener);
  return () => {
    audioSyncProgressListeners.delete(listener);
  };
}

function getAudioSyncProgressSnapshot() {
  return currentAudioSyncProgress;
}

export function useAudioSyncProgress(): BookSyncProgress | null {
  return useSyncExternalStore(
    subscribeAudioSyncProgress,
    getAudioSyncProgressSnapshot,
    getAudioSyncProgressSnapshot,
  );
}

interface PendingAudioPullPrompt {
  trackTitle?: string;
  resolve: (choice: {
    destination: ResolvedAndroidPullDestination;
    rememberPreference: boolean;
  } | null) => void;
}

interface PendingAudioPushConflictPrompt {
  conflict: AudioPushConflictInfo;
  resolve: (action: R2ConflictAction) => void;
}

export const AudioSyncProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const {
    workspace,
    syncProvider,
    pushToast,
    updateAudioTrack,
    upsertPulledAudioTrack,
    applyAudioSyncPulled,
  } = useWorkspace();

  const [audioSyncConfig, setAudioSyncConfig] = useState<AudioSyncConfig>(() =>
    loadAudioSyncConfig(),
  );
  const [sharedWorkerRevision, setSharedWorkerRevision] = useState(0);
  const setSyncProgress = setSharedAudioSyncProgress;
  const [syncBusy, setSyncBusy] = useState<
    "push" | "pull" | "download" | null
  >(null);
  const [downloadingTrackIds, setDownloadingTrackIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [syncError, setSyncError] = useState<string | null>(null);
  const [lastSyncSummary, setLastSyncSummary] = useState<string | null>(null);
  const [pendingPullPrompt, setPendingPullPrompt] =
    useState<PendingAudioPullPrompt | null>(null);
  const [pendingPushConflict, setPendingPushConflict] =
    useState<PendingAudioPushConflictPrompt | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);
  const configRef = useRef<AudioSyncConfig>(audioSyncConfig);
  configRef.current = audioSyncConfig;
  const pullAudioRef = useRef<(manifest?: AudioR2Manifest) => Promise<boolean>>(
    async () => false,
  );
  const pushAudioRef = useRef<() => Promise<boolean>>(async () => false);
  const downloadAudioTrackRef = useRef<
    (target: AudioDownloadTargetRef) => Promise<boolean>
  >(async () => false);

  useEffect(() => {
    const onSharedChange = () => setSharedWorkerRevision((v) => v + 1);
    window.addEventListener(BOOK_SYNC_CONFIG_CHANGED_EVENT, onSharedChange);
    return () => {
      window.removeEventListener(
        BOOK_SYNC_CONFIG_CHANGED_EVENT,
        onSharedChange,
      );
    };
  }, []);

  const isGistDisabled = syncProvider === "gist";

  const isConfigured = useMemo(() => {
    void sharedWorkerRevision;
    return isAudioSyncConfigured(audioSyncConfig);
  }, [audioSyncConfig, sharedWorkerRevision]);

  const updateAudioSyncConfig = useCallback(
    (patch: Partial<AudioSyncConfig>) => {
      setAudioSyncConfig((prev) => {
        const next: AudioSyncConfig = { ...prev, ...patch };
        saveAudioSyncConfig(next);
        configRef.current = next;
        return next;
      });
    },
    [],
  );

  const clearSyncError = useCallback(() => {
    setSyncError(null);
  }, []);

  const cancelSync = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      setSharedAudioSyncProgress((prev) =>
        prev
          ? { ...prev, phase: "cancelling", message: "Cancelling sync..." }
          : null,
      );
    }
  }, []);

  const resolvePullDestination = useCallback(
    async (
      trackTitle?: string,
    ): Promise<ResolvedAndroidPullDestination | null> => {
      if (!isAndroidCapacitor()) {
        return { mode: "indexeddb" };
      }
      const cfg = configRef.current;
      if (cfg.androidPullTarget === "indexeddb") {
        return { mode: "indexeddb" };
      }
      if (
        cfg.androidPullTarget === "android-uri" &&
        cfg.androidPullFolderUri
      ) {
        return {
          mode: "android-uri",
          folderUri: cfg.androidPullFolderUri,
          folderName: cfg.androidPullFolderName,
        };
      }

      const choice = await new Promise<{
        destination: ResolvedAndroidPullDestination;
        rememberPreference: boolean;
      } | null>((resolve) => {
        setPendingPullPrompt({ trackTitle, resolve });
      });

      if (!choice) return null;

      if (choice.rememberPreference) {
        updateAudioSyncConfig({
          androidPullTarget: choice.destination.mode,
          ...(choice.destination.mode === "android-uri"
            ? {
                androidPullFolderUri: choice.destination.folderUri,
                androidPullFolderName: choice.destination.folderName,
              }
            : {}),
        });
      } else if (
        choice.destination.mode === "android-uri" &&
        choice.destination.folderUri
      ) {
        updateAudioSyncConfig({
          androidPullFolderUri: choice.destination.folderUri,
          androidPullFolderName: choice.destination.folderName,
        });
      }

      return choice.destination;
    },
    [updateAudioSyncConfig],
  );

  const buildSnapshot = useCallback((): AudioSyncSnapshotInput => {
    return {
      tracks: workspace.audioTracks ?? [],
      audioFolders: workspace.audioFolders ?? [],
      audioPlaylists: workspace.audioPlaylists ?? [],
      audioMixPresets: workspace.audioMixPresets ?? [],
    };
  }, [workspace]);

  const executePullAudio = useCallback(
    async (prefetchedManifest?: AudioR2Manifest): Promise<boolean> => {
      if (isGistDisabled) {
        const msg =
          "Audio R2 Push & Pull is disabled while GitHub Gist Sync is active.";
        setSyncError(msg);
        pushToast(msg, "neutral");
        return false;
      }
      const cfg = configRef.current;
      if (!isAudioSyncConfigured(cfg)) {
        const msg = "Configure Cloudflare Worker URL and Bearer Token first.";
        setSyncError(msg);
        pushToast(msg, "error", { title: "Audio Sync not configured" });
        return false;
      }
      if (isDeviceOffline()) {
        const formatted = formatSyncFailure({
          action: "pull",
          target: "Audio Library R2",
          offlinePrecheck: true,
        });
        setSyncError(formatted.detail);
        pushToast(formatted.detail, formatted.tone, {
          title: formatted.title,
          kind: formatted.kind,
          action: {
            label: "Retry",
            onClick: () => void pullAudioRef.current(prefetchedManifest),
          },
        });
        return false;
      }

      const destination = await resolvePullDestination();
      if (!destination) return false;

      const controller = new AbortController();
      abortControllerRef.current = controller;
      setSyncBusy("pull");
      setSyncError(null);
      setSyncProgress({
        direction: "pull",
        phase: "preparing",
        message: "Connecting to Cloudflare R2...",
        currentItem: 0,
        totalItems: 0,
        bytesTransferred: 0,
        totalBytes: 0,
      });

      try {
        const result = await pullAudioFromR2(
          buildSnapshot(),
          cfg,
          destination,
          {
            signal: controller.signal,
            onProgress: (p) => setSyncProgress(p),
            prefetchedManifest,
          },
        );

        if (result.mergedAudio) {
          applyAudioSyncPulled(result.mergedAudio);
        } else if (result.updatedTrackPatches.size > 0) {
          for (const [trackId, patch] of result.updatedTrackPatches.entries()) {
            updateAudioTrack(trackId, patch);
          }
        }

        updateAudioSyncConfig({
          lastPulledAt: result.updatedAt,
          lastRemoteManifestUpdatedAt:
            result.remoteManifestUpdatedAt > 0
              ? result.remoteManifestUpdatedAt
              : cfg.lastRemoteManifestUpdatedAt ?? null,
        });

        const parts: string[] = [];
        if (result.downloadedFilesCount > 0) {
          parts.push(
            `downloaded ${result.downloadedFilesCount} ${result.downloadedFilesCount === 1 ? "track" : "tracks"}`,
          );
        }
        if (result.metadataMerged) {
          parts.push("metadata, folders & playlists merged");
        }
        if (result.downloadedFilesCount === 0 && result.alreadyLocalCount > 0) {
          parts.push(`${result.alreadyLocalCount} already local`);
        }
        const summary =
          parts.length > 0
            ? `Audio pull complete: ${parts.join(", ")}`
            : "Audio pull complete: library is up to date";

        setLastSyncSummary(summary);
        pushToast(summary, "success");
        return true;
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          setLastSyncSummary("Audio pull cancelled");
          pushToast("Audio pull cancelled", "neutral");
          return false;
        }
        const formatted = formatSyncFailure({
          action: "pull",
          target: "Audio Library R2",
          err,
        });
        setSyncError(formatted.detail);
        pushToast(formatted.detail, formatted.tone, {
          title: formatted.title,
          kind: formatted.kind,
          action: {
            label: "Retry",
            onClick: () => void pullAudioRef.current(prefetchedManifest),
          },
        });
        return false;
      } finally {
        abortControllerRef.current = null;
        setSyncBusy(null);
        setSyncProgress(null);
      }
    },
    [
      isGistDisabled,
      resolvePullDestination,
      buildSnapshot,
      applyAudioSyncPulled,
      updateAudioTrack,
      updateAudioSyncConfig,
      pushToast,
    ],
  );
  pullAudioRef.current = executePullAudio;

  const pushAudio = useCallback(async (): Promise<boolean> => {
    if (syncBusy || pendingPushConflict) return false;
    if (isGistDisabled) {
      const msg =
        "Audio R2 Push & Pull is disabled while GitHub Gist Sync is active.";
      setSyncError(msg);
      pushToast(msg, "neutral");
      return false;
    }
    const cfg = configRef.current;
    if (!isAudioSyncConfigured(cfg)) {
      const msg = "Configure Cloudflare Worker URL and Bearer Token first.";
      setSyncError(msg);
      pushToast(msg, "error", { title: "Audio Sync not configured" });
      return false;
    }
    if (isDeviceOffline()) {
      const formatted = formatSyncFailure({
        action: "push",
        target: "Audio Library R2",
        offlinePrecheck: true,
      });
      setSyncError(formatted.detail);
      pushToast(formatted.detail, formatted.tone, {
        title: formatted.title,
        kind: formatted.kind,
        action: {
          label: "Retry",
          onClick: () => void pushAudioRef.current(),
        },
      });
      return false;
    }

    const initialSnapshot = buildSnapshot();
    const checkController = new AbortController();
    abortControllerRef.current = checkController;
    setSyncBusy("push");
    setSyncError(null);
    setSyncProgress({
      direction: "push",
      phase: "checking",
      message: "Checking Cloudflare R2 audio library status...",
      currentItem: 0,
      totalItems: 0,
      bytesTransferred: 0,
      totalBytes: 0,
    });

    let activeManifest: AudioR2Manifest | undefined;

    try {
      const inspection = await inspectAudioPushConflict(
        initialSnapshot,
        cfg,
        checkController.signal,
      );
      activeManifest = inspection.manifest;

      if (inspection.conflict) {
        abortControllerRef.current = null;
        setSyncBusy(null);
        setSyncProgress(null);

        const choice = await new Promise<R2ConflictAction>((resolve) => {
          setPendingPushConflict({
            conflict: inspection.conflict!,
            resolve,
          });
        });

        if (choice === "cancel") {
          return false;
        }

        if (choice === "pull") {
          return executePullAudio(inspection.conflict.manifest);
        }

        if (choice === "pull-and-push") {
          const destination = await resolvePullDestination();
          if (!destination) return false;

          const mergeController = new AbortController();
          abortControllerRef.current = mergeController;
          setSyncBusy("pull");
          setSyncError(null);
          setSyncProgress({
            direction: "pull",
            phase: "preparing",
            message: "Pulling & merging newer cloud audio...",
            currentItem: 0,
            totalItems: 0,
            bytesTransferred: 0,
            totalBytes: 0,
          });

          try {
            const pullResult = await pullAudioFromR2(
              initialSnapshot,
              cfg,
              destination,
              {
                signal: mergeController.signal,
                onProgress: (p) => setSyncProgress(p),
                prefetchedManifest: inspection.conflict.manifest,
              },
            );

            let snapshotToPush: AudioSyncSnapshotInput = initialSnapshot;
            if (pullResult.mergedAudio) {
              applyAudioSyncPulled(pullResult.mergedAudio);
              snapshotToPush = pullResult.mergedAudio;
            } else if (pullResult.updatedTrackPatches.size > 0) {
              const patchedTracks = initialSnapshot.tracks.map((t) => {
                const patch = pullResult.updatedTrackPatches.get(t.id);
                return patch ? { ...t, ...patch } : t;
              });
              for (const [trackId, patch] of pullResult.updatedTrackPatches.entries()) {
                updateAudioTrack(trackId, patch);
              }
              snapshotToPush = {
                ...initialSnapshot,
                tracks: patchedTracks,
              };
            }

            setSyncBusy("push");
            setSyncProgress({
              direction: "push",
              phase: "preparing",
              message: "Pushing merged audio library to Cloudflare R2...",
              currentItem: 0,
              totalItems: 0,
              bytesTransferred: 0,
              totalBytes: 0,
            });

            const pushResult = await pushAudioToR2(snapshotToPush, cfg, {
              signal: mergeController.signal,
              onProgress: (p) => setSyncProgress(p),
              onTrackHashResolved: (trackId, fileHash) => {
                updateAudioTrack(trackId, { fileHash });
              },
              prefetchedManifest: inspection.conflict.manifest,
            });

            updateAudioSyncConfig({
              lastPulledAt: pullResult.updatedAt,
              lastPushedAt: pushResult.updatedAt,
              lastRemoteManifestUpdatedAt: pushResult.updatedAt,
            });

            const parts: string[] = [];
            if (pullResult.downloadedFilesCount > 0) {
              parts.push(`pulled ${pullResult.downloadedFilesCount}`);
            }
            if (pullResult.metadataMerged) {
              parts.push("merged audio library");
            }
            if (pushResult.uploadedFilesCount > 0) {
              parts.push(`pushed ${pushResult.uploadedFilesCount}`);
            }
            const summary =
              parts.length > 0
                ? `Audio Pull & Push complete: ${parts.join(", ")}`
                : "Audio Pull & Push complete: library is up to date";

            setLastSyncSummary(summary);
            pushToast(summary, "success");
            return true;
          } catch (err) {
            if (err instanceof DOMException && err.name === "AbortError") {
              setLastSyncSummary("Audio sync cancelled");
              pushToast("Audio sync cancelled", "neutral");
              return false;
            }
            const formatted = formatSyncFailure({
              action: "sync",
              target: "Audio Library R2",
              err,
            });
            setSyncError(formatted.detail);
            pushToast(formatted.detail, formatted.tone, {
              title: formatted.title,
              kind: formatted.kind,
              action: {
                label: "Retry",
                onClick: () => void pushAudioRef.current(),
              },
            });
            return false;
          } finally {
            abortControllerRef.current = null;
            setSyncBusy(null);
            setSyncProgress(null);
          }
        }

        const overwriteController = new AbortController();
        abortControllerRef.current = overwriteController;
        setSyncBusy("push");
        setSyncError(null);
        setSyncProgress({
          direction: "push",
          phase: "preparing",
          message: "Preparing audio tracks to overwrite R2...",
          currentItem: 0,
          totalItems: 0,
          bytesTransferred: 0,
          totalBytes: 0,
        });
      }

      const activeController = abortControllerRef.current!;
      const result = await pushAudioToR2(initialSnapshot, cfg, {
        signal: activeController.signal,
        onProgress: (p) => setSyncProgress(p),
        onTrackHashResolved: (trackId, fileHash) => {
          updateAudioTrack(trackId, { fileHash });
        },
        prefetchedManifest: activeManifest,
      });

      updateAudioSyncConfig({
        lastPushedAt: result.updatedAt,
        lastRemoteManifestUpdatedAt: result.updatedAt,
      });

      const parts: string[] = [];
      if (result.uploadedFilesCount > 0) {
        parts.push(
          `uploaded ${result.uploadedFilesCount} ${result.uploadedFilesCount === 1 ? "track" : "tracks"}`,
        );
      }
      if (result.skippedDuplicateFilesCount > 0) {
        parts.push(`${result.skippedDuplicateFilesCount} already in R2`);
      }
      if (result.uploadedCoversCount > 0) {
        parts.push(`${result.uploadedCoversCount} covers`);
      }
      if (result.metadataSynced) {
        parts.push("metadata & playlists synced");
      }
      const summary =
        parts.length > 0
          ? `Audio push complete: ${parts.join(", ")}`
          : "Audio push complete: everything already up to date";

      setLastSyncSummary(summary);
      pushToast(summary, "success");
      return true;
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        setLastSyncSummary("Audio push cancelled");
        pushToast("Audio push cancelled", "neutral");
        return false;
      }
      const formatted = formatSyncFailure({
        action: "push",
        target: "Audio Library R2",
        err,
      });
      setSyncError(formatted.detail);
      pushToast(formatted.detail, formatted.tone, {
        title: formatted.title,
        kind: formatted.kind,
        action: {
          label: "Retry",
          onClick: () => void pushAudioRef.current(),
        },
      });
      return false;
    } finally {
      abortControllerRef.current = null;
      setSyncBusy(null);
      setSyncProgress(null);
    }
  }, [
    syncBusy,
    pendingPushConflict,
    isGistDisabled,
    buildSnapshot,
    executePullAudio,
    resolvePullDestination,
    applyAudioSyncPulled,
    updateAudioTrack,
    updateAudioSyncConfig,
    pushToast,
  ]);
  pushAudioRef.current = pushAudio;

  const pullAudio = useCallback(async (): Promise<boolean> => {
    if (syncBusy || pendingPushConflict) return false;
    return executePullAudio();
  }, [syncBusy, pendingPushConflict, executePullAudio]);

  const downloadAudioTrack = useCallback(
    async (target: AudioDownloadTargetRef): Promise<boolean> => {
      if (syncBusy || pendingPushConflict) {
        pushToast("Another audio sync transfer is currently running.", "neutral");
        return false;
      }
      if (isGistDisabled) {
        const msg =
          "Audio R2 Pull is disabled while GitHub Gist Sync is active.";
        setSyncError(msg);
        pushToast(msg, "neutral");
        return false;
      }
      const cfg = configRef.current;
      if (!isAudioSyncConfigured(cfg)) {
        const msg =
          "Configure Cloudflare R2 Sync in Settings to pull audio files.";
        setSyncError(msg);
        pushToast(msg, "error", { title: "Audio Sync not configured" });
        return false;
      }
      if (isDeviceOffline()) {
        const formatted = formatSyncFailure({
          action: "download",
          target: `"${target.title}"`,
          offlinePrecheck: true,
        });
        setSyncError(formatted.detail);
        pushToast(formatted.detail, formatted.tone, {
          title: formatted.title,
          kind: formatted.kind,
          action: {
            label: "Retry",
            onClick: () => void downloadAudioTrackRef.current(target),
          },
        });
        return false;
      }

      const destination = await resolvePullDestination(target.title);
      if (!destination) return false;

      const controller = new AbortController();
      abortControllerRef.current = controller;
      setSyncBusy("download");
      setSyncError(null);
      setDownloadingTrackIds((prev) => new Set(prev).add(target.id));
      setSyncProgress({
        direction: "download",
        phase: "preparing",
        message: `Preparing download for "${target.title}"...`,
        currentItem: 1,
        totalItems: 1,
        currentBookTitle: target.title,
        bytesTransferred: 0,
        totalBytes: target.fileSize || 0,
      });

      try {
        const { patch, remoteMeta } = await downloadSingleAudioTrackFromR2(
          target,
          cfg,
          destination,
          {
            signal: controller.signal,
            onProgress: (p) => setSyncProgress(p),
          },
        );
        upsertPulledAudioTrack(target.id, patch, remoteMeta);
        const summary = `Downloaded "${target.title}"`;
        setLastSyncSummary(summary);
        pushToast(summary, "success");
        return true;
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          pushToast(`Cancelled download for "${target.title}"`, "neutral");
          return false;
        }
        const formatted = formatSyncFailure({
          action: "download",
          target: `"${target.title}"`,
          err,
        });
        setSyncError(formatted.detail);
        pushToast(formatted.detail, formatted.tone, {
          title: formatted.title,
          kind: formatted.kind,
          action: {
            label: "Retry",
            onClick: () => void downloadAudioTrackRef.current(target),
          },
        });
        return false;
      } finally {
        abortControllerRef.current = null;
        setSyncBusy(null);
        setSyncProgress(null);
        setDownloadingTrackIds((prev) => {
          const next = new Set(prev);
          next.delete(target.id);
          return next;
        });
      }
    },
    [
      syncBusy,
      pendingPushConflict,
      isGistDisabled,
      resolvePullDestination,
      upsertPulledAudioTrack,
      pushToast,
    ],
  );
  downloadAudioTrackRef.current = downloadAudioTrack;

  const value = useMemo<AudioSyncContextValue>(
    () => ({
      audioSyncConfig,
      isConfigured,
      isGistDisabled,
      updateAudioSyncConfig,
      syncBusy,
      downloadingTrackIds,
      syncError,
      lastSyncSummary,
      pushAudio,
      pullAudio,
      downloadAudioTrack,
      cancelSync,
      clearSyncError,
    }),
    [
      audioSyncConfig,
      isConfigured,
      isGistDisabled,
      updateAudioSyncConfig,
      syncBusy,
      downloadingTrackIds,
      syncError,
      lastSyncSummary,
      pushAudio,
      pullAudio,
      downloadAudioTrack,
      cancelSync,
      clearSyncError,
    ],
  );

  return (
    <AudioSyncContext.Provider value={value}>
      {children}
      <AndroidPullDestinationModal
        variant="audio"
        isOpen={Boolean(pendingPullPrompt)}
        bookTitle={pendingPullPrompt?.trackTitle}
        initialFolderUri={audioSyncConfig.androidPullFolderUri}
        initialFolderName={audioSyncConfig.androidPullFolderName}
        onConfirm={(destination, rememberPreference) => {
          const pending = pendingPullPrompt;
          setPendingPullPrompt(null);
          pending?.resolve({ destination, rememberPreference });
        }}
        onCancel={() => {
          const pending = pendingPullPrompt;
          setPendingPullPrompt(null);
          pending?.resolve(null);
        }}
      />
      {pendingPushConflict && (
        <R2PushConflictModal
          isOpen
          mode="audio"
          reason={pendingPushConflict.conflict.reason}
          cloudTimestamp={pendingPushConflict.conflict.cloudUpdatedAt}
          localTimestamp={pendingPushConflict.conflict.localLastSyncedAt}
          cloudCounts={pendingPushConflict.conflict.cloudCounts}
          localCounts={pendingPushConflict.conflict.localCounts}
          busyAction={null}
          onAction={(action) => {
            const pending = pendingPushConflict;
            setPendingPushConflict(null);
            pending.resolve(action);
          }}
        />
      )}
    </AudioSyncContext.Provider>
  );
};

export function useAudioSync(): AudioSyncContextValue {
  const ctx = useContext(AudioSyncContext);
  if (!ctx) {
    throw new Error("useAudioSync must be used within an AudioSyncProvider");
  }
  return ctx;
}
