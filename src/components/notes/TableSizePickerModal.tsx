import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Table2, X } from "lucide-react";

const MAX_COLS = 8;
const MAX_ROWS = 6;

interface TableSizePickerModalProps {
  open: boolean;
  onClose: () => void;
  onInsert: (opts: { rows: number; cols: number; withHeaderRow: boolean }) => void;
}

export const TableSizePickerModal: React.FC<TableSizePickerModalProps> = ({
  open,
  onClose,
  onInsert,
}) => {
  const [cols, setCols] = useState(3);
  const [rows, setRows] = useState(3);
  const [withHeaderRow, setWithHeaderRow] = useState(true);

  useEffect(() => {
    if (!open) return;
    setCols(3);
    setRows(3);
    setWithHeaderRow(true);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [open, onClose]);

  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[105] flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Insert table"
    >
      <div
        className="fixed inset-0 bg-black/45"
        onClick={onClose}
        aria-hidden="true"
      />

      <div
        className="relative z-10 w-full sm:w-auto sm:min-w-[300px] rounded-t-2xl sm:rounded-2xl border p-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] sm:pb-4 space-y-3.5"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-strong)",
          boxShadow: "var(--shadow-popover)",
        }}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Table2
              className="w-4 h-4 shrink-0"
              style={{ color: "var(--accent)" }}
            />
            <span
              className="text-sm font-semibold"
              style={{ color: "var(--text-primary)" }}
            >
              Insert Table
            </span>
          </div>
          <span
            className="text-xs font-mono font-semibold tabular-nums px-2 py-0.5 rounded-md border ml-auto"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
            }}
          >
            {cols} × {rows}
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close table picker"
            className="h-7 w-7 rounded-lg flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer"
            style={{ color: "var(--text-muted)" }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Interactive Hover / Tap Grid */}
        <div
          className="p-2.5 rounded-xl border flex flex-col gap-1.5 select-none"
          style={{
            backgroundColor: "var(--bg-surface-subtle)",
            borderColor: "var(--border-subtle)",
          }}
        >
          {Array.from({ length: MAX_ROWS }, (_, rIdx) => {
            const r = rIdx + 1;
            return (
              <div key={r} className="grid grid-cols-8 gap-1.5">
                {Array.from({ length: MAX_COLS }, (_, cIdx) => {
                  const c = cIdx + 1;
                  const active = r <= rows && c <= cols;
                  const isHeaderCell = active && withHeaderRow && r === 1;
                  return (
                    <button
                      key={`${r}-${c}`}
                      type="button"
                      onMouseEnter={() => {
                        setCols(c);
                        setRows(r);
                      }}
                      onFocus={() => {
                        setCols(c);
                        setRows(r);
                      }}
                      onClick={() => {
                        onInsert({ rows: r, cols: c, withHeaderRow });
                        onClose();
                      }}
                      aria-label={`Insert ${c} by ${r} table`}
                      className="aspect-square min-w-[26px] rounded-[5px] border transition-colors cursor-pointer"
                      style={{
                        backgroundColor: active
                          ? isHeaderCell
                            ? "var(--accent)"
                            : "var(--accent-soft)"
                          : "var(--bg-surface)",
                        borderColor: active
                          ? "var(--accent)"
                          : "var(--border-subtle)",
                      }}
                    />
                  );
                })}
              </div>
            );
          })}
        </div>

        {/* Header row toggle & Confirm (helpful on touch devices) */}
        <div className="flex items-center justify-between gap-2 pt-0.5">
          <label
            className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer select-none"
            style={{ color: "var(--text-secondary)" }}
          >
            <input
              type="checkbox"
              checked={withHeaderRow}
              onChange={(e) => setWithHeaderRow(e.target.checked)}
              className="accent-[var(--accent)] w-3.5 h-3.5 rounded"
            />
            <span>Header row</span>
          </label>

          <button
            type="button"
            onClick={() => {
              onInsert({ rows, cols, withHeaderRow });
              onClose();
            }}
            className="h-8 px-3.5 rounded-lg text-xs font-semibold cursor-pointer"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-fg)",
            }}
          >
            Insert {cols}×{rows}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
};
