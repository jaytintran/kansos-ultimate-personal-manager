import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  Calendar,
  Check,
  Eye,
  EyeOff,
  FileText,
  Palette,
  RotateCcw,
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
import {
  countVisibleItemProperties,
  LISTS_URL_DISPLAY_OPTIONS,
  LISTS_VISIBILITY_GROUPS,
  type ListsItemBooleanVisibilityKey,
  type ListsItemVisibility,
} from "./ListItemVisuals";
import {
  type ListsCardStyle,
  ListsCardStylePicker,
} from "./ListsCardStylePicker";
import { formatCompactDayHeading, getEntryDayKey, toLocalDateKey } from "../../utils/date";

export type ListsViewMode = "grid" | "table" | "board" | "split";
export type ListsGroupBy = "tag" | "status" | "sublist" | "date" | "none";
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
  viewMode: ListsViewMode;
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
  onResetFilters: () => void;
}

export const MobileListsFilterSheet: React.FC<MobileListsFilterSheetProps> = ({
  open,
  onClose,
  isSmartScope,
  hideStatusControls = false,
  hasSublists = false,
  viewMode,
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
  onResetFilters,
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
        className="relative z-10 w-full rounded-t-2xl border-t px-4 pt-3 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] space-y-4 max-h-[82dvh] overflow-y-auto"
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
            <h3 className="font-display text-sm font-bold">
              View &amp; Filters
            </h3>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onResetFilters}
              className="text-xs font-medium px-2 py-1 rounded-md hover:bg-[var(--bg-surface-hover)]"
              style={{ color: "var(--text-secondary)" }}
            >
              Reset
            </button>
            <button
              type="button"
              onClick={onClose}
              className="h-8 px-3 rounded-lg text-xs font-semibold"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-fg)",
              }}
            >
              Done
            </button>
          </div>
        </div>

        {/* Layout */}
        <div className="space-y-1.5">
          <div
            className="text-xs font-semibold"
            style={{ color: "var(--text-primary)" }}
          >
            Layout
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                { id: "grid", label: "Grid" },
                { id: "table", label: "Table" },
                { id: "board", label: "Kanban" },
              ] as { id: ListsViewMode; label: string }[]
            ).map((opt) => {
              const active = viewMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeViewMode(opt.id)}
                  className="h-9 rounded-xl border text-xs font-medium cursor-pointer"
                  style={{
                    backgroundColor: active
                      ? "var(--accent-soft)"
                      : "var(--bg-surface)",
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
        </div>

        {/* Card Design Picker (Grid mode only, non-book lists) */}
        {viewMode === "grid" && !isBookTrackingList && onChangeCardStyle && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span
                className="text-xs font-semibold"
                style={{ color: "var(--text-primary)" }}
              >
                Card Design
              </span>
            </div>
            <ListsCardStylePicker
              value={cardStyle}
              onChange={(next) => {
                onChangeCardStyle(next);
              }}
              compact
            />
          </div>
        )}

        {/* Cards per Row (Grid mode) */}
        {viewMode === "grid" && onChangeGridColumns && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span
                className="text-xs font-semibold"
                style={{ color: "var(--text-primary)" }}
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
            <div className="grid grid-cols-4 gap-1">
              {(
                [
                  { value: undefined, label: "Auto" },
                  { value: 1, label: "1" },
                  { value: 2, label: "2" },
                  { value: 3, label: "3" },
                ] as { value: number | undefined; label: string }[]
              ).map((opt) => {
                const active = gridColumns === opt.value;
                return (
                  <button
                    key={opt.label}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onChangeGridColumns(opt.value)}
                    className="h-8 rounded-lg border text-xs font-medium transition-colors cursor-pointer"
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

        {/* Color Cards by Status (Grid & Kanban, non-Reference lists) */}
        {!hideStatusControls &&
          (viewMode === "grid" || viewMode === "board") &&
          onToggleColorCardsByStatus && (
            <button
              type="button"
              onClick={onToggleColorCardsByStatus}
              aria-pressed={colorCardsByStatus}
              className="w-full h-9 px-3 rounded-xl border text-xs font-medium flex items-center justify-between gap-2 whitespace-nowrap transition-colors cursor-pointer"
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
              <span className="inline-flex items-center gap-2 min-w-0">
                <Palette className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Color Cards by Status</span>
              </span>
              <span className="font-mono text-[10px] uppercase shrink-0">
                {colorCardsByStatus ? "On" : "Off"}
              </span>
            </button>
          )}

        {/* Status filter (when viewing a non-Resources specific list) */}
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
                className="h-8 px-2.5 rounded-lg border text-xs font-medium"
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
                    className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1"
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
                    <span className="font-mono text-[11px] opacity-75">
                      {st.count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Grouping & Sort */}
        <div className="grid grid-cols-2 gap-2.5">
          <div className="space-y-1">
            <label
              className="text-[11px] font-semibold uppercase tracking-wider"
              style={{ color: "var(--text-muted)" }}
            >
              Group By
            </label>
            <select
              value={groupBy}
              onChange={(e) => onChangeGroupBy(e.target.value as ListsGroupBy)}
              className="w-full h-9 px-2.5 rounded-xl border text-xs outline-none"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
            >
              {hasSublists && <option value="sublist">Sublist</option>}
              {!hideStatusControls && <option value="status">Status</option>}
              <option value="date">Date</option>
              <option value="tag">Tag</option>
              <option value="none">None</option>
            </select>
          </div>

          <div className="space-y-1">
            <label
              className="text-[11px] font-semibold uppercase tracking-wider"
              style={{ color: "var(--text-muted)" }}
            >
              Then By
            </label>
            <select
              value={groupBy === "none" ? "none" : thenBy}
              disabled={groupBy === "none"}
              onChange={(e) => onChangeThenBy(e.target.value as ListsGroupBy)}
              className="w-full h-9 px-2.5 rounded-xl border text-xs outline-none disabled:opacity-50"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
            >
              <option value="none">None</option>
              {hasSublists && <option value="sublist">Sublist</option>}
              {groupBy !== "date" && <option value="date">Date</option>}
              {groupBy !== "tag" && <option value="tag">Tag</option>}
              {!hideStatusControls && groupBy !== "status" && (
                <option value="status">Status</option>
              )}
            </select>
          </div>
        </div>

        <div className="space-y-1">
          <label
            className="text-[11px] font-semibold uppercase tracking-wider"
            style={{ color: "var(--text-muted)" }}
          >
            Sort Order
          </label>
          <select
            value={sortBy}
            onChange={(e) => onChangeSortBy(e.target.value as ListsSortMode)}
            className="w-full h-9 px-2.5 rounded-xl border text-xs outline-none"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
            }}
          >
            <option value="custom">Custom Order (Drag &amp; Drop)</option>
            <option value="newest">Recently Added</option>
            <option value="oldest">Oldest First</option>
            <option value="title">Title A–Z</option>
            <option value="title-desc">Title Z–A</option>
            {!hideStatusControls && (
              <>
                <option value="status">Status</option>
                <option value="status-desc">Status (Reversed)</option>
              </>
            )}
            <option value="dueDate">Due Date (Soonest)</option>
            <option value="dueDate-desc">Due Date (Latest)</option>
          </select>
        </div>

        {/* Item Titles: Truncate vs Wrap */}
        {onChangeTruncateTitles && (
          <div className="space-y-1.5">
            <div
              className="text-[11px] font-semibold uppercase tracking-wider"
              style={{ color: "var(--text-muted)" }}
            >
              Item Titles
            </div>
            <div className="grid grid-cols-2 gap-1.5">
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
                    className="h-9 rounded-xl border text-xs font-medium whitespace-nowrap cursor-pointer transition-colors"
                    style={{
                      backgroundColor: active
                        ? "var(--accent-soft)"
                        : "var(--bg-surface)",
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
          </div>
        )}

        {/* Tags */}
        {uniqueTags.length > 0 && (
          <div className="space-y-1.5">
            <div
              className="text-[11px] font-semibold uppercase tracking-wider"
              style={{ color: "var(--text-muted)" }}
            >
              Tag
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => onChangeTagFilter("all")}
                className="h-7 px-2.5 rounded-lg border text-xs font-mono"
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
                    className="h-7 px-2.5 rounded-lg border text-xs font-mono"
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
          </div>
        )}

        {/* Item Visibility Controls */}
        <div
          className="pt-2 border-t space-y-3"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          {(() => {
            const countMeta = countVisibleItemProperties(visibility, {
              hideStatusControls,
            });
            return (
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className="text-[11px] font-semibold uppercase tracking-wider"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Show on Items
                  </span>
                  <span
                    className="inline-flex items-center gap-1 text-[11px] font-mono tabular-nums"
                    style={{ color: "var(--text-muted)" }}
                  >
                    <Eye className="w-3 h-3" />
                    <span>{countMeta.visible}</span>
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onResetVisibility}
                  className="inline-flex items-center gap-1 text-[11px] font-medium hover:underline cursor-pointer"
                  style={{ color: "var(--accent)" }}
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset</span>
                </button>
              </div>
            );
          })()}

          {LISTS_VISIBILITY_GROUPS.map((group) => {
            const items = group.items.filter(
              (opt) => !(hideStatusControls && opt.hideWhenStatusHidden),
            );
            return (
              <div key={group.id} className="space-y-1.5">
                <div
                  className="text-[10.5px] font-semibold uppercase tracking-wider"
                  style={{ color: "var(--text-muted)" }}
                >
                  {group.label}
                </div>

                {group.id === "content" && onChangeUrlDisplay && (
                  <div className="space-y-1">
                    <div
                      className="text-[11px] font-medium"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      URL
                    </div>
                    <div className="grid grid-cols-4 gap-1">
                      {LISTS_URL_DISPLAY_OPTIONS.map((opt) => {
                        const active = visibility.urlDisplay === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => onChangeUrlDisplay(opt.id)}
                            aria-pressed={active}
                            className="h-8 rounded-lg border text-[11.5px] font-medium cursor-pointer transition-colors"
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

                <div className="grid grid-cols-2 gap-1.5">
                  {items.map(({ key, label }) => {
                    const shown = Boolean(visibility[key]);
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => onToggleVisibility(key)}
                        aria-pressed={shown}
                        className="h-8 px-2.5 rounded-lg border text-xs flex items-center justify-between gap-1.5 transition-colors cursor-pointer"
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
                            className="w-3.5 h-3.5 shrink-0"
                            style={{ color: "var(--accent)" }}
                          />
                        ) : (
                          <EyeOff
                            className="w-3.5 h-3.5 shrink-0 opacity-55"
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
              className="w-full h-8 px-2.5 rounded-lg border text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer"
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
              <span className="font-mono text-[10px] uppercase">
                {visibility.hideGridFooter ? "On" : "Off"}
              </span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
