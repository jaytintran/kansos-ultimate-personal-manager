import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Clock,
  Eraser,
  Search,
  Sparkles,
  Target,
  Trash2,
  X,
} from "lucide-react";
import {
  ContextMenuRecord,
  CustomFocusTab,
  DetailSheetTarget,
  Entry,
} from "../../types";
import {
  formatCompactDayHeading,
  formatTime,
  getEntryDayKey,
} from "../../utils/date";
import {
  ContextMenuTriggerEvent,
  useRowTouchLongPress,
} from "./useRowLongPress";

export type CompletedSourceCategory = "anchor" | "active" | "log" | "custom-tab";
export type CompletedTypeFilter = "all" | CompletedSourceCategory;

type PendingDeleteConfirm =
  | { scope: "all"; count: number }
  | { scope: "day"; dayKey: string; count: number }
  | null;

interface FocusCompletedSectionProps {
  completedEntries: Entry[];
  customTabs: CustomFocusTab[];
  todayKey: string;
  timeFormat: "12h" | "24h";
  onToggleCompleted: (entryId: string) => void;
  onDeleteEntry: (entryId: string) => void;
  onClearDayFromView: (dateKey: string) => void;
  onClearAllFromFocusView: () => void;
  onDeleteDayEntries: (dateKey: string) => void;
  onDeleteAllCompletedEntries: () => void;
  onOpenDetail: (target: DetailSheetTarget) => void;
  onOpenContextMenu: (
    record: ContextMenuRecord,
    e: ContextMenuTriggerEvent,
  ) => void;
}

function getEntryCategory(entry: Entry): CompletedSourceCategory {
  if (entry.type === "log") return "log";
  if (entry.source === "custom-tab") return "custom-tab";
  if (entry.source === "focus-anchor" || entry.focusBucket === "anchor") {
    return "anchor";
  }
  return "active";
}

