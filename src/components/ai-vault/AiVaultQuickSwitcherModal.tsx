import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  CornerDownLeft,
  Hash,
  Inbox,
  Layers,
  Search,
  Star,
  Tag,
  X,
} from "lucide-react";
import type {
  AiChatFolder,
  AiChatRecord,
  AiPlatform,
  AiVaultScope,
} from "../../types/aiVault";
import { NotePageIcon } from "../IconLibrary";
import {
  AI_PLATFORM_META,
  formatAiChatDate,
  getAiFolderBreadcrumb,
} from "./aiVaultUiUtils";

interface QuickSwitcherItem {
  id: string;
  kind: "chat" | "folder" | "smart" | "model" | "topic" | "tag";
  title: string;
  subtitle?: string;
  scope?: AiVaultScope;
  chatId?: string;
  folderIcon?: string;
  platform?: AiPlatform;
  favorite?: boolean;
}

interface AiVaultQuickSwitcherModalProps {
  open: boolean;
  onClose: () => void;
  chats: AiChatRecord[];
  folders: AiChatFolder[];
  onSelectScope: (scope: AiVaultScope) => void;
  onPinScopeTab?: (scope: AiVaultScope) => void;
  onOpenChatTab: (
    chatId: string,
    options?: { activate?: boolean; preview?: boolean },
  ) => void;
}

export const AiVaultQuickSwitcherModal: React.FC<
  AiVaultQuickSwitcherModalProps
