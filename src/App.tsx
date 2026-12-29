import React, {
  Component,
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  CloudDownload,
  CloudUpload,
  Headphones,
  Info,
  Loader2,
  Menu,
  MonitorPlay,
  Moon,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  Pause,
  Play,
  RefreshCw,
  RotateCw,
  Search,
  Settings,
  SkipBack,
  SkipForward,
  Square,
  Sun,
  Volume2,
  VolumeX,
  WifiOff,
  X,
} from "lucide-react";
import { DetailSheet } from "./components/DetailSheet";
import { GlobalSearchModal } from "./components/GlobalSearchModal";
import { KansoLogo } from "./components/KansoLogo";
import { OfflineIndicator } from "./components/OfflineIndicator";
import { useOnlineStatus } from "./hooks/useOnlineStatus";
import { PWAInstallButton } from "./components/PWAInstallButton";
import {
  SettingsModalTab,
  SettingsSyncModal,
} from "./components/SettingsSyncModal";
import {
  TimestampFieldFocus,
  TimestampsModal,
} from "./components/TimestampsModal";
import {
  ContextMenuState,
  UniversalContextMenu,
} from "./components/UniversalContextMenu";
import { AudioSyncProvider } from "./context/AudioSyncContext";
import { BookSyncProvider } from "./context/BookSyncContext";
import { EditorWikiLinkProvider } from "./context/EditorWikiLinkContext";
import {
  useGistSyncStatus,
  useWorkspace,
  useWorkspaceToasts,
  WorkspaceProvider,
} from "./context/WorkspaceContext";
import { useResolvedAudioCover } from "./lib/coverStore";
import {
  emitDomainJump,
  type CrossViewBacklink,
} from "./lib/crossViewBacklinks";
import type { GlobalSearchAction } from "./lib/globalSearchIndex";
import {
  dispatchFindInItem,
  formatShortcutDisplay,
  matchesActionShortcut,
  resolveShortcutBinding,
  setActiveKeyboardShortcuts,
} from "./lib/keyboardShortcuts";
import {
  AiVaultJumpRequest,
  BookJumpRequest,
  BookNoteLink,
  ContextMenuRecord,
  DetailSheetTarget,
  ListItemJumpRequest,
  NoteJumpRequest,
  ViewId,
} from "./types";
import type { AiVaultContextHandlers } from "./types/aiVault";
import { formatAudioDuration } from "./lib/audioFormatters";
import {
  loadShowMobileHeader,
  subscribeShowMobileHeader,
} from "./lib/mobileHeaderPref";
import {
  loadMobileNavMode,
  subscribeMobileNavMode,
  type MobileNavMode,
} from "./lib/mobileNavModePref";
import { MobileNavProvider } from "./components/MobileNavContext";
import {
  resolveNavigationConfig,
  VIEW_META_MAP,
} from "./lib/viewNavigation";
import {
  clearPendingAndroidOvernightNotice,
  getPendingAndroidOvernightNotice,
  isAndroidCapacitor,
  subscribeAndroidOvernightNotice,
  useAndroidBackgroundState,
  useAndroidPowerPrefs,
  type AndroidOvernightPauseNotice,
} from "./utils/androidSaf";
import {
  BACK_PRIORITY,
  ensureAndroidBackListener,
  useBackHandler,
} from "./utils/androidBackNav";
import { getEntryDayKey, getTodayKey, isVisibleOnTimeline } from "./utils/date";
import type {
  AudioControllerHandle,
  AudioPlaybackSummary,
} from "./views/AudioView";
import type {
  StreamerControllerHandle,
  StreamerPlaybackSummary,
} from "./views/StreamerView";

const viewImporters: Record<ViewId, () => Promise<unknown>> = {
  search: () => import("./views/SearchView"),
  focus: () => import("./views/FocusView"),
  timeline: () => import("./views/TimelineView"),
  habits: () => import("./views/HabitsView"),
  achievements: () => import("./views/AchievementsView"),
  "level-up": () => import("./views/LevelUpView"),
  notes: () => import("./views/NotesView"),
  "ai-vault": () => import("./views/AiVaultView"),
  events: () => import("./views/EventsView"),
  lists: () => import("./views/ListsView"),
  dossier: () => import("./views/DossierView"),
  contacts: () => import("./views/ContactsView"),
  finance: () => import("./views/FinanceView"),
  languages: () => import("./views/LanguagesView"),
  library: () => import("./views/LibraryView"),
  streamer: () => import("./views/StreamerView"),
  audio: () => import("./views/AudioView"),
};

const prefetchedViews = new Set<ViewId>();
const inFlightViewImports = new Map<ViewId, Promise<unknown>>();

function loadViewModule<TMod>(
  viewId: ViewId,
  importer: () => Promise<TMod>,
): Promise<TMod> {
  const existing = inFlightViewImports.get(viewId) as Promise<TMod> | undefined;
  if (existing) return existing;
  const promise = importer().catch((err) => {
    inFlightViewImports.delete(viewId);
    prefetchedViews.delete(viewId);
    throw err;
  });
  inFlightViewImports.set(viewId, promise);
  return promise;
}

function preloadView(viewId: ViewId) {
  if (prefetchedViews.has(viewId)) return;
  prefetchedViews.add(viewId);
  void loadViewModule(viewId, viewImporters[viewId]).catch(() => {
    // Failure is cleared in loadViewModule so subsequent navigation can retry cleanly
  });
}

function createResilientLazyView<TMod, TProps extends object>(
  viewId: ViewId,
  importer: () => Promise<TMod>,
  resolveExport: (mod: TMod) => React.ComponentType<TProps>,
): React.FC<TProps> {
  let cachedLazy: React.LazyExoticComponent<React.ComponentType<TProps>> | null =
    null;

  const buildLazy = () =>
    lazy(async () => {
      let lastError: unknown;
      for (let attempt = 0; attempt < 3; attempt += 1) {
        try {
          const mod = await loadViewModule(viewId, importer);
          return { default: resolveExport(mod) };
        } catch (err) {
          lastError = err;
          inFlightViewImports.delete(viewId);
          prefetchedViews.delete(viewId);
          if (attempt < 2) {
            await new Promise((r) => window.setTimeout(r, 120 * (attempt + 1)));
          }
        }
      }
      cachedLazy = null;
      throw lastError;
    });

  const LazyWrapper: React.FC<TProps> = (props) => {
    if (!cachedLazy) {
      cachedLazy = buildLazy();
    }
    const Target = cachedLazy;
    return <Target {...props} />;
  };

  return LazyWrapper;
}

const LIGHTWEIGHT_PREFETCH_VIEWS: ReadonlySet<ViewId> = new Set([
  "focus",
  "timeline",
  "habits",
  "events",
  "lists",
  "notes",
  "dossier",
  "contacts",
  "achievements",
  "level-up",
]);

const FocusView = createResilientLazyView("focus", () => import("./views/FocusView"), (m) => m.FocusView);
const TimelineView = createResilientLazyView("timeline", () => import("./views/TimelineView"), (m) => m.TimelineView);
const HabitsView = createResilientLazyView("habits", () => import("./views/HabitsView"), (m) => m.HabitsView);
const AchievementsView = createResilientLazyView("achievements", () => import("./views/AchievementsView"), (m) => m.AchievementsView);
const LevelUpView = createResilientLazyView("level-up", () => import("./views/LevelUpView"), (m) => m.LevelUpView);
const NotesView = createResilientLazyView("notes", () => import("./views/NotesView"), (m) => m.NotesView);
const AiVaultView = createResilientLazyView("ai-vault", () => import("./views/AiVaultView"), (m) => m.AiVaultView);
const EventsView = createResilientLazyView("events", () => import("./views/EventsView"), (m) => m.EventsView);
const ListsView = createResilientLazyView("lists", () => import("./views/ListsView"), (m) => m.ListsView);
const DossierView = createResilientLazyView("dossier", () => import("./views/DossierView"), (m) => m.DossierView);
const ContactsView = createResilientLazyView("contacts", () => import("./views/ContactsView"), (m) => m.ContactsView);
const FinanceView = createResilientLazyView("finance", () => import("./views/FinanceView"), (m) => m.FinanceView);
const LanguagesView = createResilientLazyView("languages", () => import("./views/LanguagesView"), (m) => m.LanguagesView);
const LibraryView = createResilientLazyView("library", () => import("./views/LibraryView"), (m) => m.LibraryView);
const StreamerView = createResilientLazyView("streamer", () => import("./views/StreamerView"), (m) => m.StreamerView);
const AudioView = createResilientLazyView("audio", () => import("./views/AudioView"), (m) => m.AudioView);
const SearchView = React.lazy(() => import("./views/SearchView").then((m) => ({ default: m.SearchView })));

const ViewLoadingFallback: React.FC = () => (
  <div
    className="flex-1 min-h-0 h-full w-full flex items-center justify-center"
    style={{
      backgroundColor: "var(--bg-canvas)",
      color: "var(--text-muted)",
    }}
    aria-busy="true"
  >
    <Loader2 className="w-5 h-5 animate-spin opacity-60" />
  </div>
);

class ViewErrorBoundary extends Component<
  { viewKey: string; children: React.ReactNode },
  { hasError: boolean; retryNonce: number }
> {
  state = { hasError: false, retryNonce: 0 };

  static getDerivedStateFromError(): Partial<{ hasError: boolean; retryNonce: number }> {
    return { hasError: true };
  }

  componentDidCatch(error: unknown, info: React.ErrorInfo) {
    console.error(`[ViewErrorBoundary:${this.props.viewKey}]`, error, info.componentStack);
  }

  componentDidUpdate(prevProps: { viewKey: string }) {
    if (prevProps.viewKey !== this.props.viewKey && this.state.hasError) {
      this.setState({ hasError: false });
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          className="flex-1 min-h-0 h-full w-full flex flex-col items-center justify-center gap-3 p-6 text-center"
          style={{
            backgroundColor: "var(--bg-canvas)",
            color: "var(--text-secondary)",
          }}
        >
          <p className="text-sm font-medium">Could not load this view.</p>
          <button
            type="button"
            onClick={() =>
              this.setState((prev) => ({
                hasError: false,
                retryNonce: prev.retryNonce + 1,
              }))
            }
            className="px-3.5 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
            }}
          >
            Retry
          </button>
        </div>
      );
    }
    return (
      <React.Fragment key={this.state.retryNonce}>
        {this.props.children}
      </React.Fragment>
    );
  }
}

const DESKTOP_SIDEBAR_COLLAPSED_KEY = "kanso_desktop_sidebar_collapsed_v1";
const LAST_ACTIVE_VIEW_KEY = "kanso_last_active_view_v1";

interface RailTooltipState {
  label: string;
  sublabel?: string;
  top: number;
}

