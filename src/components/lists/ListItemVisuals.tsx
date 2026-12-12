import React, { useEffect, useRef, useState } from "react";
import {
  BookOpen,
  Calendar,
  CheckSquare,
  ExternalLink,
  FileText,
  Globe,
  MoreVertical,
  Play,
  Square,
} from "lucide-react";
import type { BookNoteLink, ListCollection, ListItem } from "../../types";
import { formatCompactDayHeading } from "../../utils/date";
import {
  formatUrlDisplayLabel,
  normalizeExternalUrl,
  openExternalUrlSafely,
} from "../../utils/listBookLinks";
import { useListItemCover } from "../../utils/listItemCovers";
import { parseYouTubeCourseUrl } from "../../utils/youtube";
import { KansoCalendarPanel } from "../ui/KansoDatePicker";
import type { ListsCardStyle } from "./ListsCardStylePicker";

export type { ListsCardStyle } from "./ListsCardStylePicker";

const BANNER_PALETTES = [
  {
    bg: "linear-gradient(135deg, rgba(99,102,241,0.12), rgba(168,85,247,0.08))",
    fg: "#6366f1",
  },
  {
    bg: "linear-gradient(135deg, rgba(14,165,233,0.12), rgba(56,189,248,0.08))",
    fg: "#0284c7",
  },
  {
    bg: "linear-gradient(135deg, rgba(16,185,129,0.12), rgba(52,211,153,0.08))",
    fg: "#059669",
  },
  {
    bg: "linear-gradient(135deg, rgba(245,158,11,0.14), rgba(251,191,36,0.08))",
    fg: "#d97706",
  },
  {
    bg: "linear-gradient(135deg, rgba(244,63,94,0.12), rgba(251,113,133,0.08))",
    fg: "#e11d48",
  },
  {
    bg: "linear-gradient(135deg, rgba(139,92,246,0.12), rgba(99,102,241,0.08))",
    fg: "#7c3aed",
  },
  {
    bg: "linear-gradient(135deg, rgba(20,184,166,0.12), rgba(45,212,191,0.08))",
    fg: "#0d9488",
  },
  {
    bg: "linear-gradient(135deg, rgba(234,88,12,0.12), rgba(249,115,22,0.08))",
    fg: "#ea580c",
  },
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
  moreActions: boolean;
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
  moreActions: true,
  hideGridFooter: false,
};

function useTouchLongPress(
  onLongPress: (clientX: number, clientY: number) => void,
  disabled = false,
) {
  const timerRef = useRef<number | null>(null);
  const startRef = useRef<{ x: number; y: number } | null>(null);
  const firedRef = useRef(false);

  const clearTimer = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const onTouchStart = (e: React.TouchEvent) => {
    if (disabled || e.touches.length !== 1) return;
    const target = e.target as HTMLElement | null;
    if (
      target?.closest(
        'button, a, input, select, textarea, [data-drag-handle="true"]',
      )
    ) {
      return;
    }
    const touch = e.touches[0];
    startRef.current = { x: touch.clientX, y: touch.clientY };
    firedRef.current = false;
    clearTimer();
    const x = touch.clientX;
    const y = touch.clientY;
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      firedRef.current = true;
      onLongPress(x, y);
    }, 480);
  };

  const onTouchMove = (e: React.TouchEvent) => {
    if (!startRef.current || timerRef.current === null || e.touches.length !== 1) {
      return;
    }
    const touch = e.touches[0];
    const dx = touch.clientX - startRef.current.x;
    const dy = touch.clientY - startRef.current.y;
    if (Math.hypot(dx, dy) > 10) {
      clearTimer();
    }
  };

  const onTouchEnd = () => {
    clearTimer();
    startRef.current = null;
  };

  const consumeLongPress = () => {
    if (!firedRef.current) return false;
    firedRef.current = false;
    return true;
  };

  return { onTouchStart, onTouchMove, onTouchEnd, consumeLongPress };
}

export interface CommonItemHandlersProps {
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
  cardStyle?: ListsCardStyle;
  snippet?: string | null;
  linkedNotesCount?: number;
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
  snippet,
  linkedNotesCount = 0,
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
  const validUrl = item.url ? normalizeExternalUrl(item.url) : "";
  const effectiveCoverSrc =
    src && failedSrc !== src
      ? src
      : ytCourseInfo?.thumbnailUrl && failedSrc !== ytCourseInfo.thumbnailUrl
        ? ytCourseInfo.thumbnailUrl
        : null;
  const hasRealMedia = Boolean(effectiveCoverSrc || ytCourseInfo);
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

  const secondaryLine =
    (visibility.subtitle && item.subtitle?.trim()) ||
    (!item.subtitle?.trim() && snippet?.trim() ? snippet.trim() : "");

  const longPress = useTouchLongPress(
    (clientX, clientY) => {
      onOpenContextMenu({
        clientX,
        clientY,
        preventDefault: () => {},
        stopPropagation: () => {},
      } as unknown as React.MouseEvent);
    },
    editingTitle || duePopoverOpen,
  );
  const typedDragBindings = dragBindings as React.HTMLAttributes<HTMLDivElement>;

