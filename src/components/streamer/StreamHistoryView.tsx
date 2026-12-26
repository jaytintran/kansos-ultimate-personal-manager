import React, { useEffect, useMemo, useState } from "react";
import {
  Check,
  Clock,
  Copy,
  Download,
  Edit3,
  Headphones,
  History,
  MonitorPlay,
  Play,
  Radio,
  Search,
  Trash2,
  X,
} from "lucide-react";
import type { StreamItem } from "../../types";
import { useCachedStreamThumb } from "../../utils/streamThumbCache";
import {
  buildStreamHistoryMarkdown,
  clearStreamHistory,
  downloadStreamHistoryMarkdown,
  loadStreamHistory,
  pruneOrphanedStreamHistory,
  removeStreamHistoryEntry,
  STREAM_HISTORY_UPDATED_EVENT,
  type StreamHistoryEntry,
  type StreamHistoryGroupMode,
  type StreamHistoryJoinedRow,
} from "../../utils/streamerHistory";

type HistoryFilterKind = "all" | "youtube" | "audio" | "in_progress" | "completed";

interface StreamHistoryViewProps {
  streams: StreamItem[];
  onPlayStream: (streamId: string) => void;
  onEditStream: (stream: StreamItem) => void;
  onResetAllListenStats: () => void;
  onNotify?: (message: string, tone?: "success" | "error") => void;
}

