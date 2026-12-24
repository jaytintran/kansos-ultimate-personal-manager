import React, { useEffect, useState } from "react";
import {
  Clock,
  Palette,
  Plus,
  Sparkles,
  Sun,
  Sunrise,
  Sunset,
  X,
} from "lucide-react";
import { HabitIcon, SHARED_ICON_CATALOG } from "../IconLibrary";
import { IconPickerPopover } from "../IconPicker";
import { ColorPickerPopover } from "../ColorPicker";
import { useWorkspace } from "../../context/WorkspaceContext";
import {
  Habit,
  HabitFrequencyType,
  HabitTimeOfDay,
} from "../../types";
import { getContrastTextColor } from "../../utils/color";
import { getHabitFrequencyLabel } from "../../utils/date";

interface CreateHabitModalProps {
  open: boolean;
  onClose: () => void;
  onCreated?: (habit: Habit) => void;
}

interface HabitTemplate {
  title: string;
  purpose: string;
  icon: string;
  color: string;
  frequencyType: HabitFrequencyType;
  customDays?: number[];
  weeklyTarget?: number;
  timeOfDay: HabitTimeOfDay;
}

const HABIT_TEMPLATES: HabitTemplate[] = [
  {
    title: "Hydrate",
    purpose: "Drink a full glass of water right after waking",
    icon: "GlassWater",
    color: "#0284c7",
    frequencyType: "daily",
    timeOfDay: "morning",
  },
  {
    title: "Read 20m",
    purpose: "Learn something durable every day",
    icon: "BookOpen",
    color: "#b45309",
    frequencyType: "daily",
    timeOfDay: "evening",
  },
  {
    title: "Workout",
    purpose: "Build strength, energy, and consistency",
    icon: "Dumbbell",
    color: "#dc2626",
    frequencyType: "weekly",
    weeklyTarget: 4,
    timeOfDay: "afternoon",
  },
  {
    title: "Meditate",
    purpose: "10 calm minutes to reset attention",
    icon: "Flower2",
    color: "#7c3aed",
    frequencyType: "daily",
    timeOfDay: "morning",
  },
  {
    title: "Journal",
    purpose: "Capture wins, friction, and next focus",
    icon: "NotebookPen",
    color: "#0f766e",
    frequencyType: "daily",
    timeOfDay: "evening",
  },
  {
    title: "Walk 30m",
    purpose: "Fresh air and daylight step reset",
    icon: "Footprints",
    color: "#16a34a",
    frequencyType: "weekdays",
    timeOfDay: "afternoon",
  },
  {
    title: "Stretch",
    purpose: "Keep joints loose and posture tall",
    icon: "StretchHorizontal",
    color: "#0891b2",
    frequencyType: "daily",
    timeOfDay: "anytime",
  },
  {
    title: "Sleep 8h",
    purpose: "Lights out on time for deep recovery",
    icon: "BedDouble",
    color: "#4f46e5",
    frequencyType: "daily",
    timeOfDay: "evening",
  },
];

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const FREQ_OPTIONS: { id: HabitFrequencyType; label: string }[] = [
  { id: "daily", label: "Daily" },
  { id: "weekdays", label: "Weekdays" },
  { id: "weekly", label: "Weekly" },
  { id: "bi-weekly", label: "Bi-weekly" },
  { id: "monthly", label: "Monthly" },
  { id: "custom", label: "Custom" },
];

const TIME_OF_DAY_OPTIONS: {
  id: HabitTimeOfDay;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: "morning", label: "Morning", icon: Sunrise },
  { id: "afternoon", label: "Afternoon", icon: Sun },
  { id: "evening", label: "Evening", icon: Sunset },
  { id: "anytime", label: "Anytime", icon: Clock },
];

