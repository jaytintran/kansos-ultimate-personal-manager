import React, { useState } from "react";
import { FolderKanban, Headphones, History, LayoutGrid, Loader2, Plus } from "lucide-react";
import { MobileNavDrawerTrigger } from "../MobileNavContext";

export type StreamerSubView = "grid" | "vault" | "history";

interface StreamerTopBarProps {
  subView: StreamerSubView;
  onChangeSubView: (subView: StreamerSubView) => void;
  activeCount: number;
  vaultCount: number;
  onQuickAddUrl: (rawUrl: string) => Promise<boolean>;
  onOpenAudioPicker?: () => void;
}

export const StreamerTopBar: React.FC<StreamerTopBarProps> = ({
  subView,
  onChangeSubView,
  onQuickAddUrl,
  onOpenAudioPicker,
}) => {
  const [quickUrl, setQuickUrl] = useState("");
  const [adding, setAdding] = useState(false);

  const handleQuickAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickUrl.trim() || adding) return;
    setAdding(true);
    try {
      const ok = await onQuickAddUrl(quickUrl.trim());
      if (ok) {
        setQuickUrl("");
      }
    } finally {
      setAdding(false);
    }
  };

  return (
    <header
      className="px-3 py-3 md:min-h-[52px] md:px-6 md:py-4 border-b flex flex-col md:flex-row md:flex-wrap md:items-center md:justify-between gap-2.5 shrink-0"
      style={{
        backgroundColor: "var(--bg-sidebar)",
        borderColor: "var(--border-subtle)",
      }}
    >
      {/* Mobile-only Drawer Trigger + Full-Width Segmented Pill Switcher: Streamer | Vault | History */}
      <div className="md:hidden flex items-center gap-2 w-full">
        <MobileNavDrawerTrigger />
        <div
          className="grid grid-cols-3 p-0.5 rounded-lg border gap-0.5 flex-1 min-w-0"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
          role="tablist"
          aria-label="Streamer subview"
        >
        <button
          type="button"
          role="tab"
          aria-selected={subView === "grid"}
          onClick={() => onChangeSubView("grid")}
          className="h-8 px-2 rounded-md text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          style={{
            backgroundColor:
              subView === "grid" ? "var(--accent-soft)" : "transparent",
            color:
              subView === "grid" ? "var(--accent)" : "var(--text-secondary)",
          }}
        >
          <LayoutGrid className="w-3.5 h-3.5 shrink-0" />
          <span>Streamer</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={subView === "vault"}
          onClick={() => onChangeSubView("vault")}
          className="h-8 px-2 rounded-md text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          style={{
            backgroundColor:
              subView === "vault" ? "var(--accent-soft)" : "transparent",
            color:
              subView === "vault" ? "var(--accent)" : "var(--text-secondary)",
          }}
        >
          <FolderKanban className="w-3.5 h-3.5 shrink-0" />
          <span>Vault</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={subView === "history"}
          onClick={() => onChangeSubView("history")}
          className="h-8 px-2 rounded-md text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          style={{
            backgroundColor:
              subView === "history" ? "var(--accent-soft)" : "transparent",
            color:
              subView === "history" ? "var(--accent)" : "var(--text-secondary)",
          }}
        >
          <History className="w-3.5 h-3.5 shrink-0" />
          <span>History</span>
        </button>
        </div>
      </div>

      {/* Desktop-only Title-as-tabs — "Streamer | Vault" (unchanged) */}
      <div
        className="hidden md:flex items-center min-w-0"
        role="tablist"
        aria-label="Streamer subview"
      >
        <button
          type="button"
          role="tab"
          aria-selected={subView === "grid"}
          onClick={() => onChangeSubView("grid")}
          className="font-display text-base sm:text-lg md:text-[20px] font-semibold tracking-tight leading-tight whitespace-nowrap transition-colors cursor-pointer"
          style={{
            color:
              subView === "grid" ? "var(--text-primary)" : "var(--text-muted)",
          }}
          onMouseEnter={(e) => {
            if (subView !== "grid") {
              e.currentTarget.style.color = "var(--text-secondary)";
            }
          }}
          onMouseLeave={(e) => {
            if (subView !== "grid") {
              e.currentTarget.style.color = "var(--text-muted)";
            }
          }}
        >
          Streamer
        </button>

        <span
          aria-hidden="true"
          className="mx-2 sm:mx-2.5 shrink-0"
          style={{
            width: 1,
            height: "1.1em",
            backgroundColor: "var(--border-strong)",
          }}
        />

        <button
          type="button"
          role="tab"
          aria-selected={subView === "vault"}
          onClick={() => onChangeSubView("vault")}
          className="font-display text-base sm:text-lg md:text-[20px] font-semibold tracking-tight leading-tight whitespace-nowrap transition-colors cursor-pointer"
          style={{
            color:
              subView === "vault" ? "var(--text-primary)" : "var(--text-muted)",
          }}
          onMouseEnter={(e) => {
            if (subView !== "vault") {
              e.currentTarget.style.color = "var(--text-secondary)";
            }
          }}
          onMouseLeave={(e) => {
            if (subView !== "vault") {
              e.currentTarget.style.color = "var(--text-muted)";
            }
          }}
        >
          Vault
        </button>

        <span
          aria-hidden="true"
          className="mx-2 sm:mx-2.5 shrink-0"
          style={{
            width: 1,
            height: "1.1em",
            backgroundColor: "var(--border-strong)",
          }}
        />

        <button
          type="button"
          role="tab"
          aria-selected={subView === "history"}
          onClick={() => onChangeSubView("history")}
          className="font-display text-base sm:text-lg md:text-[20px] font-semibold tracking-tight leading-tight whitespace-nowrap transition-colors cursor-pointer"
          style={{
            color:
              subView === "history" ? "var(--text-primary)" : "var(--text-muted)",
          }}
          onMouseEnter={(e) => {
            if (subView !== "history") {
              e.currentTarget.style.color = "var(--text-secondary)";
            }
          }}
          onMouseLeave={(e) => {
            if (subView !== "history") {
              e.currentTarget.style.color = "var(--text-muted)";
            }
          }}
        >
          History
        </button>
      </div>

      {/* Hidden on mobile (< md); Right on desktop */}
      <div
        className="hidden md:flex w-full md:w-auto md:flex-1 flex-wrap items-center justify-end gap-1.5 md:min-w-[240px] pt-0 border-t-0"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        <form
          onSubmit={handleQuickAddSubmit}
          className="flex flex-1 items-center gap-1.5 min-w-0 md:min-w-[200px] md:max-w-md"
        >
          <input
            type="text"
            value={quickUrl}
            onChange={(e) => setQuickUrl(e.target.value)}
            onPaste={(e) => {
              const pasted = e.clipboardData?.getData("text/plain");
              if (pasted && /[\r\n]/.test(pasted)) {
                e.preventDefault();
                const normalized = pasted.replace(/[\r\n]+/g, " ").trim();
                const input = e.currentTarget;
                const start = input.selectionStart ?? quickUrl.length;
                const end = input.selectionEnd ?? quickUrl.length;
                const before = quickUrl.slice(0, start);
                const after = quickUrl.slice(end);
                const glueBefore = before && !/\s$/.test(before) ? " " : "";
                const glueAfter = after && !/^\s/.test(after) ? " " : "";
                setQuickUrl(`${before}${glueBefore}${normalized}${glueAfter}${after}`);
              }
            }}
            placeholder="Paste YouTube URL(s)..."
            className="flex-1 min-w-0 h-8 px-2.5 rounded-lg border text-xs outline-none transition-colors"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
            }}
            aria-label="Paste YouTube URL or multiple YouTube URLs"
          />
          <button
            type="submit"
            disabled={!quickUrl.trim() || adding}
            className="h-8 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-45 transition-opacity cursor-pointer"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-fg)",
            }}
          >
            {adding ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Plus className="w-3.5 h-3.5" />
            )}
            <span>Add</span>
          </button>
        </form>
        {onOpenAudioPicker && subView === "grid" && (
          <button
            type="button"
            onClick={onOpenAudioPicker}
            className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
            }}
            title="Import tracks from Audio Studio into Streamer"
          >
            <Headphones className="w-3.5 h-3.5" style={{ color: "var(--accent)" }} />
            <span className="hidden sm:inline">Import Audio</span>
          </button>
        )}
      </div>
    </header>
  );
};
