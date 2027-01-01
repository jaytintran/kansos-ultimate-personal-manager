import React, { useEffect, useRef, useState } from "react";
import {
  BookOpen,
  Calendar,
  Check,
  CheckSquare,
  Copy,
  ExternalLink,
  FileText,
  Globe,
  MoreVertical,
  Play,
  Square,
} from "lucide-react";
import type {
  BookNoteLink,
  ListCollection,
  ListItem,
  ListItemStatus,
  ListItemUrlDisplay,
} from "../../types";
import { ListIcon as CollectionIcon } from "../IconLibrary";
import {
  DEFAULT_LIST_COLOR,
  isBookmarkList,
  isReferenceList,
  resolveSpaceOrListIcon,
} from "../../lib/listSpaceUtils";
import { formatCompactDayHeading } from "../../utils/date";
import { getListItemProvider } from "../../utils/listTaxonomy";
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

export function getStatusCardTint(
  status: ListItemStatus,
  isResourceItem: boolean,
): { backgroundColor: string; borderColor: string } | null {
  if (isResourceItem || status === "inbox") {
    return null;
  }
  switch (status) {
    case "processing":
      return {
        backgroundColor:
          "color-mix(in srgb, var(--accent) 18%, var(--bg-surface))",
        borderColor:
          "color-mix(in srgb, var(--accent) 36%, var(--border-subtle))",
      };
    case "done":
      return {
        backgroundColor:
          "color-mix(in srgb, var(--success) 18%, var(--bg-surface))",
        borderColor:
          "color-mix(in srgb, var(--success) 34%, var(--border-subtle))",
      };
    case "evergreen":
      return {
        backgroundColor:
          "color-mix(in srgb, var(--evergreen) 18%, var(--bg-surface))",
        borderColor:
          "color-mix(in srgb, var(--evergreen) 34%, var(--border-subtle))",
      };
    case "maybe-later":
      return {
        backgroundColor:
          "color-mix(in srgb, var(--warning) 16%, var(--bg-surface))",
        borderColor:
          "color-mix(in srgb, var(--warning) 32%, var(--border-subtle))",
      };
    case "dropped":
      return {
        backgroundColor:
          "color-mix(in srgb, var(--danger) 17%, var(--bg-surface))",
        borderColor:
          "color-mix(in srgb, var(--danger) 34%, var(--border-subtle))",
      };
    default:
      return null;
  }
}

export interface ListsItemVisibility {
  // Controls
  checkbox: boolean;
  dragHandle: boolean;
  status: boolean;
  moreActions: boolean;
  // Content
  cover: boolean;
  content: boolean;
  urlDisplay: ListItemUrlDisplay;
  hideGridFooter: boolean;
  // Metadata
  subtitle: boolean;
  resourceBadge: boolean;
  tags: boolean;
  topics: boolean;
  linkedNotes: boolean;
  dueDate: boolean;
  createdDate: boolean;
}

export type ListsItemBooleanVisibilityKey = Exclude<
  keyof ListsItemVisibility,
  "urlDisplay"
>;

export const DEFAULT_LISTS_ITEM_VISIBILITY: ListsItemVisibility = {
  checkbox: true,
  dragHandle: true,
  status: true,
  moreActions: true,
  cover: true,
  content: true,
  urlDisplay: "domain",
  hideGridFooter: false,
  subtitle: true,
  resourceBadge: true,
  tags: true,
  topics: true,
  linkedNotes: true,
  dueDate: true,
  createdDate: false,
};

export const BOOKMARK_LIST_ITEM_VISIBILITY: ListsItemVisibility = {
  checkbox: false,
  dragHandle: true,
  status: false,
  moreActions: true,
  cover: true,
  content: true,
  urlDisplay: "domain",
  hideGridFooter: false,
  subtitle: false,
  resourceBadge: false,
  tags: true,
  topics: true,
  linkedNotes: true,
  dueDate: false,
  createdDate: false,
};

export const LISTS_URL_DISPLAY_OPTIONS: Array<{
  id: ListItemUrlDisplay;
  label: string;
}> = [
  { id: "off", label: "Off" },
  { id: "domain", label: "Weblinks" },
  { id: "full", label: "Full" },
  { id: "icon", label: "Icon" },
];

export interface ListsVisibilityOptionMeta {
  key: ListsItemBooleanVisibilityKey;
  label: string;
  description?: string;
  hideWhenStatusHidden?: boolean;
}

export const LISTS_VISIBILITY_GROUPS: Array<{
  id: "content" | "metadata" | "controls";
  label: string;
  items: ListsVisibilityOptionMeta[];
}> = [
  {
    id: "content",
    label: "Content",
    items: [
      { key: "cover", label: "Cover / Thumbnail" },
      { key: "content", label: "Note snippet" },
    ],
  },
  {
    id: "metadata",
    label: "Metadata",
    items: [
      { key: "subtitle", label: "Subtitle / Provider" },
      { key: "resourceBadge", label: "Type label" },
      { key: "tags", label: "Tags" },
      { key: "topics", label: "Topics" },
      { key: "linkedNotes", label: "Linked notes" },
      { key: "dueDate", label: "Due date" },
      { key: "createdDate", label: "Created date" },
    ],
  },
  {
    id: "controls",
    label: "Controls",
    items: [
      { key: "checkbox", label: "Checkbox", hideWhenStatusHidden: true },
      { key: "dragHandle", label: "Drag handle" },
      { key: "status", label: "Status", hideWhenStatusHidden: true },
      { key: "moreActions", label: "More actions" },
    ],
  },
];

export function normalizeUrlDisplay(
  raw: unknown,
  legacyLink?: unknown,
): ListItemUrlDisplay {
  if (raw === "off" || raw === "domain" || raw === "full" || raw === "icon") {
    return raw;
  }
  if (typeof legacyLink === "boolean") {
    return legacyLink ? "domain" : "off";
  }
  return DEFAULT_LISTS_ITEM_VISIBILITY.urlDisplay;
}

