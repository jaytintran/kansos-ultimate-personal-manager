import React, { useMemo, useRef, useState } from "react";
import { UserRound, X } from "lucide-react";
import type { TaxonomyDirectoryEntry } from "../../utils/listTaxonomy";
import { TagChipEditor } from "../shared/TagChipEditor";

interface ListTaxonomyMultiPickerProps {
  kind: "tags" | "topics";
  values: string[];
  onChange: (nextValues: string[]) => void;
  suggestions: TaxonomyDirectoryEntry[];
  placeholder?: string;
  compact?: boolean;
}

export const ListTaxonomyMultiPicker: React.FC<ListTaxonomyMultiPickerProps> = ({
  kind,
  values,
  onChange,
  suggestions,
  placeholder,
  compact = false,
}) => (
  <TagChipEditor
    kind={kind}
    values={values}
    onChange={onChange}
    suggestions={suggestions}
    placeholder={placeholder}
    compact={compact}
    allowInlineEdit
    allowReorder
  />
);

interface ListProviderInputProps {
  value: string;
  onChange: (nextValue: string) => void;
  suggestions: TaxonomyDirectoryEntry[];
  placeholder?: string;
  ariaLabel?: string;
  icon?: React.ComponentType<{ className?: string; style?: React.CSSProperties }>;
  className?: string;
}

export const ListProviderInput: React.FC<ListProviderInputProps> = ({
  value,
  onChange,
  suggestions,
  placeholder = "e.g. MDN, Martin Kleppmann, MIT...",
  ariaLabel = "Clear provider",
  icon: SuggestionIcon = UserRound,
  className = "w-full",
}) => {
  const [open, setOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const q = value.trim().toLowerCase();
  const filtered = useMemo(() => {
    if (!q) return suggestions;
    return suggestions.filter((s) => s.label.toLowerCase().includes(q));
  }, [suggestions, q]);

  return (
    <div className={`relative min-w-0 ${className}`}>
      <div
        className="flex items-center gap-1.5 h-8 rounded-lg border px-2.5 transition-colors hover:border-[var(--border-strong)]"
        style={{
          backgroundColor: "var(--bg-surface-subtle)",
          borderColor: open ? "var(--accent)" : "var(--border-subtle)",
        }}
      >
        <input
          ref={inputRef}
          type="text"
          value={value}
          onFocus={() => setOpen(true)}
          onBlur={() => window.setTimeout(() => setOpen(false), 140)}
          onChange={(e) => {
            onChange(e.target.value);
            setOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              setOpen(false);
              inputRef.current?.blur();
            }
          }}
          placeholder={placeholder}
          className="w-full min-w-0 bg-transparent text-xs outline-none placeholder:opacity-50"
          style={{ color: "var(--text-primary)" }}
        />
        {value && (
          <button
            type="button"
            onClick={() => {
              onChange("");
              inputRef.current?.focus();
            }}
            aria-label={ariaLabel}
            className="p-0.5 rounded hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
            style={{ color: "var(--text-muted)" }}
          >
            <X className="w-3 h-3" />
          </button>
        )}
      </div>

      {open && filtered.length > 0 && (
        <div
          className="absolute left-0 right-0 top-full mt-1 z-[60] max-h-44 overflow-y-auto rounded-lg border p-1 space-y-0.5"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-strong)",
            boxShadow: "var(--shadow-popover)",
          }}
        >
          {filtered.slice(0, 20).map((entry) => {
            const active = entry.key === q;
            return (
              <button
                key={entry.key}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  onChange(entry.label);
                  setOpen(false);
                }}
                className="w-full px-2 py-1.5 rounded-md text-left text-xs flex items-center justify-between gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                style={{
                  backgroundColor: active ? "var(--accent-soft)" : "transparent",
                  color: active ? "var(--accent)" : "var(--text-primary)",
                }}
              >
                <span className="inline-flex items-center gap-1.5 min-w-0">
                  <SuggestionIcon className="w-3 h-3 shrink-0 opacity-65" />
                  <span className="truncate">{entry.label}</span>
                </span>
                <span
                  className="text-[10.5px] font-mono tabular-nums shrink-0"
                  style={{ color: "var(--text-muted)" }}
                >
                  {entry.count}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
