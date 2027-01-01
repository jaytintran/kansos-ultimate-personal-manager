import React, { useState } from "react";
import {
  ArrowDownUp,
  ChevronsDownUp,
  ChevronsUpDown,
  Columns2,
  Columns3,
  Eye,
  EyeOff,
  LayoutGrid,
  ListFilter,
  ListOrdered,
  Palette,
  RotateCcw,
  SlidersHorizontal,
  Table2,
} from "lucide-react";
import type { ListItemStatus, ListItemUrlDisplay } from "../../types";
import { ListsCardStylePicker, type ListsCardStyle } from "./ListsCardStylePicker";
import {
  LISTS_URL_DISPLAY_OPTIONS,
  LISTS_VISIBILITY_GROUPS,
  type ListsItemBooleanVisibilityKey,
  type ListsItemVisibility,
} from "./ListItemVisuals";
import type { ListsGroupBy, ListsSortMode, ListsViewMode } from "./ListsModals";
import { ThemedSelect } from "../ui/ThemedSelect";

export type ListsDisplayTab = "layout" | "organize" | "filter" | "fields";

/** Remembered per session across popover/sheet opens */
let lastOpenedListsDisplayTab: ListsDisplayTab = "layout";

export interface ListsDisplayTabsPanelProps {
  isDesktop: boolean;
  isSmartScope: boolean;
  hideStatusControls?: boolean;
  isBookTrackingList?: boolean;
  hasSublists?: boolean;
  includeNested?: boolean;
  onChangeIncludeNested?: (include: boolean) => void;
  showSectionSwitch?: boolean;
  activeSection?: "items" | "notes" | "events";
  sectionCounts?: { items: number; notes: number; events: number };
  onChangeSection?: (next: "items" | "notes" | "events") => void;
  viewMode: ListsViewMode;
  boardBy?: "status" | "sublist";
  onChangeBoardBy?: (mode: "status" | "sublist") => void;
  cardStyle: ListsCardStyle;
  gridColumns?: number;
  colorCardsByStatus: boolean;
  truncateTitles: boolean;
  groupBy: ListsGroupBy;
  thenBy: ListsGroupBy;
  sortBy: ListsSortMode;
  statusFilter: ListItemStatus | "all";
  tagFilter: string;
  uniqueTags: string[];
  statusOptions: { id: ListItemStatus; label: string; count: number }[];
  visibility: ListsItemVisibility;
  canOrganizeGroups?: boolean;
  onOpenOrganizeGroups?: () => void;
  collapsibleGroupCount?: number;
  areAllGroupsCollapsed?: boolean;
  onToggleCollapseAllGroups?: () => void;
  onChangeViewMode: (vm: ListsViewMode) => void;
  onChangeCardStyle: (cs: ListsCardStyle) => void;
  onChangeGridColumns: (cols: number | undefined) => void;
  onToggleColorCardsByStatus: () => void;
  onChangeTruncateTitles: (truncate: boolean) => void;
  onChangeGroupBy: (gb: ListsGroupBy) => void;
  onChangeThenBy: (tb: ListsGroupBy) => void;
  onChangeSortBy: (sb: ListsSortMode) => void;
  onChangeStatusFilter: (st: ListItemStatus | "all") => void;
  onChangeTagFilter: (tag: string) => void;
  onToggleVisibility: (key: ListsItemBooleanVisibilityKey) => void;
  onChangeUrlDisplay: (mode: ListItemUrlDisplay) => void;
  onResetVisibility: () => void;
  onResetLayout?: () => void;
  onResetOrganize?: () => void;
  onResetFilters?: () => void;
  onResetAll: () => void;
  compact?: boolean;
}

const DISPLAY_TABS: Array<{
  id: ListsDisplayTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "layout", label: "Layout", icon: LayoutGrid },
  { id: "organize", label: "Organize", icon: ArrowDownUp },
  { id: "filter", label: "Filter", icon: ListFilter },
  { id: "fields", label: "Fields", icon: SlidersHorizontal },
];

