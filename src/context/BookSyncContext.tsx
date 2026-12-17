import React, {
  createContext,
  useCallback,
  useContext,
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
  downloadSingleBookFromR2,
  inspectBookPushConflict,
  isBookSyncConfigured,
  loadBookSyncConfig,
  pullLibraryFromR2,
  pushLibraryToR2,
  saveBookSyncConfig,
  type BookPushConflictInfo,
  type BookSyncConfig,
  type BookSyncProgress,
  type BookSyncSnapshotInput,
  type R2Manifest,
  type ResolvedAndroidPullDestination,
} from "../lib/bookSync";
import type { BookRecord } from "../types/library";
import { isAndroidCapacitor } from "../utils/androidSaf";
import { formatSyncFailure, isDeviceOffline } from "../lib/syncErrors";
import { useWorkspace } from "./WorkspaceContext";

interface BookSyncContextValue {
  bookSyncConfig: BookSyncConfig;
  isConfigured: boolean;
  updateBookSyncConfig: (patch: Partial<BookSyncConfig>) => void;
  syncBusy: "push" | "pull" | "download" | null;
  downloadingBookIds: Set<string>;
  syncError: string | null;
  lastSyncSummary: string | null;
  pushBooks: () => Promise<boolean>;
  pullBooks: () => Promise<boolean>;
  downloadBook: (book: BookRecord) => Promise<boolean>;
  cancelSync: () => void;
  clearSyncError: () => void;
}

const BookSyncContext = createContext<BookSyncContextValue | null>(null);

let currentSyncProgress: BookSyncProgress | null = null;
const syncProgressListeners = new Set<() => void>();

function setSharedSyncProgress(
  next:
    | BookSyncProgress
    | null
    | ((prev: BookSyncProgress | null) => BookSyncProgress | null),
) {
  currentSyncProgress =
    typeof next === "function" ? next(currentSyncProgress) : next;
  for (const listener of syncProgressListeners) {
    listener();
  }
}

function subscribeSyncProgress(listener: () => void) {
  syncProgressListeners.add(listener);
  return () => {
    syncProgressListeners.delete(listener);
  };
}

function getSyncProgressSnapshot() {
  return currentSyncProgress;
}

export function useBookSyncProgress(): BookSyncProgress | null {
  return useSyncExternalStore(
    subscribeSyncProgress,
    getSyncProgressSnapshot,
    getSyncProgressSnapshot,
  );
}

interface PendingPullPrompt {
  bookTitle?: string;
  resolve: (choice: {
    destination: ResolvedAndroidPullDestination;
    rememberPreference: boolean;
  } | null) => void;
}

interface PendingBookPushConflictPrompt {
  conflict: BookPushConflictInfo;
  resolve: (action: R2ConflictAction) => void;
}

