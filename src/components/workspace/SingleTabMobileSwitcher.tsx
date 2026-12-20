import React, { useEffect } from "react";
import { createPortal } from "react-dom";
import { AppWindow, PanelLeft, Plus, Trash2, X } from "lucide-react";
import type { SingleTabDisplayItem } from "./SingleTabStrip";

interface SingleTabMobileSwitcherProps {
  open: boolean;
  onClose: () => void;
  title: string;
  tabs: SingleTabDisplayItem[];
  activeTabId: string | null;
  onSelectTab: (tabId: string) => void;
  onCloseTab: (tabId: string) => void;
  onCloseAllTabs: () => void;
  onCreateNewTab: () => void;
  onOpenSidebarDrawer: () => void;
}

export const SingleTabMobileSwitcher: React.FC<SingleTabMobileSwitcherProps> = ({
  open,
  onClose,
  title,
  tabs,
  activeTabId,
  onSelectTab,
  onCloseTab,
  onCloseAllTabs,
  onCreateNewTab,
  onOpenSidebarDrawer,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <div
      className="lg:hidden fixed inset-0 z-[80] flex flex-col overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      style={{ backgroundColor: "var(--bg-canvas)" }}
    >
      {/* Top Bar */}
      <div
        className="h-13 px-3.5 border-b flex items-center justify-between gap-2 shrink-0"
        style={{
          backgroundColor: "var(--bg-sidebar)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <h2
            className="text-base font-semibold tracking-tight truncate"
            style={{ color: "var(--text-primary)" }}
          >
            {title}
          </h2>
          <span
            className="h-5 min-w-[20px] px-1.5 rounded-md border text-[11px] font-semibold tabular-nums inline-flex items-center justify-center shrink-0"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
          >
            {tabs.length}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {tabs.length > 1 && (
            <button
              type="button"
              onClick={onCloseAllTabs}
              className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Close all</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="h-8 px-3 rounded-lg text-xs font-semibold hover:bg-[var(--bg-surface-hover)] cursor-pointer"
            style={{ color: "var(--accent)" }}
          >
            Done
          </button>
        </div>
      </div>

      {/* Card Grid (Chrome / Brave Mobile style) */}
      <div className="flex-1 min-h-0 overflow-y-auto p-3.5">
        {tabs.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-6 gap-3">
            <div
              className="w-12 h-12 rounded-2xl border flex items-center justify-center"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-muted)",
              }}
            >
              <AppWindow className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <p
                className="text-sm font-semibold"
                style={{ color: "var(--text-primary)" }}
              >
                No open tabs
              </p>
              <p
                className="text-xs"
                style={{ color: "var(--text-muted)" }}
              >
                Start a new tab or open an item from the sidebar.
              </p>
            </div>
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenSidebarDrawer();
                }}
                className="h-9 px-3.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              >
                <PanelLeft
                  className="w-3.5 h-3.5"
                  style={{ color: "var(--accent)" }}
                />
                <span>Sidebar</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onCreateNewTab();
                }}
                className="h-9 px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-fg)",
                }}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New Tab</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 pb-4">
            {tabs.map((tab) => {
              const isActive = activeTabId === tab.tabId;
              const previewLines = tab.previewLines?.filter(Boolean) ?? [];
              const previewText = tab.previewText?.trim() || "";
              const hasRichContent =
                previewLines.length > 0 || previewText.length > 0;

              return (
                <div
                  key={tab.tabId}
                  className={`rounded-xl border overflow-hidden flex flex-col transition-colors ${
                    isActive ? "ring-2 ring-[var(--accent)]" : ""
                  }`}
                  style={{
                    backgroundColor: "var(--bg-elevated)",
                    borderColor: isActive
                      ? "var(--accent)"
                      : "var(--border-subtle)",
                  }}
                >
                  {/* Card Header Bar (Browser Tab Title + Close X) */}
                  <div
                    className="h-9 pl-2.5 pr-1 flex items-center gap-1.5 border-b shrink-0"
                    style={{
                      backgroundColor: isActive
                        ? "var(--accent-soft)"
                        : "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onSelectTab(tab.tabId);
                        onClose();
                      }}
                      className="flex-1 min-w-0 h-full flex items-center gap-1.5 text-left cursor-pointer"
                    >
                      <span
                        className="shrink-0 inline-flex items-center justify-center"
                        style={{
                          color: isActive
                            ? "var(--accent)"
                            : "var(--text-muted)",
                        }}
                      >
                        {tab.icon}
                      </span>
                      <span
                        className={`text-xs truncate ${
                          isActive ? "font-semibold" : "font-medium"
                        } ${tab.strikethrough ? "line-through opacity-75" : ""}`}
                        style={{
                          color: isActive
                            ? "var(--accent)"
                            : "var(--text-primary)",
                        }}
                      >
                        {tab.title}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onCloseTab(tab.tabId);
                      }}
                      aria-label={`Close ${tab.title}`}
                      className="h-7 w-7 rounded-md flex items-center justify-center shrink-0 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                      style={{ color: "var(--text-muted)" }}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Preview Pane */}
                  <button
                    type="button"
                    onClick={() => {
                      onSelectTab(tab.tabId);
                      onClose();
                    }}
                    className="relative aspect-[4/3] w-full overflow-hidden p-2.5 flex flex-col justify-between gap-2 text-left cursor-pointer"
                    style={{ backgroundColor: "var(--bg-canvas)" }}
                    aria-label={`Switch to ${tab.title}`}
                  >
                    {previewLines.length > 0 ? (
                      <div className="min-w-0 space-y-1.5">
                        {previewLines.slice(0, 3).map((line, i) => (
                          <div
                            key={`${tab.tabId}-line-${i}`}
                            className="flex items-center gap-1.5 min-w-0"
                          >
                            <span
                              aria-hidden="true"
                              className="w-1.5 h-1.5 rounded-full shrink-0 opacity-65"
                              style={{ backgroundColor: "var(--accent)" }}
                            />
                            <span
                              className="text-[11px] leading-tight truncate"
                              style={{ color: "var(--text-secondary)" }}
                            >
                              {line}
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : previewText ? (
                      <p
                        className="text-[11px] leading-relaxed line-clamp-4 break-words"
                        style={{ color: "var(--text-secondary)" }}
                      >
                        {previewText}
                      </p>
                    ) : (
                      <div className="flex-1 flex flex-col items-center justify-center gap-1.5 text-center px-1">
                        <div
                          className="w-9 h-9 rounded-xl border flex items-center justify-center"
                          style={{
                            backgroundColor: "var(--bg-surface)",
                            borderColor: "var(--border-subtle)",
                            color: isActive
                              ? "var(--accent)"
                              : "var(--text-muted)",
                          }}
                        >
                          {tab.icon}
                        </div>
                        {tab.subtitle && (
                          <span
                            className="text-[11px] font-medium line-clamp-1"
                            style={{ color: "var(--text-muted)" }}
                          >
                            {tab.subtitle}
                          </span>
                        )}
                      </div>
                    )}

                    {/* Bottom meta row (badge + subtitle when preview content is present) */}
                    {(tab.previewBadge || (hasRichContent && tab.subtitle)) && (
                      <div className="flex items-center justify-between gap-1.5 min-w-0 mt-auto pt-1">
                        {tab.previewBadge ? (
                          <span
                            className="px-1.5 py-0.5 rounded text-[10px] font-semibold tabular-nums shrink-0 truncate max-w-full"
                            style={{
                              backgroundColor: "var(--bg-surface)",
                              color: "var(--text-secondary)",
                            }}
                          >
                            {tab.previewBadge}
                          </span>
                        ) : (
                          <span />
                        )}
                        {hasRichContent && tab.subtitle && (
                          <span
                            className="text-[10px] truncate"
                            style={{ color: "var(--text-muted)" }}
                          >
                            {tab.subtitle}
                          </span>
                        )}
                      </div>
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Bottom Action Bar */}
      <div
        className="px-3.5 py-2.5 border-t flex items-center justify-between gap-2 shrink-0"
        style={{
          backgroundColor: "var(--bg-sidebar)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <button
          type="button"
          onClick={() => {
            onClose();
            onOpenSidebarDrawer();
          }}
          className="h-10 px-3.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-primary)",
          }}
        >
          <PanelLeft className="w-4 h-4" style={{ color: "var(--accent)" }} />
          <span>Sidebar</span>
        </button>

        <button
          type="button"
          onClick={() => {
            onClose();
            onCreateNewTab();
          }}
          className="h-10 flex-1 max-w-[200px] px-4 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
          style={{
            backgroundColor: "var(--accent)",
            color: "var(--accent-fg)",
          }}
        >
          <Plus className="w-4 h-4" />
          <span>New Tab</span>
        </button>
      </div>
    </div>,
    document.body,
  );
};
