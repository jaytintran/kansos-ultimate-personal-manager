import React, { useEffect, useRef, useState } from "react";
import {
  LayoutGrid,
  ListFilter,
  Plus,
  Search,
  Settings,
  SlidersHorizontal,
  X,
} from "lucide-react";

export interface WorkspaceSidebarHeaderProps {
  label?: string;
  onOpenSettings?: () => void;
  settingsTitle?: string;
  onOpenDisplayGrid?: () => void;
  displayGridTitle?: string;
  extraActions?: React.ReactNode;
  onCreate?: () => void;
  createTitle?: string;
  createAriaLabel?: string;
  isCompact?: boolean;
}

/**
 * Shared top header row for Notes, AI Vault, and Lists sidebars.
 * Standardized h-9 row with WORKSPACE title and Gear / Display Grid / (+ optional extras) / Plus icons.
 */
export const WorkspaceSidebarHeader: React.FC<WorkspaceSidebarHeaderProps> = ({
  label = "Workspace",
  onOpenSettings,
  settingsTitle = "Settings",
  onOpenDisplayGrid,
  displayGridTitle = "Global Display",
  extraActions,
  onCreate,
  createTitle = "Create New",
  createAriaLabel,
  isCompact = false,
}) => {
  return (
    <div
      className="h-9 px-3 flex items-center justify-between gap-1.5 border-b shrink-0"
      style={{ borderColor: "var(--border-subtle)" }}
    >
      <span
        className="text-xs font-semibold tracking-wide uppercase truncate min-w-0"
        style={{ color: "var(--text-muted)" }}
      >
        {label}
      </span>
      <div
        className={`flex items-center shrink-0 ${
          isCompact ? "gap-0" : "gap-0.5"
        }`}
      >
        {onOpenSettings && (
          <button
            type="button"
            onClick={onOpenSettings}
            title={settingsTitle}
            aria-label={settingsTitle}
            className={`${
              isCompact ? "h-6.5 w-6.5" : "h-7 w-7"
            } flex items-center justify-center rounded-md transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0`}
            style={{ color: "var(--text-secondary)" }}
          >
            <Settings className="w-3.5 h-3.5" />
          </button>
        )}
        {onOpenDisplayGrid && (
          <button
            type="button"
            onClick={onOpenDisplayGrid}
            title={displayGridTitle}
            aria-label={displayGridTitle}
            className={`${
              isCompact ? "h-6.5 w-6.5" : "h-7 w-7"
            } flex items-center justify-center rounded-md transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0`}
            style={{ color: "var(--text-secondary)" }}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
          </button>
        )}
        {extraActions}
        {onCreate && (
          <button
            type="button"
            onClick={onCreate}
            title={createTitle}
            aria-label={createAriaLabel || createTitle}
            className={`${
              isCompact ? "h-6.5 w-6.5" : "h-7 w-7"
            } flex items-center justify-center rounded-md transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0`}
            style={{ color: "var(--text-secondary)" }}
          >
            <Plus className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );
};

export type SidebarSearchMode = "master" | "local";

export interface WorkspaceSidebarDualSearchProps {
  storageKey?: string;
  isMobile?: boolean;
  masterPlaceholder?: string;
  localPlaceholder?: string;
  localQuery: string;
  onLocalQueryChange: (next: string) => void;
  onOpenMasterSearch?: () => void;
  modeOverride?: SidebarSearchMode;
  onModeChange?: (mode: SidebarSearchMode) => void;
}

/**
 * Shared dual-mode sidebar search bar:
 * Defaults to a Master Search modal trigger (⌘K) with an inline toggle
 * to switch into a live Local Sidebar Filter input.
 */
export const WorkspaceSidebarDualSearch: React.FC<
  WorkspaceSidebarDualSearchProps
> = ({
  storageKey,
  isMobile = false,
  masterPlaceholder = "Master Search",
  localPlaceholder = "Filter Sidebar...",
  localQuery,
  onLocalQueryChange,
  onOpenMasterSearch,
  modeOverride,
  onModeChange,
}) => {
  const [internalMode, setInternalMode] = useState<SidebarSearchMode>(() => {
    if (!storageKey || typeof localStorage === "undefined") return "master";
    try {
      return localStorage.getItem(storageKey) === "local" ? "local" : "master";
    } catch {
      return "master";
    }
  });
  const inputRef = useRef<HTMLInputElement | null>(null);
  const mode = modeOverride ?? internalMode;

  const setMode = (next: SidebarSearchMode) => {
    if (modeOverride === undefined) {
      setInternalMode(next);
    }
    onModeChange?.(next);
    if (storageKey && typeof localStorage !== "undefined") {
      try {
        localStorage.setItem(storageKey, next);
      } catch {
        // ignore storage errors
      }
    }
    if (next === "local") {
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  };

  const toggleMode = () => {
    if (mode === "master") {
      setMode("local");
    } else {
      if (localQuery) onLocalQueryChange("");
      setMode("master");
    }
  };

  const containerClass = isMobile ? "h-9 px-2.5" : "h-8 px-2";
  const bg = isMobile ? "var(--bg-surface)" : "var(--bg-canvas)";

  return (
    <div
      className={
        isMobile ? "px-4 pt-3 pb-1 shrink-0" : "px-2.5 pt-2.5 pb-1 shrink-0"
      }
    >
      <div
        className={`w-full ${containerClass} rounded-lg border flex items-center gap-1.5 transition-colors`}
        style={{
          backgroundColor: bg,
          borderColor:
            mode === "local" && localQuery.trim()
              ? "var(--accent)"
              : "var(--border-subtle)",
        }}
      >
        {mode === "master" ? (
          <button
            type="button"
            onClick={() => onOpenMasterSearch?.()}
            title={`${masterPlaceholder} (Ctrl+K)`}
            aria-label={masterPlaceholder}
            className="flex-1 min-w-0 h-full flex items-center justify-between gap-2 text-left cursor-pointer group"
          >
            <span className="flex items-center gap-2 min-w-0">
              <Search
                className={isMobile ? "w-4 h-4 shrink-0" : "w-3.5 h-3.5 shrink-0"}
                style={{ color: "var(--text-muted)" }}
              />
              <span
                className={`font-medium truncate ${
                  isMobile ? "text-[13px]" : "text-xs"
                }`}
                style={{ color: "var(--text-primary)" }}
              >
                {masterPlaceholder}
              </span>
            </span>
            {!isMobile && (
              <kbd
                className="text-[10px] font-mono px-1 rounded border shrink-0 opacity-85"
                style={{
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-muted)",
                }}
              >
                ⌘K
              </kbd>
            )}
          </button>
        ) : (
          <div className="flex-1 min-w-0 h-full flex items-center gap-2">
            <Search
              className={isMobile ? "w-4 h-4 shrink-0" : "w-3.5 h-3.5 shrink-0"}
              style={{ color: "var(--accent)" }}
            />
            <input
              ref={inputRef}
              type="text"
              value={localQuery}
              onChange={(e) => onLocalQueryChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  if (localQuery) {
                    onLocalQueryChange("");
                  } else {
                    setMode("master");
                  }
                }
              }}
              placeholder={localPlaceholder}
              aria-label={localPlaceholder}
              className={`flex-1 min-w-0 bg-transparent outline-none placeholder:opacity-65 ${
                isMobile ? "text-base sm:text-[13px]" : "text-xs"
              }`}
              style={{ color: "var(--text-primary)" }}
            />
            {localQuery && (
              <button
                type="button"
                onClick={() => onLocalQueryChange("")}
                aria-label="Clear filter"
                className="h-5 w-5 flex items-center justify-center rounded hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
                style={{ color: "var(--text-muted)" }}
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
        )}

        <div
          className="h-4 w-px shrink-0"
          style={{ backgroundColor: "var(--border-subtle)" }}
        />

        <button
          type="button"
          onClick={toggleMode}
          title={
            mode === "master"
              ? "Switch to Local Sidebar Filter"
              : "Switch to Master Search (⌘K)"
          }
          aria-label={
            mode === "master"
              ? "Switch to local sidebar filter"
              : "Switch to master search"
          }
          aria-pressed={mode === "local"}
          className={`${
            isMobile ? "h-6.5 w-6.5" : "h-6 w-6"
          } rounded-md flex items-center justify-center transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0`}
          style={{
            backgroundColor:
              mode === "local" ? "var(--accent-soft)" : "transparent",
            color: mode === "local" ? "var(--accent)" : "var(--text-muted)",
          }}
        >
          <ListFilter className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};

export interface UnifiedViewHeaderBlockProps {
  children: React.ReactNode;
  className?: string;
}

/**
 * Elevated tinted top chrome block shared across Notes, AI Vault, and Lists.
 * Renders Row 1 + Row 2 over --bg-sidebar with a single 1px bottom border.
 */
export const UnifiedViewHeaderBlock: React.FC<UnifiedViewHeaderBlockProps> = ({
  children,
  className = "",
}) => {
  return (
    <div
      className={`shrink-0 relative z-20 px-4 sm:px-5 lg:px-6 border-b ${className}`}
      style={{
        backgroundColor: "var(--bg-sidebar)",
        borderColor: "var(--border-subtle)",
      }}
    >
      {children}
    </div>
  );
};

export interface UnifiedHeaderBreadcrumbRowProps {
  children: React.ReactNode;
  leading?: React.ReactNode;
  search?: React.ReactNode;
  ariaLabel?: string;
  className?: string;
}

/**
 * Compact unified Row 2 breadcrumb & search strip merged into --bg-sidebar
 * with an edge-to-edge 1px horizontal divider separating it from Row 1.
 */
export const UnifiedHeaderBreadcrumbRow: React.FC<
  UnifiedHeaderBreadcrumbRowProps
> = ({
  children,
  leading,
  search,
  ariaLabel = "Current location",
  className = "",
}) => {
  return (
    <div
      className={`-mx-4 sm:-mx-5 lg:-mx-6 px-4 sm:px-5 lg:px-6 border-t flex items-center justify-between gap-2 sm:gap-3 min-h-[38px] py-1.5 text-xs ${className}`}
      style={{ borderColor: "var(--border-subtle)" }}
    >
      <div className="flex items-center gap-1.5 min-w-0 flex-1">
        {leading && <div className="shrink-0 flex items-center">{leading}</div>}
        <nav
          aria-label={ariaLabel}
          className="flex items-center gap-1 flex-nowrap min-w-0 flex-1 overflow-x-auto no-scrollbar whitespace-nowrap"
          style={{ color: "var(--text-muted)" }}
        >
          {children}
        </nav>
      </div>
      {search && <div className="shrink-0 flex items-center">{search}</div>}
    </div>
  );
};

export interface ModeSwitcherOption<T extends string> {
  id: T;
  label: string;
  title?: string;
  icon: React.ComponentType<{ className?: string }>;
}

export interface ModeSegmentedSwitcherProps<T extends string> {
  value: T;
  onChange: (next: T) => void;
  options: ReadonlyArray<ModeSwitcherOption<T>>;
  ariaLabel?: string;
  className?: string;
}

/**
 * Desktop segmented mode switcher matching Notes View north star geometry.
 */
export function ModeSegmentedSwitcher<T extends string>({
  value,
  onChange,
  options,
  ariaLabel = "View Layout",
  className = "hidden sm:inline-flex",
}: ModeSegmentedSwitcherProps<T>) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={`${className} items-center h-8 p-0.5 rounded-lg border shrink-0`}
      style={{
        backgroundColor: "var(--bg-surface)",
        borderColor: "var(--border-subtle)",
      }}
    >
      {options.map((opt) => {
        const Icon = opt.icon;
        const active = value === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => onChange(opt.id)}
            title={opt.title || opt.label}
            aria-label={opt.title || opt.label}
            aria-pressed={active}
            className="h-6.5 px-2 inline-flex items-center gap-1 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap hover:bg-[var(--bg-surface-hover)]"
            style={{
              backgroundColor: active ? "var(--accent-soft)" : "transparent",
              color: active ? "var(--accent)" : "var(--text-muted)",
            }}
          >
            <Icon className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden md:inline">{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export interface DisplayDotButtonProps {
  label?: string;
  icon?: React.ComponentType<{ className?: string }>;
  isOpen: boolean;
  hasChanges: boolean;
  onClick: () => void;
  ariaLabel?: string;
  title?: string;
  className?: string;
  compactOnMobile?: boolean;
}

/**
 * Unified Display / Filter button: no numeric count badge, just a subtle
 * colored accent dot at the top-right corner of the label when non-default.
 */
export const DisplayDotButton: React.FC<DisplayDotButtonProps> = ({
  label = "Display",
  icon: Icon = SlidersHorizontal,
  isOpen,
  hasChanges,
  onClick,
  ariaLabel,
  title,
  className = "",
  compactOnMobile = false,
}) => {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-expanded={isOpen}
      aria-label={ariaLabel || label}
      title={title || label}
      className={`h-8 ${compactOnMobile ? "w-8 justify-center px-0 md:w-auto md:px-2.5" : "px-2.5"} rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer whitespace-nowrap shrink-0 relative ${className}`}
      style={{
        backgroundColor:
          isOpen || hasChanges ? "var(--accent-soft)" : "var(--bg-surface)",
        borderColor:
          isOpen || hasChanges ? "var(--accent)" : "var(--border-subtle)",
        color:
          isOpen || hasChanges ? "var(--accent)" : "var(--text-secondary)",
      }}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" />
      <span className="relative hidden md:inline pr-0.5">
        {label}
        {hasChanges && (
          <span
            aria-hidden="true"
            className="absolute -top-0.5 -right-1.5 w-1.5 h-1.5 rounded-full"
            style={{ backgroundColor: "var(--accent)" }}
          />
        )}
      </span>
      {hasChanges && (
        <span
          aria-hidden="true"
          className="md:hidden absolute top-1 right-1 w-1.5 h-1.5 rounded-full pointer-events-none"
          style={{ backgroundColor: "var(--accent)" }}
        />
      )}
    </button>
  );
};

export interface ExpandableRowSearchProps {
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  scopeSlot?: React.ReactNode;
  inputRef?: React.RefObject<HTMLInputElement | null>;
  alwaysOpen?: boolean;
  className?: string;
}

/**
 * Compact search control for Row 2 across Notes, AI Vault, and Lists.
 * Always displays as a sleek compact input field inside the unified header strip.
 */
export const ExpandableRowSearch: React.FC<ExpandableRowSearchProps> = ({
  value,
  onChange,
  placeholder = "Search...",
  ariaLabel,
  scopeSlot,
  inputRef: externalRef,
  alwaysOpen = true,
  className = "",
}) => {
  const internalRef = useRef<HTMLInputElement | null>(null);
  const inputRef = externalRef ?? internalRef;
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [expanded, setExpanded] = useState(
    () => alwaysOpen || Boolean(value.trim()),
  );
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if ((alwaysOpen || value.trim()) && !expanded) {
      setExpanded(true);
    }
  }, [alwaysOpen, value, expanded]);

  useEffect(() => {
    if (alwaysOpen || !expanded) return;
    const onOutside = (e: MouseEvent) => {
      if (value.trim()) return;
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setExpanded(false);
      }
    };
    document.addEventListener("mousedown", onOutside);
    return () => document.removeEventListener("mousedown", onOutside);
  }, [alwaysOpen, expanded, value]);

  const handleOpen = () => {
    setExpanded(true);
    window.setTimeout(() => inputRef.current?.focus(), 20);
  };

  if (!alwaysOpen && !expanded) {
    return (
      <div ref={containerRef} className={`shrink-0 ${className}`}>
        <button
          type="button"
          onClick={handleOpen}
          title={placeholder}
          aria-label={ariaLabel || placeholder}
          className="h-7 w-7 rounded-lg border flex items-center justify-center transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-muted)",
          }}
        >
          <Search className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  }

  const hasValue = Boolean(value.trim());

  return (
    <div
      ref={containerRef}
      className={`h-7 pl-2.5 pr-1 rounded-lg border flex items-center gap-1.5 transition-colors shrink-0 max-w-full w-[155px] sm:w-[205px] md:w-[230px] ${className}`}
      style={{
        backgroundColor: "var(--bg-surface)",
        borderColor:
          hasValue || focused ? "var(--accent)" : "var(--border-subtle)",
      }}
    >
      <Search
        className="w-3.5 h-3.5 shrink-0"
        style={{
          color: hasValue || focused ? "var(--accent)" : "var(--text-muted)",
        }}
      />
      <input
        ref={inputRef}
        type="text"
        value={value}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            if (value) {
              onChange("");
            } else if (!alwaysOpen) {
              setExpanded(false);
            } else {
              inputRef.current?.blur();
            }
          }
        }}
        placeholder={placeholder}
        aria-label={ariaLabel || placeholder}
        className="flex-1 min-w-0 bg-transparent text-xs outline-none placeholder:opacity-65"
        style={{ color: "var(--text-primary)" }}
      />
      {scopeSlot && (
        <>
          <div
            className="h-3.5 w-px shrink-0"
            style={{ backgroundColor: "var(--border-subtle)" }}
          />
          <div className="shrink-0 flex items-center">{scopeSlot}</div>
        </>
      )}
      {(value || !alwaysOpen) && (
        <button
          type="button"
          onClick={() => {
            if (value) {
              onChange("");
              inputRef.current?.focus();
            } else if (!alwaysOpen) {
              setExpanded(false);
            }
          }}
          title={value ? "Clear Search" : "Close Search"}
          aria-label={value ? "Clear Search" : "Close Search"}
          className="h-5 w-5 flex items-center justify-center rounded hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
          style={{ color: "var(--text-muted)" }}
        >
          <X className="w-3 h-3" />
        </button>
      )}
    </div>
  );
};
