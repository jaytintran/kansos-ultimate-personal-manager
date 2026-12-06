import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import {
  Bookmark,
  FolderKanban,
  LayoutGrid,
  Library,
  Plus,
  SlidersHorizontal,
} from "lucide-react";
import { StreamEditorDrawer } from "../components/streamer/StreamEditorDrawer";
import { StreamQuickEditModal } from "../components/streamer/StreamQuickEditModal";
import {
  DEFAULT_STREAMER_SIDEBAR_WIDTH,
  MAX_STREAMER_SIDEBAR_WIDTH,
  MIN_STREAMER_SIDEBAR_WIDTH,
  StreamerLeftSidebar,
} from "../components/streamer/StreamerLeftSidebar";
import {
  StreamerTabCanvas,
  TabPlaybackController,
  TabRuntimeSummary,
} from "../components/streamer/StreamerTabCanvas";
import { StreamerTabStrip } from "../components/streamer/StreamerTabStrip";
import {
  StreamerSubView,
  StreamerTopBar,
} from "../components/streamer/StreamerTopBar";
import { StreamerTransportBar } from "../components/streamer/StreamerTransportBar";
import { StreamVaultView } from "../components/streamer/StreamVaultView";
import { useWorkspace } from "../context/WorkspaceContext";
import {
  consumePendingDomainJump,
  DOMAIN_JUMP_EVENT,
  type DomainJumpPayload,
} from "../lib/crossViewBacklinks";
import {
  StackSlot,
  StreamItem,
  StreamLayoutMode,
  StreamPreset,
  StreamSizingMode,
  StreamViewMode,
} from "../types";
import {
  cancelNativeSleepTimer,
  isAndroidCapacitor,
  setNativeSleepTimer,
  subscribeAndroidMediaControls,
  subscribeNativeSleepTimer,
  syncAndroidBackgroundAudio,
  useAndroidBackgroundState,
  useAndroidPowerPrefs,
} from "../utils/androidSaf";
import { BACK_PRIORITY, useBackHandler } from "../utils/androidBackNav";
import {
  loadStreamerLocalTabLayouts,
  resolveStreamerTabLocalLayout,
  seedStreamerLocalTabLayouts,
  STREAMER_LOCAL_LAYOUTS_EVENT,
  type StreamerLocalTabLayout,
} from "../utils/streamerLocalLayout";
import {
  loadStreamerLocalAudioPrefs,
  loadStreamerLocalSidebarOpen,
  resolveStreamerLocalMasterVolume,
  resolveStreamerLocalSlotAudio,
  seedStreamerLocalAudioPrefs,
  setStreamerLocalSidebarOpen,
  STREAMER_LOCAL_AUDIO_EVENT,
  type StreamerLocalAudioPrefs,
} from "../utils/streamerLocalAudio";
import {
  ActiveStreamSlotDrag,
  StreamSlotDropHover,
} from "../utils/streamerSlotDrag";
import {
  fetchStreamMetadata,
  getStreamWatchUrl,
  parseStreamUrl,
} from "../utils/streamMedia";

export interface StreamerPlaybackSummary {
  activeCount: number;
  playingCount: number;
  isPlaying: boolean;
  isViewMuted: boolean;
  isAllPaused: boolean;
  primaryTitle?: string;
  primarySubtitle?: string;
}

export interface StreamerControllerHandle {
  toggleViewMute: () => void;
  togglePauseAll: () => void;
  stopAll: () => void;
}

export interface StreamerViewProps {
  isActiveView?: boolean;
  onPlaybackStateChange?: (summary: StreamerPlaybackSummary) => void;
}

const STREAMER_SIDEBAR_WIDTH_KEY = "kanso_streamer_left_sidebar_width_v1";
const MAX_MOUNTED_STREAMER_TABS = 6;

interface TabCanvasDescriptor {
  tabKey: string;
  tabLabel: string;
  slots: StackSlot[];
  viewMode: StreamViewMode;
  layoutMode: StreamLayoutMode;
  customCols: number;
  sizingMode: StreamSizingMode;
  playerMode: "clean" | "native";
}

export const StreamerView = forwardRef<
  StreamerControllerHandle,
  StreamerViewProps