export function normalizeListsItemVisibility(
  raw?: (Partial<ListsItemVisibility> & { link?: boolean }) | null,
  fallback: ListsItemVisibility = DEFAULT_LISTS_ITEM_VISIBILITY,
): ListsItemVisibility {
  if (!raw || typeof raw !== "object") {
    return { ...fallback };
  }
  const pickBool = (
    key: ListsItemBooleanVisibilityKey,
    defaultVal: boolean,
  ): boolean => (typeof raw[key] === "boolean" ? (raw[key] as boolean) : defaultVal);
  return {
    checkbox: pickBool("checkbox", fallback.checkbox),
    dragHandle: pickBool("dragHandle", fallback.dragHandle),
    status: pickBool("status", fallback.status),
    moreActions: pickBool("moreActions", fallback.moreActions),
    cover: pickBool("cover", fallback.cover),
    content: pickBool("content", fallback.content),
    urlDisplay: normalizeUrlDisplay(raw.urlDisplay, raw.link),
    hideGridFooter: pickBool("hideGridFooter", fallback.hideGridFooter),
    subtitle: pickBool("subtitle", fallback.subtitle),
    resourceBadge: pickBool("resourceBadge", fallback.resourceBadge),
    tags: pickBool("tags", fallback.tags),
    topics: pickBool("topics", fallback.topics),
    linkedNotes: pickBool("linkedNotes", fallback.linkedNotes),
    dueDate: pickBool("dueDate", fallback.dueDate),
    createdDate: pickBool("createdDate", fallback.createdDate),
  };
}

export function countVisibleItemProperties(
  vis: ListsItemVisibility,
  options?: { hideStatusControls?: boolean },
): { visible: number; total: number } {
  const keys: ListsItemBooleanVisibilityKey[] = [
    ...(options?.hideStatusControls
      ? []
      : (["checkbox", "status"] as ListsItemBooleanVisibilityKey[])),
    "dragHandle",
    "moreActions",
    "cover",
    "content",
    "subtitle",
    "resourceBadge",
    "tags",
    "topics",
    "linkedNotes",
    "dueDate",
    "createdDate",
  ];
  let visible = vis.urlDisplay !== "off" ? 1 : 0;
  for (const k of keys) {
    if (vis[k]) visible += 1;
  }
  return { visible, total: keys.length + 1 };
}

export function normalizeSafeHttpUrl(raw?: string | null): string {
  if (!raw || typeof raw !== "string") return "";
  const candidate = raw.trim();
  if (!candidate) return "";
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.toString();
    }
    return "";
  } catch {
    if (/^[a-z0-9-]+(\.[a-z0-9-]+)+([/?#].*)?$/i.test(candidate)) {
      try {
        const parsed = new URL(`https://${candidate}`);
        if (parsed.protocol === "https:") return parsed.toString();
      } catch {
        return "";
      }
    }
    return "";
  }
}

export function getCleanUrlDomain(raw?: string | null): string {
  const safe = normalizeSafeHttpUrl(raw);
  if (!safe) return "";
  try {
    return new URL(safe).hostname.replace(/^www\./i, "").toLowerCase();
  } catch {
    return "";
  }
}

export function formatBookmarkUrlLabel(
  raw: string,
  mode: ListItemUrlDisplay,
): string {
  const safe = normalizeSafeHttpUrl(raw);
  if (!safe || mode === "off" || mode === "icon") return "";
  if (mode === "domain") {
    return getCleanUrlDomain(safe) || formatUrlDisplayLabel(safe);
  }
  // mode === "full": readable URL without protocol clutter or trailing slash
  return safe.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, "");
}

export const TABLE_LIST_COL_WIDTHS = {
  urlDomain: 148,
  urlFull: 210,
  urlIcon: 52,
  status: 112,
  tags: 164,
  topics: 136,
  linkedNotes: 68,
  dueDate: 96,
  createdDate: 96,
  actions: 48,
} as const;

export const CopyUrlButton: React.FC<{
  url: string;
  onCopyUrl?: (url: string) => void;
  className?: string;
}> = ({ url, onCopyUrl, className = "" }) => {
  const [copied, setCopied] = useState(false);
  const safeUrl = normalizeSafeHttpUrl(url);
  if (!safeUrl) return null;

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        if (onCopyUrl) {
          onCopyUrl(safeUrl);
        } else {
          void navigator.clipboard?.writeText(safeUrl);
        }
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1500);
      }}
      title={copied ? "Copied URL" : "Copy URL"}
      aria-label={copied ? "Copied URL" : "Copy URL"}
      className={`h-5 w-5 rounded flex items-center justify-center shrink-0 transition-opacity hover:bg-[var(--bg-surface-hover)] cursor-pointer ${className}`}
      style={{ color: copied ? "var(--success)" : "var(--text-muted)" }}
    >
      {copied ? (
        <Check className="w-3 h-3" />
      ) : (
        <Copy className="w-3 h-3" />
      )}
    </button>
  );
};

