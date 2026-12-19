import React, {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  AlertTriangle,
  Check,
  ClipboardPaste,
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
import { formatAudioDuration } from "../../lib/audioFormatters";
import type { StreamChannelMeta, StreamItem } from "../../types";
import type {
  AudioFolderRecord,
  AudioPlaylistRecord,
  AudioTrackRecord,
} from "../../types/audio";
import { BACK_PRIORITY, useBackHandler } from "../../utils/androidBackNav";
import {
  findMatchedAudioTrack,
  isAudioStreamItem,
} from "../../utils/streamerAudio";
import {
  formatMediaTimestamp,
  parseBatchYouTubeUrls,
} from "../../utils/youtube";
import { AudioArtwork } from "../audio/AudioArtwork";
import { DynamicIcon } from "../IconLibrary";

type AddSourceTab = "vault" | "url" | "audio";

const VAULT_PAGE_SIZE = 36;
const AUDIO_PAGE_SIZE = 36;
const LONG_PRESS_MS = 420;
const LONG_PRESS_MOVE_PX = 10;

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
  audioTracks?: AudioTrackRecord[];
  audioFolders?: AudioFolderRecord[];
  audioPlaylists?: AudioPlaylistRecord[];
  existingAudioStreamTrackIds?: Set<string>;
  activeTabTrackIds?: Set<string>;
  onClose: () => void;
  onQuickAddUrl: (rawUrl: string) => Promise<boolean>;
  onPickVaultStream: (streamId: string) => void;
  onPickVaultStreams?: (streamIds: string[]) => void;
  onImportAudioTracks?: (tracks: AudioTrackRecord[]) => void;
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
  sizeClass = "w-3.5 h-3.5",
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

function useItemLongPress(onLongPress: () => void) {
  const timerRef = useRef<number | null>(null);
  const startRef = useRef<{ x: number; y: number } | null>(null);
  const triggeredRef = useRef(false);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    startRef.current = null;
  }, []);

  useEffect(() => clearTimer, [clearTimer]);

  const onPointerDown = useCallback(
    (e: React.PointerEvent) => {
      if (e.pointerType !== "touch") return;
      triggeredRef.current = false;
      startRef.current = { x: e.clientX, y: e.clientY };
      timerRef.current = window.setTimeout(() => {
        triggeredRef.current = true;
        timerRef.current = null;
        onLongPress();
      }, LONG_PRESS_MS);
    },
    [onLongPress],
  );

  const onPointerMove = useCallback(
    (e: React.PointerEvent) => {
      const start = startRef.current;
      if (!start || timerRef.current === null) return;
      const dist = Math.hypot(e.clientX - start.x, e.clientY - start.y);
      if (dist > LONG_PRESS_MOVE_PX) clearTimer();
    },
    [clearTimer],
  );

  const consumeLongPress = useCallback(() => {
    if (triggeredRef.current) {
      triggeredRef.current = false;
      return true;
    }
    return false;
  }, []);

  return {
    onPointerDown,
    onPointerMove,
    onPointerUp: clearTimer,
    onPointerCancel: clearTimer,
    consumeLongPress,
  };
}

interface VaultItemProps {
  stream: StreamItem;
  inTab: boolean;
  isSelected: boolean;
  selectionActive: boolean;
  isBrokenThumb: boolean;
  audioTrackById: Map<string, AudioTrackRecord>;
  availableAudioTrackIds: Set<string>;
  onBrokenThumb: (streamId: string) => void;
  onPrimaryTap: (streamId: string) => void;
  onToggleSelect: (streamId: string) => void;
}

const VaultStreamRow = React.memo<VaultItemProps>(
  ({
    stream,
    inTab,
    isSelected,
    selectionActive,
    isBrokenThumb,
    audioTrackById,
    availableAudioTrackIds,
    onBrokenThumb,
    onPrimaryTap,
    onToggleSelect,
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

    const handleLongPress = useCallback(
      () => onToggleSelect(stream.id),
      [onToggleSelect, stream.id],
    );
    const lp = useItemLongPress(handleLongPress);

    return (
      <div
        role="button"
        tabIndex={0}
        onPointerDown={lp.onPointerDown}
        onPointerMove={lp.onPointerMove}
        onPointerUp={lp.onPointerUp}
        onPointerCancel={lp.onPointerCancel}
        onClick={() => {
          if (lp.consumeLongPress()) return;
          if (selectionActive) onToggleSelect(stream.id);
          else onPrimaryTap(stream.id);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            if (selectionActive) onToggleSelect(stream.id);
            else onPrimaryTap(stream.id);
          }
        }}
        className="flex items-center gap-2.5 px-3 py-2 border-b cursor-pointer select-none active:bg-[var(--bg-surface-hover)]"
        style={{
          backgroundColor: isSelected ? "var(--accent-soft)" : undefined,
          borderColor: "var(--border-subtle)",
        }}
      >
        {/* Compact 16:9 thumbnail */}
        <div
          className="relative w-[84px] aspect-video rounded-lg overflow-hidden shrink-0 flex items-center justify-center border"
          style={{
            backgroundColor: "var(--bg-canvas)",
            borderColor: "var(--border-subtle)",
          }}
        >
          {isAudio ? (
            <AudioArtwork
              title={matchedTrack?.title || title}
              artist={matchedTrack?.artist || stream.channel || "Audio Studio"}
              format={matchedTrack?.format || stream.audioFormat || "mp3"}
              coverDataUrl={matchedTrack?.coverDataUrl ?? null}
              paletteIndex={matchedTrack?.coverPaletteIndex ?? 0}
              aspect="video"
              size="sm"
              className="w-full h-full rounded-none border-0"
            />
          ) : stream.thumbnailUrl && !isBrokenThumb ? (
            <img
              src={stream.thumbnailUrl}
              alt=""
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              onError={() => onBrokenThumb(stream.id)}
              className="w-full h-full object-cover"
            />
          ) : (
            <MonitorPlay
              className="w-4 h-4 opacity-65"
              style={{ color: "var(--text-muted)" }}
            />
          )}
          {durationLabel && (
            <span
              className="absolute bottom-0.5 right-0.5 px-1 py-0 rounded text-[9px] font-mono tabular-nums leading-tight"
              style={{
                backgroundColor: "rgba(0,0,0,0.78)",
                color: "#fff",
              }}
            >
              {durationLabel}
            </span>
          )}
        </div>

        {/* Text info */}
        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="flex items-center gap-1.5 min-w-0">
            <span
              className="text-[13px] font-medium leading-snug line-clamp-2"
              style={{ color: "var(--text-primary)" }}
            >
              {title}
            </span>
          </div>
          <div
            className="flex items-center gap-1.5 text-[11px] min-w-0"
            style={{ color: "var(--text-muted)" }}
          >
            {stream.favorite && (
              <Star
                className="w-3 h-3 shrink-0 fill-current"
                style={{ color: "var(--warning)" }}
              />
            )}
            <span className="truncate">
              {stream.channel || (isAudio ? "Audio Studio" : "YouTube")}
            </span>
            {inTab && (
              <span
                className="shrink-0 font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded"
                style={{
                  backgroundColor:
                    "color-mix(in srgb, var(--success) 14%, transparent)",
                  color: "var(--success)",
                }}
              >
                In Tab
              </span>
            )}
            {isAudio && !isAudioAvailable && (
              <AlertTriangle
                className="w-3 h-3 shrink-0"
                style={{ color: "var(--warning)" }}
                aria-label="Local audio file missing"
              />
            )}
          </div>
        </div>

        {/* Multi-select checkbox */}
        <button
          type="button"
          aria-label={isSelected ? `Deselect ${title}` : `Select ${title}`}
          aria-pressed={isSelected}
          onClick={(e) => {
            e.stopPropagation();
            onToggleSelect(stream.id);
          }}
          className="w-9 h-9 -mr-1 rounded-lg flex items-center justify-center shrink-0 cursor-pointer"
        >
          <span
            className="w-5 h-5 rounded-md border flex items-center justify-center"
            style={{
              backgroundColor: isSelected
                ? "var(--accent)"
                : "var(--bg-surface)",
              borderColor: isSelected
                ? "var(--accent)"
                : "var(--border-strong)",
              color: "var(--accent-fg)",
            }}
          >
            {isSelected && <Check className="w-3.5 h-3.5 stroke-[2.75]" />}
          </span>
        </button>
      </div>
    );
  },
);
VaultStreamRow.displayName = "VaultStreamRow";

