import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  Calendar,
  Check,
  FileText,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import type {
  Entry,
  ListCollection,
  ListItemStatus,
  ListItemUrlDisplay,
} from "../../types";
import type {
  ListsItemBooleanVisibilityKey,
  ListsItemVisibility,
} from "./ListItemVisuals";
import type { ListsCardStyle } from "./ListsCardStylePicker";
import { ListsDisplayTabsPanel } from "./ListsDisplayTabsPanel";
import { formatCompactDayHeading, getEntryDayKey, toLocalDateKey } from "../../utils/date";

export type ListsViewMode = "grid" | "table" | "board" | "split";
export type ListsGroupBy =
  | "tag"
  | "topic"
  | "status"
  | "sublist"
  | "subtab"
  | "date"
  | "provider"
  | "platform"
  | "none";
export type ListsSortMode =
  | "custom"
  | "newest"
  | "oldest"
  | "title"
  | "title-desc"
  | "status"
  | "status-desc"
  | "dueDate"
  | "dueDate-desc";

/* ================= 1. SAFE DELETE LIST MODAL ================= */
interface DeleteListConfirmModalProps {
  list: ListCollection | null;
  itemCount: number;
  descendantCount?: number;
  linkedNotesCount?: number;
  exclusivelyLinkedNotesCount?: number;
  sharedNotesCount?: number;
  otherLists: ListCollection[];
  getOptionLabel?: (list: ListCollection) => string;
  onCancel: () => void;
  onDelete: (
    moveItemsToListId?: string,
    linkedNotesBehavior?: "keep" | "delete",
  ) => void;
}

