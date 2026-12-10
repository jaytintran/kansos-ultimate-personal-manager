import React, { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Check,
  FolderKanban,
  Headphones,
  Link2,
  Loader2,
  MonitorPlay,
  Plus,
  Search,
  X,
} from "lucide-react";
import type { StreamItem } from "../../types";
import type { AudioTrackRecord } from "../../types/audio";
import { BACK_PRIORITY, useBackHandler } from "../../utils/androidBackNav";
import {
  findMatchedAudioTrack,
  isAudioStreamItem,
} from "../../utils/streamerAudio";
import { AudioArtwork } from "../audio/AudioArtwork";

type AddSourceTab = "url" | "vault" | "audio";

interface StreamerAddSourceModalProps {
  isOpen: boolean;
  targetTabLabel: string;
  streams: StreamItem[];
  activeTabStreamIdSet: Set<string>;
  audioTrackById: Map<string, AudioTrackRecord>;
  availableAudioTrackIds: Set<string>;
  audioTracksCount: number;
  onClose: () => void;
  onQuickAddUrl: (rawUrl: string) => Promise<boolean>;
  onPickVaultStream: (streamId: string) => void;
  onOpenAudioPicker: () => void;
}

export const StreamerAddSourceModal: React.FC<StreamerAddSourceModalProps> = ({
  isOpen,
  targetTabLabel,
  streams,
  activeTabStreamIdSet,
  audioTrackById,
  availableAudioTrackIds,
  audioTracksCount,
  onClose,
  onQuickAddUrl,
  onPickVaultStream,
  onOpenAudioPicker,
}) => {
  const [activeTab, setActiveTab] = useState<AddSourceTab>("url");
  const [urlInput, setUrlInput] = useState("");
  const [submittingUrl, setSubmittingUrl] = useState(false);
  const [vaultQuery, setVaultQuery] = useState("");

  useBackHandler(isOpen, BACK_PRIORITY.MODAL, onClose);

  useEffect(() => {
    if (!isOpen) return;
    setActiveTab("url");
    setUrlInput("");
    setSubmittingUrl(false);
    setVaultQuery("");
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
      .sort((a, b) => b.addedAt.localeCompare(a.addedAt));
  }, [streams, vaultQuery]);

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

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label={`Add stream to ${targetTabLabel}`}
    >
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <div
        className="relative z-10 w-full max-w-xl max-h-[86dvh] rounded-2xl border flex flex-col overflow-hidden"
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
          <div className="min-w-0">
            <h2 className="font-display text-sm font-bold truncate">
              Add to “{targetTabLabel}”
            </h2>
            <p
              className="text-[11px] truncate"
              style={{ color: "var(--text-muted)" }}
            >
              Paste YouTube links, pick from Vault, or import Audio Studio tracks
            </p>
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
            aria-label="Close add source modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Source Switcher */}
        <div
          className="px-4 py-2 border-b grid grid-cols-3 gap-1.5 shrink-0"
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
            aria-selected={activeTab === "url"}
            onClick={() => setActiveTab("url")}
            className="h-8 px-2 rounded-lg border text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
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
            aria-selected={activeTab === "vault"}
            onClick={() => setActiveTab("vault")}
            className="h-8 px-2 rounded-lg border text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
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
            <span className="truncate">Vault ({streams.length})</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "audio"}
            onClick={() => setActiveTab("audio")}
            className="h-8 px-2 rounded-lg border text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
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
            <span className="truncate">Audio ({audioTracksCount})</span>
          </button>
        </div>

        {/* Body */}
        {activeTab === "url" && (
          <form onSubmit={handleUrlSubmit} className="p-4 space-y-3">
            <div className="space-y-1.5">
              <label
                className="text-xs font-medium block"
                style={{ color: "var(--text-secondary)" }}
              >
                YouTube URL or multiple URLs (one per line or space-separated)
              </label>
              <textarea
                autoFocus
                rows={3}
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="https://youtube.com/watch?v=... (supports ?t= timestamps)"
                className="w-full px-3 py-2 rounded-xl border text-xs font-mono outline-none resize-y"
                style={{
                  backgroundColor: "var(--bg-surface-subtle)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              />
            </div>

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
                type="submit"
                disabled={!urlInput.trim() || submittingUrl}
                className="h-9 px-4 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-45 cursor-pointer"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-fg)",
                }}
              >
                {submittingUrl ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Plus className="w-3.5 h-3.5" />
                )}
                <span>{submittingUrl ? "Adding…" : "Add to Tab"}</span>
              </button>
            </div>
          </form>
        )}

        {activeTab === "vault" && (
          <div className="flex-1 min-h-0 flex flex-col">
            <div
              className="px-4 py-2.5 border-b shrink-0"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <div className="relative">
                <Search
                  className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  style={{ color: "var(--text-muted)" }}
                />
                <input
                  type="text"
                  autoFocus
                  value={vaultQuery}
                  onChange={(e) => setVaultQuery(e.target.value)}
                  placeholder="Filter Vault streams by title, channel, topic, or tag…"
                  className="w-full h-9 pl-8 pr-3 rounded-lg border text-xs outline-none"
                  style={{
                    backgroundColor: "var(--bg-surface-subtle)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }}
                />
              </div>
            </div>

            <div
              className="flex-1 min-h-0 overflow-y-auto divide-y"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              {filteredVaultStreams.length === 0 ? (
                <div className="py-10 px-6 text-center text-xs" style={{ color: "var(--text-muted)" }}>
                  {streams.length === 0
                    ? "Your Vault has no saved streams yet."
                    : "No Vault streams match your search."}
                </div>
              ) : (
                filteredVaultStreams.map((stream) => {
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
                  const inTab = activeTabStreamIdSet.has(stream.id);

                  return (
                    <button
                      key={stream.id}
                      type="button"
                      onClick={() => {
                        onPickVaultStream(stream.id);
                      }}
                      className="w-full px-4 py-2.5 flex items-center gap-3 text-left hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer"
                    >
                      <div
                        className="w-14 h-8 rounded-md overflow-hidden border shrink-0 flex items-center justify-center"
                        style={{
                          backgroundColor: "var(--bg-surface-subtle)",
                          borderColor: "var(--border-subtle)",
                        }}
                      >
                        {isAudio ? (
                          <AudioArtwork
                            title={matchedTrack?.title || title}
                            artist={
                              matchedTrack?.artist ||
                              stream.channel ||
                              "Local Audio"
                            }
                            format={
                              matchedTrack?.format ||
                              stream.audioFormat ||
                              "mp3"
                            }
                            coverDataUrl={matchedTrack?.coverDataUrl ?? null}
                            paletteIndex={matchedTrack?.coverPaletteIndex ?? 0}
                            aspect="video"
                            size="sm"
                            className="w-full h-full rounded-none border-0"
                          />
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
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span
                            className="text-xs font-medium truncate"
                            style={{ color: "var(--text-primary)" }}
                          >
                            {title}
                          </span>
                          {inTab && (
                            <span
                              className="text-[10px] font-medium shrink-0 inline-flex items-center gap-0.5"
                              style={{ color: "var(--accent)" }}
                            >
                              <Check className="w-3 h-3" />
                              In tab
                            </span>
                          )}
                        </div>
                        <div
                          className="text-[11px] flex items-center gap-1.5 truncate"
                          style={{ color: "var(--text-muted)" }}
                        >
                          <span className="truncate">
                            {stream.channel ||
                              (isAudio ? "Audio Studio" : "YouTube")}
                          </span>
                          {stream.category && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="truncate">{stream.category}</span>
                            </>
                          )}
                          {isAudio && !isAudioAvailable && (
                            <span
                              className="inline-flex items-center gap-0.5 shrink-0 font-medium"
                              style={{ color: "var(--warning)" }}
                            >
                              <AlertTriangle className="w-3 h-3" />
                              Missing file
                            </span>
                          )}
                        </div>
                      </div>

                      <span
                        className="h-7 px-2.5 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 shrink-0"
                        style={{
                          backgroundColor: "var(--bg-surface)",
                          borderColor: "var(--border-subtle)",
                          color: "var(--accent)",
                        }}
                      >
                        <Plus className="w-3 h-3" />
                        <span>{inTab ? "Layer" : "Add"}</span>
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        )}

        {activeTab === "audio" && (
          <div className="p-6 text-center space-y-3.5">
            <div
              className="w-11 h-11 rounded-2xl border flex items-center justify-center mx-auto"
              style={{
                backgroundColor: "var(--bg-surface-subtle)",
                borderColor: "var(--border-subtle)",
                color: "var(--accent)",
              }}
            >
              <Headphones className="w-5 h-5" />
            </div>
            <div className="space-y-1 max-w-sm mx-auto">
              <h3 className="font-display text-sm font-bold">
                Import Audio Studio Tracks
              </h3>
              <p
                className="text-xs leading-relaxed"
                style={{ color: "var(--text-secondary)" }}
              >
                Pick one or multiple tracks from Audio Studio to save into
                Streamer Vault and stack straight into “{targetTabLabel}” with
                independent volume, speed, and loop controls.
              </p>
            </div>
            <div className="flex items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenAudioPicker();
                }}
                className="h-9 px-4 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-fg)",
                }}
              >
                <Headphones className="w-3.5 h-3.5" />
                <span>Browse Audio Library ({audioTracksCount})</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
