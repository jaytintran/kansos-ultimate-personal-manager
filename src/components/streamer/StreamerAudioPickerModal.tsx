import React, { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Check, Folder, Headphones, ListMusic, Search, X } from "lucide-react";
import { formatAudioDuration } from "../../lib/audioFormatters";
import type {
  AudioFolderRecord,
  AudioPlaylistRecord,
  AudioTrackRecord,
} from "../../types/audio";
import { BACK_PRIORITY, useBackHandler } from "../../utils/androidBackNav";
import { AudioArtwork } from "../audio/AudioArtwork";

interface StreamerAudioPickerModalProps {
  isOpen: boolean;
  audioTracks: AudioTrackRecord[];
  audioFolders: AudioFolderRecord[];
  audioPlaylists: AudioPlaylistRecord[];
  availableAudioTrackIds: Set<string>;
  existingAudioStreamTrackIds: Set<string>;
  activeTabTrackIds: Set<string>;
  targetTabLabel?: string;
  defaultAddToGrid?: boolean;
  onClose: () => void;
  onConfirm: (selectedTracks: AudioTrackRecord[], addToGrid: boolean) => void;
}

export const StreamerAudioPickerModal: React.FC<
  StreamerAudioPickerModalProps
> = ({
  isOpen,
  audioTracks,
  audioFolders,
  audioPlaylists,
  availableAudioTrackIds,
  existingAudioStreamTrackIds,
  activeTabTrackIds,
  targetTabLabel,
  defaultAddToGrid = true,
  onClose,
  onConfirm,
}) => {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedFolderId, setSelectedFolderId] = useState<string>("all");
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string>("all");
  const [localOnly, setLocalOnly] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [addToGrid, setAddToGrid] = useState(defaultAddToGrid);

  useBackHandler(isOpen, BACK_PRIORITY.MODAL, onClose);

  useEffect(() => {
    if (!isOpen) return;
    setSearchQuery("");
    setSelectedFolderId("all");
    setSelectedPlaylistId("all");
    setLocalOnly(false);
    setSelectedIds(new Set());
    setAddToGrid(defaultAddToGrid);
  }, [isOpen, defaultAddToGrid]);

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

  const playlistTrackIdSet = useMemo(() => {
    if (selectedPlaylistId === "all") return null;
    const pl = audioPlaylists.find((p) => p.id === selectedPlaylistId);
    return pl ? new Set(pl.trackIds) : null;
  }, [audioPlaylists, selectedPlaylistId]);

  const filteredTracks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...audioTracks]
      .filter((tr) => {
        if (localOnly && !availableAudioTrackIds.has(tr.id)) return false;
        if (selectedFolderId !== "all") {
          const fids = tr.folderIds?.length
            ? tr.folderIds
            : tr.folderId
              ? [tr.folderId]
              : [];
          if (!fids.includes(selectedFolderId)) return false;
        }
        if (playlistTrackIdSet && !playlistTrackIdSet.has(tr.id)) {
          return false;
        }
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
    audioTracks,
    searchQuery,
    localOnly,
    availableAudioTrackIds,
    selectedFolderId,
    playlistTrackIdSet,
  ]);

  const trackById = useMemo(() => {
    const map = new Map<string, AudioTrackRecord>();
    for (const tr of audioTracks) map.set(tr.id, tr);
    return map;
  }, [audioTracks]);

  const selectedTracks = useMemo(
    () =>
      Array.from(selectedIds)
        .map((id) => trackById.get(id))
        .filter((t): t is AudioTrackRecord => Boolean(t)),
    [selectedIds, trackById],
  );

  if (!isOpen) return null;

  const toggleTrack = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const allVisibleSelected =
    filteredTracks.length > 0 &&
    filteredTracks.every((tr) => selectedIds.has(tr.id));

  const toggleAllVisible = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allVisibleSelected) {
        for (const tr of filteredTracks) next.delete(tr.id);
      } else {
        for (const tr of filteredTracks) next.add(tr.id);
      }
      return next;
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Import Audio Tracks to Streamer"
    >
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <div
        className="relative z-10 w-full max-w-2xl max-h-[88dvh] rounded-2xl border flex flex-col overflow-hidden"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-strong)",
          boxShadow: "var(--shadow-popover)",
        }}
      >
        {/* Header */}
        <div
          className="px-4 py-3 border-b flex items-center justify-between gap-2 shrink-0"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <div
              className="w-8 h-8 rounded-lg border flex items-center justify-center shrink-0"
              style={{
                backgroundColor: "var(--bg-surface-subtle)",
                borderColor: "var(--border-subtle)",
                color: "var(--accent)",
              }}
            >
              <Headphones className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-sm font-bold truncate">
                Import from Audio Studio
              </h2>
              <p
                className="text-[11px] truncate"
                style={{ color: "var(--text-muted)" }}
              >
                {targetTabLabel
                  ? `Select local or synced tracks to add to Vault & “${targetTabLabel}”`
                  : "Select tracks from Audio Studio to add to Streamer Vault & Grid"}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="h-8 w-8 rounded-lg border flex items-center justify-center cursor-pointer shrink-0"
            style={{
              backgroundColor: "var(--bg-surface-subtle)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
            aria-label="Close audio picker"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Search & Filters */}
        <div
          className="px-4 py-2.5 border-b space-y-2 shrink-0"
          style={{
            backgroundColor: "var(--bg-surface-subtle)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1 min-w-0">
              <Search
                className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                style={{ color: "var(--text-muted)" }}
              />
              <input
                type="text"
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search title, artist, album, format, or tag…"
                className="w-full h-9 pl-8 pr-3 rounded-lg border text-xs outline-none"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              />
            </div>

            <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
              {audioFolders.length > 0 && (
                <div className="relative flex items-center">
                  <Folder
                    className="w-3.5 h-3.5 absolute left-2.5 pointer-events-none"
                    style={{ color: "var(--text-muted)" }}
                  />
                  <select
                    value={selectedFolderId}
                    onChange={(e) => setSelectedFolderId(e.target.value)}
                    aria-label="Filter by audio folder"
                    className="h-9 pl-7 pr-2.5 rounded-lg border text-xs outline-none cursor-pointer max-w-[140px]"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-primary)",
                    }}
                  >
                    <option value="all">All Folders</option>
                    {audioFolders.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {audioPlaylists.length > 0 && (
                <div className="relative flex items-center">
                  <ListMusic
                    className="w-3.5 h-3.5 absolute left-2.5 pointer-events-none"
                    style={{ color: "var(--text-muted)" }}
                  />
                  <select
                    value={selectedPlaylistId}
                    onChange={(e) => setSelectedPlaylistId(e.target.value)}
                    aria-label="Filter by audio playlist"
                    className="h-9 pl-7 pr-2.5 rounded-lg border text-xs outline-none cursor-pointer max-w-[140px]"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-primary)",
                    }}
                  >
                    <option value="all">All Playlists</option>
                    {audioPlaylists.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 text-[11px]">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={toggleAllVisible}
                disabled={filteredTracks.length === 0}
                className="font-medium hover:underline cursor-pointer disabled:opacity-40"
                style={{ color: "var(--accent)" }}
              >
                {allVisibleSelected
                  ? `Deselect visible (${filteredTracks.length})`
                  : `Select all visible (${filteredTracks.length})`}
              </button>
              {selectedIds.size > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedIds(new Set())}
                  className="hover:underline cursor-pointer"
                  style={{ color: "var(--text-muted)" }}
                >
                  Clear ({selectedIds.size})
                </button>
              )}
            </div>

            <label
              className="inline-flex items-center gap-1.5 cursor-pointer select-none"
              style={{ color: "var(--text-secondary)" }}
            >
              <input
                type="checkbox"
                checked={localOnly}
                onChange={(e) => setLocalOnly(e.target.checked)}
                style={{ accentColor: "var(--accent)" }}
              />
              <span>On device only</span>
            </label>
          </div>
        </div>

        {/* Track List */}
        <div className="flex-1 min-h-0 overflow-y-auto divide-y" style={{ borderColor: "var(--border-subtle)" }}>
          {filteredTracks.length === 0 ? (
            <div className="py-12 px-6 text-center space-y-2">
              <Headphones
                className="w-7 h-7 mx-auto"
                style={{ color: "var(--text-muted)" }}
              />
              <p className="text-xs font-medium" style={{ color: "var(--text-primary)" }}>
                {audioTracks.length === 0
                  ? "No audio tracks in Audio Studio yet"
                  : "No audio tracks match these filters"}
              </p>
              <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                {audioTracks.length === 0
                  ? "Add local audio files in Audio Studio first, then import them here."
                  : "Try clearing the search query or folder filter."}
              </p>
            </div>
          ) : (
            filteredTracks.map((track) => {
              const checked = selectedIds.has(track.id);
              const isAvailable = availableAudioTrackIds.has(track.id);
              const inActiveTab = activeTabTrackIds.has(track.id);
              const inVault = existingAudioStreamTrackIds.has(track.id);

              return (
                <button
                  key={track.id}
                  type="button"
                  onClick={() => toggleTrack(track.id)}
                  className="w-full px-4 py-2.5 flex items-center gap-3 text-left transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                  style={{
                    backgroundColor: checked ? "var(--accent-soft)" : undefined,
                  }}
                >
                  <span
                    className="w-4 h-4 rounded border flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: checked
                        ? "var(--accent)"
                        : "var(--bg-surface)",
                      borderColor: checked
                        ? "var(--accent)"
                        : "var(--border-strong)",
                      color: "var(--accent-fg)",
                    }}
                  >
                    {checked && <Check className="w-3 h-3 stroke-[3]" />}
                  </span>

                  <AudioArtwork
                    title={track.title}
                    artist={track.artist}
                    format={track.format}
                    coverDataUrl={track.coverDataUrl}
                    paletteIndex={track.coverPaletteIndex}
                    size="sm"
                    className="w-10 h-10 shrink-0"
                  />

                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="text-xs font-semibold truncate"
                        style={{ color: "var(--text-primary)" }}
                      >
                        {track.title}
                      </span>
                      {inActiveTab ? (
                        <span
                          className="text-[10px] font-medium shrink-0"
                          style={{ color: "var(--accent)" }}
                        >
                          · In tab
                        </span>
                      ) : inVault ? (
                        <span
                          className="text-[10px] font-medium shrink-0"
                          style={{ color: "var(--text-muted)" }}
                        >
                          · In Vault
                        </span>
                      ) : null}
                    </div>
                    <div
                      className="text-[11px] flex items-center gap-1.5 min-w-0 truncate"
                      style={{ color: "var(--text-muted)" }}
                    >
                      <span className="truncate">
                        {track.artist || "Unknown Artist"}
                      </span>
                      {track.album && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="truncate">{track.album}</span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span className="uppercase font-mono text-[10px] shrink-0">
                        {track.format}
                      </span>
                      {track.durationSeconds > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums shrink-0">
                            {formatAudioDuration(track.durationSeconds)}
                          </span>
                        </>
                      )}
                    </div>
                    {!isAvailable && (
                      <div
                        className="inline-flex items-center gap-1 text-[10px] font-medium"
                        style={{ color: "var(--warning)" }}
                      >
                        <AlertTriangle className="w-3 h-3 shrink-0" />
                        <span>Missing audio file locally (can pull or relink after import)</span>
                      </div>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div
          className="px-4 py-3 border-t flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 shrink-0"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <label
            className="inline-flex items-center gap-2 text-xs cursor-pointer select-none"
            style={{ color: "var(--text-secondary)" }}
          >
            <input
              type="checkbox"
              checked={addToGrid}
              onChange={(e) => setAddToGrid(e.target.checked)}
              style={{ accentColor: "var(--accent)" }}
            />
            <span>
              {targetTabLabel
                ? `Also stack into “${targetTabLabel}”`
                : "Also stack into active Streamer tab"}
            </span>
          </label>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-3.5 rounded-lg border text-xs font-medium cursor-pointer"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={selectedTracks.length === 0}
              onClick={() => {
                onConfirm(selectedTracks, addToGrid);
                onClose();
              }}
              className="h-9 px-4 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-45 cursor-pointer"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-fg)",
              }}
            >
              <Headphones className="w-3.5 h-3.5" />
              <span>
                Import {selectedTracks.length > 0 ? `(${selectedTracks.length})` : ""}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
