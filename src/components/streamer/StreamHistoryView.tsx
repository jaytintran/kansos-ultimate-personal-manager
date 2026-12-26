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
  clearLegacyLocalHistory,
  downloadStreamHistoryMarkdown,
  getHistoryDateHeading,
  resolveStreamProgressPct,
  type StreamHistoryGroupMode,
  type StreamHistoryRow,
} from "../../utils/streamerHistory";

type HistoryFilterKind = "all" | "youtube" | "audio" | "in_progress" | "completed";

interface StreamHistoryViewProps {
  streams: StreamItem[];
  onPlayStream: (streamId: string) => void;
  onEditStream: (stream: StreamItem) => void;
  onRemoveFromHistory: (streamId: string) => void;
  onClearAllHistory: () => void;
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
  onRemoveFromHistory,
  onClearAllHistory,
  onNotify,
}) => {
  const [query, setQuery] = useState("");
  const [filterKind, setFilterKind] = useState<HistoryFilterKind>("all");
  const [groupMode, setGroupMode] = useState<StreamHistoryGroupMode>("date");
  const [copied, setCopied] = useState(false);
  const [clearModalOpen, setClearModalOpen] = useState(false);

  // Drop the old local-only 500-entry ring buffer if present
  useEffect(() => {
    clearLegacyLocalHistory();
  }, []);

  // Derive rows directly from R2-synced StreamItem stats (one row per played item, no cap)
  const allRows = useMemo<StreamHistoryRow[]>(() => {
    const rows: StreamHistoryRow[] = [];
    for (const stream of streams) {
      const listenCount = Math.max(0, stream.listenCount ?? 0);
      const pct = resolveStreamProgressPct(stream);
      const hasLastPlayed = Boolean(stream.lastListenedAt);
      if (!hasLastPlayed && listenCount <= 0 && (pct ?? 0) <= 0) {
        continue;
      }
      const rawAt = stream.lastListenedAt
        ? new Date(stream.lastListenedAt).getTime()
        : new Date(stream.addedAt).getTime();
      const at = Number.isFinite(rawAt) ? rawAt : 0;
      const completed = listenCount > 0 || pct === 100;
      rows.push({
        stream,
        at,
        pct,
        completed,
        listenCount,
      });
    }
    return rows.sort((a, b) => b.at - a.at);
  }, [streams]);

  const filteredRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = allRows.filter((row) => {
      if (filterKind === "youtube" && row.stream.sourceType === "audio") {
        return false;
      }
      if (filterKind === "audio" && row.stream.sourceType !== "audio") {
        return false;
      }
      if (filterKind === "completed" && !row.completed) return false;
      if (
        filterKind === "in_progress" &&
        (row.pct === null || row.pct <= 0 || row.pct >= 100)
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
      return list
        .slice()
        .sort(
          (a, b) =>
            b.listenCount - a.listenCount ||
            (b.pct ?? -1) - (a.pct ?? -1) ||
            b.at - a.at,
        );
    }
    return list;
  }, [allRows, query, filterKind, groupMode]);

  const groupedSections = useMemo(() => {
    if (groupMode === "all" || groupMode === "most_listened") {
      return [{ label: "", items: filteredRows }];
    }
    const map = new Map<string, StreamHistoryRow[]>();
    for (const r of filteredRows) {
      const label =
        groupMode === "date"
          ? r.at > 0
            ? getHistoryDateHeading(r.at)
            : "Earlier"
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
    let totalCompletions = 0;
    let completedItems = 0;
    for (const r of filteredRows) {
      totalCompletions += r.listenCount;
      if (r.completed) completedItems += 1;
    }
    return {
      itemCount: filteredRows.length,
      totalCompletions,
      completedItems,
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

  const handleConfirmClearAll = () => {
    onClearAllHistory();
    setClearModalOpen(false);
    onNotify?.("Cleared listening history stats", "success");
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
              <span>{summary.itemCount} items</span>
              <span>·</span>
              <span>{summary.totalCompletions} completions</span>
              <span>·</span>
              <span>{summary.completedItems} completed</span>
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
              disabled={allRows.length === 0}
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
              <option value="most_listened">Most Completed</option>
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
              {allRows.length === 0
                ? "No listening history yet"
                : "No items match your filters"}
            </p>
            <p className="text-xs max-w-sm mx-auto">
              {allRows.length === 0
                ? "Play any YouTube stream or audio track and its progress, last-played time, and completions will sync right here."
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
                      key={row.stream.id}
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
                              {row.stream.channel && row.at > 0 && <span>·</span>}
                              {row.at > 0 && (
                                <span className="inline-flex items-center gap-1 shrink-0 font-mono tabular-nums">
                                  <Clock className="w-3 h-3 opacity-70" />
                                  {formatDateTime(row.at)}
                                </span>
                              )}
                            </div>
                          </div>

                          <span
                            title={`Completed ${row.listenCount} ${row.listenCount === 1 ? "time" : "times"}`}
                            className="px-2 py-0.5 rounded-md border text-[11px] font-mono tabular-nums shrink-0"
                            style={{
                              backgroundColor: "var(--bg-canvas)",
                              borderColor: "var(--border-subtle)",
                              color:
                                row.listenCount > 0
                                  ? "var(--text-secondary)"
                                  : "var(--text-muted)",
                              opacity: row.listenCount > 0 ? 1 : 0.7,
                            }}
                          >
                            ×{row.listenCount}
                          </span>
                        </div>

                        {/* Latest progress bar */}
                        <div className="flex items-center gap-2.5">
                          <div
                            className="flex-1 h-1.5 rounded-full overflow-hidden max-w-[260px]"
                            style={{ backgroundColor: "var(--bg-canvas)" }}
                          >
                            <div
                              className="h-full rounded-full transition-all"
                              style={{
                                width: `${pct ?? 100}%`,
                                backgroundColor:
                                  pct === 100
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
                              color:
                                pct === 100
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
                        <button
                          type="button"
                          onClick={() => {
                            onRemoveFromHistory(row.stream.id);
                            onNotify?.("Removed from listening history", "success");
                          }}
                          title="Remove from history (keeps item in Vault)"
                          aria-label={`Remove ${displayTitle} from history`}
                          className="h-8 w-8 rounded-lg inline-flex items-center justify-center opacity-70 sm:opacity-0 sm:group-hover:opacity-100 hover:bg-[var(--bg-canvas)] cursor-pointer"
                          style={{ color: "var(--text-muted)" }}
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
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
                This resets last-played times, progress percentages, and
                completion counts on all items. Your saved streams and audio
                files in Vault stay untouched.
              </p>
            </div>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={handleConfirmClearAll}
                className="h-9 px-3 rounded-lg text-xs font-semibold cursor-pointer"
                style={{
                  backgroundColor: "var(--danger)",
                  color: "#fff",
                }}
              >
                Clear History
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
