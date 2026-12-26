import type { StreamItem } from "../types";

export const LEGACY_STREAM_HISTORY_STORAGE_KEY = "kanso_streamer_history_v1";

export interface StreamHistoryRow {
  stream: StreamItem;
  at: number;
  pct: number | null;
  completed: boolean;
  listenCount: number;
}

export type StreamHistoryGroupMode =
  | "date"
  | "all"
  | "most_listened"
  | "type"
  | "channel";

export function computeStreamProgressPct(
  currentTime: number,
  duration: number,
  completed?: boolean,
): number | null {
  if (completed) return 100;
  if (!Number.isFinite(duration) || duration <= 0) return null;
  const safeCur = Number.isFinite(currentTime) && currentTime > 0 ? currentTime : 0;
  const ratio = Math.round((safeCur / duration) * 100);
  return Math.max(0, Math.min(100, ratio));
}

export function resolveStreamProgressPct(stream: StreamItem): number | null {
  if (
    typeof stream.lastProgressPct === "number" &&
    Number.isFinite(stream.lastProgressPct)
  ) {
    return Math.max(0, Math.min(100, Math.round(stream.lastProgressPct)));
  }
  if (
    typeof stream.durationSeconds === "number" &&
    stream.durationSeconds > 0 &&
    typeof stream.resumeSeconds === "number" &&
    stream.resumeSeconds > 0
  ) {
    return Math.max(
      0,
      Math.min(
        100,
        Math.round((stream.resumeSeconds / stream.durationSeconds) * 100),
      ),
    );
  }
  return null;
}

export function clearLegacyLocalHistory(): void {
  if (typeof localStorage === "undefined") return;
  try {
    if (localStorage.getItem(LEGACY_STREAM_HISTORY_STORAGE_KEY) !== null) {
      localStorage.removeItem(LEGACY_STREAM_HISTORY_STORAGE_KEY);
    }
  } catch {
    // ignore storage access errors
  }
}

function formatDateTime(ms: number): string {
  return new Date(ms).toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function getHistoryDateHeading(ms: number): string {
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

export function buildStreamHistoryMarkdown(
  rows: StreamHistoryRow[],
  groupMode: StreamHistoryGroupMode,
): string {
  const lines: string[] = [
    "# Listening History",
    "",
    `_Exported ${formatDateTime(Date.now())} · ${rows.length} ${rows.length === 1 ? "item" : "items"}_`,
    "",
  ];

  const renderLine = (r: StreamHistoryRow) => {
    const title = (r.stream.customLabel || r.stream.title || "Untitled").replace(
      /\]/g,
      "\\]",
    );
    const titlePart =
      r.stream.sourceType !== "audio" && r.stream.url
        ? `[${title}](${r.stream.url})`
        : `**${title}**`;
    const channelPart = r.stream.channel ? ` — ${r.stream.channel}` : "";
    const pctPart = r.pct !== null ? `${r.pct}%` : "Played";
    const countPart = `×${r.listenCount}`;
    const when = formatDateTime(r.at);
    return `- ${titlePart}${channelPart} · ${pctPart} · ${countPart} · ${when}`;
  };

  if (groupMode === "all" || groupMode === "most_listened") {
    for (const r of rows) lines.push(renderLine(r));
    return lines.join("\n").trim() + "\n";
  }

  const buckets = new Map<string, StreamHistoryRow[]>();
  for (const r of rows) {
    const label =
      groupMode === "date"
        ? getHistoryDateHeading(r.at)
        : groupMode === "type"
          ? r.stream.sourceType === "audio"
            ? "Local Audio"
            : "YouTube"
          : r.stream.channel || "Unknown Source";
    const arr = buckets.get(label) || [];
    arr.push(r);
    buckets.set(label, arr);
  }

  for (const [heading, items] of buckets.entries()) {
    lines.push(`## ${heading} (${items.length})`);
    lines.push("");
    for (const r of items) lines.push(renderLine(r));
    lines.push("");
  }
  return lines.join("\n").trim() + "\n";
}

export function downloadStreamHistoryMarkdown(markdown: string): void {
  const dateKey = new Date().toISOString().slice(0, 10);
  const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `streamer-history-${dateKey}.md`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
