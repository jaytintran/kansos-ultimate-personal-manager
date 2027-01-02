import React, { useEffect, useRef, useState } from "react";
import { CheckSquare, X } from "lucide-react";
import {
  TagChipEditor,
  type TagChipMode,
  type TagChipSuggestionInput,
} from "./TagChipEditor";

export interface UnifiedBulkBarProps {
  selectedCount: number;
  totalVisibleCount: number;
  onSelectAll: () => void;
  onClearSelection: () => void;
  onInvertSelection?: () => void;
  onExitMode?: () => void;
  /** Primary & secondary actions (right cluster; wraps cleanly onto up to 2 rows) */
  actions: React.ReactNode;
  /** Optional anchored popover rendered cleanly above the dock (e.g. Tag editor popover) */
  popover?: React.ReactNode;
  /** Positioning mode: absolute inside a scroll workspace or fixed to viewport */
  positionMode?: "absolute" | "fixed";
  bottomClassName?: string;
  maxWidthClassName?: string;
  ariaLabel?: string;
  /** Extra label noun (e.g. "items", "notes", "chats", "streams") */
  itemLabel?: string;
}

export const UnifiedBulkBar: React.FC<UnifiedBulkBarProps> = ({
  selectedCount,
  totalVisibleCount,
  onSelectAll,
  onClearSelection,
  onInvertSelection,
  onExitMode,
  actions,
  popover,
  positionMode = "absolute",
  bottomClassName = "bottom-3",
  maxWidthClassName = "max-w-4xl",
  ariaLabel = "Bulk selection actions",
  itemLabel,
}) => {
  const allSelected =
    totalVisibleCount > 0 && selectedCount >= totalVisibleCount;

  const wrapperClass =
    positionMode === "fixed"
      ? `pointer-events-none fixed inset-x-0 ${bottomClassName} z-40 flex justify-center px-3`
      : `pointer-events-none absolute inset-x-0 ${bottomClassName} z-30 flex justify-center px-3`;

  return (
    <div className={wrapperClass}>
      <div className={`pointer-events-auto relative w-full ${maxWidthClassName}`}>
        {popover && (
          <div className="absolute bottom-[calc(100%+8px)] right-0 left-0 sm:left-auto sm:w-[380px] z-50">
            {popover}
          </div>
        )}

        <div
          role="region"
          aria-label={ariaLabel}
          className="rounded-2xl border px-3.5 py-2.5 flex flex-col md:flex-row md:items-center md:justify-between gap-2.5 backdrop-blur-md"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-strong)",
            boxShadow: "var(--shadow-popover)",
          }}
        >
          {/* Left cluster: selection state & quick toggles (wraps up to 2 rows gracefully) */}
          <div className="flex flex-wrap items-center gap-1.5 min-w-0 md:max-w-[44%]">
            <span
              className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg font-mono tabular-nums text-xs font-semibold shrink-0"
              style={{
                backgroundColor: "var(--accent-soft)",
                color: "var(--accent)",
              }}
            >
              {selectedCount} selected
              {itemLabel && (
                <span className="font-sans font-medium opacity-80 hidden sm:inline">
                  {itemLabel}
                </span>
              )}
            </span>

            {totalVisibleCount > 0 && (
              <button
                type="button"
                onClick={allSelected ? onClearSelection : onSelectAll}
                className="h-7 px-2.5 rounded-lg text-xs font-medium inline-flex items-center gap-1 transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer whitespace-nowrap"
                style={{ color: "var(--text-secondary)" }}
              >
                <CheckSquare className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {allSelected
                    ? "Deselect all"
                    : `Select all (${totalVisibleCount})`}
                </span>
              </button>
            )}

            {onInvertSelection && totalVisibleCount > 0 && (
              <button
                type="button"
                onClick={onInvertSelection}
                className="h-7 px-2 rounded-lg text-xs font-medium transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer whitespace-nowrap"
                style={{ color: "var(--text-muted)" }}
              >
                Invert
              </button>
            )}

            {selectedCount > 0 && !allSelected && (
              <button
                type="button"
                onClick={onClearSelection}
                className="h-7 px-2 rounded-lg text-xs font-medium transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer whitespace-nowrap"
                style={{ color: "var(--text-muted)" }}
              >
                Clear
              </button>
            )}

            {onExitMode && (
              <button
                type="button"
                onClick={onExitMode}
                aria-label="Exit bulk selection"
                title="Exit bulk selection"
                className="h-7 w-7 rounded-lg inline-flex items-center justify-center transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0 md:ml-0 ml-auto"
                style={{ color: "var(--text-muted)" }}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Right cluster: actions (wraps cleanly onto up to 2 rows instead of cramming) */}
          <div className="flex flex-wrap items-center md:justify-end gap-1.5 min-w-0 flex-1">
            {actions}
          </div>
        </div>
      </div>
    </div>
  );
};