  return (
    <div
      {...typedDragBindings}
      onTouchStart={(e) => {
        typedDragBindings.onTouchStart?.(e);
        longPress.onTouchStart(e);
      }}
      onTouchMove={(e) => {
        typedDragBindings.onTouchMove?.(e);
        longPress.onTouchMove(e);
      }}
      onTouchEnd={(e) => {
        typedDragBindings.onTouchEnd?.(e);
        longPress.onTouchEnd();
      }}
      onTouchCancel={(e) => {
        typedDragBindings.onTouchCancel?.(e);
        longPress.onTouchEnd();
      }}
      onClick={(e) => {
        if (longPress.consumeLongPress()) return;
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
            : "transparent",
      }}
      className={`group relative flex items-center gap-2.5 sm:gap-3 px-3 sm:px-3.5 py-2.5 min-h-[54px] cursor-pointer transition-colors duration-150 hover:bg-[var(--bg-surface-subtle)]/75 ${
        isCustomSort ? "cursor-grab active:cursor-grabbing" : ""
      } ${isDragging ? "opacity-45" : isDone ? "opacity-65" : ""} ${
        isKeyboardFocused
          ? "ring-2 ring-inset ring-[var(--accent)]/60"
          : isDropTarget
            ? "ring-1 ring-inset ring-[var(--accent)]"
            : ""
      }`}
    >
      {isDropTarget && (
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-x-3 h-[3px] rounded-full bg-[var(--accent)] shadow-[0_0_8px_var(--accent)] z-20 ${
            dropPosition === "before" ? "top-0" : "bottom-0"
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
              className={`h-9 w-9 sm:h-7 sm:w-7 flex items-center justify-center rounded-lg transition-opacity cursor-pointer ${
                isChecked
                  ? "opacity-100"
                  : "opacity-75 sm:opacity-35 group-hover:opacity-100"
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

      {/* Media Thumbnail ONLY when an actual cover or YouTube course exists */}
      {visibility.cover &&
        hasRealMedia &&
        (ytCourseInfo ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onPlayYouTube();
            }}
            title={
              resumeLabel ? `Resume course (${resumeLabel})` : "Play course"
            }
            className="relative w-12 h-9 sm:w-14 sm:h-9 rounded-lg overflow-hidden border shrink-0 cursor-pointer"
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
              <Play className="w-3 h-3 text-white fill-white" />
            </span>
          </button>
        ) : effectiveCoverSrc ? (
          <div
            className="w-10 h-10 rounded-lg overflow-hidden border shrink-0"
            style={{
              backgroundColor: "var(--bg-surface-subtle)",
              borderColor: "var(--border-subtle)",
            }}
          >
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
          </div>
        ) : null)}

      {/* Status Icon + Popover */}
      {visibility.status && !isResourceItem && renderStatusButton()}

      {/* Title + Clean Unboxed Metadata */}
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
          <div className="min-w-0 space-y-0.5">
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
                style={{
                  color: isSelectedForEdit
                    ? "var(--accent)"
                    : "var(--text-primary)",
                }}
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
                  className="hidden md:inline-flex items-center gap-1 text-[11px] font-mono tabular-nums shrink-0 cursor-pointer hover:underline"
                  style={{ color: "var(--accent)" }}
                >
                  <Play className="w-2.5 h-2.5 fill-current" />
                  <span>{resumeLabel}</span>
                </button>
              )}
            </div>

            {(secondaryLine ||
              (visibility.resourceBadge &&
                isResourceItem &&
                item.resourceType?.trim()) ||
              (visibility.tags && item.tags && item.tags.length > 0) ||
              (visibility.link && validUrl && !ytCourseInfo) ||
              (visibility.link &&
                bookLink &&
                linkedBookTitle &&
                onJumpToBook) ||
              linkedNotesCount > 0) && (
              <div
                className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px] leading-snug truncate"
                style={{ color: "var(--text-muted)" }}
              >
                {secondaryLine && (
                  <span
                    className="truncate max-w-[320px]"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    {secondaryLine}
                  </span>
                )}
                {visibility.resourceBadge &&
                  isResourceItem &&
                  item.resourceType?.trim() && (
                    <>
                      {secondaryLine && <span aria-hidden="true">·</span>}
                      <span>{item.resourceType.trim()}</span>
                    </>
                  )}
                {visibility.tags &&
                  item.tags &&
                  item.tags.length > 0 &&
                  item.tags.slice(0, 3).map((tag) => (
                    <span
                      key={tag}
                      className="font-mono"
                      style={{ color: "var(--accent)" }}
                    >
                      #{tag}
                    </span>
                  ))}
                {linkedNotesCount > 0 && (
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <FileText className="w-3 h-3 shrink-0 opacity-75" />
                    <span>{linkedNotesCount}</span>
                  </span>
                )}
                {visibility.link && validUrl && !ytCourseInfo && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      openExternalUrlSafely(item.url!);
                    }}
                    title={`Open ${validUrl}`}
                    className="inline-flex items-center gap-1 hover:text-[var(--text-primary)] hover:underline cursor-pointer max-w-[160px]"
                  >
                    <Globe className="w-3 h-3 shrink-0 opacity-70" />
                    <span className="truncate">
                      {formatUrlDisplayLabel(item.url!)}
                    </span>
                  </button>
                )}
                {visibility.link &&
                  bookLink &&
                  linkedBookTitle &&
                  onJumpToBook && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onJumpToBook(bookLink);
                      }}
                      className="inline-flex items-center gap-1 hover:underline cursor-pointer max-w-[150px]"
                      style={{ color: "var(--accent)" }}
                    >
                      <BookOpen className="w-3 h-3 shrink-0" />
                      <span className="truncate">{linkedBookTitle}</span>
                    </button>
                  )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Right Controls: Quiet Unboxed Due Date + Hover/Mobile Actions */}
      <div className="flex items-center gap-1 shrink-0">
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
                className="h-9 sm:h-7 px-2 rounded-md text-[11px] font-mono tabular-nums inline-flex items-center gap-1 transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer whitespace-nowrap"
                style={{
                  color: isOverdue ? "var(--danger)" : "var(--text-muted)",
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
                className={`hidden sm:inline-flex h-7 px-2 rounded-md text-[11px] font-medium items-center gap-1 transition-opacity cursor-pointer hover:bg-[var(--bg-surface-hover)] ${
                  duePopoverOpen
                    ? "opacity-100"
                    : "opacity-0 group-hover:opacity-100 focus:opacity-100"
                }`}
                style={{ color: "var(--text-muted)" }}
              >
                <Calendar className="w-3 h-3 shrink-0" />
                <span>Due</span>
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

        {visibility.moreActions && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenContextMenu(e);
            }}
            title="More actions"
            aria-label="Item actions"
            className="h-9 w-9 sm:h-7 sm:w-7 flex items-center justify-center rounded-lg transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer sm:opacity-55 sm:group-hover:opacity-100"
            style={{ color: "var(--text-muted)" }}
          >
            <MoreVertical className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
          </button>
        )}
      </div>
    </div>
  );
};

export const TableListRow: React.FC<CommonItemHandlersProps> = ({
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
  statusMeta,
  renderStatusButton,
  dragHandle,
  dragBindings,
  onOpenInspector,
  onOpenTab,
  onToggleSelection,
  onOpenContextMenu,
  onInlineUpdateDueDate,
}) => {
  const isResourceItem = itemList?.listType === "resources";
  const isDone = item.status === "done";
  const dueKey = item.scheduledAt ? item.scheduledAt.slice(0, 10) : "";
  const isOverdue =
    Boolean(dueKey) &&
    dueKey < todayKey &&
    item.status !== "done" &&
    item.status !== "dropped";
  const dueLabel = dueKey ? formatCompactDayHeading(dueKey) : null;
  const showStatusCol = isResourceItem
    ? visibility.resourceBadge
    : visibility.status;
  const [duePopoverOpen, setDuePopoverOpen] = useState(false);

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

  const longPress = useTouchLongPress(
    (clientX, clientY) => {
      onOpenContextMenu({
        clientX,
        clientY,
        preventDefault: () => {},
        stopPropagation: () => {},
      } as unknown as React.MouseEvent);
    },
    duePopoverOpen,
  );
  const typedDragBindings = dragBindings as React.HTMLAttributes<HTMLDivElement>;

  return (
    <div
      {...typedDragBindings}
      onTouchStart={(e) => {
        typedDragBindings.onTouchStart?.(e);
        longPress.onTouchStart(e);
      }}
      onTouchMove={(e) => {
        typedDragBindings.onTouchMove?.(e);
        longPress.onTouchMove(e);
      }}
      onTouchEnd={(e) => {
        typedDragBindings.onTouchEnd?.(e);
        longPress.onTouchEnd();
      }}
      onTouchCancel={(e) => {
        typedDragBindings.onTouchCancel?.(e);
        longPress.onTouchEnd();
      }}
      onClick={(e) => {
        if (longPress.consumeLongPress()) return;
        if (e.ctrlKey || e.metaKey) {
          e.preventDefault();
          e.stopPropagation();
          onOpenTab(false);
          return;
        }
        onOpenInspector();
      }}
      onDoubleClick={(e) => {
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
            : "transparent",
      }}
      className={`group relative flex items-center gap-3 px-3 min-h-[38px] py-1.5 cursor-pointer transition-colors hover:bg-[var(--bg-surface-subtle)] ${
        isCustomSort ? "cursor-grab active:cursor-grabbing" : ""
      } ${isDragging ? "opacity-45 bg-[var(--accent-soft)]" : isDone ? "opacity-65" : ""} ${
        isKeyboardFocused
          ? "ring-1 ring-inset ring-[var(--accent)]/60"
          : isDropTarget
            ? "ring-1 ring-inset ring-[var(--accent)]"
            : ""
      }`}
    >
      {isDropTarget && (
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-x-3 h-[3px] rounded-full bg-[var(--accent)] shadow-[0_0_8px_var(--accent)] z-20 ${
            dropPosition === "before" ? "top-0" : "bottom-0"
          }`}
        />
      )}

      {/* Col 1: Drag + Checkbox + Status icon + Item Title (+ optional Subtitle) */}
      <div className="flex items-center gap-2 min-w-0 flex-1">
        {visibility.dragHandle ? dragHandle : null}
        {visibility.checkbox && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleSelection();
            }}
            aria-label={isChecked ? "Deselect item" : "Select item"}
            className={`h-8 w-8 sm:h-6 sm:w-6 flex items-center justify-center rounded transition-opacity cursor-pointer shrink-0 ${
              isChecked
                ? "opacity-100"
                : "opacity-75 md:opacity-25 group-hover:opacity-100"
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
        {visibility.status && !isResourceItem && renderStatusButton()}
        <span
          title={item.title}
          className={`text-[13px] font-medium truncate ${
            isDone ? "line-through" : ""
          }`}
          style={{
            color: isSelectedForEdit ? "var(--accent)" : "var(--text-primary)",
          }}
        >
          {item.title}
        </span>
        {visibility.subtitle && item.subtitle && (
          <span
            className="hidden xl:inline text-xs truncate max-w-[200px]"
            style={{ color: "var(--text-muted)" }}
          >
            · {item.subtitle}
          </span>
        )}
      </div>

      {/* Col 2: Status / Type Label (Desktop) */}
      {showStatusCol && (
        <div
          className="hidden md:flex items-center w-[124px] shrink-0 text-xs truncate"
          style={{
            color: isResourceItem ? "var(--text-secondary)" : statusMeta.color,
          }}
        >
          <span className="truncate">
            {isResourceItem
              ? item.resourceType?.trim() || "Resource"
              : statusMeta.label}
          </span>
        </div>
      )}

      {/* Col 3: Due Date */}
      {visibility.dueDate && (
        <div className="relative hidden sm:flex items-center justify-end w-[108px] shrink-0">
          {onInlineUpdateDueDate ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setDuePopoverOpen((o) => !o);
              }}
              title={dueLabel ? "Click to edit due date" : "Set due date"}
              className="h-6 px-1.5 -mr-1.5 rounded text-xs font-mono tabular-nums inline-flex items-center justify-end gap-1 hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer truncate"
              style={{
                color: isOverdue
                  ? "var(--danger)"
                  : dueLabel
                    ? "var(--text-secondary)"
                    : "var(--text-muted)",
              }}
            >
              <span>{dueLabel || "—"}</span>
            </button>
          ) : (
            <span
              className="text-xs font-mono tabular-nums truncate"
              style={{
                color: isOverdue ? "var(--danger)" : "var(--text-muted)",
              }}
            >
              {dueLabel || "—"}
            </span>
          )}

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

      {/* Col 4: Actions */}
      <div className="w-[44px] sm:w-[56px] shrink-0 flex items-center justify-end">
        {visibility.moreActions && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenContextMenu(e);
            }}
            title="More actions"
            aria-label="Item actions"
            className="h-9 w-9 sm:h-6 sm:w-6 flex items-center justify-center rounded-md hover:bg-[var(--bg-surface-hover)] cursor-pointer md:opacity-55 md:group-hover:opacity-100"
            style={{ color: "var(--text-muted)" }}
          >
            <MoreVertical className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
          </button>
        )}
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
  cardStyle = "editorial",
  snippet,
  linkedNotesCount = 0,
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
    (!ytCourseInfo || Boolean(item.coverUrl)) &&
    Boolean(src && failedSrc !== src);
  const hasRealMedia = showYouTubeCover || showImageCover;

  const dueKey = item.scheduledAt ? item.scheduledAt.slice(0, 10) : "";
  const isOverdue =
    Boolean(dueKey) &&
    dueKey < todayKey &&
    item.status !== "done" &&
    item.status !== "dropped";
  const dueLabel = dueKey ? formatCompactDayHeading(dueKey) : null;

  const showResourceLabel =
    visibility.resourceBadge &&
    isResourceItem &&
    Boolean(item.resourceType?.trim());
  const showDueDate = visibility.dueDate && Boolean(dueLabel);
  const showTags =
    visibility.tags && Boolean(item.tags && item.tags.length > 0);
  const showExternalLink =
    visibility.link && Boolean(validUrl && !ytCourseInfo);
  const showBookLink =
    visibility.link && Boolean(bookLink && linkedBookTitle && onJumpToBook);
  const showWordCount = Boolean(item.wordCount && item.wordCount > 0);

  const hasFooterMeta =
    !visibility.hideGridFooter &&
    (showDueDate ||
      showTags ||
      showExternalLink ||
      showBookLink ||
      linkedNotesCount > 0 ||
      showWordCount);

  const secondaryBody =
    (visibility.subtitle && item.subtitle?.trim()) ||
    (snippet?.trim() ? snippet.trim() : "");

  const cardSurfaceStyle: React.CSSProperties = {
    backgroundColor: isChecked
      ? "var(--accent-soft)"
      : isSelectedForEdit
        ? "var(--bg-surface-subtle)"
        : "var(--bg-surface)",
    borderColor:
      isDropTarget || isChecked || isSelectedForEdit
        ? "var(--accent)"
        : "var(--border-subtle)",
  };

  const renderDropBar = () =>
    isDropTarget ? (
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
    ) : null;

  const renderHoverControls = (overlay = false) => {
    if (!visibility.checkbox && !visibility.moreActions) return null;
    return (
      <div
        className={`flex items-center gap-0.5 shrink-0 transition-opacity ${
          overlay
            ? "opacity-100 sm:opacity-0 sm:group-hover:opacity-100 focus-within:opacity-100"
            : isChecked || selectionActive
              ? "opacity-100"
              : "opacity-100 sm:opacity-0 sm:group-hover:opacity-100 focus-within:opacity-100"
        }`}
      >
        {visibility.checkbox && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleSelection();
            }}
            aria-label={isChecked ? "Deselect item" : "Select item"}
            className="h-9 w-9 sm:h-6 sm:w-6 rounded-md flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer"
            style={{
              backgroundColor: overlay
                ? isChecked
                  ? "var(--accent)"
                  : "color-mix(in srgb, var(--bg-elevated) 88%, transparent)"
                : "transparent",
              color:
                overlay && isChecked
                  ? "var(--accent-fg)"
                  : isChecked
                    ? "var(--accent)"
                    : "var(--text-muted)",
            }}
          >
            {isChecked ? (
              <CheckSquare className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
            ) : (
              <Square className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
            )}
          </button>
        )}
        {visibility.moreActions && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenContextMenu(e);
            }}
            title="Item actions"
            aria-label="Item actions"
            className="h-9 w-9 sm:h-6 sm:w-6 rounded-md flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer"
            style={{
              backgroundColor: overlay
                ? "color-mix(in srgb, var(--bg-elevated) 88%, transparent)"
                : "transparent",
              color: "var(--text-muted)",
            }}
          >
            <MoreVertical className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
          </button>
        )}
      </div>
    );
  };

  const renderCleanMetadataFooter = (withBorder = true) => {
    if (!hasFooterMeta) return null;
    return (
      <div
        className={`${
          withBorder ? "pt-2.5 border-t" : "pt-1"
        } flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-[11.5px] tabular-nums`}
        style={{
          borderColor: "var(--border-subtle)",
          color: "var(--text-muted)",
        }}
      >
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0">
          {showDueDate && dueLabel && (
            <span
              className="inline-flex items-center gap-1 font-mono"
              style={{
                color: isOverdue ? "var(--danger)" : "var(--text-secondary)",
              }}
            >
              <Calendar className="w-3 h-3 shrink-0 opacity-70" />
              <span>{dueLabel}</span>
            </span>
          )}
          {showTags &&
            (item.tags || []).slice(0, 2).map((tag) => (
              <span
                key={tag}
                className="font-mono"
                style={{ color: "var(--accent)" }}
              >
                #{tag}
              </span>
            ))}
          {linkedNotesCount > 0 && (
            <span className="inline-flex items-center gap-1">
              <FileText className="w-3 h-3 shrink-0 opacity-70" />
              <span>{linkedNotesCount}</span>
            </span>
          )}
          {showWordCount && <span>{item.wordCount}w</span>}
        </div>

        <div className="flex items-center gap-2 shrink-0 min-w-0">
          {showExternalLink && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                openExternalUrlSafely(item.url!);
              }}
              title={`Open ${validUrl}`}
              className="inline-flex items-center gap-1 hover:text-[var(--text-primary)] hover:underline cursor-pointer max-w-[140px]"
              style={{ color: "var(--text-muted)" }}
            >
              <Globe className="w-3 h-3 shrink-0 opacity-75" />
              <span className="truncate">{formatUrlDisplayLabel(item.url!)}</span>
              <ExternalLink className="w-2.5 h-2.5 shrink-0 opacity-55" />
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
              className="inline-flex items-center gap-1 hover:underline cursor-pointer max-w-[130px]"
              style={{ color: "var(--accent)" }}
            >
              <BookOpen className="w-3 h-3 shrink-0" />
              <span className="truncate">{linkedBookTitle}</span>
            </button>
          )}
        </div>
      </div>
    );
  };

  const renderMediaFrame = (aspectClass: string) => {
    if (showYouTubeCover && ytCourseInfo) {
      return (
        <div
          onClick={(e) => {
            e.stopPropagation();
            onPlayYouTube();
          }}
          className={`relative ${aspectClass} w-full overflow-hidden border-b shrink-0 group/thumb cursor-pointer`}
          style={{
            background: "var(--bg-surface-subtle)",
            borderColor: "var(--border-subtle)",
          }}
        >
          {ytCourseInfo.thumbnailUrl &&
          failedSrc !== ytCourseInfo.thumbnailUrl ? (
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
            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent flex items-end justify-between p-3">
              <span
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-fg)",
                }}
              >
                <Play className="w-3 h-3 fill-current" />
                <span>{resumeLabel ? "Resume" : "Play Course"}</span>
              </span>
              {resumeLabel && (
                <span className="text-[11px] font-mono tabular-nums text-white/95">
                  {resumeLabel}
                </span>
              )}
            </div>
          )}
        </div>
      );
    }

    if (showImageCover && src) {
      return (
        <div
          className={`relative ${aspectClass} w-full overflow-hidden border-b shrink-0`}
          style={{
            backgroundColor: "var(--bg-surface-subtle)",
            borderColor: "var(--border-subtle)",
          }}
        >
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
        </div>
      );
    }

    return null;
  };

  const gridLongPress = useTouchLongPress((clientX, clientY) => {
    onOpenContextMenu({
      clientX,
      clientY,
      preventDefault: () => {},
      stopPropagation: () => {},
    } as unknown as React.MouseEvent);
  });
  const typedGridDragBindings = dragBindings as React.HTMLAttributes<HTMLDivElement>;

  const commonCardEvents = {
    ...typedGridDragBindings,
    onTouchStart: (e: React.TouchEvent<HTMLDivElement>) => {
      typedGridDragBindings.onTouchStart?.(e);
      gridLongPress.onTouchStart(e);
    },
    onTouchMove: (e: React.TouchEvent<HTMLDivElement>) => {
      typedGridDragBindings.onTouchMove?.(e);
      gridLongPress.onTouchMove(e);
    },
    onTouchEnd: (e: React.TouchEvent<HTMLDivElement>) => {
      typedGridDragBindings.onTouchEnd?.(e);
      gridLongPress.onTouchEnd();
    },
    onTouchCancel: (e: React.TouchEvent<HTMLDivElement>) => {
      typedGridDragBindings.onTouchCancel?.(e);
      gridLongPress.onTouchEnd();
    },
    onClick: (e: React.MouseEvent<HTMLDivElement>) => {
      if (gridLongPress.consumeLongPress()) return;
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        e.stopPropagation();
        onOpenTab(false);
        return;
      }
      onOpenInspector();
    },
    onDoubleClick: (e: React.MouseEvent<HTMLDivElement>) => {
      if (selectionActive) return;
      e.stopPropagation();
      onOpenTab(true);
    },
    onContextMenu: (e: React.MouseEvent<HTMLDivElement>) => {
      e.preventDefault();
      onOpenContextMenu(e);
    },
  };

  /* ------------------------------------------------------------------
   * VARIANT 1: BENTO — Compact Horizontal Tile (High-density scanning)
   * ------------------------------------------------------------------ */
  if (cardStyle === "bento") {
    const thumbSrc =
      showImageCover && src
        ? src
        : showYouTubeCover &&
            ytCourseInfo?.thumbnailUrl &&
            failedSrc !== ytCourseInfo.thumbnailUrl
          ? ytCourseInfo.thumbnailUrl
          : null;
    return (
      <div
        {...commonCardEvents}
        style={cardSurfaceStyle}
        className={`group relative rounded-xl border p-3 cursor-pointer transition-all duration-150 hover:border-[var(--border-strong)] flex flex-col justify-between gap-2.5 ${
          isCustomSort ? "cursor-grab active:cursor-grabbing" : ""
        } ${isDragging ? "opacity-45 scale-[0.98]" : isDone ? "opacity-65" : ""} ${
          isDropTarget ? "ring-1 ring-[var(--accent)]/60" : ""
        }`}
      >
        {renderDropBar()}
        <div className="flex items-start gap-2.5 min-w-0">
          {visibility.cover && thumbSrc ? (
            <button
              type="button"
              onClick={(e) => {
                if (ytCourseInfo) {
                  e.stopPropagation();
                  onPlayYouTube();
                }
              }}
              className="relative w-12 h-12 rounded-lg overflow-hidden border shrink-0 bg-[var(--bg-surface-subtle)]"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <img
                src={thumbSrc}
                alt={item.title}
                referrerPolicy="no-referrer"
                loading="lazy"
                onError={() => setFailedSrc(thumbSrc)}
                className="w-full h-full object-cover"
              />
              {ytCourseInfo && (
                <span className="absolute inset-0 bg-black/35 flex items-center justify-center">
                  <Play className="w-3.5 h-3.5 text-white fill-white" />
                </span>
              )}
            </button>
          ) : (
            <div className="flex items-center gap-0.5 pt-0.5 shrink-0">
              {visibility.dragHandle ? dragHandle : null}
              {visibility.status && !isResourceItem && renderStatusButton()}
            </div>
          )}

          <div className="flex-1 min-w-0">
            <div className="flex items-start justify-between gap-1.5">
              <div
                title={item.title}
                className={`text-[13.5px] font-semibold leading-snug line-clamp-2 ${
                  isDone ? "line-through" : ""
                }`}
                style={{
                  color: isSelectedForEdit
                    ? "var(--accent)"
                    : "var(--text-primary)",
                }}
              >
                {item.title}
              </div>
              {renderHoverControls(false)}
            </div>
            {secondaryBody && (
              <p
                className="text-xs line-clamp-1 mt-0.5"
                style={{ color: "var(--text-muted)" }}
              >
                {secondaryBody}
              </p>
            )}
          </div>
        </div>

        {(hasFooterMeta || (visibility.cover && thumbSrc)) && (
          <div className="flex items-center justify-between gap-2">
            {visibility.cover && thumbSrc && visibility.status && !isResourceItem && (
              <div className="flex items-center gap-1 shrink-0">
                {visibility.dragHandle ? dragHandle : null}
                {renderStatusButton()}
              </div>
            )}
            <div className="flex-1 min-w-0">
              {renderCleanMetadataFooter(false)}
            </div>
          </div>
        )}
      </div>
    );
  }

  /* ------------------------------------------------------------------
   * VARIANT 2: QUIET — Minimal Text-First Card
   * ------------------------------------------------------------------ */
  if (cardStyle === "quiet") {
    return (
      <div
        {...commonCardEvents}
        style={cardSurfaceStyle}
        className={`group relative rounded-xl border p-4 cursor-pointer transition-all duration-150 hover:border-[var(--border-strong)] flex flex-col justify-between gap-3 ${
          isCustomSort ? "cursor-grab active:cursor-grabbing" : ""
        } ${isDragging ? "opacity-45 scale-[0.98]" : isDone ? "opacity-65" : ""} ${
          isDropTarget ? "ring-1 ring-[var(--accent)]/60" : ""
        }`}
      >
        {renderDropBar()}
        <div className="space-y-2">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-2 min-w-0 flex-1">
              {visibility.dragHandle ? dragHandle : null}
              {visibility.status && !isResourceItem && renderStatusButton()}
              <h3
                title={item.title}
                className={`text-[15px] font-semibold leading-snug line-clamp-2 pt-0.5 ${
                  isDone ? "line-through" : ""
                }`}
                style={{
                  color: isSelectedForEdit
                    ? "var(--accent)"
                    : "var(--text-primary)",
                  textWrap: "balance",
                }}
              >
                {item.title}
              </h3>
            </div>
            {renderHoverControls(false)}
          </div>

          {secondaryBody && (
            <p
              className="text-xs leading-relaxed line-clamp-2 pl-0.5"
              style={{ color: "var(--text-secondary)" }}
            >
              {secondaryBody}
            </p>
          )}
        </div>

        {renderCleanMetadataFooter(false)}
      </div>
    );
  }

  /* ------------------------------------------------------------------
   * VARIANT 3: GALLERY — Visual Poster / Cover Showcase
   * ------------------------------------------------------------------ */
  if (cardStyle === "gallery") {
    return (
      <div
        {...commonCardEvents}
        style={cardSurfaceStyle}
        className={`group relative rounded-xl border overflow-hidden cursor-pointer transition-all duration-150 hover:border-[var(--border-strong)] flex flex-col ${
          isCustomSort ? "cursor-grab active:cursor-grabbing" : ""
        } ${isDragging ? "opacity-45 scale-[0.98]" : isDone ? "opacity-65" : ""} ${
          isDropTarget ? "ring-1 ring-[var(--accent)]/60" : ""
        }`}
      >
        {renderDropBar()}
        {visibility.cover && (
          <div className="relative">
            {hasRealMedia ? (
              renderMediaFrame("aspect-[16/10]")
            ) : (
              <div
                className="h-14 w-full px-3.5 border-b flex items-center justify-between gap-2"
                style={{
                  background: palette.bg,
                  borderColor: "var(--border-subtle)",
                }}
              >
                <span
                  className="text-xs font-medium truncate opacity-85"
                  style={{ color: palette.fg }}
                >
                  {showResourceLabel
                    ? item.resourceType!.trim()
                    : itemList?.title || statusMeta.label}
                </span>
              </div>
            )}

            <div className="absolute top-2.5 right-2.5 z-10">
              {renderHoverControls(true)}
            </div>
          </div>
        )}

        <div className="p-3.5 sm:p-4 flex-1 flex flex-col justify-between gap-3">
          <div className="space-y-1.5">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-start gap-2 min-w-0 flex-1">
                {visibility.dragHandle ? dragHandle : null}
                {visibility.status && !isResourceItem && renderStatusButton()}
                <h3
                  title={item.title}
                  className={`text-sm font-semibold leading-snug line-clamp-2 pt-0.5 ${
                    isDone ? "line-through" : ""
                  }`}
                  style={{
                    color: isSelectedForEdit
                      ? "var(--accent)"
                      : "var(--text-primary)",
                    textWrap: "balance",
                  }}
                >
                  {item.title}
                </h3>
              </div>
              {!visibility.cover && renderHoverControls(false)}
            </div>

            {secondaryBody && (
              <p
                className="text-xs leading-relaxed line-clamp-2"
                style={{ color: "var(--text-muted)" }}
              >
                {secondaryBody}
              </p>
            )}
          </div>

          {renderCleanMetadataFooter(true)}
        </div>
      </div>
    );
  }

  /* ------------------------------------------------------------------
   * VARIANT 4: EDITORIAL (Default) — Adaptive Cover + Architectural Index
   * ------------------------------------------------------------------ */
  const kickerParts: string[] = [];
  if (showResourceLabel) {
    kickerParts.push(item.resourceType!.trim());
  } else if (itemList?.title) {
    kickerParts.push(itemList.title);
  } else {
    kickerParts.push(statusMeta.label);
  }
  if (!isResourceItem && itemList?.title) {
    kickerParts.push(statusMeta.label);
  }

  return (
    <div
      {...commonCardEvents}
      style={cardSurfaceStyle}
      className={`group relative rounded-xl border overflow-hidden cursor-pointer transition-all duration-150 hover:border-[var(--border-strong)] flex flex-col ${
        isCustomSort ? "cursor-grab active:cursor-grabbing" : ""
      } ${isDragging ? "opacity-45 scale-[0.98]" : isDone ? "opacity-65" : ""} ${
        isDropTarget ? "ring-1 ring-[var(--accent)]/60" : ""
      }`}
    >
      {renderDropBar()}

      {visibility.cover && hasRealMedia && renderMediaFrame("aspect-video")}

      <div className="p-4 flex-1 flex flex-col justify-between gap-3">
        <div className="space-y-2">
          {/* Quiet 1-line Kicker + Controls */}
          <div className="flex items-center justify-between gap-2 min-h-[24px]">
            <div className="flex items-center gap-1.5 min-w-0">
              {visibility.dragHandle ? dragHandle : null}
              {visibility.status && !isResourceItem && renderStatusButton()}
              <span
                className="text-[11.5px] font-medium truncate"
                style={{ color: "var(--text-muted)" }}
              >
                {kickerParts.join(" · ")}
              </span>
            </div>
            {renderHoverControls(false)}
          </div>

          {/* Primary Title + Subtitle / Snippet */}
          <div className="space-y-1">
            <h3
              title={item.title}
              className={`text-[15px] font-semibold leading-snug line-clamp-2 ${
                isDone ? "line-through" : ""
              }`}
              style={{
                color: isSelectedForEdit
                  ? "var(--accent)"
                  : "var(--text-primary)",
                textWrap: "balance",
              }}
            >
              {item.title}
            </h3>
            {secondaryBody && (
              <p
                className="text-xs leading-relaxed line-clamp-2"
                style={{ color: "var(--text-secondary)" }}
              >
                {secondaryBody}
              </p>
            )}
          </div>
        </div>

        {renderCleanMetadataFooter(true)}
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
  const showTags =
    visibility.tags && Boolean(item.tags && item.tags.length > 0);
  const showExternalLink = visibility.link && Boolean(validUrl);
  const showBookLink =
    visibility.link && Boolean(bookLink && linkedBookTitle && onJumpToBook);
  const hasFooter = showDueDate || showTags || showExternalLink || showBookLink;

  const kanbanLongPress = useTouchLongPress((clientX, clientY) => {
    onOpenContextMenu({
      clientX,
      clientY,
      preventDefault: () => {},
      stopPropagation: () => {},
    } as unknown as React.MouseEvent);
  });
  const typedKanbanDragBindings = dragBindings as React.HTMLAttributes<HTMLDivElement>;

  return (
    <div
      {...typedKanbanDragBindings}
      onTouchStart={(e) => {
        typedKanbanDragBindings.onTouchStart?.(e);
        kanbanLongPress.onTouchStart(e);
      }}
      onTouchMove={(e) => {
        typedKanbanDragBindings.onTouchMove?.(e);
        kanbanLongPress.onTouchMove(e);
      }}
      onTouchEnd={(e) => {
        typedKanbanDragBindings.onTouchEnd?.(e);
        kanbanLongPress.onTouchEnd();
      }}
      onTouchCancel={(e) => {
        typedKanbanDragBindings.onTouchCancel?.(e);
        kanbanLongPress.onTouchEnd();
      }}
      onClick={(e) => {
        if (kanbanLongPress.consumeLongPress()) return;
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
      } ${isDragging ? "opacity-45 scale-[0.98]" : isDone ? "opacity-60" : ""}`}
    >
      {isDropTarget && (
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-x-2 h-[3px] rounded-full bg-[var(--accent)] shadow-[0_0_8px_var(--accent)] z-20 ${
            dropPosition === "before" ? "-top-1.5" : "-bottom-1.5"
          }`}
        />
      )}

      {/* Primary Row: Status + Title (left) & Checkbox + Grip + More Actions (right) */}
      <div className="flex items-start justify-between gap-1.5">
        <div className="flex items-start gap-1.5 min-w-0 flex-1">
          {visibility.status && !isResourceItem && (
            <div className="shrink-0 -ml-0.5 mt-[1px]">
              {renderStatusButton()}
            </div>
          )}
          <div className="min-w-0 flex-1 pt-[2px]">
            <div
              title={item.title}
              className={`text-sm font-semibold leading-snug line-clamp-2 ${
                isDone ? "line-through" : ""
              }`}
              style={{
                color: isSelectedForEdit
                  ? "var(--accent)"
                  : "var(--text-primary)",
              }}
            >
              {item.title}
            </div>
          </div>
        </div>

        {(visibility.checkbox ||
          (visibility.dragHandle && dragHandle) ||
          visibility.moreActions) && (
          <div className="flex items-center gap-0.5 shrink-0">
            {visibility.checkbox && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleSelection();
                }}
                aria-label={isChecked ? "Deselect item" : "Select item"}
                className={`h-9 w-9 sm:h-6 sm:w-6 flex items-center justify-center rounded-md hover:bg-[var(--bg-surface-hover)] transition-opacity cursor-pointer ${
                  isChecked || selectionActive
                    ? "opacity-100"
                    : "opacity-100 sm:opacity-0 sm:group-hover:opacity-100"
                }`}
                style={{
                  color: isChecked ? "var(--accent)" : "var(--text-muted)",
                }}
              >
                {isChecked ? (
                  <CheckSquare className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                ) : (
                  <Square className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                )}
              </button>
            )}
            {visibility.dragHandle && dragHandle ? (
              <div className="shrink-0 [&>div]:ml-0">{dragHandle}</div>
            ) : null}
            {visibility.moreActions && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenContextMenu(e);
                }}
                title="More actions"
                aria-label="Item actions"
                className="h-9 w-9 sm:h-6 sm:w-6 flex items-center justify-center rounded-md hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                style={{ color: "var(--text-muted)" }}
              >
                <MoreVertical className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Resource type label or subtitle */}
      {((visibility.resourceBadge &&
        isResourceItem &&
        item.resourceType?.trim()) ||
        (visibility.subtitle && item.subtitle)) && (
        <div className="min-w-0 space-y-0.5">
          {visibility.resourceBadge &&
            isResourceItem &&
            item.resourceType?.trim() && (
              <div
                className="text-[11px] font-medium truncate"
                style={{ color: "var(--text-muted)" }}
              >
                {item.resourceType.trim()}
              </div>
            )}
          {visibility.subtitle && item.subtitle && (
            <div
              className="text-xs line-clamp-1"
              style={{ color: "var(--text-muted)" }}
            >
              {item.subtitle}
            </div>
          )}
        </div>
      )}

      {/* Zero-Pill Unboxed Footer Metadata */}
      {hasFooter && (
        <div
          className="pt-2 border-t flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-[11px] tabular-nums"
          style={{
            borderColor: "var(--border-subtle)",
            color: "var(--text-muted)",
          }}
        >
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0">
            {showDueDate && dueLabel && (
              <span
                className="inline-flex items-center gap-1 font-mono"
                style={{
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
                  className="font-mono"
                  style={{ color: "var(--accent)" }}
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
              className="inline-flex items-center gap-1 hover:underline cursor-pointer max-w-[125px]"
              style={{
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
              className="inline-flex items-center gap-1 hover:underline cursor-pointer max-w-[125px]"
              style={{ color: "var(--accent)" }}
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