const KansoShell: React.FC = () => {
  const {
    workspace,
    syncProvider,
    gistConfig,
    r2SyncConfig,
    isR2WorkspaceConfigured,
    quickPushWorkspace,
    quickPullWorkspace,
    openWorkspaceR2PushConflictPrompt,
    setSuppressFocusActionToasts,
    pushToast,
    updateSettings,
    addNotePage,
  } = useWorkspace();
  const {
    gistSyncBusy,
    autoPushStatus,
    dismissAutoPushNotice,
    autoPullStatus,
    dismissAutoPullNotice,
  } = useGistSyncStatus();
  const searchPresentationMode =
    workspace.settings.searchPresentationMode ?? "view";
  const isDedicatedSearchTab = searchPresentationMode === "view";
  const rawNavConfig = useMemo(
    () => resolveNavigationConfig(workspace.settings.navigation),
    [workspace.settings.navigation],
  );
  const navConfig = useMemo(() => {
    if (isDedicatedSearchTab) return rawNavConfig;
    const filterOutSearch = (ids: ViewId[]): ViewId[] =>
      ids.filter((id) => id !== "search");
    const hiddenSet = new Set(rawNavConfig.hiddenSet);
    hiddenSet.add("search");
    return {
      ...rawNavConfig,
      desktopGroupsVisible: rawNavConfig.desktopGroupsVisible
        .map(filterOutSearch)
        .filter((g) => g.length > 0),
      mobilePrimaryVisible: filterOutSearch(rawNavConfig.mobilePrimaryVisible),
      mobileMoreVisible: filterOutSearch(rawNavConfig.mobileMoreVisible),
      hiddenSet,
      resolveSafeView: (candidate?: ViewId): ViewId => {
        const resolved = rawNavConfig.resolveSafeView(candidate);
        if (resolved !== "search") return resolved;
        return rawNavConfig.enabledViews.find((v) => v !== "search") ?? "focus";
      },
    };
  }, [rawNavConfig, isDedicatedSearchTab]);
  const initialView: ViewId = useMemo(() => {
    try {
      const saved = localStorage.getItem(LAST_ACTIVE_VIEW_KEY) as ViewId | null;
      if (saved && saved in VIEW_META_MAP && !navConfig.hiddenSet.has(saved)) {
        return navConfig.resolveSafeView(saved);
      }
    } catch {
      // Ignore storage access errors
    }
    return navConfig.resolveSafeView(workspace.settings.defaultView);
    // Compute initial landing view once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [activeView, setActiveView] = useState<ViewId>(initialView);
  const activeViewRef = useRef<ViewId>(activeView);
  activeViewRef.current = activeView;
  const viewHistoryRef = useRef<ViewId[]>([]);

  // Track whether Library, Streamer, and Audio have ever been opened, so we can keep them mounted -> audio keeps running | book tabs persist
  const [hasVisitedStreamer, setHasVisitedStreamer] = useState(
    initialView === "streamer",
  );
  const [hasVisitedLibrary, setHasVisitedLibrary] = useState(
    initialView === "library",
  );
  const [hasVisitedAudio, setHasVisitedAudio] = useState(
    initialView === "audio",
  );

  const [streamerPlayback, setStreamerPlayback] =
    useState<StreamerPlaybackSummary>({
      activeCount: 0,
      playingCount: 0,
      isPlaying: false,
      isViewMuted: false,
      isAllPaused: false,
    });
  const streamerControllerRef = useRef<StreamerControllerHandle | null>(null);

  const [audioPlayback, setAudioPlayback] = useState<AudioPlaybackSummary>({
    activeCount: 0,
    playingCount: 0,
    isPlaying: false,
    isViewMuted: false,
    isAllPaused: false,
    primaryTrackId: null,
    primaryTitle: null,
    primaryArtist: null,
    primaryCoverDataUrl: null,
    currentTime: 0,
    duration: 0,
  });
  const resolvedPrimaryAudioCover = useResolvedAudioCover(
    audioPlayback.primaryCoverDataUrl,
  );
  const [streamerMiniCollapsed, setStreamerMiniCollapsed] = useState(false);
  const [audioMiniCollapsed, setAudioMiniCollapsed] = useState(false);
  const [mobileDockCollapsed, setMobileDockCollapsed] = useState(false);
  const audioControllerRef = useRef<AudioControllerHandle | null>(null);

  // Shared Global Systems: Polymorphic DetailSheet, UniversalContextMenu, TimestampsModal
  const [detailTarget, setDetailTarget] = useState<DetailSheetTarget | null>(
    null,
  );
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [focusSpotlightEntryId, setFocusSpotlightEntryId] = useState<
    string | null
  >(null);
  const [timestampsState, setTimestampsState] = useState<{
    entryId: string;
    focus?: TimestampFieldFocus;
  } | null>(null);

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [globalSearchOpen, setGlobalSearchOpen] = useState(false);
  const [moreSheetOpen, setMoreSheetOpen] = useState(false);
  const [libraryZenMode, setLibraryZenMode] = useState(false);
  const [settingsInitialTab, setSettingsInitialTab] =
    useState<SettingsModalTab>("workspace");
  const [bookJumpRequest, setBookJumpRequest] =
    useState<BookJumpRequest | null>(null);
  const [noteJumpRequest, setNoteJumpRequest] =
    useState<NoteJumpRequest | null>(null);
  const [listItemJumpRequest, setListItemJumpRequest] =
    useState<ListItemJumpRequest | null>(null);
  const [aiVaultJumpRequest, setAiVaultJumpRequest] =
    useState<AiVaultJumpRequest | null>(null);
  const [showMobileHeader, setShowMobileHeader] = useState<boolean>(
    loadShowMobileHeader,
  );
  useEffect(() => {
    return subscribeShowMobileHeader(setShowMobileHeader);
  }, []);
  const [mobileNavMode, setMobileNavMode] = useState<MobileNavMode>(
    loadMobileNavMode,
  );
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  useEffect(() => {
    return subscribeMobileNavMode(setMobileNavMode);
  }, []);
  useEffect(() => {
    if (mobileNavMode !== "top-drawer") {
      setMobileDrawerOpen(false);
    } else {
      setMoreSheetOpen(false);
    }
  }, [mobileNavMode]);
  useEffect(() => {
    if (!mobileDrawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMobileDrawerOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileDrawerOpen]);
  const mobileNavContextValue = useMemo(
    () => ({
      navMode: mobileNavMode,
      showMobileHeader,
      shouldShowInViewHeader: mobileNavMode === "top-drawer" && !showMobileHeader,
      openDrawer: () => setMobileDrawerOpen(true),
    }),
    [mobileNavMode, showMobileHeader],
  );

  const isAndroidApp = isAndroidCapacitor();
  const isAndroidBackgrounded = useAndroidBackgroundState();
  const [androidPowerPrefs] = useAndroidPowerPrefs();
  const [overnightNotice, setOvernightNotice] =
    useState<AndroidOvernightPauseNotice | null>(null);

  // Pause non-essential CSS animations & transitions while Android screen is locked/backgrounded
  useEffect(() => {
    if (typeof document === "undefined") return;
    const shouldApply =
      isAndroidApp &&
      isAndroidBackgrounded &&
      androidPowerPrefs.throttleBackgroundUi;
    document.documentElement.classList.toggle(
      "kanso-android-backgrounded",
      shouldApply,
    );
    return () => {
      document.documentElement.classList.remove("kanso-android-backgrounded");
    };
  }, [
    isAndroidApp,
    isAndroidBackgrounded,
    androidPowerPrefs.throttleBackgroundUi,
  ]);

  // Fetch & listen for overnight background pause notices (Sleep Timer / halted recovery)
  useEffect(() => {
    if (!isAndroidApp || !androidPowerPrefs.showOvernightNotice) {
      setOvernightNotice(null);
      return;
    }

    const checkPending = () => {
      void getPendingAndroidOvernightNotice().then((notice) => {
        if (notice) setOvernightNotice(notice);
      });
    };

    checkPending();
    window.addEventListener("kanso:android-foreground", checkPending);
    const unsub = subscribeAndroidOvernightNotice((notice) => {
      setOvernightNotice(notice);
    });

    return () => {
      window.removeEventListener("kanso:android-foreground", checkPending);
      unsub();
    };
  }, [isAndroidApp, androidPowerPrefs.showOvernightNotice]);

  // Clear stale notice automatically if the user resumes playback directly
  useEffect(() => {
    if (!overnightNotice) return;
    if (
      (overnightNotice.source === "streamer" && streamerPlayback.isPlaying) ||
      (overnightNotice.source === "audio" && audioPlayback.isPlaying)
    ) {
      setOvernightNotice(null);
      void clearPendingAndroidOvernightNotice();
    }
  }, [
    overnightNotice,
    streamerPlayback.isPlaying,
    audioPlayback.isPlaying,
  ]);
  const [desktopSidebarCollapsed, setDesktopSidebarCollapsed] = useState<boolean>(
    () => {
      try {
        return localStorage.getItem(DESKTOP_SIDEBAR_COLLAPSED_KEY) === "1";
      } catch {
        return false;
      }
    },
  );
  const [railTooltip, setRailTooltip] = useState<RailTooltipState | null>(null);
  const bookJumpNonceRef = useRef(0);
  const noteJumpNonceRef = useRef(0);
  const aiVaultJumpNonceRef = useRef(0);
  const listItemJumpNonceRef = useRef(0);
  const mainRef = useRef<HTMLElement>(null);
  const listsSelectItemHandlerRef = useRef<((itemId: string) => void) | null>(
    null,
  );
  const listsIsSelectedRef = useRef<((itemId: string) => boolean) | null>(null);
  const listsOpenTabHandlerRef = useRef<((itemId: string) => void) | null>(
    null,
  );
  const notesOpenTabHandlerRef = useRef<((noteId: string) => void) | null>(
    null,
  );
  const notesSelectNoteHandlerRef = useRef<((noteId: string) => void) | null>(
    null,
  );
  const notesIsSelectedRef = useRef<((noteId: string) => boolean) | null>(null);
  const notesMoveNoteHandlerRef = useRef<((noteId: string) => void) | null>(
    null,
  );
  const aiVaultContextHandlersRef = useRef<AiVaultContextHandlers | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(LAST_ACTIVE_VIEW_KEY, activeView);
    } catch {
      // Ignore storage access errors
    }
    if (mainRef.current) {
      mainRef.current.scrollTop = 0;
    }
  }, [activeView]);

  useEffect(() => {
    setSuppressFocusActionToasts(activeView === "focus");
    return () => setSuppressFocusActionToasts(false);
  }, [activeView, setSuppressFocusActionToasts]);

  const handleOpenContextMenu = useCallback(
    (
      record: ContextMenuRecord,
      e: React.MouseEvent | { clientX: number; clientY: number },
    ) => {
      setContextMenu({
        record,
        x: e.clientX,
        y: e.clientY,
      });
    },
    [],
  );

  const handleOpenTimestamps = useCallback(
    (entryId: string, focus?: TimestampFieldFocus) => {
      setTimestampsState({ entryId, focus: focus ?? null });
    },
    [],
  );

  const activateViewDirect = useCallback((view: ViewId) => {
    preloadView(view);
    if (view === "streamer") {
      setHasVisitedStreamer(true);
    }
    if (view === "library") {
      setHasVisitedLibrary(true);
    }
    if (view === "audio") {
      setHasVisitedAudio(true);
    }
    if (view !== "library") {
      setLibraryZenMode(false);
    }
    setActiveView(view);
  }, []);

  const navigateToView = useCallback(
    (view: ViewId) => {
      const current = activeViewRef.current;
      if (view !== current) {
        const stack = viewHistoryRef.current;
        if (stack[stack.length - 1] !== current) {
          stack.push(current);
          if (stack.length > 25) {
            stack.splice(0, stack.length - 25);
          }
        }
      }
      activateViewDirect(view);
    },
    [activateViewDirect],
  );

  useEffect(() => {
    ensureAndroidBackListener();
  }, []);

  useEffect(() => {
    setActiveKeyboardShortcuts(workspace.settings.keyboardShortcuts);
  }, [workspace.settings.keyboardShortcuts]);

  useEffect(() => {
    if (!isDedicatedSearchTab && activeView === "search") {
      activateViewDirect(navConfig.resolveSafeView("focus"));
    }
  }, [isDedicatedSearchTab, activeView, navConfig, activateViewDirect]);

  const openGlobalSearch = useCallback(
    (mode: "open" | "toggle" = "open") => {
      setMoreSheetOpen(false);
      if (!isDedicatedSearchTab) {
        setGlobalSearchOpen((prev) => (mode === "toggle" ? !prev : true));
      } else {
        setGlobalSearchOpen(false);
        if (mode === "toggle" && activeViewRef.current === "search") {
          const prev = [...viewHistoryRef.current]
            .reverse()
            .find((v) => v !== "search" && !navConfig.hiddenSet.has(v));
          navigateToView(prev ?? navConfig.resolveSafeView("focus"));
        } else {
          navigateToView("search");
        }
      }
    },
    [isDedicatedSearchTab, navConfig, navigateToView],
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const overrides = workspace.settings.keyboardShortcuts;
      if (matchesActionShortcut(e, "globalSearch", overrides)) {
        e.preventDefault();
        openGlobalSearch("toggle");
        return;
      }
      if (matchesActionShortcut(e, "openSettings", overrides)) {
        e.preventDefault();
        setMoreSheetOpen(false);
        setSettingsOpen((prev) => !prev);
        return;
      }
      if (matchesActionShortcut(e, "findInItem", overrides)) {
        const hasFindTarget = Boolean(
          document.querySelector('[data-kanso-find-host="true"]'),
        );
        if (hasFindTarget) {
          e.preventDefault();
          dispatchFindInItem();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [workspace.settings.keyboardShortcuts, openGlobalSearch]);

  useBackHandler(Boolean(contextMenu), BACK_PRIORITY.POPOVER, () => {
    setContextMenu(null);
  });

  useBackHandler(Boolean(timestampsState), BACK_PRIORITY.MODAL, () => {
    setTimestampsState(null);
  });

  useBackHandler(Boolean(detailTarget), BACK_PRIORITY.SHEET, () => {
    setDetailTarget(null);
  });

  useBackHandler(moreSheetOpen, BACK_PRIORITY.SHEET, () => {
    setMoreSheetOpen(false);
  });

  useBackHandler(true, BACK_PRIORITY.VIEW_HISTORY, () => {
    const stack = viewHistoryRef.current;
    while (stack.length > 0) {
      const prev = stack.pop()!;
      if (prev !== activeViewRef.current && !navConfig.hiddenSet.has(prev)) {
        activateViewDirect(prev);
        return true;
      }
    }
    return false;
  });

  // Gently prefetch lightweight primary nav chunks during idle foreground time
  useEffect(() => {
    if (isAndroidApp && isAndroidBackgrounded) return;
    if (typeof window === "undefined") return;

    const candidates = navConfig.desktopGroupsVisible
      .flat()
      .concat(navConfig.mobilePrimaryVisible)
      .filter(
        (id) => id !== activeView && LIGHTWEIGHT_PREFETCH_VIEWS.has(id),
      );
    if (candidates.length === 0) return;

    let cancelled = false;
    const runPrefetch = () => {
      if (cancelled) return;
      for (const id of candidates) {
        preloadView(id);
      }
    };

    const win = window as Window & {
      requestIdleCallback?: (
        cb: () => void,
        opts?: { timeout?: number },
      ) => number;
      cancelIdleCallback?: (handle: number) => void;
    };

    if (typeof win.requestIdleCallback === "function") {
      const idleId = win.requestIdleCallback(runPrefetch, { timeout: 2500 });
      return () => {
        cancelled = true;
        win.cancelIdleCallback?.(idleId);
      };
    }

    const timer = window.setTimeout(runPrefetch, 2000);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    activeView,
    isAndroidApp,
    isAndroidBackgrounded,
    navConfig.desktopGroupsVisible,
    navConfig.mobilePrimaryVisible,
  ]);

  // Safely redirect if the active view is turned off (e.g. from Settings or a Gist pull)
  // and immediately unmount persistent heavy views (Library, Streamer, Audio) while keeping their data.
  useEffect(() => {
    if (navConfig.hiddenSet.has("library") && hasVisitedLibrary) {
      setHasVisitedLibrary(false);
    }
    if (navConfig.hiddenSet.has("streamer") && hasVisitedStreamer) {
      setHasVisitedStreamer(false);
      setStreamerPlayback({
        activeCount: 0,
        playingCount: 0,
        isPlaying: false,
        isViewMuted: false,
        isAllPaused: false,
      });
    }
    if (navConfig.hiddenSet.has("audio") && hasVisitedAudio) {
      setHasVisitedAudio(false);
      setAudioPlayback({
        activeCount: 0,
        playingCount: 0,
        isPlaying: false,
        isViewMuted: false,
        isAllPaused: false,
        primaryTrackId: null,
        primaryTitle: null,
        primaryArtist: null,
        primaryCoverDataUrl: null,
        currentTime: 0,
        duration: 0,
      });
    }
    if (navConfig.hiddenSet.has(activeView)) {
      navigateToView(navConfig.resolveSafeView(workspace.settings.defaultView));
    }
  }, [
    navConfig,
    activeView,
    workspace.settings.defaultView,
    navigateToView,
    hasVisitedLibrary,
    hasVisitedStreamer,
    hasVisitedAudio,
  ]);

  const handleJumpToBookLocation = useCallback(
    (bookLink: BookNoteLink) => {
      const targetBook = bookLink.bookId
        ? workspace.books.find((b) => b.id === bookLink.bookId)
        : undefined;
      if (!targetBook) {
        pushToast("This book is no longer in your Library", "error");
        return;
      }
      setDetailTarget(null);
      setMoreSheetOpen(false);
      setHasVisitedLibrary(true);
      setActiveView("library");
      bookJumpNonceRef.current += 1;
      setBookJumpRequest({
        bookId: targetBook.id,
        unitIndex: bookLink.unitIndex,
        scrollRatio: bookLink.scrollRatio ?? 0,
        nonce: bookJumpNonceRef.current,
      });
    },
    [workspace.books, pushToast],
  );

  const handleJumpToNote = useCallback(
    (noteId: string) => {
      const targetNote = workspace.entries.find(
        (e) => e.id === noteId && e.type === "note",
      );
      if (!targetNote) {
        pushToast("This note is no longer in Notes", "error");
        return;
      }
      setDetailTarget(null);
      setMoreSheetOpen(false);
      setActiveView("notes");
      noteJumpNonceRef.current += 1;
      setNoteJumpRequest({
        noteId: targetNote.id,
        nonce: noteJumpNonceRef.current,
      });
    },
    [workspace.entries, pushToast],
  );

  const handleJumpToListItem = useCallback(
    (listItemId: string) => {
      const targetItem = workspace.listItems.find((i) => i.id === listItemId);
      if (!targetItem) {
        pushToast("This list item is no longer in Lists", "error");
        return;
      }
      setDetailTarget(null);
      setMoreSheetOpen(false);
      setActiveView("lists");
      listItemJumpNonceRef.current += 1;
      setListItemJumpRequest({
        listItemId: targetItem.id,
        nonce: listItemJumpNonceRef.current,
      });
    },
    [workspace.listItems, pushToast],
  );

  const handleJumpToAiChat = useCallback(
    (chatId: string, turnId?: string) => {
      const target = (workspace.aiChats ?? []).find((c) => c.id === chatId);
      if (!target) {
        pushToast("This AI chat is no longer in AI Vault", "error");
        return;
      }
      setDetailTarget(null);
      setMoreSheetOpen(false);
      navigateToView("ai-vault");
      aiVaultJumpNonceRef.current += 1;
      setAiVaultJumpRequest({
        chatId: target.id,
        turnId,
        nonce: aiVaultJumpNonceRef.current,
      });
    },
    [workspace.aiChats, pushToast, navigateToView],
  );

  const handleExecuteGlobalSearchAction = useCallback(
    (
      action: GlobalSearchAction,
      options?: {
        newTab?: boolean;
        noteSearchHighlight?: NoteJumpRequest["searchHighlight"];
      },
    ) => {
      if (action.kind === "view") {
        setDetailTarget(null);
        setMoreSheetOpen(false);
        navigateToView(action.viewId);
        return;
      }
      if (action.kind === "note_item") {
        setDetailTarget(null);
        setMoreSheetOpen(false);
        navigateToView("notes");
        noteJumpNonceRef.current += 1;
        setNoteJumpRequest({
          ...action.payload,
          newTab: options?.newTab ?? action.payload.newTab,
          searchHighlight:
            options?.noteSearchHighlight ?? action.payload.searchHighlight,
          nonce: noteJumpNonceRef.current,
        });
        return;
      }
      if (action.kind === "list_item") {
        setDetailTarget(null);
        setMoreSheetOpen(false);
        navigateToView("lists");
        listItemJumpNonceRef.current += 1;
        setListItemJumpRequest({
          ...action.payload,
          newTab: options?.newTab ?? action.payload.newTab,
          nonce: listItemJumpNonceRef.current,
        });
        return;
      }
      if (action.kind === "book") {
        setDetailTarget(null);
        setMoreSheetOpen(false);
        navigateToView("library");
        bookJumpNonceRef.current += 1;
        setBookJumpRequest({
          ...action.payload,
          nonce: bookJumpNonceRef.current,
        });
        return;
      }
      if (action.kind === "ai_chat") {
        handleJumpToAiChat(action.payload.chatId, action.payload.turnId);
        return;
      }
      if (action.kind === "domain") {
        setDetailTarget(null);
        setMoreSheetOpen(false);
        emitDomainJump(action.payload);
        navigateToView(action.payload.viewId);
      }
    },
    [navigateToView, handleJumpToAiChat],
  );

  const handleOpenDetail = useCallback(
    (target: DetailSheetTarget) => {
      if (target.mode === "list_item" && activeView !== "achievements") {
        if (target.id) handleJumpToListItem(target.id);
        return;
      }
      setDetailTarget(target);
    },
    [handleJumpToListItem, activeView],
  );

  const allActiveNotes = useMemo(
    () =>
      workspace.entries.filter(
        (e) =>
          e.type === "note" && !e.archived && e.noteStatus !== "archived",
      ),
    [workspace.entries],
  );

  const allLevelUpWikiItems = useMemo(() => {
    const items: Array<{
      id: string;
      title: string;
      kind: "skill" | "resource";
      subtitle?: string;
    }> = [];
    for (const sk of workspace.levelUpSkills ?? []) {
      items.push({
        id: sk.id,
        title: sk.name,
        kind: "skill",
        subtitle: `${sk.family} · ${sk.domain}`,
      });
    }
    for (const res of workspace.levelUpResources ?? []) {
      items.push({
        id: res.id,
        title: res.title,
        kind: "resource",
        subtitle: res.platformOrAuthor || res.format,
      });
    }
    return items;
  }, [workspace.levelUpSkills, workspace.levelUpResources]);

  const handleOpenWikiNote = useCallback(
    (noteId: string, title?: string) => {
      if (noteId.startsWith("lu-skill:")) {
        const skillId = noteId.slice("lu-skill:".length);
        setDetailTarget(null);
        setMoreSheetOpen(false);
        emitDomainJump({
          viewId: "level-up",
          subView: "skill-tree",
          sourceKind: "level_up_skill",
          sourceId: skillId,
        });
        navigateToView("level-up");
        return;
      }
      if (noteId.startsWith("lu-res:")) {
        const resId = noteId.slice("lu-res:".length);
        setDetailTarget(null);
        setMoreSheetOpen(false);
        emitDomainJump({
          viewId: "level-up",
          subView: "cockpit",
          sourceKind: "level_up_resource",
          sourceId: resId,
        });
        navigateToView("level-up");
        return;
      }
      const normalizedTitle = (title || "").trim().toLowerCase();
      const target =
        (noteId
          ? workspace.entries.find(
              (e) => e.id === noteId && e.type === "note",
            )
          : undefined) ??
        (normalizedTitle
          ? workspace.entries.find(
              (e) =>
                e.type === "note" &&
                (e.title || "").trim().toLowerCase() === normalizedTitle,
            )
          : undefined);
      if (!target) {
        pushToast("This linked note is no longer in Notes", "error");
        return;
      }
      handleJumpToNote(target.id);
    },
    [workspace.entries, handleJumpToNote, navigateToView, pushToast],
  );

  const handleCreateLinkedWikiNote = useCallback(
    (title: string) => {
      return addNotePage({ title: title.trim() || "Untitled Note" });
    },
    [addNotePage],
  );

  const editorWikiLinkValue = useMemo(
    () => ({
      allNotes: allActiveNotes,
      allLevelUpItems: allLevelUpWikiItems,
      onOpenNote: handleOpenWikiNote,
      onCreateLinkedNote: handleCreateLinkedWikiNote,
    }),
    [
      allActiveNotes,
      allLevelUpWikiItems,
      handleOpenWikiNote,
      handleCreateLinkedWikiNote,
    ],
  );

  const handleJumpToCrossViewBacklink = useCallback(
    (backlink: CrossViewBacklink) => {
      if (
        backlink.sourceKind === "task" ||
        backlink.sourceKind === "event" ||
        backlink.sourceKind === "log" ||
        backlink.sourceKind === "achievement"
      ) {
        const mode =
          backlink.entryType === "event"
            ? "event"
            : backlink.entryType === "task"
              ? "task"
              : "log";
        handleOpenDetail({ mode, id: backlink.sourceId });
        return;
      }
      if (backlink.sourceKind === "list_item") {
        handleJumpToListItem(backlink.sourceId);
        return;
      }
      if (
        backlink.sourceKind === "book" ||
        backlink.sourceKind === "highlight"
      ) {
        handleJumpToBookLocation({
          bookId: backlink.bookId || backlink.sourceId,
          bookTitle: backlink.title,
          unitIndex: backlink.unitIndex ?? 0,
          scrollRatio: 0,
          locationLabel: backlink.subtitle || "",
        });
        return;
      }
      emitDomainJump({
        sourceKind: backlink.sourceKind,
        sourceId: backlink.sourceId,
        viewId: backlink.viewId,
        listId: backlink.listId,
        bookId: backlink.bookId,
        unitIndex: backlink.unitIndex,
        languageId: backlink.languageId,
      });
      navigateToView(backlink.viewId);
    },
    [
      handleOpenDetail,
      handleJumpToListItem,
      handleJumpToBookLocation,
      navigateToView,
    ],
  );

  const handleMuteBackgroundStreamer = useCallback(() => {
    if (
      hasVisitedStreamer &&
      streamerPlayback.activeCount > 0 &&
      streamerPlayback.isPlaying &&
      !streamerPlayback.isViewMuted
    ) {
      streamerControllerRef.current?.toggleViewMute();
    }
  }, [hasVisitedStreamer, streamerPlayback]);

  const handleStreamerPlaybackChange = useCallback(
    (summary: StreamerPlaybackSummary) => {
      setStreamerPlayback(summary);
    },
    [],
  );

  const handleAudioPlaybackChange = useCallback(
    (summary: AudioPlaybackSummary) => {
      setAudioPlayback(summary);
    },
    [],
  );

  const showStreamerAudioControls =
    hasVisitedStreamer &&
    streamerPlayback.activeCount > 0 &&
    (streamerPlayback.isPlaying || streamerPlayback.isAllPaused);

  const showAudioStudioControls =
    hasVisitedAudio && audioPlayback.activeCount > 0;

  const todayKey = getTodayKey();

  const showNavCounts = workspace.settings.showNavCounts ?? true;

  const navCounts = useMemo(() => {
    const hidden = navConfig.hiddenSet;
    if (!showNavCounts) {
      return {
        search: 0,
        focus: 0,
        timeline: 0,
        habits: 0,
        achievements: 0,
        "level-up": 0,
        notes: 0,
        "ai-vault": 0,
        events: 0,
        lists: 0,
        dossier: 0,
        library: 0,
        streamer: 0,
        audio: 0,
        contacts: 0,
        finance: 0,
        languages: 0,
      };
    }

    const activeEntries = workspace.entries;
    const needLists = !hidden.has("lists") || !hidden.has("achievements");
    const activeListItems = needLists
      ? (() => {
          const activeListsSet = new Set(workspace.lists.map((l) => l.id));
          return workspace.listItems.filter((i) => activeListsSet.has(i.listId));
        })()
      : [];

    const activeFocus = hidden.has("focus")
      ? 0
      : workspace.settings.focusMode === "autofocus"
        ? activeEntries.filter(
            (e) =>
              e.source === "autofocus" && !e.completed && !e.archived,
          ).length
        : activeEntries.filter(
            (e) =>
              (e.source === "focus-anchor" ||
                e.source === "focus-active" ||
                e.focusBucket === "anchor" ||
                e.focusBucket === "x-active") &&
              !e.completed,
          ).length;
    const logCreatedOnly =
      (workspace.settings.logTimestampMode ?? "created-only") === "created-only";
    const todayTimeline = hidden.has("timeline")
      ? 0
      : activeEntries.filter(
          (e) =>
            isVisibleOnTimeline(e) &&
            getEntryDayKey(e, { logCreatedOnly }) === todayKey,
        ).length;
    const notesCount = hidden.has("notes")
      ? 0
      : activeEntries.filter(
          (e) => e.type === "note" && !e.archived && e.noteStatus !== "archived",
        ).length;
    const eventsCount = hidden.has("events")
      ? 0
      : activeEntries.filter((e) => e.type === "event").length;
    const habitsTodayLeft = hidden.has("habits")
      ? 0
      : workspace.habits.filter((h) => !h.completions[todayKey]).length;
    const achievementsCount = hidden.has("achievements")
      ? 0
      : activeListItems.filter((i) => i.status === "done").length +
        activeEntries.filter(
          (e) => e.isAchievement && (e.type !== "task" || e.completed),
        ).length;
    const listsCount = hidden.has("lists") ? 0 : activeListItems.length;
    const libraryCount = hidden.has("library") ? 0 : workspace.books.length;
    const activeStreamerTabKey = workspace.streamerState.activeTabKey ?? null;
    const activeStreamerPreset =
      activeStreamerTabKey && activeStreamerTabKey !== "scratch"
        ? workspace.streamPresets.find((p) => p.id === activeStreamerTabKey)
        : null;
    const streamerCount = hidden.has("streamer")
      ? 0
      : activeStreamerPreset
        ? activeStreamerPreset.streamIds.length
        : activeStreamerTabKey === "scratch"
          ? workspace.streamerState.activeStreamIds.length
          : 0;
    const audioCount = hidden.has("audio")
      ? 0
      : (workspace.audioTracks ?? []).length;
    const contactsCount = hidden.has("contacts")
      ? 0
      : (workspace.contacts ?? []).length;
    const financeCount = hidden.has("finance")
      ? 0
      : (workspace.financeTransactions ?? []).length;
    const languagesCount = hidden.has("languages")
      ? 0
      : (workspace.languageItems ?? []).length;
    const aiVaultCount = hidden.has("ai-vault")
      ? 0
      : (workspace.aiChats ?? []).length;
    const dossierCount = hidden.has("dossier")
      ? 0
      : (workspace.dossierResumes ?? []).length;

    const levelUpCount = hidden.has("level-up")
      ? 0
      : (workspace.levelUpResources ?? []).filter((r) => r.status === "active")
          .length;

    return {
      search: 0,
      focus: activeFocus,
      timeline: todayTimeline,
      habits: habitsTodayLeft,
      achievements: achievementsCount,
      "level-up": levelUpCount,
      notes: notesCount,
      "ai-vault": aiVaultCount,
      events: eventsCount,
      lists: listsCount,
      dossier: dossierCount,
      library: libraryCount,
      streamer: streamerCount,
      audio: audioCount,
      contacts: contactsCount,
      finance: financeCount,
      languages: languagesCount,
    };
  }, [
    showNavCounts,
    navConfig.hiddenSet,
    workspace.entries,
    workspace.habits,
    workspace.lists,
    workspace.listItems,
    workspace.levelUpResources,
    workspace.dossierResumes,
    workspace.books.length,
    workspace.streamPresets,
    workspace.streamerState.activeTabKey,
    workspace.streamerState.activeStreamIds.length,
    workspace.audioTracks,
    workspace.contacts,
    workspace.financeTransactions,
    workspace.languageItems,
    workspace.aiChats,
    todayKey,
  ]);

  const toggleColorMode = () => {
    updateSettings({
      colorMode: workspace.settings.colorMode === "dark" ? "light" : "dark",
    });
  };

  const toggleDesktopSidebar = useCallback(() => {
    setRailTooltip(null);
    setDesktopSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(DESKTOP_SIDEBAR_COLLAPSED_KEY, next ? "1" : "0");
      } catch {
        // Ignore storage write errors in restricted browsing contexts
      }
      return next;
    });
  }, []);

  const showRailTooltip = useCallback(
    (
      e: React.MouseEvent<HTMLElement> | React.FocusEvent<HTMLElement>,
      label: string,
      sublabel?: string,
    ) => {
      if (!desktopSidebarCollapsed) return;
      const rect = e.currentTarget.getBoundingClientRect();
      setRailTooltip({
        label,
        sublabel,
        top: rect.top + rect.height / 2,
      });
    },
    [desktopSidebarCollapsed],
  );

  const hideRailTooltip = useCallback(() => {
    setRailTooltip(null);
  }, []);

  const openModal = (tab: SettingsModalTab) => {
    setRailTooltip(null);
    setMoreSheetOpen(false);
    setSettingsInitialTab(tab);
    setSettingsOpen(true);
  };

  const isOnline = useOnlineStatus();
  const hasGistToken = Boolean(gistConfig.token.trim());
  const hasGistId = Boolean(gistConfig.gistId.trim());
  const isGistConfigured = hasGistToken || hasGistId;

  const isR2Active = syncProvider === "r2";
  const isActiveSyncConfigured = isR2Active
    ? isR2WorkspaceConfigured
    : isGistConfigured;
  const canPushActiveSync = isR2Active
    ? isR2WorkspaceConfigured
    : hasGistToken;
  const canPullActiveSync = isR2Active
    ? isR2WorkspaceConfigured
    : hasGistId;
  const activeLastSyncedAt = isR2Active
    ? r2SyncConfig.lastSyncedAt
    : gistConfig.lastSyncedAt;
  const activeLastDirection = isR2Active
    ? r2SyncConfig.lastDirection
    : gistConfig.lastDirection;
  const syncFullLabel = isR2Active ? "Cloudflare R2" : "GitHub Gist";
  const syncShortLabel = isR2Active ? "R2" : "Gist";
  const syncSetupLabel = isR2Active ? "R2 Sync" : "Gist Sync";

  const autoPushActive =
    Boolean(gistConfig.autoPushEnabled) &&
    (isR2Active ? isR2WorkspaceConfigured : hasGistToken && hasGistId);
  const autoPushIndicatorOn =
    autoPushActive && gistConfig.autoPushIndicatorEnabled !== false;
  const autoPushIndicatorStyle =
    gistConfig.autoPushIndicatorStyle ?? "push-button";
  const showPushButtonIndicator =
    autoPushIndicatorOn && autoPushIndicatorStyle === "push-button";
  const showSidebarLineIndicator =
    autoPushIndicatorOn &&
    (autoPushIndicatorStyle === "sidebar-line" ||
      autoPushStatus.phase === "conflict");
  const isAutoPushConflict = autoPushStatus.phase === "conflict";
  const isAutoPushError = autoPushStatus.phase === "error";
  const isAutoPushPending = autoPushStatus.phase === "pending";
  const isAutoPushSynced = autoPushStatus.phase === "synced";
  const isAutoPushWorking =
    gistSyncBusy === "push" ||
    autoPushStatus.phase === "checking" ||
    autoPushStatus.phase === "pushing";

  const autoPullActive =
    Boolean(gistConfig.autoPullEnabled) &&
    (isR2Active ? isR2WorkspaceConfigured : hasGistId);
  const autoPullIndicatorOn =
    autoPullActive && gistConfig.autoPullIndicatorEnabled !== false;
  const autoPullIndicatorStyle =
    gistConfig.autoPullIndicatorStyle ?? "pull-button";
  const showPullButtonIndicator =
    autoPullIndicatorOn && autoPullIndicatorStyle === "pull-button";
  const showPullSidebarLineIndicator =
    autoPullIndicatorOn &&
    (autoPullIndicatorStyle === "sidebar-line" ||
      autoPullStatus.phase === "conflict");
  const isAutoPullConflict = autoPullStatus.phase === "conflict";
  const isAutoPullError = autoPullStatus.phase === "error";
  const isAutoPullPulled = autoPullStatus.phase === "pulled";
  const isAutoPullChecking = autoPullStatus.phase === "checking";
  const isAutoPullWorking =
    gistSyncBusy === "pull" ||
    autoPullStatus.phase === "checking" ||
    autoPullStatus.phase === "pulling";

  const isMoreViewActive = navConfig.mobileMoreVisible.includes(activeView);
  const activeViewDef = VIEW_META_MAP[activeView];

  const isFixedHeightView =
    activeView === "focus" ||
    activeView === "habits" ||
    activeView === "finance" ||
    activeView === "languages" ||
    activeView === "streamer" ||
    activeView === "audio" ||
    activeView === "library" ||
    activeView === "notes" ||
    activeView === "ai-vault" ||
    activeView === "lists" ||
    activeView === "events" ||
    activeView === "timeline" ||
    activeView === "achievements" ||
    activeView === "level-up" ||
    activeView === "dossier" ||
    activeView === "contacts";

  return (
    <MobileNavProvider value={mobileNavContextValue}>
    <EditorWikiLinkProvider value={editorWikiLinkValue}>
    <div
      className="h-dvh overflow-hidden overscroll-none flex flex-col lg:h-auto lg:min-h-dvh lg:overflow-visible lg:flex-row"
      style={{
        backgroundColor: "var(--bg-canvas)",
        color: "var(--text-primary)",
      }}
    >
      {/* Desktop Sidebar Navigation (Collapsible 240px ↔ 68px Icon Rail) */}
      {!(activeView === "library" && libraryZenMode) && (
        <aside
          className={`hidden lg:flex lg:flex-col lg:shrink-0 lg:sticky lg:top-0 lg:h-dvh border-r transition-[width,padding] duration-200 ease-out ${
            desktopSidebarCollapsed ? "lg:w-[68px] px-2 py-4" : "lg:w-60 px-3.5 py-5"
          }`}
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          {desktopSidebarCollapsed ? (
            <div className="flex flex-col items-center gap-2 pb-3.5 shrink-0">
              <div
                className="h-9 w-9 flex items-center justify-center rounded-xl"
                title="Kanso"
              >
                <KansoLogo size={24} />
              </div>
              <button
                type="button"
                onClick={toggleDesktopSidebar}
                onMouseEnter={(e) =>
                  showRailTooltip(e, "Expand sidebar", "Show labels")
                }
                onFocus={(e) =>
                  showRailTooltip(e, "Expand sidebar", "Show labels")
                }
                onMouseLeave={hideRailTooltip}
                onBlur={hideRailTooltip}
                className="w-10 h-8 flex items-center justify-center rounded-lg border transition-colors hover:bg-[var(--bg-surface-subtle)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] cursor-pointer"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-secondary)",
                }}
                aria-label="Expand sidebar"
              >
                <PanelLeftOpen className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="px-2.5 pb-5 flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <KansoLogo size={24} />
                <span className="font-display text-lg font-bold tracking-tight whitespace-nowrap">
                  Kanso
                </span>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={toggleColorMode}
                  className="h-8 w-8 flex items-center justify-center rounded-lg transition-colors hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                  style={{ color: "var(--text-secondary)" }}
                  title={`Switch to ${workspace.settings.colorMode === "dark" ? "light" : "dark"} mode`}
                  aria-label="Toggle light or dark mode"
                >
                  {workspace.settings.colorMode === "dark" ? (
                    <Sun className="w-4 h-4" />
                  ) : (
                    <Moon className="w-4 h-4" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={toggleDesktopSidebar}
                  className="h-8 w-8 flex items-center justify-center rounded-lg transition-colors hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                  style={{ color: "var(--text-secondary)" }}
                  title="Collapse sidebar to icon rail"
                  aria-label="Collapse sidebar to icon rail"
                >
                  <PanelLeftClose className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {!isDedicatedSearchTab && (
            <div className={desktopSidebarCollapsed ? "flex justify-center pb-2.5 shrink-0" : "pb-3 shrink-0"}>
              {desktopSidebarCollapsed ? (
                <button
                  type="button"
                  onClick={() => openGlobalSearch("open")}
                  onMouseEnter={(e) =>
                    showRailTooltip(e, "Global Search", "Ctrl/Cmd + Shift + F")
                  }
                  onFocus={(e) =>
                    showRailTooltip(e, "Global Search", "Ctrl/Cmd + Shift + F")
                  }
                  onMouseLeave={hideRailTooltip}
                  onBlur={hideRailTooltip}
                  className="w-10 h-9 flex items-center justify-center rounded-xl border transition-colors hover:bg-[var(--bg-surface-subtle)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] cursor-pointer"
                  style={{
                    backgroundColor: globalSearchOpen
                      ? "var(--accent-soft)"
                      : "var(--bg-surface-subtle)",
                    borderColor: globalSearchOpen
                      ? "var(--accent)"
                      : "var(--border-subtle)",
                    color: globalSearchOpen
                      ? "var(--accent)"
                      : "var(--text-secondary)",
                  }}
                  aria-label="Open Global Search"
                >
                  <Search className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => openGlobalSearch("open")}
                  className="w-full h-9 px-2.5 rounded-xl border flex items-center justify-between gap-2 text-xs transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                  style={{
                    backgroundColor: globalSearchOpen
                      ? "var(--accent-soft)"
                      : "var(--bg-surface-subtle)",
                    borderColor: globalSearchOpen
                      ? "var(--accent)"
                      : "var(--border-subtle)",
                    color: globalSearchOpen
                      ? "var(--accent)"
                      : "var(--text-secondary)",
                  }}
                  aria-label="Open Global Search"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <Search className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate font-medium">Search...</span>
                  </span>
                  <kbd
                    className="text-[10px] font-mono tabular-nums px-1.5 py-0.5 rounded border shrink-0"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-muted)",
                    }}
                  >
                    {formatShortcutDisplay(
                      resolveShortcutBinding(
                        "globalSearch",
                        workspace.settings.keyboardShortcuts,
                      ),
                    )}
                  </kbd>
                </button>
              )}
            </div>
          )}

          <nav
            onScroll={desktopSidebarCollapsed ? hideRailTooltip : undefined}
            className={`flex-1 overflow-y-auto overflow-x-hidden ${
              desktopSidebarCollapsed ? "space-y-2.5" : "space-y-3"
            }`}
            aria-label="Main workspace navigation"
          >
            {navConfig.desktopGroupsVisible.map((groupIds, groupIdx) => (
              <div
                key={groupIdx}
                className={
                  groupIdx > 0
                    ? `${desktopSidebarCollapsed ? "pt-2.5" : "pt-3"} border-t space-y-1`
                    : "space-y-1"
                }
                style={
                  groupIdx > 0
                    ? { borderColor: "var(--border-subtle)" }
                    : undefined
                }
              >
                {groupIds.map((viewId) => {
                  const item = VIEW_META_MAP[viewId];
                  const Icon = item.icon;
                  const active = activeView === item.id;
                  const count = navCounts[item.id] ?? 0;
                  const isStreamerRowWithControls =
                    item.id === "streamer" && showStreamerAudioControls;
                  const isAudioRowWithControls =
                    item.id === "audio" && showAudioStudioControls;

                  if (desktopSidebarCollapsed) {
                    const hasMediaState =
                      isStreamerRowWithControls || isAudioRowWithControls;
                    const mediaMuted = isAudioRowWithControls
                      ? audioPlayback.isViewMuted
                      : streamerPlayback.isViewMuted;
                    const mediaPaused = isAudioRowWithControls
                      ? audioPlayback.isAllPaused
                      : streamerPlayback.isAllPaused;
                    const mediaPlaying = isAudioRowWithControls
                      ? audioPlayback.isPlaying
                      : streamerPlayback.isPlaying;
                    const mediaActiveCount = isAudioRowWithControls
                      ? audioPlayback.activeCount
                      : streamerPlayback.activeCount;

                    const mediaStatusLabel = hasMediaState
                      ? mediaMuted
                        ? `Muted · ${mediaActiveCount} active`
                        : mediaPlaying
                          ? `Playing · ${mediaActiveCount} active`
                          : mediaPaused
                            ? `Paused · ${mediaActiveCount} active`
                            : `${mediaActiveCount} active`
                      : undefined;

                    const tooltipSublabel = mediaStatusLabel
                      ? showNavCounts && count > 0
                        ? `${mediaStatusLabel} · ${count}`
                        : mediaStatusLabel
                      : showNavCounts
                        ? `${count} ${count === 1 ? "item" : "items"}`
                        : undefined;

                    const formattedBadge = count > 99 ? "99+" : String(count);

                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => navigateToView(item.id)}
                        onMouseEnter={(e) => {
                          preloadView(item.id);
                          showRailTooltip(e, item.label, tooltipSublabel);
                        }}
                        onFocus={(e) => {
                          preloadView(item.id);
                          showRailTooltip(e, item.label, tooltipSublabel);
                        }}
                        onMouseLeave={hideRailTooltip}
                        onBlur={hideRailTooltip}
                        aria-label={
                          tooltipSublabel
                            ? `${item.label} (${tooltipSublabel})`
                            : item.label
                        }
                        aria-current={active ? "page" : undefined}
                        className="relative mx-auto w-11 h-11 flex items-center justify-center rounded-xl transition-colors hover:bg-[var(--bg-surface-subtle)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] cursor-pointer"
                        style={{
                          backgroundColor: active
                            ? "var(--accent-soft)"
                            : "transparent",
                          color: active
                            ? "var(--accent)"
                            : "var(--text-secondary)",
                        }}
                      >
                        <Icon className="w-[18px] h-[18px] shrink-0" />

                        {showNavCounts && !hasMediaState && count > 0 && (
                          <span
                            className="absolute -top-0.5 -right-0.5 min-w-[16px] h-[16px] px-1 rounded-full text-[9px] font-mono font-semibold tabular-nums leading-none flex items-center justify-center border pointer-events-none"
                            style={{
                              backgroundColor: active
                                ? "var(--accent)"
                                : "var(--bg-surface-subtle)",
                              color: active
                                ? "var(--accent-fg)"
                                : "var(--text-primary)",
                              borderColor: active
                                ? "var(--bg-surface)"
                                : "var(--border-strong)",
                            }}
                          >
                            {formattedBadge}
                          </span>
                        )}

                        {hasMediaState && (
                          <span
                            aria-hidden="true"
                            className="absolute bottom-1 right-1 w-2.5 h-2.5 rounded-full ring-2 ring-[var(--bg-surface)] pointer-events-none"
                            style={{
                              backgroundColor: mediaMuted
                                ? "var(--danger)"
                                : mediaPlaying
                                  ? "var(--accent)"
                                  : "var(--warning)",
                            }}
                          />
                        )}
                      </button>
                    );
                  }

                  if (isStreamerRowWithControls || isAudioRowWithControls) {
                    const isAudioRow = isAudioRowWithControls;
                    const rowPaused = isAudioRow
                      ? audioPlayback.isAllPaused
                      : streamerPlayback.isAllPaused;
                    const rowMuted = isAudioRow
                      ? audioPlayback.isViewMuted
                      : streamerPlayback.isViewMuted;
                    const rowPlaying = isAudioRow
                      ? audioPlayback.isPlaying
                      : streamerPlayback.isPlaying;

                    return (
                      <div
                        key={item.id}
                        className="w-full flex items-center justify-between gap-1.5 pl-3 pr-2 py-1.5 rounded-xl text-sm font-medium transition-colors"
                        style={{
                          backgroundColor: active
                            ? "var(--accent-soft)"
                            : "transparent",
                          color: active
                            ? "var(--accent)"
                            : "var(--text-secondary)",
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => navigateToView(item.id)}
                          onMouseEnter={() => preloadView(item.id)}
                          onFocus={() => preloadView(item.id)}
                          className="flex items-center gap-2.5 min-w-0 flex-1 py-0.5 text-left whitespace-nowrap cursor-pointer"
                        >
                          <Icon className="w-4 h-4 shrink-0" />
                          <span className="truncate">{item.label}</span>
                        </button>

                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (isAudioRow) {
                                audioControllerRef.current?.togglePauseAll();
                              } else {
                                streamerControllerRef.current?.togglePauseAll();
                              }
                            }}
                            className="h-6 w-6 flex items-center justify-center rounded-md transition-colors hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                            style={{
                              color: rowPaused
                                ? "var(--accent)"
                                : "var(--text-secondary)",
                            }}
                            title={
                              isAudioRow
                                ? rowPaused
                                  ? "Resume audio"
                                  : "Pause audio"
                                : rowPaused
                                  ? "Resume all streams"
                                  : "Pause all streams"
                            }
                            aria-label={
                              isAudioRow
                                ? rowPaused
                                  ? "Resume audio"
                                  : "Pause audio"
                                : rowPaused
                                  ? "Resume all streams"
                                  : "Pause all streams"
                            }
                          >
                            {rowPaused ? (
                              <Play className="w-3.5 h-3.5" />
                            ) : (
                              <Pause className="w-3.5 h-3.5" />
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (isAudioRow) {
                                audioControllerRef.current?.toggleViewMute();
                              } else {
                                streamerControllerRef.current?.toggleViewMute();
                              }
                            }}
                            className="h-6 w-6 flex items-center justify-center rounded-md transition-colors hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                            style={{
                              color: rowMuted
                                ? "var(--danger)"
                                : rowPlaying
                                  ? "var(--accent)"
                                  : "var(--text-secondary)",
                            }}
                            title={
                              isAudioRow
                                ? rowMuted
                                  ? "Unmute Audio"
                                  : "Mute Audio"
                                : rowMuted
                                  ? "Unmute Streamer"
                                  : "Temporarily mute Streamer"
                            }
                            aria-label={
                              isAudioRow
                                ? rowMuted
                                  ? "Unmute Audio"
                                  : "Mute Audio"
                                : rowMuted
                                  ? "Unmute Streamer"
                                  : "Temporarily mute Streamer"
                            }
                          >
                            {rowMuted ? (
                              <VolumeX className="w-3.5 h-3.5" />
                            ) : (
                              <Volume2 className="w-3.5 h-3.5" />
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (isAudioRow) {
                                audioControllerRef.current?.stopAll();
                              } else {
                                streamerControllerRef.current?.stopAll();
                              }
                            }}
                            className="h-6 w-6 flex items-center justify-center rounded-md transition-colors hover:bg-[var(--bg-surface-subtle)] hover:text-[var(--danger)] text-[var(--text-secondary)] cursor-pointer"
                            title={isAudioRow ? "Stop Audio" : "Stop all streams"}
                            aria-label={isAudioRow ? "Stop Audio" : "Stop all streams"}
                          >
                            <Square className="w-3 h-3 fill-current" />
                          </button>
                        </div>
                      </div>
                    );
                  }

                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => navigateToView(item.id)}
                      onMouseEnter={() => preloadView(item.id)}
                      onFocus={() => preloadView(item.id)}
                      className="w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl text-sm font-medium transition-colors cursor-pointer"
                      style={{
                        backgroundColor: active
                          ? "var(--accent-soft)"
                          : "transparent",
                        color: active
                          ? "var(--accent)"
                          : "var(--text-secondary)",
                      }}
                    >
                      <span className="flex items-center gap-2.5 whitespace-nowrap">
                        <Icon className="w-4 h-4 shrink-0" />
                        <span>{item.label}</span>
                      </span>
                      {showNavCounts && (
                        <span
                          className="text-xs font-mono tabular-nums"
                          style={{
                            color: active
                              ? "var(--accent)"
                              : "var(--text-muted)",
                          }}
                        >
                          {count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            ))}
          </nav>

          {/* Bottom Utility Dock */}
          {desktopSidebarCollapsed ? (
            <div
              className="pt-3 mt-2.5 border-t flex flex-col items-center gap-1.5 shrink-0"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <button
                type="button"
                onClick={() => openModal("sync")}
                onMouseEnter={(e) =>
                  showRailTooltip(
                    e,
                    syncSetupLabel,
                    gistSyncBusy
                      ? gistSyncBusy === "push"
                        ? "Pushing..."
                        : "Pulling..."
                      : isActiveSyncConfigured
                        ? activeLastSyncedAt
                          ? `Synced ${new Date(activeLastSyncedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`
                          : "Configured"
                        : "Setup",
                  )
                }
                onFocus={(e) =>
                  showRailTooltip(
                    e,
                    syncSetupLabel,
                    isActiveSyncConfigured ? "Configured" : "Setup",
                  )
                }
                onMouseLeave={hideRailTooltip}
                onBlur={hideRailTooltip}
                className="relative w-11 h-10 flex items-center justify-center rounded-xl border transition-colors hover:bg-[var(--bg-surface-subtle)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] cursor-pointer"
                style={{
                  backgroundColor: "var(--bg-surface-subtle)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-secondary)",
                }}
                aria-label={`Open ${syncFullLabel} Sync`}
              >
                {gistSyncBusy !== null ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <RefreshCw className="w-4 h-4" />
                )}
                {autoPushIndicatorOn &&
                  (isAutoPushPending || isAutoPushConflict || isAutoPushError || isAutoPushSynced) && (
                    <span
                      className={`absolute top-1.5 right-1.5 w-2 h-2 rounded-full ${
                        isAutoPushPending ? "animate-pulse" : ""
                      }`}
                      style={{
                        backgroundColor:
                          isAutoPushConflict || isAutoPushError
                            ? "var(--danger)"
                            : isAutoPushSynced
                              ? "var(--accent)"
                              : "#f59e0b",
                      }}
                    />
                  )}
              </button>

              <PWAInstallButton
                variant="rail"
                onRailHover={showRailTooltip}
                onRailLeave={hideRailTooltip}
              />

              <button
                type="button"
                onClick={() => openModal("workspace")}
                onMouseEnter={(e) =>
                  showRailTooltip(
                    e,
                    "Settings",
                    `${workspace.settings.theme} · ${workspace.settings.xActiveLimit}`,
                  )
                }
                onFocus={(e) =>
                  showRailTooltip(
                    e,
                    "Settings",
                    `${workspace.settings.theme} · ${workspace.settings.xActiveLimit}`,
                  )
                }
                onMouseLeave={hideRailTooltip}
                onBlur={hideRailTooltip}
                className="w-11 h-10 flex items-center justify-center rounded-xl border transition-colors hover:bg-[var(--bg-surface-subtle)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] cursor-pointer"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--accent)",
                }}
                aria-label="Open Settings"
              >
                <Settings className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={toggleColorMode}
                onMouseEnter={(e) =>
                  showRailTooltip(
                    e,
                    workspace.settings.colorMode === "dark"
                      ? "Light Mode"
                      : "Dark Mode",
                    "Switch theme",
                  )
                }
                onFocus={(e) =>
                  showRailTooltip(
                    e,
                    workspace.settings.colorMode === "dark"
                      ? "Light Mode"
                      : "Dark Mode",
                    "Switch theme",
                  )
                }
                onMouseLeave={hideRailTooltip}
                onBlur={hideRailTooltip}
                className="w-11 h-10 flex items-center justify-center rounded-xl border transition-colors hover:bg-[var(--bg-surface-subtle)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] cursor-pointer"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-secondary)",
                }}
                aria-label="Toggle light or dark mode"
              >
                {workspace.settings.colorMode === "dark" ? (
                  <Sun className="w-4 h-4" />
                ) : (
                  <Moon className="w-4 h-4" />
                )}
              </button>
            </div>
          ) : (
            <div
              className="pt-3.5 mt-3 border-t space-y-2 shrink-0"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              {/* Top Row: Inline Push & Pull Buttons */}
              {isActiveSyncConfigured ? (
                <div className="space-y-1.5">
                  {showSidebarLineIndicator &&
                    autoPushStatus.phase !== "idle" && (
                      <button
                        type="button"
                        onClick={() => {
                          if (isR2Active && isAutoPushConflict) {
                            void openWorkspaceR2PushConflictPrompt();
                          } else {
                            openModal("sync");
                          }
                        }}
                        className="w-full px-1 flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-left cursor-pointer hover:opacity-85"
                        style={{
                          color:
                            isAutoPushConflict || isAutoPushError
                              ? "var(--danger)"
                              : isAutoPushSynced
                                ? "var(--accent)"
                                : "var(--text-muted)",
                        }}
                        title={
                          isR2Active && isAutoPushConflict
                            ? "Resolve Cloudflare R2 sync conflict"
                            : "Open Cloud Sync settings"
                        }
                      >
                        <span className="flex items-center gap-1.5 min-w-0">
                          <span
                            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                              isAutoPushPending || isAutoPushWorking
                                ? "animate-pulse"
                                : ""
                            }`}
                            style={{
                              backgroundColor:
                                isAutoPushConflict || isAutoPushError
                                  ? "var(--danger)"
                                  : isAutoPushSynced
                                    ? "var(--accent)"
                                    : "#f59e0b",
                            }}
                          />
                          <span className="truncate">
                            {autoPushStatus.phase === "pending" &&
                            autoPushStatus.secondsRemaining !== null
                              ? `Auto-push in ${autoPushStatus.secondsRemaining}s`
                              : autoPushStatus.phase === "checking"
                                ? `Checking ${syncShortLabel}...`
                                : autoPushStatus.phase === "pushing"
                                  ? "Auto-pushing..."
                                  : autoPushStatus.phase === "conflict"
                                    ? "Paused: Pull needed"
                                    : autoPushStatus.phase === "offline"
                                      ? "Offline · queued"
                                      : autoPushStatus.phase === "error"
                                        ? "Auto-push error"
                                        : "Auto-pushed"}
                          </span>
                        </span>
                        {isAutoPushConflict && (
                          <span className="shrink-0 underline">Resolve</span>
                        )}
                      </button>
                    )}

                  {showPullSidebarLineIndicator &&
                    autoPullStatus.phase !== "idle" && (
                      <button
                        type="button"
                        onClick={() => openModal("sync")}
                        className="w-full px-1 flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-left cursor-pointer hover:opacity-85"
                        style={{
                          color:
                            isAutoPullConflict || isAutoPullError
                              ? "var(--danger)"
                              : isAutoPullPulled
                                ? "var(--accent)"
                                : "var(--text-muted)",
                        }}
                        title="Open Cloud Sync settings"
                      >
                        <span className="flex items-center gap-1.5 min-w-0">
                          <span
                            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                              isAutoPullWorking ? "animate-pulse" : ""
                            }`}
                            style={{
                              backgroundColor:
                                isAutoPullConflict || isAutoPullError
                                  ? "var(--danger)"
                                  : isAutoPullPulled
                                    ? "var(--accent)"
                                    : "#f59e0b",
                            }}
                          />
                          <span className="truncate">
                            {autoPullStatus.phase === "checking"
                              ? `Checking ${syncShortLabel}...`
                              : autoPullStatus.phase === "pulling"
                                ? "Auto-pulling..."
                                : autoPullStatus.phase === "conflict"
                                  ? "Auto-pull paused"
                                  : autoPullStatus.phase === "offline"
                                    ? "Offline · auto-pull"
                                    : autoPullStatus.phase === "error"
                                      ? "Auto-pull error"
                                      : "Auto-pulled"}
                          </span>
                        </span>
                        {isAutoPullConflict && (
                          <span className="shrink-0 underline">Resolve</span>
                        )}
                      </button>
                    )}

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={gistSyncBusy !== null || !canPushActiveSync}
                      onClick={() => void quickPushWorkspace()}
                      className="h-9 px-2.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors hover:bg-[var(--bg-surface-subtle)] disabled:opacity-40 cursor-pointer min-w-0"
                      style={{
                        backgroundColor:
                          showPushButtonIndicator &&
                          (isAutoPushConflict || isAutoPushError)
                            ? "color-mix(in srgb, var(--danger) 12%, var(--bg-surface))"
                            : showPushButtonIndicator && isAutoPushSynced
                              ? "var(--accent-soft)"
                              : "var(--bg-surface)",
                        borderColor:
                          showPushButtonIndicator &&
                          (isAutoPushConflict || isAutoPushError)
                            ? "var(--danger)"
                            : showPushButtonIndicator && isAutoPushSynced
                              ? "var(--accent)"
                              : "var(--border-subtle)",
                        color:
                          showPushButtonIndicator &&
                          (isAutoPushConflict || isAutoPushError)
                            ? "var(--danger)"
                            : showPushButtonIndicator && isAutoPushSynced
                              ? "var(--accent)"
                              : "var(--text-primary)",
                      }}
                      title={
                        isAutoPushConflict
                          ? `Remote ${syncShortLabel} is newer — Pull first or click Push to force overwrite`
                          : canPushActiveSync
                            ? activeLastSyncedAt
                              ? `Push to ${syncFullLabel} (Last ${activeLastDirection || "sync"}: ${new Date(activeLastSyncedAt).toLocaleString()})`
                              : `Push to ${syncFullLabel}`
                            : isR2Active
                              ? "Configure Cloudflare Worker URL & Token in Settings → Sync to push"
                              : "Add GitHub token in Settings → Sync to push"
                      }
                      aria-label={`Push to ${syncFullLabel}`}
                    >
                      {isAutoPushWorking ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                      ) : (
                        <CloudUpload className="w-3.5 h-3.5 shrink-0" />
                      )}
                      {showPushButtonIndicator &&
                        (isAutoPushPending ||
                          isAutoPushConflict ||
                          isAutoPushError ||
                          isAutoPushSynced ||
                          autoPushStatus.phase === "offline") && (
                          <span
                            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                              isAutoPushPending ? "animate-pulse" : ""
                            }`}
                            style={{
                              backgroundColor:
                                isAutoPushConflict || isAutoPushError
                                  ? "var(--danger)"
                                  : isAutoPushSynced
                                    ? "var(--accent)"
                                    : "#f59e0b",
                            }}
                          />
                        )}
                      <span className="truncate font-mono-tabular">
                        {autoPushStatus.phase === "checking"
                          ? "Checking"
                          : isAutoPushWorking
                            ? "Pushing"
                            : showPushButtonIndicator &&
                                isAutoPushPending &&
                                autoPushStatus.secondsRemaining !== null
                              ? `Push ${autoPushStatus.secondsRemaining}s`
                              : showPushButtonIndicator && isAutoPushConflict
                                ? "Conflict"
                                : "Push"}
                      </span>
                      {!isOnline && !isAutoPushWorking && (
                        <WifiOff
                          className="w-3 h-3 shrink-0 text-amber-500 dark:text-amber-400"
                          aria-label="Offline"
                        />
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={gistSyncBusy !== null || !canPullActiveSync}
                      onClick={() => void quickPullWorkspace()}
                      className="h-9 px-2.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors hover:bg-[var(--bg-surface-subtle)] disabled:opacity-40 cursor-pointer min-w-0"
                      style={{
                        backgroundColor:
                          showPullButtonIndicator &&
                          (isAutoPullConflict || isAutoPullError)
                            ? "color-mix(in srgb, var(--danger) 12%, var(--bg-surface))"
                            : (showPullButtonIndicator && isAutoPullPulled) ||
                                isAutoPushConflict
                              ? "var(--accent-soft)"
                              : "var(--bg-surface)",
                        borderColor:
                          showPullButtonIndicator &&
                          (isAutoPullConflict || isAutoPullError)
                            ? "var(--danger)"
                            : (showPullButtonIndicator && isAutoPullPulled) ||
                                isAutoPushConflict
                              ? "var(--accent)"
                              : "var(--border-subtle)",
                        color:
                          showPullButtonIndicator &&
                          (isAutoPullConflict || isAutoPullError)
                            ? "var(--danger)"
                            : (showPullButtonIndicator && isAutoPullPulled) ||
                                isAutoPushConflict
                              ? "var(--accent)"
                              : "var(--text-primary)",
                      }}
                      title={
                        !isOnline
                          ? `Offline — click to check ${syncFullLabel} connection`
                          : isAutoPullConflict
                            ? `Remote ${syncShortLabel} is newer, but local edits were kept safe — click Pull to overwrite or review in Settings → Sync`
                            : canPullActiveSync
                              ? `Pull from ${syncFullLabel}`
                              : isR2Active
                                ? "Configure Cloudflare Worker URL & Token in Settings → Sync to pull"
                                : "Push once or add Gist ID in Settings → Sync to pull"
                      }
                      aria-label={`Pull from ${syncFullLabel}${!isOnline ? " (Offline)" : ""}`}
                    >
                      {isAutoPullWorking ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                      ) : (
                        <CloudDownload className="w-3.5 h-3.5 shrink-0" />
                      )}
                      {showPullButtonIndicator &&
                        (isAutoPullConflict ||
                          isAutoPullError ||
                          isAutoPullPulled ||
                          autoPullStatus.phase === "offline") && (
                          <span
                            className="w-1.5 h-1.5 rounded-full shrink-0"
                            style={{
                              backgroundColor:
                                isAutoPullConflict || isAutoPullError
                                  ? "var(--danger)"
                                  : isAutoPullPulled
                                    ? "var(--accent)"
                                    : "#f59e0b",
                            }}
                          />
                        )}
                      <span className="truncate font-mono-tabular">
                        {isAutoPullChecking
                          ? "Checking"
                          : isAutoPullWorking
                            ? "Pulling"
                            : showPullButtonIndicator && isAutoPullConflict
                              ? "Conflict"
                              : showPullButtonIndicator && isAutoPullPulled
                                ? "Pulled"
                                : "Pull"}
                      </span>
                      {!isOnline && !isAutoPullWorking && (
                        <WifiOff
                          className="w-3 h-3 shrink-0 text-amber-500 dark:text-amber-400"
                          aria-label="Offline"
                        />
                      )}
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => openModal("sync")}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-xl border text-xs font-medium transition-colors hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                  style={{
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-secondary)",
                  }}
                >
                  <span className="flex items-center gap-2">
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>{syncSetupLabel}</span>
                  </span>
                  <span style={{ color: "var(--text-muted)" }}>Setup</span>
                </button>
              )}

              <PWAInstallButton variant="sidebar" />

              {/* Bottom Row: Wide Settings Button */}
              <button
                type="button"
                onClick={() => openModal("workspace")}
                className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl border text-xs font-semibold transition-colors hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              >
                <span className="flex items-center gap-2">
                  <Settings
                    className="w-3.5 h-3.5"
                    style={{ color: "var(--accent)" }}
                  />
                  <span>Settings</span>
                </span>
                <span
                  className="text-[11px] font-normal capitalize"
                  style={{ color: "var(--text-muted)" }}
                >
                  {workspace.settings.theme} · {workspace.settings.xActiveLimit}
                </span>
              </button>
            </div>
          )}
        </aside>
      )}

      {/* Floating Desktop Rail Tooltip Overlay (unclipped outside <nav> scroll bounds) */}
      {desktopSidebarCollapsed &&
        railTooltip &&
        !settingsOpen &&
        !(activeView === "library" && libraryZenMode) && (
          <div
            role="tooltip"
            className="hidden lg:flex items-center gap-2 fixed left-[76px] -translate-y-1/2 z-50 pointer-events-none px-3 py-1.5 rounded-xl border whitespace-nowrap"
            style={{
              top: `${railTooltip.top}px`,
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-strong)",
              color: "var(--text-primary)",
              boxShadow: "var(--shadow-popover)",
            }}
          >
            <span className="text-xs font-semibold">{railTooltip.label}</span>
            {railTooltip.sublabel && (
              <>
                <span
                  aria-hidden="true"
                  className="text-[11px]"
                  style={{ color: "var(--text-muted)" }}
                >
                  ·
                </span>
                <span
                  className="text-[11px] font-mono tabular-nums"
                  style={{ color: "var(--text-muted)" }}
                >
                  {railTooltip.sublabel}
                </span>
              </>
            )}
          </div>
        )}

      {/* Mobile Compact Top Bar (hidden by default via local device setting) */}
      {showMobileHeader && (
        <header
          className="lg:hidden shrink-0 z-30 pt-safe px-3 border-b"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="h-12 px-1 px-safe flex items-center justify-between">
            <div className="flex items-center gap-2 min-w-0">
              {mobileNavMode === "top-drawer" && (
                <button
                  type="button"
                  onClick={() => setMobileDrawerOpen(true)}
                  className="h-8 w-8 -ml-1 flex items-center justify-center rounded-lg shrink-0 transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                  style={{ color: "var(--text-primary)" }}
                  aria-label="Open navigation menu"
                  title="Menu"
                >
                  <Menu className="w-5 h-5" />
                </button>
              )}
              <KansoLogo size={22} />
              <span className="font-display text-base font-bold tracking-tight whitespace-nowrap">
                Kanso
              </span>
              {isMoreViewActive && activeViewDef && (
                <span
                  className="text-xs mt-1 font-medium truncate"
                  style={{ color: "var(--text-muted)" }}
                >
                  · {activeViewDef.label}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {isActiveSyncConfigured ? (
                <>
                  <button
                    type="button"
                    disabled={gistSyncBusy !== null || !canPushActiveSync}
                    onClick={() => void quickPushWorkspace()}
                    className="h-7 px-2.5 rounded-md text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-opacity disabled:opacity-40 cursor-pointer whitespace-nowrap"
                    style={{
                      backgroundColor:
                        showPushButtonIndicator &&
                        (isAutoPushConflict || isAutoPushError)
                          ? "var(--danger)"
                          : "var(--accent)",
                      color: "var(--accent-fg)",
                    }}
                    aria-label={`Push to ${syncFullLabel}${!isOnline ? " (Offline)" : ""}`}
                    title={
                      !isOnline
                        ? `Offline — click to check ${syncFullLabel} connection`
                        : `Push to ${syncFullLabel}`
                    }
                  >
                    {isAutoPushWorking ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                    ) : (
                      <CloudUpload className="w-3.5 h-3.5 shrink-0" />
                    )}
                    {showPushButtonIndicator &&
                      (isAutoPushPending || isAutoPushConflict) && (
                        <span
                          className={`w-1.5 h-1.5 rounded-full shrink-0 bg-white ${
                            isAutoPushPending ? "animate-pulse" : ""
                          }`}
                        />
                      )}
                    <span className="font-mono-tabular">
                      {showPushButtonIndicator &&
                      isAutoPushPending &&
                      autoPushStatus.secondsRemaining !== null
                        ? `Push ${autoPushStatus.secondsRemaining}s`
                        : "Push"}
                    </span>
                    {!isOnline && !isAutoPushWorking && (
                      <WifiOff
                        className="w-3 h-3 shrink-0 opacity-90"
                        aria-label="Offline"
                      />
                    )}
                  </button>

                  <button
                    type="button"
                    disabled={gistSyncBusy !== null || !canPullActiveSync}
                    onClick={() => void quickPullWorkspace()}
                    className="h-7 px-2.5 rounded-md border text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-40 cursor-pointer whitespace-nowrap"
                    style={{
                      backgroundColor:
                        showPullButtonIndicator && isAutoPullConflict
                          ? "color-mix(in srgb, var(--danger) 12%, var(--bg-surface))"
                          : (showPullButtonIndicator && isAutoPullPulled) ||
                              isAutoPushConflict
                            ? "var(--accent-soft)"
                            : "var(--bg-surface-subtle)",
                      borderColor:
                        showPullButtonIndicator && isAutoPullConflict
                          ? "var(--danger)"
                          : (showPullButtonIndicator && isAutoPullPulled) ||
                              isAutoPushConflict
                            ? "var(--accent)"
                            : "var(--border-subtle)",
                      color:
                        showPullButtonIndicator && isAutoPullConflict
                          ? "var(--danger)"
                          : (showPullButtonIndicator && isAutoPullPulled) ||
                              isAutoPushConflict
                            ? "var(--accent)"
                            : "var(--text-primary)",
                    }}
                    aria-label={`Pull from ${syncFullLabel}${!isOnline ? " (Offline)" : ""}`}
                    title={
                      !isOnline
                        ? `Offline — click to check ${syncFullLabel} connection`
                        : `Pull from ${syncFullLabel}`
                    }
                  >
                    {isAutoPullWorking ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                    ) : (
                      <CloudDownload className="w-3.5 h-3.5 shrink-0" />
                    )}
                    {showPullButtonIndicator &&
                      (isAutoPullConflict || isAutoPullPulled) && (
                        <span
                          className="w-1.5 h-1.5 rounded-full shrink-0"
                          style={{
                            backgroundColor: isAutoPullConflict
                              ? "var(--danger)"
                              : "var(--accent)",
                          }}
                        />
                      )}
                    <span className="font-mono-tabular">
                      {isAutoPullChecking
                        ? "Checking"
                        : isAutoPullWorking
                          ? "Pulling"
                          : showPullButtonIndicator && isAutoPullConflict
                            ? "Conflict"
                            : "Pull"}
                    </span>
                    {!isOnline && !isAutoPullWorking && (
                      <WifiOff
                        className="w-3 h-3 shrink-0 text-amber-500 dark:text-amber-400"
                        aria-label="Offline"
                      />
                    )}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => openModal("sync")}
                  className="h-7 px-2.5 rounded-md border text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                  style={{
                    backgroundColor: "var(--bg-surface-subtle)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }}
                  aria-label={`${syncFullLabel} Sync`}
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Sync</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => openModal("workspace")}
                className="h-9 w-9 flex items-center justify-center rounded-lg"
                style={{ color: "var(--text-secondary)" }}
                aria-label="Settings"
              >
                <Settings className="w-4 h-4" />
              </button>
            </div>
          </div>
        </header>
      )}

      {/* Main Content Viewport */}
      <main
        ref={mainRef}
        className={`flex-1 min-w-0 min-h-0 overscroll-none ${
          showMobileHeader ? "" : "pt-safe lg:pt-0"
        } ${
          isFixedHeightView
            ? "flex flex-col overflow-hidden lg:block lg:overflow-visible lg:pb-0"
            : "overflow-y-auto lg:overflow-visible lg:pb-8"
        }`}
      >
        {overnightNotice && androidPowerPrefs.showOvernightNotice && (
          <div
            role="status"
            className="mx-3 mt-2.5 mb-1 lg:mx-6 lg:mt-4 rounded-xl border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 shrink-0"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
              boxShadow: "var(--shadow-card)",
            }}
          >
            <div className="flex items-start gap-2.5 min-w-0 flex-1">
              <div
                className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5"
                style={{
                  backgroundColor: "var(--accent-soft)",
                  color: "var(--accent)",
                }}
              >
                {overnightNotice.reason === "sleep_timer" ? (
                  <Moon className="w-3.5 h-3.5" />
                ) : (
                  <AlertTriangle className="w-3.5 h-3.5" />
                )}
              </div>
              <div className="min-w-0">
                <div
                  className="text-xs font-semibold leading-snug"
                  style={{ color: "var(--text-primary)" }}
                >
                  {overnightNotice.reason === "sleep_timer"
                    ? "Paused · Sleep timer ended"
                    : "Paused · Background stream stopped"}{" "}
                  <span className="font-mono tabular-nums font-normal">
                    at{" "}
                    {new Date(overnightNotice.timestamp).toLocaleTimeString([], {
                      hour: "numeric",
                      minute: "2-digit",
                    })}
                  </span>
                </div>
                <div
                  className="text-[11px] truncate"
                  style={{ color: "var(--text-muted)" }}
                >
                  {overnightNotice.title} ·{" "}
                  {overnightNotice.source === "audio" ? "Audio" : "Streamer"}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  const source = overnightNotice.source;
                  setOvernightNotice(null);
                  void clearPendingAndroidOvernightNotice();
                  if (source === "audio") {
                    if (audioControllerRef.current && !audioPlayback.isPlaying) {
                      audioControllerRef.current.togglePauseAll();
                    } else {
                      navigateToView("audio");
                    }
                  } else {
                    if (
                      streamerControllerRef.current &&
                      !streamerPlayback.isPlaying
                    ) {
                      streamerControllerRef.current.togglePauseAll();
                    } else {
                      navigateToView("streamer");
                    }
                  }
                }}
                className="min-h-[34px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-fg)",
                }}
              >
                <Play className="w-3 h-3 fill-current" />
                <span>Resume</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setOvernightNotice(null);
                  void clearPendingAndroidOvernightNotice();
                }}
                className="min-h-[34px] px-2.5 rounded-lg border text-xs font-medium cursor-pointer"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-secondary)",
                }}
              >
                Dismiss
              </button>
            </div>
          </div>
        )}
        <ViewErrorBoundary viewKey={activeView}>
          <Suspense fallback={<ViewLoadingFallback />}>
            {activeView === "search" && (
              <SearchView
                hiddenViewsSet={navConfig.hiddenSet}
                onCloseView={() => {
                  const prev = [...viewHistoryRef.current]
                    .reverse()
                    .find((v) => v !== "search" && !navConfig.hiddenSet.has(v));
                  navigateToView(prev ?? navConfig.resolveSafeView("focus"));
                }}
                onExecuteAction={handleExecuteGlobalSearchAction}
              />
            )}
            {activeView === "focus" && (
              <FocusView
                onOpenDetail={handleOpenDetail}
                onOpenContextMenu={handleOpenContextMenu}
                onOpenTimestamps={handleOpenTimestamps}
                focusedEntryId={focusSpotlightEntryId}
                onFocusedEntryIdChange={setFocusSpotlightEntryId}
                audioPlayback={audioPlayback}
                streamerPlayback={streamerPlayback}
                onToggleAudioPlayback={() =>
                  audioControllerRef.current?.togglePauseAll()
                }
                onToggleStreamerPlayback={() =>
                  streamerControllerRef.current?.togglePauseAll()
                }
                onNavigateView={(viewId) => navigateToView(viewId)}
                onJumpToNote={handleJumpToNote}
                onJumpToListItem={handleJumpToListItem}
              />
            )}
            {activeView === "timeline" && (
              <TimelineView
                onOpenDetail={handleOpenDetail}
                onOpenContextMenu={handleOpenContextMenu}
                onOpenTimestamps={handleOpenTimestamps}
                onJumpToBookLocation={handleJumpToBookLocation}
                onJumpToListItem={handleJumpToListItem}
              />
            )}
            {activeView === "habits" && (
              <HabitsView onOpenDetail={handleOpenDetail} />
            )}
            {activeView === "achievements" && (
              <AchievementsView
                onOpenDetail={handleOpenDetail}
                onOpenContextMenu={handleOpenContextMenu}
              />
            )}
            {activeView === "level-up" && (
              <LevelUpView
                onNavigateView={navigateToView}
                onJumpToNote={handleJumpToNote}
                onJumpToListItem={handleJumpToListItem}
                onJumpToBook={(bookId) => {
                  const book = workspace.books.find((b) => b.id === bookId);
                  if (!book) {
                    pushToast("This book is no longer in your Library", "error");
                    return;
                  }
                  handleJumpToBookLocation({
                    bookId: book.id,
                    bookTitle: book.title,
                    unitIndex: book.currentLocation?.unitIndex ?? 0,
                    scrollRatio: book.currentLocation?.scrollRatio ?? 0,
                    locationLabel: "",
                  });
                }}
                onJumpToAiChat={handleJumpToAiChat}
              />
            )}
            {activeView === "notes" && (
              <NotesView
                onOpenContextMenu={handleOpenContextMenu}
                onJumpToBookLocation={handleJumpToBookLocation}
                onJumpToListItem={handleJumpToListItem}
                onJumpToAiChat={handleJumpToAiChat}
                onJumpToCrossViewBacklink={handleJumpToCrossViewBacklink}
                noteJumpRequest={noteJumpRequest}
                onOpenTimestamps={handleOpenTimestamps}
                openTabHandlerRef={notesOpenTabHandlerRef}
                selectNoteHandlerRef={notesSelectNoteHandlerRef}
                isSelectedNoteRef={notesIsSelectedRef}
                moveNoteHandlerRef={notesMoveNoteHandlerRef}
              />
            )}
            {activeView === "ai-vault" && (
              <AiVaultView
                onOpenContextMenu={handleOpenContextMenu}
                contextHandlersRef={aiVaultContextHandlersRef}
                onJumpToNote={handleJumpToNote}
                onJumpToBookLocation={handleJumpToBookLocation}
                aiVaultJumpRequest={aiVaultJumpRequest}
              />
            )}
            {activeView === "events" && (
              <EventsView
                onOpenDetail={handleOpenDetail}
                onOpenContextMenu={handleOpenContextMenu}
              />
            )}
            {activeView === "lists" && (
              <ListsView
                onOpenDetail={handleOpenDetail}
                onOpenContextMenu={handleOpenContextMenu}
                onJumpToBookLocation={handleJumpToBookLocation}
                onJumpToNote={handleJumpToNote}
                listItemJumpRequest={listItemJumpRequest}
                selectItemHandlerRef={listsSelectItemHandlerRef}
                isSelectedItemRef={listsIsSelectedRef}
                openTabHandlerRef={listsOpenTabHandlerRef}
              />
            )}
            {activeView === "dossier" && <DossierView />}
            {activeView === "contacts" && (
              <ContactsView
                onJumpToCrossViewBacklink={handleJumpToCrossViewBacklink}
              />
            )}
            {activeView === "finance" && <FinanceView />}
            {activeView === "languages" && <LanguagesView />}
          </Suspense>
        </ViewErrorBoundary>
        {hasVisitedLibrary && !navConfig.hiddenSet.has("library") && (
          <div
            className={
              activeView === "library"
                ? "flex-1 min-h-0 h-full w-full flex flex-col lg:block"
                : "fixed -left-[9999px] top-0 w-[1024px] h-[600px] opacity-0 pointer-events-none select-none overflow-hidden"
            }
            aria-hidden={activeView !== "library"}
          >
            <ViewErrorBoundary viewKey="library">
              <Suspense
                fallback={
                  activeView === "library" ? <ViewLoadingFallback /> : null
                }
              >
                <LibraryView
                  zenMode={libraryZenMode}
                  onToggleZenMode={() => setLibraryZenMode((z) => !z)}
                  onExitZenMode={() => setLibraryZenMode(false)}
                  onMuteBackgroundStreamer={handleMuteBackgroundStreamer}
                  isActiveView={activeView === "library"}
                  jumpRequest={bookJumpRequest}
                  onOpenDetail={handleOpenDetail}
                />
              </Suspense>
            </ViewErrorBoundary>
          </div>
        )}
        {hasVisitedStreamer && !navConfig.hiddenSet.has("streamer") && (
          <div
            className={
              activeView === "streamer"
                ? "flex-1 min-h-0 h-full w-full flex flex-col lg:block"
                : "fixed -left-[9999px] top-0 w-px h-px opacity-0 pointer-events-none select-none overflow-hidden"
            }
            aria-hidden={activeView !== "streamer"}
          >
            <ViewErrorBoundary viewKey="streamer">
              <Suspense
                fallback={
                  activeView === "streamer" ? <ViewLoadingFallback /> : null
                }
              >
                <StreamerView
                  ref={streamerControllerRef}
                  isActiveView={activeView === "streamer"}
                  onPlaybackStateChange={handleStreamerPlaybackChange}
                />
              </Suspense>
            </ViewErrorBoundary>
          </div>
        )}
        {hasVisitedAudio && !navConfig.hiddenSet.has("audio") && (
          <div
            className={
              activeView === "audio"
                ? "flex-1 min-h-0 h-full w-full flex flex-col lg:block"
                : "fixed -left-[9999px] top-0 w-px h-px opacity-0 pointer-events-none select-none overflow-hidden"
            }
            aria-hidden={activeView !== "audio"}
          >
            <ViewErrorBoundary viewKey="audio">
              <Suspense
                fallback={
                  activeView === "audio" ? <ViewLoadingFallback /> : null
                }
              >
                <AudioView
                  ref={audioControllerRef}
                  isActiveView={activeView === "audio"}
                  onPlaybackStateChange={handleAudioPlaybackChange}
                />
              </Suspense>
            </ViewErrorBoundary>
          </div>
        )}
      </main>

      {/* Mobile Docked Media & Sync Strip (Prevents overlap with sticky view bars & FABs) */}
      {(() => {
        const hasMobileStreamerDock =
          activeView !== "streamer" && showStreamerAudioControls;
        const hasMobileAudioDock =
          activeView !== "audio" &&
          hasVisitedAudio &&
          audioPlayback.activeCount > 0;
        const hasMobilePushDock =
          autoPushIndicatorOn &&
          autoPushIndicatorStyle === "floating-card" &&
          autoPushStatus.phase !== "idle";
        const hasMobilePullDock =
          autoPullIndicatorOn &&
          autoPullIndicatorStyle === "floating-card" &&
          autoPullStatus.phase !== "idle";

        if (
          !hasMobileStreamerDock &&
          !hasMobileAudioDock &&
          !hasMobilePushDock &&
          !hasMobilePullDock
        ) {
          return null;
        }

        if (mobileDockCollapsed) {
          const primaryIsAudio = hasMobileAudioDock;
          const primaryIsStreamer = !primaryIsAudio && hasMobileStreamerDock;
          return (
            <div
              role="region"
              aria-label="Docked playback and sync status"
              className="lg:hidden shrink-0 z-30 border-t px-3 h-10 flex items-center justify-between gap-2"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <button
                type="button"
                onClick={() => {
                  if (primaryIsAudio) navigateToView("audio");
                  else if (primaryIsStreamer) navigateToView("streamer");
                  else setMobileDockCollapsed(false);
                }}
                className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
              >
                {primaryIsAudio ? (
                  <Headphones
                    className="w-4 h-4 shrink-0"
                    style={{ color: "var(--accent)" }}
                  />
                ) : primaryIsStreamer ? (
                  <MonitorPlay
                    className="w-4 h-4 shrink-0"
                    style={{ color: "var(--accent)" }}
                  />
                ) : (
                  <RefreshCw
                    className="w-3.5 h-3.5 shrink-0"
                    style={{ color: "var(--accent)" }}
                  />
                )}
                <span className="text-xs font-medium truncate text-[var(--text-primary)]">
                  {primaryIsAudio
                    ? audioPlayback.primaryTitle || "Kanso Audio"
                    : primaryIsStreamer
                      ? streamerPlayback.primaryTitle || "Kanso Streamer"
                      : hasMobilePushDock
                        ? `Sync · ${autoPushStatus.phase}`
                        : `Sync · ${autoPullStatus.phase}`}
                </span>
              </button>

              <div className="flex items-center gap-1 shrink-0">
                {primaryIsAudio && (
                  <button
                    type="button"
                    onClick={() => audioControllerRef.current?.togglePauseAll()}
                    className="h-8 w-8 flex items-center justify-center rounded-lg cursor-pointer"
                    style={{
                      backgroundColor: "var(--accent)",
                      color: "var(--accent-fg)",
                    }}
                    aria-label={
                      audioPlayback.isAllPaused ? "Play audio" : "Pause audio"
                    }
                  >
                    {audioPlayback.isAllPaused ? (
                      <Play className="w-3.5 h-3.5 ml-0.5" />
                    ) : (
                      <Pause className="w-3.5 h-3.5" />
                    )}
                  </button>
                )}
                {primaryIsStreamer && (
                  <button
                    type="button"
                    onClick={() =>
                      streamerControllerRef.current?.togglePauseAll()
                    }
                    className="h-8 w-8 flex items-center justify-center rounded-lg cursor-pointer"
                    style={{
                      backgroundColor: "var(--accent)",
                      color: "var(--accent-fg)",
                    }}
                    aria-label={
                      streamerPlayback.isAllPaused
                        ? "Resume streams"
                        : "Pause streams"
                    }
                  >
                    {streamerPlayback.isAllPaused ? (
                      <Play className="w-3.5 h-3.5 ml-0.5" />
                    ) : (
                      <Pause className="w-3.5 h-3.5" />
                    )}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setMobileDockCollapsed(false)}
                  className="h-8 w-8 flex items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                  aria-label="Expand docked bar"
                >
                  <ChevronUp className="w-4 h-4" />
                </button>
              </div>
            </div>
          );
        }

        return (
          <div
            role="region"
            aria-label="Docked playback and sync controls"
            className="lg:hidden shrink-0 z-30 border-t divide-y"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
            }}
          >
            {hasMobileStreamerDock && (
              <div
                className="flex items-center justify-between gap-2 px-3 py-1.5"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <button
                  type="button"
                  onClick={() => navigateToView("streamer")}
                  className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                >
                  <div
                    className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border"
                    style={{
                      backgroundColor: "var(--accent-soft)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--accent)",
                    }}
                  >
                    <MonitorPlay className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold truncate text-[var(--text-primary)]">
                      {streamerPlayback.primaryTitle || "Kanso Streamer"}
                    </div>
                    <div className="text-[11px] truncate text-[var(--text-muted)] font-mono tabular-nums">
                      {streamerPlayback.primarySubtitle ||
                        `${streamerPlayback.playingCount}/${streamerPlayback.activeCount} playing`}
                    </div>
                  </div>
                </button>
                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      streamerControllerRef.current?.togglePauseAll()
                    }
                    className="h-9 w-9 flex items-center justify-center rounded-lg cursor-pointer"
                    style={{
                      backgroundColor: "var(--accent)",
                      color: "var(--accent-fg)",
                    }}
                    aria-label={
                      streamerPlayback.isAllPaused
                        ? "Resume streams"
                        : "Pause streams"
                    }
                  >
                    {streamerPlayback.isAllPaused ? (
                      <Play className="w-3.5 h-3.5 ml-0.5" />
                    ) : (
                      <Pause className="w-3.5 h-3.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      streamerControllerRef.current?.toggleViewMute()
                    }
                    className="h-9 w-9 flex items-center justify-center rounded-lg hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                    style={{
                      color: streamerPlayback.isViewMuted
                        ? "var(--danger)"
                        : "var(--text-secondary)",
                    }}
                    aria-label={
                      streamerPlayback.isViewMuted
                        ? "Unmute Streamer"
                        : "Mute Streamer"
                    }
                  >
                    {streamerPlayback.isViewMuted ? (
                      <VolumeX className="w-4 h-4" />
                    ) : (
                      <Volume2 className="w-4 h-4" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => streamerControllerRef.current?.stopAll()}
                    className="h-9 w-9 flex items-center justify-center rounded-lg hover:bg-[var(--bg-surface-subtle)] hover:text-[var(--danger)] text-[var(--text-secondary)] cursor-pointer"
                    aria-label="Stop all streams"
                  >
                    <Square className="w-3.5 h-3.5 fill-current" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setMobileDockCollapsed(true)}
                    className="h-9 w-8 flex items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                    aria-label="Collapse docked bar"
                  >
                    <ChevronDown className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {hasMobileAudioDock && (
              <div
                className="flex items-center justify-between gap-2 px-3 py-1.5"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <button
                  type="button"
                  onClick={() => navigateToView("audio")}
                  className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                >
                  {resolvedPrimaryAudioCover ? (
                    <img
                      src={resolvedPrimaryAudioCover}
                      alt={audioPlayback.primaryTitle || "Audio"}
                      className="w-8 h-8 rounded-lg object-cover shrink-0 border border-[var(--border-subtle)]"
                    />
                  ) : (
                    <div
                      className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border"
                      style={{
                        backgroundColor: "var(--accent-soft)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--accent)",
                      }}
                    >
                      <Headphones className="w-4 h-4" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold truncate text-[var(--text-primary)]">
                      {audioPlayback.primaryTitle || "Kanso Audio"}
                      {audioPlayback.activeCount > 1
                        ? ` (+${audioPlayback.activeCount - 1})`
                        : ""}
                    </div>
                    <div className="text-[11px] truncate text-[var(--text-muted)] font-mono tabular-nums">
                      {audioPlayback.primaryArtist || "Audio Studio"} ·{" "}
                      {formatAudioDuration(audioPlayback.currentTime)}
                      {audioPlayback.duration > 0
                        ? ` / ${formatAudioDuration(audioPlayback.duration)}`
                        : ""}
                    </div>
                  </div>
                </button>
                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => audioControllerRef.current?.prevTrack()}
                    className="h-9 w-9 flex items-center justify-center rounded-lg hover:bg-[var(--bg-surface-subtle)] text-[var(--text-secondary)] cursor-pointer"
                    aria-label="Previous audio track"
                  >
                    <SkipBack className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => audioControllerRef.current?.togglePauseAll()}
                    className="h-9 w-9 flex items-center justify-center rounded-lg cursor-pointer"
                    style={{
                      backgroundColor: "var(--accent)",
                      color: "var(--accent-fg)",
                    }}
                    aria-label={
                      audioPlayback.isAllPaused ? "Play audio" : "Pause audio"
                    }
                  >
                    {audioPlayback.isAllPaused ? (
                      <Play className="w-3.5 h-3.5 ml-0.5" />
                    ) : (
                      <Pause className="w-3.5 h-3.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => audioControllerRef.current?.nextTrack()}
                    className="h-9 w-9 flex items-center justify-center rounded-lg hover:bg-[var(--bg-surface-subtle)] text-[var(--text-secondary)] cursor-pointer"
                    aria-label="Next audio track"
                  >
                    <SkipForward className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => audioControllerRef.current?.stopAll()}
                    className="h-9 w-9 flex items-center justify-center rounded-lg hover:bg-[var(--bg-surface-subtle)] hover:text-[var(--danger)] text-[var(--text-secondary)] cursor-pointer"
                    aria-label="Stop audio"
                  >
                    <Square className="w-3.5 h-3.5 fill-current" />
                  </button>
                  {!hasMobileStreamerDock && (
                    <button
                      type="button"
                      onClick={() => setMobileDockCollapsed(true)}
                      className="h-9 w-8 flex items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                      aria-label="Collapse docked bar"
                    >
                      <ChevronDown className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            )}

            {hasMobilePushDock && (
              <div
                role="status"
                aria-live="polite"
                className="flex items-center justify-between gap-2 px-3 py-1.5"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  {isAutoPushWorking ? (
                    <Loader2
                      className="w-3.5 h-3.5 animate-spin shrink-0"
                      style={{ color: "var(--accent)" }}
                    />
                  ) : isAutoPushConflict || isAutoPushError ? (
                    <AlertTriangle
                      className="w-3.5 h-3.5 shrink-0"
                      style={{ color: "var(--danger)" }}
                    />
                  ) : isAutoPushSynced ? (
                    <Check
                      className="w-3.5 h-3.5 shrink-0"
                      style={{ color: "var(--accent)" }}
                    />
                  ) : (
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        isAutoPushPending ? "animate-pulse" : ""
                      }`}
                      style={{ backgroundColor: "#f59e0b" }}
                    />
                  )}
                  <span
                    className="text-xs font-medium truncate font-mono-tabular"
                    style={{
                      color:
                        isAutoPushConflict || isAutoPushError
                          ? "var(--danger)"
                          : "var(--text-primary)",
                    }}
                  >
                    {autoPushStatus.phase === "pending" &&
                    autoPushStatus.secondsRemaining !== null
                      ? `Auto-push in ${autoPushStatus.secondsRemaining}s`
                      : autoPushStatus.phase === "checking"
                        ? `Checking remote ${syncShortLabel}...`
                        : autoPushStatus.phase === "pushing"
                          ? `Auto-pushing to ${syncShortLabel}...`
                          : autoPushStatus.phase === "conflict"
                            ? "Auto-push paused"
                            : autoPushStatus.phase === "offline"
                              ? "Offline · changes queued"
                              : autoPushStatus.phase === "error"
                                ? "Auto-push failed"
                                : `Auto-pushed to ${syncShortLabel}`}
                  </span>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {isAutoPushConflict && (
                    <button
                      type="button"
                      disabled={gistSyncBusy !== null}
                      onClick={() =>
                        isR2Active
                          ? void openWorkspaceR2PushConflictPrompt()
                          : void quickPullWorkspace()
                      }
                      className="h-8 px-2.5 rounded-lg text-[11px] font-semibold cursor-pointer disabled:opacity-40"
                      style={{
                        backgroundColor: "var(--accent)",
                        color: "var(--accent-fg)",
                      }}
                    >
                      {isR2Active ? "Resolve" : "Pull Now"}
                    </button>
                  )}
                  {(isAutoPushConflict || isAutoPushError) && (
                    <button
                      type="button"
                      onClick={dismissAutoPushNotice}
                      className="h-8 w-8 flex items-center justify-center rounded-lg text-[var(--text-muted)] cursor-pointer"
                      aria-label="Dismiss auto-push status"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            )}

            {hasMobilePullDock && (
              <div
                role="status"
                aria-live="polite"
                className="flex items-center justify-between gap-2 px-3 py-1.5"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  {isAutoPullWorking ? (
                    <Loader2
                      className="w-3.5 h-3.5 animate-spin shrink-0"
                      style={{ color: "var(--accent)" }}
                    />
                  ) : isAutoPullConflict || isAutoPullError ? (
                    <AlertTriangle
                      className="w-3.5 h-3.5 shrink-0"
                      style={{ color: "var(--danger)" }}
                    />
                  ) : isAutoPullPulled ? (
                    <Check
                      className="w-3.5 h-3.5 shrink-0"
                      style={{ color: "var(--accent)" }}
                    />
                  ) : (
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: "#f59e0b" }}
                    />
                  )}
                  <span
                    className="text-xs font-medium truncate font-mono-tabular"
                    style={{
                      color:
                        isAutoPullConflict || isAutoPullError
                          ? "var(--danger)"
                          : "var(--text-primary)",
                    }}
                  >
                    {autoPullStatus.phase === "checking"
                      ? `Checking ${syncShortLabel} for updates...`
                      : autoPullStatus.phase === "pulling"
                        ? `Auto-pulling from ${syncShortLabel}...`
                        : autoPullStatus.phase === "conflict"
                          ? "Auto-pull paused (local edits)"
                          : autoPullStatus.phase === "offline"
                            ? "Offline · waiting to check"
                            : autoPullStatus.phase === "error"
                              ? "Auto-pull failed"
                              : `Auto-pulled from ${syncShortLabel}`}
                  </span>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {isAutoPullConflict && (
                    <button
                      type="button"
                      disabled={gistSyncBusy !== null}
                      onClick={() => void quickPullWorkspace()}
                      className="h-8 px-2.5 rounded-lg text-[11px] font-semibold cursor-pointer disabled:opacity-40"
                      style={{
                        backgroundColor: "var(--accent)",
                        color: "var(--accent-fg)",
                      }}
                    >
                      Pull
                    </button>
                  )}
                  {(isAutoPullConflict || isAutoPullError) && (
                    <button
                      type="button"
                      onClick={dismissAutoPullNotice}
                      className="h-8 w-8 flex items-center justify-center rounded-lg text-[var(--text-muted)] cursor-pointer"
                      aria-label="Dismiss auto-pull status"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {/* Mobile Bottom Thumb-Zone Navigation */}
      {mobileNavMode === "bottom-bar" && (() => {
        const isIconOnlyMobileNav =
          navConfig.mobilePrimaryVisible.length + 2 >= 7;
        const iconSizeClass = isIconOnlyMobileNav
          ? "w-5 h-5"
          : "w-[18px] h-[18px]";
        const moreActive = moreSheetOpen || isMoreViewActive;
        const moreAudioMuted =
          ((showStreamerAudioControls && streamerPlayback.isViewMuted) ||
            (showAudioStudioControls && audioPlayback.isViewMuted)) &&
          !moreActive;
        const moreHighlighted =
          moreActive ||
          (showStreamerAudioControls && streamerPlayback.isPlaying) ||
          (showAudioStudioControls && audioPlayback.isPlaying);
        const moreLabel =
          isMoreViewActive && activeViewDef ? activeViewDef.label : "More";

        return (
          <nav
            className="lg:hidden shrink-0 z-30 border-t pb-safe"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
            aria-label="Mobile workspace navigation"
          >
            <div
              className="h-15 grid items-center px-1 px-safe"
              style={{
                gridTemplateColumns: `repeat(${navConfig.mobilePrimaryVisible.length + (isDedicatedSearchTab ? 1 : 2)}, minmax(0, 1fr))`,
              }}
            >
              {navConfig.mobilePrimaryVisible.map((id) => {
                const item = VIEW_META_MAP[id];
                const Icon = item.icon;
                const active = activeView === item.id && !moreSheetOpen;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onTouchStart={() => preloadView(item.id)}
                    onClick={() => {
                      setMoreSheetOpen(false);
                      navigateToView(item.id);
                    }}
                    aria-label={item.label}
                    title={item.label}
                    className="flex flex-col items-center justify-center h-full min-w-0 gap-1 py-1 transition-colors cursor-pointer"
                    style={{
                      color: active ? "var(--accent)" : "var(--text-muted)",
                    }}
                  >
                    <Icon className={`${iconSizeClass} shrink-0`} />
                    {!isIconOnlyMobileNav && (
                      <span
                        className={`text-[9.5px] sm:text-[10px] leading-tight tracking-[-0.01em] truncate max-w-full px-0.5 ${
                          active ? "font-semibold" : "font-medium"
                        }`}
                      >
                        {item.label}
                      </span>
                    )}
                  </button>
                );
              })}

              {!isDedicatedSearchTab && (
                <button
                  type="button"
                  onClick={() => openGlobalSearch("open")}
                  aria-label="Global Search"
                  title="Search"
                  className="flex flex-col items-center justify-center h-full min-w-0 gap-1 py-1 transition-colors cursor-pointer"
                  style={{
                    color: globalSearchOpen
                      ? "var(--accent)"
                      : "var(--text-muted)",
                  }}
                >
                  <Search className={`${iconSizeClass} shrink-0`} />
                  {!isIconOnlyMobileNav && (
                    <span
                      className={`text-[9.5px] sm:text-[10px] leading-tight tracking-[-0.01em] truncate max-w-full px-0.5 ${
                        globalSearchOpen ? "font-semibold" : "font-medium"
                      }`}
                    >
                      Search
                    </span>
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={() => setMoreSheetOpen((prev) => !prev)}
                className="flex flex-col items-center justify-center h-full min-w-0 gap-1 py-1 transition-colors cursor-pointer"
                style={{
                  color: moreHighlighted
                    ? moreAudioMuted
                      ? "var(--danger)"
                      : "var(--accent)"
                    : "var(--text-muted)",
                }}
                aria-expanded={moreSheetOpen}
                aria-label={
                  isMoreViewActive && activeViewDef
                    ? `${activeViewDef.label} (More views)`
                    : "More views"
                }
                title={moreLabel}
              >
                {(showAudioStudioControls && activeView !== "audio") ||
                (showStreamerAudioControls && activeView !== "streamer") ? (
                  (showAudioStudioControls && audioPlayback.isViewMuted) ||
                  (showStreamerAudioControls && streamerPlayback.isViewMuted) ? (
                    <VolumeX className={`${iconSizeClass} shrink-0`} />
                  ) : (showAudioStudioControls && !audioPlayback.isPlaying) ||
                    (showStreamerAudioControls && streamerPlayback.isAllPaused) ? (
                    <Pause className={`${iconSizeClass} shrink-0`} />
                  ) : (
                    <Volume2 className={`${iconSizeClass} shrink-0`} />
                  )
                ) : (
                  <MoreHorizontal className={`${iconSizeClass} shrink-0`} />
                )}
                {!isIconOnlyMobileNav && (
                  <span
                    className={`text-[9.5px] sm:text-[10px] leading-tight tracking-[-0.01em] truncate max-w-full px-0.5 ${
                      moreActive ? "font-semibold" : "font-medium"
                    }`}
                  >
                    {moreLabel}
                  </span>
                )}
              </button>
            </div>
          </nav>
        );
      })()}

      {/* Mobile "More" Slide-Up Bottom Sheet */}
      {mobileNavMode === "bottom-bar" && moreSheetOpen && (
        <div
          className="lg:hidden fixed inset-0 z-40 flex items-end"
          role="dialog"
          aria-modal="true"
          aria-label="More Kanso views"
        >
          <div
            className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
            onClick={() => setMoreSheetOpen(false)}
            aria-hidden="true"
          />
          <div
            className="relative z-10 w-full rounded-t-2xl border-t pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] pt-2.5 px-4 space-y-4 overscroll-none"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
              boxShadow: "var(--shadow-popover)",
            }}
          >
            <div className="flex justify-center">
              <span
                className="w-10 h-1 rounded-full"
                style={{ backgroundColor: "var(--border-strong)" }}
                aria-hidden="true"
              />
            </div>

            <div className="flex items-center justify-between px-1">
              <span className="font-display text-sm font-bold">More Views</span>
              <button
                type="button"
                onClick={() => setMoreSheetOpen(false)}
                className="h-8 w-8 flex items-center justify-center rounded-lg"
                style={{ color: "var(--text-muted)" }}
                aria-label="Close menu"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {navConfig.mobileMoreVisible.length === 0 ? (
              <div
                className="p-4 rounded-xl border text-center text-xs"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-muted)",
                }}
              >
                No additional views in More. Customize views in Settings → Views.
              </div>
            ) : (
            <div className="grid grid-cols-2 gap-2.5 max-h-[50dvh] overflow-y-auto">
              {navConfig.mobileMoreVisible.map((id) => {
                const item = VIEW_META_MAP[id];
                const Icon = item.icon;
                const active = activeView === item.id;
                const count = navCounts[item.id];
                const isStreamerCardWithControls =
                  item.id === "streamer" && showStreamerAudioControls;
                const isAudioCardWithControls =
                  item.id === "audio" && showAudioStudioControls;

                if (isStreamerCardWithControls || isAudioCardWithControls) {
                  const isAudioCard = isAudioCardWithControls;
                  const cardPaused = isAudioCard
                    ? audioPlayback.isAllPaused
                    : streamerPlayback.isAllPaused;
                  const cardMuted = isAudioCard
                    ? audioPlayback.isViewMuted
                    : streamerPlayback.isViewMuted;

                  return (
                    <div
                      key={item.id}
                      className="p-3 rounded-xl border text-left transition-colors flex flex-col justify-between gap-2 min-h-[76px]"
                      style={{
                        backgroundColor: active
                          ? "var(--accent-soft)"
                          : "var(--bg-surface)",
                        borderColor: active
                          ? "var(--accent)"
                          : "var(--border-subtle)",
                      }}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <Icon
                          className="w-4.5 h-4.5 shrink-0"
                          style={{
                            color: active
                              ? "var(--accent)"
                              : "var(--text-secondary)",
                          }}
                        />
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              if (isAudioCard) {
                                audioControllerRef.current?.togglePauseAll();
                              } else {
                                streamerControllerRef.current?.togglePauseAll();
                              }
                            }}
                            className="h-9 w-9 flex items-center justify-center rounded-lg border transition-colors cursor-pointer"
                            style={{
                              backgroundColor: "var(--bg-surface-subtle)",
                              borderColor: "var(--border-subtle)",
                              color: cardPaused
                                ? "var(--accent)"
                                : "var(--text-secondary)",
                            }}
                            aria-label={
                              isAudioCard
                                ? cardPaused
                                  ? "Resume audio"
                                  : "Pause audio"
                                : cardPaused
                                  ? "Resume all streams"
                                  : "Pause all streams"
                            }
                          >
                            {cardPaused ? (
                              <Play className="w-3.5 h-3.5" />
                            ) : (
                              <Pause className="w-3.5 h-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (isAudioCard) {
                                audioControllerRef.current?.toggleViewMute();
                              } else {
                                streamerControllerRef.current?.toggleViewMute();
                              }
                            }}
                            className="h-9 w-9 flex items-center justify-center rounded-lg border transition-colors cursor-pointer"
                            style={{
                              backgroundColor: "var(--bg-surface-subtle)",
                              borderColor: cardMuted
                                ? "var(--danger)"
                                : "var(--border-subtle)",
                              color: cardMuted
                                ? "var(--danger)"
                                : "var(--accent)",
                            }}
                            aria-label={
                              isAudioCard
                                ? cardMuted
                                  ? "Unmute Audio"
                                  : "Mute Audio"
                                : cardMuted
                                  ? "Unmute Streamer"
                                  : "Temporarily mute Streamer"
                            }
                          >
                            {cardMuted ? (
                              <VolumeX className="w-3.5 h-3.5" />
                            ) : (
                              <Volume2 className="w-3.5 h-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (isAudioCard) {
                                audioControllerRef.current?.stopAll();
                              } else {
                                streamerControllerRef.current?.stopAll();
                              }
                            }}
                            className="h-9 w-9 flex items-center justify-center rounded-lg border transition-colors hover:text-[var(--danger)] cursor-pointer"
                            style={{
                              backgroundColor: "var(--bg-surface-subtle)",
                              borderColor: "var(--border-subtle)",
                              color: "var(--text-secondary)",
                            }}
                            aria-label={
                              isAudioCard ? "Stop Audio" : "Stop all streams"
                            }
                            title={
                              isAudioCard ? "Stop Audio" : "Stop all streams"
                            }
                          >
                            <Square className="w-3 h-3 fill-current" />
                          </button>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          navigateToView(item.id);
                          setMoreSheetOpen(false);
                        }}
                        className="text-left"
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span
                            className="font-display text-sm font-semibold leading-tight"
                            style={{
                              color: active
                                ? "var(--accent)"
                                : "var(--text-primary)",
                            }}
                          >
                            {item.label}
                          </span>
                        </div>
                        <div
                          className="text-[11px] mt-0.5 line-clamp-1"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {cardMuted
                            ? "Muted in background"
                            : cardPaused
                              ? "Paused in background"
                              : "Playing in background"}
                        </div>
                      </button>
                    </div>
                  );
                }

                return (
                  <button
                    key={item.id}
                    type="button"
                    onTouchStart={() => preloadView(item.id)}
                    onClick={() => {
                      navigateToView(item.id);
                      setMoreSheetOpen(false);
                    }}
                    className="p-3.5 rounded-xl border text-left transition-colors flex flex-col gap-2 min-h-[76px]"
                    style={{
                      backgroundColor: active
                        ? "var(--accent-soft)"
                        : "var(--bg-surface)",
                      borderColor: active
                        ? "var(--accent)"
                        : "var(--border-subtle)",
                    }}
                  >
                    <div className="flex items-center justify-between">
                      <Icon
                        className="w-4.5 h-4.5"
                        style={{
                          color: active
                            ? "var(--accent)"
                            : "var(--text-secondary)",
                        }}
                      />
                      {showNavCounts && (
                        <span
                          className="text-xs font-mono tabular-nums"
                          style={{
                            color: active
                              ? "var(--accent)"
                              : "var(--text-muted)",
                          }}
                        >
                          {count}
                        </span>
                      )}
                    </div>
                    <div>
                      <div
                        className="font-display text-sm font-semibold leading-tight"
                        style={{
                          color: active
                            ? "var(--accent)"
                            : "var(--text-primary)",
                        }}
                      >
                        {item.label}
                      </div>
                      <div
                        className="text-[11px] mt-0.5 line-clamp-1"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {item.description}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
            )}

            {/* Mobile More Utility Dock: Inline Push/Pull + Bottom Wide Settings */}
            <div
              className="pt-3 border-t space-y-2"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              {isActiveSyncConfigured ? (
                <div className="space-y-1.5">
                  {showSidebarLineIndicator &&
                    autoPushStatus.phase !== "idle" && (
                      <button
                        type="button"
                        onClick={() => {
                          if (isR2Active && isAutoPushConflict) {
                            void openWorkspaceR2PushConflictPrompt();
                          } else {
                            openModal("sync");
                          }
                        }}
                        className="w-full px-1 flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-left cursor-pointer"
                        style={{
                          color:
                            isAutoPushConflict || isAutoPushError
                              ? "var(--danger)"
                              : isAutoPushSynced
                                ? "var(--accent)"
                                : "var(--text-muted)",
                        }}
                      >
                        <span className="truncate">
                          {autoPushStatus.phase === "pending" &&
                          autoPushStatus.secondsRemaining !== null
                            ? `Auto-push in ${autoPushStatus.secondsRemaining}s`
                            : autoPushStatus.phase === "checking"
                              ? `Checking ${syncShortLabel}...`
                              : autoPushStatus.phase === "pushing"
                                ? "Auto-pushing..."
                                : autoPushStatus.phase === "conflict"
                                  ? "Paused: Pull needed"
                                  : autoPushStatus.phase === "offline"
                                    ? "Offline · queued"
                                    : autoPushStatus.phase === "error"
                                      ? "Auto-push error"
                                      : "Auto-pushed"}
                        </span>
                        {isAutoPushConflict && (
                          <span className="shrink-0 underline">Resolve</span>
                        )}
                      </button>
                    )}

                  {showPullSidebarLineIndicator &&
                    autoPullStatus.phase !== "idle" && (
                      <button
                        type="button"
                        onClick={() => openModal("sync")}
                        className="w-full px-1 flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-left cursor-pointer"
                        style={{
                          color:
                            isAutoPullConflict || isAutoPullError
                              ? "var(--danger)"
                              : isAutoPullPulled
                                ? "var(--accent)"
                                : "var(--text-muted)",
                        }}
                      >
                        <span className="truncate">
                          {autoPullStatus.phase === "checking"
                            ? `Checking ${syncShortLabel}...`
                            : autoPullStatus.phase === "pulling"
                              ? "Auto-pulling..."
                              : autoPullStatus.phase === "conflict"
                                ? "Auto-pull paused"
                                : autoPullStatus.phase === "offline"
                                  ? "Offline · auto-pull"
                                  : autoPullStatus.phase === "error"
                                    ? "Auto-pull error"
                                    : "Auto-pulled"}
                        </span>
                        {isAutoPullConflict && (
                          <span className="shrink-0 underline">Resolve</span>
                        )}
                      </button>
                    )}

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={gistSyncBusy !== null || !canPushActiveSync}
                      onClick={() => void quickPushWorkspace()}
                      className="h-10 px-3 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-40 cursor-pointer"
                      style={{
                        backgroundColor: "var(--accent)",
                        color: "var(--accent-fg)",
                      }}
                    >
                      {isAutoPushWorking ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <CloudUpload className="w-3.5 h-3.5" />
                      )}
                      <span className="font-mono-tabular">
                        {showPushButtonIndicator &&
                        isAutoPushPending &&
                        autoPushStatus.secondsRemaining !== null
                          ? `Push ${autoPushStatus.secondsRemaining}s`
                          : "Push"}
                      </span>
                      {!isOnline && !isAutoPushWorking && (
                        <WifiOff
                          className="w-3 h-3 shrink-0 opacity-90"
                          aria-label="Offline"
                        />
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={gistSyncBusy !== null || !canPullActiveSync}
                      onClick={() => void quickPullWorkspace()}
                      className="h-10 px-3 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-40 cursor-pointer"
                      style={{
                        backgroundColor:
                          showPullButtonIndicator && isAutoPullConflict
                            ? "color-mix(in srgb, var(--danger) 12%, var(--bg-surface))"
                            : (showPullButtonIndicator && isAutoPullPulled) ||
                                isAutoPushConflict
                              ? "var(--accent-soft)"
                              : "var(--bg-surface-subtle)",
                        borderColor:
                          showPullButtonIndicator && isAutoPullConflict
                            ? "var(--danger)"
                            : (showPullButtonIndicator && isAutoPullPulled) ||
                                isAutoPushConflict
                              ? "var(--accent)"
                              : "var(--border-subtle)",
                        color:
                          showPullButtonIndicator && isAutoPullConflict
                            ? "var(--danger)"
                            : (showPullButtonIndicator && isAutoPullPulled) ||
                                isAutoPushConflict
                              ? "var(--accent)"
                              : "var(--text-primary)",
                      }}
                    >
                      {isAutoPullWorking ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <CloudDownload className="w-3.5 h-3.5" />
                      )}
                      {showPullButtonIndicator &&
                        (isAutoPullConflict || isAutoPullPulled) && (
                          <span
                            className="w-1.5 h-1.5 rounded-full shrink-0"
                            style={{
                              backgroundColor: isAutoPullConflict
                                ? "var(--danger)"
                                : "var(--accent)",
                            }}
                          />
                        )}
                      <span className="font-mono-tabular">
                        {isAutoPullChecking
                          ? "Checking"
                          : isAutoPullWorking
                            ? "Pulling"
                            : showPullButtonIndicator && isAutoPullConflict
                              ? "Conflict"
                              : showPullButtonIndicator && isAutoPullPulled
                                ? "Pulled"
                                : "Pull"}
                      </span>
                      {!isOnline && !isAutoPullWorking && (
                        <WifiOff
                          className="w-3 h-3 shrink-0 text-amber-500 dark:text-amber-400"
                          aria-label="Offline"
                        />
                      )}
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => openModal("sync")}
                  className="w-full h-11 px-3.5 rounded-xl border text-xs font-medium flex items-center justify-between"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-secondary)",
                  }}
                >
                  <span className="flex items-center gap-2">
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>{syncSetupLabel}</span>
                  </span>
                  <span style={{ color: "var(--text-muted)" }}>Setup</span>
                </button>
              )}

              <PWAInstallButton variant="mobile" />

              <button
                type="button"
                onClick={() => openModal("workspace")}
                className="w-full min-h-[64px] py-3.5 px-4 rounded-xl border flex items-center justify-between gap-3 transition-colors active:scale-[0.99] cursor-pointer"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <span
                    className="h-10 w-10 rounded-xl flex items-center justify-center shrink-0"
                    style={{ backgroundColor: "var(--accent-soft)" }}
                  >
                    <Settings
                      className="w-5 h-5"
                      style={{ color: "var(--accent)" }}
                    />
                  </span>
                  <span className="text-left min-w-0">
                    <span className="block font-display text-[15px] font-semibold leading-tight">
                      Settings
                    </span>
                    <span
                      className="block text-xs mt-0.5 truncate"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Theme · Views · Sync · Workspace
                    </span>
                  </span>
                </span>
                <ChevronRight
                  className="w-4 h-4 shrink-0"
                  style={{ color: "var(--text-muted)" }}
                />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Left Slide-Out Navigation Drawer (Top drawer mode) */}
      {mobileNavMode === "top-drawer" && mobileDrawerOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 flex"
          role="dialog"
          aria-modal="true"
          aria-label="Workspace navigation drawer"
        >
          <div
            className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
            onClick={() => setMobileDrawerOpen(false)}
            aria-hidden="true"
          />
          <aside
            className="relative z-10 w-[min(296px,84vw)] h-full flex flex-col border-r pt-safe pb-safe overscroll-none"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
              boxShadow: "var(--shadow-popover)",
            }}
          >
            {/* Drawer Header */}
            <div
              className="px-4 py-3 flex items-center justify-between gap-2 border-b shrink-0"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <div className="flex items-center gap-2 min-w-0">
                <KansoLogo size={24} />
                <span className="font-display text-base font-bold tracking-tight truncate">
                  Kanso
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                className="h-8 w-8 flex items-center justify-center rounded-lg cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                style={{ color: "var(--text-muted)" }}
                aria-label="Close navigation menu"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Master Search */}
            {!isDedicatedSearchTab && (
              <div className="px-3 pt-3 pb-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setMobileDrawerOpen(false);
                    openGlobalSearch("open");
                  }}
                  className="w-full h-9 px-3 rounded-lg border flex items-center gap-2 text-xs transition-colors cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-muted)",
                  }}
                >
                  <Search className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate font-medium">Search workspace...</span>
                </button>
              </div>
            )}

            {/* Grouped View List (matches desktop sidebar, respects hidden views) */}
            <nav
              className="flex-1 min-h-0 overflow-y-auto px-3 py-2 space-y-3"
              aria-label="Mobile drawer views"
            >
              {navConfig.desktopGroupsVisible.map((groupIds, groupIdx) => (
                <div
                  key={groupIdx}
                  className={
                    groupIdx > 0 ? "pt-3 border-t space-y-0.5" : "space-y-0.5"
                  }
                  style={
                    groupIdx > 0
                      ? { borderColor: "var(--border-subtle)" }
                      : undefined
                  }
                >
                  {groupIds.map((viewId) => {
                    const item = VIEW_META_MAP[viewId];
                    const Icon = item.icon;
                    const active = activeView === item.id;
                    const count = navCounts[item.id] ?? 0;

                    return (
                      <button
                        key={item.id}
                        type="button"
                        onTouchStart={() => preloadView(item.id)}
                        onClick={() => {
                          navigateToView(item.id);
                          setMobileDrawerOpen(false);
                        }}
                        className="w-full min-h-[38px] px-2.5 py-2 rounded-lg flex items-center justify-between gap-2 text-sm transition-colors cursor-pointer"
                        style={{
                          backgroundColor: active
                            ? "var(--accent-soft)"
                            : "transparent",
                          color: active
                            ? "var(--accent)"
                            : "var(--text-primary)",
                          fontWeight: active ? 600 : 500,
                        }}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <Icon
                            className="w-4 h-4 shrink-0"
                            style={{
                              color: active
                                ? "var(--accent)"
                                : "var(--text-secondary)",
                            }}
                          />
                          <span className="truncate">{item.label}</span>
                        </span>
                        {showNavCounts && count > 0 && (
                          <span
                            className="text-[11px] font-mono tabular-nums shrink-0"
                            style={{
                              color: active
                                ? "var(--accent)"
                                : "var(--text-muted)",
                            }}
                          >
                            {count > 99 ? "99+" : count}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              ))}
            </nav>

            {/* Quick Active Streamer / Audio Playback Controls */}
            {(showStreamerAudioControls || showAudioStudioControls) && (
              <div
                className="px-3 py-2.5 border-t space-y-2 shrink-0"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                {showStreamerAudioControls && (
                  <div
                    className="px-2.5 py-2 rounded-lg border flex items-center justify-between gap-2"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        navigateToView("streamer");
                        setMobileDrawerOpen(false);
                      }}
                      className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <MonitorPlay
                        className="w-4 h-4 shrink-0"
                        style={{ color: "var(--accent)" }}
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold truncate">
                          Streamer
                        </div>
                        <div
                          className="text-[10.5px] truncate"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {streamerPlayback.isViewMuted
                            ? "Muted"
                            : streamerPlayback.isAllPaused
                              ? "Paused"
                              : "Playing"}
                        </div>
                      </div>
                    </button>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          streamerControllerRef.current?.togglePauseAll()
                        }
                        className="h-8 w-8 rounded-lg border flex items-center justify-center cursor-pointer"
                        style={{
                          backgroundColor: "var(--bg-surface-subtle)",
                          borderColor: "var(--border-subtle)",
                          color: streamerPlayback.isAllPaused
                            ? "var(--accent)"
                            : "var(--text-secondary)",
                        }}
                        aria-label={
                          streamerPlayback.isAllPaused
                            ? "Resume all streams"
                            : "Pause all streams"
                        }
                      >
                        {streamerPlayback.isAllPaused ? (
                          <Play className="w-3.5 h-3.5 fill-current" />
                        ) : (
                          <Pause className="w-3.5 h-3.5 fill-current" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          streamerControllerRef.current?.toggleViewMute()
                        }
                        className="h-8 w-8 rounded-lg border flex items-center justify-center cursor-pointer"
                        style={{
                          backgroundColor: "var(--bg-surface-subtle)",
                          borderColor: streamerPlayback.isViewMuted
                            ? "var(--danger)"
                            : "var(--border-subtle)",
                          color: streamerPlayback.isViewMuted
                            ? "var(--danger)"
                            : "var(--text-secondary)",
                        }}
                        aria-label={
                          streamerPlayback.isViewMuted
                            ? "Unmute all streams"
                            : "Mute all streams"
                        }
                      >
                        {streamerPlayback.isViewMuted ? (
                          <VolumeX className="w-3.5 h-3.5" />
                        ) : (
                          <Volume2 className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                )}

                {showAudioStudioControls && (
                  <div
                    className="px-2.5 py-2 rounded-lg border flex items-center justify-between gap-2"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        navigateToView("audio");
                        setMobileDrawerOpen(false);
                      }}
                      className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <Headphones
                        className="w-4 h-4 shrink-0"
                        style={{ color: "var(--accent)" }}
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold truncate">
                          Audio
                        </div>
                        <div
                          className="text-[10.5px] truncate"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {audioPlayback.isViewMuted
                            ? "Muted"
                            : audioPlayback.isAllPaused
                              ? "Paused"
                              : "Playing"}
                        </div>
                      </div>
                    </button>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          audioControllerRef.current?.togglePauseAll()
                        }
                        className="h-8 w-8 rounded-lg border flex items-center justify-center cursor-pointer"
                        style={{
                          backgroundColor: "var(--bg-surface-subtle)",
                          borderColor: "var(--border-subtle)",
                          color: audioPlayback.isAllPaused
                            ? "var(--accent)"
                            : "var(--text-secondary)",
                        }}
                        aria-label={
                          audioPlayback.isAllPaused
                            ? "Resume audio"
                            : "Pause audio"
                        }
                      >
                        {audioPlayback.isAllPaused ? (
                          <Play className="w-3.5 h-3.5 fill-current" />
                        ) : (
                          <Pause className="w-3.5 h-3.5 fill-current" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          audioControllerRef.current?.toggleViewMute()
                        }
                        className="h-8 w-8 rounded-lg border flex items-center justify-center cursor-pointer"
                        style={{
                          backgroundColor: "var(--bg-surface-subtle)",
                          borderColor: audioPlayback.isViewMuted
                            ? "var(--danger)"
                            : "var(--border-subtle)",
                          color: audioPlayback.isViewMuted
                            ? "var(--danger)"
                            : "var(--text-secondary)",
                        }}
                        aria-label={
                          audioPlayback.isViewMuted
                            ? "Unmute audio"
                            : "Mute audio"
                        }
                      >
                        {audioPlayback.isViewMuted ? (
                          <VolumeX className="w-3.5 h-3.5" />
                        ) : (
                          <Volume2 className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Drawer Footer: Sync + Settings */}
            <div
              className="px-3 py-3 border-t space-y-2 shrink-0"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              {isActiveSyncConfigured ? (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={gistSyncBusy !== null || !canPushActiveSync}
                    onClick={() => {
                      setMobileDrawerOpen(false);
                      void quickPushWorkspace();
                    }}
                    className="h-9 px-2.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-40 cursor-pointer"
                    style={{
                      backgroundColor:
                        showPushButtonIndicator &&
                        (isAutoPushConflict || isAutoPushError)
                          ? "var(--danger)"
                          : "var(--accent)",
                      color: "var(--accent-fg)",
                    }}
                  >
                    {isAutoPushWorking ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                    ) : (
                      <CloudUpload className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span>Push</span>
                  </button>
                  <button
                    type="button"
                    disabled={gistSyncBusy !== null || !canPullActiveSync}
                    onClick={() => {
                      setMobileDrawerOpen(false);
                      void quickPullWorkspace();
                    }}
                    className="h-9 px-2.5 rounded-lg border text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-40 cursor-pointer"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-primary)",
                    }}
                  >
                    {isAutoPullWorking ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                    ) : (
                      <CloudDownload className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span>Pull</span>
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setMobileDrawerOpen(false);
                    openModal("sync");
                  }}
                  className="w-full h-9 px-3 rounded-lg border text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }}
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Sync</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setMobileDrawerOpen(false);
                  openModal("workspace");
                }}
                className="w-full h-9 px-3 rounded-lg border flex items-center justify-between text-xs font-semibold cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              >
                <span className="flex items-center gap-2">
                  <Settings className="w-3.5 h-3.5" />
                  <span>Settings</span>
                </span>
                <ChevronRight
                  className="w-3.5 h-3.5"
                  style={{ color: "var(--text-muted)" }}
                />
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Polymorphic DetailSheet (all 6 modes) */}
      <DetailSheet
        target={detailTarget}
        onClose={() => setDetailTarget(null)}
        onOpenDetail={handleOpenDetail}
        onOpenTimestamps={(entryId, focus) =>
          handleOpenTimestamps(entryId, focus ?? null)
        }
        onJumpToBookLocation={handleJumpToBookLocation}
        onJumpToNote={handleJumpToNote}
        onJumpToListItem={handleJumpToListItem}
      />

      {/* Universal Context Menu */}
      <UniversalContextMenu
        state={contextMenu}
        onClose={() => setContextMenu(null)}
        onOpenDetail={handleOpenDetail}
        onOpenTimestamps={(entryId) => handleOpenTimestamps(entryId, null)}
        onSelectListItem={
          activeView === "lists"
            ? (itemId) => listsSelectItemHandlerRef.current?.(itemId)
            : undefined
        }
        isListItemSelected={
          activeView === "lists"
            ? (itemId) => Boolean(listsIsSelectedRef.current?.(itemId))
            : undefined
        }
        onOpenListItemAsTab={(itemId) => {
          if (activeView === "lists" && listsOpenTabHandlerRef.current) {
            listsOpenTabHandlerRef.current(itemId);
          } else {
            handleJumpToListItem(itemId);
          }
        }}
        onSelectNote={
          activeView === "notes"
            ? (noteId) => notesSelectNoteHandlerRef.current?.(noteId)
            : undefined
        }
        isNoteSelected={
          activeView === "notes"
            ? (noteId) => Boolean(notesIsSelectedRef.current?.(noteId))
            : undefined
        }
        onMoveNote={
          activeView === "notes"
            ? (noteId) => notesMoveNoteHandlerRef.current?.(noteId)
            : undefined
        }
        onOpenNoteInTab={(noteId) => {
          if (activeView === "notes" && notesOpenTabHandlerRef.current) {
            notesOpenTabHandlerRef.current(noteId);
          } else {
            handleJumpToNote(noteId);
          }
        }}
        focusedFocusEntryId={focusSpotlightEntryId}
        onToggleFocusSpotlight={
          activeView === "focus"
            ? (entryId) =>
                setFocusSpotlightEntryId((prev) =>
                  prev === entryId ? null : entryId,
                )
            : undefined
        }
        aiVaultHandlersRef={aiVaultContextHandlersRef}
      />

      {/* Timestamps Modal */}
      <TimestampsModal
        entryId={timestampsState?.entryId ?? null}
        initialFocus={timestampsState?.focus ?? null}
        onClose={() => setTimestampsState(null)}
      />

      {/* Floating Bottom-Corner Background Media Widgets (Desktop only — mobile uses docked strip) */}
      {((activeView !== "streamer" && showStreamerAudioControls) ||
        (activeView !== "audio" &&
          hasVisitedAudio &&
          audioPlayback.activeCount > 0)) && (
          <div className="hidden lg:flex fixed bottom-4 right-3 z-40 flex-col items-end gap-2 pointer-events-none">
            {activeView !== "streamer" && showStreamerAudioControls && (
              <div
                role="region"
                aria-label="Background Streamer Corner Widget"
                className={`pointer-events-auto rounded-xl border transition-all ${
                  streamerMiniCollapsed
                    ? "w-auto max-w-full"
                    : "w-full sm:w-[390px]"
                }`}
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--border-strong)",
                  boxShadow: "var(--shadow-popover)",
                }}
              >
                <div className="flex items-center justify-between gap-2 px-2.5 py-2">
                  <button
                    type="button"
                    onClick={() => navigateToView("streamer")}
                    className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                    title="Open Streamer"
                  >
                    <div
                      className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border"
                      style={{
                        backgroundColor: "var(--accent-soft)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--accent)",
                      }}
                    >
                      <MonitorPlay className="w-4 h-4" />
                    </div>

                    {!streamerMiniCollapsed && (
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold truncate text-[var(--text-primary)]">
                          {streamerPlayback.primaryTitle || "Kanso Streamer"}
                        </div>
                        <div className="text-[11px] truncate text-[var(--text-muted)] font-mono tabular-nums">
                          {streamerPlayback.primarySubtitle ||
                            `${streamerPlayback.playingCount}/${streamerPlayback.activeCount} playing`}
                        </div>
                      </div>
                    )}
                  </button>

                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        streamerControllerRef.current?.togglePauseAll()
                      }
                      className="h-8 w-8 flex items-center justify-center rounded-lg cursor-pointer"
                      style={{
                        backgroundColor: "var(--accent)",
                        color: "var(--accent-fg)",
                      }}
                      aria-label={
                        streamerPlayback.isAllPaused
                          ? "Resume streams"
                          : "Pause streams"
                      }
                      title={
                        streamerPlayback.isAllPaused
                          ? "Resume all streams"
                          : "Pause all streams"
                      }
                    >
                      {streamerPlayback.isAllPaused ? (
                        <Play className="w-3.5 h-3.5 ml-0.5" />
                      ) : (
                        <Pause className="w-3.5 h-3.5" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => streamerControllerRef.current?.stopAll()}
                      className="h-8 w-8 flex items-center justify-center rounded-lg hover:bg-[var(--bg-surface-subtle)] hover:text-[var(--danger)] text-[var(--text-secondary)] cursor-pointer transition-colors"
                      aria-label="Stop all streams"
                      title="Stop all streams"
                    >
                      <Square className="w-3.5 h-3.5 fill-current" />
                    </button>

                    {!streamerMiniCollapsed && (
                      <button
                        type="button"
                        onClick={() =>
                          streamerControllerRef.current?.toggleViewMute()
                        }
                        className="h-8 w-8 flex items-center justify-center rounded-lg hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                        style={{
                          color: streamerPlayback.isViewMuted
                            ? "var(--danger)"
                            : "var(--text-secondary)",
                        }}
                        aria-label={
                          streamerPlayback.isViewMuted
                            ? "Unmute Streamer"
                            : "Mute Streamer"
                        }
                        title={
                          streamerPlayback.isViewMuted
                            ? "Unmute Streamer"
                            : "Temporarily mute Streamer"
                        }
                      >
                        {streamerPlayback.isViewMuted ? (
                          <VolumeX className="w-3.5 h-3.5" />
                        ) : (
                          <Volume2 className="w-3.5 h-3.5" />
                        )}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setStreamerMiniCollapsed((c) => !c)}
                      className="h-8 w-7 flex items-center justify-center rounded-lg hover:bg-[var(--bg-surface-subtle)] text-[var(--text-muted)] cursor-pointer"
                      aria-label={
                        streamerMiniCollapsed
                          ? "Expand streamer mini-player"
                          : "Collapse streamer mini-player"
                      }
                      title={streamerMiniCollapsed ? "Expand" : "Minimize"}
                    >
                      {streamerMiniCollapsed ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {activeView !== "audio" &&
              hasVisitedAudio &&
              audioPlayback.activeCount > 0 && (
                <div
                  role="region"
                  aria-label="Background Audio Mini-Player"
                  className={`pointer-events-auto rounded-xl border transition-all ${
                    audioMiniCollapsed
                      ? "w-auto max-w-full"
                      : "w-full sm:w-[390px]"
                  }`}
                  style={{
                    backgroundColor: "var(--bg-elevated)",
                    borderColor: "var(--border-strong)",
                    boxShadow: "var(--shadow-popover)",
                  }}
                >
                  <div className="flex items-center justify-between gap-2 px-2.5 py-2">
                    <button
                      type="button"
                      onClick={() => navigateToView("audio")}
                      className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                      title="Open Audio Studio"
                    >
                      {resolvedPrimaryAudioCover ? (
                        <img
                          src={resolvedPrimaryAudioCover}
                          alt={audioPlayback.primaryTitle || "Audio"}
                          className="w-8 h-8 rounded-lg object-cover shrink-0 border border-[var(--border-subtle)]"
                        />
                      ) : (
                        <div
                          className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border"
                          style={{
                            backgroundColor: "var(--accent-soft)",
                            borderColor: "var(--border-subtle)",
                            color: "var(--accent)",
                          }}
                        >
                          <Headphones className="w-4 h-4" />
                        </div>
                      )}

                      {!audioMiniCollapsed && (
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-semibold truncate text-[var(--text-primary)]">
                            {audioPlayback.primaryTitle || "Kanso Audio"}
                            {audioPlayback.activeCount > 1
                              ? ` (+${audioPlayback.activeCount - 1})`
                              : ""}
                          </div>
                          <div className="text-[11px] truncate text-[var(--text-muted)] font-mono tabular-nums">
                            {audioPlayback.primaryArtist || "Audio Studio"} ·{" "}
                            {formatAudioDuration(audioPlayback.currentTime)}
                            {audioPlayback.duration > 0
                              ? ` / ${formatAudioDuration(audioPlayback.duration)}`
                              : ""}
                          </div>
                        </div>
                      )}
                    </button>

                    <div className="flex items-center gap-0.5 shrink-0">
                      {!audioMiniCollapsed && (
                        <button
                          type="button"
                          onClick={() =>
                            audioControllerRef.current?.prevTrack()
                          }
                          className="h-8 w-8 flex items-center justify-center rounded-lg hover:bg-[var(--bg-surface-subtle)] text-[var(--text-secondary)] cursor-pointer"
                          aria-label="Previous audio track"
                          title="Previous track"
                        >
                          <SkipBack className="w-3.5 h-3.5" />
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() =>
                          audioControllerRef.current?.togglePauseAll()
                        }
                        className="h-8 w-8 flex items-center justify-center rounded-lg cursor-pointer"
                        style={{
                          backgroundColor: "var(--accent)",
                          color: "var(--accent-fg)",
                        }}
                        aria-label={
                          audioPlayback.isAllPaused
                            ? "Play audio"
                            : "Pause audio"
                        }
                        title={audioPlayback.isAllPaused ? "Play" : "Pause"}
                      >
                        {audioPlayback.isAllPaused ? (
                          <Play className="w-3.5 h-3.5 ml-0.5" />
                        ) : (
                          <Pause className="w-3.5 h-3.5" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => audioControllerRef.current?.stopAll()}
                        className="h-8 w-8 flex items-center justify-center rounded-lg hover:bg-[var(--bg-surface-subtle)] hover:text-[var(--danger)] text-[var(--text-secondary)] cursor-pointer transition-colors"
                        aria-label="Stop audio"
                        title="Stop audio and unload slots"
                      >
                        <Square className="w-3.5 h-3.5 fill-current" />
                      </button>

                      {!audioMiniCollapsed && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              audioControllerRef.current?.nextTrack()
                            }
                            className="h-8 w-8 flex items-center justify-center rounded-lg hover:bg-[var(--bg-surface-subtle)] text-[var(--text-secondary)] cursor-pointer"
                            aria-label="Next audio track"
                            title="Next track"
                          >
                            <SkipForward className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              audioControllerRef.current?.toggleViewMute()
                            }
                            className="h-8 w-8 flex items-center justify-center rounded-lg hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                            style={{
                              color: audioPlayback.isViewMuted
                                ? "var(--danger)"
                                : "var(--text-secondary)",
                            }}
                            aria-label={
                              audioPlayback.isViewMuted
                                ? "Unmute audio"
                                : "Mute audio"
                            }
                            title={
                              audioPlayback.isViewMuted ? "Unmute" : "Mute"
                            }
                          >
                            {audioPlayback.isViewMuted ? (
                              <VolumeX className="w-3.5 h-3.5" />
                            ) : (
                              <Volume2 className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </>
                      )}

                      <button
                        type="button"
                        onClick={() => setAudioMiniCollapsed((c) => !c)}
                        className="h-8 w-7 flex items-center justify-center rounded-lg hover:bg-[var(--bg-surface-subtle)] text-[var(--text-muted)] cursor-pointer"
                        aria-label={
                          audioMiniCollapsed
                            ? "Expand audio mini-player"
                            : "Collapse audio mini-player"
                        }
                        title={audioMiniCollapsed ? "Expand" : "Minimize"}
                      >
                        {audioMiniCollapsed ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              )}
          </div>
        )}

      {/* Floating Auto-Push & Auto-Pull Status Cards (Desktop only — mobile uses docked strip) */}
      {((autoPushIndicatorOn &&
        autoPushIndicatorStyle === "floating-card" &&
        autoPushStatus.phase !== "idle") ||
        (autoPullIndicatorOn &&
          autoPullIndicatorStyle === "floating-card" &&
          autoPullStatus.phase !== "idle")) && (
        <div className="hidden lg:flex fixed bottom-6 right-6 z-[75] flex-col items-end gap-2">
          {autoPushIndicatorOn &&
            autoPushIndicatorStyle === "floating-card" &&
            autoPushStatus.phase !== "idle" && (
              <div
                role="status"
                aria-live="polite"
                className="max-w-[300px] px-3.5 py-2.5 rounded-xl border space-y-2"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor:
                    isAutoPushConflict || isAutoPushError
                      ? "var(--danger)"
                      : isAutoPushSynced
                        ? "var(--accent)"
                        : "var(--border-strong)",
                  boxShadow: "var(--shadow-popover)",
                }}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 min-w-0">
                    {isAutoPushWorking ? (
                      <Loader2
                        className="w-3.5 h-3.5 animate-spin shrink-0"
                        style={{ color: "var(--accent)" }}
                      />
                    ) : isAutoPushConflict || isAutoPushError ? (
                      <AlertTriangle
                        className="w-3.5 h-3.5 shrink-0"
                        style={{ color: "var(--danger)" }}
                      />
                    ) : isAutoPushSynced ? (
                      <Check
                        className="w-3.5 h-3.5 shrink-0"
                        style={{ color: "var(--accent)" }}
                      />
                    ) : (
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          isAutoPushPending ? "animate-pulse" : ""
                        }`}
                        style={{ backgroundColor: "#f59e0b" }}
                      />
                    )}
                    <span
                      className="text-xs font-medium truncate font-mono-tabular"
                      style={{
                        color:
                          isAutoPushConflict || isAutoPushError
                            ? "var(--danger)"
                            : "var(--text-primary)",
                      }}
                    >
                      {autoPushStatus.phase === "pending" &&
                      autoPushStatus.secondsRemaining !== null
                        ? `Auto-push in ${autoPushStatus.secondsRemaining}s`
                        : autoPushStatus.phase === "checking"
                          ? `Checking remote ${syncShortLabel}...`
                          : autoPushStatus.phase === "pushing"
                            ? `Auto-pushing to ${syncShortLabel}...`
                            : autoPushStatus.phase === "conflict"
                              ? "Auto-push paused"
                              : autoPushStatus.phase === "offline"
                                ? "Offline · changes queued"
                                : autoPushStatus.phase === "error"
                                  ? "Auto-push failed"
                                  : `Auto-pushed to ${syncShortLabel}`}
                    </span>
                  </div>

                  {(isAutoPushConflict || isAutoPushError) && (
                    <button
                      type="button"
                      onClick={dismissAutoPushNotice}
                      className="opacity-70 hover:opacity-100 shrink-0 cursor-pointer"
                      style={{ color: "var(--text-muted)" }}
                      aria-label="Dismiss auto-push status"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {isAutoPushConflict && (
                  <div className="flex items-center gap-2 pt-0.5">
                    {isR2Active ? (
                      <button
                        type="button"
                        disabled={gistSyncBusy !== null}
                        onClick={() => void openWorkspaceR2PushConflictPrompt()}
                        className="h-7 px-2.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
                        style={{
                          backgroundColor: "var(--accent)",
                          color: "var(--accent-fg)",
                        }}
                      >
                        <AlertTriangle className="w-3 h-3" />
                        <span>Resolve</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={gistSyncBusy !== null}
                        onClick={() => void quickPullWorkspace()}
                        className="h-7 px-2.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
                        style={{
                          backgroundColor: "var(--accent)",
                          color: "var(--accent-fg)",
                        }}
                      >
                        <CloudDownload className="w-3 h-3" />
                        <span>Pull Now</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => openModal("sync")}
                      className="h-7 px-2 rounded-lg border text-[11px] cursor-pointer"
                      style={{
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-secondary)",
                      }}
                    >
                      Sync Settings
                    </button>
                  </div>
                )}
              </div>
            )}

          {autoPullIndicatorOn &&
            autoPullIndicatorStyle === "floating-card" &&
            autoPullStatus.phase !== "idle" && (
              <div
                role="status"
                aria-live="polite"
                className="max-w-[300px] px-3.5 py-2.5 rounded-xl border space-y-2"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor:
                    isAutoPullConflict || isAutoPullError
                      ? "var(--danger)"
                      : isAutoPullPulled
                        ? "var(--accent)"
                        : "var(--border-strong)",
                  boxShadow: "var(--shadow-popover)",
                }}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 min-w-0">
                    {isAutoPullWorking ? (
                      <Loader2
                        className="w-3.5 h-3.5 animate-spin shrink-0"
                        style={{ color: "var(--accent)" }}
                      />
                    ) : isAutoPullConflict || isAutoPullError ? (
                      <AlertTriangle
                        className="w-3.5 h-3.5 shrink-0"
                        style={{ color: "var(--danger)" }}
                      />
                    ) : isAutoPullPulled ? (
                      <Check
                        className="w-3.5 h-3.5 shrink-0"
                        style={{ color: "var(--accent)" }}
                      />
                    ) : (
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: "#f59e0b" }}
                      />
                    )}
                    <span
                      className="text-xs font-medium truncate font-mono-tabular"
                      style={{
                        color:
                          isAutoPullConflict || isAutoPullError
                            ? "var(--danger)"
                            : "var(--text-primary)",
                      }}
                    >
                      {autoPullStatus.phase === "checking"
                        ? `Checking ${syncShortLabel} for updates...`
                        : autoPullStatus.phase === "pulling"
                          ? `Auto-pulling from ${syncShortLabel}...`
                          : autoPullStatus.phase === "conflict"
                            ? "Auto-pull paused (local edits)"
                            : autoPullStatus.phase === "offline"
                              ? "Offline · waiting to check"
                              : autoPullStatus.phase === "error"
                                ? "Auto-pull failed"
                                : `Auto-pulled from ${syncShortLabel}`}
                    </span>
                  </div>

                  {(isAutoPullConflict || isAutoPullError) && (
                    <button
                      type="button"
                      onClick={dismissAutoPullNotice}
                      className="opacity-70 hover:opacity-100 shrink-0 cursor-pointer"
                      style={{ color: "var(--text-muted)" }}
                      aria-label="Dismiss auto-pull status"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {isAutoPullConflict && (
                  <div className="flex items-center gap-2 pt-0.5">
                    <button
                      type="button"
                      disabled={gistSyncBusy !== null}
                      onClick={() => void quickPullWorkspace()}
                      className="h-7 px-2.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
                      style={{
                        backgroundColor: "var(--accent)",
                        color: "var(--accent-fg)",
                      }}
                    >
                      <CloudDownload className="w-3 h-3" />
                      <span>Pull & Overwrite</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openModal("sync")}
                      className="h-7 px-2 rounded-lg border text-[11px] cursor-pointer"
                      style={{
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-secondary)",
                      }}
                    >
                      Sync Settings
                    </button>
                  </div>
                )}
              </div>
            )}
        </div>
      )}

      {/* Global Master Search Modal / Mobile Bottom Sheet */}
      <GlobalSearchModal
        open={globalSearchOpen}
        onClose={() => setGlobalSearchOpen(false)}
        workspace={workspace}
        hiddenViewsSet={navConfig.hiddenSet}
        onExecuteAction={handleExecuteGlobalSearchAction}
      />

      {/* Themes, Settings & Cloud Sync Modal */}
      <SettingsSyncModal
        open={settingsOpen}
        initialTab={settingsInitialTab}
        onClose={() => setSettingsOpen(false)}
      />

      {/* Non-intrusive Toast & Offline Feedback */}
      <OfflineIndicator />
      <ToastViewport />
    </div>
    </EditorWikiLinkProvider>
    </MobileNavProvider>
  );
};

const ToastViewport: React.FC = () => {
  const { toasts, dismissToast } = useWorkspaceToasts();
  if (toasts.length === 0) return null;
  return (
    <div
      className="fixed bottom-20 lg:bottom-24 right-4 sm:right-6 z-[80] flex flex-col gap-2 w-[calc(100vw-2rem)] sm:w-auto sm:min-w-[280px] sm:max-w-md"
      aria-live="polite"
    >
      {toasts.map((toast) => {
        const isOffline = toast.kind === "offline";
        const isError = toast.tone === "error";
        const isWarning = toast.tone === "warning";
        const isSuccess = toast.tone === "success";
        const isRich = Boolean(toast.title || toast.action || isOffline || isError || isWarning);

        const borderColor = isError
          ? "color-mix(in srgb, var(--danger) 60%, var(--border-strong))"
          : isOffline || isWarning
            ? "color-mix(in srgb, #f59e0b 55%, var(--border-strong))"
            : isSuccess
              ? "color-mix(in srgb, var(--accent) 60%, var(--border-strong))"
              : "var(--border-strong)";

        return (
          <div
            key={toast.id}
            className={`flex gap-2.5 px-3.5 py-2.5 rounded-xl border ${
              isRich ? "items-start" : "items-center justify-between"
            }`}
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor,
              color: "var(--text-primary)",
              boxShadow: "var(--shadow-popover)",
            }}
          >
            <span
              className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${
                isRich ? "mt-0.5" : ""
              } ${
                isOffline || isWarning
                  ? "bg-amber-500/15 text-amber-500 dark:text-amber-400"
                  : isError
                    ? "bg-[color-mix(in_srgb,var(--danger)_14%,transparent)] text-[var(--danger)]"
                    : isSuccess
                      ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                      : "bg-[var(--bg-surface-subtle)] text-[var(--text-secondary)]"
              }`}
              aria-hidden="true"
            >
              {isOffline ? (
                <WifiOff className="w-3.5 h-3.5" />
              ) : isError ? (
                <AlertCircle className="w-3.5 h-3.5" />
              ) : isWarning ? (
                <AlertTriangle className="w-3.5 h-3.5" />
              ) : isSuccess ? (
                <CheckCircle2 className="w-3.5 h-3.5" />
              ) : (
                <Info className="w-3.5 h-3.5" />
              )}
            </span>

            <div className="min-w-0 flex-1">
              {toast.title && (
                <div
                  className={`text-xs font-semibold leading-snug ${
                    isOffline || isWarning
                      ? "text-amber-600 dark:text-amber-300"
                      : isError
                        ? "text-[var(--danger)]"
                        : "text-[var(--text-primary)]"
                  }`}
                >
                  {toast.title}
                </div>
              )}
              <div
                className={
                  toast.title
                    ? "text-[11px] leading-snug mt-0.5 text-[var(--text-secondary)]"
                    : `text-xs font-medium leading-snug ${
                        isError && !isOffline
                          ? "text-[var(--danger)]"
                          : "text-[var(--text-primary)]"
                      }`
                }
              >
                {toast.text}
              </div>
            </div>

            {toast.action && (
              <button
                type="button"
                onClick={() => {
                  const act = toast.action;
                  dismissToast(toast.id);
                  act?.onClick();
                }}
                className="h-7 px-2.5 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
                style={{
                  borderColor: "var(--border-strong)",
                  backgroundColor: "var(--bg-surface-subtle)",
                  color: "var(--text-primary)",
                }}
              >
                <RotateCw className="w-3 h-3 shrink-0" />
                <span>{toast.action.label}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              className="p-1 -mr-1 rounded-md opacity-65 hover:opacity-100 shrink-0 cursor-pointer"
              aria-label="Dismiss notification"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};

export default function App() {
  return (
    <WorkspaceProvider>
      <BookSyncProvider>
        <AudioSyncProvider>
          <KansoShell />
        </AudioSyncProvider>
      </BookSyncProvider>
    </WorkspaceProvider>
  );
}