export interface BulkBarButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "default" | "primary" | "danger" | "active";
  icon?: React.ReactNode;
}

export const BulkBarButton: React.FC<BulkBarButtonProps> = ({
  variant = "default",
  icon,
  children,
  className = "",
  style,
  ...props
}) => {
  const palette: React.CSSProperties =
    variant === "primary"
      ? {
          backgroundColor: "var(--accent)",
          borderColor: "var(--accent)",
          color: "var(--accent-fg)",
        }
      : variant === "danger"
        ? {
            backgroundColor: "var(--bg-surface)",
            borderColor: "color-mix(in srgb, var(--danger) 30%, var(--border-subtle))",
            color: "var(--danger)",
          }
        : variant === "active"
          ? {
              backgroundColor: "var(--accent-soft)",
              borderColor: "var(--accent)",
              color: "var(--accent)",
            }
          : {
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
            };

  return (
    <button
      type="button"
      className={`h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-colors disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer ${
        variant === "primary"
          ? "hover:opacity-95"
          : "hover:bg-[var(--bg-surface-hover)] hover:border-[var(--border-strong)]"
      } ${className}`}
      style={{ ...palette, ...style }}
      {...props}
    >
      {icon && <span className="shrink-0 inline-flex items-center">{icon}</span>}
      <span>{children}</span>
    </button>
  );
};

export interface UnifiedBulkTagPopoverProps {
  selectedCount: number;
  suggestions: TagChipSuggestionInput[];
  quickSuggestions?: TagChipSuggestionInput[];
  kind?: "tags" | "topics";
  initialMode?: TagChipMode;
  onApply: (tags: string[], mode: TagChipMode) => void;
  onClose: () => void;
  lowercase?: boolean;
}

export const UnifiedBulkTagPopover: React.FC<UnifiedBulkTagPopoverProps> = ({
  selectedCount,
  suggestions,
  quickSuggestions,
  kind = "tags",
  initialMode = "add",
  onApply,
  onClose,
  lowercase = false,
}) => {
  const [tags, setTags] = useState<string[]>([]);
  const [mode, setMode] = useState<TagChipMode>(initialMode);
  const panelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const canApply =
    selectedCount > 0 && (mode === "replace" || tags.length > 0);

  return (
    <div
      ref={panelRef}
      role="dialog"
      aria-label={`Bulk edit ${kind}`}
      className="rounded-2xl border p-3.5 space-y-3"
      style={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-strong)",
        boxShadow: "var(--shadow-popover)",
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div
            className="text-xs font-semibold"
            style={{ color: "var(--text-primary)" }}
          >
            Edit {kind === "topics" ? "Topics" : "Tags"} ({selectedCount}{" "}
            selected)
          </div>
          <div
            className="text-[11px]"
            style={{ color: "var(--text-muted)" }}
          >
            Click a chip to edit, drag to reorder, or pick from suggestions.
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close tag editor"
          className="h-7 w-7 rounded-lg inline-flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
          style={{ color: "var(--text-muted)" }}
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <TagChipEditor
        kind={kind}
        values={tags}
        onChange={setTags}
        suggestions={suggestions}
        quickSuggestions={quickSuggestions}
        quickSuggestionsLabel="On selected items"
        bulkMode={mode}
        onBulkModeChange={setMode}
        lowercase={lowercase}
        autoFocus
        popoverPlacement="top"
      />

      <div className="flex items-center justify-end gap-2 pt-1">
        <button
          type="button"
          onClick={onClose}
          className="h-8 px-3 rounded-lg text-xs font-medium hover:bg-[var(--bg-surface-hover)] cursor-pointer"
          style={{ color: "var(--text-secondary)" }}
        >
          Cancel
        </button>
        <button
          type="button"
          disabled={!canApply}
          onClick={() => {
            if (!canApply) return;
            onApply(tags, mode);
            onClose();
          }}
          className="h-8 px-3.5 rounded-lg text-xs font-semibold disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
          style={{
            backgroundColor:
              mode === "remove" ? "var(--danger)" : "var(--accent)",
            color: mode === "remove" ? "#fff" : "var(--accent-fg)",
          }}
        >
          {mode === "add"
            ? "Add Tags"
            : mode === "remove"
              ? "Remove Tags"
              : tags.length === 0
                ? "Clear All Tags"
                : "Replace Tags"}
        </button>
      </div>
    </div>
  );
};

