import React, { useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  BookOpen,
  Calendar,
  CheckSquare,
  ExternalLink,
  FileText,
  Globe,
  GripVertical,
  MoreVertical,
  Play,
  Square,
} from "lucide-react";
import type { BookNoteLink, ListCollection, ListItem } from "../../types";
import { formatCompactDayHeading } from "../../utils/date";
import { formatUrlDisplayLabel, normalizeExternalUrl, openExternalUrlSafely } from "../../utils/listBookLinks";
import { useListItemCover } from "../../utils/listItemCovers";
import { parseYouTubeCourseUrl } from "../../utils/youtube";
import { KansoCalendarPanel } from "../ui/KansoDatePicker";

const BANNER_PALETTES = [
  { bg: "linear-gradient(135deg, rgba(99,102,241,0.16), rgba(168,85,247,0.12))", fg: "#6366f1" },
  { bg: "linear-gradient(135deg, rgba(14,165,233,0.16), rgba(56,189,248,0.10))", fg: "#0284c7" },
  { bg: "linear-gradient(135deg, rgba(16,185,129,0.16), rgba(52,211,153,0.10))", fg: "#059669" },
  { bg: "linear-gradient(135deg, rgba(245,158,11,0.18), rgba(251,191,36,0.10))", fg: "#d97706" },
  { bg: "linear-gradient(135deg, rgba(244,63,94,0.15), rgba(251,113,133,0.10))", fg: "#e11d48" },
  { bg: "linear-gradient(135deg, rgba(139,92,246,0.16), rgba(99,102,241,0.10))", fg: "#7c3aed" },
  { bg: "linear-gradient(135deg, rgba(20,184,166,0.16), rgba(45,212,191,0.10))", fg: "#0d9488" },
  { bg: "linear-gradient(135deg, rgba(234,88,12,0.15), rgba(249,115,22,0.10))", fg: "#ea580c" },
];

export function getDeterministicBannerPalette(id: string) {
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = (hash * 31 + id.charCodeAt(i)) | 0;
  }
  const idx = Math.abs(hash) % BANNER_PALETTES.length;
  return BANNER_PALETTES[idx];
}

export interface ItemCardStatusMeta {
  label: string;
  chipLabel: string;
  color: string;
  icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>;
}

export interface ListsItemVisibility {
  checkbox: boolean;
  dragHandle: boolean;
  status: boolean;
  subtitle: boolean;
  dueDate: boolean;
  tags: boolean;
  link: boolean;
  cover: boolean;
  resourceBadge: boolean;
  hideGridFooter: boolean;
}

export const DEFAULT_LISTS_ITEM_VISIBILITY: ListsItemVisibility = {
  checkbox: true,
  dragHandle: true,
  status: true,
  subtitle: true,
  dueDate: true,
  tags: true,
  link: true,
  cover: true,
  resourceBadge: true,
  hideGridFooter: false,
};

interface CommonItemHandlersProps {
  item: ListItem;
  itemList?: ListCollection;
  todayKey: string;
  isCustomSort: boolean;
  isDragging: boolean;
  isDropTarget: boolean;
  dropPosition?: "before" | "after";
  isSingleCol: boolean;
  isSelectedForEdit: boolean;
  isKeyboardFocused?: boolean;
  isChecked: boolean;
  selectionActive: boolean;
  visibility?: ListsItemVisibility;
  resumeLabel: string | null;
  bookLink: BookNoteLink | null;
  linkedBookTitle?: string | null;
  statusMeta: ItemCardStatusMeta;
  renderStatusButton: () => React.ReactNode;
  dragHandle: React.ReactNode;
  dragBindings: Record<string, unknown>;
  onOpenInspector: () => void;
  onOpenTab: (activate?: boolean) => void;
  onToggleSelection: () => void;
  onOpenContextMenu: (e: React.MouseEvent) => void;
  onPlayYouTube: () => void;
  onJumpToBook?: (bookLink: BookNoteLink) => void;
  onInlineUpdateTitle?: (nextTitle: string) => void;
  onInlineUpdateDueDate?: (nextDateKey: string) => void;
}

