import { useCallback, useEffect, useRef, useState } from "react";

export interface UseBodyDraftSyncOptions {
  /** Active entity identifier (e.g., noteId, listItemId, contactId, entryId) */
  entityId: string;
  /** Resolved persisted content from IndexedDB or inline store */
  persistedContent: string;
  /** True while IndexedDB is asynchronously loading for `entityId` */
  isLoading?: boolean;
  /** Commit handler receiving `(entityId, nextContent)` so rapid entity switches flush safely to the prior entity */
  onCommit: (entityId: string, content: string) => void;
  /** Debounce delay in ms (defaults to 350ms) */
  debounceMs?: number;
  /** Optional normalization when comparing/hydrating initial persisted content (e.g., `ensureRichHtml`) */
  normalizeInitial?: (raw: string) => string;
}

export interface UseBodyDraftSyncResult {
  draft: string;
  setDraft: (next: string) => void;
  flushNow: () => void;
}

/**
 * Shared fast-debounce autosave + async IndexedDB hydration guard + guaranteed flush hook.
 * Safely flushes dirty edits on entity switch, blur, visibilitychange, pagehide, and unmount
 * without letting an async IDB hydration race overwrite an active edit or leak a prior entity's draft.
 */
export function useBodyDraftSync({
  entityId,
  persistedContent,
  isLoading = false,
  onCommit,
  debounceMs = 350,
  normalizeInitial,
}: UseBodyDraftSyncOptions): UseBodyDraftSyncResult {
  const resolveInitial = useCallback(
    (raw: string) => (normalizeInitial ? normalizeInitial(raw) : raw),
    [normalizeInitial],
  );

  const [draft, setDraftState] = useState<string>(() =>
    resolveInitial(persistedContent),
  );

  const activeEntityIdRef = useRef<string>(entityId);
  const draftRef = useRef<string>(draft);
  const lastSavedRef = useRef<string>(draft);
  const wasLoadingRef = useRef<boolean>(isLoading);
  const localEditSeqRef = useRef<number>(0);
  const debounceTimerRef = useRef<number | null>(null);
  const onCommitRef = useRef(onCommit);
  onCommitRef.current = onCommit;

  const clearPendingTimer = useCallback(() => {
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
  }, []);

  const flushFor = useCallback(
    (targetId: string) => {
      clearPendingTimer();
      if (!targetId) return;
      if (wasLoadingRef.current && targetId === activeEntityIdRef.current) {
        return;
      }
      if (draftRef.current !== lastSavedRef.current) {
        const toSave = draftRef.current;
        lastSavedRef.current = toSave;
        onCommitRef.current(targetId, toSave);
      }
    },
    [clearPendingTimer],
  );

  const flushNow = useCallback(() => {
    flushFor(activeEntityIdRef.current);
  }, [flushFor]);

  // Synchronously flush previous entity and reset draft when entityId changes
  useEffect(() => {
    const prevId = activeEntityIdRef.current;
    if (prevId !== entityId) {
      flushFor(prevId);
      activeEntityIdRef.current = entityId;
      const nextInitial = resolveInitial(persistedContent);
      draftRef.current = nextInitial;
      lastSavedRef.current = nextInitial;
      wasLoadingRef.current = isLoading;
      localEditSeqRef.current = 0;
      setDraftState(nextInitial);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entityId]);

  // Hydrate incoming persisted content when IDB finishes loading OR external sync updates an untouched buffer
  useEffect(() => {
    if (activeEntityIdRef.current !== entityId) return;
    const prevWasLoading = wasLoadingRef.current;
    wasLoadingRef.current = isLoading;

    const nextResolved = resolveInitial(persistedContent);

    if (
      prevWasLoading &&
      !isLoading &&
      (localEditSeqRef.current === 0 || draftRef.current === lastSavedRef.current)
    ) {
      clearPendingTimer();
      draftRef.current = nextResolved;
      lastSavedRef.current = nextResolved;
      setDraftState(nextResolved);
      return;
    }

    if (
      !isLoading &&
      draftRef.current === lastSavedRef.current &&
      nextResolved !== lastSavedRef.current
    ) {
      draftRef.current = nextResolved;
      lastSavedRef.current = nextResolved;
      setDraftState(nextResolved);
    }
  }, [entityId, persistedContent, isLoading, resolveInitial, clearPendingTimer]);

  // Debounced save
  const setDraft = useCallback(
    (next: string) => {
      localEditSeqRef.current += 1;
      draftRef.current = next;
      setDraftState(next);

      const currentId = activeEntityIdRef.current;
      if (!currentId || wasLoadingRef.current) return;

      clearPendingTimer();
      debounceTimerRef.current = window.setTimeout(() => {
        debounceTimerRef.current = null;
        if (activeEntityIdRef.current !== currentId) return;
        if (draftRef.current !== lastSavedRef.current) {
          const toSave = draftRef.current;
          lastSavedRef.current = toSave;
          onCommitRef.current(currentId, toSave);
        }
      }, debounceMs);
    },
    [clearPendingTimer, debounceMs],
  );

  // Flush on pagehide, visibilitychange (hidden), and unmount
  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === "hidden") {
        flushNow();
      }
    };
    const handlePageHide = () => {
      flushNow();
    };
    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("pagehide", handlePageHide);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("pagehide", handlePageHide);
      flushNow();
    };
  }, [flushNow]);

  return { draft, setDraft, flushNow };
}
