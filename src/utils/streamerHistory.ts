import type { StreamItem } from "../types";

export interface StreamHistoryEntry {
  /** Unique compact ID for single-row deletion */
  id: string;
  /** Reference to StreamItem.id (metadata joined live — zero duplication) */
  streamId: string;
  /** Epoch ms when this session was last listened */
  at: number;
  /** 0..100 integer session completion percentage, or null when duration is unknown (e.g. live) */
  pct: number | null;
  /** Optional known duration in seconds (cached only if present) */
  durationSec?: number;
  /** Whether the session reached completion (>= 90% or ended event) */
  completed?: boolean;
}

export const STREAM_HISTORY_STORAGE_KEY = "kanso_streamer_history_v1";
export const STREAM_HISTORY_UPDATED_EVENT = "kanso-streamer-history-updated";
/** Permanently bounded ring buffer (~35–50 KB max in localStorage, 0 bytes in IndexedDB) */
export const MAX_STREAM_HISTORY_ENTRIES = 500;
/** Merge repeated plays/pauses of the same stream within 20 minutes into one session */
const SESSION_MERGE_WINDOW_MS = 20 * 60 * 1000;

function emitHistoryUpdated(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(STREAM_HISTORY_UPDATED_EVENT));
  }
}

function computePct(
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

export function loadStreamHistory(): StreamHistoryEntry[] {
  if (typeof localStorage === "undefined") return [];
  try {
    const raw = localStorage.getItem(STREAM_HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (e): e is StreamHistoryEntry =>
          Boolean(e) &&
          typeof e.id === "string" &&
          typeof e.streamId === "string" &&
          typeof e.at === "number" &&
          Number.isFinite(e.at),
      )
      .sort((a, b) => b.at - a.at)
      .slice(0, MAX_STREAM_HISTORY_ENTRIES);
  } catch {
    return [];
  }
}

function saveStreamHistory(entries: StreamHistoryEntry[]): void {
  if (typeof localStorage === "undefined") return;
  try {
    const capped = entries
      .slice()
      .sort((a, b) => b.at - a.at)
      .slice(0, MAX_STREAM_HISTORY_ENTRIES);
    localStorage.setItem(STREAM_HISTORY_STORAGE_KEY, JSON.stringify(capped));
    emitHistoryUpdated();
  } catch {
    // ignore quota errors safely
  }
}

export function recordStreamHistorySession(params: {
  streamId: string;
  currentTime: number;
  duration: number;
  completed?: boolean;
}): { isNewSession: boolean; entry: StreamHistoryEntry } {
  const now = Date.now();
  const pct = computePct(params.currentTime, params.duration, params.completed);
  const durSec =
    Number.isFinite(params.duration) && params.duration > 0
      ? Math.floor(params.duration)
      : undefined;

  const existing = loadStreamHistory();
  const mergeIdx = existing.findIndex(
    (e) =>
      e.streamId === params.streamId && now - e.at <= SESSION_MERGE_WINDOW_MS,
  );

  if (mergeIdx >= 0) {
    const prev = existing[mergeIdx];
    const nextPct =
      pct !== null && prev.pct !== null
        ? Math.max(prev.pct, pct)
        : pct ?? prev.pct;
    const updated: StreamHistoryEntry = {
      ...prev,
      at: now,
      pct: nextPct,
      durationSec: durSec ?? prev.durationSec,
      completed: Boolean(prev.completed || params.completed || (nextPct !== null && nextPct >= 90)),
    };
    const nextList = [
      updated,
      ...existing.slice(0, mergeIdx),
      ...existing.slice(mergeIdx + 1),
    ];
    saveStreamHistory(nextList);
    return { isNewSession: false, entry: updated };
  }

  const created: StreamHistoryEntry = {
    id: `h_${now.toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    streamId: params.streamId,
    at: now,
    pct,
    ...(durSec ? { durationSec: durSec } : {}),
    ...(params.completed || (pct !== null && pct >= 90) ? { completed: true } : {}),
  };
  saveStreamHistory([created, ...existing]);
  return { isNewSession: true, entry: created };
}

export function updateLatestStreamHistoryProgress(params: {
  streamId: string;
  currentTime: number;
  duration: number;
  completed?: boolean;
}): void {
  const existing = loadStreamHistory();
  if (existing.length === 0) return;
  const idx = existing.findIndex((e) => e.streamId === params.streamId);
  if (idx < 0) return;

  const prev = existing[idx];
  const pct = computePct(params.currentTime, params.duration, params.completed);
  const nextPct =
    pct !== null && prev.pct !== null
      ? Math.max(prev.pct, pct)
      : pct ?? prev.pct;
  const durSec =
    Number.isFinite(params.duration) && params.duration > 0
      ? Math.floor(params.duration)
      : prev.durationSec;
  const nextCompleted = Boolean(
    prev.completed || params.completed || (nextPct !== null && nextPct >= 90),
  );

  // Skip no-op writes
  if (
    prev.pct === nextPct &&
    prev.durationSec === durSec &&
    Boolean(prev.completed) === nextCompleted
  ) {
    return;
  }

  const nextList = existing.slice();
  nextList[idx] = {
    ...prev,
    pct: nextPct,
    ...(durSec ? { durationSec: durSec } : {}),
    ...(nextCompleted ? { completed: true } : {}),
  };
  saveStreamHistory(nextList);
}

export function removeStreamHistoryEntry(entryId: string): void {
  const existing = loadStreamHistory();
  const next = existing.filter((e) => e.id !== entryId);
  if (next.length !== existing.length) {
    saveStreamHistory(next);
  }
}

export function pruneOrphanedStreamHistory(validStreamIds: Set<string>): number {
  const existing = loadStreamHistory();
  const next = existing.filter((e) => validStreamIds.has(e.streamId));
  const removed = existing.length - next.length;
  if (removed > 0) {
    saveStreamHistory(next);
  }
  return removed;
}

export function clearStreamHistory(): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.removeItem(STREAM_HISTORY_STORAGE_KEY);
    emitHistoryUpdated();
  } catch {
    // ignore
  }
}

export interface StreamHistoryJoinedRow {
  entryId: string;
  stream: StreamItem;
  at: number;
  pct: number | null;
  completed: boolean;
  listenCount: number;
  synthetic?: boolean;
}

export type StreamHistoryGroupMode =
  | "date"
  | "all"
  | "most_listened"
  | "type"
  | "channel";

function formatDateTime(ms: number): string {
  const d = new Date(ms);
  return d.toLocaleString(undefined, {
    year: "numeric",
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

export function buildStreamHistoryMarkdown(
  rows: StreamHistoryJoinedRow[],
  groupMode: StreamHistoryGroupMode,
): string {
  const lines: string[] = [
    "# Listening History",
    "",
    `_Exported ${formatDateTime(Date.now())} · ${rows.length} ${rows.length === 1 ? "entry" : "entries"}_`,
    "",
  ];

  const renderLine = (r: StreamHistoryJoinedRow) => {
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

  const buckets = new Map<string, StreamHistoryJoinedRow[]>();
  for (const r of rows) {
    const label =
      groupMode === "date"
        ? getDateHeading(r.at)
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
