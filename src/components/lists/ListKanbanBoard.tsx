import React, { useState } from "react";
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  GripVertical,
  Inbox,
  Leaf,
  PauseCircle,
  Plus,
  XCircle,
} from "lucide-react";
import type { ListCollection, ListItem, ListItemStatus } from "../../types";
import { moveKeyInArray } from "../../lib/listGroupOrder";

export interface KanbanColumnDef {
  id: string;
  label: string;
  color: string;
  status?: ListItemStatus;
  listId?: string;
  tag?: string;
  topic?: string;
  provider?: string;
  platform?: string;
  dateKey?: string;
  collapsible?: boolean;
  items: ListItem[];
}

const STATUS_ICON_MAP: Record<
  ListItemStatus,
  React.ComponentType<{ className?: string; style?: React.CSSProperties }>
> = {
  inbox: Inbox,
  processing: Clock,
  done: CheckCircle2,
  evergreen: Leaf,
  "maybe-later": PauseCircle,
  dropped: XCircle,
};

interface ListKanbanBoardProps {
  columns: KanbanColumnDef[];
  droppedCollapsed: boolean;
  onToggleDroppedCollapsed: () => void;
  draggingItemId: string | null;
  itemDropTarget: { itemId: string; position: "before" | "after" } | null;
  onClearDragStates: () => void;
  onDropOnColumn: (itemId: string, col: KanbanColumnDef) => void;
  onDropItemsOnColumn?: (itemIds: string[], col: KanbanColumnDef) => void;
  onDropOnItem: (
    draggedId: string,
    targetItemId: string,
    position: "before" | "after",
  ) => void;
  onInlineAddInColumn: (col: KanbanColumnDef, rawText: string) => void;
  onReorderColumns?: (orderedColIds: string[]) => void;
  renderCard: (item: ListItem) => React.ReactNode;
}

const KANBAN_COL_DRAG_MIME = "application/x-kanso-kanban-col-id";
const LIST_ITEM_MIME = "application/x-kanso-list-item-id";
const LIST_ITEMS_MIME = "application/x-kanso-list-item-ids";

function hasListItemDrag(e: React.DragEvent): boolean {
  return (
    e.dataTransfer.types.includes(LIST_ITEM_MIME) ||
    e.dataTransfer.types.includes(LIST_ITEMS_MIME)
  );
}

function getDraggedItemIds(
  e: React.DragEvent,
  fallbackId: string | null,
): string[] {
  const multiRaw = e.dataTransfer.getData(LIST_ITEMS_MIME);
  if (multiRaw) {
    try {
      const parsed = JSON.parse(multiRaw);
      if (Array.isArray(parsed)) {
        const clean = Array.from(
          new Set(
            parsed.filter(
              (x): x is string => typeof x === "string" && x.length > 0,
            ),
          ),
        );
        if (clean.length > 0) return clean;
      }
    } catch {
      // ignore invalid json
    }
  }
  const single = e.dataTransfer.getData(LIST_ITEM_MIME) || fallbackId;
  return single ? [single] : [];
}