>(({ isActiveView = true, onPlaybackStateChange }, ref) => {
  const {
    workspace,
    addStream,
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
    reorderVaultStreams,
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
    renameStreamTopic,
    reorderStreamTopics,
    resetStreamTopicOrder,
    updateStreamChannelMeta,
    reorderStreamChannels,
    renameOrMergeStreamChannels,
    batchUpdateStreamChannels,
    deleteStreamChannels,
    updateStreamerState,
    updateActiveTabSettings,
    openStreamPlaylistTab,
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
    reorderStreamPlaylistRow,
    deleteStreamPreset,
    pushToast,
  } = useWorkspace();

  const { streams, streamPresets, streamerState } = workspace;
  const streamFolders = workspace.streamFolders ?? [];
  const streamPlaylistFolders = workspace.streamPlaylistFolders ?? [];
  const streamTopicIcons = workspace.streamTopicIcons ?? {};
  const streamTopicOrder = workspace.streamTopicOrder ?? [];
  const streamChannels = workspace.streamChannels ?? {};

  const [localAudioPrefs, setLocalAudioPrefs] =
    useState<StreamerLocalAudioPrefs>(() =>
      seedStreamerLocalAudioPrefs(streamerState, streamPresets),
    );

  const masterVolume: number = useMemo(
    () =>
      resolveStreamerLocalMasterVolume(
        streamerState.masterVolume,
        localAudioPrefs,
      ),
    [streamerState.masterVolume, localAudioPrefs],
  );
  const openPresetIds = streamerState.openPresetIds ?? [];
  const scratchTabOpen = Boolean(streamerState.scratchTabOpen);
  const activeTabKey = streamerState.activeTabKey ?? null;

  const isAndroidApp = isAndroidCapacitor();
  const [powerPrefs, updatePowerPrefs] = useAndroidPowerPrefs();
  const isAndroidBackgrounded = useAndroidBackgroundState();
  const effectiveLowPower =
    powerPrefs.manualLowPower ||
    (isAndroidApp && powerPrefs.autoLowPowerOnLock && isAndroidBackgrounded);
  const autoLowPowerActive =
    !powerPrefs.manualLowPower &&
    isAndroidApp &&
    powerPrefs.autoLowPowerOnLock &&
    isAndroidBackgrounded;

  const [subView, setSubView] = useState<StreamerSubView>("grid");
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState<boolean>(() =>
    loadStreamerLocalSidebarOpen(streamerState.sidebarOpen ?? true),
  );

  const [localTabLayouts, setLocalTabLayouts] = useState<
    Record<string, Partial<StreamerLocalTabLayout>>
  >(() => seedStreamerLocalTabLayouts(streamerState, streamPresets));

  useEffect(() => {
    if (typeof window === "undefined") return;
    const refreshLayouts = () =>
      setLocalTabLayouts(loadStreamerLocalTabLayouts());
    const refreshAudio = () =>
      setLocalAudioPrefs(loadStreamerLocalAudioPrefs());
    window.addEventListener(STREAMER_LOCAL_LAYOUTS_EVENT, refreshLayouts);
    window.addEventListener(STREAMER_LOCAL_AUDIO_EVENT, refreshAudio);
    const onStorage = () => {
      refreshLayouts();
      refreshAudio();
    };
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(STREAMER_LOCAL_LAYOUTS_EVENT, refreshLayouts);
      window.removeEventListener(STREAMER_LOCAL_AUDIO_EVENT, refreshAudio);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  const [sidebarWidth, setSidebarWidth] = useState<number>(() => {
    if (typeof window === "undefined") return DEFAULT_STREAMER_SIDEBAR_WIDTH;
    try {
      const saved = localStorage.getItem(STREAMER_SIDEBAR_WIDTH_KEY);
      if (saved) {
        const parsed = parseInt(saved, 10);
        if (
          !Number.isNaN(parsed) &&
          parsed >= MIN_STREAMER_SIDEBAR_WIDTH &&
          parsed <= MAX_STREAMER_SIDEBAR_WIDTH
        ) {
          return parsed;
        }
      }
    } catch {
      // fallback
    }
    return DEFAULT_STREAMER_SIDEBAR_WIDTH;
  });

  const handleSidebarWidthChange = useCallback((nextWidth: number) => {
    const clamped = Math.min(
      MAX_STREAMER_SIDEBAR_WIDTH,
      Math.max(MIN_STREAMER_SIDEBAR_WIDTH, nextWidth),
    );
    setSidebarWidth(clamped);
    try {
      localStorage.setItem(STREAMER_SIDEBAR_WIDTH_KEY, String(clamped));
    } catch {
      // ignore
    }
  }, []);

  const [editingStreamId, setEditingStreamId] = useState<string | null>(null);
  const [quickEditStreamId, setQuickEditStreamId] = useState<string | null>(
    null,
  );

  useBackHandler(Boolean(quickEditStreamId), BACK_PRIORITY.MODAL, () => {
    setQuickEditStreamId(null);
  });
  useBackHandler(Boolean(editingStreamId), BACK_PRIORITY.SHEET, () => {
    setEditingStreamId(null);
  });
  useBackHandler(mobileSidebarOpen, BACK_PRIORITY.SHEET, () => {
    setMobileSidebarOpen(false);
  });
  useBackHandler(subView !== "grid", BACK_PRIORITY.SUBSCREEN, () => {
    setSubView("grid");
  });

  // Drag-and-drop canvas stream slot -> playlist tab / sidebar row state
  const [activeSlotDrag, setActiveSlotDrag] =
    useState<ActiveStreamSlotDrag | null>(null);
  const [slotDragPointer, setSlotDragPointer] = useState<{
    x: number;
    y: number;
  } | null>(null);
  const [slotDragCopyMode, setSlotDragCopyMode] = useState(false);
  const [hoveredSlotTarget, setHoveredSlotTarget] =
    useState<StreamSlotDropHover | null>(null);

  const handleSlotDragStart = useCallback(
    (
      drag: ActiveStreamSlotDrag,
      clientX: number,
      clientY: number,
      isCopyModifier: boolean,
    ) => {
      setActiveSlotDrag(drag);
      setSlotDragPointer(
        clientX || clientY ? { x: clientX, y: clientY } : null,
      );
      setSlotDragCopyMode(isCopyModifier);
      setHoveredSlotTarget(null);
    },
    [],
  );

  const handleSlotDragEnd = useCallback(() => {
    setActiveSlotDrag(null);
    setSlotDragPointer(null);
    setSlotDragCopyMode(false);
    setHoveredSlotTarget(null);
  }, []);

  const handleSlotDropHoverChange = useCallback(
    (hover: StreamSlotDropHover | null, clearIfTabKey?: string) => {
      setHoveredSlotTarget((prev) => {
        if (hover !== null) return hover;
        if (clearIfTabKey && prev && prev.targetTabKey !== clearIfTabKey) {
          return prev;
        }
        return null;
      });
    },
    [],
  );

  const handleDropStreamSlotToTab = useCallback(
    (
      drag: ActiveStreamSlotDrag,
      targetTabKey: string,
      mode: "move" | "copy",
    ) => {
      transferStreamSlotBetweenTabs({
        sourceTabKey: drag.sourceTabKey,
        slotId: drag.slotId,
        targetTabKey,
        mode,
      });
      handleSlotDragEnd();
    },
    [transferStreamSlotBetweenTabs, handleSlotDragEnd],
  );

  const handleTouchSlotDragMove = useCallback(
    (clientX: number, clientY: number, hover: StreamSlotDropHover | null) => {
      setSlotDragPointer({ x: clientX, y: clientY });
      setHoveredSlotTarget(hover);
    },
    [],
  );

  useEffect(() => {
    if (!activeSlotDrag) return;
    const onDragOverWindow = (e: DragEvent) => {
      if (e.clientX || e.clientY) {
        setSlotDragPointer({ x: e.clientX, y: e.clientY });
      }
      setSlotDragCopyMode(e.altKey || e.ctrlKey);
    };
    const onKeyModifier = (e: KeyboardEvent) => {
      if (e.key === "Alt" || e.key === "Control") {
        setSlotDragCopyMode(e.altKey || e.ctrlKey);
      }
    };
    window.addEventListener("dragover", onDragOverWindow, true);
    window.addEventListener("keydown", onKeyModifier, true);
    window.addEventListener("keyup", onKeyModifier, true);
    window.addEventListener("dragend", handleSlotDragEnd);
    window.addEventListener("drop", handleSlotDragEnd);
    window.addEventListener("blur", handleSlotDragEnd);
    return () => {
      window.removeEventListener("dragover", onDragOverWindow, true);
      window.removeEventListener("keydown", onKeyModifier, true);
      window.removeEventListener("keyup", onKeyModifier, true);
      window.removeEventListener("dragend", handleSlotDragEnd);
      window.removeEventListener("drop", handleSlotDragEnd);
      window.removeEventListener("blur", handleSlotDragEnd);
    };
  }, [activeSlotDrag, handleSlotDragEnd]);

  useEffect(() => {
    const applyJump = (payload: DomainJumpPayload | null) => {
      if (!payload || payload.viewId !== "streamer") return;
      const target = streams.find((s) => s.id === payload.sourceId);
      if (target) {
        setQuickEditStreamId(null);
        setEditingStreamId(target.id);
      }
    };
    applyJump(consumePendingDomainJump("streamer"));
    const onJump = () => applyJump(consumePendingDomainJump("streamer"));
    window.addEventListener(DOMAIN_JUMP_EVENT, onJump);
    return () => window.removeEventListener(DOMAIN_JUMP_EVENT, onJump);
  }, [streams]);
  const [isLargeViewport, setIsLargeViewport] = useState<boolean>(() =>
    typeof window !== "undefined"
      ? window.matchMedia("(min-width: 1024px)").matches
      : true,
  );
  const [isDesktopGridViewport, setIsDesktopGridViewport] = useState<boolean>(
    () =>
      typeof window !== "undefined"
        ? window.matchMedia("(min-width: 768px)").matches
        : true,
  );

  // Responsive viewport listeners
  useEffect(() => {
    if (typeof window === "undefined") return;
    const mqLg = window.matchMedia("(min-width: 1024px)");
    const mqMd = window.matchMedia("(min-width: 768px)");
    const onLg = (e: MediaQueryListEvent) => setIsLargeViewport(e.matches);
    const onMd = (e: MediaQueryListEvent) =>
      setIsDesktopGridViewport(e.matches);
    setIsLargeViewport(mqLg.matches);
    setIsDesktopGridViewport(mqMd.matches);
    mqLg.addEventListener("change", onLg);
    mqMd.addEventListener("change", onMd);
    return () => {
      mqLg.removeEventListener("change", onLg);
      mqMd.removeEventListener("change", onMd);
    };
  }, []);

  // Close mobile sidebar drawer when navigating away from Streamer
  useEffect(() => {
    if (!isActiveView) {
      setMobileSidebarOpen(false);
    }
  }, [isActiveView]);

  const streamById = useMemo(() => {
    const map = new Map<string, StreamItem>();
    for (const s of streams) map.set(s.id, s);
    return map;
  }, [streams]);

  const presetById = useMemo(() => {
    const map = new Map<string, StreamPreset>();
    for (const p of streamPresets) map.set(p.id, p);
    return map;
  }, [streamPresets]);

  const editingStream = useMemo(() => {
    if (!editingStreamId) return null;
    return streamById.get(editingStreamId) ?? null;
  }, [editingStreamId, streamById]);

  const quickEditStream = useMemo(() => {
    if (!quickEditStreamId) return null;
    return streamById.get(quickEditStreamId) ?? null;
  }, [quickEditStreamId, streamById]);

  useEffect(() => {
    if (!isDesktopGridViewport) {
      setQuickEditStreamId(null);
    }
  }, [isDesktopGridViewport]);

  useEffect(() => {
    if (subView !== "grid") {
      setMobileSidebarOpen(false);
    }
  }, [subView]);

  const firstSortedPlaylist = useMemo(() => {
    if (streamPresets.length === 0) return null;
    const pinned = streamPresets.find((p) => Boolean(p.pinned));
    return pinned ?? streamPresets[0];
  }, [streamPresets]);

  // Build descriptor for any open tab (Scratch Mix or saved Playlist)
  const buildTabDescriptor = useCallback(
    (tabKey: string): TabCanvasDescriptor | null => {
      if (tabKey === "scratch") {
        if (!scratchTabOpen) return null;
        const local = resolveStreamerTabLocalLayout(
          "scratch",
          streamerState,
          localTabLayouts,
        );
        return {
          tabKey: "scratch",
          tabLabel: "Scratch Mix",
          slots: (streamerState.activeSlots ?? [])
            .filter((sl) => streamById.has(sl.streamId))
            .map((sl) =>
              resolveStreamerLocalSlotAudio("scratch", sl, localAudioPrefs),
            ),
          viewMode: local.viewMode,
          layoutMode: local.layoutMode,
          customCols: local.customCols,
          sizingMode: local.sizingMode,
          playerMode: local.playerMode,
        };
      }
      const preset = presetById.get(tabKey);
      if (!preset) return null;
      const local = resolveStreamerTabLocalLayout(
        preset.id,
        preset,
        localTabLayouts,
      );
      const rawSlots =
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
      return {
        tabKey: preset.id,
        tabLabel: preset.name,
        slots: rawSlots
          .filter((sl) => streamById.has(sl.streamId))
          .map((sl) =>
            resolveStreamerLocalSlotAudio(preset.id, sl, localAudioPrefs),
          ),
        viewMode: local.viewMode,
        layoutMode: local.layoutMode,
        customCols: local.customCols,
        sizingMode: local.sizingMode,
        playerMode: local.playerMode,
      };
    },
    [
      scratchTabOpen,
      streamerState,
      localTabLayouts,
      localAudioPrefs,
      presetById,
      streamById,
    ],
  );

  const activeTabDescriptor = useMemo<TabCanvasDescriptor | null>(
    () => (activeTabKey ? buildTabDescriptor(activeTabKey) : null),
    [activeTabKey, buildTabDescriptor],
  );

  const activePreset =
    activeTabKey && activeTabKey !== "scratch"
      ? presetById.get(activeTabKey) ?? null
      : null;

  const activeTabSlots = activeTabDescriptor?.slots ?? [];
  const activeTabStreamIdSet = useMemo(
    () => new Set(activeTabSlots.map((sl) => sl.streamId)),
    [activeTabSlots],
  );
  const activeTabStreams = useMemo(
    () =>
      activeTabSlots
        .map((sl) => streamById.get(sl.streamId))
        .filter((s): s is StreamItem => Boolean(s)),
    [activeTabSlots, streamById],
  );

  // Per-tab runtime playback tracking + imperative controller registry
  const [tabRuntimeMap, setTabRuntimeMap] = useState<
    Record<string, TabRuntimeSummary>
  >({});
  const tabControllersRef = useRef<Record<string, TabPlaybackController>>({});

  const handleRuntimeChange = useCallback(
    (tabKey: string, summary: TabRuntimeSummary) => {
      setTabRuntimeMap((prev) => {
        const cur = prev[tabKey];
        if (
          cur &&
          cur.tabLabel === summary.tabLabel &&
          cur.activeCount === summary.activeCount &&
          cur.playingCount === summary.playingCount &&
          cur.isPlaying === summary.isPlaying &&
          cur.isAllPaused === summary.isAllPaused &&
          cur.allActiveMuted === summary.allActiveMuted &&
          cur.primaryTitle === summary.primaryTitle &&
          cur.primarySubtitle === summary.primarySubtitle
        ) {
          return prev;
        }
        return { ...prev, [tabKey]: summary };
      });
    },
    [],
  );

  const handleRegisterController = useCallback(
    (tabKey: string, controller: TabPlaybackController | null) => {
      if (controller) {
        tabControllersRef.current[tabKey] = controller;
      } else {
        delete tabControllersRef.current[tabKey];
      }
    },
    [],
  );

  // Mounted tab keys (Lazy-mount on visit + LRU cache capped at 6 tabs):
  // 1) Active tab (if non-null)
  // 2) Any INACTIVE open tab that currently has at least 1 stream playing (audio never drops)
  // 3) Up to MAX_MOUNTED_STREAMER_TABS (6) recently visited open tabs (so switching tabs avoids refetching)
  const openTabKeySet = useMemo(() => {
    const set = new Set<string>(
      openPresetIds.filter((id) => presetById.has(id)),
    );
    if (scratchTabOpen) set.add("scratch");
    return set;
  }, [openPresetIds, presetById, scratchTabOpen]);

  const [lruTabKeys, setLruTabKeys] = useState<string[]>(() =>
    activeTabKey && openTabKeySet.has(activeTabKey) ? [activeTabKey] : [],
  );

  useEffect(() => {
    if (isAndroidApp) {
      setLruTabKeys((prev) => (prev.length === 0 ? prev : []));
      return;
    }
    setLruTabKeys((prev) => {
      const next: string[] = [];
      const seen = new Set<string>();
      const pushUnique = (k: string | null) => {
        if (!k || seen.has(k) || !openTabKeySet.has(k)) return;
        seen.add(k);
        next.push(k);
      };

      if (activeTabKey) pushUnique(activeTabKey);

      for (const k of prev) {
        if ((tabRuntimeMap[k]?.playingCount ?? 0) > 0) {
          pushUnique(k);
        }
      }
      for (const k of openTabKeySet) {
        if ((tabRuntimeMap[k]?.playingCount ?? 0) > 0) {
          pushUnique(k);
        }
      }

      for (const k of prev) {
        if (next.length >= MAX_MOUNTED_STREAMER_TABS) break;
        pushUnique(k);
      }

      if (
        next.length === prev.length &&
        next.every((k, idx) => k === prev[idx])
      ) {
        return prev;
      }
      return next;
    });
  }, [isAndroidApp, activeTabKey, openTabKeySet, tabRuntimeMap]);

  const mountedTabDescriptors = useMemo(() => {
    const keys: string[] = [];
    const seen = new Set<string>();
    const addKey = (k: string | null) => {
      if (!k || seen.has(k) || !openTabKeySet.has(k)) return;
      seen.add(k);
      keys.push(k);
    };

    if (activeTabKey) addKey(activeTabKey);
    for (const k of openTabKeySet) {
      if (k !== activeTabKey && (tabRuntimeMap[k]?.playingCount ?? 0) > 0) {
        addKey(k);
      }
    }
    if (!isAndroidApp) {
      for (const k of lruTabKeys) {
        if (keys.length >= MAX_MOUNTED_STREAMER_TABS) break;
        addKey(k);
      }
    }

    // Sort deterministically by tabKey so switching between already-mounted tabs
    // never reorders DOM nodes or forces YouTube iframes to reload.
    keys.sort((a, b) => a.localeCompare(b));

    return keys
      .map((k) => buildTabDescriptor(k))
      .filter((d): d is TabCanvasDescriptor => Boolean(d));
  }, [
    isAndroidApp,
    activeTabKey,
    openTabKeySet,
    tabRuntimeMap,
    lruTabKeys,
    buildTabDescriptor,
  ]);

  const mountedKeySet = useMemo(
    () => new Set(mountedTabDescriptors.map((d) => d.tabKey)),
    [mountedTabDescriptors],
  );

  // Prune stale runtime entries for unmounted/closed tabs
  useEffect(() => {
    setTabRuntimeMap((prev) => {
      let changed = false;
      const next: Record<string, TabRuntimeSummary> = {};
      for (const [key, val] of Object.entries(prev)) {
        if (mountedKeySet.has(key)) {
          next[key] = val;
        } else {
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [mountedKeySet]);

  const playingCountByTab = useMemo(() => {
    const map: Record<string, number> = {};
    for (const [key, val] of Object.entries(tabRuntimeMap)) {
      if (val.playingCount > 0) {
        map[key] = val.playingCount;
      }
    }
    return map;
  }, [tabRuntimeMap]);

  // Global Sleep Timer (fades & pauses all playing/mounted tabs)
  const [sleepRemainingSeconds, setSleepRemainingSeconds] = useState<
    number | null
  >(null);

  const sleepFadeMultiplier = useMemo(() => {
    if (sleepRemainingSeconds === null || sleepRemainingSeconds > 15) return 1;
    return Math.max(0, sleepRemainingSeconds / 15);
  }, [sleepRemainingSeconds]);

  const activeRuntime = activeTabKey ? tabRuntimeMap[activeTabKey] : undefined;

  const aggregatedPlayback = useMemo(() => {
    const mountedRuntimes = Object.values(tabRuntimeMap);
    const totalPlayingCount = mountedRuntimes.reduce(
      (sum, r) => sum + r.playingCount,
      0,
    );
    const playingTabs = mountedRuntimes.filter((r) => r.playingCount > 0);
    const anyPlaying = totalPlayingCount > 0;
    const activeIsMuted = activeRuntime ? activeRuntime.allActiveMuted : false;
    const allPlayingMuted =
      playingTabs.length > 0 && playingTabs.every((r) => r.allActiveMuted);

    const primaryTab =
      (activeRuntime && activeRuntime.playingCount > 0 ? activeRuntime : null) ||
      playingTabs[0] ||
      activeRuntime;

    return {
      activeCount: activeTabSlots.length,
      playingCount: totalPlayingCount,
      isPlaying: anyPlaying,
      isAllPaused:
        !anyPlaying &&
        (activeRuntime?.isAllPaused ?? false) &&
        activeTabSlots.length > 0,
      isViewMuted:
        activeTabSlots.length > 0 ? activeIsMuted : allPlayingMuted,
      primaryTitle: primaryTab?.primaryTitle || "Kanso Streamer",
      primarySubtitle: primaryTab?.primarySubtitle || "Paused",
    };
  }, [tabRuntimeMap, activeRuntime, activeTabSlots.length]);

  const prevSummaryRef = useRef<StreamerPlaybackSummary | null>(null);
  const hasSyncedAndroidRef = useRef(false);
  const bannerDismissedRef = useRef(false);
  const sleepDeadlineMsRef = useRef<number | null>(null);

  // Sync Sleep Timer with native Android foreground service so countdown persists reliably while screen-off
  useEffect(() => {
    if (!isAndroidApp) return;
    return subscribeNativeSleepTimer((ev) => {
      if (ev.source !== "streamer") return;
      if (ev.ended) {
        sleepDeadlineMsRef.current = null;
        for (const ctrl of Object.values(tabControllersRef.current)) {
          ctrl.pauseAll(true);
        }
        setSleepRemainingSeconds(null);
        pushToast("Sleep timer ended — streams paused");
      } else if (ev.active) {
        sleepDeadlineMsRef.current = Date.now() + ev.remainingSeconds * 1000;
        setSleepRemainingSeconds(ev.remainingSeconds);
      } else {
        sleepDeadlineMsRef.current = null;
        setSleepRemainingSeconds(null);
      }
    });
  }, [isAndroidApp, pushToast]);

  // Immediately reconcile remaining Sleep Timer seconds when unlocking Android screen
  useEffect(() => {
    if (!isAndroidApp || isAndroidBackgrounded) return;
    if (sleepDeadlineMsRef.current !== null) {
      const rem = Math.max(
        0,
        Math.ceil((sleepDeadlineMsRef.current - Date.now()) / 1000),
      );
      setSleepRemainingSeconds(rem);
    }
  }, [isAndroidApp, isAndroidBackgrounded]);

  // Sleep Timer countdown & pause all mounted tabs when done (paused in JS while Android screen-off)
  useEffect(() => {
    if (sleepRemainingSeconds === null) return;
    if (sleepRemainingSeconds <= 0) {
      sleepDeadlineMsRef.current = null;
      for (const ctrl of Object.values(tabControllersRef.current)) {
        ctrl.pauseAll(true);
      }
      setSleepRemainingSeconds(null);
      if (isAndroidApp) {
        void cancelNativeSleepTimer();
      }
      pushToast("Sleep timer ended — streams paused");
      return;
    }

    if (isAndroidApp && isAndroidBackgrounded) {
      return;
    }

    const timer = window.setTimeout(() => {
      setSleepRemainingSeconds((prev) =>
        prev === null ? null : Math.max(0, prev - 1),
      );
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [sleepRemainingSeconds, isAndroidApp, isAndroidBackgrounded, pushToast]);

  // Global / Shell actions covering active & background-playing tabs
  const globalPauseAll = useCallback(
    (silentToast = false, stopSleep = false, suppressBanner = false) => {
      if (suppressBanner) {
        bannerDismissedRef.current = true;
        hasSyncedAndroidRef.current = false;
      }
      for (const ctrl of Object.values(tabControllersRef.current)) {
        ctrl.pauseAll(true);
      }
      if (stopSleep) {
        sleepDeadlineMsRef.current = null;
        setSleepRemainingSeconds(null);
        if (isAndroidApp) void cancelNativeSleepTimer();
      }
      if (suppressBanner && isAndroidCapacitor()) {
        void syncAndroidBackgroundAudio({
          source: "streamer",
          playing: false,
          keepServiceAlive: false,
          showTrackControls: false,
        });
      }
      if (!silentToast) pushToast("Paused streams");
    },
    [isAndroidApp, pushToast],
  );

  const globalTogglePauseAll = useCallback(
    (silentToast = false) => {
      if (aggregatedPlayback.isPlaying) {
        globalPauseAll(silentToast, false, false);
        return;
      }
      if (activeTabKey && tabControllersRef.current[activeTabKey]) {
        bannerDismissedRef.current = false;
        tabControllersRef.current[activeTabKey].resumeAll(silentToast);
      }
    },
    [aggregatedPlayback.isPlaying, activeTabKey, globalPauseAll],
  );

  const globalToggleMute = useCallback(
    (silentToast = false) => {
      if (
        !aggregatedPlayback.isViewMuted &&
        aggregatedPlayback.playingCount > 0
      ) {
        for (const ctrl of Object.values(tabControllersRef.current)) {
          ctrl.muteAll();
        }
        if (!silentToast) pushToast("Muted active streams");
        return;
      }
      if (activeTabKey && tabControllersRef.current[activeTabKey]) {
        tabControllersRef.current[activeTabKey].toggleMuteAll(silentToast);
      }
    },
    [
      aggregatedPlayback.isViewMuted,
      aggregatedPlayback.playingCount,
      activeTabKey,
      pushToast,
    ],
  );

  const globalStopAll = useCallback(
    (silentToast = false) => {
      bannerDismissedRef.current = true;
      hasSyncedAndroidRef.current = false;
      sleepDeadlineMsRef.current = null;
      setSleepRemainingSeconds(null);
      for (const ctrl of Object.values(tabControllersRef.current)) {
        ctrl.stopAll(true);
      }
      if (isAndroidCapacitor()) {
        void cancelNativeSleepTimer();
        void syncAndroidBackgroundAudio({
          source: "streamer",
          playing: false,
          keepServiceAlive: false,
          showTrackControls: false,
        });
      }
      if (!silentToast) pushToast("Stopped and reset streams");
    },
    [pushToast],
  );

  // Sync Android Foreground MediaPlayback Service
  useEffect(() => {
    if (!isAndroidCapacitor()) return;
    if (aggregatedPlayback.activeCount === 0 && !aggregatedPlayback.isPlaying) {
      bannerDismissedRef.current = false;
      if (hasSyncedAndroidRef.current) {
        hasSyncedAndroidRef.current = false;
        void syncAndroidBackgroundAudio({
          source: "streamer",
          playing: false,
          keepServiceAlive: false,
          showTrackControls: false,
        });
      }
      return;
    }

    if (aggregatedPlayback.isPlaying) {
      bannerDismissedRef.current = false;
      hasSyncedAndroidRef.current = true;
    }

    if (
      aggregatedPlayback.isPlaying ||
      (hasSyncedAndroidRef.current && !bannerDismissedRef.current)
    ) {
      void syncAndroidBackgroundAudio({
        source: "streamer",
        playing: aggregatedPlayback.isPlaying,
        title: aggregatedPlayback.primaryTitle || "Kanso Streamer",
        subtitle: aggregatedPlayback.isPlaying
          ? aggregatedPlayback.primarySubtitle || "Playing in background"
          : "Paused",
        keepServiceAlive: true,
        showTrackControls: false,
      });
    }
  }, [
    aggregatedPlayback.activeCount,
    aggregatedPlayback.isPlaying,
    aggregatedPlayback.primaryTitle,
    aggregatedPlayback.primarySubtitle,
  ]);

  useEffect(() => {
    return () => {
      if (isAndroidCapacitor() && hasSyncedAndroidRef.current) {
        hasSyncedAndroidRef.current = false;
        void syncAndroidBackgroundAudio({
          source: "streamer",
          playing: false,
          keepServiceAlive: false,
        });
      }
    };
  }, []);

  useEffect(() => {
    if (!onPlaybackStateChange) return;
    const next: StreamerPlaybackSummary = {
      activeCount: aggregatedPlayback.activeCount,
      playingCount: aggregatedPlayback.playingCount,
      isPlaying: aggregatedPlayback.isPlaying,
      isViewMuted: aggregatedPlayback.isViewMuted,
      isAllPaused: aggregatedPlayback.isAllPaused,
      primaryTitle: aggregatedPlayback.primaryTitle,
      primarySubtitle: aggregatedPlayback.primarySubtitle,
    };
    const prev = prevSummaryRef.current;
    if (
      prev &&
      prev.activeCount === next.activeCount &&
      prev.playingCount === next.playingCount &&
      prev.isPlaying === next.isPlaying &&
      prev.isViewMuted === next.isViewMuted &&
      prev.isAllPaused === next.isAllPaused &&
      prev.primaryTitle === next.primaryTitle &&
      prev.primarySubtitle === next.primarySubtitle
    ) {
      return;
    }
    prevSummaryRef.current = next;
    onPlaybackStateChange(next);
  }, [aggregatedPlayback, onPlaybackStateChange]);

  // Handle Android media notification Play / Pause / Stop / Dismiss buttons
  useEffect(() => {
    if (!isAndroidCapacitor()) return;
    return subscribeAndroidMediaControls((action, source) => {
      if (source && source !== "streamer") return;
      if (action === "play") {
        if (activeTabKey && tabControllersRef.current[activeTabKey]) {
          bannerDismissedRef.current = false;
          tabControllersRef.current[activeTabKey].resumeAll(true);
        }
      } else if (action === "pause") {
        globalPauseAll(true, false, false);
      } else if (action === "stop" || action === "dismiss") {
        globalPauseAll(true, action === "stop", true);
      }
    });
  }, [activeTabKey, globalPauseAll]);

  // Expose imperative controls for KansoShell
  useImperativeHandle(
    ref,
    () => ({
      toggleViewMute: () => globalToggleMute(true),
      togglePauseAll: () => globalTogglePauseAll(true),
      stopAll: () => globalStopAll(false),
    }),
    [globalToggleMute, globalTogglePauseAll, globalStopAll],
  );

  // Quick-Add URL handler (YouTube or Odysee; adds to Vault + active tab)
  const handleQuickAddUrl = useCallback(
    async (rawUrl: string): Promise<boolean> => {
      const parsed = parseStreamUrl(rawUrl);
      if (!parsed) {
        pushToast("Enter a valid YouTube or Odysee URL", "error");
        return false;
      }

      const existing = streams.find(
        (s) =>
          s.videoId === parsed.videoId ||
          getStreamWatchUrl(s).toLowerCase() ===
            parsed.normalizedUrl.toLowerCase(),
      );
      if (existing) {
        addStreamSlot(existing.id, undefined, activeTabKey);
        pushToast(
          `Added "${existing.customLabel || existing.title}" to active tab`,
          "success",
        );
        return true;
      }

      const meta = await fetchStreamMetadata(rawUrl);
      const duplicateByCanonical =
        meta?.normalizedUrl &&
        streams.find(
          (s) =>
            getStreamWatchUrl(s).toLowerCase() ===
            meta.normalizedUrl.toLowerCase(),
        );
      if (duplicateByCanonical) {
        addStreamSlot(duplicateByCanonical.id, undefined, activeTabKey);
        pushToast(
          `Added "${duplicateByCanonical.customLabel || duplicateByCanonical.title}" to active tab`,
          "success",
        );
        return true;
      }

      const fallbackTitle =
        parsed.platform === "odysee"
          ? "Odysee Stream"
          : `YouTube Stream (${parsed.videoId})`;

      addStream(
        {
          url: meta?.normalizedUrl || parsed.normalizedUrl,
          videoId: meta?.videoId || parsed.videoId,
          sourcePlatform: parsed.platform,
          streamMediaUrl: meta?.streamMediaUrl,
          embedUrl: meta?.embedUrl || parsed.embedUrl,
          title: meta?.title || fallbackTitle,
          channel: meta?.channel || "",
          customLabel: "",
          thumbnailUrl: meta?.thumbnailUrl || parsed.thumbnailUrl,
          category: "Subliminals",
          tags: [],
          favorite: false,
          notes: "",
          affirmations: "",
          folderIds: [],
          rating: 0,
          listenCount: 1,
          lastListenedAt: new Date().toISOString(),
        },
        true,
      );
      return true;
    },
    [streams, activeTabKey, addStreamSlot, addStream, pushToast],
  );

  const handleToggleSidebar = useCallback(() => {
    if (isLargeViewport) {
      setDesktopSidebarOpen((prev) => {
        const next = !prev;
        setStreamerLocalSidebarOpen(next);
        return next;
      });
    } else {
      setMobileSidebarOpen((prev) => !prev);
    }
  }, [isLargeViewport]);

  const handleSidebarStackStream = useCallback(
    (streamId: string) => {
      const stream = streamById.get(streamId);
      const alreadyIn = activeTabStreamIdSet.has(streamId);
      addStreamSlot(streamId, undefined, activeTabKey);
      if (stream) {
        pushToast(
          alreadyIn
            ? `Added layer: "${stream.customLabel || stream.title}"`
            : `Added "${stream.customLabel || stream.title}"`,
          "success",
        );
      }
    },
    [streamById, activeTabStreamIdSet, activeTabKey, addStreamSlot, pushToast],
  );

  const handleVaultLoadStreams = useCallback(
    (
      streamIds: string[],
      mode: "replace" | "append" = "replace",
      label?: string,
    ) => {
      loadStreamsToGrid(streamIds, mode, label);
      if (mode === "replace") {
        setSubView("grid");
      }
    },
    [loadStreamsToGrid],
  );

  const handleDuplicateAsNewTab = useCallback(
    (tabKey: string) => {
      if (tabKey === "scratch") {
        createNewStreamPlaylistTab({
          name: "Scratch Mix",
          fromScratch: true,
        });
        pushToast("Opened Scratch Mix as new playlist tab", "success");
        return;
      }
      const source = presetById.get(tabKey);
      if (!source) return;
      const created = createNewStreamPlaylistTab({
        name: `${source.name} (Copy)`,
        folderId: source.folderId ?? null,
      });
      const rawSourceSlots: StackSlot[] =
        Array.isArray(source.slots) && source.slots.length > 0
          ? source.slots
          : source.streamIds.map((sid, idx) => ({
              slotId: `${source.id}-s-${idx}`,
              streamId: sid,
              volume: 100,
              muted: false,
              loopMode: "infinite" as const,
              loopCount: 1,
            }));
      const sourceSlots = rawSourceSlots.map((sl) =>
        resolveStreamerLocalSlotAudio(source.id, sl, localAudioPrefs),
      );
      for (const sl of sourceSlots) {
        addStreamSlot(
          sl.streamId,
          {
            volume: sl.volume,
            muted: sl.muted,
            loopMode: sl.loopMode,
            loopCount: sl.loopCount,
            playbackRate: sl.playbackRate,
          },
          created.id,
        );
      }
      const sourceLocal = resolveStreamerTabLocalLayout(
        source.id,
        source,
        localTabLayouts,
      );
      updateActiveTabSettings(sourceLocal, created.id);
      pushToast(`Opened copy "${created.name}" as new tab`, "success");
    },
    [
      presetById,
      localTabLayouts,
      localAudioPrefs,
      createNewStreamPlaylistTab,
      addStreamSlot,
      updateActiveTabSettings,
      pushToast,
    ],
  );

  const handleStartSleepTimer = useCallback(
    (minutes: number) => {
      const safeMins = Math.max(1, Math.min(480, Math.round(minutes)));
      const totalSeconds = safeMins * 60;
      sleepDeadlineMsRef.current = Date.now() + totalSeconds * 1000;
      setSleepRemainingSeconds(totalSeconds);
      if (isAndroidApp) {
        void setNativeSleepTimer({
          durationSeconds: totalSeconds,
          source: "streamer",
          title: aggregatedPlayback.primaryTitle || "Kanso Streamer",
        });
      }
      pushToast(`Sleep timer set for ${safeMins}m (with fade-out)`, "success");
    },
    [isAndroidApp, aggregatedPlayback.primaryTitle, pushToast],
  );

  const handleCancelSleepTimer = useCallback(() => {
    sleepDeadlineMsRef.current = null;
    setSleepRemainingSeconds(null);
    if (isAndroidApp) {
      void cancelNativeSleepTimer();
    }
    pushToast("Sleep timer cancelled");
  }, [isAndroidApp, pushToast]);

  // Active tab transport bar props
  const activeTabIsPlaying = (activeRuntime?.playingCount ?? 0) > 0;
  const activeTabIsAllPaused = activeRuntime?.isAllPaused ?? false;
  const activeTabAllMuted = activeRuntime?.allActiveMuted ?? false;

  return (
    <div className="flex flex-col h-full flex-1 min-h-0 lg:h-dvh lg:min-h-[520px] overflow-hidden overscroll-none">
      {/* Bar 1: Top Header */}
      <StreamerTopBar
        subView={subView}
        onChangeSubView={setSubView}
        activeCount={activeTabSlots.length}
        vaultCount={streams.length}
        onQuickAddUrl={handleQuickAddUrl}
      />

      {/* Bar 2: Transport / Controller Bar (shown in Streamer subview; holds ONLY sidebar toggle) */}
      {subView === "grid" && (
        <StreamerTransportBar
          stackedCount={activeTabSlots.length}
          hasActiveTab={activeTabKey !== null}
          isPlaylistTab={Boolean(activePreset)}
          isPlaying={activeTabIsPlaying}
          isAllPaused={activeTabIsAllPaused}
          allActiveMuted={activeTabAllMuted}
          masterVolume={masterVolume}
          sleepRemainingSeconds={sleepRemainingSeconds}
          viewMode={activeTabDescriptor?.viewMode || "grid"}
          onChangeViewMode={(mode) =>
            updateActiveTabSettings({ viewMode: mode }, activeTabKey)
          }
          playerMode={activeTabDescriptor?.playerMode || "clean"}
          onChangePlayerMode={(mode) =>
            updateActiveTabSettings({ playerMode: mode }, activeTabKey)
          }
          layoutMode={activeTabDescriptor?.layoutMode || "auto"}
          onChangeLayoutMode={(mode) =>
            updateActiveTabSettings({ layoutMode: mode }, activeTabKey)
          }
          sizingMode={activeTabDescriptor?.sizingMode || "fit"}
          onChangeSizingMode={(mode) =>
            updateActiveTabSettings({ sizingMode: mode }, activeTabKey)
          }
          sidebarOpen={isLargeViewport ? desktopSidebarOpen : mobileSidebarOpen}
          onToggleSidebar={handleToggleSidebar}
          onTogglePlayPauseAll={() => {
            if (activeTabKey && tabControllersRef.current[activeTabKey]) {
              bannerDismissedRef.current = false;
              tabControllersRef.current[activeTabKey].togglePauseAll(false);
            }
          }}
          onToggleMuteAll={() => {
            if (activeTabKey && tabControllersRef.current[activeTabKey]) {
              tabControllersRef.current[activeTabKey].toggleMuteAll(false);
            }
          }}
          onSyncAll={() => {
            if (activeTabKey && tabControllersRef.current[activeTabKey]) {
              tabControllersRef.current[activeTabKey].syncAll();
            }
          }}
          onChangeMasterVolume={(vol) =>
            updateStreamerState({
              masterVolume: Math.max(0, Math.min(100, vol)),
            })
          }
          onQuietLayer={() => {
            updateAllStreamSlots(
              (sl) => ({ ...sl, volume: 20, muted: false }),
              activeTabKey,
            );
            pushToast("Quiet Layer set (20% bed)", "success");
          }}
          onBalanceAll={() => {
            updateAllStreamSlots(
              (sl) => ({ ...sl, volume: 50, muted: false }),
              activeTabKey,
            );
            pushToast("Balanced all layers to 50%", "success");
          }}
          onStartSleepTimer={handleStartSleepTimer}
          onCancelSleepTimer={handleCancelSleepTimer}
          playlistFolders={streamPlaylistFolders}
          defaultFolderId={activePreset?.folderId ?? null}
          onSaveStack={(name, folderId) => saveStreamPreset(name, folderId)}
          onClearStack={() => clearStreamSlots(activeTabKey)}
          lowPowerActive={effectiveLowPower}
          autoLowPowerActive={autoLowPowerActive}
          onToggleLowPower={() =>
            updatePowerPrefs({ manualLowPower: !powerPrefs.manualLowPower })
          }
        />
      )}

      {/* Main Studio Body below TopBar + TransportBar */}
      <div className="relative flex-1 min-h-0 flex overflow-hidden">
        {/* Left Sidebar (Desktop resizable + Tablet modal drawer + Phone bottom sheet; hidden in Vault subview) */}
        {subView === "grid" && (
          <StreamerLeftSidebar
            sidebarWidth={sidebarWidth}
            isCollapsedDesktop={!desktopSidebarOpen}
            mobileOpen={isActiveView && !isLargeViewport && mobileSidebarOpen}
            onCloseMobile={() => setMobileSidebarOpen(false)}
            onSidebarWidthChange={handleSidebarWidthChange}
            streams={streams}
            vaultFolders={streamFolders}
            presets={streamPresets}
            playlistFolders={streamPlaylistFolders}
            openPresetIds={openPresetIds}
            scratchTabOpen={scratchTabOpen}
            activeTabKey={activeTabKey}
            activeStreamIdSet={activeTabStreamIdSet}
            playingCountByTab={playingCountByTab}
            onOpenPlaylistTab={(presetId) => {
              openStreamPlaylistTab(presetId);
            }}
            onOpenScratchMixTab={() => {
              openScratchMixTab();
            }}
            onCreatePlaylistTab={(folderId) => {
              createNewStreamPlaylistTab({ folderId: folderId ?? null });
            }}
            onLayerPreset={(presetId) => {
              loadStreamPreset(presetId, "append");
            }}
            onCloseTab={closeStreamTab}
            onCloseAllTabs={closeAllStreamTabs}
            onUpdatePreset={updateStreamPreset}
            onMovePlaylistToFolder={moveStreamPlaylistToFolder}
            onReorderPlaylists={reorderStreamPlaylistRow}
            onDeletePreset={deleteStreamPreset}
            onAddPlaylistFolder={addStreamPlaylistFolder}
            onUpdatePlaylistFolder={updateStreamPlaylistFolder}
            onReorderPlaylistFolders={reorderStreamPlaylistFolders}
            onDeletePlaylistFolder={deleteStreamPlaylistFolder}
            onStackStream={handleSidebarStackStream}
            onEditStream={(streamId) => {
              setMobileSidebarOpen(false);
              setEditingStreamId(streamId);
            }}
            onDeleteStream={deleteStream}
            activeSlotDrag={activeSlotDrag}
            hoveredSlotDropTabKey={hoveredSlotTarget?.targetTabKey ?? null}
            onSlotDropHoverChange={handleSlotDropHoverChange}
            onDropStreamSlotToTab={handleDropStreamSlotToTab}
          />
        )}

        {/* Right Column: Horizontal Tab Strip + Mounted Tab Canvases (always mounted offscreen when Vault is open so audio NEVER stops) */}
        <div
          aria-hidden={subView !== "grid"}
          className={
            subView === "grid"
              ? "flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden"
              : "fixed -left-[9999px] top-0 w-[1024px] h-[600px] opacity-0 pointer-events-none select-none overflow-hidden"
          }
        >
          {/* Horizontal Playlist Tab Strip (directly below TransportBar; hidden in Vault) */}
          {subView === "grid" && (
            <StreamerTabStrip
              presets={streamPresets}
              openPresetIds={openPresetIds}
              scratchTabOpen={scratchTabOpen}
              activeTabKey={activeTabKey}
              scratchSlotsCount={(streamerState.activeSlots ?? []).length}
              playingCountByTab={playingCountByTab}
              activeSlotDrag={activeSlotDrag}
              hoveredSlotDropTabKey={hoveredSlotTarget?.targetTabKey ?? null}
              onSlotDropHoverChange={handleSlotDropHoverChange}
              onDropStreamSlotToTab={handleDropStreamSlotToTab}
              onSelectTab={(tabKey) => {
                if (tabKey === "scratch") openScratchMixTab();
                else openStreamPlaylistTab(tabKey);
              }}
              onCloseTab={closeStreamTab}
              onCloseOtherTabs={closeOtherStreamTabs}
              onCloseAllTabs={closeAllStreamTabs}
              onReorderTabs={reorderStreamTabs}
              onCreateNewTab={() => createNewStreamPlaylistTab()}
              onOpenScratchMix={openScratchMixTab}
              onTogglePinPreset={(presetId) => {
                const target = presetById.get(presetId);
                if (!target) return;
                updateStreamPreset(presetId, { pinned: !target.pinned });
              }}
              onRenamePreset={(presetId, name) =>
                updateStreamPreset(presetId, { name })
              }
              onDuplicateAsNewTab={handleDuplicateAsNewTab}
              onOpenPlaylistSheet={() => setMobileSidebarOpen(true)}
            />
          )}

          {/* Mounted Active & Background-Playing Tab Canvases */}
          <div className="relative flex-1 min-h-0 flex overflow-hidden">
            {mountedTabDescriptors.map((tab) => (
              <StreamerTabCanvas
                key={tab.tabKey}
                tabKey={tab.tabKey}
                tabLabel={tab.tabLabel}
                slots={tab.slots}
                viewMode={tab.viewMode}
                layoutMode={tab.layoutMode}
                customCols={tab.customCols}
                sizingMode={tab.sizingMode}
                playerMode={tab.playerMode}
                lowPowerMode={effectiveLowPower}
                isAndroidBackgrounded={isAndroidBackgrounded}
                throttleBackgroundUi={powerPrefs.throttleBackgroundUi}
                sleepTimerActive={sleepRemainingSeconds !== null}
                masterVolume={masterVolume}
                sleepFadeMultiplier={sleepFadeMultiplier}
                isVisible={
                  subView === "grid" && activeTabKey === tab.tabKey
                }
                isDesktopGridViewport={isDesktopGridViewport}
                streamById={streamById}
                firstSortedPlaylist={firstSortedPlaylist}
                onBrowseVault={() => setSubView("vault")}
                onLoadFirstPlaylist={(presetId) =>
                  openStreamPlaylistTab(presetId)
                }
                onUpdateSlot={(slotId, patch) =>
                  updateStreamSlot(slotId, patch, tab.tabKey)
                }
                onUpdateAllSlots={(updater) =>
                  updateAllStreamSlots(updater, tab.tabKey)
                }
                onRemoveSlot={(slotId) => removeStreamSlot(slotId, tab.tabKey)}
                onReorderSlots={(fromIdx, toIdx) =>
                  reorderActiveSlots(fromIdx, toIdx, tab.tabKey)
                }
                onNotify={pushToast}
                onRuntimeChange={handleRuntimeChange}
                onRegisterController={handleRegisterController}
                onQuickEditStream={(streamId) => setQuickEditStreamId(streamId)}
                onToggleFavoriteStream={(streamId) => {
                  const target = streamById.get(streamId);
                  if (!target) return;
                  const nextFav = !target.favorite;
                  updateStream(streamId, { favorite: nextFav });
                  pushToast(
                    nextFav ? "Added to favorites" : "Removed from favorites",
                    "success",
                  );
                }}
                onChangeMasterVolume={(vol) =>
                  updateStreamerState({
                    masterVolume: Math.max(0, Math.min(100, vol)),
                  })
                }
                onQuietLayer={() => {
                  updateAllStreamSlots(
                    (sl) => ({ ...sl, volume: 20, muted: false }),
                    tab.tabKey,
                  );
                  pushToast("Quiet Layer set (20% bed)", "success");
                }}
                onBalanceAll={() => {
                  updateAllStreamSlots(
                    (sl) => ({ ...sl, volume: 50, muted: false }),
                    tab.tabKey,
                  );
                  pushToast("Balanced all layers to 50%", "success");
                }}
                onSlotDragStart={handleSlotDragStart}
                onSlotDragEnd={handleSlotDragEnd}
                onTouchSlotDragMove={handleTouchSlotDragMove}
                onTouchDropSlotToTab={(drag, targetTabKey) =>
                  handleDropStreamSlotToTab(drag, targetTabKey, "move")
                }
              />
            ))}

            {/* Empty State when ALL tabs are closed */}
            {subView === "grid" && activeTabKey === null && (
              <div
                className="flex-1 min-w-0 min-h-0 overflow-y-auto p-6 flex flex-col items-center justify-center text-center"
                style={{ backgroundColor: "var(--bg-canvas)" }}
              >
                <div className="max-w-md space-y-4">
                  <div
                    className="w-12 h-12 rounded-2xl border flex items-center justify-center mx-auto"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--accent)",
                    }}
                  >
                    <LayoutGrid className="w-5 h-5" />
                  </div>
                  <div className="space-y-1.5">
                    <h2 className="font-display text-base font-bold">
                      No playlist tab open
                    </h2>
                    <p
                      className="text-xs leading-relaxed"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      Open a saved playlist from the sidebar, create a new
                      playlist tab, or open a temporary Scratch Mix.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => setMobileSidebarOpen(true)}
                      className="md:hidden h-9 px-3.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-primary)",
                      }}
                    >
                      <Library className="w-3.5 h-3.5" />
                      <span>Browse Playlists</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => createNewStreamPlaylistTab()}
                      className="h-9 px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      style={{
                        backgroundColor: "var(--accent)",
                        color: "var(--accent-fg)",
                      }}
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>New Playlist Tab</span>
                    </button>
                    <button
                      type="button"
                      onClick={openScratchMixTab}
                      className="h-9 px-3.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-primary)",
                      }}
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                      <span>Open Scratch Mix</span>
                    </button>
                    {firstSortedPlaylist ? (
                      <button
                        type="button"
                        onClick={() =>
                          openStreamPlaylistTab(firstSortedPlaylist.id)
                        }
                        className="h-9 px-3.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                        style={{
                          backgroundColor: "var(--bg-surface)",
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-primary)",
                        }}
                      >
                        <Bookmark className="w-3.5 h-3.5" />
                        <span>Open {firstSortedPlaylist.name}</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setSubView("vault")}
                        className="h-9 px-3.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                        style={{
                          backgroundColor: "var(--bg-surface)",
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-primary)",
                        }}
                      >
                        <FolderKanban className="w-3.5 h-3.5" />
                        <span>Browse Vault</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Full-Canvas Stream Vault Subview (tab strip & sidebar hidden) */}
        {subView === "vault" && (
          <StreamVaultView
            isActiveView={isActiveView}
            streams={streams}
            folders={streamFolders}
            activeStreams={activeTabStreams}
            activeIdSet={activeTabStreamIdSet}
            playingCount={aggregatedPlayback.playingCount}
            isAllPaused={aggregatedPlayback.isAllPaused}
            allActiveMuted={aggregatedPlayback.isViewMuted}
            onTogglePauseAll={() => globalTogglePauseAll(false)}
            onToggleViewMute={() => globalToggleMute(false)}
            onClearStack={() => clearStreamSlots(activeTabKey)}
            onBackToGrid={() => setSubView("grid")}
            onAddStream={(stream, addToGrid) => addStream(stream, addToGrid)}
            onUpdateStream={updateStream}
            onDeleteStream={deleteStream}
            onToggleStreamInGrid={toggleStreamInGrid}
            onStackStream={handleSidebarStackStream}
            onLoadStreamsToGrid={handleVaultLoadStreams}
            onReorderStreams={reorderVaultStreams}
            onIncrementListen={incrementStreamListen}
            onAddFolder={(name, parentId) =>
              addStreamFolder(name, parentId ?? null)
            }
            onRenameFolder={(id, name) => updateStreamFolder(id, { name })}
            onUpdateFolder={(id, patch) => updateStreamFolder(id, patch)}
            onReorderFolders={reorderStreamFolders}
            onDeleteFolder={deleteStreamFolder}
            topicIcons={streamTopicIcons}
            topicOrder={streamTopicOrder}
            onSetTopicIcon={(topic, icon) => setStreamTopicIcon(topic, icon)}
            onRenameTopic={renameStreamTopic}
            onReorderTopics={reorderStreamTopics}
            onResetTopicOrder={resetStreamTopicOrder}
            channelConfigs={streamChannels}
            onUpdateChannelMeta={updateStreamChannelMeta}
            onReorderChannels={reorderStreamChannels}
            onRenameOrMergeChannels={renameOrMergeStreamChannels}
            onBatchUpdateChannels={batchUpdateStreamChannels}
            onDeleteChannels={deleteStreamChannels}
            onNotify={pushToast}
          />
        )}

        {/* Global Stream Details / Edit Drawer */}
        {editingStream && (
          <StreamEditorDrawer
            mode="edit"
            stream={editingStream}
            allStreams={streams}
            folders={streamFolders}
            inGrid={activeTabStreamIdSet.has(editingStream.id)}
            onClose={() => setEditingStreamId(null)}
            onCreate={(stream, addToGrid) => addStream(stream, addToGrid)}
            onUpdate={(id, updates) => {
              updateStream(id, updates);
            }}
            onDelete={(id) => {
              deleteStream(id);
              setEditingStreamId(null);
            }}
            onToggleInGrid={(id) => toggleStreamInGrid(id)}
            onAddFolder={(name, parentId) =>
              addStreamFolder(name, parentId ?? null)
            }
            onNotify={pushToast}
          />
        )}

        {/* Desktop Centered Quick-Edit Modal (triggered from card right-click context menu) */}
        {isDesktopGridViewport && quickEditStream && (
          <StreamQuickEditModal
            stream={quickEditStream}
            allStreams={streams}
            onClose={() => setQuickEditStreamId(null)}
            onSave={(id, patch) => {
              updateStream(id, patch);
              pushToast("Saved stream details", "success");
            }}
            onOpenFullDrawer={(id) => {
              setQuickEditStreamId(null);
              setEditingStreamId(id);
            }}
          />
        )}

        {/* Mini Drag Tooltip for Move / Hold Alt or Ctrl to Copy */}
        {activeSlotDrag &&
          slotDragPointer &&
          typeof document !== "undefined" &&
          createPortal(
            (() => {
              const vw =
                typeof window !== "undefined" ? window.innerWidth : 1024;
              const vh =
                typeof window !== "undefined" ? window.innerHeight : 768;
              const left = Math.max(8, Math.min(vw - 260, slotDragPointer.x + 14));
              const top =
                slotDragPointer.y + 44 > vh
                  ? Math.max(8, slotDragPointer.y - 30)
                  : Math.max(8, slotDragPointer.y + 18);
              const label = hoveredSlotTarget
                ? slotDragCopyMode
                  ? `Copy to "${hoveredSlotTarget.targetLabel}" (Alt/Ctrl)`
                  : `Move to "${hoveredSlotTarget.targetLabel}" · Hold Alt/Ctrl to copy`
                : slotDragCopyMode
                  ? "Copy mode (Alt/Ctrl)"
                  : "Move by default · Hold Alt or Ctrl to copy";
              return (
                <div
                  aria-hidden="true"
                  className="fixed z-[120] pointer-events-none select-none max-w-[250px] truncate px-2 py-1 rounded-md border text-[11px] font-medium leading-tight shadow-md"
                  style={{
                    left,
                    top,
                    backgroundColor: "var(--bg-elevated)",
                    borderColor:
                      hoveredSlotTarget || slotDragCopyMode
                        ? "var(--accent)"
                        : "var(--border-strong)",
                    color:
                      hoveredSlotTarget || slotDragCopyMode
                        ? "var(--accent)"
                        : "var(--text-secondary)",
                    boxShadow: "var(--shadow-popover)",
                  }}
                >
                  {label}
                </div>
              );
            })(),
            document.body,
          )}
      </div>
    </div>
  );
});

StreamerView.displayName = "StreamerView";