export interface UnifiedBulkEditModalProps {
  open: boolean;
  title: string;
  selectedCount: number;
  changeCount: number;
  onClose: () => void;
  onApply: () => void;
  applyLabel?: string;
  children: React.ReactNode;
}

export const UnifiedBulkEditModal: React.FC<UnifiedBulkEditModalProps> = ({
  open,
  title,
  selectedCount,
  changeCount,
  onClose,
  onApply,
  applyLabel,
  children,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-black/45 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="w-full max-w-lg max-h-[85vh] rounded-2xl border flex flex-col overflow-hidden"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-strong)",
          boxShadow: "var(--shadow-popover)",
        }}
      >
        <div
          className="px-4 py-3 border-b flex items-center justify-between gap-3 shrink-0"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div className="min-w-0">
            <h2
              className="text-sm font-semibold truncate"
              style={{ color: "var(--text-primary)" }}
            >
              {title}
            </h2>
            <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
              Toggle only the fields you want to overwrite on {selectedCount}{" "}
              selected {selectedCount === 1 ? "item" : "items"}.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close bulk edit modal"
            className="h-8 w-8 rounded-lg inline-flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
            style={{ color: "var(--text-muted)" }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3">{children}</div>

        <div
          className="px-4 py-3 border-t flex items-center justify-between gap-3 shrink-0"
          style={{
            borderColor: "var(--border-subtle)",
            backgroundColor: "var(--bg-surface)",
          }}
        >
          <span
            className="text-[11px] font-mono tabular-nums"
            style={{ color: "var(--text-muted)" }}
          >
            {changeCount} {changeCount === 1 ? "field" : "fields"} updating
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-8 px-3 rounded-lg text-xs font-medium hover:bg-[var(--bg-surface-hover)] cursor-pointer"
              style={{ color: "var(--text-secondary)" }}
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={changeCount === 0 || selectedCount === 0}
              onClick={onApply}
              className="h-8 px-4 rounded-lg text-xs font-semibold disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-fg)",
              }}
            >
              {applyLabel ?? `Apply to ${selectedCount}`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export interface BulkEditFieldRowProps {
  label: string;
  enabled: boolean;
  onToggle: (enabled: boolean) => void;
  children: React.ReactNode;
}

export const BulkEditFieldRow: React.FC<BulkEditFieldRowProps> = ({
  label,
  enabled,
  onToggle,
  children,
}) => (
  <div
    className="rounded-xl border p-3 space-y-2 transition-colors"
    style={{
      backgroundColor: enabled ? "var(--bg-surface)" : "transparent",
      borderColor: enabled ? "var(--accent)" : "var(--border-subtle)",
    }}
  >
    <label className="flex items-center gap-2 cursor-pointer select-none">
      <input
        type="checkbox"
        checked={enabled}
        onChange={(e) => onToggle(e.target.checked)}
        className="w-3.5 h-3.5 rounded accent-[var(--accent)] cursor-pointer"
      />
      <span
        className="text-xs font-semibold"
        style={{
          color: enabled ? "var(--text-primary)" : "var(--text-secondary)",
        }}
      >
        {label}
      </span>
    </label>
    <div className={enabled ? "" : "opacity-50 pointer-events-none"}>
      {children}
    </div>
  </div>
);
