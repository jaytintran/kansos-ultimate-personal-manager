import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Calendar,
  CheckCircle2,
  ChevronDown,
  CircleSlash,
  ExternalLink,
  Hash,
  ListChecks,
  Loader,
  RotateCcw,
  SlidersHorizontal,
  Timer,
  Trophy,
  Type,
  X,
} from "lucide-react";
import {
  AutofocusDisplayScope,
  AutofocusDisplaySettings,
  AutofocusDisplayZone,
  AutofocusLeftHandleMode,
  AutofocusRowDensity,
  AutofocusRowTextSize,
  AutofocusTabDisplayProfile,
  AutofocusZoneFields,
  createDefaultTabDisplayProfile,
  hasAnyTimestampEnabled,
} from "../../lib/autofocusUtils";
import type { AutofocusBucket } from "../../types";
import { BACK_PRIORITY, useBackHandler } from "../../utils/androidBackNav";
import type { AutofocusStatusFilter } from "./FocusAutofocusWorkspace";
import { TextSizeSegmentedControl } from "../ui/TextSizeSegmentedControl";

interface FocusAutofocusToolbarMenuProps {
  open: boolean;
  onToggleOpen: () => void;
  onClose: () => void;
  isMainBucket: boolean;
  bucket: AutofocusBucket;
  statusFilter: AutofocusStatusFilter;
  hideCrossed: boolean;
  onToggleHideCrossed: () => void;
  hideDismissed: boolean;
  onToggleHideDismissed: () => void;
  dateTimeParserDisabled: boolean;
  onToggleDateTimeParser: () => void;
  visibleOpenCount: number;
  mainSweepCounts: { crossed: number; dismissed: number };
  onOpenDismissPageModal: () => void;
  onSweepToBucket: (target: "crossed" | "dismissed") => void;
  displaySettings: AutofocusDisplaySettings;
  onUpdateDisplaySettings: React.Dispatch<
    React.SetStateAction<AutofocusDisplaySettings>
  >;
}

