import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowDownAZ,
  ArrowDownWideNarrow,
  Calendar,
  Check,
  CheckCircle2,
  Filter,
  Folder,
  FolderTree,
  GitMerge,
  Globe,
  Hash,
  Layers,
  Monitor,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  SlidersHorizontal,
  Sparkles,
  Star,
  Trash2,
  UserRound,
  X,
} from "lucide-react";
import type { ListItemStatus } from "../../types";
import {
  CUSTOM_SMART_VIEW_PROPERTY_TAB_MODES,
  type CustomSmartViewPropertyTabMode,
  type CustomSmartViewTabMode,
} from "../../lib/customSmartViews";
import { DynamicIcon } from "../IconLibrary";
import type { ListsSmartHubKind } from "./ListsLeftSidebar";

export interface ListsSmartHubEntry {
  key: string;
  label: string;
  subtitle?: string;
  count: number;
  color?: string;
  iconName?: string;
  icon?: React.ComponentType<{
    className?: string;
    style?: React.CSSProperties;
  }>;
}

export interface ListsSmartHubCustomConfig {
  name: string;
  iconName?: string;
  color?: string;
  tabMode: CustomSmartViewTabMode;
  matchMode: "all" | "any";
  ruleCount: number;
  addedTabModes?: CustomSmartViewPropertyTabMode[];
  onAddTabMode?: (mode: CustomSmartViewPropertyTabMode) => void;
  onRemoveTabMode?: (mode: CustomSmartViewPropertyTabMode) => void;
  onChangeTabMode: (mode: CustomSmartViewTabMode) => void;
  onEditView?: () => void;
}

interface ListsSmartHubPaneProps {
  hubKind: ListsSmartHubKind | "custom";
  customConfig?: ListsSmartHubCustomConfig;
  entries: ListsSmartHubEntry[];
  totalItemsCount: number;
  selectedKey: string | null;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onSelectEntry: (key: string | null) => void;
  onChangeItemStatus?: (itemId: string, status: ListItemStatus) => void;
  onMutateTaxonomy?: (
    kind: "topics" | "tags" | "provider" | "platform",
    action: "rename" | "merge" | "remove",
    sourceValue: string,
    targetValue?: string,
  ) => void;
  onClose?: () => void;
  className?: string;
}

const HUB_META: Record<
  ListsSmartHubKind,
  {
    title: string;
    singular: string;
    allLabel: string;
    placeholder: string;
    emptyTitle: string;
    emptyDesc: string;
    icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>;
  }
> = {
  status: {
    title: "Status",
    singular: "status",
    allLabel: "All Items",
    placeholder: "Search statuses...",
    emptyTitle: "No statuses",
    emptyDesc: "Items appear here grouped by workflow status.",
    icon: CheckCircle2,
  },
  topics: {
    title: "Topics",
    singular: "topic",
    allLabel: "All Topics",
    placeholder: "Search topics...",
    emptyTitle: "No topics yet",
    emptyDesc: "Assign topics inside any list item's properties to browse them here.",
    icon: Layers,
  },
  tags: {
    title: "Tags",
    singular: "tag",
    allLabel: "All Tags",
    placeholder: "Search tags...",
    emptyTitle: "No tags yet",
    emptyDesc: "Add tags to list items to organize and filter across all lists.",
    icon: Hash,
  },
  provider: {
    title: "Provider",
    singular: "provider",
    allLabel: "All Providers",
    placeholder: "Search providers...",
    emptyTitle: "No providers yet",
    emptyDesc: "Set a provider or author on any list item to group works here.",
    icon: UserRound,
  },
  platform: {
    title: "Platforms",
    singular: "platform",
    allLabel: "All Platforms",
    placeholder: "Search platforms...",
    emptyTitle: "No platforms yet",
    emptyDesc: "Set a platform on any list item to browse items grouped here.",
    icon: Monitor,
  },
  domain: {
    title: "Weblinks",
    singular: "weblink",
    allLabel: "All Weblinks",
    placeholder: "Search weblinks...",
    emptyTitle: "No weblinks yet",
    emptyDesc: "Save bookmarks or links with URLs to browse items grouped by weblink.",
    icon: Globe,
  },
};

