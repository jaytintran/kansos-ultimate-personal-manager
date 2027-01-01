import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ChevronRight,
  FolderTree,
  Home,
  PanelLeft,
} from "lucide-react";
import {
  MobileScopeSearchBar,
  MobileSearchMenuButton,
} from "../workspace/MobileSearchMenu";

export interface ListsMobileBreadcrumbSegment {
  id: string;
  label: string;
  onClick?: () => void;
}

interface ListsMobileBottomBarProps {
  segments: ListsMobileBreadcrumbSegment[];
  activeIcon?: React.ReactNode;
  onOpenWorkspace: () => void;
  canGoBack: boolean;
  onGoBack: () => void;
  browseCount?: number;
  browseOpen?: boolean;
  onOpenBrowse?: () => void;
  onOpenMasterSearch: () => void;
  scopeSearchValue: string;
  onScopeSearchChange: (value: string) => void;
}

const MAX_SEGMENT_CHARS = 18;

function truncateLabel(label: string, maxChars = MAX_SEGMENT_CHARS): string {
  const trimmed = label.trim();
  if (trimmed.length <= maxChars) return trimmed;
  return `${trimmed.slice(0, maxChars - 1).trimEnd()}…`;
}

/**
 * Mobile-only bottom utility bar for Lists View mirroring Notes View / AI Vault View:
 * - Left: Workspace switcher icon + contextual Back icon
 * - Middle pill: Horizontally scrollable breadcrumb trail (auto-scrolled to right,
 *   deep paths collapsed as Root › ... › Direct Parent › Current List) + optional
 *   trailing Browse slot for Smart Views / Custom Smart Views
 * - Right: Shared Search button opening Master Search / Scope Search popup
 */