export const ListKanbanBoard: React.FC<ListKanbanBoardProps> = ({
  columns,
  droppedCollapsed,
  onToggleDroppedCollapsed,
  draggingItemId,
  onClearDragStates,
  onDropOnColumn,
  onDropItemsOnColumn,
  onInlineAddInColumn,
  onReorderColumns,
  renderCard,
}) => {
  const [hoverColId, setHoverColId] = useState<string | null>(null);
  const [addingColId, setAddingColId] = useState<string | null>(null);
  const [draftText, setDraftText] = useState("");
  const [draggingColId, setDraggingColId] = useState<string | null>(null);
  const [colDropTarget, setColDropTarget] = useState<{
    colId: string;
    position: "before" | "after";
  } | null>(null);
  const activeDragColIdRef = React.useRef<string | null>(null);
  const boardScrollRef = React.useRef<HTMLDivElement | null>(null);

  const canReorder = Boolean(onReorderColumns) && columns.length >= 2;

  const dispatchDropOnColumn = (itemIds: string[], col: KanbanColumnDef) => {
    if (onDropItemsOnColumn) {
      onDropItemsOnColumn(itemIds, col);
      return;
    }
    for (const id of itemIds) {
      onDropOnColumn(id, col);
    }
  };

  const handleBoardDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    const isColDrag =
      Boolean(activeDragColIdRef.current) ||
      e.dataTransfer.types.includes(KANBAN_COL_DRAG_MIME);
    const isItemDrag = Boolean(draggingItemId) || hasListItemDrag(e);
    if (!isColDrag && !isItemDrag) return;
    const container = boardScrollRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const edge = 72;
    if (e.clientX < rect.left + edge) {
      container.scrollLeft -= 16;
    } else if (e.clientX > rect.right - edge) {
      container.scrollLeft += 16;
    }
  };

  const clearColDrag = () => {
    activeDragColIdRef.current = null;
    setDraggingColId(null);
    setColDropTarget(null);
  };

  const handleColDragStart = (
    e: React.DragEvent<HTMLElement>,
    colId: string,
  ) => {
    if (!canReorder) return;
    e.stopPropagation();
    activeDragColIdRef.current = colId;
    setDraggingColId(colId);
    setColDropTarget(null);
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData(KANBAN_COL_DRAG_MIME, colId);
  };

  const handleColDragOver = (
    e: React.DragEvent<HTMLElement>,
    targetColId: string,
  ) => {
    if (!canReorder) return;
    const isColDrag =
      Boolean(activeDragColIdRef.current) ||
      e.dataTransfer.types.includes(KANBAN_COL_DRAG_MIME);
    if (!isColDrag) return;
    const draggedId = activeDragColIdRef.current || draggingColId;
    if (draggedId === targetColId) return;
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = "move";
    const rect = e.currentTarget.getBoundingClientRect();
    const position: "before" | "after" =
      e.clientX < rect.left + rect.width / 2 ? "before" : "after";
    setColDropTarget((prev) =>
      prev?.colId === targetColId && prev.position === position
        ? prev
        : { colId: targetColId, position },
    );
  };

  const handleColDrop = (
    e: React.DragEvent<HTMLElement>,
    targetColId: string,
  ) => {
    if (!canReorder || !onReorderColumns) return;
    const isColDrag =
      Boolean(activeDragColIdRef.current) ||
      e.dataTransfer.types.includes(KANBAN_COL_DRAG_MIME);
    if (!isColDrag) return;
    const draggedId =
      e.dataTransfer.getData(KANBAN_COL_DRAG_MIME) ||
      activeDragColIdRef.current;
    const rect = e.currentTarget.getBoundingClientRect();
    const position: "before" | "after" =
      e.clientX < rect.left + rect.width / 2 ? "before" : "after";
    clearColDrag();
    if (!draggedId || draggedId === targetColId) return;
    e.preventDefault();
    e.stopPropagation();
    const nextIds = moveKeyInArray(
      columns.map((c) => c.id),
      draggedId,
      targetColId,
      position,
    );
    onReorderColumns(nextIds);
  };

  const submitAdd = (col: KanbanColumnDef) => {
    const trimmed = draftText.trim();
    if (!trimmed) {
      setAddingColId(null);
      return;
    }
    onInlineAddInColumn(col, trimmed);
    setDraftText("");
    setAddingColId(null);
  };

  return (
    <div
      ref={boardScrollRef}
      onDragOver={handleBoardDragOver}
      className="h-full min-h-[380px] flex items-stretch gap-3 overflow-x-auto pb-2 snap-x snap-mandatory sm:snap-none"
    >
      {columns.map((col) => {
        const isDroppedCollapsed = Boolean(col.collapsible && droppedCollapsed);
        const isHover = hoverColId === col.id && draggingItemId !== null;
        const isColDragging = draggingColId === col.id;
        const isDropBefore =
          colDropTarget?.colId === col.id &&
          colDropTarget.position === "before";
        const isDropAfter =
          colDropTarget?.colId === col.id && colDropTarget.position === "after";
        const StatusIcon = col.status ? STATUS_ICON_MAP[col.status] : null;

        if (isDroppedCollapsed) {
          return (
            <div
              key={col.id}
              draggable={canReorder}
              onDragStart={(e) => handleColDragStart(e, col.id)}
              onDragEnd={clearColDrag}
              onDragOver={(e) => {
                if (
                  e.dataTransfer.types.includes(KANBAN_COL_DRAG_MIME) ||
                  activeDragColIdRef.current
                ) {
                  handleColDragOver(e, col.id);
                  return;
                }
                if (!hasListItemDrag(e) && !draggingItemId) {
                  return;
                }
                e.preventDefault();
                e.dataTransfer.dropEffect = "move";
                setHoverColId(col.id);
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                  setHoverColId((prev) => (prev === col.id ? null : prev));
                  setColDropTarget((prev) =>
                    prev?.colId === col.id ? null : prev,
                  );
                }
              }}
              onDrop={(e) => {
                if (
                  e.dataTransfer.types.includes(KANBAN_COL_DRAG_MIME) ||
                  activeDragColIdRef.current
                ) {
                  handleColDrop(e, col.id);
                  return;
                }
                if (!hasListItemDrag(e) && !draggingItemId) {
                  return;
                }
                const draggedIds = getDraggedItemIds(e, draggingItemId);
                setHoverColId(null);
                onClearDragStates();
                if (draggedIds.length === 0) return;
                e.preventDefault();
                dispatchDropOnColumn(draggedIds, col);
              }}
              onClick={onToggleDroppedCollapsed}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onToggleDroppedCollapsed();
                }
              }}
              title="Expand Dropped column (or drop an item here)"
              className={`relative w-12 shrink-0 h-full min-h-[260px] rounded-2xl border py-3 px-1.5 flex flex-col items-center justify-between gap-2 cursor-pointer transition-all ${
                isColDragging ? "opacity-45" : ""
              } ${
                isHover
                  ? "ring-1 ring-[var(--accent)] bg-[var(--accent-soft)]/50"
                  : "hover:bg-[var(--bg-surface-subtle)]"
              }`}
              style={{
                backgroundColor: isHover
                  ? "var(--accent-soft)"
                  : "var(--bg-surface)",
                borderColor: isHover
                  ? "var(--accent)"
                  : "var(--border-subtle)",
              }}
            >
              {isDropBefore && (
                <div
                  className="absolute -left-2 top-2 bottom-2 w-1 rounded-full pointer-events-none z-20"
                  style={{ backgroundColor: "var(--accent)" }}
                />
              )}
              {isDropAfter && (
                <div
                  className="absolute -right-2 top-2 bottom-2 w-1 rounded-full pointer-events-none z-20"
                  style={{ backgroundColor: "var(--accent)" }}
                />
              )}
              <ChevronLeft
                className="w-3.5 h-3.5 shrink-0"
                style={{ color: "var(--text-muted)" }}
              />
              <div className="flex flex-col items-center gap-2 my-auto">
                {StatusIcon && (
                  <StatusIcon
                    className="w-3.5 h-3.5 shrink-0"
                    style={{ color: col.color }}
                  />
                )}
                <span
                  className="text-[11px] font-semibold tracking-wide [writing-mode:vertical-rl] rotate-180 select-none"
                  style={{ color: "var(--text-secondary)" }}
                >
                  {col.label}
                </span>
              </div>
              <span
                className="text-[11px] font-mono tabular-nums"
                style={{ color: "var(--text-muted)" }}
              >
                {col.items.length}
              </span>
            </div>
          );
        }

        return (
          <section
            key={col.id}
            aria-label={`${col.label} column`}
            onDragOver={(e) => {
              if (
                e.dataTransfer.types.includes(KANBAN_COL_DRAG_MIME) ||
                activeDragColIdRef.current
              ) {
                handleColDragOver(e, col.id);
                return;
              }
              if (!hasListItemDrag(e) && !draggingItemId) {
                return;
              }
              e.preventDefault();
              e.dataTransfer.dropEffect = "move";
              setHoverColId(col.id);
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                setHoverColId((prev) => (prev === col.id ? null : prev));
                setColDropTarget((prev) =>
                  prev?.colId === col.id ? null : prev,
                );
              }
            }}
            onDrop={(e) => {
              if (
                e.dataTransfer.types.includes(KANBAN_COL_DRAG_MIME) ||
                activeDragColIdRef.current
              ) {
                handleColDrop(e, col.id);
                return;
              }
              if (!hasListItemDrag(e) && !draggingItemId) {
                return;
              }
              const draggedIds = getDraggedItemIds(e, draggingItemId);
              setHoverColId(null);
              onClearDragStates();
              if (draggedIds.length === 0) return;
              e.preventDefault();
              dispatchDropOnColumn(draggedIds, col);
            }}
            className={`relative w-[84vw] max-w-[320px] sm:w-[308px] h-full min-h-0 shrink-0 snap-start rounded-2xl border flex flex-col overflow-hidden transition-all ${
              isColDragging ? "opacity-45" : ""
            } ${isHover ? "ring-1 ring-[var(--accent)]" : ""}`}
            style={{
              backgroundColor: isHover
                ? "var(--accent-soft)"
                : "var(--bg-surface-subtle)",
              borderColor: isHover ? "var(--accent)" : "var(--border-subtle)",
            }}
          >
            {isDropBefore && (
              <div
                className="absolute left-0 top-2 bottom-2 w-1 rounded-full pointer-events-none z-20"
                style={{ backgroundColor: "var(--accent)" }}
              />
            )}
            {isDropAfter && (
              <div
                className="absolute right-0 top-2 bottom-2 w-1 rounded-full pointer-events-none z-20"
                style={{ backgroundColor: "var(--accent)" }}
              />
            )}
            {/* Sticky Column Header */}
            <div
              draggable={canReorder}
              onDragStart={(e) => handleColDragStart(e, col.id)}
              onDragEnd={clearColDrag}
              title={canReorder ? "Drag to reorder column" : undefined}
              className={`sticky top-0 z-10 shrink-0 flex items-center justify-between gap-2 px-3 py-2.5 border-b ${
                canReorder ? "cursor-grab active:cursor-grabbing" : ""
              }`}
              style={{
                backgroundColor: isHover
                  ? "var(--accent-soft)"
                  : "var(--bg-surface-subtle)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <div className="flex items-center gap-1.5 min-w-0">
                {canReorder && (
                  <GripVertical
                    className="w-3.5 h-3.5 shrink-0 opacity-45 hover:opacity-90"
                    style={{ color: "var(--text-muted)" }}
                  />
                )}
                {StatusIcon ? (
                  <StatusIcon
                    className="w-3.5 h-3.5 shrink-0"
                    style={{ color: col.color }}
                  />
                ) : (
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: col.color }}
                  />
                )}
                <h3
                  className="text-xs font-semibold truncate"
                  style={{ color: "var(--text-primary)" }}
                >
                  {col.label}
                </h3>
                <span
                  className="text-[11px] font-mono tabular-nums px-1.5 py-0.5 rounded-md"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    color: "var(--text-muted)",
                  }}
                >
                  {col.items.length}
                </span>
              </div>

              <div className="flex items-center gap-0.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setAddingColId(col.id);
                    setDraftText("");
                  }}
                  title={`Add to ${col.label}`}
                  aria-label={`Add item to ${col.label}`}
                  className="h-7 w-7 flex items-center justify-center rounded-md hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                  style={{ color: "var(--text-muted)" }}
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
                {col.collapsible && (
                  <button
                    type="button"
                    onClick={onToggleDroppedCollapsed}
                    title="Collapse Dropped column"
                    aria-label="Collapse Dropped column"
                    className="h-7 w-7 flex items-center justify-center rounded-md hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                    style={{ color: "var(--text-muted)" }}
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Independently Scrolling Cards Stack */}
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-2.5 space-y-2">
              {col.items.length === 0 ? (
                <div
                  className="rounded-xl border border-dashed py-8 px-3 text-center text-[11px]"
                  style={{
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-muted)",
                  }}
                >
                  Drop items here
                </div>
              ) : (
                col.items.map((item) => (
                  <div key={item.id}>{renderCard(item)}</div>
                ))
              )}
            </div>

            {/* Pinned Inline Quick-Add Footer */}
            <div
              className="shrink-0 p-2 border-t"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              {addingColId === col.id ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    submitAdd(col);
                  }}
                  className="rounded-xl border p-2 space-y-2"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--accent)",
                  }}
                >
                  <input
                    type="text"
                    value={draftText}
                    onChange={(e) => setDraftText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Escape") {
                        setAddingColId(null);
                        setDraftText("");
                      }
                    }}
                    placeholder={`Add to ${col.label} (#tag, URL, date)...`}
                    autoFocus
                    className="w-full bg-transparent text-xs outline-none placeholder:opacity-55"
                    style={{ color: "var(--text-primary)" }}
                  />
                  <div className="flex items-center justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setAddingColId(null);
                        setDraftText("");
                      }}
                      className="h-7 px-2.5 rounded text-[11px] font-medium hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={!draftText.trim()}
                      className="h-7 px-2.5 rounded text-[11px] font-semibold disabled:opacity-40 cursor-pointer"
                      style={{
                        backgroundColor: "var(--accent)",
                        color: "var(--accent-fg)",
                      }}
                    >
                      Add
                    </button>
                  </div>
                </form>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setAddingColId(col.id);
                    setDraftText("");
                  }}
                  className="w-full h-8 px-2.5 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 transition-colors hover:bg-[var(--bg-surface)] cursor-pointer"
                  style={{ color: "var(--text-muted)" }}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add item</span>
                </button>
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
};

