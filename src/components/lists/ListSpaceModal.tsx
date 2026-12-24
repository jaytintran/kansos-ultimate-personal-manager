import React, { useEffect, useMemo, useState } from "react";
import {
  Check,
  Columns2,
  FolderTree,
  GitBranch,
  Kanban,
  LayoutGrid,
  List,
  Pin,
  Search,
  Sparkles,
  Tag,
  X,
} from "lucide-react";
import { DynamicIcon } from "../IconLibrary";
import { IconPickerPopover } from "../IconPicker";
import { buildListTreeIndex } from "../../lib/listTree";
import {
  resolveListSpace,
  resolveSpaceOrListIcon,
} from "../../lib/listSpaceUtils";
import { getListItemProvider } from "../../utils/listTaxonomy";
import type {
  ListCollection,
  ListItem,
  ListItemStatus,
  ListSpace,
  ListSpaceLayout,
} from "../../types";

const SPACE_LAYOUT_OPTIONS: Array<{
  id: ListSpaceLayout;
  label: string;
  hint: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    id: "bento",
    label: "Portal Bento",
    hint: "List cards with sublists & items",
    icon: LayoutGrid,
  },
  {
    id: "map",
    label: "Unified Map",
    hint: "Spine tree from lists down to items",
    icon: GitBranch,
  },
  {
    id: "kanban",
    label: "Kanban",
    hint: "Lists as draggable item columns",
    icon: Kanban,
  },
  {
    id: "split",
    label: "2-Pane Split",
    hint: "Scope picker, item list, and live item editor",
    icon: Columns2,
  },
  {
    id: "feed",
    label: "Items Feed",
    hint: "Grouped stream of all matched items",
    icon: List,
  },
];

const STATUS_OPTIONS: Array<{ id: ListItemStatus; label: string }> = [
  { id: "inbox", label: "Inbox" },
  { id: "processing", label: "In Progress" },
  { id: "done", label: "Completed" },
  { id: "evergreen", label: "Evergreen" },
  { id: "maybe-later", label: "Maybe Later" },
  { id: "dropped", label: "Dropped" },
];

export interface ListSpaceDraftSubmit {
  name: string;
  description?: string;
  icon: string;
  listIds: string[];
  pinnedItemIds: string[];
  filterTags: string[];
  filterStatuses: ListItemStatus[];
  defaultLayout: ListSpaceLayout;
  itemsPerCard: number;
  showPinnedStrip: boolean;
}

interface ListSpaceModalProps {
  open: boolean;
  mode: "create" | "edit";
  initialSpace?: ListSpace | null;
  lists: ListCollection[];
  allItems: ListItem[];
  allWorkspaceTags: string[];
  onClose: () => void;
  onSave: (draft: ListSpaceDraftSubmit) => void;
}