function formatDateTime(ms: number): string {
  return new Date(ms).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function getDateHeading(ms: number): string {
  const d = new Date(ms);
  const now = new Date();
  const dayStart = (dt: Date) =>
    new Date(dt.getFullYear(), dt.getMonth(), dt.getDate()).getTime();
  const diffDays = Math.floor((dayStart(now) - dayStart(d)) / 86400000);
  if (diffDays <= 0) return "Today";
  if (diffDays === 1) return "Yesterday";
  if (diffDays < 7) return "This Week";
  if (diffDays < 30) return "This Month";
  return d.toLocaleDateString(undefined, { year: "numeric", month: "long" });
}

const HistoryThumb: React.FC<{ stream: StreamItem }> = ({ stream }) => {
  const isAudio = stream.sourceType === "audio";
  const cached = useCachedStreamThumb(isAudio ? null : stream);
  const src = isAudio ? null : cached || stream.thumbnailUrl || null;

  return (
    <div
      className="relative w-20 sm:w-24 aspect-video rounded-lg overflow-hidden border shrink-0 flex items-center justify-center"
      style={{
        backgroundColor: "var(--bg-canvas)",
        borderColor: "var(--border-subtle)",
      }}
    >
      {src ? (
        <img
          src={src}
          alt=""
          loading="lazy"
          className="w-full h-full object-cover"
        />
      ) : isAudio ? (
        <Headphones
          className="w-5 h-5 opacity-65"
          style={{ color: "var(--accent)" }}
        />
      ) : (
        <Radio
          className="w-5 h-5 opacity-50"
          style={{ color: "var(--text-muted)" }}
        />
      )}
      <span
        className="absolute bottom-1 right-1 px-1 py-0.5 rounded text-[9px] font-semibold uppercase tracking-wide flex items-center gap-0.5"
        style={{
          backgroundColor: "rgba(0,0,0,0.68)",
          color: "#fff",
        }}
      >
        {isAudio ? (
          <>
            <Headphones className="w-2.5 h-2.5" />
            <span>Audio</span>
          </>
        ) : (
          <MonitorPlay className="w-2.5 h-2.5" />
        )}
      </span>
    </div>
  );
};

export const StreamHistoryView: React.FC<StreamHistoryViewProps> = ({
  streams,
  onPlayStream,
  onEditStream,
  onResetAllListenStats,
  onNotify,
}) => {
  const [entries, setEntries] = useState<StreamHistoryEntry[]>(() =>
    loadStreamHistory(),
  );
  const [query, setQuery] = useState("");
  const [filterKind, setFilterKind] = useState<HistoryFilterKind>("all");
  const [groupMode, setGroupMode] = useState<StreamHistoryGroupMode>("date");
  const [copied, setCopied] = useState(false);
  const [clearModalOpen, setClearModalOpen] = useState(false);

  useEffect(() => {
    const onUpdate = () => setEntries(loadStreamHistory());
    window.addEventListener(STREAM_HISTORY_UPDATED_EVENT, onUpdate);
    window.addEventListener("storage", onUpdate);
    return () => {
      window.removeEventListener(STREAM_HISTORY_UPDATED_EVENT, onUpdate);
      window.removeEventListener("storage", onUpdate);
    };
  }, []);

  const streamById = useMemo(() => {
    const map = new Map<string, StreamItem>();
    for (const s of streams) map.set(s.id, s);
    return map;
  }, [streams]);

  // Prune orphaned history references silently when Vault items are deleted
  useEffect(() => {
    if (streams.length === 0) return;
    pruneOrphanedStreamHistory(new Set(streamById.keys()));
  }, [streamById, streams.length]);

  // Join live StreamItem metadata + include older items with lastListenedAt / listenCount > 0
  const joinedRows = useMemo<StreamHistoryJoinedRow[]>(() => {
    const rows: StreamHistoryJoinedRow[] = [];
    const seenStreamIds = new Set<string>();

    for (const entry of entries) {
      const stream = streamById.get(entry.streamId);
      if (!stream) continue;
      seenStreamIds.add(stream.id);
      const fallbackPct =
        typeof stream.durationSeconds === "number" &&
        stream.durationSeconds > 0 &&
        typeof stream.resumeSeconds === "number" &&
        stream.resumeSeconds > 0
          ? Math.max(
              0,
              Math.min(
                100,
                Math.round((stream.resumeSeconds / stream.durationSeconds) * 100),
              ),
            )
          : null;
      const pct = entry.pct ?? fallbackPct;
      rows.push({
        entryId: entry.id,
        stream,
        at: entry.at,
        pct,
        completed: Boolean(entry.completed || (pct !== null && pct >= 90)),
        listenCount: Math.max(1, stream.listenCount ?? 1),
      });
    }

    // Backfill older listens that existed on StreamItem before the session log started
    for (const stream of streams) {
      if (seenStreamIds.has(stream.id)) continue;
      const count = stream.listenCount ?? 0;
      if (!stream.lastListenedAt && count <= 0) continue;
      const at = stream.lastListenedAt
        ? new Date(stream.lastListenedAt).getTime()
        : new Date(stream.addedAt).getTime();
      if (!Number.isFinite(at)) continue;
      const pct =
        typeof stream.durationSeconds === "number" &&
        stream.durationSeconds > 0 &&
        typeof stream.resumeSeconds === "number" &&
        stream.resumeSeconds > 0
          ? Math.max(
              0,
              Math.min(
                100,
                Math.round((stream.resumeSeconds / stream.durationSeconds) * 100),
              ),
            )
          : null;
      rows.push({
        entryId: `legacy_${stream.id}`,
        stream,
        at,
        pct,
        completed: Boolean(pct !== null && pct >= 90),
        listenCount: Math.max(1, count),
        synthetic: true,
      });
    }

    return rows.sort((a, b) => b.at - a.at);
  }, [entries, streamById, streams]);

  const filteredRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = joinedRows.filter((row) => {
      if (filterKind === "youtube" && row.stream.sourceType === "audio") {
        return false;
      }
      if (filterKind === "audio" && row.stream.sourceType !== "audio") {
        return false;
      }
      if (filterKind === "completed" && !row.completed) return false;
      if (
        filterKind === "in_progress" &&
        (row.completed || row.pct === null || row.pct <= 0)
      ) {
        return false;
      }
      if (!q) return true;
      return (
        (row.stream.title || "").toLowerCase().includes(q) ||
        (row.stream.customLabel || "").toLowerCase().includes(q) ||
        (row.stream.channel || "").toLowerCase().includes(q) ||
        (row.stream.tags || []).some((t) => t.toLowerCase().includes(q))
      );
    });

    if (groupMode === "most_listened") {
      // Deduplicate by streamId for ranking
      const best = new Map<string, StreamHistoryJoinedRow>();
      for (const r of list) {
        const prev = best.get(r.stream.id);
        if (!prev || r.at > prev.at) best.set(r.stream.id, r);
      }
      return Array.from(best.values()).sort(
        (a, b) => b.listenCount - a.listenCount || b.at - a.at,
      );
    }
    return list;
  }, [joinedRows, query, filterKind, groupMode]);

  const groupedSections = useMemo(() => {
    if (groupMode === "all" || groupMode === "most_listened") {
      return [{ label: "", items: filteredRows }];
    }
    const map = new Map<string, StreamHistoryJoinedRow[]>();
    for (const r of filteredRows) {
      const label =
        groupMode === "date"
          ? getDateHeading(r.at)
          : groupMode === "type"
            ? r.stream.sourceType === "audio"
              ? "Local Audio"
              : "YouTube"
            : r.stream.channel || "Unknown Source";
      const arr = map.get(label) || [];
      arr.push(r);
      map.set(label, arr);
    }
    return Array.from(map.entries()).map(([label, items]) => ({
      label,
      items,
    }));
  }, [filteredRows, groupMode]);

  const summary = useMemo(() => {
    const uniqueIds = new Set<string>();
    let totalListens = 0;
    let completedCount = 0;
    for (const r of filteredRows) {
      if (!uniqueIds.has(r.stream.id)) {
        uniqueIds.add(r.stream.id);
        totalListens += r.listenCount;
      }
      if (r.completed) completedCount += 1;
    }
    return {
      uniqueCount: uniqueIds.size,
      totalListens,
      completedCount,
    };
  }, [filteredRows]);

  const handleExportMd = () => {
    const md = buildStreamHistoryMarkdown(filteredRows, groupMode);
    downloadStreamHistoryMarkdown(md);
    onNotify?.("Exported listening history as Markdown", "success");
  };

  const handleCopyMd = async () => {
    const md = buildStreamHistoryMarkdown(filteredRows, groupMode);
    try {
      await navigator.clipboard.writeText(md);
      setCopied(true);
      onNotify?.("Copied history Markdown", "success");
      setTimeout(() => setCopied(false), 1800);
    } catch {
      onNotify?.("Could not access clipboard", "error");
    }
  };

  const handleClearLogOnly = () => {
    clearStreamHistory();
    setClearModalOpen(false);
    onNotify?.("Cleared session history log", "success");
  };

  const handleClearLogAndStats = () => {
    clearStreamHistory();
    onResetAllListenStats();
    setClearModalOpen(false);
    onNotify?.("Cleared history and reset listen counts", "success");
  };

  return (
    <div
      className="flex-1 min-h-0 flex flex-col overflow-hidden"
      style={{ backgroundColor: "var(--bg-canvas)" }}
    >
      {/* Header & Summary Strip */}
      <div
        className="shrink-0 px-4 sm:px-6 py-3.5 border-b space-y-3"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-3 min-w-0">
            <h2
              className="font-display text-base sm:text-lg font-semibold flex items-center gap-2"
              style={{ color: "var(--text-primary)" }}
            >
              <History
                className="w-4 h-4 shrink-0"
                style={{ color: "var(--accent)" }}
              />
              <span>Listening History</span>
            </h2>
            <div
              className="hidden sm:flex items-center gap-2 text-[11px] font-mono tabular-nums"
              style={{ color: "var(--text-muted)" }}
            >
              <span>{summary.uniqueCount} items</span>
              <span>·</span>
              <span>{summary.totalListens} listens</span>
              <span>·</span>
              <span>{summary.completedCount} completed</span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              disabled={filteredRows.length === 0}
              onClick={handleCopyMd}
              title="Copy as Markdown"
              className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[var(--bg-surface-hover)] disabled:opacity-40 cursor-pointer"
              style={{
                backgroundColor: "var(--bg-canvas)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              {copied ? (
                <Check className="w-3.5 h-3.5" style={{ color: "var(--success)" }} />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span className="hidden sm:inline">{copied ? "Copied" : "Copy"}</span>
            </button>
            <button
              type="button"
              disabled={filteredRows.length === 0}
              onClick={handleExportMd}
              title="Export history as Markdown"
              className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[var(--bg-surface-hover)] disabled:opacity-40 cursor-pointer"
              style={{
                backgroundColor: "var(--bg-canvas)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export .md</span>
            </button>
            <button
              type="button"
              disabled={joinedRows.length === 0}
              onClick={() => setClearModalOpen(true)}
              title="Clear listening history"
              className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[var(--bg-surface-hover)] disabled:opacity-40 cursor-pointer"
              style={{
                backgroundColor: "var(--bg-canvas)",
                borderColor: "var(--border-subtle)",
                color: "var(--danger)",
              }}
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear All</span>
            </button>
          </div>
        </div>

        {/* Search + Filter Pills + Group Selector */}
        <div className="flex flex-wrap items-center gap-2">
          <div
            className="flex-1 min-w-[180px] max-w-sm h-8 px-2.5 rounded-lg border flex items-center gap-1.5"
            style={{
              backgroundColor: "var(--bg-canvas)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <Search
              className="w-3.5 h-3.5 shrink-0"
              style={{ color: "var(--text-muted)" }}
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search title, channel, or tag…"
              aria-label="Search listening history"
              className="flex-1 min-w-0 bg-transparent text-xs focus:outline-none"
              style={{ color: "var(--text-primary)" }}
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Clear search"
                className="p-0.5 rounded hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                style={{ color: "var(--text-muted)" }}
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          <div
            className="flex items-center gap-1 overflow-x-auto no-scrollbar"
            role="group"
            aria-label="Filter history"
          >
            {(
              [
                { id: "all", label: "All" },
                { id: "youtube", label: "YouTube" },
                { id: "audio", label: "Audio" },
                { id: "in_progress", label: "In Progress" },
                { id: "completed", label: "Completed" },
              ] as Array<{ id: HistoryFilterKind; label: string }>
            ).map((opt) => {
              const active = filterKind === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setFilterKind(opt.id)}
                  aria-pressed={active}
                  className="h-7 px-2.5 rounded-lg border text-[11px] font-medium shrink-0 cursor-pointer transition-colors"
                  style={{
                    backgroundColor: active
                      ? "var(--accent-soft)"
                      : "var(--bg-canvas)",
                    borderColor: active
                      ? "var(--accent)"
                      : "var(--border-subtle)",
                    color: active ? "var(--accent)" : "var(--text-secondary)",
                  }}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <label className="ml-auto flex items-center gap-1.5 shrink-0">
            <span
              className="text-[11px] font-medium hidden sm:inline"
              style={{ color: "var(--text-muted)" }}
            >
              Group
            </span>
            <select
              value={groupMode}
              onChange={(e) =>
                setGroupMode(e.target.value as StreamHistoryGroupMode)
              }
              aria-label="Group history by"
              className="h-8 px-2.5 rounded-lg border text-xs font-medium outline-none cursor-pointer"
              style={{
                backgroundColor: "var(--bg-canvas)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
            >
              <option value="date">By Date</option>
              <option value="all">All (Recent)</option>
              <option value="most_listened">Most Listened</option>
              <option value="type">By Type</option>
              <option value="channel">By Source</option>
            </select>
          </label>
        </div>
      </div>

      {/* Scrollable History List */}
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-5">
        {filteredRows.length === 0 ? (
          <div
            className="rounded-xl border border-dashed py-14 px-4 text-center space-y-2"
            style={{
              borderColor: "var(--border-subtle)",
              color: "var(--text-muted)",
            }}
          >
            <History className="w-6 h-6 mx-auto opacity-45" />
            <p
              className="text-sm font-medium"
              style={{ color: "var(--text-primary)" }}
            >
              {joinedRows.length === 0
                ? "No listening history yet"
                : "No entries match your filters"}
            </p>
            <p className="text-xs max-w-sm mx-auto">
              {joinedRows.length === 0
                ? "Play any YouTube stream or local audio track for 15 seconds and it will show up here automatically."
                : "Try clearing your search or switching filters."}
            </p>
          </div>
        ) : (
          groupedSections.map((section) => (
            <div key={section.label || "flat"} className="space-y-2">
              {section.label && (
                <div className="flex items-center justify-between px-1">
                  <h3
                    className="text-[11px] font-semibold uppercase tracking-[0.06em]"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {section.label}
                  </h3>
                  <span
                    className="text-[11px] font-mono tabular-nums"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {section.items.length}
                  </span>
                </div>
              )}

              <div
                className="rounded-xl border divide-y overflow-hidden"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                {section.items.map((row) => {
                  const displayTitle =
                    row.stream.customLabel || row.stream.title || "Untitled";
                  const pct = row.pct;

                  return (
                    <div
                      key={row.entryId}
                      className="group p-3 flex items-center gap-3 hover:bg-[var(--bg-surface-hover)] transition-colors"
                    >
                      <HistoryThumb stream={row.stream} />

                      <div className="flex-1 min-w-0 space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div
                              className="text-xs sm:text-[13px] font-semibold truncate"
                              style={{ color: "var(--text-primary)" }}
                            >
                              {displayTitle}
                            </div>
                            <div
                              className="text-[11px] truncate flex items-center gap-1.5"
                              style={{ color: "var(--text-muted)" }}
                            >
                              {row.stream.channel && (
                                <span className="truncate">
                                  {row.stream.channel}
                                </span>
                              )}
                              {row.stream.channel && <span>·</span>}
                              <span className="inline-flex items-center gap-1 shrink-0 font-mono tabular-nums">
                                <Clock className="w-3 h-3 opacity-70" />
                                {formatDateTime(row.at)}
                              </span>
                            </div>
                          </div>

                          <span
                            title={`Listened ${row.listenCount} ${row.listenCount === 1 ? "time" : "times"}`}
                            className="px-2 py-0.5 rounded-md border text-[11px] font-mono tabular-nums shrink-0"
                            style={{
                              backgroundColor: "var(--bg-canvas)",
                              borderColor: "var(--border-subtle)",
                              color: "var(--text-secondary)",
                            }}
                          >
                            ×{row.listenCount}
                          </span>
                        </div>

                        {/* Session progress bar */}
                        <div className="flex items-center gap-2.5">
                          <div
                            className="flex-1 h-1.5 rounded-full overflow-hidden max-w-[260px]"
                            style={{ backgroundColor: "var(--bg-canvas)" }}
                          >
                            <div
                              className="h-full rounded-full transition-all"
                              style={{
                                width: `${pct ?? 100}%`,
                                backgroundColor: row.completed
                                  ? "var(--success)"
                                  : pct === null
                                    ? "var(--border-strong)"
                                    : "var(--accent)",
                                opacity: pct === null ? 0.55 : 1,
                              }}
                            />
                          </div>
                          <span
                            className="text-[11px] font-mono tabular-nums shrink-0"
                            style={{
                              color: row.completed
                                ? "var(--success)"
                                : "var(--text-muted)",
                            }}
                          >
                            {pct !== null ? `${pct}%` : "Played"}
                          </span>
                        </div>
                      </div>

                      {/* Quick Row Actions */}
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => onPlayStream(row.stream.id)}
                          title="Play / Resume in Streamer"
                          aria-label={`Play ${displayTitle}`}
                          className="h-8 w-8 rounded-lg border inline-flex items-center justify-center hover:border-[var(--accent)] hover:bg-[var(--accent-soft)] cursor-pointer transition-colors"
                          style={{
                            backgroundColor: "var(--bg-canvas)",
                            borderColor: "var(--border-subtle)",
                            color: "var(--accent)",
                          }}
                        >
                          <Play className="w-3.5 h-3.5 fill-current" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onEditStream(row.stream)}
                          title="Edit stream details"
                          aria-label={`Edit ${displayTitle}`}
                          className="h-8 w-8 rounded-lg inline-flex items-center justify-center opacity-70 sm:opacity-0 sm:group-hover:opacity-100 hover:bg-[var(--bg-canvas)] cursor-pointer"
                          style={{ color: "var(--text-muted)" }}
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        {!row.synthetic && (
                          <button
                            type="button"
                            onClick={() => removeStreamHistoryEntry(row.entryId)}
                            title="Remove from history"
                            aria-label={`Remove ${displayTitle} from history`}
                            className="h-8 w-8 rounded-lg inline-flex items-center justify-center opacity-70 sm:opacity-0 sm:group-hover:opacity-100 hover:bg-[var(--bg-canvas)] cursor-pointer"
                            style={{ color: "var(--text-muted)" }}
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))
        )}
      </div>

      {/* Clear All Confirmation Modal */}
      {clearModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: "rgba(0,0,0,0.45)" }}
          onClick={() => setClearModalOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Clear listening history"
            className="w-full max-w-sm rounded-2xl border p-5 space-y-4 shadow-2xl"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-strong)",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-1">
              <h3
                className="text-sm font-semibold"
                style={{ color: "var(--text-primary)" }}
              >
                Clear Listening History?
              </h3>
              <p
                className="text-xs leading-relaxed"
                style={{ color: "var(--text-secondary)" }}
              >
                Your saved streams and audio files in Vault will never be
                deleted. Choose how much you want to clear:
              </p>
            </div>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={handleClearLogOnly}
                className="h-9 px-3 rounded-lg border text-xs font-medium hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              >
                Clear session log only (keep ×N counts)
              </button>
              <button
                type="button"
                onClick={handleClearLogAndStats}
                className="h-9 px-3 rounded-lg text-xs font-semibold cursor-pointer"
                style={{
                  backgroundColor: "var(--danger)",
                  color: "#fff",
                }}
              >
                Clear log & reset all listen counts
              </button>
              <button
                type="button"
                onClick={() => setClearModalOpen(false)}
                className="h-8 px-3 rounded-lg text-xs font-medium hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                style={{ color: "var(--text-muted)" }}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