export function buildKanbanColumnsForList(
  items: ListItem[],
  statusMeta: Record<ListItemStatus, { label: string; color: string }>,
  statusOrder: ListItemStatus[],
): KanbanColumnDef[] {
  return statusOrder.map((st) => ({
    id: `status:${st}`,
    label: statusMeta[st].label,
    color: statusMeta[st].color,
    status: st,
    collapsible: st === "dropped",
    items: items.filter((i) => i.status === st),
  }));
}

export function buildKanbanColumnsForSmartTab(
  items: ListItem[],
  lists: ListCollection[],
): KanbanColumnDef[] {
  return lists.map((l) => ({
    id: `list:${l.id}`,
    label: l.title,
    color: l.color || "#4f46e5",
    listId: l.id,
    items: items.filter((i) => i.listId === l.id),
  }));
}

export function buildKanbanColumnsForSublists(
  items: ListItem[],
  parentList: ListCollection,
  sublists: ListCollection[],
  resolveBranch: (itemListId: string, baseListId: string) => string | "__direct__" | null,
): KanbanColumnDef[] {
  const buckets = new Map<string, ListItem[]>();
  const directItems: ListItem[] = [];

  for (const item of items) {
    const branch = resolveBranch(item.listId, parentList.id);
    if (branch === "__direct__") {
      directItems.push(item);
    } else if (branch) {
      const bucket = buckets.get(branch) || [];
      bucket.push(item);
      buckets.set(branch, bucket);
    }
  }

  const cols: KanbanColumnDef[] = sublists.map((sub) => ({
    id: `sublist:${sub.id}`,
    label: sub.title,
    color: sub.color || parentList.color || "#4f46e5",
    listId: sub.id,
    items: buckets.get(sub.id) || [],
  }));

  if (directItems.length > 0) {
    cols.unshift({
      id: `sublist:__direct__:${parentList.id}`,
      label: `Direct (${parentList.title})`,
      color: parentList.color || "#64748b",
      listId: parentList.id,
      items: directItems,
    });
  }

  return cols;
}