export const ListsSmartHubPane: React.FC<ListsSmartHubPaneProps> = ({
  hubKind,
  customConfig,
  entries,
  totalItemsCount,
  selectedKey,
  searchQuery,
  onSearchChange,
  onSelectEntry,
  onChangeItemStatus,
  onMutateTaxonomy,
  onClose,
  className = "",
}) => {
  const isCustom = hubKind === "custom" && Boolean(customConfig);
  const propMeta =
    isCustom && customConfig
      ? CUSTOM_SMART_VIEW_PROPERTY_TAB_MODES.find(
          (m) => m.id === customConfig.tabMode,
        )
      : undefined;
  const meta =
    hubKind === "custom" && customConfig
      ? {
          title: customConfig.name,
          singular:
            customConfig.tabMode === "root_lists"
              ? "root list"
              : customConfig.tabMode === "lists"
                ? "list"
                : customConfig.tabMode === "rules"
                  ? "rule"
                  : (propMeta?.label.toLowerCase() ?? "group"),
          allLabel: `All ${customConfig.name}`,
          placeholder:
            customConfig.tabMode === "root_lists"
              ? "Search root lists..."
              : customConfig.tabMode === "lists"
                ? "Search matched lists..."
                : customConfig.tabMode === "rules"
                  ? "Search rules..."
                  : `Search ${propMeta?.label.toLowerCase() ?? "groups"}...`,
          emptyTitle:
            customConfig.tabMode === "root_lists"
              ? "No matching root lists yet"
              : customConfig.tabMode === "lists"
                ? "No matching lists yet"
                : customConfig.tabMode === "rules"
                  ? "No rules configured"
                  : `No ${propMeta?.label.toLowerCase() ?? "groups"} yet`,
          emptyDesc:
            customConfig.tabMode === "root_lists"
              ? "Items matching this Smart View's rules will roll up under their top-level parent list here."
              : customConfig.tabMode === "lists"
                ? "Items matching this Smart View's rules will group by their source list here."
                : customConfig.tabMode === "rules"
                  ? "Edit this Smart View to add matching rules."
                  : `Matched items will group by ${(propMeta?.label ?? "property").toLowerCase()} here.`,
          icon: Sparkles,
        }
      : HUB_META[hubKind === "custom" ? "status" : hubKind];
  const HubIcon = meta.icon;
  const isTaxonomy =
    hubKind === "topics" ||
    hubKind === "tags" ||
    hubKind === "provider" ||
    hubKind === "platform";
  const isSortable =
    hubKind !== "status" &&
    !(isCustom && customConfig?.tabMode === "rules") &&
    !(isCustom && customConfig?.tabMode === "status") &&
    !(isCustom && customConfig?.tabMode === "date") &&
    !(isCustom && customConfig?.tabMode === "rating");

  const [sortBy, setSortBy] = useState<"count" | "name">("count");
  const [modeMenuOpen, setModeMenuOpen] = useState(false);
  const [addModePickerOpen, setAddModePickerOpen] = useState(false);
  const [modeMenuPos, setModeMenuPos] = useState<{
    top: number;
    left: number;
  } | null>(null);
  const modeTriggerRef = useRef<HTMLButtonElement | null>(null);
  const modePopoverRef = useRef<HTMLDivElement | null>(null);
  const [dropStatusKey, setDropStatusKey] = useState<string | null>(null);
  const [contextMenu, setContextMenu] = useState<{
    entry: ListsSmartHubEntry;
    x: number;
    y: number;
  } | null>(null);
  const [dialog, setDialog] = useState<{
    mode: "rename" | "merge" | "remove";
    entry: ListsSmartHubEntry;
    value: string;
  } | null>(null);

  const computeModeMenuPos = useCallback(() => {
    const btn = modeTriggerRef.current;
    if (!btn) return null;
    const rect = btn.getBoundingClientRect();
    const menuWidth = 240;
    const estimatedHeight = 224;
    const margin = 12;
    const maxLeft = Math.max(margin, window.innerWidth - menuWidth - margin);
    const left = Math.min(Math.max(margin, rect.left), maxLeft);
    const spaceBelow = window.innerHeight - rect.bottom - margin;
    const top =
      spaceBelow >= estimatedHeight || rect.top < estimatedHeight + margin
        ? Math.min(
            Math.max(margin, rect.bottom + 6),
            Math.max(margin, window.innerHeight - estimatedHeight - margin),
          )
        : Math.max(margin, rect.top - estimatedHeight - 6);
    return { top, left };
  }, []);

  useEffect(() => {
    if (!modeMenuOpen) return;
    const onOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        modeTriggerRef.current?.contains(target) ||
        modePopoverRef.current?.contains(target)
      ) {
        return;
      }
      setModeMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setModeMenuOpen(false);
    };
    const onRepositionOrClose = () => {
      const next = computeModeMenuPos();
      if (next) {
        setModeMenuPos(next);
      } else {
        setModeMenuOpen(false);
      }
    };
    const onScroll = (e: Event) => {
      if (
        modePopoverRef.current &&
        e.target instanceof Node &&
        modePopoverRef.current.contains(e.target)
      ) {
        return;
      }
      onRepositionOrClose();
    };
    document.addEventListener("mousedown", onOutside);
    document.addEventListener("keydown", onKey);
    window.addEventListener("resize", onRepositionOrClose);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      document.removeEventListener("mousedown", onOutside);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onRepositionOrClose);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [modeMenuOpen, computeModeMenuPos]);

  const visibleEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = q
      ? entries.filter(
          (entry) =>
            entry.label.toLowerCase().includes(q) ||
            (entry.subtitle?.toLowerCase().includes(q) ?? false),
        )
      : entries;
    if (!isSortable) return filtered;
    const copy = [...filtered];
    if (sortBy === "name") {
      copy.sort((a, b) => a.label.localeCompare(b.label));
    } else {
      copy.sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
    }
    return copy;
  }, [entries, searchQuery, isSortable, sortBy]);

  const mergeTargets = useMemo(() => {
    if (!dialog || dialog.mode !== "merge") return [];
    return entries.filter((e) => e.key !== dialog.entry.key);
  }, [dialog, entries]);

  const openMenu = (entry: ListsSmartHubEntry, e: React.MouseEvent) => {
    if (!isTaxonomy || !onMutateTaxonomy) return;
    e.preventDefault();
    e.stopPropagation();
    setContextMenu({ entry, x: e.clientX, y: e.clientY });
  };

  const confirmDialog = () => {
    if (!dialog || !isTaxonomy || !onMutateTaxonomy) return;
    const sourceLabel = dialog.entry.label;
    if (dialog.mode === "remove") {
      onMutateTaxonomy(hubKind, "remove", sourceLabel);
      if (selectedKey && selectedKey.toLowerCase() === dialog.entry.key) {
        onSelectEntry(null);
      }
    } else {
      const target = dialog.value.trim();
      if (!target) return;
      onMutateTaxonomy(hubKind, dialog.mode, sourceLabel, target);
      if (selectedKey && selectedKey.toLowerCase() === dialog.entry.key) {
        onSelectEntry(target.toLowerCase());
      }
    }
    setDialog(null);
  };

  return (
    <aside
      aria-label={`${meta.title} directory`}
      className={`flex flex-col min-h-0 border-r ${className}`}
      style={{
        backgroundColor: "var(--bg-canvas)",
        borderColor: "var(--border-subtle)",
      }}
    >
      {/* Header + Search */}
      <div
        className="shrink-0 px-3.5 pt-3.5 pb-3 border-b space-y-2.5"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {isCustom && customConfig ? (
              <DynamicIcon
                name={customConfig.iconName || "ListChecks"}
                className="w-4 h-4 shrink-0"
                style={{ color: customConfig.color || "var(--accent)" }}
              />
            ) : (
              <HubIcon
                className="w-4 h-4 shrink-0"
                style={{ color: "var(--accent)" }}
              />
            )}
            <h2
              className="font-display text-sm font-semibold tracking-tight truncate"
              style={{ color: "var(--text-primary)" }}
            >
              {meta.title}
            </h2>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {isCustom && customConfig && (
              <div className="relative">
                <button
                  ref={modeTriggerRef}
                  type="button"
                  onClick={() => {
                    if (modeMenuOpen) {
                      setModeMenuOpen(false);
                      return;
                    }
                    setModeMenuPos(computeModeMenuPos());
                    setModeMenuOpen(true);
                  }}
                  title="Switch sidebar tabs between root lists, matched lists, and rules"
                  aria-label="Custom Smart View sidebar tab mode"
                  aria-expanded={modeMenuOpen}
                  className="h-6 w-6 rounded-md flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer transition-colors"
                  style={{
                    color: modeMenuOpen ? "var(--accent)" : "var(--text-muted)",
                    backgroundColor: modeMenuOpen ? "var(--accent-soft)" : "transparent",
                  }}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                </button>
                {modeMenuOpen &&
                  modeMenuPos &&
                  typeof document !== "undefined" &&
                  createPortal(
                    <div
                      ref={modePopoverRef}
                      role="dialog"
                      aria-label="Sidebar tab mode"
                      className="fixed z-[120] w-60 rounded-xl border p-1.5 space-y-1"
                      style={{
                        top: modeMenuPos.top,
                        left: modeMenuPos.left,
                        backgroundColor: "var(--bg-elevated)",
                        borderColor: "var(--border-strong)",
                        boxShadow: "var(--shadow-popover)",
                      }}
                    >
                      <div
                        className="px-2 py-1 text-[10px] font-mono uppercase tracking-wider"
                        style={{ color: "var(--text-muted)" }}
                      >
                        Sidebar Tabs
                      </div>
                      {(
                        [
                          {
                            id: "root_lists" as const,
                            label: "Matched Root Lists",
                            desc: "Roll up by top-level parent list",
                            icon: Folder,
                          },
                          {
                            id: "lists" as const,
                            label: "Matched Lists",
                            desc: "Group by owning list/container",
                            icon: FolderTree,
                          },
                          {
                            id: "rules" as const,
                            label: "Rules",
                            desc: `Show ${customConfig.ruleCount} ${customConfig.ruleCount === 1 ? "rule" : "rules"} (${customConfig.matchMode === "all" ? "All" : "Any"})`,
                            icon: Filter,
                          },
                        ] as const
                      ).map((opt) => {
                        const OptIcon = opt.icon;
                        const active = customConfig.tabMode === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => {
                              setModeMenuOpen(false);
                              if (customConfig.tabMode !== opt.id) {
                                customConfig.onChangeTabMode(opt.id);
                              }
                            }}
                            className="w-full px-2 py-1.5 rounded-lg text-left flex items-center justify-between gap-2 hover:bg-[var(--bg-surface-subtle)] cursor-pointer transition-colors"
                            style={{
                              backgroundColor: active ? "var(--accent-soft)" : "transparent",
                            }}
                          >
                            <div className="flex items-start gap-2 min-w-0">
                              <OptIcon
                                className="w-3.5 h-3.5 mt-0.5 shrink-0"
                                style={{
                                  color: active ? "var(--accent)" : "var(--text-muted)",
                                }}
                              />
                              <div className="min-w-0">
                                <div
                                  className="text-[11.5px] font-medium truncate"
                                  style={{
                                    color: active ? "var(--accent)" : "var(--text-primary)",
                                  }}
                                >
                                  {opt.label}
                                </div>
                                <div
                                  className="text-[10px] truncate"
                                  style={{ color: "var(--text-muted)" }}
                                >
                                  {opt.desc}
                                </div>
                              </div>
                            </div>
                            {active && (
                              <Check
                                className="w-3.5 h-3.5 shrink-0"
                                style={{ color: "var(--accent)" }}
                              />
                            )}
                          </button>
                        );
                      })}
                      {(() => {
                        const PROPERTY_ICONS: Record<
                          CustomSmartViewPropertyTabMode,
                          React.ComponentType<{ className?: string; style?: React.CSSProperties }>
                        > = {
                          status: CheckCircle2,
                          topic: Layers,
                          tag: Hash,
                          provider: UserRound,
                          platform: Monitor,
                          date: Calendar,
                          rating: Star,
                        };
                        const addedModes = customConfig.addedTabModes ?? [];
                        const availableToAdd = CUSTOM_SMART_VIEW_PROPERTY_TAB_MODES.filter(
                          (m) => !addedModes.includes(m.id),
                        );
                        return (
                          <>
                            {addedModes.map((modeId) => {
                              const optMeta = CUSTOM_SMART_VIEW_PROPERTY_TAB_MODES.find(
                                (m) => m.id === modeId,
                              );
                              if (!optMeta) return null;
                              const OptIcon = PROPERTY_ICONS[modeId];
                              const active = customConfig.tabMode === modeId;
                              return (
                                <div
                                  key={modeId}
                                  className="group/tabmode flex items-center gap-1 rounded-lg hover:bg-[var(--bg-surface-subtle)] transition-colors"
                                  style={{
                                    backgroundColor: active
                                      ? "var(--accent-soft)"
                                      : "transparent",
                                  }}
                                >
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setModeMenuOpen(false);
                                      setAddModePickerOpen(false);
                                      if (customConfig.tabMode !== modeId) {
                                        customConfig.onChangeTabMode(modeId);
                                      }
                                    }}
                                    className="flex-1 min-w-0 px-2 py-1.5 text-left flex items-center justify-between gap-2 cursor-pointer"
                                  >
                                    <div className="flex items-start gap-2 min-w-0">
                                      <OptIcon
                                        className="w-3.5 h-3.5 mt-0.5 shrink-0"
                                        style={{
                                          color: active
                                            ? "var(--accent)"
                                            : "var(--text-muted)",
                                        }}
                                      />
                                      <div className="min-w-0">
                                        <div
                                          className="text-[11.5px] font-medium truncate"
                                          style={{
                                            color: active
                                              ? "var(--accent)"
                                              : "var(--text-primary)",
                                          }}
                                        >
                                          {optMeta.label}
                                        </div>
                                        <div
                                          className="text-[10px] truncate"
                                          style={{ color: "var(--text-muted)" }}
                                        >
                                          {optMeta.desc}
                                        </div>
                                      </div>
                                    </div>
                                    {active && (
                                      <Check
                                        className="w-3.5 h-3.5 shrink-0"
                                        style={{ color: "var(--accent)" }}
                                      />
                                    )}
                                  </button>
                                  {customConfig.onRemoveTabMode && (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        customConfig.onRemoveTabMode?.(modeId);
                                      }}
                                      title={`Remove ${optMeta.label}`}
                                      aria-label={`Remove ${optMeta.label}`}
                                      className="p-1 mr-1 rounded opacity-0 group-hover/tabmode:opacity-100 hover:bg-[var(--bg-surface-hover)] cursor-pointer transition-opacity shrink-0"
                                      style={{ color: "var(--text-muted)" }}
                                    >
                                      <X className="w-3 h-3" />
                                    </button>
                                  )}
                                </div>
                              );
                            })}
                            {customConfig.onAddTabMode && availableToAdd.length > 0 && (
                              <>
                                <div
                                  className="h-px my-1"
                                  style={{ backgroundColor: "var(--border-subtle)" }}
                                />
                                {!addModePickerOpen ? (
                                  <button
                                    type="button"
                                    onClick={() => setAddModePickerOpen(true)}
                                    className="w-full px-2 py-1.5 rounded-lg text-left flex items-center gap-2 text-[11.5px] font-medium hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                                    style={{ color: "var(--accent)" }}
                                  >
                                    <Plus className="w-3.5 h-3.5 shrink-0" />
                                    <span>Add New</span>
                                  </button>
                                ) : (
                                  <div className="space-y-0.5 pt-0.5">
                                    <div
                                      className="px-2 py-0.5 flex items-center justify-between text-[10px] font-mono uppercase tracking-wider"
                                      style={{ color: "var(--text-muted)" }}
                                    >
                                      <span>Group tabs by</span>
                                      <button
                                        type="button"
                                        onClick={() => setAddModePickerOpen(false)}
                                        className="hover:text-[var(--text-primary)] cursor-pointer"
                                        aria-label="Cancel add tab mode"
                                      >
                                        <X className="w-3 h-3" />
                                      </button>
                                    </div>
                                    {availableToAdd.map((opt) => {
                                      const PropIcon = PROPERTY_ICONS[opt.id];
                                      return (
                                        <button
                                          key={opt.id}
                                          type="button"
                                          onClick={() => {
                                            customConfig.onAddTabMode?.(opt.id);
                                            customConfig.onChangeTabMode(opt.id);
                                            setAddModePickerOpen(false);
                                            setModeMenuOpen(false);
                                          }}
                                          className="w-full px-2 py-1.5 rounded-lg text-left flex items-center gap-2 text-[11.5px] hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                                          style={{ color: "var(--text-primary)" }}
                                        >
                                          <PropIcon
                                            className="w-3.5 h-3.5 shrink-0"
                                            style={{ color: "var(--text-muted)" }}
                                          />
                                          <span className="truncate">{opt.label}</span>
                                        </button>
                                      );
                                    })}
                                  </div>
                                )}
                              </>
                            )}
                          </>
                        );
                      })()}
                      {customConfig.onEditView && (
                        <>
                          <div
                            className="h-px my-1"
                            style={{ backgroundColor: "var(--border-subtle)" }}
                          />
                          <button
                            type="button"
                            onClick={() => {
                              setModeMenuOpen(false);
                              setAddModePickerOpen(false);
                              customConfig.onEditView?.();
                            }}
                            className="w-full px-2 py-1.5 rounded-lg text-left flex items-center gap-2 text-[11.5px] font-medium hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                            style={{ color: "var(--text-secondary)" }}
                          >
                            <Pencil className="w-3.5 h-3.5 shrink-0 opacity-75" />
                            <span>Edit Smart View rules...</span>
                          </button>
                        </>
                      )}
                    </div>,
                    document.body,
                  )}
              </div>
            )}
            {isSortable && (
              <button
                type="button"
                onClick={() => setSortBy((s) => (s === "count" ? "name" : "count"))}
                title={sortBy === "count" ? "Sorted by count (click for A–Z)" : "Sorted A–Z (click for count)"}
                aria-label="Toggle sort order"
                className="h-6 w-6 rounded-md flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                style={{ color: "var(--text-muted)" }}
              >
                {sortBy === "count" ? (
                  <ArrowDownWideNarrow className="w-3.5 h-3.5" />
                ) : (
                  <ArrowDownAZ className="w-3.5 h-3.5" />
                )}
              </button>
            )}
            <span
              className="text-[11px] font-mono tabular-nums shrink-0"
              style={{ color: "var(--text-muted)" }}
            >
              {entries.length}
            </span>
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Close directory"
                className="h-6 w-6 rounded-md flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
                style={{ color: "var(--text-muted)" }}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        <div
          className="h-8 pl-2.5 pr-1.5 rounded-lg border flex items-center gap-1.5"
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
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={meta.placeholder}
            aria-label={meta.placeholder}
            className="flex-1 min-w-0 bg-transparent text-xs outline-none"
            style={{ color: "var(--text-primary)" }}
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange("")}
              aria-label="Clear directory search"
              className="h-5 w-5 flex items-center justify-center rounded hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
              style={{ color: "var(--text-muted)" }}
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      {/* Scrollable Directory List */}
      <div className="flex-1 min-h-0 overflow-y-auto px-2 py-2 space-y-0.5">
        <button
          type="button"
          onClick={() => onSelectEntry(null)}
          className={`w-full px-2.5 py-2 rounded-lg flex items-center justify-between gap-2 text-left text-xs transition-colors cursor-pointer ${
            selectedKey === null
              ? "font-semibold"
              : "font-medium hover:bg-[var(--bg-surface-hover)]"
          }`}
          style={{
            backgroundColor:
              selectedKey === null
                ? "color-mix(in srgb, var(--accent-soft) 72%, transparent)"
                : "transparent",
            color:
              selectedKey === null ? "var(--accent)" : "var(--text-secondary)",
          }}
        >
          <span className="truncate">{meta.allLabel}</span>
          <span
            className="text-[11px] font-mono tabular-nums shrink-0"
            style={{
              color: selectedKey === null ? "var(--accent)" : "var(--text-muted)",
            }}
          >
            {totalItemsCount}
          </span>
        </button>

        {entries.length === 0 ? (
          <div className="px-3 py-8 text-center space-y-2">
            <p
              className="text-xs font-medium"
              style={{ color: "var(--text-secondary)" }}
            >
              {meta.emptyTitle}
            </p>
            <p
              className="text-[11px] leading-relaxed"
              style={{ color: "var(--text-muted)" }}
            >
              {meta.emptyDesc}
            </p>
            {isCustom && customConfig?.onEditView && (
              <button
                type="button"
                onClick={customConfig.onEditView}
                className="mt-1 inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg border text-[11px] font-medium hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                style={{
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                  backgroundColor: "var(--bg-surface)",
                }}
              >
                <Pencil className="w-3 h-3" />
                <span>Edit Rules</span>
              </button>
            )}
          </div>
        ) : visibleEntries.length === 0 ? (
          <div
            className="px-3 py-6 text-center text-[11.5px]"
            style={{ color: "var(--text-muted)" }}
          >
            No {meta.title.toLowerCase()} match &ldquo;{searchQuery}&rdquo;
          </div>
        ) : (
          <div className="pt-1 space-y-0.5">
            {visibleEntries.map((entry) => {
              const isSelected = selectedKey === entry.key;
              const isDropTarget = hubKind === "status" && dropStatusKey === entry.key;
              const EntryIcon = entry.icon ?? HubIcon;

              return (
                <div
                  key={entry.key}
                  onClick={() => onSelectEntry(entry.key)}
                  onContextMenu={isTaxonomy ? (e) => openMenu(entry, e) : undefined}
                  onDragOver={
                    hubKind === "status" && onChangeItemStatus
                      ? (e) => {
                          const types = Array.from(e.dataTransfer.types);
                          if (
                            types.includes("application/x-kanso-list-item-id") ||
                            types.includes("application/x-kanso-list-item-ids")
                          ) {
                            e.preventDefault();
                            e.dataTransfer.dropEffect = "move";
                            setDropStatusKey(entry.key);
                          }
                        }
                      : undefined
                  }
                  onDragLeave={
                    hubKind === "status"
                      ? (e) => {
                          if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                            setDropStatusKey((prev) => (prev === entry.key ? null : prev));
                          }
                        }
                      : undefined
                  }
                  onDrop={
                    hubKind === "status" && onChangeItemStatus
                      ? (e) => {
                          const multiRaw = e.dataTransfer.getData(
                            "application/x-kanso-list-item-ids",
                          );
                          let ids: string[] = [];
                          if (multiRaw) {
                            try {
                              const parsed = JSON.parse(multiRaw);
                              if (Array.isArray(parsed)) {
                                ids = parsed.filter((x): x is string => typeof x === "string");
                              }
                            } catch {
                              // Ignore
                            }
                          }
                          if (ids.length === 0) {
                            const single = e.dataTransfer.getData(
                              "application/x-kanso-list-item-id",
                            );
                            if (single) ids = [single];
                          }
                          setDropStatusKey(null);
                          if (ids.length === 0) return;
                          e.preventDefault();
                          ids.forEach((id) =>
                            onChangeItemStatus(id, entry.key as ListItemStatus),
                          );
                        }
                      : undefined
                  }
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onSelectEntry(entry.key);
                    }
                  }}
                  className={`group w-full px-2.5 py-2 rounded-lg flex items-center justify-between gap-2 text-left text-xs transition-colors cursor-pointer select-none ${
                    isSelected
                      ? "font-semibold"
                      : "font-medium hover:bg-[var(--bg-surface-hover)]"
                  } ${isDropTarget ? "ring-1 ring-[var(--accent)]" : ""}`}
                  style={{
                    backgroundColor:
                      isSelected || isDropTarget
                        ? "color-mix(in srgb, var(--accent-soft) 72%, transparent)"
                        : "transparent",
                    color:
                      isSelected || isDropTarget
                        ? "var(--accent)"
                        : "var(--text-primary)",
                  }}
                >
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    {entry.iconName ? (
                      <DynamicIcon
                        name={entry.iconName}
                        className="w-3.5 h-3.5 shrink-0"
                        style={{
                          color:
                            isSelected || isDropTarget
                              ? "var(--accent)"
                              : entry.color ?? "var(--text-muted)",
                        }}
                      />
                    ) : (
                      <EntryIcon
                        className="w-3.5 h-3.5 shrink-0"
                        style={{
                          color:
                            isSelected || isDropTarget
                              ? "var(--accent)"
                              : entry.color ?? "var(--text-muted)",
                        }}
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <span
                        className={`block truncate ${
                          hubKind === "tags" ? "font-mono text-[11.5px]" : ""
                        }`}
                      >
                        {entry.label}
                      </span>
                      {entry.subtitle && (
                        <span
                          className="block truncate text-[10px] font-normal"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {entry.subtitle}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {isTaxonomy && onMutateTaxonomy && (
                      <button
                        type="button"
                        onClick={(e) => openMenu(entry, e)}
                        aria-label={`Actions for ${entry.label}`}
                        title="Rename, merge, or remove"
                        className="h-5 w-5 rounded flex items-center justify-center opacity-0 group-hover:opacity-100 focus:opacity-100 hover:bg-[var(--bg-surface)] cursor-pointer transition-opacity"
                        style={{ color: "var(--text-muted)" }}
                      >
                        <MoreHorizontal className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <span
                      className="text-[11px] font-mono tabular-nums min-w-[16px] text-right"
                      style={{
                        color: isSelected ? "var(--accent)" : "var(--text-muted)",
                      }}
                    >
                      {entry.count}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Context Menu for Rename / Merge / Remove */}
      {contextMenu && (
        <div
          className="fixed inset-0 z-[90]"
          onClick={() => setContextMenu(null)}
          onContextMenu={(e) => {
            e.preventDefault();
            setContextMenu(null);
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="fixed w-48 rounded-xl border p-1 space-y-0.5"
            style={{
              left: Math.min(Math.max(12, contextMenu.x), window.innerWidth - 208),
              top: Math.min(Math.max(12, contextMenu.y), window.innerHeight - 160),
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-strong)",
              boxShadow: "var(--shadow-popover)",
            }}
          >
            <div
              className="px-2.5 py-1 text-[11px] font-semibold truncate border-b mb-0.5"
              style={{
                color: "var(--text-muted)",
                borderColor: "var(--border-subtle)",
              }}
            >
              {contextMenu.entry.label}
            </div>
            <button
              type="button"
              onClick={() => {
                const entry = contextMenu.entry;
                setContextMenu(null);
                setDialog({ mode: "rename", entry, value: entry.label });
              }}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium text-left hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
              style={{ color: "var(--text-primary)" }}
            >
              <Pencil className="w-3.5 h-3.5 opacity-75" />
              <span>Rename {meta.singular}</span>
            </button>
            {entries.length > 1 && (
              <button
                type="button"
                onClick={() => {
                  const entry = contextMenu.entry;
                  const firstOther = entries.find((e) => e.key !== entry.key);
                  setContextMenu(null);
                  setDialog({
                    mode: "merge",
                    entry,
                    value: firstOther?.label ?? "",
                  });
                }}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium text-left hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                style={{ color: "var(--text-primary)" }}
              >
                <GitMerge className="w-3.5 h-3.5 opacity-75" />
                <span>Merge into...</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                const entry = contextMenu.entry;
                setContextMenu(null);
                setDialog({ mode: "remove", entry, value: "" });
              }}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium text-left hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
              style={{ color: "var(--danger)" }}
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Remove from all items</span>
            </button>
          </div>
        </div>
      )}

      {/* Inline Rename / Merge / Remove Dialog */}
      {dialog && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/50 backdrop-blur-[2px]"
          onClick={() => setDialog(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl border p-5 space-y-4"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-strong)",
              boxShadow: "var(--shadow-popover)",
            }}
          >
            <div className="space-y-1">
              <h3 className="font-display text-sm font-semibold">
                {dialog.mode === "rename"
                  ? `Rename ${meta.singular}`
                  : dialog.mode === "merge"
                    ? `Merge "${dialog.entry.label}" into...`
                    : `Remove "${dialog.entry.label}"?`}
              </h3>
              <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                {dialog.mode === "rename"
                  ? `Updates ${dialog.entry.count} item(s) across all lists.`
                  : dialog.mode === "merge"
                    ? `Moves ${dialog.entry.count} item(s) to the target ${meta.singular}.`
                    : `Removes this ${meta.singular} from ${dialog.entry.count} item(s). Items themselves are kept.`}
              </p>
            </div>

            {dialog.mode === "rename" && (
              <input
                type="text"
                autoFocus
                value={dialog.value}
                onChange={(e) => setDialog({ ...dialog, value: e.target.value })}
                onKeyDown={(e) => {
                  if (e.key === "Enter") confirmDialog();
                  if (e.key === "Escape") setDialog(null);
                }}
                className="w-full h-9 px-3 rounded-lg border text-xs outline-none focus:border-[var(--accent)]"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              />
            )}

            {dialog.mode === "merge" && (
              <select
                value={dialog.value}
                onChange={(e) => setDialog({ ...dialog, value: e.target.value })}
                className="w-full h-9 px-3 rounded-lg border text-xs outline-none"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              >
                {mergeTargets.map((t) => (
                  <option key={t.key} value={t.label}>
                    {t.label} ({t.count})
                  </option>
                ))}
              </select>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setDialog(null)}
                className="h-8 px-3 rounded-lg border text-xs font-medium cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                style={{
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-secondary)",
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDialog}
                disabled={dialog.mode !== "remove" && !dialog.value.trim()}
                className="h-8 px-3.5 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-40"
                style={{
                  backgroundColor:
                    dialog.mode === "remove" ? "var(--danger)" : "var(--accent)",
                  color:
                    dialog.mode === "remove" ? "#ffffff" : "var(--accent-fg)",
                }}
              >
                {dialog.mode === "rename"
                  ? "Rename"
                  : dialog.mode === "merge"
                    ? "Merge"
                    : "Remove"}
              </button>
            </div>
          </div>
        </div>
      )}
    </aside>
  );
};
