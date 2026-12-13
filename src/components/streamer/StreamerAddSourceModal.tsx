import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  ChevronRight,
  FolderKanban,
  Headphones,
  Layers,
  LayoutGrid,
  Link2,
  Loader2,
  MonitorPlay,
  Pin,
  Plus,
  Search,
  Star,
  Tv,
  X,
} from "lucide-react";
import type { StreamChannelMeta, StreamItem } from "../../types";
import type { AudioTrackRecord } from "../../types/audio";
import { BACK_PRIORITY, useBackHandler } from "../../utils/androidBackNav";
import {
  findMatchedAudioTrack,
  isAudioStreamItem,
} from "../../utils/streamerAudio";
import { formatMediaTimestamp } from "../../utils/youtube";
import { AudioArtwork } from "../audio/AudioArtwork";
import { DynamicIcon } from "../IconLibrary";

type AddSourceTab = "vault" | "url" | "audio";

interface ChannelGroup {
  name: string;
  meta: StreamChannelMeta;
  streams: StreamItem[];
  totalInTab: number;
  favoritesCount: number;
}

interface StreamerAddSourceModalProps {
  isOpen: boolean;
  targetTabLabel: string;
  streams: StreamItem[];
  streamChannels?: Record<string, StreamChannelMeta>;
  activeTabStreamIdSet: Set<string>;
  audioTrackById: Map<string, AudioTrackRecord>;
  availableAudioTrackIds: Set<string>;
  audioTracksCount: number;
  onClose: () => void;
  onQuickAddUrl: (rawUrl: string) => Promise<boolean>;
  onPickVaultStream: (streamId: string) => void;
  onPickVaultStreams?: (streamIds: string[]) => void;
  onOpenAudioPicker: () => void;
}

function customStreamOrderCompare(a: StreamItem, b: StreamItem): number {
  const aOrder =
    typeof a.sortOrder === "number" && Number.isFinite(a.sortOrder)
      ? a.sortOrder
      : null;
  const bOrder =
    typeof b.sortOrder === "number" && Number.isFinite(b.sortOrder)
      ? b.sortOrder
      : null;
  if (aOrder !== null && bOrder !== null && aOrder !== bOrder) {
    return aOrder - bOrder;
  }
  if (aOrder !== null && bOrder === null) return -1;
  if (aOrder === null && bOrder !== null) return 1;
  return b.addedAt.localeCompare(a.addedAt) || a.id.localeCompare(b.id);
}

function compareCustomChannelGroups(a: ChannelGroup, b: ChannelGroup): number {
  const aPinned = a.meta.pinned ? 1 : 0;
  const bPinned = b.meta.pinned ? 1 : 0;
  if (aPinned !== bPinned) return bPinned - aPinned;

  const aOrder =
    typeof a.meta.sortOrder === "number" && Number.isFinite(a.meta.sortOrder)
      ? a.meta.sortOrder
      : null;
  const bOrder =
    typeof b.meta.sortOrder === "number" && Number.isFinite(b.meta.sortOrder)
      ? b.meta.sortOrder
      : null;
  if (aOrder !== null && bOrder !== null && aOrder !== bOrder) {
    return aOrder - bOrder;
  }
  if (aOrder !== null && bOrder === null) return -1;
  if (aOrder === null && bOrder !== null) return 1;

  return b.streams.length - a.streams.length || a.name.localeCompare(b.name);
}

function renderChannelGlyph(
  meta: StreamChannelMeta,
  sizeClass = "w-4 h-4",
  fallbackColor = "var(--accent)",
) {
  const iconColor = meta.color || fallbackColor;
  if (meta.icon) {
    return (
      <DynamicIcon
        name={meta.icon}
        className={`${sizeClass} shrink-0`}
        style={{ color: iconColor }}
      />
    );
  }
  return <Tv className={`${sizeClass} shrink-0`} style={{ color: iconColor }} />;
}

interface VaultStreamCardProps {
  stream: StreamItem;
  inTab: boolean;
  isSelected: boolean;
  isBrokenThumb: boolean;
  audioTrackById: Map<string, AudioTrackRecord>;
  availableAudioTrackIds: Set<string>;
  onBrokenThumb: (streamId: string) => void;
  onToggleSelect: (streamId: string) => void;
  onQuickAdd: (streamId: string) => void;
}

