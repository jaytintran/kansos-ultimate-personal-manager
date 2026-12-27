import React, { useEffect, useState } from "react";
import { Check, Layers, RotateCcw, Settings2, Sliders, Type, X } from "lucide-react";

export type GlobalSettingsTabId = "layout" | "type" | "elements";

export interface GlobalViewSettingsSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle: string;
  ariaLabel: string;
  onResetAll: () => void;
  onApplyToAll?: () => void;
  applyToAllLabel?: string;
  applyToAllDescription?: string;
  layoutContent: React.ReactNode;
  typeContent: React.ReactNode;
  elementsContent: React.ReactNode;
}

const TABS: Array<{
  id: GlobalSettingsTabId;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "layout", label: "Layout", Icon: Layers },
  { id: "type", label: "Type", Icon: Type },
  { id: "elements", label: "Elements", Icon: Sliders },
];

export const GlobalSectionHeading: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => (
  <div
    className="text-[10.5px] font-semibold uppercase tracking-wider"
    style={{ color: "var(--text-muted)" }}
  >
    {children}
  </div>
);

export const GlobalToggleSwitch: React.FC<{
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  description?: string;
}> = ({ checked, onChange, label, description }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    onClick={() => onChange(!checked)}
    className="w-full flex items-center justify-between gap-3 py-1.5 px-2 rounded-lg text-left transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
  >
    <div className="min-w-0">
      <div
        className="text-xs font-medium"
        style={{ color: "var(--text-primary)" }}
      >
        {label}
      </div>
      {description && (
        <div
          className="text-[11px] leading-snug"
          style={{ color: "var(--text-muted)" }}
        >
          {description}
        </div>
      )}
    </div>
    <span
      className="relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors"
      style={{
        backgroundColor: checked
          ? "var(--accent)"
          : "var(--bg-surface-subtle)",
        borderColor: checked ? "var(--accent)" : "var(--border-subtle)",
      }}
    >
      <span
        className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-xs transition-transform ${
          checked ? "translate-x-[18px]" : "translate-x-[3px]"
        }`}
      />
    </span>
  </button>
);

export const GlobalSliderField: React.FC<{
  label: string;
  valueLabel: string;
  min: number;
  max: number;
  step: number;
  value: number;
  disabled?: boolean;
  onChange: (value: number) => void;
}> = ({
  label,
  valueLabel,
  min,
  max,
  step,
  value,
  disabled = false,
  onChange,
}) => (
  <div className="space-y-1">
    <div className="flex items-center justify-between gap-2">
      <span
        className="text-[11px] font-medium"
        style={{ color: "var(--text-secondary)" }}
      >
        {label}
      </span>
      <span
        className="text-[11px] font-mono tabular-nums"
        style={{ color: "var(--text-muted)" }}
      >
        {valueLabel}
      </span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(Number(e.target.value))}
      className="w-full h-1.5 rounded-full appearance-none cursor-pointer accent-[var(--accent)] disabled:opacity-45 disabled:cursor-not-allowed"
      style={{ backgroundColor: "var(--bg-surface-hover)" }}
    />
  </div>
);

export function GlobalSegmentedControl<T extends string | number>({
  label,
  options,
  value,
  onChange,
  columns,
}: {
  label?: string;
  options: Array<{ id: T; label: string; fontFamily?: string }>;
  value: T;
  onChange: (next: T) => void;
  columns?: number;
}) {
  const cols = columns ?? options.length;
  const gridColsClass =
    cols === 2
      ? "grid-cols-2"
      : cols === 3
        ? "grid-cols-3"
        : cols === 4
          ? "grid-cols-4"
          : "grid-cols-3";
  return (
    <div className="space-y-1">
      {label && (
        <span
          className="text-[11px] font-medium block"
          style={{ color: "var(--text-secondary)" }}
        >
          {label}
        </span>
      )}
      <div
        className={`grid ${gridColsClass} gap-1 p-1 rounded-lg border`}
        style={{
          backgroundColor: "var(--bg-surface-subtle)",
          borderColor: "var(--border-subtle)",
        }}
      >
        {options.map((item) => {
          const active = value === item.id;
          return (
            <button
              key={String(item.id)}
              type="button"
              onClick={() => onChange(item.id)}
              aria-pressed={active}
              className="h-7 rounded-md text-[11px] font-medium transition-colors cursor-pointer truncate px-1.5"
              style={{
                fontFamily: item.fontFamily,
                backgroundColor: active ? "var(--bg-surface)" : "transparent",
                color: active ? "var(--accent)" : "var(--text-secondary)",
                boxShadow: active ? "0 1px 2px rgba(0,0,0,0.06)" : undefined,
              }}
            >
              {item.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export const GlobalViewSettingsSheet: React.FC<GlobalViewSettingsSheetProps> = ({
  open,
  onClose,
  title,
  subtitle,
  ariaLabel,
  onResetAll,
  onApplyToAll,
  applyToAllLabel = "Apply to All Scopes",
  applyToAllDescription,
  layoutContent,
  typeContent,
  elementsContent,
}) => {
  const [activeTab, setActiveTab] = useState<GlobalSettingsTabId>("layout");
  const [appliedFlash, setAppliedFlash] = useState(false);

  // Always open on the Layout tab
  useEffect(() => {
    if (open) {
      setActiveTab("layout");
      setAppliedFlash(false);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleApplyToAll = () => {
    if (!onApplyToAll) return;
    onApplyToAll();
    setAppliedFlash(true);
    window.setTimeout(() => setAppliedFlash(false), 1800);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center lg:justify-start lg:items-start lg:pl-[268px] lg:pt-12 p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel}
    >
      <div
        className="fixed inset-0 bg-black/35 sm:bg-black/25 lg:bg-black/10"
        onClick={onClose}
      />

      <div
        className="relative z-10 w-full max-w-full sm:max-w-[392px] max-h-[88dvh] sm:max-h-[82vh] flex flex-col rounded-t-2xl sm:rounded-2xl border overflow-hidden pb-[env(safe-area-inset-bottom,0px)] sm:pb-0 animate-in slide-in-from-bottom-4 sm:fade-in sm:zoom-in-95 duration-200"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-strong)",
          boxShadow: "var(--shadow-popover)",
        }}
      >
        {/* Mobile Drag Handle */}
        <div className="sm:hidden flex justify-center pt-2.5 pb-0.5 shrink-0">
          <div
            className="w-10 h-1 rounded-full"
            style={{ backgroundColor: "var(--border-strong)" }}
          />
        </div>

        {/* Header: Icon + Title + Reset All + Close */}
        <div
          className="shrink-0 px-4 py-3 border-b flex items-center justify-between gap-2"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <Settings2
              className="w-4 h-4 shrink-0"
              style={{ color: "var(--accent)" }}
            />
            <div className="min-w-0">
              <h3 className="font-display text-xs font-semibold tracking-tight truncate">
                {title}
              </h3>
              <p
                className="text-[11px] truncate"
                style={{ color: "var(--text-muted)" }}
              >
                {subtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={onResetAll}
              title="Reset all global settings to default"
              className="h-9 sm:h-7 px-2.5 sm:px-2 rounded-lg text-[11px] font-medium inline-flex items-center gap-1 transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer whitespace-nowrap"
              style={{ color: "var(--accent)" }}
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset All</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label={`Close ${title}`}
              className="h-9 w-9 sm:h-7 sm:w-7 rounded-lg flex items-center justify-center transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
              style={{ color: "var(--text-muted)" }}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Segmented Tabs: Layout | Type | Elements */}
        <div
          className="shrink-0 px-4 pt-2.5 pb-2 border-b"
          style={{
            borderColor: "var(--border-subtle)",
            backgroundColor: "var(--bg-surface)",
          }}
        >
          <div
            role="tablist"
            aria-label={`${title} sections`}
            className="grid grid-cols-3 gap-1 p-1 rounded-xl border"
            style={{
              backgroundColor: "var(--bg-surface-subtle)",
              borderColor: "var(--border-subtle)",
            }}
          >
            {TABS.map(({ id, label, Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(id)}
                  className="h-8 sm:h-7 px-2 rounded-lg text-[11.5px] font-medium inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                  style={{
                    backgroundColor: active
                      ? "var(--bg-surface)"
                      : "transparent",
                    color: active ? "var(--accent)" : "var(--text-secondary)",
                    boxShadow: active
                      ? "0 1px 2px rgba(0,0,0,0.08)"
                      : undefined,
                  }}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Active Tab Body */}
        <div
          role="tabpanel"
          className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3.5 text-xs"
        >
          {activeTab === "layout" && layoutContent}
          {activeTab === "type" && typeContent}
          {activeTab === "elements" && elementsContent}
        </div>

        {/* Sticky Global Apply to All Footer */}
        {onApplyToAll && (
          <div
            className="shrink-0 px-4 py-2.5 border-t flex items-center justify-between gap-3"
            style={{
              borderColor: "var(--border-subtle)",
              backgroundColor: "var(--bg-surface)",
            }}
          >
            <div className="min-w-0">
              <p
                className="text-[11px] leading-snug"
                style={{ color: "var(--text-muted)" }}
              >
                {applyToAllDescription ||
                  "Applies these defaults to all existing views and overrides."}
              </p>
            </div>
            <button
              type="button"
              onClick={handleApplyToAll}
              className="h-8 sm:h-7 px-3 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
              style={{
                backgroundColor: appliedFlash
                  ? "var(--accent-soft)"
                  : "var(--accent)",
                borderColor: "var(--accent)",
                color: appliedFlash ? "var(--accent)" : "var(--accent-fg)",
              }}
            >
              {appliedFlash && <Check className="w-3.5 h-3.5" />}
              <span>{appliedFlash ? "Applied" : applyToAllLabel}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
