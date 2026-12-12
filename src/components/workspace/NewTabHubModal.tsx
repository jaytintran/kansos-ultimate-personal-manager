import React, { useEffect, useMemo, useRef, useState } from "react";
import { Plus, Search, X } from "lucide-react";
import { BACK_PRIORITY, useBackHandler } from "../../utils/androidBackNav";
import { BottomSheet } from "../ui/BottomSheet";

export interface NewTabHubQuickAction {
  id: string;
  label: string;
  icon: React.ReactNode;
  accent?: boolean;
  onTrigger: () => void;
}

export interface NewTabHubItem<T = unknown> {
  key: string;
  title: string;
  subtitle?: string;
  meta?: string;
  icon: React.ReactNode;
  destination: T;
}

interface NewTabHubModalProps<T> {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  searchPlaceholder: string;
  quickActions: NewTabHubQuickAction[];
  smartViews: NewTabHubItem<T>[];
  containers: NewTabHubItem<T>[];
  containerSectionLabel: string;
  recentItems: NewTabHubItem<T>[];
  recentSectionLabel: string;
  onSelectDestination: (
    destination: T,
    options: { openInNewTab: boolean },
  ) => void;
}

export function NewTabHubModal<T>({
  isOpen,
  onClose,
  title,
  subtitle = "Search destinations, jump to a page, or create something new.",
  searchPlaceholder,
  quickActions,
  smartViews,
  containers,
  containerSectionLabel,
  recentItems,
  recentSectionLabel,
  onSelectDestination,
}: NewTabHubModalProps<T>) {
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isSmallViewport, setIsSmallViewport] = useState(() =>
    typeof window !== "undefined"
      ? window.matchMedia("(max-width: 639px)").matches
      : false,
  );

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(max-width: 639px)");
    const onChange = (e: MediaQueryListEvent) => setIsSmallViewport(e.matches);
    setIsSmallViewport(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  useBackHandler(isOpen, BACK_PRIORITY.MODAL, onClose);

  useEffect(() => {
    if (!isOpen) {
      setQuery("");
      return;
    }
    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 60);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [isOpen, onClose]);

  const normalizedQuery = query.trim().toLowerCase();

  const filteredSmartViews = useMemo(() => {
    if (!normalizedQuery) return smartViews;
    return smartViews.filter(
      (item) =>
        item.title.toLowerCase().includes(normalizedQuery) ||
        (item.subtitle?.toLowerCase().includes(normalizedQuery) ?? false),
    );
  }, [smartViews, normalizedQuery]);

  const filteredContainers = useMemo(() => {
    if (!normalizedQuery) return containers;
    return containers.filter(
      (item) =>
        item.title.toLowerCase().includes(normalizedQuery) ||
        (item.subtitle?.toLowerCase().includes(normalizedQuery) ?? false),
    );
  }, [containers, normalizedQuery]);

  const filteredRecentItems = useMemo(() => {
    const base = normalizedQuery
      ? recentItems.filter(
          (item) =>
            item.title.toLowerCase().includes(normalizedQuery) ||
            (item.subtitle?.toLowerCase().includes(normalizedQuery) ?? false),
        )
      : recentItems;
    return base.slice(0, 28);
  }, [recentItems, normalizedQuery]);

  if (!isOpen) return null;

  const handleChoose = (
    item: NewTabHubItem<T>,
    e?: React.MouseEvent | React.KeyboardEvent,
  ) => {
    const isMod = Boolean(e && ("metaKey" in e ? e.metaKey || e.ctrlKey : false));
    onSelectDestination(item.destination, { openInNewTab: true || isMod });
    onClose();
  };

  const body = (
    <div className="flex flex-col min-h-0 flex-1">
      {/* Live Search */}
      <div
        className="px-4 py-3 border-b shrink-0"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        <div
          className="flex items-center gap-2.5 h-10 px-3 rounded-xl border"
          style={{
            backgroundColor: "var(--bg-canvas)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <Search
            className="w-4 h-4 shrink-0"
            style={{ color: "var(--text-muted)" }}
          />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={searchPlaceholder}
            className="flex-1 min-w-0 bg-transparent text-sm outline-none"
            style={{ color: "var(--text-primary)" }}
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear search"
              className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Quick Create Buttons */}
        {quickActions.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2">
            {quickActions.map((act) => (
              <button
                key={act.id}
                type="button"
                onClick={() => {
                  onClose();
                  act.onTrigger();
                }}
                className="h-9 px-3 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                style={
                  act.accent
                    ? {
                        backgroundColor: "var(--accent)",
                        borderColor: "var(--accent)",
                        color: "var(--accent-fg)",
                      }
                    : {
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-primary)",
                      }
                }
              >
                {act.icon}
                <span>{act.label}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Scrollable Destinations */}
      <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-5">
        {filteredSmartViews.length > 0 && (
          <section className="space-y-2">
            <h3
              className="text-xs font-semibold tracking-wide"
              style={{ color: "var(--text-muted)" }}
            >
              Smart Views
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {filteredSmartViews.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={(e) => handleChoose(item, e)}
                  className="p-2.5 rounded-xl border text-left transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer flex items-center gap-2.5"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <span
                    className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: "var(--bg-canvas)",
                      color: "var(--accent)",
                    }}
                  >
                    {item.icon}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div
                      className="text-sm font-medium truncate"
                      style={{ color: "var(--text-primary)" }}
                    >
                      {item.title}
                    </div>
                    {item.subtitle && (
                      <div
                        className="text-xs truncate"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {item.subtitle}
                      </div>
                    )}
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}

        {filteredContainers.length > 0 && (
          <section className="space-y-2">
            <h3
              className="text-xs font-semibold tracking-wide"
              style={{ color: "var(--text-muted)" }}
            >
              {containerSectionLabel}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {filteredContainers.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={(e) => handleChoose(item, e)}
                  className="p-2.5 rounded-xl border text-left transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer flex items-center gap-2.5"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <span
                    className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: "var(--bg-canvas)",
                      color: "var(--text-secondary)",
                    }}
                  >
                    {item.icon}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div
                      className="text-sm font-medium truncate"
                      style={{ color: "var(--text-primary)" }}
                    >
                      {item.title}
                    </div>
                    {item.subtitle && (
                      <div
                        className="text-xs truncate"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {item.subtitle}
                      </div>
                    )}
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}

        <section className="space-y-2">
          <h3
            className="text-xs font-semibold tracking-wide"
            style={{ color: "var(--text-muted)" }}
          >
            {recentSectionLabel}
          </h3>
          {filteredRecentItems.length === 0 ? (
            <div
              className="py-8 px-4 rounded-xl border text-center text-xs"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-muted)",
              }}
            >
              No matching results.
            </div>
          ) : (
            <div
              className="rounded-xl border divide-y overflow-hidden"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
            >
              {filteredRecentItems.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={(e) => handleChoose(item, e)}
                  className="group w-full px-3 py-2.5 flex items-center gap-3 text-left transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <span
                    className="w-7 h-7 rounded-md flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: "var(--bg-canvas)",
                      color: "var(--text-secondary)",
                    }}
                  >
                    {item.icon}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div
                      className="text-sm font-medium truncate"
                      style={{ color: "var(--text-primary)" }}
                    >
                      {item.title}
                    </div>
                    {item.subtitle && (
                      <div
                        className="text-xs truncate"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {item.subtitle}
                      </div>
                    )}
                  </div>
                  {item.meta && (
                    <span
                      className="text-xs tabular-nums shrink-0"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {item.meta}
                    </span>
                  )}
                  <Plus
                    className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 shrink-0"
                    style={{ color: "var(--text-muted)" }}
                  />
                </button>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );

  if (isSmallViewport) {
    return (
      <BottomSheet
        isOpen={isOpen}
        onClose={onClose}
        title={title}
        subtitle={subtitle}
        ariaLabel={title}
        maxHeightClass="max-h-[88dvh]"
      >
        {body}
      </BottomSheet>
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl max-h-[82dvh] rounded-2xl border shadow-2xl flex flex-col overflow-hidden"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-strong)",
        }}
      >
        <div
          className="px-4 py-3 border-b flex items-center justify-between gap-2 shrink-0"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div className="min-w-0">
            <h2
              className="font-display text-base font-semibold truncate"
              style={{ color: "var(--text-primary)" }}
            >
              {title}
            </h2>
            <p
              className="text-xs truncate mt-0.5"
              style={{ color: "var(--text-muted)" }}
            >
              {subtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {body}
      </div>
    </div>
  );
}
