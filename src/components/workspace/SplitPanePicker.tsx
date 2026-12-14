import React, { useEffect, useMemo, useRef, useState } from "react";
import { Columns2, Search, X } from "lucide-react";

export interface SplitPickerCandidate {
  id: string;
  title: string;
  subtitle?: string;
  icon: React.ReactNode;
}

interface SplitPanePickerProps {
  isSplitActive: boolean;
  openTabCandidates: SplitPickerCandidate[];
  workspaceCandidates: SplitPickerCandidate[];
  workspaceSectionLabel?: string;
  onSelectSplitTarget: (targetId: string) => void;
  onCloseSplitPane: () => void;
  disabled?: boolean;
  buttonHeightClass?: string;
  buttonClassName?: string;
}

export const SplitPanePicker: React.FC<SplitPanePickerProps> = ({
  isSplitActive,
  openTabCandidates,
  workspaceCandidates,
  workspaceSectionLabel = "All Items",
  onSelectSplitTarget,
  onCloseSplitPane,
  disabled = false,
  buttonHeightClass = "h-7",
  buttonClassName,
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) {
      setQuery("");
      return;
    }
    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 30);
    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      if (containerRef.current?.contains(e.target as Node)) return;
      setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("touchstart", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("touchstart", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const q = query.trim().toLowerCase();

  const filteredOpenTabs = useMemo(() => {
    if (!q) return openTabCandidates;
    return openTabCandidates.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        (c.subtitle?.toLowerCase().includes(q) ?? false),
    );
  }, [openTabCandidates, q]);

  const filteredWorkspace = useMemo(() => {
    const openIds = new Set(openTabCandidates.map((c) => c.id));
    const deduped = workspaceCandidates.filter((c) => !openIds.has(c.id));
    const list = !q
      ? deduped
      : deduped.filter(
          (c) =>
            c.title.toLowerCase().includes(q) ||
            (c.subtitle?.toLowerCase().includes(q) ?? false),
        );
    return list.slice(0, 24);
  }, [workspaceCandidates, openTabCandidates, q]);

  return (
    <div ref={containerRef} className="relative hidden lg:inline-flex shrink-0">
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((prev) => !prev)}
        title={isSplitActive ? "Change or close split pane" : "Open split view"}
        aria-label={isSplitActive ? "Split view options" : "Open split view"}
        aria-expanded={open}
        className={
          buttonClassName ||
          `${buttonHeightClass} px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer disabled:opacity-40 disabled:pointer-events-none ${
            isSplitActive || open
              ? "bg-[var(--accent-soft)] text-[var(--accent)] border-[var(--accent)]"
              : "bg-transparent text-[var(--text-secondary)] border-[var(--border-subtle)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
          }`
        }
      >
        <Columns2 className="w-3.5 h-3.5 shrink-0" />
        <span>Split</span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Pick right pane"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-strong)",
            boxShadow: "var(--shadow-popover)",
          }}
          className="absolute right-0 top-full mt-1.5 z-50 w-72 rounded-xl border overflow-hidden text-xs"
        >
          <div
            className="p-2 border-b space-y-1.5"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <div
              className="flex items-center gap-2 h-8 px-2.5 rounded-lg border"
              style={{
                backgroundColor: "var(--bg-canvas)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <Search
                className="w-3.5 h-3.5 shrink-0"
                style={{ color: "var(--text-muted)" }}
              />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Pick item for right pane..."
                className="flex-1 min-w-0 bg-transparent text-xs outline-none"
                style={{ color: "var(--text-primary)" }}
              />
            </div>

            {isSplitActive && (
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onCloseSplitPane();
                }}
                className="w-full h-7 px-2.5 rounded-lg flex items-center justify-center gap-1.5 font-medium transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                style={{ color: "var(--text-secondary)" }}
              >
                <X className="w-3.5 h-3.5" />
                <span>Close Split Pane</span>
              </button>
            )}
          </div>

          <div className="max-h-72 overflow-y-auto p-1.5 space-y-2">
            {filteredOpenTabs.length > 0 && (
              <div className="space-y-0.5">
                <div
                  className="px-2 py-1 text-[11px] font-semibold"
                  style={{ color: "var(--text-muted)" }}
                >
                  Open Tabs
                </div>
                {filteredOpenTabs.map((item) => (
                  <button
                    key={`open-${item.id}`}
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      onSelectSplitTarget(item.id);
                    }}
                    className="w-full px-2 py-1.5 rounded-lg flex items-center gap-2 text-left transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                    style={{ color: "var(--text-primary)" }}
                  >
                    <span className="shrink-0">{item.icon}</span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium">{item.title}</div>
                      {item.subtitle && (
                        <div
                          className="text-[11px] truncate"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {item.subtitle}
                        </div>
                      )}
                    </div>
                  </button>
                ))}
              </div>
            )}

            {filteredWorkspace.length > 0 && (
              <div className="space-y-0.5">
                <div
                  className="px-2 py-1 text-[11px] font-semibold"
                  style={{ color: "var(--text-muted)" }}
                >
                  {workspaceSectionLabel}
                </div>
                {filteredWorkspace.map((item) => (
                  <button
                    key={`ws-${item.id}`}
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      onSelectSplitTarget(item.id);
                    }}
                    className="w-full px-2 py-1.5 rounded-lg flex items-center gap-2 text-left transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                    style={{ color: "var(--text-primary)" }}
                  >
                    <span className="shrink-0">{item.icon}</span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium">{item.title}</div>
                      {item.subtitle && (
                        <div
                          className="text-[11px] truncate"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {item.subtitle}
                        </div>
                      )}
                    </div>
                  </button>
                ))}
              </div>
            )}

            {filteredOpenTabs.length === 0 && filteredWorkspace.length === 0 && (
              <div
                className="py-6 text-center text-xs"
                style={{ color: "var(--text-muted)" }}
              >
                No other items available.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
