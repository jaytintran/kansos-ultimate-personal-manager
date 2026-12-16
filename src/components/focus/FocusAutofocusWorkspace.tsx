import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDownToLine,
  ArrowRight,
  ArrowUpToLine,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleSlash,
  Clock,
  CornerDownLeft,
  ExternalLink,
  Eye,
  EyeOff,
  History,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { useWorkspace } from "../../context/WorkspaceContext";
import {
  AUTOFOCUS_TYPE_META,
  AUTOFOCUS_TYPE_ORDER,
  clampAutofocusPageSize,
  computeAutofocusVirtualPages,
  detectAutofocusPrefix,
  getAutofocusEntryType,
  getSortedAutofocusEntries,
  textToAutofocusHtml,
} from "../../lib/autofocusUtils";
import {
  getEffectiveEntryContent,
  resolveEntryContent,
} from "../../lib/bodyStore";
import {
  AutofocusEntryType,
  AutofocusPromotedTarget,
  DetailSheetTarget,
  Entry,
  ViewId,
} from "../../types";
import { BACK_PRIORITY, useBackHandler } from "../../utils/androidBackNav";
import {
  buildDateAtTime,
  formatCompactDayHeading,
  formatTime,
  getTodayKey,
  toLocalDateKey,
} from "../../utils/date";
import { parseNlpInput } from "../../utils/nlp";
import { AutofocusTypeIcon } from "./AutofocusTypeIcon";
import {
  AutofocusContextMenuState,
  FocusAutofocusContextMenu,
} from "./FocusAutofocusContextMenu";
import { useRowTouchLongPress } from "./useRowLongPress";

function htmlToEditablePlainText(html: string): string {
  if (!html) return "";
  return html
    .replace(
      /<\/(p|div|li|h[1-6]|blockquote)>\s*<(p|div|li|h[1-6]|blockquote)[^>]*>/gi,
      "\n",
    )
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .trim();
}

interface FocusAutofocusCaptureBarProps {
  availableTags: string[];
  onAddedEntry?: (entry: Entry) => void;
  elevated?: boolean;
  compact?: boolean;
}

export const FocusAutofocusCaptureBar: React.FC<
  FocusAutofocusCaptureBarProps
