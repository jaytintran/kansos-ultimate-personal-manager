import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Check,
  ChevronDown,
  Layers,
  ListChecks,
  RotateCcw,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { areTimelineParserRulesCustomized } from "../../lib/completionParserRules";
import {
  TIMELINE_DISPLAY_MODES,
  TIMELINE_HABIT_DISPLAY_MODES,
} from "../../lib/timelineDisplayModes";
import type {
  LogTimestampMode,
  TimelineChecklistDisplayMode,
  TimelineContentLength,
  TimelineDisplayMode,
  TimelineHabitDisplayMode,
  TimelineParserRules,
} from "../../types";
import { BACK_PRIORITY, useBackHandler } from "../../utils/androidBackNav";
import {
  DEFAULT_TIMELINE_LOCAL_PREFS,
  type TimelineLocalPrefs,
} from "../../utils/timelineLocalPrefs";
import { ParserRulesPanel } from "../ParserRulesPanel";
import {
  TextSizeSegmentedControl,
  type RowTextSize,
} from "../ui/TextSizeSegmentedControl";

interface TimelineDisplayMenuProps {
  open: boolean;
  onToggleOpen: () => void;
  onClose: () => void;
  displayMode: TimelineDisplayMode;
  textSize: RowTextSize;
  contentLength: TimelineContentLength;
  habitDisplayMode: TimelineHabitDisplayMode;
  showTaskChecklist: boolean;
  checklistDisplayMode: TimelineChecklistDisplayMode;
  showChecklistBadge: boolean;
  displayModeIcons: Record<
    TimelineDisplayMode,
    React.ComponentType<{ className?: string; style?: React.CSSProperties }>
  >;
  onUpdatePrefs: (patch: Partial<TimelineLocalPrefs>) => void;
  parserRules: TimelineParserRules;
  onUpdateParserRules: (patch: Partial<TimelineParserRules>) => void;
  onResetParserRules: () => void;
  logTimestampMode: LogTimestampMode;
  onUpdateLogTimestampMode: (mode: LogTimestampMode) => void;
}

const CONTENT_LENGTH_OPTIONS: { id: TimelineContentLength; label: string }[] = [
  { id: "hidden", label: "Hide" },
  { id: "2", label: "2" },
  { id: "4", label: "4" },
  { id: "6", label: "6" },
  { id: "8", label: "8" },
  { id: "full", label: "Full" },
];

const CHECKLIST_MODE_OPTIONS: {
  id: TimelineChecklistDisplayMode;
  label: string;
}[] = [
  { id: "capped", label: "Capped" },
  { id: "expanded", label: "All" },
  { id: "badge", label: "Badge" },
];

