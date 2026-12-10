import {
  AlertTriangle,
  Cloud,
  CloudDownload,
  CloudUpload,
  GitMerge,
  HardDrive,
  Loader2,
  X,
} from "lucide-react";
import React from "react";
import type { AudioSyncConflictCounts } from "../lib/audioSync";
import type { BookSyncConflictCounts } from "../lib/bookSync";
import type { R2WorkspaceItemCounts } from "../types";

export type R2ConflictAction = "pull-and-push" | "pull" | "overwrite" | "cancel";

export type R2ConflictReason = "fresh-device" | "remote-newer";

export type R2PushConflictModalProps =
  | {
      isOpen: boolean;
      mode: "books";
      reason: R2ConflictReason;
      cloudTimestamp: number | null;
      localTimestamp: number | null;
      cloudCounts: BookSyncConflictCounts;
      localCounts: BookSyncConflictCounts;
      busyAction: R2ConflictAction | null;
      onAction: (action: R2ConflictAction) => void;
    }
  | {
      isOpen: boolean;
      mode: "audio";
      reason: R2ConflictReason;
      cloudTimestamp: number | null;
      localTimestamp: number | null;
      cloudCounts: AudioSyncConflictCounts;
      localCounts: AudioSyncConflictCounts;
      busyAction: R2ConflictAction | null;
      onAction: (action: R2ConflictAction) => void;
    }
  | {
      isOpen: boolean;
      mode: "workspace";
      reason: R2ConflictReason;
      cloudTimestamp: string | null;
      localTimestamp: string | null;
      cloudCounts: R2WorkspaceItemCounts;
      localCounts: R2WorkspaceItemCounts;
      busyAction: R2ConflictAction | null;
      onAction: (action: R2ConflictAction) => void;
    };

function formatSyncTimestamp(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === "") {
    return "Never synced on this device";
  }
  const ms = typeof value === "number" ? value : Date.parse(value);
  if (!Number.isFinite(ms) || ms <= 0) {
    return "Never synced on this device";
  }
  return new Date(ms).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function CountRow({
  label,
  value,
}: {
  label: string;
  value: number;
}): React.ReactElement {
  return (
    <div className="flex items-center justify-between gap-2 text-xs">
      <span style={{ color: "var(--text-secondary)" }}>{label}</span>
      <span
        className="font-mono tabular-nums font-medium"
        style={{ color: "var(--text-primary)" }}
      >
        {value.toLocaleString()}
      </span>
    </div>
  );
}

