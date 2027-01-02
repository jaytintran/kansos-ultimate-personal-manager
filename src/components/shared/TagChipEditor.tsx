import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, GripVertical, Hash, Layers, Plus, X } from "lucide-react";

export type TagChipMode = "add" | "remove" | "replace";

export interface TagChipSuggestion {
  label?: string;
  value?: string;
  key?: string;
  count?: number;
}

export type TagChipSuggestionInput = TagChipSuggestion | string;

export interface TagChipEditorProps {
  values: string[];
  onChange: (next: string[]) => void;
  suggestions?: TagChipSuggestionInput[];
  kind?: "tags" | "topics";
  placeholder?: string;
  compact?: boolean;
  disabled?: boolean;
  autoFocus?: boolean;
  lowercase?: boolean;
  showGrip?: boolean;
  allowReorder?: boolean;
  allowInlineEdit?: boolean;
  prefixHash?: boolean;
  ariaLabel?: string;
  className?: string;
  /** Optional bulk-edit mode toggle shown directly above the editor */
  bulkMode?: TagChipMode;
  onBulkModeChange?: (mode: TagChipMode) => void;
  /** Optional existing tags shared across selected items for quick one-click adding/removing */
  quickSuggestions?: TagChipSuggestionInput[];
  quickSuggestionsLabel?: string;
  popoverPlacement?: "bottom" | "top";
}

export function normalizeTagValue(raw: string, lowercase = false): string {
  const cleaned = raw
    .trim()
    .replace(/^#+/, "")
    .replace(/\s+/g, " ")
    .trim();
  return lowercase ? cleaned.toLowerCase() : cleaned;
}

export function deduplicateTags(list: string[], lowercase = false): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of list) {
    const cleaned = normalizeTagValue(item, lowercase);
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(cleaned);
  }
  return out;
}

