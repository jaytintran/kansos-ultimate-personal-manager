import React from "react";
import { Briefcase, Download, Layers, Plus, Upload } from "lucide-react";

export type ResumeTopSubView = "resumes" | "bank";

interface ResumesHeaderProps {
  subView: ResumeTopSubView;
  onChangeSubView: (subView: ResumeTopSubView) => void;
  activeResumeCount: number;
  bankPieceCount: number;
  onCreateResume: () => void;
  onOpenImport: () => void;
  onExportFullBundle: () => void;
  onCreateBankPiece?: () => void;
}

export const ResumesHeader: React.FC<ResumesHeaderProps> = ({
  subView,
  onChangeSubView,
  activeResumeCount,
  bankPieceCount,
  onCreateResume,
  onOpenImport,
  onExportFullBundle,
  onCreateBankPiece,
}) => {
  return (
    <header
      className="px-3 py-3 md:min-h-[56px] md:px-6 md:py-3.5 border-b flex flex-col md:flex-row md:flex-wrap md:items-center md:justify-between gap-2.5 shrink-0"
      style={{
        backgroundColor: "var(--bg-canvas)",
        borderColor: "var(--border-subtle)",
      }}
    >
      {/* Mobile-only Full-Width Segmented Switcher: Resumes | Bank */}
      <div
        className="md:hidden grid grid-cols-2 p-0.5 rounded-lg border gap-0.5 w-full"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
        }}
        role="tablist"
        aria-label="Resumes workspace view"
      >
        <button
          type="button"
          role="tab"
          aria-selected={subView === "resumes"}
          onClick={() => onChangeSubView("resumes")}
          className="h-8 px-2 rounded-md text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          style={{
            backgroundColor:
              subView === "resumes" ? "var(--accent-soft)" : "transparent",
            color:
              subView === "resumes" ? "var(--accent)" : "var(--text-secondary)",
          }}
        >
          <Briefcase className="w-3.5 h-3.5 shrink-0" />
          <span>Resumes</span>
          <span className="font-mono-tabular text-[11px] opacity-75">
            {activeResumeCount}
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={subView === "bank"}
          onClick={() => onChangeSubView("bank")}
          className="h-8 px-2 rounded-md text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          style={{
            backgroundColor:
              subView === "bank" ? "var(--accent-soft)" : "transparent",
            color:
              subView === "bank" ? "var(--accent)" : "var(--text-secondary)",
          }}
        >
          <Layers className="w-3.5 h-3.5 shrink-0" />
          <span>Bank</span>
          <span className="font-mono-tabular text-[11px] opacity-75">
            {bankPieceCount}
          </span>
        </button>
      </div>

      {/* Desktop Title-as-tabs: "Resumes | Bank" matching StreamerTopBar */}
      <div
        className="hidden md:flex items-center min-w-0"
        role="tablist"
        aria-label="Resumes workspace view"
      >
        <button
          type="button"
          role="tab"
          aria-selected={subView === "resumes"}
          onClick={() => onChangeSubView("resumes")}
          className="font-display text-base sm:text-lg md:text-[20px] font-semibold tracking-tight leading-tight whitespace-nowrap transition-colors cursor-pointer inline-flex items-baseline gap-2"
          style={{
            color:
              subView === "resumes"
                ? "var(--text-primary)"
                : "var(--text-muted)",
          }}
          onMouseEnter={(e) => {
            if (subView !== "resumes") {
              e.currentTarget.style.color = "var(--text-secondary)";
            }
          }}
          onMouseLeave={(e) => {
            if (subView !== "resumes") {
              e.currentTarget.style.color = "var(--text-muted)";
            }
          }}
        >
          <span>Resumes</span>
          <span
            className="text-xs font-mono-tabular font-normal"
            style={{ color: "var(--text-muted)" }}
          >
            {activeResumeCount}
          </span>
        </button>

        <span
          aria-hidden="true"
          className="mx-2.5 shrink-0"
          style={{
            width: 1,
            height: "1.1em",
            backgroundColor: "var(--border-strong)",
          }}
        />

        <button
          type="button"
          role="tab"
          aria-selected={subView === "bank"}
          onClick={() => onChangeSubView("bank")}
          className="font-display text-base sm:text-lg md:text-[20px] font-semibold tracking-tight leading-tight whitespace-nowrap transition-colors cursor-pointer inline-flex items-baseline gap-2"
          style={{
            color:
              subView === "bank" ? "var(--text-primary)" : "var(--text-muted)",
          }}
          onMouseEnter={(e) => {
            if (subView !== "bank") {
              e.currentTarget.style.color = "var(--text-secondary)";
            }
          }}
          onMouseLeave={(e) => {
            if (subView !== "bank") {
              e.currentTarget.style.color = "var(--text-muted)";
            }
          }}
        >
          <span>Bank</span>
          <span
            className="text-xs font-mono-tabular font-normal"
            style={{ color: "var(--text-muted)" }}
          >
            {bankPieceCount}
          </span>
        </button>
      </div>

      {/* Contextual Right Actions */}
      <div
        className="flex flex-wrap items-center justify-end gap-2 pt-2 md:pt-0 border-t md:border-t-0"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        <button
          type="button"
          onClick={onOpenImport}
          className="h-8 px-2.5 sm:px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 hover:bg-[var(--bg-surface-subtle)] cursor-pointer transition-colors"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-secondary)",
          }}
        >
          <Upload className="w-3.5 h-3.5" />
          <span>Import</span>
        </button>

        <button
          type="button"
          onClick={onExportFullBundle}
          className="h-8 px-2.5 sm:px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 hover:bg-[var(--bg-surface-subtle)] cursor-pointer transition-colors"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-secondary)",
          }}
          title="Export all resumes & Resume Bank as portable JSON"
        >
          <Download className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Export JSON</span>
          <span className="sm:hidden">JSON</span>
        </button>

        {subView === "resumes" ? (
          <button
            type="button"
            onClick={onCreateResume}
            className="h-8 px-3 sm:px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-fg)",
            }}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Resume</span>
          </button>
        ) : (
          onCreateBankPiece && (
            <button
              type="button"
              onClick={onCreateBankPiece}
              className="h-8 px-3 sm:px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-fg)",
              }}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Piece</span>
            </button>
          )
        )}
      </div>
    </header>
  );
};
