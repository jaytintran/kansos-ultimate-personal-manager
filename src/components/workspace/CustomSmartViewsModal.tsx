import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Copy,
  FileText,
  ListChecks,
  MessageSquare,
  Plus,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { DynamicIcon } from "../IconLibrary";
import { IconPickerPopover } from "../IconPicker";
import {
  SMART_VIEW_COLOR_OPTIONS,
  SMART_VIEW_FIELD_META,
  SMART_VIEW_STATUS_OPTIONS,
  SMART_VIEW_TARGET_META,
  createSmartViewRule,
  getOperatorsForField,
  getSmartViewFieldLabel,
  useCustomSmartViews,
  type CustomSmartView,
  type CustomSmartViewRule,
  type SmartViewMatchMode,
  type SmartViewRuleField,
  type SmartViewRuleOperator,
  type SmartViewTarget,
} from "../../lib/customSmartViews";

export interface CustomSmartViewsModalProps {
  open: boolean;
  initialTarget: SmartViewTarget;
  initialEditId?: string | null;
  onClose: () => void;
  onSelectCreated?: (target: SmartViewTarget, smartViewId: string) => void;
}

const TARGET_TABS: Array<{
  id: SmartViewTarget;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "notes", label: "Notes", icon: FileText },
  { id: "lists", label: "Lists", icon: ListChecks },
  { id: "ai_vault", label: "AI Vault", icon: MessageSquare },
];