export const StackedListRow: React.FC<CommonItemHandlersProps> = ({
  item,
  itemList,
  todayKey,
  isCustomSort,
  isDragging,
  isDropTarget,
  dropPosition,
  isSelectedForEdit,
  isKeyboardFocused = false,
  isChecked,
  visibility = DEFAULT_LISTS_ITEM_VISIBILITY,
  resumeLabel,
  renderStatusButton,
  dragHandle,
  dragBindings,
  onOpenInspector,
  onOpenTab,
  onToggleSelection,
  onOpenContextMenu,
  onPlayYouTube,
  onInlineUpdateTitle,
  onInlineUpdateDueDate,
}) => {
  const isResourceItem = itemList?.listType === "resources";
  const { src } = useListItemCover(item);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(item.title);
  const [duePopoverOpen, setDuePopoverOpen] = useState(false);
  const titleInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!editingTitle) {
      setTitleDraft(item.title);
    }
  }, [item.title, editingTitle]);

  useEffect(() => {
    if (editingTitle) {
      requestAnimationFrame(() => {
        titleInputRef.current?.focus();
        titleInputRef.current?.select();
      });
    }
  }, [editingTitle]);

  useEffect(() => {
    if (!duePopoverOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setDuePopoverOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [duePopoverOpen]);

  const ytCourseInfo = item.url ? parseYouTubeCourseUrl(item.url) : null;
  const effectiveCoverSrc =
    src && failedSrc !== src
      ? src
      : ytCourseInfo?.thumbnailUrl && failedSrc !== ytCourseInfo.thumbnailUrl
        ? ytCourseInfo.thumbnailUrl
        : null;
  const palette = getDeterministicBannerPalette(item.id);

  const isDone = item.status === "done";
  const dueKey = item.scheduledAt ? item.scheduledAt.slice(0, 10) : "";
  const isOverdue =
    Boolean(dueKey) &&
    dueKey < todayKey &&
    item.status !== "done" &&
    item.status !== "dropped";
  const dueLabel = dueKey ? formatCompactDayHeading(dueKey) : null;

  const commitTitleEdit = () => {
    const trimmed = titleDraft.trim();
    setEditingTitle(false);
    if (trimmed && trimmed !== item.title && onInlineUpdateTitle) {
      onInlineUpdateTitle(trimmed);
    } else {
      setTitleDraft(item.title);
    }
  };

  return (
    <div
      {...(dragBindings as React.HTMLAttributes<HTMLDivElement>)}
      onClick={(e) => {
        if (editingTitle || duePopoverOpen) return;
        if (e.ctrlKey || e.metaKey) {
          e.preventDefault();
          e.stopPropagation();
          onOpenTab(false);
          return;
        }
        onOpenInspector();
      }}
      onDoubleClick={(e) => {
        if (editingTitle) return;
        e.stopPropagation();
        onOpenTab(true);
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        onOpenContextMenu(e);
      }}
      style={{
        backgroundColor: isChecked
          ? "var(--accent-soft)"
          : isSelectedForEdit
            ? "var(--bg-surface-subtle)"
            : "var(--bg-surface)",
        borderColor:
          isDropTarget || isChecked || isSelectedForEdit || isKeyboardFocused
            ? "var(--accent)"
            : "var(--border-subtle)",
      }}
      className={`group relative flex items-center gap-2.5 sm:gap-3 rounded-xl border px-3 py-2.5 min-h-[58px] cursor-pointer transition-all duration-150 hover:border-[var(--border-strong)] ${
        isCustomSort ? "cursor-grab active:cursor-grabbing" : ""
      } ${
        isDragging ? "opacity-45 scale-[0.99]" : isDone ? "opacity-65" : ""
      } ${isKeyboardFocused ? "ring-2 ring-[var(--accent)]/45" : ""}`}
    >
      {isDropTarget && (
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-x-3 h-[3px] rounded-full bg-[var(--accent)] shadow-[0_0_8px_var(--accent)] z-20 ${
            dropPosition === "before" ? "-top-1.5" : "-bottom-1.5"
          }`}
        />
      )}

      {/* Checkbox + Drag Handle */}
      {(visibility.checkbox || (visibility.dragHandle && dragHandle)) && (
        <div className="flex items-center gap-1 shrink-0">
          {visibility.dragHandle ? dragHandle : null}
          {visibility.checkbox && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleSelection();
              }}
              aria-label={isChecked ? "Deselect item" : "Select item"}
              className={`h-8 w-8 sm:h-7 sm:w-7 flex items-center justify-center rounded-lg transition-opacity cursor-pointer ${
                isChecked
                  ? "opacity-100"
                  : "opacity-65 sm:opacity-50 group-hover:opacity-100"
              }`}
              style={{
                color: isChecked ? "var(--accent)" : "var(--text-muted)",
              }}
            >
              {isChecked ? (
                <CheckSquare className="w-4 h-4" />
              ) : (
                <Square className="w-4 h-4" />
              )}
            </button>
          )}
        </div>
      )}

      {/* Left Thumbnail Box */}
      {visibility.cover &&
        (ytCourseInfo ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onPlayYouTube();
            }}
            title={resumeLabel ? `Resume course (${resumeLabel})` : "Play course"}
            className="relative w-12 h-9 sm:w-14 sm:h-10 rounded-lg overflow-hidden border shrink-0 group/thumb cursor-pointer"
            style={{
              background: palette.bg,
              borderColor: "var(--border-subtle)",
            }}
          >
            {effectiveCoverSrc ? (
              <img
                src={effectiveCoverSrc}
                alt={item.title}
                referrerPolicy="no-referrer"
                loading="lazy"
                onError={() => setFailedSrc(effectiveCoverSrc)}
                className={`w-full h-full object-cover ${
                  isDone ? "opacity-60 grayscale-[50%]" : ""
                }`}
              />
            ) : null}
            <span className="absolute inset-0 bg-black/35 flex items-center justify-center">
              <Play className="w-3.5 h-3.5 text-white fill-white" />
            </span>
          </button>
        ) : (
          <div
            className="w-10 h-10 sm:w-11 sm:h-11 rounded-lg overflow-hidden border shrink-0 flex items-center justify-center"
            style={{
              background: effectiveCoverSrc ? "var(--bg-surface-subtle)" : palette.bg,
              borderColor: "var(--border-subtle)",
            }}
          >
            {effectiveCoverSrc ? (
              <img
                src={effectiveCoverSrc}
                alt=""
                referrerPolicy="no-referrer"
                loading="lazy"
                onError={() => setFailedSrc(effectiveCoverSrc)}
                className={`w-full h-full object-cover ${
                  isDone ? "opacity-60 grayscale-[50%]" : ""
                }`}
              />
            ) : (
              <FileText
                className="w-4 h-4 opacity-55"
                style={{ color: palette.fg }}
              />
            )}
          </div>
        ))}

      {/* Status Icon + Popover (hidden in Resources lists) */}
      {visibility.status && !isResourceItem && renderStatusButton()}

      {/* Title (Double-click to inline edit; calm view: no clutter) */}
      <div className="flex-1 min-w-0">
        {editingTitle ? (
          <input
            ref={titleInputRef}
            type="text"
            value={titleDraft}
            onClick={(e) => e.stopPropagation()}
            onChange={(e) => setTitleDraft(e.target.value)}
            onBlur={commitTitleEdit}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === "Enter") {
                e.preventDefault();
                commitTitleEdit();
              } else if (e.key === "Escape") {
                e.preventDefault();
                setTitleDraft(item.title);
                setEditingTitle(false);
              }
            }}
            className="w-full h-8 px-2 rounded-md border text-sm font-medium outline-none"
            style={{
              backgroundColor: "var(--bg-canvas)",
              borderColor: "var(--accent)",
              color: "var(--text-primary)",
            }}
          />
        ) : (
          <div className="flex items-center gap-2 min-w-0">
            <span
              onDoubleClick={(e) => {
                if (!onInlineUpdateTitle) return;
                e.stopPropagation();
                setEditingTitle(true);
              }}
              title={`${item.title} (Double-click title to rename)`}
              className={`text-sm font-medium leading-snug truncate ${
                isDone ? "line-through" : ""
              }`}
              style={{ color: "var(--text-primary)" }}
            >
              {item.title}
            </span>
            {visibility.link && ytCourseInfo && resumeLabel && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onPlayYouTube();
                }}
                className="hidden md:inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-mono tabular-nums shrink-0 cursor-pointer hover:opacity-90"
                style={{
                  backgroundColor: "var(--accent-soft)",
                  color: "var(--accent)",
                }}
              >
                <Play className="w-2.5 h-2.5 fill-current" />
                <span>{resumeLabel}</span>
              </button>
            )}
            {visibility.resourceBadge &&
              isResourceItem &&
              item.resourceType?.trim() && (
                <span
                  className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-medium shrink-0"
                  style={{
                    backgroundColor: "var(--bg-surface-subtle)",
                    color: "var(--text-secondary)",
                  }}
                >
                  {item.resourceType.trim()}
                </span>
              )}
          </div>
        )}
      </div>

      {/* Right Controls: Soft-tinted Clickable Due Date Badge + Always-Accessible Open Button */}
      <div className="flex items-center gap-1.5 shrink-0">
        {visibility.dueDate && (
          <div className="relative">
            {dueLabel ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setDuePopoverOpen((o) => !o);
                }}
                title="Click to edit due date"
                className="h-7 px-2 rounded-lg text-[11px] font-mono tabular-nums inline-flex items-center gap-1 transition-colors hover:brightness-95 cursor-pointer"
                style={{
                  backgroundColor: isOverdue
                    ? "color-mix(in srgb, var(--danger) 12%, transparent)"
                    : "var(--bg-surface-subtle)",
                  color: isOverdue ? "var(--danger)" : "var(--text-secondary)",
                }}
              >
                <Calendar className="w-3 h-3 shrink-0 opacity-75" />
                <span>{dueLabel}</span>
              </button>
            ) : onInlineUpdateDueDate ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setDuePopoverOpen((o) => !o);
                }}
                title="Set due date"
                aria-label="Set due date"
                className={`h-7 px-2 rounded-lg text-[11px] font-medium inline-flex items-center gap-1 transition-opacity cursor-pointer hover:bg-[var(--bg-surface-hover)] ${
                  duePopoverOpen
                    ? "opacity-100"
                    : "opacity-0 group-hover:opacity-100 focus:opacity-100"
                }`}
                style={{ color: "var(--text-muted)" }}
              >
                <Calendar className="w-3 h-3 shrink-0" />
                <span className="hidden sm:inline">Due</span>
              </button>
            ) : null}

            {duePopoverOpen && onInlineUpdateDueDate && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={(e) => {
                    e.stopPropagation();
                    setDuePopoverOpen(false);
                  }}
                />
                <div
                  role="dialog"
                  aria-label="Set due date"
                  onClick={(e) => e.stopPropagation()}
                  className="absolute right-0 top-full mt-1.5 z-50 w-[280px] sm:w-[296px] p-3 rounded-xl border"
                  style={{
                    backgroundColor: "var(--bg-elevated)",
                    borderColor: "var(--border-strong)",
                    boxShadow: "var(--shadow-popover)",
                  }}
                >
                  <KansoCalendarPanel
                    value={dueKey}
                    compact
                    onSelectDate={(nextKey) => {
                      onInlineUpdateDueDate(nextKey ?? "");
                      setDuePopoverOpen(false);
                    }}
                  />
                </div>
              </>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onOpenTab(true);
          }}
          title="Open in tab"
          aria-label="Open item in tab"
          className="h-9 w-9 sm:h-7 sm:w-7 flex items-center justify-center rounded-lg border transition-colors hover:bg-[var(--bg-surface-hover)] hover:border-[var(--border-strong)] cursor-pointer"
          style={{
            backgroundColor: "var(--bg-canvas)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-secondary)",
          }}
        >
          <ArrowUpRight className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onOpenContextMenu(e);
          }}
          title="More actions"
          aria-label="Item actions"
          className="h-9 w-8 sm:h-7 sm:w-7 flex items-center justify-center rounded-lg transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer sm:opacity-60 sm:group-hover:opacity-100"
          style={{ color: "var(--text-muted)" }}
        >
          <MoreVertical className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};

export const GridListCard: React.FC<CommonItemHandlersProps> = ({
  item,
  itemList,
  todayKey,
  isCustomSort,
  isDragging,
  isDropTarget,
  dropPosition,
  isSingleCol,
  isSelectedForEdit,
  isChecked,
  selectionActive,
  visibility = DEFAULT_LISTS_ITEM_VISIBILITY,
  resumeLabel,
  bookLink,
  linkedBookTitle,
  statusMeta,
  renderStatusButton,
  dragHandle,
  dragBindings,
  onOpenInspector,
  onOpenTab,
  onToggleSelection,
  onOpenContextMenu,
  onPlayYouTube,
  onJumpToBook,
}) => {
  const isResourceItem = itemList?.listType === "resources";
  const { src } = useListItemCover(item);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const ytCourseInfo = item.url ? parseYouTubeCourseUrl(item.url) : null;
  const validUrl = item.url ? normalizeExternalUrl(item.url) : "";
  const isDone = item.status === "done";
  const palette = getDeterministicBannerPalette(item.id);

  const showYouTubeCover = Boolean(ytCourseInfo) && !item.coverUrl;
  const showImageCover =
    (!ytCourseInfo || Boolean(item.coverUrl)) && Boolean(src && failedSrc !== src);

  const dueKey = item.scheduledAt ? item.scheduledAt.slice(0, 10) : "";
  const isOverdue =
    Boolean(dueKey) &&
    dueKey < todayKey &&
    item.status !== "done" &&
    item.status !== "dropped";
  const dueLabel = dueKey ? formatCompactDayHeading(dueKey) : null;

  const showResourceBadge =
    visibility.resourceBadge && isResourceItem && Boolean(item.resourceType?.trim());
  const showDueDate = visibility.dueDate && Boolean(dueLabel);
  const showTags = visibility.tags && Boolean(item.tags && item.tags.length > 0);
  const showExternalLink = visibility.link && Boolean(validUrl && !ytCourseInfo);
  const showBookLink =
    visibility.link && Boolean(bookLink && linkedBookTitle && onJumpToBook);
  const showFooter =
    !visibility.hideGridFooter &&
    (showResourceBadge ||
      showDueDate ||
      showTags ||
      showExternalLink ||
      showBookLink);

  return (
    <div
      {...(dragBindings as React.HTMLAttributes<HTMLDivElement>)}
      onClick={(e) => {
        if (e.ctrlKey || e.metaKey) {
          e.preventDefault();
          e.stopPropagation();
          onOpenTab(false);
          return;
        }
        onOpenInspector();
      }}
      onDoubleClick={(e) => {
        if (selectionActive) return;
        e.stopPropagation();
        onOpenTab(true);
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        onOpenContextMenu(e);
      }}
      style={{
        backgroundColor: isChecked
          ? "var(--accent-soft)"
          : isSelectedForEdit
            ? "var(--bg-surface-subtle)"
            : "var(--bg-surface)",
        borderColor:
          isDropTarget || isChecked || isSelectedForEdit
            ? "var(--accent)"
            : "var(--border-subtle)",
      }}
      className={`group relative rounded-2xl border overflow-hidden cursor-pointer transition-all duration-150 hover:border-[var(--border-strong)] flex flex-col ${
        isCustomSort ? "cursor-grab active:cursor-grabbing" : ""
      } ${
        isDragging ? "opacity-45 scale-[0.98]" : isDone ? "opacity-65" : ""
      } ${isDropTarget ? "ring-1 ring-[var(--accent)]/60" : ""}`}
    >
      {isDropTarget && (
        <div
          aria-hidden="true"
          className={
            isSingleCol
              ? `pointer-events-none absolute inset-x-2 h-[3px] rounded-full bg-[var(--accent)] shadow-[0_0_8px_var(--accent)] z-20 ${
                  dropPosition === "before" ? "top-0" : "bottom-0"
                }`
              : `pointer-events-none absolute top-2 bottom-2 w-[3px] rounded-full bg-[var(--accent)] shadow-[0_0_8px_var(--accent)] z-20 ${
                  dropPosition === "before" ? "left-0" : "right-0"
                }`
          }
        />
      )}

      {/* Uniform 16:9 Top Banner (Real Cover / YouTube Resume Card / Deterministic Soft Tinted Box) */}
      {visibility.cover && (
        <div
          className="relative aspect-video w-full overflow-hidden border-b shrink-0"
          style={{
            background: showImageCover || showYouTubeCover ? "var(--bg-surface-subtle)" : palette.bg,
            borderColor: "var(--border-subtle)",
          }}
        >
          {showYouTubeCover && ytCourseInfo ? (
            <div
              onClick={(e) => {
                e.stopPropagation();
                onPlayYouTube();
              }}
              className="w-full h-full relative group/thumb cursor-pointer"
            >
              {ytCourseInfo.thumbnailUrl && failedSrc !== ytCourseInfo.thumbnailUrl ? (
                <img
                  src={ytCourseInfo.thumbnailUrl}
                  alt={item.title}
                  referrerPolicy="no-referrer"
                  onError={() => setFailedSrc(ytCourseInfo.thumbnailUrl)}
                  className={`w-full h-full object-cover transition-transform duration-200 group-hover/thumb:scale-[1.03] ${
                    isDone ? "opacity-60 grayscale-[55%]" : ""
                  }`}
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center">
                  <Play className="w-7 h-7" style={{ color: "var(--accent)" }} />
                </div>
              )}
              {visibility.link && (
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent flex items-end justify-between p-3">
                  <span
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold shadow-sm"
                    style={{
                      backgroundColor: "var(--accent)",
                      color: "var(--accent-fg)",
                    }}
                  >
                    <Play className="w-3 h-3 fill-current" />
                    <span>{resumeLabel ? "Resume" : "Play Course"}</span>
                  </span>
                  {resumeLabel && (
                    <span className="px-2 py-0.5 rounded-md bg-black/75 text-white text-[11px] font-mono tabular-nums">
                      {resumeLabel}
                    </span>
                  )}
                </div>
              )}
            </div>
          ) : showImageCover && src ? (
            <img
              src={src}
              alt={item.title}
              referrerPolicy="no-referrer"
              loading="lazy"
              onError={() => setFailedSrc(src)}
              className={`w-full h-full object-cover transition-transform duration-200 group-hover:scale-[1.02] ${
                isDone ? "opacity-60 grayscale-[55%]" : ""
              }`}
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center">
              <span
                className="text-[11px] font-semibold uppercase tracking-widest opacity-40 select-none"
                style={{ color: palette.fg }}
              >
                {isResourceItem
                  ? item.resourceType?.trim() || "Resource"
                  : statusMeta.chipLabel}
              </span>
            </div>
          )}

          {/* Hover Actions Overlay (Checkbox top-left, Open + Menu top-right) */}
          {visibility.checkbox && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleSelection();
              }}
              aria-label={isChecked ? "Deselect item" : "Select item"}
              className={`absolute top-2.5 left-2.5 z-10 h-7 w-7 rounded-lg border flex items-center justify-center backdrop-blur-sm transition-opacity cursor-pointer ${
                isChecked || selectionActive
                  ? "opacity-100"
                  : "opacity-100 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100"
              }`}
              style={{
                backgroundColor: isChecked
                  ? "var(--accent)"
                  : "color-mix(in srgb, var(--bg-elevated) 88%, transparent)",
                borderColor: isChecked ? "var(--accent)" : "var(--border-subtle)",
                color: isChecked ? "var(--accent-fg)" : "var(--text-primary)",
              }}
            >
              {isChecked ? (
                <CheckSquare className="w-3.5 h-3.5" />
              ) : (
                <Square className="w-3.5 h-3.5" />
              )}
            </button>
          )}

          <div
            className="absolute top-2.5 right-2.5 z-10 flex items-center gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 focus-within:opacity-100 transition-opacity"
          >
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onOpenTab(true);
              }}
              title="Open in tab"
              aria-label="Open in tab"
              className="h-7 w-7 rounded-lg border flex items-center justify-center backdrop-blur-sm cursor-pointer hover:border-[var(--border-strong)]"
              style={{
                backgroundColor:
                  "color-mix(in srgb, var(--bg-elevated) 88%, transparent)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
            >
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onOpenContextMenu(e);
              }}
              title="Item actions"
              aria-label="Item actions"
              className="h-7 w-7 rounded-lg border flex items-center justify-center backdrop-blur-sm cursor-pointer hover:border-[var(--border-strong)]"
              style={{
                backgroundColor:
                  "color-mix(in srgb, var(--bg-elevated) 88%, transparent)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
            >
              <MoreVertical className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Card Content */}
      <div className="p-3.5 flex-1 flex flex-col justify-between gap-3">
        <div className="flex items-start gap-2 min-w-0">
          {visibility.dragHandle ? dragHandle : null}
          {visibility.status && !isResourceItem && renderStatusButton()}
          <div className="flex-1 min-w-0 pt-0.5">
            <div
              title={item.title}
              className={`text-sm font-semibold leading-snug line-clamp-2 ${
                isDone ? "line-through" : ""
              }`}
              style={{ color: "var(--text-primary)" }}
            >
              {item.title}
            </div>
            {visibility.subtitle && item.subtitle && (
              <div
                className="text-xs line-clamp-1 mt-0.5"
                style={{ color: "var(--text-muted)" }}
              >
                {item.subtitle}
              </div>
            )}
          </div>

          {!visibility.cover && (
            <div className="flex items-center gap-0.5 shrink-0">
              {visibility.checkbox && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleSelection();
                  }}
                  aria-label={isChecked ? "Deselect item" : "Select item"}
                  className={`h-6 w-6 rounded-md flex items-center justify-center hover:bg-[var(--bg-surface-hover)] transition-opacity cursor-pointer ${
                    isChecked || selectionActive
                      ? "opacity-100"
                      : "opacity-100 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100"
                  }`}
                  style={{
                    color: isChecked ? "var(--accent)" : "var(--text-muted)",
                  }}
                >
                  {isChecked ? (
                    <CheckSquare className="w-3.5 h-3.5" />
                  ) : (
                    <Square className="w-3.5 h-3.5" />
                  )}
                </button>
              )}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenTab(true);
                }}
                title="Open in tab"
                aria-label="Open in tab"
                className="h-6 w-6 rounded-md flex items-center justify-center hover:bg-[var(--bg-surface-hover)] sm:opacity-0 sm:group-hover:opacity-100 transition-opacity cursor-pointer"
                style={{ color: "var(--text-muted)" }}
              >
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenContextMenu(e);
                }}
                title="Item actions"
                aria-label="Item actions"
                className="h-6 w-6 rounded-md flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                style={{ color: "var(--text-muted)" }}
              >
                <MoreVertical className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Footer Metadata Bar */}
        {showFooter && (
          <div
            className="pt-2.5 border-t flex flex-wrap items-center justify-between gap-1.5 text-[11px]"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
              {showResourceBadge && (
                <span
                  className="px-1.5 py-0.5 rounded-md font-medium"
                  style={{
                    backgroundColor: "var(--bg-surface-subtle)",
                    color: "var(--text-secondary)",
                  }}
                >
                  {item.resourceType!.trim()}
                </span>
              )}
              {showDueDate && dueLabel && (
                <span
                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md font-mono tabular-nums"
                  style={{
                    backgroundColor: isOverdue
                      ? "color-mix(in srgb, var(--danger) 12%, transparent)"
                      : "var(--bg-surface-subtle)",
                    color: isOverdue ? "var(--danger)" : "var(--text-secondary)",
                  }}
                >
                  <Calendar className="w-2.5 h-2.5 shrink-0 opacity-75" />
                  <span>{dueLabel}</span>
                </span>
              )}
              {showTags &&
                (item.tags || []).slice(0, 2).map((tag) => (
                  <span
                    key={tag}
                    className="px-1.5 py-0.5 rounded-md font-mono"
                    style={{
                      backgroundColor: "var(--accent-soft)",
                      color: "var(--accent)",
                    }}
                  >
                    #{tag}
                  </span>
                ))}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {showExternalLink && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    openExternalUrlSafely(item.url!);
                  }}
                  title={`Open ${validUrl}`}
                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md hover:bg-[var(--bg-surface-hover)] cursor-pointer max-w-[130px]"
                  style={{ color: "var(--text-muted)" }}
                >
                  <Globe className="w-3 h-3 shrink-0" />
                  <span className="truncate">{formatUrlDisplayLabel(item.url!)}</span>
                  <ExternalLink className="w-2.5 h-2.5 shrink-0 opacity-60" />
                </button>
              )}
              {showBookLink && bookLink && linkedBookTitle && onJumpToBook && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onJumpToBook(bookLink);
                  }}
                  title={`Open "${linkedBookTitle}" in Library`}
                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md cursor-pointer max-w-[130px]"
                  style={{
                    backgroundColor: "var(--accent-soft)",
                    color: "var(--accent)",
                  }}
                >
                  <BookOpen className="w-3 h-3 shrink-0" />
                  <span className="truncate">{linkedBookTitle}</span>
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export const KanbanListCard: React.FC<CommonItemHandlersProps> = ({
  item,
  itemList,
  todayKey,
  isCustomSort,
  isDragging,
  isDropTarget,
  dropPosition,
  isSelectedForEdit,
  isChecked,
  selectionActive,
  visibility = DEFAULT_LISTS_ITEM_VISIBILITY,
  resumeLabel,
  bookLink,
  linkedBookTitle,
  renderStatusButton,
  dragHandle,
  dragBindings,
  onOpenInspector,
  onOpenTab,
  onToggleSelection,
  onOpenContextMenu,
  onPlayYouTube,
  onJumpToBook,
}) => {
  const isResourceItem = itemList?.listType === "resources";
  const ytCourseInfo = item.url ? parseYouTubeCourseUrl(item.url) : null;
  const validUrl = item.url ? normalizeExternalUrl(item.url) : "";
  const isDone = item.status === "done";
  const dueKey = item.scheduledAt ? item.scheduledAt.slice(0, 10) : "";
  const isOverdue =
    Boolean(dueKey) &&
    dueKey < todayKey &&
    item.status !== "done" &&
    item.status !== "dropped";
  const dueLabel = dueKey ? formatCompactDayHeading(dueKey) : null;

  const showDueDate = visibility.dueDate && Boolean(dueLabel);
  const showTags = visibility.tags && Boolean(item.tags && item.tags.length > 0);
  const showExternalLink = visibility.link && Boolean(validUrl);
  const showBookLink =
    visibility.link && Boolean(bookLink && linkedBookTitle && onJumpToBook);
  const hasFooter = showDueDate || showTags || showExternalLink || showBookLink;

  return (
    <div
      {...(dragBindings as React.HTMLAttributes<HTMLDivElement>)}
      onClick={(e) => {
        if (e.ctrlKey || e.metaKey) {
          e.preventDefault();
          e.stopPropagation();
          onOpenTab(false);
          return;
        }
        onOpenInspector();
      }}
      onDoubleClick={(e) => {
        if (selectionActive) return;
        e.stopPropagation();
        onOpenTab(true);
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        onOpenContextMenu(e);
      }}
      style={{
        backgroundColor: isChecked
          ? "var(--accent-soft)"
          : isSelectedForEdit
            ? "var(--bg-surface-subtle)"
            : "var(--bg-surface)",
        borderColor:
          isDropTarget || isChecked || isSelectedForEdit
            ? "var(--accent)"
            : "var(--border-subtle)",
      }}
      className={`group relative rounded-xl border p-3 cursor-pointer transition-all duration-150 hover:border-[var(--border-strong)] flex flex-col gap-2 ${
        isCustomSort ? "cursor-grab active:cursor-grabbing" : ""
      } ${
        isDragging ? "opacity-45 scale-[0.98]" : isDone ? "opacity-60" : ""
      }`}
    >
      {isDropTarget && (
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-x-2 h-[3px] rounded-full bg-[var(--accent)] shadow-[0_0_8px_var(--accent)] z-20 ${
            dropPosition === "before" ? "-top-1.5" : "-bottom-1.5"
          }`}
        />
      )}

      {/* Compact Row 1: Header (Drag + Status + Hover Checkbox / Open / Menu) */}
      <div className="flex items-center justify-between gap-1.5">
        <div className="flex items-center gap-1 min-w-0">
          {visibility.dragHandle ? dragHandle : null}
          {visibility.status && !isResourceItem && renderStatusButton()}
          {visibility.resourceBadge &&
            isResourceItem &&
            item.resourceType?.trim() && (
              <span
                className="px-1.5 py-0.5 rounded-md text-[10px] font-medium truncate"
                style={{
                  backgroundColor: "var(--bg-surface-subtle)",
                  color: "var(--text-secondary)",
                }}
              >
                {item.resourceType.trim()}
              </span>
            )}
        </div>

        <div className="flex items-center gap-1">
          {visibility.checkbox && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleSelection();
              }}
              aria-label={isChecked ? "Deselect item" : "Select item"}
              className={`h-6 w-6 flex items-center justify-center rounded-md hover:bg-[var(--bg-surface-hover)] transition-opacity cursor-pointer ${
                isChecked || selectionActive
                  ? "opacity-100"
                  : "opacity-100 sm:opacity-0 sm:group-hover:opacity-100"
              }`}
              style={{
                color: isChecked ? "var(--accent)" : "var(--text-muted)",
              }}
            >
              {isChecked ? (
                <CheckSquare className="w-3.5 h-3.5" />
              ) : (
                <Square className="w-3.5 h-3.5" />
              )}
            </button>
          )}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenTab(true);
            }}
            title="Open in tab"
            aria-label="Open in tab"
            className="h-6 w-6 flex items-center justify-center rounded-md hover:bg-[var(--bg-surface-hover)] sm:opacity-0 sm:group-hover:opacity-100 transition-opacity cursor-pointer"
            style={{ color: "var(--text-muted)" }}
          >
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenContextMenu(e);
            }}
            aria-label="Item actions"
            className="h-6 w-6 flex items-center justify-center rounded-md hover:bg-[var(--bg-surface-hover)] cursor-pointer"
            style={{ color: "var(--text-muted)" }}
          >
            <MoreVertical className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Compact Row 2: Title + Optional 1-line Subtitle */}
      <div className="min-w-0 space-y-0.5">
        <div
          title={item.title}
          className={`text-sm font-semibold leading-snug line-clamp-2 ${
            isDone ? "line-through" : ""
          }`}
          style={{ color: "var(--text-primary)" }}
        >
          {item.title}
        </div>
        {visibility.subtitle && item.subtitle && (
          <div
            className="text-xs line-clamp-1"
            style={{ color: "var(--text-muted)" }}
          >
            {item.subtitle}
          </div>
        )}
      </div>

      {/* Compact Row 3: Tidy Footer Metadata */}
      {hasFooter && (
        <div
          className="pt-2 border-t flex flex-wrap items-center justify-between gap-1.5 text-[11px]"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div className="flex flex-wrap items-center gap-1 min-w-0">
            {showDueDate && dueLabel && (
              <span
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md font-mono tabular-nums"
                style={{
                  backgroundColor: isOverdue
                    ? "color-mix(in srgb, var(--danger) 12%, transparent)"
                    : "var(--bg-surface-subtle)",
                  color: isOverdue ? "var(--danger)" : "var(--text-secondary)",
                }}
              >
                <Calendar className="w-2.5 h-2.5 shrink-0 opacity-75" />
                <span>{dueLabel}</span>
              </span>
            )}
            {showTags &&
              (item.tags || []).slice(0, 2).map((tag) => (
                <span
                  key={tag}
                  className="px-1.5 py-0.5 rounded-md font-mono"
                  style={{
                    backgroundColor: "var(--accent-soft)",
                    color: "var(--accent)",
                  }}
                >
                  #{tag}
                </span>
              ))}
          </div>

          {showExternalLink && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                if (ytCourseInfo) onPlayYouTube();
                else openExternalUrlSafely(item.url!);
              }}
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md hover:bg-[var(--bg-surface-hover)] cursor-pointer max-w-[125px]"
              style={{
                backgroundColor: ytCourseInfo ? "var(--accent-soft)" : "transparent",
                color: ytCourseInfo ? "var(--accent)" : "var(--text-muted)",
              }}
            >
              {ytCourseInfo ? (
                <Play className="w-2.5 h-2.5 fill-current shrink-0" />
              ) : (
                <Globe className="w-3 h-3 shrink-0" />
              )}
              <span className="truncate">
                {ytCourseInfo
                  ? resumeLabel || "Play"
                  : formatUrlDisplayLabel(item.url!)}
              </span>
            </button>
          )}

          {showBookLink && bookLink && linkedBookTitle && onJumpToBook && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onJumpToBook(bookLink);
              }}
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md cursor-pointer max-w-[125px]"
              style={{
                backgroundColor: "var(--accent-soft)",
                color: "var(--accent)",
              }}
            >
              <BookOpen className="w-3 h-3 shrink-0" />
              <span className="truncate">{linkedBookTitle}</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};