export const R2PushConflictModal: React.FC<R2PushConflictModalProps> = (
  props,
) => {
  if (!props.isOpen) return null;

  const { mode, reason, busyAction, onAction } = props;
  const isBusy = busyAction !== null;
  const isBooks = mode === "books";
  const isAudio = mode === "audio";
  const isMedia = isBooks || isAudio;
  const isFreshDevice = reason === "fresh-device";

  const title = isFreshDevice
    ? isBooks
      ? "Existing Book Library Found in Cloud"
      : isAudio
        ? "Existing Audio Library Found in Cloud"
        : "Existing Workspace Backup Found in Cloud"
    : isBooks
      ? "Cloud Book Library Is Newer"
      : isAudio
        ? "Cloud Audio Library Is Newer"
        : "Cloud Workspace Is Newer";

  const subtitle = isFreshDevice
    ? isBooks
      ? "This device hasn't synced with Cloudflare R2 yet, and an existing book backup is already stored in the cloud. Pulling first avoids overwriting books or reading progress from your other devices."
      : isAudio
        ? "This device hasn't synced with Cloudflare R2 yet, and an existing audio library backup is already stored in the cloud. Pulling first avoids overwriting tracks, folders, playlists, or presets from your other devices."
        : "This device hasn't synced with Cloudflare R2 yet, and an existing workspace backup is already stored in the cloud. Choose whether to pull & merge before pushing or overwrite it."
    : isBooks
      ? "Another device pushed newer changes to your Cloudflare R2 book library since your last sync here. Pull & merge first so you don't overwrite newer books, folders, or annotations."
      : isAudio
        ? "Another device pushed newer changes to your Cloudflare R2 audio library since your last sync here. Pull & merge first so you don't overwrite newer tracks, playlists, or mixes."
        : "Another device pushed newer updates to your Cloudflare R2 workspace since your last sync here. Choose Pull & Push to merge newer changes, Pull to replace local data, or Push Overwrite.";

  const renderCounts = (
    counts:
      | BookSyncConflictCounts
      | AudioSyncConflictCounts
      | R2WorkspaceItemCounts,
  ) => {
    if (isBooks) {
      const c = counts as BookSyncConflictCounts;
      return (
        <div className="space-y-1.5 pt-2 border-t border-[var(--border-subtle)]">
          <CountRow label="Books" value={c.books} />
          <CountRow label="Files synced" value={c.files} />
          <CountRow label="Folders" value={c.folders} />
          <CountRow label="Highlights" value={c.highlights} />
        </div>
      );
    }
    if (isAudio) {
      const c = counts as AudioSyncConflictCounts;
      return (
        <div className="space-y-1.5 pt-2 border-t border-[var(--border-subtle)]">
          <CountRow label="Tracks" value={c.tracks} />
          <CountRow label="Audio files" value={c.files} />
          <CountRow label="Folders" value={c.folders} />
          <CountRow label="Playlists" value={c.playlists} />
        </div>
      );
    }
    const c = counts as R2WorkspaceItemCounts;
    return (
      <div className="space-y-1.5 pt-2 border-t border-[var(--border-subtle)]">
        <CountRow label="Notes" value={c.notes} />
        <CountRow label="Tasks & events" value={c.entries} />
        <CountRow label="List items" value={c.listItems} />
        <CountRow label="Habits" value={c.habits} />
        <CountRow label="Streams" value={c.streams} />
        <CountRow label="AI chats" value={c.aiChats} />
        <CountRow label="Contacts" value={c.contacts} />
      </div>
    );
  };

  return (
    <div
      className="fixed inset-0 z-[95] flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-xs p-0 sm:p-4"
      onClick={() => {
        if (!isBusy) onAction("cancel");
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl border shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-strong)",
        }}
      >
        <div
          className="sm:hidden w-10 h-1.5 rounded-full mx-auto mt-3 shrink-0"
          style={{ backgroundColor: "var(--border-strong)" }}
        />

        {/* Header */}
        <div
          className="px-5 py-4 border-b flex items-start justify-between gap-3 shrink-0"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div className="flex items-start gap-3 min-w-0">
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5 border"
              style={{
                backgroundColor:
                  "color-mix(in srgb, var(--warning) 14%, transparent)",
                borderColor:
                  "color-mix(in srgb, var(--warning) 40%, transparent)",
                color: "var(--warning)",
              }}
            >
              <AlertTriangle className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div
                className="text-[11px] font-mono uppercase tracking-wider font-semibold"
                style={{ color: "var(--warning)" }}
              >
                {isBooks
                  ? "Book Sync R2 Guard"
                  : isAudio
                    ? "Audio Sync R2 Guard"
                    : "Workspace Sync R2 Guard"}
              </div>
              <h2
                className="font-display text-base font-semibold mt-0.5 leading-snug"
                style={{ color: "var(--text-primary)" }}
              >
                {title}
              </h2>
            </div>
          </div>

          <button
            type="button"
            disabled={isBusy}
            onClick={() => onAction("cancel")}
            aria-label="Close sync conflict dialog"
            className="min-w-[36px] min-h-[36px] -mr-1 -mt-1 inline-flex items-center justify-center rounded-lg cursor-pointer disabled:opacity-40 hover:bg-[var(--bg-surface-hover)]"
            style={{ color: "var(--text-muted)" }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 overflow-y-auto">
          <p
            className="text-xs leading-relaxed"
            style={{ color: "var(--text-secondary)" }}
          >
            {subtitle}
          </p>

          {/* Cloud vs Local Comparison */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Cloud Card */}
            <div
              className="p-3.5 rounded-xl border space-y-2.5"
              style={{
                backgroundColor: "var(--bg-surface-subtle)",
                borderColor:
                  "color-mix(in srgb, var(--accent) 45%, var(--border-subtle))",
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold">
                  <Cloud className="w-3.5 h-3.5" style={{ color: "var(--accent)" }} />
                  <span style={{ color: "var(--text-primary)" }}>
                    Cloudflare R2
                  </span>
                </div>
                <span
                  className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded"
                  style={{
                    backgroundColor: "var(--accent-soft)",
                    color: "var(--accent)",
                  }}
                >
                  {isFreshDevice ? "Existing" : "Ahead"}
                </span>
              </div>
              <div className="text-[11px] leading-snug">
                <div style={{ color: "var(--text-muted)" }}>Last updated</div>
                <div
                  className="font-mono tabular-nums mt-0.5 font-medium"
                  style={{ color: "var(--text-primary)" }}
                >
                  {formatSyncTimestamp(props.cloudTimestamp)}
                </div>
              </div>
              {renderCounts(props.cloudCounts)}
            </div>

            {/* Local Card */}
            <div
              className="p-3.5 rounded-xl border space-y-2.5"
              style={{
                backgroundColor: "var(--bg-surface-subtle)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold">
                  <HardDrive
                    className="w-3.5 h-3.5"
                    style={{ color: "var(--text-secondary)" }}
                  />
                  <span style={{ color: "var(--text-primary)" }}>
                    This Device
                  </span>
                </div>
                <span
                  className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded border"
                  style={{
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-muted)",
                  }}
                >
                  Local
                </span>
              </div>
              <div className="text-[11px] leading-snug">
                <div style={{ color: "var(--text-muted)" }}>Last synced</div>
                <div
                  className="font-mono tabular-nums mt-0.5 font-medium"
                  style={{ color: "var(--text-primary)" }}
                >
                  {formatSyncTimestamp(props.localTimestamp)}
                </div>
              </div>
              {renderCounts(props.localCounts)}
            </div>
          </div>

          {/* Actions */}
          <div className="space-y-2 pt-1">
            <button
              type="button"
              disabled={isBusy}
              onClick={() => onAction("pull-and-push")}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-55 transition-opacity"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-fg)",
              }}
            >
              {busyAction === "pull-and-push" ? (
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              ) : (
                <GitMerge className="w-4 h-4 shrink-0" />
              )}
              <span>
                {busyAction === "pull-and-push"
                  ? "Pulling & Merging, then Pushing..."
                  : isMedia
                    ? "Pull & Merge then Push (Recommended)"
                    : "Pull & Push (Merge Newer Items, Recommended)"}
              </span>
            </button>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                disabled={isBusy}
                onClick={() => onAction("pull")}
                className="min-h-[40px] px-3.5 py-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-55 hover:bg-[var(--bg-surface-hover)]"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-strong)",
                  color: "var(--text-primary)",
                }}
              >
                {busyAction === "pull" ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                ) : (
                  <CloudDownload className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>
                  {busyAction === "pull"
                    ? "Pulling..."
                    : isMedia
                      ? "Pull Only"
                      : "Pull"}
                </span>
              </button>

              <button
                type="button"
                disabled={isBusy}
                onClick={() => onAction("overwrite")}
                className="min-h-[40px] px-3.5 py-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-55 hover:bg-[var(--bg-surface-hover)]"
                style={{
                  backgroundColor:
                    "color-mix(in srgb, var(--danger) 8%, var(--bg-surface))",
                  borderColor:
                    "color-mix(in srgb, var(--danger) 45%, var(--border-subtle))",
                  color: "var(--danger)",
                }}
              >
                {busyAction === "overwrite" ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                ) : (
                  <CloudUpload className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>
                  {busyAction === "overwrite"
                    ? "Overwriting..."
                    : isMedia
                      ? "Overwrite"
                      : "Push Overwrite"}
                </span>
              </button>
            </div>

            <button
              type="button"
              disabled={isBusy}
              onClick={() => onAction("cancel")}
              className="w-full min-h-[38px] px-3 py-2 rounded-xl text-xs font-medium cursor-pointer disabled:opacity-50 hover:bg-[var(--bg-surface-hover)]"
              style={{ color: "var(--text-secondary)" }}
            >
              Cancel
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
