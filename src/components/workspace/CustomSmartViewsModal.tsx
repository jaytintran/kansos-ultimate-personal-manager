import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Copy,
  Eye,
  FileText,
  ListChecks,
  MessageSquare,
  MoreHorizontal,
  Plus,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { DynamicIcon } from "../IconLibrary";
import { IconPickerPopover } from "../IconPicker";
import { ThemedSelect } from "../ui/ThemedSelect";
import { useWorkspace } from "../../context/WorkspaceContext";
import {
  SMART_VIEW_COLOR_OPTIONS,
  SMART_VIEW_FIELD_META,
  SMART_VIEW_STATUS_OPTIONS,
  SMART_VIEW_TARGET_META,
  createSmartViewRule,
  getOperatorsForField,
  getSmartViewFieldLabel,
  matchesCustomSmartViewChat,
  matchesCustomSmartViewListItem,
  matchesCustomSmartViewNote,
  useCustomSmartViews,
  type CustomSmartView,
  type CustomSmartViewRule,
  type SmartViewMatchMode,
  type SmartViewRuleField,
  type SmartViewRuleOperator,
  type SmartViewTarget,
} from "../../lib/customSmartViews";
import type { ListCollection, NoteNotebook } from "../../types";
import type { AiChatFolder } from "../../types/aiVault";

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

interface StarterTemplate {
  id: string;
  label: string;
  name: string;
  icon: string;
  matchMode: SmartViewMatchMode;
  rules: Array<{
    field: SmartViewRuleField;
    operator: SmartViewRuleOperator;
    value: string;
  }>;
}

const STARTER_TEMPLATES: Record<SmartViewTarget, StarterTemplate[]> = {
  notes: [
    {
      id: "notes-pinned",
      label: "Pinned",
      name: "Pinned Notes",
      icon: "Pin",
      matchMode: "all",
      rules: [{ field: "pinned", operator: "is_true", value: "" }],
    },
    {
      id: "notes-evergreen",
      label: "Evergreen",
      name: "Evergreen Notes",
      icon: "Leaf",
      matchMode: "all",
      rules: [{ field: "status", operator: "equals", value: "evergreen" }],
    },
    {
      id: "notes-inbox",
      label: "Inbox Drafts",
      name: "Inbox Drafts",
      icon: "Inbox",
      matchMode: "any",
      rules: [
        { field: "status", operator: "equals", value: "inbox" },
        { field: "status", operator: "equals", value: "draft" },
      ],
    },
  ],
  lists: [
    {
      id: "lists-active",
      label: "Processing",
      name: "Active Queue",
      icon: "Clock",
      matchMode: "all",
      rules: [{ field: "status", operator: "equals", value: "processing" }],
    },
    {
      id: "lists-favorites",
      label: "Favorites",
      name: "Starred Items",
      icon: "Star",
      matchMode: "all",
      rules: [{ field: "favorite", operator: "is_true", value: "" }],
    },
    {
      id: "lists-done",
      label: "Completed",
      name: "Completed Archive",
      icon: "CheckCircle2",
      matchMode: "all",
      rules: [{ field: "status", operator: "equals", value: "done" }],
    },
  ],
  ai_vault: [
    {
      id: "ai-favorites",
      label: "Favorites",
      name: "Favorite Chats",
      icon: "Star",
      matchMode: "all",
      rules: [{ field: "favorite", operator: "is_true", value: "" }],
    },
    {
      id: "ai-tagged",
      label: "Has Tag",
      name: "Tagged Chats",
      icon: "Tag",
      matchMode: "all",
      rules: [{ field: "tag", operator: "has_value", value: "" }],
    },
    {
      id: "ai-url",
      label: "With Source",
      name: "Linked Chats",
      icon: "Link2",
      matchMode: "all",
      rules: [{ field: "url", operator: "has_value", value: "" }],
    },
  ],
};