const VaultStreamCard = React.memo<VaultItemProps>(
  ({
    stream,
    inTab,
    isSelected,
    selectionActive,
    isBrokenThumb,
    audioTrackById,
    availableAudioTrackIds,
    onBrokenThumb,
    onPrimaryTap,
    onToggleSelect,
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
        onClick={() => {
          if (selectionActive) onToggleSelect(stream.id);
          else onPrimaryTap(stream.id);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            if (selectionActive) onToggleSelect(stream.id);
            else onPrimaryTap(stream.id);
          }
        }}
        className={`group rounded-xl border overflow-hidden flex flex-col text-left cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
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
              alt=""
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              onError={() => onBrokenThumb(stream.id)}
              className="w-full h-full object-cover"
            />
          ) : (
            <MonitorPlay
              className="w-6 h-6 opacity-65"
              style={{ color: "var(--text-muted)" }}
            />
          )}

          {/* Top-left selection checkbox */}
          <button
            type="button"
            aria-label={isSelected ? `Deselect ${title}` : `Select ${title}`}
            aria-pressed={isSelected}
            onClick={(e) => {
              e.stopPropagation();
              onToggleSelect(stream.id);
            }}
            className="absolute top-2 left-2 w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer"
            style={{
              backgroundColor: isSelected
                ? "var(--accent)"
                : "rgba(0,0,0,0.58)",
              color: "#fff",
              border: isSelected
                ? "1px solid var(--accent)"
                : "1px solid rgba(255,255,255,0.45)",
            }}
          >
            {isSelected && <Check className="w-4 h-4 stroke-[2.75]" />}
          </button>

          {/* Top-right In Tab / Favorite */}
          <div className="absolute top-2 right-2 flex items-center gap-1">
            {inTab && (
              <span
                className="px-1.5 py-0.5 rounded-md text-[10px] font-semibold"
                style={{
                  backgroundColor: "rgba(16,185,129,0.9)",
                  color: "#fff",
                }}
              >
                In Tab
              </span>
            )}
            {stream.favorite && (
              <span
                className="w-5 h-5 rounded-md flex items-center justify-center"
                style={{
                  backgroundColor: "rgba(0,0,0,0.62)",
                  color: "#fbbf24",
                }}
              >
                <Star className="w-3 h-3 fill-current" />
              </span>
            )}
          </div>

          {durationLabel && (
            <span
              className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded text-[10px] font-mono tabular-nums"
              style={{ backgroundColor: "rgba(0,0,0,0.78)", color: "#fff" }}
            >
              {durationLabel}
            </span>
          )}

          {isAudio && !isAudioAvailable && (
            <span
              className="absolute bottom-1.5 left-1.5 px-1.5 py-0.5 rounded text-[10px] font-medium inline-flex items-center gap-1"
              style={{ backgroundColor: "rgba(0,0,0,0.78)", color: "#fbbf24" }}
            >
              <AlertTriangle className="w-2.5 h-2.5" />
              <span>Missing file</span>
            </span>
          )}
        </div>

        {/* Details */}
        <div className="p-2.5 flex-1 flex flex-col justify-between gap-1 min-w-0">
          <div
            className="text-xs font-semibold leading-snug line-clamp-2"
            style={{ color: "var(--text-primary)" }}
          >
            {title}
          </div>
          <div
            className="flex items-center justify-between gap-2 text-[11px]"
            style={{ color: "var(--text-muted)" }}
          >
            <span className="truncate">
              {stream.channel || (isAudio ? "Audio Studio" : "YouTube")}
            </span>
            {!selectionActive && (
              <span
                className="inline-flex items-center gap-0.5 text-[10px] font-semibold opacity-0 group-hover:opacity-100 shrink-0"
                style={{ color: "var(--accent)" }}
              >
                <Plus className="w-3 h-3" />
                <span>Add</span>
              </span>
            )}
          </div>
        </div>
      </div>
    );
  },
);
VaultStreamCard.displayName = "VaultStreamCard";

interface AudioTrackRowProps {
  track: AudioTrackRecord;
  isAvailable: boolean;
  inTab: boolean;
  inVault: boolean;
  isSelected: boolean;
  selectionActive: boolean;
  onPrimaryTap: (track: AudioTrackRecord) => void;
  onToggleSelect: (trackId: string) => void;
}

const AudioTrackRow = React.memo<AudioTrackRowProps>(
  ({
    track,
    isAvailable,
    inTab,
    inVault,
    isSelected,
    selectionActive,
    onPrimaryTap,
    onToggleSelect,
  }) => {
    const handleLongPress = useCallback(
      () => onToggleSelect(track.id),
      [onToggleSelect, track.id],
    );
    const lp = useItemLongPress(handleLongPress);

    return (
      <div
        role="button"
        tabIndex={0}
        onPointerDown={lp.onPointerDown}
        onPointerMove={lp.onPointerMove}
        onPointerUp={lp.onPointerUp}
        onPointerCancel={lp.onPointerCancel}
        onClick={() => {
          if (lp.consumeLongPress()) return;
          if (selectionActive) onToggleSelect(track.id);
          else onPrimaryTap(track);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            if (selectionActive) onToggleSelect(track.id);
            else onPrimaryTap(track);
          }
        }}
        className="flex items-center gap-2.5 px-3 md:px-4 py-2 border-b cursor-pointer select-none hover:bg-[var(--bg-surface-hover)]"
        style={{
          backgroundColor: isSelected ? "var(--accent-soft)" : undefined,
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="w-11 h-11 rounded-lg overflow-hidden shrink-0">
          <AudioArtwork
            title={track.title}
            artist={track.artist || "Audio Studio"}
            format={track.format || "mp3"}
            coverDataUrl={track.coverDataUrl ?? null}
            paletteIndex={track.coverPaletteIndex ?? 0}
            size="sm"
            className="w-full h-full rounded-lg border-0"
          />
        </div>

        <div className="min-w-0 flex-1 space-y-0.5">
          <div
            className="text-[13px] font-medium truncate"
            style={{ color: "var(--text-primary)" }}
          >
            {track.title}
          </div>
          <div
            className="flex items-center gap-1.5 text-[11px] min-w-0"
            style={{ color: "var(--text-muted)" }}
          >
            <span className="truncate">
              {track.artist || track.fileName || "Audio Track"}
            </span>
            {track.durationSeconds > 0 && (
              <span className="font-mono tabular-nums shrink-0">
                · {formatAudioDuration(track.durationSeconds)}
              </span>
            )}
            {inTab && (
              <span
                className="shrink-0 font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded"
                style={{
                  backgroundColor:
                    "color-mix(in srgb, var(--success) 14%, transparent)",
                  color: "var(--success)",
                }}
              >
                In Tab
              </span>
            )}
            {!inTab && inVault && (
              <span
                className="shrink-0 font-mono text-[10px] px-1.5 py-0.5 rounded"
                style={{
                  backgroundColor: "var(--bg-surface-subtle)",
                  color: "var(--text-muted)",
                }}
              >
                In Vault
              </span>
            )}
            {!isAvailable && (
              <AlertTriangle
                className="w-3 h-3 shrink-0"
                style={{ color: "var(--warning)" }}
                aria-label="Local audio file missing"
              />
            )}
          </div>
        </div>

        <button
          type="button"
          aria-label={
            isSelected ? `Deselect ${track.title}` : `Select ${track.title}`
          }
          aria-pressed={isSelected}
          onClick={(e) => {
            e.stopPropagation();
            onToggleSelect(track.id);
          }}
          className="w-9 h-9 -mr-1 rounded-lg flex items-center justify-center shrink-0 cursor-pointer"
        >
          <span
            className="w-5 h-5 rounded-md border flex items-center justify-center"
            style={{
              backgroundColor: isSelected
                ? "var(--accent)"
                : "var(--bg-surface)",
              borderColor: isSelected
                ? "var(--accent)"
                : "var(--border-strong)",
              color: "var(--accent-fg)",
            }}
          >
            {isSelected && <Check className="w-3.5 h-3.5 stroke-[2.75]" />}
          </span>
        </button>
      </div>
    );
  },
);
AudioTrackRow.displayName = "AudioTrackRow";

export const StreamerAddSourceModal: React.FC<StreamerAddSourceModalProps> = ({
  isOpen,
  targetTabLabel,
  streams,
  streamChannels = {},
  activeTabStreamIdSet,
  audioTrackById,
  availableAudioTrackIds,
  audioTracksCount,
  audioTracks = [],
  audioFolders = [],
  audioPlaylists = [],
  existingAudioStreamTrackIds = new Set<string>(),
  activeTabTrackIds = new Set<string>(),
  onClose,
  onQuickAddUrl,
  onPickVaultStream,
  onPickVaultStreams,
  onImportAudioTracks,
  onOpenAudioPicker,
}) => {
  const [activeTab, setActiveTab] = useState<AddSourceTab>("vault");

  // YouTube URL tab state
  const [urlInput, setUrlInput] = useState("");
  const [submittingUrl, setSubmittingUrl] = useState(false);
  const [pasteError, setPasteError] = useState<string | null>(null);

  // Vault picker state
  const [vaultQuery, setVaultQuery] = useState("");
  const deferredVaultQuery = useDeferredValue(vaultQuery);
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [notInTabOnly, setNotInTabOnly] = useState(false);
  const [selectedChannel, setSelectedChannel] = useState<string>("__all__");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [vaultVisibleCount, setVaultVisibleCount] = useState(VAULT_PAGE_SIZE);
  const [brokenThumbs, setBrokenThumbs] = useState<Record<string, boolean>>({});

  // Audio inline tab state
  const [audioQuery, setAudioQuery] = useState("");
  const deferredAudioQuery = useDeferredValue(audioQuery);
  const [audioLocalOnly, setAudioLocalOnly] = useState(false);
  const [audioFilterScope, setAudioFilterScope] = useState<string>("all");
  const [selectedAudioIds, setSelectedAudioIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [audioVisibleCount, setAudioVisibleCount] = useState(AUDIO_PAGE_SIZE);

  useBackHandler(isOpen, BACK_PRIORITY.MODAL, onClose);

  useEffect(() => {
    if (!isOpen) return;
    setActiveTab("vault");
    setUrlInput("");
    setSubmittingUrl(false);
    setPasteError(null);
    setVaultQuery("");
    setFavoritesOnly(false);
    setNotInTabOnly(false);
    setSelectedChannel("__all__");
    setSelectedIds(new Set());
    setVaultVisibleCount(VAULT_PAGE_SIZE);
    setAudioQuery("");
    setAudioLocalOnly(false);
    setAudioFilterScope("all");
    setSelectedAudioIds(new Set());
    setAudioVisibleCount(AUDIO_PAGE_SIZE);
  }, [isOpen]);

  useEffect(() => {
    setVaultVisibleCount(VAULT_PAGE_SIZE);
  }, [deferredVaultQuery, favoritesOnly, notInTabOnly, selectedChannel]);

  useEffect(() => {
    setAudioVisibleCount(AUDIO_PAGE_SIZE);
  }, [deferredAudioQuery, audioLocalOnly, audioFilterScope]);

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

  const parsedUrls = useMemo(
    () => (activeTab === "url" ? parseBatchYouTubeUrls(urlInput) : []),
    [activeTab, urlInput],
  );

  const quickCounts = useMemo(() => {
    let favorites = 0;
    let notInTab = 0;
    for (const s of streams) {
      if (s.favorite) favorites++;
      if (!activeTabStreamIdSet.has(s.id)) notInTab++;
    }
    return { favorites, notInTab };
  }, [streams, activeTabStreamIdSet]);

  const filteredVaultStreams = useMemo(() => {
    const q = deferredVaultQuery.trim().toLowerCase();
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
    deferredVaultQuery,
    favoritesOnly,
    notInTabOnly,
    activeTabStreamIdSet,
  ]);

  const channelGroups = useMemo<ChannelGroup[]>(() => {
    const map = new Map<string, StreamItem[]>();
    for (const s of filteredVaultStreams) {
      const chName = s.channel.trim() || "Unknown Channel";
      const list = map.get(chName);
      if (list) list.push(s);
      else map.set(chName, [s]);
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

  const effectiveChannel = useMemo(() => {
    if (selectedChannel === "__all__") return "__all__";
    return channelGroups.some((g) => g.name === selectedChannel)
      ? selectedChannel
      : "__all__";
  }, [selectedChannel, channelGroups]);

  const displayedVaultStreams = useMemo(() => {
    if (effectiveChannel === "__all__") return filteredVaultStreams;
    return (
      channelGroups.find((g) => g.name === effectiveChannel)?.streams ??
      filteredVaultStreams
    );
  }, [effectiveChannel, channelGroups, filteredVaultStreams]);

  const paginatedVaultStreams = useMemo(
    () => displayedVaultStreams.slice(0, vaultVisibleCount),
    [displayedVaultStreams, vaultVisibleCount],
  );
  const vaultRemainingCount =
    displayedVaultStreams.length - paginatedVaultStreams.length;

  const filteredAudioTracks = useMemo(() => {
    if (activeTab !== "audio" || audioTracks.length === 0) return [];
    const q = deferredAudioQuery.trim().toLowerCase();
    const playlistSet = audioFilterScope.startsWith("pl:")
      ? new Set(
          audioPlaylists.find((p) => p.id === audioFilterScope.slice(3))
            ?.trackIds ?? [],
        )
      : null;
    const folderId = audioFilterScope.startsWith("fl:")
      ? audioFilterScope.slice(3)
      : null;

    return [...audioTracks]
      .filter((tr) => {
        if (audioLocalOnly && !availableAudioTrackIds.has(tr.id)) return false;
        if (folderId) {
          const fids = tr.folderIds?.length
            ? tr.folderIds
            : tr.folderId
              ? [tr.folderId]
              : [];
          if (!fids.includes(folderId)) return false;
        }
        if (playlistSet && !playlistSet.has(tr.id)) return false;
        if (!q) return true;
        const haystack = [
          tr.title,
          tr.artist,
          tr.album,
          tr.fileName,
          tr.genre,
          tr.format,
          ...(tr.tags ?? []),
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        return haystack.includes(q);
      })
      .sort((a, b) => b.addedAt - a.addedAt);
  }, [
    activeTab,
    audioTracks,
    deferredAudioQuery,
    audioLocalOnly,
    audioFilterScope,
    audioPlaylists,
    availableAudioTrackIds,
  ]);

  const paginatedAudioTracks = useMemo(
    () => filteredAudioTracks.slice(0, audioVisibleCount),
    [filteredAudioTracks, audioVisibleCount],
  );
  const audioRemainingCount =
    filteredAudioTracks.length - paginatedAudioTracks.length;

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

  const handlePrimaryTapStream = useCallback(
    (streamId: string) => {
      onPickVaultStream(streamId);
    },
    [onPickVaultStream],
  );

  const handleBatchAddVault = useCallback(() => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    if (onPickVaultStreams) {
      onPickVaultStreams(ids);
    } else {
      for (const id of ids) onPickVaultStream(id);
    }
    setSelectedIds(new Set());
  }, [selectedIds, onPickVaultStreams, onPickVaultStream]);

  const toggleSelectAudio = useCallback((trackId: string) => {
    setSelectedAudioIds((prev) => {
      const next = new Set(prev);
      if (next.has(trackId)) next.delete(trackId);
      else next.add(trackId);
      return next;
    });
  }, []);

  const handlePrimaryTapAudio = useCallback(
    (track: AudioTrackRecord) => {
      if (onImportAudioTracks) {
        onImportAudioTracks([track]);
      } else {
        onClose();
        onOpenAudioPicker();
      }
    },
    [onImportAudioTracks, onClose, onOpenAudioPicker],
  );

  const handleBatchAddAudio = useCallback(() => {
    if (!onImportAudioTracks || selectedAudioIds.size === 0) return;
    const chosen = audioTracks.filter((tr) => selectedAudioIds.has(tr.id));
    if (chosen.length === 0) return;
    onImportAudioTracks(chosen);
    setSelectedAudioIds(new Set());
  }, [onImportAudioTracks, selectedAudioIds, audioTracks]);

  const handlePasteClipboard = async () => {
    setPasteError(null);
    try {
      const clipText = await navigator.clipboard.readText();
      if (!clipText.trim()) {
        setPasteError("Clipboard is empty.");
        return;
      }
      setUrlInput((prev) =>
        prev.trim() ? `${prev.trimEnd()}\n${clipText.trim()}` : clipText.trim(),
      );
    } catch {
      setPasteError("Clipboard access blocked — paste directly into the box.");
    }
  };

  const handleUrlSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!urlInput.trim() || submittingUrl) return;
    setSubmittingUrl(true);
    try {
      const ok = await onQuickAddUrl(urlInput.trim());
      if (ok) onClose();
    } finally {
      setSubmittingUrl(false);
    }
  };

  if (!isOpen) return null;

  const vaultSelectionActive = selectedIds.size > 0;
  const audioSelectionActive = selectedAudioIds.size > 0;
  const hasVaultFilter =
    Boolean(vaultQuery.trim()) ||
    favoritesOnly ||
    notInTabOnly ||
    effectiveChannel !== "__all__";
  const hasInlineAudio = Boolean(onImportAudioTracks) && audioTracks.length > 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-stretch md:items-center justify-center p-0 md:p-5 overscroll-none"
      role="dialog"
      aria-modal="true"
      aria-label={`Add stream to ${targetTabLabel}`}
    >
      {/* Solid overlay with NO blur for smooth performance over video iframes */}
      <div
        className="hidden md:block fixed inset-0 bg-black/60"
        onClick={onClose}
        aria-hidden="true"
      />

      <div
        onClick={(e) => e.stopPropagation()}
        className="relative z-10 w-full h-dvh md:max-w-5xl md:h-[84dvh] md:max-h-[84dvh] rounded-none md:rounded-2xl border-0 md:border flex flex-col overflow-hidden overscroll-none pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)] md:pt-0 md:pb-0"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-strong)",
          boxShadow: "var(--shadow-popover)",
        }}
      >
        {/* Header */}
        <div
          className="px-4 md:px-5 py-2.5 md:py-3 border-b flex items-center justify-between gap-3 shrink-0"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div className="min-w-0">
            <h2 className="font-display text-base font-bold truncate">
              Add to “{targetTabLabel}”
            </h2>
            <p
              className="text-[11px] truncate"
              style={{ color: "var(--text-muted)" }}
            >
              Tap to add instantly · checkbox or long-press to select multiple
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[38px] min-h-[38px] rounded-xl border flex items-center justify-center cursor-pointer shrink-0 hover:bg-[var(--bg-surface-hover)]"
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

        {/* Source Switcher */}
        <div
          className="px-3 md:px-5 py-2 border-b grid grid-cols-3 gap-1.5 shrink-0"
          style={{
            backgroundColor: "var(--bg-surface-subtle)",
            borderColor: "var(--border-subtle)",
          }}
          role="tablist"
          aria-label="Add source type"
        >
          {(
            [
              {
                id: "vault",
                label: "Vault",
                count: streams.length,
                Icon: FolderKanban,
              },
              {
                id: "url",
                label: "YouTube URL",
                count: null,
                Icon: Link2,
              },
              {
                id: "audio",
                label: "Audio",
                count: audioTracksCount,
                Icon: Headphones,
              },
            ] as const
          ).map(({ id, label, count, Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(id)}
                className="h-9 px-2.5 rounded-lg border text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                style={{
                  backgroundColor: active
                    ? "var(--accent-soft)"
                    : "var(--bg-surface)",
                  borderColor: active
                    ? "var(--accent)"
                    : "var(--border-subtle)",
                  color: active ? "var(--accent)" : "var(--text-secondary)",
                }}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{label}</span>
                {count !== null && (
                  <span className="font-mono tabular-nums text-[11px] opacity-80">
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* TAB 1: VAULT */}
        {activeTab === "vault" && (
          <div className="flex-1 min-h-0 flex flex-col">
            {/* Search & Quick Filters */}
            <div
              className="px-3 md:px-5 py-2.5 border-b space-y-2 shrink-0"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <div className="flex items-center gap-2">
                <div className="relative flex-1 min-w-0">
                  <Search
                    className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    style={{ color: "var(--text-muted)" }}
                  />
                  <input
                    type="text"
                    value={vaultQuery}
                    onChange={(e) => setVaultQuery(e.target.value)}
                    placeholder="Search streams, channels, or tags…"
                    className="w-full h-9 pl-9 pr-8 rounded-xl border text-xs sm:text-sm outline-none focus:border-[var(--accent)]"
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
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-md flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                      style={{ color: "var(--text-muted)" }}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  aria-pressed={favoritesOnly}
                  onClick={() => setFavoritesOnly((prev) => !prev)}
                  className="h-9 px-2.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1 shrink-0 cursor-pointer"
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
                  title="Show favorites only"
                >
                  <Star
                    className={`w-3.5 h-3.5 shrink-0 ${
                      favoritesOnly ? "fill-current" : ""
                    }`}
                  />
                  <span className="hidden sm:inline">Favorites</span>
                  <span className="font-mono tabular-nums text-[11px] opacity-80">
                    {quickCounts.favorites}
                  </span>
                </button>

                <button
                  type="button"
                  aria-pressed={notInTabOnly}
                  onClick={() => setNotInTabOnly((prev) => !prev)}
                  className="h-9 px-2.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1 shrink-0 cursor-pointer"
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
                  title="Hide streams already in this tab"
                >
                  <Layers className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden sm:inline">Not in Tab</span>
                  <span className="font-mono tabular-nums text-[11px] opacity-80">
                    {quickCounts.notInTab}
                  </span>
                </button>
              </div>

              {/* Mobile Horizontal Channel Chips */}
              {channelGroups.length > 0 && (
                <div className="md:hidden flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
                  <button
                    type="button"
                    onClick={() => setSelectedChannel("__all__")}
                    className="h-7 px-2.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1 shrink-0 whitespace-nowrap cursor-pointer"
                    style={{
                      backgroundColor:
                        effectiveChannel === "__all__"
                          ? "var(--accent)"
                          : "var(--bg-surface-subtle)",
                      borderColor:
                        effectiveChannel === "__all__"
                          ? "var(--accent)"
                          : "var(--border-subtle)",
                      color:
                        effectiveChannel === "__all__"
                          ? "var(--accent-fg)"
                          : "var(--text-secondary)",
                    }}
                  >
                    <span>All</span>
                    <span className="font-mono tabular-nums opacity-80">
                      {filteredVaultStreams.length}
                    </span>
                  </button>
                  {channelGroups.map((group) => {
                    const active = effectiveChannel === group.name;
                    return (
                      <button
                        key={group.name}
                        type="button"
                        onClick={() => setSelectedChannel(group.name)}
                        className="h-7 px-2.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1 shrink-0 whitespace-nowrap cursor-pointer"
                        style={{
                          backgroundColor: active
                            ? "var(--accent)"
                            : "var(--bg-surface-subtle)",
                          borderColor: active
                            ? "var(--accent)"
                            : "var(--border-subtle)",
                          color: active
                            ? "var(--accent-fg)"
                            : "var(--text-secondary)",
                        }}
                      >
                        {renderChannelGlyph(
                          group.meta,
                          "w-3 h-3",
                          active ? "var(--accent-fg)" : "var(--text-muted)",
                        )}
                        <span className="max-w-[140px] truncate">
                          {group.name}
                        </span>
                        <span className="font-mono tabular-nums opacity-80">
                          {group.streams.length}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Body */}
            {displayedVaultStreams.length === 0 ? (
              <div className="flex-1 min-h-0 flex flex-col items-center justify-center p-8 text-center space-y-3">
                <FolderKanban
                  className="w-7 h-7 opacity-60"
                  style={{ color: "var(--text-muted)" }}
                />
                <div className="space-y-1 max-w-xs">
                  <p className="text-sm font-semibold">
                    {streams.length === 0
                      ? "Your Vault is empty"
                      : "No matching streams"}
                  </p>
                  <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                    {streams.length === 0
                      ? "Paste YouTube URLs or add Audio Studio tracks to build your Vault."
                      : "Try clearing your search or switching channel filters."}
                  </p>
                </div>
                {hasVaultFilter && (
                  <button
                    type="button"
                    onClick={() => {
                      setVaultQuery("");
                      setFavoritesOnly(false);
                      setNotInTabOnly(false);
                      setSelectedChannel("__all__");
                    }}
                    className="h-9 px-4 rounded-xl border text-xs font-semibold cursor-pointer"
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
              <div className="flex-1 min-h-0 flex overflow-hidden">
                {/* Desktop Left Channel Sidebar */}
                <aside
                  className="hidden md:block w-[236px] lg:w-[260px] shrink-0 border-r overflow-y-auto p-2.5 space-y-0.5"
                  style={{
                    backgroundColor: "var(--bg-surface-subtle)",
                    borderColor: "var(--border-subtle)",
                  }}
                  aria-label="Vault channels"
                >
                  <button
                    type="button"
                    onClick={() => setSelectedChannel("__all__")}
                    className="w-full px-2.5 py-2 rounded-xl flex items-center justify-between gap-2 text-left cursor-pointer"
                    style={{
                      backgroundColor:
                        effectiveChannel === "__all__"
                          ? "var(--accent-soft)"
                          : "transparent",
                      color:
                        effectiveChannel === "__all__"
                          ? "var(--accent)"
                          : "var(--text-primary)",
                    }}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <LayoutGrid className="w-3.5 h-3.5 shrink-0" />
                      <span className="text-xs font-semibold truncate">
                        All Channels
                      </span>
                    </span>
                    <span className="text-[11px] font-mono tabular-nums opacity-75">
                      {filteredVaultStreams.length}
                    </span>
                  </button>

                  {channelGroups.map((group) => {
                    const active = effectiveChannel === group.name;
                    return (
                      <button
                        key={group.name}
                        type="button"
                        onClick={() => setSelectedChannel(group.name)}
                        className="w-full px-2.5 py-1.5 rounded-xl flex items-center justify-between gap-2 text-left cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                        style={{
                          backgroundColor: active
                            ? "var(--accent-soft)"
                            : undefined,
                          color: active
                            ? "var(--accent)"
                            : "var(--text-primary)",
                        }}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          {renderChannelGlyph(
                            group.meta,
                            "w-3.5 h-3.5",
                            active ? "var(--accent)" : "var(--text-secondary)",
                          )}
                          <span className="text-xs font-medium truncate">
                            {group.name}
                          </span>
                          {group.meta.pinned && (
                            <Pin className="w-3 h-3 shrink-0 opacity-70" />
                          )}
                        </span>
                        <span className="text-[11px] font-mono tabular-nums opacity-75 shrink-0">
                          {group.streams.length}
                        </span>
                      </button>
                    );
                  })}
                </aside>

                {/* Scrollable Content: Compact Rows on Mobile, Cards on Desktop */}
                <div className="flex-1 min-w-0 overflow-y-auto overscroll-contain">
                  {/* Mobile Flat Rows */}
                  <div className="md:hidden">
                    {paginatedVaultStreams.map((stream) => (
                      <VaultStreamRow
                        key={stream.id}
                        stream={stream}
                        inTab={activeTabStreamIdSet.has(stream.id)}
                        isSelected={selectedIds.has(stream.id)}
                        selectionActive={vaultSelectionActive}
                        isBrokenThumb={Boolean(brokenThumbs[stream.id])}
                        audioTrackById={audioTrackById}
                        availableAudioTrackIds={availableAudioTrackIds}
                        onBrokenThumb={handleBrokenThumb}
                        onPrimaryTap={handlePrimaryTapStream}
                        onToggleSelect={toggleSelectStream}
                      />
                    ))}
                  </div>

                  {/* Desktop Cards Grid */}
                  <div className="hidden md:grid grid-cols-2 lg:grid-cols-3 gap-3 p-4">
                    {paginatedVaultStreams.map((stream) => (
                      <VaultStreamCard
                        key={stream.id}
                        stream={stream}
                        inTab={activeTabStreamIdSet.has(stream.id)}
                        isSelected={selectedIds.has(stream.id)}
                        selectionActive={vaultSelectionActive}
                        isBrokenThumb={Boolean(brokenThumbs[stream.id])}
                        audioTrackById={audioTrackById}
                        availableAudioTrackIds={availableAudioTrackIds}
                        onBrokenThumb={handleBrokenThumb}
                        onPrimaryTap={handlePrimaryTapStream}
                        onToggleSelect={toggleSelectStream}
                      />
                    ))}
                  </div>

                  {/* Load More Chunk Button */}
                  {vaultRemainingCount > 0 && (
                    <div className="p-4 flex justify-center">
                      <button
                        type="button"
                        onClick={() =>
                          setVaultVisibleCount((c) => c + VAULT_PAGE_SIZE)
                        }
                        className="h-9 px-4 rounded-xl border text-xs font-semibold cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                        style={{
                          backgroundColor: "var(--bg-surface-subtle)",
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-primary)",
                        }}
                      >
                        Load more ({vaultRemainingCount} remaining)
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Sticky Bottom Bar for Multi-select */}
            {vaultSelectionActive && (
              <div
                className="px-3 md:px-5 py-2.5 border-t flex items-center justify-between gap-2 shrink-0"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--border-strong)",
                }}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="text-xs font-semibold tabular-nums whitespace-nowrap"
                    style={{ color: "var(--text-primary)" }}
                  >
                    {selectedIds.size} selected
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedIds((prev) => {
                        const next = new Set(prev);
                        for (const s of paginatedVaultStreams) next.add(s.id);
                        return next;
                      })
                    }
                    className="text-xs font-medium hover:underline cursor-pointer whitespace-nowrap"
                    style={{ color: "var(--accent)" }}
                  >
                    Select visible
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedIds(new Set())}
                    className="text-xs font-medium hover:underline cursor-pointer whitespace-nowrap"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Clear
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleBatchAddVault}
                  className="h-9 px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
                  style={{
                    backgroundColor: "var(--accent)",
                    color: "var(--accent-fg)",
                  }}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add {selectedIds.size} to Tab</span>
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
              className="w-full max-w-xl space-y-3.5"
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <label
                    htmlFor="streamer-url-input"
                    className="text-sm font-semibold block"
                    style={{ color: "var(--text-primary)" }}
                  >
                    YouTube URLs
                  </label>
                  <p
                    className="text-xs"
                    style={{ color: "var(--text-muted)" }}
                  >
                    One link per line or space-separated. Timestamps like{" "}
                    <span className="font-mono">?t=120</span> are preserved.
                  </p>
                </div>

                <span
                  className="px-2 py-1 rounded-lg font-mono tabular-nums text-[11px] font-semibold shrink-0"
                  style={{
                    backgroundColor:
                      parsedUrls.length > 0
                        ? "var(--accent-soft)"
                        : "var(--bg-surface-subtle)",
                    color:
                      parsedUrls.length > 0
                        ? "var(--accent)"
                        : "var(--text-muted)",
                  }}
                >
                  {parsedUrls.length}{" "}
                  {parsedUrls.length === 1 ? "link" : "links"}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handlePasteClipboard}
                  className="h-8 px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                  style={{
                    backgroundColor: "var(--bg-surface-subtle)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }}
                >
                  <ClipboardPaste className="w-3.5 h-3.5 shrink-0" />
                  <span>Paste</span>
                </button>
                {urlInput && (
                  <button
                    type="button"
                    onClick={() => {
                      setUrlInput("");
                      setPasteError(null);
                    }}
                    className="h-8 px-2.5 rounded-lg text-xs font-medium cursor-pointer hover:bg-[var(--bg-surface-subtle)]"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Clear
                  </button>
                )}
              </div>

              <textarea
                id="streamer-url-input"
                autoFocus
                rows={6}
                value={urlInput}
                onChange={(e) => {
                  setUrlInput(e.target.value);
                  if (pasteError) setPasteError(null);
                }}
                placeholder="https://youtube.com/watch?v=... (supports multiple links & ?t= timestamps)"
                className="w-full px-3.5 py-3 rounded-xl border text-xs sm:text-sm font-mono outline-none resize-y focus:border-[var(--accent)]"
                style={{
                  backgroundColor: "var(--bg-surface-subtle)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              />

              {pasteError && (
                <p className="text-xs" style={{ color: "var(--warning)" }}>
                  {pasteError}
                </p>
              )}

              {parsedUrls.length > 0 && (
                <div
                  className="rounded-xl border divide-y overflow-hidden"
                  style={{
                    backgroundColor: "var(--bg-surface-subtle)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  {parsedUrls.slice(0, 5).map((item, idx) => (
                    <div
                      key={`${item.videoId}-${idx}`}
                      className="px-3 py-1.5 flex items-center justify-between gap-2 text-[11px] font-mono"
                      style={{ borderColor: "var(--border-subtle)" }}
                    >
                      <span
                        className="truncate"
                        style={{ color: "var(--text-secondary)" }}
                      >
                        {item.videoId}
                      </span>
                      {typeof item.startSeconds === "number" &&
                        item.startSeconds > 0 && (
                          <span style={{ color: "var(--accent)" }}>
                            @{formatMediaTimestamp(item.startSeconds)}
                          </span>
                        )}
                    </div>
                  ))}
                  {parsedUrls.length > 5 && (
                    <div
                      className="px-3 py-1.5 text-[11px] font-mono"
                      style={{ color: "var(--text-muted)" }}
                    >
                      +{parsedUrls.length - 5} more links
                    </div>
                  )}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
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
                  <span>
                    {submittingUrl
                      ? "Adding…"
                      : parsedUrls.length > 1
                        ? `Add ${parsedUrls.length} Links`
                        : "Add to Tab"}
                  </span>
                </button>
              </div>
            </form>
          </div>
        )}

        {/* TAB 3: INLINE AUDIO STUDIO BROWSER */}
        {activeTab === "audio" && (
          <>
            {!hasInlineAudio ? (
              <div className="flex-1 min-h-0 flex items-center justify-center p-6 md:p-10">
                <div className="text-center space-y-4 max-w-sm mx-auto">
                  <div
                    className="w-12 h-12 rounded-2xl border flex items-center justify-center mx-auto"
                    style={{
                      backgroundColor: "var(--bg-surface-subtle)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--accent)",
                    }}
                  >
                    <Headphones className="w-5 h-5" />
                  </div>
                  <div className="space-y-1">
                    <h3 className="font-display text-sm font-bold">
                      {audioTracksCount === 0
                        ? "No Audio Studio tracks yet"
                        : "Import Audio Studio Tracks"}
                    </h3>
                    <p
                      className="text-xs leading-relaxed"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {audioTracksCount === 0
                        ? "Add tracks in Audio Studio first, then they will appear right here to stack into your tab."
                        : "Browse your Audio Studio library and add tracks straight into this tab."}
                    </p>
                  </div>
                  {audioTracksCount > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenAudioPicker();
                      }}
                      className="h-10 px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      style={{
                        backgroundColor: "var(--accent)",
                        color: "var(--accent-fg)",
                      }}
                    >
                      <Headphones className="w-4 h-4" />
                      <span>Open Audio Library ({audioTracksCount})</span>
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="flex-1 min-h-0 flex flex-col">
                <div
                  className="px-3 md:px-5 py-2.5 border-b space-y-2 shrink-0"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <div className="flex items-center gap-2">
                    <div className="relative flex-1 min-w-0">
                      <Search
                        className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                        style={{ color: "var(--text-muted)" }}
                      />
                      <input
                        type="text"
                        value={audioQuery}
                        onChange={(e) => setAudioQuery(e.target.value)}
                        placeholder="Search audio tracks, artists, or tags…"
                        className="w-full h-9 pl-9 pr-8 rounded-xl border text-xs sm:text-sm outline-none focus:border-[var(--accent)]"
                        style={{
                          backgroundColor: "var(--bg-surface-subtle)",
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-primary)",
                        }}
                      />
                      {audioQuery && (
                        <button
                          type="button"
                          onClick={() => setAudioQuery("")}
                          aria-label="Clear audio search"
                          className="absolute right-1.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-md flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                          style={{ color: "var(--text-muted)" }}
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    <button
                      type="button"
                      aria-pressed={audioLocalOnly}
                      onClick={() => setAudioLocalOnly((v) => !v)}
                      className="h-9 px-2.5 rounded-xl border text-xs font-medium shrink-0 cursor-pointer whitespace-nowrap"
                      style={{
                        backgroundColor: audioLocalOnly
                          ? "var(--accent-soft)"
                          : "var(--bg-surface-subtle)",
                        borderColor: audioLocalOnly
                          ? "var(--accent)"
                          : "var(--border-subtle)",
                        color: audioLocalOnly
                          ? "var(--accent)"
                          : "var(--text-secondary)",
                      }}
                    >
                      Available Only
                    </button>
                  </div>

                  {(audioFolders.length > 0 || audioPlaylists.length > 0) && (
                    <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
                      <button
                        type="button"
                        onClick={() => setAudioFilterScope("all")}
                        className="h-7 px-2.5 rounded-lg border text-[11px] font-medium shrink-0 whitespace-nowrap cursor-pointer"
                        style={{
                          backgroundColor:
                            audioFilterScope === "all"
                              ? "var(--accent)"
                              : "var(--bg-surface-subtle)",
                          borderColor:
                            audioFilterScope === "all"
                              ? "var(--accent)"
                              : "var(--border-subtle)",
                          color:
                            audioFilterScope === "all"
                              ? "var(--accent-fg)"
                              : "var(--text-secondary)",
                        }}
                      >
                        All ({audioTracks.length})
                      </button>
                      {audioFolders.map((fl) => {
                        const key = `fl:${fl.id}`;
                        const active = audioFilterScope === key;
                        return (
                          <button
                            key={key}
                            type="button"
                            onClick={() => setAudioFilterScope(key)}
                            className="h-7 px-2.5 rounded-lg border text-[11px] font-medium shrink-0 whitespace-nowrap cursor-pointer"
                            style={{
                              backgroundColor: active
                                ? "var(--accent)"
                                : "var(--bg-surface-subtle)",
                              borderColor: active
                                ? "var(--accent)"
                                : "var(--border-subtle)",
                              color: active
                                ? "var(--accent-fg)"
                                : "var(--text-secondary)",
                            }}
                          >
                            {fl.name}
                          </button>
                        );
                      })}
                      {audioPlaylists.map((pl) => {
                        const key = `pl:${pl.id}`;
                        const active = audioFilterScope === key;
                        return (
                          <button
                            key={key}
                            type="button"
                            onClick={() => setAudioFilterScope(key)}
                            className="h-7 px-2.5 rounded-lg border text-[11px] font-medium shrink-0 whitespace-nowrap cursor-pointer"
                            style={{
                              backgroundColor: active
                                ? "var(--accent)"
                                : "var(--bg-surface-subtle)",
                              borderColor: active
                                ? "var(--accent)"
                                : "var(--border-subtle)",
                              color: active
                                ? "var(--accent-fg)"
                                : "var(--text-secondary)",
                            }}
                          >
                            {pl.name}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
                  {filteredAudioTracks.length === 0 ? (
                    <div className="p-10 text-center space-y-2">
                      <p className="text-sm font-semibold">
                        No matching audio tracks
                      </p>
                      <p
                        className="text-xs"
                        style={{ color: "var(--text-muted)" }}
                      >
                        Try adjusting your search or filter chips.
                      </p>
                    </div>
                  ) : (
                    <>
                      {paginatedAudioTracks.map((track) => (
                        <AudioTrackRow
                          key={track.id}
                          track={track}
                          isAvailable={availableAudioTrackIds.has(track.id)}
                          inTab={activeTabTrackIds.has(track.id)}
                          inVault={existingAudioStreamTrackIds.has(track.id)}
                          isSelected={selectedAudioIds.has(track.id)}
                          selectionActive={audioSelectionActive}
                          onPrimaryTap={handlePrimaryTapAudio}
                          onToggleSelect={toggleSelectAudio}
                        />
                      ))}

                      {audioRemainingCount > 0 && (
                        <div className="p-4 flex justify-center">
                          <button
                            type="button"
                            onClick={() =>
                              setAudioVisibleCount((c) => c + AUDIO_PAGE_SIZE)
                            }
                            className="h-9 px-4 rounded-xl border text-xs font-semibold cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                            style={{
                              backgroundColor: "var(--bg-surface-subtle)",
                              borderColor: "var(--border-subtle)",
                              color: "var(--text-primary)",
                            }}
                          >
                            Load more ({audioRemainingCount} remaining)
                          </button>
                        </div>
                      )}
                    </>
                  )}
                </div>

                {audioSelectionActive && (
                  <div
                    className="px-3 md:px-5 py-2.5 border-t flex items-center justify-between gap-2 shrink-0"
                    style={{
                      backgroundColor: "var(--bg-elevated)",
                      borderColor: "var(--border-strong)",
                    }}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="text-xs font-semibold tabular-nums whitespace-nowrap"
                        style={{ color: "var(--text-primary)" }}
                      >
                        {selectedAudioIds.size} selected
                      </span>
                      <button
                        type="button"
                        onClick={() => setSelectedAudioIds(new Set())}
                        className="text-xs font-medium hover:underline cursor-pointer whitespace-nowrap"
                        style={{ color: "var(--text-muted)" }}
                      >
                        Clear
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={handleBatchAddAudio}
                      className="h-9 px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
                      style={{
                        backgroundColor: "var(--accent)",
                        color: "var(--accent-fg)",
                      }}
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add {selectedAudioIds.size} Tracks</span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
