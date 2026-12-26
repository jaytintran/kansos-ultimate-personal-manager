import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Archive,
  ArrowDownToLine,
  ArrowRight,
  ArrowUpDown,
  ArrowUpToLine,
  Calendar,
  Check,
  CheckCheck,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleSlash,
  Clock,
  CornerDownLeft,
  CornerDownRight,
  ExternalLink,
  GripVertical,
  History,
  ListChecks,
  ListFilter,
  Loader,
  Maximize2,
  Plus,
  RotateCcw,
  Search,
  Send,
  Sparkles,
  Timer,
  Trash2,
  Trophy,
  X,
} from "lucide-react";
import { useWorkspace } from "../../context/WorkspaceContext";
import {
  AUTOFOCUS_GROUP_OPTIONS,
  AUTOFOCUS_SORT_OPTIONS,
  AUTOFOCUS_TYPE_META,
  AUTOFOCUS_TYPE_ORDER,
  AutofocusDisplaySettings,
  AutofocusGroupByMode,
  AutofocusSortApplyMode,
  AutofocusSortMode,
  AutofocusSortPrefsMap,
  canAbsorbIntoAutofocusTask,
  canHoldTaskChecklist,
  clampAutofocusPageSize,
  computeAutofocusVirtualPages,
  detectAutofocusPrefix,
  formatDurationMinutesCompact,
  getAutofocusEntryType,
  getAutofocusGroupDescriptor,
  getSortedAutofocusEntries,
  getTaskSubtaskCounts,
  groupAutofocusEntriesForPagination,
  isAutofocusDurationEligibleType,
  parseDurationTextInput,
  readAutofocusDisplaySettings,
  readAutofocusSortPrefs,
  resolveAutofocusCompletedAt,
  saveAutofocusDisplaySettings,
  saveAutofocusSortPrefs,
  sortAutofocusEntriesByMode,
  textToAutofocusHtml,
} from "../../lib/autofocusUtils";
import {
  AutofocusPlannerPrefs,
  formatMinutesLabel,
  formatPlannerDayHeading,
  getEntryDurationMinutes,
  getEntryScheduledDayKey,
  isEntryAllDayScheduled,
  makeAllDayDateIso,
  makeLocalDateTimeIso,
  PLANNER_MINUTE_PX,
  PLANNER_TOTAL_MINUTES,
  readAutofocusPlannerPrefs,
  saveAutofocusPlannerPrefs,
  snapMinutes,
} from "../../lib/autofocusPlannerUtils";
import {
  FocusAutofocusPlannerDrawer,
  FocusAutofocusPlannerMobileSheet,
  PendingDayDropPrompt,
  PlannerExternalDropHover,
} from "./FocusAutofocusPlannerDrawer";
import {
  getEffectiveEntryContent,
  resolveEntryContent,
} from "../../lib/bodyStore";
import {
  AutofocusBucket,
  AutofocusEntryType,
  AutofocusPromotedTarget,
  CompletionParserRules,
  DetailSheetTarget,
  Entry,
  ViewId,
} from "../../types";
import {
  DEFAULT_AUTOFOCUS_PARSER_RULES,
  resolveAutofocusParserRules,
} from "../../lib/completionParserRules";
import { BACK_PRIORITY, useBackHandler } from "../../utils/androidBackNav";
import {
  formatCompactDayHeading,
  formatTime,
  getTodayKey,
  isVisibleOnTimeline,
  toLocalDateKey,
} from "../../utils/date";
import { parseNlpInput } from "../../utils/nlp";
import type { TimestampFieldFocus } from "../TimestampsModal";
import { AutofocusTypeIcon } from "./AutofocusTypeIcon";
import {
  AutofocusContextMenuState,
  FocusAutofocusContextMenu,
} from "./FocusAutofocusContextMenu";
import {
  AutofocusDeletePromptState,
  FocusAutofocusDeleteModal,
} from "./FocusAutofocusDeleteModal";
import {
  AutofocusLogsModalState,
  FocusAutofocusLogsModal,
} from "./FocusAutofocusLogsModal";
import {
  AutofocusNestModalState,
  FocusAutofocusNestModal,
} from "./FocusAutofocusNestModal";
import { FocusAutofocusScheduleModal } from "./FocusAutofocusScheduleModal";
import {
  AutofocusOpenSwipeTray,
  FocusAutofocusSwipeableRow,
} from "./FocusAutofocusSwipeableRow";
import { FocusAutofocusToolbarMenu } from "./FocusAutofocusToolbarMenu";
import { TaskChecklistEditor } from "../tasks/TaskChecklistEditor";
import { useRowTouchLongPress } from "./useRowLongPress";

const HIDE_CROSSED_STORAGE_KEY = "kanso:autofocus-hide-crossed";
const HIDE_DISMISSED_STORAGE_KEY = "kanso:autofocus-hide-dismissed";
const STATUS_FILTER_STORAGE_KEY = "kanso:autofocus-status-filter";
const TYPE_FILTER_STORAGE_KEY = "kanso:autofocus-type-filter";
export type AutofocusStatusFilter = "all" | "crossed" | "dismissed";

function readStoredStatusFilter(): AutofocusStatusFilter {
  try {
    const raw = localStorage.getItem(STATUS_FILTER_STORAGE_KEY);
    if (raw === "all" || raw === "crossed" || raw === "dismissed") return raw;
  } catch {
    // Ignore storage error
  }
  return "all";
}

