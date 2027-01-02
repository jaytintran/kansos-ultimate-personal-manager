import React, { useMemo, useRef, useState } from "react";
import { Check, Hash, Layers, Plus, UserRound, X } from "lucide-react";
import {
  deduplicateTaxonomy,
  normalizeTaxonomyValue,
  type TaxonomyDirectoryEntry,
} from "../../utils/listTaxonomy";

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
}) => {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const Icon = kind === "topics" ? Layers : Hash;

  const selectedLower = useMemo(
    () => new Set(values.map((v) => v.trim().toLowerCase())),
    [values],
  );

  const trimmed = normalizeTaxonomyValue(query);
  const filteredSuggestions = useMemo(() => {
    const q = trimmed.toLowerCase();
    return suggestions.filter((entry) => {
      if (!q) return true;
      return entry.label.toLowerCase().includes(q);
    });
  }, [suggestions, trimmed]);

  const exactMatchExists = useMemo(
    () =>
      Boolean(trimmed) &&
      (selectedLower.has(trimmed.toLowerCase()) ||
        suggestions.some((s) => s.key === trimmed.toLowerCase())),
    [trimmed, selectedLower, suggestions],
  );

  const addValue = (raw: string) => {
    const cleaned = normalizeTaxonomyValue(raw);
    if (!cleaned) return;
    const next = deduplicateTaxonomy([...values, cleaned]);
    onChange(next);
    setQuery("");
  };

  const toggleValue = (label: string) => {
    const lower = label.trim().toLowerCase();
    if (selectedLower.has(lower)) {
      onChange(values.filter((v) => v.trim().toLowerCase() !== lower));
    } else {
      addValue(label);
    }
  };

  const removeValue = (label: string) => {
    const lower = label.trim().toLowerCase();
    onChange(values.filter((v) => v.trim().toLowerCase() !== lower));
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      if (trimmed) {
        const exactSuggestion = suggestions.find(
          (s) => s.key === trimmed.toLowerCase(),
        );
        addValue(exactSuggestion ? exactSuggestion.label : trimmed);
      }
    } else if (e.key === "Backspace" && !query && values.length > 0) {
      e.preventDefault();
      onChange(values.slice(0, -1));
    } else if (e.key === "Escape") {
      setOpen(false);
      inputRef.current?.blur();
    }
  };

  return (
    <div className="relative space-y-1.5 min-w-0">
      {/* Applied Chips + Inline Search Input */}
      <div
        onClick={() => inputRef.current?.focus()}
        className={`flex flex-wrap items-center gap-1 rounded-lg border px-1.5 ${
          compact ? "py-1 min-h-[32px]" : "py-1.5 min-h-[34px]"
        } cursor-text transition-colors hover:border-[var(--border-strong)]`}
        style={{
          backgroundColor: "var(--bg-surface-subtle)",
          borderColor: open ? "var(--accent)" : "var(--border-subtle)",
        }}
      >
        {values.map((val) => (
          <span
            key={val.toLowerCase()}
            className="inline-flex items-center gap-1 pl-2 pr-1 py-0.5 rounded-md text-[11px] font-medium leading-tight max-w-full"
            style={{
              backgroundColor:
                kind === "topics"
                  ? "var(--accent-soft)"
                  : "var(--bg-surface-subtle)",
              color:
                kind === "topics" ? "var(--accent)" : "var(--text-primary)",
            }}
          >
            <Icon className="w-2.5 h-2.5 shrink-0 opacity-75" />
            <span className="truncate">{val}</span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                removeValue(val);
              }}
              aria-label={`Remove ${val}`}
              className="p-0.5 rounded hover:bg-black/10 cursor-pointer shrink-0"
            >
              <X className="w-2.5 h-2.5" />
            </button>
          </span>
        ))}
        <input
          ref={inputRef}
          type="text"
          value={query}
          onFocus={() => setOpen(true)}
          onBlur={() => {
            window.setTimeout(() => setOpen(false), 140);
          }}
          onChange={(e) => {
            const raw = e.target.value;
            if (raw.includes(",")) {
              const parts = raw.split(",");
              const last = parts.pop() ?? "";
              const toAdd = parts
                .map((p) => normalizeTaxonomyValue(p))
                .filter(Boolean);
              if (toAdd.length > 0) {
                onChange(deduplicateTaxonomy([...values, ...toAdd]));
              }
              setQuery(last);
            } else {
              setQuery(raw);
            }
            setOpen(true);
          }}
          onKeyDown={handleKeyDown}
          placeholder={
            values.length === 0
              ? placeholder ?? (kind === "topics" ? "Add topics..." : "Add tags...")
              : "Add..."
          }
          className="flex-1 min-w-[76px] bg-transparent text-xs px-1 py-0.5 outline-none placeholder:opacity-50"
          style={{ color: "var(--text-primary)" }}
        />
      </div>

      {/* Autocomplete Suggestions Popover */}
      {open && (filteredSuggestions.length > 0 || (trimmed && !exactMatchExists)) && (
        <div
          className="absolute left-0 right-0 top-full mt-1 z-[60] max-h-48 overflow-y-auto rounded-xl border p-1 space-y-0.5"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-strong)",
            boxShadow: "var(--shadow-popover)",
          }}
        >
          {trimmed && !exactMatchExists && (
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                addValue(trimmed);
              }}
              className="w-full px-2 py-1.5 rounded-lg text-left text-xs font-medium flex items-center gap-1.5 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
              style={{ color: "var(--accent)" }}
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">
                Create {kind === "topics" ? "topic" : "tag"} "{trimmed}"
              </span>
            </button>
          )}
          {filteredSuggestions.slice(0, 30).map((entry) => {
            const isSelected = selectedLower.has(entry.key);
            return (
              <button
                key={entry.key}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  toggleValue(entry.label);
                }}
                className="w-full px-2 py-1.5 rounded-lg text-left text-xs flex items-center justify-between gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer transition-colors"
                style={{
                  backgroundColor: isSelected
                    ? "var(--accent-soft)"
                    : "transparent",
                  color: isSelected
                    ? "var(--accent)"
                    : "var(--text-primary)",
                }}
              >
                <span className="inline-flex items-center gap-1.5 min-w-0">
                  {isSelected ? (
                    <Check className="w-3 h-3 shrink-0" />
                  ) : (
                    <Icon className="w-3 h-3 shrink-0 opacity-60" />
                  )}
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