export function parseTagBatch(raw: string, lowercase = false): string[] {
  return deduplicateTags(
    raw
      .split(/[,;\n\r]+/)
      .flatMap((chunk) => {
        // Split on whitespace-prefixed hashtags like "design #systems #ui"
        if (chunk.includes("#")) {
          const hashMatches = chunk.split(/\s+(?=#)/);
          if (hashMatches.length > 1) return hashMatches;
        }
        return [chunk];
      }),
    lowercase,
  );
}

export function applyBulkTagUpdate(
  existing: string[] | undefined,
  patchTags: string[],
  mode: TagChipMode,
  lowercase = false,
): string[] {
  const current = deduplicateTags(existing || [], lowercase);
  const incoming = deduplicateTags(patchTags, lowercase);
  if (mode === "replace") return incoming;
  if (mode === "remove") {
    const removeSet = new Set(incoming.map((t) => t.toLowerCase()));
    return current.filter((t) => !removeSet.has(t.toLowerCase()));
  }
  return deduplicateTags([...current, ...incoming], lowercase);
}

function normalizeSuggestions(
  raw: TagChipSuggestionInput[] | undefined,
  lowercase: boolean,
): Array<{ key: string; label: string; count?: number }> {
  if (!raw || raw.length === 0) return [];
  const map = new Map<string, { key: string; label: string; count?: number }>();
  for (const entry of raw) {
    const labelRaw =
      typeof entry === "string" ? entry : (entry.label ?? entry.value ?? "");
    const label = normalizeTagValue(labelRaw, lowercase);
    if (!label) continue;
    const key = (typeof entry === "string" ? label : entry.key || label)
      .trim()
      .replace(/^#+/, "")
      .toLowerCase();
    const count = typeof entry === "string" ? undefined : entry.count;
    const existing = map.get(key);
    if (existing) {
      if (count !== undefined) {
        existing.count = Math.max(existing.count ?? 0, count);
      }
      continue;
    }
    map.set(key, { key, label, count });
  }
  return Array.from(map.values()).sort((a, b) => {
    const ca = a.count ?? 0;
    const cb = b.count ?? 0;
    if (cb !== ca) return cb - ca;
    return a.label.localeCompare(b.label);
  });
}

export const TagChipEditor: React.FC<TagChipEditorProps> = ({
  values,
  onChange,
  suggestions,
  kind = "tags",
  placeholder,
  compact = false,
  disabled = false,
  autoFocus = false,
  lowercase = false,
  showGrip = false,
  allowReorder = true,
  allowInlineEdit = true,
  prefixHash = false,
  ariaLabel,
  className = "",
  bulkMode,
  onBulkModeChange,
  quickSuggestions,
  quickSuggestionsLabel = "Common tags",
  popoverPlacement = "bottom",
}) => {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [editDraft, setEditDraft] = useState("");
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dropTargetIndex, setDropTargetIndex] = useState<number | null>(null);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const editInputRef = useRef<HTMLInputElement | null>(null);
  const Icon = kind === "topics" ? Layers : Hash;

  useEffect(() => {
    if (editingIndex !== null) {
      editInputRef.current?.focus();
      editInputRef.current?.select();
    }
  }, [editingIndex]);

  const normalizedValues = useMemo(
    () => values.map((v) => normalizeTagValue(v, lowercase)).filter(Boolean),
    [values, lowercase],
  );

  const selectedLower = useMemo(
    () => new Set(normalizedValues.map((v) => v.toLowerCase())),
    [normalizedValues],
  );

  const dirSuggestions = useMemo(
    () => normalizeSuggestions(suggestions, lowercase),
    [suggestions, lowercase],
  );

  const quickChips = useMemo(
    () => normalizeSuggestions(quickSuggestions, lowercase),
    [quickSuggestions, lowercase],
  );

  const trimmedQuery = normalizeTagValue(query, lowercase);

  const filteredSuggestions = useMemo(() => {
    const q = trimmedQuery.toLowerCase();
    if (!q) return dirSuggestions.slice(0, 30);
    const starts: typeof dirSuggestions = [];
    const includes: typeof dirSuggestions = [];
    for (const s of dirSuggestions) {
      const low = s.label.toLowerCase();
      if (low.startsWith(q)) starts.push(s);
      else if (low.includes(q)) includes.push(s);
    }
    return [...starts, ...includes].slice(0, 30);
  }, [dirSuggestions, trimmedQuery]);

  const exactMatchExists = useMemo(() => {
    if (!trimmedQuery) return true;
    const q = trimmedQuery.toLowerCase();
    return (
      selectedLower.has(q) || dirSuggestions.some((s) => s.key === q)
    );
  }, [trimmedQuery, selectedLower, dirSuggestions]);

  const showCreateRow = Boolean(trimmedQuery) && !exactMatchExists;
  const totalMenuItems = filteredSuggestions.length + (showCreateRow ? 1 : 0);

  useEffect(() => {
    setActiveIndex(0);
  }, [trimmedQuery, open]);

  const addValues = useCallback(
    (rawItems: string[]) => {
      if (disabled) return;
      const next = deduplicateTags([...normalizedValues, ...rawItems], lowercase);
      onChange(next);
    },
    [disabled, normalizedValues, lowercase, onChange],
  );

  const addSingleValue = useCallback(
    (raw: string) => {
      const cleaned = normalizeTagValue(raw, lowercase);
      if (!cleaned) return;
      const match = dirSuggestions.find((s) => s.key === cleaned.toLowerCase());
      addValues([match ? match.label : cleaned]);
      setQuery("");
    },
    [lowercase, dirSuggestions, addValues],
  );

  const toggleValue = useCallback(
    (label: string) => {
      if (disabled) return;
      const low = label.trim().toLowerCase();
      if (selectedLower.has(low)) {
        onChange(normalizedValues.filter((v) => v.toLowerCase() !== low));
      } else {
        addValues([label]);
      }
      setQuery("");
    },
    [disabled, selectedLower, normalizedValues, onChange, addValues],
  );

  const removeAt = useCallback(
    (idx: number) => {
      if (disabled) return;
      if (editingIndex === idx) {
        setEditingIndex(null);
        setEditDraft("");
      }
      onChange(normalizedValues.filter((_, i) => i !== idx));
    },
    [disabled, editingIndex, normalizedValues, onChange],
  );

  const commitEdit = useCallback(
    (idx: number) => {
      const cleaned = normalizeTagValue(editDraft, lowercase);
      setEditingIndex(null);
      setEditDraft("");
      if (!cleaned) {
        onChange(normalizedValues.filter((_, i) => i !== idx));
        return;
      }
      const next = normalizedValues.map((v, i) => (i === idx ? cleaned : v));
      onChange(deduplicateTags(next, lowercase));
    },
    [editDraft, lowercase, normalizedValues, onChange],
  );

  const moveChip = useCallback(
    (fromIdx: number, toIdx: number) => {
      if (disabled || !allowReorder) return;
      if (
        fromIdx === toIdx ||
        fromIdx < 0 ||
        toIdx < 0 ||
        fromIdx >= normalizedValues.length ||
        toIdx >= normalizedValues.length
      ) {
        return;
      }
      const next = [...normalizedValues];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      onChange(next);
    },
    [disabled, allowReorder, normalizedValues, onChange],
  );

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown" && open && totalMenuItems > 0) {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % totalMenuItems);
      return;
    }
    if (e.key === "ArrowUp" && open && totalMenuItems > 0) {
      e.preventDefault();
      setActiveIndex((prev) => (prev - 1 + totalMenuItems) % totalMenuItems);
      return;
    }
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      if (open && totalMenuItems > 0 && trimmedQuery) {
        if (showCreateRow && activeIndex === 0) {
          addSingleValue(trimmedQuery);
          return;
        }
        const suggestionIdx = showCreateRow ? activeIndex - 1 : activeIndex;
        const chosen = filteredSuggestions[suggestionIdx];
        if (chosen) {
          toggleValue(chosen.label);
          return;
        }
      }
      if (trimmedQuery) {
        addSingleValue(trimmedQuery);
      } else if (e.key === "Enter" && open && filteredSuggestions[activeIndex]) {
        toggleValue(filteredSuggestions[activeIndex].label);
      }
      return;
    }
    if (e.key === "Backspace" && !query && normalizedValues.length > 0) {
      e.preventDefault();
      removeAt(normalizedValues.length - 1);
      return;
    }
    if (e.key === "Escape") {
      setOpen(false);
      inputRef.current?.blur();
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData("text");
    if (!pasted) return;
    if (/[,;\n\r]/.test(pasted) || (pasted.match(/#/g)?.length ?? 0) > 1) {
      e.preventDefault();
      const batch = parseTagBatch(pasted, lowercase);
      if (batch.length > 0) {
        addValues(batch);
        setQuery("");
      }
    }
  };

  const defaultPlaceholder =
    placeholder ??
    (kind === "topics"
      ? "Add topics..."
      : bulkMode === "remove"
        ? "Tags to remove..."
        : bulkMode === "replace"
          ? "Replacement tags..."
          : "Add tags...");

  const popoverVisible =
    !disabled &&
    open &&
    (filteredSuggestions.length > 0 || showCreateRow);

  return (
    <div ref={containerRef} className={`relative min-w-0 space-y-1.5 ${className}`}>
      {bulkMode && onBulkModeChange && (
        <div
          className="inline-flex items-center p-0.5 rounded-lg border"
          style={{
            backgroundColor: "var(--bg-surface-subtle)",
            borderColor: "var(--border-subtle)",
          }}
          role="radiogroup"
          aria-label="Tag update mode"
        >
          {(
            [
              { id: "add", label: "Add" },
              { id: "remove", label: "Remove" },
              { id: "replace", label: "Replace" },
            ] as const
          ).map((opt) => {
            const active = bulkMode === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => onBulkModeChange(opt.id)}
                className="h-6 px-2.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer"
                style={{
                  backgroundColor: active
                    ? opt.id === "remove"
                      ? "color-mix(in srgb, var(--danger) 14%, transparent)"
                      : "var(--bg-elevated)"
                    : "transparent",
                  color: active
                    ? opt.id === "remove"
                      ? "var(--danger)"
                      : "var(--accent)"
                    : "var(--text-secondary)",
                  boxShadow: active ? "0 1px 2px rgba(0,0,0,0.08)" : undefined,
                }}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      )}

      {/* Main unified chip + input box */}
      <div
        onClick={() => {
          if (!disabled && editingIndex === null) {
            inputRef.current?.focus();
          }
        }}
        className={`flex flex-wrap items-center gap-1 rounded-lg border px-1.5 transition-colors ${
          compact ? "py-1 min-h-[32px]" : "py-1.5 min-h-[36px]"
        } ${
          disabled
            ? "opacity-55 cursor-not-allowed"
            : "cursor-text hover:border-[var(--border-strong)]"
        }`}
        style={{
          backgroundColor: "var(--bg-surface-subtle)",
          borderColor: open && !disabled ? "var(--accent)" : "var(--border-subtle)",
        }}
        aria-label={ariaLabel}
      >
        {normalizedValues.map((val, idx) => {
          const isEditing = editingIndex === idx;
          const isDragging = dragIndex === idx;
          const isDropTarget =
            dropTargetIndex === idx && dragIndex !== null && dragIndex !== idx;

          if (isEditing) {
            return (
              <input
                key={`edit-${idx}`}
                ref={editInputRef}
                type="text"
                value={editDraft}
                onChange={(e) => setEditDraft(e.target.value)}
                onBlur={() => commitEdit(idx)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    commitEdit(idx);
                  } else if (e.key === "Escape") {
                    e.preventDefault();
                    setEditingIndex(null);
                    setEditDraft("");
                  }
                }}
                onClick={(e) => e.stopPropagation()}
                className="h-6 min-w-[64px] max-w-[160px] px-1.5 rounded-md border text-[11px] font-medium outline-none"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--accent)",
                  color: "var(--text-primary)",
                }}
                size={Math.max(6, editDraft.length + 1)}
              />
            );
          }

          return (
            <span
              key={`${val.toLowerCase()}-${idx}`}
              draggable={allowReorder && !disabled}
              tabIndex={allowReorder && !disabled ? 0 : undefined}
              onDragStart={(e) => {
                if (!allowReorder || disabled) return;
                e.stopPropagation();
                setDragIndex(idx);
                e.dataTransfer.effectAllowed = "move";
                e.dataTransfer.setData("text/plain", val);
              }}
              onDragOver={(e) => {
                if (!allowReorder || dragIndex === null || dragIndex === idx) {
                  return;
                }
                e.preventDefault();
                e.stopPropagation();
                e.dataTransfer.dropEffect = "move";
                setDropTargetIndex(idx);
              }}
              onDragLeave={() => {
                setDropTargetIndex((prev) => (prev === idx ? null : prev));
              }}
              onDrop={(e) => {
                if (!allowReorder || dragIndex === null) return;
                e.preventDefault();
                e.stopPropagation();
                const from = dragIndex;
                setDragIndex(null);
                setDropTargetIndex(null);
                moveChip(from, idx);
              }}
              onDragEnd={() => {
                setDragIndex(null);
                setDropTargetIndex(null);
              }}
              onKeyDown={(e) => {
                if (e.altKey && e.key === "ArrowLeft") {
                  e.preventDefault();
                  moveChip(idx, idx - 1);
                } else if (e.altKey && e.key === "ArrowRight") {
                  e.preventDefault();
                  moveChip(idx, idx + 1);
                } else if (e.key === "Enter" && allowInlineEdit && !disabled) {
                  e.preventDefault();
                  setEditingIndex(idx);
                  setEditDraft(val);
                } else if (
                  (e.key === "Backspace" || e.key === "Delete") &&
                  !disabled
                ) {
                  e.preventDefault();
                  removeAt(idx);
                }
              }}
              title={
                allowInlineEdit
                  ? allowReorder
                    ? "Click to edit · Drag or Alt+←/→ to reorder"
                    : "Click to edit"
                  : undefined
              }
              className={`group/chip inline-flex items-center gap-1 pl-1.5 pr-1 py-0.5 rounded-md text-[11px] font-medium leading-tight max-w-full border transition-all select-none focus:outline-none focus:ring-1 focus:ring-[var(--accent)] ${
                isDragging ? "opacity-40 scale-95" : ""
              } ${
                isDropTarget
                  ? "ring-2 ring-[var(--accent)]"
                  : ""
              }`}
              style={{
                backgroundColor:
                  kind === "topics"
                    ? "var(--accent-soft)"
                    : "var(--bg-elevated)",
                borderColor: isDropTarget
                  ? "var(--accent)"
                  : kind === "topics"
                    ? "color-mix(in srgb, var(--accent) 25%, transparent)"
                    : "var(--border-subtle)",
                color:
                  kind === "topics" ? "var(--accent)" : "var(--text-primary)",
              }}
            >
              {showGrip && allowReorder && !disabled && (
                <GripVertical className="w-2.5 h-2.5 shrink-0 opacity-40 cursor-grab" />
              )}
              {!prefixHash && (
                <Icon className="w-2.5 h-2.5 shrink-0 opacity-65" />
              )}
              <button
                type="button"
                disabled={disabled || !allowInlineEdit}
                onClick={(e) => {
                  e.stopPropagation();
                  if (!allowInlineEdit || disabled) return;
                  setEditingIndex(idx);
                  setEditDraft(val);
                }}
                className={`truncate text-left ${
                  allowInlineEdit && !disabled
                    ? "cursor-text hover:underline decoration-dotted underline-offset-2"
                    : "cursor-default"
                }`}
              >
                {prefixHash && kind === "tags" ? `#${val}` : val}
              </button>
              {!disabled && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    removeAt(idx);
                  }}
                  aria-label={`Remove ${val}`}
                  className="p-0.5 rounded hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer shrink-0 opacity-70 hover:opacity-100"
                >
                  <X className="w-2.5 h-2.5" />
                </button>
              )}
            </span>
          );
        })}

        <input
          ref={inputRef}
          type="text"
          value={query}
          disabled={disabled}
          autoFocus={autoFocus}
          onFocus={() => setOpen(true)}
          onBlur={() => {
            window.setTimeout(() => setOpen(false), 150);
          }}
          onChange={(e) => {
            const raw = e.target.value;
            if (raw.includes(",")) {
              const parts = raw.split(",");
              const last = parts.pop() ?? "";
              const toAdd = parts
                .map((p) => normalizeTagValue(p, lowercase))
                .filter(Boolean);
              if (toAdd.length > 0) addValues(toAdd);
              setQuery(last);
            } else {
              setQuery(raw);
            }
            setOpen(true);
          }}
          onKeyDown={handleInputKeyDown}
          onPaste={handlePaste}
          placeholder={normalizedValues.length === 0 ? defaultPlaceholder : "Add..."}
          className="flex-1 min-w-[76px] bg-transparent text-xs px-1 py-0.5 outline-none placeholder:opacity-50"
          style={{ color: "var(--text-primary)" }}
        />
      </div>

      {/* Quick suggestions (e.g. tags currently on selected items in bulk mode) */}
      {quickChips.length > 0 && (
        <div className="space-y-1">
          <div
            className="text-[10.5px] font-medium"
            style={{ color: "var(--text-muted)" }}
          >
            {quickSuggestionsLabel}
          </div>
          <div className="flex flex-wrap gap-1">
            {quickChips.slice(0, 14).map((entry) => {
              const active = selectedLower.has(entry.key);
              return (
                <button
                  key={entry.key}
                  type="button"
                  disabled={disabled}
                  onClick={() => toggleValue(entry.label)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-medium transition-colors cursor-pointer hover:border-[var(--border-strong)]"
                  style={{
                    backgroundColor: active
                      ? "var(--accent-soft)"
                      : "var(--bg-surface)",
                    borderColor: active
                      ? "var(--accent)"
                      : "var(--border-subtle)",
                    color: active ? "var(--accent)" : "var(--text-secondary)",
                  }}
                >
                  <Icon className="w-2.5 h-2.5 opacity-65" />
                  <span className="truncate max-w-[140px]">{entry.label}</span>
                  {entry.count !== undefined && (
                    <span className="font-mono tabular-nums text-[10px] opacity-65">
                      {entry.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Autocomplete Suggestions Popover */}
      {popoverVisible && (
        <div
          role="listbox"
          className={`absolute left-0 right-0 z-[70] max-h-52 overflow-y-auto rounded-xl border p-1 space-y-0.5 ${
            popoverPlacement === "top"
              ? "bottom-full mb-1"
              : "top-full mt-1"
          }`}
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-strong)",
            boxShadow: "var(--shadow-popover)",
          }}
        >
          {showCreateRow && (
            <button
              type="button"
              role="option"
              aria-selected={activeIndex === 0}
              onMouseDown={(e) => {
                e.preventDefault();
                addSingleValue(trimmedQuery);
              }}
              onMouseEnter={() => setActiveIndex(0)}
              className="w-full px-2 py-1.5 rounded-lg text-left text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors"
              style={{
                backgroundColor:
                  activeIndex === 0 ? "var(--accent-soft)" : "transparent",
                color: "var(--accent)",
              }}
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">
                Create {kind === "topics" ? "topic" : "tag"} &ldquo;{trimmedQuery}&rdquo;
              </span>
            </button>
          )}
          {filteredSuggestions.map((entry, i) => {
            const menuIdx = showCreateRow ? i + 1 : i;
            const isHighlighted = activeIndex === menuIdx;
            const isSelected = selectedLower.has(entry.key);
            return (
              <button
                key={entry.key}
                type="button"
                role="option"
                aria-selected={isHighlighted}
                onMouseDown={(e) => {
                  e.preventDefault();
                  toggleValue(entry.label);
                }}
                onMouseEnter={() => setActiveIndex(menuIdx)}
                className="w-full px-2 py-1.5 rounded-lg text-left text-xs flex items-center justify-between gap-2 cursor-pointer transition-colors"
                style={{
                  backgroundColor: isSelected
                    ? "var(--accent-soft)"
                    : isHighlighted
                      ? "var(--bg-surface-hover)"
                      : "transparent",
                  color: isSelected ? "var(--accent)" : "var(--text-primary)",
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
                {entry.count !== undefined && (
                  <span
                    className="text-[10.5px] font-mono tabular-nums shrink-0"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {entry.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