> = ({ availableTags, onAddedEntry, elevated = false, compact = false }) => {
  const { workspace, addAutofocusItem } = useWorkspace();
  const [selectedType, setSelectedType] = useState<AutofocusEntryType>("t");
  const [value, setValue] = useState("");
  const [attribution, setAttribution] = useState("");
  const inputRef = useRef<HTMLInputElement | null>(null);

  const prefixInfo = useMemo(() => detectAutofocusPrefix(value), [value]);
  const effectiveType: AutofocusEntryType =
    prefixInfo.detectedType ?? selectedType;
  const effectiveMeta = AUTOFOCUS_TYPE_META[effectiveType];

  const parsed = useMemo(
    () =>
      parseNlpInput(
        prefixInfo.strippedText,
        getTodayKey(),
        workspace.settings.timeFormat,
      ),
    [prefixInfo.strippedText, workspace.settings.timeFormat],
  );

  const tagSuggestions = useMemo(() => {
    if (availableTags.length === 0) return [];
    const match = value.match(/(?:^|\s)#([a-zA-Z0-9_-]*)$/);
    if (!match) return [];
    const prefix = match[1].toLowerCase();
    return availableTags
      .filter(
        (t) => !parsed.tags.includes(t) && t.toLowerCase().startsWith(prefix),
      )
      .slice(0, 6);
  }, [value, availableTags, parsed.tags]);

  const applyTagSuggestion = (tag: string) => {
    setValue((prev) => prev.replace(/(^|\s)#[a-zA-Z0-9_-]*$/, `$1#${tag} `));
    requestAnimationFrame(() => inputRef.current?.focus());
  };

  const handleSelectType = (code: AutofocusEntryType) => {
    setSelectedType(code);
    if (prefixInfo.detectedType) {
      setValue(`${code} ${prefixInfo.strippedText}`);
    }
    requestAnimationFrame(() => inputRef.current?.focus());
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!prefixInfo.strippedText.trim()) return;
    const created = addAutofocusItem(value, {
      typeOverride: selectedType,
      attribution:
        effectiveType === "c" || effectiveType === "m"
          ? attribution.trim()
          : undefined,
    });
    if (created) {
      setValue("");
      setAttribution("");
      onAddedEntry?.(created);
    }
  };

  const showAttributionInput =
    (effectiveType === "c" || effectiveType === "m") &&
    !value.includes(" — ") &&
    !value.includes(" -- ");

  const hasPreview = parsed.tokens.length > 0 || Boolean(parsed.scheduledAt);

  return (
    <form onSubmit={handleSubmit} className="w-full relative">
      {tagSuggestions.length > 0 && (
        <div
          className="absolute left-2 bottom-full mb-2 z-30 flex flex-wrap gap-1.5 p-2 rounded-xl border"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-strong)",
            boxShadow: "var(--shadow-popover)",
          }}
        >
          {tagSuggestions.map((tag) => (
            <button
              key={tag}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                applyTagSuggestion(tag);
              }}
              className="px-2 py-1 rounded-md text-xs font-mono transition-colors hover:bg-[var(--accent-soft)] cursor-pointer"
              style={{ color: "var(--accent)" }}
            >
              #{tag}
            </button>
          ))}
        </div>
      )}

      {hasPreview && (
        <div
          className="mb-1.5 px-3 py-1.5 rounded-xl border flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-subtle)",
            boxShadow: "var(--shadow-popover)",
          }}
        >
          {parsed.tokens.map((tok, i) => (
            <span
              key={`${tok.kind}-${tok.label}-${i}`}
              className="inline-flex items-center gap-1 font-mono tabular-nums text-[11px]"
              style={{
                color:
                  tok.kind === "tag"
                    ? "var(--text-secondary)"
                    : "var(--accent)",
              }}
            >
              <span>{tok.kind === "tag" ? `#${tok.label}` : tok.label}</span>
            </span>
          ))}
          {parsed.scheduledAt && (
            <span
              className="inline-flex items-center gap-1 font-mono tabular-nums text-[11px]"
              style={{ color: "var(--accent)" }}
            >
              <Clock className="w-3 h-3 shrink-0" />
              <span>Will sync to Timeline on scheduled date</span>
            </span>
          )}
        </div>
      )}

      <div
        className={`rounded-2xl border transition-colors ${
          compact ? "p-1.5 space-y-1.5" : "p-2 space-y-1.5"
        }`}
        style={{
          backgroundColor: elevated
            ? "var(--bg-elevated)"
            : "var(--bg-surface)",
          borderColor: elevated
            ? "var(--border-strong)"
            : "var(--border-subtle)",
          boxShadow: elevated ? "var(--shadow-popover)" : "none",
        }}
      >
        {/* Entry type selector bar */}
        <div className="flex items-center justify-between gap-2 overflow-x-auto no-scrollbar">
          <div
            className="inline-flex items-center gap-0.5 p-0.5 rounded-lg"
            style={{ backgroundColor: "var(--bg-surface-subtle)" }}
            role="tablist"
            aria-label="Autofocus entry type"
          >
            {AUTOFOCUS_TYPE_ORDER.map((code) => {
              const meta = AUTOFOCUS_TYPE_META[code];
              const isSelected = effectiveType === code;
              return (
                <button
                  key={code}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => handleSelectType(code)}
                  title={`${meta.label}: ${meta.shortHint}`}
                  className="h-7 px-2.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  style={{
                    backgroundColor: isSelected
                      ? "var(--bg-surface)"
                      : "transparent",
                    color: isSelected
                      ? "var(--text-primary)"
                      : "var(--text-muted)",
                    boxShadow: isSelected
                      ? "0 1px 2px rgba(0,0,0,0.06)"
                      : "none",
                  }}
                >
                  <span
                    className="font-mono font-bold text-[11px]"
                    style={{
                      color: isSelected ? meta.accentCss : "var(--text-muted)",
                    }}
                  >
                    {code}
                  </span>
                  <span>{meta.label}</span>
                </button>
              );
            })}
          </div>

          <span
            className="hidden md:inline text-[11px] font-mono whitespace-nowrap shrink-0 pr-1.5"
            style={{ color: "var(--text-muted)" }}
          >
            Prefix t/m/i/w/c · stays off Timeline until acted on
          </span>
        </div>

        {/* Input row + optional attribution */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-1.5">
          <div className="flex items-center gap-2 flex-1 min-w-0">
            <span
              className="font-mono text-xs font-bold pl-2 shrink-0 select-none"
              style={{ color: effectiveMeta.accentCss }}
            >
              [{effectiveType}]
            </span>
            <input
              ref={inputRef}
              type="text"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder={effectiveMeta.placeholder}
              className="flex-1 min-w-0 bg-transparent text-sm outline-none placeholder:opacity-60 min-h-[36px] px-1"
              style={{ color: "var(--text-primary)" }}
              aria-label="Add Autofocus entry"
            />
          </div>

          <div className="flex items-center gap-1.5">
            {showAttributionInput && (
              <input
                type="text"
                value={attribution}
                onChange={(e) => setAttribution(e.target.value)}
                placeholder={
                  effectiveType === "c"
                    ? "Author / source (optional)"
                    : "Creator / source (optional)"
                }
                className="flex-1 sm:w-44 h-9 px-2.5 rounded-xl border text-xs outline-none bg-transparent"
                style={{
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
                aria-label="Attribution or source"
              />
            )}

            <button
              type="submit"
              disabled={!prefixInfo.strippedText.trim()}
              className="h-9 px-3 sm:px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-opacity whitespace-nowrap shrink-0 disabled:opacity-40 cursor-pointer"
              style={{
                backgroundColor: prefixInfo.strippedText.trim()
                  ? "var(--accent)"
                  : "var(--bg-surface-subtle)",
                color: prefixInfo.strippedText.trim()
                  ? "var(--accent-fg)"
                  : "var(--text-muted)",
              }}
            >
              <span className="hidden sm:inline">Add {effectiveMeta.label}</span>
              <CornerDownLeft className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </form>
  );
};

interface FocusAutofocusWorkspaceProps {
  onOpenDetail: (target: DetailSheetTarget) => void;
  onNavigateView?: (view: ViewId) => void;
  onJumpToNote?: (noteId: string) => void;
  onJumpToListItem?: (listItemId: string) => void;
  jumpTargetId?: string | null;
  onJumpTargetHandled?: () => void;
  selectedPage: number | "all";
  onSelectedPageChange: (next: number | "all") => void;
}

const HIDE_CROSSED_STORAGE_KEY = "kanso:autofocus-hide-crossed";

export const FocusAutofocusWorkspace: React.FC<FocusAutofocusWorkspaceProps> = ({
  onOpenDetail,
  onNavigateView,
  onJumpToNote,
  onJumpToListItem,
  jumpTargetId,
  onJumpTargetHandled,
  selectedPage,
  onSelectedPageChange,
}) => {
  const {
    workspace,
    pushToast,
    updateEntry,
    toggleEntryCompleted,
    reenterAutofocusItem,
    completeAutofocusItem,
    dismissAutofocusItem,
    dismissAutofocusPage,
    promoteAutofocusItem,
    reorderAutofocusItem,
    moveAutofocusItemToTarget,
    deleteAutofocusItemWithUndo,
    addList,
  } = useWorkspace();

  const timeFormat = workspace.settings.timeFormat;
  const pageSize = clampAutofocusPageSize(workspace.settings.autofocusPageSize);

  const [typeFilter, setTypeFilter] = useState<AutofocusEntryType | "all">(
    "all",
  );
  const [hideCrossed, setHideCrossed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(HIDE_CROSSED_STORAGE_KEY) === "1";
    } catch {
      return false;
    }
  });
  const [reenteringId, setReenteringId] = useState<string | null>(null);
  const [reentryNote, setReentryNote] = useState("");
  const [expandedLogsIds, setExpandedLogsIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [confirmDismissPage, setConfirmDismissPage] = useState<number | null>(
    null,
  );
  const [mediaPromoteEntry, setMediaPromoteEntry] = useState<Entry | null>(null);
  const [listSearch, setListSearch] = useState("");
  const [newListTitle, setNewListTitle] = useState("");

  // Custom Autofocus context menu (desktop popover + mobile long-press sheet)
  const [afContextMenu, setAfContextMenu] =
    useState<AutofocusContextMenuState | null>(null);

  // Quick Edit modal / mobile bottom sheet
  const [quickEditSession, setQuickEditSession] = useState<{
    entryId: string;
    title: string;
    contentText: string;
    autofocusType: AutofocusEntryType;
  } | null>(null);
  const quickEditEntryIdRef = useRef<string | null>(null);
  const quickEditContentDirtyRef = useRef(false);
  const quickEditTitleInputRef = useRef<HTMLInputElement | null>(null);

  // Send-to-top / Send-to-bottom dialog (when multiple pages exist)
  const [sendPositionDialog, setSendPositionDialog] = useState<{
    direction: "top" | "bottom";
    entry: Entry;
    currentPageNumber: number;
  } | null>(null);

  // Post-promotion prompt (keep crossed out or delete from Autofocus)
  const [postPromotePrompt, setPostPromotePrompt] = useState<{
    entryId: string;
    title: string;
    promotedTarget: AutofocusPromotedTarget;
  } | null>(null);

  // Pointer drag-and-drop state on 01 02 03 slot numbers
  const [draggingEntryId, setDraggingEntryId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<
    | { kind: "row"; entryId: string; position: "before" | "after" }
    | { kind: "page"; pageNumber: number }
    | null
  >(null);
  const pendingDragRef = useRef<{
    entryId: string;
    startX: number;
    startY: number;
    activated: boolean;
  } | null>(null);
  const suppressDragClickRef = useRef(false);
  const rowRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const pageDropRefs = useRef<Map<number, HTMLButtonElement>>(new Map());

  const reentryInputRef = useRef<HTMLInputElement | null>(null);
  const initializedPageRef = useRef(false);

  useEffect(() => {
    try {
      localStorage.setItem(HIDE_CROSSED_STORAGE_KEY, hideCrossed ? "1" : "0");
    } catch {
      // Ignore storage error
    }
  }, [hideCrossed]);

  useBackHandler(Boolean(quickEditSession), BACK_PRIORITY.MODAL, () => {
    quickEditEntryIdRef.current = null;
    setQuickEditSession(null);
  });

  useBackHandler(Boolean(sendPositionDialog), BACK_PRIORITY.MODAL, () => {
    setSendPositionDialog(null);
  });

  useBackHandler(Boolean(postPromotePrompt), BACK_PRIORITY.MODAL, () => {
    setPostPromotePrompt(null);
  });

  useBackHandler(Boolean(mediaPromoteEntry), BACK_PRIORITY.MODAL, () => {
    setMediaPromoteEntry(null);
  });

  useBackHandler(Boolean(reenteringId), BACK_PRIORITY.MODAL, () => {
    setReenteringId(null);
    setReentryNote("");
  });

  const sortedEntries = useMemo(
    () => getSortedAutofocusEntries(workspace.entries),
    [workspace.entries],
  );

  const virtualPages = useMemo(
    () => computeAutofocusVirtualPages(sortedEntries, pageSize),
    [sortedEntries, pageSize],
  );

  // Land on the first page that still has open items on initial mount
  useEffect(() => {
    if (initializedPageRef.current) return;
    initializedPageRef.current = true;
    const firstActivePage =
      virtualPages.find((p) => p.activeCount > 0)?.pageNumber ??
      virtualPages[virtualPages.length - 1]?.pageNumber ??
      1;
    onSelectedPageChange(firstActivePage);
  }, [virtualPages, onSelectedPageChange]);

  // Clamp selectedPage if page count shrinks
  useEffect(() => {
    if (selectedPage === "all") return;
    if (selectedPage > virtualPages.length) {
      onSelectedPageChange(virtualPages.length);
    } else if (selectedPage < 1) {
      onSelectedPageChange(1);
    }
  }, [selectedPage, virtualPages.length, onSelectedPageChange]);

  // Jump cleanly to page containing a Global Search target
  useEffect(() => {
    if (!jumpTargetId) return;
    const idx = sortedEntries.findIndex((e) => e.id === jumpTargetId);
    if (idx >= 0) {
      const targetPage = Math.floor(idx / pageSize) + 1;
      setTypeFilter("all");
      setHideCrossed(false);
      onSelectedPageChange(targetPage);
    }
    onJumpTargetHandled?.();
  }, [
    jumpTargetId,
    sortedEntries,
    pageSize,
    onSelectedPageChange,
    onJumpTargetHandled,
  ]);

  useEffect(() => {
    if (reenteringId) {
      requestAnimationFrame(() => reentryInputRef.current?.focus());
    }
  }, [reenteringId]);

  const activeStats = useMemo(() => {
    const counts: Record<AutofocusEntryType, number> = {
      t: 0,
      m: 0,
      i: 0,
      w: 0,
      c: 0,
    };
    let activeTotal = 0;
    let crossedTotal = 0;
    for (const e of sortedEntries) {
      if (e.completed) {
        crossedTotal += 1;
      } else {
        activeTotal += 1;
        counts[getAutofocusEntryType(e)] += 1;
      }
    }
    return { counts, activeTotal, crossedTotal, total: sortedEntries.length };
  }, [sortedEntries]);

  const currentPageObj = useMemo(() => {
    if (selectedPage === "all") return null;
    return (
      virtualPages.find((p) => p.pageNumber === selectedPage) ??
      virtualPages[0]
    );
  }, [selectedPage, virtualPages]);

  const visibleRows = useMemo(() => {
    const baseEntries =
      selectedPage === "all"
        ? sortedEntries.map((entry, idx) => ({
            entry,
            slotIndex: idx + 1,
            pageNum: Math.floor(idx / pageSize) + 1,
          }))
        : (currentPageObj?.items ?? []).map((entry, idx) => ({
            entry,
            slotIndex: ((currentPageObj?.pageNumber ?? 1) - 1) * pageSize + idx + 1,
            pageNum: currentPageObj?.pageNumber ?? 1,
          }));

    return baseEntries.filter(({ entry }) => {
      if (hideCrossed && entry.completed) return false;
      if (typeFilter !== "all" && getAutofocusEntryType(entry) !== typeFilter) {
        return false;
      }
      return true;
    });
  }, [
    selectedPage,
    sortedEntries,
    currentPageObj,
    pageSize,
    hideCrossed,
    typeFilter,
  ]);

  const handleRowLongPress = (
    entry: Entry,
    coords: { clientX: number; clientY: number },
  ) => {
    setAfContextMenu({ entry, x: coords.clientX, y: coords.clientY });
  };
  const rowLongPress = useRowTouchLongPress(handleRowLongPress);

  const openQuickEdit = (entry: Entry) => {
    const existingHtml = getEffectiveEntryContent(entry);
    const initialText = existingHtml
      ? htmlToEditablePlainText(existingHtml)
      : entry.contentPreview || "";
    quickEditEntryIdRef.current = entry.id;
    quickEditContentDirtyRef.current = false;
    setQuickEditSession({
      entryId: entry.id,
      title: entry.title,
      contentText: initialText,
      autofocusType: getAutofocusEntryType(entry),
    });
    if (entry.bodyExternalized && !existingHtml) {
      void resolveEntryContent(entry).then((loadedHtml) => {
        if (
          quickEditEntryIdRef.current === entry.id &&
          !quickEditContentDirtyRef.current &&
          loadedHtml
        ) {
          setQuickEditSession((prev) =>
            prev && prev.entryId === entry.id
              ? { ...prev, contentText: htmlToEditablePlainText(loadedHtml) }
              : prev,
          );
        }
      });
    }
    requestAnimationFrame(() => quickEditTitleInputRef.current?.focus());
  };

  const handleSaveQuickEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickEditSession) return;
    const trimmedTitle = quickEditSession.title.trim();
    if (!trimmedTitle) return;
    const nextHtml = textToAutofocusHtml(quickEditSession.contentText);
    updateEntry(quickEditSession.entryId, {
      title: trimmedTitle,
      autofocusType: quickEditSession.autofocusType,
      content: nextHtml,
    });
    quickEditEntryIdRef.current = null;
    setQuickEditSession(null);
  };

  const handleSendPositionRequest = (
    entry: Entry,
    direction: "top" | "bottom",
  ) => {
    if (virtualPages.length <= 1) {
      moveAutofocusItemToTarget(entry.id, {
        kind: direction === "top" ? "list-top" : "list-bottom",
      });
      return;
    }
    const idx = sortedEntries.findIndex((e) => e.id === entry.id);
    const currentPageNumber = idx >= 0 ? Math.floor(idx / pageSize) + 1 : 1;
    setSendPositionDialog({ direction, entry, currentPageNumber });
  };

  const handleJumpToTarget = (target: AutofocusPromotedTarget) => {
    if (target.kind === "note") {
      if (onJumpToNote) {
        onJumpToNote(target.id);
      } else {
        onNavigateView?.("notes");
      }
    } else if (onJumpToListItem) {
      onJumpToListItem(target.id);
    } else {
      onNavigateView?.("lists");
    }
  };

  const handleScheduleDate = (entry: Entry, dateKey: string | null) => {
    if (!dateKey) {
      updateEntry(entry.id, { scheduledAt: null, endAt: null });
      pushToast("Schedule cleared", "neutral");
      return;
    }
    let nextScheduledAt: string;
    let nextEndAt: string | null | undefined;
    if (entry.scheduledAt) {
      const oldDate = new Date(entry.scheduledAt);
      nextScheduledAt = Number.isNaN(oldDate.getTime())
        ? buildDateAtTime(dateKey, 9, 0)
        : buildDateAtTime(dateKey, oldDate.getHours(), oldDate.getMinutes());
      if (entry.endAt) {
        const duration =
          new Date(entry.endAt).getTime() - oldDate.getTime();
        if (duration > 0) {
          nextEndAt = new Date(
            new Date(nextScheduledAt).getTime() + duration,
          ).toISOString();
        }
      }
    } else {
      nextScheduledAt = buildDateAtTime(dateKey, 9, 0);
    }
    updateEntry(entry.id, {
      scheduledAt: nextScheduledAt,
      ...(nextEndAt !== undefined ? { endAt: nextEndAt } : {}),
    });
    const label =
      dateKey === getTodayKey() ? "Today" : formatCompactDayHeading(dateKey);
    pushToast(`Scheduled for ${label}`, "success");
  };

  const handlePromoteAndPrompt = (
    entry: Entry,
    options: { target: "list" | "note" | "commonplacing"; listId?: string },
  ) => {
    const promoted = promoteAutofocusItem(entry.id, options);
    if (promoted) {
      setPostPromotePrompt({
        entryId: entry.id,
        title: entry.title,
        promotedTarget: promoted,
      });
    }
  };

  const resolvePointerDropTarget = (
    clientX: number,
    clientY: number,
    dragId: string,
  ):
    | { kind: "row"; entryId: string; position: "before" | "after" }
    | { kind: "page"; pageNumber: number }
    | null => {
    if (virtualPages.length > 1) {
      for (const [pageNum, btn] of pageDropRefs.current.entries()) {
        const rect = btn.getBoundingClientRect();
        if (
          clientX >= rect.left &&
          clientX <= rect.right &&
          clientY >= rect.top &&
          clientY <= rect.bottom
        ) {
          return { kind: "page", pageNumber: pageNum };
        }
      }
    }

    let closest: {
      entryId: string;
      position: "before" | "after";
      dist: number;
    } | null = null;
    for (const rowMeta of visibleRows) {
      if (rowMeta.entry.id === dragId) continue;
      const el = rowRefs.current.get(rowMeta.entry.id);
      if (!el) continue;
      const rect = el.getBoundingClientRect();
      if (clientY >= rect.top && clientY <= rect.bottom) {
        const midY = rect.top + rect.height / 2;
        return {
          kind: "row",
          entryId: rowMeta.entry.id,
          position: clientY < midY ? "before" : "after",
        };
      }
      const dist =
        clientY < rect.top ? rect.top - clientY : clientY - rect.bottom;
      if (!closest || dist < closest.dist) {
        closest = {
          entryId: rowMeta.entry.id,
          position: clientY < rect.top ? "before" : "after",
          dist,
        };
      }
    }
    if (closest && closest.dist < 140) {
      return {
        kind: "row",
        entryId: closest.entryId,
        position: closest.position,
      };
    }
    return null;
  };

  const clearDragState = () => {
    pendingDragRef.current = null;
    setDraggingEntryId(null);
    setDropTarget(null);
  };

  const toggleExpandLogs = (id: string) => {
    setExpandedLogsIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const openReentryPrompt = (entryId: string) => {
    setReenteringId(entryId);
    setReentryNote("");
  };

  const handleSubmitReentry = (e: React.FormEvent, entryId: string) => {
    e.preventDefault();
    const res = reenterAutofocusItem(entryId, reentryNote);
    setReenteringId(null);
    setReentryNote("");
    if (res && selectedPage !== "all") {
      // If re-entered item overflowed to a newer page while user was already on last page, keep viewing nicely
      const totalAfter = sortedEntries.length + 1;
      const lastPage = Math.max(1, Math.ceil(totalAfter / pageSize));
      if (selectedPage === virtualPages.length && lastPage > selectedPage) {
        onSelectedPageChange(lastPage);
      }
    }
  };

  const availableListsForMedia = useMemo(() => {
    const q = listSearch.trim().toLowerCase();
    return [...workspace.lists]
      .filter((l) => !q || l.title.toLowerCase().includes(q))
      .sort((a, b) => a.title.localeCompare(b.title));
  }, [workspace.lists, listSearch]);

  const handleCreateAndPromoteList = (e: React.FormEvent) => {
    e.preventDefault();
    if (!mediaPromoteEntry || !newListTitle.trim()) return;
    const created = addList(newListTitle.trim(), "ListTodo");
    const targetEntry = mediaPromoteEntry;
    setNewListTitle("");
    setMediaPromoteEntry(null);
    handlePromoteAndPrompt(targetEntry, {
      target: "list",
      listId: created.id,
    });
  };

  const renderResolutionLabel = (entry: Entry): string | null => {
    if (!entry.completed) {
      if (entry.scheduledAt) {
        const dayKey = toLocalDateKey(entry.scheduledAt);
        const dayLabel =
          dayKey === getTodayKey() ? "Today" : formatCompactDayHeading(dayKey);
        return `Scheduled · ${dayLabel} ${formatTime(entry.scheduledAt, timeFormat)}`;
      }
      return null;
    }
    const res = entry.autofocusResolution;
    if (res === "reentered") {
      return entry.completedAt
        ? `Re-entered · ${formatTime(entry.completedAt, timeFormat)}`
        : "Re-entered";
    }
    if (res === "promoted" && entry.autofocusPromotedTarget) {
      return `Sent to ${entry.autofocusPromotedTarget.title}`;
    }
    if (res === "dismissed") {
      return entry.completedAt
        ? `Dismissed · ${formatTime(entry.completedAt, timeFormat)}`
        : "Dismissed";
    }
    return entry.completedAt
      ? `Done · ${formatTime(entry.completedAt, timeFormat)}`
      : "Done";
  };

  const openCountOnCurrentPage = currentPageObj?.activeCount ?? 0;

  return (
    <div className="space-y-4">
      {/* Toolbar: Type Filters + Hide Crossed-Out + Page Size Info */}
      <div className="flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Type filter strip */}
          <div
            className="flex items-center gap-1 overflow-x-auto no-scrollbar py-0.5"
            role="tablist"
            aria-label="Filter Autofocus entry types"
          >
            <button
              type="button"
              role="tab"
              aria-selected={typeFilter === "all"}
              onClick={() => setTypeFilter("all")}
              className="h-8 px-2.5 rounded-lg border text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              style={{
                backgroundColor:
                  typeFilter === "all"
                    ? "var(--accent-soft)"
                    : "var(--bg-surface)",
                borderColor:
                  typeFilter === "all"
                    ? "var(--accent)"
                    : "var(--border-subtle)",
                color:
                  typeFilter === "all"
                    ? "var(--accent)"
                    : "var(--text-secondary)",
              }}
            >
              All · {activeStats.activeTotal}
            </button>

            {AUTOFOCUS_TYPE_ORDER.map((code) => {
              const meta = AUTOFOCUS_TYPE_META[code];
              const selected = typeFilter === code;
              const openCnt = activeStats.counts[code];
              return (
                <button
                  key={code}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setTypeFilter(code)}
                  className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                  style={{
                    backgroundColor: selected
                      ? "var(--bg-elevated)"
                      : "var(--bg-surface)",
                    borderColor: selected
                      ? meta.accentCss
                      : "var(--border-subtle)",
                    color: selected
                      ? "var(--text-primary)"
                      : "var(--text-secondary)",
                  }}
                >
                  <span
                    className="font-mono font-bold text-[11px]"
                    style={{ color: meta.accentCss }}
                  >
                    [{code}]
                  </span>
                  <span>{meta.label}</span>
                  {openCnt > 0 && (
                    <span
                      className="font-mono tabular-nums text-[11px]"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {openCnt}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Hide crossed out toggle */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setHideCrossed((v) => !v)}
              className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer hover:bg-[var(--bg-surface-subtle)]"
              style={{
                backgroundColor: hideCrossed
                  ? "var(--accent-soft)"
                  : "var(--bg-surface)",
                borderColor: hideCrossed
                  ? "var(--accent)"
                  : "var(--border-subtle)",
                color: hideCrossed ? "var(--accent)" : "var(--text-secondary)",
              }}
            >
              {hideCrossed ? (
                <EyeOff className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <Eye className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>{hideCrossed ? "Showing open only" : "Hide crossed out"}</span>
            </button>
          </div>
        </div>

        {/* Virtual Page Navigation Bar */}
        <div
          className="flex flex-wrap items-center justify-between gap-2 pb-1 border-b"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar py-0.5">
            <button
              type="button"
              disabled={selectedPage === "all" || selectedPage <= 1}
              onClick={() => {
                if (typeof selectedPage === "number" && selectedPage > 1) {
                  onSelectedPageChange(selectedPage - 1);
                }
              }}
              className="h-8 w-8 rounded-lg border inline-flex items-center justify-center shrink-0 disabled:opacity-35 cursor-pointer hover:bg-[var(--bg-surface-subtle)]"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
              aria-label="Previous virtual page"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>

            {virtualPages.map((pg) => {
              const selected = selectedPage === pg.pageNumber;
              return (
                <button
                  key={pg.pageNumber}
                  type="button"
                  onClick={() => {
                    setConfirmDismissPage(null);
                    onSelectedPageChange(pg.pageNumber);
                  }}
                  className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                  style={{
                    backgroundColor: selected
                      ? "var(--bg-elevated)"
                      : "var(--bg-surface)",
                    borderColor: selected
                      ? "var(--accent)"
                      : "var(--border-subtle)",
                    color: selected
                      ? "var(--text-primary)"
                      : "var(--text-secondary)",
                  }}
                >
                  <span className={selected ? "font-semibold" : ""}>
                    Page {pg.pageNumber}
                  </span>
                  <span
                    className="font-mono tabular-nums text-[11px]"
                    style={{
                      color:
                        pg.activeCount > 0
                          ? selected
                            ? "var(--accent)"
                            : "var(--text-muted)"
                          : "var(--success)",
                    }}
                  >
                    {pg.activeCount}/{pg.totalCount}
                  </span>
                </button>
              );
            })}

            {virtualPages.length > 1 && (
              <button
                type="button"
                onClick={() => {
                  setConfirmDismissPage(null);
                  onSelectedPageChange("all");
                }}
                className="h-8 px-2.5 rounded-lg border text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                style={{
                  backgroundColor:
                    selectedPage === "all"
                      ? "var(--bg-elevated)"
                      : "var(--bg-surface)",
                  borderColor:
                    selectedPage === "all"
                      ? "var(--accent)"
                      : "var(--border-subtle)",
                  color:
                    selectedPage === "all"
                      ? "var(--text-primary)"
                      : "var(--text-secondary)",
                }}
              >
                All Pages
              </button>
            )}

            <button
              type="button"
              disabled={
                selectedPage === "all" || selectedPage >= virtualPages.length
              }
              onClick={() => {
                if (
                  typeof selectedPage === "number" &&
                  selectedPage < virtualPages.length
                ) {
                  onSelectedPageChange(selectedPage + 1);
                }
              }}
              className="h-8 w-8 rounded-lg border inline-flex items-center justify-center shrink-0 disabled:opacity-35 cursor-pointer hover:bg-[var(--bg-surface-subtle)]"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
              aria-label="Next virtual page"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Stale page dismiss helper + page capacity indicator */}
          <div className="flex items-center gap-2 shrink-0 text-xs">
            {currentPageObj && openCountOnCurrentPage > 0 && (
              <>
                {confirmDismissPage === currentPageObj.pageNumber ? (
                  <div className="inline-flex items-center gap-1.5">
                    <span
                      className="text-[11px]"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Dismiss {openCountOnCurrentPage} open?
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        dismissAutofocusPage(
                          currentPageObj.items
                            .filter((i) => !i.completed)
                            .map((i) => i.id),
                        );
                        setConfirmDismissPage(null);
                      }}
                      className="h-7 px-2 rounded-md text-[11px] font-semibold cursor-pointer"
                      style={{
                        backgroundColor: "var(--warning)",
                        color: "#fff",
                      }}
                    >
                      Confirm
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDismissPage(null)}
                      className="h-7 px-2 rounded-md border text-[11px] cursor-pointer"
                      style={{
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-secondary)",
                      }}
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      setConfirmDismissPage(currentPageObj.pageNumber)
                    }
                    className="h-7 px-2 rounded-md text-[11px] font-medium transition-colors hover:bg-[var(--bg-surface-subtle)] cursor-pointer whitespace-nowrap"
                    style={{ color: "var(--text-muted)" }}
                    title="Cross out remaining unacted items on this page without adding them to Timeline"
                  >
                    Dismiss open ({openCountOnCurrentPage})
                  </button>
                )}
              </>
            )}

            <span
              className="font-mono tabular-nums text-[11px]"
              style={{ color: "var(--text-muted)" }}
            >
              {pageSize}/pg
            </span>
          </div>
        </div>
      </div>

      {/* Docked Temporary Page Drop-Zone Overlay while dragging across multiple pages */}
      {draggingEntryId && virtualPages.length > 1 && (
        <div
          className="fixed top-3 left-1/2 -translate-x-1/2 z-50 max-w-[94vw] rounded-2xl border px-3 py-2 flex items-center gap-1.5 overflow-x-auto no-scrollbar animate-in fade-in duration-150"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--accent)",
            boxShadow: "var(--shadow-popover)",
          }}
        >
          <span
            className="text-[11px] font-medium whitespace-nowrap shrink-0 pr-1"
            style={{ color: "var(--text-secondary)" }}
          >
            Move to page
          </span>
          {virtualPages.map((pg) => {
            const isHovered =
              dropTarget?.kind === "page" &&
              dropTarget.pageNumber === pg.pageNumber;
            return (
              <button
                key={pg.pageNumber}
                ref={(el) => {
                  if (el) pageDropRefs.current.set(pg.pageNumber, el);
                  else pageDropRefs.current.delete(pg.pageNumber);
                }}
                type="button"
                data-af-page-drop={pg.pageNumber}
                className="h-8 min-w-[34px] px-2.5 rounded-lg border font-mono tabular-nums text-xs font-semibold shrink-0 transition-colors"
                style={{
                  backgroundColor: isHovered
                    ? "var(--accent)"
                    : "var(--bg-surface)",
                  borderColor: isHovered
                    ? "var(--accent)"
                    : "var(--border-subtle)",
                  color: isHovered ? "var(--accent-fg)" : "var(--text-primary)",
                }}
              >
                {pg.pageNumber}
              </button>
            );
          })}
        </div>
      )}

      {/* Main Single-Surface Hairline Ledger */}
      {visibleRows.length > 0 ? (
        <div
          className="rounded-2xl border divide-y overflow-hidden"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          {visibleRows.map(({ entry, slotIndex, pageNum }) => {
            const afType = getAutofocusEntryType(entry);
            const meta = AUTOFOCUS_TYPE_META[afType];
            const logs = entry.autofocusLogs ?? [];
            const logsExpanded = expandedLogsIds.has(entry.id);
            const isReentering = reenteringId === entry.id;
            const isBeingDragged = draggingEntryId === entry.id;
            const rowDropPosition =
              dropTarget?.kind === "row" && dropTarget.entryId === entry.id
                ? dropTarget.position
                : null;
            const resolutionLabel = renderResolutionLabel(entry);
            const hasMetaLine =
              Boolean(entry.autofocusAttribution) ||
              Boolean(resolutionLabel) ||
              logs.length > 0 ||
              entry.tags.length > 0;

            return (
              <div
                key={entry.id}
                ref={(el) => {
                  if (el) rowRefs.current.set(entry.id, el);
                  else rowRefs.current.delete(entry.id);
                }}
                data-af-row-id={entry.id}
                data-search-target-id={entry.id}
                onPointerDown={(e) => {
                  if ((e.target as HTMLElement).closest("[data-af-drag-handle]")) {
                    return;
                  }
                  rowLongPress.onPointerDown(entry, e);
                }}
                onPointerMove={(e) => {
                  if (pendingDragRef.current) return;
                  rowLongPress.onPointerMove(e);
                }}
                onPointerUp={() => {
                  if (pendingDragRef.current) return;
                  rowLongPress.onPointerUp();
                }}
                onPointerCancel={() => {
                  if (pendingDragRef.current) return;
                  rowLongPress.onPointerCancel();
                }}
                onClick={(e) => {
                  if (
                    suppressDragClickRef.current ||
                    rowLongPress.consumeLongPressClick()
                  ) {
                    return;
                  }
                  const targetEl = e.target as HTMLElement;
                  if (
                    targetEl.closest(
                      "button, input, textarea, select, a, [data-af-drag-handle]",
                    )
                  ) {
                    return;
                  }
                  openQuickEdit(entry);
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  const targetEl = e.target as HTMLElement | null;
                  if (
                    draggingEntryId ||
                    pendingDragRef.current ||
                    targetEl?.closest("[data-af-drag-handle]")
                  ) {
                    return;
                  }
                  setAfContextMenu({ entry, x: e.clientX, y: e.clientY });
                }}
                className={`group transition-colors cursor-pointer ${
                  isBeingDragged
                    ? "opacity-55 bg-[var(--accent-soft)]"
                    : "hover:bg-[var(--bg-surface-subtle)]"
                }`}
                style={{
                  borderColor: "var(--border-subtle)",
                  boxShadow:
                    rowDropPosition === "before"
                      ? "inset 0 2.5px 0 var(--accent)"
                      : rowDropPosition === "after"
                        ? "inset 0 -2.5px 0 var(--accent)"
                        : undefined,
                }}
              >
                <div className="flex items-start sm:items-center gap-1.5 sm:gap-2 px-2 sm:px-3 py-2.5">
                  {/* Draggable Slot # (Mobile + Desktop) */}
                  <span
                    role="button"
                    tabIndex={0}
                    data-af-drag-handle="true"
                    aria-label={`Drag to reorder slot ${slotIndex}`}
                    title="Drag to reorder or move to another page"
                    onClick={(e) => e.stopPropagation()}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                    }}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      rowLongPress.onPointerCancel();
                      try {
                        e.currentTarget.setPointerCapture(e.pointerId);
                      } catch {
                        // Ignore if pointer capture unavailable
                      }
                      pendingDragRef.current = {
                        entryId: entry.id,
                        startX: e.clientX,
                        startY: e.clientY,
                        activated: false,
                      };
                    }}
                    onPointerMove={(e) => {
                      const pending = pendingDragRef.current;
                      if (!pending || pending.entryId !== entry.id) return;
                      if (!pending.activated) {
                        const dist = Math.hypot(
                          e.clientX - pending.startX,
                          e.clientY - pending.startY,
                        );
                        if (dist < 4) return;
                        pending.activated = true;
                        suppressDragClickRef.current = true;
                        setDraggingEntryId(entry.id);
                      }
                      e.preventDefault();
                      setDropTarget(
                        resolvePointerDropTarget(e.clientX, e.clientY, entry.id),
                      );
                    }}
                    onPointerUp={(e) => {
                      const pending = pendingDragRef.current;
                      if (!pending || pending.entryId !== entry.id) return;
                      e.stopPropagation();
                      if (pending.activated) {
                        const finalDrop =
                          resolvePointerDropTarget(
                            e.clientX,
                            e.clientY,
                            entry.id,
                          ) ?? dropTarget;
                        clearDragState();
                        if (finalDrop?.kind === "page") {
                          moveAutofocusItemToTarget(entry.id, {
                            kind: "page-bottom",
                            pageNumber: finalDrop.pageNumber,
                          });
                        } else if (
                          finalDrop?.kind === "row" &&
                          finalDrop.entryId !== entry.id
                        ) {
                          reorderAutofocusItem(
                            entry.id,
                            finalDrop.entryId,
                            finalDrop.position,
                          );
                        }
                        window.setTimeout(() => {
                          suppressDragClickRef.current = false;
                        }, 120);
                      } else {
                        clearDragState();
                      }
                    }}
                    onPointerCancel={() => {
                      clearDragState();
                      suppressDragClickRef.current = false;
                    }}
                    className="relative before:content-[''] before:absolute before:-inset-y-2.5 before:-inset-x-2 sm:before:inset-0 inline-block w-5 sm:w-6 pt-0.5 sm:pt-0 text-right font-mono tabular-nums text-[11px] shrink-0 select-none touch-none cursor-grab active:cursor-grabbing opacity-70 hover:opacity-100"
                    style={{
                      color: "var(--text-muted)",
                      WebkitTouchCallout: "none",
                      WebkitUserSelect: "none",
                    }}
                  >
                    {String(slotIndex).padStart(2, "0")}
                  </span>

                  {/* Monospaced unboxed type marker */}
                  <span
                    className="font-mono text-xs font-bold shrink-0 pt-0.5 sm:pt-0 select-none"
                    style={{
                      color: entry.completed
                        ? "var(--text-muted)"
                        : meta.accentCss,
                    }}
                    title={meta.label}
                  >
                    [{afType}]
                  </span>

                  {/* Main title (click row opens Quick Edit) + inline metadata */}
                  <div className="flex-1 min-w-0 space-y-0.5">
                    <div
                      className={`text-sm font-medium break-words ${
                        entry.completed
                          ? entry.autofocusResolution === "dismissed"
                            ? "line-through opacity-50"
                            : "line-through opacity-65"
                          : ""
                      }`}
                      style={{
                        color: entry.completed
                          ? "var(--text-muted)"
                          : "var(--text-primary)",
                      }}
                    >
                      {entry.title}
                    </div>

                    {hasMetaLine && (
                      <div
                        className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {entry.autofocusAttribution && (
                          <span className="italic">
                            — {entry.autofocusAttribution}
                          </span>
                        )}

                        {selectedPage === "all" && (
                          <span className="font-mono tabular-nums text-[11px]">
                            p.{pageNum}
                          </span>
                        )}

                        {resolutionLabel && (
                          <span
                            className="font-mono tabular-nums text-[11px]"
                            style={{
                              color:
                                entry.autofocusResolution === "reentered"
                                  ? "var(--accent)"
                                  : entry.scheduledAt && !entry.completed
                                    ? "var(--accent)"
                                    : "var(--text-muted)",
                            }}
                          >
                            {resolutionLabel}
                          </span>
                        )}

                        {logs.length > 0 && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleExpandLogs(entry.id);
                            }}
                            className="inline-flex items-center gap-1 font-mono tabular-nums text-[11px] hover:underline cursor-pointer"
                            style={{ color: "var(--accent)" }}
                          >
                            <History className="w-3 h-3 shrink-0" />
                            <span>
                              {logs.length} {logs.length === 1 ? "log" : "logs"}
                            </span>
                            <ChevronDown
                              className={`w-3 h-3 transition-transform duration-150 ${
                                logsExpanded ? "rotate-180" : ""
                              }`}
                            />
                          </button>
                        )}

                        {entry.tags.map((t) => (
                          <span
                            key={t}
                            className="font-mono text-[11px]"
                            style={{ color: "var(--text-muted)" }}
                          >
                            #{t}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Far-right entry type icon */}
                  <span
                    className="shrink-0 pt-0.5 sm:pt-0 flex items-center justify-center"
                    style={{
                      color: entry.completed
                        ? "var(--text-muted)"
                        : meta.accentCss,
                      opacity: entry.completed ? 0.55 : 0.9,
                    }}
                    title={`${meta.label} ([${afType}])`}
                    aria-label={meta.label}
                  >
                    <AutofocusTypeIcon type={afType} className="w-4 h-4" />
                  </span>
                </div>

                {/* Inline Re-entry Log Prompt */}
                {isReentering && (
                  <form
                    onSubmit={(e) => handleSubmitReentry(e, entry.id)}
                    className="px-3 sm:px-4 pb-3 pt-1 pl-10 sm:pl-12 space-y-2"
                    style={{ backgroundColor: "var(--bg-surface-subtle)" }}
                  >
                    <div
                      className="text-xs font-medium flex items-center justify-between gap-2"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      <span>
                        Log progress for this session — crosses out this row,
                        syncs log to Timeline, and re-enters at the end of the
                        list.
                      </span>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        ref={reentryInputRef}
                        type="text"
                        value={reentryNote}
                        onChange={(e) => setReentryNote(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Escape") {
                            e.preventDefault();
                            setReenteringId(null);
                            setReentryNote("");
                          }
                        }}
                        placeholder="What did you do or notice? e.g. Finished chapter 1..."
                        className="flex-1 h-10 sm:h-9 px-3 rounded-xl border text-sm outline-none"
                        style={{
                          backgroundColor: "var(--bg-surface)",
                          borderColor: "var(--border-strong)",
                          color: "var(--text-primary)",
                        }}
                      />
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="submit"
                          className="h-10 sm:h-9 px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                          style={{
                            backgroundColor: "var(--accent)",
                            color: "var(--accent-fg)",
                          }}
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Re-enter & Log</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            completeAutofocusItem(entry.id, reentryNote);
                            setReenteringId(null);
                            setReentryNote("");
                          }}
                          className="h-10 sm:h-9 px-2.5 rounded-xl border text-xs font-medium cursor-pointer hover:bg-[var(--bg-surface)]"
                          style={{
                            borderColor: "var(--border-subtle)",
                            color: "var(--success)",
                          }}
                          title="Finished 100% — cross out without re-entering"
                        >
                          Done Instead
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setReenteringId(null);
                            setReentryNote("");
                          }}
                          className="h-10 w-10 sm:h-9 sm:w-9 rounded-xl border inline-flex items-center justify-center cursor-pointer hover:bg-[var(--bg-surface)]"
                          style={{
                            borderColor: "var(--border-subtle)",
                            color: "var(--text-muted)",
                          }}
                          aria-label="Cancel re-entry"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </form>
                )}

                {/* Expanded Chronological Session Log History */}
                {logsExpanded && logs.length > 0 && (
                  <div
                    className="px-3 sm:px-4 pb-3 pt-1.5 pl-10 sm:pl-14 space-y-1.5 border-t"
                    style={{
                      backgroundColor: "var(--bg-surface-subtle)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    <div
                      className="text-[11px] font-mono uppercase tracking-wider"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Session History ({logs.length})
                    </div>
                    <ul className="space-y-1">
                      {logs.map((log) => (
                        <li
                          key={log.id}
                          className="text-xs flex flex-col sm:flex-row sm:items-baseline gap-0.5 sm:gap-2"
                        >
                          <span
                            className="font-mono tabular-nums text-[11px] shrink-0"
                            style={{ color: "var(--text-muted)" }}
                          >
                            {formatCompactDayHeading(
                              toLocalDateKey(log.loggedAt),
                            )}{" "}
                            · {formatTime(log.loggedAt, timeFormat)}
                          </span>
                          <span style={{ color: "var(--text-primary)" }}>
                            {log.text}
                          </span>
                        </li>
                      ))}
                    </ul>
                    {entry.autofocusPromotedTarget && (
                      <button
                        type="button"
                        onClick={() =>
                          handleJumpToTarget(entry.autofocusPromotedTarget!)
                        }
                        className="inline-flex items-center gap-1 text-[11px] font-medium hover:underline cursor-pointer pt-0.5"
                        style={{ color: "var(--accent)" }}
                      >
                        <span>
                          Open in{" "}
                          {entry.autofocusPromotedTarget.kind === "note"
                            ? "Notes"
                            : entry.autofocusPromotedTarget.title}
                        </span>
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div
          className="rounded-2xl border p-8 text-center space-y-2"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <Sparkles
            className="w-5 h-5 mx-auto"
            style={{ color: "var(--accent)" }}
          />
          <div className="text-sm font-semibold">
            {sortedEntries.length === 0
              ? "Your Autofocus notebook is clean"
              : "No items match this filter on the current page"}
          </div>
          <p
            className="text-xs max-w-md mx-auto"
            style={{ color: "var(--text-muted)" }}
          >
            {sortedEntries.length === 0
              ? "Capture tasks [t], media [m], info [i], notes [w], or commonplacing quotes [c] below. Scan the page slowly and act on what stands out—nothing reaches Timeline until you log a session, cross it out, or schedule it."
              : "Switch page or adjust your type / crossed-out filter above."}
          </p>
        </div>
      )}

      {/* Media -> Lists Picker Modal / Sheet */}
      {mediaPromoteEntry && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Send item to list"
        >
          <div
            className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
            onClick={() => setMediaPromoteEntry(null)}
          />
          <div
            className="relative z-10 w-full max-w-md rounded-t-2xl sm:rounded-2xl border p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] sm:pb-5 space-y-4 animate-in slide-in-from-bottom-4 sm:fade-in sm:zoom-in-95 duration-200"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-strong)",
              boxShadow: "var(--shadow-popover)",
            }}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="font-display text-sm font-bold">
                  {getAutofocusEntryType(mediaPromoteEntry) === "i"
                    ? "Send Info to List"
                    : "Send Media to List"}
                </h3>
                <p
                  className="text-xs truncate mt-0.5"
                  style={{ color: "var(--text-muted)" }}
                >
                  {mediaPromoteEntry.title}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMediaPromoteEntry(null)}
                className="h-9 w-9 sm:h-7 sm:w-7 flex items-center justify-center rounded-lg cursor-pointer"
                style={{ color: "var(--text-muted)" }}
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="relative">
              <Search
                className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2"
                style={{ color: "var(--text-muted)" }}
              />
              <input
                type="text"
                value={listSearch}
                onChange={(e) => setListSearch(e.target.value)}
                placeholder="Filter lists..."
                autoFocus
                className="w-full h-10 sm:h-9 pl-8 pr-3 rounded-xl border text-xs outline-none"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              />
            </div>

            <div
              className="max-h-56 overflow-y-auto rounded-xl border divide-y"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
            >
              {availableListsForMedia.length > 0 ? (
                availableListsForMedia.map((list) => (
                  <button
                    key={list.id}
                    type="button"
                    onClick={() => {
                      const targetEntry = mediaPromoteEntry;
                      setMediaPromoteEntry(null);
                      handlePromoteAndPrompt(targetEntry, {
                        target: "list",
                        listId: list.id,
                      });
                    }}
                    className="w-full px-3 py-2.5 flex items-center justify-between gap-2 text-left text-xs hover:bg-[var(--bg-surface-subtle)] transition-colors cursor-pointer"
                    style={{ borderColor: "var(--border-subtle)" }}
                  >
                    <span className="font-medium truncate">{list.title}</span>
                    <span
                      className="font-mono text-[11px] shrink-0"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {list.listType || "checklist"}
                    </span>
                  </button>
                ))
              ) : (
                <div
                  className="p-4 text-center text-xs"
                  style={{ color: "var(--text-muted)" }}
                >
                  No matching lists yet. Create one below.
                </div>
              )}
            </div>

            <form
              onSubmit={handleCreateAndPromoteList}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                value={newListTitle}
                onChange={(e) => setNewListTitle(e.target.value)}
                placeholder="Or create new list..."
                className="flex-1 h-10 sm:h-9 px-3 rounded-xl border text-xs outline-none"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              />
              <button
                type="submit"
                disabled={!newListTitle.trim()}
                className="h-10 sm:h-9 px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer shrink-0"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-fg)",
                }}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Create & Send</span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Quick Edit Modal (Desktop) / Bottom Slide-up Sheet (Mobile) */}
      {quickEditSession && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Quick edit Autofocus item"
        >
          <div
            className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
            onClick={() => {
              quickEditEntryIdRef.current = null;
              setQuickEditSession(null);
            }}
          />
          <form
            onSubmit={handleSaveQuickEdit}
            className="relative z-10 w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl border p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] sm:pb-5 space-y-4 animate-in slide-in-from-bottom-4 sm:fade-in sm:zoom-in-95 duration-200"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-strong)",
              boxShadow: "var(--shadow-popover)",
            }}
          >
            <div className="sm:hidden flex justify-center -mt-2 mb-1">
              <div
                className="w-10 h-1 rounded-full"
                style={{ backgroundColor: "var(--border-strong)" }}
              />
            </div>

            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-sm font-bold">Quick Edit</h3>
              <button
                type="button"
                onClick={() => {
                  quickEditEntryIdRef.current = null;
                  setQuickEditSession(null);
                }}
                className="h-9 w-9 sm:h-7 sm:w-7 flex items-center justify-center rounded-lg cursor-pointer"
                style={{ color: "var(--text-muted)" }}
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Entry Type Switcher */}
            <div className="space-y-1.5">
              <label
                className="text-xs font-medium"
                style={{ color: "var(--text-secondary)" }}
              >
                Entry Type
              </label>
              <div
                className="flex items-center gap-1 p-1 rounded-xl border overflow-x-auto no-scrollbar"
                style={{
                  backgroundColor: "var(--bg-surface-subtle)",
                  borderColor: "var(--border-subtle)",
                }}
                role="radiogroup"
                aria-label="Autofocus entry type"
              >
                {AUTOFOCUS_TYPE_ORDER.map((code) => {
                  const meta = AUTOFOCUS_TYPE_META[code];
                  const selected = quickEditSession.autofocusType === code;
                  return (
                    <button
                      key={code}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() =>
                        setQuickEditSession((prev) =>
                          prev ? { ...prev, autofocusType: code } : prev,
                        )
                      }
                      className="h-8 sm:h-7 px-2.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                      style={{
                        backgroundColor: selected
                          ? "var(--bg-surface)"
                          : "transparent",
                        color: selected
                          ? "var(--text-primary)"
                          : "var(--text-muted)",
                        boxShadow: selected
                          ? "0 1px 2px rgba(0,0,0,0.06)"
                          : "none",
                      }}
                    >
                      <span
                        className="font-mono font-bold text-[11px]"
                        style={{
                          color: selected
                            ? meta.accentCss
                            : "var(--text-muted)",
                        }}
                      >
                        {code}
                      </span>
                      <span>{meta.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Title Input */}
            <div className="space-y-1.5">
              <label
                htmlFor="af-quick-edit-title"
                className="text-xs font-medium"
                style={{ color: "var(--text-secondary)" }}
              >
                Title
              </label>
              <input
                id="af-quick-edit-title"
                ref={quickEditTitleInputRef}
                type="text"
                value={quickEditSession.title}
                onChange={(e) =>
                  setQuickEditSession((prev) =>
                    prev ? { ...prev, title: e.target.value } : prev,
                  )
                }
                placeholder="Item title..."
                className="w-full h-11 sm:h-9 px-3 rounded-xl border text-sm outline-none"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              />
            </div>

            {/* Optional Content Box */}
            <div className="space-y-1.5">
              <label
                htmlFor="af-quick-edit-content"
                className="text-xs font-medium"
                style={{ color: "var(--text-secondary)" }}
              >
                Notes / Content{" "}
                <span style={{ color: "var(--text-muted)" }}>(optional)</span>
              </label>
              <textarea
                id="af-quick-edit-content"
                rows={4}
                value={quickEditSession.contentText}
                onChange={(e) => {
                  quickEditContentDirtyRef.current = true;
                  setQuickEditSession((prev) =>
                    prev ? { ...prev, contentText: e.target.value } : prev,
                  );
                }}
                placeholder="Add details, links, or context..."
                className="w-full p-3 rounded-xl border text-sm outline-none resize-y min-h-[96px]"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              />
            </div>

            {(() => {
              const quickEditEntry = workspace.entries.find(
                (e) => e.id === quickEditSession.entryId,
              );
              const isEntryCompleted = Boolean(quickEditEntry?.completed);
              return (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        const trimmedTitle = quickEditSession.title.trim();
                        if (trimmedTitle) {
                          updateEntry(quickEditSession.entryId, {
                            title: trimmedTitle,
                            autofocusType: quickEditSession.autofocusType,
                            content: textToAutofocusHtml(
                              quickEditSession.contentText,
                            ),
                          });
                        }
                        if (isEntryCompleted) {
                          toggleEntryCompleted(quickEditSession.entryId);
                        } else {
                          completeAutofocusItem(quickEditSession.entryId);
                        }
                        quickEditEntryIdRef.current = null;
                        setQuickEditSession(null);
                      }}
                      className="h-10 sm:h-9 px-3 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer hover:bg-[var(--bg-surface-subtle)]"
                      style={{
                        borderColor: "var(--border-subtle)",
                        color: isEntryCompleted
                          ? "var(--accent)"
                          : "var(--success)",
                      }}
                    >
                      {isEntryCompleted ? (
                        <>
                          <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                          <span>Restore</span>
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          <span>Cross Out</span>
                        </>
                      )}
                    </button>

                    {!isEntryCompleted && (
                      <button
                        type="button"
                        onClick={() => {
                          const trimmedTitle = quickEditSession.title.trim();
                          if (trimmedTitle) {
                            updateEntry(quickEditSession.entryId, {
                              title: trimmedTitle,
                              autofocusType: quickEditSession.autofocusType,
                              content: textToAutofocusHtml(
                                quickEditSession.contentText,
                              ),
                            });
                          }
                          dismissAutofocusItem(quickEditSession.entryId);
                          quickEditEntryIdRef.current = null;
                          setQuickEditSession(null);
                        }}
                        className="h-10 sm:h-9 px-3 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer hover:bg-[var(--bg-surface-subtle)]"
                        style={{
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-secondary)",
                        }}
                        title="Drop without logging to Timeline"
                      >
                        <CircleSlash className="w-3.5 h-3.5 shrink-0" />
                        <span>Dismiss</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        const targetId = quickEditSession.entryId;
                        quickEditEntryIdRef.current = null;
                        setQuickEditSession(null);
                        deleteAutofocusItemWithUndo(targetId);
                      }}
                      className="h-10 sm:h-9 px-3 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer hover:bg-[var(--bg-surface-subtle)]"
                      style={{
                        borderColor: "var(--border-subtle)",
                        color: "var(--danger)",
                      }}
                      title="Delete item (with Undo)"
                    >
                      <Trash2 className="w-3.5 h-3.5 shrink-0" />
                      <span>Delete</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-2 ml-auto">
                    <button
                      type="button"
                      onClick={() => {
                        quickEditEntryIdRef.current = null;
                        setQuickEditSession(null);
                      }}
                      className="h-10 sm:h-9 px-3.5 rounded-xl border text-xs font-medium cursor-pointer hover:bg-[var(--bg-surface-subtle)]"
                      style={{
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-secondary)",
                      }}
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={!quickEditSession.title.trim()}
                      className="h-10 sm:h-9 px-4 rounded-xl text-xs font-semibold disabled:opacity-40 cursor-pointer"
                      style={{
                        backgroundColor: "var(--accent)",
                        color: "var(--accent-fg)",
                      }}
                    >
                      Save Changes
                    </button>
                  </div>
                </div>
              );
            })()}
          </form>
        </div>
      )}

      {/* Custom Autofocus Context Menu (Desktop Popover + Mobile Long-Press Sheet) */}
      <FocusAutofocusContextMenu
        state={afContextMenu}
        onClose={() => setAfContextMenu(null)}
        onOpenDetail={onOpenDetail}
        onScheduleDate={handleScheduleDate}
        onStartReentry={openReentryPrompt}
        onStartToList={(entry) => {
          setListSearch("");
          setNewListTitle("");
          setMediaPromoteEntry(entry);
        }}
        onPromoteToNote={(entry) =>
          handlePromoteAndPrompt(entry, { target: "note" })
        }
        onPromoteToCommonplacing={(entry) =>
          handlePromoteAndPrompt(entry, { target: "commonplacing" })
        }
        onJumpToTarget={handleJumpToTarget}
        onCrossOutItem={(entry) => {
          if (!entry.completed) {
            completeAutofocusItem(entry.id);
          }
        }}
        onDismissItem={(entry) => {
          if (!entry.completed) {
            dismissAutofocusItem(entry.id);
          }
        }}
        onRestoreItem={(entry) => {
          if (entry.completed) {
            toggleEntryCompleted(entry.id);
          }
        }}
        onSendToTop={(entry) => handleSendPositionRequest(entry, "top")}
        onSendToBottom={(entry) => handleSendPositionRequest(entry, "bottom")}
        onDeleteWithUndo={deleteAutofocusItemWithUndo}
      />

      {/* Multi-page Send-to-Top / Send-to-Bottom Dialog */}
      {sendPositionDialog && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={
            sendPositionDialog.direction === "top"
              ? "Send item to top"
              : "Send item to bottom"
          }
        >
          <div
            className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
            onClick={() => setSendPositionDialog(null)}
          />
          <div
            className="relative z-10 w-full sm:max-w-sm rounded-t-2xl sm:rounded-2xl border p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] sm:pb-5 space-y-4 animate-in slide-in-from-bottom-4 sm:fade-in sm:zoom-in-95 duration-200"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-strong)",
              boxShadow: "var(--shadow-popover)",
            }}
          >
            <div className="sm:hidden flex justify-center -mt-2 mb-1">
              <div
                className="w-10 h-1 rounded-full"
                style={{ backgroundColor: "var(--border-strong)" }}
              />
            </div>

            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="font-display text-sm font-bold">
                  {sendPositionDialog.direction === "top"
                    ? "Send to top"
                    : "Send to bottom"}
                </h3>
                <p
                  className="text-xs truncate mt-0.5"
                  style={{ color: "var(--text-muted)" }}
                >
                  {sendPositionDialog.entry.title}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSendPositionDialog(null)}
                className="h-9 w-9 sm:h-7 sm:w-7 flex items-center justify-center rounded-lg cursor-pointer"
                style={{ color: "var(--text-muted)" }}
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              <button
                type="button"
                onClick={() => {
                  moveAutofocusItemToTarget(sendPositionDialog.entry.id, {
                    kind:
                      sendPositionDialog.direction === "top"
                        ? "page-top"
                        : "page-bottom",
                    pageNumber: sendPositionDialog.currentPageNumber,
                  });
                  setSendPositionDialog(null);
                }}
                className="w-full px-3.5 py-3 rounded-xl border text-left transition-colors hover:bg-[var(--bg-surface-subtle)] cursor-pointer flex items-center justify-between gap-2"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold">
                    {sendPositionDialog.direction === "top"
                      ? `Top of Page ${sendPositionDialog.currentPageNumber}`
                      : `Bottom of Page ${sendPositionDialog.currentPageNumber}`}
                  </div>
                  <div
                    className="text-[11px]"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {sendPositionDialog.direction === "top"
                      ? "Keep on current page, moved to its first slot"
                      : "Keep on current page, moved to its last slot"}
                  </div>
                </div>
                {sendPositionDialog.direction === "top" ? (
                  <ArrowUpToLine
                    className="w-4 h-4 shrink-0"
                    style={{ color: "var(--accent)" }}
                  />
                ) : (
                  <ArrowDownToLine
                    className="w-4 h-4 shrink-0"
                    style={{ color: "var(--accent)" }}
                  />
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  moveAutofocusItemToTarget(sendPositionDialog.entry.id, {
                    kind:
                      sendPositionDialog.direction === "top"
                        ? "list-top"
                        : "list-bottom",
                  });
                  setSendPositionDialog(null);
                }}
                className="w-full px-3.5 py-3 rounded-xl border text-left transition-colors hover:bg-[var(--bg-surface-subtle)] cursor-pointer flex items-center justify-between gap-2"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold">
                    {sendPositionDialog.direction === "top"
                      ? "Top of entire list (Page 1)"
                      : `Bottom of entire list (Page ${virtualPages.length})`}
                  </div>
                  <div
                    className="text-[11px]"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {sendPositionDialog.direction === "top"
                      ? "Move to the very start of the queue"
                      : "Move to the very end of the queue"}
                  </div>
                </div>
                <ArrowRight
                  className="w-4 h-4 shrink-0"
                  style={{ color: "var(--text-muted)" }}
                />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Post-Promotion Keep Crossed Out vs Delete Prompt */}
      {postPromotePrompt && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="After sending item"
        >
          <div
            className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
            onClick={() => setPostPromotePrompt(null)}
          />
          <div
            className="relative z-10 w-full sm:max-w-sm rounded-t-2xl sm:rounded-2xl border p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] sm:pb-5 space-y-4 animate-in slide-in-from-bottom-4 sm:fade-in sm:zoom-in-95 duration-200"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-strong)",
              boxShadow: "var(--shadow-popover)",
            }}
          >
            <div className="sm:hidden flex justify-center -mt-2 mb-1">
              <div
                className="w-10 h-1 rounded-full"
                style={{ backgroundColor: "var(--border-strong)" }}
              />
            </div>

            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="font-display text-sm font-bold">
                  Sent to{" "}
                  {postPromotePrompt.promotedTarget.kind === "note"
                    ? "Notes"
                    : postPromotePrompt.promotedTarget.title}
                </h3>
                <p
                  className="text-xs truncate mt-0.5"
                  style={{ color: "var(--text-muted)" }}
                >
                  {postPromotePrompt.title}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPostPromotePrompt(null)}
                className="h-9 w-9 sm:h-7 sm:w-7 flex items-center justify-center rounded-lg cursor-pointer"
                style={{ color: "var(--text-muted)" }}
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p
              className="text-xs"
              style={{ color: "var(--text-secondary)" }}
            >
              Keep this item crossed out in your Autofocus log, or delete it
              from Autofocus?
            </p>

            <div className="space-y-2">
              <button
                type="button"
                onClick={() => setPostPromotePrompt(null)}
                className="w-full px-3.5 py-2.5 rounded-xl border text-left transition-colors hover:bg-[var(--bg-surface-subtle)] cursor-pointer flex items-center justify-between gap-2"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--accent)",
                }}
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold">
                    Keep as crossed out
                  </div>
                  <div
                    className="text-[11px]"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Retain entry with Jump to Target link
                  </div>
                </div>
                <Check
                  className="w-4 h-4 shrink-0"
                  style={{ color: "var(--accent)" }}
                />
              </button>

              <button
                type="button"
                onClick={() => {
                  const id = postPromotePrompt.entryId;
                  setPostPromotePrompt(null);
                  deleteAutofocusItemWithUndo(id);
                }}
                className="w-full px-3.5 py-2.5 rounded-xl border text-left transition-colors hover:bg-[var(--bg-surface-subtle)] cursor-pointer flex items-center justify-between gap-2"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <div className="min-w-0">
                  <div
                    className="text-xs font-semibold"
                    style={{ color: "var(--danger)" }}
                  >
                    Delete from Autofocus
                  </div>
                  <div
                    className="text-[11px]"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Remove this Autofocus row (keeps promoted target)
                  </div>
                </div>
                <Trash2
                  className="w-4 h-4 shrink-0"
                  style={{ color: "var(--danger)" }}
                />
              </button>

              <button
                type="button"
                onClick={() => {
                  const target = postPromotePrompt.promotedTarget;
                  setPostPromotePrompt(null);
                  handleJumpToTarget(target);
                }}
                className="w-full h-9 px-3 rounded-xl text-xs font-medium inline-flex items-center justify-center gap-1.5 hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                style={{ color: "var(--accent)" }}
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>
                  Jump to{" "}
                  {postPromotePrompt.promotedTarget.kind === "note"
                    ? "Note"
                    : postPromotePrompt.promotedTarget.title}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
