import React from "react";
import {
  Cpu,
  Hash,
  Layers,
  MoreHorizontal,
  Search,
  Tag,
  X,
} from "lucide-react";
import type { AiPlatform } from "../../types/aiVault";
import type { ContextMenuRecord } from "../../types";
import { AI_PLATFORM_META } from "./aiVaultUiUtils";

export type AiVaultHubKind = "topics" | "tags" | "models";

export interface AiVaultHubEntry {
  key: string;
  label: string;
  count: number;
  turnCount: number;
  platform?: AiPlatform;
  platformLabel?: string;
}

interface AiVaultSmartHubPaneProps {
  hubKind: AiVaultHubKind;
  entries: AiVaultHubEntry[];
  totalChatsCount: number;
  selectedKey: string | null;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onSelectEntry: (key: string | null) => void;
  onOpenContextMenu: (record: ContextMenuRecord, e: React.MouseEvent) => void;
  className?: string;
}

const HUB_META: Record<
  AiVaultHubKind,
  {
    title: string;
    allLabel: string;
    placeholder: string;
    emptyTitle: string;
    emptyDesc: string;
  }
> = {
  topics: {
    title: "Topics",
    allLabel: "All Topics",
    placeholder: "Search topics...",
    emptyTitle: "No topics yet",
    emptyDesc: "Assign a topic inside any AI chat's properties to group threads here.",
  },
  tags: {
    title: "Tags",
    allLabel: "All Tags",
    placeholder: "Search tags...",
    emptyTitle: "No tags yet",
    emptyDesc: "Add #tags inside any AI conversation to organize across folders.",
  },
  models: {
    title: "Models",
    allLabel: "All Models",
    placeholder: "Search models...",
    emptyTitle: "No models yet",
    emptyDesc: "Models appear automatically as you import or start AI conversations.",
  },
};

export const AiVaultSmartHubPane: React.FC<AiVaultSmartHubPaneProps> = ({
  hubKind,
  entries,
  totalChatsCount,
  selectedKey,
  searchQuery,
  onSearchChange,
  onSelectEntry,
  onOpenContextMenu,
  className = "",
}) => {
  const meta = HUB_META[hubKind];
  const HubIcon =
    hubKind === "topics" ? Layers : hubKind === "tags" ? Tag : Cpu;

  const q = searchQuery.trim().toLowerCase();
  const filtered = q
    ? entries.filter(
        (entry) =>
          entry.label.toLowerCase().includes(q) ||
          (entry.platformLabel && entry.platformLabel.toLowerCase().includes(q)),
      )
    : entries;

  const openEntryMenu = (entry: AiVaultHubEntry, e: React.MouseEvent) => {
    if (hubKind === "topics") {
      e.preventDefault();
      e.stopPropagation();
      onOpenContextMenu(
        {
          kind: "ai_chat_topic",
          topic: entry.key,
          count: entry.count,
        },
        e,
      );
    } else if (hubKind === "tags") {
      e.preventDefault();
      e.stopPropagation();
      onOpenContextMenu(
        {
          kind: "ai_chat_tag",
          tag: entry.key,
          count: entry.count,
        },
        e,
      );
    }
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
      {/* Directory Header & Search */}
      <div
        className="shrink-0 px-3.5 pt-3.5 pb-3 border-b space-y-2.5"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <HubIcon
              className="w-4 h-4 shrink-0"
              style={{ color: "var(--accent)" }}
            />
            <h2
              className="font-display text-sm font-semibold tracking-tight truncate"
              style={{ color: "var(--text-primary)" }}
            >
              {meta.title}
            </h2>
          </div>
          <span
            className="text-[11px] font-mono tabular-nums shrink-0"
            style={{ color: "var(--text-muted)" }}
          >
            {entries.length}
          </span>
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

      {/* Scrollable Directory Items */}
      <div className="flex-1 min-h-0 overflow-y-auto px-2 py-2 space-y-0.5">
        {/* All overview row */}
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
              color:
                selectedKey === null ? "var(--accent)" : "var(--text-muted)",
            }}
          >
            {totalChatsCount}
          </span>
        </button>

        {entries.length === 0 ? (
          <div className="px-3 py-8 text-center space-y-1.5">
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
          </div>
        ) : filtered.length === 0 ? (
          <div
            className="px-3 py-6 text-center text-[11.5px]"
            style={{ color: "var(--text-muted)" }}
          >
            No {meta.title.toLowerCase()} match &ldquo;{searchQuery}&rdquo;
          </div>
        ) : (
          <div className="pt-1 space-y-0.5">
            {filtered.map((entry) => {
              const isSelected = selectedKey === entry.key;
              const platformMeta = entry.platform
                ? AI_PLATFORM_META[entry.platform] || AI_PLATFORM_META.other
                : null;
              const hasMenu = hubKind === "topics" || hubKind === "tags";

              return (
                <div
                  key={entry.key}
                  onClick={() => onSelectEntry(entry.key)}
                  onContextMenu={
                    hasMenu ? (e) => openEntryMenu(entry, e) : undefined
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
                  }`}
                  style={{
                    backgroundColor: isSelected
                      ? "color-mix(in srgb, var(--accent-soft) 72%, transparent)"
                      : "transparent",
                    color: isSelected
                      ? "var(--accent)"
                      : "var(--text-primary)",
                  }}
                >
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    {hubKind === "models" && platformMeta ? (
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: platformMeta.dotColor }}
                      />
                    ) : hubKind === "tags" ? (
                      <Hash
                        className="w-3.5 h-3.5 shrink-0 opacity-70"
                        style={{
                          color: isSelected
                            ? "var(--accent)"
                            : "var(--text-muted)",
                        }}
                      />
                    ) : (
                      <Layers
                        className="w-3.5 h-3.5 shrink-0 opacity-70"
                        style={{
                          color: isSelected
                            ? "var(--accent)"
                            : "var(--text-muted)",
                        }}
                      />
                    )}

                    <div className="min-w-0 flex-1">
                      <div
                        className={`truncate ${
                          hubKind === "tags" ? "font-mono text-[11.5px]" : ""
                        }`}
                      >
                        {entry.label}
                      </div>
                      {hubKind === "models" && entry.platformLabel && (
                        <div
                          className="text-[10.5px] font-normal truncate"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {entry.platformLabel}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {hasMenu && (
                      <button
                        type="button"
                        onClick={(e) => openEntryMenu(entry, e)}
                        aria-label={`Actions for ${entry.label}`}
                        title="Rename or delete"
                        className="h-5 w-5 rounded flex items-center justify-center opacity-0 group-hover:opacity-100 focus:opacity-100 hover:bg-[var(--bg-surface)] cursor-pointer transition-opacity"
                        style={{ color: "var(--text-muted)" }}
                      >
                        <MoreHorizontal className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <span
                      className="text-[11px] font-mono tabular-nums min-w-[16px] text-right"
                      style={{
                        color: isSelected
                          ? "var(--accent)"
                          : "var(--text-muted)",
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
    </aside>
  );
};