const VaultStreamCard: React.FC<VaultStreamCardProps> = ({
  stream,
  inTab,
  isSelected,
  isBrokenThumb,
  audioTrackById,
  availableAudioTrackIds,
  onBrokenThumb,
  onToggleSelect,
  onQuickAdd,
}) => {
  const title = stream.customLabel || stream.title;
  const isAudio = isAudioStreamItem(stream);
  const matchedTrack = isAudio
    ? findMatchedAudioTrack(stream, [], audioTrackById)
    : null;
  const isAudioAvailable = matchedTrack
    ? availableAudioTrackIds.has(matchedTrack.id)
    : stream.audioTrackId
      ? availableAudioTrackIds.has(stream.audioTrackId)
      : false;
  const durationLabel =
    typeof stream.durationSeconds === "number" && stream.durationSeconds > 0
      ? formatMediaTimestamp(stream.durationSeconds)
      : null;

  return (
    <div
      role="button"
      tabIndex={0}
      aria-pressed={isSelected}
      aria-label={`${isSelected ? "Deselect" : "Select"} ${title}`}
      onClick={() => onToggleSelect(stream.id)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onToggleSelect(stream.id);
        }
      }}
      className={`group rounded-xl border overflow-hidden flex flex-col text-left transition-colors cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
        isSelected
          ? "ring-2 ring-[var(--accent)] border-[var(--accent)]"
          : "hover:border-[var(--border-strong)]"
      }`}
      style={{
        backgroundColor: isSelected
          ? "var(--accent-soft)"
          : "var(--bg-surface-subtle)",
        borderColor: isSelected ? "var(--accent)" : "var(--border-subtle)",
      }}
    >
      {/* 16:9 Media Preview */}
      <div
        className="relative aspect-video w-full overflow-hidden flex items-center justify-center"
        style={{ backgroundColor: "var(--bg-canvas)" }}
      >
        {isAudio ? (
          <AudioArtwork
            title={matchedTrack?.title || title}
            artist={matchedTrack?.artist || stream.channel || "Audio Studio"}
            format={matchedTrack?.format || stream.audioFormat || "mp3"}
            coverDataUrl={matchedTrack?.coverDataUrl ?? null}
            paletteIndex={matchedTrack?.coverPaletteIndex ?? 0}
            aspect="video"
            size="md"
            className="w-full h-full rounded-none border-0"
          />
        ) : stream.thumbnailUrl && !isBrokenThumb ? (
          <img
            src={stream.thumbnailUrl}
            alt={title}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => onBrokenThumb(stream.id)}
            className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 px-3 text-center bg-gradient-to-br from-[var(--bg-surface)] to-[var(--bg-surface-subtle)]">
            <MonitorPlay
              className="w-6 h-6 opacity-70"
              style={{ color: "var(--text-muted)" }}
            />
            <span
              className="text-[11px] font-medium line-clamp-1"
              style={{ color: "var(--text-muted)" }}
            >
              {stream.channel || "YouTube Stream"}
            </span>
          </div>
        )}

        {/* Scrim for contrast */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-black/75 via-black/30 to-transparent"
        />

        {/* Multi-select Checkbox */}
        <button
          type="button"
          aria-label={isSelected ? `Deselect ${title}` : `Select ${title}`}
          aria-pressed={isSelected}
          onClick={(e) => {
            e.stopPropagation();
            onToggleSelect(stream.id);
          }}
          className="absolute top-0 left-0 w-11 h-11 flex items-start justify-start p-2 cursor-pointer focus-visible:outline-none"
        >
          <span
            className="w-5 h-5 rounded-md border flex items-center justify-center shadow-sm transition-colors"
            style={{
              backgroundColor: isSelected
                ? "var(--accent)"
                : "rgba(15, 23, 42, 0.72)",
              borderColor: isSelected
                ? "var(--accent)"
                : "rgba(255, 255, 255, 0.55)",
              color: isSelected ? "var(--accent-fg)" : "#ffffff",
            }}
          >
            {isSelected && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
          </span>
        </button>

        {/* Bottom Metadata Overlay (plain readable text, no pills) */}
        <div className="pointer-events-none absolute inset-x-2 bottom-1.5 flex items-center justify-between gap-2 text-[11px] font-medium text-white">
          <span className="truncate flex items-center gap-1">
            {inTab && (
              <>
                <Check className="w-3 h-3 text-emerald-400 shrink-0" />
                <span>In tab</span>
              </>
            )}
          </span>
          {durationLabel && (
            <span className="font-mono tabular-nums shrink-0 text-white/95">
              {durationLabel}
            </span>
          )}
        </div>
      </div>

      {/* Card Body & Quick Add */}
      <div className="p-2.5 flex-1 flex flex-col justify-between gap-2">
        <div className="space-y-1 min-w-0">
          <div
            className="text-xs sm:text-[13px] font-semibold leading-snug line-clamp-2"
            style={{ color: "var(--text-primary)" }}
            title={title}
          >
            {title}
          </div>
          <div
            className="text-[11px] flex items-center gap-1.5 min-w-0 truncate"
            style={{ color: "var(--text-muted)" }}
          >
            {stream.favorite && (
              <Star
                className="w-3 h-3 shrink-0 fill-amber-400 text-amber-400"
                aria-label="Favorite"
              />
            )}
            <span className="truncate">
              {stream.channel.trim() || (isAudio ? "Audio Studio" : "YouTube")}
            </span>
            {stream.category && (
              <>
                <span aria-hidden="true">·</span>
                <span className="truncate">{stream.category}</span>
              </>
            )}
            {isAudio && !isAudioAvailable && (
              <>
                <span aria-hidden="true">·</span>
                <span
                  className="inline-flex items-center gap-0.5 shrink-0 font-medium"
                  style={{ color: "var(--warning)" }}
                >
                  <AlertTriangle className="w-3 h-3" />
                  Missing file
                </span>
              </>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 pt-0.5">
          <span
            className="text-[11px] font-mono tabular-nums truncate"
            style={{ color: "var(--text-muted)" }}
          >
            {(stream.listenCount ?? 0) > 0
              ? `${stream.listenCount} plays`
              : isAudio
                ? "Audio"
                : "YouTube"}
          </span>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onQuickAdd(stream.id);
            }}
            className="h-8 px-2.5 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 transition-colors cursor-pointer hover:border-[var(--accent)]"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
              color: "var(--accent)",
            }}
            title={inTab ? "Add another layer to tab" : "Quick add to tab"}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{inTab ? "Layer" : "Add"}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export const StreamerAddSourceModal: React.FC<StreamerAddSourceModalProps> = ({
  isOpen,
  targetTabLabel,
  streams,
  streamChannels = {},
  activeTabStreamIdSet,
  audioTrackById,
  availableAudioTrackIds,
  audioTracksCount,
  onClose,
  onQuickAddUrl,
  onPickVaultStream,
  onPickVaultStreams,
  onOpenAudioPicker,
}) => {
  const [activeTab, setActiveTab] = useState<AddSourceTab>("vault");
  const [urlInput, setUrlInput] = useState("");
  const [submittingUrl, setSubmittingUrl] = useState(false);

  // Vault picker state
  const [vaultQuery, setVaultQuery] = useState("");
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [notInTabOnly, setNotInTabOnly] = useState(false);
  const [desktopSelectedChannel, setDesktopSelectedChannel] =
    useState<string>("__all__");
  const [mobileDrillChannel, setMobileDrillChannel] = useState<string | null>(
    null,
  );
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [brokenThumbs, setBrokenThumbs] = useState<Record<string, boolean>>({});

  useBackHandler(isOpen, BACK_PRIORITY.MODAL, () => {
    if (activeTab === "vault" && mobileDrillChannel !== null) {
      setMobileDrillChannel(null);
      return;
    }
    onClose();
  });

  useEffect(() => {
    if (!isOpen) return;
    setActiveTab("vault");
    setUrlInput("");
    setSubmittingUrl(false);
    setVaultQuery("");
    setFavoritesOnly(false);
    setNotInTabOnly(false);
    setDesktopSelectedChannel("__all__");
    setMobileDrillChannel(null);
    setSelectedIds(new Set());
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  const filteredVaultStreams = useMemo(() => {
    const q = vaultQuery.trim().toLowerCase();
    return [...streams]
      .filter((s) => {
        if (favoritesOnly && !s.favorite) return false;
        if (notInTabOnly && activeTabStreamIdSet.has(s.id)) return false;
        if (!q) return true;
        const haystack = [
          s.customLabel,
          s.title,
          s.channel,
          s.category,
          ...(s.tags ?? []),
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        return haystack.includes(q);
      })
      .sort(customStreamOrderCompare);
  }, [
    streams,
    vaultQuery,
    favoritesOnly,
    notInTabOnly,
    activeTabStreamIdSet,
  ]);

  const quickCounts = useMemo(() => {
    let favorites = 0;
    let notInTab = 0;
    for (const s of streams) {
      if (s.favorite) favorites++;
      if (!activeTabStreamIdSet.has(s.id)) notInTab++;
    }
    return { favorites, notInTab };
  }, [streams, activeTabStreamIdSet]);

  const channelGroups = useMemo<ChannelGroup[]>(() => {
    const map = new Map<string, StreamItem[]>();
    for (const s of filteredVaultStreams) {
      const chName = s.channel.trim() || "Unknown Channel";
      const list = map.get(chName) || [];
      list.push(s);
      map.set(chName, list);
    }

    const groups: ChannelGroup[] = Array.from(map.entries()).map(
      ([name, chStreams]) => {
        let totalInTab = 0;
        let favoritesCount = 0;
        for (const st of chStreams) {
          if (activeTabStreamIdSet.has(st.id)) totalInTab++;
          if (st.favorite) favoritesCount++;
        }
        return {
          name,
          meta: streamChannels[name] ?? {},
          streams: chStreams,
          totalInTab,
          favoritesCount,
        };
      },
    );

    groups.sort(compareCustomChannelGroups);
    return groups;
  }, [filteredVaultStreams, streamChannels, activeTabStreamIdSet]);

  // Keep desktop selection valid if filters hide the currently focused channel
  const effectiveDesktopChannel = useMemo(() => {
    if (desktopSelectedChannel === "__all__") return "__all__";
    if (channelGroups.some((g) => g.name === desktopSelectedChannel)) {
      return desktopSelectedChannel;
    }
    return "__all__";
  }, [desktopSelectedChannel, channelGroups]);

  const desktopActiveGroup = useMemo(
    () =>
      effectiveDesktopChannel === "__all__"
        ? null
        : channelGroups.find((g) => g.name === effectiveDesktopChannel) ?? null,
    [effectiveDesktopChannel, channelGroups],
  );

  const mobileActiveGroup = useMemo(
    () =>
      mobileDrillChannel && mobileDrillChannel !== "__all__"
        ? channelGroups.find((g) => g.name === mobileDrillChannel) ?? null
        : null,
    [mobileDrillChannel, channelGroups],
  );

  const handleBrokenThumb = useCallback((streamId: string) => {
    setBrokenThumbs((prev) =>
      prev[streamId] ? prev : { ...prev, [streamId]: true },
    );
  }, []);

  const toggleSelectStream = useCallback((streamId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(streamId)) next.delete(streamId);
      else next.add(streamId);
      return next;
    });
  }, []);

  const handleBatchAddSelected = useCallback(() => {
    if (selectedIds.size === 0) return;
    // Preserve displayed order
    const orderedIds: string[] = [];
    for (const grp of channelGroups) {
      for (const st of grp.streams) {
        if (selectedIds.has(st.id)) {
          orderedIds.push(st.id);
        }
      }
    }
    if (orderedIds.length === 0) return;

    if (onPickVaultStreams) {
      onPickVaultStreams(orderedIds);
    } else {
      for (const id of orderedIds) {
        onPickVaultStream(id);
      }
    }
    setSelectedIds(new Set());
    onClose();
  }, [
    selectedIds,
    channelGroups,
    onPickVaultStreams,
    onPickVaultStream,
    onClose,
  ]);

  const selectAllVisible = useCallback((targetStreams: StreamItem[]) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const st of targetStreams) next.add(st.id);
      return next;
    });
  }, []);

  if (!isOpen) return null;

  const handleUrlSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!urlInput.trim() || submittingUrl) return;
    setSubmittingUrl(true);
    try {
      const ok = await onQuickAddUrl(urlInput.trim());
      if (ok) {
        onClose();
      }
    } finally {
      setSubmittingUrl(false);
    }
  };

  const hasActiveVaultFilter =
    Boolean(vaultQuery.trim()) || favoritesOnly || notInTabOnly;

  const renderCard = (stream: StreamItem) => (
    <VaultStreamCard
      key={stream.id}
      stream={stream}
      inTab={activeTabStreamIdSet.has(stream.id)}
      isSelected={selectedIds.has(stream.id)}
      isBrokenThumb={Boolean(brokenThumbs[stream.id])}
      audioTrackById={audioTrackById}
      availableAudioTrackIds={availableAudioTrackIds}
      onBrokenThumb={handleBrokenThumb}
      onToggleSelect={toggleSelectStream}
      onQuickAdd={onPickVaultStream}
    />
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center p-0 md:p-5 overscroll-none"
      role="dialog"
      aria-modal="true"
      aria-label={`Add stream to ${targetTabLabel}`}
    >
      <div
        className="fixed inset-0 bg-black/55 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <div
        onClick={(e) => e.stopPropagation()}
        className="relative z-10 w-full h-[95dvh] max-h-[95dvh] md:max-w-5xl md:h-[84dvh] md:max-h-[84dvh] rounded-t-3xl md:rounded-2xl border-t border-x md:border flex flex-col overflow-hidden overscroll-none pb-safe md:pb-0 animate-folio-sheet-up md:animate-none"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-strong)",
          boxShadow: "var(--shadow-popover)",
        }}
      >
        {/* Mobile Sheet Drag Handle */}
        <div className="md:hidden pt-2.5 pb-1 flex justify-center shrink-0">
          <div
            className="w-10 h-1 rounded-full"
            style={{ backgroundColor: "var(--border-strong)" }}
          />
        </div>

        {/* Modal Header */}
        <div
          className="px-4 md:px-6 py-3 border-b flex items-center justify-between gap-3 shrink-0"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div className="min-w-0">
            <h2 className="font-display text-base md:text-lg font-bold truncate">
              Add to “{targetTabLabel}”
            </h2>
            <p
              className="text-xs truncate mt-0.5"
              style={{ color: "var(--text-muted)" }}
            >
              Browse Vault by channel, paste YouTube URLs, or import Audio Studio tracks
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] rounded-lg border flex items-center justify-center cursor-pointer shrink-0 transition-colors hover:bg-[var(--bg-surface-hover)]"
            style={{
              backgroundColor: "var(--bg-surface-subtle)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
            aria-label="Close add source modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Source Switcher — Vault First & Default */}
        <div
          className="px-4 md:px-6 py-2.5 border-b grid grid-cols-3 gap-2 shrink-0"
          style={{
            backgroundColor: "var(--bg-surface-subtle)",
            borderColor: "var(--border-subtle)",
          }}
          role="tablist"
          aria-label="Add source type"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "vault"}
            onClick={() => setActiveTab("vault")}
            className="h-10 md:h-9 px-3 rounded-lg border text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
            style={{
              backgroundColor:
                activeTab === "vault"
                  ? "var(--accent-soft)"
                  : "var(--bg-surface)",
              borderColor:
                activeTab === "vault"
                  ? "var(--accent)"
                  : "var(--border-subtle)",
              color:
                activeTab === "vault"
                  ? "var(--accent)"
                  : "var(--text-secondary)",
            }}
          >
            <FolderKanban className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">
              Vault{" "}
              <span className="font-mono tabular-nums opacity-85">
                ({streams.length})
              </span>
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "url"}
            onClick={() => setActiveTab("url")}
            className="h-10 md:h-9 px-3 rounded-lg border text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
            style={{
              backgroundColor:
                activeTab === "url" ? "var(--accent-soft)" : "var(--bg-surface)",
              borderColor:
                activeTab === "url" ? "var(--accent)" : "var(--border-subtle)",
              color:
                activeTab === "url" ? "var(--accent)" : "var(--text-secondary)",
            }}
          >
            <Link2 className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">YouTube URL</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "audio"}
            onClick={() => setActiveTab("audio")}
            className="h-10 md:h-9 px-3 rounded-lg border text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
            style={{
              backgroundColor:
                activeTab === "audio"
                  ? "var(--accent-soft)"
                  : "var(--bg-surface)",
              borderColor:
                activeTab === "audio"
                  ? "var(--accent)"
                  : "var(--border-subtle)",
              color:
                activeTab === "audio"
                  ? "var(--accent)"
                  : "var(--text-secondary)",
            }}
          >
            <Headphones className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">
              Audio{" "}
              <span className="font-mono tabular-nums opacity-85">
                ({audioTracksCount})
              </span>
            </span>
          </button>
        </div>

        {/* TAB 1: VAULT CHANNEL-ORGANIZED PICKER */}
        {activeTab === "vault" && (
          <div className="flex-1 min-h-0 flex flex-col">
            {/* Search & Quick Filter Toolbar */}
            <div
              className="px-4 md:px-6 py-3 border-b flex flex-col sm:flex-row sm:items-center gap-2.5 shrink-0"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <div className="relative flex-1 min-w-0">
                <Search
                  className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  style={{ color: "var(--text-muted)" }}
                />
                <input
                  type="text"
                  value={vaultQuery}
                  onChange={(e) => setVaultQuery(e.target.value)}
                  placeholder="Search streams, channels, topics, or tags…"
                  className="w-full h-10 md:h-9 pl-9 pr-9 rounded-xl border text-xs sm:text-sm outline-none focus:border-[var(--accent)]"
                  style={{
                    backgroundColor: "var(--bg-surface-subtle)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }}
                />
                {vaultQuery && (
                  <button
                    type="button"
                    onClick={() => setVaultQuery("")}
                    aria-label="Clear search"
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-md flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                    style={{ color: "var(--text-muted)" }}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2 overflow-x-auto shrink-0">
                <button
                  type="button"
                  aria-pressed={favoritesOnly}
                  onClick={() => setFavoritesOnly((prev) => !prev)}
                  className="h-9 px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap transition-colors cursor-pointer"
                  style={{
                    backgroundColor: favoritesOnly
                      ? "var(--accent-soft)"
                      : "var(--bg-surface-subtle)",
                    borderColor: favoritesOnly
                      ? "var(--accent)"
                      : "var(--border-subtle)",
                    color: favoritesOnly
                      ? "var(--accent)"
                      : "var(--text-secondary)",
                  }}
                >
                  <Star
                    className={`w-3.5 h-3.5 shrink-0 ${
                      favoritesOnly ? "fill-current" : ""
                    }`}
                  />
                  <span>Favorites</span>
                  <span className="font-mono tabular-nums text-[11px] opacity-80">
                    {quickCounts.favorites}
                  </span>
                </button>

                <button
                  type="button"
                  aria-pressed={notInTabOnly}
                  onClick={() => setNotInTabOnly((prev) => !prev)}
                  className="h-9 px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap transition-colors cursor-pointer"
                  style={{
                    backgroundColor: notInTabOnly
                      ? "var(--accent-soft)"
                      : "var(--bg-surface-subtle)",
                    borderColor: notInTabOnly
                      ? "var(--accent)"
                      : "var(--border-subtle)",
                    color: notInTabOnly
                      ? "var(--accent)"
                      : "var(--text-secondary)",
                  }}
                >
                  <Layers className="w-3.5 h-3.5 shrink-0" />
                  <span>Not in Tab</span>
                  <span className="font-mono tabular-nums text-[11px] opacity-80">
                    {quickCounts.notInTab}
                  </span>
                </button>

                {hasActiveVaultFilter && (
                  <button
                    type="button"
                    onClick={() => {
                      setVaultQuery("");
                      setFavoritesOnly(false);
                      setNotInTabOnly(false);
                    }}
                    className="h-9 px-2.5 text-xs font-medium shrink-0 whitespace-nowrap hover:underline cursor-pointer"
                    style={{ color: "var(--accent)" }}
                  >
                    Reset
                  </button>
                )}
              </div>
            </div>

            {filteredVaultStreams.length === 0 ? (
              <div className="flex-1 min-h-0 flex flex-col items-center justify-center p-8 text-center space-y-3">
                <div
                  className="w-12 h-12 rounded-2xl border flex items-center justify-center"
                  style={{
                    backgroundColor: "var(--bg-surface-subtle)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-muted)",
                  }}
                >
                  <FolderKanban className="w-5 h-5" />
                </div>
                <div className="space-y-1 max-w-xs">
                  <p className="text-sm font-semibold">
                    {streams.length === 0
                      ? "Your Vault is empty"
                      : "No matching streams"}
                  </p>
                  <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                    {streams.length === 0
                      ? "Save YouTube links or import Audio Studio tracks to build your reusable Vault catalog."
                      : "Try clearing your search query or adjusting the Favorites / Not in Tab filters."}
                  </p>
                </div>
                {hasActiveVaultFilter && (
                  <button
                    type="button"
                    onClick={() => {
                      setVaultQuery("");
                      setFavoritesOnly(false);
                      setNotInTabOnly(false);
                    }}
                    className="h-9 px-4 rounded-lg border text-xs font-semibold cursor-pointer"
                    style={{
                      backgroundColor: "var(--bg-surface-subtle)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--accent)",
                    }}
                  >
                    Clear Filters
                  </button>
                )}
              </div>
            ) : (
              <>
                {/* DESKTOP: Channel Directory Sidebar + Thumbnail Card Grid */}
                <div className="hidden md:flex flex-1 min-h-0 overflow-hidden">
                  {/* Left Channel Sidebar */}
                  <aside
                    className="w-[260px] lg:w-[280px] shrink-0 border-r overflow-y-auto p-3 space-y-1"
                    style={{
                      backgroundColor: "var(--bg-surface-subtle)",
                      borderColor: "var(--border-subtle)",
                    }}
                    aria-label="Vault channels"
                  >
                    <button
                      type="button"
                      onClick={() => setDesktopSelectedChannel("__all__")}
                      className="w-full px-3 py-2.5 rounded-xl flex items-center justify-between gap-2.5 text-left transition-colors cursor-pointer"
                      style={{
                        backgroundColor:
                          effectiveDesktopChannel === "__all__"
                            ? "var(--accent-soft)"
                            : "transparent",
                        color:
                          effectiveDesktopChannel === "__all__"
                            ? "var(--accent)"
                            : "var(--text-primary)",
                      }}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <LayoutGrid className="w-4 h-4 shrink-0" />
                        <span className="text-xs font-semibold truncate">
                          All Channels
                        </span>
                      </span>
                      <span
                        className="text-[11px] font-mono tabular-nums shrink-0"
                        style={{
                          color:
                            effectiveDesktopChannel === "__all__"
                              ? "var(--accent)"
                              : "var(--text-muted)",
                        }}
                      >
                        {filteredVaultStreams.length}
                      </span>
                    </button>

                    <div
                      className="pt-2.5 pb-1 px-2 flex items-center justify-between text-[11px] font-semibold"
                      style={{ color: "var(--text-muted)" }}
                    >
                      <span>Channels</span>
                      <span className="font-mono tabular-nums">
                        {channelGroups.length}
                      </span>
                    </div>

                    <div className="space-y-0.5">
                      {channelGroups.map((group) => {
                        const isActive = effectiveDesktopChannel === group.name;
                        return (
                          <button
                            key={group.name}
                            type="button"
                            onClick={() => setDesktopSelectedChannel(group.name)}
                            className="w-full px-3 py-2 rounded-xl flex items-center justify-between gap-2 text-left transition-colors cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                            style={{
                              backgroundColor: isActive
                                ? "var(--accent-soft)"
                                : undefined,
                              color: isActive
                                ? "var(--accent)"
                                : "var(--text-primary)",
                            }}
                          >
                            <span className="flex items-center gap-2.5 min-w-0">
                              {renderChannelGlyph(
                                group.meta,
                                "w-4 h-4",
                                isActive ? "var(--accent)" : "var(--text-secondary)",
                              )}
                              <span className="text-xs font-medium truncate">
                                {group.name}
                              </span>
                              {group.meta.pinned && (
                                <Pin
                                  className="w-3 h-3 shrink-0 opacity-75"
                                  aria-label="Pinned channel"
                                />
                              )}
                            </span>
                            <span
                              className="text-[11px] font-mono tabular-nums shrink-0"
                              style={{
                                color: isActive
                                  ? "var(--accent)"
                                  : "var(--text-muted)",
                              }}
                            >
                              {group.streams.length}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </aside>

                  {/* Right Stream Grid Area */}
                  <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
                    <div
                      className="px-5 py-2.5 border-b flex items-center justify-between gap-3 shrink-0"
                      style={{ borderColor: "var(--border-subtle)" }}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {desktopActiveGroup ? (
                          renderChannelGlyph(
                            desktopActiveGroup.meta,
                            "w-4 h-4",
                            "var(--accent)",
                          )
                        ) : (
                          <LayoutGrid
                            className="w-4 h-4 shrink-0"
                            style={{ color: "var(--accent)" }}
                          />
                        )}
                        <h3 className="font-display text-sm font-bold truncate">
                          {desktopActiveGroup
                            ? desktopActiveGroup.name
                            : "All Channels"}
                        </h3>
                        <span
                          className="text-xs font-mono tabular-nums shrink-0"
                          style={{ color: "var(--text-muted)" }}
                        >
                          ·{" "}
                          {desktopActiveGroup
                            ? desktopActiveGroup.streams.length
                            : filteredVaultStreams.length}{" "}
                          streams
                        </span>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            selectAllVisible(
                              desktopActiveGroup
                                ? desktopActiveGroup.streams
                                : filteredVaultStreams,
                            )
                          }
                          className="text-xs font-medium hover:underline cursor-pointer whitespace-nowrap"
                          style={{ color: "var(--accent)" }}
                        >
                          Select all shown
                        </button>
                      </div>
                    </div>

                    <div className="flex-1 min-h-0 overflow-y-auto p-5">
                      {desktopActiveGroup ? (
                        <div className="grid grid-cols-2 lg:grid-cols-3 gap-3.5">
                          {desktopActiveGroup.streams.map(renderCard)}
                        </div>
                      ) : (
                        <div className="space-y-7">
                          {channelGroups.map((group) => (
                            <section key={group.name} className="space-y-3">
                              <div
                                className="pb-2 border-b flex items-center justify-between gap-3"
                                style={{ borderColor: "var(--border-subtle)" }}
                              >
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDesktopSelectedChannel(group.name)
                                  }
                                  className="flex items-center gap-2 min-w-0 text-left cursor-pointer group"
                                >
                                  {renderChannelGlyph(
                                    group.meta,
                                    "w-4 h-4",
                                    "var(--accent)",
                                  )}
                                  <span className="font-display text-sm font-bold truncate group-hover:underline">
                                    {group.name}
                                  </span>
                                  {group.meta.pinned && (
                                    <Pin
                                      className="w-3.5 h-3.5 shrink-0"
                                      style={{ color: "var(--accent)" }}
                                      aria-label="Pinned"
                                    />
                                  )}
                                  <span
                                    className="text-xs font-mono tabular-nums shrink-0"
                                    style={{ color: "var(--text-muted)" }}
                                  >
                                    · {group.streams.length}
                                  </span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => selectAllVisible(group.streams)}
                                  className="text-xs font-medium hover:underline cursor-pointer shrink-0 whitespace-nowrap"
                                  style={{ color: "var(--text-secondary)" }}
                                >
                                  Select channel
                                </button>
                              </div>

                              <div className="grid grid-cols-2 lg:grid-cols-3 gap-3.5">
                                {group.streams.map(renderCard)}
                              </div>
                            </section>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* MOBILE: Two-Step Channel Drill-Down + 2-Col Thumbnail Grid */}
                <div className="flex md:hidden flex-1 min-h-0 flex-col overflow-hidden">
                  {mobileDrillChannel === null ? (
                    <div className="flex-1 min-h-0 overflow-y-auto px-4 py-3 space-y-4">
                      {/* Browse All Shortcut */}
                      <button
                        type="button"
                        onClick={() => setMobileDrillChannel("__all__")}
                        className="w-full min-h-[56px] px-3.5 py-2.5 rounded-xl border flex items-center justify-between gap-3 text-left cursor-pointer transition-colors"
                        style={{
                          backgroundColor: "var(--bg-surface-subtle)",
                          borderColor: "var(--border-subtle)",
                        }}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0"
                            style={{
                              backgroundColor: "var(--accent-soft)",
                              color: "var(--accent)",
                            }}
                          >
                            <LayoutGrid className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-sm font-semibold truncate">
                              All Channels
                            </div>
                            <div
                              className="text-xs font-mono tabular-nums truncate"
                              style={{ color: "var(--text-muted)" }}
                            >
                              {filteredVaultStreams.length} streams across{" "}
                              {channelGroups.length} channels
                            </div>
                          </div>
                        </div>
                        <ChevronRight
                          className="w-4 h-4 shrink-0"
                          style={{ color: "var(--text-muted)" }}
                        />
                      </button>

                      {/* Channels Directory */}
                      <div className="space-y-2">
                        <div
                          className="flex items-center justify-between text-xs font-semibold px-0.5"
                          style={{ color: "var(--text-muted)" }}
                        >
                          <span>Channels</span>
                          <span className="font-mono tabular-nums">
                            {channelGroups.length}
                          </span>
                        </div>

                        <div className="space-y-1.5">
                          {channelGroups.map((group) => (
                            <button
                              key={group.name}
                              type="button"
                              onClick={() => setMobileDrillChannel(group.name)}
                              className="w-full min-h-[58px] px-3.5 py-2.5 rounded-xl border flex items-center justify-between gap-3 text-left cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
                              style={{
                                backgroundColor: "var(--bg-surface)",
                                borderColor: "var(--border-subtle)",
                              }}
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <div
                                  className="w-9 h-9 rounded-lg border flex items-center justify-center shrink-0"
                                  style={{
                                    backgroundColor: "var(--bg-surface-subtle)",
                                    borderColor: "var(--border-subtle)",
                                  }}
                                >
                                  {renderChannelGlyph(
                                    group.meta,
                                    "w-4 h-4",
                                    "var(--accent)",
                                  )}
                                </div>
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5 min-w-0">
                                    <span className="text-sm font-semibold truncate">
                                      {group.name}
                                    </span>
                                    {group.meta.pinned && (
                                      <Pin
                                        className="w-3 h-3 shrink-0"
                                        style={{ color: "var(--accent)" }}
                                        aria-label="Pinned"
                                      />
                                    )}
                                  </div>
                                  <div
                                    className="text-xs font-mono tabular-nums truncate"
                                    style={{ color: "var(--text-muted)" }}
                                  >
                                    {group.streams.length}{" "}
                                    {group.streams.length === 1
                                      ? "stream"
                                      : "streams"}
                                    {group.totalInTab > 0
                                      ? ` · ${group.totalInTab} in tab`
                                      : ""}
                                  </div>
                                </div>
                              </div>
                              <ChevronRight
                                className="w-4 h-4 shrink-0"
                                style={{ color: "var(--text-muted)" }}
                              />
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Instant Search Results Preview when user types a query */}
                      {vaultQuery.trim().length > 0 && (
                        <div className="space-y-2.5 pt-2">
                          <div
                            className="flex items-center justify-between text-xs font-semibold px-0.5"
                            style={{ color: "var(--text-muted)" }}
                          >
                            <span>Matching Streams</span>
                            <span className="font-mono tabular-nums">
                              {filteredVaultStreams.length}
                            </span>
                          </div>
                          <div className="grid grid-cols-2 gap-2.5">
                            {filteredVaultStreams.map(renderCard)}
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    /* Mobile Level 2: Channel Detail Thumbnail Card Grid */
                    <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
                      <div
                        className="px-3 py-2 border-b flex items-center justify-between gap-2 shrink-0"
                        style={{
                          backgroundColor: "var(--bg-surface-subtle)",
                          borderColor: "var(--border-subtle)",
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => setMobileDrillChannel(null)}
                          className="min-h-[40px] px-2.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                          style={{
                            backgroundColor: "var(--bg-surface)",
                            borderColor: "var(--border-subtle)",
                            color: "var(--text-primary)",
                          }}
                        >
                          <ArrowLeft className="w-3.5 h-3.5" />
                          <span>Channels</span>
                        </button>

                        <div className="min-w-0 flex-1 flex items-center justify-center gap-1.5">
                          {mobileActiveGroup &&
                            renderChannelGlyph(
                              mobileActiveGroup.meta,
                              "w-3.5 h-3.5",
                              "var(--accent)",
                            )}
                          <span className="text-xs font-bold truncate">
                            {mobileActiveGroup
                              ? mobileActiveGroup.name
                              : "All Channels"}
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            selectAllVisible(
                              mobileActiveGroup
                                ? mobileActiveGroup.streams
                                : filteredVaultStreams,
                            )
                          }
                          className="min-h-[40px] px-2 text-xs font-semibold shrink-0 cursor-pointer whitespace-nowrap"
                          style={{ color: "var(--accent)" }}
                        >
                          Select all
                        </button>
                      </div>

                      <div className="flex-1 min-h-0 overflow-y-auto p-3">
                        {mobileActiveGroup ? (
                          <div className="grid grid-cols-2 gap-2.5">
                            {mobileActiveGroup.streams.map(renderCard)}
                          </div>
                        ) : (
                          <div className="space-y-5">
                            {channelGroups.map((group) => (
                              <section key={group.name} className="space-y-2">
                                <div
                                  className="pb-1.5 border-b flex items-center justify-between gap-2"
                                  style={{ borderColor: "var(--border-subtle)" }}
                                >
                                  <div className="flex items-center gap-1.5 min-w-0">
                                    {renderChannelGlyph(
                                      group.meta,
                                      "w-3.5 h-3.5",
                                      "var(--accent)",
                                    )}
                                    <span className="text-xs font-bold truncate">
                                      {group.name}
                                    </span>
                                    <span
                                      className="text-[11px] font-mono tabular-nums shrink-0"
                                      style={{ color: "var(--text-muted)" }}
                                    >
                                      · {group.streams.length}
                                    </span>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => selectAllVisible(group.streams)}
                                    className="text-[11px] font-semibold shrink-0 cursor-pointer"
                                    style={{ color: "var(--accent)" }}
                                  >
                                    Select
                                  </button>
                                </div>
                                <div className="grid grid-cols-2 gap-2.5">
                                  {group.streams.map(renderCard)}
                                </div>
                              </section>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}

            {/* Sticky Bottom Multi-Select Action Footer */}
            {selectedIds.size > 0 && (
              <div
                className="px-4 md:px-6 py-3 border-t flex items-center justify-between gap-3 shrink-0"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--border-strong)",
                }}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="text-xs sm:text-sm font-semibold tabular-nums truncate">
                    {selectedIds.size}{" "}
                    {selectedIds.size === 1 ? "stream" : "streams"} selected
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedIds(new Set())}
                    className="h-9 px-2.5 rounded-lg text-xs font-medium cursor-pointer hover:underline shrink-0"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    Clear
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleBatchAddSelected}
                  className="h-11 md:h-10 px-5 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer shadow-sm"
                  style={{
                    backgroundColor: "var(--accent)",
                    color: "var(--accent-fg)",
                  }}
                >
                  <Plus className="w-4 h-4" />
                  <span className="tabular-nums">
                    Add {selectedIds.size} to Tab
                  </span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: YOUTUBE URL PASTE */}
        {activeTab === "url" && (
          <div className="flex-1 min-h-0 overflow-y-auto flex items-start md:items-center justify-center p-4 md:p-8">
            <form
              onSubmit={handleUrlSubmit}
              className="w-full max-w-xl space-y-4"
            >
              <div className="space-y-1.5">
                <label
                  className="text-xs sm:text-sm font-semibold block"
                  style={{ color: "var(--text-primary)" }}
                >
                  YouTube URL or multiple URLs
                </label>
                <p
                  className="text-xs"
                  style={{ color: "var(--text-muted)" }}
                >
                  Paste one link per line or space-separated. Timestamps such as
                  {" "}
                  <span className="font-mono">?t=120</span> are automatically
                  preserved.
                </p>
                <textarea
                  autoFocus
                  rows={5}
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  placeholder="https://youtube.com/watch?v=... (supports ?t= timestamps)"
                  className="w-full px-3.5 py-3 rounded-xl border text-xs sm:text-sm font-mono outline-none resize-y focus:border-[var(--accent)]"
                  style={{
                    backgroundColor: "var(--bg-surface-subtle)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }}
                />
              </div>

              <div className="flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={onClose}
                  className="h-10 px-4 rounded-xl border text-xs sm:text-sm font-medium cursor-pointer"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-secondary)",
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!urlInput.trim() || submittingUrl}
                  className="h-10 px-5 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 disabled:opacity-45 cursor-pointer"
                  style={{
                    backgroundColor: "var(--accent)",
                    color: "var(--accent-fg)",
                  }}
                >
                  {submittingUrl ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Plus className="w-4 h-4" />
                  )}
                  <span>{submittingUrl ? "Adding…" : "Add to Tab"}</span>
                </button>
              </div>
            </form>
          </div>
        )}

        {/* TAB 3: AUDIO STUDIO IMPORT */}
        {activeTab === "audio" && (
          <div className="flex-1 min-h-0 overflow-y-auto flex items-center justify-center p-6 md:p-10">
            <div className="text-center space-y-4 max-w-md mx-auto">
              <div
                className="w-14 h-14 rounded-2xl border flex items-center justify-center mx-auto"
                style={{
                  backgroundColor: "var(--bg-surface-subtle)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--accent)",
                }}
              >
                <Headphones className="w-6 h-6" />
              </div>
              <div className="space-y-1.5">
                <h3 className="font-display text-base font-bold">
                  Import Audio Studio Tracks
                </h3>
                <p
                  className="text-xs sm:text-sm leading-relaxed"
                  style={{ color: "var(--text-secondary)" }}
                >
                  Pick one or multiple tracks from Audio Studio to save into
                  Streamer Vault and stack straight into “{targetTabLabel}” with
                  independent volume, speed, and loop controls.
                </p>
              </div>
              <div className="flex items-center justify-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenAudioPicker();
                  }}
                  className="h-11 px-5 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
                  style={{
                    backgroundColor: "var(--accent)",
                    color: "var(--accent-fg)",
                  }}
                >
                  <Headphones className="w-4 h-4" />
                  <span className="tabular-nums">
                    Browse Audio Library ({audioTracksCount})
                  </span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
