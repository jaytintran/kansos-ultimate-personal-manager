import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Calendar,
  ChevronDown,
  ChevronRight,
  Code2,
  Cpu,
  ExternalLink,
  FolderOpen,
  Hash,
  Highlighter,
  Link2,
  MessageSquare,
  Plus,
  Search,
  Tag,
  Type,
  X,
} from "lucide-react";
import type { AiChatFolder, AiChatRecord, AiPlatform } from "../../types/aiVault";
import { TagChipEditor } from "../shared/TagChipEditor";
import type { AiVaultPropertiesMode } from "../../utils/readerDisplayPrefs";
import {
  AI_PLATFORM_LIST,
  AI_PLATFORM_META,
  formatAiChatDate,
  getAiFolderBreadcrumb,
} from "./aiVaultUiUtils";

export interface VaultTagOption {
  tag: string;
  count: number;
}

interface AiVaultPropertiesCardProps {
  chat: AiChatRecord;
  folders: AiChatFolder[];
  allVaultTags: VaultTagOption[];
  propertiesMode: AiVaultPropertiesMode;
  turnCount: number;
  wordCount: number;
  hasCode: boolean;
  highlightCount: number;
  onUpdateChatMeta: (chatId: string, patch: Partial<AiChatRecord>) => void;
  onRequestMoveChat?: (chat: AiChatRecord) => void;
  onOpenHighlights?: () => void;
}

const TagCombobox: React.FC<{
  tags: string[];
  allVaultTags: VaultTagOption[];
  onChange: (nextTags: string[]) => void;
}> = ({ tags, allVaultTags, onChange }) => {
  const suggestions = useMemo(
    () => allVaultTags.map((opt) => ({ value: opt.tag, count: opt.count })),
    [allVaultTags],
  );
  return (
    <TagChipEditor
      values={tags}
      onChange={onChange}
      suggestions={suggestions}
      kind="tags"
      placeholder="Search or create tag..."
      compact
    />
  );
};