export const BookmarkThumbTile: React.FC<{
  item: ListItem;
  coverSrc?: string | null;
  itemList?: ListCollection;
  size?: "sm" | "cover";
  aspectClass?: string;
  isDone?: boolean;
}> = ({
  item,
  coverSrc,
  itemList,
  size = "sm",
  aspectClass = "aspect-video",
  isDone = false,
}) => {
  const [failedCover, setFailedCover] = useState<string | null>(null);
  const [failedFavicon, setFailedFavicon] = useState<string | null>(null);
  const listAccentColor = itemList?.color || DEFAULT_LIST_COLOR;
  const domain = getCleanUrlDomain(item.url);
  const monogram = (domain || item.title || "?").trim().charAt(0).toUpperCase();
  const safeFavicon =
    item.faviconUrl &&
    (item.faviconUrl.startsWith("data:image/") ||
      item.faviconUrl.startsWith("http://") ||
      item.faviconUrl.startsWith("https://"))
      ? item.faviconUrl
      : "";
  const showCover = Boolean(coverSrc && failedCover !== coverSrc);
  const showFavicon = Boolean(safeFavicon && failedFavicon !== safeFavicon);
  const palette = getDeterministicBannerPalette(domain || item.id);
  const useMonogramStyle = isBookmarkList(itemList) || Boolean(domain);

  if (size === "sm") {
    return (
      <div
        className={`w-[26px] h-[26px] rounded-md overflow-hidden border shrink-0 flex items-center justify-center ${
          isDone ? "opacity-60" : ""
        }`}
        style={{
          borderColor: "var(--border-subtle)",
          background: showCover
            ? "var(--bg-surface-subtle)"
            : useMonogramStyle
              ? palette.bg
              : `color-mix(in srgb, ${listAccentColor} 10%, var(--bg-surface-subtle))`,
        }}
      >
        {showCover && coverSrc ? (
          <img
            src={coverSrc}
            alt=""
            draggable={false}
            referrerPolicy="no-referrer"
            loading="lazy"
            onError={() => setFailedCover(coverSrc)}
            className="w-full h-full object-cover select-none"
          />
        ) : showFavicon && safeFavicon ? (
          <img
            src={safeFavicon}
            alt=""
            draggable={false}
            referrerPolicy="no-referrer"
            loading="lazy"
            onError={() => setFailedFavicon(safeFavicon)}
            className="w-4 h-4 object-contain select-none"
          />
        ) : useMonogramStyle ? (
          <span
            className="text-[11px] font-bold leading-none select-none"
            style={{ color: palette.fg }}
          >
            {monogram}
          </span>
        ) : (
          <CollectionIcon
            name={resolveSpaceOrListIcon(itemList?.icon, "ListChecks")}
            className="w-3.5 h-3.5"
            style={{ color: listAccentColor }}
          />
        )}
      </div>
    );
  }

  return (
    <div
      className={`relative ${aspectClass} w-full rounded-t-[11px] overflow-hidden border-b shrink-0 flex items-center justify-center`}
      style={{
        background: useMonogramStyle
          ? palette.bg
          : `color-mix(in srgb, ${listAccentColor} 9%, var(--bg-surface-subtle))`,
        borderColor: "var(--border-subtle)",
      }}
    >
      {useMonogramStyle ? (
        <div
          className={`flex flex-col items-center justify-center gap-2 ${
            isDone ? "opacity-55" : ""
          }`}
        >
          {showFavicon && safeFavicon ? (
            <div
              className="w-11 h-11 rounded-xl border flex items-center justify-center shadow-xs"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <img
                src={safeFavicon}
                alt=""
                draggable={false}
                referrerPolicy="no-referrer"
                loading="lazy"
                onError={() => setFailedFavicon(safeFavicon)}
                className="w-6 h-6 object-contain select-none"
              />
            </div>
          ) : (
            <div
              className="w-12 h-12 rounded-xl border flex items-center justify-center font-display text-2xl font-bold select-none"
              style={{
                backgroundColor:
                  "color-mix(in srgb, var(--bg-elevated) 78%, transparent)",
                borderColor: "var(--border-subtle)",
                color: palette.fg,
              }}
            >
              {monogram}
            </div>
          )}
          {domain && (
            <span
              className="text-[11px] font-medium tracking-tight max-w-[80%] truncate"
              style={{ color: palette.fg }}
            >
              {domain}
            </span>
          )}
        </div>
      ) : (
        <CollectionIcon
          name={resolveSpaceOrListIcon(itemList?.icon, "ListChecks")}
          className={`w-8 h-8 transition-transform duration-150 group-hover:scale-105 ${
            isDone ? "opacity-55" : "opacity-85"
          }`}
          style={{ color: listAccentColor }}
        />
      )}
    </div>
  );
};

