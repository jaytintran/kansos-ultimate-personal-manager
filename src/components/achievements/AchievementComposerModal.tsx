import React, { useCallback, useEffect, useState } from "react";
import {
  Award,
  Calendar,
  CheckSquare,
  Flame,
  Shield,
  Star,
  Timer,
  Trophy,
  X,
} from "lucide-react";
import { NlpInputBar, NlpTypeOption } from "../NlpInputBar";
import { EntryType } from "../../types";
import { BACK_PRIORITY, useBackHandler } from "../../utils/androidBackNav";

export const ACHIEVEMENT_TYPE_OPTIONS: NlpTypeOption[] = [
  {
    id: "log",
    command: "/log",
    label: "Log",
    hint: "Standalone win or milestone",
    icon: Flame,
    colorVar: "var(--warning)",
  },
  {
    id: "task",
    command: "/task",
    label: "Task",
    hint: "Completed focus task",
    icon: CheckSquare,
    colorVar: "var(--color-entity-blue)",
  },
  {
    id: "event",
    command: "/event",
    label: "Event",
    hint: "Completed event or gathering",
    icon: Calendar,
    colorVar: "var(--success)",
  },
  {
    id: "timeblock",
    command: "/timeblock",
    aliases: ["block"],
    label: "Block",
    hint: "Completed deep work session",
    icon: Timer,
    colorVar: "var(--accent)",
  },
];

interface AchievementComposerModalProps {
  open: boolean;
  onClose: () => void;
  baseDateKey: string;
  availableTags: string[];
  activeIdentityLabel?: string | null;
  onSubmitEntry: (
    raw: string,
    type: EntryType,
    options: {
      proofTakeaway: string;
      coreProof: boolean;
      identityLabels?: string[];
    },
  ) => unknown;
}

export const AchievementComposerModal: React.FC<
  AchievementComposerModalProps
> = ({
  open,
  onClose,
  baseDateKey,
  availableTags,
  activeIdentityLabel,
  onSubmitEntry,
}) => {
  const [composerType, setComposerType] = useState<EntryType>("log");
  const [composerTakeaway, setComposerTakeaway] = useState("");
  const [composerCoreProof, setComposerCoreProof] = useState(false);

  const resetAndClose = useCallback(() => {
    setComposerType("log");
    setComposerTakeaway("");
    setComposerCoreProof(false);
    onClose();
  }, [onClose]);

  useBackHandler(open, BACK_PRIORITY.MODAL, resetAndClose);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        // Defer if an active slash/tag handler already prevented default
        if (e.defaultPrevented) return;
        resetAndClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, resetAndClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 overscroll-none"
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-achievement-modal-title"
    >
      <div
        className="absolute inset-0 bg-black/45 backdrop-blur-[2px]"
        onClick={resetAndClose}
        aria-hidden="true"
      />

      <div
        className="relative z-10 w-full sm:max-w-xl rounded-t-2xl sm:rounded-2xl border-t border-x sm:border px-4 pt-2.5 pb-[calc(1.1rem+env(safe-area-inset-bottom,0px))] sm:p-5 space-y-4 overflow-visible animate-folio-sheet-up sm:animate-none"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-strong)",
          boxShadow: "var(--shadow-popover)",
        }}
      >
        {/* Mobile bottom-sheet handle */}
        <div className="sm:hidden flex justify-center -mt-0.5 mb-1">
          <span
            className="w-9 h-1 rounded-full opacity-40"
            style={{ backgroundColor: "var(--text-muted)" }}
            aria-hidden="true"
          />
        </div>

        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
              style={{
                backgroundColor: "rgba(217, 119, 6, 0.14)",
                color: "var(--warning)",
              }}
            >
              <Trophy className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h2
                id="new-achievement-modal-title"
                className="font-display text-sm sm:text-[15px] font-semibold leading-tight"
                style={{ color: "var(--text-primary)" }}
              >
                New Achievement
              </h2>
              <p
                className="text-[11px] leading-snug mt-0.5"
                style={{ color: "var(--text-muted)" }}
              >
                Capture a win using natural language, /commands, #tags, or time.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={resetAndClose}
            aria-label="Close new achievement dialog"
            className="h-7 w-7 rounded-lg flex items-center justify-center shrink-0 transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
            style={{ color: "var(--text-muted)" }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Active identity context indicator */}
        {activeIdentityLabel && (
          <div
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-medium"
            style={{
              backgroundColor: "var(--accent-soft)",
              borderColor: "var(--border-subtle)",
              color: "var(--accent)",
            }}
          >
            <Shield className="w-3 h-3 shrink-0" />
            <span>Auto-tagged to {activeIdentityLabel}</span>
          </div>
        )}

        {/* Full quick-entry NLP composer with segmented tabs, takeaway & Core Proof */}
        <NlpInputBar
          autoFocus
          alwaysShowTypeLabels
          placeholder='Describe your win (e.g. "Shipped v2 launch #work 2pm")...'
          onSubmit={(raw) => {
            const created = onSubmitEntry(raw, composerType, {
              proofTakeaway: composerTakeaway,
              coreProof: composerCoreProof,
              ...(activeIdentityLabel
                ? { identityLabels: [activeIdentityLabel] }
                : {}),
            });
            if (created) {
              resetAndClose();
            }
            return Boolean(created);
          }}
          baseDateKey={baseDateKey}
          availableTags={availableTags}
          submitLabel="Record"
          previewPosition="top"
          showTimeblockTip={false}
          typeSwitcher={{
            value: composerType,
            onChange: setComposerType,
            options: ACHIEVEMENT_TYPE_OPTIONS,
            menuHeading: "Record achievement",
          }}
          composerFooterSlot={
            <div
              className="flex items-center gap-2 pt-2 border-t"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <Award
                className="w-3.5 h-3.5 shrink-0 ml-1"
                style={{ color: "var(--warning)" }}
              />
              <input
                type="text"
                value={composerTakeaway}
                onChange={(e) => setComposerTakeaway(e.target.value)}
                placeholder="What did this prove about you? (optional takeaway)"
                aria-label="What this proved takeaway"
                className="flex-1 min-w-0 bg-transparent text-xs outline-none placeholder:opacity-55 py-1"
                style={{ color: "var(--text-primary)" }}
              />
              <button
                type="button"
                onClick={() => setComposerCoreProof((v) => !v)}
                aria-pressed={composerCoreProof}
                title="Pin as Core Proof"
                className="h-7 px-2.5 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                style={{
                  backgroundColor: composerCoreProof
                    ? "rgba(217, 119, 6, 0.14)"
                    : "transparent",
                  borderColor: composerCoreProof
                    ? "var(--warning)"
                    : "var(--border-subtle)",
                  color: composerCoreProof
                    ? "var(--warning)"
                    : "var(--text-muted)",
                }}
              >
                <Star
                  className="w-3 h-3 shrink-0"
                  fill={composerCoreProof ? "currentColor" : "none"}
                />
                <span>Core Proof</span>
              </button>
            </div>
          }
        />
      </div>
    </div>
  );
};
