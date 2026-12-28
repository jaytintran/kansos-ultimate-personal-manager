import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Award,
  Calendar,
  Check,
  CheckSquare,
  Flame,
  Plus,
  Shield,
  Star,
  Tag,
  Timer,
  Trophy,
  X,
} from "lucide-react";
import { NlpTypeOption } from "../NlpInputBar";
import { EntryType } from "../../types";
import {
  formatIdentityDisplayLabel,
  normalizeIdentityKey,
} from "../../utils/achievementEvidence";
import { addDaysToKey } from "../../utils/date";
import { BACK_PRIORITY, useBackHandler } from "../../utils/androidBackNav";

export const ACHIEVEMENT_TYPE_OPTIONS: NlpTypeOption[] = [
  {
    id: "log",
    command: "/log",
    label: "Log",
    hint: "Standalone win or milestone",
    icon: Flame,
    colorVar: "var(--warning)",
  },
  {
    id: "task",
    command: "/task",
    label: "Task",
    hint: "Completed focus task",
    icon: CheckSquare,
    colorVar: "var(--color-entity-blue)",
  },
  {
    id: "event",
    command: "/event",
    label: "Event",
    hint: "Completed event or gathering",
    icon: Calendar,
    colorVar: "var(--success)",
  },
  {
    id: "timeblock",
    command: "/timeblock",
    aliases: ["block"],
    label: "Block",
    hint: "Completed deep work session",
    icon: Timer,
    colorVar: "var(--accent)",
  },
];

interface AchievementComposerModalProps {
  open: boolean;
  onClose: () => void;
  baseDateKey: string;
  availableTags: string[];
  availableIdentities?: string[];
  activeIdentityLabel?: string | null;
  onAddCustomIdentity?: (rawLabel: string) => string | null;
  onSubmitEntry: (
    raw: string,
    type: EntryType,
    options: {
      title?: string;
      content?: string;
      scheduledAt?: string;
      tags?: string[];
      proofTakeaway: string;
      coreProof: boolean;
      identityLabels?: string[];
    },
  ) => unknown;
}

function getCurrentTimeHHMM(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
}

function buildIsoFromDateTime(dateKey: string, timeHHMM: string): string {
  const [yStr, mStr, dStr] = dateKey.split("-");
  const y = Number(yStr);
  const m = Number(mStr);
  const d = Number(dStr);
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) {
    return new Date().toISOString();
  }
  let hh = 12;
  let mm = 0;
  if (timeHHMM && /^\d{1,2}:\d{2}$/.test(timeHHMM)) {
    const [hPart, mPart] = timeHHMM.split(":").map(Number);
    if (Number.isFinite(hPart) && Number.isFinite(mPart)) {
      hh = Math.min(23, Math.max(0, hPart));
      mm = Math.min(59, Math.max(0, mPart));
    }
  }
  return new Date(y, m - 1, d, hh, mm, 0, 0).toISOString();
}

export const AchievementComposerModal: React.FC<
  AchievementComposerModalProps