export const CustomSmartViewsModal: React.FC<CustomSmartViewsModalProps> = ({
  open,
  initialTarget,
  initialEditId = null,
  onClose,
  onSelectCreated,
}) => {
  const { allViews, upsert, remove, reorder } = useCustomSmartViews();
  const [activeTarget, setActiveTarget] = useState<SmartViewTarget>(initialTarget);
  const [editingId, setEditingId] = useState<string | null>(initialEditId);
  const [name, setName] = useState("");
  const [icon, setIcon] = useState(SMART_VIEW_TARGET_META[initialTarget].defaultIcon);
  const [color, setColor] = useState<string | undefined>(undefined);
  const [iconPickerOpen, setIconPickerOpen] = useState(false);
  const [matchMode, setMatchMode] = useState<SmartViewMatchMode>("all");
  const [includeNested, setIncludeNested] = useState(true);
  const [rules, setRules] = useState<CustomSmartViewRule[]>(() => [
    createSmartViewRule("container_name"),
  ]);
  const [error, setError] = useState<string | null>(null);

  const viewsForTarget = useMemo(
    () => allViews.filter((v) => v.target === activeTarget),
    [allViews, activeTarget],
  );

  const resetForm = (target: SmartViewTarget) => {
    setEditingId(null);
    setName("");
    setIcon(SMART_VIEW_TARGET_META[target].defaultIcon);
    setColor(undefined);
    setIconPickerOpen(false);
    setMatchMode("all");
    setIncludeNested(true);
    setRules([createSmartViewRule("container_name")]);
    setError(null);
  };

  const loadIntoForm = (view: CustomSmartView) => {
    setEditingId(view.id);
    setName(view.name);
    setIcon(view.icon || SMART_VIEW_TARGET_META[view.target].defaultIcon);
    setColor(view.color);
    setIconPickerOpen(false);
    setMatchMode(view.matchMode || "all");
    setIncludeNested(view.includeNested !== false);
    setRules(
      view.rules.length > 0
        ? view.rules.map((r) => ({ ...r }))
        : [createSmartViewRule("container_name")],
    );
    setError(null);
  };

  useEffect(() => {
    if (!open) return;
    setActiveTarget(initialTarget);
    if (initialEditId) {
      const found = allViews.find((v) => v.id === initialEditId);
      if (found) {
        setActiveTarget(found.target);
        loadIntoForm(found);
        return;
      }
    }
    resetForm(initialTarget);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialTarget, initialEditId]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const targetMeta = SMART_VIEW_TARGET_META[activeTarget];
  const hasContainerRule = rules.some((r) => r.field === "container_name");

  const handleSwitchTarget = (nextTarget: SmartViewTarget) => {
    setActiveTarget(nextTarget);
    resetForm(nextTarget);
  };

  const handleChangeRuleField = (ruleId: string, nextField: SmartViewRuleField) => {
    const fieldKind = SMART_VIEW_FIELD_META[nextField].kind;
    const nextOp: SmartViewRuleOperator =
      fieldKind === "boolean" ? "is_true" : fieldKind === "enum" ? "equals" : "contains";
    const defaultStatus =
      fieldKind === "enum" && activeTarget !== "ai_vault"
        ? SMART_VIEW_STATUS_OPTIONS[activeTarget][0]?.value || ""
        : "";
    setRules((prev) =>
      prev.map((r) =>
        r.id === ruleId
          ? { ...r, field: nextField, operator: nextOp, value: defaultStatus }
          : r,
      ),
    );
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) {
      setError("Give this smart view a name.");
      return;
    }
    const validRules = rules.filter((r) => {
      const kind = SMART_VIEW_FIELD_META[r.field].kind;
      if (kind === "boolean" || r.operator === "has_value") return true;
      return r.value.trim().length > 0;
    });
    if (validRules.length === 0) {
      setError("Add at least one rule with a value.");
      return;
    }
    const now = new Date().toISOString();
    const existing = editingId ? allViews.find((v) => v.id === editingId) : null;
    const saved: CustomSmartView = {
      id:
        existing?.id ||
        `csv_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
      target: activeTarget,
      name: cleanName,
      icon: icon || targetMeta.defaultIcon,
      color,
      matchMode,
      includeNested,
      rules: validRules.map((r) => ({ ...r, value: r.value.trim() })),
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    };
    upsert(saved);
    if (!existing && onSelectCreated && activeTarget === initialTarget) {
      onSelectCreated(activeTarget, saved.id);
    }
    resetForm(activeTarget);
  };

  const handleDuplicate = (view: CustomSmartView) => {
    const now = new Date().toISOString();
    const copy: CustomSmartView = {
      ...view,
      id: `csv_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
      name: `${view.name} Copy`,
      rules: view.rules.map((r) => ({
        ...r,
        id: `svr_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
      })),
      createdAt: now,
      updatedAt: now,
    };
    upsert(copy);
    loadIntoForm(copy);
  };

  const handleMove = (index: number, delta: -1 | 1) => {
    const targetIdx = index + delta;
    if (targetIdx < 0 || targetIdx >= viewsForTarget.length) return;
    const ids = viewsForTarget.map((v) => v.id);
    const [moved] = ids.splice(index, 1);
    ids.splice(targetIdx, 0, moved);
    reorder(activeTarget, ids);
  };

  const handleDelete = (view: CustomSmartView) => {
    remove(view.id);
    if (editingId === view.id) resetForm(activeTarget);
  };

  return (
    <div
      className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/50 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Manage Custom Smart Views"
    >
      <div
        className="w-full sm:max-w-3xl max-h-[92vh] sm:max-h-[85vh] flex flex-col rounded-t-2xl sm:rounded-2xl border shadow-2xl overflow-hidden"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
          color: "var(--text-primary)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className="px-4 sm:px-5 py-3.5 border-b flex items-center justify-between gap-3 shrink-0"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <Sparkles className="w-4 h-4 shrink-0" style={{ color: "var(--accent)" }} />
            <div className="min-w-0">
              <h2 className="font-display text-sm sm:text-base font-semibold truncate">
                Custom Smart Views
              </h2>
              <p className="text-[11px] truncate" style={{ color: "var(--text-muted)" }}>
                Create and manage rule-based smart views across Notes, Lists, and AI Vault.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="h-8 w-8 rounded-lg flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
            style={{ color: "var(--text-muted)" }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* View Tabs */}
        <div
          className="px-4 sm:px-5 py-2 border-b flex items-center gap-1.5 shrink-0"
          style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-canvas)" }}
        >
          {TARGET_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = tab.id === activeTarget;
            const count = allViews.filter((v) => v.target === tab.id).length;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleSwitchTarget(tab.id)}
                className="px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
                style={{
                  backgroundColor: active ? "var(--accent-soft)" : "transparent",
                  color: active ? "var(--accent)" : "var(--text-secondary)",
                }}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
                {count > 0 && (
                  <span
                    className="font-mono tabular-nums text-[10.5px]"
                    style={{ color: active ? "var(--accent)" : "var(--text-muted)" }}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-y-auto md:overflow-hidden">
          {/* Existing custom views list */}
          <div
            className="md:w-60 shrink-0 border-b md:border-b-0 md:border-r p-3 space-y-2 md:overflow-y-auto"
            style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-canvas)" }}
          >
            <div className="flex items-center justify-between px-1">
              <span
                className="text-[10.5px] font-semibold uppercase tracking-wider"
                style={{ color: "var(--text-muted)" }}
              >
                Saved ({viewsForTarget.length})
              </span>
              <button
                type="button"
                onClick={() => resetForm(activeTarget)}
                className="text-[11px] font-medium flex items-center gap-1 px-1.5 py-0.5 rounded hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                style={{ color: "var(--accent)" }}
              >
                <Plus className="w-3 h-3" />
                <span>New</span>
              </button>
            </div>

            {viewsForTarget.length === 0 ? (
              <div
                className="px-2 py-6 text-center text-[11.5px] rounded-xl border border-dashed"
                style={{ color: "var(--text-muted)", borderColor: "var(--border-subtle)" }}
              >
                No custom {targetMeta.label} smart views yet.
              </div>
            ) : (
              <div className="space-y-1">
                {viewsForTarget.map((view, idx) => {
                  const isEditing = editingId === view.id;
                  return (
                    <div
                      key={view.id}
                      className="group rounded-lg px-2 py-1.5 flex items-center gap-2 transition-colors cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                      style={{
                        backgroundColor: isEditing ? "var(--accent-soft)" : undefined,
                      }}
                      onClick={() => loadIntoForm(view)}
                    >
                      <DynamicIcon
                        name={view.icon || targetMeta.defaultIcon}
                        className="w-3.5 h-3.5 shrink-0"
                        style={{
                          color: isEditing
                            ? "var(--accent)"
                            : view.color || "var(--text-muted)",
                        }}
                      />
                      <div className="min-w-0 flex-1">
                        <div
                          className="text-xs font-medium truncate"
                          style={{ color: isEditing ? "var(--accent)" : "var(--text-primary)" }}
                        >
                          {view.name}
                        </div>
                        <div className="text-[10px] truncate" style={{ color: "var(--text-muted)" }}>
                          {view.rules.length} {view.rules.length === 1 ? "rule" : "rules"} ·{" "}
                          {view.matchMode === "any" ? "Any" : "All"}
                        </div>
                      </div>
                      <div
                        className="flex items-center gap-0.5 opacity-80 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity shrink-0"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => handleMove(idx, -1)}
                          disabled={idx === 0}
                          aria-label="Move up"
                          className="h-5 w-5 rounded flex items-center justify-center hover:bg-[var(--bg-surface)] disabled:opacity-30 cursor-pointer"
                          style={{ color: "var(--text-muted)" }}
                        >
                          <ArrowUp className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMove(idx, 1)}
                          disabled={idx === viewsForTarget.length - 1}
                          aria-label="Move down"
                          className="h-5 w-5 rounded flex items-center justify-center hover:bg-[var(--bg-surface)] disabled:opacity-30 cursor-pointer"
                          style={{ color: "var(--text-muted)" }}
                        >
                          <ArrowDown className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDuplicate(view)}
                          aria-label="Duplicate"
                          className="h-5 w-5 rounded flex items-center justify-center hover:bg-[var(--bg-surface)] cursor-pointer"
                          style={{ color: "var(--text-muted)" }}
                        >
                          <Copy className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(view)}
                          aria-label="Delete"
                          className="h-5 w-5 rounded flex items-center justify-center hover:bg-[var(--bg-surface)] cursor-pointer"
                          style={{ color: "var(--danger, #ef4444)" }}
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Create / Edit form */}
          <form onSubmit={handleSave} className="flex-1 min-w-0 p-4 sm:p-5 space-y-4 md:overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>
                {editingId ? `Edit ${targetMeta.label} Smart View` : `New ${targetMeta.label} Smart View`}
              </h3>
              {editingId && (
                <button
                  type="button"
                  onClick={() => resetForm(activeTarget)}
                  className="text-[11px] font-medium hover:underline cursor-pointer"
                  style={{ color: "var(--text-muted)" }}
                >
                  Cancel edit
                </button>
              )}
            </div>

            {/* Icon + Name + Color */}
            <div className="space-y-2">
              <label className="text-[11px] font-medium block" style={{ color: "var(--text-secondary)" }}>
                Name & Appearance
              </label>
              <div className="flex items-center gap-2 relative">
                <div className="relative shrink-0">
                  <button
                    type="button"
                    onClick={() => setIconPickerOpen((o) => !o)}
                    title="Choose icon & color"
                    className="h-9 w-9 rounded-lg border flex items-center justify-center cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                    style={{
                      backgroundColor: "var(--bg-canvas)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    <DynamicIcon
                      name={icon || targetMeta.defaultIcon}
                      className="w-4 h-4"
                      style={{ color: color || "var(--accent)" }}
                    />
                  </button>
                  <IconPickerPopover
                    open={iconPickerOpen}
                    onClose={() => setIconPickerOpen(false)}
                    value={icon}
                    onChange={(nextIcon) => setIcon(nextIcon)}
                    accentColor={color}
                    colorOptions={SMART_VIEW_COLOR_OPTIONS}
                    selectedColor={color}
                    onColorChange={(c) => setColor(c)}
                    allowClear={Boolean(color)}
                    clearLabel="Reset color"
                    onClear={() => setColor(undefined)}
                    title="Smart View Icon"
                  />
                </div>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder={`e.g. Reading Queue, Active ${targetMeta.label}...`}
                  className="flex-1 min-w-0 h-9 px-3 rounded-lg border text-xs outline-none focus:border-[var(--accent)]"
                  style={{
                    backgroundColor: "var(--bg-canvas)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }}
                />
              </div>
              <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                <button
                  type="button"
                  onClick={() => setColor(undefined)}
                  className={`h-5 px-1.5 rounded text-[10px] border cursor-pointer ${
                    !color ? "font-semibold" : ""
                  }`}
                  style={{
                    borderColor: !color ? "var(--accent)" : "var(--border-subtle)",
                    color: !color ? "var(--accent)" : "var(--text-muted)",
                    backgroundColor: !color ? "var(--accent-soft)" : "transparent",
                  }}
                >
                  Default
                </button>
                {SMART_VIEW_COLOR_OPTIONS.map((swatch) => (
                  <button
                    key={swatch}
                    type="button"
                    onClick={() => setColor(swatch)}
                    aria-label={`Color ${swatch}`}
                    className={`h-5 w-5 rounded-full cursor-pointer transition-transform ${
                      color === swatch ? "scale-110 ring-2 ring-offset-1" : "hover:scale-105"
                    }`}
                    style={{
                      backgroundColor: swatch,
                      boxShadow: color === swatch ? `0 0 0 1px var(--bg-surface)` : undefined,
                    }}
                  />
                ))}
              </div>
            </div>

            {/* Match mode */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-medium" style={{ color: "var(--text-secondary)" }}>
                  Match
                </span>
                <div
                  className="inline-flex rounded-lg p-0.5 border"
                  style={{
                    backgroundColor: "var(--bg-canvas)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  {(["all", "any"] as const).map((mode) => {
                    const active = matchMode === mode;
                    return (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => setMatchMode(mode)}
                        className="px-2.5 py-1 rounded-md text-[11px] font-medium cursor-pointer transition-colors"
                        style={{
                          backgroundColor: active ? "var(--bg-surface)" : "transparent",
                          color: active ? "var(--text-primary)" : "var(--text-muted)",
                        }}
                      >
                        {mode === "all" ? "ALL (AND)" : "ANY (OR)"}
                      </button>
                    );
                  })}
                </div>
                <span className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                  of the following rules
                </span>
              </div>

              {hasContainerRule && (
                <label className="inline-flex items-center gap-1.5 text-[11px] cursor-pointer select-none" style={{ color: "var(--text-secondary)" }}>
                  <input
                    type="checkbox"
                    checked={includeNested}
                    onChange={(e) => setIncludeNested(e.target.checked)}
                    className="accent-[var(--accent)]"
                  />
                  <span>Include nested</span>
                </label>
              )}
            </div>

            {/* Rules */}
            <div className="space-y-2">
              {rules.map((rule) => {
                const fieldMeta = SMART_VIEW_FIELD_META[rule.field];
                const operators = getOperatorsForField(rule.field);
                const needsValue =
                  fieldMeta.kind !== "boolean" && rule.operator !== "has_value";
                const statusOpts =
                  activeTarget === "ai_vault" ? [] : SMART_VIEW_STATUS_OPTIONS[activeTarget];

                return (
                  <div
                    key={rule.id}
                    className="flex flex-wrap sm:flex-nowrap items-center gap-1.5 p-2 rounded-xl border"
                    style={{
                      backgroundColor: "var(--bg-canvas)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    <select
                      value={rule.field}
                      onChange={(e) =>
                        handleChangeRuleField(rule.id, e.target.value as SmartViewRuleField)
                      }
                      aria-label="Rule field"
                      className="h-8 px-2 rounded-lg border text-xs outline-none cursor-pointer"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-primary)",
                      }}
                    >
                      {targetMeta.fields.map((fieldKey) => (
                        <option key={fieldKey} value={fieldKey}>
                          {getSmartViewFieldLabel(fieldKey, activeTarget)}
                        </option>
                      ))}
                    </select>

                    <select
                      value={rule.operator}
                      onChange={(e) =>
                        setRules((prev) =>
                          prev.map((r) =>
                            r.id === rule.id
                              ? { ...r, operator: e.target.value as SmartViewRuleOperator }
                              : r,
                          ),
                        )
                      }
                      aria-label="Rule operator"
                      className="h-8 px-2 rounded-lg border text-xs outline-none cursor-pointer"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-primary)",
                      }}
                    >
                      {operators.map((op) => (
                        <option key={op.id} value={op.id}>
                          {op.label}
                        </option>
                      ))}
                    </select>

                    {needsValue && fieldMeta.kind === "enum" ? (
                      <select
                        value={rule.value}
                        onChange={(e) =>
                          setRules((prev) =>
                            prev.map((r) =>
                              r.id === rule.id ? { ...r, value: e.target.value } : r,
                            ),
                          )
                        }
                        aria-label="Rule value"
                        className="flex-1 min-w-[120px] h-8 px-2 rounded-lg border text-xs outline-none cursor-pointer"
                        style={{
                          backgroundColor: "var(--bg-surface)",
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-primary)",
                        }}
                      >
                        <option value="">Select...</option>
                        {statusOpts.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    ) : needsValue ? (
                      <input
                        type="text"
                        value={rule.value}
                        onChange={(e) =>
                          setRules((prev) =>
                            prev.map((r) =>
                              r.id === rule.id ? { ...r, value: e.target.value } : r,
                            ),
                          )
                        }
                        placeholder={fieldMeta.placeholder}
                        className="flex-1 min-w-[120px] h-8 px-2.5 rounded-lg border text-xs outline-none focus:border-[var(--accent)]"
                        style={{
                          backgroundColor: "var(--bg-surface)",
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-primary)",
                        }}
                      />
                    ) : (
                      <div className="flex-1" />
                    )}

                    <button
                      type="button"
                      onClick={() =>
                        setRules((prev) =>
                          prev.length > 1 ? prev.filter((r) => r.id !== rule.id) : prev,
                        )
                      }
                      disabled={rules.length <= 1}
                      aria-label="Remove rule"
                      className="h-7 w-7 rounded-lg flex items-center justify-center hover:bg-[var(--bg-surface-hover)] disabled:opacity-30 cursor-pointer shrink-0"
                      style={{ color: "var(--text-muted)" }}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}

              <button
                type="button"
                onClick={() => setRules((prev) => [...prev, createSmartViewRule("tag")])}
                className="text-xs font-medium inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-dashed hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                style={{
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-secondary)",
                }}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add rule</span>
              </button>
            </div>

            {error && (
              <p className="text-xs font-medium" style={{ color: "var(--danger, #ef4444)" }}>
                {error}
              </p>
            )}

            <div
              className="pt-3 border-t flex items-center justify-end gap-2"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <button
                type="button"
                onClick={onClose}
                className="h-8 px-3 rounded-lg border text-xs font-medium hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                style={{
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-secondary)",
                }}
              >
                Close
              </button>
              <button
                type="submit"
                className="h-8 px-3.5 rounded-lg text-xs font-semibold cursor-pointer transition-opacity hover:opacity-90"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-fg)",
                }}
              >
                {editingId ? "Save Changes" : "Create Smart View"}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