export const TimelineDisplayMenu: React.FC<TimelineDisplayMenuProps> = ({
  open,
  onToggleOpen,
  onClose,
  displayMode,
  textSize,
  contentLength,
  habitDisplayMode,
  showTaskChecklist,
  checklistDisplayMode,
  showChecklistBadge,
  displayModeIcons,
  onUpdatePrefs,
  parserRules,
  onUpdateParserRules,
  onResetParserRules,
  logTimestampMode,
  onUpdateLogTimestampMode,
}) => {
  const [activeTab, setActiveTab] = useState<"display" | "controls">("display");
  const [habitsExpanded, setHabitsExpanded] = useState(false);
  const anchorRef = useRef<HTMLDivElement | null>(null);
  const mobileSheetRef = useRef<HTMLDivElement | null>(null);

  useBackHandler(open, BACK_PRIORITY.POPOVER, onClose);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (ev: PointerEvent) => {
      const target = ev.target as Node | null;
      if (!target) return;
      if (anchorRef.current?.contains(target)) return;
      if (mobileSheetRef.current?.contains(target)) return;
      onClose();
    };
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose]);

  const isDisplayCustomized =
    displayMode !== DEFAULT_TIMELINE_LOCAL_PREFS.displayMode ||
    textSize !== DEFAULT_TIMELINE_LOCAL_PREFS.textSize ||
    contentLength !== DEFAULT_TIMELINE_LOCAL_PREFS.contentLength ||
    habitDisplayMode !== DEFAULT_TIMELINE_LOCAL_PREFS.habitDisplayMode ||
    showTaskChecklist !== DEFAULT_TIMELINE_LOCAL_PREFS.showTaskChecklist ||
    checklistDisplayMode !==
      DEFAULT_TIMELINE_LOCAL_PREFS.checklistDisplayMode ||
    showChecklistBadge !== DEFAULT_TIMELINE_LOCAL_PREFS.showChecklistBadge;
  const isControlsCustomized =
    areTimelineParserRulesCustomized(parserRules) ||
    logTimestampMode !== "created-only";
  const isCustomized = isDisplayCustomized || isControlsCustomized;

  const activeHabitMode =
    TIMELINE_HABIT_DISPLAY_MODES.find((m) => m.id === habitDisplayMode) ??
    TIMELINE_HABIT_DISPLAY_MODES[0];

  const handleReset = () => {
    onUpdatePrefs({ ...DEFAULT_TIMELINE_LOCAL_PREFS });
  };

  const renderTabSwitcher = () => (
    <div
      role="tablist"
      aria-label="Timeline display and controls tabs"
      className="grid grid-cols-2 p-0.5 rounded-lg border"
      style={{
        backgroundColor: "var(--bg-surface-subtle)",
        borderColor: "var(--border-subtle)",
      }}
    >
      {(
        [
          { id: "display", label: "Display" },
          { id: "controls", label: "Controls" },
        ] as const
      ).map((tab) => {
        const active = activeTab === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => setActiveTab(tab.id)}
            className="h-7 rounded-md text-xs whitespace-nowrap transition-colors cursor-pointer"
            style={{
              backgroundColor: active ? "var(--bg-elevated)" : "transparent",
              color: active ? "var(--text-primary)" : "var(--text-muted)",
              fontWeight: active ? 600 : 500,
              boxShadow: active ? "0 1px 2px rgba(0,0,0,0.08)" : "none",
            }}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );

  const renderControlsBody = () => (
    <div className="space-y-3">
      {/* Log Entry Timestamps (synced via workspace.settings) */}
      <div
        className="rounded-xl border p-2.5 space-y-2"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div
              className="text-[11px] font-semibold"
              style={{ color: "var(--text-primary)" }}
            >
              Log Entry Timestamps
            </div>
            <div
              className="text-[10px] leading-snug"
              style={{ color: "var(--text-muted)" }}
            >
              Track Created only, or also allow Scheduled &amp; Completed on
              Logs.
            </div>
          </div>
          <span
            className="text-[10px] font-mono shrink-0"
            style={{ color: "var(--text-muted)" }}
          >
            Synced
          </span>
        </div>
        <div
          className="grid grid-cols-2 p-0.5 rounded-lg border"
          style={{
            backgroundColor: "var(--bg-surface-subtle)",
            borderColor: "var(--border-subtle)",
          }}
          role="radiogroup"
          aria-label="Log entry timestamps mode"
        >
          {(
            [
              { id: "created-only", label: "Created only" },
              { id: "full", label: "Full" },
            ] as const
          ).map((opt) => {
            const active = logTimestampMode === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => onUpdateLogTimestampMode(opt.id)}
                className="h-7 rounded-md text-[11px] whitespace-nowrap transition-colors cursor-pointer"
                style={{
                  backgroundColor: active
                    ? "var(--bg-elevated)"
                    : "transparent",
                  color: active ? "var(--text-primary)" : "var(--text-muted)",
                  fontWeight: active ? 600 : 500,
                  boxShadow: active ? "0 1px 2px rgba(0,0,0,0.08)" : "none",
                }}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Synced Parser & Completion Rules */}
      <ParserRulesPanel
        scope="timeline"
        rules={parserRules}
        onChange={onUpdateParserRules}
        onReset={onResetParserRules}
        compact
      />
    </div>
  );

  const renderMenuBody = () => (
    <div className="space-y-3">
      {/* Header + Reset */}
      <div className="flex items-center justify-between px-1">
        <span
          className="text-[10px] font-mono uppercase tracking-wider"
          style={{ color: "var(--text-muted)" }}
        >
          Timeline Layout · Local
        </span>
        <button
          type="button"
          onClick={handleReset}
          disabled={!isDisplayCustomized}
          className="inline-flex items-center gap-1 text-[11px] font-medium px-1.5 py-0.5 rounded-md hover:bg-[var(--bg-surface-subtle)] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
          style={{ color: "var(--text-muted)" }}
          title="Reset Timeline display settings"
        >
          <RotateCcw className="w-3 h-3" />
          <span>Reset</span>
        </button>
      </div>

      {/* Text Size + Content Preview Card */}
      <div
        className="rounded-xl border divide-y overflow-hidden"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div
          className="p-2.5 space-y-1.5"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div
            className="text-[11px] font-medium"
            style={{ color: "var(--text-secondary)" }}
          >
            Text Size
          </div>
          <TextSizeSegmentedControl
            value={textSize}
            ariaLabel="Timeline text size"
            onChange={(nextSize) => onUpdatePrefs({ textSize: nextSize })}
          />
        </div>

        <div
          className="p-2.5 space-y-1.5"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div className="flex items-center justify-between">
            <span
              className="text-[11px] font-medium"
              style={{ color: "var(--text-secondary)" }}
            >
              Content Preview
            </span>
            <span
              className="text-[10px] font-mono"
              style={{ color: "var(--text-muted)" }}
            >
              {contentLength === "hidden"
                ? "Hidden"
                : contentLength === "full"
                  ? "Full"
                  : `${contentLength} lines`}
            </span>
          </div>
          <div
            className="grid grid-cols-6 p-0.5 rounded-lg border"
            style={{
              backgroundColor: "var(--bg-surface-subtle)",
              borderColor: "var(--border-subtle)",
            }}
            role="radiogroup"
            aria-label="Content preview lines"
          >
            {CONTENT_LENGTH_OPTIONS.map((opt) => {
              const active = contentLength === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => onUpdatePrefs({ contentLength: opt.id })}
                  className="h-7 px-1 rounded-md text-[11px] whitespace-nowrap transition-colors cursor-pointer"
                  style={{
                    backgroundColor: active
                      ? "var(--bg-elevated)"
                      : "transparent",
                    color: active ? "var(--text-primary)" : "var(--text-muted)",
                    fontWeight: active ? 600 : 500,
                    boxShadow: active ? "0 1px 2px rgba(0,0,0,0.08)" : "none",
                  }}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Task Checklist Inline Controls */}
        <div
          className="p-2.5 space-y-2"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <button
            type="button"
            role="switch"
            aria-checked={showTaskChecklist}
            onClick={() =>
              onUpdatePrefs({ showTaskChecklist: !showTaskChecklist })
            }
            className="w-full flex items-center justify-between gap-2 text-left cursor-pointer"
          >
            <span className="inline-flex items-center gap-1.5 min-w-0">
              <ListChecks
                className="w-3.5 h-3.5 shrink-0"
                style={{ color: "var(--accent)" }}
              />
              <span
                className="text-[11px] font-medium"
                style={{ color: "var(--text-secondary)" }}
              >
                Task Checklist
              </span>
            </span>
            <span
              className="relative inline-flex h-[18px] w-8 shrink-0 items-center rounded-full transition-colors"
              style={{
                backgroundColor: showTaskChecklist
                  ? "var(--accent)"
                  : "var(--border-strong)",
              }}
              aria-hidden="true"
            >
              <span
                className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow transition-transform ${
                  showTaskChecklist ? "translate-x-[15px]" : "translate-x-[2px]"
                }`}
              />
            </span>
          </button>

          {showTaskChecklist && (
            <>
              <div
                className="grid grid-cols-3 p-0.5 rounded-lg border"
                style={{
                  backgroundColor: "var(--bg-surface-subtle)",
                  borderColor: "var(--border-subtle)",
                }}
                role="radiogroup"
                aria-label="Timeline task checklist display mode"
              >
                {CHECKLIST_MODE_OPTIONS.map((opt) => {
                  const active = checklistDisplayMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() =>
                        onUpdatePrefs({ checklistDisplayMode: opt.id })
                      }
                      className="h-7 px-1 rounded-md text-[11px] whitespace-nowrap transition-colors cursor-pointer"
                      style={{
                        backgroundColor: active
                          ? "var(--bg-elevated)"
                          : "transparent",
                        color: active
                          ? "var(--text-primary)"
                          : "var(--text-muted)",
                        fontWeight: active ? 600 : 500,
                        boxShadow: active
                          ? "0 1px 2px rgba(0,0,0,0.08)"
                          : "none",
                      }}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={showChecklistBadge}
                onClick={() =>
                  onUpdatePrefs({ showChecklistBadge: !showChecklistBadge })
                }
                className="w-full flex items-center justify-between gap-2 text-left cursor-pointer pt-0.5"
              >
                <span
                  className="text-[11px]"
                  style={{ color: "var(--text-muted)" }}
                >
                  Show Progress Badge
                </span>
                <span
                  className="relative inline-flex h-[18px] w-8 shrink-0 items-center rounded-full transition-colors"
                  style={{
                    backgroundColor: showChecklistBadge
                      ? "var(--accent)"
                      : "var(--border-strong)",
                  }}
                  aria-hidden="true"
                >
                  <span
                    className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow transition-transform ${
                      showChecklistBadge
                        ? "translate-x-[15px]"
                        : "translate-x-[2px]"
                    }`}
                  />
                </span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Display Modes Card */}
      <div className="space-y-1.5">
        <div
          className="px-1 text-[10px] font-mono uppercase tracking-wider"
          style={{ color: "var(--text-muted)" }}
        >
          Display Mode
        </div>
        <div
          role="listbox"
          aria-label="Timeline display modes"
          className="grid grid-cols-2 gap-1.5"
        >
          {TIMELINE_DISPLAY_MODES.map((opt) => {
            const Icon = displayModeIcons[opt.id] || Layers;
            const selected = opt.id === displayMode;
            return (
              <button
                key={opt.id}
                type="button"
                role="option"
                aria-selected={selected}
                onClick={() => onUpdatePrefs({ displayMode: opt.id })}
                className="flex items-start justify-between gap-1.5 px-2.5 py-2 rounded-xl border text-left transition-colors cursor-pointer hover:bg-[var(--bg-surface-subtle)]"
                style={{
                  backgroundColor: selected
                    ? "var(--accent-soft)"
                    : "var(--bg-surface)",
                  borderColor: selected
                    ? "var(--accent)"
                    : "var(--border-subtle)",
                  color: selected ? "var(--accent)" : "var(--text-primary)",
                }}
              >
                <span className="inline-flex items-start gap-1.5 min-w-0">
                  <Icon className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span className="min-w-0">
                    <span className="block text-xs font-medium leading-tight truncate">
                      {opt.label}
                    </span>
                    <span
                      className="block text-[10px] leading-tight truncate opacity-75 mt-0.5"
                      style={{
                        color: selected ? "var(--accent)" : "var(--text-muted)",
                      }}
                    >
                      {opt.description}
                    </span>
                  </span>
                </span>
                {selected && (
                  <Check className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Expandable Habits Strip Mode */}
      <div
        className="rounded-xl border overflow-hidden"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <button
          type="button"
          aria-expanded={habitsExpanded}
          onClick={() => setHabitsExpanded((v) => !v)}
          className="w-full min-h-[42px] sm:min-h-[36px] px-3 flex items-center justify-between gap-2 text-xs font-semibold cursor-pointer hover:bg-[var(--bg-surface-subtle)] transition-colors"
          style={{ color: "var(--text-primary)" }}
        >
          <span>Habits Strip</span>
          <span className="inline-flex items-center gap-1.5 shrink-0">
            <span
              className="px-1.5 py-0.5 rounded-md font-mono text-[10px] font-medium"
              style={{
                backgroundColor: "var(--bg-surface-subtle)",
                color: "var(--text-muted)",
              }}
            >
              {activeHabitMode.label}
            </span>
            <ChevronDown
              className={`w-3.5 h-3.5 transition-transform duration-150 ${
                habitsExpanded ? "rotate-180" : ""
              }`}
              style={{ color: "var(--text-muted)" }}
            />
          </span>
        </button>

        {habitsExpanded && (
          <div
            className="border-t p-1.5 space-y-0.5"
            style={{ borderColor: "var(--border-subtle)" }}
            role="listbox"
            aria-label="Timeline habit strip display modes"
          >
            {TIMELINE_HABIT_DISPLAY_MODES.map((opt) => {
              const selected = opt.id === habitDisplayMode;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  onClick={() => onUpdatePrefs({ habitDisplayMode: opt.id })}
                  className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-left transition-colors cursor-pointer hover:bg-[var(--bg-surface-subtle)]"
                  style={{
                    backgroundColor: selected
                      ? "var(--accent-soft)"
                      : "transparent",
                    color: selected ? "var(--accent)" : "var(--text-primary)",
                  }}
                >
                  <span className="min-w-0">
                    <span className="block text-xs font-medium leading-tight truncate">
                      {opt.label}
                    </span>
                    <span
                      className="block text-[10px] leading-tight truncate opacity-75"
                      style={{
                        color: selected ? "var(--accent)" : "var(--text-muted)",
                      }}
                    >
                      {opt.description}
                    </span>
                  </span>
                  {selected && <Check className="w-3.5 h-3.5 shrink-0" />}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div ref={anchorRef} className="relative shrink-0">
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label="Timeline display and controls"
        onClick={onToggleOpen}
        className="h-9 sm:h-8 px-2.5 rounded-xl sm:rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
        style={{
          backgroundColor: open
            ? "var(--bg-elevated)"
            : isCustomized
              ? "var(--accent-soft)"
              : "var(--bg-surface)",
          borderColor:
            open || isCustomized ? "var(--accent)" : "var(--border-subtle)",
          color:
            open || isCustomized ? "var(--accent)" : "var(--text-primary)",
        }}
      >
        <SlidersHorizontal
          className="w-3.5 h-3.5 shrink-0"
          style={{ color: "var(--accent)" }}
        />
        <span>D/C</span>
        <ChevronDown
          className={`hidden sm:inline w-3.5 h-3.5 transition-transform duration-150 ${
            open ? "rotate-180" : ""
          }`}
          style={{
            color: open || isCustomized ? "var(--accent)" : "var(--text-muted)",
          }}
        />
      </button>

      {/* Desktop Floating Popover */}
      {open && (
        <div
          role="dialog"
          aria-label="Timeline display and controls"
          className="hidden sm:flex flex-col absolute right-0 top-full mt-1.5 w-[356px] max-h-[min(80vh,680px)] rounded-xl border overflow-hidden z-40 animate-in fade-in zoom-in-95 duration-150"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-strong)",
            boxShadow: "var(--shadow-popover)",
          }}
        >
          <div
            className="px-3 py-2.5 border-b shrink-0 space-y-2"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <div className="flex items-center justify-between">
              <span
                className="text-xs font-semibold inline-flex items-center gap-1.5"
                style={{ color: "var(--text-primary)" }}
              >
                <SlidersHorizontal
                  className="w-3.5 h-3.5"
                  style={{ color: "var(--accent)" }}
                />
                <span>D/C</span>
              </span>
              <span
                className="text-[10px] font-mono"
                style={{ color: "var(--text-muted)" }}
              >
                Display &amp; Controls
              </span>
            </div>
            {renderTabSwitcher()}
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto p-2.5">
            {activeTab === "display" ? renderMenuBody() : renderControlsBody()}
          </div>
        </div>
      )}

      {/* Mobile Bottom Sheet (Portaled out of sticky header) */}
      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div className="sm:hidden fixed inset-0 z-[70] flex flex-col justify-end">
            <div
              className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
              aria-hidden="true"
              onClick={onClose}
            />
            <div
              ref={mobileSheetRef}
              role="dialog"
              aria-modal="true"
              aria-label="Timeline display and controls"
              className="relative z-10 w-full max-h-[85dvh] rounded-t-2xl border-t flex flex-col overflow-hidden animate-in slide-in-from-bottom duration-200"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-strong)",
                boxShadow: "0 -12px 36px rgba(0,0,0,0.28)",
              }}
            >
              {/* Drag handle */}
              <div className="flex justify-center pt-2 pb-1 shrink-0">
                <span
                  className="h-1 w-9 rounded-full"
                  style={{ backgroundColor: "var(--border-strong)" }}
                  aria-hidden="true"
                />
              </div>

              {/* Header */}
              <div
                className="px-4 pb-2.5 border-b shrink-0 space-y-2.5"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <SlidersHorizontal
                      className="w-4 h-4 shrink-0"
                      style={{ color: "var(--accent)" }}
                    />
                    <h3
                      className="text-sm font-semibold truncate"
                      style={{ color: "var(--text-primary)" }}
                    >
                      D/C · Display &amp; Controls
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={onClose}
                    className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-[var(--bg-surface-subtle)] cursor-pointer shrink-0"
                    style={{ color: "var(--text-muted)" }}
                    aria-label="Close"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                {renderTabSwitcher()}
              </div>

              {/* Scrollable Sheet Body */}
              <div className="flex-1 min-h-0 overflow-y-auto px-4 py-3 pb-[calc(1rem+env(safe-area-inset-bottom,0px))]">
                {activeTab === "display"
                  ? renderMenuBody()
                  : renderControlsBody()}
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
};