function makeRuleId(): string {
  return `svr_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export const CustomSmartViewsModal: React.FC<CustomSmartViewsModalProps> = ({
  open,
  initialTarget,
  initialEditId = null,
  onClose,
  onSelectCreated,
}) => {
  const { workspace } = useWorkspace();
  const { allViews, upsert, remove, reorder } = useCustomSmartViews();
  const [activeTarget, setActiveTarget] = useState<SmartViewTarget>(initialTarget);
  const [editingId, setEditingId] = useState<string | null>(initialEditId);
  const [name, setName] = useState("");
  const [icon, setIcon] = useState(
    SMART_VIEW_TARGET_META[initialTarget].defaultIcon,
  );
  const [color, setColor] = useState<string | undefined>(undefined);
  const [iconPickerOpen, setIconPickerOpen] = useState(false);
  const [matchMode, setMatchMode] = useState<SmartViewMatchMode>("all");
  const [includeNested, setIncludeNested] = useState(true);
  const [rules, setRules] = useState<CustomSmartViewRule[]>(() => [
    createSmartViewRule("container_name"),
  ]);
  const [error, setError] = useState<string | null>(null);
  const [rowMenuId, setRowMenuId] = useState<string | null>(null);
  const rowMenuRef = useRef<HTMLDivElement | null>(null);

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
    setRowMenuId(null);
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
      if (e.key === "Escape") {
        if (rowMenuId) {
          setRowMenuId(null);
          return;
        }
        if (iconPickerOpen) {
          setIconPickerOpen(false);
          return;
        }
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose, rowMenuId, iconPickerOpen]);

  useEffect(() => {
    if (!rowMenuId) return;
    const onDown = (e: MouseEvent) => {
      if (
        rowMenuRef.current &&
        !rowMenuRef.current.contains(e.target as Node)
      ) {
        setRowMenuId(null);
      }
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [rowMenuId]);

  // Live Match Preview against current workspace data
  const validRules = useMemo(
    () =>
      rules.filter((r) => {
        const kind = SMART_VIEW_FIELD_META[r.field].kind;
        if (kind === "boolean" || r.operator === "has_value") return true;
        return r.value.trim().length > 0;
      }),
    [rules],
  );

  const livePreview = useMemo(() => {
    if (!open || validRules.length === 0) {
      return { ready: false, count: 0, samples: [] as string[] };
    }
    const draftView: CustomSmartView = {
      id: "__preview__",
      target: activeTarget,
      name: name.trim() || "Preview",
      icon,
      color,
      matchMode,
      includeNested,
      rules: validRules.map((r) => ({ ...r, value: r.value.trim() })),
      createdAt: "",
      updatedAt: "",
    };

    if (activeTarget === "notes") {
      const nbMap = new Map<string, NoteNotebook>();
      (workspace.noteNotebooks || []).forEach((nb) => nbMap.set(nb.id, nb));
      const matched = workspace.entries.filter(
        (e) =>
          e.type === "note" &&
          !e.archived &&
          matchesCustomSmartViewNote(draftView, e, nbMap),
      );
      return {
        ready: true,
        count: matched.length,
        samples: matched
          .slice(0, 3)
          .map((n) => n.title?.trim() || "Untitled Note"),
      };
    }

    if (activeTarget === "lists") {
      const listMap = new Map<string, ListCollection>();
      (workspace.lists || []).forEach((l) => listMap.set(l.id, l));
      const matched = (workspace.listItems || []).filter((item) =>
        matchesCustomSmartViewListItem(draftView, item, listMap),
      );
      return {
        ready: true,
        count: matched.length,
        samples: matched
          .slice(0, 3)
          .map((item) => item.title?.trim() || "Untitled Item"),
      };
    }

    const folderMap = new Map<string, AiChatFolder>();
    (workspace.aiChatFolders || []).forEach((f) => folderMap.set(f.id, f));
    const matched = (workspace.aiChats || []).filter((chat) =>
      matchesCustomSmartViewChat(draftView, chat, folderMap),
    );
    return {
      ready: true,
      count: matched.length,
      samples: matched
        .slice(0, 3)
        .map((c) => c.title?.trim() || "Untitled Chat"),
    };
  }, [
    open,
    validRules,
    activeTarget,
    name,
    icon,
    color,
    matchMode,
    includeNested,
    workspace.entries,
    workspace.noteNotebooks,
    workspace.listItems,
    workspace.lists,
    workspace.aiChats,
    workspace.aiChatFolders,
  ]);

  if (!open) return null;

  const targetMeta = SMART_VIEW_TARGET_META[activeTarget];
  const hasContainerRule = rules.some((r) => r.field === "container_name");
  const templates = STARTER_TEMPLATES[activeTarget];

  const handleSwitchTarget = (nextTarget: SmartViewTarget) => {
    setActiveTarget(nextTarget);
    setRowMenuId(null);
    resetForm(nextTarget);
  };

  const handleApplyTemplate = (tpl: StarterTemplate) => {
    setName(tpl.name);
    setIcon(tpl.icon);
    setMatchMode(tpl.matchMode);
    setRules(
      tpl.rules.map((r) => ({
        id: makeRuleId(),
        field: r.field,
        operator: r.operator,
        value: r.value,
      })),
    );
    setError(null);
  };

  const handleChangeRuleField = (
    ruleId: string,
    nextField: SmartViewRuleField,
  ) => {
    const fieldKind = SMART_VIEW_FIELD_META[nextField].kind;
    const nextOp: SmartViewRuleOperator =
      fieldKind === "boolean"
        ? "is_true"
        : fieldKind === "enum"
          ? "equals"
          : "contains";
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
      rules: view.rules.map((r) => ({ ...r, id: makeRuleId() })),
      createdAt: now,
      updatedAt: now,
    };
    upsert(copy);
    loadIntoForm(copy);
    setRowMenuId(null);
  };

  const handleMove = (index: number, delta: -1 | 1) => {
    const targetIdx = index + delta;
    if (targetIdx < 0 || targetIdx >= viewsForTarget.length) return;
    const ids = viewsForTarget.map((v) => v.id);
    const [moved] = ids.splice(index, 1);
    ids.splice(targetIdx, 0, moved);
    reorder(activeTarget, ids);
    setRowMenuId(null);
  };

  const handleDelete = (view: CustomSmartView) => {
    remove(view.id);
    if (editingId === view.id) resetForm(activeTarget);
    setRowMenuId(null);
  };

  const fieldOptions = targetMeta.fields.map((fieldKey) => ({
    value: fieldKey,
    label: getSmartViewFieldLabel(fieldKey, activeTarget),
  }));

  const statusOptions =
    activeTarget === "ai_vault"
      ? []
      : SMART_VIEW_STATUS_OPTIONS[activeTarget].map((opt) => ({
          value: opt.value,
          label: opt.label,
        }));

  return (
    <div
      className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/50 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Manage Custom Smart Views"
    >
      <div
        className="w-full sm:max-w-4xl h-[92vh] sm:h-[min(86vh,680px)] flex flex-col rounded-t-2xl sm:rounded-2xl border shadow-2xl overflow-hidden"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
          color: "var(--text-primary)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Pinned Header */}
        <div
          className="px-4 sm:px-6 h-14 border-b flex items-center justify-between gap-3 shrink-0"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
              style={{
                backgroundColor: "var(--accent-soft)",
                color: "var(--accent)",
              }}
            >
              <Sparkles className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h2 className="font-display text-sm sm:text-[15px] font-semibold leading-tight truncate">
                Smart Views Studio
              </h2>
              <p
                className="text-[11px] truncate"
                style={{ color: "var(--text-muted)" }}
              >
                Build dynamic, rule-based views across your workspace.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="h-8 w-8 rounded-lg flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0 transition-colors"
            style={{ color: "var(--text-muted)" }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Two-Pane Studio Body */}
        <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
          {/* Left Rail: Target Switcher + Saved Smart Views */}
          <aside
            className="md:w-[252px] shrink-0 border-b md:border-b-0 md:border-r flex flex-col overflow-hidden max-h-[210px] md:max-h-none"
            style={{
              backgroundColor: "var(--bg-canvas)",
              borderColor: "var(--border-subtle)",
            }}
          >
            {/* Target Switcher */}
            <div
              className="p-2.5 border-b shrink-0"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <div
                className="grid grid-cols-3 gap-0.5 p-0.5 rounded-lg border"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                {TARGET_TABS.map((tab) => {
                  const Icon = tab.icon;
                  const active = tab.id === activeTarget;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => handleSwitchTarget(tab.id)}
                      className="h-7 px-1.5 rounded-md text-[11px] font-medium flex items-center justify-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
                      style={{
                        backgroundColor: active
                          ? "var(--accent-soft)"
                          : "transparent",
                        color: active
                          ? "var(--accent)"
                          : "var(--text-secondary)",
                      }}
                    >
                      <Icon className="w-3 h-3 shrink-0" />
                      <span className="truncate">{tab.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Saved Views Header */}
            <div className="px-3 pt-2.5 pb-1.5 flex items-center justify-between shrink-0">
              <span
                className="text-[10.5px] font-semibold uppercase tracking-wider"
                style={{ color: "var(--text-muted)" }}
              >
                Saved ({viewsForTarget.length})
              </span>
              <button
                type="button"
                onClick={() => resetForm(activeTarget)}
                className="h-6 px-2 rounded-md text-[11px] font-medium inline-flex items-center gap-1 hover:bg-[var(--bg-surface-hover)] cursor-pointer transition-colors"
                style={{ color: "var(--accent)" }}
              >
                <Plus className="w-3 h-3" />
                <span>New</span>
              </button>
            </div>

            {/* Saved Views List */}
            <div className="flex-1 min-h-0 overflow-y-auto px-2 pb-2.5 space-y-0.5">
              {viewsForTarget.length === 0 ? (
                <div
                  className="mx-1 mt-1 px-3 py-5 text-center text-[11.5px] rounded-xl border border-dashed"
                  style={{
                    color: "var(--text-muted)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  No {targetMeta.label.toLowerCase()} smart views yet.
                </div>
              ) : (
                viewsForTarget.map((view, idx) => {
                  const isEditing = editingId === view.id;
                  const menuOpen = rowMenuId === view.id;
                  return (
                    <div
                      key={view.id}
                      className={`group relative rounded-lg px-2 py-2 flex items-center gap-2 transition-colors cursor-pointer ${
                        isEditing
                          ? "bg-[var(--accent-soft)]"
                          : "hover:bg-[var(--bg-surface-hover)]"
                      }`}
                      onClick={() => loadIntoForm(view)}
                    >
                      <span
                        className="w-6 h-6 rounded-md flex items-center justify-center shrink-0 border"
                        style={{
                          backgroundColor: "var(--bg-surface)",
                          borderColor: "var(--border-subtle)",
                          color: isEditing
                            ? "var(--accent)"
                            : view.color || "var(--text-muted)",
                        }}
                      >
                        <DynamicIcon
                          name={view.icon || targetMeta.defaultIcon}
                          className="w-3.5 h-3.5"
                        />
                      </span>

                      <div className="min-w-0 flex-1">
                        <div
                          className="text-xs font-medium truncate leading-tight"
                          style={{
                            color: isEditing
                              ? "var(--accent)"
                              : "var(--text-primary)",
                          }}
                        >
                          {view.name}
                        </div>
                        <div
                          className="text-[10.5px] font-mono tabular-nums mt-0.5 truncate"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {view.rules.length}{" "}
                          {view.rules.length === 1 ? "rule" : "rules"} ·{" "}
                          {view.matchMode === "any" ? "OR" : "AND"}
                        </div>
                      </div>

                      {/* Quiet Overflow Menu (replaces 4 cramped hover icons) */}
                      <div
                        ref={menuOpen ? rowMenuRef : undefined}
                        className="relative shrink-0"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setRowMenuId(menuOpen ? null : view.id)
                          }
                          aria-label={`Actions for ${view.name}`}
                          className={`h-6 w-6 rounded-md flex items-center justify-center hover:bg-[var(--bg-surface)] cursor-pointer transition-opacity ${
                            menuOpen
                              ? "opacity-100 bg-[var(--bg-surface)]"
                              : "opacity-100 md:opacity-0 md:group-hover:opacity-100"
                          }`}
                          style={{ color: "var(--text-muted)" }}
                        >
                          <MoreHorizontal className="w-3.5 h-3.5" />
                        </button>

                        {menuOpen && (
                          <div
                            role="menu"
                            className="absolute right-0 top-full mt-1 w-36 rounded-xl border p-1 z-50 space-y-0.5"
                            style={{
                              backgroundColor: "var(--bg-elevated)",
                              borderColor: "var(--border-strong)",
                              boxShadow: "var(--shadow-popover)",
                            }}
                          >
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => handleMove(idx, -1)}
                              className="w-full h-7 px-2 rounded-lg text-[11.5px] font-medium flex items-center gap-2 hover:bg-[var(--bg-surface-subtle)] disabled:opacity-40 cursor-pointer"
                              style={{ color: "var(--text-primary)" }}
                            >
                              <ArrowUp className="w-3 h-3 opacity-70" />
                              <span>Move up</span>
                            </button>
                            <button
                              type="button"
                              disabled={idx === viewsForTarget.length - 1}
                              onClick={() => handleMove(idx, 1)}
                              className="w-full h-7 px-2 rounded-lg text-[11.5px] font-medium flex items-center gap-2 hover:bg-[var(--bg-surface-subtle)] disabled:opacity-40 cursor-pointer"
                              style={{ color: "var(--text-primary)" }}
                            >
                              <ArrowDown className="w-3 h-3 opacity-70" />
                              <span>Move down</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDuplicate(view)}
                              className="w-full h-7 px-2 rounded-lg text-[11.5px] font-medium flex items-center gap-2 hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                              style={{ color: "var(--text-primary)" }}
                            >
                              <Copy className="w-3 h-3 opacity-70" />
                              <span>Duplicate</span>
                            </button>
                            <div
                              className="my-1 border-t"
                              style={{ borderColor: "var(--border-subtle)" }}
                            />
                            <button
                              type="button"
                              onClick={() => handleDelete(view)}
                              className="w-full h-7 px-2 rounded-lg text-[11.5px] font-medium flex items-center gap-2 hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                              style={{ color: "var(--danger, #ef4444)" }}
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Delete</span>
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </aside>

          {/* Right Pane: Rule Studio Builder + Pinned Footer */}
          <form
            onSubmit={handleSave}
            className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden"
          >
            {/* Scrollable Form Content */}
            <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 py-5 space-y-6">
              {/* Identity Section */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="text-[10.5px] font-semibold uppercase tracking-wider"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {editingId
                      ? `Editing ${targetMeta.label} View`
                      : `New ${targetMeta.label} View`}
                  </span>
                  {editingId && (
                    <button
                      type="button"
                      onClick={() => resetForm(activeTarget)}
                      className="text-[11px] font-medium cursor-pointer transition-colors text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    >
                      Cancel edit
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2.5 relative">
                  <div className="relative shrink-0">
                    <button
                      type="button"
                      onClick={() => setIconPickerOpen((o) => !o)}
                      title="Choose icon & accent color"
                      aria-label="Choose icon and color"
                      className="h-10 w-10 rounded-xl border flex items-center justify-center cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
                      style={{
                        backgroundColor: color
                          ? `${color}18`
                          : "var(--bg-canvas)",
                        borderColor: iconPickerOpen
                          ? "var(--accent)"
                          : "var(--border-subtle)",
                      }}
                    >
                      <DynamicIcon
                        name={icon || targetMeta.defaultIcon}
                        className="w-4.5 h-4.5"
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
                      title="Icon & Color"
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
                    className="flex-1 min-w-0 h-10 px-3.5 rounded-xl border text-sm font-medium outline-none transition-colors focus:border-[var(--accent)]"
                    style={{
                      backgroundColor: "var(--bg-canvas)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-primary)",
                    }}
                  />
                </div>

                {/* Starter Templates (only when creating a new view) */}
                {!editingId && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <span
                      className="text-[11px] mr-0.5"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Quick start:
                    </span>
                    {templates.map((tpl) => (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => handleApplyTemplate(tpl)}
                        className="h-6.5 px-2 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1.5 transition-colors hover:bg-[var(--bg-surface-hover)] hover:border-[var(--border-strong)] cursor-pointer"
                        style={{
                          backgroundColor: "var(--bg-canvas)",
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-secondary)",
                        }}
                      >
                        <DynamicIcon
                          name={tpl.icon}
                          className="w-3 h-3 opacity-75"
                        />
                        <span>{tpl.label}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Connected Rules Stack */}
              <div
                className="pt-5 border-t space-y-3"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className="text-[10.5px] font-semibold uppercase tracking-wider"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Rules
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
                            className="h-6 px-2 rounded-md text-[11px] font-medium cursor-pointer transition-colors"
                            style={{
                              backgroundColor: active
                                ? "var(--bg-surface)"
                                : "transparent",
                              color: active
                                ? "var(--text-primary)"
                                : "var(--text-muted)",
                              boxShadow: active
                                ? "0 1px 2px rgba(0,0,0,0.06)"
                                : undefined,
                            }}
                          >
                            {mode === "all" ? "Match all" : "Match any"}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {hasContainerRule && (
                    <label
                      className="inline-flex items-center gap-1.5 text-[11.5px] cursor-pointer select-none"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      <input
                        type="checkbox"
                        checked={includeNested}
                        onChange={(e) => setIncludeNested(e.target.checked)}
                        className="accent-[var(--accent)] rounded"
                      />
                      <span>Include nested</span>
                    </label>
                  )}
                </div>

                {/* Connected WHERE / AND / OR Stack */}
                <div className="relative space-y-2">
                  {rules.map((rule, idx) => {
                    const fieldMeta = SMART_VIEW_FIELD_META[rule.field];
                    const operatorOptions = getOperatorsForField(rule.field).map(
                      (op) => ({ value: op.id, label: op.label }),
                    );
                    const needsValue =
                      fieldMeta.kind !== "boolean" &&
                      rule.operator !== "has_value";

                    return (
                      <div key={rule.id} className="relative flex items-stretch gap-2">
                        {/* Left Logical Connector Gutter */}
                        <div className="hidden sm:flex flex-col items-center w-12 shrink-0 relative">
                          {idx > 0 && (
                            <span
                              aria-hidden="true"
                              className="absolute -top-2 bottom-1/2 w-px"
                              style={{ backgroundColor: "var(--border-subtle)" }}
                            />
                          )}
                          {idx < rules.length - 1 && (
                            <span
                              aria-hidden="true"
                              className="absolute top-1/2 -bottom-2 w-px"
                              style={{ backgroundColor: "var(--border-subtle)" }}
                            />
                          )}
                          <div className="flex-1 flex items-center justify-center relative z-10">
                            {idx === 0 ? (
                              <span
                                className="px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold uppercase tracking-wide"
                                style={{
                                  backgroundColor: "var(--bg-canvas)",
                                  color: "var(--text-muted)",
                                }}
                              >
                                Where
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  setMatchMode((m) =>
                                    m === "all" ? "any" : "all",
                                  )
                                }
                                title="Click to toggle AND / OR"
                                className="px-1.5 py-0.5 rounded border text-[10px] font-mono font-semibold uppercase tracking-wide cursor-pointer transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)]"
                                style={{
                                  backgroundColor: "var(--bg-surface)",
                                  borderColor: "var(--border-subtle)",
                                  color: "var(--accent)",
                                }}
                              >
                                {matchMode === "all" ? "AND" : "OR"}
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Rule Card Row */}
                        <div
                          className="flex-1 min-w-0 flex flex-wrap sm:flex-nowrap items-center gap-1.5 p-2 rounded-xl border"
                          style={{
                            backgroundColor: "var(--bg-canvas)",
                            borderColor: "var(--border-subtle)",
                          }}
                        >
                          <div className="w-[144px] shrink-0">
                            <ThemedSelect
                              fullWidth
                              value={rule.field}
                              onChange={(val) =>
                                handleChangeRuleField(
                                  rule.id,
                                  val as SmartViewRuleField,
                                )
                              }
                              options={fieldOptions}
                              ariaLabel="Rule field"
                              menuTitle="Field"
                            />
                          </div>

                          <div className="w-[126px] shrink-0">
                            <ThemedSelect
                              fullWidth
                              value={rule.operator}
                              onChange={(val) =>
                                setRules((prev) =>
                                  prev.map((r) =>
                                    r.id === rule.id
                                      ? {
                                          ...r,
                                          operator:
                                            val as SmartViewRuleOperator,
                                        }
                                      : r,
                                  ),
                                )
                              }
                              options={operatorOptions}
                              ariaLabel="Rule operator"
                              menuTitle="Operator"
                            />
                          </div>

                          {needsValue && fieldMeta.kind === "enum" ? (
                            <div className="flex-1 min-w-[120px]">
                              <ThemedSelect
                                fullWidth
                                value={rule.value}
                                onChange={(val) =>
                                  setRules((prev) =>
                                    prev.map((r) =>
                                      r.id === rule.id
                                        ? { ...r, value: val }
                                        : r,
                                    ),
                                  )
                                }
                                options={statusOptions}
                                placeholder="Select value..."
                                ariaLabel="Rule value"
                                menuTitle="Value"
                              />
                            </div>
                          ) : needsValue ? (
                            <input
                              type="text"
                              value={rule.value}
                              onChange={(e) =>
                                setRules((prev) =>
                                  prev.map((r) =>
                                    r.id === rule.id
                                      ? { ...r, value: e.target.value }
                                      : r,
                                  ),
                                )
                              }
                              placeholder={fieldMeta.placeholder}
                              className="flex-1 min-w-[120px] h-8 px-2.5 rounded-lg border text-xs outline-none transition-colors focus:border-[var(--accent)]"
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
                                prev.length > 1
                                  ? prev.filter((r) => r.id !== rule.id)
                                  : prev,
                              )
                            }
                            disabled={rules.length <= 1}
                            aria-label="Remove rule"
                            className="h-7 w-7 rounded-lg flex items-center justify-center hover:bg-[var(--bg-surface-hover)] disabled:opacity-30 cursor-pointer shrink-0 transition-colors"
                            style={{ color: "var(--text-muted)" }}
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}

                  <div className="sm:pl-14 pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        setRules((prev) => [
                          ...prev,
                          createSmartViewRule("tag"),
                        ])
                      }
                      className="h-8 px-3 rounded-lg border border-dashed text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[var(--bg-surface-hover)] hover:border-[var(--border-strong)] cursor-pointer transition-colors"
                      style={{
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-secondary)",
                      }}
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add rule</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Live Match Preview */}
              <div
                className="rounded-xl border px-3.5 py-3 flex items-start gap-2.5"
                style={{
                  backgroundColor: "var(--bg-canvas)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <Eye
                  className="w-3.5 h-3.5 mt-0.5 shrink-0"
                  style={{
                    color: livePreview.ready
                      ? "var(--accent)"
                      : "var(--text-muted)",
                  }}
                />
                <div className="min-w-0 flex-1 space-y-1">
                  <div
                    className="text-xs font-medium font-mono tabular-nums"
                    style={{
                      color: livePreview.ready
                        ? "var(--text-primary)"
                        : "var(--text-muted)",
                    }}
                  >
                    {livePreview.ready
                      ? `Matches ${livePreview.count} ${targetMeta.itemLabel}`
                      : "Enter a rule value to preview matches"}
                  </div>
                  {livePreview.ready && livePreview.samples.length > 0 && (
                    <div
                      className="text-[11px] truncate"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {livePreview.samples.join(" · ")}
                      {livePreview.count > livePreview.samples.length
                        ? ` · +${livePreview.count - livePreview.samples.length} more`
                        : ""}
                    </div>
                  )}
                </div>
              </div>

              {error && (
                <p
                  className="text-xs font-medium"
                  style={{ color: "var(--danger, #ef4444)" }}
                >
                  {error}
                </p>
              )}
            </div>

            {/* Pinned Bottom Action Footer */}
            <div
              className="shrink-0 px-4 sm:px-6 h-14 border-t flex items-center justify-between gap-3"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <span
                className="hidden sm:inline text-[11px]"
                style={{ color: "var(--text-muted)" }}
              >
                Click the icon badge to change icon or accent color.
              </span>
              <div className="flex items-center gap-2 ml-auto">
                <button
                  type="button"
                  onClick={onClose}
                  className="h-8.5 px-3.5 rounded-lg border text-xs font-medium hover:bg-[var(--bg-surface-hover)] cursor-pointer transition-colors"
                  style={{
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-secondary)",
                  }}
                >
                  Close
                </button>
                <button
                  type="submit"
                  className="h-8.5 px-4 rounded-lg text-xs font-semibold cursor-pointer transition-opacity hover:opacity-90"
                  style={{
                    backgroundColor: "var(--accent)",
                    color: "var(--accent-fg)",
                  }}
                >
                  {editingId ? "Save Changes" : "Create Smart View"}
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