export function buildKanbanColumnsForTags(
  items: ListItem[],
  fallbackColor = "#10b981",
): KanbanColumnDef[] {
  const buckets = new Map<string, ListItem[]>();
  const untagged: ListItem[] = [];

  for (const item of items) {
    const primary = item.tags?.[0];
    if (!primary) {
      untagged.push(item);
    } else {
      const arr = buckets.get(primary) || [];
      arr.push(item);
      buckets.set(primary, arr);
    }
  }

  const cols: KanbanColumnDef[] = Array.from(buckets.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([tag, bucket]) => ({
      id: `tag:${tag}`,
      label: `#${tag}`,
      color: fallbackColor,
      tag,
      items: bucket,
    }));

  if (untagged.length > 0 || cols.length === 0) {
    cols.push({
      id: "tag:__untagged__",
      label: cols.length === 0 ? "Items" : "Untagged",
      color: fallbackColor,
      items: untagged,
    });
  }

  return cols;
}

export function buildKanbanColumnsForTopics(
  items: ListItem[],
  getTopics: (item: ListItem) => string[],
  fallbackColor = "#6366f1",
): KanbanColumnDef[] {
  const buckets = new Map<string, { label: string; items: ListItem[] }>();
  const empty: ListItem[] = [];

  for (const item of items) {
    const primary = getTopics(item)[0]?.trim();
    if (!primary) {
      empty.push(item);
    } else {
      const key = primary.toLowerCase();
      const entry = buckets.get(key) || { label: primary, items: [] };
      entry.items.push(item);
      buckets.set(key, entry);
    }
  }

  const cols: KanbanColumnDef[] = Array.from(buckets.entries())
    .sort(([, a], [, b]) => a.label.localeCompare(b.label))
    .map(([key, entry]) => ({
      id: `topic:${key}`,
      label: entry.label,
      color: fallbackColor,
      topic: entry.label,
      items: entry.items,
    }));

  if (empty.length > 0 || cols.length === 0) {
    cols.push({
      id: "topic:__none__",
      label: cols.length === 0 ? "Items" : "No Topic",
      color: fallbackColor,
      topic: "",
      items: empty,
    });
  }

  return cols;
}

