import React from "react";
import {
  BookOpen,
  Columns2,
  FileJson,
  Maximize2,
  Printer,
  Redo2,
  Ruler,
  Undo2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";

interface ResumeV2BottomDockProps {
  canUndo: boolean;
  canRedo: boolean;
  scale: number;
  spreadMode: "vertical" | "spread";
  showGuides: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onResetZoom: () => void;
  onFitToScreen: () => void;
  onToggleSpreadMode: () => void;
  onToggleGuides: () => void;
  onExportJson: () => void;
  onExportPdf: () => void;
}

export const ResumeV2BottomDock: React.FC<ResumeV2BottomDockProps> = ({
  canUndo,
  canRedo,
  scale,
  spreadMode,
  showGuides,
  onUndo,
  onRedo,
  onZoomIn,
  onZoomOut,
  onResetZoom,
  onFitToScreen,
  onToggleSpreadMode,
  onToggleGuides,
  onExportJson,
  onExportPdf,
}) => {
  return (
    <div
      className="kanso-print-hide absolute bottom-4 left-1/2 -translate-x-1/2 z-30 max-w-[96%] overflow-x-auto no-scrollbar rounded-full border px-2 py-1.5 shadow-xl flex items-center gap-1"
      style={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-strong)",
        boxShadow: "var(--shadow-popover)",
      }}
    >
      {/* Undo / Redo */}
      <button
        type="button"
        disabled={!canUndo}
        onClick={onUndo}
        className="h-7 w-7 rounded-full flex items-center justify-center cursor-pointer hover:bg-[var(--bg-surface-hover)] disabled:opacity-35 disabled:pointer-events-none shrink-0"
        style={{ color: "var(--text-primary)" }}
        title="Undo (Ctrl/Cmd+Z)"
        aria-label="Undo"
      >
        <Undo2 className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        disabled={!canRedo}
        onClick={onRedo}
        className="h-7 w-7 rounded-full flex items-center justify-center cursor-pointer hover:bg-[var(--bg-surface-hover)] disabled:opacity-35 disabled:pointer-events-none shrink-0"
        style={{ color: "var(--text-primary)" }}
        title="Redo (Ctrl/Cmd+Shift+Z)"
        aria-label="Redo"
      >
        <Redo2 className="w-3.5 h-3.5" />
      </button>

      <span
        className="h-4 w-px mx-0.5 shrink-0"
        style={{ backgroundColor: "var(--border-subtle)" }}
      />

      {/* Zoom Controls */}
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
        className="h-7 px-2 rounded-full text-[11px] font-semibold tabular-nums cursor-pointer hover:bg-[var(--bg-surface-hover)] whitespace-nowrap shrink-0"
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
        title="Fit canvas to viewport"
      >
        <Maximize2 className="w-3 h-3" />
        <span className="hidden sm:inline">Fit</span>
      </button>

      <span
        className="h-4 w-px mx-0.5 shrink-0"
        style={{ backgroundColor: "var(--border-subtle)" }}
      />

      {/* View Toggles */}
      <button
        type="button"
        onClick={onToggleSpreadMode}
        className="h-7 px-2 rounded-full text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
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
        <span className="hidden md:inline">
          {spreadMode === "spread" ? "2-Up" : "Stack"}
        </span>
      </button>

      <button
        type="button"
        onClick={onToggleGuides}
        className="h-7 px-2 rounded-full text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
        style={{
          backgroundColor: showGuides ? "var(--accent-soft)" : "transparent",
          color: showGuides ? "var(--accent)" : "var(--text-secondary)",
        }}
        title="Toggle margin & column guides"
      >
        <Ruler className="w-3.5 h-3.5" />
        <span className="hidden md:inline">Guides</span>
      </button>

      <span
        className="h-4 w-px mx-0.5 shrink-0"
        style={{ backgroundColor: "var(--border-subtle)" }}
      />

      {/* Export JSON & PDF */}
      <button
        type="button"
        onClick={onExportJson}
        className="h-7 px-2.5 rounded-full text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer hover:bg-[var(--bg-surface-hover)] whitespace-nowrap shrink-0"
        style={{ color: "var(--text-secondary)" }}
        title="Export resume as JSON"
      >
        <FileJson className="w-3.5 h-3.5" />
        <span className="hidden sm:inline">JSON</span>
      </button>

      <button
        type="button"
        onClick={onExportPdf}
        className="h-7 px-3 rounded-full text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
        style={{
          backgroundColor: "var(--accent)",
          color: "var(--accent-fg)",
        }}
        title="Print / Save as 1:1 PDF"
      >
        <Printer className="w-3.5 h-3.5" />
        <span>PDF</span>
      </button>
    </div>
  );
};
