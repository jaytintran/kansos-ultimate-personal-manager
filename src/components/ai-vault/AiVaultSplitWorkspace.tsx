import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Calendar,
  Check,
  ChevronDown,
  ChevronRight,
  Cpu,
  FolderOpen,
  FolderPlus,
  LayoutGrid,
  MessageSquare,
  Plus,
  Search,
  SlidersHorizontal,
  Star,
  Table2,
  Tag,
  X,
} from "lucide-react";
import type {
  AiChatFolder,
  AiChatRecord,
  AiPlatform,
} from "../../types/aiVault";
import {
  AI_PLATFORM_META,
  formatAiChatDate,
  getAiFolderDescendantIds,
} from "./aiVaultUiUtils";
import { addDaysToKey, getTodayKey, toLocalDateKey } from "../../utils/date";
import { NotePageIcon } from "../IconLibrary";
import { TruncatedNoteTitle } from "../notes/TruncatedNoteTitle";

export type AiVaultSplitLens =
  | "auto"
  | "model_platform"
  | "tag_topic"
  | "favorites"
  | "date";

export type AiVaultSplitDensity = "default" | "compact";
export type AiVaultSplitBrowserLayout = "grid" | "table";

const SPLIT_WIDTH_KEY = "kanso_ai_vault_split_pane_width_v1";
const SPLIT_DENSITY_KEY = "kanso_ai_vault_split_pane_density_v1";
const SPLIT_LENS_KEY = "kanso_ai_vault_split_lens_v1";
const SPLIT_RIGHT_LAYOUT_KEY = "kanso_ai_vault_split_right_layout_v1";

const DEFAULT_SPLIT_WIDTH = 304;
const MIN_SPLIT_WIDTH = 240;
const MAX_SPLIT_WIDTH = 520;

const LENS_OPTIONS: ReadonlyArray<{
  id: AiVaultSplitLens;
  label: string;
  hint: string;
}> = [
  { id: "auto", label: "Auto (Drill)", hint: "Subfolders & Chats" },
  { id: "model_platform", label: "Model / Platform", hint: "Group by AI Model" },
  { id: "tag_topic", label: "Tags & Topics", hint: "Group by Tag or Topic" },
  { id: "favorites", label: "Favorites vs All", hint: "Starred First" },
  { id: "date", label: "Date", hint: "Imported or Updated" },
];

function loadNumber(key: string, fallback: number, min: number, max: number) {
  if (typeof localStorage === "undefined") return fallback;
  try {
    const raw = localStorage.getItem(key);
    const num = raw ? Number(raw) : NaN;
    if (!Number.isFinite(num)) return fallback;
    return Math.max(min, Math.min(max, Math.round(num)));
  } catch {
    return fallback;
  }
}

function loadDensity(): AiVaultSplitDensity {
  if (typeof localStorage === "undefined") return "default";
  try {
    return localStorage.getItem(SPLIT_DENSITY_KEY) === "compact"
      ? "compact"
      : "default";
  } catch {
    return "default";
  }
}

function loadLens(): AiVaultSplitLens {
  if (typeof localStorage === "undefined") return "auto";
  try {
    const raw = localStorage.getItem(SPLIT_LENS_KEY);
    if (
      raw === "auto" ||
      raw === "model_platform" ||
      raw === "tag_topic" ||
      raw === "favorites" ||
      raw === "date"
    ) {
      return raw;
    }
    return "auto";
  } catch {
    return "auto";
  }
}

function loadRightLayout(): AiVaultSplitBrowserLayout {
  if (typeof localStorage === "undefined") return "grid";
  try {
    return localStorage.getItem(SPLIT_RIGHT_LAYOUT_KEY) === "table"
      ? "table"
      : "grid";
  } catch {
    return "grid";
  }
}

interface AiSplitBucket {
  key: string;
  label: string;
  chats: AiChatRecord[];
  folder?: AiChatFolder;
  platform?: AiPlatform;
  subtitle?: string;
}

export type AiSplitSelection =
  | { kind: "chat"; chatId: string }
  | { kind: "bucket"; bucketKey: string };