export const ListsDisplayTabsPanel: React.FC<ListsDisplayTabsPanelProps> = ({
  isDesktop,
  isSmartScope,
  hideStatusControls = false,
  isBookTrackingList = false,
  hasSublists = false,
  includeNested = true,
  onChangeIncludeNested,
  showSectionSwitch = false,
  activeSection = "items",
  sectionCounts,
  onChangeSection,
  viewMode,
  boardBy = "status",
  onChangeBoardBy,
  cardStyle,
  gridColumns,
  colorCardsByStatus,
  truncateTitles,
  groupBy,
  thenBy,
  sortBy,
  statusFilter,
  tagFilter,
  uniqueTags,
  statusOptions,
  visibility,
  canOrganizeGroups = false,
  onOpenOrganizeGroups,
  collapsibleGroupCount = 0,
  areAllGroupsCollapsed = false,
  onToggleCollapseAllGroups,
  onChangeViewMode,
  onChangeCardStyle,
  onChangeGridColumns,
  onToggleColorCardsByStatus,
  onChangeTruncateTitles,
  onChangeGroupBy,
  onChangeThenBy,
  onChangeSortBy,
  onChangeStatusFilter,
  onChangeTagFilter,
  onToggleVisibility,
  onChangeUrlDisplay,
  onResetVisibility,
  onResetLayout,
  onResetOrganize,
  onResetFilters,
  onResetAll,
  compact = false,
}) => {
  const [activeTab, setActiveTabState] = useState<ListsDisplayTab>(
    lastOpenedListsDisplayTab,
  );

  const setActiveTab = (next: ListsDisplayTab) => {
    lastOpenedListsDisplayTab = next;
    setActiveTabState(next);
  };

  const handleResetCurrentTab = () => {
    if (activeTab === "layout") {
      onResetLayout?.();
    } else if (activeTab === "organize") {
      onResetOrganize?.();
    } else if (activeTab === "filter") {
      onResetFilters?.();
    } else {
      onResetVisibility();
    }
  };

  const viewModeOptions: Array<{
    id: ListsViewMode;
    icon: React.ComponentType<{ className?: string }>;
    label: string;
  }> = [
    { id: "grid", icon: LayoutGrid, label: "Grid" },
    { id: "table", icon: Table2, label: "Table" },
    { id: "board", icon: Columns3, label: "Kanban" },
    ...(isDesktop && !isSmartScope
      ? [{ id: "split" as const, icon: Columns2, label: "2-Pane" }]
      : []),
  ];

  const gridColumnOptions: Array<{ value: number | undefined; label: string }> = [
    { value: undefined, label: "Auto" },
    { value: 2, label: "2" },
    { value: 3, label: "3" },
    { value: 4, label: "4" },
    { value: 5, label: "5" },
    { value: 6, label: "6" },
  ];

  return (
    <div className="space-y-2.5">
      {/* Sub-Tabs (No badges or indicator dots) */}
      <div
        className="grid grid-cols-4 gap-0.5 p-0.5 rounded-xl border"
        style={{
          backgroundColor: "var(--bg-surface-subtle)",
          borderColor: "var(--border-subtle)",
        }}
        role="tablist"
        aria-label="Lists display sections"
      >
        {DISPLAY_TABS.map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(t.id)}
              className={`rounded-lg font-semibold inline-flex items-center justify-center transition-colors cursor-pointer whitespace-nowrap ${
                isDesktop && !compact
                  ? "h-7.5 px-1.5 text-[11px] gap-1"
                  : "h-7.5 px-1 text-[11px] gap-1"
              }`}
              style={{
                backgroundColor: active ? "var(--bg-surface)" : "transparent",
                color: active ? "var(--accent)" : "var(--text-secondary)",
                boxShadow: active ? "0 1px 2px rgba(0,0,0,0.06)" : "none",
              }}
            >
              <Icon className="w-3 h-3 shrink-0" />
              <span className={isDesktop && !compact ? "" : "truncate"}>
                {t.label}
              </span>
            </button>
          );
        })}
      </div>

      {/* Tab Body */}
      <div className="space-y-2">
        {activeTab === "layout" && (
          <>
            <div className="space-y-1.5">
              <span
                className="text-[11px] font-semibold uppercase tracking-wider block"
                style={{ color: "var(--text-muted)" }}
              >
                View Mode
              </span>
              <div
                className={`grid ${isDesktop ? "grid-cols-4" : "grid-cols-3"} gap-1`}
              >
                {viewModeOptions.map((vm) => {
                  const Icon = vm.icon;
                  const active = viewMode === vm.id;
                  return (
                    <button
                      key={vm.id}
                      type="button"
                      onClick={() => onChangeViewMode(vm.id)}
                      aria-pressed={active}
                      className="h-10 px-1 rounded-lg border flex flex-col items-center justify-center gap-0.5 transition-colors hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                      style={{
                        backgroundColor: active
                          ? "var(--accent-soft)"
                          : "var(--bg-surface)",
                        borderColor: active
                          ? "var(--accent)"
                          : "var(--border-subtle)",
                        color: active
                          ? "var(--accent)"
                          : "var(--text-secondary)",
                      }}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span className="text-[11px] font-medium leading-none">
                        {vm.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {viewMode === "grid" && !isBookTrackingList && (
              <div
                className="pt-2 border-t space-y-1"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <span
                  className="text-[11px] font-semibold uppercase tracking-wider block"
                  style={{ color: "var(--text-muted)" }}
                >
                  Card Style
                </span>
                <ListsCardStylePicker
                  value={cardStyle}
                  compact
                  onChange={onChangeCardStyle}
                />
              </div>
            )}

            {(viewMode === "grid" || viewMode === "split") && (
              <div
                className="pt-2 border-t space-y-1"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="text-[11px] font-semibold uppercase tracking-wider"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Cards per Row
                  </span>
                  <span
                    className="text-[11px] font-mono tabular-nums"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {gridColumns ? `${gridColumns}` : "Auto"}
                  </span>
                </div>
                <div className="grid grid-cols-6 gap-1">
                  {gridColumnOptions.map((opt) => {
                    const active = gridColumns === opt.value;
                    return (
                      <button
                        key={opt.label}
                        type="button"
                        aria-pressed={active}
                        onClick={() => onChangeGridColumns(opt.value)}
                        className="h-7 rounded-lg border text-[11px] font-medium transition-colors hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                        style={{
                          backgroundColor: active
                            ? "var(--accent-soft)"
                            : "var(--bg-surface)",
                          borderColor: active
                            ? "var(--accent)"
                            : "var(--border-subtle)",
                          color: active
                            ? "var(--accent)"
                            : "var(--text-secondary)",
                        }}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div
              className="pt-2 border-t space-y-1.5"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              {!hideStatusControls &&
                (viewMode === "grid" ||
                  viewMode === "board" ||
                  viewMode === "split") && (
                  <button
                    type="button"
                    onClick={onToggleColorCardsByStatus}
                    aria-pressed={colorCardsByStatus}
                    className="w-full h-8 px-2.5 rounded-lg border text-xs font-medium flex items-center justify-between gap-2 whitespace-nowrap transition-colors hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                    style={{
                      backgroundColor: colorCardsByStatus
                        ? "var(--accent-soft)"
                        : "var(--bg-surface)",
                      borderColor: colorCardsByStatus
                        ? "var(--accent)"
                        : "var(--border-subtle)",
                      color: colorCardsByStatus
                        ? "var(--accent)"
                        : "var(--text-secondary)",
                    }}
                  >
                    <span className="inline-flex items-center gap-1.5 min-w-0">
                      <Palette className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">Color Cards by Status</span>
                    </span>
                    <span className="font-mono text-[10px] shrink-0">
                      {colorCardsByStatus ? "On" : "Off"}
                    </span>
                  </button>
                )}

              <div className="space-y-1">
                <span
                  className="text-[11px] font-medium block"
                  style={{ color: "var(--text-muted)" }}
                >
                  Item Titles
                </span>
                <div className="grid grid-cols-2 gap-1">
                  {(
                    [
                      { truncate: true, label: "Truncate" },
                      { truncate: false, label: "Wrap" },
                    ] as const
                  ).map((opt) => {
                    const active = truncateTitles === opt.truncate;
                    return (
                      <button
                        key={opt.label}
                        type="button"
                        onClick={() => onChangeTruncateTitles(opt.truncate)}
                        aria-pressed={active}
                        className="h-7 px-2 rounded-lg border text-[11px] font-medium whitespace-nowrap transition-colors cursor-pointer"
                        style={{
                          backgroundColor: active
                            ? "var(--accent-soft)"
                            : "var(--bg-surface)",
                          borderColor: active
                            ? "var(--accent)"
                            : "var(--border-subtle)",
                          color: active
                            ? "var(--accent)"
                            : "var(--text-secondary)",
                        }}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </>
        )}

        {activeTab === "organize" && (
          <div className="space-y-2">
            {viewMode === "board" &&
            !isSmartScope &&
            hasSublists &&
            includeNested &&
            !hideStatusControls &&
            onChangeBoardBy ? (
              <div className="space-y-1">
                <label
                  className="text-[11px] font-medium"
                  style={{ color: "var(--text-muted)" }}
                >
                  Board Columns
                </label>
                <ThemedSelect
                  value={boardBy}
                  onChange={(v) => onChangeBoardBy(v as "status" | "sublist")}
                  options={[
                    { value: "sublist", label: "Sublists" },
                    { value: "status", label: "Status" },
                  ]}
                  ariaLabel="Board columns"
                  menuTitle="Board Columns"
                  fullWidth
                />
              </div>
            ) : (
              viewMode !== "board" && (
                <>
                  <div className="space-y-1">
                    <label
                      className="text-[11px] font-medium"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Group By
                    </label>
                    <ThemedSelect
                      value={groupBy}
                      onChange={(v) => onChangeGroupBy(v as ListsGroupBy)}
                      options={[
                        ...(isSmartScope
                          ? [{ value: "subtab", label: "Sub-tabs" }]
                          : []),
                        ...(hasSublists && includeNested
                          ? [{ value: "sublist", label: "Sublist" }]
                          : []),
                        ...(!hideStatusControls
                          ? [{ value: "status", label: "Status" }]
                          : []),
                        { value: "date", label: "Due / Updated" },
                        { value: "tag", label: "Tag" },
                        { value: "none", label: "None" },
                      ]}
                      ariaLabel="Group by"
                      menuTitle="Group By"
                      fullWidth
                    />
                  </div>

                  {groupBy !== "none" && (
                    <div className="space-y-1">
                      <label
                        className="text-[11px] font-medium"
                        style={{ color: "var(--text-muted)" }}
                      >
                        Then By
                      </label>
                      <ThemedSelect
                        value={thenBy}
                        onChange={(v) => onChangeThenBy(v as ListsGroupBy)}
                        options={[
                          { value: "none", label: "None" },
                          ...(hasSublists && includeNested
                            ? [{ value: "sublist", label: "Sublist" }]
                            : []),
                          ...(groupBy !== "tag"
                            ? [{ value: "tag", label: "Tag" }]
                            : []),
                          ...(groupBy !== "date"
                            ? [{ value: "date", label: "Due / Updated" }]
                            : []),
                          ...(!hideStatusControls && groupBy !== "status"
                            ? [{ value: "status", label: "Status" }]
                            : []),
                        ]}
                        ariaLabel="Then by"
                        menuTitle="Then By"
                        fullWidth
                      />
                    </div>
                  )}
                </>
              )
            )}

            <div className="space-y-1">
              <label
                className="text-[11px] font-medium"
                style={{ color: "var(--text-muted)" }}
              >
                Sort Order
              </label>
              <ThemedSelect
                value={sortBy}
                onChange={(v) => onChangeSortBy(v as ListsSortMode)}
                options={[
                  { value: "custom", label: "Custom Drag Order" },
                  { value: "newest", label: "Recently Added" },
                  { value: "oldest", label: "Oldest First" },
                  { value: "title", label: "Title A-Z" },
                  { value: "title-desc", label: "Title Z-A" },
                  ...(!hideStatusControls
                    ? [
                        { value: "status", label: "Status" },
                        { value: "status-desc", label: "Status (Reversed)" },
                      ]
                    : []),
                  { value: "dueDate", label: "Due Date (Soonest)" },
                  { value: "dueDate-desc", label: "Due Date (Latest)" },
                ]}
                ariaLabel="Sort items"
                menuTitle="Sort Order"
                fullWidth
              />
            </div>

            {hasSublists && onChangeIncludeNested && (
              <div className="space-y-1 pt-1">
                <span
                  className="text-[11px] font-medium block"
                  style={{ color: "var(--text-muted)" }}
                >
                  Sublist Scope
                </span>
                <div className="grid grid-cols-2 gap-1">
                  <button
                    type="button"
                    onClick={() => onChangeIncludeNested(false)}
                    aria-pressed={!includeNested}
                    className="h-7 px-2 rounded-lg border text-[11px] font-medium cursor-pointer"
                    style={{
                      backgroundColor: !includeNested
                        ? "var(--accent-soft)"
                        : "var(--bg-surface)",
                      borderColor: !includeNested
                        ? "var(--accent)"
                        : "var(--border-subtle)",
                      color: !includeNested
                        ? "var(--accent)"
                        : "var(--text-secondary)",
                    }}
                  >
                    Root Only
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeIncludeNested(true)}
                    aria-pressed={includeNested}
                    className="h-7 px-2 rounded-lg border text-[11px] font-medium cursor-pointer"
                    style={{
                      backgroundColor: includeNested
                        ? "var(--accent-soft)"
                        : "var(--bg-surface)",
                      borderColor: includeNested
                        ? "var(--accent)"
                        : "var(--border-subtle)",
                      color: includeNested
                        ? "var(--accent)"
                        : "var(--text-secondary)",
                    }}
                  >
                    All Nested
                  </button>
                </div>
              </div>
            )}

            {/* Organize Groups & Collapse All Actions */}
            {(canOrganizeGroups || collapsibleGroupCount > 0) && (
              <div
                className="pt-2 border-t space-y-1.5"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                {canOrganizeGroups && onOpenOrganizeGroups && (
                  <button
                    type="button"
                    onClick={onOpenOrganizeGroups}
                    className="w-full h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                    style={{
                      backgroundColor: "var(--accent-soft)",
                      borderColor: "var(--accent)",
                      color: "var(--accent)",
                    }}
                  >
                    <ListOrdered className="w-3.5 h-3.5 shrink-0" />
                    <span>Organize Groups</span>
                  </button>
                )}

                {collapsibleGroupCount > 0 && onToggleCollapseAllGroups && (
                  <button
                    type="button"
                    onClick={onToggleCollapseAllGroups}
                    className="w-full h-7 px-2.5 rounded-lg border text-[11px] font-medium inline-flex items-center justify-center gap-1.5 hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-secondary)",
                    }}
                  >
                    {areAllGroupsCollapsed ? (
                      <ChevronsUpDown className="w-3 h-3" />
                    ) : (
                      <ChevronsDownUp className="w-3 h-3" />
                    )}
                    <span>
                      {areAllGroupsCollapsed
                        ? "Expand all groups"
                        : "Collapse all groups"}
                    </span>
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {activeTab === "filter" && (
          <div className="space-y-2.5">
            {showSectionSwitch && onChangeSection && (
              <div className="space-y-1.5">
                <div
                  className="text-[11px] font-semibold uppercase tracking-wider"
                  style={{ color: "var(--text-muted)" }}
                >
                  Section
                </div>
                <div
                  role="tablist"
                  aria-label="List canvas sections"
                  className="grid grid-cols-3 p-0.5 rounded-lg border"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  {(
                    [
                      { id: "items" as const, label: "Items" },
                      { id: "notes" as const, label: "Notes" },
                      { id: "events" as const, label: "Events" },
                    ] as const
                  ).map((sec) => {
                    const active = activeSection === sec.id;
                    const count = sectionCounts?.[sec.id];
                    return (
                      <button
                        key={sec.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => onChangeSection(sec.id)}
                        className="h-7 px-1.5 rounded-md text-[11px] font-medium inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
                        style={{
                          backgroundColor: active
                            ? "var(--accent-soft)"
                            : "transparent",
                          color: active
                            ? "var(--accent)"
                            : "var(--text-secondary)",
                        }}
                      >
                        <span>{sec.label}</span>
                        {count !== undefined && (
                          <span className="font-mono tabular-nums text-[10px] opacity-75">
                            {count}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
            {!isSmartScope && !hideStatusControls && (
              <div className="space-y-1.5">
                <div
                  className="text-[11px] font-semibold uppercase tracking-wider"
                  style={{ color: "var(--text-muted)" }}
                >
                  Status
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => onChangeStatusFilter("all")}
                    className="h-7 px-2.5 rounded-lg border text-[11px] font-medium cursor-pointer"
                    style={{
                      backgroundColor:
                        statusFilter === "all"
                          ? "var(--accent-soft)"
                          : "var(--bg-surface)",
                      borderColor:
                        statusFilter === "all"
                          ? "var(--accent)"
                          : "var(--border-subtle)",
                      color:
                        statusFilter === "all"
                          ? "var(--accent)"
                          : "var(--text-secondary)",
                    }}
                  >
                    All
                  </button>
                  {statusOptions.map((st) => {
                    const active = statusFilter === st.id;
                    return (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() =>
                          onChangeStatusFilter(active ? "all" : st.id)
                        }
                        className="h-7 px-2.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                        style={{
                          backgroundColor: active
                            ? "var(--accent-soft)"
                            : "var(--bg-surface)",
                          borderColor: active
                            ? "var(--accent)"
                            : "var(--border-subtle)",
                          color: active
                            ? "var(--accent)"
                            : "var(--text-secondary)",
                        }}
                      >
                        <span>{st.label}</span>
                        <span className="font-mono text-[10.5px] opacity-75">
                          {st.count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <div
                className="text-[11px] font-semibold uppercase tracking-wider"
                style={{ color: "var(--text-muted)" }}
              >
                Tags
              </div>
              {uniqueTags.length === 0 ? (
                <p
                  className="text-xs py-2"
                  style={{ color: "var(--text-muted)" }}
                >
                  No tags in this list yet.
                </p>
              ) : (
                <div className="flex flex-wrap gap-1.5 max-h-44 overflow-y-auto">
                  <button
                    type="button"
                    onClick={() => onChangeTagFilter("all")}
                    className="h-7 px-2.5 rounded-lg border text-[11px] font-mono cursor-pointer"
                    style={{
                      backgroundColor:
                        tagFilter === "all"
                          ? "var(--accent-soft)"
                          : "var(--bg-surface)",
                      borderColor:
                        tagFilter === "all"
                          ? "var(--accent)"
                          : "var(--border-subtle)",
                      color:
                        tagFilter === "all"
                          ? "var(--accent)"
                          : "var(--text-secondary)",
                    }}
                  >
                    All tags
                  </button>
                  {uniqueTags.map((t) => {
                    const active = tagFilter === t;
                    return (
                      <button
                        key={t}
                        type="button"
                        onClick={() => onChangeTagFilter(active ? "all" : t)}
                        className="h-7 px-2.5 rounded-lg border text-[11px] font-mono cursor-pointer"
                        style={{
                          backgroundColor: active
                            ? "var(--accent-soft)"
                            : "var(--bg-surface)",
                          borderColor: active
                            ? "var(--accent)"
                            : "var(--border-subtle)",
                          color: active
                            ? "var(--accent)"
                            : "var(--text-secondary)",
                        }}
                      >
                        #{t}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === "fields" && (
          <div className="space-y-2">
            {LISTS_VISIBILITY_GROUPS.map((group) => {
              const items = group.items.filter(
                (opt) => !(hideStatusControls && opt.hideWhenStatusHidden),
              );
              return (
                <div key={group.id} className="space-y-1">
                  <div
                    className="text-[10px] font-semibold uppercase tracking-wider"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {group.label}
                  </div>

                  {group.id === "content" && (
                    <div className="grid grid-cols-4 gap-1 pb-0.5">
                      {LISTS_URL_DISPLAY_OPTIONS.map((opt) => {
                        const active = visibility.urlDisplay === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => onChangeUrlDisplay(opt.id)}
                            aria-pressed={active}
                            className="h-6 rounded-md border text-[10.5px] font-medium cursor-pointer transition-colors"
                            style={{
                              backgroundColor: active
                                ? "var(--accent-soft)"
                                : "var(--bg-surface)",
                              borderColor: active
                                ? "var(--accent)"
                                : "var(--border-subtle)",
                              color: active
                                ? "var(--accent)"
                                : "var(--text-secondary)",
                            }}
                            title={`URL display: ${opt.label}`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-1">
                    {items.map(({ key, label }) => {
                      const shown = Boolean(visibility[key]);
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => onToggleVisibility(key)}
                          aria-pressed={shown}
                          className="h-7 px-2 rounded-lg border text-[11px] font-medium flex items-center justify-between gap-1 transition-colors hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                          style={{
                            backgroundColor: "var(--bg-surface)",
                            borderColor: "var(--border-subtle)",
                            color: shown
                              ? "var(--text-primary)"
                              : "var(--text-muted)",
                          }}
                        >
                          <span className="truncate">{label}</span>
                          {shown ? (
                            <Eye
                              className="w-3 h-3 shrink-0"
                              style={{ color: "var(--accent)" }}
                            />
                          ) : (
                            <EyeOff
                              className="w-3 h-3 shrink-0 opacity-55"
                              style={{ color: "var(--text-muted)" }}
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}

            {viewMode === "grid" && (
              <button
                type="button"
                onClick={() => onToggleVisibility("hideGridFooter")}
                aria-pressed={visibility.hideGridFooter}
                className="w-full h-7 px-2.5 rounded-lg border text-[11px] font-medium flex items-center justify-between gap-2 transition-colors hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                style={{
                  backgroundColor: visibility.hideGridFooter
                    ? "var(--accent-soft)"
                    : "var(--bg-surface)",
                  borderColor: visibility.hideGridFooter
                    ? "var(--accent)"
                    : "var(--border-subtle)",
                  color: visibility.hideGridFooter
                    ? "var(--accent)"
                    : "var(--text-secondary)",
                }}
              >
                <span>Hide Card Footer</span>
                <span className="font-mono text-[10px]">
                  {visibility.hideGridFooter ? "On" : "Off"}
                </span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Footer: Reset current tab + Reset all */}
      <div
        className="flex items-center justify-between gap-2 pt-2 border-t"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        <button
          type="button"
          onClick={handleResetCurrentTab}
          className="h-7 px-2 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1 transition-colors hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-secondary)",
          }}
        >
          <RotateCcw className="w-3 h-3" />
          <span>Reset tab</span>
        </button>

        <button
          type="button"
          onClick={onResetAll}
          className="h-7 px-2 rounded-lg text-[11px] font-medium inline-flex items-center gap-1 transition-colors hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
          style={{ color: "var(--text-muted)" }}
        >
          <RotateCcw className="w-3 h-3" />
          <span>Reset all</span>
        </button>
      </div>
    </div>
  );
};