export const FocusCompletedSection: React.FC<FocusCompletedSectionProps> = ({
  completedEntries,
  customTabs,
  todayKey,
  timeFormat,
  onToggleCompleted,
  onDeleteEntry,
  onClearDayFromView,
  onClearAllFromFocusView,
  onDeleteDayEntries,
  onDeleteAllCompletedEntries,
  onOpenDetail,
  onOpenContextMenu,
}) => {
  const [searchQuery, setSearchQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<CompletedTypeFilter>("all");
  const [collapseOverrides, setCollapseOverrides] = useState<
    Record<string, boolean>
  >({});
  const [visibleDayLimit, setVisibleDayLimit] = useState(7);
  const [pendingConfirm, setPendingConfirm] =
    useState<PendingDeleteConfirm>(null);
  const rowLongPress = useRowTouchLongPress<Entry>(
    (entry, coords) => onOpenContextMenu({ kind: "entry", entry }, coords),
  );

  const customTabMap = useMemo(() => {
    const map = new Map<string, CustomFocusTab>();
    for (const tab of customTabs) {
      map.set(tab.id, tab);
    }
    return map;
  }, [customTabs]);

  const counts = useMemo(() => {
    let anchor = 0;
    let active = 0;
    let log = 0;
    let customTab = 0;
    for (const e of completedEntries) {
      const cat = getEntryCategory(e);
      if (cat === "anchor") anchor += 1;
      else if (cat === "active") active += 1;
      else if (cat === "log") log += 1;
      else if (cat === "custom-tab") customTab += 1;
    }
    return {
      all: completedEntries.length,
      anchor,
      active,
      log,
      customTab,
    };
  }, [completedEntries]);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return completedEntries.filter((entry) => {
      const cat = getEntryCategory(entry);
      if (typeFilter !== "all" && cat !== typeFilter) {
        return false;
      }
      if (!q) return true;
      if (entry.title.toLowerCase().includes(q)) return true;
      if (entry.tags.some((t) => `#${t}`.toLowerCase().includes(q) || t.toLowerCase().includes(q))) {
        return true;
      }
      if (cat === "custom-tab" && entry.tabId) {
        const tabName = customTabMap.get(entry.tabId)?.name;
        if (tabName && tabName.toLowerCase().includes(q)) return true;
      }
      return false;
    });
  }, [completedEntries, searchQuery, typeFilter, customTabMap]);

  const groupedByDay = useMemo(() => {
    const groups = new Map<string, Entry[]>();
    for (const entry of filteredEntries) {
      const dayKey = getEntryDayKey(entry);
      const list = groups.get(dayKey);
      if (list) list.push(entry);
      else groups.set(dayKey, [entry]);
    }
    return Array.from(groups.entries())
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([dayKey, items]) => ({
        dayKey,
        items: items.sort(
          (a, b) =>
            new Date(b.completedAt || b.createdAt).getTime() -
            new Date(a.completedAt || a.createdAt).getTime(),
        ),
      }));
  }, [filteredEntries]);

  const visibleDays = useMemo(
    () => groupedByDay.slice(0, visibleDayLimit),
    [groupedByDay, visibleDayLimit],
  );

  // Default: Today expanded, past days collapsed
  const isDayCollapsed = (dayKey: string): boolean => {
    if (dayKey in collapseOverrides) {
      return collapseOverrides[dayKey];
    }
    return dayKey !== todayKey;
  };

  const anyVisibleExpanded = visibleDays.some(
    (g) => !isDayCollapsed(g.dayKey),
  );

  const handleToggleCollapseAll = () => {
    if (groupedByDay.length === 0) return;
    const nextCollapsed = anyVisibleExpanded;
    const nextMap: Record<string, boolean> = { ...collapseOverrides };
    for (const group of groupedByDay) {
      nextMap[group.dayKey] = nextCollapsed;
    }
    setCollapseOverrides(nextMap);
  };

  const handleToggleSingleDay = (dayKey: string) => {
    const currentlyCollapsed = isDayCollapsed(dayKey);
    setCollapseOverrides((prev) => ({
      ...prev,
      [dayKey]: !currentlyCollapsed,
    }));
  };

  const handleConfirmDelete = () => {
    if (!pendingConfirm) return;
    if (pendingConfirm.scope === "all") {
      onDeleteAllCompletedEntries();
    } else {
      onDeleteDayEntries(pendingConfirm.dayKey);
    }
    setPendingConfirm(null);
  };

  const showCustomTabChip = customTabs.length > 0 || counts.customTab > 0;
  const hasActiveFilters =
    typeFilter !== "all" || searchQuery.trim().length > 0;

  const filterChips: {
    id: CompletedTypeFilter;
    label: string;
    count: number;
  }[] = [
    { id: "all", label: "All", count: counts.all },
    { id: "anchor", label: "Anchors", count: counts.anchor },
    { id: "active", label: "Active", count: counts.active },
    { id: "log", label: "Logs", count: counts.log },
    ...(showCustomTabChip
      ? [{ id: "custom-tab" as const, label: "Custom Tabs", count: counts.customTab }]
      : []),
  ];

  const renderSourceBadge = (entry: Entry) => {
    const cat = getEntryCategory(entry);
    if (cat === "anchor") {
      return (
        <span
          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border text-[10px] font-medium whitespace-nowrap shrink-0"
          style={{
            backgroundColor: "var(--bg-surface-subtle)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-secondary)",
          }}
        >
          <Clock className="w-2.5 h-2.5 shrink-0" />
          <span>Anchor</span>
        </span>
      );
    }
    if (cat === "active") {
      return (
        <span
          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border text-[10px] font-medium whitespace-nowrap shrink-0"
          style={{
            backgroundColor: "var(--accent-soft)",
            borderColor: "color-mix(in srgb, var(--accent) 26%, transparent)",
            color: "var(--accent)",
          }}
        >
          <Target className="w-2.5 h-2.5 shrink-0" />
          <span>X-Active</span>
        </span>
      );
    }
    if (cat === "log") {
      return (
        <span
          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border text-[10px] font-medium whitespace-nowrap shrink-0"
          style={{
            backgroundColor: "var(--bg-surface-subtle)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-secondary)",
          }}
        >
          <Sparkles className="w-2.5 h-2.5 shrink-0" />
          <span>Done Log</span>
        </span>
      );
    }
    const tab = entry.tabId ? customTabMap.get(entry.tabId) : undefined;
    const tabColor = tab?.color || "var(--accent)";
    const tabName = tab?.name || "Custom Tab";
    return (
      <span
        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border text-[10px] font-medium whitespace-nowrap shrink-0 max-w-[120px]"
        style={{
          backgroundColor: `color-mix(in srgb, ${tabColor} 11%, transparent)`,
          borderColor: `color-mix(in srgb, ${tabColor} 28%, transparent)`,
          color: "var(--text-primary)",
        }}
        title={`From ${tabName} tab`}
      >
        <span
          className="w-1.5 h-1.5 rounded-full shrink-0"
          style={{ backgroundColor: tabColor }}
        />
        <span className="truncate">{tabName}</span>
      </span>
    );
  };

  return (
    <section
      aria-label="Completed Activity Feed"
      className="rounded-2xl border overflow-hidden"
      style={{
        backgroundColor: "var(--bg-surface)",
        borderColor: "var(--border-subtle)",
      }}
    >
      {/* Top Header Toolbar */}
      <div
        className="flex flex-wrap items-center justify-between gap-2.5 px-4 py-3 border-b"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <CheckCircle2
            className="w-4 h-4 shrink-0"
            style={{ color: "var(--success)" }}
          />
          <h2 className="font-display text-sm font-bold tracking-tight truncate">
            Completed
          </h2>
          <span
            className="text-xs font-mono tabular-nums shrink-0"
            style={{ color: "var(--text-muted)" }}
          >
            {hasActiveFilters
              ? `${filteredEntries.length}/${completedEntries.length}`
              : completedEntries.length}
          </span>
        </div>

        {/* Global Feed Actions */}
        <div className="flex items-center flex-wrap gap-1.5">
          <button
            type="button"
            disabled={visibleDays.length === 0}
            onClick={handleToggleCollapseAll}
            className="h-7 px-2.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1.5 transition-colors hover:bg-[var(--bg-surface-subtle)] disabled:opacity-40 disabled:pointer-events-none whitespace-nowrap shrink-0 cursor-pointer"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
            title={
              anyVisibleExpanded
                ? "Collapse all day groups"
                : "Expand all day groups"
            }
          >
            {anyVisibleExpanded ? (
              <ChevronsDownUp className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <ChevronsUpDown className="w-3.5 h-3.5 shrink-0" />
            )}
            <span>{anyVisibleExpanded ? "Collapse All" : "Expand All"}</span>
          </button>

          <button
            type="button"
            disabled={completedEntries.length === 0}
            onClick={onClearAllFromFocusView}
            className="h-7 px-2.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1.5 transition-colors hover:bg-[rgba(217,119,6,0.12)] hover:text-[var(--warning)] disabled:opacity-40 disabled:pointer-events-none whitespace-nowrap shrink-0 cursor-pointer"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
            title="Remove all completed items from Focus View while keeping them in Timeline"
          >
            <Eraser className="w-3.5 h-3.5 shrink-0" />
            <span>Clear all from Focus View</span>
          </button>

          <button
            type="button"
            disabled={completedEntries.length === 0}
            onClick={() =>
              setPendingConfirm({
                scope: "all",
                count: completedEntries.length,
              })
            }
            className="h-7 px-2.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1.5 transition-colors hover:bg-[rgba(220,38,38,0.1)] disabled:opacity-40 disabled:pointer-events-none whitespace-nowrap shrink-0 cursor-pointer"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "color-mix(in srgb, var(--danger) 30%, var(--border-subtle))",
              color: "var(--danger)",
            }}
            title="Permanently delete all completed entries from the database"
          >
            <Trash2 className="w-3.5 h-3.5 shrink-0" />
            <span>Delete all</span>
          </button>
        </div>
      </div>

      {/* Interactive Search & Type Filter Chips Toolbar */}
      {completedEntries.length > 0 && (
        <div
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-4 py-2.5 border-b"
          style={{
            backgroundColor: "var(--bg-surface-subtle)",
            borderColor: "var(--border-subtle)",
          }}
        >
          {/* Quick Search Input */}
          <div className="relative flex-1 min-w-0 sm:max-w-xs">
            <Search
              className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
              style={{ color: "var(--text-muted)" }}
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setVisibleDayLimit(7);
              }}
              placeholder="Search completed items or #tags..."
              aria-label="Search completed items"
              className="w-full h-8 pl-8 pr-7 rounded-lg border text-xs outline-none transition-colors focus:border-[var(--accent)]"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 h-5 w-5 flex items-center justify-center rounded hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                style={{ color: "var(--text-muted)" }}
                aria-label="Clear search"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          {/* Type Filter Chips */}
          <div
            className="flex items-center gap-1 overflow-x-auto no-scrollbar py-0.5"
            role="tablist"
            aria-label="Filter completed items by source"
          >
            {filterChips.map((chip) => {
              const selected = typeFilter === chip.id;
              return (
                <button
                  key={chip.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => {
                    setTypeFilter(chip.id);
                    setVisibleDayLimit(7);
                  }}
                  className="h-7 px-2.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                  style={{
                    backgroundColor: selected
                      ? "var(--bg-surface)"
                      : "transparent",
                    borderColor: selected
                      ? "color-mix(in srgb, var(--accent) 45%, var(--border-subtle))"
                      : "transparent",
                    color: selected
                      ? "var(--text-primary)"
                      : "var(--text-secondary)",
                    boxShadow: selected
                      ? "0 1px 2px rgba(0,0,0,0.06)"
                      : undefined,
                  }}
                >
                  <span>{chip.label}</span>
                  <span
                    className="font-mono tabular-nums text-[10px]"
                    style={{
                      color: selected ? "var(--accent)" : "var(--text-muted)",
                    }}
                  >
                    {chip.count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Activity Feed Content */}
      <div className="p-3 sm:p-4 space-y-3">
        {completedEntries.length === 0 ? (
          <div className="py-8 text-center space-y-1.5">
            <p
              className="text-xs font-medium"
              style={{ color: "var(--text-secondary)" }}
            >
              No completed Focus items yet.
            </p>
            <p className="text-xs" style={{ color: "var(--text-muted)" }}>
              Completed anchors, X-Active tasks, Done logs, and Custom Tab items
              will gather here.
            </p>
          </div>
        ) : visibleDays.length === 0 ? (
          <div className="py-6 text-center space-y-2.5">
            <p className="text-xs" style={{ color: "var(--text-muted)" }}>
              No completed entries match your current search or filter.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                setTypeFilter("all");
              }}
              className="h-7 px-3 rounded-lg border text-xs font-medium hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              Reset filters
            </button>
          </div>
        ) : (
          <>
            {visibleDays.map(({ dayKey, items }) => {
              const collapsed = isDayCollapsed(dayKey);
              const isToday = dayKey === todayKey;
              return (
                <div
                  key={dayKey}
                  className="rounded-xl border overflow-hidden"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  {/* Day Header with Day Pill + Side-by-Side Clear & Delete */}
                  <div
                    className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b"
                    style={{
                      backgroundColor: "var(--bg-surface-subtle)",
                      borderColor: collapsed
                        ? "transparent"
                        : "var(--border-subtle)",
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => handleToggleSingleDay(dayKey)}
                      className="flex items-center gap-2 min-w-0 cursor-pointer group"
                      aria-expanded={!collapsed}
                    >
                      {collapsed ? (
                        <ChevronRight
                          className="w-3.5 h-3.5 shrink-0"
                          style={{ color: "var(--text-muted)" }}
                        />
                      ) : (
                        <ChevronDown
                          className="w-3.5 h-3.5 shrink-0"
                          style={{ color: "var(--text-muted)" }}
                        />
                      )}

                      <span
                        className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap shrink-0 border"
                        style={{
                          backgroundColor: isToday
                            ? "var(--accent-soft)"
                            : "var(--bg-surface)",
                          borderColor: isToday
                            ? "color-mix(in srgb, var(--accent) 30%, transparent)"
                            : "var(--border-subtle)",
                          color: isToday
                            ? "var(--accent)"
                            : "var(--text-primary)",
                        }}
                      >
                        {formatCompactDayHeading(dayKey)}
                      </span>

                      <span
                        className="text-xs font-mono tabular-nums whitespace-nowrap"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {items.length} {items.length === 1 ? "item" : "items"}
                      </span>
                    </button>

                    {/* Compact Clear and Delete buttons side by side */}
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onClearDayFromView(dayKey)}
                        className="h-6 px-2 rounded-md text-[11px] font-medium inline-flex items-center gap-1 transition-colors hover:bg-[rgba(217,119,6,0.14)] hover:text-[var(--warning)] whitespace-nowrap shrink-0 cursor-pointer"
                        style={{ color: "var(--text-muted)" }}
                        title="Removes day from Focus View while keeping entries in Timeline"
                      >
                        <Eraser className="w-3 h-3 shrink-0" />
                        <span>Clear</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setPendingConfirm({
                            scope: "day",
                            dayKey,
                            count: items.length,
                          })
                        }
                        className="h-6 px-2 rounded-md text-[11px] font-medium inline-flex items-center gap-1 transition-colors hover:bg-[rgba(220,38,38,0.12)] whitespace-nowrap shrink-0 cursor-pointer"
                        style={{ color: "var(--danger)" }}
                        title="Permanently delete all entries recorded this day"
                      >
                        <Trash2 className="w-3 h-3 shrink-0" />
                        <span>Delete</span>
                      </button>
                    </div>
                  </div>

                  {/* Completed Feed Rows */}
                  {!collapsed && (
                    <div
                      className="divide-y"
                      style={{ borderColor: "var(--border-subtle)" }}
                    >
                      {items.map((entry) => {
                        const isLog = entry.type === "log";
                        const ts = entry.completedAt || entry.createdAt;
                        return (
                          <div
                            key={entry.id}
                            data-search-target-id={entry.id}
                            onPointerDown={(e) =>
                              rowLongPress.onPointerDown(entry, e)
                            }
                            onPointerMove={rowLongPress.onPointerMove}
                            onPointerUp={rowLongPress.onPointerUp}
                            onPointerCancel={rowLongPress.onPointerCancel}
                            onContextMenu={(e) => {
                              e.preventDefault();
                              onOpenContextMenu({ kind: "entry", entry }, e);
                            }}
                            onClick={(e) => {
                              if (rowLongPress.consumeLongPressClick()) {
                                e.preventDefault();
                                e.stopPropagation();
                                return;
                              }
                              onOpenDetail({
                                mode: isLog ? "log" : "task",
                                id: entry.id,
                              });
                            }}
                            className="group flex items-center gap-2.5 px-3.5 py-2.5 select-none lg:select-auto cursor-pointer transition-colors hover:bg-[var(--bg-surface-subtle)]"
                            style={{ borderColor: "var(--border-subtle)" }}
                          >
                            {isLog ? (
                              <span
                                className="h-5 w-5 flex items-center justify-center shrink-0"
                                aria-hidden="true"
                              >
                                <span
                                  className="w-2 h-2 rounded-full"
                                  style={{ backgroundColor: "var(--accent)" }}
                                />
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onToggleCompleted(entry.id);
                                }}
                                className="h-5 w-5 flex items-center justify-center rounded-full shrink-0 cursor-pointer"
                                style={{ color: "var(--success)" }}
                                title="Reopen task"
                                aria-label={`Reopen ${entry.title}`}
                              >
                                <CheckCircle2 className="w-4 h-4" />
                              </button>
                            )}

                            <div className="flex-1 min-w-0">
                              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                                <span
                                  className={`text-xs sm:text-sm truncate max-w-full ${
                                    isLog ? "" : "line-through"
                                  }`}
                                  style={{
                                    color: isLog
                                      ? "var(--text-primary)"
                                      : "var(--text-secondary)",
                                  }}
                                >
                                  {entry.title}
                                </span>
                                {entry.tags.length > 0 && (
                                  <span
                                    className="text-[11px] font-mono truncate"
                                    style={{ color: "var(--text-muted)" }}
                                  >
                                    {entry.tags.map((t) => `#${t}`).join(" ")}
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                              {renderSourceBadge(entry)}

                              <span
                                className="text-[11px] font-mono tabular-nums whitespace-nowrap"
                                style={{
                                  color: isLog
                                    ? "var(--text-muted)"
                                    : "var(--success)",
                                }}
                              >
                                {isLog
                                  ? `At ${formatTime(ts, timeFormat)}`
                                  : `Done ${formatTime(ts, timeFormat)}`}
                              </span>

                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onDeleteEntry(entry.id);
                                }}
                                className="h-6 w-6 flex items-center justify-center rounded-md sm:opacity-0 sm:group-hover:opacity-100 transition-opacity shrink-0 hover:bg-[var(--bg-surface)] cursor-pointer"
                                style={{ color: "var(--danger)" }}
                                title="Delete permanently"
                                aria-label={`Delete ${entry.title}`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}

            {/* Load More Days Button */}
            {groupedByDay.length > visibleDays.length && (
              <div className="pt-1 flex justify-center">
                <button
                  type="button"
                  onClick={() => setVisibleDayLimit((prev) => prev + 7)}
                  className="h-8 px-4 rounded-xl border text-xs font-medium inline-flex items-center gap-2 transition-colors hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-secondary)",
                  }}
                >
                  <span>
                    Load older days (
                    {Math.min(7, groupedByDay.length - visibleDays.length)} of{" "}
                    {groupedByDay.length - visibleDays.length} remaining)
                  </span>
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {/* Confirmation Modal for Delete Day & Delete All */}
      {pendingConfirm && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 overscroll-none"
          role="dialog"
          aria-modal="true"
          aria-labelledby="focus-delete-confirm-title"
        >
          <div
            className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
            onClick={() => setPendingConfirm(null)}
          />
          <div
            className="relative z-10 w-full sm:max-w-sm rounded-t-2xl sm:rounded-2xl border-t border-x sm:border px-5 pt-3 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] sm:p-5 space-y-4 animate-folio-sheet-up sm:animate-none"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-strong)",
              boxShadow: "var(--shadow-popover)",
            }}
          >
            <div className="sm:hidden flex justify-center pb-0.5">
              <span
                className="w-10 h-1 rounded-full"
                style={{ backgroundColor: "var(--border-strong)" }}
              />
            </div>
            <div className="flex items-start gap-3">
              <div
                className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                style={{
                  backgroundColor: "rgba(220, 38, 38, 0.12)",
                  color: "var(--danger)",
                }}
              >
                <AlertTriangle className="w-4.5 h-4.5" />
              </div>
              <div className="space-y-1 min-w-0">
                <h3
                  id="focus-delete-confirm-title"
                  className="font-display text-sm font-bold"
                >
                  {pendingConfirm.scope === "all"
                    ? "Delete All Completed Entries?"
                    : `Delete Entries for ${formatCompactDayHeading(pendingConfirm.dayKey)}?`}
                </h3>
                <p
                  className="text-xs leading-relaxed"
                  style={{ color: "var(--text-secondary)" }}
                >
                  This will permanently delete{" "}
                  <span className="font-semibold tabular-nums">
                    {pendingConfirm.count}{" "}
                    {pendingConfirm.count === 1 ? "entry" : "entries"}
                  </span>{" "}
                  from Kanso&apos;s database and Timeline (including any
                  completed Custom Tab items). To keep them in Timeline, use{" "}
                  <span className="font-medium">Clear</span> instead.
                </p>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setPendingConfirm(null)}
                className="h-9 px-3.5 rounded-xl border text-xs font-medium cursor-pointer hover:bg-[var(--bg-surface-subtle)]"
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
                onClick={handleConfirmDelete}
                className="h-9 px-4 rounded-xl text-xs font-semibold text-white cursor-pointer hover:opacity-95"
                style={{ backgroundColor: "var(--danger)" }}
              >
                Delete Permanently
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
