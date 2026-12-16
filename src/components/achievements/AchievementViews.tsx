import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Award,
  Calendar,
  CheckCircle2,
  ExternalLink,
  Flame,
  MoreVertical,
  Plus,
  Shield,
  Star,
  Trash2,
  Trophy,
  Zap,
} from "lucide-react";
import type {
  ContextMenuRecord,
  DetailSheetTarget,
  EvidenceCardFieldVisibility,
} from "../../types";
import {
  formatIdentityDisplayLabel,
  normalizeIdentityKey,
  useResolvedProofImageSrc,
} from "../../utils/achievementEvidence";
import {
  formatSourceUrlDisplay,
  normalizeSafeExternalUrl,
} from "../../utils/audioCoverUrl";
import {
  formatCompactDayHeading,
  formatLongDate,
  formatShortDate,
  formatTime,
} from "../../utils/date";
import { openExternalUrlSafely } from "../../utils/listBookLinks";
import type {
  AchievementRowItem,
  AchievementSourceFilter,
} from "./achievementTypes";
import { EvidenceCard } from "./EvidenceCard";

export function formatMonthHeading(monthKey: string): string {
  const [y, m] = monthKey.split("-").map(Number);
  if (!y || !m) return monthKey;
  const d = new Date(y, m - 1, 1);
  return d.toLocaleDateString(undefined, { month: "long", year: "numeric" });
}

const renderSourceBadgeIcon = (
  source: Exclude<AchievementSourceFilter, "all">,
) => {
  if (source === "lists") {
    return (
      <span
        className="h-9 w-9 rounded-xl flex items-center justify-center shrink-0"
        style={{
          backgroundColor: "rgba(5, 150, 105, 0.14)",
          color: "var(--success)",
        }}
      >
        <CheckCircle2 className="w-4 h-4" />
      </span>
    );
  }
  if (source === "events") {
    return (
      <span
        className="h-9 w-9 rounded-xl flex items-center justify-center shrink-0"
        style={{
          backgroundColor: "rgba(37, 99, 235, 0.14)",
          color: "var(--color-entity-blue)",
        }}
      >
        <Calendar className="w-4 h-4" />
      </span>
    );
  }
  if (source === "focus") {
    return (
      <span
        className="h-9 w-9 rounded-xl flex items-center justify-center shrink-0"
        style={{
          backgroundColor: "var(--accent-soft)",
          color: "var(--accent)",
        }}
      >
        <Zap className="w-4 h-4" />
      </span>
    );
  }
  return (
    <span
      className="h-9 w-9 rounded-xl flex items-center justify-center shrink-0"
      style={{
        backgroundColor: "rgba(217, 119, 6, 0.14)",
        color: "var(--warning)",
      }}
    >
      <Flame className="w-4 h-4" />
    </span>
  );
};

const InlineTimelineThumbnail: React.FC<{ proofImageUrl: string; title: string }> = ({
  proofImageUrl,
  title,
}) => {
  const resolved = useResolvedProofImageSrc(proofImageUrl);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setFailed(false);
  }, [resolved]);
  if (!resolved || failed) return null;
  return (
    <img
      src={resolved}
      alt={title}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="w-12 h-12 rounded-lg object-cover border shrink-0"
      style={{ borderColor: "var(--border-subtle)" }}
    />
  );
};

/* ============================================================================
 * 1. Evidence Wall (Masonry Grid)
 * ============================================================================ */

export const EvidenceWallView: React.FC<{
  items: AchievementRowItem[];
  visibility: EvidenceCardFieldVisibility;
  timeFormat: "12h" | "24h";
  splitOpen: boolean;
  selectedId: string | null;
  onCardClick: (row: AchievementRowItem) => void;
  onContextMenu: (record: ContextMenuRecord, e: React.MouseEvent) => void;
}> = ({
  items,
  visibility,
  timeFormat,
  splitOpen,
  selectedId,
  onCardClick,
  onContextMenu,
}) => {
  return (
    <div
      className={
        splitOpen
          ? "columns-1 sm:columns-2 gap-4"
          : "columns-1 sm:columns-2 xl:columns-3 gap-4"
      }
    >
      {items.map((row) => (
        <div key={row.id} className="break-inside-avoid mb-4">
          <EvidenceCard
            row={row}
            visibility={visibility}
            timeFormat={timeFormat}
            isSelected={splitOpen && selectedId === row.id}
            onClick={() => onCardClick(row)}
            onContextMenu={onContextMenu}
          />
        </div>
      ))}
    </div>
  );
};