export const BookSyncProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const {
    workspace,
    pushToast,
    updateBook,
    updateLibraryState,
    applyBookSyncPulledLibrary,
  } = useWorkspace();

  const [bookSyncConfig, setBookSyncConfig] = useState<BookSyncConfig>(() =>
    loadBookSyncConfig(),
  );
  const setSyncProgress = setSharedSyncProgress;
  const [syncBusy, setSyncBusy] = useState<
    "push" | "pull" | "download" | null
  >(null);
  const [downloadingBookIds, setDownloadingBookIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [syncError, setSyncError] = useState<string | null>(null);
  const [lastSyncSummary, setLastSyncSummary] = useState<string | null>(null);
  const [pendingPullPrompt, setPendingPullPrompt] =
    useState<PendingPullPrompt | null>(null);
  const [pendingPushConflict, setPendingPushConflict] =
    useState<PendingBookPushConflictPrompt | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);
  const configRef = useRef<BookSyncConfig>(bookSyncConfig);
  configRef.current = bookSyncConfig;
  const pullBooksRef = useRef<(manifest?: R2Manifest) => Promise<boolean>>(
    async () => false,
  );
  const pushBooksRef = useRef<() => Promise<boolean>>(async () => false);
  const downloadBookRef = useRef<(book: BookRecord) => Promise<boolean>>(
    async () => false,
  );

  const isConfigured = useMemo(
    () => isBookSyncConfigured(bookSyncConfig),
    [bookSyncConfig],
  );

  const updateBookSyncConfig = useCallback((patch: Partial<BookSyncConfig>) => {
    setBookSyncConfig((prev) => {
      const next: BookSyncConfig = { ...prev, ...patch };
      saveBookSyncConfig(next);
      configRef.current = next;
      return next;
    });
  }, []);

  const clearSyncError = useCallback(() => {
    setSyncError(null);
  }, []);

  const cancelSync = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      setSharedSyncProgress((prev) =>
        prev
          ? { ...prev, phase: "cancelling", message: "Cancelling sync..." }
          : null,
      );
    }
  }, []);

  const resolvePullDestination = useCallback(
    async (bookTitle?: string): Promise<ResolvedAndroidPullDestination | null> => {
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
        setPendingPullPrompt({ bookTitle, resolve });
      });

      if (!choice) return null;

      if (choice.rememberPreference) {
        updateBookSyncConfig({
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
        updateBookSyncConfig({
          androidPullFolderUri: choice.destination.folderUri,
          androidPullFolderName: choice.destination.folderName,
        });
      }

      return choice.destination;
    },
    [updateBookSyncConfig],
  );

  const buildSnapshot = useCallback((): BookSyncSnapshotInput => {
    return {
      books: workspace.books,
      libraryFolders: workspace.libraryFolders ?? [],
      libraryCategories: workspace.libraryCategories ?? [],
      libraryViewFolders: workspace.libraryViewFolders ?? [],
      bookBookmarks: workspace.bookBookmarks ?? [],
      bookHighlights: workspace.bookHighlights ?? [],
    };
  }, [workspace]);

  const executePullBooks = useCallback(
    async (prefetchedManifest?: R2Manifest): Promise<boolean> => {
      const cfg = configRef.current;
      if (!isBookSyncConfigured(cfg)) {
        const msg = "Configure Cloudflare Worker URL and Bearer Token first.";
        setSyncError(msg);
        pushToast(msg, "error", { title: "Book Sync not configured" });
        return false;
      }
      if (isDeviceOffline()) {
        const formatted = formatSyncFailure({
          action: "pull",
          target: "Book Library R2",
          offlinePrecheck: true,
        });
        setSyncError(formatted.detail);
        pushToast(formatted.detail, formatted.tone, {
          title: formatted.title,
          kind: formatted.kind,
          action: {
            label: "Retry",
            onClick: () => void pullBooksRef.current(prefetchedManifest),
          },
        });
        return false;
      }

      const destination = await resolvePullDestination();
      if (!destination) {
        return false;
      }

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
        const result = await pullLibraryFromR2(
          buildSnapshot(),
          cfg,
          destination,
          {
            signal: controller.signal,
            onProgress: (p) => setSyncProgress(p),
            prefetchedManifest,
          },
        );

        if (result.mergedLibrary) {
          applyBookSyncPulledLibrary(result.mergedLibrary);
        } else if (result.updatedBookPatches.size > 0) {
          updateLibraryState((prev) => ({
            books: prev.books.map((b) => {
              const patch = result.updatedBookPatches.get(b.id);
              return patch ? { ...b, ...patch } : b;
            }),
          }));
        }

        updateBookSyncConfig({
          lastPulledAt: result.updatedAt,
          lastRemoteManifestUpdatedAt:
            result.remoteManifestUpdatedAt > 0
              ? result.remoteManifestUpdatedAt
              : cfg.lastRemoteManifestUpdatedAt ?? null,
        });

        const parts: string[] = [];
        if (result.downloadedFilesCount > 0) {
          parts.push(
            `downloaded ${result.downloadedFilesCount} ${result.downloadedFilesCount === 1 ? "book" : "books"}`,
          );
        }
        if (result.metadataMerged) {
          parts.push("metadata & annotations merged");
        }
        if (result.downloadedFilesCount === 0 && result.alreadyLocalCount > 0) {
          parts.push(`${result.alreadyLocalCount} already local`);
        }
        const summary =
          parts.length > 0
            ? `Pull complete: ${parts.join(", ")}`
            : "Pull complete: Library is up to date";

        setLastSyncSummary(summary);
        pushToast(summary, "success", { kind: "sync" });
        return true;
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          setLastSyncSummary("Pull cancelled");
          pushToast("Book pull cancelled", "neutral", { kind: "sync" });
          return false;
        }
        const formatted = formatSyncFailure({
          action: "pull",
          target: "Book Library R2",
          err,
        });
        setSyncError(formatted.detail);
        pushToast(formatted.detail, formatted.tone, {
          title: formatted.title,
          kind: formatted.kind,
          action: {
            label: "Retry",
            onClick: () => void pullBooksRef.current(prefetchedManifest),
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
      resolvePullDestination,
      buildSnapshot,
      applyBookSyncPulledLibrary,
      updateLibraryState,
      updateBookSyncConfig,
      pushToast,
    ],
  );
  pullBooksRef.current = executePullBooks;

  const pushBooks = useCallback(async (): Promise<boolean> => {
    if (syncBusy || pendingPushConflict) return false;
    const cfg = configRef.current;
    if (!isBookSyncConfigured(cfg)) {
      const msg = "Configure Cloudflare Worker URL and Bearer Token first.";
      setSyncError(msg);
      pushToast(msg, "error", { title: "Book Sync not configured" });
      return false;
    }
    if (isDeviceOffline()) {
      const formatted = formatSyncFailure({
        action: "push",
        target: "Book Library R2",
        offlinePrecheck: true,
      });
      setSyncError(formatted.detail);
      pushToast(formatted.detail, formatted.tone, {
        title: formatted.title,
        kind: formatted.kind,
        action: {
          label: "Retry",
          onClick: () => void pushBooksRef.current(),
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
      message: "Checking Cloudflare R2 library status...",
      currentItem: 0,
      totalItems: 0,
      bytesTransferred: 0,
      totalBytes: 0,
    });

    let activeManifest: R2Manifest | undefined;

    try {
      const inspection = await inspectBookPushConflict(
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
          return executePullBooks(inspection.conflict.manifest);
        }

        if (choice === "pull-and-push") {
          const destination = await resolvePullDestination();
          if (!destination) {
            return false;
          }

          const mergeController = new AbortController();
          abortControllerRef.current = mergeController;
          setSyncBusy("pull");
          setSyncError(null);
          setSyncProgress({
            direction: "pull",
            phase: "preparing",
            message: "Pulling & merging newer cloud books...",
            currentItem: 0,
            totalItems: 0,
            bytesTransferred: 0,
            totalBytes: 0,
          });

          try {
            const pullResult = await pullLibraryFromR2(
              initialSnapshot,
              cfg,
              destination,
              {
                signal: mergeController.signal,
                onProgress: (p) => setSyncProgress(p),
                prefetchedManifest: inspection.conflict.manifest,
              },
            );

            let snapshotToPush: BookSyncSnapshotInput = initialSnapshot;
            if (pullResult.mergedLibrary) {
              applyBookSyncPulledLibrary(pullResult.mergedLibrary);
              snapshotToPush = pullResult.mergedLibrary;
            } else if (pullResult.updatedBookPatches.size > 0) {
              const patchedBooks = initialSnapshot.books.map((b) => {
                const patch = pullResult.updatedBookPatches.get(b.id);
                return patch ? { ...b, ...patch } : b;
              });
              updateLibraryState((prev) => ({
                books: prev.books.map((b) => {
                  const patch = pullResult.updatedBookPatches.get(b.id);
                  return patch ? { ...b, ...patch } : b;
                }),
              }));
              snapshotToPush = {
                ...initialSnapshot,
                books: patchedBooks,
              };
            }

            setSyncBusy("push");
            setSyncProgress({
              direction: "push",
              phase: "preparing",
              message: "Pushing merged library to Cloudflare R2...",
              currentItem: 0,
              totalItems: 0,
              bytesTransferred: 0,
              totalBytes: 0,
            });

            const pushResult = await pushLibraryToR2(snapshotToPush, cfg, {
              signal: mergeController.signal,
              onProgress: (p) => setSyncProgress(p),
              onBookHashResolved: (bookId, fileHash) => {
                updateBook(bookId, { fileHash });
              },
              prefetchedManifest: inspection.conflict.manifest,
            });

            updateBookSyncConfig({
              lastPulledAt: pullResult.updatedAt,
              lastPushedAt: pushResult.updatedAt,
              lastRemoteManifestUpdatedAt: pushResult.updatedAt,
            });

            const parts: string[] = [];
            if (pullResult.downloadedFilesCount > 0) {
              parts.push(`pulled ${pullResult.downloadedFilesCount}`);
            }
            if (pullResult.metadataMerged) {
              parts.push("merged library");
            }
            if (pushResult.uploadedFilesCount > 0) {
              parts.push(`pushed ${pushResult.uploadedFilesCount}`);
            }
            const summary =
              parts.length > 0
                ? `Pull & Push complete: ${parts.join(", ")}`
                : "Pull & Push complete: library is up to date";

            setLastSyncSummary(summary);
            pushToast(summary, "success", { kind: "sync" });
            return true;
          } catch (err) {
            if (err instanceof DOMException && err.name === "AbortError") {
              setLastSyncSummary("Sync cancelled");
              pushToast("Book sync cancelled", "neutral", { kind: "sync" });
              return false;
            }
            const formatted = formatSyncFailure({
              action: "sync",
              target: "Book Library R2",
              err,
            });
            setSyncError(formatted.detail);
            pushToast(formatted.detail, formatted.tone, {
              title: formatted.title,
              kind: formatted.kind,
              action: {
                label: "Retry",
                onClick: () => void pushBooksRef.current(),
              },
            });
            return false;
          } finally {
            abortControllerRef.current = null;
            setSyncBusy(null);
            setSyncProgress(null);
          }
        }
        // choice === "overwrite": fall through and run push with prefetched manifest
        const overwriteController = new AbortController();
        abortControllerRef.current = overwriteController;
        setSyncBusy("push");
        setSyncError(null);
        setSyncProgress({
          direction: "push",
          phase: "preparing",
          message: "Preparing books to overwrite R2...",
          currentItem: 0,
          totalItems: 0,
          bytesTransferred: 0,
          totalBytes: 0,
        });
      }

      const activeController = abortControllerRef.current!;
      const result = await pushLibraryToR2(initialSnapshot, cfg, {
        signal: activeController.signal,
        onProgress: (p) => setSyncProgress(p),
        onBookHashResolved: (bookId, fileHash) => {
          updateBook(bookId, { fileHash });
        },
        prefetchedManifest: activeManifest,
      });

      updateBookSyncConfig({
        lastPushedAt: result.updatedAt,
        lastRemoteManifestUpdatedAt: result.updatedAt,
      });

      const parts: string[] = [];
      if (result.uploadedFilesCount > 0) {
        parts.push(
          `uploaded ${result.uploadedFilesCount} ${result.uploadedFilesCount === 1 ? "book" : "books"}`,
        );
      }
      if (result.skippedDuplicateFilesCount > 0) {
        parts.push(`${result.skippedDuplicateFilesCount} already in R2`);
      }
      if (result.uploadedCoversCount > 0) {
        parts.push(`${result.uploadedCoversCount} covers`);
      }
      if (result.metadataSynced) {
        parts.push("metadata & folders synced");
      }
      const summary =
        parts.length > 0
          ? `Push complete: ${parts.join(", ")}`
          : "Push complete: everything already up to date";

      setLastSyncSummary(summary);
      pushToast(summary, "success", { kind: "sync" });
      return true;
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        setLastSyncSummary("Push cancelled");
        pushToast("Book push cancelled", "neutral", { kind: "sync" });
        return false;
      }
      const formatted = formatSyncFailure({
        action: "push",
        target: "Book Library R2",
        err,
      });
      setSyncError(formatted.detail);
      pushToast(formatted.detail, formatted.tone, {
        title: formatted.title,
        kind: formatted.kind,
        action: {
          label: "Retry",
          onClick: () => void pushBooksRef.current(),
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
    buildSnapshot,
    executePullBooks,
    resolvePullDestination,
    applyBookSyncPulledLibrary,
    updateLibraryState,
    updateBook,
    updateBookSyncConfig,
    pushToast,
  ]);
  pushBooksRef.current = pushBooks;

  const pullBooks = useCallback(async (): Promise<boolean> => {
    if (syncBusy || pendingPushConflict) return false;
    return executePullBooks();
  }, [syncBusy, pendingPushConflict, executePullBooks]);

  const downloadBook = useCallback(
    async (book: BookRecord): Promise<boolean> => {
      if (syncBusy || pendingPushConflict) {
        pushToast("Another book sync transfer is currently running.", "neutral");
        return false;
      }
      const cfg = configRef.current;
      if (!isBookSyncConfigured(cfg)) {
        const msg =
          "Configure Cloudflare R2 Book Sync in Settings to download books.";
        setSyncError(msg);
        pushToast(msg, "error", { title: "Book Sync not configured" });
        return false;
      }
      if (isDeviceOffline()) {
        const formatted = formatSyncFailure({
          action: "download",
          target: `"${book.title}"`,
          offlinePrecheck: true,
        });
        setSyncError(formatted.detail);
        pushToast(formatted.detail, formatted.tone, {
          title: formatted.title,
          kind: formatted.kind,
          action: {
            label: "Retry",
            onClick: () => void downloadBookRef.current(book),
          },
        });
        return false;
      }

      const destination = await resolvePullDestination(book.title);
      if (!destination) {
        return false;
      }

      const controller = new AbortController();
      abortControllerRef.current = controller;
      setSyncBusy("download");
      setSyncError(null);
      setDownloadingBookIds((prev) => new Set(prev).add(book.id));
      setSyncProgress({
        direction: "download",
        phase: "preparing",
        message: `Preparing download for "${book.title}"...`,
        currentItem: 1,
        totalItems: 1,
        currentBookTitle: book.title,
        bytesTransferred: 0,
        totalBytes: book.fileSize || 0,
      });

      try {
        const patch = await downloadSingleBookFromR2(book, cfg, destination, {
          signal: controller.signal,
          onProgress: (p) => setSyncProgress(p),
        });
        updateBook(book.id, patch);
        const summary = `Downloaded "${book.title}"`;
        setLastSyncSummary(summary);
        pushToast(summary, "success", { kind: "sync" });
        return true;
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          pushToast(`Cancelled download for "${book.title}"`, "neutral", {
            kind: "sync",
          });
          return false;
        }
        const formatted = formatSyncFailure({
          action: "download",
          target: `"${book.title}"`,
          err,
        });
        setSyncError(formatted.detail);
        pushToast(formatted.detail, formatted.tone, {
          title: formatted.title,
          kind: formatted.kind,
          action: {
            label: "Retry",
            onClick: () => void downloadBookRef.current(book),
          },
        });
        return false;
      } finally {
        abortControllerRef.current = null;
        setSyncBusy(null);
        setSyncProgress(null);
        setDownloadingBookIds((prev) => {
          const next = new Set(prev);
          next.delete(book.id);
          return next;
        });
      }
    },
    [syncBusy, pendingPushConflict, resolvePullDestination, updateBook, pushToast],
  );
  downloadBookRef.current = downloadBook;

  const value = useMemo<BookSyncContextValue>(
    () => ({
      bookSyncConfig,
      isConfigured,
      updateBookSyncConfig,
      syncBusy,
      downloadingBookIds,
      syncError,
      lastSyncSummary,
      pushBooks,
      pullBooks,
      downloadBook,
      cancelSync,
      clearSyncError,
    }),
    [
      bookSyncConfig,
      isConfigured,
      updateBookSyncConfig,
      syncBusy,
      downloadingBookIds,
      syncError,
      lastSyncSummary,
      pushBooks,
      pullBooks,
      downloadBook,
      cancelSync,
      clearSyncError,
    ],
  );

  return (
    <BookSyncContext.Provider value={value}>
      {children}
      <AndroidPullDestinationModal
        isOpen={Boolean(pendingPullPrompt)}
        bookTitle={pendingPullPrompt?.bookTitle}
        initialFolderUri={bookSyncConfig.androidPullFolderUri}
        initialFolderName={bookSyncConfig.androidPullFolderName}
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
          mode="books"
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
    </BookSyncContext.Provider>
  );
};

export function useBookSync(): BookSyncContextValue {
  const ctx = useContext(BookSyncContext);
  if (!ctx) {
    throw new Error("useBookSync must be used within a BookSyncProvider");
  }
  return ctx;
}