export interface AiVaultSplitWorkspaceProps {
  scopeLabel: string;
  currentFolder: AiChatFolder | null;
  allFolders: AiChatFolder[];
  chats: AiChatRecord[];
  activeChatId: string | null;
  onCreateChat: (folderId?: string | null) => void;
  onCreateFolder?: (parentId: string | null) => void;
  onNavigateFolder?: (folderId: string) => void;
  onOpenChatInTab: (chatId: string) => void;
  renderReader: (chat: AiChatRecord) => React.ReactNode;
  renderChatCard: (chat: AiChatRecord) => React.ReactNode;
  renderChatTableRow: (chat: AiChatRecord, idx: number) => React.ReactNode;
}

export const AiVaultSplitWorkspace: React.FC<AiVaultSplitWorkspaceProps> = ({
  scopeLabel,
  currentFolder,
  allFolders,
  chats,
  onCreateChat,
  onCreateFolder,
  onNavigateFolder,
  onOpenChatInTab,
  renderReader,
  renderChatCard,
  renderChatTableRow,
}) => {
  const [paneWidth, setPaneWidth] = useState<number>(() =>
    loadNumber(SPLIT_WIDTH_KEY, DEFAULT_SPLIT_WIDTH, MIN_SPLIT_WIDTH, MAX_SPLIT_WIDTH),
  );
  const [density, setDensity] = useState<AiVaultSplitDensity>(loadDensity);
  const [lens, setLens] = useState<AiVaultSplitLens>(loadLens);
  const [lensMenuOpen, setLensMenuOpen] = useState(false);
  const [rightLayout, setRightLayout] =
    useState<AiVaultSplitBrowserLayout>(loadRightLayout);
  const [railFilter, setRailFilter] = useState("");
  const [collapsedBuckets, setCollapsedBuckets] = useState<
    Record<string, boolean>
  >({});
  const [selection, setSelection] = useState<AiSplitSelection | null>(null);
  const [isResizing, setIsResizing] = useState(false);
  const [mobileShowDetail, setMobileShowDetail] = useState(false);

  const lensRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(SPLIT_WIDTH_KEY, String(paneWidth));
    } catch {
      // ignore
    }
  }, [paneWidth]);

  useEffect(() => {
    try {
      localStorage.setItem(SPLIT_DENSITY_KEY, density);
    } catch {
      // ignore
    }
  }, [density]);

  useEffect(() => {
    try {
      localStorage.setItem(SPLIT_LENS_KEY, lens);
    } catch {
      // ignore
    }
  }, [lens]);

  useEffect(() => {
    try {
      localStorage.setItem(SPLIT_RIGHT_LAYOUT_KEY, rightLayout);
    } catch {
      // ignore
    }
  }, [rightLayout]);

  useEffect(() => {
    if (!lensMenuOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (lensRef.current && !lensRef.current.contains(e.target as Node)) {
        setLensMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onOutside);
    return () => document.removeEventListener("mousedown", onOutside);
  }, [lensMenuOpen]);

  const handleStartResize = (e: React.PointerEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = paneWidth;
    setIsResizing(true);

    const onMove = (ev: PointerEvent) => {
      const next = Math.max(
        MIN_SPLIT_WIDTH,
        Math.min(MAX_SPLIT_WIDTH, Math.round(startW + (ev.clientX - startX))),
      );
      setPaneWidth(next);
    };
    const onUp = () => {
      setIsResizing(false);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const filteredRailChats = useMemo(() => {
    const q = railFilter.trim().toLowerCase();
    if (!q) return chats;
    return chats.filter((c) => {
      const hay = [
        c.title,
        c.model,
        AI_PLATFORM_META[c.platform]?.label || "",
        c.topic || "",
        ...(c.tags || []),
      ]
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  }, [chats, railFilter]);

  const buckets = useMemo<AiSplitBucket[]>(() => {
    const todayKey = getTodayKey();
    const yesterdayKey = addDaysToKey(todayKey, -1);
    const weekAgoKey = addDaysToKey(todayKey, -7);

    if (lens === "auto") {
      const parentId = currentFolder?.id ?? null;
      const directSubfolders = allFolders
        .filter((f) => (f.parentId ?? null) === parentId)
        .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
      const result: AiSplitBucket[] = [];
      for (const sf of directSubfolders) {
        const descIds = getAiFolderDescendantIds(allFolders, sf.id);
        const sfChats = filteredRailChats.filter(
          (c) => c.folderId && descIds.has(c.folderId),
        );
        if (railFilter.trim() && sfChats.length === 0 && !sf.name.toLowerCase().includes(railFilter.trim().toLowerCase())) {
          continue;
        }
        result.push({
          key: `folder:${sf.id}`,
          label: sf.name,
          chats: sfChats,
          folder: sf,
          subtitle: "Folder",
        });
      }
      const directChats = filteredRailChats.filter(
        (c) => (c.folderId ?? null) === parentId,
      );
      if (directChats.length > 0 || result.length === 0) {
        result.push({
          key: "auto:direct",
          label: currentFolder ? "Direct Chats" : "Chats",
          chats: directChats,
        });
      }
      return result;
    }

    const map = new Map<string, AiSplitBucket>();
    const add = (
      key: string,
      label: string,
      chat: AiChatRecord,
      extra?: Partial<AiSplitBucket>,
    ) => {
      const existing = map.get(key);
      if (existing) {
        existing.chats.push(chat);
      } else {
        map.set(key, { key, label, chats: [chat], ...extra });
      }
    };

    for (const c of filteredRailChats) {
      if (lens === "model_platform") {
        const label =
          (c.model || "").trim() || AI_PLATFORM_META[c.platform]?.label || "Other";
        add(`model:${c.platform}:${label.toLowerCase()}`, label, c, {
          platform: c.platform,
        });
      } else if (lens === "tag_topic") {
        const topic = (c.topic || "").trim();
        const tag = c.tags?.[0]?.trim();
        if (topic) add(`topic:${topic.toLowerCase()}`, topic, c, { subtitle: "Topic" });
        else if (tag) add(`tag:${tag.toLowerCase()}`, `#${tag}`, c, { subtitle: "Tag" });
        else add("tag:__none__", "Untagged", c);
      } else if (lens === "favorites") {
        if (c.favorite) add("fav:yes", "Favorites", c);
        else add("fav:no", "All Others", c);
      } else if (lens === "date") {
        const dk = toLocalDateKey(c.chatDate || c.updatedAt || c.createdAt);
        if (dk >= todayKey) add("date:today", "Today", c);
        else if (dk >= yesterdayKey) add("date:yesterday", "Yesterday", c);
        else if (dk >= weekAgoKey) add("date:week", "Last 7 Days", c);
        else add("date:earlier", "Earlier", c);
      }
    }

    const arr = Array.from(map.values());
    if (lens === "favorites") {
      arr.sort((a, b) => (a.key === "fav:yes" ? -1 : b.key === "fav:yes" ? 1 : 0));
    } else if (lens === "date") {
      const order: Record<string, number> = {
        "date:today": 0,
        "date:yesterday": 1,
        "date:week": 2,
        "date:earlier": 3,
      };
      arr.sort((a, b) => (order[a.key] ?? 9) - (order[b.key] ?? 9));
    }
    return arr;
  }, [lens, currentFolder, allFolders, filteredRailChats, railFilter]);

  // Auto-open first chat or bucket matching Notes View behavior
  useEffect(() => {
    if (selection) {
      if (
        selection.kind === "chat" &&
        chats.some((c) => c.id === selection.chatId)
      ) {
        return;
      }
      if (
        selection.kind === "bucket" &&
        buckets.some((b) => b.key === selection.bucketKey)
      ) {
        return;
      }
    }
    if (filteredRailChats.length > 0) {
      setSelection({ kind: "chat", chatId: filteredRailChats[0].id });
    } else if (buckets.length > 0) {
      setSelection({ kind: "bucket", bucketKey: buckets[0].key });
    } else {
      setSelection(null);
    }
  }, [selection, chats, buckets, filteredRailChats]);

  const activeChat = useMemo(() => {
    if (!selection || selection.kind !== "chat") return null;
    return chats.find((c) => c.id === selection.chatId) ?? null;
  }, [selection, chats]);

  const activeBucket = useMemo(() => {
    if (!selection || selection.kind !== "bucket") return null;
    return buckets.find((b) => b.key === selection.bucketKey) ?? null;
  }, [selection, buckets]);

  const activeLensMeta =
    LENS_OPTIONS.find((o) => o.id === lens) ?? LENS_OPTIONS[0];
  const isCompact = density === "compact";

  return (
    <div className="flex-1 min-h-0 flex overflow-hidden">
      {/* Left Resizable Rail */}
      <div
        className={`${
          mobileShowDetail ? "hidden md:flex" : "flex"
        } relative flex-col min-h-0 border-r shrink-0 w-full md:w-[var(--ai-split-w)]`}
        style={
          {
            "--ai-split-w": `${paneWidth}px`,
            borderColor: "var(--border-subtle)",
            backgroundColor: "var(--bg-sidebar)",
          } as React.CSSProperties
        }
      >
        <div className="flex-1 min-h-0 flex flex-col w-full">
          {/* Unified Two-Row Toolbar: Actions Row + Filter Input */}
          <div
            className="shrink-0 px-2.5 pt-2.5 pb-2 border-b space-y-2"
            style={{
              backgroundColor: "var(--bg-sidebar)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <div className="flex items-center justify-between gap-1.5">
              {/* Compact View Mode / Lens + Density Popover */}
              <div ref={lensRef} className="relative">
                <button
                  type="button"
                  onClick={() => setLensMenuOpen((v) => !v)}
                  aria-haspopup="dialog"
                  aria-expanded={lensMenuOpen}
                  title="Split view options & grouping lens"
                  aria-label="Split display options"
                  className="h-7 w-7 rounded-md border inline-flex items-center justify-center shrink-0 cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
                  style={{
                    backgroundColor:
                      lensMenuOpen || lens !== "auto" || isCompact
                        ? "var(--accent-soft)"
                        : "var(--bg-surface)",
                    borderColor:
                      lensMenuOpen || lens !== "auto" || isCompact
                        ? "var(--accent)"
                        : "var(--border-subtle)",
                    color:
                      lensMenuOpen || lens !== "auto" || isCompact
                        ? "var(--accent)"
                        : "var(--text-secondary)",
                  }}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                </button>
                {lensMenuOpen && (
                  <div
                    role="dialog"
                    aria-label="Split view display options"
                    className="absolute left-0 top-[calc(100%+6px)] z-50 w-[236px] max-w-[calc(100vw-32px)] max-h-[70dvh] overflow-y-auto rounded-xl border p-2 space-y-2.5"
                    style={{
                      backgroundColor: "var(--bg-elevated)",
                      borderColor: "var(--border-strong)",
                      boxShadow: "var(--shadow-popover)",
                    }}
                  >
                    <div className="space-y-1">
                      <div
                        className="px-1.5 text-[10px] font-mono uppercase tracking-wider"
                        style={{ color: "var(--text-muted)" }}
                      >
                        Left Pane Lens
                      </div>
                      <div className="space-y-0.5">
                        {LENS_OPTIONS.map((opt) => {
                          const active = opt.id === lens;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => {
                                setLens(opt.id);
                                setLensMenuOpen(false);
                              }}
                              className="w-full px-2 py-1.5 rounded-lg text-left hover:bg-[var(--bg-surface-subtle)] cursor-pointer flex items-center justify-between gap-2"
                              style={{
                                backgroundColor: active
                                  ? "var(--accent-soft)"
                                  : "transparent",
                              }}
                            >
                              <div className="min-w-0">
                                <div
                                  className="text-[11px] font-medium truncate leading-tight"
                                  style={{
                                    color: active
                                      ? "var(--accent)"
                                      : "var(--text-primary)",
                                  }}
                                >
                                  {opt.label}
                                </div>
                                <div
                                  className="text-[10px] truncate leading-tight"
                                  style={{ color: "var(--text-muted)" }}
                                >
                                  {opt.hint}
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
                      </div>
                    </div>
                    <div
                      className="h-px"
                      style={{ backgroundColor: "var(--border-subtle)" }}
                    />
                    <div className="space-y-1">
                      <div
                        className="px-1.5 text-[10px] font-mono uppercase tracking-wider"
                        style={{ color: "var(--text-muted)" }}
                      >
                        Density
                      </div>
                      <div
                        className="grid grid-cols-2 p-0.5 rounded-lg border"
                        style={{
                          backgroundColor: "var(--bg-canvas)",
                          borderColor: "var(--border-subtle)",
                        }}
                      >
                        {(["default", "compact"] as const).map((d) => {
                          const active = density === d;
                          return (
                            <button
                              key={d}
                              type="button"
                              onClick={() => setDensity(d)}
                              aria-pressed={active}
                              className="h-6 rounded-md text-[11px] font-medium capitalize cursor-pointer transition-colors"
                              style={{
                                backgroundColor: active
                                  ? "var(--bg-surface)"
                                  : "transparent",
                                color: active
                                  ? "var(--text-primary)"
                                  : "var(--text-muted)",
                              }}
                            >
                              {d}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {onCreateFolder && (
                  <button
                    type="button"
                    onClick={() => onCreateFolder(currentFolder?.id ?? null)}
                    title="New Subfolder"
                    aria-label="New Subfolder"
                    className="h-7 w-7 rounded-md border flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer transition-colors"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-secondary)",
                    }}
                  >
                    <FolderPlus className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onCreateChat(currentFolder?.id ?? null)}
                  title="New AI Chat"
                  aria-label="New AI Chat"
                  className="h-7 w-7 rounded-md flex items-center justify-center cursor-pointer transition-colors"
                  style={{
                    backgroundColor: "var(--accent)",
                    color: "var(--accent-fg)",
                  }}
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            {/* Row B: Compact Filter Input */}
            <div
              className="h-7 px-2 rounded-md border flex items-center gap-1.5"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <Search
                className="w-3 h-3 shrink-0"
                style={{ color: "var(--text-muted)" }}
              />
              <input
                type="text"
                value={railFilter}
                onChange={(e) => setRailFilter(e.target.value)}
                placeholder="Filter Here"
                aria-label="Filter Split Pane Chats"
                className="flex-1 min-w-0 bg-transparent text-xs outline-none placeholder:opacity-65"
                style={{ color: "var(--text-primary)" }}
              />
              {railFilter && (
                <button
                  type="button"
                  onClick={() => setRailFilter("")}
                  aria-label="Clear Filter"
                  className="opacity-70 hover:opacity-100 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>

          {/* Rail Tree / Buckets */}
          <div className="flex-1 min-h-0 overflow-y-auto px-2 py-2 space-y-2">
            {buckets.length === 0 ? (
              <div
                className="px-3 py-8 text-center text-xs"
                style={{ color: "var(--text-muted)" }}
              >
                No conversations match this lens.
              </div>
            ) : (
              buckets.map((bucket) => {
                const isCollapsed = Boolean(collapsedBuckets[bucket.key]);
                const isBucketSelected =
                  selection?.kind === "bucket" &&
                  selection.bucketKey === bucket.key;
                const BucketIcon = bucket.folder
                  ? FolderOpen
                  : lens === "model_platform"
                    ? Cpu
                    : lens === "tag_topic"
                      ? Tag
                      : lens === "favorites"
                        ? Star
                        : lens === "date"
                          ? Calendar
                          : MessageSquare;

                return (
                  <div key={bucket.key} className="space-y-0.5">
                    <div
                      className={`group flex items-center gap-1 rounded-md px-1.5 ${
                        isCompact ? "h-6.5" : "h-7.5"
                      } transition-colors cursor-pointer`}
                      style={{
                        backgroundColor: isBucketSelected
                          ? "var(--accent-soft)"
                          : "transparent",
                        color: isBucketSelected
                          ? "var(--accent)"
                          : "var(--text-secondary)",
                      }}
                      onClick={() => {
                        setSelection({ kind: "bucket", bucketKey: bucket.key });
                        setMobileShowDetail(true);
                      }}
                    >
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setCollapsedBuckets((prev) => ({
                            ...prev,
                            [bucket.key]: !prev[bucket.key],
                          }));
                        }}
                        aria-label={
                          isCollapsed ? "Expand section" : "Collapse section"
                        }
                        className="h-5 w-5 flex items-center justify-center rounded hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
                      >
                        {isCollapsed ? (
                          <ChevronRight className="w-3 h-3" />
                        ) : (
                          <ChevronDown className="w-3 h-3" />
                        )}
                      </button>
                      <BucketIcon
                        className="w-3.5 h-3.5 shrink-0 opacity-80"
                        style={
                          bucket.platform
                            ? {
                                color:
                                  AI_PLATFORM_META[bucket.platform]?.dotColor,
                              }
                            : undefined
                        }
                      />
                      <span className="flex-1 min-w-0 text-[11.5px] font-semibold truncate">
                        {bucket.label}
                      </span>
                      <span
                        className="text-[10.5px] font-mono tabular-nums px-1 shrink-0 opacity-75"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {bucket.chats.length}
                      </span>
                    </div>

                    {!isCollapsed && bucket.chats.length > 0 && (
                      <div className="pl-3 space-y-0.5">
                        {bucket.chats.map((chat) => {
                          const isActive =
                            selection?.kind === "chat" &&
                            selection.chatId === chat.id;
                          const pMeta =
                            AI_PLATFORM_META[chat.platform] ||
                            AI_PLATFORM_META.other;

                          return (
                            <button
                              key={chat.id}
                              type="button"
                              onClick={() => {
                                setSelection({ kind: "chat", chatId: chat.id });
                                setMobileShowDetail(true);
                              }}
                              onDoubleClick={() => onOpenChatInTab(chat.id)}
                              className={`w-full text-left rounded-lg px-2 ${
                                isCompact ? "py-1.5" : "py-2"
                              } transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer`}
                              style={{
                                backgroundColor: isActive
                                  ? "var(--accent-soft)"
                                  : "transparent",
                              }}
                            >
                              <div className="flex items-start gap-2 min-w-0">
                                <span
                                  className="w-1.5 h-1.5 rounded-full mt-1.5 shrink-0"
                                  style={{ backgroundColor: pMeta.dotColor }}
                                />
                                <div className="flex-1 min-w-0 space-y-0.5">
                                  <div
                                    className="text-xs font-medium leading-snug"
                                    style={{
                                      color: isActive
                                        ? "var(--accent)"
                                        : "var(--text-primary)",
                                    }}
                                  >
                                    <TruncatedNoteTitle
                                      title={chat.title || "Untitled AI Chat"}
                                    />
                                  </div>
                                  {!isCompact && (
                                    <div
                                      className="flex items-center gap-1.5 text-[10.5px] font-mono tabular-nums truncate"
                                      style={{ color: "var(--text-muted)" }}
                                    >
                                      <span>{chat.turnCount || 0}t</span>
                                      <span aria-hidden="true">·</span>
                                      <span className="truncate">
                                        {formatAiChatDate(
                                          chat.chatDate || chat.updatedAt,
                                        )}
                                      </span>
                                    </div>
                                  )}
                                </div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Desktop Drag-Resize Divider */}
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize AI Vault Split Pane"
          title="Drag to resize · Double-click to reset"
          onPointerDown={handleStartResize}
          onDoubleClick={() => setPaneWidth(DEFAULT_SPLIT_WIDTH)}
          className={`hidden md:block absolute top-0 right-[-3px] bottom-0 w-1.5 cursor-col-resize z-20 transition-colors ${
            isResizing
              ? "bg-[var(--accent)]/60"
              : "bg-transparent hover:bg-[var(--accent)]/35"
          }`}
        />
      </div>

      {/* Right Pane: Full Reader OR Sub-Collection Browser */}
      <div
        className={`${
          mobileShowDetail ? "flex" : "hidden md:flex"
        } flex-1 min-w-0 min-h-0 flex-col overflow-hidden`}
        style={{ backgroundColor: "var(--bg-canvas)" }}
      >
        {activeChat ? (
          <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
            <div className="md:hidden shrink-0 px-3 py-2 border-b flex items-center gap-2" style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-sidebar)" }}>
              <button
                type="button"
                onClick={() => setMobileShowDetail(false)}
                className="h-7 px-2 rounded-md border text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-secondary)",
                }}
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back</span>
              </button>
            </div>
            <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
              {renderReader(activeChat)}
            </div>
          </div>
        ) : activeBucket ? (
          <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
            <div
              className="shrink-0 px-4 sm:px-5 py-2.5 border-b flex items-center justify-between gap-2"
              style={{
                backgroundColor: "var(--bg-sidebar)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <div className="flex items-center gap-2 min-w-0">
                <button
                  type="button"
                  onClick={() => setMobileShowDetail(false)}
                  className="md:hidden h-7 w-7 rounded-md border flex items-center justify-center cursor-pointer shrink-0"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                </button>
                <NotePageIcon
                  icon={activeBucket.folder?.icon || "FolderOpen"}
                  className="w-4 h-4 shrink-0"
                  style={{ color: "var(--accent)" }}
                />
                <h2 className="font-display text-sm font-semibold truncate">
                  {activeBucket.label}
                </h2>
                <span
                  className="text-xs font-mono tabular-nums shrink-0"
                  style={{ color: "var(--text-muted)" }}
                >
                  {activeBucket.chats.length}
                </span>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {activeBucket.folder && onNavigateFolder && (
                  <button
                    type="button"
                    onClick={() => onNavigateFolder(activeBucket.folder!.id)}
                    className="h-7 px-2.5 rounded-md border text-xs font-medium hover:bg-[var(--bg-surface-hover)] cursor-pointer whitespace-nowrap"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-secondary)",
                    }}
                  >
                    Open Folder
                  </button>
                )}
                <div
                  role="group"
                  aria-label="Bucket Layout"
                  className="inline-flex items-center h-7 p-0.5 rounded-md border"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <button
                    type="button"
                    onClick={() => setRightLayout("grid")}
                    title="Grid View"
                    aria-pressed={rightLayout === "grid"}
                    className="h-6 px-2 rounded text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                    style={{
                      backgroundColor:
                        rightLayout === "grid"
                          ? "var(--accent-soft)"
                          : "transparent",
                      color:
                        rightLayout === "grid"
                          ? "var(--accent)"
                          : "var(--text-muted)",
                    }}
                  >
                    <LayoutGrid className="w-3 h-3" />
                    <span>Grid</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setRightLayout("table")}
                    title="Table View"
                    aria-pressed={rightLayout === "table"}
                    className="h-6 px-2 rounded text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                    style={{
                      backgroundColor:
                        rightLayout === "table"
                          ? "var(--accent-soft)"
                          : "transparent",
                      color:
                        rightLayout === "table"
                          ? "var(--accent)"
                          : "var(--text-muted)",
                    }}
                  >
                    <Table2 className="w-3 h-3" />
                    <span>Table</span>
                  </button>
                </div>
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5">
              {activeBucket.chats.length === 0 ? (
                <div
                  className="rounded-xl border py-12 px-4 text-center space-y-2"
                  style={{
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-muted)",
                  }}
                >
                  <p className="text-xs">No chats in {activeBucket.label} yet.</p>
                  <button
                    type="button"
                    onClick={() =>
                      onCreateChat(
                        activeBucket.folder?.id ?? currentFolder?.id ?? null,
                      )
                    }
                    className="h-7 px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                    style={{
                      backgroundColor: "var(--accent)",
                      color: "var(--accent-fg)",
                    }}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>New AI Chat</span>
                  </button>
                </div>
              ) : rightLayout === "grid" ? (
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
                  {activeBucket.chats.map((chat) => (
                    <React.Fragment key={chat.id}>
                      {renderChatCard(chat)}
                    </React.Fragment>
                  ))}
                </div>
              ) : (
                <div
                  className="rounded-xl border overflow-hidden divide-y divide-[var(--border-subtle)]"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  {activeBucket.chats.map((chat, idx) => (
                    <React.Fragment key={chat.id}>
                      {renderChatTableRow(chat, idx)}
                    </React.Fragment>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center gap-2 px-6 text-center">
            <MessageSquare
              className="w-7 h-7 opacity-40"
              style={{ color: "var(--text-muted)" }}
            />
            <p className="text-xs" style={{ color: "var(--text-muted)" }}>
              Select a conversation or folder in {scopeLabel}.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