export const ListSpaceModal: React.FC<ListSpaceModalProps> = ({
  open,
  mode,
  initialSpace,
  lists,
  allItems,
  allWorkspaceTags,
  onClose,
  onSave,
}) => {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [icon, setIcon] = useState("LayoutGrid");
  const [iconPickerOpen, setIconPickerOpen] = useState(false);
  const [selectedListIds, setSelectedListIds] = useState<string[]>([]);
  const [selectedPinnedItemIds, setSelectedPinnedItemIds] = useState<string[]>(
    [],
  );
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [selectedStatuses, setSelectedStatuses] = useState<ListItemStatus[]>([]);
  const [defaultLayout, setDefaultLayout] = useState<ListSpaceLayout>("bento");
  const [itemsPerCard, setItemsPerCard] = useState<number>(5);
  const [showPinnedStrip, setShowPinnedStrip] = useState<boolean>(true);
  const [listQuery, setListQuery] = useState("");
  const [itemQuery, setItemQuery] = useState("");

  useEffect(() => {
    if (!open) return;
    setName(initialSpace?.name ?? "");
    setDescription(initialSpace?.description ?? "");
    setIcon(resolveSpaceOrListIcon(initialSpace?.icon, "LayoutGrid"));
    setIconPickerOpen(false);
    setSelectedListIds(initialSpace?.listIds ?? []);
    setSelectedPinnedItemIds(initialSpace?.pinnedItemIds ?? []);
    setSelectedTags(initialSpace?.filterTags ?? []);
    setSelectedStatuses(initialSpace?.filterStatuses ?? []);
    setDefaultLayout(initialSpace?.defaultLayout ?? "bento");
    setItemsPerCard(initialSpace?.itemsPerCard ?? 5);
    setShowPinnedStrip(initialSpace?.showPinnedStrip ?? true);
    setListQuery("");
    setItemQuery("");
  }, [open, initialSpace]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (iconPickerOpen) {
          setIconPickerOpen(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, iconPickerOpen, onClose]);

  const listTreeIndex = useMemo(() => buildListTreeIndex(lists), [lists]);

  const orderedLists = useMemo(() => {
    const out: Array<{ list: ListCollection; depth: number }> = [];
    const seen = new Set<string>();
    const walk = (nodes: ListCollection[], depth: number) => {
      for (const l of nodes) {
        if (seen.has(l.id)) continue;
        seen.add(l.id);
        out.push({ list: l, depth });
        walk(listTreeIndex.childrenMap.get(l.id) || [], depth + 1);
      }
    };
    walk(listTreeIndex.rootLists, 0);
    return out;
  }, [listTreeIndex]);

  const filteredOrderedLists = useMemo(() => {
    const q = listQuery.trim().toLowerCase();
    if (!q) return orderedLists;
    return orderedLists.filter(({ list }) =>
      list.title.toLowerCase().includes(q),
    );
  }, [orderedLists, listQuery]);

  const previewResolution = useMemo(() => {
    const draftSpace: ListSpace = {
      id: initialSpace?.id ?? "__draft__",
      name: name.trim() || "Draft Space",
      description: description.trim() || undefined,
      icon,
      listIds: selectedListIds,
      pinnedItemIds: selectedPinnedItemIds,
      filterTags: selectedTags,
      filterStatuses: selectedStatuses,
      defaultLayout,
      itemsPerCard,
      showPinnedStrip,
      createdAt: initialSpace?.createdAt ?? new Date().toISOString(),
    };
    return resolveListSpace({
      space: draftSpace,
      lists,
      listMap: listTreeIndex.byId,
      allItems,
    });
  }, [
    initialSpace,
    name,
    description,
    icon,
    selectedListIds,
    selectedPinnedItemIds,
    selectedTags,
    selectedStatuses,
    defaultLayout,
    itemsPerCard,
    showPinnedStrip,
    lists,
    listTreeIndex.byId,
    allItems,
  ]);

  const filteredItemsForPinning = useMemo(() => {
    const q = itemQuery.trim().toLowerCase();
    const pinnedSet = new Set(selectedPinnedItemIds);
    const sorted = [...allItems].sort((a, b) => {
      const aPin = pinnedSet.has(a.id) ? 1 : 0;
      const bPin = pinnedSet.has(b.id) ? 1 : 0;
      if (aPin !== bPin) return bPin - aPin;
      return (
        new Date(b.updatedAt || b.createdAt).getTime() -
        new Date(a.updatedAt || a.createdAt).getTime()
      );
    });
    if (!q) return sorted.slice(0, 40);
    return sorted
      .filter((it) => {
        const listName = listTreeIndex.byId.get(it.listId)?.title || "";
        return (
          (it.title || "Untitled Item").toLowerCase().includes(q) ||
          getListItemProvider(it).toLowerCase().includes(q) ||
          listName.toLowerCase().includes(q)
        );
      })
      .slice(0, 40);
  }, [allItems, itemQuery, selectedPinnedItemIds, listTreeIndex.byId]);

  if (!open) return null;

  const isListInheritedFromParent = (list: ListCollection): boolean => {
    let cursorParentId = list.parentId;
    const seen = new Set<string>([list.id]);
    const picked = new Set(selectedListIds);
    while (cursorParentId && !seen.has(cursorParentId)) {
      seen.add(cursorParentId);
      if (picked.has(cursorParentId)) return true;
      cursorParentId = listTreeIndex.byId.get(cursorParentId)?.parentId ?? null;
    }
    return false;
  };

  const toggleList = (listId: string) => {
    setSelectedListIds((prev) =>
      prev.includes(listId)
        ? prev.filter((id) => id !== listId)
        : [...prev, listId],
    );
  };

  const togglePinnedItem = (itemId: string) => {
    setSelectedPinnedItemIds((prev) =>
      prev.includes(itemId)
        ? prev.filter((id) => id !== itemId)
        : [...prev, itemId],
    );
  };

  const toggleTag = (tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag],
    );
  };

  const toggleStatus = (status: ListItemStatus) => {
    setSelectedStatuses((prev) =>
      prev.includes(status)
        ? prev.filter((s) => s !== status)
        : [...prev, status],
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onSave({
      name: name.trim(),
      description: description.trim() || undefined,
      icon,
      listIds: selectedListIds,
      pinnedItemIds: selectedPinnedItemIds,
      filterTags: selectedTags,
      filterStatuses: selectedStatuses,
      defaultLayout,
      itemsPerCard,
      showPinnedStrip,
    });
  };

  const entryListCount = previewResolution.entryLists.length;
  const totalListCount = previewResolution.includedLists.length;
  const subListCount = Math.max(0, totalListCount - entryListCount);
  const totalMatchedItems = previewResolution.allMatchedItems.length;

  return (
    <div
      className="fixed inset-0 z-[90] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/50"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={mode === "create" ? "Create Space" : "Edit Space"}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[92dvh] sm:max-h-[90dvh] rounded-t-2xl sm:rounded-2xl border flex flex-col overflow-hidden pb-[env(safe-area-inset-bottom,0px)] sm:pb-0 animate-in slide-in-from-bottom-4 sm:fade-in sm:zoom-in-95 duration-200"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-strong)",
          boxShadow: "var(--shadow-popover)",
        }}
      >
        <div className="sm:hidden flex justify-center pt-2.5 pb-0.5 shrink-0">
          <div
            className="w-10 h-1 rounded-full"
            style={{ backgroundColor: "var(--border-strong)" }}
          />
        </div>

        {/* Header */}
        <div
          className="px-5 py-3.5 sm:py-4 border-b flex items-center justify-between gap-3 shrink-0"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div>
            <h2
              className="font-display text-base font-semibold"
              style={{ color: "var(--text-primary)" }}
            >
              {mode === "create" ? "New Space" : `Edit "${initialSpace?.name}"`}
            </h2>
            <p className="text-xs mt-0.5" style={{ color: "var(--text-muted)" }}>
              Group lists, nested sublists, pinned items, and dynamic rules into a focused hub.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Space modal"
            className="w-9 h-9 sm:w-8 sm:h-8 rounded-lg flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
            style={{ color: "var(--text-muted)" }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="flex-1 min-h-0 flex flex-col overflow-hidden"
        >
          <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-5">
            {/* Identity: Icon + Name + Description */}
            <div className="space-y-3">
              <div className="flex items-start gap-3">
                <div className="relative shrink-0">
                  <button
                    type="button"
                    onClick={() => setIconPickerOpen((v) => !v)}
                    title="Choose Space icon"
                    aria-label="Choose Space icon"
                    className="w-11 h-11 rounded-xl border flex items-center justify-center transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--accent)",
                    }}
                  >
                    <DynamicIcon name={icon} className="w-5 h-5" />
                  </button>
                  <IconPickerPopover
                    open={iconPickerOpen}
                    onClose={() => setIconPickerOpen(false)}
                    value={icon}
                    onChange={(nextIcon) => {
                      setIcon(nextIcon);
                      setIconPickerOpen(false);
                    }}
                    title="Space Icon"
                    align="left"
                  />
                </div>

                <div className="flex-1 min-w-0 space-y-2">
                  <input
                    type="text"
                    autoFocus
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Space name (e.g., Reading Queue, Launch Hub, Reference)"
                    className="w-full h-10 px-3 rounded-xl border text-sm font-medium outline-none focus:border-[var(--accent)]"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-primary)",
                    }}
                  />
                  <input
                    type="text"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Optional short description shown in the Space header"
                    className="w-full h-8 px-3 rounded-lg border text-xs outline-none focus:border-[var(--accent)]"
                    style={{
                      backgroundColor: "var(--bg-canvas)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-primary)",
                    }}
                  />
                </div>
              </div>
            </div>

            {/* Default Layout & Card Preferences */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span
                  className="text-xs font-semibold"
                  style={{ color: "var(--text-primary)" }}
                >
                  Default Layout
                </span>
                <div className="flex items-center gap-3">
                  <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={showPinnedStrip}
                      onChange={(e) => setShowPinnedStrip(e.target.checked)}
                      className="accent-[var(--accent)]"
                    />
                    <span style={{ color: "var(--text-secondary)" }}>
                      Pinned strip
                    </span>
                  </label>
                  <div className="inline-flex items-center gap-1 text-xs">
                    <span style={{ color: "var(--text-muted)" }}>
                      Items/card:
                    </span>
                    <select
                      value={itemsPerCard}
                      onChange={(e) => setItemsPerCard(Number(e.target.value))}
                      className="h-7 px-1.5 rounded-md border text-xs font-mono tabular-nums outline-none cursor-pointer"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-primary)",
                      }}
                    >
                      <option value={3}>3</option>
                      <option value={5}>5</option>
                      <option value={8}>8</option>
                    </select>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                {SPACE_LAYOUT_OPTIONS.map((opt) => {
                  const Icon = opt.icon;
                  const active = defaultLayout === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setDefaultLayout(opt.id)}
                      title={opt.hint}
                      className="px-2.5 py-2 rounded-xl border text-left transition-colors cursor-pointer flex flex-col gap-1"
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
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="text-[11.5px] font-medium truncate">
                        {opt.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Two-Column Picker: Lists/Sublists + Pinned Items */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Lists & Sublists */}
              <div
                className="rounded-xl border flex flex-col overflow-hidden"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <div
                  className="px-3 py-2 border-b flex items-center justify-between gap-2"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
                    <FolderTree
                      className="w-3.5 h-3.5"
                      style={{ color: "var(--accent)" }}
                    />
                    <span style={{ color: "var(--text-primary)" }}>
                      Lists & Sublists
                    </span>
                  </span>
                  <span
                    className="text-[11px] font-mono tabular-nums"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {totalListCount} included
                  </span>
                </div>

                <div
                  className="px-2.5 py-1.5 border-b flex items-center gap-1.5"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <Search
                    className="w-3 h-3 shrink-0"
                    style={{ color: "var(--text-muted)" }}
                  />
                  <input
                    type="text"
                    value={listQuery}
                    onChange={(e) => setListQuery(e.target.value)}
                    placeholder="Filter lists..."
                    className="flex-1 min-w-0 bg-transparent text-xs outline-none"
                    style={{ color: "var(--text-primary)" }}
                  />
                </div>

                <div className="max-h-48 overflow-y-auto p-1.5 space-y-0.5">
                  {filteredOrderedLists.length === 0 ? (
                    <p
                      className="px-2 py-4 text-center text-xs"
                      style={{ color: "var(--text-muted)" }}
                    >
                      No lists found
                    </p>
                  ) : (
                    filteredOrderedLists.map(({ list, depth }) => {
                      const directlySelected = selectedListIds.includes(list.id);
                      const inherited = isListInheritedFromParent(list);
                      const checked = directlySelected || inherited;
                      return (
                        <button
                          key={list.id}
                          type="button"
                          onClick={() => toggleList(list.id)}
                          className="w-full py-1.5 pr-2 rounded-lg flex items-center justify-between gap-2 text-left transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                          style={{
                            paddingLeft: `${depth * 14 + 8}px`,
                            backgroundColor: directlySelected
                              ? "var(--accent-soft)"
                              : "transparent",
                          }}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <span
                              className="w-4 h-4 rounded border flex items-center justify-center shrink-0"
                              style={{
                                backgroundColor: checked
                                  ? "var(--accent)"
                                  : "transparent",
                                borderColor: checked
                                  ? "var(--accent)"
                                  : "var(--border-strong)",
                                color: "var(--accent-fg)",
                                opacity: inherited && !directlySelected ? 0.6 : 1,
                              }}
                            >
                              {checked && <Check className="w-3 h-3" />}
                            </span>
                            <DynamicIcon
                              name={resolveSpaceOrListIcon(
                                list.icon,
                                "ListChecks",
                              )}
                              className="w-3.5 h-3.5 shrink-0"
                              style={{ color: "var(--accent)" }}
                            />
                            <span
                              className="text-xs truncate"
                              style={{ color: "var(--text-primary)" }}
                            >
                              {list.title}
                            </span>
                          </span>
                          {inherited && !directlySelected && (
                            <span
                              className="text-[10px] shrink-0"
                              style={{ color: "var(--text-muted)" }}
                            >
                              via parent
                            </span>
                          )}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Individual Pinned Items */}
              <div
                className="rounded-xl border flex flex-col overflow-hidden"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <div
                  className="px-3 py-2 border-b flex items-center justify-between gap-2"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
                    <Pin
                      className="w-3.5 h-3.5"
                      style={{ color: "var(--accent)" }}
                    />
                    <span style={{ color: "var(--text-primary)" }}>
                      Individual Pinned Items
                    </span>
                  </span>
                  <span
                    className="text-[11px] font-mono tabular-nums"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {selectedPinnedItemIds.length} pinned
                  </span>
                </div>

                <div
                  className="px-2.5 py-1.5 border-b flex items-center gap-1.5"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <Search
                    className="w-3 h-3 shrink-0"
                    style={{ color: "var(--text-muted)" }}
                  />
                  <input
                    type="text"
                    value={itemQuery}
                    onChange={(e) => setItemQuery(e.target.value)}
                    placeholder="Search items to pin..."
                    className="flex-1 min-w-0 bg-transparent text-xs outline-none"
                    style={{ color: "var(--text-primary)" }}
                  />
                </div>

                <div className="max-h-48 overflow-y-auto p-1.5 space-y-0.5">
                  {filteredItemsForPinning.length === 0 ? (
                    <p
                      className="px-2 py-4 text-center text-xs"
                      style={{ color: "var(--text-muted)" }}
                    >
                      No items found
                    </p>
                  ) : (
                    filteredItemsForPinning.map((it) => {
                      const checked = selectedPinnedItemIds.includes(it.id);
                      const parentList = listTreeIndex.byId.get(it.listId) || null;
                      return (
                        <button
                          key={it.id}
                          type="button"
                          onClick={() => togglePinnedItem(it.id)}
                          className="w-full px-2 py-1.5 rounded-lg flex items-center justify-between gap-2 text-left transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                          style={{
                            backgroundColor: checked
                              ? "var(--accent-soft)"
                              : "transparent",
                          }}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <span
                              className="w-4 h-4 rounded border flex items-center justify-center shrink-0"
                              style={{
                                backgroundColor: checked
                                  ? "var(--accent)"
                                  : "transparent",
                                borderColor: checked
                                  ? "var(--accent)"
                                  : "var(--border-strong)",
                                color: "var(--accent-fg)",
                              }}
                            >
                              {checked && <Check className="w-3 h-3" />}
                            </span>
                            <span
                              className="text-xs truncate"
                              style={{ color: "var(--text-primary)" }}
                            >
                              {it.title || "Untitled Item"}
                            </span>
                          </span>
                          {parentList && (
                            <span
                              className="text-[10.5px] truncate max-w-[90px] shrink-0"
                              style={{ color: "var(--text-muted)" }}
                            >
                              {parentList.title}
                            </span>
                          )}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            </div>

            {/* Dynamic Tag & Status Rules */}
            <div
              className="rounded-xl border p-3.5 space-y-3"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
                  <Sparkles
                    className="w-3.5 h-3.5"
                    style={{ color: "var(--accent)" }}
                  />
                  <span style={{ color: "var(--text-primary)" }}>
                    Dynamic Inclusion Rules (Optional)
                  </span>
                </span>
                {(selectedTags.length > 0 || selectedStatuses.length > 0) && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedTags([]);
                      setSelectedStatuses([]);
                    }}
                    className="text-[11px] hover:underline cursor-pointer"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Clear rules
                  </button>
                )}
              </div>

              <div className="space-y-2">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span
                    className="text-[11px] font-medium mr-1"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Status:
                  </span>
                  {STATUS_OPTIONS.map((st) => {
                    const active = selectedStatuses.includes(st.id);
                    return (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => toggleStatus(st.id)}
                        className="h-6 px-2.5 rounded-md border text-[11px] font-medium transition-colors cursor-pointer"
                        style={{
                          backgroundColor: active
                            ? "var(--accent-soft)"
                            : "var(--bg-canvas)",
                          borderColor: active
                            ? "var(--accent)"
                            : "var(--border-subtle)",
                          color: active
                            ? "var(--accent)"
                            : "var(--text-secondary)",
                        }}
                      >
                        {st.label}
                      </button>
                    );
                  })}
                </div>

                {allWorkspaceTags.length > 0 && (
                  <div className="flex items-start gap-1.5 flex-wrap">
                    <span
                      className="inline-flex items-center gap-1 text-[11px] font-medium mr-1 pt-1"
                      style={{ color: "var(--text-muted)" }}
                    >
                      <Tag className="w-3 h-3" />
                      <span>Tags:</span>
                    </span>
                    {allWorkspaceTags.slice(0, 28).map((tag) => {
                      const active = selectedTags.includes(tag);
                      return (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => toggleTag(tag)}
                          className="h-6 px-2 rounded-md border text-[11px] font-medium transition-colors cursor-pointer"
                          style={{
                            backgroundColor: active
                              ? "var(--accent-soft)"
                              : "var(--bg-canvas)",
                            borderColor: active
                              ? "var(--accent)"
                              : "var(--border-subtle)",
                            color: active
                              ? "var(--accent)"
                              : "var(--text-secondary)",
                          }}
                        >
                          #{tag}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Live Match Summary + Footer Actions */}
          <div
            className="px-5 py-3 border-t flex flex-wrap items-center justify-between gap-3 shrink-0"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <div
              className="text-xs font-mono tabular-nums"
              style={{ color: "var(--text-secondary)" }}
            >
              <span>
                {entryListCount} {entryListCount === 1 ? "list" : "lists"}
              </span>
              {subListCount > 0 && (
                <>
                  <span className="mx-1.5 opacity-60">·</span>
                  <span>
                    {subListCount} {subListCount === 1 ? "sublist" : "sublists"}
                  </span>
                </>
              )}
              <span className="mx-1.5 opacity-60">·</span>
              <span style={{ color: "var(--accent)" }}>
                {totalMatchedItems}{" "}
                {totalMatchedItems === 1 ? "item" : "items"} matched
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onClose}
                className="h-8 px-3.5 rounded-lg border text-xs font-medium hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                style={{
                  backgroundColor: "var(--bg-canvas)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-secondary)",
                }}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!name.trim()}
                className="h-8 px-4 rounded-lg text-xs font-semibold disabled:opacity-45 cursor-pointer"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-fg)",
                }}
              >
                {mode === "create" ? "Create Space" : "Save Changes"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
