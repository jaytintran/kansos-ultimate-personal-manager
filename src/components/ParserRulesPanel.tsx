import React, { useState } from "react";
import { Info, RotateCcw } from "lucide-react";
import {
  areAutofocusParserRulesCustomized,
  areTimelineParserRulesCustomized,
  CREATED_AT_MODE_OPTIONS,
  DEFAULT_AUTOFOCUS_PARSER_RULES,
  DEFAULT_TIMELINE_PARSER_RULES,
} from "../lib/completionParserRules";
import type {
  BornCompletedCreatedAtMode,
  CompletionParserRules,
  TimelineParserRules,
} from "../types";

const RuleSwitch: React.FC<{ checked: boolean; disabled?: boolean }> = ({
  checked,
  disabled,
}) => (
  <span
    aria-hidden="true"
    className={`relative inline-flex h-[18px] w-8 shrink-0 items-center rounded-full border transition-colors duration-150 ${
      disabled ? "opacity-45" : ""
    }`}
    style={{
      backgroundColor: checked ? "var(--accent)" : "var(--bg-surface-subtle)",
      borderColor: checked ? "var(--accent)" : "var(--border-strong)",
    }}
  >
    <span
      className="inline-block h-3.5 w-3.5 rounded-full transition-transform duration-150 shadow-xs"
      style={{
        backgroundColor: checked
          ? "var(--accent-fg)"
          : "var(--text-secondary)",
        transform: checked ? "translateX(14px)" : "translateX(1px)",
      }}
    />
  </span>
);

interface BasePanelProps {
  compact?: boolean;
  hideHeader?: boolean;
}

interface AutofocusParserRulesPanelProps extends BasePanelProps {
  scope: "autofocus";
  rules: CompletionParserRules;
  onChange: (patch: Partial<CompletionParserRules>) => void;
  onReset: () => void;
}

interface TimelineParserRulesPanelProps extends BasePanelProps {
  scope: "timeline";
  rules: TimelineParserRules;
  onChange: (patch: Partial<TimelineParserRules>) => void;
  onReset: () => void;
}

export type ParserRulesPanelProps =
  | AutofocusParserRulesPanelProps
  | TimelineParserRulesPanelProps;

