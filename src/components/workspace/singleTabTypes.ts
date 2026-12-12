export interface SingleTabRecord<T> {
  id: string;
  history: T[];
  historyIndex: number;
}

const MAX_TAB_HISTORY = 40;

export function generateSingleTabId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `tab_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `tab_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function createSingleTab<T>(
  destination: T,
  id: string = generateSingleTabId(),
): SingleTabRecord<T> {
  return {
    id,
    history: [destination],
    historyIndex: 0,
  };
}

export function getActiveDestination<T>(
  tab: SingleTabRecord<T> | null | undefined,
): T | null {
  if (!tab || tab.history.length === 0) return null;
  const clampedIdx = Math.max(
    0,
    Math.min(tab.historyIndex, tab.history.length - 1),
  );
  return tab.history[clampedIdx] ?? null;
}

export function canTabGoBack<T>(
  tab: SingleTabRecord<T> | null | undefined,
): boolean {
  return Boolean(tab && tab.historyIndex > 0);
}

export function canTabGoForward<T>(
  tab: SingleTabRecord<T> | null | undefined,
): boolean {
  return Boolean(tab && tab.historyIndex < tab.history.length - 1);
}

export function pushDestinationToTab<T>(
  tab: SingleTabRecord<T>,
  destination: T,
  isSame?: (a: T, b: T) => boolean,
): SingleTabRecord<T> {
  const current = getActiveDestination(tab);
  if (current !== null && isSame && isSame(current, destination)) {
    // Replace current entry cleanly so refreshed params/snapshots stay current
    const nextHistory = [...tab.history];
    nextHistory[Math.max(0, Math.min(tab.historyIndex, nextHistory.length - 1))] =
      destination;
    return {
      ...tab,
      history: nextHistory,
    };
  }

  const base = tab.history.slice(0, tab.historyIndex + 1);
  let nextHistory = [...base, destination];
  if (nextHistory.length > MAX_TAB_HISTORY) {
    nextHistory = nextHistory.slice(nextHistory.length - MAX_TAB_HISTORY);
  }
  return {
    ...tab,
    history: nextHistory,
    historyIndex: nextHistory.length - 1,
  };
}

export function stepTabHistory<T>(
  tab: SingleTabRecord<T>,
  delta: -1 | 1,
): SingleTabRecord<T> {
  if (tab.history.length === 0) return tab;
  const nextIndex = Math.max(
    0,
    Math.min(tab.historyIndex + delta, tab.history.length - 1),
  );
  if (nextIndex === tab.historyIndex) return tab;
  return {
    ...tab,
    historyIndex: nextIndex,
  };
}

export function reorderSingleTabs<T>(
  tabs: SingleTabRecord<T>[],
  draggedId: string,
  targetId: string,
  position: "before" | "after",
): SingleTabRecord<T>[] {
  if (draggedId === targetId) return tabs;
  const fromIdx = tabs.findIndex((t) => t.id === draggedId);
  if (fromIdx === -1) return tabs;
  const next = [...tabs];
  const [moved] = next.splice(fromIdx, 1);
  const targetIdx = next.findIndex((t) => t.id === targetId);
  if (targetIdx === -1) return tabs;
  const insertIdx = position === "after" ? targetIdx + 1 : targetIdx;
  next.splice(insertIdx, 0, moved);
  return next;
}
