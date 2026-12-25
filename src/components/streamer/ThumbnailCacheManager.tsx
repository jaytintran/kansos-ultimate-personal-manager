import React, { useCallback, useEffect, useState } from "react";
import { Database, Download, Loader2, Trash2 } from "lucide-react";
import type { StreamItem } from "../../types";
import {
  cacheAllStreamThumbs,
  deleteAllStreamThumbs,
  formatCacheBytes,
  getStreamThumbCacheStats,
  subscribeStreamThumbCache,
  type StreamThumbCacheProgress,
  type StreamThumbCacheStats,
} from "../../utils/streamThumbCache";

interface ThumbnailCacheManagerProps {
  streams: StreamItem[];
  compact?: boolean;
}

export const ThumbnailCacheManager: React.FC<ThumbnailCacheManagerProps> = ({
  streams,
  compact = false,
}) => {
  const [stats, setStats] = useState<StreamThumbCacheStats>({
    cachedCount: 0,
    uncachedCount: 0,
    totalBytes: 0,
  });
  const [isCaching, setIsCaching] = useState(false);
  const [progress, setProgress] = useState<StreamThumbCacheProgress | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  const refreshStats = useCallback(async () => {
    const next = await getStreamThumbCacheStats(streams);
    setStats(next);
  }, [streams]);

  useEffect(() => {
    void refreshStats();
    return subscribeStreamThumbCache(() => {
      void refreshStats();
    });
  }, [refreshStats]);

  useEffect(() => {
    if (!confirmClear) return;
    const t = window.setTimeout(() => setConfirmClear(false), 3500);
    return () => window.clearTimeout(t);
  }, [confirmClear]);

  const handleCacheAll = async () => {
    if (isCaching || stats.uncachedCount === 0) return;
    setConfirmClear(false);
    setIsCaching(true);
    setProgress({ done: 0, total: stats.uncachedCount, cached: 0, failed: 0 });
    try {
      await cacheAllStreamThumbs(streams, (p) => setProgress(p));
    } finally {
      setIsCaching(false);
      setProgress(null);
      void refreshStats();
    }
  };

  const handleDeleteAll = async () => {
    if (isCaching || stats.cachedCount === 0) return;
    if (!confirmClear) {
      setConfirmClear(true);
      return;
    }
    setConfirmClear(false);
    await deleteAllStreamThumbs();
    void refreshStats();
  };

  return (
    <div className={compact ? "space-y-2" : "space-y-2.5"}>
      <div className="flex items-center justify-between gap-2">
        <span
          className={`${compact ? "text-[10.5px]" : "text-[11px]"} font-semibold uppercase tracking-wider inline-flex items-center gap-1.5`}
          style={{ color: "var(--text-muted)" }}
        >
          <Database className="w-3 h-3" />
          <span>Manage Thumbnails Cache</span>
        </span>
        <span
          className={`${compact ? "text-[10.5px]" : "text-[11px]"} font-mono tabular-nums font-medium`}
          style={{ color: "var(--text-secondary)" }}
        >
          {formatCacheBytes(stats.totalBytes)}
        </span>
      </div>

      <div
        className={`rounded-xl border px-2.5 py-2 flex items-center justify-between gap-2 ${
          compact ? "text-[10.5px]" : "text-[11px]"
        }`}
        style={{
          backgroundColor: "var(--bg-surface-subtle)",
          borderColor: "var(--border-subtle)",
          color: "var(--text-secondary)",
        }}
      >
        <span className="font-mono tabular-nums">
          <strong style={{ color: "var(--text-primary)" }}>{stats.cachedCount}</strong>{" "}
          {stats.cachedCount === 1 ? "Thumbnail" : "Thumbnails"} Cached
        </span>
        <span
          className="font-mono tabular-nums"
          style={{
            color: stats.uncachedCount > 0 ? "var(--accent)" : "var(--text-muted)",
          }}
        >
          {stats.uncachedCount} Uncached
        </span>
      </div>

      <div className="grid grid-cols-2 gap-1.5">
        <button
          type="button"
          onClick={() => void handleCacheAll()}
          disabled={isCaching || stats.uncachedCount === 0}
          className={`${compact ? "h-7 text-[11px]" : "h-8 text-xs"} px-2.5 rounded-lg border font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors disabled:opacity-45 disabled:cursor-not-allowed`}
          style={{
            backgroundColor:
              stats.uncachedCount > 0 && !isCaching
                ? "var(--accent-soft)"
                : "var(--bg-surface)",
            borderColor:
              stats.uncachedCount > 0 && !isCaching
                ? "var(--accent)"
                : "var(--border-subtle)",
            color:
              stats.uncachedCount > 0 && !isCaching
                ? "var(--accent)"
                : "var(--text-secondary)",
          }}
        >
          {isCaching ? (
            <>
              <Loader2 className="w-3 h-3 animate-spin" />
              <span className="font-mono tabular-nums">
                {progress ? `${progress.done}/${progress.total}` : "Caching…"}
              </span>
            </>
          ) : (
            <>
              <Download className="w-3 h-3" />
              <span>Cache All</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={() => void handleDeleteAll()}
          disabled={isCaching || stats.cachedCount === 0}
          className={`${compact ? "h-7 text-[11px]" : "h-8 text-xs"} px-2.5 rounded-lg border font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors disabled:opacity-45 disabled:cursor-not-allowed`}
          style={{
            backgroundColor: confirmClear
              ? "color-mix(in srgb, #dc2626 14%, var(--bg-surface))"
              : "var(--bg-surface)",
            borderColor: confirmClear ? "#dc2626" : "var(--border-subtle)",
            color: confirmClear ? "#dc2626" : "var(--text-secondary)",
          }}
        >
          <Trash2 className="w-3 h-3" />
          <span>{confirmClear ? "Confirm?" : "Delete All"}</span>
        </button>
      </div>
    </div>
  );
};