export const ListsMobileBottomBar: React.FC<ListsMobileBottomBarProps> = ({
  segments,
  activeIcon,
  onOpenWorkspace,
  canGoBack,
  onGoBack,
  browseCount,
  browseOpen = false,
  onOpenBrowse,
  onOpenMasterSearch,
  scopeSearchValue,
  onScopeSearchChange,
}) => {
  const [scopeSearchOpen, setScopeSearchOpen] = useState(false);
  const trailRef = useRef<HTMLDivElement | null>(null);

  const displayItems = useMemo<
    Array<
      | { kind: "segment"; seg: ListsMobileBreadcrumbSegment; isLast: boolean }
      | { kind: "ellipsis" }
    >
  >(() => {
    if (segments.length <= 3) {
      return segments.map((seg, idx) => ({
        kind: "segment" as const,
        seg,
        isLast: idx === segments.length - 1,
      }));
    }
    return [
      { kind: "segment" as const, seg: segments[0], isLast: false },
      { kind: "ellipsis" as const },
      {
        kind: "segment" as const,
        seg: segments[segments.length - 2],
        isLast: false,
      },
      {
        kind: "segment" as const,
        seg: segments[segments.length - 1],
        isLast: true,
      },
    ];
  }, [segments]);

  const trailSignature = segments.map((s) => `${s.id}:${s.label}`).join("|");

  useEffect(() => {
    const el = trailRef.current;
    if (!el) return;
    const id = window.requestAnimationFrame(() => {
      el.scrollLeft = el.scrollWidth;
    });
    return () => window.cancelAnimationFrame(id);
  }, [trailSignature]);

  const hasActiveScopeQuery = scopeSearchValue.trim().length > 0;

  return (
    <div
      role="region"
      aria-label="Lists mobile navigation"
      className="lg:hidden border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] select-none shrink-0"
    >
      <MobileScopeSearchBar
        open={scopeSearchOpen}
        value={scopeSearchValue}
        onChange={onScopeSearchChange}
        onClose={() => setScopeSearchOpen(false)}
        placeholder="Search in current view..."
        ariaLabel="Scope search current list"
      />

      <div className="px-3.5 py-2 flex items-center gap-1.5">
        <button
          type="button"
          onClick={onOpenWorkspace}
          aria-label="Open Lists workspace"
          title="Workspace"
          className="h-8 w-8 rounded-lg border inline-flex items-center justify-center shrink-0 transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
            color: "var(--accent)",
          }}
        >
          <PanelLeft className="w-4 h-4 shrink-0" />
        </button>

        <button
          type="button"
          onClick={canGoBack ? onGoBack : undefined}
          disabled={!canGoBack}
          aria-label="Back to parent"
          title="Back"
          className="h-8 w-8 rounded-lg border inline-flex items-center justify-center shrink-0 transition-colors hover:bg-[var(--bg-surface-hover)] disabled:opacity-40 disabled:cursor-default cursor-pointer"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-secondary)",
          }}
        >
          <ArrowLeft className="w-4 h-4 shrink-0" />
        </button>

        <div
          className="flex-1 min-w-0 h-8 rounded-lg border flex items-center overflow-hidden"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div
            ref={trailRef}
            className="flex-1 min-w-0 h-full px-2.5 flex items-center gap-1 overflow-x-auto no-scrollbar whitespace-nowrap text-xs"
          >
            {displayItems.map((entry, idx) => (
              <React.Fragment
                key={entry.kind === "ellipsis" ? `ellipsis-${idx}` : entry.seg.id}
              >
                {idx > 0 && (
                  <ChevronRight
                    className="w-3 h-3 shrink-0 opacity-55"
                    style={{ color: "var(--text-muted)" }}
                  />
                )}
                {entry.kind === "ellipsis" ? (
                  <button
                    type="button"
                    onClick={onOpenWorkspace}
                    aria-label="Open full workspace tree"
                    className="px-0.5 shrink-0 cursor-pointer hover:underline"
                    style={{ color: "var(--text-muted)" }}
                  >
                    …
                  </button>
                ) : idx === 0 ? (
                  <button
                    type="button"
                    onClick={entry.seg.onClick ?? onOpenWorkspace}
                    aria-label={entry.seg.label}
                    title={entry.seg.label}
                    className="inline-flex items-center justify-center p-0.5 rounded hover:bg-[var(--bg-surface-hover)] shrink-0 cursor-pointer transition-colors"
                    style={{
                      color: entry.isLast
                        ? "var(--text-primary)"
                        : "var(--text-secondary)",
                    }}
                  >
                    <Home className="w-3.5 h-3.5 shrink-0" />
                  </button>
                ) : entry.isLast ? (
                  <span
                    className="inline-flex items-center gap-1 font-semibold shrink-0"
                    style={{ color: "var(--text-primary)" }}
                    title={entry.seg.label}
                  >
                    {activeIcon && (
                      <span
                        className="shrink-0 inline-flex items-center justify-center"
                        style={{ color: "var(--accent)" }}
                      >
                        {activeIcon}
                      </span>
                    )}
                    <span>{truncateLabel(entry.seg.label)}</span>
                  </span>
                ) : entry.seg.onClick ? (
                  <button
                    type="button"
                    onClick={entry.seg.onClick}
                    className="font-medium shrink-0 cursor-pointer hover:underline"
                    style={{ color: "var(--text-secondary)" }}
                    title={entry.seg.label}
                  >
                    {truncateLabel(entry.seg.label)}
                  </button>
                ) : (
                  <span
                    className="font-medium shrink-0"
                    style={{ color: "var(--text-secondary)" }}
                    title={entry.seg.label}
                  >
                    {truncateLabel(entry.seg.label)}
                  </span>
                )}
              </React.Fragment>
            ))}
          </div>

          {onOpenBrowse && (
            <button
              type="button"
              onClick={onOpenBrowse}
              aria-label={`Browse tabs${browseCount !== undefined ? ` (${browseCount})` : ""}`}
              aria-expanded={browseOpen}
              className="h-full pl-2 pr-2.5 border-l inline-flex items-center gap-1 font-mono tabular-nums text-[11px] shrink-0 transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
              style={{
                borderColor: "var(--border-subtle)",
                backgroundColor: browseOpen ? "var(--accent-soft)" : "transparent",
                color: browseOpen ? "var(--accent)" : "var(--text-muted)",
              }}
            >
              {browseCount !== undefined && <span>{browseCount}</span>}
              <FolderTree className="w-3.5 h-3.5 shrink-0" />
            </button>
          )}
        </div>

        <MobileSearchMenuButton
          onOpenMasterSearch={onOpenMasterSearch}
          onOpenScopeSearch={() => setScopeSearchOpen(true)}
          hasActiveScopeQuery={hasActiveScopeQuery}
          isScopeSearchOpen={scopeSearchOpen}
        />
      </div>
    </div>
  );
};
