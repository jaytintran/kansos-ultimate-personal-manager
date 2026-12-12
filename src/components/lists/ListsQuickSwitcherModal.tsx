import React, { useEffect, useMemo, useRef, useState } from "react";
import { CornerDownLeft, Search, X } from "lucide-react";
import { buildListTreeIndex, getListAncestors } from "../../lib/listTree";
import type { ListCollection, ListItem, ListItemStatus } from "../../types";
import { ListIcon as CollectionIcon } from "../IconLibrary";
import type { ListsSidebarScope } from "./ListsLeftSidebar";

export interface StatusMetaEntry {
  label: string;
  chipLabel: string;
  color: string;
  icon: React.ComponentType<{
    className?: string;
    style?: React.CSSProperties;
  }>;
}

interface QuickSwitcherItem {
  id: string;
  kind: "smart" | "list" | "item";
  title: string;
  subtitle?: string;
  scope?: ListsSidebarScope;
  itemId?: string;
  listIcon?: string;
  listColor?: string;
  status?: ListItemStatus;
}

interface ListsQuickSwitcherModalProps {
  open: boolean;
  onClose: () => void;
  lists: ListCollection[];
  items: ListItem[];
  statusOrder: ListItemStatus[];
  statusMeta: Record<ListItemStatus, StatusMetaEntry>;
  globalStatusCounts: Record<ListItemStatus, number>;
  listItemCounts: Map<string, number>;
  onSelectScope: (
    scope: ListsSidebarScope,
    options?: { newTab?: boolean; activate?: boolean },
  ) => void;
  onOpenItemTab: (itemId: string, options?: { newTab?: boolean }) => void;
}

