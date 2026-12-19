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
import {
  TIMELINE_DISPLAY_MODES,
  TIMELINE_HABIT_DISPLAY_MODES,
} from "../../lib/timelineDisplayModes";
import type {
  TimelineChecklistDisplayMode,
  TimelineContentLength,
  TimelineDisplayMode,
  TimelineHabitDisplayMode,
} from "../../types";
import { BACK_PRIORITY, useBackHandler } from "../../utils/androidBackNav";
import {
  DEFAULT_TIMELINE_LOCAL_PREFS,
  type TimelineLocalPrefs,
} from "../../utils/timelineLocalPrefs";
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
}) => {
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

  const isCustomized =
    displayMode !== DEFAULT_TIMELINE_LOCAL_PREFS.displayMode ||
    textSize !== DEFAULT_TIMELINE_LOCAL_PREFS.textSize ||
    contentLength !== DEFAULT_TIMELINE_LOCAL_PREFS.contentLength ||
    habitDisplayMode !== DEFAULT_TIMELINE_LOCAL_PREFS.habitDisplayMode ||
    showTaskChecklist !== DEFAULT_TIMELINE_LOCAL_PREFS.showTaskChecklist ||
    checklistDisplayMode !==
      DEFAULT_TIMELINE_LOCAL_PREFS.checklistDisplayMode ||
    showChecklistBadge !== DEFAULT_TIMELINE_LOCAL_PREFS.showChecklistBadge;

  const activeHabitMode =
    TIMELINE_HABIT_DISPLAY_MODES.find((m) => m.id === habitDisplayMode) ??
    TIMELINE_HABIT_DISPLAY_MODES[0];

  const handleReset = () => {
    onUpdatePrefs({ ...DEFAULT_TIMELINE_LOCAL_PREFS });
  };

  const renderMenuBody = () => (
    <div className="space-y-3">
      {/* Header + Reset */}
      <div className="flex items-center justify-between px-1">
        <span
          className="text-[10px] font-mono uppercase tracking-wider"
          style={{ color: "var(--text-muted)" }}
        >
          Timeline Layout
        </span>
        <button
          type="button"
          onClick={handleReset}
          disabled={!isCustomized}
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
        aria-label="Timeline display options"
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
        <span>Display</span>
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
          aria-label="Timeline display options"
          className="hidden sm:flex flex-col absolute right-0 top-full mt-1.5 w-[340px] max-h-[min(78vh,640px)] rounded-xl border overflow-hidden z-40 animate-in fade-in zoom-in-95 duration-150"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-strong)",
            boxShadow: "var(--shadow-popover)",
          }}
        >
          <div
            className="px-3 py-2.5 border-b shrink-0 flex items-center justify-between"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <span
              className="text-xs font-semibold inline-flex items-center gap-1.5"
              style={{ color: "var(--text-primary)" }}
            >
              <SlidersHorizontal
                className="w-3.5 h-3.5"
                style={{ color: "var(--accent)" }}
              />
              <span>Display</span>
            </span>
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto p-2.5">
            {renderMenuBody()}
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
              aria-label="Timeline display options"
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
                className="px-4 pb-2.5 border-b shrink-0 flex items-center justify-between gap-2"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <SlidersHorizontal
                    className="w-4 h-4 shrink-0"
                    style={{ color: "var(--accent)" }}
                  />
                  <h3
                    className="text-sm font-semibold truncate"
                    style={{ color: "var(--text-primary)" }}
                  >
                    Display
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

              {/* Scrollable Sheet Body */}
              <div className="flex-1 min-h-0 overflow-y-auto px-4 py-3 pb-[calc(1rem+env(safe-area-inset-bottom,0px))]">
                {renderMenuBody()}
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
};
