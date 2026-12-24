import React from "react";
import {
  BookOpen,
  Columns2,
  Maximize2,
  Ruler,
  ZoomIn,
  ZoomOut,
} from "lucide-react";

interface ResumeV2BottomDockProps {
  pageCount: number;
  scale: number;
  spreadMode: "vertical" | "spread";
  showGuides: boolean;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onResetZoom: () => void;
  onFitToScreen: () => void;
  onToggleSpreadMode: () => void;
  onToggleGuides: () => void;
}

/**
 * Slim floating zoom & view pill bar anchored at bottom-center of the paper canvas.
 * Undo/Redo, JSON, and PDF live in the clean top header.
 */
export const ResumeV2BottomDock: React.FC<ResumeV2BottomDockProps> = ({
  pageCount,
  scale,
  spreadMode,
  showGuides,
  onZoomIn,
  onZoomOut,
  onResetZoom,
  onFitToScreen,
  onToggleSpreadMode,
  onToggleGuides,
}) => {
  return (
    <div
      className="kanso-print-hide absolute bottom-4 left-1/2 -translate-x-1/2 z-30 max-w-[94%] rounded-full border px-2 py-1 shadow-lg flex items-center gap-0.5 backdrop-blur-md"
      style={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-subtle)",
        boxShadow: "var(--shadow-popover)",
      }}
    >
      <span
        className="px-2 text-[11px] font-medium tabular-nums whitespace-nowrap shrink-0"
        style={{ color: "var(--text-muted)" }}
      >
        {pageCount} {pageCount === 1 ? "pg" : "pgs"}
      </span>

      <span
        className="h-3.5 w-px mx-0.5 shrink-0"
        style={{ backgroundColor: "var(--border-subtle)" }}
      />

      <button
        type="button"
        onClick={onZoomOut}
        className="h-7 w-7 rounded-full flex items-center justify-center cursor-pointer hover:bg-[var(--bg-surface-hover)] shrink-0"
        style={{ color: "var(--text-secondary)" }}
        title="Zoom out"
        aria-label="Zoom out"
      >
        <ZoomOut className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        onClick={onResetZoom}
        className="h-7 px-1.5 rounded-full text-[11px] font-semibold tabular-nums cursor-pointer hover:bg-[var(--bg-surface-hover)] whitespace-nowrap shrink-0"
        style={{ color: "var(--text-primary)" }}
        title="Reset zoom to 100%"
      >
        {Math.round(scale * 100)}%
      </button>
      <button
        type="button"
        onClick={onZoomIn}
        className="h-7 w-7 rounded-full flex items-center justify-center cursor-pointer hover:bg-[var(--bg-surface-hover)] shrink-0"
        style={{ color: "var(--text-secondary)" }}
        title="Zoom in"
        aria-label="Zoom in"
      >
        <ZoomIn className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        onClick={onFitToScreen}
        className="h-7 px-2 rounded-full text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer hover:bg-[var(--bg-surface-hover)] whitespace-nowrap shrink-0"
        style={{ color: "var(--text-secondary)" }}
        title="Fit page width"
      >
        <Maximize2 className="w-3 h-3" />
        <span className="hidden sm:inline">Fit</span>
      </button>

      <span
        className="h-3.5 w-px mx-0.5 shrink-0"
        style={{ backgroundColor: "var(--border-subtle)" }}
      />

      <button
        type="button"
        onClick={onToggleSpreadMode}
        className="h-7 w-7 sm:w-auto sm:px-2 rounded-full text-[11px] font-medium inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
        style={{
          backgroundColor:
            spreadMode === "spread" ? "var(--accent-soft)" : "transparent",
          color:
            spreadMode === "spread" ? "var(--accent)" : "var(--text-secondary)",
        }}
        title={
          spreadMode === "spread"
            ? "Switch to vertical stack"
            : "Switch to 2-up spread"
        }
      >
        {spreadMode === "spread" ? (
          <BookOpen className="w-3.5 h-3.5" />
        ) : (
          <Columns2 className="w-3.5 h-3.5" />
        )}
        <span className="hidden sm:inline">
          {spreadMode === "spread" ? "2-Up" : "Stack"}
        </span>
      </button>

      <button
        type="button"
        onClick={onToggleGuides}
        className="h-7 w-7 sm:w-auto sm:px-2 rounded-full text-[11px] font-medium inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
        style={{
          backgroundColor: showGuides ? "var(--accent-soft)" : "transparent",
          color: showGuides ? "var(--accent)" : "var(--text-secondary)",
        }}
        title="Toggle margin & column guides"
      >
        <Ruler className="w-3.5 h-3.5" />
        <span className="hidden sm:inline">Guides</span>
      </button>
    </div>
  );
};