export const CreateHabitModal: React.FC<CreateHabitModalProps> = ({
  open,
  onClose,
  onCreated,
}) => {
  const { addHabit } = useWorkspace();

  const [title, setTitle] = useState("");
  const [purpose, setPurpose] = useState("");
  const [icon, setIcon] = useState("Flame");
  const [color, setColor] = useState("#b45309");
  const [frequencyType, setFrequencyType] = useState<HabitFrequencyType>("daily");
  const [customDays, setCustomDays] = useState<number[]>([1, 3, 5]);
  const [weeklyTarget, setWeeklyTarget] = useState(3);
  const [timeOfDay, setTimeOfDay] = useState<HabitTimeOfDay>("anytime");
  const [iconPickerSource, setIconPickerSource] = useState<
    "badge" | "field" | null
  >(null);
  const [colorPickerOpen, setColorPickerOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTitle("");
    setPurpose("");
    setIcon("Flame");
    setColor("#b45309");
    setFrequencyType("daily");
    setCustomDays([1, 3, 5]);
    setWeeklyTarget(3);
    setTimeOfDay("anytime");
    setIconPickerSource(null);
    setColorPickerOpen(false);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !iconPickerSource && !colorPickerOpen) {
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose, iconPickerSource, colorPickerOpen]);

  if (!open) return null;

  const applyTemplate = (tpl: HabitTemplate) => {
    setTitle(tpl.title);
    setPurpose(tpl.purpose);
    setIcon(tpl.icon);
    setColor(tpl.color);
    setFrequencyType(tpl.frequencyType);
    if (tpl.customDays) setCustomDays(tpl.customDays);
    if (tpl.weeklyTarget) setWeeklyTarget(tpl.weeklyTarget);
    setTimeOfDay(tpl.timeOfDay);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) return;
    const created = addHabit({
      title: trimmed,
      purpose: purpose.trim(),
      icon,
      color,
      frequencyType,
      customDays: frequencyType === "custom" ? customDays : undefined,
      weeklyTarget: frequencyType === "weekly" ? weeklyTarget : undefined,
      timeOfDay,
      status: "active",
    });
    onCreated?.(created);
    onClose();
  };

  const contrastFg = getContrastTextColor(color);
  const iconLabel =
    SHARED_ICON_CATALOG.find((i) => i.key.toLowerCase() === icon.toLowerCase())
      ?.label ?? icon;
  const freqPreview = getHabitFrequencyLabel({
    frequencyType,
    weeklyTarget,
    customDays,
  });

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/50 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Create Habit"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-2xl border overflow-hidden flex flex-col max-h-[90vh]"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-strong)",
          boxShadow: "var(--shadow-popover)",
        }}
      >
        {/* Header */}
        <div
          className="px-5 py-3.5 border-b flex items-center justify-between gap-3 shrink-0"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4" style={{ color }} />
            <h2 className="font-display text-base font-semibold tracking-tight">
              New Habit
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="h-8 w-8 rounded-lg flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer"
            style={{ color: "var(--text-muted)" }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-5">
          {/* Starter Templates */}
          <div className="space-y-2">
            <div
              className="text-[11px] font-semibold uppercase tracking-wider"
              style={{ color: "var(--text-muted)" }}
            >
              Quick Templates
            </div>
            <div className="flex flex-wrap gap-1.5">
              {HABIT_TEMPLATES.map((tpl) => {
                const active = title.trim().toLowerCase() === tpl.title.toLowerCase();
                return (
                  <button
                    key={tpl.title}
                    type="button"
                    onClick={() => applyTemplate(tpl)}
                    className="h-7 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                    style={{
                      backgroundColor: active ? `${tpl.color}18` : "var(--bg-surface)",
                      borderColor: active ? tpl.color : "var(--border-subtle)",
                      color: active ? tpl.color : "var(--text-secondary)",
                    }}
                  >
                    <HabitIcon name={tpl.icon} className="w-3.5 h-3.5" style={{ color: tpl.color }} />
                    <span>{tpl.title}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Live Badge Preview + Name & Purpose */}
          <div
            className="p-3.5 rounded-xl border flex items-start gap-3.5"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <div className="relative shrink-0">
              <button
                type="button"
                onClick={() => {
                  setColorPickerOpen(false);
                  setIconPickerSource((prev) =>
                    prev === "badge" ? null : "badge",
                  );
                }}
                title={`Change icon (${iconLabel})`}
                aria-label="Choose habit icon"
                className="h-12 w-12 rounded-xl flex items-center justify-center transition-transform hover:scale-105 cursor-pointer border"
                style={{
                  backgroundColor: `${color}1e`,
                  borderColor: `${color}55`,
                  color,
                }}
              >
                <HabitIcon name={icon} className="w-6 h-6" />
              </button>
              <IconPickerPopover
                open={iconPickerSource === "badge"}
                onClose={() => setIconPickerSource(null)}
                value={icon}
                onChange={(next) => setIcon(next)}
                accentColor={color}
                title="Habit Icon"
                align="left"
              />
            </div>

            <div className="flex-1 min-w-0 space-y-1.5">
              <input
                type="text"
                autoFocus
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Habit name (e.g. Morning Walk)..."
                className="w-full bg-transparent text-base font-display font-semibold outline-none placeholder:opacity-45"
                style={{ color: "var(--text-primary)" }}
              />
              <input
                type="text"
                value={purpose}
                onChange={(e) => setPurpose(e.target.value)}
                placeholder="Purpose or why this matters (optional)..."
                className="w-full bg-transparent text-xs outline-none placeholder:opacity-50"
                style={{ color: "var(--text-secondary)" }}
              />
            </div>
          </div>

          {/* Icon & Color Inline Controls */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5 relative">
              <label
                className="text-[11px] font-semibold uppercase tracking-wider block"
                style={{ color: "var(--text-muted)" }}
              >
                Color
              </label>
              <button
                type="button"
                onClick={() => {
                  setIconPickerSource(null);
                  setColorPickerOpen((prev) => !prev);
                }}
                className="w-full h-9 px-3 rounded-lg border flex items-center justify-between gap-2 text-xs font-medium cursor-pointer hover:bg-[var(--bg-surface-hover)] transition-colors"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: colorPickerOpen ? color : "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              >
                <span className="inline-flex items-center gap-2 min-w-0">
                  <span
                    className="w-4 h-4 rounded-full shrink-0 border border-black/10"
                    style={{ backgroundColor: color }}
                  />
                  <span className="font-mono uppercase text-[11px] truncate">
                    {color}
                  </span>
                </span>
                <Palette className="w-3.5 h-3.5 shrink-0" style={{ color: "var(--text-muted)" }} />
              </button>
              <ColorPickerPopover
                open={colorPickerOpen}
                onClose={() => setColorPickerOpen(false)}
                value={color}
                onChange={(hex) => setColor(hex)}
                title="Habit Color"
                align="left"
              />
            </div>

            <div className="space-y-1.5">
              <label
                className="text-[11px] font-semibold uppercase tracking-wider block"
                style={{ color: "var(--text-muted)" }}
              >
                Icon
              </label>
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setColorPickerOpen(false);
                    setIconPickerSource((prev) =>
                      prev === "field" ? null : "field",
                    );
                  }}
                  className="w-full h-9 px-3 rounded-lg border flex items-center justify-between gap-2 text-xs font-medium cursor-pointer hover:bg-[var(--bg-surface-hover)] transition-colors"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor:
                      iconPickerSource === "field"
                        ? color
                        : "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }}
                >
                  <span className="inline-flex items-center gap-2 min-w-0">
                    <HabitIcon name={icon} className="w-3.5 h-3.5 shrink-0" style={{ color }} />
                    <span className="truncate">{iconLabel}</span>
                  </span>
                </button>
                <IconPickerPopover
                  open={iconPickerSource === "field"}
                  onClose={() => setIconPickerSource(null)}
                  value={icon}
                  onChange={(next) => setIcon(next)}
                  accentColor={color}
                  title="Habit Icon"
                  align="left"
                />
              </div>
            </div>
          </div>

          {/* Cadence */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span
                className="text-[11px] font-semibold uppercase tracking-wider"
                style={{ color: "var(--text-muted)" }}
              >
                Cadence
              </span>
              <span
                className="text-[11px] font-mono"
                style={{ color }}
              >
                {freqPreview}
              </span>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {FREQ_OPTIONS.map((opt) => {
                const active = frequencyType === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setFrequencyType(opt.id)}
                    className="h-8 px-2.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer"
                    style={{
                      backgroundColor: active ? `${color}1c` : "var(--bg-surface)",
                      borderColor: active ? color : "var(--border-subtle)",
                      color: active ? color : "var(--text-secondary)",
                    }}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            {frequencyType === "weekly" && (
              <div
                className="pt-1 flex items-center gap-2 text-xs"
                style={{ color: "var(--text-secondary)" }}
              >
                <span>Target:</span>
                <input
                  type="number"
                  min={1}
                  max={7}
                  value={weeklyTarget}
                  onChange={(e) =>
                    setWeeklyTarget(
                      Math.max(1, Math.min(7, Number(e.target.value) || 1)),
                    )
                  }
                  className="w-14 h-8 px-2 rounded-lg border font-mono text-center outline-none focus:border-[var(--accent)]"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }}
                />
                <span>days per week</span>
              </div>
            )}

            {frequencyType === "custom" && (
              <div className="pt-1 space-y-2">
                <div className="flex flex-wrap gap-1.5">
                  {WEEKDAYS.map((day, idx) => {
                    const selected = customDays.includes(idx);
                    return (
                      <button
                        key={day}
                        type="button"
                        onClick={() =>
                          setCustomDays((prev) =>
                            selected
                              ? prev.length > 1
                                ? prev.filter((d) => d !== idx)
                                : prev
                              : [...prev, idx].sort(),
                          )
                        }
                        className="h-8 w-9 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer border"
                        style={{
                          backgroundColor: selected ? color : "var(--bg-surface)",
                          borderColor: selected ? color : "var(--border-subtle)",
                          color: selected ? contrastFg : "var(--text-secondary)",
                        }}
                      >
                        {day.slice(0, 2)}
                      </button>
                    );
                  })}
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCustomDays([1, 3, 5])}
                    className="px-2 py-0.5 rounded border text-[10.5px] font-medium cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                    style={{
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-muted)",
                    }}
                  >
                    M / W / F
                  </button>
                  <button
                    type="button"
                    onClick={() => setCustomDays([2, 4])}
                    className="px-2 py-0.5 rounded border text-[10.5px] font-medium cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                    style={{
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-muted)",
                    }}
                  >
                    Tu / Th
                  </button>
                  <button
                    type="button"
                    onClick={() => setCustomDays([0, 6])}
                    className="px-2 py-0.5 rounded border text-[10.5px] font-medium cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                    style={{
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-muted)",
                    }}
                  >
                    Weekends
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Time of Day */}
          <div className="space-y-2">
            <span
              className="text-[11px] font-semibold uppercase tracking-wider block"
              style={{ color: "var(--text-muted)" }}
            >
              Routine / Time of Day
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {TIME_OF_DAY_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const active = timeOfDay === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setTimeOfDay(opt.id)}
                    className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    style={{
                      backgroundColor: active ? `${color}1c` : "var(--bg-surface)",
                      borderColor: active ? color : "var(--border-subtle)",
                      color: active ? color : "var(--text-secondary)",
                    }}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div
          className="px-5 py-3.5 border-t flex items-center justify-end gap-2 shrink-0"
          style={{
            backgroundColor: "var(--bg-surface-subtle)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-3.5 rounded-xl border text-xs font-medium cursor-pointer hover:bg-[var(--bg-surface-hover)]"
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
            disabled={!title.trim()}
            className="h-9 px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer transition-opacity"
            style={{
              backgroundColor: color,
              color: contrastFg,
            }}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Create Habit</span>
          </button>
        </div>
      </form>
    </div>
  );
};