export function useTouchLongPress(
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
  isSearchHighlighted?: boolean;
  isChecked: boolean;
  selectionActive: boolean;
  visibility?: ListsItemVisibility;
  cardStyle?: ListsCardStyle;
  colorCardsByStatus?: boolean;
  truncateTitles?: boolean;
  snippet?: string | null;
  linkedNotesCount?: number;
  resumeLabel: string | null;
  bookLink: BookNoteLink | null;
  linkedBookTitle?: string | null;
  statusMeta: ItemCardStatusMeta;
  isStatusMenuOpen?: boolean;
  renderStatusButton: () => React.ReactNode;
  dragHandle: React.ReactNode;
  dragBindings: Record<string, unknown>;
  onOpenInspector: () => void;
  onOpenTab: (activate?: boolean) => void;
  onToggleSelection: () => void;
  onOpenContextMenu: (e: React.MouseEvent) => void;
  onOpenMobileActionSheet?: (item: ListItem) => void;
  onPlayYouTube: () => void;
  onJumpToBook?: (bookLink: BookNoteLink) => void;
  onCopyUrl?: (url: string) => void;
  onInlineUpdateTitle?: (nextTitle: string) => void;
  onInlineUpdateDueDate?: (nextDateKey: string) => void;
}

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
  isSearchHighlighted = false,
  isChecked,
  selectionActive,
  visibility = DEFAULT_LISTS_ITEM_VISIBILITY,
  truncateTitles = true,
  snippet,
  linkedNotesCount = 0,
  statusMeta,
  renderStatusButton,
  dragHandle,
  dragBindings,
  onOpenInspector,
  onOpenTab,
  onToggleSelection,
  onOpenContextMenu,
  onOpenMobileActionSheet,
  onCopyUrl,
  onInlineUpdateDueDate,
}) => {
  const isResourceItem = isReferenceList(itemList);
  const isDone = !isResourceItem && item.status === "done";
  const { src: coverSrc } = useListItemCover(item);
  const safeUrl = normalizeSafeHttpUrl(item.url);
  const urlMode = visibility.urlDisplay ?? "domain";
  const showUrlCol = urlMode !== "off";
  const dueKey = item.scheduledAt ? item.scheduledAt.slice(0, 10) : "";
  const isOverdue =
    Boolean(dueKey) &&
    dueKey < todayKey &&
    !isResourceItem &&
    item.status !== "done" &&
    item.status !== "dropped";
  const dueLabel = dueKey ? formatCompactDayHeading(dueKey) : null;
  const createdKey = item.createdAt ? item.createdAt.slice(0, 10) : "";
  const createdLabel = createdKey ? formatCompactDayHeading(createdKey) : null;
  const showStatusCol = isResourceItem
    ? visibility.resourceBadge
    : visibility.status;
  const cleanSnippet = visibility.content && snippet?.trim() ? snippet.trim() : "";
  const providerLabel = visibility.subtitle ? getListItemProvider(item) : "";
  const tagsList = (item.tags || []).map((t) => t.replace(/^#/, "").trim()).filter(Boolean);
  const topicsList = (item.topics || []).map((t) => t.trim()).filter(Boolean);
  const urlColWidth =
    urlMode === "full"
      ? TABLE_LIST_COL_WIDTHS.urlFull
      : urlMode === "icon"
        ? TABLE_LIST_COL_WIDTHS.urlIcon
        : TABLE_LIST_COL_WIDTHS.urlDomain;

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
      if (onOpenMobileActionSheet) {
        onOpenMobileActionSheet(item);
        return;
      }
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
      data-list-item-id={item.id}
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
        if (selectionActive) {
          e.preventDefault();
          e.stopPropagation();
          onToggleSelection();
          return;
        }
        if (e.ctrlKey || e.metaKey) {
          e.preventDefault();
          e.stopPropagation();
          onOpenTab(true);
          return;
        }
        onOpenInspector();
      }}
      onDoubleClick={(e) => {
        if (selectionActive) return;
        e.preventDefault();
        e.stopPropagation();
        onToggleSelection();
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
      className={`group relative flex items-center gap-3 px-3 min-h-[42px] py-1.5 cursor-pointer transition-colors hover:bg-[var(--bg-surface-subtle)] ${
        isCustomSort ? "cursor-grab active:cursor-grabbing" : ""
      } ${isDragging ? "opacity-45 bg-[var(--accent-soft)]" : isDone ? "opacity-65" : ""} ${
        isSearchHighlighted
          ? "ring-2 ring-[var(--accent)] rounded-lg bg-[var(--accent-soft)]/50"
          : isKeyboardFocused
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

      {/* Col 1: Controls + Thumbnail + Title (+ Subtitle + 1-line Snippet) */}
      <div
        className={`flex ${
          truncateTitles && !cleanSnippet ? "items-center" : "items-center"
        } gap-2 min-w-[240px] flex-1`}
      >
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
        {visibility.cover && (
          <BookmarkThumbTile
            item={item}
            coverSrc={coverSrc}
            itemList={itemList}
            size="sm"
            isDone={isDone}
          />
        )}
        {visibility.status && !isResourceItem && renderStatusButton()}
        <div className="min-w-0 flex-1 flex flex-col justify-center">
          <div
            className={`min-w-0 ${
              truncateTitles
                ? "flex items-center gap-2"
                : "flex flex-wrap items-baseline gap-x-2 gap-y-0.5"
            }`}
          >
            <span
              title={item.title}
              className={`text-[13px] font-medium leading-snug ${
                truncateTitles
                  ? "truncate min-w-0"
                  : "whitespace-normal break-words"
              } ${isDone ? "line-through" : ""}`}
              style={{
                color: isSelectedForEdit ? "var(--accent)" : "var(--text-primary)",
              }}
            >
              {item.title}
            </span>
            {providerLabel && (
              <span
                className="text-[11.5px] truncate max-w-[180px] shrink-0"
                style={{ color: "var(--text-muted)" }}
              >
                · {providerLabel}
              </span>
            )}
          </div>
          {cleanSnippet && (
            <span
              className="text-[11.5px] leading-snug truncate"
              style={{ color: "var(--text-muted)" }}
            >
              {cleanSnippet}
            </span>
          )}
        </div>
      </div>

      {/* Col: URL / Domain */}
      {showUrlCol && (
        <div
          className="flex items-center gap-1 shrink-0 min-w-0"
          style={{ width: urlColWidth }}
        >
          {safeUrl ? (
            <>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  openExternalUrlSafely(safeUrl);
                }}
                title={`Open ${safeUrl}`}
                className={`inline-flex items-center gap-1 min-w-0 hover:underline cursor-pointer ${
                  urlMode === "icon" ? "justify-center w-6 h-6 rounded hover:bg-[var(--bg-surface-hover)]" : "flex-1"
                }`}
                style={{ color: "var(--text-secondary)" }}
              >
                <Globe className="w-3 h-3 shrink-0 opacity-70" />
                {urlMode !== "icon" && (
                  <span className="text-xs truncate">
                    {formatBookmarkUrlLabel(safeUrl, urlMode)}
                  </span>
                )}
              </button>
              {urlMode !== "icon" && (
                <CopyUrlButton
                  url={safeUrl}
                  onCopyUrl={onCopyUrl}
                  className="opacity-0 group-hover:opacity-100 focus:opacity-100"
                />
              )}
            </>
          ) : (
            <span className="text-xs" style={{ color: "var(--text-muted)" }}>
              —
            </span>
          )}
        </div>
      )}

      {/* Col: Status / Type Label */}
      {showStatusCol && (
        <div
          className="flex items-center shrink-0 text-xs truncate"
          style={{
            width: TABLE_LIST_COL_WIDTHS.status,
            color: isResourceItem ? "var(--text-secondary)" : statusMeta.color,
          }}
        >
          <span className="truncate">
            {isResourceItem
              ? item.resourceType?.trim() || (isBookmarkList(itemList) ? "Bookmark" : "Resource")
              : statusMeta.label}
          </span>
        </div>
      )}

      {/* Col: Tags (badges without '#', +N overflow) */}
      {visibility.tags && (
        <div
          className="flex items-center gap-1 shrink-0 min-w-0 overflow-hidden"
          style={{ width: TABLE_LIST_COL_WIDTHS.tags }}
        >
          {tagsList.length > 0 ? (
            <>
              {tagsList.slice(0, 2).map((tag) => (
                <span
                  key={tag}
                  className="px-1.5 py-0.5 rounded text-[11px] font-medium truncate max-w-[74px]"
                  style={{
                    backgroundColor: "var(--bg-surface-subtle)",
                    color: "var(--text-secondary)",
                    border: "1px solid var(--border-subtle)",
                  }}
                >
                  {tag}
                </span>
              ))}
              {tagsList.length > 2 && (
                <span
                  className="text-[11px] font-mono tabular-nums shrink-0"
                  style={{ color: "var(--text-muted)" }}
                  title={tagsList.slice(2).join(", ")}
                >
                  +{tagsList.length - 2}
                </span>
              )}
            </>
          ) : (
            <span className="text-xs" style={{ color: "var(--text-muted)" }}>
              —
            </span>
          )}
        </div>
      )}

      {/* Col: Topics */}
      {visibility.topics && (
        <div
          className="flex items-center gap-1 shrink-0 min-w-0 overflow-hidden"
          style={{ width: TABLE_LIST_COL_WIDTHS.topics }}
        >
          {topicsList.length > 0 ? (
            <>
              <span
                className="text-xs truncate"
                style={{ color: "var(--text-secondary)" }}
                title={topicsList.join(", ")}
              >
                {topicsList[0]}
              </span>
              {topicsList.length > 1 && (
                <span
                  className="text-[11px] font-mono tabular-nums shrink-0"
                  style={{ color: "var(--text-muted)" }}
                >
                  +{topicsList.length - 1}
                </span>
              )}
            </>
          ) : (
            <span className="text-xs" style={{ color: "var(--text-muted)" }}>
              —
            </span>
          )}
        </div>
      )}

      {/* Col: Linked Notes */}
      {visibility.linkedNotes && (
        <div
          className="flex items-center justify-end gap-1 shrink-0 text-xs font-mono tabular-nums"
          style={{
            width: TABLE_LIST_COL_WIDTHS.linkedNotes,
            color: linkedNotesCount > 0 ? "var(--text-secondary)" : "var(--text-muted)",
          }}
        >
          {linkedNotesCount > 0 ? (
            <>
              <FileText className="w-3 h-3 shrink-0 opacity-70" />
              <span>{linkedNotesCount}</span>
            </>
          ) : (
            <span>—</span>
          )}
        </div>
      )}

      {/* Col: Due Date */}
      {visibility.dueDate && (
        <div
          className="relative flex items-center justify-end shrink-0"
          style={{ width: TABLE_LIST_COL_WIDTHS.dueDate }}
        >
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

      {/* Col: Created Date */}
      {visibility.createdDate && (
        <div
          className="flex items-center justify-end shrink-0 text-xs font-mono tabular-nums truncate"
          style={{
            width: TABLE_LIST_COL_WIDTHS.createdDate,
            color: "var(--text-muted)",
          }}
        >
          <span>{createdLabel || "—"}</span>
        </div>
      )}

      {/* Col: Actions */}
      <div
        className="shrink-0 flex items-center justify-end"
        style={{ width: TABLE_LIST_COL_WIDTHS.actions }}
      >
        {visibility.moreActions && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenContextMenu(e);
            }}
            title="More actions"
            aria-label="Item actions"
            className="h-8 w-8 sm:h-6 sm:w-6 flex items-center justify-center rounded-md hover:bg-[var(--bg-surface-hover)] cursor-pointer md:opacity-55 md:group-hover:opacity-100"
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
  isSearchHighlighted = false,
  isChecked,
  selectionActive,
  visibility = DEFAULT_LISTS_ITEM_VISIBILITY,
  cardStyle = "editorial",
  colorCardsByStatus = false,
  truncateTitles = true,
  snippet,
  linkedNotesCount = 0,
  resumeLabel,
  bookLink,
  linkedBookTitle,
  statusMeta,
  isStatusMenuOpen = false,
  renderStatusButton,
  dragHandle,
  dragBindings,
  onOpenInspector,
  onOpenTab,
  onToggleSelection,
  onOpenContextMenu,
  onOpenMobileActionSheet,
  onPlayYouTube,
  onJumpToBook,
  onCopyUrl,
}) => {
  const isResourceItem = isReferenceList(itemList);
  const { src } = useListItemCover(item);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const ytCourseInfo = item.url ? parseYouTubeCourseUrl(item.url) : null;
  const validUrl = normalizeSafeHttpUrl(item.url);
  const urlMode = visibility.urlDisplay ?? "domain";
  const isDone = !isResourceItem && item.status === "done";

  const showYouTubeCover = Boolean(ytCourseInfo) && !item.coverUrl;
  const showImageCover =
    (!ytCourseInfo || Boolean(item.coverUrl)) &&
    Boolean(src && failedSrc !== src);
  const hasRealMedia = showYouTubeCover || showImageCover;

  const dueKey = item.scheduledAt ? item.scheduledAt.slice(0, 10) : "";
  const isOverdue =
    Boolean(dueKey) &&
    dueKey < todayKey &&
    !isResourceItem &&
    item.status !== "done" &&
    item.status !== "dropped";
  const dueLabel = dueKey ? formatCompactDayHeading(dueKey) : null;
  const createdKey = item.createdAt ? item.createdAt.slice(0, 10) : "";
  const createdLabel = createdKey ? formatCompactDayHeading(createdKey) : null;

  const showResourceLabel =
    visibility.resourceBadge &&
    isResourceItem &&
    Boolean(item.resourceType?.trim());
  const showDueDate = visibility.dueDate && Boolean(dueLabel);
  const showCreatedDate = visibility.createdDate && Boolean(createdLabel);
  const showTags =
    visibility.tags && Boolean(item.tags && item.tags.length > 0);
  const showTopics =
    visibility.topics && Boolean(item.topics && item.topics.length > 0);
  const showLinkedNotes = visibility.linkedNotes && linkedNotesCount > 0;
  const showExternalLink =
    urlMode !== "off" && Boolean(validUrl && !ytCourseInfo);
  const showBookLink =
    urlMode !== "off" && Boolean(bookLink && linkedBookTitle && onJumpToBook);
  const snippetBody = visibility.content && snippet?.trim() ? snippet.trim() : "";
  const providerBody = visibility.subtitle ? getListItemProvider(item) : "";
  const secondaryBody = snippetBody || providerBody;
  const showProviderInFooter = Boolean(providerBody && snippetBody);
  const allCleanTags = (item.tags || [])
    .map((t) => t.replace(/^#/, "").trim())
    .filter(Boolean);
  const allCleanTopics = (item.topics || []).map((t) => t.trim()).filter(Boolean);
  const hasVisibleTags = visibility.tags && allCleanTags.length > 0;
  const hasVisibleTopics = visibility.topics && allCleanTopics.length > 0;
  const hasBadgeRow = hasVisibleTags || hasVisibleTopics;
  const hasMetaRow = Boolean(
    showProviderInFooter ||
      showDueDate ||
      showCreatedDate ||
      showLinkedNotes ||
      showBookLink,
  );

  const hasFooterMeta =
    !visibility.hideGridFooter && (hasBadgeRow || hasMetaRow);

  const statusTint = colorCardsByStatus
    ? getStatusCardTint(item.status, isResourceItem)
    : null;

  const cardSurfaceStyle: React.CSSProperties = {
    backgroundColor: isChecked
      ? "var(--accent-soft)"
      : statusTint
        ? statusTint.backgroundColor
        : isSelectedForEdit
          ? "var(--bg-surface-subtle)"
          : "var(--bg-surface)",
    borderColor:
      isSearchHighlighted || isDropTarget || isChecked || isSelectedForEdit
        ? "var(--accent)"
        : statusTint
          ? statusTint.borderColor
          : "var(--border-subtle)",
  };
  const doneOpacityCls = isDone
    ? colorCardsByStatus
      ? "opacity-85"
      : "opacity-65"
    : "";
  const highlightRingCls = isSearchHighlighted
    ? "ring-2 ring-[var(--accent)]"
    : "";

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

  const renderUrlLine = () => {
    if (!showExternalLink || !validUrl) return null;
    const label = formatBookmarkUrlLabel(validUrl, urlMode);
    return (
      <div className="flex items-center gap-1 min-w-0 text-[11.5px]">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            openExternalUrlSafely(validUrl);
          }}
          title={`Open ${validUrl}`}
          className="inline-flex items-center gap-1 min-w-0 hover:text-[var(--text-primary)] hover:underline cursor-pointer"
          style={{ color: "var(--text-muted)" }}
        >
          <Globe className="w-3 h-3 shrink-0 opacity-75" />
          {urlMode !== "icon" && label && (
            <span className="truncate">{label}</span>
          )}
          {urlMode === "icon" && (
            <ExternalLink className="w-2.5 h-2.5 shrink-0 opacity-60" />
          )}
        </button>
        <CopyUrlButton
          url={validUrl}
          onCopyUrl={onCopyUrl}
          className="opacity-0 group-hover:opacity-100 focus:opacity-100"
        />
      </div>
    );
  };

  const renderCleanMetadataFooter = (_withBorder = false) => {
    if (!hasFooterMeta) return null;
    const visibleTags = allCleanTags.slice(0, 3);
    const overflowTagsCount = Math.max(0, allCleanTags.length - visibleTags.length);
    const visibleTopics = allCleanTopics.slice(0, 2);
    const overflowTopicsCount = Math.max(
      0,
      allCleanTopics.length - visibleTopics.length,
    );

    return (
      <div
        className="pt-1 flex flex-col gap-1.5 min-w-0"
        style={{ color: "var(--text-muted)" }}
      >
        {hasBadgeRow && (
          <div className="flex flex-wrap items-center gap-1 min-w-0">
            {hasVisibleTags && (
              <>
                {visibleTags.map((tag) => (
                  <span
                    key={`tag:${tag}`}
                    title={tag}
                    className="inline-flex items-center max-w-[120px] truncate rounded-md px-1.5 py-0.5 text-[10.5px] font-medium leading-tight border"
                    style={{
                      backgroundColor: "var(--bg-surface-subtle)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-secondary)",
                    }}
                  >
                    {tag}
                  </span>
                ))}
                {overflowTagsCount > 0 && (
                  <span
                    title={allCleanTags.slice(3).join(", ")}
                    className="inline-flex items-center rounded-md px-1.5 py-0.5 text-[10.5px] font-mono tabular-nums leading-tight border shrink-0"
                    style={{
                      backgroundColor: "var(--bg-surface-subtle)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-muted)",
                    }}
                  >
                    +{overflowTagsCount}
                  </span>
                )}
              </>
            )}

            {hasVisibleTopics && (
              <>
                {visibleTopics.map((topic) => (
                  <span
                    key={`topic:${topic}`}
                    title={topic}
                    className="inline-flex items-center max-w-[120px] truncate rounded-md px-1.5 py-0.5 text-[10.5px] font-medium leading-tight border"
                    style={{
                      backgroundColor: "var(--accent-soft)",
                      borderColor:
                        "color-mix(in srgb, var(--accent) 26%, transparent)",
                      color: "var(--accent)",
                    }}
                  >
                    {topic}
                  </span>
                ))}
                {overflowTopicsCount > 0 && (
                  <span
                    title={allCleanTopics.slice(2).join(", ")}
                    className="inline-flex items-center rounded-md px-1.5 py-0.5 text-[10.5px] font-mono tabular-nums leading-tight border shrink-0"
                    style={{
                      backgroundColor: "var(--accent-soft)",
                      borderColor:
                        "color-mix(in srgb, var(--accent) 26%, transparent)",
                      color: "var(--accent)",
                    }}
                  >
                    +{overflowTopicsCount}
                  </span>
                )}
              </>
            )}
          </div>
        )}

        {hasMetaRow && (
          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-[11px] tabular-nums min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0">
              {showProviderInFooter && (
                <span
                  className="truncate max-w-[140px]"
                  style={{ color: "var(--text-secondary)" }}
                >
                  {providerBody}
                </span>
              )}
              {showDueDate && dueLabel && (
                <span
                  className="inline-flex items-center gap-1 font-mono"
                  style={{
                    color: isOverdue
                      ? "var(--danger)"
                      : "var(--text-secondary)",
                  }}
                >
                  <Calendar className="w-3 h-3 shrink-0 opacity-70" />
                  <span>{dueLabel}</span>
                </span>
              )}
              {showCreatedDate && createdLabel && (
                <span className="font-mono opacity-80">{createdLabel}</span>
              )}
              {showLinkedNotes && (
                <span className="inline-flex items-center gap-1">
                  <FileText className="w-3 h-3 shrink-0 opacity-70" />
                  <span>{linkedNotesCount}</span>
                </span>
              )}
            </div>

            {showBookLink && bookLink && linkedBookTitle && onJumpToBook && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onJumpToBook(bookLink);
                }}
                title={`Open "${linkedBookTitle}" in Library`}
                className="inline-flex items-center gap-1 hover:underline cursor-pointer max-w-[130px] shrink-0"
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

  const renderMediaFrame = (aspectClass: string) => {
    if (showYouTubeCover && ytCourseInfo) {
      return (
        <div
          onClick={(e) => {
            e.stopPropagation();
            onPlayYouTube();
          }}
          className={`relative ${aspectClass} w-full rounded-t-[11px] overflow-hidden border-b shrink-0 group/thumb cursor-pointer`}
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
              draggable={false}
              referrerPolicy="no-referrer"
              onError={() => setFailedSrc(ytCourseInfo.thumbnailUrl)}
              className={`w-full h-full object-cover select-none transition-transform duration-200 group-hover/thumb:scale-[1.03] ${
                isDone ? "opacity-60 grayscale-[55%]" : ""
              }`}
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center">
              <Play className="w-7 h-7" style={{ color: "var(--accent)" }} />
            </div>
          )}
          {urlMode !== "off" && (
            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent flex items-end justify-between p-3">
              <span
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-fg)",
                }}
              >
                <Play className="w-3 h-3 fill-current" />
                <span>{resumeLabel ? "Resume" : "Play"}</span>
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
          className={`relative ${aspectClass} w-full rounded-t-[11px] overflow-hidden border-b shrink-0`}
          style={{
            backgroundColor: "var(--bg-surface-subtle)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <img
            src={src}
            alt={item.title}
            draggable={false}
            referrerPolicy="no-referrer"
            loading="lazy"
            onError={() => setFailedSrc(src)}
            className={`w-full h-full object-cover select-none transition-transform duration-200 group-hover:scale-[1.02] ${
              isDone ? "opacity-60 grayscale-[55%]" : ""
            }`}
          />
        </div>
      );
    }

    return null;
  };

  const renderCoverSlot = (aspectClass: string) => (
    <div className="relative">
      {hasRealMedia ? (
        renderMediaFrame(aspectClass)
      ) : (
        <BookmarkThumbTile
          item={item}
          coverSrc={null}
          itemList={itemList}
          size="cover"
          aspectClass={aspectClass}
          isDone={isDone}
        />
      )}

      {visibility.status && !isResourceItem && (
        <div
          onClick={(e) => e.stopPropagation()}
          className={`absolute top-2.5 left-2.5 rounded-lg border backdrop-blur-md shadow-sm p-0.5 ${
            isStatusMenuOpen ? "z-50" : "z-10 focus-within:z-50"
          }`}
          style={{
            backgroundColor:
              "color-mix(in srgb, var(--bg-elevated) 84%, transparent)",
            borderColor:
              "color-mix(in srgb, var(--border-strong) 55%, transparent)",
          }}
        >
          {renderStatusButton()}
        </div>
      )}

      <div className="absolute top-2.5 right-2.5 z-10">
        {renderHoverControls(true)}
      </div>
    </div>
  );

  const gridLongPress = useTouchLongPress((clientX, clientY) => {
    if (onOpenMobileActionSheet) {
      onOpenMobileActionSheet(item);
      return;
    }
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
    "data-list-item-id": item.id,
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
      if (selectionActive) {
        e.preventDefault();
        e.stopPropagation();
        onToggleSelection();
        return;
      }
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        e.stopPropagation();
        onOpenTab(true);
        return;
      }
      onOpenInspector();
    },
    onDoubleClick: (e: React.MouseEvent<HTMLDivElement>) => {
      if (selectionActive) return;
      e.preventDefault();
      e.stopPropagation();
      onToggleSelection();
    },
    onContextMenu: (e: React.MouseEvent<HTMLDivElement>) => {
      e.preventDefault();
      onOpenContextMenu(e);
    },
  };

  /* ------------------------------------------------------------------
   * VARIANT 1: BENTO — Compact Horizontal Tile (Left text + Right square cover)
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
    const hasRightCover = Boolean(visibility.cover && thumbSrc);
    const hasMetaOrResource = hasFooterMeta || showResourceLabel;

    return (
      <div
        {...commonCardEvents}
        style={cardSurfaceStyle}
        className={`group relative rounded-xl border p-3 cursor-pointer transition-all duration-150 hover:border-[var(--border-strong)] flex items-stretch justify-between gap-3 ${
          isCustomSort ? "cursor-grab active:cursor-grabbing" : ""
        } ${isDragging ? "opacity-45 scale-[0.98]" : doneOpacityCls} ${
          isDropTarget ? "ring-1 ring-[var(--accent)]/60" : ""
        } ${highlightRingCls}`}
      >
        {renderDropBar()}

        {/* Left-Aligned Content Column */}
        <div className="flex-1 min-w-0 flex flex-col justify-between gap-1.5">
          <div className="space-y-0.5 min-w-0">
            <div
              className={`flex ${
                truncateTitles ? "items-center" : "items-start"
              } justify-between gap-1.5 min-w-0`}
            >
              <div
                className={`flex ${
                  truncateTitles ? "items-center" : "items-start"
                } gap-1.5 min-w-0 flex-1`}
              >
                {visibility.dragHandle ? dragHandle : null}
                <h3
                  title={item.title}
                  className={`text-[13.5px] font-semibold leading-snug min-w-0 flex-1 ${
                    truncateTitles
                      ? "truncate"
                      : "whitespace-normal break-words"
                  } ${isDone ? "line-through" : ""}`}
                  style={{
                    color: isSelectedForEdit
                      ? "var(--accent)"
                      : "var(--text-primary)",
                  }}
                >
                  {item.title}
                </h3>
              </div>
              {renderHoverControls(false)}
            </div>

            {secondaryBody && (
              <p
                className="text-xs line-clamp-1"
                style={{ color: "var(--text-muted)" }}
              >
                {secondaryBody}
              </p>
            )}
            {renderUrlLine()}
          </div>

          {hasMetaOrResource && (
            <div className="space-y-0.5 min-w-0">
              {showResourceLabel && (
                <div
                  className="text-[11px] font-medium truncate"
                  style={{ color: "var(--text-secondary)" }}
                >
                  {item.resourceType!.trim()}
                </div>
              )}
              {renderCleanMetadataFooter(false)}
            </div>
          )}
        </div>

        {/* Far-Right Square Cover (with dashed placeholder + hover status overlay) */}
        <div
          onClick={(e) => {
            if (hasRightCover && ytCourseInfo) {
              e.stopPropagation();
              onPlayYouTube();
            }
          }}
          className={`relative w-14 h-14 sm:w-[62px] sm:h-[62px] rounded-lg shrink-0 overflow-hidden flex items-center justify-center self-center ${
            hasRightCover
              ? "border"
              : "border border-dashed"
          } ${hasRightCover && ytCourseInfo ? "cursor-pointer" : ""}`}
          style={{
            backgroundColor: hasRightCover
              ? "var(--bg-surface-subtle)"
              : "color-mix(in srgb, var(--bg-surface-subtle) 65%, transparent)",
            borderColor: hasRightCover
              ? "var(--border-subtle)"
              : "var(--border-strong)",
          }}
        >
          {hasRightCover && thumbSrc ? (
            <>
              <img
                src={thumbSrc}
                alt={item.title}
                draggable={false}
                referrerPolicy="no-referrer"
                loading="lazy"
                onError={() => setFailedSrc(thumbSrc)}
                className={`w-full h-full object-cover select-none ${
                  isDone ? "opacity-65 grayscale-[35%]" : ""
                }`}
              />
              {ytCourseInfo && (
                <span className="pointer-events-none absolute bottom-1 right-1 w-4 h-4 rounded-full bg-black/60 flex items-center justify-center">
                  <Play className="w-2.5 h-2.5 text-white fill-white" />
                </span>
              )}
            </>
          ) : (
            <span
              aria-hidden="true"
              className={`flex items-center justify-center transition-opacity duration-150 ${
                !isResourceItem && visibility.status
                  ? "opacity-40 sm:opacity-35 sm:group-hover:opacity-0"
                  : "opacity-35"
              }`}
              style={{ color: "var(--text-muted)" }}
            >
              {ytCourseInfo ? (
                <Play className="w-4 h-4" />
              ) : showExternalLink ? (
                <Globe className="w-4 h-4" />
              ) : (
                <FileText className="w-4 h-4" />
              )}
            </span>
          )}

          {!isResourceItem && visibility.status && (
            <div
              className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-100 sm:opacity-0 sm:group-hover:opacity-100 focus-within:opacity-100 transition-opacity duration-150 backdrop-blur-[1.5px]"
              style={{
                backgroundColor: hasRightCover
                  ? "color-mix(in srgb, var(--bg-elevated) 78%, transparent)"
                  : "color-mix(in srgb, var(--bg-elevated) 65%, transparent)",
              }}
            >
              <div className="pointer-events-auto">{renderStatusButton()}</div>
            </div>
          )}
        </div>
      </div>
    );
  }

  /* ------------------------------------------------------------------
   * VARIANT 2: QUIET — Airy Editorial Card (Generous padding & quiet controls)
   * ------------------------------------------------------------------ */
  if (cardStyle === "quiet") {
    return (
      <div
        {...commonCardEvents}
        style={cardSurfaceStyle}
        className={`group relative rounded-xl border p-5 cursor-pointer transition-all duration-150 hover:border-[var(--border-strong)] flex flex-col justify-between gap-3.5 ${
          isCustomSort ? "cursor-grab active:cursor-grabbing" : ""
        } ${isDragging ? "opacity-45 scale-[0.98]" : doneOpacityCls} ${
          isDropTarget ? "ring-1 ring-[var(--accent)]/60" : ""
        } ${highlightRingCls}`}
      >
        {renderDropBar()}
        <div className="space-y-2">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-2 min-w-0 flex-1">
              {visibility.dragHandle ? (
                <div className="opacity-100 sm:opacity-0 sm:group-hover:opacity-100 focus-within:opacity-100 transition-opacity shrink-0">
                  {dragHandle}
                </div>
              ) : null}
              {visibility.status && !isResourceItem && (
                <div className="opacity-65 group-hover:opacity-100 focus-within:opacity-100 transition-opacity shrink-0">
                  {renderStatusButton()}
                </div>
              )}
              <div className="min-w-0 flex-1 space-y-0.5">
                {showResourceLabel && (
                  <div
                    className="text-[11px] font-medium truncate opacity-70 group-hover:opacity-100 transition-opacity"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {item.resourceType!.trim()}
                  </div>
                )}
                <h3
                  title={item.title}
                  className={`text-[15.5px] font-semibold leading-snug tracking-[-0.01em] pt-0.5 ${
                    truncateTitles
                      ? "truncate"
                      : "whitespace-normal break-words"
                  } ${isDone ? "line-through" : ""}`}
                  style={{
                    color: isSelectedForEdit
                      ? "var(--accent)"
                      : "var(--text-primary)",
                    textWrap: truncateTitles ? undefined : "balance",
                  }}
                >
                  {item.title}
                </h3>
              </div>
            </div>
            {renderHoverControls(false)}
          </div>

          {secondaryBody && (
            <p
              className="text-[12.5px] leading-relaxed line-clamp-3 pl-0.5"
              style={{ color: "var(--text-secondary)" }}
            >
              {secondaryBody}
            </p>
          )}
          <div className="pl-0.5">{renderUrlLine()}</div>
        </div>

        {hasFooterMeta && (
          <div className="opacity-70 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
            {renderCleanMetadataFooter(false)}
          </div>
        )}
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
        className={`group relative rounded-xl border cursor-pointer transition-all duration-150 hover:border-[var(--border-strong)] flex flex-col ${
          isCustomSort ? "cursor-grab active:cursor-grabbing" : ""
        } ${isDragging ? "opacity-45 scale-[0.98]" : doneOpacityCls} ${
          isDropTarget ? "ring-1 ring-[var(--accent)]/60" : ""
        } ${isStatusMenuOpen ? "z-40" : ""} ${highlightRingCls}`}
      >
        {renderDropBar()}
        {visibility.cover && renderCoverSlot("aspect-[16/10]")}

        <div className="p-3.5 sm:p-4 flex-1 flex flex-col justify-between gap-3">
          <div className="space-y-1.5">
            {showResourceLabel && (
              <div
                className="text-[11px] font-medium truncate"
                style={{ color: "var(--text-muted)" }}
              >
                {item.resourceType!.trim()}
              </div>
            )}
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-start gap-2 min-w-0 flex-1">
                {visibility.dragHandle ? dragHandle : null}
                {!visibility.cover && visibility.status && !isResourceItem && (
                  <div className="shrink-0">{renderStatusButton()}</div>
                )}
                <h3
                  title={item.title}
                  className={`text-sm font-semibold leading-snug pt-0.5 min-w-0 flex-1 ${
                    truncateTitles
                      ? "truncate"
                      : "whitespace-normal break-words"
                  } ${isDone ? "line-through" : ""}`}
                  style={{
                    color: isSelectedForEdit
                      ? "var(--accent)"
                      : "var(--text-primary)",
                    textWrap: truncateTitles ? undefined : "balance",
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
            {renderUrlLine()}
          </div>

          {renderCleanMetadataFooter(true)}
        </div>
      </div>
    );
  }

  /* ------------------------------------------------------------------
   * VARIANT 4: EDITORIAL (Default) — Adaptive Cover + Architectural Index
   * ------------------------------------------------------------------ */
  return (
    <div
      {...commonCardEvents}
      style={cardSurfaceStyle}
      className={`group relative rounded-xl border cursor-pointer transition-all duration-150 hover:border-[var(--border-strong)] flex flex-col ${
        isCustomSort ? "cursor-grab active:cursor-grabbing" : ""
      } ${isDragging ? "opacity-45 scale-[0.98]" : doneOpacityCls} ${
        isDropTarget ? "ring-1 ring-[var(--accent)]/60" : ""
      } ${isStatusMenuOpen ? "z-40" : ""} ${highlightRingCls}`}
    >
      {renderDropBar()}

      {visibility.cover && renderCoverSlot("aspect-video")}

      <div className="p-4 flex-1 flex flex-col justify-between gap-3">
        <div className="space-y-1.5 min-w-0">
          {showResourceLabel && (
            <div
              className="text-[11px] font-medium truncate"
              style={{ color: "var(--text-muted)" }}
            >
              {item.resourceType!.trim()}
            </div>
          )}

          {/* Primary Title + Optional Fallback Controls when Cover is Hidden */}
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-2 min-w-0 flex-1">
              {visibility.dragHandle ? dragHandle : null}
              {!visibility.cover && visibility.status && !isResourceItem && (
                <div className="shrink-0">{renderStatusButton()}</div>
              )}
              <h3
                title={item.title}
                className={`text-[15px] font-semibold leading-snug min-w-0 flex-1 ${
                  truncateTitles
                    ? "truncate"
                    : "whitespace-normal break-words"
                } ${isDone ? "line-through" : ""}`}
                style={{
                  color: isSelectedForEdit
                    ? "var(--accent)"
                    : "var(--text-primary)",
                  textWrap: truncateTitles ? undefined : "balance",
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
              style={{ color: "var(--text-secondary)" }}
            >
              {secondaryBody}
            </p>
          )}
          {renderUrlLine()}
        </div>

        {renderCleanMetadataFooter(true)}
      </div>
    </div>
  );
};

export const KanbanListCard: React.FC<CommonItemHandlersProps> = (props) => (
  <GridListCard
    {...props}
    isSingleCol
    cardStyle={props.cardStyle ?? "editorial"}
  />
);
