import { CloudDownload, CloudUpload, Loader2, X } from "lucide-react";
import React from "react";
import {
  useAudioSync,
  useAudioSyncProgress,
} from "../../context/AudioSyncContext";
import { formatFileSize } from "../../lib/formatters";

interface AudioSyncProgressBannerProps {
  compact?: boolean;
  className?: string;
}

export const AudioSyncProgressBanner: React.FC<AudioSyncProgressBannerProps> = ({
  compact = false,
  className = "",
}) => {
  const { cancelSync } = useAudioSync();
  const syncProgress = useAudioSyncProgress();
  if (!syncProgress) return null;

  const pct =
    syncProgress.totalBytes > 0
      ? Math.min(
          100,
          Math.max(
            2,
            Math.round(
              (syncProgress.bytesTransferred / syncProgress.totalBytes) * 100,
            ),
          ),
        )
      : syncProgress.totalItems > 0
        ? Math.min(
            100,
            Math.max(
              5,
              Math.round(
                (syncProgress.currentItem / syncProgress.totalItems) * 100,
              ),
            ),
          )
        : 20;

  const isCancelling = syncProgress.phase === "cancelling";
  const Icon = syncProgress.direction === "push" ? CloudUpload : CloudDownload;

  return (
    <div
      role="status"
      aria-live="polite"
      className={`border border-[var(--border-subtle)] bg-[var(--bg-surface)] ${
        compact ? "px-4 sm:px-6 py-2.5 border-x-0 border-t-0" : "rounded-xl p-3"
      } ${className}`}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          {isCancelling ? (
            <Loader2 className="w-4 h-4 text-[var(--text-muted)] animate-spin shrink-0" />
          ) : (
            <Icon className="w-4 h-4 text-[var(--accent)] shrink-0" />
          )}
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-medium text-[var(--text-primary)] truncate">
                {syncProgress.message}
              </span>
              <span className="font-mono tabular-nums text-[11px] text-[var(--text-secondary)] shrink-0">
                {syncProgress.totalBytes > 0
                  ? `${formatFileSize(syncProgress.bytesTransferred)} / ${formatFileSize(syncProgress.totalBytes)} (${pct}%)`
                  : syncProgress.totalItems > 0
                    ? `${syncProgress.currentItem}/${syncProgress.totalItems}`
                    : ""}
              </span>
            </div>
            <div className="mt-1.5 h-1.5 w-full rounded-full bg-[var(--border-subtle)] overflow-hidden">
              <div
                className="h-full rounded-full bg-[var(--accent)] transition-all duration-150"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        </div>

        <button
          type="button"
          disabled={isCancelling}
          onClick={cancelSync}
          className="h-7 px-2.5 rounded-md border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[11px] font-medium text-[var(--text-primary)] hover:border-[var(--danger)] hover:text-[var(--danger)] disabled:opacity-50 inline-flex items-center gap-1 shrink-0 cursor-pointer"
        >
          <X className="w-3 h-3" />
          <span>{isCancelling ? "Cancelling…" : "Cancel"}</span>
        </button>
      </div>
    </div>
  );
};