> = ({
  open,
  onClose,
  chats,
  folders,
  onSelectScope,
  onPinScopeTab,
  onOpenChatTab,
}) => {
  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setSelectedIndex(0);
    const timer = window.setTimeout(() => inputRef.current?.focus(), 20);
    return () => window.clearTimeout(timer);
  }, [open]);

  const folderCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const c of chats) {
      if (c.folderId) map.set(c.folderId, (map.get(c.folderId) || 0) + 1);
    }
    return map;
  }, [chats]);

  const results = useMemo<QuickSwitcherItem[]>(() => {
    const q = query.trim().toLowerCase();

    const smartItems: QuickSwitcherItem[] = (
      [
        {
          id: "smart:all",
          kind: "smart" as const,
          title: "All AI Chats",
          subtitle: `${chats.length} chats`,
          scope: { kind: "all" } as AiVaultScope,
        },
        {
          id: "smart:favorites",
          kind: "smart" as const,
          title: "Favorites",
          subtitle: `${chats.filter((c) => c.favorite).length} starred`,
          scope: { kind: "favorites" } as AiVaultScope,
          favorite: true,
        },
        {
          id: "smart:unfiled",
          kind: "smart" as const,
          title: "Unfiled",
          subtitle: `${chats.filter((c) => !c.folderId).length} unfiled`,
          scope: { kind: "unfiled" } as AiVaultScope,
        },
      ] as QuickSwitcherItem[]
    ).filter((item) => !q || item.title.toLowerCase().includes(q));

    const folderItems: QuickSwitcherItem[] = folders
      .map((folder) => {
        const crumb = getAiFolderBreadcrumb(folders, folder.id);
        const pathLabel =
          crumb.length > 1
            ? crumb
                .slice(0, -1)
                .map((f) => f.name)
                .join(" / ")
            : "Root folder";
        const count = folderCounts.get(folder.id) || 0;
        return {
          id: `folder:${folder.id}`,
          kind: "folder" as const,
          title: folder.name,
          subtitle: `${pathLabel} · ${count}`,
          scope: { kind: "folder", folderId: folder.id } as AiVaultScope,
          folderIcon: folder.icon,
        };
      })
      .filter(
        (entry) =>
          !q ||
          entry.title.toLowerCase().includes(q) ||
          (entry.subtitle && entry.subtitle.toLowerCase().includes(q)),
      );

    const modelMap = new Map<
      string,
      { platform: AiPlatform; modelName: string; count: number }
    >();
    const topicMap = new Map<string, number>();
    const tagMap = new Map<string, number>();
    for (const c of chats) {
      const mName = (c.model || "").trim() || AI_PLATFORM_META[c.platform].label;
      const mKey = `${c.platform}::${mName}`;
      const existingM = modelMap.get(mKey);
      if (existingM) existingM.count += 1;
      else modelMap.set(mKey, { platform: c.platform, modelName: mName, count: 1 });

      const t = (c.topic || "").trim();
      if (t) topicMap.set(t, (topicMap.get(t) || 0) + 1);
      for (const rawTag of c.tags || []) {
        const cleanTag = rawTag.trim();
        if (cleanTag) tagMap.set(cleanTag, (tagMap.get(cleanTag) || 0) + 1);
      }
    }

    const modelItems: QuickSwitcherItem[] = Array.from(modelMap.values())
      .filter((m) => !q || m.modelName.toLowerCase().includes(q))
      .slice(0, q ? 12 : 4)
      .map((m) => ({
        id: `model:${m.platform}::${m.modelName}`,
        kind: "model",
        title: m.modelName,
        subtitle: `Model · ${m.count}`,
        scope: { kind: "model", platform: m.platform, modelName: m.modelName },
        platform: m.platform,
      }));

    const topicItems: QuickSwitcherItem[] = Array.from(topicMap.entries())
      .filter(([topic]) => !q || topic.toLowerCase().includes(q))
      .slice(0, q ? 10 : 0)
      .map(([topic, count]) => ({
        id: `topic:${topic}`,
        kind: "topic",
        title: topic,
        subtitle: `Topic · ${count}`,
        scope: { kind: "topic", topic },
      }));

    const tagItems: QuickSwitcherItem[] = Array.from(tagMap.entries())
      .filter(([tag]) => !q || tag.toLowerCase().includes(q))
      .slice(0, q ? 10 : 0)
      .map(([tag, count]) => ({
        id: `tag:${tag}`,
        kind: "tag",
        title: `#${tag}`,
        subtitle: `Tag · ${count}`,
        scope: { kind: "tag", tag },
      }));

    const chatItems: QuickSwitcherItem[] = [...chats]
      .sort((a, b) =>
        (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt),
      )
      .filter((c) => {
        if (!q) return true;
        const folderPath = c.folderId
          ? getAiFolderBreadcrumb(folders, c.folderId)
              .map((f) => f.name)
              .join(" ")
          : "";
        return (
          (c.title || "").toLowerCase().includes(q) ||
          (c.model || "").toLowerCase().includes(q) ||
          (c.topic || "").toLowerCase().includes(q) ||
          (c.previewPrompt || "").toLowerCase().includes(q) ||
          folderPath.toLowerCase().includes(q) ||
          (c.tags || []).some((t) => t.toLowerCase().includes(q))
        );
      })
      .slice(0, q ? 36 : 16)
      .map((c) => {
        const folderLabel = c.folderId
          ? getAiFolderBreadcrumb(folders, c.folderId)
              .map((f) => f.name)
              .join(" / ")
          : "Unfiled";
        return {
          id: `chat:${c.id}`,
          kind: "chat" as const,
          title: c.title?.trim() || "Untitled AI Chat",
          subtitle: `${folderLabel} · ${c.turnCount}t · ${formatAiChatDate(
            c.chatDate || c.createdAt,
          )}`,
          chatId: c.id,
          platform: c.platform,
          favorite: c.favorite,
        };
      });

    return [
      ...chatItems,
      ...folderItems,
      ...smartItems,
      ...modelItems,
      ...topicItems,
      ...tagItems,
    ];
  }, [query, chats, folders, folderCounts]);

  useEffect(() => {
    setSelectedIndex((prev) =>
      results.length === 0 ? 0 : Math.min(prev, results.length - 1),
    );
  }, [results.length]);

  useEffect(() => {
    const el = listRef.current?.querySelector(
      `[data-aqs-idx="${selectedIndex}"]`,
    ) as HTMLElement | null;
    el?.scrollIntoView({ block: "nearest" });
  }, [selectedIndex]);

  const activateItem = (item: QuickSwitcherItem, modKey: boolean) => {
    if (item.kind === "chat" && item.chatId) {
      onOpenChatTab(item.chatId, {
        activate: !modKey,
        preview: !modKey,
      });
      onClose();
      return;
    }
    if (item.scope) {
      if (modKey && onPinScopeTab) {
        onPinScopeTab(item.scope);
      } else {
        onSelectScope(item.scope);
      }
      onClose();
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] px-4"
      role="dialog"
      aria-modal="true"
      aria-label="AI Vault Quick Switcher"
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
            placeholder="Jump to AI chat, folder, model, topic, or tag..."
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
              No matching AI chats, folders, or scopes.
            </div>
          ) : (
            results.map((item, idx) => {
              const isSelected = idx === selectedIndex;
              const dot = item.platform
                ? AI_PLATFORM_META[item.platform]?.dotColor || "#8b5cf6"
                : null;

              return (
                <button
                  key={item.id}
                  type="button"
                  data-aqs-idx={idx}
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
                    {item.kind === "folder" ? (
                      <NotePageIcon
                        icon={item.folderIcon}
                        fallback="Folder"
                        className="w-4 h-4 shrink-0"
                        style={{
                          color: isSelected
                            ? "var(--accent)"
                            : "var(--text-muted)",
                        }}
                      />
                    ) : item.kind === "smart" ? (
                      item.scope?.kind === "favorites" ? (
                        <Star className="w-4 h-4 shrink-0 fill-amber-400 text-amber-400" />
                      ) : item.scope?.kind === "unfiled" ? (
                        <Inbox
                          className="w-4 h-4 shrink-0"
                          style={{ color: "var(--text-muted)" }}
                        />
                      ) : (
                        <Layers
                          className="w-4 h-4 shrink-0"
                          style={{ color: "var(--accent)" }}
                        />
                      )
                    ) : item.kind === "topic" ? (
                      <Hash
                        className="w-4 h-4 shrink-0"
                        style={{ color: "var(--text-muted)" }}
                      />
                    ) : item.kind === "tag" ? (
                      <Tag
                        className="w-4 h-4 shrink-0"
                        style={{ color: "var(--text-muted)" }}
                      />
                    ) : (
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0 ml-0.5 mr-1"
                        style={{ backgroundColor: dot || "#8b5cf6" }}
                      />
                    )}

                    <span
                      className="text-xs font-medium truncate"
                      style={{ color: "var(--text-primary)" }}
                    >
                      {item.title}
                    </span>
                    {item.kind === "chat" && item.favorite && (
                      <Star className="w-3 h-3 shrink-0 fill-amber-400 text-amber-400" />
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {item.subtitle && (
                      <span
                        className="text-[11px] truncate max-w-[210px] font-mono tabular-nums"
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
          <span>Ctrl+Enter to pin scope or open background tab</span>
        </div>
      </div>
    </div>
  );
};