function readStoredTypeFilter(): AutofocusEntryType | "all" {
  try {
    const raw = localStorage.getItem(TYPE_FILTER_STORAGE_KEY);
    if (
      raw === "all" ||
      raw === "t" ||
      raw === "m" ||
      raw === "i" ||
      raw === "w" ||
      raw === "c"
    ) {
      return raw;
    }
  } catch {
    // Ignore storage error
  }
  return "all";
}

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
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const justSubmittedAtRef = useRef(0);

  const parserRules = useMemo(
    () => resolveAutofocusParserRules(workspace.settings.autofocusParserRules),
    [workspace.settings.autofocusParserRules],
  );
  const parserDisabled = !parserRules.dateTimeParserEnabled;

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
        {
          disableDateTime: parserDisabled,
          disableDuration: !isAutofocusDurationEligibleType(effectiveType),
          enableCompletion: parserRules.completionEnabled,
          enableTimedCompletion: parserRules.timedSuffixEnabled,
          enableUntimedLowercaseCompletion: parserRules.untimedLowercaseEnabled,
          enableCapitalizedRetainedCompletion:
            parserRules.capitalizedRetainedEnabled,
          backcalculateDurationFromTimedDone:
            parserRules.backcalculateTimedDuration,
          backcalculateDurationFromUntimedDone:
            parserRules.backcalculateUntimedDuration,
          autoDeriveGapDuration: parserRules.autoDeriveGapDuration,
          createdAtMode: parserRules.createdAtMode,
        },
      ),
    [
      prefixInfo.strippedText,
      workspace.settings.timeFormat,
      parserDisabled,
      effectiveType,
      parserRules,
    ],
  );

  const isCompletionMissingTitle = parsed.completed && parsed.titleIsEmpty;
  const canSubmit =
    Boolean(prefixInfo.strippedText.trim()) && !isCompletionMissingTitle;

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

  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 92)}px`;
  }, [value]);

  const submitCapture = () => {
    if (!canSubmit) return;
    const created = addAutofocusItem(value, {
      typeOverride: selectedType,
      attribution:
        effectiveType === "c" || effectiveType === "m"
          ? attribution.trim()
          : undefined,
      disableDateTimeParser: parserDisabled,
    });
    if (created) {
      justSubmittedAtRef.current = Date.now();
      setValue("");
      setAttribution("");
      if (inputRef.current) {
        inputRef.current.value = "";
        inputRef.current.style.height = "auto";
      }
      onAddedEntry?.(created);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    submitCapture();
  };

  const showAttributionInput =
    (effectiveType === "c" || effectiveType === "m") &&
    !value.includes(" — ") &&
    !value.includes(" -- ");

  const hasPreview =
    parsed.tokens.length > 0 ||
    Boolean(parsed.scheduledAt) ||
    Boolean(parsed.durationMinutes);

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
                  tok.kind === "done"
                    ? "var(--success)"
                    : tok.kind === "created" || tok.kind === "tag"
                      ? "var(--text-secondary)"
                      : "var(--accent)",
              }}
            >
              {tok.kind === "done" && (
                <CheckCircle2 className="w-3 h-3 shrink-0" />
              )}
              {tok.kind === "created" && (
                <Loader className="w-3 h-3 shrink-0 opacity-75" />
              )}
              {tok.kind === "duration" && <Timer className="w-3 h-3 shrink-0" />}
              <span>
                {tok.kind === "tag"
                  ? tok.label.startsWith("#")
                    ? tok.label
                    : `#${tok.label}`
                  : tok.label}
              </span>
            </span>
          ))}
          {isCompletionMissingTitle ? (
            <span
              className="inline-flex items-center gap-1 text-[11px]"
              style={{ color: "var(--warning)" }}
            >
              <span>No title yet</span>
            </span>
          ) : parsed.scheduledAt ? (
            <span
              className="inline-flex items-center gap-1 font-mono tabular-nums text-[11px]"
              style={{ color: parsed.completed ? "var(--text-muted)" : "var(--accent)" }}
            >
              <Clock className="w-3 h-3 shrink-0" />
              <span>
                {parsed.completed
                  ? "Crossed out · syncs to Timeline"
                  : "Will sync to Timeline on scheduled date"}
              </span>
            </span>
          ) : parsed.completed ? (
            <span
              className="inline-flex items-center gap-1 text-[11px]"
              style={{ color: "var(--text-muted)" }}
            >
              <span>Added crossed out on current page</span>
            </span>
          ) : null}
          {!parsed.completed &&
            parsed.durationMinutes &&
            !parsed.scheduledAt &&
            isAutofocusDurationEligibleType(effectiveType) && (
              <span
                className="inline-flex items-center gap-1 text-[11px]"
                style={{ color: "var(--text-muted)" }}
              >
                <span>
                  Caps cross-out time at start +{" "}
                  {formatDurationMinutesCompact(parsed.durationMinutes)}
                </span>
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
        {/* Entry type selector bar + Mobile Send icon button */}
        <div className="flex items-center justify-between gap-1.5">
          <div className="flex-1 min-w-0 overflow-x-auto no-scrollbar">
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
          </div>

          <button
            type="submit"
            disabled={!canSubmit}
            aria-label={`Add ${effectiveMeta.label}`}
            title={`Add ${effectiveMeta.label}`}
            className="sm:hidden h-8 w-8 rounded-lg inline-flex items-center justify-center shrink-0 transition-all disabled:opacity-35 cursor-pointer active:scale-95"
            style={{
              backgroundColor: canSubmit
                ? "var(--accent)"
                : "var(--bg-surface-subtle)",
              color: canSubmit
                ? "var(--accent-fg)"
                : "var(--text-muted)",
            }}
          >
            <Send className="w-3.5 h-3.5" />
          </button>

          <span
            className="hidden md:inline text-[11px] font-mono whitespace-nowrap shrink-0 pr-1.5"
            style={{ color: "var(--text-muted)" }}
          >
            {parserDisabled
              ? "Prefix t/m/i/w/c · date parser off"
              : "Prefix t/m/i/w/c · stays off Timeline until acted on"}
          </span>
        </div>

        {/* Multi-line auto-expanding input row + optional attribution */}
        <div className="flex flex-col sm:flex-row sm:items-end gap-1.5">
          <div className="flex items-start gap-1.5 sm:gap-2 flex-1 min-w-0">
            <span
              className="font-mono text-xs font-bold pl-2 pt-2 shrink-0 select-none"
              style={{ color: effectiveMeta.accentCss }}
            >
              [{effectiveType}]
            </span>
            <textarea
              ref={inputRef}
              rows={1}
              enterKeyHint="send"
              value={value}
              onChange={(e) => {
                const next = e.target.value;
                if (
                  next === "\n" &&
                  Date.now() - justSubmittedAtRef.current < 150
                ) {
                  setValue("");
                  if (inputRef.current) {
                    inputRef.current.value = "";
                  }
                  return;
                }
                setValue(next);
              }}
              onKeyDown={(e) => {
                if (
                  e.key === "Enter" &&
                  !e.shiftKey &&
                  !e.nativeEvent.isComposing
                ) {
                  e.preventDefault();
                  submitCapture();
                }
              }}
              placeholder={effectiveMeta.placeholder}
              className="flex-1 min-w-0 bg-transparent text-sm leading-5 outline-none placeholder:opacity-60 min-h-[36px] max-h-[92px] py-2 px-1 resize-none overflow-y-auto"
              style={{ color: "var(--text-primary)" }}
              aria-label="Add Autofocus entry"
            />
          </div>

          {(showAttributionInput || Boolean(prefixInfo.strippedText.trim()) || true) && (
            <div
              className={`flex items-center gap-1.5 ${
                showAttributionInput ? "" : "hidden sm:flex"
              }`}
            >
              {showAttributionInput && (
                <input
                  type="text"
                  enterKeyHint="send"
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
                disabled={!canSubmit}
                className="hidden sm:inline-flex h-9 px-3.5 rounded-xl text-xs font-semibold items-center gap-1.5 transition-opacity whitespace-nowrap shrink-0 disabled:opacity-40 cursor-pointer"
                style={{
                  backgroundColor: canSubmit
                    ? "var(--accent)"
                    : "var(--bg-surface-subtle)",
                  color: canSubmit
                    ? "var(--accent-fg)"
                    : "var(--text-muted)",
                }}
              >
                <span>Add {effectiveMeta.label}</span>
                <CornerDownLeft className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>
    </form>
  );
};

interface FocusAutofocusWorkspaceProps {
  bucket?: AutofocusBucket;
  onOpenDetail: (target: DetailSheetTarget) => void;
  onOpenTimestamps?: (entryId: string, focus?: TimestampFieldFocus) => void;
  onNavigateView?: (view: ViewId) => void;
  onJumpToNote?: (noteId: string) => void;
  onJumpToListItem?: (listItemId: string) => void;
  jumpTargetId?: string | null;
  onJumpTargetHandled?: () => void;
  selectedPage: number | "all";
  onSelectedPageChange: (next: number | "all") => void;
  bulkDockContainer?: HTMLDivElement | null;
  stickyToolbarContainer?: HTMLDivElement | null;
  plannerDockContainer?: HTMLDivElement | null;
  plannerOpen?: boolean;
  onSetPlannerOpen?: (open: boolean) => void;
  mobilePlannerOpen?: boolean;
  onCloseMobilePlanner?: () => void;
  onSelectionModeChange?: (active: boolean) => void;
}

export const FocusAutofocusWorkspace: React.FC<FocusAutofocusWorkspaceProps> = ({
  bucket = "main",
  onOpenDetail,
  onOpenTimestamps,
  onNavigateView,
  onJumpToNote,
  onJumpToListItem,
  jumpTargetId,
  onJumpTargetHandled,
  selectedPage,
  onSelectedPageChange,
  bulkDockContainer,
  stickyToolbarContainer,
  plannerDockContainer,
  plannerOpen: controlledPlannerOpen,
  onSetPlannerOpen,
  mobilePlannerOpen: controlledMobilePlannerOpen,
  onCloseMobilePlanner,
  onSelectionModeChange,
}) => {
  const {
    workspace,
    updateEntry,
    restoreAutofocusItem,
    reenterAutofocusItem,
    completeAutofocusItem,
    dismissAutofocusItem,
    dismissAutofocusPage,
    bulkCompleteAutofocusItems,
    bulkRestoreAutofocusItems,
    bulkScheduleAutofocusItems,
    bulkMoveAutofocusItemsToTarget,
    bulkDeleteAutofocusItems,
    moveAutofocusToBucket,
    moveAutofocusItemToBucket,
    addAutofocusLogNote,
    updateAutofocusLog,
    deleteAutofocusLog,
    promoteAutofocusItem,
    reorderAutofocusItem,
    applyAutofocusBucketOrder,
    moveAutofocusItemToTarget,
    nestAutofocusItemsIntoTask,
    addTaskSubtask,
    toggleTaskSubtask,
    updateTaskSubtask,
    deleteTaskSubtask,
    popOutTaskSubtask,
    deleteAutofocusItemWithUndo,
    toggleEntryCompleted,
    deleteEntry,
    toggleEntryAchievement,
    addList,
    updateSettings,
    pushToast,
  } = useWorkspace();

  const isMainBucket = bucket === "main";
  const timeFormat = workspace.settings.timeFormat;
  const pageSize = clampAutofocusPageSize(workspace.settings.autofocusPageSize);

  const [statusFilter, setStatusFilter] = useState<AutofocusStatusFilter>(() =>
    readStoredStatusFilter(),
  );
  const [typeFilter, setTypeFilter] = useState<AutofocusEntryType | "all">(() =>
    readStoredTypeFilter(),
  );
  const [hideCrossed, setHideCrossed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(HIDE_CROSSED_STORAGE_KEY) === "1";
    } catch {
      return false;
    }
  });
  const [hideDismissed, setHideDismissed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(HIDE_DISMISSED_STORAGE_KEY) === "1";
    } catch {
      return false;
    }
  });
  const autofocusParserRules = useMemo(
    () => resolveAutofocusParserRules(workspace.settings.autofocusParserRules),
    [workspace.settings.autofocusParserRules],
  );
  const handleUpdateParserRules = (patch: Partial<CompletionParserRules>) => {
    updateSettings({
      autofocusParserRules: {
        ...autofocusParserRules,
        ...patch,
      },
    });
  };
  const handleResetParserRules = () => {
    updateSettings({
      autofocusParserRules: { ...DEFAULT_AUTOFOCUS_PARSER_RULES },
    });
  };
  const [displaySettings, setDisplaySettings] =
    useState<AutofocusDisplaySettings>(() => readAutofocusDisplaySettings());
  const [collapsedArchiveDates, setCollapsedArchiveDates] = useState<
    Set<string>
  >(() => new Set());

  const [desktopStatusDropdownOpen, setDesktopStatusDropdownOpen] =
    useState(false);
  const [desktopSortOpen, setDesktopSortOpen] = useState(false);
  const [sortPrefs, setSortPrefs] = useState<AutofocusSortPrefsMap>(() =>
    readAutofocusSortPrefs(),
  );
  const [plannerPrefs, setPlannerPrefs] = useState<AutofocusPlannerPrefs>(() =>
    readAutofocusPlannerPrefs(),
  );
  const [plannerSelectedDateKey, setPlannerSelectedDateKey] = useState<string>(
    () => getTodayKey(),
  );
  const [internalMobilePlannerOpen, setInternalMobilePlannerOpen] =
    useState(false);
  const [pendingDayPrompt, setPendingDayPrompt] =
    useState<PendingDayDropPrompt | null>(null);
  const [peekDismissedForDragId, setPeekDismissedForDragId] = useState<
    string | null
  >(null);

  const effectivePlannerOpen = controlledPlannerOpen ?? plannerPrefs.open;
  const setEffectivePlannerOpen = (next: boolean) => {
    setPlannerPrefs((prev) => ({ ...prev, open: next }));
    onSetPlannerOpen?.(next);
  };
  const effectiveMobilePlannerOpen =
    controlledMobilePlannerOpen ?? internalMobilePlannerOpen;
  const closeEffectiveMobilePlanner = () => {
    setInternalMobilePlannerOpen(false);
    onCloseMobilePlanner?.();
  };
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [pageActionsOpen, setPageActionsOpen] = useState(false);
  const [dismissPageModalOpen, setDismissPageModalOpen] = useState(false);
  const [scheduleModalEntry, setScheduleModalEntry] = useState<Entry | null>(
    null,
  );

  const desktopStatusDropdownRef = useRef<HTMLDivElement | null>(null);
  const desktopSortRef = useRef<HTMLDivElement | null>(null);
  const mobileFiltersRef = useRef<HTMLDivElement | null>(null);
  const lastNumericPageRef = useRef<number>(
    typeof selectedPage === "number" ? selectedPage : 1,
  );

  const [logsModal, setLogsModal] = useState<AutofocusLogsModalState | null>(
    null,
  );
  const [deletePrompt, setDeletePrompt] =
    useState<AutofocusDeletePromptState | null>(null);
  const [mediaPromoteEntry, setMediaPromoteEntry] = useState<Entry | null>(null);
  const [listSearch, setListSearch] = useState("");
  const [newListTitle, setNewListTitle] = useState("");

  // Custom Autofocus context menu (desktop popover + mobile long-press sheet)
  const [afContextMenu, setAfContextMenu] =
    useState<AutofocusContextMenuState | null>(null);
  const [openSwipeTray, setOpenSwipeTray] =
    useState<AutofocusOpenSwipeTray | null>(null);

  // Quick Edit modal (Desktop) / full-screen editor (Mobile)
  const [quickEditSession, setQuickEditSession] = useState<{
    entryId: string;
    title: string;
    contentText: string;
    autofocusType: AutofocusEntryType;
    durationMinutes: number | null;
    durationDraft: string;
  } | null>(null);
  const quickEditEntryIdRef = useRef<string | null>(null);
  const quickEditContentDirtyRef = useRef(false);
  const quickEditTitleInputRef = useRef<HTMLTextAreaElement | null>(null);

  // Send-to-top / Send-to-bottom dialog (when multiple filtered pages exist)
  const [sendPositionDialog, setSendPositionDialog] = useState<{
    direction: "top" | "bottom";
    entries: Entry[];
    currentPageNumber: number;
  } | null>(null);

  // Multi-select bulk mode state
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [bulkScheduleEntries, setBulkScheduleEntries] = useState<Entry[] | null>(
    null,
  );
  const [nestModal, setNestModal] = useState<AutofocusNestModalState | null>(
    null,
  );
  const [expandedChecklistIds, setExpandedChecklistIds] = useState<
    Record<string, boolean>
  >({});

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
    | { kind: "nest"; entryId: string }
    | { kind: "page"; pageNumber: number }
    | PlannerExternalDropHover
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

  const initializedPageRef = useRef(false);

  useEffect(() => {
    if (typeof selectedPage === "number") {
      lastNumericPageRef.current = selectedPage;
    }
  }, [selectedPage]);

  useEffect(() => {
    try {
      localStorage.setItem(STATUS_FILTER_STORAGE_KEY, statusFilter);
    } catch {
      // Ignore storage error
    }
  }, [statusFilter]);

  useEffect(() => {
    try {
      localStorage.setItem(TYPE_FILTER_STORAGE_KEY, typeFilter);
    } catch {
      // Ignore storage error
    }
  }, [typeFilter]);

  useEffect(() => {
    try {
      localStorage.setItem(HIDE_CROSSED_STORAGE_KEY, hideCrossed ? "1" : "0");
    } catch {
      // Ignore storage error
    }
  }, [hideCrossed]);

  useEffect(() => {
    try {
      localStorage.setItem(
        HIDE_DISMISSED_STORAGE_KEY,
        hideDismissed ? "1" : "0",
      );
    } catch {
      // Ignore storage error
    }
  }, [hideDismissed]);

  useEffect(() => {
    saveAutofocusDisplaySettings(displaySettings);
  }, [displaySettings]);

  useEffect(() => {
    saveAutofocusSortPrefs(sortPrefs);
  }, [sortPrefs]);

  useEffect(() => {
    saveAutofocusPlannerPrefs({
      ...plannerPrefs,
      open: effectivePlannerOpen,
    });
  }, [plannerPrefs, effectivePlannerOpen]);

  useEffect(() => {
    if (!draggingEntryId && peekDismissedForDragId !== null) {
      setPeekDismissedForDragId(null);
    }
  }, [draggingEntryId, peekDismissedForDragId]);

  // Close filter & sort popovers on outside click / Escape
  useEffect(() => {
    if (!desktopStatusDropdownOpen && !desktopSortOpen && !mobileFiltersOpen) {
      return;
    }
    const onPointerDown = (ev: PointerEvent) => {
      const target = ev.target as Node | null;
      if (
        desktopStatusDropdownOpen &&
        desktopStatusDropdownRef.current &&
        target &&
        !desktopStatusDropdownRef.current.contains(target)
      ) {
        setDesktopStatusDropdownOpen(false);
      }
      if (
        desktopSortOpen &&
        desktopSortRef.current &&
        target &&
        !desktopSortRef.current.contains(target)
      ) {
        setDesktopSortOpen(false);
      }
      if (
        mobileFiltersOpen &&
        mobileFiltersRef.current &&
        target &&
        !mobileFiltersRef.current.contains(target)
      ) {
        setMobileFiltersOpen(false);
      }
    };
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") {
        setDesktopStatusDropdownOpen(false);
        setDesktopSortOpen(false);
        setMobileFiltersOpen(false);
      }
    };
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [desktopStatusDropdownOpen, desktopSortOpen, mobileFiltersOpen]);

  const clearSelection = () => {
    setSelectionMode(false);
    setSelectedIds(new Set());
    setDeletePrompt(null);
    setBulkScheduleEntries(null);
  };

  useEffect(() => {
    onSelectionModeChange?.(selectionMode);
  }, [selectionMode, onSelectionModeChange]);

  useEffect(() => {
    return () => {
      onSelectionModeChange?.(false);
    };
  }, [onSelectionModeChange]);

  useEffect(() => {
    clearSelection();
  }, [bucket]);

  useEffect(() => {
    setOpenSwipeTray(null);
  }, [
    bucket,
    selectedPage,
    statusFilter,
    typeFilter,
    selectionMode,
    displaySettings.main.swipeRowsEnabled,
    displaySettings.archive.swipeRowsEnabled,
  ]);

  useEffect(() => {
    if (!openSwipeTray) return;
    const close = () => setOpenSwipeTray(null);
    const onPointerDown = (ev: PointerEvent) => {
      const target = ev.target as HTMLElement | null;
      if (!target) return;
      if (target.closest("[data-af-swipe-tray]")) return;
      if (target.closest(`[data-af-swipe-row="${openSwipeTray.entryId}"]`)) {
        return;
      }
      setOpenSwipeTray(null);
    };
    window.addEventListener("scroll", close, { capture: true, passive: true });
    window.addEventListener("pointerdown", onPointerDown);
    return () => {
      window.removeEventListener("scroll", close, { capture: true });
      window.removeEventListener("pointerdown", onPointerDown);
    };
  }, [openSwipeTray]);

  useBackHandler(Boolean(openSwipeTray), BACK_PRIORITY.POPOVER, () => {
    setOpenSwipeTray(null);
  });

  useBackHandler(selectionMode, BACK_PRIORITY.SUBSCREEN, clearSelection);

  useBackHandler(
    Boolean(bulkScheduleEntries && bulkScheduleEntries.length > 0),
    BACK_PRIORITY.MODAL,
    () => {
      setBulkScheduleEntries(null);
    },
  );

  useBackHandler(Boolean(quickEditSession), BACK_PRIORITY.MODAL, () => {
    quickEditEntryIdRef.current = null;
    setQuickEditSession(null);
  });

  useBackHandler(Boolean(dismissPageModalOpen), BACK_PRIORITY.MODAL, () => {
    setDismissPageModalOpen(false);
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

  const activeSortPref = sortPrefs[bucket];
  const isPersistSortActive =
    activeSortPref.applyMode === "persist" &&
    activeSortPref.sortMode !== "seq_asc";
  const isGroupedArchive =
    !isMainBucket && displaySettings.groupArchiveByDate;
  const effectiveGroupBy: AutofocusGroupByMode =
    typeFilter === "all" && !isGroupedArchive ? activeSortPref.groupBy : "none";

  const baseSortedEntries = useMemo(
    () => getSortedAutofocusEntries(workspace.entries, bucket),
    [workspace.entries, bucket],
  );

  const sortedEntries = useMemo(
    () =>
      isPersistSortActive
        ? sortAutofocusEntriesByMode(baseSortedEntries, activeSortPref.sortMode)
        : baseSortedEntries,
    [baseSortedEntries, isPersistSortActive, activeSortPref.sortMode],
  );

  const handleSetSortApplyMode = (nextMode: AutofocusSortApplyMode) => {
    setSortPrefs((prev) => ({
      ...prev,
      [bucket]: {
        ...prev[bucket],
        applyMode: nextMode,
        ...(nextMode === "one_time" ? { sortMode: "seq_asc" } : {}),
      },
    }));
  };

  const handlePickSortMode = (mode: AutofocusSortMode) => {
    if (activeSortPref.applyMode === "one_time") {
      const reordered = sortAutofocusEntriesByMode(baseSortedEntries, mode);
      applyAutofocusBucketOrder(
        bucket,
        reordered.map((e) => e.id),
      );
      const opt = AUTOFOCUS_SORT_OPTIONS.find((o) => o.id === mode);
      pushToast?.(
        `Sorted once by ${opt?.shortLabel ?? mode}`,
        "success",
      );
      setDesktopSortOpen(false);
      return;
    }
    setSortPrefs((prev) => ({
      ...prev,
      [bucket]: {
        ...prev[bucket],
        applyMode: "persist",
        sortMode: mode,
      },
    }));
    setDesktopSortOpen(false);
  };

  const handlePickGroupBy = (groupBy: AutofocusGroupByMode) => {
    setSortPrefs((prev) => ({
      ...prev,
      [bucket]: {
        ...prev[bucket],
        groupBy,
      },
    }));
  };

  const statusFilteredEntries = useMemo(() => {
    if (!isMainBucket) return sortedEntries;
    return sortedEntries.filter((entry) => {
      const isDismissed = Boolean(
        entry.completed && entry.autofocusResolution === "dismissed",
      );
      const isCrossed = Boolean(entry.completed && !isDismissed);

      if (statusFilter === "crossed") return isCrossed;
      if (statusFilter === "dismissed") return isDismissed;

      if (hideCrossed && isCrossed) return false;
      if (hideDismissed && isDismissed) return false;
      return true;
    });
  }, [sortedEntries, isMainBucket, statusFilter, hideCrossed, hideDismissed]);

  const typeFilteredEntries = useMemo(() => {
    if (typeFilter === "all") return statusFilteredEntries;
    return statusFilteredEntries.filter(
      (entry) => getAutofocusEntryType(entry) === typeFilter,
    );
  }, [statusFilteredEntries, typeFilter]);

  const filteredEntries = useMemo(
    () =>
      effectiveGroupBy !== "none"
        ? groupAutofocusEntriesForPagination(
            typeFilteredEntries,
            effectiveGroupBy,
          )
        : typeFilteredEntries,
    [typeFilteredEntries, effectiveGroupBy],
  );

  const filteredIds = useMemo(
    () => filteredEntries.map((e) => e.id),
    [filteredEntries],
  );

  const filteredVirtualPages = useMemo(
    () => computeAutofocusVirtualPages(filteredEntries, pageSize),
    [filteredEntries, pageSize],
  );

  // Land on the first page that still has open items on initial mount
  useEffect(() => {
    if (initializedPageRef.current) return;
    initializedPageRef.current = true;
    const firstActivePage =
      filteredVirtualPages.find((p) => p.activeCount > 0)?.pageNumber ??
      filteredVirtualPages[filteredVirtualPages.length - 1]?.pageNumber ??
      1;
    onSelectedPageChange(firstActivePage);
  }, [filteredVirtualPages, onSelectedPageChange]);

  // Clamp selectedPage if filtered page count shrinks
  useEffect(() => {
    if (selectedPage === "all") {
      if (filteredVirtualPages.length <= 1) {
        onSelectedPageChange(1);
      }
      return;
    }
    if (selectedPage > filteredVirtualPages.length) {
      onSelectedPageChange(Math.max(1, filteredVirtualPages.length));
    } else if (selectedPage < 1) {
      onSelectedPageChange(1);
    }
  }, [selectedPage, filteredVirtualPages.length, onSelectedPageChange]);

  // Jump cleanly to page containing a Global Search target (clearing filters first)
  useEffect(() => {
    if (!jumpTargetId) return;
    const idx = sortedEntries.findIndex((e) => e.id === jumpTargetId);
    if (idx >= 0) {
      const targetPage = Math.floor(idx / pageSize) + 1;
      setStatusFilter("all");
      setTypeFilter("all");
      setHideCrossed(false);
      setHideDismissed(false);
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

  const typeCounts = useMemo(() => {
    const counts: Record<AutofocusEntryType, number> = {
      t: 0,
      m: 0,
      i: 0,
      w: 0,
      c: 0,
    };
    for (const e of statusFilteredEntries) {
      counts[getAutofocusEntryType(e)] += 1;
    }
    return { counts, total: statusFilteredEntries.length };
  }, [statusFilteredEntries]);

  const mainSweepCounts = useMemo(() => {
    if (!isMainBucket) return { crossed: 0, dismissed: 0 };
    let crossed = 0;
    let dismissed = 0;
    for (const e of sortedEntries) {
      if (!e.completed) continue;
      if (e.autofocusResolution === "dismissed") dismissed += 1;
      else crossed += 1;
    }
    return { crossed, dismissed };
  }, [isMainBucket, sortedEntries]);

  // isGroupedArchive is computed above for effectiveGroupBy pagination

  const currentPageObj = useMemo(() => {
    if (selectedPage === "all" || isGroupedArchive) return null;
    return (
      filteredVirtualPages.find((p) => p.pageNumber === selectedPage) ??
      filteredVirtualPages[0]
    );
  }, [selectedPage, isGroupedArchive, filteredVirtualPages]);

  const visibleRows = useMemo(() => {
    if (selectedPage === "all" || isGroupedArchive) {
      return filteredEntries.map((entry, idx) => ({
        entry,
        slotIndex: idx + 1,
        pageNum: Math.floor(idx / pageSize) + 1,
      }));
    }
    const pageNum = currentPageObj?.pageNumber ?? 1;
    return (currentPageObj?.items ?? []).map((entry, idx) => ({
      entry,
      slotIndex: (pageNum - 1) * pageSize + idx + 1,
      pageNum,
    }));
  }, [
    selectedPage,
    isGroupedArchive,
    filteredEntries,
    currentPageObj,
    pageSize,
  ]);

  const archiveDateGroups = useMemo(() => {
    if (!isGroupedArchive) return [];
    const byDate = new Map<string, typeof visibleRows>();
    for (const row of visibleRows) {
      const iso =
        row.entry.completedAt || row.entry.updatedAt || row.entry.createdAt;
      const dateKey = toLocalDateKey(iso);
      const list = byDate.get(dateKey);
      if (list) list.push(row);
      else byDate.set(dateKey, [row]);
    }
    return Array.from(byDate.entries())
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([dateKey, items]) => ({
        dateKey,
        label:
          dateKey === getTodayKey()
            ? "Today"
            : formatCompactDayHeading(dateKey),
        items,
      }));
  }, [isGroupedArchive, visibleRows]);

  const visibleOpenItemsOnPage = useMemo(
    () => visibleRows.map((r) => r.entry).filter((e) => !e.completed),
    [visibleRows],
  );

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
    const initialDuration =
      typeof entry.durationMinutes === "number" &&
      Number.isFinite(entry.durationMinutes) &&
      entry.durationMinutes > 0
        ? Math.round(entry.durationMinutes)
        : null;
    quickEditEntryIdRef.current = entry.id;
    quickEditContentDirtyRef.current = false;
    setQuickEditSession({
      entryId: entry.id,
      title: entry.title,
      contentText: initialText,
      autofocusType: getAutofocusEntryType(entry),
      durationMinutes: initialDuration,
      durationDraft: formatDurationMinutesCompact(initialDuration) ?? "",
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

  const commitQuickEditDraft = (): Entry | null => {
    if (!quickEditSession) return null;
    const existing = workspace.entries.find(
      (e) => e.id === quickEditSession.entryId,
    );
    const trimmedTitle = quickEditSession.title.trim();
    const nextHtml = textToAutofocusHtml(quickEditSession.contentText);
    const isDurationEligible = isAutofocusDurationEligibleType(
      quickEditSession.autofocusType,
    );
    const parsedDraftDuration = parseDurationTextInput(
      quickEditSession.durationDraft,
    );
    const nextDurationMinutes = !isDurationEligible
      ? null
      : quickEditSession.durationDraft.trim() === ""
        ? null
        : parsedDraftDuration ?? quickEditSession.durationMinutes ?? null;

    if (trimmedTitle) {
      updateEntry(quickEditSession.entryId, {
        title: trimmedTitle,
        autofocusType: quickEditSession.autofocusType,
        content: nextHtml,
        durationMinutes: nextDurationMinutes,
      });
    }
    if (!existing) return null;
    return {
      ...existing,
      title: trimmedTitle || existing.title,
      autofocusType: quickEditSession.autofocusType,
      content: nextHtml,
      durationMinutes: nextDurationMinutes,
    };
  };

  useEffect(() => {
    const el = quickEditTitleInputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 144)}px`;
  }, [quickEditSession?.entryId, quickEditSession?.title]);

  const handleSaveQuickEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickEditSession) return;
    if (!quickEditSession.title.trim()) return;
    commitQuickEditDraft();
    quickEditEntryIdRef.current = null;
    setQuickEditSession(null);
  };

  const handleSendPositionRequest = (
    entry: Entry,
    direction: "top" | "bottom",
  ) => {
    if (filteredVirtualPages.length <= 1 || isGroupedArchive) {
      moveAutofocusItemToTarget(
        entry.id,
        {
          kind: direction === "top" ? "list-top" : "list-bottom",
        },
        filteredIds,
      );
      return;
    }
    const idx = filteredEntries.findIndex((e) => e.id === entry.id);
    const currentPageNumber = idx >= 0 ? Math.floor(idx / pageSize) + 1 : 1;
    setSendPositionDialog({
      direction,
      entries: [entry],
      currentPageNumber,
    });
  };

  useEffect(() => {
    if (!selectionMode) return;
    const validSet = new Set(filteredEntries.map((e) => e.id));
    setSelectedIds((prev) => {
      let changed = false;
      const next = new Set<string>();
      for (const id of prev) {
        if (validSet.has(id)) next.add(id);
        else changed = true;
      }
      return changed ? next : prev;
    });
  }, [selectionMode, filteredEntries]);

  useEffect(() => {
    if (!selectionMode) return;
    const onKeyDown = (ev: KeyboardEvent) => {
      if (
        ev.key === "Escape" &&
        !deletePrompt &&
        !logsModal &&
        !bulkScheduleEntries &&
        !nestModal &&
        !sendPositionDialog &&
        !quickEditSession &&
        !afContextMenu &&
        !dismissPageModalOpen &&
        !mediaPromoteEntry &&
        !postPromotePrompt
      ) {
        clearSelection();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    selectionMode,
    deletePrompt,
    logsModal,
    bulkScheduleEntries,
    nestModal,
    sendPositionDialog,
    quickEditSession,
    afContextMenu,
    dismissPageModalOpen,
    mediaPromoteEntry,
    postPromotePrompt,
  ]);

  const toggleSelectRow = (entryId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(entryId)) next.delete(entryId);
      else next.add(entryId);
      return next;
    });
  };

  const selectedEntries = useMemo(() => {
    if (!selectionMode || selectedIds.size === 0) return [];
    return filteredEntries.filter((e) => selectedIds.has(e.id));
  }, [selectionMode, selectedIds, filteredEntries]);

  const selectedOpenEntries = useMemo(
    () => selectedEntries.filter((e) => !e.completed),
    [selectedEntries],
  );

  const selectedCompletedEntries = useMemo(
    () => selectedEntries.filter((e) => e.completed),
    [selectedEntries],
  );

  const canBulkSchedule = useMemo(
    () =>
      selectedEntries.length > 0 &&
      selectedEntries.every(
        (e) => !e.completed && getAutofocusEntryType(e) === "t",
      ),
    [selectedEntries],
  );

  const bulkNestableTEntries = useMemo(
    () =>
      selectedEntries.filter(
        (e) => !e.completed && getAutofocusEntryType(e) === "t",
      ),
    [selectedEntries],
  );

  const allVisibleSelected = useMemo(() => {
    if (visibleRows.length === 0) return false;
    return visibleRows.every((r) => selectedIds.has(r.entry.id));
  }, [visibleRows, selectedIds]);

  const handleToggleSelectAllVisible = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allVisibleSelected) {
        for (const row of visibleRows) next.delete(row.entry.id);
      } else {
        for (const row of visibleRows) next.add(row.entry.id);
      }
      return next;
    });
  };

  const handleBulkSendRequest = (direction: "top" | "bottom") => {
    if (selectedEntries.length === 0) return;
    if (filteredVirtualPages.length <= 1 || isGroupedArchive) {
      bulkMoveAutofocusItemsToTarget(
        selectedEntries.map((e) => e.id),
        { kind: direction === "top" ? "list-top" : "list-bottom" },
        filteredIds,
      );
      clearSelection();
      return;
    }
    const firstIdx = filteredEntries.findIndex(
      (e) => e.id === selectedEntries[0].id,
    );
    const currentPageNumber =
      selectedPage === "all"
        ? firstIdx >= 0
          ? Math.floor(firstIdx / pageSize) + 1
          : 1
        : selectedPage;
    setSendPositionDialog({
      direction,
      entries: selectedEntries,
      currentPageNumber,
    });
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
    dragOffsetX = 0,
    plannerOnly = false,
  ):
    | { kind: "row"; entryId: string; position: "before" | "after" }
    | { kind: "nest"; entryId: string }
    | { kind: "page"; pageNumber: number }
    | PlannerExternalDropHover
    | null => {
    const draggedEntry =
      workspace.entries.find((item) => item.id === dragId) ?? null;

    // Hit-test Planner sidebar or auto-peek overlay FIRST so it takes priority over row/page/nest drops
    const isEligibleForAutoPeek = Boolean(
      isMainBucket &&
        draggedEntry &&
        !draggedEntry.completed &&
        getAutofocusEntryType(draggedEntry) === "t",
    );
    if (isMainBucket && (effectivePlannerOpen || isEligibleForAutoPeek)) {
      const drawerEl = document.querySelector<HTMLElement>(
        '[data-af-planner-drawer="true"]',
      );
      if (drawerEl) {
        const dRect = drawerEl.getBoundingClientRect();
        if (
          clientX >= dRect.left &&
          clientX <= dRect.right &&
          clientY >= dRect.top &&
          clientY <= dRect.bottom
        ) {
          const isEligibleTask = Boolean(
            draggedEntry &&
              !draggedEntry.completed &&
              getAutofocusEntryType(draggedEntry) === "t",
          );
          if (!isEligibleTask) {
            return { kind: "planner-blocked" };
          }
          const allDayEl = drawerEl.querySelector<HTMLElement>(
            "[data-af-planner-allday]",
          );
          if (allDayEl) {
            const rect = allDayEl.getBoundingClientRect();
            if (
              clientX >= rect.left &&
              clientX <= rect.right &&
              clientY >= rect.top &&
              clientY <= rect.bottom
            ) {
              return {
                kind: "planner-allday",
                dateKey:
                  allDayEl.dataset.afPlannerAllday || plannerSelectedDateKey,
              };
            }
          }
          const railEl = drawerEl.querySelector<HTMLElement>(
            "[data-af-planner-rail]",
          );
          if (railEl) {
            const rect = railEl.getBoundingClientRect();
            if (
              clientX >= rect.left &&
              clientX <= rect.right &&
              clientY >= rect.top &&
              clientY <= rect.bottom
            ) {
              const rawMins = (clientY - rect.top) / PLANNER_MINUTE_PX;
              return {
                kind: "planner-slot",
                dateKey:
                  railEl.dataset.afPlannerRail || plannerSelectedDateKey,
                minutes: snapMinutes(rawMins),
              };
            }
          }
          const dayCards = drawerEl.querySelectorAll<HTMLElement>(
            "[data-af-planner-day]",
          );
          for (const card of Array.from(dayCards)) {
            const rect = card.getBoundingClientRect();
            if (
              clientX >= rect.left &&
              clientX <= rect.right &&
              clientY >= rect.top &&
              clientY <= rect.bottom
            ) {
              return {
                kind: "planner-day",
                dateKey: card.dataset.afPlannerDay || plannerSelectedDateKey,
              };
            }
          }
          return null;
        }
      }
    }

    if (plannerOnly) return null;

    if (filteredVirtualPages.length > 1) {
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

    const canNestDragged = Boolean(
      draggedEntry && canAbsorbIntoAutofocusTask(draggedEntry),
    );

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
        if (
          canNestDragged &&
          dragOffsetX >= 28 &&
          !rowMeta.entry.completed &&
          getAutofocusEntryType(rowMeta.entry) === "t"
        ) {
          return { kind: "nest", entryId: rowMeta.entry.id };
        }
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

  const openReentryPrompt = (entryId: string) => {
    setLogsModal({ entryId, mode: "reenter" });
  };

  const handleReenterAndLog = (entryId: string, logText: string) => {
    const res = reenterAutofocusItem(entryId, logText);
    if (res && selectedPage !== "all") {
      const totalAfter = filteredEntries.length + 1;
      const lastPage = Math.max(1, Math.ceil(totalAfter / pageSize));
      if (
        selectedPage === filteredVirtualPages.length &&
        lastPage > selectedPage
      ) {
        onSelectedPageChange(lastPage);
      }
    }
  };

  const requestDeleteSingleEntry = (entry: Entry) => {
    if (isVisibleOnTimeline(entry)) {
      setDeletePrompt({ entries: [entry], isBulk: false });
    } else {
      deleteAutofocusItemWithUndo(entry.id);
    }
  };

  const toggleArchiveDateCollapsed = (dateKey: string) => {
    setCollapsedArchiveDates((prev) => {
      const next = new Set(prev);
      if (next.has(dateKey)) next.delete(dateKey);
      else next.add(dateKey);
      return next;
    });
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
    if (!entry.completed) return null;
    if (
      entry.autofocusResolution === "promoted" &&
      entry.autofocusPromotedTarget
    ) {
      return `Sent to ${entry.autofocusPromotedTarget.title}`;
    }
    return null;
  };

  const formatQuickEditStatus = (
    entry: Entry,
  ): {
    label: string;
    timestamp: string | null;
    tone: "crossed" | "dismissed" | "promoted";
  } | null => {
    if (!entry.completed) return null;
    const ts = entry.completedAt
      ? `${formatCompactDayHeading(toLocalDateKey(entry.completedAt))} · ${formatTime(entry.completedAt, timeFormat)}`
      : null;
    if (entry.autofocusResolution === "dismissed") {
      return { label: "Dismissed", timestamp: ts, tone: "dismissed" };
    }
    if (entry.autofocusResolution === "reentered") {
      return { label: "Re-entered", timestamp: ts, tone: "crossed" };
    }
    if (entry.autofocusResolution === "promoted") {
      return {
        label: entry.autofocusPromotedTarget
          ? `Promoted to ${entry.autofocusPromotedTarget.title}`
          : "Promoted",
        timestamp: ts,
        tone: "promoted",
      };
    }
    return { label: "Crossed Out", timestamp: ts, tone: "crossed" };
  };

  const formatRowTimestampLabel = (iso: string): string => {
    const dayKey = toLocalDateKey(iso);
    const dayLabel =
      dayKey === getTodayKey() ? "Today" : formatCompactDayHeading(dayKey);
    return `${dayLabel} · ${formatTime(iso, timeFormat)}`;
  };

  const totalPages = filteredVirtualPages.length;
  const activeTypeMeta =
    typeFilter === "all" ? null : AUTOFOCUS_TYPE_META[typeFilter];

  const bulkDockMarkup = selectionMode ? (
    <div className="px-3 pb-2.5 pt-1 lg:px-8 lg:pb-0 lg:pt-0">
      <div
        className="max-w-4xl mx-auto pointer-events-auto relative rounded-2xl border px-2 py-1.5 sm:px-3 sm:py-2 flex items-center gap-1.5 sm:gap-2 shadow-2xl backdrop-blur-md"
        style={{
          backgroundColor:
            "color-mix(in srgb, var(--bg-elevated) 94%, transparent)",
          borderColor:
            "color-mix(in srgb, var(--accent) 45%, var(--border-strong))",
          boxShadow:
            "0 12px 32px -8px rgba(0, 0, 0, 0.32), 0 0 0 1px color-mix(in srgb, var(--accent) 18%, transparent)",
        }}
        role="region"
        aria-label="Bulk edit Autofocus items"
      >
        {/* Fixed Left: Close + Numeric Count */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={clearSelection}
            className="h-9 w-9 rounded-xl flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
            style={{ color: "var(--text-primary)" }}
            aria-label="Exit selection mode"
            title="Exit selection mode"
          >
            <X className="w-4 h-4" />
          </button>
          <span
            className="min-w-[24px] h-6 px-1.5 rounded-lg inline-flex items-center justify-center text-xs font-semibold font-mono tabular-nums shrink-0"
            style={{
              backgroundColor: "var(--accent-soft)",
              color: "var(--accent)",
            }}
            aria-label={`${selectedIds.size} selected`}
          >
            {selectedIds.size}
          </span>
        </div>

        <span
          className="h-5 w-px shrink-0"
          style={{ backgroundColor: "var(--border-subtle)" }}
          aria-hidden="true"
        />

        {/* Scrollable Single-Row Bulk Actions */}
        <div className="flex-1 min-w-0 flex items-center sm:justify-end gap-1 overflow-x-auto no-scrollbar">
          <button
            type="button"
            disabled={visibleRows.length === 0}
            onClick={handleToggleSelectAllVisible}
            className="h-9 px-2.5 rounded-xl text-xs font-medium inline-flex items-center justify-center gap-1.5 hover:bg-[var(--bg-surface-hover)] disabled:opacity-40 cursor-pointer shrink-0 whitespace-nowrap"
            style={{
              color: allVisibleSelected
                ? "var(--accent)"
                : "var(--text-secondary)",
              backgroundColor: allVisibleSelected
                ? "var(--accent-soft)"
                : "transparent",
            }}
            title={
              allVisibleSelected
                ? "Deselect visible items on this page"
                : "Select all visible items on this page"
            }
          >
            <CheckCheck className="w-3.5 h-3.5 shrink-0" />
            <span>{allVisibleSelected ? "None" : "All"}</span>
          </button>

          {selectedOpenEntries.length > 0 && (
            <>
              <button
                type="button"
                onClick={() => {
                  bulkCompleteAutofocusItems(
                    selectedOpenEntries.map((e) => e.id),
                  );
                  clearSelection();
                }}
                className="h-9 px-2.5 rounded-xl text-xs font-medium inline-flex items-center justify-center gap-1.5 hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0 whitespace-nowrap"
                style={{ color: "var(--success)" }}
                title="Cross out selected open items"
              >
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>Cross Out</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  dismissAutofocusPage(selectedOpenEntries.map((e) => e.id));
                  clearSelection();
                }}
                className="h-9 px-2.5 rounded-xl text-xs font-medium inline-flex items-center justify-center gap-1.5 hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0 whitespace-nowrap"
                style={{ color: "var(--text-secondary)" }}
                title="Dismiss selected open items"
              >
                <CircleSlash className="w-3.5 h-3.5 shrink-0" />
                <span>Dismiss</span>
              </button>
            </>
          )}

          {selectedCompletedEntries.length > 0 && (
            <button
              type="button"
              onClick={() => {
                bulkRestoreAutofocusItems(
                  selectedCompletedEntries.map((e) => e.id),
                );
                clearSelection();
              }}
              className="h-9 px-2.5 rounded-xl text-xs font-medium inline-flex items-center justify-center gap-1.5 hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0 whitespace-nowrap"
              style={{ color: "var(--accent)" }}
              title="Restore selected items"
            >
              <RotateCcw className="w-3.5 h-3.5 shrink-0" />
              <span>Restore</span>
            </button>
          )}

          {canBulkSchedule && (
            <button
              type="button"
              onClick={() => setBulkScheduleEntries(selectedEntries)}
              className="h-9 px-2.5 rounded-xl text-xs font-medium inline-flex items-center justify-center gap-1.5 hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0 whitespace-nowrap"
              style={{ color: "var(--accent)" }}
              title="Schedule selected tasks"
            >
              <Calendar className="w-3.5 h-3.5 shrink-0" />
              <span>Schedule</span>
            </button>
          )}

          {bulkNestableTEntries.length > 0 && (
            <button
              type="button"
              onClick={() =>
                setNestModal({
                  sourceIds: bulkNestableTEntries.map((e) => e.id),
                  skippedCount:
                    selectedEntries.length - bulkNestableTEntries.length,
                })
              }
              className="h-9 px-2.5 rounded-xl text-xs font-medium inline-flex items-center justify-center gap-1.5 hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0 whitespace-nowrap"
              style={{ color: "var(--accent)" }}
              title="Nest selected tasks into another task's checklist"
            >
              <CornerDownRight className="w-3.5 h-3.5 shrink-0" />
              <span>Nest</span>
            </button>
          )}

          <button
            type="button"
            disabled={selectedEntries.length === 0}
            onClick={() => handleBulkSendRequest("top")}
            className="h-9 px-2.5 rounded-xl text-xs font-medium inline-flex items-center justify-center gap-1.5 hover:bg-[var(--bg-surface-hover)] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer shrink-0 whitespace-nowrap"
            style={{ color: "var(--text-primary)" }}
            title="Send selected items to top"
          >
            <ArrowUpToLine className="w-3.5 h-3.5 shrink-0" />
            <span>Top</span>
          </button>

          <button
            type="button"
            disabled={selectedEntries.length === 0}
            onClick={() => handleBulkSendRequest("bottom")}
            className="h-9 px-2.5 rounded-xl text-xs font-medium inline-flex items-center justify-center gap-1.5 hover:bg-[var(--bg-surface-hover)] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer shrink-0 whitespace-nowrap"
            style={{ color: "var(--text-primary)" }}
            title="Send selected items to bottom"
          >
            <ArrowDownToLine className="w-3.5 h-3.5 shrink-0" />
            <span>Bottom</span>
          </button>

          <button
            type="button"
            disabled={selectedEntries.length === 0}
            onClick={() =>
              setDeletePrompt({ entries: selectedEntries, isBulk: true })
            }
            className="h-9 px-2.5 rounded-xl text-xs font-medium inline-flex items-center justify-center gap-1.5 hover:bg-[var(--bg-surface-hover)] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer shrink-0 whitespace-nowrap"
            style={{ color: "var(--danger)" }}
            title="Delete selected items"
          >
            <Trash2 className="w-3.5 h-3.5 shrink-0" />
            <span>Delete</span>
          </button>
        </div>
      </div>
    </div>
  ) : null;

  const hasActiveMobileFilter =
    statusFilter !== "all" ||
    typeFilter !== "all" ||
    isPersistSortActive ||
    effectiveGroupBy !== "none";
  const mobileFilterDotColor =
    activeTypeMeta?.accentCss ??
    (statusFilter === "crossed"
      ? "var(--success)"
      : statusFilter === "dismissed"
        ? "var(--text-secondary)"
        : "var(--accent)");

  const unifiedToolbarMarkup = (
    <div className="flex items-center gap-1.5 sm:gap-2">
      {/* Page Switcher (far left on both mobile and desktop when > 1 page and not continuously grouped) */}
      {totalPages > 1 && !isGroupedArchive && (
        <div
          className="order-1 inline-flex items-stretch h-[34px] sm:h-8 rounded-xl border divide-x overflow-hidden shrink-0"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <button
            type="button"
            disabled={selectedPage === "all" || selectedPage <= 1}
            onClick={() => {
              if (typeof selectedPage === "number" && selectedPage > 1) {
                onSelectedPageChange(selectedPage - 1);
              }
            }}
            className="min-w-[30px] h-full inline-flex items-center justify-center disabled:opacity-35 cursor-pointer hover:bg-[var(--bg-surface-subtle)] transition-colors"
            style={{
              color: "var(--text-secondary)",
              borderColor: "var(--border-subtle)",
            }}
            aria-label="Previous page"
          >
            <ChevronLeft className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => {
              if (selectedPage === "all") {
                const fallback = Math.min(
                  Math.max(1, lastNumericPageRef.current),
                  totalPages,
                );
                onSelectedPageChange(fallback);
              } else {
                onSelectedPageChange("all");
              }
            }}
            title={
              selectedPage === "all"
                ? "Return to paginated view"
                : "Tap to view All Pages"
            }
            className="px-2 sm:px-2.5 h-full inline-flex items-center justify-center font-mono tabular-nums text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors hover:bg-[var(--bg-surface-subtle)]"
            style={{
              backgroundColor:
                selectedPage === "all"
                  ? "var(--accent-soft)"
                  : "transparent",
              color:
                selectedPage === "all"
                  ? "var(--accent)"
                  : "var(--text-primary)",
              borderColor: "var(--border-subtle)",
            }}
          >
            {selectedPage === "all"
              ? `All Pages (${totalPages})`
              : `Page ${selectedPage}/${totalPages}`}
          </button>

          <button
            type="button"
            disabled={selectedPage === "all" || selectedPage >= totalPages}
            onClick={() => {
              if (
                typeof selectedPage === "number" &&
                selectedPage < totalPages
              ) {
                onSelectedPageChange(selectedPage + 1);
              }
            }}
            className="min-w-[30px] h-full inline-flex items-center justify-center disabled:opacity-35 cursor-pointer hover:bg-[var(--bg-surface-subtle)] transition-colors"
            style={{
              color: "var(--text-secondary)",
              borderColor: "var(--border-subtle)",
            }}
            aria-label="Next page"
          >
            <ChevronRight className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
          </button>
        </div>
      )}

      <FocusAutofocusToolbarMenu
        open={pageActionsOpen}
        onToggleOpen={() => setPageActionsOpen((o) => !o)}
        onClose={() => setPageActionsOpen(false)}
        isMainBucket={isMainBucket}
        bucket={bucket}
        statusFilter={statusFilter}
        hideCrossed={hideCrossed}
        onToggleHideCrossed={() => setHideCrossed((v) => !v)}
        hideDismissed={hideDismissed}
        onToggleHideDismissed={() => setHideDismissed((v) => !v)}
        parserRules={autofocusParserRules}
        onUpdateParserRules={handleUpdateParserRules}
        onResetParserRules={handleResetParserRules}
        visibleOpenCount={visibleOpenItemsOnPage.length}
        mainSweepCounts={mainSweepCounts}
        onOpenDismissPageModal={() => setDismissPageModalOpen(true)}
        onSweepToBucket={(target) => moveAutofocusToBucket(target)}
        displaySettings={displaySettings}
        onUpdateDisplaySettings={setDisplaySettings}
      />

      {/* Filters Zone:
          - Desktop: Sort/Group Popover | Status Dropdown | Horizontal Type Pills on the right
          - Mobile Main: Single "Filters" Popover button (with Status segmented bar + Sort/Group + Type list) before Actions on the right
          - Mobile Crossed/Dismissed: Compact Type & Sort Dropdown on the right */}
      <div className="order-2 sm:order-3 ml-auto min-w-0 flex items-center justify-end gap-2">
        {/* Desktop Sort & Group Popover */}
        <div ref={desktopSortRef} className="relative hidden sm:block shrink-0">
          <button
            type="button"
            aria-haspopup="dialog"
            aria-expanded={desktopSortOpen}
            onClick={() => setDesktopSortOpen((o) => !o)}
            className="h-8 px-2.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors hover:bg-[var(--bg-surface-subtle)]"
            style={{
              backgroundColor:
                isPersistSortActive || effectiveGroupBy !== "none"
                  ? "var(--bg-elevated)"
                  : "var(--bg-surface)",
              borderColor: desktopSortOpen
                ? "var(--accent)"
                : isPersistSortActive || effectiveGroupBy !== "none"
                  ? "color-mix(in srgb, var(--accent) 45%, var(--border-subtle))"
                  : "var(--border-subtle)",
              color: "var(--text-primary)",
            }}
            title="Sort items (One-Time or Persist) and group All view"
          >
            <ArrowUpDown
              className="w-3.5 h-3.5 shrink-0"
              style={{
                color:
                  isPersistSortActive || effectiveGroupBy !== "none"
                    ? "var(--accent)"
                    : "var(--text-muted)",
              }}
            />
            <span>
              {isPersistSortActive
                ? AUTOFOCUS_SORT_OPTIONS.find(
                    (o) => o.id === activeSortPref.sortMode,
                  )?.shortLabel ?? "Sort"
                : effectiveGroupBy !== "none"
                  ? `Group: ${
                      AUTOFOCUS_GROUP_OPTIONS.find(
                        (o) => o.id === effectiveGroupBy,
                      )?.label ?? effectiveGroupBy
                    }`
                  : "Sort"}
            </span>
            {(isPersistSortActive || effectiveGroupBy !== "none") && (
              <span
                className="w-1.5 h-1.5 rounded-full shrink-0"
                style={{ backgroundColor: "var(--accent)" }}
                aria-hidden="true"
              />
            )}
            <ChevronDown
              className={`w-3.5 h-3.5 transition-transform duration-150 ${
                desktopSortOpen ? "rotate-180" : ""
              }`}
              style={{ color: "var(--text-muted)" }}
            />
          </button>

          {desktopSortOpen && (
            <div
              role="dialog"
              aria-label="Sort and group Autofocus items"
              className="absolute right-0 top-full mt-1.5 w-64 rounded-xl border p-2 z-40 space-y-2.5 animate-in fade-in zoom-in-95 duration-150"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-strong)",
                boxShadow: "var(--shadow-popover)",
              }}
            >
              {/* One-Time vs Persist Sort Toggle */}
              <div className="space-y-1">
                <div className="px-1 flex items-center justify-between gap-2">
                  <span
                    className="text-[10px] font-mono uppercase tracking-wider"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Sort Mode
                  </span>
                  <span
                    className="text-[10px]"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {activeSortPref.applyMode === "one_time"
                      ? "Rewrites seq once"
                      : "Saved per bucket"}
                  </span>
                </div>
                <div
                  className="grid grid-cols-2 p-0.5 rounded-lg border"
                  style={{
                    backgroundColor: "var(--bg-surface-subtle)",
                    borderColor: "var(--border-subtle)",
                  }}
                  role="tablist"
                  aria-label="Sort apply mode"
                >
                  {(
                    [
                      { id: "one_time", label: "One-Time" },
                      { id: "persist", label: "Persist Sort" },
                    ] as const
                  ).map((modeOpt) => {
                    const active = activeSortPref.applyMode === modeOpt.id;
                    return (
                      <button
                        key={modeOpt.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => handleSetSortApplyMode(modeOpt.id)}
                        className="h-7 px-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors cursor-pointer"
                        style={{
                          backgroundColor: active
                            ? "var(--bg-surface)"
                            : "transparent",
                          color: active
                            ? "var(--text-primary)"
                            : "var(--text-muted)",
                          fontWeight: active ? 600 : 500,
                          boxShadow: active
                            ? "0 1px 2px rgba(0,0,0,0.06)"
                            : "none",
                        }}
                      >
                        {modeOpt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Sort Options */}
              <div className="space-y-0.5">
                <div
                  className="px-1 pb-0.5 text-[10px] font-mono uppercase tracking-wider"
                  style={{ color: "var(--text-muted)" }}
                >
                  {activeSortPref.applyMode === "one_time"
                    ? "Apply Sort Once"
                    : "Sort Order"}
                </div>
                {AUTOFOCUS_SORT_OPTIONS.map((opt) => {
                  const selected =
                    activeSortPref.applyMode === "persist" &&
                    activeSortPref.sortMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handlePickSortMode(opt.id)}
                      className="w-full h-7 px-2 rounded-lg flex items-center justify-between gap-2 text-xs font-medium cursor-pointer hover:bg-[var(--bg-surface-subtle)] transition-colors"
                      style={{
                        backgroundColor: selected
                          ? "var(--accent-soft)"
                          : "transparent",
                        color: selected
                          ? "var(--accent)"
                          : "var(--text-primary)",
                      }}
                    >
                      <span className="truncate">{opt.label}</span>
                      {selected && <Check className="w-3.5 h-3.5 shrink-0" />}
                    </button>
                  );
                })}
              </div>

              {/* Group By section — visible ONLY when type filter is "All" */}
              {typeFilter === "all" && !isGroupedArchive && (
                <>
                  <div
                    className="border-t"
                    style={{ borderColor: "var(--border-subtle)" }}
                  />
                  <div className="space-y-1">
                    <div
                      className="px-1 text-[10px] font-mono uppercase tracking-wider"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Group In All View
                    </div>
                    <div className="grid grid-cols-2 gap-1">
                      {AUTOFOCUS_GROUP_OPTIONS.map((gOpt) => {
                        const active = activeSortPref.groupBy === gOpt.id;
                        return (
                          <button
                            key={gOpt.id}
                            type="button"
                            onClick={() => handlePickGroupBy(gOpt.id)}
                            className="h-7 px-2 rounded-lg border text-[11px] font-medium truncate cursor-pointer transition-colors hover:bg-[var(--bg-surface-subtle)]"
                            style={{
                              backgroundColor: active
                                ? "var(--accent-soft)"
                                : "transparent",
                              borderColor: active
                                ? "var(--accent)"
                                : "var(--border-subtle)",
                              color: active
                                ? "var(--accent)"
                                : "var(--text-secondary)",
                            }}
                          >
                            {gOpt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}
            </div>
          )}
        </div>

        {/* Desktop Status Dropdown + Vertical Divider */}
        {isMainBucket && (
          <>
            <div
              ref={desktopStatusDropdownRef}
              className="relative hidden sm:block shrink-0"
            >
              <button
                type="button"
                aria-haspopup="listbox"
                aria-expanded={desktopStatusDropdownOpen}
                onClick={() => setDesktopStatusDropdownOpen((o) => !o)}
                className="h-8 px-2.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors hover:bg-[var(--bg-surface-subtle)]"
                style={{
                  backgroundColor:
                    statusFilter !== "all"
                      ? "var(--bg-elevated)"
                      : "var(--bg-surface)",
                  borderColor:
                    statusFilter === "crossed"
                      ? "var(--success)"
                      : statusFilter === "dismissed"
                        ? "var(--border-strong)"
                        : desktopStatusDropdownOpen
                          ? "var(--accent)"
                          : "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              >
                {statusFilter === "crossed" ? (
                  <CheckCircle2
                    className="w-3.5 h-3.5 shrink-0"
                    style={{ color: "var(--success)" }}
                  />
                ) : statusFilter === "dismissed" ? (
                  <CircleSlash
                    className="w-3.5 h-3.5 shrink-0"
                    style={{ color: "var(--text-muted)" }}
                  />
                ) : (
                  <ListFilter
                    className="w-3.5 h-3.5 shrink-0"
                    style={{ color: "var(--text-muted)" }}
                  />
                )}
                <span>
                  {statusFilter === "all"
                    ? "All"
                    : statusFilter === "crossed"
                      ? "Crossed"
                      : "Dismissed"}
                </span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform duration-150 ${
                    desktopStatusDropdownOpen ? "rotate-180" : ""
                  }`}
                  style={{ color: "var(--text-muted)" }}
                />
              </button>

              {desktopStatusDropdownOpen && (
                <div
                  role="listbox"
                  aria-label="Filter Autofocus item status"
                  className="absolute left-0 top-full mt-1.5 w-44 rounded-xl border p-1 z-40 space-y-0.5 animate-in fade-in zoom-in-95 duration-150"
                  style={{
                    backgroundColor: "var(--bg-elevated)",
                    borderColor: "var(--border-strong)",
                    boxShadow: "var(--shadow-popover)",
                  }}
                >
                  {(
                    [
                      {
                        id: "all",
                        label: "All",
                        count: sortedEntries.length,
                      },
                      {
                        id: "crossed",
                        label: "Crossed",
                        count: mainSweepCounts.crossed,
                      },
                      {
                        id: "dismissed",
                        label: "Dismissed",
                        count: mainSweepCounts.dismissed,
                      },
                    ] as const
                  ).map((opt) => {
                    const active = statusFilter === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        role="option"
                        aria-selected={active}
                        onClick={() => {
                          setStatusFilter(opt.id);
                          setDesktopStatusDropdownOpen(false);
                        }}
                        className="w-full h-8 px-2.5 rounded-lg flex items-center justify-between gap-2 text-xs font-medium cursor-pointer hover:bg-[var(--bg-surface-subtle)]"
                        style={{
                          backgroundColor: active
                            ? "var(--accent-soft)"
                            : "transparent",
                          color: active
                            ? "var(--accent)"
                            : "var(--text-primary)",
                        }}
                      >
                        <span className="inline-flex items-center gap-1.5">
                          {opt.id === "crossed" ? (
                            <CheckCircle2
                              className="w-3.5 h-3.5 shrink-0"
                              style={{ color: "var(--success)" }}
                            />
                          ) : opt.id === "dismissed" ? (
                            <CircleSlash
                              className="w-3.5 h-3.5 shrink-0"
                              style={{ color: "var(--text-muted)" }}
                            />
                          ) : (
                            <ListFilter
                              className="w-3.5 h-3.5 shrink-0"
                              style={{ color: "var(--text-muted)" }}
                            />
                          )}
                          <span>{opt.label}</span>
                        </span>
                        <span className="font-mono tabular-nums text-[11px] opacity-75">
                          {opt.count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div
              className="hidden sm:block w-px h-5 shrink-0"
              style={{ backgroundColor: "var(--border-subtle)" }}
              aria-hidden="true"
            />
          </>
        )}

        {/* Desktop Horizontal Type Pills (scrollable inside filter zone) */}
        <div
          className="hidden sm:flex items-center gap-1 overflow-x-auto no-scrollbar py-0.5 min-w-0"
          role="tablist"
          aria-label="Filter Autofocus entry types"
        >
          <button
            type="button"
            role="tab"
            aria-selected={typeFilter === "all"}
            onClick={() => setTypeFilter("all")}
            className="h-8 px-2.5 rounded-xl border text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer"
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
            All · {typeCounts.total}
          </button>

          {AUTOFOCUS_TYPE_ORDER.map((code) => {
            const meta = AUTOFOCUS_TYPE_META[code];
            const selected = typeFilter === code;
            const cnt = typeCounts.counts[code];
            return (
              <button
                key={code}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setTypeFilter(code)}
                className="h-8 px-2.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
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
                {cnt > 0 && (
                  <span
                    className="font-mono tabular-nums text-[11px]"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {cnt}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Mobile Combined Filters Popover (Main) OR Compact Type Dropdown (Crossed/Dismissed) */}
        <div ref={mobileFiltersRef} className="relative sm:hidden shrink-0">
          {isMainBucket ? (
            <>
              <button
                type="button"
                aria-haspopup="dialog"
                aria-expanded={mobileFiltersOpen}
                onClick={() => setMobileFiltersOpen((o) => !o)}
                className="h-[34px] px-2 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:bg-[var(--bg-surface-subtle)]"
                style={{
                  backgroundColor:
                    mobileFiltersOpen || hasActiveMobileFilter
                      ? "var(--bg-elevated)"
                      : "var(--bg-surface)",
                  borderColor: mobileFiltersOpen
                    ? "var(--accent)"
                    : hasActiveMobileFilter
                      ? "color-mix(in srgb, var(--accent) 45%, var(--border-subtle))"
                      : "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              >
                <ListFilter
                  className="w-3.5 h-3.5 shrink-0"
                  style={{
                    color: hasActiveMobileFilter
                      ? mobileFilterDotColor
                      : "var(--text-muted)",
                  }}
                />
                <span>Filters</span>
                {hasActiveMobileFilter && (
                  <span
                    className="w-1.5 h-1.5 rounded-full shrink-0"
                    style={{ backgroundColor: mobileFilterDotColor }}
                    aria-hidden="true"
                  />
                )}
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform duration-150 ${
                    mobileFiltersOpen ? "rotate-180" : ""
                  }`}
                  style={{ color: "var(--text-muted)" }}
                />
              </button>

              {mobileFiltersOpen && (
                <div
                  role="dialog"
                  aria-label="Filter Autofocus items"
                  className="absolute right-0 top-full mt-1.5 w-60 rounded-xl border p-2 z-40 space-y-2 animate-in fade-in zoom-in-95 duration-150"
                  style={{
                    backgroundColor: "var(--bg-elevated)",
                    borderColor: "var(--border-strong)",
                    boxShadow: "var(--shadow-popover)",
                  }}
                >
                  {/* Segmented Status Row at top */}
                  <div className="space-y-1">
                    <div
                      className="px-1 text-[10px] font-mono uppercase tracking-wider"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Status
                    </div>
                    <div
                      className="grid grid-cols-3 p-0.5 rounded-lg border"
                      style={{
                        backgroundColor: "var(--bg-surface-subtle)",
                        borderColor: "var(--border-subtle)",
                      }}
                      role="tablist"
                      aria-label="Filter Autofocus item status"
                    >
                      {(
                        [
                          { id: "all", label: "All" },
                          { id: "crossed", label: "Crossed" },
                          { id: "dismissed", label: "Dismissed" },
                        ] as const
                      ).map((item) => {
                        const active = statusFilter === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            role="tab"
                            aria-selected={active}
                            onClick={() => setStatusFilter(item.id)}
                            className="h-7 px-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors cursor-pointer"
                            style={{
                              backgroundColor: active
                                ? "var(--bg-surface)"
                                : "transparent",
                              color: active
                                ? "var(--text-primary)"
                                : "var(--text-muted)",
                              fontWeight: active ? 600 : 500,
                              boxShadow: active
                                ? "0 1px 2px rgba(0,0,0,0.06)"
                                : "none",
                            }}
                          >
                            {item.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div
                    className="border-t"
                    style={{ borderColor: "var(--border-subtle)" }}
                  />

                  {/* Entry Type List below */}
                  <div className="space-y-0.5">
                    <div
                      className="px-1 pb-0.5 text-[10px] font-mono uppercase tracking-wider"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Entry Type
                    </div>
                    <button
                      type="button"
                      role="option"
                      aria-selected={typeFilter === "all"}
                      onClick={() => {
                        setTypeFilter("all");
                        setMobileFiltersOpen(false);
                      }}
                      className="w-full h-8 px-2 rounded-lg flex items-center justify-between gap-2 text-xs font-medium cursor-pointer hover:bg-[var(--bg-surface-subtle)]"
                      style={{
                        backgroundColor:
                          typeFilter === "all"
                            ? "var(--accent-soft)"
                            : "transparent",
                        color:
                          typeFilter === "all"
                            ? "var(--accent)"
                            : "var(--text-primary)",
                      }}
                    >
                      <span>All Types</span>
                      <span className="font-mono tabular-nums text-[11px] opacity-75">
                        {typeCounts.total}
                      </span>
                    </button>

                    {AUTOFOCUS_TYPE_ORDER.map((code) => {
                      const meta = AUTOFOCUS_TYPE_META[code];
                      const selected = typeFilter === code;
                      return (
                        <button
                          key={code}
                          type="button"
                          role="option"
                          aria-selected={selected}
                          onClick={() => {
                            setTypeFilter(code);
                            setMobileFiltersOpen(false);
                          }}
                          className="w-full h-8 px-2 rounded-lg flex items-center justify-between gap-2 text-xs font-medium cursor-pointer hover:bg-[var(--bg-surface-subtle)]"
                          style={{
                            backgroundColor: selected
                              ? "var(--bg-surface-subtle)"
                              : "transparent",
                            color: "var(--text-primary)",
                          }}
                        >
                          <span className="inline-flex items-center gap-1.5 min-w-0">
                            <span
                              className="font-mono font-bold text-[11px]"
                              style={{ color: meta.accentCss }}
                            >
                              [{code}]
                            </span>
                            <span className="truncate">{meta.label}</span>
                          </span>
                          <span
                            className="font-mono tabular-nums text-[11px]"
                            style={{ color: "var(--text-muted)" }}
                          >
                            {typeCounts.counts[code]}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <div
                    className="border-t"
                    style={{ borderColor: "var(--border-subtle)" }}
                  />

                  {/* Sort & Group Section on Mobile Main */}
                  <div className="space-y-1.5">
                    <div className="px-1 flex items-center justify-between gap-2">
                      <span
                        className="text-[10px] font-mono uppercase tracking-wider"
                        style={{ color: "var(--text-muted)" }}
                      >
                        Sort
                      </span>
                      <div
                        className="inline-flex p-0.5 rounded-md border"
                        style={{
                          backgroundColor: "var(--bg-surface-subtle)",
                          borderColor: "var(--border-subtle)",
                        }}
                      >
                        {(
                          [
                            { id: "one_time", label: "Once" },
                            { id: "persist", label: "Persist" },
                          ] as const
                        ).map((modeOpt) => {
                          const active = activeSortPref.applyMode === modeOpt.id;
                          return (
                            <button
                              key={modeOpt.id}
                              type="button"
                              onClick={() => handleSetSortApplyMode(modeOpt.id)}
                              className="h-5 px-1.5 rounded text-[10px] font-medium cursor-pointer"
                              style={{
                                backgroundColor: active
                                  ? "var(--bg-surface)"
                                  : "transparent",
                                color: active
                                  ? "var(--text-primary)"
                                  : "var(--text-muted)",
                              }}
                            >
                              {modeOpt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                    <select
                      aria-label="Sort Autofocus items"
                      value={
                        activeSortPref.applyMode === "persist"
                          ? activeSortPref.sortMode
                          : ""
                      }
                      onChange={(e) => {
                        const val = e.target.value as AutofocusSortMode;
                        if (!val) return;
                        handlePickSortMode(val);
                        if (activeSortPref.applyMode === "one_time") {
                          setMobileFiltersOpen(false);
                        }
                      }}
                      className="w-full h-8 px-2 rounded-lg border text-xs font-medium outline-none cursor-pointer"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-primary)",
                      }}
                    >
                      {activeSortPref.applyMode === "one_time" && (
                        <option value="">Apply sort once…</option>
                      )}
                      {AUTOFOCUS_SORT_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </select>

                    {typeFilter === "all" && !isGroupedArchive && (
                      <div className="space-y-1 pt-0.5">
                        <div
                          className="px-1 text-[10px] font-mono uppercase tracking-wider"
                          style={{ color: "var(--text-muted)" }}
                        >
                          Group In All View
                        </div>
                        <select
                          aria-label="Group All view items"
                          value={activeSortPref.groupBy}
                          onChange={(e) =>
                            handlePickGroupBy(
                              e.target.value as AutofocusGroupByMode,
                            )
                          }
                          className="w-full h-8 px-2 rounded-lg border text-xs font-medium outline-none cursor-pointer"
                          style={{
                            backgroundColor: "var(--bg-surface)",
                            borderColor: "var(--border-subtle)",
                            color: "var(--text-primary)",
                          }}
                        >
                          {AUTOFOCUS_GROUP_OPTIONS.map((gOpt) => (
                            <option key={gOpt.id} value={gOpt.id}>
                              {gOpt.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </>
          ) : (
            <>
              <button
                type="button"
                aria-haspopup="listbox"
                aria-expanded={mobileFiltersOpen}
                onClick={() => setMobileFiltersOpen((o) => !o)}
                className="h-[34px] px-2.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                style={{
                  backgroundColor:
                    typeFilter !== "all"
                      ? "var(--bg-elevated)"
                      : "var(--bg-surface)",
                  borderColor:
                    activeTypeMeta?.accentCss ?? "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              >
                {activeTypeMeta ? (
                  <>
                    <span
                      className="font-mono font-bold text-[11px]"
                      style={{ color: activeTypeMeta.accentCss }}
                    >
                      [{typeFilter}]
                    </span>
                    <span>{activeTypeMeta.label}</span>
                  </>
                ) : (
                  <span>All Types</span>
                )}
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform duration-150 ${
                    mobileFiltersOpen ? "rotate-180" : ""
                  }`}
                  style={{ color: "var(--text-muted)" }}
                />
              </button>

              {mobileFiltersOpen && (
                <div
                  role="listbox"
                  aria-label="Filter Autofocus entry type"
                  className="absolute right-0 top-full mt-1.5 w-48 rounded-xl border p-1 z-40 space-y-0.5 animate-in fade-in zoom-in-95 duration-150"
                  style={{
                    backgroundColor: "var(--bg-elevated)",
                    borderColor: "var(--border-strong)",
                    boxShadow: "var(--shadow-popover)",
                  }}
                >
                  <button
                    type="button"
                    role="option"
                    aria-selected={typeFilter === "all"}
                    onClick={() => {
                      setTypeFilter("all");
                      setMobileFiltersOpen(false);
                    }}
                    className="w-full h-9 px-2.5 rounded-lg flex items-center justify-between gap-2 text-xs font-medium cursor-pointer hover:bg-[var(--bg-surface-subtle)]"
                    style={{
                      backgroundColor:
                        typeFilter === "all"
                          ? "var(--accent-soft)"
                          : "transparent",
                      color:
                        typeFilter === "all"
                          ? "var(--accent)"
                          : "var(--text-primary)",
                    }}
                  >
                    <span>All Types</span>
                    <span className="font-mono tabular-nums text-[11px] opacity-75">
                      {typeCounts.total}
                    </span>
                  </button>

                  {AUTOFOCUS_TYPE_ORDER.map((code) => {
                    const meta = AUTOFOCUS_TYPE_META[code];
                    const selected = typeFilter === code;
                    return (
                      <button
                        key={code}
                        type="button"
                        role="option"
                        aria-selected={selected}
                        onClick={() => {
                          setTypeFilter(code);
                          setMobileFiltersOpen(false);
                        }}
                        className="w-full h-9 px-2.5 rounded-lg flex items-center justify-between gap-2 text-xs font-medium cursor-pointer hover:bg-[var(--bg-surface-subtle)]"
                        style={{
                          backgroundColor: selected
                            ? "var(--bg-surface-subtle)"
                            : "transparent",
                          color: "var(--text-primary)",
                        }}
                      >
                        <span className="inline-flex items-center gap-1.5 min-w-0">
                          <span
                            className="font-mono font-bold text-[11px]"
                            style={{ color: meta.accentCss }}
                          >
                            [{code}]
                          </span>
                          <span className="truncate">{meta.label}</span>
                        </span>
                        <span
                          className="font-mono tabular-nums text-[11px]"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {typeCounts.counts[code]}
                        </span>
                      </button>
                    );
                  })}

                  <div
                    className="my-1 border-t"
                    style={{ borderColor: "var(--border-subtle)" }}
                  />
                  <div className="px-1.5 py-1 space-y-1.5">
                    <div className="flex items-center justify-between gap-1.5">
                      <span
                        className="text-[10px] font-mono uppercase tracking-wider"
                        style={{ color: "var(--text-muted)" }}
                      >
                        Sort
                      </span>
                      <div
                        className="inline-flex p-0.5 rounded-md border"
                        style={{
                          backgroundColor: "var(--bg-surface-subtle)",
                          borderColor: "var(--border-subtle)",
                        }}
                      >
                        {(
                          [
                            { id: "one_time", label: "Once" },
                            { id: "persist", label: "Persist" },
                          ] as const
                        ).map((modeOpt) => {
                          const active = activeSortPref.applyMode === modeOpt.id;
                          return (
                            <button
                              key={modeOpt.id}
                              type="button"
                              onClick={() => handleSetSortApplyMode(modeOpt.id)}
                              className="h-5 px-1.5 rounded text-[10px] font-medium cursor-pointer"
                              style={{
                                backgroundColor: active
                                  ? "var(--bg-surface)"
                                  : "transparent",
                                color: active
                                  ? "var(--text-primary)"
                                  : "var(--text-muted)",
                              }}
                            >
                              {modeOpt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                    <select
                      aria-label="Sort Autofocus items"
                      value={
                        activeSortPref.applyMode === "persist"
                          ? activeSortPref.sortMode
                          : ""
                      }
                      onChange={(e) => {
                        const val = e.target.value as AutofocusSortMode;
                        if (!val) return;
                        handlePickSortMode(val);
                        if (activeSortPref.applyMode === "one_time") {
                          setMobileFiltersOpen(false);
                        }
                      }}
                      className="w-full h-7 px-2 rounded-lg border text-[11px] font-medium outline-none cursor-pointer"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-primary)",
                      }}
                    >
                      {activeSortPref.applyMode === "one_time" && (
                        <option value="">Apply sort once…</option>
                      )}
                      {AUTOFOCUS_SORT_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    {typeFilter === "all" && !isGroupedArchive && (
                      <select
                        aria-label="Group All view items"
                        value={activeSortPref.groupBy}
                        onChange={(e) =>
                          handlePickGroupBy(
                            e.target.value as AutofocusGroupByMode,
                          )
                        }
                        className="w-full h-7 px-2 rounded-lg border text-[11px] font-medium outline-none cursor-pointer"
                        style={{
                          backgroundColor: "var(--bg-surface)",
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-primary)",
                        }}
                      >
                        {AUTOFOCUS_GROUP_OPTIONS.map((gOpt) => (
                          <option key={gOpt.id} value={gOpt.id}>
                            Group: {gOpt.label}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="space-y-3">
      {stickyToolbarContainer
        ? createPortal(unifiedToolbarMarkup, stickyToolbarContainer)
        : unifiedToolbarMarkup}

      {/* Docked Temporary Page Drop-Zone Overlay while dragging across multiple pages */}
      {draggingEntryId && filteredVirtualPages.length > 1 && !isGroupedArchive && (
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
          {filteredVirtualPages.map((pg) => {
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

      {/* Main Single-Surface Hairline Ledger or Continuous Date-Grouped Archive */}
      <div className="min-w-0">
      {(() => {
        const activeDisplayProfile = isMainBucket
          ? displaySettings.main
          : displaySettings.archive;
        const rowVerticalPaddingClass =
          activeDisplayProfile.rowDensity === "compact"
            ? "py-1.5"
            : activeDisplayProfile.rowDensity === "spacious"
              ? "py-3.5 sm:py-3"
              : "py-2.5";

        const renderAutofocusRow = (
          {
            entry,
            slotIndex,
            pageNum,
          }: { entry: Entry; slotIndex: number; pageNum: number },
          showPageNumInMeta: boolean,
        ) => {
          const afType = getAutofocusEntryType(entry);
          const meta = AUTOFOCUS_TYPE_META[afType];
          const logs = entry.autofocusLogs ?? [];
          const isBeingDragged = draggingEntryId === entry.id;
          const rowDropPosition =
            dropTarget?.kind === "row" && dropTarget.entryId === entry.id
              ? dropTarget.position
              : null;
          const isNestTarget =
            dropTarget?.kind === "nest" && dropTarget.entryId === entry.id;
          const canChecklist = canHoldTaskChecklist(entry);
          const subtaskCounts = getTaskSubtaskCounts(entry.subtasks);
          const hasChecklistOverride = Object.prototype.hasOwnProperty.call(
            expandedChecklistIds,
            entry.id,
          );
          const isChecklistExpanded = hasChecklistOverride
            ? expandedChecklistIds[entry.id]
            : activeDisplayProfile.checklistExpandedByDefault;
          const resolutionLabel = renderResolutionLabel(entry);
          const isDismissed =
            entry.completed && entry.autofocusResolution === "dismissed";
          const isCrossed = entry.completed && !isDismissed;

          const createdLabel = entry.createdAt
            ? formatRowTimestampLabel(entry.createdAt)
            : null;
          const scheduledLabel = entry.scheduledAt
            ? isEntryAllDayScheduled(entry)
              ? `${formatPlannerDayHeading(getEntryScheduledDayKey(entry) ?? getTodayKey())} · All Day`
              : formatRowTimestampLabel(entry.scheduledAt)
            : null;
          const crossedLabel =
            isCrossed && entry.completedAt
              ? formatRowTimestampLabel(entry.completedAt)
              : null;
          const dismissedLabel =
            isDismissed && entry.completedAt
              ? formatRowTimestampLabel(entry.completedAt)
              : null;
          const durationLabel = isAutofocusDurationEligibleType(afType)
            ? formatDurationMinutesCompact(entry.durationMinutes)
            : null;

          const rightFields = activeDisplayProfile.right;
          const belowFields = activeDisplayProfile.below;

          const showBelowCreated =
            belowFields.createdAt && Boolean(createdLabel);
          const showBelowScheduled =
            belowFields.scheduledAt && Boolean(scheduledLabel);
          const showBelowCrossed =
            belowFields.crossedAt && Boolean(crossedLabel);
          const showBelowDismissed =
            belowFields.dismissedAt && Boolean(dismissedLabel);
          const showBelowDuration =
            belowFields.duration && Boolean(durationLabel);
          const showBelowAttribution =
            belowFields.attribution && Boolean(entry.autofocusAttribution);
          const showBelowPromoted =
            belowFields.promoted && Boolean(resolutionLabel);
          const showBelowTags = belowFields.tags && entry.tags.length > 0;
          const showBelowAchievement =
            belowFields.achievement && Boolean(entry.isAchievement);

          const hasConcreteBelow =
            showBelowAttribution ||
            (showPageNumInMeta && totalPages > 1) ||
            showBelowPromoted ||
            showBelowDuration ||
            showBelowCreated ||
            showBelowScheduled ||
            showBelowCrossed ||
            showBelowDismissed ||
            showBelowTags ||
            showBelowAchievement;

          const enforceBelowRowHeight =
            activeDisplayProfile.uniformBelowHeight;
          const hasMetaLine = hasConcreteBelow || enforceBelowRowHeight;

          const showRightCreated =
            rightFields.createdAt && Boolean(createdLabel);
          const showRightScheduled =
            rightFields.scheduledAt && Boolean(scheduledLabel);
          const showRightCrossed =
            rightFields.crossedAt && Boolean(crossedLabel);
          const showRightDismissed =
            rightFields.dismissedAt && Boolean(dismissedLabel);
          const showRightDuration =
            rightFields.duration && Boolean(durationLabel);
          const showRightAttribution =
            rightFields.attribution && Boolean(entry.autofocusAttribution);
          const showRightPromoted =
            rightFields.promoted && Boolean(resolutionLabel);
          const showRightTags = rightFields.tags && entry.tags.length > 0;
          const showRightAchievement =
            rightFields.achievement && Boolean(entry.isAchievement);

          const isSelected = selectionMode && selectedIds.has(entry.id);

          return (
            <FocusAutofocusSwipeableRow
              key={entry.id}
              entry={entry}
              enabled={activeDisplayProfile.swipeRowsEnabled}
              selectionMode={selectionMode}
              isDragging={isBeingDragged}
              isSelected={isSelected}
              isMainBucket={isMainBucket}
              openTray={openSwipeTray}
              onOpenTrayChange={setOpenSwipeTray}
              onSwipeActive={() => rowLongPress.onPointerCancel()}
              onCrossOutItem={(targetEntry) => {
                if (!targetEntry.completed) {
                  completeAutofocusItem(targetEntry.id);
                }
              }}
              onStartReentry={openReentryPrompt}
              onRestoreItem={(targetEntry) => {
                if (targetEntry.completed) {
                  restoreAutofocusItem(targetEntry.id);
                }
              }}
              onDismissItem={(targetEntry) => {
                if (!targetEntry.completed) {
                  dismissAutofocusItem(targetEntry.id);
                }
              }}
              onOpenSchedule={(targetEntry) => setScheduleModalEntry(targetEntry)}
              onStartToList={(targetEntry) => {
                setListSearch("");
                setNewListTitle("");
                setMediaPromoteEntry(targetEntry);
              }}
              onPromoteToNote={(targetEntry) =>
                handlePromoteAndPrompt(targetEntry, { target: "note" })
              }
              onPromoteToCommonplacing={(targetEntry) =>
                handlePromoteAndPrompt(targetEntry, { target: "commonplacing" })
              }
              onSendToCrossedBucket={(targetEntry) => {
                moveAutofocusItemToBucket(targetEntry.id, "crossed");
              }}
              onSendToDismissedBucket={(targetEntry) => {
                moveAutofocusItemToBucket(targetEntry.id, "dismissed");
              }}
              onToggleAchievement={(targetEntry) => {
                toggleEntryAchievement(targetEntry.id);
              }}
              onOpenLogsHistory={(targetEntry) =>
                setLogsModal({ entryId: targetEntry.id, mode: "history" })
              }
              onRequestDelete={requestDeleteSingleEntry}
              onOpenContextMenu={(targetEntry, x, y) =>
                setAfContextMenu({ entry: targetEntry, x, y })
              }
            >
              <div
                ref={(el) => {
                  if (el) rowRefs.current.set(entry.id, el);
                  else rowRefs.current.delete(entry.id);
                }}
              data-af-row-id={entry.id}
              data-search-target-id={entry.id}
              onPointerDown={(e) => {
                if (selectionMode) return;
                if ((e.target as HTMLElement).closest("[data-af-drag-handle]")) {
                  return;
                }
                rowLongPress.onPointerDown(entry, e);
              }}
              onPointerMove={(e) => {
                if (selectionMode || pendingDragRef.current) return;
                rowLongPress.onPointerMove(e);
              }}
              onPointerUp={() => {
                if (selectionMode || pendingDragRef.current) return;
                rowLongPress.onPointerUp();
              }}
              onPointerCancel={() => {
                if (selectionMode || pendingDragRef.current) return;
                rowLongPress.onPointerCancel();
              }}
              onClick={(e) => {
                if (selectionMode) {
                  toggleSelectRow(entry.id);
                  return;
                }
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
                if (selectionMode) return;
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
                backgroundColor: isNestTarget
                  ? "var(--accent-soft)"
                  : isSelected
                    ? "color-mix(in srgb, var(--accent) 10%, transparent)"
                    : undefined,
                boxShadow: isNestTarget
                  ? "inset 0 0 0 2px var(--accent)"
                  : rowDropPosition === "before"
                    ? "inset 0 2.5px 0 var(--accent)"
                    : rowDropPosition === "after"
                      ? "inset 0 -2.5px 0 var(--accent)"
                      : undefined,
              }}
            >
              <div
                className={`flex items-start sm:items-center gap-1.5 sm:gap-2 pl-1 pr-2 sm:px-3 ${rowVerticalPaddingClass}`}
              >
                {selectionMode ? (
                  <span
                    role="checkbox"
                    aria-checked={isSelected}
                    aria-label={`Select ${entry.title}`}
                    className="w-5 sm:w-6 pt-0.5 sm:pt-0 flex items-center justify-end shrink-0 select-none"
                  >
                    <span
                      className="w-4 h-4 rounded-md border flex items-center justify-center transition-colors"
                      style={{
                        backgroundColor: isSelected
                          ? "var(--accent)"
                          : "var(--bg-canvas)",
                        borderColor: isSelected
                          ? "var(--accent)"
                          : "var(--border-strong)",
                        color: "var(--accent-fg)",
                      }}
                    >
                      {isSelected && <Check className="w-3 h-3 stroke-[2.75]" />}
                    </span>
                  </span>
                ) : activeDisplayProfile.leftHandleMode !== "hidden" ? (() => {
                  const canDragToPlannerOnly =
                    isPersistSortActive &&
                    isMainBucket &&
                    !entry.completed &&
                    afType === "t";
                  const dragDisabled = isPersistSortActive && !canDragToPlannerOnly;
                  return (
                  /* Draggable Slot # or Vertical Handgrip (Persist Sort locks row reorder but still lets open [t] drag to Planner) */
                  <span
                    role={dragDisabled ? undefined : "button"}
                    tabIndex={dragDisabled ? undefined : 0}
                    data-af-drag-handle={dragDisabled ? undefined : "true"}
                    aria-label={
                      dragDisabled
                        ? `Slot ${slotIndex} (drag disabled while Persist Sort is active)`
                        : canDragToPlannerOnly
                          ? effectivePlannerOpen
                            ? "Drag task to Planner sidebar"
                            : "Drag task to reveal Planner and schedule"
                          : `Drag to reorder slot ${slotIndex}`
                    }
                    title={
                      dragDisabled
                        ? "Drag reorder disabled while Persist Sort is active"
                        : canDragToPlannerOnly
                          ? effectivePlannerOpen
                            ? "Row reorder locked by Persist Sort — drag onto Planner sidebar to schedule"
                            : "Row reorder locked by Persist Sort — drag to auto-open Planner and schedule"
                          : "Drag to reorder, move to another page, or drop onto Planner"
                    }
                    onClick={(e) => e.stopPropagation()}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                    }}
                    onPointerDown={(e) => {
                      if (dragDisabled) return;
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
                      if (dragDisabled) return;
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
                        resolvePointerDropTarget(
                          e.clientX,
                          e.clientY,
                          entry.id,
                          e.clientX - pending.startX,
                          canDragToPlannerOnly,
                        ),
                      );
                    }}
                    onPointerUp={(e) => {
                      if (dragDisabled) return;
                      const pending = pendingDragRef.current;
                      if (!pending || pending.entryId !== entry.id) return;
                      e.stopPropagation();
                      if (pending.activated) {
                        const finalDrop =
                          resolvePointerDropTarget(
                            e.clientX,
                            e.clientY,
                            entry.id,
                            e.clientX - pending.startX,
                            canDragToPlannerOnly,
                          ) ?? dropTarget;
                        clearDragState();
                        if (finalDrop?.kind === "planner-blocked") {
                          // Overlay already explained Tasks-only eligibility
                        } else if (finalDrop?.kind === "planner-allday") {
                          updateEntry(entry.id, {
                            scheduledAt: makeAllDayDateIso(finalDrop.dateKey),
                            scheduledAllDay: true,
                            endAt: null,
                          });
                          pushToast?.(
                            `Scheduled for ${formatPlannerDayHeading(finalDrop.dateKey)} (All Day | Anytime)`,
                            "success",
                          );
                        } else if (finalDrop?.kind === "planner-slot") {
                          const dur = getEntryDurationMinutes(entry);
                          updateEntry(entry.id, {
                            scheduledAt: makeLocalDateTimeIso(
                              finalDrop.dateKey,
                              finalDrop.minutes,
                            ),
                            scheduledAllDay: false,
                            endAt: dur
                              ? makeLocalDateTimeIso(
                                  finalDrop.dateKey,
                                  Math.min(
                                    PLANNER_TOTAL_MINUTES - 1,
                                    finalDrop.minutes + dur,
                                  ),
                                )
                              : null,
                          });
                          pushToast?.(
                            `Scheduled at ${formatMinutesLabel(finalDrop.minutes, timeFormat)}`,
                            "success",
                          );
                        } else if (finalDrop?.kind === "planner-day") {
                          setPendingDayPrompt({
                            entryId: entry.id,
                            dateKey: finalDrop.dateKey,
                          });
                        } else if (!canDragToPlannerOnly && finalDrop?.kind === "page") {
                          moveAutofocusItemToTarget(
                            entry.id,
                            {
                              kind: "page-bottom",
                              pageNumber: finalDrop.pageNumber,
                            },
                            filteredIds,
                          );
                        } else if (
                          !canDragToPlannerOnly &&
                          finalDrop?.kind === "nest" &&
                          finalDrop.entryId !== entry.id
                        ) {
                          nestAutofocusItemsIntoTask(
                            [entry.id],
                            finalDrop.entryId,
                          );
                        } else if (
                          !canDragToPlannerOnly &&
                          finalDrop?.kind === "row" &&
                          finalDrop.entryId !== entry.id
                        ) {
                          // When grouped in All view, dropping across groups moves the item into the target group
                          if (effectiveGroupBy !== "none") {
                            const targetEntry = filteredEntries.find(
                              (item) => item.id === finalDrop.entryId,
                            );
                            if (targetEntry) {
                              if (effectiveGroupBy === "type") {
                                const srcType = getAutofocusEntryType(entry);
                                const dstType = getAutofocusEntryType(targetEntry);
                                if (srcType !== dstType) {
                                  updateEntry(entry.id, { autofocusType: dstType });
                                }
                              } else if (effectiveGroupBy === "status") {
                                const dstDismissed = Boolean(
                                  targetEntry.completed &&
                                    targetEntry.autofocusResolution === "dismissed",
                                );
                                const dstCrossed = Boolean(
                                  targetEntry.completed && !dstDismissed,
                                );
                                const srcDismissed = Boolean(
                                  entry.completed &&
                                    entry.autofocusResolution === "dismissed",
                                );
                                const srcCrossed = Boolean(
                                  entry.completed && !srcDismissed,
                                );
                                if (dstDismissed && !srcDismissed) {
                                  dismissAutofocusItem(entry.id);
                                } else if (dstCrossed && !srcCrossed) {
                                  completeAutofocusItem(entry.id);
                                } else if (!dstDismissed && !dstCrossed && (srcDismissed || srcCrossed)) {
                                  restoreAutofocusItem(entry.id);
                                }
                              } else if (effectiveGroupBy === "tag") {
                                const srcFirst =
                                  (entry.tags ?? [])
                                    .map((t) => t.trim())
                                    .find(Boolean) ?? "";
                                const dstFirst =
                                  (targetEntry.tags ?? [])
                                    .map((t) => t.trim())
                                    .find(Boolean) ?? "";
                                if (srcFirst.toLowerCase() !== dstFirst.toLowerCase()) {
                                  if (!dstFirst) {
                                    updateEntry(entry.id, { tags: [] });
                                  } else {
                                    const rest = (entry.tags ?? []).filter(
                                      (t) =>
                                        t.trim().toLowerCase() !==
                                          dstFirst.toLowerCase() &&
                                        t.trim().toLowerCase() !==
                                          srcFirst.toLowerCase(),
                                    );
                                    updateEntry(entry.id, {
                                      tags: [dstFirst, ...rest],
                                    });
                                  }
                                }
                              }
                            }
                          }
                          reorderAutofocusItem(
                            entry.id,
                            finalDrop.entryId,
                            finalDrop.position,
                            filteredIds,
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
                    className={`relative before:content-[''] before:absolute before:-inset-2.5 before:-inset-x-2 sm:before:inset-0 inline-flex items-center justify-end shrink-0 select-none ${
                      dragDisabled
                        ? "cursor-default opacity-45"
                        : "touch-none cursor-grab active:cursor-grabbing opacity-65 hover:opacity-100"
                    } ${
                      activeDisplayProfile.leftHandleMode === "grip"
                        ? "w-4 sm:w-5 pt-0.5 sm:pt-0 justify-center"
                        : "w-4 sm:w-6 pt-0.5 sm:pt-0 font-mono tabular-nums text-[11px]"
                    }`}
                    style={{
                      color: "var(--text-muted)",
                      WebkitTouchCallout: "none",
                      WebkitUserSelect: "none",
                    }}
                  >
                    {activeDisplayProfile.leftHandleMode === "grip" ? (
                      <GripVertical className="w-3.5 h-3.5 shrink-0" />
                    ) : (
                      String(slotIndex).padStart(2, "0")
                    )}
                  </span>
                  );
                })() : null}

                {/* Monospaced unboxed type marker (toggleable) */}
                {activeDisplayProfile.showTypeTags && (
                  <span
                    className={`font-mono font-bold shrink-0 pt-0.5 sm:pt-0 select-none ${
                      activeDisplayProfile.rowTextSize === "xs"
                        ? "text-[11px]"
                        : "text-xs"
                    }`}
                    style={{
                      color: entry.completed
                        ? "var(--text-muted)"
                        : meta.accentCss,
                    }}
                    title={meta.label}
                  >
                    [{afType}]
                  </span>
                )}

                {/* Main title + optional metadata line */}
                <div className="flex-1 min-w-0 space-y-0.5">
                  <div
                    className={`font-medium break-words ${
                      activeDisplayProfile.rowTextSize === "xs"
                        ? "text-xs leading-[1.35]"
                        : activeDisplayProfile.rowTextSize === "sm"
                          ? "text-[13px] leading-[1.4]"
                          : activeDisplayProfile.rowTextSize === "lg"
                            ? "text-[15px] sm:text-base leading-[1.45]"
                            : "text-sm"
                    } ${
                      entry.completed
                        ? isDismissed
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
                      className="min-h-[16px] flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs leading-4"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {hasConcreteBelow ? (
                        <>
                          {showBelowAchievement && (
                            <span
                              className="inline-flex items-center justify-center shrink-0"
                              style={{ color: "var(--warning)" }}
                              title="Marked as Achievement"
                              aria-label="Marked as Achievement"
                            >
                              <Trophy className="w-3 h-3 shrink-0" />
                            </span>
                          )}

                          {showBelowAttribution && (
                            <span className="italic">
                              — {entry.autofocusAttribution}
                            </span>
                          )}

                          {showPageNumInMeta && totalPages > 1 && (
                            <span className="font-mono tabular-nums text-[11px] leading-4">
                              p.{pageNum}
                            </span>
                          )}

                          {showBelowPromoted && resolutionLabel && (
                            <span
                              className="font-mono tabular-nums text-[11px] leading-4"
                              style={{ color: "var(--text-muted)" }}
                            >
                              {resolutionLabel}
                            </span>
                          )}

                          {showBelowDuration && durationLabel && (
                            <span
                              className="inline-flex items-center gap-1 font-mono tabular-nums text-[11px] leading-4"
                              style={{ color: "var(--accent)" }}
                              title={`Preset duration: ${durationLabel}`}
                            >
                              <Timer className="w-3 h-3 shrink-0" />
                              <span>{durationLabel}</span>
                            </span>
                          )}

                          {showBelowCreated && createdLabel && (
                            <span
                              className="inline-flex items-center gap-1 font-mono tabular-nums text-[11px] leading-4"
                              style={{ color: "var(--text-muted)" }}
                              title="Created time"
                            >
                              <Loader className="w-3 h-3 shrink-0 opacity-75" />
                              <span>{createdLabel}</span>
                            </span>
                          )}

                          {showBelowScheduled && scheduledLabel && (
                            <span
                              className="inline-flex items-center gap-1 font-mono tabular-nums text-[11px] leading-4"
                              style={{ color: "var(--accent)" }}
                              title="Scheduled for Timeline"
                            >
                              <Calendar className="w-3 h-3 shrink-0" />
                              <span>{scheduledLabel}</span>
                            </span>
                          )}

                          {showBelowCrossed && crossedLabel && (
                            <span
                              className="inline-flex items-center gap-1 font-mono tabular-nums text-[11px] leading-4"
                              style={{ color: "var(--text-muted)" }}
                              title="Crossed out time"
                            >
                              <CheckCircle2
                                className="w-3 h-3 shrink-0"
                                style={{ color: "var(--success)" }}
                              />
                              <span>{crossedLabel}</span>
                            </span>
                          )}

                          {showBelowDismissed && dismissedLabel && (
                            <span
                              className="inline-flex items-center gap-1 font-mono tabular-nums text-[11px] leading-4"
                              style={{ color: "var(--text-muted)" }}
                              title="Dismissed time"
                            >
                              <CircleSlash className="w-3 h-3 shrink-0 opacity-75" />
                              <span>{dismissedLabel}</span>
                            </span>
                          )}

                          {showBelowTags &&
                            entry.tags.map((t) => (
                              <span
                                key={t}
                                className="font-mono text-[11px] leading-4"
                                style={{ color: "var(--text-muted)" }}
                              >
                                #{t}
                              </span>
                            ))}
                        </>
                      ) : (
                        <span
                          className="font-mono text-[11px] leading-4 opacity-45 select-none"
                          aria-hidden="true"
                        >
                          —
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {/* Right accessory cluster: configurable metadata, compact logs chip, timestamps, optional type icon */}
                <div className="flex flex-wrap items-center justify-end gap-1.5 sm:gap-2 shrink-0 max-w-[55%] sm:max-w-[60%] self-center">
                  {showRightAchievement && (
                    <span
                      className="inline-flex items-center justify-center shrink-0"
                      style={{ color: "var(--warning)" }}
                      title="Marked as Achievement"
                      aria-label="Marked as Achievement"
                    >
                      <Trophy className="w-3.5 h-3.5" />
                    </span>
                  )}

                  {showRightAttribution && (
                    <span
                      className="text-[11px] italic truncate max-w-[140px]"
                      style={{ color: "var(--text-muted)" }}
                    >
                      — {entry.autofocusAttribution}
                    </span>
                  )}

                  {showRightPromoted && resolutionLabel && (
                    <span
                      className="font-mono tabular-nums text-[11px] truncate max-w-[150px]"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {resolutionLabel}
                    </span>
                  )}

                  {showRightTags &&
                    entry.tags.map((t) => (
                      <span
                        key={t}
                        className="font-mono text-[11px]"
                        style={{ color: "var(--text-muted)" }}
                      >
                        #{t}
                      </span>
                    ))}

                  {isNestTarget && (
                    <span
                      className="h-6 px-2 rounded-md inline-flex items-center gap-1 text-[11px] font-semibold whitespace-nowrap"
                      style={{
                        backgroundColor: "var(--accent)",
                        color: "var(--accent-fg)",
                      }}
                    >
                      <CornerDownRight className="w-3 h-3 shrink-0" />
                      <span>Nest as checklist</span>
                    </span>
                  )}

                  {canChecklist &&
                    subtaskCounts.total > 0 &&
                    activeDisplayProfile.showChecklistBadge && (
                      <button
                        type="button"
                        onClick={(e) => {
                          if (selectionMode) return;
                          e.stopPropagation();
                          if (activeDisplayProfile.showChecklistSection) {
                            setExpandedChecklistIds((prev) => ({
                              ...prev,
                              [entry.id]: !isChecklistExpanded,
                            }));
                          } else {
                            openQuickEdit(entry);
                          }
                        }}
                        title={`Checklist: ${subtaskCounts.done} of ${subtaskCounts.total} done`}
                        aria-label={`Checklist: ${subtaskCounts.done} of ${subtaskCounts.total} done`}
                        className="h-6 px-1.5 rounded-md inline-flex items-center gap-1 font-mono tabular-nums text-[11px] font-medium transition-colors hover:opacity-85 cursor-pointer"
                        style={{
                          backgroundColor:
                            subtaskCounts.open === 0
                              ? "color-mix(in srgb, var(--success) 14%, transparent)"
                              : "var(--bg-surface-subtle)",
                          color:
                            subtaskCounts.open === 0
                              ? "var(--success)"
                              : "var(--text-secondary)",
                        }}
                      >
                        <ListChecks className="w-3 h-3 shrink-0" />
                        <span>
                          {subtaskCounts.done}/{subtaskCounts.total}
                        </span>
                      </button>
                    )}

                  {canChecklist &&
                    subtaskCounts.total > 0 &&
                    activeDisplayProfile.showChecklistSection &&
                    !activeDisplayProfile.showChecklistBadge && (
                      <button
                        type="button"
                        onClick={(e) => {
                          if (selectionMode) return;
                          e.stopPropagation();
                          setExpandedChecklistIds((prev) => ({
                            ...prev,
                            [entry.id]: !isChecklistExpanded,
                          }));
                        }}
                        title={
                          isChecklistExpanded
                            ? "Collapse checklist"
                            : "Expand checklist"
                        }
                        aria-label={
                          isChecklistExpanded
                            ? "Collapse checklist"
                            : "Expand checklist"
                        }
                        className="h-6 w-6 rounded-md inline-flex items-center justify-center transition-colors hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                        style={{ color: "var(--text-muted)" }}
                      >
                        <ChevronDown
                          className={`w-3.5 h-3.5 transition-transform duration-150 ${
                            isChecklistExpanded ? "rotate-180" : ""
                          }`}
                        />
                      </button>
                    )}

                  {logs.length > 0 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        if (selectionMode) return;
                        e.stopPropagation();
                        setLogsModal({ entryId: entry.id, mode: "history" });
                      }}
                      title={`View ${logs.length} session ${logs.length === 1 ? "log" : "logs"}`}
                      aria-label={`View ${logs.length} session ${logs.length === 1 ? "log" : "logs"}`}
                      className="h-6 px-1.5 rounded-md inline-flex items-center gap-1 font-mono tabular-nums text-[11px] font-medium transition-colors hover:opacity-85 cursor-pointer"
                      style={{
                        backgroundColor:
                          "color-mix(in srgb, var(--accent) 12%, transparent)",
                        color: "var(--accent)",
                      }}
                    >
                      <History className="w-3 h-3 shrink-0" />
                      <span>{logs.length}</span>
                    </button>
                  )}

                  {showRightDuration && durationLabel && (
                    <span
                      className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-mono tabular-nums whitespace-nowrap"
                      style={{
                        backgroundColor: "var(--bg-surface-subtle)",
                        color: "var(--accent)",
                      }}
                      title={`Preset duration: ${durationLabel}`}
                    >
                      <Timer className="w-3 h-3 shrink-0" />
                      <span>{durationLabel}</span>
                    </span>
                  )}

                  {showRightCreated && createdLabel && (
                    <span
                      className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-mono tabular-nums whitespace-nowrap"
                      style={{
                        backgroundColor: "var(--bg-surface-subtle)",
                        color: "var(--text-muted)",
                      }}
                      title="Created time"
                    >
                      <Loader className="w-3 h-3 shrink-0 opacity-75" />
                      <span>{createdLabel}</span>
                    </span>
                  )}

                  {showRightScheduled && scheduledLabel && (
                    <span
                      className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-mono tabular-nums font-medium whitespace-nowrap"
                      style={{
                        backgroundColor:
                          "color-mix(in srgb, var(--accent) 12%, transparent)",
                        color: "var(--accent)",
                      }}
                      title="Scheduled for Timeline"
                    >
                      <Calendar className="w-3 h-3 shrink-0" />
                      <span>{scheduledLabel}</span>
                    </span>
                  )}

                  {showRightCrossed && crossedLabel && (
                    <span
                      className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-mono tabular-nums whitespace-nowrap"
                      style={{
                        backgroundColor: "var(--bg-surface-subtle)",
                        color: "var(--text-muted)",
                      }}
                      title="Crossed out time"
                    >
                      <CheckCircle2
                        className="w-3 h-3 shrink-0"
                        style={{ color: "var(--success)" }}
                      />
                      <span>{crossedLabel}</span>
                    </span>
                  )}

                  {showRightDismissed && dismissedLabel && (
                    <span
                      className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-mono tabular-nums whitespace-nowrap"
                      style={{
                        backgroundColor: "var(--bg-surface-subtle)",
                        color: "var(--text-muted)",
                      }}
                      title="Dismissed time"
                    >
                      <CircleSlash className="w-3 h-3 shrink-0 opacity-75" />
                      <span>{dismissedLabel}</span>
                    </span>
                  )}

                  {activeDisplayProfile.showRightIcons && (
                    <span
                      className="flex shrink-0 items-center justify-center"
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
                  )}
                </div>
              </div>

              {canChecklist &&
                activeDisplayProfile.showChecklistSection &&
                isChecklistExpanded &&
                (subtaskCounts.total > 0 ||
                  activeDisplayProfile.checklistExpandedByDefault) && (
                  <div
                    className="pl-7 sm:pl-10 pr-2 sm:pr-3 pb-2.5 pt-0.5"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <TaskChecklistEditor
                      subtasks={entry.subtasks ?? []}
                      compact
                      onToggle={(subId) => toggleTaskSubtask(entry.id, subId)}
                      onAdd={(text) => addTaskSubtask(entry.id, text)}
                      onUpdate={(subId, text) =>
                        updateTaskSubtask(entry.id, subId, text)
                      }
                      onDelete={(subId) => deleteTaskSubtask(entry.id, subId)}
                      onPopOut={(subId, asType) =>
                        popOutTaskSubtask(entry.id, subId, asType)
                      }
                      addPlaceholder="Add step..."
                    />
                  </div>
                )}
            </div>
            </FocusAutofocusSwipeableRow>
          );
        };

        if (visibleRows.length === 0) {
          return (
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
                  ? bucket === "crossed"
                    ? "No crossed-out items archived here yet"
                    : bucket === "dismissed"
                      ? "No dismissed items archived here yet"
                      : "Your Autofocus notebook is clean"
                  : "No items match this filter on the current page"}
              </div>
              <p
                className="text-xs max-w-md mx-auto"
                style={{ color: "var(--text-muted)" }}
              >
                {sortedEntries.length === 0
                  ? bucket === "crossed"
                    ? "Use Page Actions → Send All Crossed in the main Autofocus view to move resolved items here."
                    : bucket === "dismissed"
                      ? "Use Page Actions → Send All Dismissed in the main Autofocus view to move dismissed items here."
                      : "Capture tasks [t], media [m], info [i], notes [w], or commonplacing quotes [c] below. Scan the page slowly and act on what stands out—nothing reaches Timeline until you log a session, cross it out, or schedule it."
                  : "Switch page or adjust your filters above."}
              </p>
            </div>
          );
        }

        if (isGroupedArchive) {
          return (
            <div className="space-y-4">
              {archiveDateGroups.map((group) => {
                const isCollapsed = collapsedArchiveDates.has(group.dateKey);
                return (
                  <section key={group.dateKey} className="space-y-1.5">
                    <button
                      type="button"
                      onClick={() => toggleArchiveDateCollapsed(group.dateKey)}
                      aria-expanded={!isCollapsed}
                      className="w-full flex items-center justify-between gap-2 px-1 py-1 rounded-lg hover:bg-[var(--bg-surface-subtle)] transition-colors cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
                        {isCollapsed ? (
                          <ChevronRight
                            className="w-3.5 h-3.5 shrink-0"
                            style={{ color: "var(--text-muted)" }}
                          />
                        ) : (
                          <ChevronDown
                            className="w-3.5 h-3.5 shrink-0"
                            style={{ color: "var(--text-muted)" }}
                          />
                        )}
                        <span style={{ color: "var(--text-primary)" }}>
                          {group.label}
                        </span>
                      </span>
                      <span
                        className="font-mono tabular-nums text-[11px] px-1.5 py-0.5 rounded-md"
                        style={{
                          backgroundColor: "var(--bg-surface-subtle)",
                          color: "var(--text-muted)",
                        }}
                      >
                        {group.items.length}
                      </span>
                    </button>

                    {!isCollapsed && (
                      <div
                        className="rounded-2xl border divide-y overflow-hidden"
                        style={{
                          backgroundColor: "var(--bg-surface)",
                          borderColor: "var(--border-subtle)",
                        }}
                      >
                        {group.items.map((row) =>
                          renderAutofocusRow(row, false),
                        )}
                      </div>
                    )}
                  </section>
                );
              })}
            </div>
          );
        }

        if (effectiveGroupBy !== "none") {
          const pageGroups: Array<{
            key: string;
            label: string;
            accentCss?: string;
            items: typeof visibleRows;
          }> = [];
          for (const row of visibleRows) {
            const desc = getAutofocusGroupDescriptor(
              row.entry,
              effectiveGroupBy,
            );
            const last = pageGroups[pageGroups.length - 1];
            if (last && last.key === desc.key) {
              last.items.push(row);
            } else {
              pageGroups.push({
                key: desc.key,
                label: desc.label,
                accentCss: desc.accentCss,
                items: [row],
              });
            }
          }
          return (
            <div className="space-y-4">
              {pageGroups.map((group) => (
                <section key={group.key} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 px-1">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
                      {group.accentCss && (
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: group.accentCss }}
                          aria-hidden="true"
                        />
                      )}
                      <span style={{ color: "var(--text-primary)" }}>
                        {group.label}
                      </span>
                    </span>
                    <span
                      className="font-mono tabular-nums text-[11px] px-1.5 py-0.5 rounded-md"
                      style={{
                        backgroundColor: "var(--bg-surface-subtle)",
                        color: "var(--text-muted)",
                      }}
                    >
                      {group.items.length}
                    </span>
                  </div>

                  <div
                    className="rounded-2xl border divide-y overflow-hidden"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    {group.items.map((row) =>
                      renderAutofocusRow(row, selectedPage === "all"),
                    )}
                  </div>
                </section>
              ))}
            </div>
          );
        }

        return (
          <div
            className="rounded-2xl border divide-y overflow-hidden"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
          >
            {visibleRows.map((row) =>
              renderAutofocusRow(row, selectedPage === "all"),
            )}
          </div>
        );
      })()}
      </div>
      {isMainBucket && (() => {
        const draggingEntryObj = draggingEntryId
          ? workspace.entries.find((e) => e.id === draggingEntryId) ?? null
          : null;
        const draggingEligible = Boolean(
          draggingEntryObj &&
            !draggingEntryObj.completed &&
            getAutofocusEntryType(draggingEntryObj) === "t",
        );
        const showPeekDrawer =
          !effectivePlannerOpen &&
          ((draggingEligible && peekDismissedForDragId !== draggingEntryId) ||
            Boolean(pendingDayPrompt));
        const shouldRenderDocked = effectivePlannerOpen && Boolean(plannerDockContainer);
        if (!shouldRenderDocked && !showPeekDrawer) return null;

        const plannerHover: PlannerExternalDropHover =
          dropTarget &&
          (dropTarget.kind === "planner-slot" ||
            dropTarget.kind === "planner-allday" ||
            dropTarget.kind === "planner-day" ||
            dropTarget.kind === "planner-blocked")
            ? dropTarget
            : null;

        const drawerNode = (
          <FocusAutofocusPlannerDrawer
            variant={shouldRenderDocked ? "docked" : "peek"}
            onPinOpen={
              shouldRenderDocked
                ? undefined
                : () => setEffectivePlannerOpen(true)
            }
            entries={workspace.entries}
            timeFormat={timeFormat}
            width={plannerPrefs.width}
            activeTab={plannerPrefs.tab}
            blockStyle={plannerPrefs.blockStyle}
            noDurationStyle={plannerPrefs.noDurationStyle}
            showCompleted={plannerPrefs.showCompleted}
            onChangeWidth={(width) =>
              setPlannerPrefs((prev) => ({ ...prev, width }))
            }
            onChangeTab={(tab) =>
              setPlannerPrefs((prev) => ({ ...prev, tab }))
            }
            onChangeBlockStyle={(blockStyle) =>
              setPlannerPrefs((prev) => ({ ...prev, blockStyle }))
            }
            onChangeNoDurationStyle={(noDurationStyle) =>
              setPlannerPrefs((prev) => ({ ...prev, noDurationStyle }))
            }
            onChangeShowCompleted={(showCompleted) =>
              setPlannerPrefs((prev) => ({ ...prev, showCompleted }))
            }
            onToggleCompleteEntry={(targetEntry) => {
              if (targetEntry.source === "autofocus") {
                if (targetEntry.completed) {
                  restoreAutofocusItem(targetEntry.id);
                } else {
                  completeAutofocusItem(targetEntry.id);
                }
              } else {
                toggleEntryCompleted(targetEntry.id);
              }
            }}
            onReenterEntry={(targetEntry) => {
              if (targetEntry.source === "autofocus") {
                openReentryPrompt(targetEntry.id);
              }
            }}
            onDeleteEntry={(targetEntry) => {
              if (targetEntry.source === "autofocus") {
                deleteAutofocusItemWithUndo(targetEntry.id);
              } else {
                deleteEntry(targetEntry.id);
              }
            }}
            onClose={() => {
              if (shouldRenderDocked) {
                setEffectivePlannerOpen(false);
              } else {
                setPendingDayPrompt(null);
                if (draggingEntryId) {
                  setPeekDismissedForDragId(draggingEntryId);
                }
              }
            }}
            onUpdateEntry={updateEntry}
            onOpenEntry={(targetEntry) =>
              onOpenDetail({
                mode:
                  targetEntry.type === "note"
                    ? "note"
                    : targetEntry.type === "event"
                      ? "event"
                      : targetEntry.type === "log"
                        ? "log"
                        : "task",
                id: targetEntry.id,
              })
            }
            onJumpToTimelineDate={() => onNavigateView?.("timeline")}
            draggingEntry={draggingEntryObj}
            draggingEligible={draggingEligible}
            externalDropHover={plannerHover}
            pendingDayPrompt={pendingDayPrompt}
            onCancelDayPrompt={() => setPendingDayPrompt(null)}
            onCommitDayPrompt={(entryId, dateKey, timeMinutes, durationMinutes) => {
              if (timeMinutes === null) {
                updateEntry(entryId, {
                  scheduledAt: makeAllDayDateIso(dateKey),
                  scheduledAllDay: true,
                  endAt: null,
                });
                pushToast?.(
                  `Scheduled for ${formatPlannerDayHeading(dateKey)} (All Day | Anytime)`,
                  "success",
                );
              } else {
                updateEntry(entryId, {
                  scheduledAt: makeLocalDateTimeIso(dateKey, timeMinutes),
                  scheduledAllDay: false,
                  durationMinutes: durationMinutes ?? null,
                  endAt: durationMinutes
                    ? makeLocalDateTimeIso(
                        dateKey,
                        Math.min(
                          PLANNER_TOTAL_MINUTES - 1,
                          timeMinutes + durationMinutes,
                        ),
                      )
                    : null,
                });
                pushToast?.(
                  `Scheduled for ${formatPlannerDayHeading(dateKey)} at ${formatMinutesLabel(timeMinutes, timeFormat)}`,
                  "success",
                );
              }
              setPendingDayPrompt(null);
            }}
            selectedDateKey={plannerSelectedDateKey}
            onChangeDateKey={setPlannerSelectedDateKey}
          />
        );

        if (shouldRenderDocked && plannerDockContainer) {
          return createPortal(drawerNode, plannerDockContainer);
        }
        return typeof document !== "undefined"
          ? createPortal(drawerNode, document.body)
          : null;
      })()}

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

      {/* Quick Edit Modal (Centered on Desktop) / Full-Screen Editor (Mobile) */}
      {quickEditSession &&
        (() => {
          const quickEditEntry = workspace.entries.find(
            (e) => e.id === quickEditSession.entryId,
          );
          const isEntryCompleted = Boolean(quickEditEntry?.completed);
          const isDismissedEntry = Boolean(
            isEntryCompleted &&
              quickEditEntry?.autofocusResolution === "dismissed",
          );
          const isCrossedEntry = Boolean(isEntryCompleted && !isDismissedEntry);
          const statusInfo = quickEditEntry
            ? formatQuickEditStatus(quickEditEntry)
            : null;
          const editType = quickEditSession.autofocusType;
          const canReenter =
            !isEntryCompleted &&
            (editType === "t" || editType === "m" || editType === "i");
          const canSchedule = !isEntryCompleted && editType === "t";
          const quickEditLogsCount = quickEditEntry?.autofocusLogs?.length ?? 0;

          return (
            <div
              className="fixed inset-0 z-50 flex flex-col sm:items-center sm:justify-center p-0 sm:p-4"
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
                className="relative z-10 w-full h-[100dvh] sm:h-auto sm:max-w-lg md:max-w-3xl sm:max-h-[90dvh] rounded-none sm:rounded-2xl border-0 sm:border flex flex-col overflow-hidden animate-in fade-in sm:zoom-in-95 duration-150"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--border-strong)",
                  boxShadow: "var(--shadow-popover)",
                }}
              >
                {/* Sticky Header */}
                <div
                  className="px-5 pt-[calc(0.9rem+env(safe-area-inset-top,0px))] sm:pt-4 pb-3 border-b flex items-center justify-between gap-2 shrink-0"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <h3 className="font-display text-sm font-bold">
                      Quick Edit
                    </h3>
                    <span
                      className="font-mono text-[11px] font-bold"
                      style={{ color: AUTOFOCUS_TYPE_META[editType].accentCss }}
                    >
                      [{editType}]
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      quickEditEntryIdRef.current = null;
                      setQuickEditSession(null);
                    }}
                    className="h-9 w-9 sm:h-7 sm:w-7 flex items-center justify-center rounded-lg cursor-pointer hover:bg-[var(--bg-surface-subtle)]"
                    style={{ color: "var(--text-muted)" }}
                    aria-label="Close"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Scrollable Body (Single column on Mobile, Balanced 2-Column Split on Desktop) */}
                <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-4">
                  {/* Status Strip under header for crossed-out, dismissed, or scheduled items */}
                  {statusInfo && (
                    <div
                      className="px-3 py-2 rounded-xl border flex items-center justify-between gap-2 text-xs"
                      style={{
                        backgroundColor: "var(--bg-surface-subtle)",
                        borderColor: "var(--border-subtle)",
                      }}
                    >
                      <span className="inline-flex items-center gap-1.5 font-medium min-w-0">
                        {statusInfo.tone === "dismissed" ? (
                          <CircleSlash
                            className="w-3.5 h-3.5 shrink-0"
                            style={{ color: "var(--text-muted)" }}
                          />
                        ) : (
                          <CheckCircle2
                            className="w-3.5 h-3.5 shrink-0"
                            style={{
                              color:
                                statusInfo.tone === "promoted"
                                  ? "var(--accent)"
                                  : "var(--success)",
                            }}
                          />
                        )}
                        <span
                          className="truncate"
                          style={{ color: "var(--text-primary)" }}
                        >
                          {statusInfo.label}
                        </span>
                      </span>
                      {statusInfo.timestamp && (
                        <span
                          className="font-mono tabular-nums text-[11px] shrink-0"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {statusInfo.timestamp}
                        </span>
                      )}
                    </div>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] gap-4 md:gap-6 items-start">
                    {/* Left Column: Title + Notes/Content */}
                    <div className="space-y-4 min-w-0">
                      {/* Auto-expanding Multi-line Title Input */}
                      <div className="space-y-1.5">
                        <label
                          htmlFor="af-quick-edit-title"
                          className="text-xs font-medium"
                          style={{ color: "var(--text-secondary)" }}
                        >
                          Title
                        </label>
                        <textarea
                          id="af-quick-edit-title"
                          ref={quickEditTitleInputRef}
                          rows={1}
                          value={quickEditSession.title}
                          onChange={(e) =>
                            setQuickEditSession((prev) =>
                              prev ? { ...prev, title: e.target.value } : prev,
                            )
                          }
                          onKeyDown={(e) => {
                            if (
                              e.key === "Enter" &&
                              !e.shiftKey &&
                              !e.nativeEvent.isComposing
                            ) {
                              e.preventDefault();
                              if (!quickEditSession.title.trim()) return;
                              commitQuickEditDraft();
                              quickEditEntryIdRef.current = null;
                              setQuickEditSession(null);
                            }
                          }}
                          placeholder="Item title..."
                          className="w-full px-3 py-2.5 sm:py-2 rounded-xl border text-sm leading-5 outline-none resize-none overflow-y-auto min-h-[42px] sm:min-h-[38px] max-h-[144px]"
                          style={{
                            backgroundColor: "var(--bg-surface)",
                            borderColor: "var(--border-subtle)",
                            color: "var(--text-primary)",
                          }}
                        />
                      </div>

                      {/* Optional Content Box with Full-Detail Drill-Down Button */}
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <label
                            htmlFor="af-quick-edit-content"
                            className="text-xs font-medium"
                            style={{ color: "var(--text-secondary)" }}
                          >
                            Notes / Content{" "}
                            <span style={{ color: "var(--text-muted)" }}>
                              (optional)
                            </span>
                          </label>
                          <button
                            type="button"
                            onClick={() => {
                              const targetId = quickEditSession.entryId;
                              commitQuickEditDraft();
                              quickEditEntryIdRef.current = null;
                              setQuickEditSession(null);
                              onOpenDetail({ mode: "task", id: targetId });
                            }}
                            title="Save and open full detail editor"
                            aria-label="Save and open full detail editor"
                            className="h-8 sm:h-7 px-2 rounded-lg border inline-flex items-center justify-center gap-1.5 text-[11px] font-medium transition-colors hover:bg-[var(--bg-surface-subtle)] cursor-pointer shrink-0"
                            style={{
                              backgroundColor: "var(--bg-surface)",
                              borderColor: "var(--border-subtle)",
                              color: "var(--text-secondary)",
                            }}
                          >
                            <Maximize2 className="w-3 h-3 shrink-0" />
                            <span>Full Editor</span>
                          </button>
                        </div>
                        <textarea
                          id="af-quick-edit-content"
                          rows={5}
                          value={quickEditSession.contentText}
                          onChange={(e) => {
                            quickEditContentDirtyRef.current = true;
                            setQuickEditSession((prev) =>
                              prev
                                ? { ...prev, contentText: e.target.value }
                                : prev,
                            );
                          }}
                          placeholder="Add details, links, or context..."
                          className="w-full p-3 rounded-xl border text-sm outline-none resize-y min-h-[120px] md:min-h-[212px]"
                          style={{
                            backgroundColor: "var(--bg-surface)",
                            borderColor: "var(--border-subtle)",
                            color: "var(--text-primary)",
                          }}
                        />
                      </div>

                      {quickEditEntry &&
                        canHoldTaskChecklist({
                          type: quickEditEntry.type,
                          source: quickEditEntry.source,
                          autofocusType: editType,
                        }) && (
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className="text-xs font-medium inline-flex items-center gap-1.5"
                                style={{ color: "var(--text-secondary)" }}
                              >
                                <ListChecks
                                  className="w-3.5 h-3.5 shrink-0"
                                  style={{ color: "var(--accent)" }}
                                />
                                <span>Checklist</span>
                              </span>
                              {(() => {
                                const counts = getTaskSubtaskCounts(
                                  quickEditEntry.subtasks,
                                );
                                if (counts.total === 0) return null;
                                return (
                                  <span
                                    className="font-mono tabular-nums text-[11px]"
                                    style={{ color: "var(--text-muted)" }}
                                  >
                                    {counts.done}/{counts.total} done
                                  </span>
                                );
                              })()}
                            </div>
                            <div
                              className="p-2.5 rounded-xl border"
                              style={{
                                backgroundColor: "var(--bg-surface)",
                                borderColor: "var(--border-subtle)",
                              }}
                            >
                              <TaskChecklistEditor
                                subtasks={quickEditEntry.subtasks ?? []}
                                compact
                                onToggle={(subId) =>
                                  toggleTaskSubtask(quickEditEntry.id, subId)
                                }
                                onAdd={(text) =>
                                  addTaskSubtask(quickEditEntry.id, text)
                                }
                                onUpdate={(subId, text) =>
                                  updateTaskSubtask(
                                    quickEditEntry.id,
                                    subId,
                                    text,
                                  )
                                }
                                onDelete={(subId) =>
                                  deleteTaskSubtask(quickEditEntry.id, subId)
                                }
                                onPopOut={(subId, asType) =>
                                  popOutTaskSubtask(
                                    quickEditEntry.id,
                                    subId,
                                    asType,
                                  )
                                }
                                addPlaceholder="Add checklist step..."
                              />
                            </div>
                          </div>
                        )}
                    </div>

                    {/* Right Column: Entry Type, Duration Dropdown + Custom, Actions */}
                    <div className="space-y-4 min-w-0">
                      {/* Entry Type Selector */}
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className="text-xs font-medium"
                            style={{ color: "var(--text-secondary)" }}
                          >
                            Entry Type
                          </span>
                          <span
                            className="text-[11px] truncate"
                            style={{ color: "var(--text-muted)" }}
                          >
                            {AUTOFOCUS_TYPE_META[editType].shortHint}
                          </span>
                        </div>
                        <div
                          className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-3 gap-1.5"
                          role="radiogroup"
                          aria-label="Autofocus entry type"
                        >
                          {AUTOFOCUS_TYPE_ORDER.map((code) => {
                            const meta = AUTOFOCUS_TYPE_META[code];
                            const selected =
                              quickEditSession.autofocusType === code;
                            return (
                              <button
                                key={code}
                                type="button"
                                role="radio"
                                aria-checked={selected}
                                onClick={() =>
                                  setQuickEditSession((prev) =>
                                    prev
                                      ? { ...prev, autofocusType: code }
                                      : prev,
                                  )
                                }
                                className="h-10 sm:h-9 px-2 rounded-xl border text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                                style={{
                                  backgroundColor: selected
                                    ? `color-mix(in srgb, ${meta.accentCss} 12%, var(--bg-surface))`
                                    : "var(--bg-surface)",
                                  borderColor: selected
                                    ? `color-mix(in srgb, ${meta.accentCss} 45%, var(--border-subtle))`
                                    : "var(--border-subtle)",
                                  color: selected
                                    ? "var(--text-primary)"
                                    : "var(--text-muted)",
                                  boxShadow: selected
                                    ? "0 1px 3px rgba(0,0,0,0.06)"
                                    : "none",
                                }}
                              >
                                <AutofocusTypeIcon
                                  type={code}
                                  className="w-3.5 h-3.5 shrink-0"
                                  style={{
                                    color: selected
                                      ? meta.accentCss
                                      : "var(--text-muted)",
                                  }}
                                />
                                <span className="truncate">{meta.label}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Duration Dropdown + Inline Custom Input (Task, Media, Info only) */}
                      {isAutofocusDurationEligibleType(editType) &&
                        (() => {
                          const trimmedDraft =
                            quickEditSession.durationDraft.trim();
                          const parsedDraft =
                            parseDurationTextInput(trimmedDraft);
                          const effectiveQuickEditDuration =
                            trimmedDraft === ""
                              ? null
                              : parsedDraft ?? quickEditSession.durationMinutes;
                          const isDraftInvalid =
                            trimmedDraft !== "" && parsedDraft === null;
                          const formattedEffective =
                            formatDurationMinutesCompact(
                              effectiveQuickEditDuration,
                            );
                          const capPreview =
                            effectiveQuickEditDuration &&
                            quickEditEntry &&
                            !isEntryCompleted
                              ? resolveAutofocusCompletedAt(
                                  {
                                    autofocusType: editType,
                                    durationMinutes: effectiveQuickEditDuration,
                                    scheduledAt: quickEditEntry.scheduledAt,
                                    createdAt: quickEditEntry.createdAt,
                                  },
                                  new Date(Date.now() + 365 * 86400_000),
                                )
                              : null;

                          const presetOptions: Array<{
                            label: string;
                            minutes: number;
                          }> = [
                            { label: "15m", minutes: 15 },
                            { label: "30m", minutes: 30 },
                            { label: "45m", minutes: 45 },
                            { label: "1h", minutes: 60 },
                            { label: "1h 30m", minutes: 90 },
                            { label: "2h", minutes: 120 },
                          ];
                          const isPresetValue =
                            effectiveQuickEditDuration !== null &&
                            presetOptions.some(
                              (p) => p.minutes === effectiveQuickEditDuration,
                            );
                          const selectValue =
                            effectiveQuickEditDuration === null
                              ? "off"
                              : isPresetValue
                                ? String(effectiveQuickEditDuration)
                                : "custom";

                          return (
                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between gap-2">
                                <span
                                  className="inline-flex items-center gap-1.5 text-xs font-medium"
                                  style={{ color: "var(--text-secondary)" }}
                                >
                                  <Timer className="w-3.5 h-3.5 opacity-80" />
                                  <span>Duration</span>
                                  <span style={{ color: "var(--text-muted)" }}>
                                    (optional)
                                  </span>
                                </span>
                                {formattedEffective && (
                                  <span
                                    className="font-mono tabular-nums text-[11px] font-medium"
                                    style={{ color: "var(--accent)" }}
                                  >
                                    {formattedEffective}
                                  </span>
                                )}
                              </div>

                              <div className="flex items-center gap-2">
                                <select
                                  value={selectValue}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    if (val === "off") {
                                      setQuickEditSession((prev) =>
                                        prev
                                          ? {
                                              ...prev,
                                              durationMinutes: null,
                                              durationDraft: "",
                                            }
                                          : prev,
                                      );
                                    } else if (val !== "custom") {
                                      const mins = parseInt(val, 10);
                                      if (Number.isFinite(mins)) {
                                        setQuickEditSession((prev) =>
                                          prev
                                            ? {
                                                ...prev,
                                                durationMinutes: mins,
                                                durationDraft:
                                                  formatDurationMinutesCompact(
                                                    mins,
                                                  ) ?? "",
                                              }
                                            : prev,
                                        );
                                      }
                                    }
                                  }}
                                  aria-label="Duration preset"
                                  className="w-28 shrink-0 h-9 sm:h-8 px-2.5 rounded-xl border text-xs font-mono tabular-nums outline-none cursor-pointer"
                                  style={{
                                    backgroundColor: "var(--bg-surface)",
                                    borderColor: "var(--border-subtle)",
                                    color:
                                      selectValue === "off"
                                        ? "var(--text-muted)"
                                        : "var(--text-primary)",
                                  }}
                                >
                                  <option value="off">Off</option>
                                  {presetOptions.map((preset) => (
                                    <option
                                      key={preset.minutes}
                                      value={String(preset.minutes)}
                                    >
                                      {preset.label}
                                    </option>
                                  ))}
                                  <option
                                    value="custom"
                                    disabled={selectValue !== "custom"}
                                  >
                                    Custom
                                  </option>
                                </select>

                                <div className="relative flex-1 min-w-0">
                                  <input
                                    type="text"
                                    value={quickEditSession.durationDraft}
                                    onChange={(e) => {
                                      const raw = e.target.value;
                                      const parsedVal =
                                        parseDurationTextInput(raw);
                                      setQuickEditSession((prev) => {
                                        if (!prev) return prev;
                                        return {
                                          ...prev,
                                          durationDraft: raw,
                                          durationMinutes:
                                            raw.trim() === ""
                                              ? null
                                              : parsedVal ??
                                                prev.durationMinutes,
                                        };
                                      });
                                    }}
                                    placeholder="Custom (e.g. 25m)"
                                    aria-label="Custom duration"
                                    className="w-full h-9 sm:h-8 pl-2.5 pr-7 rounded-xl border text-xs font-mono outline-none"
                                    style={{
                                      backgroundColor: "var(--bg-surface)",
                                      borderColor: isDraftInvalid
                                        ? "var(--danger)"
                                        : "var(--border-subtle)",
                                      color: "var(--text-primary)",
                                    }}
                                  />
                                  {quickEditSession.durationDraft && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setQuickEditSession((prev) =>
                                          prev
                                            ? {
                                                ...prev,
                                                durationMinutes: null,
                                                durationDraft: "",
                                              }
                                            : prev,
                                        )
                                      }
                                      aria-label="Clear duration"
                                      title="Clear duration"
                                      className="absolute right-1.5 top-1/2 -translate-y-1/2 h-5 w-5 rounded flex items-center justify-center cursor-pointer hover:bg-[var(--bg-surface-subtle)]"
                                      style={{ color: "var(--text-muted)" }}
                                    >
                                      <X className="w-3 h-3" />
                                    </button>
                                  )}
                                </div>
                              </div>

                              {isDraftInvalid ? (
                                <p
                                  className="text-[11px]"
                                  style={{ color: "var(--danger)" }}
                                >
                                  Try formats like 30m, 1h 30m, or 2h (max 24h).
                                </p>
                              ) : capPreview?.usedDurationCap &&
                                capPreview.anchorIso &&
                                formattedEffective ? (
                                <p
                                  className="text-[11px] font-mono tabular-nums"
                                  style={{ color: "var(--text-muted)" }}
                                >
                                  Caps cross-out at{" "}
                                  {formatTime(
                                    capPreview.completedAtIso,
                                    timeFormat,
                                  )}{" "}
                                  ({capPreview.anchorKind}{" "}
                                  {formatTime(capPreview.anchorIso, timeFormat)}{" "}
                                  + {formattedEffective})
                                </p>
                              ) : null}
                            </div>
                          );
                        })()}

                      {/* Actions Section */}
                      <div className="space-y-1.5">
                        <span
                          className="block text-xs font-medium"
                          style={{ color: "var(--text-secondary)" }}
                        >
                          Actions
                        </span>
                        <div
                          className="grid grid-cols-2 gap-1.5 p-1.5 rounded-xl border"
                          style={{
                            backgroundColor: "var(--bg-surface-subtle)",
                            borderColor: "var(--border-subtle)",
                          }}
                        >
                          {isEntryCompleted ? (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  commitQuickEditDraft();
                                  restoreAutofocusItem(quickEditSession.entryId);
                                  quickEditEntryIdRef.current = null;
                                  setQuickEditSession(null);
                                }}
                                className="h-10 sm:h-8 px-2.5 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors hover:opacity-90"
                                style={{
                                  backgroundColor: "var(--bg-surface)",
                                  color: "var(--accent)",
                                  boxShadow: "0 1px 2px rgba(0,0,0,0.05)",
                                }}
                              >
                                <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                                <span>Restore</span>
                              </button>

                              {isCrossedEntry && bucket === "main" && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    commitQuickEditDraft();
                                    moveAutofocusItemToBucket(
                                      quickEditSession.entryId,
                                      "crossed",
                                    );
                                    quickEditEntryIdRef.current = null;
                                    setQuickEditSession(null);
                                  }}
                                  className="h-10 sm:h-8 px-2.5 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors hover:opacity-90"
                                  style={{
                                    backgroundColor: "var(--bg-surface)",
                                    color: "var(--success)",
                                    boxShadow: "0 1px 2px rgba(0,0,0,0.05)",
                                  }}
                                >
                                  <Archive className="w-3.5 h-3.5 shrink-0" />
                                  <span>Send to Crossed</span>
                                </button>
                              )}

                              {isDismissedEntry && bucket === "main" && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    commitQuickEditDraft();
                                    moveAutofocusItemToBucket(
                                      quickEditSession.entryId,
                                      "dismissed",
                                    );
                                    quickEditEntryIdRef.current = null;
                                    setQuickEditSession(null);
                                  }}
                                  className="h-10 sm:h-8 px-2.5 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors hover:opacity-90"
                                  style={{
                                    backgroundColor: "var(--bg-surface)",
                                    color: "var(--text-secondary)",
                                    boxShadow: "0 1px 2px rgba(0,0,0,0.05)",
                                  }}
                                >
                                  <Archive className="w-3.5 h-3.5 shrink-0" />
                                  <span>Send to Dismissed</span>
                                </button>
                              )}

                              {isCrossedEntry && quickEditEntry && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    commitQuickEditDraft();
                                    toggleEntryAchievement(quickEditEntry.id);
                                  }}
                                  className="h-10 sm:h-8 px-2.5 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors hover:opacity-90"
                                  style={{
                                    backgroundColor: "var(--bg-surface)",
                                    color: quickEditEntry.isAchievement
                                      ? "var(--warning)"
                                      : "var(--text-primary)",
                                    boxShadow: "0 1px 2px rgba(0,0,0,0.05)",
                                  }}
                                >
                                  <Trophy
                                    className="w-3.5 h-3.5 shrink-0"
                                    style={{ color: "var(--warning)" }}
                                  />
                                  <span className="truncate">
                                    {quickEditEntry.isAchievement
                                      ? "Unmark Star"
                                      : "Achievement"}
                                  </span>
                                </button>
                              )}

                              {quickEditEntry?.autofocusPromotedTarget && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const target =
                                      quickEditEntry.autofocusPromotedTarget!;
                                    quickEditEntryIdRef.current = null;
                                    setQuickEditSession(null);
                                    handleJumpToTarget(target);
                                  }}
                                  className="h-10 sm:h-8 px-2.5 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors hover:opacity-90"
                                  style={{
                                    backgroundColor: "var(--bg-surface)",
                                    color: "var(--text-primary)",
                                    boxShadow: "0 1px 2px rgba(0,0,0,0.05)",
                                  }}
                                >
                                  <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                                  <span>Jump to Target</span>
                                </button>
                              )}
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  commitQuickEditDraft();
                                  completeAutofocusItem(
                                    quickEditSession.entryId,
                                  );
                                  quickEditEntryIdRef.current = null;
                                  setQuickEditSession(null);
                                }}
                                className="h-10 sm:h-8 px-2.5 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors hover:opacity-90"
                                style={{
                                  backgroundColor: "var(--bg-surface)",
                                  color: "var(--success)",
                                  boxShadow: "0 1px 2px rgba(0,0,0,0.05)",
                                }}
                              >
                                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                <span>Cross Out</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  commitQuickEditDraft();
                                  dismissAutofocusItem(
                                    quickEditSession.entryId,
                                  );
                                  quickEditEntryIdRef.current = null;
                                  setQuickEditSession(null);
                                }}
                                className="h-10 sm:h-8 px-2.5 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors hover:opacity-90"
                                style={{
                                  backgroundColor: "var(--bg-surface)",
                                  color: "var(--text-secondary)",
                                  boxShadow: "0 1px 2px rgba(0,0,0,0.05)",
                                }}
                                title="Drop without logging to Timeline"
                              >
                                <CircleSlash className="w-3.5 h-3.5 shrink-0" />
                                <span>Dismiss</span>
                              </button>

                              {canReenter && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const targetId = quickEditSession.entryId;
                                    commitQuickEditDraft();
                                    quickEditEntryIdRef.current = null;
                                    setQuickEditSession(null);
                                    openReentryPrompt(targetId);
                                  }}
                                  className="h-10 sm:h-8 px-2.5 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors hover:opacity-90"
                                  style={{
                                    backgroundColor: "var(--bg-surface)",
                                    color: "var(--accent)",
                                    boxShadow: "0 1px 2px rgba(0,0,0,0.05)",
                                  }}
                                >
                                  <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                                  <span>Re-enter</span>
                                </button>
                              )}

                              {canSchedule && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const updated = commitQuickEditDraft();
                                    quickEditEntryIdRef.current = null;
                                    setQuickEditSession(null);
                                    if (updated) setScheduleModalEntry(updated);
                                  }}
                                  className="h-10 sm:h-8 px-2.5 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors hover:opacity-90"
                                  style={{
                                    backgroundColor: "var(--bg-surface)",
                                    color: quickEditEntry?.scheduledAt
                                      ? "var(--accent)"
                                      : "var(--text-primary)",
                                    boxShadow: "0 1px 2px rgba(0,0,0,0.05)",
                                  }}
                                >
                                  <Calendar className="w-3.5 h-3.5 shrink-0" />
                                  <span>Schedule</span>
                                </button>
                              )}
                            </>
                          )}

                          {quickEditEntry &&
                            canAbsorbIntoAutofocusTask({
                              source: quickEditEntry.source,
                              completed: isEntryCompleted,
                              autofocusType: editType,
                            }) && (
                              <button
                                type="button"
                                onClick={() => {
                                  const targetId = quickEditSession.entryId;
                                  commitQuickEditDraft();
                                  quickEditEntryIdRef.current = null;
                                  setQuickEditSession(null);
                                  setNestModal({ sourceIds: [targetId] });
                                }}
                                className="h-10 sm:h-8 px-2.5 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors hover:opacity-90"
                                style={{
                                  backgroundColor: "var(--bg-surface)",
                                  color: "var(--text-primary)",
                                  boxShadow: "0 1px 2px rgba(0,0,0,0.05)",
                                }}
                                title="Absorb this item into another task's checklist"
                              >
                                <CornerDownRight className="w-3.5 h-3.5 shrink-0" />
                                <span>Nest into task…</span>
                              </button>
                            )}

                          {onOpenTimestamps && (
                            <button
                              type="button"
                              onClick={() => {
                                commitQuickEditDraft();
                                onOpenTimestamps(
                                  quickEditSession.entryId,
                                  isEntryCompleted
                                    ? "completed"
                                    : quickEditEntry?.scheduledAt
                                      ? "scheduled"
                                      : "date",
                                );
                              }}
                              className="h-10 sm:h-8 px-2.5 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors hover:opacity-90"
                              style={{
                                backgroundColor: "var(--bg-surface)",
                                color: "var(--text-primary)",
                                boxShadow: "0 1px 2px rgba(0,0,0,0.05)",
                              }}
                              title="Edit date, created, scheduled, and completed timestamps"
                            >
                              <Clock className="w-3.5 h-3.5 shrink-0" />
                              <span>Timestamps</span>
                            </button>
                          )}

                          {quickEditLogsCount > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                const targetId = quickEditSession.entryId;
                                commitQuickEditDraft();
                                quickEditEntryIdRef.current = null;
                                setQuickEditSession(null);
                                setLogsModal({
                                  entryId: targetId,
                                  mode: "history",
                                });
                              }}
                              className="h-10 sm:h-8 px-2.5 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors hover:opacity-90"
                              style={{
                                backgroundColor: "var(--bg-surface)",
                                color: "var(--accent)",
                                boxShadow: "0 1px 2px rgba(0,0,0,0.05)",
                              }}
                            >
                              <History className="w-3.5 h-3.5 shrink-0" />
                              <span>Logs ({quickEditLogsCount})</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Sticky Footer: Delete on far left, Cancel & Save Changes on right */}
                <div
                  className="px-5 py-3 border-t flex items-center justify-between gap-2 shrink-0 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] sm:pb-3"
                  style={{
                    backgroundColor: "var(--bg-elevated)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <button
                    type="button"
                    onClick={() => {
                      const targetId = quickEditSession.entryId;
                      const targetEntry = quickEditEntry;
                      quickEditEntryIdRef.current = null;
                      setQuickEditSession(null);
                      if (targetEntry) {
                        requestDeleteSingleEntry(targetEntry);
                      } else {
                        deleteAutofocusItemWithUndo(targetId);
                      }
                    }}
                    className="h-10 sm:h-9 px-3 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer hover:bg-[var(--bg-surface-subtle)] shrink-0"
                    style={{
                      borderColor: "var(--border-subtle)",
                      color: "var(--danger)",
                    }}
                    title="Delete item"
                  >
                    <Trash2 className="w-3.5 h-3.5 shrink-0" />
                    <span>Delete</span>
                  </button>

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
              </form>
            </div>
          );
        })()}

      {/* Custom Autofocus Context Menu (Desktop Popover + Mobile Long-Press Sheet) */}
      <FocusAutofocusContextMenu
        state={afContextMenu}
        onClose={() => setAfContextMenu(null)}
        onOpenDetail={onOpenDetail}
        onOpenLogsHistory={(entry) =>
          setLogsModal({ entryId: entry.id, mode: "history" })
        }
        onEnterSelectMode={(entry) => {
          setSelectionMode(true);
          setSelectedIds(new Set([entry.id]));
        }}
        onOpenSchedule={(entry) => setScheduleModalEntry(entry)}
        onStartReentry={openReentryPrompt}
        onStartNest={(entry) => setNestModal({ sourceIds: [entry.id] })}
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
            restoreAutofocusItem(entry.id);
          }
        }}
        onSendToCrossedBucket={(entry) => {
          moveAutofocusItemToBucket(entry.id, "crossed");
        }}
        onSendToDismissedBucket={(entry) => {
          moveAutofocusItemToBucket(entry.id, "dismissed");
        }}
        onToggleAchievement={(entry) => {
          toggleEntryAchievement(entry.id);
        }}
        onSendToTop={(entry) => handleSendPositionRequest(entry, "top")}
        onSendToBottom={(entry) => handleSendPositionRequest(entry, "bottom")}
        onRequestDelete={requestDeleteSingleEntry}
      />

      {/* Centered Schedule Modal with Date & Time Controls */}
      <FocusAutofocusScheduleModal
        entry={scheduleModalEntry}
        bulkEntries={bulkScheduleEntries}
        timeFormat={timeFormat}
        onClose={() => {
          setScheduleModalEntry(null);
          setBulkScheduleEntries(null);
        }}
        onSaveSchedule={(targetEntry, patch) => {
          updateEntry(targetEntry.id, { ...patch, scheduledAllDay: false });
        }}
        onSaveBulkSchedule={(entries, patch) => {
          bulkScheduleAutofocusItems(
            entries.map((e) => e.id),
            patch,
          );
          clearSelection();
        }}
      />

      {/* Mobile Quick Planner Bottom Sheet */}
      <FocusAutofocusPlannerMobileSheet
        open={effectiveMobilePlannerOpen}
        onClose={closeEffectiveMobilePlanner}
        entries={workspace.entries}
        timeFormat={timeFormat}
        onCommitSchedule={(entryId, dateKey, timeMinutes, durationMinutes) => {
          if (timeMinutes === null) {
            updateEntry(entryId, {
              scheduledAt: makeAllDayDateIso(dateKey),
              scheduledAllDay: true,
              endAt: null,
            });
            pushToast?.(
              `Scheduled for ${formatPlannerDayHeading(dateKey)} (All Day | Anytime)`,
              "success",
            );
          } else {
            updateEntry(entryId, {
              scheduledAt: makeLocalDateTimeIso(dateKey, timeMinutes),
              scheduledAllDay: false,
              durationMinutes: durationMinutes ?? null,
              endAt: durationMinutes
                ? makeLocalDateTimeIso(
                    dateKey,
                    Math.min(
                      PLANNER_TOTAL_MINUTES - 1,
                      timeMinutes + durationMinutes,
                    ),
                  )
                : null,
            });
            pushToast?.(
              `Scheduled for ${formatPlannerDayHeading(dateKey)} at ${formatMinutesLabel(timeMinutes, timeFormat)}`,
              "success",
            );
          }
        }}
      />

      {/* Dismiss Page Confirmation Dialog (Centered Modal Desktop / Sheet Mobile) */}
      {dismissPageModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Confirm dismiss page"
        >
          <div
            className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
            onClick={() => setDismissPageModalOpen(false)}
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
                  {selectedPage === "all"
                    ? "Dismiss all visible open items?"
                    : `Dismiss Page ${selectedPage}?`}
                </h3>
                <p
                  className="text-xs mt-1 leading-relaxed"
                  style={{ color: "var(--text-secondary)" }}
                >
                  This will mark{" "}
                  <span className="font-semibold">
                    {visibleOpenItemsOnPage.length}{" "}
                    {visibleOpenItemsOnPage.length === 1 ? "item" : "items"}
                  </span>{" "}
                  as dismissed quietly without logging them to your Timeline. You
                  can restore any item later.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDismissPageModalOpen(false)}
                className="h-9 w-9 sm:h-7 sm:w-7 flex items-center justify-center rounded-lg cursor-pointer shrink-0"
                style={{ color: "var(--text-muted)" }}
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setDismissPageModalOpen(false)}
                className="h-10 sm:h-9 px-3.5 rounded-xl border text-xs font-medium cursor-pointer hover:bg-[var(--bg-surface-subtle)]"
                style={{
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-secondary)",
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  dismissAutofocusPage(
                    visibleOpenItemsOnPage.map((i) => i.id),
                  );
                  setDismissPageModalOpen(false);
                }}
                className="h-10 sm:h-9 px-4 rounded-xl text-xs font-semibold cursor-pointer"
                style={{
                  backgroundColor: "var(--warning)",
                  color: "#fff",
                }}
              >
                Dismiss {visibleOpenItemsOnPage.length} Open
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Multi-page Send-to-Top / Send-to-Bottom Dialog */}
      {sendPositionDialog && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={
            sendPositionDialog.direction === "top"
              ? "Send to top"
              : "Send to bottom"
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
                  {sendPositionDialog.entries.length === 1
                    ? sendPositionDialog.entries[0].title
                    : `${sendPositionDialog.entries.length} selected items`}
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
                  const destination = {
                    kind:
                      sendPositionDialog.direction === "top"
                        ? ("page-top" as const)
                        : ("page-bottom" as const),
                    pageNumber: sendPositionDialog.currentPageNumber,
                  };
                  if (sendPositionDialog.entries.length === 1) {
                    moveAutofocusItemToTarget(
                      sendPositionDialog.entries[0].id,
                      destination,
                      filteredIds,
                    );
                  } else {
                    bulkMoveAutofocusItemsToTarget(
                      sendPositionDialog.entries.map((e) => e.id),
                      destination,
                      filteredIds,
                    );
                    clearSelection();
                  }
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
                  const destination = {
                    kind:
                      sendPositionDialog.direction === "top"
                        ? ("list-top" as const)
                        : ("list-bottom" as const),
                  };
                  if (sendPositionDialog.entries.length === 1) {
                    moveAutofocusItemToTarget(
                      sendPositionDialog.entries[0].id,
                      destination,
                      filteredIds,
                    );
                  } else {
                    bulkMoveAutofocusItemsToTarget(
                      sendPositionDialog.entries.map((e) => e.id),
                      destination,
                      filteredIds,
                    );
                    clearSelection();
                  }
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
                      : `Bottom of entire list (Page ${totalPages})`}
                  </div>
                  <div
                    className="text-[11px]"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {sendPositionDialog.direction === "top"
                      ? "Move to the very start of the list"
                      : "Move to the very end of the list"}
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

      {/* Unified Session History / Re-enter & Log Modal (Desktop Modal / Mobile Sheet) */}
      <FocusAutofocusLogsModal
        state={logsModal}
        entry={
          logsModal
            ? workspace.entries.find((e) => e.id === logsModal.entryId) ?? null
            : null
        }
        timeFormat={timeFormat}
        onClose={() => setLogsModal(null)}
        onSwitchMode={(mode) =>
          setLogsModal((prev) => (prev ? { ...prev, mode } : prev))
        }
        onReenterAndLog={handleReenterAndLog}
        onDoneInstead={(entryId, logText) => {
          completeAutofocusItem(entryId, logText);
        }}
        onAddLogNote={addAutofocusLogNote}
        onUpdateLog={updateAutofocusLog}
        onDeleteLog={deleteAutofocusLog}
      />

      {/* Timeline-aware Single & Bulk Delete Confirmation Modal / Mobile Sheet */}
      <FocusAutofocusDeleteModal
        state={deletePrompt}
        onClose={() => setDeletePrompt(null)}
        onDeleteBoth={(entries) => {
          if (deletePrompt?.isBulk) {
            bulkDeleteAutofocusItems(entries.map((e) => e.id));
            clearSelection();
          } else if (entries[0]) {
            deleteAutofocusItemWithUndo(entries[0].id);
          }
        }}
        onKeepOnTimeline={(entries) => {
          if (deletePrompt?.isBulk) {
            bulkDeleteAutofocusItems(
              entries.map((e) => e.id),
              { keepOnTimeline: true },
            );
            clearSelection();
          } else if (entries[0]) {
            deleteAutofocusItemWithUndo(entries[0].id, {
              keepOnTimeline: true,
            });
          }
        }}
      />

      <FocusAutofocusNestModal
        state={nestModal}
        entries={workspace.entries}
        onClose={() => setNestModal(null)}
        onSelectTarget={(sourceIds, targetId) => {
          nestAutofocusItemsIntoTask(sourceIds, targetId);
          clearSelection();
        }}
      />

      {bulkDockContainer && bulkDockMarkup
        ? createPortal(bulkDockMarkup, bulkDockContainer)
        : null}
    </div>
  );
};
