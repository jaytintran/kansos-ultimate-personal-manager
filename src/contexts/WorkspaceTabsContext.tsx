import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type {
  ViewTabPool,
  WorkspaceHistoryEntry,
  WorkspaceTab,
  WorkspaceTabIcon,
  WorkspaceTabJumpRequest,
  WorkspaceTabSessions,
  WorkspaceTabView,
  WorkspaceTabViewState,
} from "../types/workspaceTabs";

const STORAGE_KEY_V2 = "kanso.workspaceTabs.v2";
const LEGACY_STORAGE_KEY_V1 = "kanso.workspaceTabs.v1";
export const MAX_MOUNTED_WORKSPACE_TABS = 6;
const MAX_HISTORY_PER_TAB = 50;

const ALL_TAB_VIEWS: WorkspaceTabView[] = ["notes", "lists", "ai-vault"];

export function isWorkspaceTabView(view: string): view is WorkspaceTabView {
  return view === "notes" || view === "lists" || view === "ai-vault";
}

function generateTabId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `wtab-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
}

export function getDefaultTabTitle(
  view: WorkspaceTabView,
  isHomePicker = false,
): string {
  if (isHomePicker) return "New Tab";
  switch (view) {
    case "notes":
      return "All Notes";
    case "lists":
      return "Inbox";
    case "ai-vault":
      return "All AI Chats";
  }
}

export function getDefaultScopeKey(view: WorkspaceTabView): string {
  switch (view) {
    case "notes":
      return "smart:all";
    case "lists":
      return "smart:inbox";
    case "ai-vault":
      return "ai:all";
  }
}

export function getDefaultTabIcon(
  view: WorkspaceTabView,
  isHomePicker = false,
): WorkspaceTabIcon {
  if (isHomePicker) return { kind: "home" };
  return { kind: "view", view };
}

function cloneViewState(state: WorkspaceTabViewState): WorkspaceTabViewState {
  try {
    return JSON.parse(JSON.stringify(state || {})) as WorkspaceTabViewState;
  } catch {
    return {};
  }
}

function createTab(options?: {
  view?: WorkspaceTabView;
  entityId?: string | null;
  scopeKey?: string | null;
  title?: string;
  icon?: WorkspaceTabIcon;
  isHomePicker?: boolean;
  isPinned?: boolean;
  viewState?: WorkspaceTabViewState;
}): WorkspaceTab {
  const view = options?.view ?? "notes";
  const isHomePicker = Boolean(options?.isHomePicker);
  const entityId = isHomePicker ? null : (options?.entityId ?? null);
  const scopeKey = isHomePicker
    ? null
    : (options?.scopeKey ?? getDefaultScopeKey(view));
  const title = options?.title ?? getDefaultTabTitle(view, isHomePicker);
  const icon = options?.icon ?? getDefaultTabIcon(view, isHomePicker);
  const initialEntry: WorkspaceHistoryEntry = {
    view,
    entityId,
    scopeKey,
    title,
    isHomePicker,
  };
  return {
    id: generateTabId(),
    activeView: view,
    entityId,
    scopeKey,
    isHomePicker,
    title,
    icon,
    historyStack: [initialEntry],
    historyIndex: 0,
    isPinned: Boolean(options?.isPinned),
    viewState: options?.viewState ? cloneViewState(options.viewState) : {},
  };
}

function normalizeTabsOrder(tabs: WorkspaceTab[]): WorkspaceTab[] {
  const pinned: WorkspaceTab[] = [];
  const unpinned: WorkspaceTab[] = [];
  for (const tab of tabs) {
    if (tab.isPinned) pinned.push(tab);
    else unpinned.push(tab);
  }
  return [...pinned, ...unpinned];
}

function sanitizeStoredTab(
  raw: unknown,
  forcedView?: WorkspaceTabView,
): WorkspaceTab | null {
  if (!raw || typeof raw !== "object") return null;
  const candidate = raw as Partial<WorkspaceTab>;
  const id = typeof candidate.id === "string" && candidate.id ? candidate.id : null;
  if (!id) return null;

  const activeView: WorkspaceTabView =
    forcedView ??
    (isWorkspaceTabView(String(candidate.activeView || ""))
      ? (candidate.activeView as WorkspaceTabView)
      : "notes");
  const isHomePicker = Boolean(candidate.isHomePicker);
  const entityId =
    !isHomePicker && typeof candidate.entityId === "string" && candidate.entityId
      ? candidate.entityId
      : null;
  const scopeKey =
    !isHomePicker && typeof candidate.scopeKey === "string" && candidate.scopeKey
      ? candidate.scopeKey
      : isHomePicker
        ? null
        : getDefaultScopeKey(activeView);
  const title =
    typeof candidate.title === "string" && candidate.title.trim()
      ? candidate.title
      : getDefaultTabTitle(activeView, isHomePicker);

  const icon: WorkspaceTabIcon =
    candidate.icon &&
    typeof candidate.icon === "object" &&
    (candidate.icon.kind === "home" ||
      candidate.icon.kind === "view" ||
      candidate.icon.kind === "emoji")
      ? candidate.icon
      : getDefaultTabIcon(activeView, isHomePicker);

  let historyStack: WorkspaceHistoryEntry[] = [];
  if (Array.isArray(candidate.historyStack)) {
    historyStack = candidate.historyStack
      .filter((item): item is WorkspaceHistoryEntry => {
        if (!item || typeof item !== "object") return false;
        return isWorkspaceTabView(String((item as WorkspaceHistoryEntry).view));
      })
      .map((item) => ({
        view: forcedView ?? item.view,
        entityId:
          !item.isHomePicker && typeof item.entityId === "string" && item.entityId
            ? item.entityId
            : null,
        scopeKey:
          !item.isHomePicker && typeof item.scopeKey === "string" && item.scopeKey
            ? item.scopeKey
            : item.isHomePicker
              ? null
              : getDefaultScopeKey(forcedView ?? item.view),
        title:
          typeof item.title === "string" && item.title.trim()
            ? item.title
            : getDefaultTabTitle(forcedView ?? item.view, Boolean(item.isHomePicker)),
        isHomePicker: Boolean(item.isHomePicker),
      }))
      .slice(-MAX_HISTORY_PER_TAB);
  }

  if (historyStack.length === 0) {
    historyStack = [
      {
        view: activeView,
        entityId,
        scopeKey,
        title,
        isHomePicker,
      },
    ];
  }

  const rawIndex =
    typeof candidate.historyIndex === "number" &&
    Number.isInteger(candidate.historyIndex)
      ? candidate.historyIndex
      : historyStack.length - 1;
  const historyIndex = Math.max(0, Math.min(historyStack.length - 1, rawIndex));

  return {
    id,
    activeView,
    entityId,
    scopeKey,
    isHomePicker,
    title,
    icon,
    historyStack,
    historyIndex,
    isPinned: Boolean(candidate.isPinned),
    viewState:
      candidate.viewState && typeof candidate.viewState === "object"
        ? candidate.viewState
        : {},
  };
}

interface PersistedWorkspaceTabsPayloadV2 {
  sessions: WorkspaceTabSessions;
  mountedOrder: string[];
}

interface LegacyPersistedWorkspaceTabsPayloadV1 {
  tabs?: unknown[];
  activeTabId?: string;
  mountedOrder?: unknown[];
}

function buildDefaultPool(view: WorkspaceTabView): ViewTabPool {
  const initial = createTab({
    view,
    entityId: null,
    scopeKey: getDefaultScopeKey(view),
    isHomePicker: false,
  });
  return {
    tabs: [initial],
    activeTabId: initial.id,
  };
}

function sanitizePool(
  rawPool: Partial<ViewTabPool> | undefined,
  view: WorkspaceTabView,
): ViewTabPool {
  const sanitized = Array.isArray(rawPool?.tabs)
    ? rawPool.tabs
        .map((t) => sanitizeStoredTab(t, view))
        .filter((t): t is WorkspaceTab => Boolean(t))
    : [];
  if (sanitized.length === 0) {
    return buildDefaultPool(view);
  }
  const ordered = normalizeTabsOrder(sanitized);
  const tabIds = new Set(ordered.map((t) => t.id));
  const activeTabId =
    typeof rawPool?.activeTabId === "string" && tabIds.has(rawPool.activeTabId)
      ? rawPool.activeTabId
      : ordered[0].id;
  return {
    tabs: ordered,
    activeTabId,
  };
}

function collectAllTabIds(sessions: WorkspaceTabSessions): Set<string> {
  const ids = new Set<string>();
  for (const view of ALL_TAB_VIEWS) {
    for (const tab of sessions[view].tabs) {
      ids.add(tab.id);
    }
  }
  return ids;
}

function loadInitialState(
  defaultView: WorkspaceTabView,
): PersistedWorkspaceTabsPayloadV2 {
  if (typeof localStorage !== "undefined") {
    try {
      const rawV2 = localStorage.getItem(STORAGE_KEY_V2);
      if (rawV2) {
        const parsed = JSON.parse(rawV2) as Partial<PersistedWorkspaceTabsPayloadV2>;
        if (parsed && parsed.sessions && typeof parsed.sessions === "object") {
          const sessions: WorkspaceTabSessions = {
            notes: sanitizePool(parsed.sessions.notes, "notes"),
            lists: sanitizePool(parsed.sessions.lists, "lists"),
            "ai-vault": sanitizePool(parsed.sessions["ai-vault"], "ai-vault"),
          };
          const validIds = collectAllTabIds(sessions);
          const rawMounted = Array.isArray(parsed.mountedOrder)
            ? parsed.mountedOrder.filter(
                (id): id is string => typeof id === "string" && validIds.has(id),
              )
            : [];
          const defaultActive = sessions[defaultView].activeTabId;
          const mountedOrder = [
            defaultActive,
            ...rawMounted.filter((id) => id !== defaultActive),
          ].slice(0, MAX_MOUNTED_WORKSPACE_TABS);
          return { sessions, mountedOrder };
        }
      }

      // One-time migration from v1 shared tab array into isolated per-view pools
      const rawV1 = localStorage.getItem(LEGACY_STORAGE_KEY_V1);
      if (rawV1) {
        const parsedV1 = JSON.parse(rawV1) as LegacyPersistedWorkspaceTabsPayloadV1;
        const sanitizedV1 = Array.isArray(parsedV1.tabs)
          ? parsedV1.tabs
              .map((t) => sanitizeStoredTab(t))
              .filter((t): t is WorkspaceTab => Boolean(t))
          : [];
        const byView: Record<WorkspaceTabView, WorkspaceTab[]> = {
          notes: [],
          lists: [],
          "ai-vault": [],
        };
        for (const tab of sanitizedV1) {
          byView[tab.activeView].push(tab);
        }
        const sessions: WorkspaceTabSessions = {
          notes:
            byView.notes.length > 0
              ? sanitizePool(
                  {
                    tabs: byView.notes,
                    activeTabId: parsedV1.activeTabId,
                  },
                  "notes",
                )
              : buildDefaultPool("notes"),
          lists:
            byView.lists.length > 0
              ? sanitizePool(
                  {
                    tabs: byView.lists,
                    activeTabId: parsedV1.activeTabId,
                  },
                  "lists",
                )
              : buildDefaultPool("lists"),
          "ai-vault":
            byView["ai-vault"].length > 0
              ? sanitizePool(
                  {
                    tabs: byView["ai-vault"],
                    activeTabId: parsedV1.activeTabId,
                  },
                  "ai-vault",
                )
              : buildDefaultPool("ai-vault"),
        };
        const validIds = collectAllTabIds(sessions);
        const rawMounted = Array.isArray(parsedV1.mountedOrder)
          ? parsedV1.mountedOrder.filter(
              (id): id is string => typeof id === "string" && validIds.has(id),
            )
          : [];
        const defaultActive = sessions[defaultView].activeTabId;
        const mountedOrder = [
          defaultActive,
          ...rawMounted.filter((id) => id !== defaultActive),
        ].slice(0, MAX_MOUNTED_WORKSPACE_TABS);
        return { sessions, mountedOrder };
      }
    } catch {
      // Fallback to clean pools
    }
  }

  const sessions: WorkspaceTabSessions = {
    notes: buildDefaultPool("notes"),
    lists: buildDefaultPool("lists"),
    "ai-vault": buildDefaultPool("ai-vault"),
  };
  return {
    sessions,
    mountedOrder: [sessions[defaultView].activeTabId],
  };
}

function findTabLocation(
  sessions: WorkspaceTabSessions,
  tabId: string,
): { view: WorkspaceTabView; tab: WorkspaceTab; index: number } | null {
  for (const view of ALL_TAB_VIEWS) {
    const idx = sessions[view].tabs.findIndex((t) => t.id === tabId);
    if (idx !== -1) {
      return { view, tab: sessions[view].tabs[idx], index: idx };
    }
  }
  return null;
}

export interface OpenNewTabOptions {
  view?: WorkspaceTabView;
  entityId?: string | null;
  scopeKey?: string | null;
  title?: string;
  icon?: WorkspaceTabIcon;
  isHomePicker?: boolean;
  activate?: boolean;
  afterTabId?: string;
  initialViewState?: WorkspaceTabViewState;
}

export interface NavigateTabOptions {
  view: WorkspaceTabView;
  entityId: string | null;
  scopeKey?: string | null;
  title: string;
  icon?: WorkspaceTabIcon;
  isHomePicker?: boolean;
  replaceCurrent?: boolean;
}

interface WorkspaceTabsContextValue {
  sessions: WorkspaceTabSessions;
  allTabs: WorkspaceTab[];
  mountedOrder: string[];
  jumpRequestsByTabId: Record<string, WorkspaceTabJumpRequest>;
  getPoolForView: (view: WorkspaceTabView) => ViewTabPool;
  getTabsForView: (view: WorkspaceTabView) => WorkspaceTab[];
  getActiveTabForView: (view: WorkspaceTabView) => WorkspaceTab;
  openNewTab: (options?: OpenNewTabOptions) => WorkspaceTab;
  activateTab: (tabId: string) => WorkspaceTab | null;
  closeTab: (tabId: string) => void;
  closeOtherTabs: (tabId: string) => void;
  togglePinTab: (tabId: string) => void;
  duplicateTab: (tabId: string) => WorkspaceTab | null;
  reorderTabs: (
    dragTabId: string,
    targetTabId: string,
    position: "before" | "after",
  ) => void;
  navigateTab: (tabId: string, target: NavigateTabOptions) => void;
  openLinkFromTab: (
    sourceTabId: string,
    payload: {
      view: WorkspaceTabView;
      entityId: string | null;
      scopeKey?: string | null;
      title: string;
      icon?: WorkspaceTabIcon;
      newTab: boolean;
      activate?: boolean;
    },
  ) => { handledInNewTab: boolean; targetTab: WorkspaceTab | null };
  syncTabMetadata: (
    tabId: string,
    patch: {
      entityId?: string | null;
      scopeKey?: string | null;
      title?: string;
      icon?: WorkspaceTabIcon;
      view?: WorkspaceTabView;
      isHomePicker?: boolean;
      pushHistory?: boolean;
    },
  ) => void;
  updateTabViewState: (tabId: string, patch: WorkspaceTabViewState) => void;
  goBack: (tabId: string) => WorkspaceHistoryEntry | null;
  goForward: (tabId: string) => WorkspaceHistoryEntry | null;
  canGoBack: (tabId: string) => boolean;
  canGoForward: (tabId: string) => boolean;
  issueJumpRequest: (
    tabId: string,
    view: WorkspaceTabView,
    entityId: string | null,
    opts?: { scopeKey?: string | null; returnToRoot?: boolean },
  ) => void;
}

const WorkspaceTabsContext = createContext<WorkspaceTabsContextValue | null>(
  null,
);

function buildPreseededViewState(
  view: WorkspaceTabView,
  entityId: string | null,
): WorkspaceTabViewState {
  if (!entityId) return {};
  if (view === "notes") {
    return {
      notes: {
        openTabIds: [entityId],
        activeTabId: entityId,
      },
    };
  }
  if (view === "lists") {
    return {
      lists: {
        openTabIds: [entityId],
        activeTabKey: entityId,
      },
    };
  }
  return {
    aiVault: {
      openTabIds: [entityId],
      activeTabKey: entityId,
    },
  };
}

export const WorkspaceTabsProvider: React.FC<{
  defaultView?: WorkspaceTabView;
  children: React.ReactNode;
}> = ({ defaultView = "notes", children }) => {
  const [state, setState] = useState<PersistedWorkspaceTabsPayloadV2>(() =>
    loadInitialState(defaultView),
  );
  const stateRef = useRef(state);
  stateRef.current = state;

  const jumpNonceRef = useRef(1);
  const [jumpRequestsByTabId, setJumpRequestsByTabId] = useState<
    Record<string, WorkspaceTabJumpRequest>
  >({});

  // Persist locally to this device only
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_V2, JSON.stringify(state));
    } catch {
      // Ignore storage quota issues
    }
  }, [state]);

  const issueJumpRequest = useCallback(
    (
      tabId: string,
      view: WorkspaceTabView,
      entityId: string | null,
      opts?: { scopeKey?: string | null; returnToRoot?: boolean },
    ) => {
      jumpNonceRef.current += 1;
      const nonce = jumpNonceRef.current;
      setJumpRequestsByTabId((prev) => ({
        ...prev,
        [tabId]: {
          view,
          entityId,
          scopeKey: opts?.scopeKey ?? null,
          returnToRoot: opts?.returnToRoot,
          nonce,
        },
      }));
    },
    [],
  );

  const getPoolForView = useCallback(
    (view: WorkspaceTabView): ViewTabPool => state.sessions[view],
    [state.sessions],
  );

  const getTabsForView = useCallback(
    (view: WorkspaceTabView): WorkspaceTab[] => state.sessions[view].tabs,
    [state.sessions],
  );

  const getActiveTabForView = useCallback(
    (view: WorkspaceTabView): WorkspaceTab => {
      const pool = state.sessions[view];
      return pool.tabs.find((t) => t.id === pool.activeTabId) || pool.tabs[0];
    },
    [state.sessions],
  );

  const allTabs = useMemo<WorkspaceTab[]>(
    () => [
      ...state.sessions.notes.tabs,
      ...state.sessions.lists.tabs,
      ...state.sessions["ai-vault"].tabs,
    ],
    [state.sessions],
  );

  const openNewTab = useCallback(
    (options?: OpenNewTabOptions): WorkspaceTab => {
      const view = options?.view ?? "notes";
      const isHomePicker = options?.isHomePicker ?? (options?.entityId ? false : true);
      const entityId = isHomePicker ? null : (options?.entityId ?? null);
      const scopeKey = isHomePicker
        ? null
        : (options?.scopeKey ?? getDefaultScopeKey(view));
      const initialViewState =
        options?.initialViewState ?? buildPreseededViewState(view, entityId);
      const created = createTab({
        view,
        entityId,
        scopeKey,
        title: options?.title,
        icon: options?.icon,
        isHomePicker,
        viewState: initialViewState,
      });

      const shouldActivate = options?.activate !== false;
      setState((prev) => {
        const pool = prev.sessions[view];
        let nextTabs: WorkspaceTab[];
        if (options?.afterTabId) {
          const anchorIdx = pool.tabs.findIndex(
            (t) => t.id === options.afterTabId,
          );
          if (anchorIdx >= 0) {
            nextTabs = normalizeTabsOrder([
              ...pool.tabs.slice(0, anchorIdx + 1),
              created,
              ...pool.tabs.slice(anchorIdx + 1),
            ]);
          } else {
            nextTabs = normalizeTabsOrder([...pool.tabs, created]);
          }
        } else {
          nextTabs = normalizeTabsOrder([...pool.tabs, created]);
        }

        const nextActiveId = shouldActivate ? created.id : pool.activeTabId;
        const nextMounted = shouldActivate
          ? [
              created.id,
              ...prev.mountedOrder.filter((id) => id !== created.id),
            ].slice(0, MAX_MOUNTED_WORKSPACE_TABS)
          : prev.mountedOrder;

        return {
          sessions: {
            ...prev.sessions,
            [view]: {
              tabs: nextTabs,
              activeTabId: nextActiveId,
            },
          },
          mountedOrder: nextMounted,
        };
      });

      return created;
    },
    [],
  );

  const activateTab = useCallback((tabId: string): WorkspaceTab | null => {
    const loc = findTabLocation(stateRef.current.sessions, tabId);
    if (!loc) return null;
    setState((prev) => {
      const currentLoc = findTabLocation(prev.sessions, tabId);
      if (!currentLoc) return prev;
      const pool = prev.sessions[currentLoc.view];
      const nextMounted = [
        tabId,
        ...prev.mountedOrder.filter((id) => id !== tabId),
      ].slice(0, MAX_MOUNTED_WORKSPACE_TABS);
      if (pool.activeTabId === tabId && prev.mountedOrder[0] === tabId) {
        return prev;
      }
      return {
        sessions: {
          ...prev.sessions,
          [currentLoc.view]: {
            ...pool,
            activeTabId: tabId,
          },
        },
        mountedOrder: nextMounted,
      };
    });
    return loc.tab;
  }, []);

  const closeTab = useCallback((tabId: string) => {
    setState((prev) => {
      const loc = findTabLocation(prev.sessions, tabId);
      if (!loc) return prev;
      const pool = prev.sessions[loc.view];

      if (pool.tabs.length === 1) {
        const resetHome = createTab({
          view: loc.view,
          entityId: null,
          scopeKey: null,
          isHomePicker: true,
        });
        const nextMounted = [
          resetHome.id,
          ...prev.mountedOrder.filter((id) => id !== tabId),
        ].slice(0, MAX_MOUNTED_WORKSPACE_TABS);
        return {
          sessions: {
            ...prev.sessions,
            [loc.view]: {
              tabs: [resetHome],
              activeTabId: resetHome.id,
            },
          },
          mountedOrder: nextMounted,
        };
      }

      const nextTabs = pool.tabs.filter((t) => t.id !== tabId);
      let nextActiveId = pool.activeTabId;
      if (pool.activeTabId === tabId) {
        const fallback = nextTabs[loc.index] || nextTabs[loc.index - 1] || nextTabs[0];
        nextActiveId = fallback.id;
      }
      const nextMounted = [
        nextActiveId,
        ...prev.mountedOrder.filter(
          (id) => id !== tabId && id !== nextActiveId,
        ),
      ].slice(0, MAX_MOUNTED_WORKSPACE_TABS);

      return {
        sessions: {
          ...prev.sessions,
          [loc.view]: {
            tabs: nextTabs,
            activeTabId: nextActiveId,
          },
        },
        mountedOrder: nextMounted,
      };
    });

    setJumpRequestsByTabId((prev) => {
      if (!(tabId in prev)) return prev;
      const next = { ...prev };
      delete next[tabId];
      return next;
    });
  }, []);

  const closeOtherTabs = useCallback((tabId: string) => {
    setState((prev) => {
      const loc = findTabLocation(prev.sessions, tabId);
      if (!loc) return prev;
      const pool = prev.sessions[loc.view];
      const nextPoolTabs = pool.tabs.filter(
        (t) => t.isPinned || t.id === tabId,
      );
      const nextSessions: WorkspaceTabSessions = {
        ...prev.sessions,
        [loc.view]: {
          tabs: nextPoolTabs,
          activeTabId: nextPoolTabs.some((t) => t.id === pool.activeTabId)
            ? pool.activeTabId
            : tabId,
        },
      };
      const validIds = collectAllTabIds(nextSessions);
      const nextActiveId = nextSessions[loc.view].activeTabId;
      const nextMounted = [
        nextActiveId,
        ...prev.mountedOrder.filter(
          (id) => validIds.has(id) && id !== nextActiveId,
        ),
      ].slice(0, MAX_MOUNTED_WORKSPACE_TABS);

      return {
        sessions: nextSessions,
        mountedOrder: nextMounted,
      };
    });
  }, []);

  const togglePinTab = useCallback((tabId: string) => {
    setState((prev) => {
      const loc = findTabLocation(prev.sessions, tabId);
      if (!loc) return prev;
      const pool = prev.sessions[loc.view];
      const nextTabs = normalizeTabsOrder(
        pool.tabs.map((t) =>
          t.id === tabId ? { ...t, isPinned: !t.isPinned } : t,
        ),
      );
      return {
        ...prev,
        sessions: {
          ...prev.sessions,
          [loc.view]: {
            ...pool,
            tabs: nextTabs,
          },
        },
      };
    });
  }, []);

  const duplicateTab = useCallback((tabId: string): WorkspaceTab | null => {
    const loc = findTabLocation(stateRef.current.sessions, tabId);
    if (!loc) return null;
    const source = loc.tab;
    const cloned: WorkspaceTab = {
      id: generateTabId(),
      activeView: source.activeView,
      entityId: source.entityId,
      scopeKey: source.scopeKey,
      isHomePicker: source.isHomePicker,
      title: source.title,
      icon: { ...source.icon },
      historyStack: source.historyStack.map((h) => ({ ...h })),
      historyIndex: source.historyIndex,
      isPinned: false,
      viewState: cloneViewState(source.viewState),
    };

    setState((prev) => {
      const pool = prev.sessions[loc.view];
      const idx = pool.tabs.findIndex((t) => t.id === tabId);
      const insertAt = idx >= 0 ? idx + 1 : pool.tabs.length;
      const nextTabs = normalizeTabsOrder([
        ...pool.tabs.slice(0, insertAt),
        cloned,
        ...pool.tabs.slice(insertAt),
      ]);
      const nextMounted = [
        cloned.id,
        ...prev.mountedOrder.filter((id) => id !== cloned.id),
      ].slice(0, MAX_MOUNTED_WORKSPACE_TABS);
      return {
        sessions: {
          ...prev.sessions,
          [loc.view]: {
            tabs: nextTabs,
            activeTabId: cloned.id,
          },
        },
        mountedOrder: nextMounted,
      };
    });

    return cloned;
  }, []);

  const reorderTabs = useCallback(
    (dragTabId: string, targetTabId: string, position: "before" | "after") => {
      if (dragTabId === targetTabId) return;
      setState((prev) => {
        const dragLoc = findTabLocation(prev.sessions, dragTabId);
        const targetLoc = findTabLocation(prev.sessions, targetTabId);
        if (!dragLoc || !targetLoc || dragLoc.view !== targetLoc.view) return prev;
        if (dragLoc.tab.isPinned !== targetLoc.tab.isPinned) return prev;

        const pool = prev.sessions[dragLoc.view];
        const withoutDrag = pool.tabs.filter((t) => t.id !== dragTabId);
        const targetIdx = withoutDrag.findIndex((t) => t.id === targetTabId);
        if (targetIdx === -1) return prev;
        const insertIdx = position === "before" ? targetIdx : targetIdx + 1;
        const nextTabs = normalizeTabsOrder([
          ...withoutDrag.slice(0, insertIdx),
          dragLoc.tab,
          ...withoutDrag.slice(insertIdx),
        ]);
        return {
          ...prev,
          sessions: {
            ...prev.sessions,
            [dragLoc.view]: {
              ...pool,
              tabs: nextTabs,
            },
          },
        };
      });
    },
    [],
  );

  const navigateTab = useCallback(
    (tabId: string, target: NavigateTabOptions) => {
      const isHomePicker = Boolean(target.isHomePicker);
      const entityId = isHomePicker ? null : target.entityId;
      const scopeKey = isHomePicker
        ? null
        : (target.scopeKey ?? getDefaultScopeKey(target.view));
      const icon = target.icon ?? getDefaultTabIcon(target.view, isHomePicker);

      setState((prev) => {
        const loc = findTabLocation(prev.sessions, tabId);
        if (!loc) return prev;
        const pool = prev.sessions[loc.view];
        const nextTabs = pool.tabs.map((tab) => {
          if (tab.id !== tabId) return tab;
          const entry: WorkspaceHistoryEntry = {
            view: loc.view,
            entityId,
            scopeKey,
            title: target.title,
            isHomePicker,
          };
          const current = tab.historyStack[tab.historyIndex];
          const isSame =
            current &&
            current.view === entry.view &&
            current.entityId === entry.entityId &&
            (current.scopeKey ?? null) === (entry.scopeKey ?? null) &&
            current.isHomePicker === entry.isHomePicker;

          let nextStack = tab.historyStack;
          let nextIndex = tab.historyIndex;

          if (target.replaceCurrent) {
            nextStack = tab.historyStack.map((h, i) =>
              i === tab.historyIndex ? entry : h,
            );
          } else if (!isSame) {
            const truncated = tab.historyStack.slice(0, tab.historyIndex + 1);
            nextStack = [...truncated, entry].slice(-MAX_HISTORY_PER_TAB);
            nextIndex = nextStack.length - 1;
          } else {
            nextStack = tab.historyStack.map((h, i) =>
              i === tab.historyIndex ? { ...h, title: entry.title } : h,
            );
          }

          return {
            ...tab,
            entityId,
            scopeKey,
            isHomePicker,
            title: target.title,
            icon,
            historyStack: nextStack,
            historyIndex: nextIndex,
          };
        });
        return {
          ...prev,
          sessions: {
            ...prev.sessions,
            [loc.view]: {
              ...pool,
              tabs: nextTabs,
            },
          },
        };
      });
    },
    [],
  );

  const openLinkFromTab = useCallback(
    (
      sourceTabId: string,
      payload: {
        view: WorkspaceTabView;
        entityId: string | null;
        scopeKey?: string | null;
        title: string;
        icon?: WorkspaceTabIcon;
        newTab: boolean;
        activate?: boolean;
      },
    ): { handledInNewTab: boolean; targetTab: WorkspaceTab | null } => {
      const loc = findTabLocation(stateRef.current.sessions, sourceTabId);
      if (!loc) {
        return { handledInNewTab: false, targetTab: null };
      }
      const source = loc.tab;

      const isCrossView = payload.view !== source.activeView;
      const targetPool = stateRef.current.sessions[payload.view];
      const targetActive =
        targetPool.tabs.find((t) => t.id === targetPool.activeTabId) ||
        targetPool.tabs[0];

      if (isCrossView) {
        if (payload.newTab || targetActive.isPinned || targetActive.isHomePicker) {
          const shouldActivate =
            payload.activate !== undefined ? payload.activate : !payload.newTab;
          const created = openNewTab({
            view: payload.view,
            entityId: payload.entityId,
            scopeKey: payload.scopeKey,
            title: payload.title,
            icon: payload.icon,
            isHomePicker: false,
            activate: shouldActivate,
            afterTabId: targetActive.id,
          });
          if (shouldActivate) {
            issueJumpRequest(created.id, payload.view, payload.entityId, {
              scopeKey: payload.scopeKey,
            });
          }
          return { handledInNewTab: true, targetTab: created };
        }
        navigateTab(targetActive.id, {
          view: payload.view,
          entityId: payload.entityId,
          scopeKey: payload.scopeKey,
          title: payload.title,
          icon: payload.icon,
          isHomePicker: false,
        });
        issueJumpRequest(targetActive.id, payload.view, payload.entityId, {
          scopeKey: payload.scopeKey,
        });
        return { handledInNewTab: true, targetTab: targetActive };
      }

      const isDifferentDestination =
        source.isHomePicker ||
        (payload.scopeKey !== undefined &&
          payload.scopeKey !== (source.scopeKey ?? null)) ||
        (payload.entityId !== null && source.entityId !== payload.entityId);

      if (payload.newTab || (source.isPinned && isDifferentDestination)) {
        const shouldActivate =
          payload.activate !== undefined
            ? payload.activate
            : source.isPinned && !payload.newTab
              ? true
              : false;
        const created = openNewTab({
          view: payload.view,
          entityId: payload.entityId,
          scopeKey: payload.scopeKey ?? source.scopeKey,
          title: payload.title,
          icon: payload.icon,
          isHomePicker: false,
          activate: shouldActivate,
          afterTabId: sourceTabId,
        });
        if (shouldActivate && payload.entityId) {
          issueJumpRequest(created.id, payload.view, payload.entityId, {
            scopeKey: payload.scopeKey ?? source.scopeKey,
          });
        }
        return { handledInNewTab: true, targetTab: created };
      }

      return { handledInNewTab: false, targetTab: source };
    },
    [openNewTab, navigateTab, issueJumpRequest],
  );

  const syncTabMetadata = useCallback(
    (
      tabId: string,
      patch: {
        entityId?: string | null;
        scopeKey?: string | null;
        title?: string;
        icon?: WorkspaceTabIcon;
        view?: WorkspaceTabView;
        isHomePicker?: boolean;
        pushHistory?: boolean;
      },
    ) => {
      setState((prev) => {
        const loc = findTabLocation(prev.sessions, tabId);
        if (!loc) return prev;
        const pool = prev.sessions[loc.view];
        let changed = false;

        const nextTabs = pool.tabs.map((tab) => {
          if (tab.id !== tabId) return tab;
          if (tab.isHomePicker && patch.isHomePicker !== false) return tab;

          const nextView = loc.view;
          const nextHome = patch.isHomePicker ?? tab.isHomePicker;
          const nextEntityId =
            patch.entityId !== undefined ? patch.entityId : tab.entityId;
          const nextScopeKey =
            patch.scopeKey !== undefined
              ? patch.scopeKey
              : (tab.scopeKey ?? null);
          const nextTitle = patch.title ?? tab.title;
          const nextIcon = patch.icon ?? tab.icon;

          // If pinned, lock scope/entity/history and only allow live title/icon sync for same scope
          if (
            tab.isPinned &&
            (nextScopeKey !== (tab.scopeKey ?? null) ||
              (tab.entityId !== null && nextEntityId !== tab.entityId))
          ) {
            return tab;
          }

          const currentEntry = tab.historyStack[tab.historyIndex];
          const entryChanged =
            !currentEntry ||
            currentEntry.view !== nextView ||
            (currentEntry.scopeKey ?? null) !== nextScopeKey ||
            currentEntry.entityId !== nextEntityId ||
            currentEntry.isHomePicker !== nextHome;

          let nextStack = tab.historyStack;
          let nextIndex = tab.historyIndex;

          if (patch.pushHistory && entryChanged) {
            const newEntry: WorkspaceHistoryEntry = {
              view: nextView,
              entityId: nextEntityId,
              scopeKey: nextScopeKey,
              title: nextTitle,
              isHomePicker: nextHome,
            };
            const truncated = tab.historyStack.slice(0, tab.historyIndex + 1);
            nextStack = [...truncated, newEntry].slice(-MAX_HISTORY_PER_TAB);
            nextIndex = nextStack.length - 1;
          } else if (
            currentEntry &&
            currentEntry.view === nextView &&
            (currentEntry.scopeKey ?? null) === nextScopeKey &&
            currentEntry.entityId === nextEntityId &&
            currentEntry.title !== nextTitle
          ) {
            nextStack = tab.historyStack.map((h, i) =>
              i === tab.historyIndex ? { ...h, title: nextTitle } : h,
            );
          }

          const iconChanged =
            nextIcon.kind !== tab.icon.kind ||
            nextIcon.view !== tab.icon.view ||
            nextIcon.emoji !== tab.icon.emoji;

          if (
            tab.entityId === nextEntityId &&
            (tab.scopeKey ?? null) === nextScopeKey &&
            tab.isHomePicker === nextHome &&
            tab.title === nextTitle &&
            !iconChanged &&
            nextStack === tab.historyStack &&
            nextIndex === tab.historyIndex
          ) {
            return tab;
          }

          changed = true;
          return {
            ...tab,
            entityId: nextEntityId,
            scopeKey: nextScopeKey,
            isHomePicker: nextHome,
            title: nextTitle,
            icon: nextIcon,
            historyStack: nextStack,
            historyIndex: nextIndex,
          };
        });

        if (!changed) return prev;
        return {
          ...prev,
          sessions: {
            ...prev.sessions,
            [loc.view]: {
              ...pool,
              tabs: nextTabs,
            },
          },
        };
      });
    },
    [],
  );

  const updateTabViewState = useCallback(
    (tabId: string, patch: WorkspaceTabViewState) => {
      setState((prev) => {
        const loc = findTabLocation(prev.sessions, tabId);
        if (!loc) return prev;
        const pool = prev.sessions[loc.view];
        const target = loc.tab;
        const nextViewState: WorkspaceTabViewState = {
          ...target.viewState,
          ...(patch.notes
            ? { notes: { ...(target.viewState.notes || {}), ...patch.notes } }
            : {}),
          ...(patch.lists
            ? { lists: { ...(target.viewState.lists || {}), ...patch.lists } }
            : {}),
          ...(patch.aiVault
            ? {
                aiVault: {
                  ...(target.viewState.aiVault || {}),
                  ...patch.aiVault,
                },
              }
            : {}),
        };
        const nextTabs = [...pool.tabs];
        nextTabs[loc.index] = {
          ...target,
          viewState: nextViewState,
        };
        return {
          ...prev,
          sessions: {
            ...prev.sessions,
            [loc.view]: {
              ...pool,
              tabs: nextTabs,
            },
          },
        };
      });
    },
    [],
  );

  const goBack = useCallback(
    (tabId: string): WorkspaceHistoryEntry | null => {
      const loc = findTabLocation(stateRef.current.sessions, tabId);
      if (!loc || loc.tab.historyIndex <= 0) return null;
      const targetIndex = loc.tab.historyIndex - 1;
      const entry = loc.tab.historyStack[targetIndex];
      if (!entry) return null;

      setState((prev) => {
        const currLoc = findTabLocation(prev.sessions, tabId);
        if (!currLoc) return prev;
        const pool = prev.sessions[currLoc.view];
        return {
          ...prev,
          sessions: {
            ...prev.sessions,
            [currLoc.view]: {
              ...pool,
              tabs: pool.tabs.map((t) =>
                t.id === tabId
                  ? {
                      ...t,
                      entityId: entry.entityId,
                      scopeKey: entry.scopeKey ?? null,
                      isHomePicker: entry.isHomePicker,
                      title: entry.title,
                      icon: getDefaultTabIcon(currLoc.view, entry.isHomePicker),
                      historyIndex: targetIndex,
                    }
                  : t,
              ),
            },
          },
        };
      });

      if (!entry.isHomePicker) {
        issueJumpRequest(tabId, loc.view, entry.entityId, {
          scopeKey: entry.scopeKey ?? null,
        });
      }
      return entry;
    },
    [issueJumpRequest],
  );

  const goForward = useCallback(
    (tabId: string): WorkspaceHistoryEntry | null => {
      const loc = findTabLocation(stateRef.current.sessions, tabId);
      if (!loc || loc.tab.historyIndex >= loc.tab.historyStack.length - 1) {
        return null;
      }
      const targetIndex = loc.tab.historyIndex + 1;
      const entry = loc.tab.historyStack[targetIndex];
      if (!entry) return null;

      setState((prev) => {
        const currLoc = findTabLocation(prev.sessions, tabId);
        if (!currLoc) return prev;
        const pool = prev.sessions[currLoc.view];
        return {
          ...prev,
          sessions: {
            ...prev.sessions,
            [currLoc.view]: {
              ...pool,
              tabs: pool.tabs.map((t) =>
                t.id === tabId
                  ? {
                      ...t,
                      entityId: entry.entityId,
                      scopeKey: entry.scopeKey ?? null,
                      isHomePicker: entry.isHomePicker,
                      title: entry.title,
                      icon: getDefaultTabIcon(currLoc.view, entry.isHomePicker),
                      historyIndex: targetIndex,
                    }
                  : t,
              ),
            },
          },
        };
      });

      if (!entry.isHomePicker) {
        issueJumpRequest(tabId, loc.view, entry.entityId, {
          scopeKey: entry.scopeKey ?? null,
        });
      }
      return entry;
    },
    [issueJumpRequest],
  );

  const canGoBack = useCallback((tabId: string) => {
    const loc = findTabLocation(stateRef.current.sessions, tabId);
    return Boolean(loc && loc.tab.historyIndex > 0);
  }, []);

  const canGoForward = useCallback((tabId: string) => {
    const loc = findTabLocation(stateRef.current.sessions, tabId);
    return Boolean(loc && loc.tab.historyIndex < loc.tab.historyStack.length - 1);
  }, []);

  const value = useMemo<WorkspaceTabsContextValue>(
    () => ({
      sessions: state.sessions,
      allTabs,
      mountedOrder: state.mountedOrder,
      jumpRequestsByTabId,
      getPoolForView,
      getTabsForView,
      getActiveTabForView,
      openNewTab,
      activateTab,
      closeTab,
      closeOtherTabs,
      togglePinTab,
      duplicateTab,
      reorderTabs,
      navigateTab,
      openLinkFromTab,
      syncTabMetadata,
      updateTabViewState,
      goBack,
      goForward,
      canGoBack,
      canGoForward,
      issueJumpRequest,
    }),
    [
      state.sessions,
      allTabs,
      state.mountedOrder,
      jumpRequestsByTabId,
      getPoolForView,
      getTabsForView,
      getActiveTabForView,
      openNewTab,
      activateTab,
      closeTab,
      closeOtherTabs,
      togglePinTab,
      duplicateTab,
      reorderTabs,
      navigateTab,
      openLinkFromTab,
      syncTabMetadata,
      updateTabViewState,
      goBack,
      goForward,
      canGoBack,
      canGoForward,
      issueJumpRequest,
    ],
  );

  return (
    <WorkspaceTabsContext.Provider value={value}>
      {children}
    </WorkspaceTabsContext.Provider>
  );
};

export function useWorkspaceTabs(): WorkspaceTabsContextValue {
  const ctx = useContext(WorkspaceTabsContext);
  if (!ctx) {
    throw new Error(
      "useWorkspaceTabs must be used inside a WorkspaceTabsProvider",
    );
  }
  return ctx;
}