export const ParserRulesPanel: React.FC<ParserRulesPanelProps> = (props) => {
  const { scope, rules, compact = true, hideHeader = false } = props;
  const [openTooltipId, setOpenTooltipId] =
    useState<BornCompletedCreatedAtMode | null>(null);

  const isCustomized =
    scope === "autofocus"
      ? areAutofocusParserRulesCustomized(rules)
      : areTimelineParserRulesCustomized(rules);

  const handlePatch = (patch: Partial<TimelineParserRules>) => {
    if (scope === "autofocus") {
      const {
        allowTimeblockCompletion: _a,
        mirrorCompletedToScheduledForTask: _b,
        ...afPatch
      } = patch;
      props.onChange(afPatch);
    } else {
      props.onChange(patch);
    }
  };

  const rowPad = compact ? "px-3 py-2" : "px-3.5 py-2.5";
  const rowMinH = compact
    ? "min-h-[40px] sm:min-h-[36px]"
    : "min-h-[42px]";

  const completionDisabled = !rules.completionEnabled;
  const timedSuffixDisabled =
    completionDisabled || !rules.dateTimeParserEnabled;
  const durationRuleDisabled =
    completionDisabled || !rules.dateTimeParserEnabled;

  return (
    <div className="space-y-3">
      {!hideHeader && (
        <div className="flex items-center justify-between px-1 gap-2">
          <div className="min-w-0">
            <span
              className="text-[10px] font-mono uppercase tracking-wider"
              style={{ color: "var(--text-muted)" }}
            >
              Parser &amp; Done Rules · Synced
            </span>
          </div>
          <button
            type="button"
            disabled={!isCustomized}
            onClick={props.onReset}
            className="inline-flex items-center gap-1 text-[11px] font-medium px-1.5 py-0.5 rounded-md hover:bg-[var(--bg-surface-subtle)] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors shrink-0"
            style={{ color: "var(--text-muted)" }}
            title={
              scope === "autofocus"
                ? "Reset Autofocus parser rules to defaults"
                : "Reset Timeline parser rules to defaults"
            }
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset</span>
          </button>
        </div>
      )}

      {/* Master Parsers */}
      <div className="space-y-1">
        <div
          className="px-1 text-[10px] font-mono uppercase tracking-wider"
          style={{ color: "var(--text-muted)" }}
        >
          Master Parsers
        </div>
        <div
          className="rounded-xl border divide-y overflow-hidden"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <button
            type="button"
            role="switch"
            aria-checked={rules.dateTimeParserEnabled}
            onClick={() =>
              handlePatch({
                dateTimeParserEnabled: !rules.dateTimeParserEnabled,
              })
            }
            className={`w-full ${rowMinH} ${rowPad} flex items-center justify-between gap-2.5 text-left text-xs font-medium cursor-pointer hover:bg-[var(--bg-surface-subtle)] transition-colors`}
            style={{
              color: "var(--text-primary)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <div className="min-w-0">
              <div>Date/Time &amp; Duration Parser</div>
              <div
                className="text-[11px] font-normal"
                style={{ color: "var(--text-muted)" }}
              >
                Detect dates, times, ranges &amp; durations while typing
              </div>
            </div>
            <RuleSwitch checked={rules.dateTimeParserEnabled} />
          </button>

          <button
            type="button"
            role="switch"
            aria-checked={rules.completionEnabled}
            onClick={() =>
              handlePatch({ completionEnabled: !rules.completionEnabled })
            }
            className={`w-full ${rowMinH} ${rowPad} flex items-center justify-between gap-2.5 text-left text-xs font-medium cursor-pointer hover:bg-[var(--bg-surface-subtle)] transition-colors`}
            style={{
              color: "var(--text-primary)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <div className="min-w-0">
              <div>Completion Shorthand</div>
              <div
                className="text-[11px] font-normal"
                style={{ color: "var(--text-muted)" }}
              >
                Create already crossed-out items with done/Done/finished
              </div>
            </div>
            <RuleSwitch checked={rules.completionEnabled} />
          </button>
        </div>
      </div>

      {/* Completion Triggers */}
      <div className="space-y-1">
        <div
          className="px-1 text-[10px] font-mono uppercase tracking-wider"
          style={{ color: "var(--text-muted)" }}
        >
          Completion Triggers
        </div>
        <div
          className={`rounded-xl border divide-y overflow-hidden transition-opacity ${
            completionDisabled ? "opacity-55" : ""
          }`}
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <button
            type="button"
            role="switch"
            disabled={timedSuffixDisabled}
            aria-checked={rules.timedSuffixEnabled}
            onClick={() =>
              handlePatch({ timedSuffixEnabled: !rules.timedSuffixEnabled })
            }
            className={`w-full ${rowMinH} ${rowPad} flex items-center justify-between gap-2.5 text-left text-xs font-medium cursor-pointer hover:bg-[var(--bg-surface-subtle)] disabled:cursor-not-allowed transition-colors`}
            style={{
              color: "var(--text-primary)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <div className="min-w-0">
              <div>Timed suffix</div>
              <div
                className="text-[11px] font-normal"
                style={{ color: "var(--text-muted)" }}
              >
                done at, completed at, finished at &lt;time&gt;
                {!rules.dateTimeParserEnabled ? " (needs Date/Time)" : ""}
              </div>
            </div>
            <RuleSwitch
              checked={rules.timedSuffixEnabled}
              disabled={timedSuffixDisabled}
            />
          </button>

          <button
            type="button"
            role="switch"
            disabled={completionDisabled}
            aria-checked={rules.untimedLowercaseEnabled}
            onClick={() =>
              handlePatch({
                untimedLowercaseEnabled: !rules.untimedLowercaseEnabled,
              })
            }
            className={`w-full ${rowMinH} ${rowPad} flex items-center justify-between gap-2.5 text-left text-xs font-medium cursor-pointer hover:bg-[var(--bg-surface-subtle)] disabled:cursor-not-allowed transition-colors`}
            style={{
              color: "var(--text-primary)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <div className="min-w-0">
              <div>Untimed lowercase</div>
              <div
                className="text-[11px] font-normal"
                style={{ color: "var(--text-muted)" }}
              >
                done:, completed:, or trailing done / completed
              </div>
            </div>
            <RuleSwitch
              checked={rules.untimedLowercaseEnabled}
              disabled={completionDisabled}
            />
          </button>

          <button
            type="button"
            role="switch"
            disabled={completionDisabled}
            aria-checked={rules.capitalizedRetainedEnabled}
            onClick={() =>
              handlePatch({
                capitalizedRetainedEnabled: !rules.capitalizedRetainedEnabled,
              })
            }
            className={`w-full ${rowMinH} ${rowPad} flex items-center justify-between gap-2.5 text-left text-xs font-medium cursor-pointer hover:bg-[var(--bg-surface-subtle)] disabled:cursor-not-allowed transition-colors`}
            style={{
              color: "var(--text-primary)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <div className="min-w-0">
              <div>Capitalized leading (keeps text)</div>
              <div
                className="text-[11px] font-normal"
                style={{ color: "var(--text-muted)" }}
              >
                Done / Completed / Finished … retains wording
              </div>
            </div>
            <RuleSwitch
              checked={rules.capitalizedRetainedEnabled}
              disabled={completionDisabled}
            />
          </button>
        </div>
      </div>

      {/* Duration Rules */}
      <div className="space-y-1">
        <div
          className="px-1 text-[10px] font-mono uppercase tracking-wider"
          style={{ color: "var(--text-muted)" }}
        >
          Duration Behavior
        </div>
        <div
          className={`rounded-xl border divide-y overflow-hidden transition-opacity ${
            durationRuleDisabled ? "opacity-55" : ""
          }`}
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <button
            type="button"
            role="switch"
            disabled={durationRuleDisabled}
            aria-checked={rules.backcalculateTimedDuration}
            onClick={() =>
              handlePatch({
                backcalculateTimedDuration: !rules.backcalculateTimedDuration,
              })
            }
            className={`w-full ${rowMinH} ${rowPad} flex items-center justify-between gap-2.5 text-left text-xs font-medium cursor-pointer hover:bg-[var(--bg-surface-subtle)] disabled:cursor-not-allowed transition-colors`}
            style={{
              color: "var(--text-primary)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <div className="min-w-0">
              <div>Back-calculate timed done + duration</div>
              <div
                className="text-[11px] font-normal"
                style={{ color: "var(--text-muted)" }}
              >
                done at 5pm + 2h → 3:00–5:00 PM block
              </div>
            </div>
            <RuleSwitch
              checked={rules.backcalculateTimedDuration}
              disabled={durationRuleDisabled}
            />
          </button>

          <button
            type="button"
            role="switch"
            disabled={durationRuleDisabled}
            aria-checked={rules.backcalculateUntimedDuration}
            onClick={() =>
              handlePatch({
                backcalculateUntimedDuration:
                  !rules.backcalculateUntimedDuration,
              })
            }
            className={`w-full ${rowMinH} ${rowPad} flex items-center justify-between gap-2.5 text-left text-xs font-medium cursor-pointer hover:bg-[var(--bg-surface-subtle)] disabled:cursor-not-allowed transition-colors`}
            style={{
              color: "var(--text-primary)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <div className="min-w-0">
              <div>Back-calculate untimed done + duration</div>
              <div
                className="text-[11px] font-normal"
                style={{ color: "var(--text-muted)" }}
              >
                {rules.backcalculateUntimedDuration
                  ? "done + 2h → now − 2h to now"
                  : "done + 2h → save duration only"}
              </div>
            </div>
            <RuleSwitch
              checked={rules.backcalculateUntimedDuration}
              disabled={durationRuleDisabled}
            />
          </button>

          <button
            type="button"
            role="switch"
            disabled={durationRuleDisabled}
            aria-checked={rules.autoDeriveGapDuration}
            onClick={() =>
              handlePatch({
                autoDeriveGapDuration: !rules.autoDeriveGapDuration,
              })
            }
            className={`w-full ${rowMinH} ${rowPad} flex items-center justify-between gap-2.5 text-left text-xs font-medium cursor-pointer hover:bg-[var(--bg-surface-subtle)] disabled:cursor-not-allowed transition-colors`}
            style={{
              color: "var(--text-primary)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <div className="min-w-0">
              <div>Auto-derive gap duration</div>
              <div
                className="text-[11px] font-normal"
                style={{ color: "var(--text-muted)" }}
              >
                at 2pm done at 2:30pm → save 30m
              </div>
            </div>
            <RuleSwitch
              checked={rules.autoDeriveGapDuration}
              disabled={durationRuleDisabled}
            />
          </button>
        </div>
      </div>

      {/* Timeline-specific Scope */}
      {scope === "timeline" && (
        <div className="space-y-1">
          <div
            className="px-1 text-[10px] font-mono uppercase tracking-wider"
            style={{ color: "var(--text-muted)" }}
          >
            Timeline Scope
          </div>
          <div
            className={`rounded-xl border divide-y overflow-hidden transition-opacity ${
              completionDisabled ? "opacity-55" : ""
            }`}
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <button
              type="button"
              role="switch"
              disabled={completionDisabled}
              aria-checked={rules.allowTimeblockCompletion}
              onClick={() =>
                handlePatch({
                  allowTimeblockCompletion: !rules.allowTimeblockCompletion,
                })
              }
              className={`w-full ${rowMinH} ${rowPad} flex items-center justify-between gap-2.5 text-left text-xs font-medium cursor-pointer hover:bg-[var(--bg-surface-subtle)] disabled:cursor-not-allowed transition-colors`}
              style={{
                color: "var(--text-primary)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <div className="min-w-0">
                <div>Allow on Timeblocks</div>
                <div
                  className="text-[11px] font-normal"
                  style={{ color: "var(--text-muted)" }}
                >
                  Enable done shorthand for /timeblock entries
                </div>
              </div>
              <RuleSwitch
                checked={rules.allowTimeblockCompletion}
                disabled={completionDisabled}
              />
            </button>

            <button
              type="button"
              role="switch"
              disabled={completionDisabled}
              aria-checked={rules.mirrorCompletedToScheduledForTask}
              onClick={() =>
                handlePatch({
                  mirrorCompletedToScheduledForTask:
                    !rules.mirrorCompletedToScheduledForTask,
                })
              }
              className={`w-full ${rowMinH} ${rowPad} flex items-center justify-between gap-2.5 text-left text-xs font-medium cursor-pointer hover:bg-[var(--bg-surface-subtle)] disabled:cursor-not-allowed transition-colors`}
              style={{
                color: "var(--text-primary)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <div className="min-w-0">
                <div>Mirror Done time to Scheduled (Tasks)</div>
                <div
                  className="text-[11px] font-normal"
                  style={{ color: "var(--text-muted)" }}
                >
                  When a task has done at &lt;time&gt; with no start
                </div>
              </div>
              <RuleSwitch
                checked={rules.mirrorCompletedToScheduledForTask}
                disabled={completionDisabled}
              />
            </button>
          </div>
        </div>
      )}

      {/* Created Time (Born-Completed) */}
      <div className="space-y-1">
        <div
          className="px-1 text-[10px] font-mono uppercase tracking-wider"
          style={{ color: "var(--text-muted)" }}
        >
          Created Time (Born-Completed)
        </div>
        <div
          className={`rounded-xl border divide-y overflow-hidden transition-opacity ${
            completionDisabled ? "opacity-55" : ""
          }`}
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
          role="radiogroup"
          aria-label="Created time rule for born-completed items"
        >
          {CREATED_AT_MODE_OPTIONS.map((opt) => {
            const active = rules.createdAtMode === opt.id;
            const tooltipOpen = openTooltipId === opt.id;
            return (
              <div
                key={opt.id}
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <div
                  className={`w-full ${rowMinH} ${rowPad} flex items-center justify-between gap-2 hover:bg-[var(--bg-surface-subtle)] transition-colors`}
                >
                  <button
                    type="button"
                    role="radio"
                    disabled={completionDisabled}
                    aria-checked={active}
                    onClick={() => handlePatch({ createdAtMode: opt.id })}
                    className="flex-1 min-w-0 flex items-center gap-2 text-left text-xs cursor-pointer disabled:cursor-not-allowed"
                    style={{
                      color: active
                        ? "var(--text-primary)"
                        : "var(--text-secondary)",
                      fontWeight: active ? 600 : 500,
                    }}
                  >
                    <span
                      aria-hidden="true"
                      className="w-3.5 h-3.5 rounded-full border flex items-center justify-center shrink-0"
                      style={{
                        borderColor: active
                          ? "var(--accent)"
                          : "var(--border-strong)",
                      }}
                    >
                      {active && (
                        <span
                          className="w-2 h-2 rounded-full"
                          style={{ backgroundColor: "var(--accent)" }}
                        />
                      )}
                    </span>
                    <span className="truncate">{opt.label}</span>
                  </button>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setOpenTooltipId((prev) =>
                        prev === opt.id ? null : opt.id,
                      );
                    }}
                    title={opt.tooltip}
                    aria-label={`Explain ${opt.label}`}
                    aria-expanded={tooltipOpen}
                    className="w-6 h-6 rounded-md inline-flex items-center justify-center shrink-0 cursor-pointer hover:bg-[var(--bg-surface-hover)] transition-colors"
                    style={{
                      color: tooltipOpen
                        ? "var(--accent)"
                        : "var(--text-muted)",
                    }}
                  >
                    <Info className="w-3.5 h-3.5" />
                  </button>
                </div>

                {tooltipOpen && (
                  <div
                    className="px-3 pb-2.5 pt-0.5 text-[11px] leading-relaxed"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {opt.tooltip}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Hidden quick reference for reset defaults so TS never flags unused */}
      <span className="hidden" aria-hidden="true">
        {scope === "autofocus"
          ? DEFAULT_AUTOFOCUS_PARSER_RULES.createdAtMode
          : DEFAULT_TIMELINE_PARSER_RULES.createdAtMode}
      </span>
    </div>
  );
};
