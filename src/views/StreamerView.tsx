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
  Headphones,
  LayoutGrid,
  Library,
  Link2,
  MonitorPlay,
  Pin,
  Plus,
  SlidersHorizontal,
} from "lucide-react";
import { AudioArtwork } from "../components/audio/AudioArtwork";
import { StreamItemQuickEditModal } from "../components/streamer/StreamItemQuickEditModal";
import { StreamQuickEditModal } from "../components/streamer/StreamQuickEditModal";
import {
  DEFAULT_STREAMER_SIDEBAR_WIDTH,
  MAX_STREAMER_SIDEBAR_WIDTH,
  MIN_STREAMER_SIDEBAR_WIDTH,
  StreamerLeftSidebar,
} from "../components/streamer/StreamerLeftSidebar";
import { StreamerAddSourceModal } from "../components/streamer/StreamerAddSourceModal";
import { StreamerAudioPickerModal } from "../components/streamer/StreamerAudioPickerModal";
import {
  StreamerTabCanvas,
  TabPlaybackController,
  TabRuntimeSummary,
} from "../components/streamer/StreamerTabCanvas";
import { StreamerTabStrip } from "../components/streamer/StreamerTabStrip";
import { StreamerMobileTabSwitcher } from "../components/streamer/StreamerMobileTabSwitcher";
import {
  StreamerSubView,
  StreamerTopBar,
} from "../components/streamer/StreamerTopBar";
import { StreamerTransportBar } from "../components/streamer/StreamerTransportBar";
import { StreamQueueDrawer } from "../components/streamer/StreamQueueDrawer";
import {
  NestedPlaylistDropModal,
  SaveQueueAsPlaylistModal,
  UnwrapSingleItemQueueModal,
} from "../components/streamer/StreamQueueModals";
import { pruneOrphanedStreamThumbs } from "../utils/streamThumbCache";
import { StreamHistoryView } from "../components/streamer/StreamHistoryView";
import { StreamVaultView } from "../components/streamer/StreamVaultView";
import { useAudioSync } from "../context/AudioSyncContext";
import { useWorkspace } from "../context/WorkspaceContext";
import { AUDIO_ACCEPT_STRING } from "../lib/audioFormatters";
import {
  detectAudioFormat,
  extractAudioMetadataFromAndroidUri,
  extractAudioMetadataFromBuffer,
} from "../lib/audioMetadata";
import { audioDb } from "../lib/db";
import {
  consumePendingDomainJump,
  DOMAIN_JUMP_EVENT,
  type DomainJumpPayload,
} from "../lib/crossViewBacklinks";
import {
  StackSlot,
  StreamGridDensity,
  StreamItem,
  StreamLayoutMode,
  StreamMobileGridCols,
  StreamPreset,
  StreamSizingMode,
  StreamViewMode,
} from "../types";
import type { AudioTrackRecord } from "../types/audio";
import {
  cancelNativeSleepTimer,
  isAndroidCapacitor,
  pickAndroidAudioDocuments,
  setNativeSleepTimer,
  subscribeAndroidMediaControls,
  subscribeNativeSleepTimer,
  syncAndroidBackgroundAudio,
  useAndroidBackgroundState,
  useAndroidPowerPrefs,
} from "../utils/androidSaf";
import { BACK_PRIORITY, useBackHandler } from "../utils/androidBackNav";
import {
  buildAudioDownloadTargetForStream,
  findMatchedAudioTrack,
  getAvailableAudioTrackIds,
  isAudioStreamItem,
} from "../utils/streamerAudio";
import {
  loadStreamerLocalTabLayouts,
  loadStreamerMaxMountedTabsMobile,
  loadStreamerQueueCoverLimit,
  resolveStreamerTabLocalLayout,
  seedStreamerLocalTabLayouts,
  setStreamerMaxMountedTabsMobile,
  setStreamerQueueCoverLimit,
  setStreamerTabLocalLayout,
  STREAMER_LOCAL_LAYOUTS_EVENT,
  type QueueCoverLimit,
  type StreamerLocalTabLayout,
  type StreamSortMode,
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
  clampQueueIndex,
  extractPresetNestedStrategy,
  getPresetRawSlots,
  getQueueDisplayTitle,
  getSlotQueueStreamIds,
  isQueueSlot,
  makeQueueSlotId,
  presetContainsQueueSlots,
  unwrapQueueSlot,
} from "../utils/streamerQueue";
import {
  fetchYouTubeMetadata,
  getYouTubeWatchUrl,
  parseBatchYouTubeUrls,
} from "../utils/youtube";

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
  gridDensity: StreamGridDensity;
  mobileGridCols: StreamMobileGridCols;
  layoutMode: StreamLayoutMode;
  customCols: number;
  sizingMode: StreamSizingMode;
  playerMode: "clean" | "native";
  sortMode: StreamSortMode;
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
    replaceTabSlots,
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
    createStreamTopic,
    renameStreamTopic,
    deleteStreamTopic,
    createStreamTag,
    renameStreamTag,
    deleteStreamTag,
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
    promoteStreamPreviewTab,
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
    addAudioTrack,
    updateAudioTrack,
    importAudioTracksToStreamer,
    pushToast,
  } = useWorkspace();

  const {
    isConfigured: isAudioSyncConfigured,
    isGistDisabled: isAudioGistDisabled,
    syncBusy: audioSyncBusy,
    downloadingTrackIds,
    downloadAudioTrack,
  } = useAudioSync();

  const { streams, streamPresets, streamerState } = workspace;
  const audioTracks = workspace.audioTracks ?? [];
  const audioFolders = workspace.audioFolders ?? [];
  const audioPlaylists = workspace.audioPlaylists ?? [];
  const streamFolders = workspace.streamFolders ?? [];
  const streamPlaylistFolders = workspace.streamPlaylistFolders ?? [];
  const streamTopicIcons = workspace.streamTopicIcons ?? {};
  const streamTopicOrder = workspace.streamTopicOrder ?? [];
  const streamSavedTopics = workspace.streamSavedTopics ?? [];
  const streamSavedTags = workspace.streamSavedTags ?? [];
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
  const previewPresetId = streamerState.previewPresetId ?? null;
  const scratchTabOpen = Boolean(streamerState.scratchTabOpen);
  const activeTabKey = streamerState.activeTabKey ?? null;

  const promoteIfPreview = useCallback(
    (targetKey: string | null | undefined) => {
      if (targetKey && previewPresetId && targetKey === previewPresetId) {
        promoteStreamPreviewTab(targetKey);
      }
    },
    [previewPresetId, promoteStreamPreviewTab],
  );

  const isAndroidApp = isAndroidCapacitor();
  const [powerPrefs, updatePowerPrefs] = useAndroidPowerPrefs();
  const isAndroidBackgrounded = useAndroidBackgroundState();

  const [subView, setSubView] = useState<StreamerSubView>("grid");
  const [vaultJumpFolderRequest, setVaultJumpFolderRequest] = useState<{
    folderId: string;
    nonce: number;
  } | null>(null);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [mobileTabSwitcherOpen, setMobileTabSwitcherOpen] = useState(false);

  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState<boolean>(() =>
    loadStreamerLocalSidebarOpen(streamerState.sidebarOpen ?? true),
  );

  const [localTabLayouts, setLocalTabLayouts] = useState<
    Record<string, Partial<StreamerLocalTabLayout>>
  >(() => seedStreamerLocalTabLayouts(streamerState, streamPresets));

  const [maxMountedTabsMobile, setMaxMountedTabsMobile] = useState<number>(() =>
    loadStreamerMaxMountedTabsMobile(),
  );

  const handleChangeMaxMountedTabsMobile = useCallback((limit: number) => {
    const saved = setStreamerMaxMountedTabsMobile(limit);
    setMaxMountedTabsMobile(saved);
  }, []);

  const [queueCoverLimit, setQueueCoverLimit] = useState<QueueCoverLimit>(() =>
    loadStreamerQueueCoverLimit(),
  );

  const handleChangeQueueCoverLimit = useCallback((limit: QueueCoverLimit) => {
    const saved = setStreamerQueueCoverLimit(limit);
    setQueueCoverLimit(saved);
  }, []);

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
      promoteIfPreview(targetTabKey);
      if (mode === "move") {
        promoteIfPreview(drag.sourceTabKey);
      }
      transferStreamSlotBetweenTabs({
        sourceTabKey: drag.sourceTabKey,
        slotId: drag.slotId,
        targetTabKey,
        mode,
      });
      handleSlotDragEnd();
    },
    [promoteIfPreview, transferStreamSlotBetweenTabs, handleSlotDragEnd],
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
      if (payload.sourceKind === "stream_folder") {
        setSubView("vault");
        setVaultJumpFolderRequest({
          folderId: payload.folderId || payload.sourceId,
          nonce: Date.now(),
        });
        return;
      }
      if (payload.sourceKind === "stream_preset") {
        setSubView("grid");
        openStreamPlaylistTab(payload.sourceId);
        return;
      }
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
  }, [streams, openStreamPlaylistTab]);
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

  const isMobileDevice = isAndroidApp || !isLargeViewport;
  const effectiveLowPower =
    powerPrefs.manualLowPower ||
    (isMobileDevice && powerPrefs.mobileStreamerAudioOnly) ||
    (isAndroidApp && powerPrefs.autoLowPowerOnLock && isAndroidBackgrounded);
  const autoLowPowerActive =
    !powerPrefs.manualLowPower &&
    !(isMobileDevice && powerPrefs.mobileStreamerAudioOnly) &&
    isAndroidApp &&
    powerPrefs.autoLowPowerOnLock &&
    isAndroidBackgrounded;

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

  const [emptyQuickUrl, setEmptyQuickUrl] = useState("");
  const [emptyAddingUrl, setEmptyAddingUrl] = useState(false);

  const [addSourceModalOpen, setAddSourceModalOpen] = useState(false);
  const [audioPickerOpen, setAudioPickerOpen] = useState(false);
  const [audioPickerDefaultAddToGrid, setAudioPickerDefaultAddToGrid] =
    useState(true);
  const [availableAudioTrackIds, setAvailableAudioTrackIds] = useState<
    Set<string>
  >(() => new Set());
  const relinkStreamTargetRef = useRef<StreamItem | null>(null);
  const relinkAudioInputRef = useRef<HTMLInputElement | null>(null);

  const canPullCloudAudio = isAudioSyncConfigured && !isAudioGistDisabled;

  const audioTrackById = useMemo(() => {
    const map = new Map<string, AudioTrackRecord>();
    for (const tr of audioTracks) map.set(tr.id, tr);
    return map;
  }, [audioTracks]);

  const existingAudioStreamTrackIds = useMemo(() => {
    const ids = new Set<string>();
    for (const s of streams) {
      if (isAudioStreamItem(s) && s.audioTrackId) {
        ids.add(s.audioTrackId);
      }
    }
    return ids;
  }, [streams]);

  const refreshAvailableAudioTracks = useCallback(async () => {
    const available = await getAvailableAudioTrackIds(audioTracks);
    setAvailableAudioTrackIds(available);
  }, [audioTracks]);

  useEffect(() => {
    void refreshAvailableAudioTracks();
  }, [refreshAvailableAudioTracks, audioSyncBusy, downloadingTrackIds]);

  const handlePullAudioStream = useCallback(
    async (stream: StreamItem) => {
      if (!isAudioStreamItem(stream)) return;
      if (isAudioGistDisabled) {
        pushToast(
          "Audio R2 Pull is disabled while GitHub Gist Sync is active.",
          "neutral",
        );
        return;
      }
      const matched = findMatchedAudioTrack(stream, audioTracks, audioTrackById);
      const target = buildAudioDownloadTargetForStream(stream, matched);
      const ok = await downloadAudioTrack(target);
      if (ok) {
        await refreshAvailableAudioTracks();
      }
    },
    [
      isAudioGistDisabled,
      audioTracks,
      audioTrackById,
      downloadAudioTrack,
      refreshAvailableAudioTracks,
      pushToast,
    ],
  );

  const handleRelinkAudioStream = useCallback(
    async (stream: StreamItem) => {
      if (!isAudioStreamItem(stream)) return;
      if (!isAndroidApp) {
        relinkStreamTargetRef.current = stream;
        relinkAudioInputRef.current?.click();
        return;
      }
      try {
        const picked = await pickAndroidAudioDocuments(false);
        if (picked.cancelled || picked.files.length === 0) return;
        const file = picked.files[0];
        const { metadata: meta } = await extractAudioMetadataFromAndroidUri(
          file.uri,
          file.name,
          file.mimeType,
          file.size,
        );
        const matched = findMatchedAudioTrack(stream, audioTracks, audioTrackById);
        let trackId = matched?.id || stream.audioTrackId || "";
        if (matched) {
          await audioDb.deleteAudioFile(matched.id).catch(() => undefined);
          updateAudioTrack(matched.id, {
            format: meta.format,
            mimeType: meta.mimeType,
            fileName: meta.fileName,
            fileSize: meta.fileSize,
            fileHash: meta.fileHash,
            durationSeconds: meta.durationSeconds || matched.durationSeconds,
            waveformPeaks: meta.waveformPeaks,
            storageMode: "android-uri",
            externalUri: file.uri,
          });
        } else {
          const created = addAudioTrack({
            id: trackId || undefined,
            format: meta.format,
            mimeType: meta.mimeType,
            fileName: meta.fileName,
            fileSize: meta.fileSize,
            fileHash: meta.fileHash,
            title: stream.customLabel || stream.title || meta.title,
            artist: stream.channel || meta.artist,
            album: meta.album,
            trackNumber: meta.trackNumber,
            year: meta.year,
            genre: meta.genre,
            durationSeconds: meta.durationSeconds || stream.durationSeconds || 0,
            currentPositionSeconds: 0,
            waveformPeaks: meta.waveformPeaks,
            playCount: 0,
            lastPlayedAt: null,
            tags: stream.tags ?? [],
            coverDataUrl: meta.coverDataUrl,
            coverPaletteIndex: Math.floor(Math.random() * 8),
            storageMode: "android-uri",
            externalUri: file.uri,
          });
          trackId = created.id;
        }
        updateStream(stream.id, {
          sourceType: "audio",
          audioTrackId: trackId,
          audioFileHash: meta.fileHash,
          audioFileName: meta.fileName,
          audioFormat: meta.format,
          durationSeconds: meta.durationSeconds || stream.durationSeconds,
        });
        setAvailableAudioTrackIds((prev) => {
          const next = new Set(prev);
          next.add(trackId);
          return next;
        });
        pushToast(`Relinked "${stream.customLabel || stream.title}"`, "success");
      } catch (err) {
        pushToast(
          err instanceof Error ? err.message : "Failed to relink audio file",
          "error",
        );
      }
    },
    [
      isAndroidApp,
      audioTracks,
      audioTrackById,
      updateAudioTrack,
      addAudioTrack,
      updateStream,
      pushToast,
    ],
  );

  const handleRelinkDesktopFileChange = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      const targetStream = relinkStreamTargetRef.current;
      relinkStreamTargetRef.current = null;
      e.target.value = "";
      if (!file || !targetStream) return;

      const fmt = detectAudioFormat(file.name, file.type);
      if (!fmt) {
        pushToast("Unsupported audio file format", "error");
        return;
      }

      try {
        const buffer = await file.arrayBuffer();
        const meta = await extractAudioMetadataFromBuffer(
          buffer,
          file.name,
          file.type,
          file.size,
        );
        const matched = findMatchedAudioTrack(
          targetStream,
          audioTracks,
          audioTrackById,
        );
        let trackId = matched?.id || targetStream.audioTrackId || "";
        if (!trackId) {
          trackId =
            typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
              ? crypto.randomUUID()
              : `aud_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
        }

        await audioDb.saveAudioFile(
          trackId,
          buffer,
          meta.mimeType,
          meta.fileHash,
        );

        if (matched) {
          updateAudioTrack(matched.id, {
            format: meta.format,
            mimeType: meta.mimeType,
            fileName: meta.fileName,
            fileSize: meta.fileSize,
            fileHash: meta.fileHash,
            durationSeconds: meta.durationSeconds || matched.durationSeconds,
            waveformPeaks: meta.waveformPeaks,
            storageMode: "indexeddb",
            externalUri: undefined,
          });
        } else {
          addAudioTrack({
            id: trackId,
            format: meta.format,
            mimeType: meta.mimeType,
            fileName: meta.fileName,
            fileSize: meta.fileSize,
            fileHash: meta.fileHash,
            title: targetStream.customLabel || targetStream.title || meta.title,
            artist: targetStream.channel || meta.artist,
            album: meta.album,
            trackNumber: meta.trackNumber,
            year: meta.year,
            genre: meta.genre,
            durationSeconds:
              meta.durationSeconds || targetStream.durationSeconds || 0,
            currentPositionSeconds: 0,
            waveformPeaks: meta.waveformPeaks,
            playCount: 0,
            lastPlayedAt: null,
            tags: targetStream.tags ?? [],
            coverDataUrl: meta.coverDataUrl,
            coverPaletteIndex: Math.floor(Math.random() * 8),
            storageMode: "indexeddb",
          });
        }

        updateStream(targetStream.id, {
          sourceType: "audio",
          audioTrackId: trackId,
          audioFileHash: meta.fileHash,
          audioFileName: meta.fileName,
          audioFormat: meta.format,
          durationSeconds:
            meta.durationSeconds || targetStream.durationSeconds,
        });

        setAvailableAudioTrackIds((prev) => {
          const next = new Set(prev);
          next.add(trackId);
          return next;
        });
        pushToast(
          `Relinked "${targetStream.customLabel || targetStream.title}"`,
          "success",
        );
      } catch (err) {
        pushToast(
          err instanceof Error ? err.message : "Failed to relink audio file",
          "error",
        );
      }
    },
    [audioTracks, audioTrackById, updateAudioTrack, addAudioTrack, updateStream, pushToast],
  );

  const firstSortedPlaylist = useMemo(() => {
    if (streamPresets.length === 0) return null;
    const pinned = streamPresets.find((p) => Boolean(p.pinned));
    return pinned ?? streamPresets[0];
  }, [streamPresets]);

  const pinnedPlaylists = useMemo(
    () => streamPresets.filter((p) => Boolean(p.pinned)),
    [streamPresets],
  );

  const recentVaultStreams = useMemo(
    () =>
      [...streams]
        .sort((a, b) => b.addedAt.localeCompare(a.addedAt))
        .slice(0, 6),
    [streams],
  );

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
          gridDensity: local.gridDensity,
          mobileGridCols: local.mobileGridCols,
          layoutMode: local.layoutMode,
          customCols: local.customCols,
          sizingMode: local.sizingMode,
          playerMode: local.playerMode,
          sortMode: local.sortMode,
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
        gridDensity: local.gridDensity,
        mobileGridCols: local.mobileGridCols,
        layoutMode: local.layoutMode,
        customCols: local.customCols,
        sizingMode: local.sizingMode,
        playerMode: local.playerMode,
        sortMode: local.sortMode,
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

  // Queue Folder Card UI state
  const [queueDrawerTarget, setQueueDrawerTarget] = useState<{
    tabKey: string;
    slotId: string;
  } | null>(null);
  const [saveQueueModalTarget, setSaveQueueModalTarget] = useState<{
    tabKey: string;
    slotId: string;
  } | null>(null);
  const [nestedPlaylistDrop, setNestedPlaylistDrop] = useState<{
    tabKey: string;
    presetId: string;
  } | null>(null);
  const [unwrapPrompt, setUnwrapPrompt] = useState<{
    tabKey: string;
    slotId: string;
    mode: "remove" | "eject";
    index: number;
  } | null>(null);

  useBackHandler(
    Boolean(queueDrawerTarget),
    BACK_PRIORITY.MODAL,
    () => setQueueDrawerTarget(null),
  );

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
          cur.usesWebViewMedia === summary.usesWebViewMedia &&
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

  // Mounted tab keys:
  // - Mobile: Active tab + any open tab currently playing audio/video (kept alive even past the user's limit) + up to maxMountedTabsMobile (1-6, default 3) recently visited open tabs.
  // - Desktop: Active tab + any inactive open tab with active playback + up to MAX_MOUNTED_STREAMER_TABS (6) recently visited open tabs.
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
    setLruTabKeys((prev) => {
      const next: string[] = [];
      const seen = new Set<string>();
      const pushUnique = (k: string | null) => {
        if (!k || seen.has(k) || !openTabKeySet.has(k)) return;
        seen.add(k);
        next.push(k);
      };

      const maxMounted = isMobileDevice
        ? maxMountedTabsMobile
        : MAX_MOUNTED_STREAMER_TABS;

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
        if (next.length >= maxMounted) break;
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
  }, [
    isMobileDevice,
    maxMountedTabsMobile,
    activeTabKey,
    openTabKeySet,
    tabRuntimeMap,
  ]);

  const mountedTabDescriptors = useMemo(() => {
    const keys: string[] = [];
    const seen = new Set<string>();
    const addKey = (k: string | null) => {
      if (!k || seen.has(k) || !openTabKeySet.has(k)) return;
      seen.add(k);
      keys.push(k);
    };

    const maxMounted = isMobileDevice
      ? maxMountedTabsMobile
      : MAX_MOUNTED_STREAMER_TABS;

    if (activeTabKey) addKey(activeTabKey);
    for (const k of openTabKeySet) {
      if (k !== activeTabKey && (tabRuntimeMap[k]?.playingCount ?? 0) > 0) {
        addKey(k);
      }
    }
    for (const k of lruTabKeys) {
      if (keys.length >= maxMounted) break;
      addKey(k);
    }

    // Sort deterministically by tabKey so switching between already-mounted tabs
    // never reorders DOM nodes or forces YouTube iframes to reload.
    keys.sort((a, b) => a.localeCompare(b));

    return keys
      .map((k) => buildTabDescriptor(k))
      .filter((d): d is TabCanvasDescriptor => Boolean(d));
  }, [
    isMobileDevice,
    maxMountedTabsMobile,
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
    const usesWebViewMedia = playingTabs.some((r) => r.usesWebViewMedia);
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
      usesWebViewMedia,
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
      } else if (ev.active) {
        sleepDeadlineMsRef.current = Date.now() + ev.remainingSeconds * 1000;
        setSleepRemainingSeconds(ev.remainingSeconds);
      } else {
        sleepDeadlineMsRef.current = null;
        setSleepRemainingSeconds(null);
      }
    });
  }, [isAndroidApp]);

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
  }, [sleepRemainingSeconds, isAndroidApp, isAndroidBackgrounded]);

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
    isAndroidApp,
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

  // Quick-Add URL handler (YouTube only, supports single or multi-line batch URLs + ?t= timestamps; adds to Vault + active tab)
  const handleQuickAddUrl = useCallback(
    async (rawUrl: string): Promise<boolean> => {
      const parsedItems = parseBatchYouTubeUrls(rawUrl);
      if (parsedItems.length === 0) {
        pushToast("Enter one or more valid YouTube URLs", "error");
        return false;
      }

      const targetTab = activeTabKey;
      let addedCount = 0;

      for (const parsed of parsedItems) {
        const existing = streams.find(
          (s) =>
            s.videoId === parsed.videoId ||
            getYouTubeWatchUrl(s).toLowerCase() ===
              parsed.normalizedUrl.toLowerCase(),
        );
        if (existing) {
          addStreamSlot(existing.id, undefined, targetTab);
          addedCount++;
          if (parsedItems.length === 1) {
            pushToast(
              `Added "${existing.customLabel || existing.title}" to active tab`,
              "success",
            );
          }
          continue;
        }

        const meta = await fetchYouTubeMetadata(parsed.normalizedUrl);
        const duplicateByCanonical =
          meta?.normalizedUrl &&
          streams.find(
            (s) =>
              getYouTubeWatchUrl(s).toLowerCase() ===
              meta.normalizedUrl.toLowerCase(),
          );
        if (duplicateByCanonical) {
          addStreamSlot(duplicateByCanonical.id, undefined, targetTab);
          addedCount++;
          if (parsedItems.length === 1) {
            pushToast(
              `Added "${duplicateByCanonical.customLabel || duplicateByCanonical.title}" to active tab`,
              "success",
            );
          }
          continue;
        }

        addStream(
          {
            url: meta?.normalizedUrl || parsed.normalizedUrl,
            videoId: meta?.videoId || parsed.videoId,
            title: meta?.title || `YouTube Stream (${parsed.videoId})`,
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
            startSeconds: parsed.startSeconds,
          },
          true,
        );
        addedCount++;
      }

      if (addedCount > 0) {
        promoteIfPreview(targetTab);
        if (parsedItems.length > 1) {
          pushToast(
            `Added ${addedCount} YouTube ${addedCount === 1 ? "stream" : "streams"} to Vault & active tab`,
            "success",
          );
        }
      }

      return addedCount > 0;
    },
    [
      streams,
      activeTabKey,
      addStreamSlot,
      addStream,
      promoteIfPreview,
      pushToast,
    ],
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
      promoteIfPreview(activeTabKey);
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
    [
      promoteIfPreview,
      streamById,
      activeTabStreamIdSet,
      activeTabKey,
      addStreamSlot,
      pushToast,
    ],
  );

  const handleDropVaultStreamToTab = useCallback(
    (streamId: string, targetTabKey: string) => {
      const stream = streamById.get(streamId);
      if (!stream) return;
      promoteIfPreview(targetTabKey);
      addStreamSlot(streamId, undefined, targetTabKey);
      const targetLabel =
        targetTabKey === "scratch"
          ? "Scratch Mix"
          : presetById.get(targetTabKey)?.name || "Tab";
      pushToast(
        `Added "${stream.customLabel || stream.title}" to "${targetLabel}"`,
        "success",
      );
    },
    [promoteIfPreview, streamById, presetById, addStreamSlot, pushToast],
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

  // Queue Folder Card helpers & actions
  const validStreamIdSet = useMemo(
    () => new Set(streams.map((s) => s.id)),
    [streams],
  );

  // Auto-prune orphaned YouTube thumbnails whenever streams are removed (local-only store)
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void pruneOrphanedStreamThumbs(validStreamIdSet);
    }, 600);
    return () => window.clearTimeout(timer);
  }, [validStreamIdSet]);

  const getSlotsForTabKey = useCallback(
    (tabKey: string): StackSlot[] => {
      if (tabKey === "scratch") {
        return (streamerState.activeSlots ?? []).map((sl) =>
          resolveStreamerLocalSlotAudio("scratch", sl, localAudioPrefs),
        );
      }
      const preset = presetById.get(tabKey);
      if (!preset) return [];
      return getPresetRawSlots(preset).map((sl) =>
        resolveStreamerLocalSlotAudio(preset.id, sl, localAudioPrefs),
      );
    },
    [streamerState.activeSlots, presetById, localAudioPrefs],
  );

  const activeQueueDrawerSlot = useMemo(() => {
    if (!queueDrawerTarget) return null;
    const list = getSlotsForTabKey(queueDrawerTarget.tabKey);
    return list.find((s) => s.slotId === queueDrawerTarget.slotId) ?? null;
  }, [queueDrawerTarget, getSlotsForTabKey]);

  const activeSaveQueueSlot = useMemo(() => {
    if (!saveQueueModalTarget) return null;
    const list = getSlotsForTabKey(saveQueueModalTarget.tabKey);
    return list.find((s) => s.slotId === saveQueueModalTarget.slotId) ?? null;
  }, [saveQueueModalTarget, getSlotsForTabKey]);

  const activeNestedPreset = useMemo(() => {
    if (!nestedPlaylistDrop) return null;
    return presetById.get(nestedPlaylistDrop.presetId) ?? null;
  }, [nestedPlaylistDrop, presetById]);

  const activeUnwrapSlot = useMemo(() => {
    if (!unwrapPrompt) return null;
    const list = getSlotsForTabKey(unwrapPrompt.tabKey);
    return list.find((s) => s.slotId === unwrapPrompt.slotId) ?? null;
  }, [unwrapPrompt, getSlotsForTabKey]);

  const applyNestedPlaylistDrop = useCallback(
    (tabKey: string, presetId: string, mode: "keep" | "skip" | "flatten") => {
      const preset = presetById.get(presetId);
      if (!preset) return;
      const generated = extractPresetNestedStrategy(
        preset,
        mode,
        validStreamIdSet,
      );
      if (generated.length === 0) {
        pushToast(
          mode === "skip"
            ? `No standalone streams in "${preset.name}"`
            : `"${preset.name}" has no playable streams`,
          "error",
        );
        return;
      }
      promoteIfPreview(tabKey);
      replaceTabSlots((prev) => [...prev, ...generated], tabKey);
      if (mode === "keep") {
        pushToast(
          `Added ${generated.length} card${generated.length === 1 ? "" : "s"} from "${preset.name}"`,
          "success",
        );
      } else {
        const count = getSlotQueueStreamIds(generated[0]).length;
        pushToast(
          `Added "${preset.name}" as Queue Card (${count} tracks)`,
          "success",
        );
      }
    },
    [presetById, validStreamIdSet, promoteIfPreview, replaceTabSlots, pushToast],
  );

  const handleDropPlaylistToTab = useCallback(
    (presetId: string, tabKey: string) => {
      const preset = presetById.get(presetId);
      if (!preset) return;
      if (presetContainsQueueSlots(preset)) {
        setNestedPlaylistDrop({ tabKey, presetId });
        return;
      }
      applyNestedPlaylistDrop(tabKey, presetId, "flatten");
    },
    [presetById, applyNestedPlaylistDrop],
  );

  const handleConvertSlotToQueue = useCallback(
    (tabKey: string, slotId: string) => {
      promoteIfPreview(tabKey);
      replaceTabSlots(
        (prev) =>
          prev.map((sl) => {
            if (sl.slotId !== slotId) return sl;
            if (isQueueSlot(sl)) return sl;
            return {
              ...sl,
              queueStreamIds: [sl.streamId],
              activeQueueIndex: 0,
              shuffle: false,
              loopMode: "infinite",
            };
          }),
        tabKey,
      );
      setQueueDrawerTarget({ tabKey, slotId });
      pushToast("Converted to Queue Folder Card", "success");
    },
    [promoteIfPreview, replaceTabSlots, pushToast],
  );

  const handleUnwrapQueue = useCallback(
    (tabKey: string, slotId: string) => {
      promoteIfPreview(tabKey);
      let unwrappedCount = 0;
      replaceTabSlots((prev) => {
        const target = prev.find((s) => s.slotId === slotId);
        if (!target) return prev;
        unwrappedCount = getSlotQueueStreamIds(target).length;
        return unwrapQueueSlot(prev, slotId);
      }, tabKey);
      if (
        queueDrawerTarget?.tabKey === tabKey &&
        queueDrawerTarget.slotId === slotId
      ) {
        setQueueDrawerTarget(null);
      }
      if (unwrappedCount > 0) {
        pushToast(
          `Unwrapped queue into ${unwrappedCount} card${unwrappedCount === 1 ? "" : "s"}`,
          "success",
        );
      }
    },
    [promoteIfPreview, replaceTabSlots, queueDrawerTarget, pushToast],
  );

  const executeQueueItemRemoval = useCallback(
    (
      tabKey: string,
      slotId: string,
      index: number,
      mode: "remove" | "eject",
      unwrapAfter: boolean,
    ) => {
      promoteIfPreview(tabKey);
      let ejectedTitle = "";
      let closeDrawer = false;

      replaceTabSlots((prev) => {
        const slotIdx = prev.findIndex((s) => s.slotId === slotId);
        if (slotIdx === -1) return prev;
        const target = prev[slotIdx];
        const ids = getSlotQueueStreamIds(target);
        if (index < 0 || index >= ids.length) return prev;

        const removedStreamId = ids[index];
        const removedStream = streamById.get(removedStreamId);
        ejectedTitle =
          removedStream?.customLabel || removedStream?.title || "Track";

        const remaining = ids.filter((_, i) => i !== index);
        const curActive = clampQueueIndex(target);
        let nextActive = curActive;
        if (index < curActive) nextActive = Math.max(0, curActive - 1);
        else if (nextActive >= remaining.length) {
          nextActive = Math.max(0, remaining.length - 1);
        }

        const nextSlots = [...prev];
        if (remaining.length === 0) {
          nextSlots.splice(slotIdx, 1);
          closeDrawer = true;
        } else if (unwrapAfter && remaining.length === 1) {
          const singleSlot: StackSlot = {
            slotId: makeQueueSlotId("slot"),
            streamId: remaining[0],
            volume: target.volume,
            muted: target.muted,
            loopMode: "infinite",
            loopCount: target.loopCount,
            playbackRate: target.playbackRate ?? 1,
          };
          nextSlots.splice(slotIdx, 1, singleSlot);
          closeDrawer = true;
        } else {
          nextSlots[slotIdx] = {
            ...target,
            streamId: remaining[nextActive],
            queueStreamIds: remaining,
            activeQueueIndex: nextActive,
          };
        }

        if (mode === "eject") {
          const ejectedSlot: StackSlot = {
            slotId: makeQueueSlotId("slot"),
            streamId: removedStreamId,
            volume: target.volume,
            muted: target.muted,
            loopMode: "infinite",
            loopCount: 10,
            playbackRate: target.playbackRate ?? 1,
          };
          nextSlots.splice(slotIdx + 1, 0, ejectedSlot);
        }
        return nextSlots;
      }, tabKey);

      if (
        closeDrawer &&
        queueDrawerTarget?.tabKey === tabKey &&
        queueDrawerTarget.slotId === slotId
      ) {
        setQueueDrawerTarget(null);
      }
      if (ejectedTitle) {
        pushToast(
          mode === "eject"
            ? `Ejected "${ejectedTitle}" to canvas`
            : `Removed "${ejectedTitle}" from queue`,
          "success",
        );
      }
    },
    [promoteIfPreview, replaceTabSlots, streamById, queueDrawerTarget, pushToast],
  );

  const handleRequestQueueItemRemoveOrEject = useCallback(
    (tabKey: string, slotId: string, index: number, mode: "remove" | "eject") => {
      const list = getSlotsForTabKey(tabKey);
      const target = list.find((s) => s.slotId === slotId);
      if (!target) return;
      const ids = getSlotQueueStreamIds(target);
      if (ids.length === 2) {
        setUnwrapPrompt({ tabKey, slotId, mode, index });
        return;
      }
      executeQueueItemRemoval(tabKey, slotId, index, mode, false);
    },
    [getSlotsForTabKey, executeQueueItemRemoval],
  );

  const handleSaveQueueCreateNew = useCallback(
    (name: string, slot: StackSlot) => {
      const ids = getSlotQueueStreamIds(slot).filter((id) =>
        validStreamIdSet.has(id),
      );
      if (ids.length === 0) return;
      const standaloneSlots: StackSlot[] = ids.map((sid) => ({
        slotId: makeQueueSlotId("slot"),
        streamId: sid,
        volume: slot.volume,
        muted: slot.muted,
        loopMode: "infinite",
        loopCount: 10,
        playbackRate: slot.playbackRate ?? 1,
      }));
      createNewStreamPlaylistTab({
        name,
        slots: standaloneSlots,
      });
      setSaveQueueModalTarget(null);
      pushToast(`Saved "${name}" playlist (${ids.length} tracks)`, "success");
    },
    [validStreamIdSet, createNewStreamPlaylistTab, pushToast],
  );

  const handleSaveQueueUpdateExisting = useCallback(
    (presetId: string, name: string, slot: StackSlot) => {
      const ids = getSlotQueueStreamIds(slot).filter((id) =>
        validStreamIdSet.has(id),
      );
      if (ids.length === 0) return;
      const standaloneSlots: StackSlot[] = ids.map((sid) => ({
        slotId: makeQueueSlotId("slot"),
        streamId: sid,
        volume: slot.volume,
        muted: slot.muted,
        loopMode: "infinite",
        loopCount: 10,
        playbackRate: slot.playbackRate ?? 1,
      }));
      updateStreamPreset(presetId, { name });
      replaceTabSlots(() => standaloneSlots, presetId);
      setSaveQueueModalTarget(null);
      pushToast(`Updated "${name}" playlist (${ids.length} tracks)`, "success");
    },
    [validStreamIdSet, updateStreamPreset, replaceTabSlots, pushToast],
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
        onOpenAudioPicker={() => {
          setAudioPickerDefaultAddToGrid(true);
          setAudioPickerOpen(true);
        }}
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
          onChangeViewMode={(mode) => {
            promoteIfPreview(activeTabKey);
            updateActiveTabSettings({ viewMode: mode }, activeTabKey);
          }}
          gridDensity={activeTabDescriptor?.gridDensity || "comfortable"}
          onChangeGridDensity={(density) => {
            if (!activeTabKey) return;
            promoteIfPreview(activeTabKey);
            const fallback =
              activeTabKey === "scratch" ? streamerState : activePreset;
            const nextMap = setStreamerTabLocalLayout(
              activeTabKey,
              { gridDensity: density },
              fallback,
            );
            setLocalTabLayouts(nextMap);
          }}
          mobileGridCols={activeTabDescriptor?.mobileGridCols || 1}
          onChangeMobileGridCols={(cols) => {
            if (!activeTabKey) return;
            promoteIfPreview(activeTabKey);
            const fallback =
              activeTabKey === "scratch" ? streamerState : activePreset;
            const nextMap = setStreamerTabLocalLayout(
              activeTabKey,
              { mobileGridCols: cols },
              fallback,
            );
            setLocalTabLayouts(nextMap);
          }}
          playerMode={activeTabDescriptor?.playerMode || "clean"}
          onChangePlayerMode={(mode) => {
            promoteIfPreview(activeTabKey);
            updateActiveTabSettings({ playerMode: mode }, activeTabKey);
          }}
          layoutMode={activeTabDescriptor?.layoutMode || "auto"}
          onChangeLayoutMode={(mode) => {
            promoteIfPreview(activeTabKey);
            updateActiveTabSettings({ layoutMode: mode }, activeTabKey);
          }}
          sizingMode={activeTabDescriptor?.sizingMode || "fit"}
          onChangeSizingMode={(mode) => {
            promoteIfPreview(activeTabKey);
            updateActiveTabSettings({ sizingMode: mode }, activeTabKey);
          }}
          sortMode={activeTabDescriptor?.sortMode || "custom"}
          onChangeSortMode={(mode) => {
            if (!activeTabKey) return;
            const fallback =
              activeTabKey === "scratch" ? streamerState : activePreset;
            const nextMap = setStreamerTabLocalLayout(
              activeTabKey,
              { sortMode: mode },
              fallback,
            );
            setLocalTabLayouts(nextMap);
          }}
          maxMountedTabsMobile={maxMountedTabsMobile}
          onChangeMaxMountedTabsMobile={handleChangeMaxMountedTabsMobile}
          mountedTabCount={mountedTabDescriptors.length}
          queueCoverLimit={queueCoverLimit}
          onChangeQueueCoverLimit={handleChangeQueueCoverLimit}
          streams={streams}
          sidebarOpen={isLargeViewport ? desktopSidebarOpen : mobileSidebarOpen}
          onToggleSidebar={handleToggleSidebar}
          onTogglePlayPauseAll={() => {
            promoteIfPreview(activeTabKey);
            if (activeTabKey && tabControllersRef.current[activeTabKey]) {
              bannerDismissedRef.current = false;
              tabControllersRef.current[activeTabKey].togglePauseAll(false);
            }
          }}
          onToggleMuteAll={() => {
            promoteIfPreview(activeTabKey);
            if (activeTabKey && tabControllersRef.current[activeTabKey]) {
              tabControllersRef.current[activeTabKey].toggleMuteAll(false);
            }
          }}
          onSyncAll={() => {
            promoteIfPreview(activeTabKey);
            if (activeTabKey && tabControllersRef.current[activeTabKey]) {
              tabControllersRef.current[activeTabKey].syncAll();
            }
          }}
          onChangeMasterVolume={(vol) => {
            promoteIfPreview(activeTabKey);
            updateStreamerState({
              masterVolume: Math.max(0, Math.min(100, vol)),
            });
          }}
          onQuietLayer={() => {
            promoteIfPreview(activeTabKey);
            updateAllStreamSlots(
              (sl) => ({ ...sl, volume: 20, muted: false }),
              activeTabKey,
            );
            pushToast("Quiet Layer set (20% bed)", "success");
          }}
          onBalanceAll={() => {
            promoteIfPreview(activeTabKey);
            updateAllStreamSlots(
              (sl) => ({ ...sl, volume: 50, muted: false }),
              activeTabKey,
            );
            pushToast("Balanced all layers to 50%", "success");
          }}
          onStartSleepTimer={(mins) => {
            promoteIfPreview(activeTabKey);
            handleStartSleepTimer(mins);
          }}
          onCancelSleepTimer={handleCancelSleepTimer}
          playlistFolders={streamPlaylistFolders}
          defaultFolderId={activePreset?.folderId ?? null}
          onSaveStack={(name, folderId) => {
            promoteIfPreview(activeTabKey);
            return saveStreamPreset(name, folderId);
          }}
          onClearStack={() => {
            promoteIfPreview(activeTabKey);
            clearStreamSlots(activeTabKey);
          }}
          lowPowerActive={effectiveLowPower}
          autoLowPowerActive={autoLowPowerActive}
          onToggleLowPower={() => {
            if (effectiveLowPower) {
              updatePowerPrefs({
                manualLowPower: false,
                ...(isMobileDevice ? { mobileStreamerAudioOnly: false } : {}),
              });
            } else {
              updatePowerPrefs({
                manualLowPower: true,
                ...(isMobileDevice ? { mobileStreamerAudioOnly: true } : {}),
              });
            }
          }}
          onAddStream={() => setAddSourceModalOpen(true)}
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
            previewPresetId={previewPresetId}
            scratchTabOpen={scratchTabOpen}
            activeTabKey={activeTabKey}
            activeStreamIdSet={activeTabStreamIdSet}
            playingCountByTab={playingCountByTab}
            onOpenPlaylistTab={(presetId, options) => {
              openStreamPlaylistTab(presetId, options);
            }}
            onOpenScratchMixTab={() => {
              openScratchMixTab();
            }}
            onCreatePlaylistTab={(folderId) => {
              createNewStreamPlaylistTab({ folderId: folderId ?? null });
            }}
            onLayerPreset={(presetId) => {
              promoteIfPreview(activeTabKey);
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
            onDropVaultStreamToTab={handleDropVaultStreamToTab}
          />
        )}

        {/* Right Column: Horizontal Tab Strip + Mounted Tab Canvases (always mounted offscreen when Vault is open so audio NEVER stops) */}
        <div
          aria-hidden={subView !== "grid"}
          className={
            subView === "grid"
              ? "flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden"
              : "fixed -left-[9999px] top-0 w-px h-px opacity-0 pointer-events-none select-none overflow-hidden"
          }
        >
          {/* Horizontal Playlist Tab Strip (directly below TransportBar; hidden in Vault) */}
          {subView === "grid" && (
            <StreamerTabStrip
              presets={streamPresets}
              openPresetIds={openPresetIds}
              previewPresetId={previewPresetId}
              scratchTabOpen={scratchTabOpen}
              activeTabKey={activeTabKey}
              scratchSlotsCount={(streamerState.activeSlots ?? []).length}
              playingCountByTab={playingCountByTab}
              activeSlotDrag={activeSlotDrag}
              hoveredSlotDropTabKey={hoveredSlotTarget?.targetTabKey ?? null}
              onSlotDropHoverChange={handleSlotDropHoverChange}
              onDropStreamSlotToTab={handleDropStreamSlotToTab}
              onDropVaultStreamToTab={handleDropVaultStreamToTab}
              onSelectTab={(tabKey) => {
                if (tabKey === "scratch") openScratchMixTab();
                else openStreamPlaylistTab(tabKey, { preview: false });
              }}
              onPromotePreviewTab={promoteStreamPreviewTab}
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
              onOpenMobileTabSwitcher={() => setMobileTabSwitcherOpen(true)}
            />
          )}

          {/* Mounted Active & Background-Playing Tab Canvases */}
          <div className="order-1 md:order-2 relative flex-1 min-h-0 flex overflow-hidden">
            {mountedTabDescriptors.map((tab) => (
              <StreamerTabCanvas
                key={tab.tabKey}
                tabKey={tab.tabKey}
                tabLabel={tab.tabLabel}
                slots={tab.slots}
                viewMode={tab.viewMode}
                gridDensity={tab.gridDensity}
                mobileGridCols={tab.mobileGridCols}
                layoutMode={tab.layoutMode}
                customCols={tab.customCols}
                sizingMode={tab.sizingMode}
                playerMode={tab.playerMode}
                sortMode={tab.sortMode}
                lowPowerMode={effectiveLowPower}
                queueCoverLimit={queueCoverLimit}
                isAndroidBackgrounded={isAndroidBackgrounded}
                throttleBackgroundUi={powerPrefs.throttleBackgroundUi}
                sleepTimerActive={sleepRemainingSeconds !== null}
                masterVolume={masterVolume}
                sleepFadeMultiplier={sleepFadeMultiplier}
                isVisible={
                  isActiveView &&
                  subView === "grid" &&
                  activeTabKey === tab.tabKey
                }
                isDesktopGridViewport={isDesktopGridViewport}
                streamById={streamById}
                recentVaultStreams={recentVaultStreams}
                pinnedPlaylists={pinnedPlaylists}
                firstSortedPlaylist={firstSortedPlaylist}
                onBrowseVault={() => setSubView("vault")}
                onLoadFirstPlaylist={(presetId) =>
                  openStreamPlaylistTab(presetId)
                }
                onQuickAddUrl={handleQuickAddUrl}
                onStackStreamToTab={(streamId) => {
                  promoteIfPreview(tab.tabKey);
                  addStreamSlot(streamId, undefined, tab.tabKey);
                  const target = streamById.get(streamId);
                  if (target) {
                    pushToast(
                      `Added "${target.customLabel || target.title}" to "${tab.tabLabel}"`,
                      "success",
                    );
                  }
                }}
                onUpdateStream={updateStream}
                onIncrementListen={incrementStreamListen}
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
                onChangeMasterVolume={(vol) => {
                  promoteIfPreview(tab.tabKey);
                  updateStreamerState({
                    masterVolume: Math.max(0, Math.min(100, vol)),
                  });
                }}
                onQuietLayer={() => {
                  promoteIfPreview(tab.tabKey);
                  updateAllStreamSlots(
                    (sl) => ({ ...sl, volume: 20, muted: false }),
                    tab.tabKey,
                  );
                  pushToast("Quiet Layer set (20% bed)", "success");
                }}
                onBalanceAll={() => {
                  promoteIfPreview(tab.tabKey);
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
                onCanvasInteract={() => promoteIfPreview(tab.tabKey)}
                audioTracks={audioTracks}
                audioTrackById={audioTrackById}
                availableAudioTrackIds={availableAudioTrackIds}
                canPullCloudAudio={canPullCloudAudio}
                downloadingAudioIds={downloadingTrackIds}
                onPullAudioStream={(stream) => void handlePullAudioStream(stream)}
                onRelinkAudioStream={(stream) => void handleRelinkAudioStream(stream)}
                onOpenAddSourceModal={() => setAddSourceModalOpen(true)}
                onReplaceSlots={(updater) => {
                  promoteIfPreview(tab.tabKey);
                  replaceTabSlots(updater, tab.tabKey);
                }}
                onDropPlaylistToTab={(presetId) =>
                  handleDropPlaylistToTab(presetId, tab.tabKey)
                }
                onOpenQueueDrawer={(slotId) =>
                  setQueueDrawerTarget({ tabKey: tab.tabKey, slotId })
                }
                onSaveQueueAsPlaylist={(slotId) =>
                  setSaveQueueModalTarget({ tabKey: tab.tabKey, slotId })
                }
                onConvertSlotToQueue={(slotId) =>
                  handleConvertSlotToQueue(tab.tabKey, slotId)
                }
                onUnwrapQueue={(slotId) =>
                  handleUnwrapQueue(tab.tabKey, slotId)
                }
              />
            ))}

            {/* Empty State when ALL tabs are closed */}
            {subView === "grid" && activeTabKey === null && (
              <div
                className="flex-1 min-w-0 min-h-0 overflow-y-auto p-6 flex flex-col items-center justify-center"
                style={{ backgroundColor: "var(--bg-canvas)" }}
              >
                <div className="w-full max-w-2xl space-y-6 py-4">
                  <div className="text-center space-y-2.5">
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
                    <h2 className="font-display text-base font-bold">
                      No playlist tab open
                    </h2>
                    <p
                      className="text-xs leading-relaxed max-w-md mx-auto"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      Paste a YouTube link (or batch multiple URLs) to launch a
                      Scratch Mix, open a pinned playlist, or pick from your Vault.
                    </p>
                  </div>

                  {/* Quick-Add YouTube URL prompt */}
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (!emptyQuickUrl.trim() || emptyAddingUrl) return;
                      setEmptyAddingUrl(true);
                      try {
                        const ok = await handleQuickAddUrl(emptyQuickUrl);
                        if (ok) setEmptyQuickUrl("");
                      } finally {
                        setEmptyAddingUrl(false);
                      }
                    }}
                    className="max-w-lg mx-auto flex items-center gap-2"
                  >
                    <div className="relative flex-1 min-w-0">
                      <Link2
                        className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                        style={{ color: "var(--text-muted)" }}
                      />
                      <input
                        type="text"
                        value={emptyQuickUrl}
                        onChange={(e) => setEmptyQuickUrl(e.target.value)}
                        placeholder="Paste YouTube URL or multiple URLs (supports ?t=)"
                        className="w-full h-9 pl-8 pr-3 rounded-lg border text-xs outline-none focus:border-[var(--accent)]"
                        style={{
                          backgroundColor: "var(--bg-surface)",
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-primary)",
                        }}
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={!emptyQuickUrl.trim() || emptyAddingUrl}
                      className="h-9 px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 disabled:opacity-50 cursor-pointer"
                      style={{
                        backgroundColor: "var(--accent)",
                        color: "var(--accent-fg)",
                      }}
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{emptyAddingUrl ? "Adding…" : "Add & Open"}</span>
                    </button>
                  </form>

                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => setMobileSidebarOpen(true)}
                      className="md:hidden h-8 px-3 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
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
                      className="h-8 px-3 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-primary)",
                      }}
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>New Playlist Tab</span>
                    </button>
                    <button
                      type="button"
                      onClick={openScratchMixTab}
                      className="h-8 px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-primary)",
                      }}
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                      <span>Open Scratch Mix</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAudioPickerDefaultAddToGrid(true);
                        setAudioPickerOpen(true);
                      }}
                      className="h-8 px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-primary)",
                      }}
                    >
                      <Headphones className="w-3.5 h-3.5" style={{ color: "var(--accent)" }} />
                      <span>Import Audio</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSubView("vault")}
                      className="h-8 px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-primary)",
                      }}
                    >
                      <FolderKanban className="w-3.5 h-3.5" />
                      <span>Browse Vault</span>
                    </button>
                  </div>

                  {/* Pinned Playlists */}
                  {pinnedPlaylists.length > 0 && (
                    <div className="space-y-2">
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider px-0.5" style={{ color: "var(--text-muted)" }}>
                        <Pin className="w-3 h-3" />
                        <span>Pinned Playlists</span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {pinnedPlaylists.slice(0, 4).map((preset) => {
                          const count =
                            preset.slots && preset.slots.length > 0
                              ? preset.slots.length
                              : preset.streamIds.length;
                          return (
                            <button
                              key={preset.id}
                              type="button"
                              onClick={() => openStreamPlaylistTab(preset.id)}
                              className="p-2.5 rounded-xl border text-left flex items-center justify-between gap-2 hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer"
                              style={{
                                backgroundColor: "var(--bg-surface)",
                                borderColor: "var(--border-subtle)",
                              }}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <Bookmark
                                  className="w-3.5 h-3.5 shrink-0"
                                  style={{ color: "var(--accent)" }}
                                />
                                <span className="text-xs font-semibold truncate">
                                  {preset.name}
                                </span>
                              </div>
                              <span
                                className="text-[11px] font-mono tabular-nums shrink-0"
                                style={{ color: "var(--text-muted)" }}
                              >
                                {count} {count === 1 ? "stream" : "streams"}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Recent Vault Streams */}
                  {recentVaultStreams.length > 0 && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between px-0.5">
                        <span
                          className="text-[11px] font-semibold uppercase tracking-wider"
                          style={{ color: "var(--text-muted)" }}
                        >
                          Recent Vault Streams
                        </span>
                        <button
                          type="button"
                          onClick={() => setSubView("vault")}
                          className="text-[11px] font-medium hover:underline cursor-pointer"
                          style={{ color: "var(--accent)" }}
                        >
                          Open Vault →
                        </button>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                        {recentVaultStreams.slice(0, 6).map((stream) => {
                          const title = stream.customLabel || stream.title;
                          return (
                            <button
                              key={stream.id}
                              type="button"
                              onClick={() => addStreamSlot(stream.id, undefined, null)}
                              className="group p-2 rounded-xl border text-left flex items-center gap-2.5 hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer"
                              style={{
                                backgroundColor: "var(--bg-surface)",
                                borderColor: "var(--border-subtle)",
                              }}
                              title={`Open "${title}" in Scratch Mix`}
                            >
                              <div
                                className="w-12 h-8 rounded-md overflow-hidden shrink-0 border flex items-center justify-center"
                                style={{
                                  backgroundColor: "var(--bg-surface-subtle)",
                                  borderColor: "var(--border-subtle)",
                                }}
                              >
                                {isAudioStreamItem(stream) ? (
                                  (() => {
                                    const matched = findMatchedAudioTrack(
                                      stream,
                                      audioTracks,
                                      audioTrackById,
                                    );
                                    return (
                                      <AudioArtwork
                                        title={matched?.title || title}
                                        artist={
                                          matched?.artist ||
                                          stream.channel ||
                                          "Local Audio"
                                        }
                                        format={
                                          matched?.format ||
                                          stream.audioFormat ||
                                          "mp3"
                                        }
                                        coverDataUrl={
                                          matched?.coverDataUrl ?? null
                                        }
                                        paletteIndex={
                                          matched?.coverPaletteIndex ?? 0
                                        }
                                        aspect="video"
                                        size="sm"
                                        className="w-full h-full rounded-none border-0"
                                      />
                                    );
                                  })()
                                ) : stream.thumbnailUrl ? (
                                  <img
                                    src={stream.thumbnailUrl}
                                    alt={title}
                                    loading="lazy"
                                    referrerPolicy="no-referrer"
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <MonitorPlay
                                    className="w-3.5 h-3.5"
                                    style={{ color: "var(--text-muted)" }}
                                  />
                                )}
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="text-xs font-medium truncate">
                                  {title}
                                </div>
                                <div
                                  className="text-[10px] truncate"
                                  style={{ color: "var(--text-muted)" }}
                                >
                                  {stream.channel ||
                                    (isAudioStreamItem(stream)
                                      ? "Audio Studio"
                                      : "YouTube")}
                                </div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Full-Canvas Stream Vault Subview (tab strip & sidebar hidden) */}
        {subView === "vault" && (
          <StreamVaultView
            isActiveView={isActiveView}
            jumpFolderRequest={vaultJumpFolderRequest}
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
            savedTopics={streamSavedTopics}
            savedTags={streamSavedTags}
            onSetTopicIcon={(topic, icon) => setStreamTopicIcon(topic, icon)}
            onCreateTopic={createStreamTopic}
            onRenameTopic={renameStreamTopic}
            onDeleteTopic={deleteStreamTopic}
            onCreateTag={createStreamTag}
            onRenameTag={renameStreamTag}
            onDeleteTag={deleteStreamTag}
            onReorderTopics={reorderStreamTopics}
            onResetTopicOrder={resetStreamTopicOrder}
            channelConfigs={streamChannels}
            onUpdateChannelMeta={updateStreamChannelMeta}
            onReorderChannels={reorderStreamChannels}
            onRenameOrMergeChannels={renameOrMergeStreamChannels}
            onBatchUpdateChannels={batchUpdateStreamChannels}
            onDeleteChannels={deleteStreamChannels}
            onSavePlayedAsPlaylist={(name, streamIds, slots, layout) => {
              createNewStreamPlaylistTab({
                name,
                streamIds,
                slots,
                ...layout,
              });
              setSubView("grid");
            }}
            audioTracks={audioTracks}
            audioTrackById={audioTrackById}
            availableAudioTrackIds={availableAudioTrackIds}
            canPullCloudAudio={canPullCloudAudio}
            downloadingAudioIds={downloadingTrackIds}
            onPullAudioStream={(stream) => void handlePullAudioStream(stream)}
            onRelinkAudioStream={(stream) => void handleRelinkAudioStream(stream)}
            onOpenAudioPicker={() => {
              setAudioPickerDefaultAddToGrid(false);
              setAudioPickerOpen(true);
            }}
            onNotify={pushToast}
          />
        )}

        {/* Full-Canvas Listening History Subview (tab strip & sidebar hidden) */}
        {subView === "history" && (
          <StreamHistoryView
            streams={streams}
            onPlayStream={(streamId) => {
              handleSidebarStackStream(streamId);
              setSubView("grid");
            }}
            onEditStream={(stream) => setEditingStreamId(stream.id)}
            onRemoveFromHistory={(streamId) => {
              updateStream(streamId, {
                listenCount: 0,
                lastListenedAt: null,
                lastProgressPct: null,
              });
            }}
            onClearAllHistory={() => {
              streams.forEach((s) => {
                if (
                  (s.listenCount ?? 0) > 0 ||
                  s.lastListenedAt ||
                  s.lastProgressPct != null
                ) {
                  updateStream(s.id, {
                    listenCount: 0,
                    lastListenedAt: null,
                    lastProgressPct: null,
                  });
                }
              });
            }}
            onNotify={pushToast}
          />
        )}

        {/* Global Stream Details / Edit Modal (desktop) / Sheet (mobile) */}
        {editingStream && (
          <StreamItemQuickEditModal
            mode="edit"
            stream={editingStream}
            allStreams={streams}
            folders={streamFolders}
            inGrid={activeTabStreamIdSet.has(editingStream.id)}
            audioTrack={findMatchedAudioTrack(
              editingStream,
              audioTracks,
              audioTrackById,
            )}
            isAudioAvailable={
              isAudioStreamItem(editingStream)
                ? availableAudioTrackIds.has(
                    findMatchedAudioTrack(
                      editingStream,
                      audioTracks,
                      audioTrackById,
                    )?.id ||
                      editingStream.audioTrackId ||
                      "",
                  )
                : true
            }
            canPullCloudAudio={canPullCloudAudio}
            isPullingAudio={
              isAudioStreamItem(editingStream)
                ? downloadingTrackIds.has(
                    findMatchedAudioTrack(
                      editingStream,
                      audioTracks,
                      audioTrackById,
                    )?.id ||
                      editingStream.audioTrackId ||
                      editingStream.id,
                  )
                : false
            }
            onPullAudio={() => void handlePullAudioStream(editingStream)}
            onRelinkAudio={() => void handleRelinkAudioStream(editingStream)}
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

        <StreamerAddSourceModal
          isOpen={addSourceModalOpen}
          targetTabLabel={activeTabDescriptor?.tabLabel || "Scratch Mix"}
          streams={streams}
          streamChannels={streamChannels}
          activeTabStreamIdSet={activeTabStreamIdSet}
          audioTrackById={audioTrackById}
          availableAudioTrackIds={availableAudioTrackIds}
          audioTracksCount={audioTracks.length}
          audioTracks={audioTracks}
          audioFolders={audioFolders}
          audioPlaylists={audioPlaylists}
          existingAudioStreamTrackIds={existingAudioStreamTrackIds}
          activeTabTrackIds={
            new Set(
              activeTabStreams
                .filter((s) => isAudioStreamItem(s) && s.audioTrackId)
                .map((s) => s.audioTrackId!),
            )
          }
          onClose={() => setAddSourceModalOpen(false)}
          onQuickAddUrl={handleQuickAddUrl}
          onPickVaultStream={(streamId) => {
            promoteIfPreview(activeTabKey);
            addStreamSlot(streamId, undefined, activeTabKey);
            const target = streamById.get(streamId);
            if (target) {
              pushToast(
                `Added "${target.customLabel || target.title}" to "${activeTabDescriptor?.tabLabel || "Scratch Mix"}"`,
                "success",
              );
            }
          }}
          onPickVaultStreams={(streamIds) => {
            if (streamIds.length === 0) return;
            promoteIfPreview(activeTabKey);
            let added = 0;
            for (const sid of streamIds) {
              if (addStreamSlot(sid, undefined, activeTabKey)) {
                added++;
              }
            }
            if (added === 1) {
              const target = streamById.get(streamIds[0]);
              if (target) {
                pushToast(
                  `Added "${target.customLabel || target.title}" to "${activeTabDescriptor?.tabLabel || "Scratch Mix"}"`,
                  "success",
                );
              }
            } else if (added > 1) {
              pushToast(
                `Added ${added} streams to "${activeTabDescriptor?.tabLabel || "Scratch Mix"}"`,
                "success",
              );
            }
          }}
          onImportAudioTracks={(selectedTracks) => {
            if (selectedTracks.length === 0) return;
            if (activeTabKey) {
              promoteIfPreview(activeTabKey);
            }
            importAudioTracksToStreamer(selectedTracks, {
              addToGrid: true,
              targetTabKey: activeTabKey,
            });
          }}
          onOpenAudioPicker={() => {
            setAudioPickerDefaultAddToGrid(true);
            setAudioPickerOpen(true);
          }}
        />

        <StreamerAudioPickerModal
          isOpen={audioPickerOpen}
          audioTracks={audioTracks}
          audioFolders={audioFolders}
          audioPlaylists={audioPlaylists}
          availableAudioTrackIds={availableAudioTrackIds}
          existingAudioStreamTrackIds={existingAudioStreamTrackIds}
          activeTabTrackIds={
            new Set(
              activeTabStreams
                .filter((s) => isAudioStreamItem(s) && s.audioTrackId)
                .map((s) => s.audioTrackId!),
            )
          }
          targetTabLabel={
            activeTabKey ? activeTabDescriptor?.tabLabel : undefined
          }
          defaultAddToGrid={audioPickerDefaultAddToGrid}
          onClose={() => setAudioPickerOpen(false)}
          onConfirm={(selectedTracks, addToGrid) => {
            if (addToGrid && activeTabKey) {
              promoteIfPreview(activeTabKey);
            }
            importAudioTracksToStreamer(selectedTracks, {
              addToGrid,
              targetTabKey: addToGrid ? activeTabKey : undefined,
            });
          }}
        />

        <input
          ref={relinkAudioInputRef}
          type="file"
          accept={AUDIO_ACCEPT_STRING}
          onChange={handleRelinkDesktopFileChange}
          className="hidden"
          aria-hidden="true"
        />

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
        {/* Brave/Chrome Mobile-style Full-Screen Tab Switcher Overlay */}
        <StreamerMobileTabSwitcher
          open={isActiveView && mobileTabSwitcherOpen}
          onClose={() => setMobileTabSwitcherOpen(false)}
          presets={streamPresets}
          openPresetIds={openPresetIds}
          scratchTabOpen={scratchTabOpen}
          scratchSlots={streamerState.activeSlots ?? []}
          activeTabKey={activeTabKey}
          playingCountByTab={playingCountByTab}
          streamById={streamById}
          onSelectTab={(tabKey) => {
            if (tabKey === "scratch") openScratchMixTab();
            else openStreamPlaylistTab(tabKey, { preview: false });
          }}
          onCloseTab={closeStreamTab}
          onCloseAllTabs={closeAllStreamTabs}
          onCreateNewTab={() => createNewStreamPlaylistTab()}
          onOpenPlaylistsDrawer={() => setMobileSidebarOpen(true)}
        />

        {/* Queue Folder Card Inspector Drawer (desktop right / mobile bottom sheet) */}
        {queueDrawerTarget && (
          <StreamQueueDrawer
            open={Boolean(activeQueueDrawerSlot)}
            slot={activeQueueDrawerSlot}
            isPlaying={
              activeQueueDrawerSlot
                ? (tabControllersRef.current[
                    queueDrawerTarget.tabKey
                  ]?.getSlotPlaybackState(activeQueueDrawerSlot.slotId)
                    .isPlaying ?? false)
                : false
            }
            completedLoops={
              activeQueueDrawerSlot
                ? (tabControllersRef.current[
                    queueDrawerTarget.tabKey
                  ]?.getSlotPlaybackState(activeQueueDrawerSlot.slotId)
                    .completedLoops ?? 0)
                : 0
            }
            streamById={streamById}
            allVaultStreams={streams}
            audioTracks={audioTracks}
            audioTrackById={audioTrackById}
            onClose={() => setQueueDrawerTarget(null)}
            onRenameQueue={(slotId, nextLabel) => {
              promoteIfPreview(queueDrawerTarget.tabKey);
              updateStreamSlot(
                slotId,
                { queueLabel: nextLabel || undefined },
                queueDrawerTarget.tabKey,
              );
            }}
            onJumpToIndex={(slotId, index) => {
              tabControllersRef.current[queueDrawerTarget.tabKey]?.queueJumpTo(
                slotId,
                index,
              );
            }}
            onPrev={(slotId) => {
              tabControllersRef.current[queueDrawerTarget.tabKey]?.queuePrev(
                slotId,
              );
            }}
            onNext={(slotId) => {
              tabControllersRef.current[queueDrawerTarget.tabKey]?.queueNext(
                slotId,
              );
            }}
            onTogglePlayPause={(slotId) => {
              tabControllersRef.current[
                queueDrawerTarget.tabKey
              ]?.toggleSlotPlayPause(slotId);
            }}
            getPlaybackState={(slotId) =>
              tabControllersRef.current[
                queueDrawerTarget.tabKey
              ]?.getSlotPlaybackState(slotId) ?? {
                isPlaying: false,
                completedLoops: 0,
                currentTime: 0,
                duration: 0,
              }
            }
            onSeek={(slotId, seconds) => {
              tabControllersRef.current[queueDrawerTarget.tabKey]?.seekSlot(
                slotId,
                seconds,
              );
            }}
            onToggleShuffle={(slotId) => {
              if (!activeQueueDrawerSlot) return;
              promoteIfPreview(queueDrawerTarget.tabKey);
              updateStreamSlot(
                slotId,
                { shuffle: !activeQueueDrawerSlot.shuffle },
                queueDrawerTarget.tabKey,
              );
            }}
            onSetLoopMode={(slotId, mode) => {
              promoteIfPreview(queueDrawerTarget.tabKey);
              updateStreamSlot(
                slotId,
                { loopMode: mode },
                queueDrawerTarget.tabKey,
              );
            }}
            onSetLoopCount={(slotId, count) => {
              promoteIfPreview(queueDrawerTarget.tabKey);
              updateStreamSlot(
                slotId,
                { loopMode: "count", loopCount: Math.max(1, count) },
                queueDrawerTarget.tabKey,
              );
            }}
            onReorderQueueItem={(slotId, fromIndex, toIndex) => {
              if (fromIndex === toIndex) return;
              promoteIfPreview(queueDrawerTarget.tabKey);
              replaceTabSlots(
                (prev) =>
                  prev.map((sl) => {
                    if (sl.slotId !== slotId) return sl;
                    const ids = [...getSlotQueueStreamIds(sl)];
                    if (
                      fromIndex < 0 ||
                      fromIndex >= ids.length ||
                      toIndex < 0 ||
                      toIndex >= ids.length
                    ) {
                      return sl;
                    }
                    const activeId = ids[clampQueueIndex(sl)];
                    const [moved] = ids.splice(fromIndex, 1);
                    ids.splice(toIndex, 0, moved);
                    const nextActiveIdx = Math.max(0, ids.indexOf(activeId));
                    return {
                      ...sl,
                      queueStreamIds: ids,
                      activeQueueIndex: nextActiveIdx,
                      streamId: ids[nextActiveIdx],
                    };
                  }),
                queueDrawerTarget.tabKey,
              );
            }}
            onEjectQueueItem={(slotId, index) =>
              handleRequestQueueItemRemoveOrEject(
                queueDrawerTarget.tabKey,
                slotId,
                index,
                "eject",
              )
            }
            onRemoveQueueItem={(slotId, index) =>
              handleRequestQueueItemRemoveOrEject(
                queueDrawerTarget.tabKey,
                slotId,
                index,
                "remove",
              )
            }
            onAppendStreamToQueue={(slotId, streamId) => {
              promoteIfPreview(queueDrawerTarget.tabKey);
              replaceTabSlots(
                (prev) =>
                  prev.map((sl) => {
                    if (sl.slotId !== slotId) return sl;
                    const ids = getSlotQueueStreamIds(sl);
                    if (ids.includes(streamId)) return sl;
                    return {
                      ...sl,
                      queueStreamIds: [...ids, streamId],
                      activeQueueIndex: clampQueueIndex(sl),
                    };
                  }),
                queueDrawerTarget.tabKey,
              );
            }}
            onUnwrapQueue={(slotId) =>
              handleUnwrapQueue(queueDrawerTarget.tabKey, slotId)
            }
            onOpenSaveAsPlaylist={(slotId) =>
              setSaveQueueModalTarget({
                tabKey: queueDrawerTarget.tabKey,
                slotId,
              })
            }
          />
        )}

        {/* Save Queue Folder Card as Playlist Modal (duplicate detection) */}
        <SaveQueueAsPlaylistModal
          open={Boolean(saveQueueModalTarget && activeSaveQueueSlot)}
          defaultName={
            activeSaveQueueSlot
              ? getQueueDisplayTitle(
                  activeSaveQueueSlot,
                  streamById.get(activeSaveQueueSlot.streamId),
                )
              : ""
          }
          queueStreamIds={
            activeSaveQueueSlot
              ? getSlotQueueStreamIds(activeSaveQueueSlot)
              : []
          }
          existingPresets={streamPresets}
          onClose={() => setSaveQueueModalTarget(null)}
          onCreateNew={(name) => {
            if (activeSaveQueueSlot) {
              handleSaveQueueCreateNew(name, activeSaveQueueSlot);
            }
          }}
          onUpdateExisting={(presetId, name) => {
            if (activeSaveQueueSlot) {
              handleSaveQueueUpdateExisting(
                presetId,
                name,
                activeSaveQueueSlot,
              );
            }
          }}
        />

        {/* Nested Playlist Drop Prompt Modal */}
        <NestedPlaylistDropModal
          open={Boolean(nestedPlaylistDrop && activeNestedPreset)}
          presetName={activeNestedPreset?.name ?? ""}
          queueCardCount={
            activeNestedPreset
              ? getPresetRawSlots(activeNestedPreset).filter((s) =>
                  isQueueSlot(s),
                ).length
              : 0
          }
          totalFlatCount={
            activeNestedPreset
              ? (() => {
                  const res = extractPresetNestedStrategy(
                    activeNestedPreset,
                    "flatten",
                    validStreamIdSet,
                  );
                  return res[0] ? getSlotQueueStreamIds(res[0]).length : 0;
                })()
              : 0
          }
          topLevelOnlyCount={
            activeNestedPreset
              ? (() => {
                  const res = extractPresetNestedStrategy(
                    activeNestedPreset,
                    "skip",
                    validStreamIdSet,
                  );
                  return res[0] ? getSlotQueueStreamIds(res[0]).length : 0;
                })()
              : 0
          }
          onClose={() => setNestedPlaylistDrop(null)}
          onChoose={(mode) => {
            if (!nestedPlaylistDrop) return;
            const { tabKey, presetId } = nestedPlaylistDrop;
            setNestedPlaylistDrop(null);
            applyNestedPlaylistDrop(tabKey, presetId, mode);
          }}
        />

        {/* Unwrap vs Keep 1-Item Queue Folder Modal */}
        <UnwrapSingleItemQueueModal
          open={Boolean(unwrapPrompt && activeUnwrapSlot)}
          queueName={
            activeUnwrapSlot
              ? getQueueDisplayTitle(
                  activeUnwrapSlot,
                  streamById.get(activeUnwrapSlot.streamId),
                )
              : "Queue"
          }
          actionLabel={
            unwrapPrompt?.mode === "eject"
              ? "eject that track"
              : "remove that track"
          }
          onClose={() => setUnwrapPrompt(null)}
          onUnwrap={() => {
            if (!unwrapPrompt) return;
            const p = unwrapPrompt;
            setUnwrapPrompt(null);
            executeQueueItemRemoval(p.tabKey, p.slotId, p.index, p.mode, true);
          }}
          onKeepFolder={() => {
            if (!unwrapPrompt) return;
            const p = unwrapPrompt;
            setUnwrapPrompt(null);
            executeQueueItemRemoval(p.tabKey, p.slotId, p.index, p.mode, false);
          }}
        />
      </div>
    </div>
  );
});

StreamerView.displayName = "StreamerView";