export function buildKanbanColumnsForProviders(
  items: ListItem[],
  getProvider: (item: ListItem) => string,
  fallbackColor = "#0ea5e9",
): KanbanColumnDef[] {
  const buckets = new Map<string, { label: string; items: ListItem[] }>();
  const empty: ListItem[] = [];

  for (const item of items) {
    const provider = getProvider(item).trim();
    if (!provider) {
      empty.push(item);
    } else {
      const key = provider.toLowerCase();
      const entry = buckets.get(key) || { label: provider, items: [] };
      entry.items.push(item);
      buckets.set(key, entry);
    }
  }

  const cols: KanbanColumnDef[] = Array.from(buckets.entries())
    .sort(([, a], [, b]) => a.label.localeCompare(b.label))
    .map(([key, entry]) => ({
      id: `provider:${key}`,
      label: entry.label,
      color: fallbackColor,
      provider: entry.label,
      items: entry.items,
    }));

  if (empty.length > 0 || cols.length === 0) {
    cols.push({
      id: "provider:__none__",
      label: cols.length === 0 ? "Items" : "No Provider",
      color: fallbackColor,
      provider: "",
      items: empty,
    });
  }

  return cols;
}

export function buildKanbanColumnsForPlatforms(
  items: ListItem[],
  getPlatform: (item: ListItem) => string,
  fallbackColor = "#06b6d4",
): KanbanColumnDef[] {
  const buckets = new Map<string, { label: string; items: ListItem[] }>();
  const empty: ListItem[] = [];

  for (const item of items) {
    const platform = getPlatform(item).trim();
    if (!platform) {
      empty.push(item);
    } else {
      const key = platform.toLowerCase();
      const entry = buckets.get(key) || { label: platform, items: [] };
      entry.items.push(item);
      buckets.set(key, entry);
    }
  }

  const cols: KanbanColumnDef[] = Array.from(buckets.entries())
    .sort(([, a], [, b]) => a.label.localeCompare(b.label))
    .map(([key, entry]) => ({
      id: `platform:${key}`,
      label: entry.label,
      color: fallbackColor,
      platform: entry.label,
      items: entry.items,
    }));

  if (empty.length > 0 || cols.length === 0) {
    cols.push({
      id: "platform:__none__",
      label: cols.length === 0 ? "Items" : "No Platform",
      color: fallbackColor,
      platform: "",
      items: empty,
    });
  }

  return cols;
}

export function buildKanbanColumnsForDates(
  items: ListItem[],
  toDayKey: (iso: string | Date) => string,
  formatHeading: (dayKey: string) => string,
  fallbackColor = "#f59e0b",
): KanbanColumnDef[] {
  const buckets = new Map<string, ListItem[]>();

  for (const item of items) {
    const dayKey = toDayKey(item.scheduledAt || item.updatedAt || item.createdAt);
    const arr = buckets.get(dayKey) || [];
    arr.push(item);
    buckets.set(dayKey, arr);
  }

  const cols: KanbanColumnDef[] = Array.from(buckets.entries())
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([dayKey, bucket]) => ({
      id: `date:${dayKey}`,
      label: formatHeading(dayKey),
      color: fallbackColor,
      dateKey: dayKey,
      items: bucket,
    }));

  if (cols.length === 0) {
    cols.push({
      id: "date:__empty__",
      label: "Items",
      color: fallbackColor,
      items: [],
    });
  }

  return cols;
}

export function buildKanbanColumnsForAll(
  items: ListItem[],
  fallbackColor = "#64748b",
): KanbanColumnDef[] {
  return [
    {
      id: "all",
      label: "All Items",
      color: fallbackColor,
      items,
    },
  ];
}