export const ListsQuickSwitcherModal: React.FC<ListsQuickSwitcherModalProps> = ({
  open,
  onClose,
  lists,
  items,
  statusOrder,
  statusMeta,
  globalStatusCounts,
  listItemCounts,
  onSelectScope,
  onOpenItemTab,
}) => {
  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  const treeIndex = useMemo(() => buildListTreeIndex(lists), [lists]);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setSelectedIndex(0);
    const timer = window.setTimeout(() => inputRef.current?.focus(), 20);
    return () => window.clearTimeout(timer);
  }, [open]);

  const results = useMemo<QuickSwitcherItem[]>(() => {
    const q = query.trim().toLowerCase();

    const smartItems: QuickSwitcherItem[] = statusOrder
      .map((st) => ({
        id: `smart:${st}`,
        kind: "smart" as const,
        title: `All ${statusMeta[st].label}`,
        subtitle: `${globalStatusCounts[st] || 0} items`,
        scope: { kind: "smart", status: st } as ListsSidebarScope,
        status: st,
      }))
      .filter((item) => !q || item.title.toLowerCase().includes(q));

    const listItems: QuickSwitcherItem[] = lists
      .map((list) => {
        const ancestors = getListAncestors(list.id, treeIndex.byId);
        const pathLabel =
          ancestors.length > 1
            ? ancestors
                .slice(0, -1)
                .map((a) => a.title)
                .join(" / ")
            : "Top-level list";
        const count = listItemCounts.get(list.id) || 0;
        return {
          id: `list:${list.id}`,
          kind: "list" as const,
          title: list.title,
          subtitle: `${pathLabel} · ${count}`,
          scope: { kind: "list", listId: list.id } as ListsSidebarScope,
          listIcon: list.icon,
          listColor: list.color || "#4f46e5",
        };
      })
      .filter(
        (entry) =>
          !q ||
          entry.title.toLowerCase().includes(q) ||
          (entry.subtitle && entry.subtitle.toLowerCase().includes(q)),
      );

    const recordItems: QuickSwitcherItem[] = [...items]
      .sort(
        (a, b) =>
          new Date(b.updatedAt || b.createdAt).getTime() -
          new Date(a.updatedAt || a.createdAt).getTime(),
      )
      .filter((it) => {
        if (!q) return true;
        const parent = treeIndex.byId.get(it.listId);
        return (
          it.title.toLowerCase().includes(q) ||
          (it.subtitle && it.subtitle.toLowerCase().includes(q)) ||
          (parent && parent.title.toLowerCase().includes(q)) ||
          it.tags?.some((t) => t.toLowerCase().includes(q))
        );
      })
      .slice(0, q ? 36 : 16)
      .map((it) => {
        const ancestors = getListAncestors(it.listId, treeIndex.byId);
        const pathLabel =
          ancestors.length > 0
            ? ancestors.map((a) => a.title).join(" / ")
            : "Unassigned";
        const sm = statusMeta[it.status] || statusMeta.inbox;
        return {
          id: `item:${it.id}`,
          kind: "item" as const,
          title: it.title.trim() || "Untitled Item",
          subtitle: `${pathLabel} · ${sm.chipLabel}`,
          itemId: it.id,
          status: it.status,
        };
      });

    return [...recordItems, ...listItems, ...smartItems];
  }, [
    query,
    statusOrder,
    statusMeta,
    globalStatusCounts,
    lists,
    treeIndex.byId,
    listItemCounts,
    items,
  ]);

  useEffect(() => {
    setSelectedIndex((prev) =>
      results.length === 0 ? 0 : Math.min(prev, results.length - 1),
    );
  }, [results.length]);

  useEffect(() => {
    const el = listRef.current?.querySelector(
      `[data-lqs-idx="${selectedIndex}"]`,
    ) as HTMLElement | null;
    el?.scrollIntoView({ block: "nearest" });
  }, [selectedIndex]);

  const activateItem = (item: QuickSwitcherItem, modKey: boolean) => {
    if (item.kind === "item" && item.itemId) {
      onOpenItemTab(item.itemId, { newTab: modKey });
      onClose();
      return;
    }
    if (item.scope) {
      onSelectScope(item.scope, { newTab: modKey, activate: true });
      onClose();
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] px-4"
      role="dialog"
      aria-modal="true"
      aria-label="Lists Quick Switcher"
    >
      <div
        className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
        onClick={onClose}
      />

      <div
        className="relative z-10 w-full max-w-xl rounded-2xl border overflow-hidden flex flex-col max-h-[68vh]"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-strong)",
          boxShadow: "var(--shadow-popover)",
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.preventDefault();
            onClose();
          } else if (e.key === "ArrowDown") {
            e.preventDefault();
            setSelectedIndex((i) =>
              results.length === 0 ? 0 : (i + 1) % results.length,
            );
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setSelectedIndex((i) =>
              results.length === 0
                ? 0
                : (i - 1 + results.length) % results.length,
            );
          } else if (e.key === "Enter") {
            e.preventDefault();
            const picked = results[selectedIndex];
            if (picked) activateItem(picked, e.ctrlKey || e.metaKey);
          }
        }}
      >
        <div
          className="h-12 px-3.5 border-b flex items-center gap-2.5 shrink-0"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <Search
            className="w-4 h-4 shrink-0"
            style={{ color: "var(--text-muted)" }}
          />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            placeholder="Jump to list item, list, sub-list, or status..."
            className="flex-1 min-w-0 bg-transparent text-sm outline-none"
            style={{ color: "var(--text-primary)" }}
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear search"
              className="p-1 rounded-md hover:bg-[var(--bg-surface-hover)] cursor-pointer"
              style={{ color: "var(--text-muted)" }}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <kbd
            className="hidden sm:inline-block px-1.5 py-0.5 rounded border text-[10px] font-mono"
            style={{
              borderColor: "var(--border-subtle)",
              color: "var(--text-muted)",
            }}
          >
            ESC
          </kbd>
        </div>

        <div ref={listRef} className="flex-1 overflow-y-auto p-1.5 space-y-0.5">
          {results.length === 0 ? (
            <div
              className="py-10 text-center text-xs"
              style={{ color: "var(--text-muted)" }}
            >
              No matching list items, lists, or statuses.
            </div>
          ) : (
            results.map((item, idx) => {
              const isSelected = idx === selectedIndex;
              const sm = item.status ? statusMeta[item.status] : null;
              const StatusIcon = sm?.icon;

              return (
                <button
                  key={item.id}
                  type="button"
                  data-lqs-idx={idx}
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={(e) => activateItem(item, e.ctrlKey || e.metaKey)}
                  className="w-full px-2.5 py-2 rounded-lg flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
                  style={{
                    backgroundColor: isSelected
                      ? "var(--accent-soft)"
                      : "transparent",
                  }}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {item.kind === "list" ? (
                      <CollectionIcon
                        name={item.listIcon || "ListChecks"}
                        className="w-4 h-4 shrink-0"
                        style={{
                          color: isSelected
                            ? "var(--accent)"
                            : item.listColor || "var(--text-muted)",
                        }}
                      />
                    ) : StatusIcon ? (
                      <StatusIcon
                        className="w-4 h-4 shrink-0"
                        style={{ color: sm?.color || "var(--text-muted)" }}
                      />
                    ) : null}

                    <span
                      className="text-xs font-medium truncate"
                      style={{ color: "var(--text-primary)" }}
                    >
                      {item.title}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {item.subtitle && (
                      <span
                        className="text-[11px] truncate max-w-[200px] font-mono tabular-nums"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {item.subtitle}
                      </span>
                    )}
                    {isSelected && (
                      <CornerDownLeft
                        className="w-3.5 h-3.5 shrink-0"
                        style={{ color: "var(--accent)" }}
                      />
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>

        <div
          className="px-3.5 py-2 border-t flex items-center justify-between text-[11px]"
          style={{
            borderColor: "var(--border-subtle)",
            color: "var(--text-muted)",
            backgroundColor: "var(--bg-surface-subtle)",
          }}
        >
          <span>Up/Down to move · Enter to open</span>
          <span>Ctrl+Enter to open in new tab</span>
        </div>
      </div>
    </div>
  );
};