> = ({
  open,
  onClose,
  baseDateKey,
  availableTags,
  availableIdentities = [],
  activeIdentityLabel,
  onAddCustomIdentity,
  onSubmitEntry,
}) => {
  const [title, setTitle] = useState("");
  const [type, setType] = useState<EntryType>("log");
  const [dateKey, setDateKey] = useState(baseDateKey);
  const [timeValue, setTimeValue] = useState(getCurrentTimeHHMM);
  const [notes, setNotes] = useState("");
  const [takeaway, setTakeaway] = useState("");
  const [coreProof, setCoreProof] = useState(false);
  const [selectedIdentities, setSelectedIdentities] = useState<string[]>([]);
  const [customIdentityInput, setCustomIdentityInput] = useState("");
  const [localExtraIdentities, setLocalExtraIdentities] = useState<string[]>([]);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [customTagInput, setCustomTagInput] = useState("");

  const titleInputRef = useRef<HTMLInputElement | null>(null);
  const yesterdayKey = useMemo(() => addDaysToKey(baseDateKey, -1), [baseDateKey]);

  const allIdentityKeys = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const raw of [
      ...availableIdentities,
      ...localExtraIdentities,
      ...(activeIdentityLabel ? [activeIdentityLabel] : []),
    ]) {
      const key = normalizeIdentityKey(raw);
      if (key && !seen.has(key)) {
        seen.add(key);
        list.push(key);
      }
    }
    return list;
  }, [availableIdentities, localExtraIdentities, activeIdentityLabel]);

  const allTagOptions = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const raw of [...selectedTags, ...availableTags]) {
      const clean = raw.trim().replace(/^#/, "");
      const lower = clean.toLowerCase();
      if (clean && !seen.has(lower)) {
        seen.add(lower);
        list.push(clean);
      }
    }
    return list;
  }, [selectedTags, availableTags]);

  // Reset form fields fresh whenever modal opens
  useEffect(() => {
    if (!open) return;
    setTitle("");
    setType("log");
    setDateKey(baseDateKey);
    setTimeValue(getCurrentTimeHHMM());
    setNotes("");
    setTakeaway("");
    setCoreProof(false);
    setSelectedIdentities(
      activeIdentityLabel ? [normalizeIdentityKey(activeIdentityLabel)] : [],
    );
    setCustomIdentityInput("");
    setLocalExtraIdentities([]);
    setSelectedTags([]);
    setCustomTagInput("");
    const timer = window.setTimeout(() => {
      titleInputRef.current?.focus();
    }, 60);
    return () => window.clearTimeout(timer);
  }, [open, baseDateKey, activeIdentityLabel]);

  const resetAndClose = useCallback(() => {
    onClose();
  }, [onClose]);

  useBackHandler(open, BACK_PRIORITY.MODAL, resetAndClose);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (e.defaultPrevented) return;
        resetAndClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, resetAndClose]);

  if (!open) return null;

  const canSubmit = title.trim().length > 0;

  const toggleIdentity = (key: string) => {
    setSelectedIdentities((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key],
    );
  };

  const handleAddIdentity = () => {
    const raw = customIdentityInput.trim();
    if (!raw) return;
    const key = normalizeIdentityKey(raw);
    if (!key) return;
    onAddCustomIdentity?.(raw);
    setLocalExtraIdentities((prev) =>
      prev.includes(key) ? prev : [...prev, key],
    );
    setSelectedIdentities((prev) =>
      prev.includes(key) ? prev : [...prev, key],
    );
    setCustomIdentityInput("");
  };

  const toggleTag = (tag: string) => {
    setSelectedTags((prev) => {
      const exists = prev.some((t) => t.toLowerCase() === tag.toLowerCase());
      return exists
        ? prev.filter((t) => t.toLowerCase() !== tag.toLowerCase())
        : [...prev, tag];
    });
  };

  const handleAddTag = () => {
    const clean = customTagInput.trim().replace(/^#/, "");
    if (!clean) return;
    setSelectedTags((prev) =>
      prev.some((t) => t.toLowerCase() === clean.toLowerCase())
        ? prev
        : [...prev, clean],
    );
    setCustomTagInput("");
  };

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      titleInputRef.current?.focus();
      return;
    }

    const pendingTag = customTagInput.trim().replace(/^#/, "");
    const finalTags =
      pendingTag &&
      !selectedTags.some((t) => t.toLowerCase() === pendingTag.toLowerCase())
        ? [...selectedTags, pendingTag]
        : selectedTags;

    const scheduledAt = buildIsoFromDateTime(dateKey, timeValue);
    const created = onSubmitEntry(cleanTitle, type, {
      title: cleanTitle,
      content: notes.trim(),
      scheduledAt,
      tags: finalTags,
      proofTakeaway: takeaway.trim(),
      coreProof,
      identityLabels: selectedIdentities,
    });

    if (created) {
      resetAndClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 overscroll-none"
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-achievement-modal-title"
    >
      <div
        className="absolute inset-0 bg-black/45 backdrop-blur-[2px]"
        onClick={resetAndClose}
        aria-hidden="true"
      />

      <form
        onSubmit={handleSubmit}
        onKeyDown={(e) => {
          if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
            e.preventDefault();
            handleSubmit();
          }
        }}
        className="relative z-10 w-full sm:max-w-lg max-h-[90dvh] sm:max-h-[88dvh] flex flex-col rounded-t-2xl sm:rounded-2xl border-t border-x sm:border overflow-hidden animate-folio-sheet-up sm:animate-none"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-strong)",
          boxShadow: "var(--shadow-popover)",
        }}
      >
        {/* Sticky Header */}
        <div
          className="shrink-0 px-4 sm:px-5 pt-2.5 sm:pt-4 pb-3 border-b"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          {/* Mobile sheet grab handle */}
          <div className="sm:hidden flex justify-center mb-2">
            <span
              className="w-9 h-1 rounded-full opacity-40"
              style={{ backgroundColor: "var(--text-muted)" }}
              aria-hidden="true"
            />
          </div>

          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
                style={{
                  backgroundColor: "rgba(217, 119, 6, 0.14)",
                  color: "var(--warning)",
                }}
              >
                <Trophy className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <h2
                  id="new-achievement-modal-title"
                  className="font-display text-sm sm:text-[15px] font-semibold leading-tight"
                  style={{ color: "var(--text-primary)" }}
                >
                  New Achievement
                </h2>
                <p
                  className="text-[11px] leading-snug mt-0.5 truncate"
                  style={{ color: "var(--text-muted)" }}
                >
                  Record a milestone with context, takeaway, and proof tags.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={resetAndClose}
              aria-label="Close new achievement dialog"
              className="h-8 w-8 rounded-lg flex items-center justify-center shrink-0 transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
              style={{ color: "var(--text-muted)" }}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Form Body */}
        <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-5 py-4 space-y-4">
          {/* Title */}
          <div className="space-y-1.5">
            <label
              htmlFor="achievement-title-input"
              className="block text-[11px] font-semibold uppercase tracking-wider"
              style={{ color: "var(--text-muted)" }}
            >
              Title <span style={{ color: "var(--danger)" }}>*</span>
            </label>
            <input
              ref={titleInputRef}
              id="achievement-title-input"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Shipped v2 launch on schedule"
              className="w-full h-10 px-3 rounded-xl border text-sm outline-none transition-colors focus:border-[var(--accent)]"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
            />
          </div>

          {/* Type Segmented Selector */}
          <div className="space-y-1.5">
            <div
              className="text-[11px] font-semibold uppercase tracking-wider"
              style={{ color: "var(--text-muted)" }}
            >
              Type
            </div>
            <div
              role="radiogroup"
              aria-label="Achievement type"
              className="grid grid-cols-4 p-1 rounded-xl border gap-1"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
            >
              {ACHIEVEMENT_TYPE_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const active = type === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setType(opt.id as EntryType)}
                    className="h-9 px-2 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                    style={{
                      backgroundColor: active
                        ? "var(--bg-elevated)"
                        : "transparent",
                      color: active ? opt.colorVar : "var(--text-secondary)",
                    }}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Date & Time */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="achievement-date-input"
                className="text-[11px] font-semibold uppercase tracking-wider"
                style={{ color: "var(--text-muted)" }}
              >
                When
              </label>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setDateKey(baseDateKey)}
                  className="h-6 px-2 rounded-md border text-[11px] font-medium cursor-pointer transition-colors"
                  style={{
                    backgroundColor:
                      dateKey === baseDateKey
                        ? "var(--accent-soft)"
                        : "var(--bg-surface)",
                    borderColor:
                      dateKey === baseDateKey
                        ? "var(--accent)"
                        : "var(--border-subtle)",
                    color:
                      dateKey === baseDateKey
                        ? "var(--accent)"
                        : "var(--text-secondary)",
                  }}
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => setDateKey(yesterdayKey)}
                  className="h-6 px-2 rounded-md border text-[11px] font-medium cursor-pointer transition-colors"
                  style={{
                    backgroundColor:
                      dateKey === yesterdayKey
                        ? "var(--accent-soft)"
                        : "var(--bg-surface)",
                    borderColor:
                      dateKey === yesterdayKey
                        ? "var(--accent)"
                        : "var(--border-subtle)",
                    color:
                      dateKey === yesterdayKey
                        ? "var(--accent)"
                        : "var(--text-secondary)",
                  }}
                >
                  Yesterday
                </button>
              </div>
            </div>
            <div className="grid grid-cols-[1fr_132px] gap-2">
              <input
                id="achievement-date-input"
                type="date"
                value={dateKey}
                onChange={(e) => setDateKey(e.target.value)}
                aria-label="Achievement date"
                className="h-9 px-3 rounded-xl border text-xs font-mono tabular-nums outline-none focus:border-[var(--accent)]"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              />
              <input
                type="time"
                value={timeValue}
                onChange={(e) => setTimeValue(e.target.value)}
                aria-label="Achievement time"
                className="h-9 px-3 rounded-xl border text-xs font-mono tabular-nums outline-none focus:border-[var(--accent)]"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              />
            </div>
          </div>

          {/* What did this prove takeaway */}
          <div className="space-y-1.5">
            <label
              htmlFor="achievement-takeaway-input"
              className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider"
              style={{ color: "var(--text-muted)" }}
            >
              <Award className="w-3.5 h-3.5" style={{ color: "var(--warning)" }} />
              <span>What did this prove about you?</span>
            </label>
            <input
              id="achievement-takeaway-input"
              type="text"
              value={takeaway}
              onChange={(e) => setTakeaway(e.target.value)}
              placeholder="e.g. I can ship complex projects even under tight deadlines"
              className="w-full h-9 px-3 rounded-xl border text-xs outline-none transition-colors focus:border-[var(--accent)]"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
            />
          </div>

          {/* Description / Notes */}
          <div className="space-y-1.5">
            <label
              htmlFor="achievement-notes-input"
              className="block text-[11px] font-semibold uppercase tracking-wider"
              style={{ color: "var(--text-muted)" }}
            >
              Description / Notes
            </label>
            <textarea
              id="achievement-notes-input"
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Add context, metrics, or a short reflection..."
              className="w-full px-3 py-2.5 rounded-xl border text-xs leading-relaxed outline-none resize-y min-h-[78px] transition-colors focus:border-[var(--accent)]"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
            />
          </div>

          {/* Core Proof Pin Toggle */}
          <button
            type="button"
            role="switch"
            aria-checked={coreProof}
            onClick={() => setCoreProof((v) => !v)}
            className="w-full px-3 py-2.5 rounded-xl border flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
            style={{
              backgroundColor: coreProof
                ? "rgba(217, 119, 6, 0.12)"
                : "var(--bg-surface)",
              borderColor: coreProof ? "var(--warning)" : "var(--border-subtle)",
            }}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <Star
                className="w-4 h-4 shrink-0"
                style={{ color: coreProof ? "var(--warning)" : "var(--text-muted)" }}
                fill={coreProof ? "currentColor" : "none"}
              />
              <div className="min-w-0">
                <div
                  className="text-xs font-semibold"
                  style={{
                    color: coreProof ? "var(--warning)" : "var(--text-primary)",
                  }}
                >
                  Pin as Core Proof
                </div>
                <div
                  className="text-[11px] truncate"
                  style={{ color: "var(--text-muted)" }}
                >
                  Highlight this win in your Trophy Shelf and top evidence views
                </div>
              </div>
            </div>
            <span
              className="h-5 w-9 rounded-full p-0.5 transition-colors flex items-center shrink-0"
              style={{
                backgroundColor: coreProof
                  ? "var(--warning)"
                  : "var(--border-strong)",
                justifyContent: coreProof ? "flex-end" : "flex-start",
              }}
            >
              <span className="w-4 h-4 rounded-full bg-white shadow-xs" />
            </span>
          </button>

          {/* Multi-select Identities */}
          <div className="space-y-2">
            <div
              className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider"
              style={{ color: "var(--text-muted)" }}
            >
              <Shield className="w-3.5 h-3.5" style={{ color: "var(--accent)" }} />
              <span>Identities</span>
            </div>

            {allIdentityKeys.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {allIdentityKeys.map((key) => {
                  const active = selectedIdentities.includes(key);
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => toggleIdentity(key)}
                      aria-pressed={active}
                      className="h-7 px-2.5 rounded-lg border text-[11.5px] font-medium inline-flex items-center gap-1 transition-colors cursor-pointer"
                      style={{
                        backgroundColor: active
                          ? "var(--accent-soft)"
                          : "var(--bg-surface)",
                        borderColor: active
                          ? "var(--accent)"
                          : "var(--border-subtle)",
                        color: active
                          ? "var(--accent)"
                          : "var(--text-secondary)",
                      }}
                    >
                      {active && <Check className="w-3 h-3 shrink-0" />}
                      <span>{formatIdentityDisplayLabel(key)}</span>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={customIdentityInput}
                onChange={(e) => setCustomIdentityInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleAddIdentity();
                  }
                }}
                placeholder="Add new identity (e.g. Builder, Runner)..."
                aria-label="Add new identity"
                className="flex-1 min-w-0 h-8 px-2.5 rounded-lg border text-xs outline-none focus:border-[var(--accent)]"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              />
              <button
                type="button"
                disabled={!customIdentityInput.trim()}
                onClick={handleAddIdentity}
                className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1 shrink-0 disabled:opacity-40 cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              >
                <Plus className="w-3 h-3" />
                <span>Add</span>
              </button>
            </div>
          </div>

          {/* Tags */}
          <div className="space-y-2">
            <div
              className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider"
              style={{ color: "var(--text-muted)" }}
            >
              <Tag className="w-3.5 h-3.5" style={{ color: "var(--text-muted)" }} />
              <span>Tags</span>
            </div>

            {allTagOptions.length > 0 && (
              <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                {allTagOptions.map((tag) => {
                  const active = selectedTags.some(
                    (t) => t.toLowerCase() === tag.toLowerCase(),
                  );
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => toggleTag(tag)}
                      aria-pressed={active}
                      className="h-6.5 px-2 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 transition-colors cursor-pointer"
                      style={{
                        backgroundColor: active
                          ? "var(--accent-soft)"
                          : "var(--bg-surface)",
                        borderColor: active
                          ? "var(--accent)"
                          : "var(--border-subtle)",
                        color: active
                          ? "var(--accent)"
                          : "var(--text-secondary)",
                      }}
                    >
                      <span>#{tag}</span>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={customTagInput}
                onChange={(e) => setCustomTagInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleAddTag();
                  }
                }}
                placeholder="Add tag (e.g. career, health)..."
                aria-label="Add tag"
                className="flex-1 min-w-0 h-8 px-2.5 rounded-lg border text-xs outline-none focus:border-[var(--accent)]"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              />
              <button
                type="button"
                disabled={!customTagInput.trim()}
                onClick={handleAddTag}
                className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1 shrink-0 disabled:opacity-40 cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              >
                <Plus className="w-3 h-3" />
                <span>Add</span>
              </button>
            </div>
          </div>
        </div>

        {/* Sticky Footer */}
        <div
          className="shrink-0 px-4 sm:px-5 pt-3 pb-[calc(0.9rem+env(safe-area-inset-bottom,0px))] sm:pb-4 border-t flex items-center justify-end gap-2"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <button
            type="button"
            onClick={resetAndClose}
            className="h-9 px-3.5 rounded-xl border text-xs font-medium cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!canSubmit}
            className="h-9 px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-opacity hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-fg)",
            }}
          >
            <Trophy className="w-3.5 h-3.5 shrink-0" />
            <span>Save Achievement</span>
          </button>
        </div>
      </form>
    </div>
  );
};
