import React from "react";

export type RowTextSize = "xs" | "sm" | "default" | "lg";

export const ROW_TEXT_SIZE_OPTIONS: { id: RowTextSize; label: string }[] = [
  { id: "xs", label: "XS" },
  { id: "sm", label: "Small" },
  { id: "default", label: "Default" },
  { id: "lg", label: "Large" },
];

export function normalizeRowTextSize(
  value: unknown,
  fallback: RowTextSize = "default",
): RowTextSize {
  if (
    value === "xs" ||
    value === "sm" ||
    value === "default" ||
    value === "lg"
  ) {
    return value;
  }
  return fallback;
}

interface TextSizeSegmentedControlProps {
  value: RowTextSize;
  onChange: (next: RowTextSize) => void;
  ariaLabel?: string;
}

export const TextSizeSegmentedControl: React.FC<
  TextSizeSegmentedControlProps
> = ({ value, onChange, ariaLabel = "Row text size" }) => (
  <div
    className="grid grid-cols-4 p-0.5 rounded-lg border"
    style={{
      backgroundColor: "var(--bg-surface-subtle)",
      borderColor: "var(--border-subtle)",
    }}
    role="radiogroup"
    aria-label={ariaLabel}
  >
    {ROW_TEXT_SIZE_OPTIONS.map((opt) => {
      const active = value === opt.id;
      return (
        <button
          key={opt.id}
          type="button"
          role="radio"
          aria-checked={active}
          onClick={() => onChange(opt.id)}
          className="h-7 px-1 rounded-md text-[11px] whitespace-nowrap transition-colors cursor-pointer"
          style={{
            backgroundColor: active ? "var(--bg-elevated)" : "transparent",
            color: active ? "var(--text-primary)" : "var(--text-muted)",
            fontWeight: active ? 600 : 500,
            boxShadow: active ? "0 1px 2px rgba(0,0,0,0.08)" : "none",
          }}
        >
          {opt.label}
        </button>
      );
    })}
  </div>
);