const ToggleSwitch: React.FC<{ checked: boolean }> = ({ checked }) => (
  <span
    aria-hidden="true"
    className="relative inline-flex h-[18px] w-8 shrink-0 items-center rounded-full border transition-colors duration-150"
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

function countEnabledFields(fields: AutofocusZoneFields): number {
  let count = 0;
  if (fields.createdAt) count += 1;
  if (fields.scheduledAt) count += 1;
  if (fields.crossedAt) count += 1;
  if (fields.dismissedAt) count += 1;
  if (fields.duration) count += 1;
  if (fields.promoted) count += 1;
  if (fields.attribution) count += 1;
  if (fields.tags) count += 1;
  if (fields.achievement) count += 1;
  return count;
}

const TIMESTAMP_FIELD_ITEMS: {
  key: keyof Pick<
    AutofocusZoneFields,
    "createdAt" | "scheduledAt" | "crossedAt" | "dismissedAt"
  >;
  label: string;
  renderIcon: () => React.ReactNode;
}[] = [
  {
    key: "createdAt",
    label: "Created time",
    renderIcon: () => (
      <Loader
        className="w-3.5 h-3.5 shrink-0"
        style={{ color: "var(--text-muted)" }}
      />
    ),
  },
  {
    key: "scheduledAt",
    label: "Scheduled time",
    renderIcon: () => (
      <Calendar
        className="w-3.5 h-3.5 shrink-0"
        style={{ color: "var(--accent)" }}
      />
    ),
  },
  {
    key: "crossedAt",
    label: "Crossed out time",
    renderIcon: () => (
      <CheckCircle2
        className="w-3.5 h-3.5 shrink-0"
        style={{ color: "var(--success)" }}
      />
    ),
  },
  {
    key: "dismissedAt",
    label: "Dismissed time",
    renderIcon: () => (
      <CircleSlash
        className="w-3.5 h-3.5 shrink-0"
        style={{ color: "var(--text-muted)" }}
      />
    ),
  },
];

const METADATA_FIELD_ITEMS: {
  key: keyof Pick<
    AutofocusZoneFields,
    "duration" | "promoted" | "attribution" | "tags" | "achievement"
  >;
  label: string;
  renderIcon: () => React.ReactNode;
}[] = [
  {
    key: "duration",
    label: "Duration (~2h, 30m)",
    renderIcon: () => (
      <Timer
        className="w-3.5 h-3.5 shrink-0"
        style={{ color: "var(--accent)" }}
      />
    ),
  },
  {
    key: "promoted",
    label: "Promoted (Sent to ...)",
    renderIcon: () => (
      <ExternalLink
        className="w-3.5 h-3.5 shrink-0"
        style={{ color: "var(--text-muted)" }}
      />
    ),
  },
  {
    key: "attribution",
    label: "Attribution (— Source)",
    renderIcon: () => (
      <Type
        className="w-3.5 h-3.5 shrink-0"
        style={{ color: "var(--text-muted)" }}
      />
    ),
  },
  {
    key: "tags",
    label: "Tags (#tag)",
    renderIcon: () => (
      <Hash
        className="w-3.5 h-3.5 shrink-0"
        style={{ color: "var(--text-muted)" }}
      />
    ),
  },
  {
    key: "achievement",
    label: "Achievement badge",
    renderIcon: () => (
      <Trophy
        className="w-3.5 h-3.5 shrink-0"
        style={{ color: "var(--warning)" }}
      />
    ),
  },
];

export const FocusAutofocusToolbarMenu: React.FC<
  FocusAutofocusToolbarMenuProps
> = ({
  open,
  onToggleOpen,
  onClose,
  isMainBucket,
  bucket,
  statusFilter,
  hideCrossed,
  onToggleHideCrossed,
  hideDismissed,
  onToggleHideDismissed,
  dateTimeParserDisabled,
  onToggleDateTimeParser,
  visibleOpenCount,
  mainSweepCounts,
  onOpenDismissPageModal,
  onSweepToBucket,
  displaySettings,
  onUpdateDisplaySettings,
}) => {
  const [activeTab, setActiveTab] = useState<"actions" | "display">(
    isMainBucket ? "actions" : "display",
  );
  const [fieldsExpanded, setFieldsExpanded] = useState(false);
  const [checklistExpanded, setChecklistExpanded] = useState(false);
  const [activeZone, setActiveZone] = useState<AutofocusDisplayZone>("right");

  const anchorRef = useRef<HTMLDivElement | null>(null);
  const mobileSheetRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isMainBucket) {
      setActiveTab("display");
    }
  }, [isMainBucket]);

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

  const scope: AutofocusDisplayScope = isMainBucket ? "main" : "archive";
  const profile = isMainBucket ? displaySettings.main : displaySettings.archive;

  const updateProfile = (
    updater: (prev: AutofocusTabDisplayProfile) => AutofocusTabDisplayProfile,
  ) => {
    onUpdateDisplaySettings((prev) => ({
      ...prev,
      [scope]: updater(prev[scope]),
    }));
  };

  const toggleZoneField = (
    zone: AutofocusDisplayZone,
    fieldKey: keyof AutofocusZoneFields,
  ) => {
    updateProfile((prevProfile) => {
      const prevZone = prevProfile[zone];
      const nextZone: AutofocusZoneFields = {
        ...prevZone,
        [fieldKey]: !prevZone[fieldKey],
      };

      let nextUniformBelow = prevProfile.uniformBelowHeight;
      if (zone === "below") {
        const hadTimestamp = hasAnyTimestampEnabled(prevZone);
        const hasTimestampNow = hasAnyTimestampEnabled(nextZone);
        if (!hadTimestamp && hasTimestampNow) {
          nextUniformBelow = true;
        } else if (hadTimestamp && !hasTimestampNow) {
          nextUniformBelow = false;
        }
      }

      return {
        ...prevProfile,
        uniformBelowHeight: nextUniformBelow,
        [zone]: nextZone,
      };
    });
  };

  const rightCount = countEnabledFields(profile.right);
  const belowCount = countEnabledFields(profile.below);
  const activeZoneFields = profile[activeZone];

  const sheetTitle = isMainBucket
    ? "Actions & Display"
    : bucket === "crossed"
      ? "Crossed Display"
      : "Dismissed Display";

  const renderActionsSection = () => (
    <div className="space-y-3">
      {/* Page & Archive */}
      <div className="space-y-1">
        <div
          className="px-1 text-[10px] font-mono uppercase tracking-wider"
          style={{ color: "var(--text-muted)" }}
        >
          Page &amp; Archive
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
            disabled={visibleOpenCount === 0}
            onClick={() => {
              onClose();
              onOpenDismissPageModal();
            }}
            className="w-full min-h-[42px] sm:min-h-[36px] px-3 flex items-center justify-between gap-2 text-xs font-medium cursor-pointer hover:bg-[var(--bg-surface-subtle)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            style={{
              color: "var(--text-primary)",
              borderColor: "var(--border-subtle)",
            }}
            title="Dismiss visible open items on this page without adding them to Timeline"
          >
            <span className="inline-flex items-center gap-2">
              <CircleSlash
                className="w-3.5 h-3.5 shrink-0"
                style={{ color: "var(--warning)" }}
              />
              <span>Dismiss Page</span>
            </span>
            <span
              className="px-1.5 py-0.5 rounded-md font-mono tabular-nums text-[11px]"
              style={{
                backgroundColor: "var(--bg-surface-subtle)",
                color: "var(--text-muted)",
              }}
            >
              {visibleOpenCount}
            </span>
          </button>

          <button
            type="button"
            disabled={mainSweepCounts.crossed === 0}
            onClick={() => {
              onSweepToBucket("crossed");
              onClose();
            }}
            className="w-full min-h-[42px] sm:min-h-[36px] px-3 flex items-center justify-between gap-2 text-xs font-medium cursor-pointer hover:bg-[var(--bg-surface-subtle)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            style={{
              color: "var(--text-primary)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <span className="inline-flex items-center gap-2">
              <CheckCircle2
                className="w-3.5 h-3.5 shrink-0"
                style={{ color: "var(--success)" }}
              />
              <span>Send All Crossed</span>
            </span>
            <span
              className="px-1.5 py-0.5 rounded-md font-mono tabular-nums text-[11px]"
              style={{
                backgroundColor: "var(--bg-surface-subtle)",
                color: "var(--text-muted)",
              }}
            >
              {mainSweepCounts.crossed}
            </span>
          </button>

          <button
            type="button"
            disabled={mainSweepCounts.dismissed === 0}
            onClick={() => {
              onSweepToBucket("dismissed");
              onClose();
            }}
            className="w-full min-h-[42px] sm:min-h-[36px] px-3 flex items-center justify-between gap-2 text-xs font-medium cursor-pointer hover:bg-[var(--bg-surface-subtle)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            style={{
              color: "var(--text-primary)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <span className="inline-flex items-center gap-2">
              <CircleSlash
                className="w-3.5 h-3.5 shrink-0"
                style={{ color: "var(--text-muted)" }}
              />
              <span>Send All Dismissed</span>
            </span>
            <span
              className="px-1.5 py-0.5 rounded-md font-mono tabular-nums text-[11px]"
              style={{
                backgroundColor: "var(--bg-surface-subtle)",
                color: "var(--text-muted)",
              }}
            >
              {mainSweepCounts.dismissed}
            </span>
          </button>
        </div>
      </div>

      {/* Visibility & Capture */}
      <div className="space-y-1">
        <div
          className="px-1 text-[10px] font-mono uppercase tracking-wider"
          style={{ color: "var(--text-muted)" }}
        >
          Visibility &amp; Capture
        </div>
        <div
          className="rounded-xl border divide-y overflow-hidden"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          {statusFilter !== "crossed" && (
            <button
              type="button"
              role="switch"
              aria-checked={hideCrossed}
              onClick={onToggleHideCrossed}
              className="w-full min-h-[42px] sm:min-h-[36px] px-3 flex items-center justify-between gap-2 text-xs font-medium cursor-pointer hover:bg-[var(--bg-surface-subtle)] transition-colors"
              style={{
                color: "var(--text-primary)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <span>Hide Crossed Out</span>
              <ToggleSwitch checked={hideCrossed} />
            </button>
          )}

          {statusFilter !== "dismissed" && (
            <button
              type="button"
              role="switch"
              aria-checked={hideDismissed}
              onClick={onToggleHideDismissed}
              className="w-full min-h-[42px] sm:min-h-[36px] px-3 flex items-center justify-between gap-2 text-xs font-medium cursor-pointer hover:bg-[var(--bg-surface-subtle)] transition-colors"
              style={{
                color: "var(--text-primary)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <span>Hide Dismissed</span>
              <ToggleSwitch checked={hideDismissed} />
            </button>
          )}

          <button
            type="button"
            role="switch"
            aria-checked={!dateTimeParserDisabled}
            onClick={onToggleDateTimeParser}
            className="w-full min-h-[42px] sm:min-h-[36px] px-3 flex items-center justify-between gap-2 text-xs font-medium cursor-pointer hover:bg-[var(--bg-surface-subtle)] transition-colors"
            style={{
              color: "var(--text-primary)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <div className="text-left">
              <div>Time/Date &amp; Duration Parser</div>
              <div
                className="text-[11px] font-normal"
                style={{ color: "var(--text-muted)" }}
              >
                Auto-detect dates &amp; durations while capturing
              </div>
            </div>
            <ToggleSwitch checked={!dateTimeParserDisabled} />
          </button>
        </div>
      </div>
    </div>
  );

  const renderDisplaySection = () => (
    <div className="space-y-3">
      {/* Scope header + Reset */}
      <div className="flex items-center justify-between px-1">
        <span
          className="text-[10px] font-mono uppercase tracking-wider"
          style={{ color: "var(--text-muted)" }}
        >
          {isMainBucket ? "Main Tab Layout" : "Archive Tabs Layout"}
        </span>
        <button
          type="button"
          onClick={() =>
            updateProfile(() => createDefaultTabDisplayProfile(scope))
          }
          className="inline-flex items-center gap-1 text-[11px] font-medium px-1.5 py-0.5 rounded-md hover:bg-[var(--bg-surface-subtle)] cursor-pointer transition-colors"
          style={{ color: "var(--text-muted)" }}
          title={`Reset ${isMainBucket ? "Main" : "Archive"} display settings`}
        >
          <RotateCcw className="w-3 h-3" />
          <span>Reset</span>
        </button>
      </div>

      {/* Layout Card */}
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
            Row Spacing
          </div>
          <div
            className="grid grid-cols-3 p-0.5 rounded-lg border"
            style={{
              backgroundColor: "var(--bg-surface-subtle)",
              borderColor: "var(--border-subtle)",
            }}
            role="radiogroup"
            aria-label="Row vertical spacing"
          >
            {(
              [
                { id: "compact", label: "Compact" },
                { id: "comfortable", label: "Default" },
                { id: "spacious", label: "Spacious" },
              ] as { id: AutofocusRowDensity; label: string }[]
            ).map((opt) => {
              const active = profile.rowDensity === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() =>
                    updateProfile((prev) => ({
                      ...prev,
                      rowDensity: opt.id,
                    }))
                  }
                  className="h-7 px-1.5 rounded-md text-[11px] whitespace-nowrap transition-colors cursor-pointer"
                  style={{
                    backgroundColor: active
                      ? "var(--bg-elevated)"
                      : "transparent",
                    color: active
                      ? "var(--text-primary)"
                      : "var(--text-muted)",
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

        {/* Left Handle Mode (Numbers / Handgrip / Hidden) */}
        <div
          className="p-2.5 space-y-1.5"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div
            className="text-[11px] font-medium"
            style={{ color: "var(--text-secondary)" }}
          >
            Left Handle
          </div>
          <div
            className="grid grid-cols-3 p-0.5 rounded-lg border"
            style={{
              backgroundColor: "var(--bg-surface-subtle)",
              borderColor: "var(--border-subtle)",
            }}
            role="radiogroup"
            aria-label="Left drag handle style"
          >
            {(
              [
                { id: "numbers", label: "Numbers" },
                { id: "grip", label: "Handgrip" },
                { id: "hidden", label: "Hidden" },
              ] as { id: AutofocusLeftHandleMode; label: string }[]
            ).map((opt) => {
              const active = profile.leftHandleMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() =>
                    updateProfile((prev) => ({
                      ...prev,
                      leftHandleMode: opt.id,
                    }))
                  }
                  className="h-7 px-1.5 rounded-md text-[11px] whitespace-nowrap transition-colors cursor-pointer"
                  style={{
                    backgroundColor: active
                      ? "var(--bg-elevated)"
                      : "transparent",
                    color: active
                      ? "var(--text-primary)"
                      : "var(--text-muted)",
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

        {/* Row Title Text Size (XS / Small / Default / Large) */}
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
            value={profile.rowTextSize}
            ariaLabel="Row title font size"
            onChange={(nextSize: AutofocusRowTextSize) =>
              updateProfile((prev) => ({
                ...prev,
                rowTextSize: nextSize,
              }))
            }
          />
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={profile.showTypeTags}
          onClick={() =>
            updateProfile((prev) => ({
              ...prev,
              showTypeTags: !prev.showTypeTags,
            }))
          }
          className="w-full min-h-[42px] sm:min-h-[36px] px-3 flex items-center justify-between gap-2 text-xs font-medium cursor-pointer hover:bg-[var(--bg-surface-subtle)] transition-colors"
          style={{
            color: "var(--text-primary)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <span>Left Type Tags [t]</span>
          <ToggleSwitch checked={profile.showTypeTags} />
        </button>

        <button
          type="button"
          role="switch"
          aria-checked={profile.showRightIcons}
          onClick={() =>
            updateProfile((prev) => ({
              ...prev,
              showRightIcons: !prev.showRightIcons,
            }))
          }
          className="w-full min-h-[42px] sm:min-h-[36px] px-3 flex items-center justify-between gap-2 text-xs font-medium cursor-pointer hover:bg-[var(--bg-surface-subtle)] transition-colors"
          style={{
            color: "var(--text-primary)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <span>Right Type Icons</span>
          <ToggleSwitch checked={profile.showRightIcons} />
        </button>

        <button
          type="button"
          role="switch"
          aria-checked={profile.swipeRowsEnabled}
          onClick={() =>
            updateProfile((prev) => ({
              ...prev,
              swipeRowsEnabled: !prev.swipeRowsEnabled,
            }))
          }
          className="w-full min-h-[42px] sm:min-h-[36px] px-3 flex items-center justify-between gap-2 text-xs font-medium cursor-pointer hover:bg-[var(--bg-surface-subtle)] transition-colors"
          style={{
            color: "var(--text-primary)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="text-left">
            <div>Swipeable Rows</div>
            <div
              className="text-[10px] font-normal"
              style={{ color: "var(--text-muted)" }}
            >
              Touch swipe left or right for row actions
            </div>
          </div>
          <ToggleSwitch checked={profile.swipeRowsEnabled} />
        </button>

        {!isMainBucket && (
          <button
            type="button"
            role="switch"
            aria-checked={displaySettings.groupArchiveByDate}
            onClick={() =>
              onUpdateDisplaySettings((prev) => ({
                ...prev,
                groupArchiveByDate: !prev.groupArchiveByDate,
              }))
            }
            className="w-full min-h-[42px] sm:min-h-[36px] px-3 flex items-center justify-between gap-2 text-xs font-medium cursor-pointer hover:bg-[var(--bg-surface-subtle)] transition-colors"
            style={{
              color: "var(--text-primary)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <span>Group by Date</span>
            <ToggleSwitch checked={displaySettings.groupArchiveByDate} />
          </button>
        )}
      </div>

      {/* Expandable Sub-group: Task Checklist */}
      <div
        className="rounded-xl border overflow-hidden"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <button
          type="button"
          aria-expanded={checklistExpanded}
          onClick={() => setChecklistExpanded((v) => !v)}
          className="w-full min-h-[44px] sm:min-h-[38px] px-3 flex items-center justify-between gap-2 text-xs font-semibold cursor-pointer hover:bg-[var(--bg-surface-subtle)] transition-colors"
          style={{ color: "var(--text-primary)" }}
        >
          <span className="inline-flex items-center gap-2">
            <ListChecks
              className="w-3.5 h-3.5 shrink-0"
              style={{ color: "var(--accent)" }}
            />
            <span>Task Checklist</span>
          </span>
          <span className="inline-flex items-center gap-1.5 shrink-0">
            <span
              className="px-1.5 py-0.5 rounded-md font-mono tabular-nums text-[10px] font-medium"
              style={{
                backgroundColor: "var(--bg-surface-subtle)",
                color: "var(--text-muted)",
              }}
            >
              {
                [
                  profile.showChecklistBadge,
                  profile.checklistExpandedByDefault,
                  profile.showChecklistSection,
                ].filter(Boolean).length
              }
              /3
            </span>
            <ChevronDown
              className={`w-3.5 h-3.5 transition-transform duration-150 ${
                checklistExpanded ? "rotate-180" : ""
              }`}
              style={{ color: "var(--text-muted)" }}
            />
          </span>
        </button>

        {checklistExpanded && (
          <div
            className="border-t divide-y"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <button
              type="button"
              role="switch"
              aria-checked={profile.showChecklistBadge}
              onClick={() =>
                updateProfile((prev) => ({
                  ...prev,
                  showChecklistBadge: !prev.showChecklistBadge,
                }))
              }
              className="w-full min-h-[42px] sm:min-h-[36px] px-3 flex items-center justify-between gap-2 text-xs font-medium cursor-pointer hover:bg-[var(--bg-surface-subtle)] transition-colors"
              style={{
                color: "var(--text-primary)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <div className="text-left">
                <div>Show Progress Badge</div>
                <div
                  className="text-[10px] font-normal"
                  style={{ color: "var(--text-muted)" }}
                >
                  Display done/total pill on task rows
                </div>
              </div>
              <ToggleSwitch checked={profile.showChecklistBadge} />
            </button>

            <button
              type="button"
              role="switch"
              aria-checked={profile.checklistExpandedByDefault}
              onClick={() =>
                updateProfile((prev) => ({
                  ...prev,
                  checklistExpandedByDefault: !prev.checklistExpandedByDefault,
                }))
              }
              className="w-full min-h-[42px] sm:min-h-[36px] px-3 flex items-center justify-between gap-2 text-xs font-medium cursor-pointer hover:bg-[var(--bg-surface-subtle)] transition-colors"
              style={{
                color: "var(--text-primary)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <div className="text-left">
                <div>Expanded by Default</div>
                <div
                  className="text-[10px] font-normal"
                  style={{ color: "var(--text-muted)" }}
                >
                  Open checklist section on task rows
                </div>
              </div>
              <ToggleSwitch checked={profile.checklistExpandedByDefault} />
            </button>

            <button
              type="button"
              role="switch"
              aria-checked={profile.showChecklistSection}
              onClick={() =>
                updateProfile((prev) => ({
                  ...prev,
                  showChecklistSection: !prev.showChecklistSection,
                }))
              }
              className="w-full min-h-[42px] sm:min-h-[36px] px-3 flex items-center justify-between gap-2 text-xs font-medium cursor-pointer hover:bg-[var(--bg-surface-subtle)] transition-colors"
              style={{
                color: "var(--text-primary)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <div className="text-left">
                <div>Show Expand Section</div>
                <div
                  className="text-[10px] font-normal"
                  style={{ color: "var(--text-muted)" }}
                >
                  Hide or reveal inline checklists on rows
                </div>
              </div>
              <ToggleSwitch checked={profile.showChecklistSection} />
            </button>
          </div>
        )}
      </div>

      {/* Expandable Sub-group: Row Timestamps & Metadata */}
      <div
        className="rounded-xl border overflow-hidden"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <button
          type="button"
          aria-expanded={fieldsExpanded}
          onClick={() => setFieldsExpanded((v) => !v)}
          className="w-full min-h-[44px] sm:min-h-[38px] px-3 flex items-center justify-between gap-2 text-xs font-semibold cursor-pointer hover:bg-[var(--bg-surface-subtle)] transition-colors"
          style={{ color: "var(--text-primary)" }}
        >
          <span>Row Timestamps &amp; Metadata</span>
          <span className="inline-flex items-center gap-1.5 shrink-0">
            <span
              className="px-1.5 py-0.5 rounded-md font-mono tabular-nums text-[10px] font-medium"
              style={{
                backgroundColor: "var(--bg-surface-subtle)",
                color: "var(--text-muted)",
              }}
            >
              R:{rightCount} · B:{belowCount}
            </span>
            <ChevronDown
              className={`w-3.5 h-3.5 transition-transform duration-150 ${
                fieldsExpanded ? "rotate-180" : ""
              }`}
              style={{ color: "var(--text-muted)" }}
            />
          </span>
        </button>

        {fieldsExpanded && (
          <div
            className="border-t px-2.5 pb-2.5 pt-2 space-y-2.5"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            {/* Independent Zone Switcher */}
            <div
              className="grid grid-cols-2 p-0.5 rounded-lg border"
              style={{
                backgroundColor: "var(--bg-surface-subtle)",
                borderColor: "var(--border-subtle)",
              }}
              role="tablist"
              aria-label="Row display zone"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeZone === "right"}
                onClick={() => setActiveZone("right")}
                className="h-7 px-2 rounded-md text-[11px] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                style={{
                  backgroundColor:
                    activeZone === "right"
                      ? "var(--bg-elevated)"
                      : "transparent",
                  color:
                    activeZone === "right"
                      ? "var(--text-primary)"
                      : "var(--text-muted)",
                  fontWeight: activeZone === "right" ? 600 : 500,
                  boxShadow:
                    activeZone === "right"
                      ? "0 1px 2px rgba(0,0,0,0.08)"
                      : "none",
                }}
              >
                <span>Right Zone</span>
                <span className="font-mono tabular-nums text-[10px] opacity-75">
                  {rightCount}
                </span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeZone === "below"}
                onClick={() => setActiveZone("below")}
                className="h-7 px-2 rounded-md text-[11px] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                style={{
                  backgroundColor:
                    activeZone === "below"
                      ? "var(--bg-elevated)"
                      : "transparent",
                  color:
                    activeZone === "below"
                      ? "var(--text-primary)"
                      : "var(--text-muted)",
                  fontWeight: activeZone === "below" ? 600 : 500,
                  boxShadow:
                    activeZone === "below"
                      ? "0 1px 2px rgba(0,0,0,0.08)"
                      : "none",
                }}
              >
                <span>Below Line</span>
                <span className="font-mono tabular-nums text-[10px] opacity-75">
                  {belowCount}
                </span>
              </button>
            </div>

            {/* Timestamps group */}
            <div className="space-y-0.5">
              <div
                className="px-1 pb-0.5 text-[10px] font-mono uppercase tracking-wider"
                style={{ color: "var(--text-muted)" }}
              >
                Timestamps
              </div>
              {TIMESTAMP_FIELD_ITEMS.map((item) => {
                const checked = activeZoneFields[item.key];
                return (
                  <button
                    key={item.key}
                    type="button"
                    role="switch"
                    aria-checked={checked}
                    onClick={() => toggleZoneField(activeZone, item.key)}
                    className="w-full min-h-[38px] sm:min-h-[32px] px-1.5 rounded-lg flex items-center justify-between gap-2 text-xs font-medium cursor-pointer hover:bg-[var(--bg-surface-subtle)] transition-colors"
                    style={{ color: "var(--text-primary)" }}
                  >
                    <span className="inline-flex items-center gap-2 min-w-0">
                      {item.renderIcon()}
                      <span className="truncate">{item.label}</span>
                    </span>
                    <ToggleSwitch checked={checked} />
                  </button>
                );
              })}
            </div>

            {/* Metadata group */}
            <div
              className="border-t pt-2 space-y-0.5"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <div
                className="px-1 pb-0.5 text-[10px] font-mono uppercase tracking-wider"
                style={{ color: "var(--text-muted)" }}
              >
                Metadata
              </div>
              {METADATA_FIELD_ITEMS.map((item) => {
                const checked = activeZoneFields[item.key];
                return (
                  <button
                    key={item.key}
                    type="button"
                    role="switch"
                    aria-checked={checked}
                    onClick={() => toggleZoneField(activeZone, item.key)}
                    className="w-full min-h-[38px] sm:min-h-[32px] px-1.5 rounded-lg flex items-center justify-between gap-2 text-xs font-medium cursor-pointer hover:bg-[var(--bg-surface-subtle)] transition-colors"
                    style={{ color: "var(--text-primary)" }}
                  >
                    <span className="inline-flex items-center gap-2 min-w-0">
                      {item.renderIcon()}
                      <span className="truncate">{item.label}</span>
                    </span>
                    <ToggleSwitch checked={checked} />
                  </button>
                );
              })}
            </div>

            {/* Below Line uniform height control */}
            {activeZone === "below" && (
              <div
                className="border-t pt-2"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <button
                  type="button"
                  role="switch"
                  aria-checked={profile.uniformBelowHeight}
                  onClick={() =>
                    updateProfile((prev) => ({
                      ...prev,
                      uniformBelowHeight: !prev.uniformBelowHeight,
                    }))
                  }
                  className="w-full min-h-[40px] sm:min-h-[34px] px-1.5 rounded-lg flex items-center justify-between gap-2 text-xs font-medium cursor-pointer hover:bg-[var(--bg-surface-subtle)] transition-colors"
                  style={{ color: "var(--text-primary)" }}
                >
                  <div className="text-left min-w-0">
                    <div>Uniform row height</div>
                    <div
                      className="text-[10px] font-normal truncate"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Keep — placeholder when empty
                    </div>
                  </div>
                  <ToggleSwitch checked={profile.uniformBelowHeight} />
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );

  const renderMainSegmentedTabs = (compact: boolean) =>
    isMainBucket ? (
      <div
        className="grid grid-cols-2 p-0.5 rounded-xl border"
        style={{
          backgroundColor: "var(--bg-surface-subtle)",
          borderColor: "var(--border-subtle)",
        }}
        role="tablist"
        aria-label="Menu sections"
      >
        {(
          [
            { id: "actions", label: "Actions" },
            { id: "display", label: "Display" },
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
              className={`${compact ? "h-7" : "h-8"} rounded-lg text-xs transition-colors cursor-pointer`}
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
    ) : null;

  const menuBody =
    isMainBucket && activeTab === "actions"
      ? renderActionsSection()
      : renderDisplaySection();

  return (
    <div ref={anchorRef} className="order-3 sm:order-2 relative shrink-0">
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={onToggleOpen}
        className="h-[34px] sm:h-8 px-2 sm:px-2.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-colors hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
        style={{
          backgroundColor: open ? "var(--bg-elevated)" : "var(--bg-surface)",
          borderColor: open ? "var(--accent)" : "var(--border-subtle)",
          color: "var(--text-primary)",
        }}
      >
        <SlidersHorizontal
          className="w-3.5 h-3.5 shrink-0"
          style={{ color: "var(--accent)" }}
        />
        {isMainBucket ? (
          <>
            <span className="sm:hidden">Actions</span>
            <span className="hidden sm:inline">Page Actions</span>
          </>
        ) : (
          <span>Display</span>
        )}
        <ChevronDown
          className={`w-3.5 h-3.5 transition-transform duration-150 ${
            open ? "rotate-180" : ""
          }`}
          style={{ color: "var(--text-muted)" }}
        />
      </button>

      {/* Desktop Floating Popover */}
      {open && (
        <div
          role="dialog"
          aria-label={sheetTitle}
          className="hidden sm:flex flex-col absolute right-0 sm:right-auto sm:left-0 top-full mt-1.5 w-[336px] max-h-[min(78vh,640px)] rounded-xl border overflow-hidden z-40 animate-in fade-in zoom-in-95 duration-150"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-strong)",
            boxShadow: "var(--shadow-popover)",
          }}
        >
          <div
            className="px-2.5 pt-2.5 pb-2 border-b shrink-0"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            {isMainBucket ? (
              renderMainSegmentedTabs(true)
            ) : (
              <div className="flex items-center justify-between px-1">
                <span
                  className="text-xs font-semibold"
                  style={{ color: "var(--text-primary)" }}
                >
                  {sheetTitle}
                </span>
              </div>
            )}
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto p-2.5">
            {menuBody}
          </div>
        </div>
      )}

      {/* Mobile Bottom Sheet (Portaled out of sticky toolbar) */}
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
              aria-label={sheetTitle}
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
                className="px-4 pb-2.5 space-y-2.5 border-b shrink-0"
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
                      {sheetTitle}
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

                {renderMainSegmentedTabs(false)}
              </div>

              {/* Scrollable Sheet Body */}
              <div className="flex-1 min-h-0 overflow-y-auto px-4 py-3 pb-[calc(1rem+env(safe-area-inset-bottom,0px))]">
                {menuBody}
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
};