export const DeleteListConfirmModal: React.FC<DeleteListConfirmModalProps> = ({
  list,
  itemCount,
  descendantCount = 0,
  linkedNotesCount = 0,
  exclusivelyLinkedNotesCount = 0,
  sharedNotesCount = 0,
  otherLists,
  getOptionLabel,
  onCancel,
  onDelete,
}) => {
  const [targetListId, setTargetListId] = useState<string>(
    () => otherLists[0]?.id ?? "",
  );

  React.useEffect(() => {
    setTargetListId(otherLists[0]?.id ?? "");
  }, [list?.id, otherLists]);

  if (!list) return null;

  const hasLinkedNotesToDecide = itemCount > 0 && linkedNotesCount > 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 overscroll-none"
      role="dialog"
      aria-modal="true"
      aria-label={`Delete ${list.title}`}
    >
      <div
        className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
        onClick={onCancel}
      />
      <div
        className="relative z-10 w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl border-t border-x sm:border px-5 pt-3 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] sm:p-5 space-y-4 max-h-[85dvh] overflow-y-auto animate-folio-sheet-up sm:animate-none"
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
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span
              className="h-8 w-8 rounded-lg flex items-center justify-center shrink-0"
              style={{
                backgroundColor: "rgba(220, 38, 38, 0.12)",
                color: "var(--danger)",
              }}
            >
              <AlertTriangle className="w-4 h-4" />
            </span>
            <div>
              <h3 className="font-display text-sm font-bold">
                Delete &ldquo;{list.title}&rdquo;?
              </h3>
              <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                {descendantCount > 0
                  ? `Includes ${descendantCount} nested ${
                      descendantCount === 1 ? "sublist" : "sublists"
                    } and ${itemCount} total ${
                      itemCount === 1 ? "item" : "items"
                    }.`
                  : itemCount === 0
                    ? "This list is empty."
                    : `This list contains ${itemCount} ${
                        itemCount === 1 ? "item" : "items"
                      }.`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onCancel}
            className="h-9 w-9 sm:h-7 sm:w-7 flex items-center justify-center rounded-md cursor-pointer"
            style={{ color: "var(--text-muted)" }}
            aria-label="Cancel"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {hasLinkedNotesToDecide && (
          <div
            className="rounded-xl border p-3 space-y-1"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <p
              className="text-xs leading-relaxed"
              style={{ color: "var(--text-secondary)" }}
            >
              {linkedNotesCount === 1
                ? "1 note is linked to items in this list."
                : `${linkedNotesCount} notes are linked to items in this list.`}{" "}
              Move items to preserve them, or choose whether to keep or delete
              linked notes if deleting everything.
            </p>
            {sharedNotesCount > 0 && exclusivelyLinkedNotesCount >= 0 && (
              <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                {sharedNotesCount}{" "}
                {sharedNotesCount === 1 ? "note is" : "notes are"} shared with
                other items or books and will keep those other links.
              </p>
            )}
          </div>
        )}

        {itemCount > 0 && otherLists.length > 0 && (
          <div
            className="rounded-xl border p-3 space-y-2.5"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <p
              className="text-xs font-medium"
              style={{ color: "var(--text-primary)" }}
            >
              Move {itemCount} {itemCount === 1 ? "item" : "items"} to another
              list before deleting:
            </p>
            <div className="flex items-center gap-2">
              <select
                value={targetListId}
                onChange={(e) => setTargetListId(e.target.value)}
                className="flex-1 min-w-0 h-8 px-2.5 rounded-lg border text-xs outline-none cursor-pointer"
                style={{
                  backgroundColor: "var(--bg-canvas)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              >
                {otherLists.map((ol) => (
                  <option key={ol.id} value={ol.id}>
                    {getOptionLabel ? getOptionLabel(ol) : ol.title}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={!targetListId}
                onClick={() => onDelete(targetListId, "keep")}
                className="h-8 px-3 rounded-lg text-xs font-semibold shrink-0 disabled:opacity-40 cursor-pointer"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-fg)",
                }}
              >
                Move &amp; Delete
              </button>
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onCancel}
            className="h-8 px-3 rounded-lg border text-xs font-medium cursor-pointer"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
          >
            Cancel
          </button>
          {hasLinkedNotesToDecide ? (
            <>
              <button
                type="button"
                onClick={() => onDelete(undefined, "keep")}
                className="h-8 px-3 rounded-lg border text-xs font-semibold cursor-pointer"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-strong)",
                  color: "var(--text-primary)",
                }}
              >
                Keep Notes &amp; Delete List
              </button>
              <button
                type="button"
                onClick={() => onDelete(undefined, "delete")}
                className="h-8 px-3.5 rounded-lg text-xs font-semibold cursor-pointer"
                style={{
                  backgroundColor: "var(--danger)",
                  color: "#ffffff",
                }}
              >
                Delete List &amp; Notes
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => onDelete(undefined, "keep")}
              className="h-8 px-3.5 rounded-lg text-xs font-semibold cursor-pointer"
              style={{
                backgroundColor: "var(--danger)",
                color: "#ffffff",
              }}
            >
              {itemCount > 0
                ? `Delete List & ${itemCount} ${
                    itemCount === 1 ? "Item" : "Items"
                  }`
                : "Delete List"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

/* ================= 2. ATTACH EXISTING NOTE / EVENT PICKER MODAL ================= */
interface AttachLinkedEntriesModalProps {
  open: boolean;
  kind: "notes" | "events";
  list: ListCollection | null;
  entries: Entry[];
  onToggleEntry: (entry: Entry) => void;
  onClose: () => void;
}

export const AttachLinkedEntriesModal: React.FC<
  AttachLinkedEntriesModalProps
> = ({ open, kind, list, entries, onToggleEntry, onClose }) => {
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const sorted = [...entries].sort(
      (a, b) =>
        new Date(b.updatedAt || b.createdAt).getTime() -
        new Date(a.updatedAt || a.createdAt).getTime(),
    );
    if (!q) return sorted;
    return sorted.filter(
      (e) =>
        (e.title || "").toLowerCase().includes(q) ||
        (e.tags || []).some((t) => t.toLowerCase().includes(q)),
    );
  }, [entries, query]);

  if (!open || !list) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 overscroll-none"
      role="dialog"
      aria-modal="true"
      aria-label={`Attach ${kind} to ${list.title}`}
    >
      <div
        className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
        onClick={onClose}
      />
      <div
        className="relative z-10 w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl border-t border-x sm:border overflow-hidden flex flex-col max-h-[85dvh] sm:max-h-[75dvh] pb-safe sm:pb-0 animate-folio-sheet-up sm:animate-none"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-strong)",
          boxShadow: "var(--shadow-popover)",
        }}
      >
        <div className="sm:hidden pt-2.5 pb-1 flex justify-center shrink-0">
          <span
            className="w-10 h-1 rounded-full"
            style={{ backgroundColor: "var(--border-strong)" }}
          />
        </div>
        <div
          className="px-4 py-3 border-b flex items-center justify-between gap-2"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <h3 className="font-display text-sm font-bold truncate">
            Attach {kind === "notes" ? "Notes" : "Events"} to {list.title}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="h-9 w-9 sm:h-7 sm:w-7 flex items-center justify-center rounded-md cursor-pointer"
            style={{ color: "var(--text-muted)" }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div
          className="px-4 py-2.5 border-b"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div
            className="h-8 px-2.5 rounded-lg border flex items-center gap-2"
            style={{
              backgroundColor: "var(--bg-surface)",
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
              placeholder={`Search ${kind}...`}
              autoFocus
              className="flex-1 min-w-0 bg-transparent text-xs outline-none"
              style={{ color: "var(--text-primary)" }}
            />
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-2 space-y-1">
          {filtered.length === 0 ? (
            <p
              className="py-8 text-center text-xs"
              style={{ color: "var(--text-muted)" }}
            >
              No matching {kind} found.
            </p>
          ) : (
            filtered.map((entry) => {
              const linked = (entry.listIds || []).includes(list.id);
              const dateLabel =
                kind === "notes"
                  ? formatCompactDayHeading(
                      toLocalDateKey(entry.updatedAt || entry.createdAt),
                    )
                  : formatCompactDayHeading(getEntryDayKey(entry));

              return (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => onToggleEntry(entry)}
                  className="w-full px-3 py-2 rounded-xl flex items-center justify-between gap-2 text-left transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                  style={{
                    backgroundColor: linked
                      ? "var(--accent-soft)"
                      : "transparent",
                  }}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {kind === "notes" ? (
                      <FileText
                        className="w-3.5 h-3.5 shrink-0"
                        style={{
                          color: linked
                            ? "var(--accent)"
                            : "var(--text-muted)",
                        }}
                      />
                    ) : (
                      <Calendar
                        className="w-3.5 h-3.5 shrink-0"
                        style={{
                          color: linked
                            ? "var(--accent)"
                            : "var(--text-muted)",
                        }}
                      />
                    )}
                    <div className="min-w-0">
                      <div
                        className="text-xs font-medium truncate"
                        style={{ color: "var(--text-primary)" }}
                      >
                        {entry.title ||
                          (kind === "notes"
                            ? "Untitled Note"
                            : "Untitled Event")}
                      </div>
                      <div
                        className="text-[11px] font-mono tabular-nums truncate"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {dateLabel}
                        {entry.tags && entry.tags.length > 0
                          ? ` · ${entry.tags.map((t) => `#${t}`).join(" ")}`
                          : ""}
                      </div>
                    </div>
                  </div>

                  <span
                    className="h-5 w-5 rounded-md border flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: linked
                        ? "var(--accent)"
                        : "var(--bg-surface)",
                      borderColor: linked
                        ? "var(--accent)"
                        : "var(--border-strong)",
                      color: "var(--accent-fg)",
                    }}
                  >
                    {linked && <Check className="w-3 h-3" />}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};

/* ================= 3. MOBILE SLIDE-UP FILTER & LAYOUT SHEET ================= */
interface MobileListsFilterSheetProps {
  open: boolean;
  onClose: () => void;
  isSmartScope: boolean;
  hideStatusControls?: boolean;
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
  groupBy: ListsGroupBy;
  thenBy: ListsGroupBy;
  sortBy: ListsSortMode;
  statusFilter: ListItemStatus | "all";
  tagFilter: string;
  uniqueTags: string[];
  statusOptions: { id: ListItemStatus; label: string; count: number }[];
  visibility: ListsItemVisibility;
  cardStyle?: ListsCardStyle;
  isBookTrackingList?: boolean;
  gridColumns?: number;
  colorCardsByStatus?: boolean;
  truncateTitles?: boolean;
  canOrganizeGroups?: boolean;
  onOpenOrganizeGroups?: () => void;
  collapsibleGroupCount?: number;
  areAllGroupsCollapsed?: boolean;
  onToggleCollapseAllGroups?: () => void;
  onChangeCardStyle?: (cs: ListsCardStyle) => void;
  onChangeGridColumns?: (cols: number | undefined) => void;
  onToggleColorCardsByStatus?: () => void;
  onChangeTruncateTitles?: (truncate: boolean) => void;
  onChangeViewMode: (vm: ListsViewMode) => void;
  onChangeGroupBy: (gb: ListsGroupBy) => void;
  onChangeThenBy: (tb: ListsGroupBy) => void;
  onChangeSortBy: (sb: ListsSortMode) => void;
  onChangeStatusFilter: (st: ListItemStatus | "all") => void;
  onChangeTagFilter: (tag: string) => void;
  onToggleVisibility: (key: ListsItemBooleanVisibilityKey) => void;
  onChangeUrlDisplay?: (mode: ListItemUrlDisplay) => void;
  onResetVisibility: () => void;
  onResetLayout?: () => void;
  onResetOrganize?: () => void;
  onResetFilters: () => void;
  onResetAll?: () => void;
}

export const MobileListsFilterSheet: React.FC<MobileListsFilterSheetProps> = ({
  open,
  onClose,
  isSmartScope,
  hideStatusControls = false,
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
  groupBy,
  thenBy,
  sortBy,
  statusFilter,
  tagFilter,
  uniqueTags,
  statusOptions,
  visibility,
  cardStyle = "editorial",
  isBookTrackingList = false,
  gridColumns,
  colorCardsByStatus = false,
  truncateTitles = true,
  canOrganizeGroups = false,
  onOpenOrganizeGroups,
  collapsibleGroupCount = 0,
  areAllGroupsCollapsed = false,
  onToggleCollapseAllGroups,
  onChangeCardStyle,
  onChangeGridColumns,
  onToggleColorCardsByStatus,
  onChangeTruncateTitles,
  onChangeViewMode,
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
}) => {
  if (!open) return null;

  return (
    <div
      className="lg:hidden fixed inset-0 z-50 flex items-end"
      role="dialog"
      aria-modal="true"
      aria-label="Display and filter options"
    >
      <div
        className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
        onClick={onClose}
      />
      <div
        className="relative z-10 w-full rounded-t-2xl border-t px-4 pt-3 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] space-y-3 max-h-[84dvh] overflow-y-auto"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-strong)",
          boxShadow: "var(--shadow-popover)",
        }}
      >
        <div className="flex justify-center">
          <span
            className="w-10 h-1 rounded-full"
            style={{ backgroundColor: "var(--border-strong)" }}
          />
        </div>

        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <SlidersHorizontal
              className="w-4 h-4"
              style={{ color: "var(--accent)" }}
            />
            <h3 className="font-display text-sm font-bold">Display</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="h-8 px-3 rounded-lg text-xs font-semibold cursor-pointer"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-fg)",
            }}
          >
            Done
          </button>
        </div>

        <ListsDisplayTabsPanel
          isDesktop={false}
          isSmartScope={isSmartScope}
          hideStatusControls={hideStatusControls}
          isBookTrackingList={isBookTrackingList}
          hasSublists={hasSublists}
          includeNested={includeNested}
          onChangeIncludeNested={onChangeIncludeNested}
          showSectionSwitch={showSectionSwitch}
          activeSection={activeSection}
          sectionCounts={sectionCounts}
          onChangeSection={onChangeSection}
          viewMode={viewMode}
          boardBy={boardBy}
          onChangeBoardBy={onChangeBoardBy}
          cardStyle={cardStyle}
          gridColumns={gridColumns}
          colorCardsByStatus={colorCardsByStatus}
          truncateTitles={truncateTitles}
          groupBy={groupBy}
          thenBy={thenBy}
          sortBy={sortBy}
          statusFilter={statusFilter}
          tagFilter={tagFilter}
          uniqueTags={uniqueTags}
          statusOptions={statusOptions}
          visibility={visibility}
          canOrganizeGroups={canOrganizeGroups}
          onOpenOrganizeGroups={() => {
            onClose();
            onOpenOrganizeGroups?.();
          }}
          collapsibleGroupCount={collapsibleGroupCount}
          areAllGroupsCollapsed={areAllGroupsCollapsed}
          onToggleCollapseAllGroups={onToggleCollapseAllGroups}
          onChangeViewMode={onChangeViewMode}
          onChangeCardStyle={(cs) => onChangeCardStyle?.(cs)}
          onChangeGridColumns={(cols) => onChangeGridColumns?.(cols)}
          onToggleColorCardsByStatus={() => onToggleColorCardsByStatus?.()}
          onChangeTruncateTitles={(t) => onChangeTruncateTitles?.(t)}
          onChangeGroupBy={onChangeGroupBy}
          onChangeThenBy={onChangeThenBy}
          onChangeSortBy={onChangeSortBy}
          onChangeStatusFilter={onChangeStatusFilter}
          onChangeTagFilter={onChangeTagFilter}
          onToggleVisibility={onToggleVisibility}
          onChangeUrlDisplay={(mode) => onChangeUrlDisplay?.(mode)}
          onResetVisibility={onResetVisibility}
          onResetLayout={onResetLayout}
          onResetOrganize={onResetOrganize}
          onResetFilters={onResetFilters}
          onResetAll={onResetAll ?? onResetFilters}
        />
      </div>
    </div>
  );
};