/* ============================================================================
 * 2. Identity Pillars (Split Preview View)
 * ============================================================================ */

interface IdentityBucket {
  key: string;
  displayLabel: string;
  count: number;
  lastAchievedAt: string | null;
  lastDayKey: string | null;
  isCustomOnly: boolean;
  items: AchievementRowItem[];
}

export const IdentityPillarsSplitView: React.FC<{
  items: AchievementRowItem[];
  customIdentityKeys: string[];
  visibility: EvidenceCardFieldVisibility;
  timeFormat: "12h" | "24h";
  onAddCustomIdentity: (raw: string) => string | null;
  onRemoveCustomIdentity: (key: string) => void;
  onOpenModal: (target: DetailSheetTarget) => void;
  onContextMenu: (record: ContextMenuRecord, e: React.MouseEvent) => void;
}> = ({
  items,
  customIdentityKeys,
  visibility,
  timeFormat,
  onAddCustomIdentity,
  onRemoveCustomIdentity,
  onOpenModal,
  onContextMenu,
}) => {
  const [newIdentityDraft, setNewIdentityDraft] = useState("");
  const [selectedIdentityKey, setSelectedIdentityKey] = useState<string | null>(
    null,
  );

  const buckets = useMemo<IdentityBucket[]>(() => {
    const map = new Map<string, AchievementRowItem[]>();
    for (const k of customIdentityKeys) {
      const clean = normalizeIdentityKey(k);
      if (clean && !map.has(clean)) map.set(clean, []);
    }
    for (const row of items) {
      for (const idKey of row.identities) {
        const list = map.get(idKey) || [];
        list.push(row);
        map.set(idKey, list);
      }
    }

    const customSet = new Set(customIdentityKeys.map(normalizeIdentityKey));
    const list: IdentityBucket[] = Array.from(map.entries()).map(
      ([key, bucketItems]) => {
        const sorted = [...bucketItems].sort(
          (a, b) =>
            new Date(b.achievedAt).getTime() - new Date(a.achievedAt).getTime(),
        );
        const latest = sorted[0] ?? null;
        return {
          key,
          displayLabel: formatIdentityDisplayLabel(key),
          count: sorted.length,
          lastAchievedAt: latest?.achievedAt ?? null,
          lastDayKey: latest?.dayKey ?? null,
          isCustomOnly: customSet.has(key) && sorted.length === 0,
          items: sorted,
        };
      },
    );

    return list.sort((a, b) => {
      if (b.count !== a.count) return b.count - a.count;
      return a.displayLabel.localeCompare(b.displayLabel);
    });
  }, [items, customIdentityKeys]);

  useEffect(() => {
    if (
      selectedIdentityKey &&
      buckets.some((b) => b.key === selectedIdentityKey)
    ) {
      return;
    }
    setSelectedIdentityKey(buckets[0]?.key ?? null);
  }, [buckets, selectedIdentityKey]);

  const activeBucket =
    buckets.find((b) => b.key === selectedIdentityKey) ?? buckets[0] ?? null;

  const handleCreateIdentity = (e: React.FormEvent) => {
    e.preventDefault();
    const created = onAddCustomIdentity(newIdentityDraft);
    if (created) {
      setSelectedIdentityKey(created);
      setNewIdentityDraft("");
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[272px_minmax(0,1fr)] gap-5 items-start">
      {/* Left Sidebar: Compact Identity Cards */}
      <aside
        className="rounded-xl border p-3 space-y-2.5 lg:sticky lg:top-24"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-1.5">
            <Shield
              className="w-3.5 h-3.5"
              style={{ color: "var(--accent)" }}
            />
            <span
              className="text-xs font-semibold"
              style={{ color: "var(--text-primary)" }}
            >
              Identities
            </span>
          </div>
          <span
            className="text-[11px] font-mono tabular-nums"
            style={{ color: "var(--text-muted)" }}
          >
            {buckets.length}
          </span>
        </div>

        {/* Add Custom Identity Form */}
        <form onSubmit={handleCreateIdentity} className="flex items-center gap-1.5">
          <input
            type="text"
            value={newIdentityDraft}
            onChange={(e) => setNewIdentityDraft(e.target.value)}
            placeholder="New identity (e.g. calm-builder)"
            className="flex-1 min-w-0 h-8 px-2.5 rounded-lg border text-xs outline-none focus:border-[var(--accent)]"
            style={{
              backgroundColor: "var(--bg-canvas)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
            }}
          />
          <button
            type="submit"
            disabled={!normalizeIdentityKey(newIdentityDraft)}
            aria-label="Add identity"
            className="h-8 w-8 rounded-lg flex items-center justify-center shrink-0 transition-opacity disabled:opacity-40 cursor-pointer"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-fg)",
            }}
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </form>

        {buckets.length === 0 ? (
          <div
            className="rounded-lg border border-dashed py-6 px-3 text-center text-xs"
            style={{
              borderColor: "var(--border-subtle)",
              color: "var(--text-muted)",
            }}
          >
            Add tags or identity labels to achievements to group proof here.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-1.5 max-h-[60vh] overflow-y-auto pr-0.5">
            {buckets.map((bucket) => {
              const active = activeBucket?.key === bucket.key;
              return (
                <div
                  key={bucket.key}
                  onClick={() => setSelectedIdentityKey(bucket.key)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setSelectedIdentityKey(bucket.key);
                    }
                  }}
                  className="group rounded-lg border px-3 py-2 cursor-pointer transition-colors flex items-center justify-between gap-2"
                  style={{
                    backgroundColor: active
                      ? "var(--accent-soft)"
                      : "var(--bg-canvas)",
                    borderColor: active
                      ? "var(--accent)"
                      : "var(--border-subtle)",
                  }}
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div
                      className="text-xs font-semibold tracking-wide truncate"
                      style={{
                        color: active
                          ? "var(--accent)"
                          : "var(--text-primary)",
                      }}
                    >
                      {bucket.displayLabel}
                    </div>
                    <div
                      className="text-[11px] font-mono tabular-nums truncate"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {bucket.count} {bucket.count === 1 ? "proof" : "proofs"}
                      {bucket.lastDayKey
                        ? ` · ${formatShortDate(bucket.lastDayKey)}`
                        : " · No proof yet"}
                    </div>
                  </div>

                  {bucket.isCustomOnly && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onRemoveCustomIdentity(bucket.key);
                      }}
                      title="Delete unused identity"
                      aria-label={`Remove ${bucket.displayLabel}`}
                      className="h-6 w-6 rounded flex items-center justify-center sm:opacity-0 sm:group-hover:opacity-100 hover:bg-[var(--bg-surface-hover)] shrink-0 cursor-pointer"
                      style={{ color: "var(--text-muted)" }}
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </aside>

      {/* Right Side Canvas: Achievements for Selected Identity as Normal Cards */}
      <section className="min-w-0 space-y-4">
        {!activeBucket ? (
          <div
            className="rounded-2xl border border-dashed py-14 px-4 text-center space-y-1.5"
            style={{
              borderColor: "var(--border-subtle)",
              color: "var(--text-muted)",
            }}
          >
            <Shield className="w-6 h-6 mx-auto opacity-50" />
            <p className="text-sm font-medium">No identities found yet</p>
            <p className="text-xs">
              Create a custom identity on the left or add tags to any achievement.
            </p>
          </div>
        ) : (
          <>
            <div
              className="flex flex-wrap items-baseline justify-between gap-2 pb-2 border-b"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <h2
                className="font-display text-base font-semibold tracking-wide"
                style={{ color: "var(--text-primary)" }}
              >
                {activeBucket.displayLabel}
              </h2>
              <span
                className="text-xs font-mono tabular-nums"
                style={{ color: "var(--text-muted)" }}
              >
                {activeBucket.count}{" "}
                {activeBucket.count === 1 ? "achievement" : "achievements"}
                {activeBucket.lastDayKey
                  ? ` · Last ${formatCompactDayHeading(activeBucket.lastDayKey)}`
                  : ""}
              </span>
            </div>

            {activeBucket.items.length === 0 ? (
              <div
                className="rounded-2xl border border-dashed py-12 px-4 text-center space-y-1.5"
                style={{
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-muted)",
                }}
              >
                <p className="text-sm font-medium">
                  No achievements linked to {activeBucket.displayLabel} yet
                </p>
                <p className="text-xs">
                  Open any achievement and assign this identity in its Evidence properties.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
                {activeBucket.items.map((row) => (
                  <EvidenceCard
                    key={row.id}
                    row={row}
                    visibility={visibility}
                    timeFormat={timeFormat}
                    onClick={() => onOpenModal(row.detailTarget)}
                    onContextMenu={onContextMenu}
                  />
                ))}
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
};

/* ============================================================================
 * 3. Upgraded Timeline Feed View
 * ============================================================================ */

export const UpgradedTimelineFeedView: React.FC<{
  items: AchievementRowItem[];
  timeFormat: "12h" | "24h";
  splitOpen: boolean;
  selectedId: string | null;
  onRowClick: (row: AchievementRowItem) => void;
  onContextMenu: (record: ContextMenuRecord, e: React.MouseEvent) => void;
}> = ({
  items,
  timeFormat,
  splitOpen,
  selectedId,
  onRowClick,
  onContextMenu,
}) => {
  const days = useMemo(() => {
    const byDay = new Map<string, AchievementRowItem[]>();
    for (const row of items) {
      const list = byDay.get(row.dayKey) || [];
      list.push(row);
      byDay.set(row.dayKey, list);
    }
    return Array.from(byDay.entries()).sort(([a], [b]) => b.localeCompare(a));
  }, [items]);

  return (
    <div className="space-y-6">
      {days.map(([dayKey, dayItems]) => (
        <section key={dayKey} className="space-y-2">
          <div className="flex items-center justify-between px-1">
            <h2
              className="text-xs font-semibold"
              style={{ color: "var(--text-muted)" }}
            >
              {formatCompactDayHeading(dayKey)}
            </h2>
            <span
              className="text-[11px] font-mono tabular-nums"
              style={{ color: "var(--text-muted)" }}
            >
              {dayItems.length}
            </span>
          </div>

          <div className="space-y-2">
            {dayItems.map((row) => {
              const isSelected = splitOpen && selectedId === row.id;
              const safeUrl = row.proofUrl
                ? normalizeSafeExternalUrl(row.proofUrl)
                : null;
              return (
                <div
                  key={row.id}
                  data-search-target-id={
                    row.record.kind === "list_item"
                      ? row.record.item.id
                      : row.record.kind === "entry"
                        ? row.record.entry.id
                        : row.id
                  }
                  onClick={() => onRowClick(row)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    onContextMenu(row.record, e);
                  }}
                  className={`group flex items-start gap-3.5 px-4 py-3 rounded-xl border cursor-pointer transition-colors ${
                    isSelected
                      ? "bg-[var(--accent-soft)]"
                      : "hover:bg-[var(--bg-surface-subtle)]"
                  }`}
                  style={{
                    backgroundColor: isSelected
                      ? "var(--accent-soft)"
                      : row.coreProof
                        ? "color-mix(in srgb, var(--warning) 4%, var(--bg-surface))"
                        : "var(--bg-surface)",
                    borderColor: isSelected
                      ? "var(--accent)"
                      : row.coreProof
                        ? "color-mix(in srgb, var(--warning) 45%, var(--border-subtle))"
                        : "var(--border-subtle)",
                  }}
                >
                  {renderSourceBadgeIcon(row.source)}

                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      {row.coreProof && (
                        <Star
                          className="w-3.5 h-3.5 shrink-0"
                          style={{ color: "var(--warning)" }}
                          fill="currentColor"
                        />
                      )}
                      <div
                        className="text-sm font-semibold truncate"
                        style={{ color: "var(--text-primary)" }}
                      >
                        {row.title}
                      </div>
                    </div>

                    {row.proofTakeaway && (
                      <p
                        className="text-xs leading-snug flex items-start gap-1.5"
                        style={{ color: "var(--text-secondary)" }}
                      >
                        <Award
                          className="w-3.5 h-3.5 mt-0.5 shrink-0"
                          style={{ color: "var(--warning)" }}
                        />
                        <span>{row.proofTakeaway}</span>
                      </p>
                    )}

                    {row.notePreview && (
                      <p
                        className="text-xs leading-relaxed line-clamp-2"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {row.notePreview}
                      </p>
                    )}

                    <div
                      className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono tabular-nums pt-0.5"
                      style={{ color: "var(--text-muted)" }}
                    >
                      <span>{row.sourceLabel}</span>
                      {row.identities.length > 0 && (
                        <>
                          <span>·</span>
                          <span style={{ color: "var(--text-secondary)" }}>
                            {row.identities
                              .map((k) => formatIdentityDisplayLabel(k))
                              .join(" · ")}
                          </span>
                        </>
                      )}
                      <span>·</span>
                      <span style={{ color: "var(--warning)" }}>
                        Achieved {formatTime(row.achievedAt, timeFormat)}
                      </span>
                      {safeUrl && (
                        <>
                          <span>·</span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openExternalUrlSafely(safeUrl);
                            }}
                            className="inline-flex items-center gap-1 font-sans font-medium hover:underline cursor-pointer"
                            style={{ color: "var(--accent)" }}
                          >
                            <ExternalLink className="w-3 h-3" />
                            <span>{formatSourceUrlDisplay(safeUrl)}</span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {row.proofImageUrl && (
                    <InlineTimelineThumbnail
                      proofImageUrl={row.proofImageUrl}
                      title={row.title}
                    />
                  )}

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onContextMenu(row.record, e);
                    }}
                    className="h-8 w-8 flex items-center justify-center rounded-lg sm:opacity-0 sm:group-hover:opacity-100 shrink-0 cursor-pointer"
                    style={{ color: "var(--text-muted)" }}
                    aria-label="Achievement actions"
                  >
                    <MoreVertical className="w-4 h-4" />
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
};

/* ============================================================================
 * 4. Calendar (Split Preview View)
 * ============================================================================ */

export const CalendarSplitView: React.FC<{
  items: AchievementRowItem[];
  visibility: EvidenceCardFieldVisibility;
  timeFormat: "12h" | "24h";
  onOpenModal: (target: DetailSheetTarget) => void;
  onContextMenu: (record: ContextMenuRecord, e: React.MouseEvent) => void;
}> = ({ items, visibility, timeFormat, onOpenModal, onContextMenu }) => {
  const [selectedDayKey, setSelectedDayKey] = useState<string | null>(null);

  const monthGroups = useMemo(() => {
    const dayMap = new Map<string, AchievementRowItem[]>();
    for (const row of items) {
      const list = dayMap.get(row.dayKey) || [];
      list.push(row);
      dayMap.set(row.dayKey, list);
    }

    const sortedDays = Array.from(dayMap.entries()).sort(([a], [b]) =>
      b.localeCompare(a),
    );

    const byMonth = new Map<
      string,
      Array<{ dayKey: string; items: AchievementRowItem[] }>
    >();
    for (const [dayKey, dayItems] of sortedDays) {
      const monthKey = dayKey.slice(0, 7);
      const list = byMonth.get(monthKey) || [];
      list.push({ dayKey, items: dayItems });
      byMonth.set(monthKey, list);
    }

    return {
      sortedDays,
      months: Array.from(byMonth.entries()).sort(([a], [b]) =>
        b.localeCompare(a),
      ),
    };
  }, [items]);

  useEffect(() => {
    if (
      selectedDayKey &&
      monthGroups.sortedDays.some(([k]) => k === selectedDayKey)
    ) {
      return;
    }
    setSelectedDayKey(monthGroups.sortedDays[0]?.[0] ?? null);
  }, [monthGroups.sortedDays, selectedDayKey]);

  const activeDayEntry =
    monthGroups.sortedDays.find(([k]) => k === selectedDayKey) ??
    monthGroups.sortedDays[0] ??
    null;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[264px_minmax(0,1fr)] gap-5 items-start">
      {/* Left Sidebar: Chronological Date List Grouped by Month */}
      <aside
        className="rounded-xl border p-3 space-y-3 lg:sticky lg:top-24"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-1.5">
            <Calendar
              className="w-3.5 h-3.5"
              style={{ color: "var(--accent)" }}
            />
            <span
              className="text-xs font-semibold"
              style={{ color: "var(--text-primary)" }}
            >
              Achievement Days
            </span>
          </div>
          <span
            className="text-[11px] font-mono tabular-nums"
            style={{ color: "var(--text-muted)" }}
          >
            {monthGroups.sortedDays.length}
          </span>
        </div>

        <div className="space-y-3 max-h-[65vh] overflow-y-auto pr-0.5">
          {monthGroups.months.map(([monthKey, dayEntries]) => (
            <div key={monthKey} className="space-y-1">
              <div
                className="px-1.5 text-[11px] font-semibold"
                style={{ color: "var(--text-muted)" }}
              >
                {formatMonthHeading(monthKey)}
              </div>
              <div className="space-y-1">
                {dayEntries.map(({ dayKey, items: dayItems }) => {
                  const active = activeDayEntry?.[0] === dayKey;
                  return (
                    <button
                      key={dayKey}
                      type="button"
                      onClick={() => setSelectedDayKey(dayKey)}
                      className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border text-left transition-colors cursor-pointer"
                      style={{
                        backgroundColor: active
                          ? "var(--accent-soft)"
                          : "var(--bg-canvas)",
                        borderColor: active
                          ? "var(--accent)"
                          : "var(--border-subtle)",
                      }}
                    >
                      <span
                        className="text-xs font-medium truncate"
                        style={{
                          color: active
                            ? "var(--accent)"
                            : "var(--text-primary)",
                        }}
                      >
                        {formatCompactDayHeading(dayKey)}
                      </span>
                      <span
                        className="text-[11px] font-mono tabular-nums shrink-0"
                        style={{
                          color: active
                            ? "var(--accent)"
                            : "var(--text-muted)",
                        }}
                      >
                        {dayItems.length}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </aside>

      {/* Right Main Canvas: Clean Evidence Wall Cards for Selected Day */}
      <section className="min-w-0 space-y-4">
        {!activeDayEntry ? null : (
          <>
            <div
              className="flex flex-wrap items-baseline justify-between gap-2 pb-2 border-b"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <h2
                className="font-display text-base font-semibold"
                style={{ color: "var(--text-primary)" }}
              >
                {formatLongDate(activeDayEntry[0])}
              </h2>
              <span
                className="text-xs font-mono tabular-nums"
                style={{ color: "var(--text-muted)" }}
              >
                {activeDayEntry[1].length}{" "}
                {activeDayEntry[1].length === 1
                  ? "achievement"
                  : "achievements"}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
              {activeDayEntry[1].map((row) => (
                <EvidenceCard
                  key={row.id}
                  row={row}
                  visibility={visibility}
                  timeFormat={timeFormat}
                  onClick={() => onOpenModal(row.detailTarget)}
                  onContextMenu={onContextMenu}
                />
              ))}
            </div>
          </>
        )}
      </section>
    </div>
  );
};

/* ============================================================================
 * 5. Pinned Trophy Shelf View
 * ============================================================================ */

export const PinnedTrophyShelfView: React.FC<{
  items: AchievementRowItem[];
  visibility: EvidenceCardFieldVisibility;
  timeFormat: "12h" | "24h";
  splitOpen: boolean;
  selectedId: string | null;
  onCardClick: (row: AchievementRowItem) => void;
  onContextMenu: (record: ContextMenuRecord, e: React.MouseEvent) => void;
}> = ({
  items,
  visibility,
  timeFormat,
  splitOpen,
  selectedId,
  onCardClick,
  onContextMenu,
}) => {
  const pinnedItems = useMemo(
    () => items.filter((item) => item.coreProof),
    [items],
  );

  const reinforcedIdentitiesCount = useMemo(() => {
    const set = new Set<string>();
    for (const item of pinnedItems) {
      for (const k of item.identities) set.add(k);
    }
    return set.size;
  }, [pinnedItems]);

  if (pinnedItems.length === 0) {
    return (
      <div
        className="rounded-2xl border border-dashed py-14 px-4 text-center space-y-2"
        style={{
          borderColor: "var(--border-subtle)",
          color: "var(--text-muted)",
        }}
      >
        <Star
          className="w-7 h-7 mx-auto opacity-50"
          style={{ color: "var(--warning)" }}
        />
        <p
          className="text-sm font-medium"
          style={{ color: "var(--text-secondary)" }}
        >
          No Core Proof pinned yet
        </p>
        <p className="text-xs max-w-md mx-auto">
          Right-click any achievement or toggle Core Proof in the Inspector to curate your highest-conviction evidence here.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div
        className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b text-xs"
        style={{
          borderColor: "var(--border-subtle)",
          color: "var(--text-muted)",
        }}
      >
        <div className="flex items-center gap-2">
          <Trophy className="w-3.5 h-3.5" style={{ color: "var(--warning)" }} />
          <span className="font-medium" style={{ color: "var(--text-primary)" }}>
            Core Proof Archive
          </span>
        </div>
        <div className="font-mono tabular-nums">
          {pinnedItems.length} pinned · {reinforcedIdentitiesCount} identities reinforced
        </div>
      </div>

      <div
        className={
          splitOpen
            ? "grid grid-cols-1 sm:grid-cols-2 gap-4 items-start"
            : "grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 items-start"
        }
      >
        {pinnedItems.map((row) => (
          <EvidenceCard
            key={row.id}
            row={row}
            visibility={visibility}
            timeFormat={timeFormat}
            isSelected={splitOpen && selectedId === row.id}
            showCoreProofStarAlways
            onClick={() => onCardClick(row)}
            onContextMenu={onContextMenu}
          />
        ))}
      </div>
    </div>
  );
};

/* ============================================================================
 * 6. Monthly Milestones Digest View
 * ============================================================================ */

export const MonthlyMilestonesDigestView: React.FC<{
  items: AchievementRowItem[];
  visibility: EvidenceCardFieldVisibility;
  timeFormat: "12h" | "24h";
  splitOpen: boolean;
  selectedId: string | null;
  onCardClick: (row: AchievementRowItem) => void;
  onContextMenu: (record: ContextMenuRecord, e: React.MouseEvent) => void;
}> = ({
  items,
  visibility,
  timeFormat,
  splitOpen,
  selectedId,
  onCardClick,
  onContextMenu,
}) => {
  const months = useMemo(() => {
    const byMonth = new Map<string, AchievementRowItem[]>();
    for (const row of items) {
      const list = byMonth.get(row.monthKey) || [];
      list.push(row);
      byMonth.set(row.monthKey, list);
    }

    return Array.from(byMonth.entries())
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([monthKey, monthItems]) => {
        const coreProofs = monthItems.filter((i) => i.coreProof);
        const regularItems = monthItems.filter((i) => !i.coreProof);
        const idCounts = new Map<string, number>();
        for (const item of monthItems) {
          for (const k of item.identities) {
            idCounts.set(k, (idCounts.get(k) || 0) + 1);
          }
        }
        const topIdentities = Array.from(idCounts.entries())
          .sort((a, b) => b[1] - a[1])
          .slice(0, 3)
          .map(([k]) => formatIdentityDisplayLabel(k));

        return {
          monthKey,
          label: formatMonthHeading(monthKey),
          total: monthItems.length,
          coreCount: coreProofs.length,
          topIdentities,
          orderedItems: [...coreProofs, ...regularItems],
        };
      });
  }, [items]);

  return (
    <div className="space-y-8">
      {months.map((m) => (
        <section key={m.monthKey} className="space-y-3">
          <div
            className="flex flex-wrap items-baseline justify-between gap-2 pb-2 border-b"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <h2
              className="font-display text-base font-semibold"
              style={{ color: "var(--text-primary)" }}
            >
              {m.label}
            </h2>
            <div
              className="flex flex-wrap items-center gap-x-2 text-xs font-mono tabular-nums"
              style={{ color: "var(--text-muted)" }}
            >
              <span>{m.total} total</span>
              {m.coreCount > 0 && (
                <>
                  <span>·</span>
                  <span style={{ color: "var(--warning)" }}>
                    {m.coreCount} core proof
                  </span>
                </>
              )}
              {m.topIdentities.length > 0 && (
                <>
                  <span>·</span>
                  <span>{m.topIdentities.join(" · ")}</span>
                </>
              )}
            </div>
          </div>

          <div
            className={
              splitOpen
                ? "grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-start"
                : "grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5 items-start"
            }
          >
            {m.orderedItems.map((row) => (
              <EvidenceCard
                key={row.id}
                row={row}
                visibility={visibility}
                timeFormat={timeFormat}
                isSelected={splitOpen && selectedId === row.id}
                onClick={() => onCardClick(row)}
                onContextMenu={onContextMenu}
              />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
};

/* ============================================================================
 * 7. Compact Table View
 * ============================================================================ */

type TableSortField = "achievedAt" | "title" | "source";

export const CompactTableView: React.FC<{
  items: AchievementRowItem[];
  timeFormat: "12h" | "24h";
  splitOpen: boolean;
  selectedId: string | null;
  onRowClick: (row: AchievementRowItem) => void;
  onContextMenu: (record: ContextMenuRecord, e: React.MouseEvent) => void;
}> = ({
  items,
  timeFormat,
  splitOpen,
  selectedId,
  onRowClick,
  onContextMenu,
}) => {
  const [sortField, setSortField] = useState<TableSortField>("achievedAt");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");

  const sortedItems = useMemo(() => {
    const copy = [...items];
    copy.sort((a, b) => {
      let cmp = 0;
      if (sortField === "achievedAt") {
        cmp =
          new Date(a.achievedAt).getTime() - new Date(b.achievedAt).getTime();
      } else if (sortField === "title") {
        cmp = a.title.localeCompare(b.title);
      } else {
        cmp = a.sourceLabel.localeCompare(b.sourceLabel);
      }
      return sortDir === "asc" ? cmp : -cmp;
    });
    return copy;
  }, [items, sortField, sortDir]);

  const toggleSort = (field: TableSortField) => {
    if (sortField === field) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortField(field);
      setSortDir(field === "achievedAt" ? "desc" : "asc");
    }
  };

  const renderSortIcon = (field: TableSortField) => {
    if (sortField !== field) return null;
    return sortDir === "asc" ? (
      <ArrowUp className="w-3 h-3 inline ml-1" />
    ) : (
      <ArrowDown className="w-3 h-3 inline ml-1" />
    );
  };

  return (
    <div
      className="rounded-xl border overflow-hidden"
      style={{
        backgroundColor: "var(--bg-surface)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr
              className="border-b text-[11px] font-semibold"
              style={{
                borderColor: "var(--border-subtle)",
                backgroundColor: "var(--bg-surface-subtle)",
                color: "var(--text-muted)",
              }}
            >
              <th className="py-2.5 pl-3.5 pr-2 w-8" aria-label="Pinned" />
              <th className="py-2.5 px-2.5">
                <button
                  type="button"
                  onClick={() => toggleSort("title")}
                  className="hover:text-[var(--text-primary)] cursor-pointer whitespace-nowrap"
                >
                  Achievement {renderSortIcon("title")}
                </button>
              </th>
              <th className="py-2.5 px-2.5 hidden md:table-cell">
                What this proved
              </th>
              <th className="py-2.5 px-2.5 hidden lg:table-cell">
                Identities &amp; Tags
              </th>
              <th className="py-2.5 px-2.5">
                <button
                  type="button"
                  onClick={() => toggleSort("source")}
                  className="hover:text-[var(--text-primary)] cursor-pointer whitespace-nowrap"
                >
                  Source {renderSortIcon("source")}
                </button>
              </th>
              <th className="py-2.5 px-2.5 text-right">
                <button
                  type="button"
                  onClick={() => toggleSort("achievedAt")}
                  className="hover:text-[var(--text-primary)] cursor-pointer whitespace-nowrap"
                >
                  Achieved {renderSortIcon("achievedAt")}
                </button>
              </th>
              <th className="py-2.5 pl-2 pr-3 w-16 text-right">Link</th>
            </tr>
          </thead>
          <tbody className="divide-y" style={{ borderColor: "var(--border-subtle)" }}>
            {sortedItems.map((row) => {
              const isSelected = splitOpen && selectedId === row.id;
              const safeUrl = row.proofUrl
                ? normalizeSafeExternalUrl(row.proofUrl)
                : null;
              return (
                <tr
                  key={row.id}
                  data-search-target-id={
                    row.record.kind === "list_item"
                      ? row.record.item.id
                      : row.record.kind === "entry"
                        ? row.record.entry.id
                        : row.id
                  }
                  onClick={() => onRowClick(row)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    onContextMenu(row.record, e);
                  }}
                  className={`group cursor-pointer transition-colors ${
                    isSelected
                      ? "bg-[var(--accent-soft)]"
                      : "hover:bg-[var(--bg-surface-subtle)]"
                  }`}
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <td className="py-2.5 pl-3.5 pr-2 align-middle">
                    {row.coreProof && (
                      <Star
                        className="w-3.5 h-3.5"
                        style={{ color: "var(--warning)" }}
                        fill="currentColor"
                      />
                    )}
                  </td>
                  <td className="py-2.5 px-2.5 max-w-[260px]">
                    <div
                      className="text-xs font-semibold truncate"
                      style={{ color: "var(--text-primary)" }}
                    >
                      {row.title}
                    </div>
                  </td>
                  <td className="py-2.5 px-2.5 max-w-[240px] hidden md:table-cell">
                    <div
                      className="text-xs truncate"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      {row.proofTakeaway || row.notePreview || "—"}
                    </div>
                  </td>
                  <td className="py-2.5 px-2.5 max-w-[200px] hidden lg:table-cell">
                    <div
                      className="text-[11px] font-mono truncate"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {row.identities.length > 0
                        ? row.identities
                            .map((k) => formatIdentityDisplayLabel(k))
                            .join(" · ")
                        : "—"}
                    </div>
                  </td>
                  <td className="py-2.5 px-2.5 whitespace-nowrap">
                    <span
                      className="text-[11px] font-mono"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {row.sourceLabel}
                    </span>
                  </td>
                  <td className="py-2.5 px-2.5 text-right whitespace-nowrap">
                    <span
                      className="text-[11px] font-mono tabular-nums"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {formatShortDate(row.dayKey)}{" "}
                      {formatTime(row.achievedAt, timeFormat)}
                    </span>
                  </td>
                  <td className="py-2.5 pl-2 pr-3 text-right whitespace-nowrap">
                    <div className="inline-flex items-center justify-end gap-1">
                      {safeUrl && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openExternalUrlSafely(safeUrl);
                          }}
                          title="Open Source URL"
                          aria-label="Open Source URL"
                          className="h-6 w-6 rounded flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                          style={{ color: "var(--accent)" }}
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onContextMenu(row.record, e);
                        }}
                        aria-label="Achievement actions"
                        className="h-6 w-6 rounded flex items-center justify-center sm:opacity-0 sm:group-hover:opacity-100 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                        style={{ color: "var(--text-muted)" }}
                      >
                        <MoreVertical className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