export const AiVaultPropertiesCard: React.FC<AiVaultPropertiesCardProps> = ({
  chat,
  folders,
  allVaultTags,
  propertiesMode,
  turnCount,
  wordCount,
  hasCode,
  highlightCount,
  onUpdateChatMeta,
  onRequestMoveChat,
  onOpenHighlights,
}) => {
  const [expanded, setExpanded] = useState(propertiesMode === "expanded");
  const [sourceEditing, setSourceEditing] = useState(false);

  useEffect(() => {
    setExpanded(propertiesMode === "expanded");
  }, [propertiesMode]);

  useEffect(() => {
    setSourceEditing(false);
  }, [chat.id]);

  const platformInfo =
    AI_PLATFORM_META[chat.platform] || AI_PLATFORM_META.other;
  const folderBreadcrumb = useMemo(
    () => getAiFolderBreadcrumb(folders, chat.folderId),
    [folders, chat.folderId],
  );
  const folderLabel =
    folderBreadcrumb.length > 0
      ? folderBreadcrumb.map((f) => f.name).join(" / ")
      : "Unfiled";

  if (propertiesMode === "hidden") {
    return null;
  }

  return (
    <section
      aria-label="Conversation properties"
      className="mb-7 rounded-xl border transition-colors"
      style={{
        backgroundColor: expanded
          ? "var(--bg-surface)"
          : "color-mix(in srgb, var(--bg-surface) 60%, transparent)",
        borderColor: "var(--border-subtle)",
      }}
    >
      {/* Collapsed Summary Strip OR Expanded AI Card Header */}
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
        className={`w-full px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 text-left cursor-pointer hover:bg-[var(--bg-surface-hover)]/60 transition-colors ${
          expanded ? "rounded-t-xl border-b" : "rounded-xl"
        }`}
        style={{
          borderColor: expanded ? "var(--border-subtle)" : undefined,
        }}
      >
        <div className="flex items-center gap-2 min-w-0">
          {expanded ? (
            <ChevronDown
              className="w-3.5 h-3.5 shrink-0"
              style={{ color: "var(--text-muted)" }}
            />
          ) : (
            <ChevronRight
              className="w-3.5 h-3.5 shrink-0"
              style={{ color: "var(--text-muted)" }}
            />
          )}
          <span
            className="w-2 h-2 rounded-full shrink-0"
            style={{ backgroundColor: platformInfo.dotColor }}
          />
          <span
            className="text-xs font-semibold truncate"
            style={{ color: "var(--text-primary)" }}
          >
            {platformInfo.label}
            {chat.model ? ` · ${chat.model}` : ""}
          </span>
        </div>

        {!expanded ? (
          <div
            className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono tabular-nums min-w-0"
            style={{ color: "var(--text-muted)" }}
          >
            {chat.chatDate && <span>{formatAiChatDate(chat.chatDate)}</span>}
            {chat.chatDate && <span aria-hidden="true">·</span>}
            <span className="truncate max-w-[140px]">{folderLabel}</span>
            <span aria-hidden="true">·</span>
            <span>
              {turnCount} {turnCount === 1 ? "turn" : "turns"}
            </span>
            {chat.tags.length > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span
                  className="truncate max-w-[180px]"
                  style={{ color: "var(--accent)" }}
                >
                  {chat.tags.slice(0, 3).map((t) => `#${t}`).join(" ")}
                  {chat.tags.length > 3 ? ` +${chat.tags.length - 3}` : ""}
                </span>
              </>
            )}
          </div>
        ) : (
          <div
            className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono tabular-nums shrink-0"
            style={{ color: "var(--text-muted)" }}
          >
            <span className="inline-flex items-center gap-1">
              <MessageSquare className="w-3 h-3 opacity-70" />
              <span>{turnCount} turns</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <Type className="w-3 h-3 opacity-70" />
              <span>{wordCount.toLocaleString()} words</span>
            </span>
            <span
              className="inline-flex items-center gap-1"
              style={{ color: hasCode ? "var(--text-secondary)" : undefined }}
            >
              <Code2 className="w-3 h-3 opacity-70" />
              <span>{hasCode ? "Code" : "No code"}</span>
            </span>
            {onOpenHighlights && highlightCount > 0 ? (
              <span
                role="button"
                tabIndex={0}
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenHighlights();
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    e.stopPropagation();
                    onOpenHighlights();
                  }
                }}
                className="inline-flex items-center gap-1 hover:underline"
                style={{ color: "var(--accent)" }}
              >
                <Highlighter className="w-3 h-3" />
                <span>{highlightCount} highlights</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1">
                <Highlighter className="w-3 h-3 opacity-70" />
                <span>{highlightCount} highlights</span>
              </span>
            )}
          </div>
        )}
      </button>

      {/* Expanded 2-Column AI Properties Grid */}
      {expanded && (
        <div
          className="p-3.5 grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-3"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Platform */}
          <div className="space-y-1 min-w-0">
            <label
              className="flex items-center gap-1.5 text-[11px] font-medium"
              style={{ color: "var(--text-muted)" }}
            >
              <Cpu className="w-3 h-3 shrink-0" />
              <span>Platform</span>
            </label>
            <select
              value={chat.platform}
              onChange={(e) =>
                onUpdateChatMeta(chat.id, {
                  platform: e.target.value as AiPlatform,
                })
              }
              className="w-full h-8 px-2.5 rounded-lg border text-xs outline-none focus:border-[var(--accent)] cursor-pointer"
              style={{
                backgroundColor: "var(--bg-canvas)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
            >
              {AI_PLATFORM_LIST.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>

          {/* Model */}
          <div className="space-y-1 min-w-0">
            <label
              className="flex items-center gap-1.5 text-[11px] font-medium"
              style={{ color: "var(--text-muted)" }}
            >
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: platformInfo.dotColor }}
              />
              <span>Model</span>
            </label>
            <input
              type="text"
              value={chat.model || ""}
              onChange={(e) =>
                onUpdateChatMeta(chat.id, { model: e.target.value })
              }
              placeholder={`e.g. ${platformInfo.label}`}
              className="w-full h-8 px-2.5 rounded-lg border text-xs outline-none focus:border-[var(--accent)]"
              style={{
                backgroundColor: "var(--bg-canvas)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
            />
          </div>

          {/* Date */}
          <div className="space-y-1 min-w-0">
            <label
              className="flex items-center gap-1.5 text-[11px] font-medium"
              style={{ color: "var(--text-muted)" }}
            >
              <Calendar className="w-3 h-3 shrink-0" />
              <span>Date</span>
            </label>
            <input
              type="date"
              value={chat.chatDate || ""}
              onChange={(e) =>
                onUpdateChatMeta(chat.id, {
                  chatDate: e.target.value || null,
                })
              }
              className="w-full h-8 px-2.5 rounded-lg border text-xs font-mono outline-none focus:border-[var(--accent)] cursor-pointer"
              style={{
                backgroundColor: "var(--bg-canvas)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
            />
          </div>

          {/* Folder */}
          <div className="space-y-1 min-w-0">
            <label
              className="flex items-center gap-1.5 text-[11px] font-medium"
              style={{ color: "var(--text-muted)" }}
            >
              <FolderOpen className="w-3 h-3 shrink-0" />
              <span>Folder</span>
            </label>
            {onRequestMoveChat ? (
              <button
                type="button"
                onClick={() => onRequestMoveChat(chat)}
                className="w-full h-8 px-2.5 rounded-lg border text-xs text-left flex items-center justify-between gap-2 hover:border-[var(--accent)] cursor-pointer transition-colors"
                style={{
                  backgroundColor: "var(--bg-canvas)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              >
                <span className="truncate">{folderLabel}</span>
                <ChevronRight
                  className="w-3.5 h-3.5 shrink-0"
                  style={{ color: "var(--text-muted)" }}
                />
              </button>
            ) : (
              <select
                value={chat.folderId || ""}
                onChange={(e) =>
                  onUpdateChatMeta(chat.id, {
                    folderId: e.target.value || null,
                  })
                }
                className="w-full h-8 px-2.5 rounded-lg border text-xs outline-none focus:border-[var(--accent)] cursor-pointer"
                style={{
                  backgroundColor: "var(--bg-canvas)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              >
                <option value="">Unfiled</option>
                {folders.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Topic */}
          <div className="space-y-1 min-w-0">
            <label
              className="flex items-center gap-1.5 text-[11px] font-medium"
              style={{ color: "var(--text-muted)" }}
            >
              <Hash className="w-3 h-3 shrink-0" />
              <span>Topic</span>
            </label>
            <input
              type="text"
              value={chat.topic || ""}
              onChange={(e) =>
                onUpdateChatMeta(chat.id, { topic: e.target.value })
              }
              placeholder="Add topic..."
              className="w-full h-8 px-2.5 rounded-lg border text-xs outline-none focus:border-[var(--accent)]"
              style={{
                backgroundColor: "var(--bg-canvas)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
            />
          </div>

          {/* Source URL */}
          <div className="space-y-1 min-w-0">
            <label
              className="flex items-center justify-between gap-2 text-[11px] font-medium"
              style={{ color: "var(--text-muted)" }}
            >
              <span className="inline-flex items-center gap-1.5">
                <Link2 className="w-3 h-3 shrink-0" />
                <span>Source</span>
              </span>
              {chat.sourceUrl && !sourceEditing && (
                <a
                  href={chat.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 hover:underline"
                  style={{ color: "var(--accent)" }}
                >
                  <span>Open</span>
                  <ExternalLink className="w-2.5 h-2.5" />
                </a>
              )}
            </label>
            {sourceEditing || !chat.sourceUrl ? (
              <input
                type="url"
                value={chat.sourceUrl || ""}
                onChange={(e) =>
                  onUpdateChatMeta(chat.id, { sourceUrl: e.target.value })
                }
                onBlur={() => setSourceEditing(false)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === "Escape") {
                    setSourceEditing(false);
                  }
                }}
                placeholder="https://..."
                autoFocus={sourceEditing}
                className="w-full h-8 px-2.5 rounded-lg border text-xs font-mono outline-none focus:border-[var(--accent)]"
                style={{
                  backgroundColor: "var(--bg-canvas)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              />
            ) : (
              <button
                type="button"
                onClick={() => setSourceEditing(true)}
                className="w-full h-8 px-2.5 rounded-lg border text-xs font-mono text-left truncate hover:border-[var(--accent)] cursor-pointer transition-colors"
                style={{
                  backgroundColor: "var(--bg-canvas)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-secondary)",
                }}
                title={chat.sourceUrl}
              >
                {chat.sourceUrl}
              </button>
            )}
          </div>

          {/* Tags Combobox (spans full 2 columns for breathing room) */}
          <div className="space-y-1 min-w-0 sm:col-span-2">
            <label
              className="flex items-center gap-1.5 text-[11px] font-medium"
              style={{ color: "var(--text-muted)" }}
            >
              <Tag className="w-3 h-3 shrink-0" />
              <span>Tags</span>
            </label>
            <TagCombobox
              tags={chat.tags || []}
              allVaultTags={allVaultTags}
              onChange={(nextTags) =>
                onUpdateChatMeta(chat.id, { tags: nextTags })
              }
            />
          </div>
        </div>
      )}
    </section>
  );
};
