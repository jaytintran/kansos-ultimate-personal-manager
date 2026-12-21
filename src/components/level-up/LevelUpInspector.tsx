import React, { useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Check,
  CheckCircle2,
  ExternalLink,
  GitBranch,
  Link2,
  Minus,
  Plus,
  Search,
  Target,
  Trash2,
  Trophy,
  Undo2,
  X,
} from "lucide-react";
import {
  SKILL_LEVEL_ROMAN,
  SKILL_LEVEL_SHORT,
  SkillRankEmblem,
} from "./SkillRankEmblem";
import {
  LEVEL_UP_FAMILIES,
  SKILL_LEVELS,
  SKILL_LEVEL_LABELS,
  SKILL_STATUS_LABELS,
  type LevelUpConfig,
  type LevelUpFamily,
  type LevelUpLinkedRefKind,
  type LevelUpResource,
  type LevelUpResourceLinkedRef,
  type LevelUpResourceMode,
  type LevelUpResourceType,
  type LevelUpSkillLevel,
  type LevelUpSkillNode,
  type LevelUpSkillStatus,
} from "../../types/levelUp";
import type {
  AiChatRecord,
  BookRecord,
  Entry,
  Habit,
  ListCollection,
  ListItem,
} from "../../types";
import {
  formatResourceKindLabel,
  getAllResourceFormats,
  getSkillLevelIndex,
  levelUpUid,
} from "../../lib/levelUpUtils";
import { LinkedRefIcon } from "./LevelUpResourceCard";

interface ResourceInspectorProps {
  resource: LevelUpResource;
  config: LevelUpConfig;
  allSkills: LevelUpSkillNode[];
  books: BookRecord[];
  notes: Entry[];
  aiChats: AiChatRecord[];
  lists: ListCollection[];
  listItems: ListItem[];
  onClose: () => void;
  onUpdate: (patch: Partial<LevelUpResource>) => void;
  onDelete: (id: string) => void;
  onActivate: (resource: LevelUpResource) => void;
  onOpenLogSession: (resource: LevelUpResource) => void;
  onSendToFocus: (resource: LevelUpResource) => void;
  onComplete: (id: string) => void;
  onMoveToBacklog: (id: string) => void;
  onRequestDrop: (resource: LevelUpResource) => void;
  onJumpToSkill: (skillId: string) => void;
  onOpenLinkedRef: (ref: LevelUpResourceLinkedRef) => void;
}

export const LevelUpResourceInspector: React.FC<ResourceInspectorProps> = ({
  resource,
  config,
  allSkills,
  books,
  notes,
  aiChats,
  lists,
  listItems,
  onClose,
  onUpdate,
  onDelete,
  onActivate,
  onOpenLogSession,
  onSendToFocus,
  onComplete,
  onMoveToBacklog,
  onRequestDrop,
  onJumpToSkill,
  onOpenLinkedRef,
}) => {
  const [newCheckLabel, setNewCheckLabel] = useState("");
  const [linkPickerKind, setLinkPickerKind] = useState<LevelUpLinkedRefKind>(
    resource.linkedRef?.kind ?? "note",
  );
  const [showLinkPicker, setShowLinkPicker] = useState(false);

  const formats = getAllResourceFormats(config);

  const addChecklistItem = () => {
    const clean = newCheckLabel.trim();
    if (!clean) return;
    onUpdate({
      checklist: [
        ...resource.checklist,
        { id: levelUpUid("chk"), label: clean, completed: false },
      ],
    });
    setNewCheckLabel("");
  };

  const toggleChecklist = (id: string) => {
    onUpdate({
      checklist: resource.checklist.map((c) =>
        c.id === id ? { ...c, completed: !c.completed } : c,
      ),
    });
  };

  const removeChecklist = (id: string) => {
    onUpdate({
      checklist: resource.checklist.filter((c) => c.id !== id),
    });
  };

  const toggleSkill = (skillId: string) => {
    onUpdate({
      skillIds: resource.skillIds.includes(skillId)
        ? resource.skillIds.filter((s) => s !== skillId)
        : [...resource.skillIds, skillId],
    });
  };

  const linkCandidates = (() => {
    if (linkPickerKind === "library") {
      return books.map((b) => ({
        id: b.id,
        label: b.title,
        sub: b.author || "Book",
        listId: undefined as string | undefined,
      }));
    }
    if (linkPickerKind === "note") {
      return notes
        .filter((n) => !n.archived)
        .map((n) => ({
          id: n.id,
          label: n.title || "Untitled Note",
          sub: "Note",
          listId: undefined as string | undefined,
        }));
    }
    if (linkPickerKind === "ai-vault") {
      return aiChats.map((c) => ({
        id: c.id,
        label: c.title || "AI Chat",
        sub: c.platform || "AI Vault",
        listId: undefined as string | undefined,
      }));
    }
    const listMap = new Map(lists.map((l) => [l.id, l.title]));
    return listItems.map((it) => ({
      id: it.id,
      label: it.title || "Untitled Item",
      sub: listMap.get(it.listId) || "List",
      listId: it.listId,
    }));
  })();

  return (
    <div className="flex flex-col h-full min-h-0 overflow-hidden">
      {/* Header */}
      <div
        className="px-4 py-3 border-b flex items-center justify-between gap-2 shrink-0"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        <div className="text-xs font-medium" style={{ color: "var(--text-muted)" }}>
          {resource.status === "active" && resource.slotIndex
            ? `Active · Slot ${resource.slotIndex}`
            : resource.status.charAt(0).toUpperCase() + resource.status.slice(1)}
          {" · "}
          {formatResourceKindLabel(resource.format)}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1 rounded-md hover:bg-[var(--bg-surface-hover)] cursor-pointer"
          style={{ color: "var(--text-muted)" }}
          aria-label="Close inspector"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-5">
        {/* Title & Author */}
        <div className="space-y-2">
          <input
            type="text"
            value={resource.title}
            onChange={(e) => onUpdate({ title: e.target.value })}
            className="w-full text-base font-semibold bg-transparent focus:outline-none border-b border-transparent focus:border-[var(--accent)] pb-1"
            style={{ color: "var(--text-primary)" }}
            placeholder="Resource title"
          />
          <input
            type="text"
            value={resource.platformOrAuthor}
            onChange={(e) => onUpdate({ platformOrAuthor: e.target.value })}
            className="w-full text-xs bg-transparent focus:outline-none border-b border-transparent focus:border-[var(--border-strong)] pb-0.5"
            style={{ color: "var(--text-secondary)" }}
            placeholder="Platform or author"
          />
        </div>

        {/* Status Quick Actions */}
        <div className="flex flex-wrap items-center gap-1.5">
          {resource.status === "active" ? (
            <>
              <button
                type="button"
                onClick={() => onOpenLogSession(resource)}
                className="h-7 px-2.5 rounded-md text-xs font-medium cursor-pointer"
                style={{ backgroundColor: "var(--accent)", color: "var(--accent-fg)" }}
              >
                Log Session
              </button>
              <button
                type="button"
                onClick={() => onSendToFocus(resource)}
                className="h-7 px-2.5 rounded-md border text-xs font-medium inline-flex items-center gap-1 cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                style={{ borderColor: "var(--border-subtle)", color: "var(--text-primary)" }}
              >
                <Target className="w-3 h-3" />
                <span>Send to Focus</span>
              </button>
              <button
                type="button"
                onClick={() => onComplete(resource.id)}
                className="h-7 px-2.5 rounded-md border text-xs font-medium inline-flex items-center gap-1 cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                style={{ borderColor: "var(--border-subtle)", color: "var(--success)" }}
              >
                <CheckCircle2 className="w-3 h-3" />
                <span>Complete</span>
              </button>
              <button
                type="button"
                onClick={() => onMoveToBacklog(resource.id)}
                className="h-7 px-2.5 rounded-md border text-xs font-medium inline-flex items-center gap-1 cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                style={{ borderColor: "var(--border-subtle)", color: "var(--text-secondary)" }}
              >
                <Undo2 className="w-3 h-3" />
                <span>Backlog</span>
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => onActivate(resource)}
                className="h-7 px-2.5 rounded-md text-xs font-medium cursor-pointer"
                style={{ backgroundColor: "var(--accent)", color: "var(--accent-fg)" }}
              >
                Activate
              </button>
              {resource.status !== "backlog" && (
                <button
                  type="button"
                  onClick={() => onMoveToBacklog(resource.id)}
                  className="h-7 px-2.5 rounded-md border text-xs font-medium cursor-pointer"
                  style={{ borderColor: "var(--border-subtle)", color: "var(--text-secondary)" }}
                >
                  Restore to Backlog
                </button>
              )}
            </>
          )}
          {resource.status !== "dropped" && (
            <button
              type="button"
              onClick={() => onRequestDrop(resource)}
              className="h-7 px-2.5 rounded-md border text-xs font-medium cursor-pointer hover:bg-[var(--bg-surface-hover)]"
              style={{ borderColor: "var(--border-subtle)", color: "var(--text-muted)" }}
            >
              Drop
            </button>
          )}
        </div>

        {/* Metadata Selects */}
        <div className="grid grid-cols-3 gap-2">
          <label className="space-y-1">
            <span className="text-[11px]" style={{ color: "var(--text-muted)" }}>Format</span>
            <select
              value={resource.format}
              onChange={(e) => onUpdate({ format: e.target.value })}
              className="w-full h-8 px-2 rounded-lg border text-xs bg-transparent focus:outline-none"
              style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-canvas)", color: "var(--text-primary)" }}
            >
              {!formats.includes(resource.format) && (
                <option value={resource.format}>
                  {formatResourceKindLabel(resource.format)}
                </option>
              )}
              {formats.map((f) => (
                <option key={f} value={f}>{formatResourceKindLabel(f)}</option>
              ))}
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-[11px]" style={{ color: "var(--text-muted)" }}>Timing</span>
            <select
              value={resource.type}
              onChange={(e) => onUpdate({ type: e.target.value as LevelUpResourceType })}
              className="w-full h-8 px-2 rounded-lg border text-xs bg-transparent focus:outline-none"
              style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-canvas)", color: "var(--text-primary)" }}
            >
              <option value="just-in-time">Just-in-Time</option>
              <option value="just-in-case">Just-in-Case</option>
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-[11px]" style={{ color: "var(--text-muted)" }}>Mode</span>
            <select
              value={resource.mode}
              onChange={(e) => onUpdate({ mode: e.target.value as LevelUpResourceMode })}
              className="w-full h-8 px-2 rounded-lg border text-xs bg-transparent focus:outline-none"
              style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-canvas)", color: "var(--text-primary)" }}
            >
              <option value="learn">Learn</option>
              <option value="build">Build</option>
            </select>
          </label>
        </div>

        {/* URL & Internal Kanso Cross-View Link */}
        <div className="space-y-2.5">
          <div className="flex items-center gap-1.5">
            <input
              type="url"
              value={resource.url ?? ""}
              onChange={(e) => onUpdate({ url: e.target.value.trim() || null })}
              placeholder="External URL (optional)"
              className="flex-1 h-8 px-2.5 rounded-lg border text-xs bg-transparent focus:outline-none focus:border-[var(--accent)]"
              style={{ borderColor: "var(--border-subtle)", color: "var(--text-primary)" }}
            />
            {resource.url && (
              <a
                href={resource.url}
                target="_blank"
                rel="noopener noreferrer"
                className="h-8 w-8 rounded-lg border flex items-center justify-center shrink-0 hover:bg-[var(--bg-surface-hover)]"
                style={{ borderColor: "var(--border-subtle)", color: "var(--text-secondary)" }}
                aria-label="Open URL"
              >
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium" style={{ color: "var(--text-muted)" }}>
                Linked Kanso Item
              </span>
              <button
                type="button"
                onClick={() => setShowLinkPicker((v) => !v)}
                className="text-[11px] hover:underline cursor-pointer"
                style={{ color: "var(--accent)" }}
              >
                {resource.linkedRef ? "Change link" : "Link item"}
              </button>
            </div>
            {resource.linkedRef && (
              <div
                className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border text-xs"
                style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-canvas)" }}
              >
                <button
                  type="button"
                  onClick={() => onOpenLinkedRef(resource.linkedRef!)}
                  className="inline-flex items-center gap-1.5 truncate cursor-pointer hover:underline"
                  style={{ color: "var(--text-primary)" }}
                >
                  <LinkedRefIcon kind={resource.linkedRef.kind} className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{resource.linkedRef.label || resource.linkedRef.id}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onUpdate({ linkedRef: null })}
                  className="p-0.5 hover:text-[var(--danger)] cursor-pointer shrink-0"
                  style={{ color: "var(--text-muted)" }}
                  aria-label="Remove linked item"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            )}
            {showLinkPicker && (
              <div
                className="rounded-lg border p-2 space-y-2"
                style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-canvas)" }}
              >
                <div className="flex flex-wrap gap-1">
                  {(
                    [
                      { id: "library", label: "Library" },
                      { id: "note", label: "Notes" },
                      { id: "ai-vault", label: "AI Vault" },
                      { id: "list", label: "Lists" },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setLinkPickerKind(opt.id)}
                      className="h-6 px-2 rounded-md text-[11px] font-medium cursor-pointer"
                      style={{
                        backgroundColor: linkPickerKind === opt.id ? "var(--accent-soft)" : "transparent",
                        color: linkPickerKind === opt.id ? "var(--accent)" : "var(--text-muted)",
                      }}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <div className="max-h-36 overflow-y-auto space-y-0.5">
                  {linkCandidates.length === 0 ? (
                    <div className="text-[11px] px-2 py-2" style={{ color: "var(--text-muted)" }}>
                      No items in this view yet.
                    </div>
                  ) : (
                    linkCandidates.slice(0, 40).map((cand) => (
                      <button
                        key={cand.id}
                        type="button"
                        onClick={() => {
                          onUpdate({
                            linkedRef: {
                              kind: linkPickerKind,
                              id: cand.id,
                              listId: cand.listId,
                              label: cand.label,
                            },
                          });
                          setShowLinkPicker(false);
                        }}
                        className="w-full text-left px-2 py-1.5 rounded text-xs flex items-center justify-between gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                      >
                        <span className="truncate" style={{ color: "var(--text-primary)" }}>{cand.label}</span>
                        <span className="text-[10px] shrink-0" style={{ color: "var(--text-muted)" }}>{cand.sub}</span>
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Next Step & Anti-Hoarding Reason */}
        <div className="space-y-2.5">
          <label className="block space-y-1">
            <span className="text-[11px] font-medium" style={{ color: "var(--text-muted)" }}>
              Next Step
            </span>
            <input
              type="text"
              value={resource.nextStep ?? ""}
              onChange={(e) => onUpdate({ nextStep: e.target.value || null })}
              placeholder="Single concrete action to resume effortlessly"
              className="w-full h-8 px-2.5 rounded-lg border text-xs bg-transparent focus:outline-none focus:border-[var(--accent)]"
              style={{ borderColor: "var(--border-subtle)", color: "var(--text-primary)" }}
            />
          </label>

          <label className="block space-y-1">
            <span className="text-[11px] font-medium" style={{ color: "var(--text-muted)" }}>
              {resource.type === "just-in-case"
                ? "Why should it be here? When relevant?"
                : "Why this resource?"}
            </span>
            <input
              type="text"
              value={resource.reason ?? ""}
              onChange={(e) => onUpdate({ reason: e.target.value || null })}
              placeholder="Optional note to stay intentional"
              className="w-full h-8 px-2.5 rounded-lg border text-xs bg-transparent focus:outline-none focus:border-[var(--accent)]"
              style={{ borderColor: "var(--border-subtle)", color: "var(--text-primary)" }}
            />
          </label>

          {resource.status === "dropped" && (
            <label className="block space-y-1">
              <span className="text-[11px] font-medium" style={{ color: "var(--danger)" }}>
                Drop Reason
              </span>
              <input
                type="text"
                value={resource.dropReason ?? ""}
                onChange={(e) => onUpdate({ dropReason: e.target.value || null })}
                placeholder="Why did you let this go?"
                className="w-full h-8 px-2.5 rounded-lg border text-xs bg-transparent focus:outline-none focus:border-[var(--accent)]"
                style={{ borderColor: "var(--border-subtle)", color: "var(--text-primary)" }}
              />
            </label>
          )}
        </div>

        {/* Checklist & Progress */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium" style={{ color: "var(--text-primary)" }}>
              Checklist &amp; Progress
            </span>
            <span className="font-semibold tabular-nums" style={{ color: "var(--accent)" }}>
              {resource.progressPercent}%
            </span>
          </div>

          {resource.checklist.length === 0 && (
            <div className="flex items-center gap-2 py-1">
              <button
                type="button"
                onClick={() =>
                  onUpdate({
                    manualProgressPercent: Math.max(0, resource.manualProgressPercent - 5),
                  })
                }
                className="w-6 h-6 rounded border flex items-center justify-center cursor-pointer"
                style={{ borderColor: "var(--border-subtle)", color: "var(--text-secondary)" }}
                aria-label="Decrease progress"
              >
                <Minus className="w-3 h-3" />
              </button>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={resource.manualProgressPercent}
                onChange={(e) =>
                  onUpdate({ manualProgressPercent: Number(e.target.value) })
                }
                className="flex-1 h-1.5 accent-[var(--accent)] cursor-pointer"
              />
              <button
                type="button"
                onClick={() =>
                  onUpdate({
                    manualProgressPercent: Math.min(100, resource.manualProgressPercent + 5),
                  })
                }
                className="w-6 h-6 rounded border flex items-center justify-center cursor-pointer"
                style={{ borderColor: "var(--border-subtle)", color: "var(--text-secondary)" }}
                aria-label="Increase progress"
              >
                <Plus className="w-3 h-3" />
              </button>
            </div>
          )}

          <div className="space-y-1">
            {resource.checklist.map((item) => (
              <div
                key={item.id}
                className="flex items-center gap-2 px-2 py-1 rounded-md hover:bg-[var(--bg-surface-hover)] group"
              >
                <button
                  type="button"
                  onClick={() => toggleChecklist(item.id)}
                  className="w-4 h-4 rounded-[4px] border shrink-0 flex items-center justify-center cursor-pointer"
                  style={{
                    borderColor: item.completed ? "var(--accent)" : "var(--border-strong)",
                    backgroundColor: item.completed ? "var(--accent)" : "transparent",
                    color: "var(--accent-fg)",
                  }}
                >
                  {item.completed && <Check className="w-2.5 h-2.5" />}
                </button>
                <span
                  className={`flex-1 text-xs ${item.completed ? "line-through opacity-60" : ""}`}
                  style={{ color: "var(--text-primary)" }}
                >
                  {item.label}
                </span>
                <button
                  type="button"
                  onClick={() => removeChecklist(item.id)}
                  className="opacity-0 group-hover:opacity-100 p-0.5 hover:text-[var(--danger)] cursor-pointer"
                  style={{ color: "var(--text-muted)" }}
                  aria-label="Remove step"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>

          <div className="flex gap-1.5">
            <input
              type="text"
              value={newCheckLabel}
              onChange={(e) => setNewCheckLabel(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addChecklistItem();
                }
              }}
              placeholder="Add checklist step..."
              className="flex-1 h-8 px-2.5 rounded-lg border text-xs bg-transparent focus:outline-none focus:border-[var(--accent)]"
              style={{ borderColor: "var(--border-subtle)", color: "var(--text-primary)" }}
            />
            <button
              type="button"
              onClick={addChecklistItem}
              className="h-8 px-2.5 rounded-lg border text-xs font-medium cursor-pointer"
              style={{ borderColor: "var(--border-strong)", color: "var(--text-primary)" }}
            >
              Add
            </button>
          </div>
        </div>

        {/* Linked Skills */}
        <div className="space-y-2">
          <div className="text-xs font-medium" style={{ color: "var(--text-primary)" }}>
            Linked Skills
          </div>
          <div className="flex flex-wrap gap-1.5">
            {allSkills.map((sk) => {
              const linked = resource.skillIds.includes(sk.id);
              return (
                <div key={sk.id} className="inline-flex items-center">
                  <button
                    type="button"
                    onClick={() => toggleSkill(sk.id)}
                    className="h-6 px-2 rounded-md border text-[11px] cursor-pointer transition-colors"
                    style={{
                      borderColor: linked ? "var(--accent)" : "var(--border-subtle)",
                      backgroundColor: linked ? "var(--accent-soft)" : "var(--bg-canvas)",
                      color: linked ? "var(--accent)" : "var(--text-secondary)",
                    }}
                  >
                    {sk.name}
                  </button>
                  {linked && (
                    <button
                      type="button"
                      onClick={() => onJumpToSkill(sk.id)}
                      className="ml-0.5 p-0.5 rounded hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                      style={{ color: "var(--text-muted)" }}
                      title={`Jump to ${sk.name} in Skill Tree`}
                    >
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Description / Notes */}
        <label className="block space-y-1">
          <span className="text-xs font-medium" style={{ color: "var(--text-primary)" }}>
            Notes
          </span>
          <textarea
            rows={4}
            value={resource.description ?? ""}
            onChange={(e) => onUpdate({ description: e.target.value || null })}
            placeholder="Scope, goals, takeaways..."
            className="w-full px-3 py-2 rounded-lg border text-xs bg-transparent focus:outline-none focus:border-[var(--accent)] resize-y"
            style={{ borderColor: "var(--border-subtle)", color: "var(--text-primary)" }}
          />
        </label>
      </div>

      {/* Footer Delete */}
      <div
        className="px-4 py-2.5 border-t flex items-center justify-between shrink-0"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        <button
          type="button"
          onClick={() => onDelete(resource.id)}
          className="text-xs inline-flex items-center gap-1 hover:underline cursor-pointer"
          style={{ color: "var(--danger)" }}
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span>Delete resource</span>
        </button>
        <span className="text-[11px]" style={{ color: "var(--text-muted)" }}>
          {resource.lastSessionAt
            ? `Last session ${resource.lastSessionAt.slice(0, 10)}`
            : "No session logged"}
        </span>
      </div>
    </div>
  );
};

// ============================================================================
// Skill Node Inspector
// ============================================================================

interface SkillInspectorProps {
  skill: LevelUpSkillNode;
  config: LevelUpConfig;
  allSkills: LevelUpSkillNode[];
  allResources: LevelUpResource[];
  habits: Habit[];
  onClose: () => void;
  onUpdate: (patch: Partial<LevelUpSkillNode>) => void;
  onDelete: (id: string) => void;
  onMirrorProofOfWork: (skillId: string, proofId: string) => void;
  onSelectResource: (resourceId: string) => void;
  onSelectSkill?: (skillId: string) => void;
  onAddResourceForSkill: (skillId: string) => void;
  onJumpToHabit: (habitId: string) => void;
  backLabel?: string;
  onBack?: () => void;
}

export const LevelUpSkillInspector: React.FC<SkillInspectorProps> = ({
  skill,
  config,
  allSkills,
  allResources,
  habits,
  onClose,
  onUpdate,
  onDelete,
  onMirrorProofOfWork,
  onSelectResource,
  onSelectSkill,
  onAddResourceForSkill,
  onJumpToHabit,
  backLabel,
  onBack,
}) => {
  const [inspectorTab, setInspectorTab] = useState<"overview" | "chain">("overview");
  const [chainSearch, setChainSearch] = useState("");
  const [proofTitle, setProofTitle] = useState("");
  const [proofUrl, setProofUrl] = useState("");
  const [showHabitPicker, setShowHabitPicker] = useState(false);

  const domains = config.domainsByFamily[skill.family] ?? [skill.domain];
  const levelIdx = getSkillLevelIndex(skill.level);
  const linkedResources = allResources.filter((r) => r.skillIds.includes(skill.id));
  const otherSkills = allSkills.filter((s) => s.id !== skill.id);
  const linkedHabits = (skill.linkedHabitIds ?? [])
    .map((id) => habits.find((h) => h.id === id))
    .filter((h): h is Habit => Boolean(h));

  const addProof = () => {
    const clean = proofTitle.trim();
    if (!clean) return;
    onUpdate({
      proofOfWork: [
        {
          id: levelUpUid("pow"),
          title: clean,
          url: proofUrl.trim() || undefined,
          completedAt: new Date().toISOString(),
        },
        ...skill.proofOfWork,
      ],
    });
    setProofTitle("");
    setProofUrl("");
  };

  const removeProof = (id: string) => {
    onUpdate({
      proofOfWork: skill.proofOfWork.filter((p) => p.id !== id),
    });
  };

  const togglePrereq = (prereqId: string) => {
    onUpdate({
      prerequisiteIds: skill.prerequisiteIds.includes(prereqId)
        ? skill.prerequisiteIds.filter((id) => id !== prereqId)
        : [...skill.prerequisiteIds, prereqId],
    });
  };

  const toggleHabit = (habitId: string) => {
    const current = skill.linkedHabitIds ?? [];
    onUpdate({
      linkedHabitIds: current.includes(habitId)
        ? current.filter((id) => id !== habitId)
        : [...current, habitId],
    });
  };

  // Build direct & transitive upstream / downstream prerequisite chains (cycle-safe)
  const { upstreamNodes, downstreamNodes } = useMemo(() => {
    const byId = new Map(allSkills.map((s) => [s.id, s]));
    const upstream: Array<{ skill: LevelUpSkillNode; depth: number }> = [];
    const seenUp = new Set<string>([skill.id]);

    const walkUp = (ids: string[], depth: number) => {
      for (const pid of ids) {
        if (seenUp.has(pid)) continue;
        const parent = byId.get(pid);
        if (!parent) continue;
        seenUp.add(pid);
        walkUp(parent.prerequisiteIds, depth + 1);
        upstream.push({ skill: parent, depth });
      }
    };
    walkUp(skill.prerequisiteIds, 1);

    const downstream: Array<{ skill: LevelUpSkillNode; depth: number }> = [];
    const seenDown = new Set<string>([skill.id]);

    const walkDown = (parentId: string, depth: number) => {
      const children = allSkills.filter(
        (s) => s.prerequisiteIds.includes(parentId) && !seenDown.has(s.id),
      );
      for (const child of children) {
        seenDown.add(child.id);
        downstream.push({ skill: child, depth });
        walkDown(child.id, depth + 1);
      }
    };
    walkDown(skill.id, 1);

    return { upstreamNodes: upstream, downstreamNodes: downstream };
  }, [allSkills, skill.id, skill.prerequisiteIds]);

  const filteredOtherSkills = useMemo(() => {
    const q = chainSearch.trim().toLowerCase();
    return otherSkills.filter((o) => {
      if (!q) return true;
      return (
        o.name.toLowerCase().includes(q) ||
        o.domain.toLowerCase().includes(q) ||
        o.family.toLowerCase().includes(q)
      );
    });
  }, [otherSkills, chainSearch]);

  const chainTotalCount = skill.prerequisiteIds.length + downstreamNodes.filter((d) => d.depth === 1).length;

  return (
    <div className="flex flex-col h-full min-h-0 overflow-hidden">
      <div
        className="px-4 py-2.5 border-b flex items-center justify-between gap-2 shrink-0"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        <div className="flex items-center gap-2 min-w-0">
          {backLabel && onBack && (
            <button
              type="button"
              onClick={onBack}
              className="text-[11px] font-medium hover:underline cursor-pointer shrink-0 pr-1 border-r"
              style={{
                color: "var(--accent)",
                borderColor: "var(--border-subtle)",
              }}
            >
              ← {backLabel}
            </button>
          )}
          <SkillRankEmblem level={skill.level} status={skill.status} size={16} />
          <div className="text-xs font-medium truncate" style={{ color: "var(--text-muted)" }}>
            {SKILL_STATUS_LABELS[skill.status]} · {SKILL_LEVEL_ROMAN[skill.level]}
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1 rounded-md hover:bg-[var(--bg-surface-hover)] cursor-pointer"
          style={{ color: "var(--text-muted)" }}
          aria-label="Close inspector"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Dedicated Inspector Drawer Tabs: Overview | Chain */}
      <div
        className="px-4 border-b flex items-center gap-4 shrink-0"
        style={{
          borderColor: "var(--border-subtle)",
          backgroundColor: "var(--bg-surface-subtle)",
        }}
      >
        <button
          type="button"
          onClick={() => setInspectorTab("overview")}
          className="relative py-2 text-xs font-medium cursor-pointer transition-colors"
          style={{
            color:
              inspectorTab === "overview"
                ? "var(--text-primary)"
                : "var(--text-muted)",
          }}
        >
          <span>Overview</span>
          {inspectorTab === "overview" && (
            <span
              className="absolute inset-x-0 bottom-0 h-[2px] rounded-t-full"
              style={{ backgroundColor: "var(--accent)" }}
            />
          )}
        </button>
        <button
          type="button"
          onClick={() => setInspectorTab("chain")}
          className="relative py-2 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          style={{
            color:
              inspectorTab === "chain"
                ? "var(--text-primary)"
                : "var(--text-muted)",
          }}
        >
          <GitBranch className="w-3 h-3" />
          <span>Chain</span>
          {chainTotalCount > 0 && (
            <span
              className="text-[10px] tabular-nums"
              style={{
                color:
                  inspectorTab === "chain"
                    ? "var(--accent)"
                    : "var(--text-muted)",
              }}
            >
              {chainTotalCount}
            </span>
          )}
          {inspectorTab === "chain" && (
            <span
              className="absolute inset-x-0 bottom-0 h-[2px] rounded-t-full"
              style={{ backgroundColor: "var(--accent)" }}
            />
          )}
        </button>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-5">
        {inspectorTab === "overview" ? (
          <>
        {/* Name */}
        <input
          type="text"
          value={skill.name}
          onChange={(e) => onUpdate({ name: e.target.value })}
          className="w-full text-base font-semibold bg-transparent focus:outline-none border-b border-transparent focus:border-[var(--accent)] pb-1"
          style={{ color: "var(--text-primary)" }}
        />

        {/* Family & Domain */}
        <div className="grid grid-cols-1 gap-2.5">
          <label className="space-y-1">
            <span className="text-[11px]" style={{ color: "var(--text-muted)" }}>Family</span>
            <select
              value={skill.family}
              onChange={(e) => {
                const fam = e.target.value as LevelUpFamily;
                const nextDomains = config.domainsByFamily[fam] ?? ["General"];
                onUpdate({ family: fam, domain: nextDomains[0] ?? "General" });
              }}
              className="w-full h-8 px-2 rounded-lg border text-xs bg-transparent focus:outline-none"
              style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-canvas)", color: "var(--text-primary)" }}
            >
              {LEVEL_UP_FAMILIES.map((f) => (
                <option key={f} value={f}>{f}</option>
              ))}
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-[11px]" style={{ color: "var(--text-muted)" }}>Domain</span>
            <select
              value={skill.domain}
              onChange={(e) => onUpdate({ domain: e.target.value })}
              className="w-full h-8 px-2 rounded-lg border text-xs bg-transparent focus:outline-none"
              style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-canvas)", color: "var(--text-primary)" }}
            >
              {!domains.includes(skill.domain) && (
                <option value={skill.domain}>{skill.domain}</option>
              )}
              {domains.map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
          </label>
        </div>

        {/* Status (Manual) */}
        <div className="space-y-1.5">
          <span className="text-[11px] font-medium" style={{ color: "var(--text-muted)" }}>
            Status
          </span>
          <div className="grid grid-cols-3 gap-1 p-1 rounded-lg border" style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-canvas)" }}>
            {(["locked", "leveling-up", "self-identity"] as LevelUpSkillStatus[]).map((st) => {
              const active = skill.status === st;
              return (
                <button
                  key={st}
                  type="button"
                  onClick={() => onUpdate({ status: st })}
                  className="h-7 px-1 rounded-md text-[11px] font-medium cursor-pointer transition-colors whitespace-nowrap"
                  style={{
                    backgroundColor: active ? "var(--bg-elevated)" : "transparent",
                    color: active ? (st === "self-identity" ? "var(--evergreen)" : "var(--text-primary)") : "var(--text-muted)",
                    boxShadow: active ? "var(--shadow-card)" : "none",
                  }}
                >
                  {st === "self-identity" ? "Identity" : SKILL_STATUS_LABELS[st]}
                </button>
              );
            })}
          </div>
        </div>

        {/* 5-Step Mastery Ladder with Geometric Rank Emblems */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium" style={{ color: "var(--text-primary)" }}>
              Mastery Rank
            </span>
            <span className="font-medium tabular-nums" style={{ color: "var(--accent)" }}>
              {SKILL_LEVEL_LABELS[skill.level]} ({levelIdx + 1}/5)
            </span>
          </div>
          <div className="grid grid-cols-5 gap-1">
            {SKILL_LEVELS.map((lvl) => {
              const isCurrent = skill.level === lvl;
              const tileLabel =
                lvl === "automated-expert"
                  ? "Auto/Exp"
                  : lvl === "power-user"
                    ? "Power"
                    : SKILL_LEVEL_SHORT[lvl];
              return (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => onUpdate({ level: lvl as LevelUpSkillLevel })}
                  title={SKILL_LEVEL_LABELS[lvl]}
                  className="px-1 py-2 rounded-lg border flex flex-col items-center gap-1 cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)] min-w-0"
                  style={{
                    borderColor: isCurrent
                      ? "var(--accent)"
                      : "var(--border-subtle)",
                    backgroundColor: isCurrent
                      ? "var(--accent-soft)"
                      : "var(--bg-canvas)",
                  }}
                >
                  <SkillRankEmblem
                    level={lvl}
                    status={isCurrent ? skill.status : "locked"}
                    size={16}
                  />
                  <span
                    className="text-[9.5px] font-medium truncate max-w-full"
                    style={{
                      color: isCurrent
                        ? "var(--text-primary)"
                        : "var(--text-secondary)",
                    }}
                  >
                    {tileLabel}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Proof of Work (with 1-click Mirror to Achievements) */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium" style={{ color: "var(--text-primary)" }}>
              Proof of Work
            </span>
            <span className="text-[11px] tabular-nums" style={{ color: "var(--text-muted)" }}>
              {skill.proofOfWork.length} shipped
            </span>
          </div>

          <div className="space-y-1.5">
            {skill.proofOfWork.map((proof) => {
              const mirrored = Boolean(proof.achievementEntryId);
              return (
                <div
                  key={proof.id}
                  className="rounded-lg border p-2.5 space-y-1.5"
                  style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-canvas)" }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-medium" style={{ color: "var(--text-primary)" }}>
                        {proof.title}
                      </div>
                      <div className="text-[11px] mt-0.5 flex items-center gap-2" style={{ color: "var(--text-muted)" }}>
                        <span>{proof.completedAt.slice(0, 10)}</span>
                        {proof.url && (
                          <a
                            href={proof.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-0.5 hover:underline"
                            style={{ color: "var(--accent)" }}
                          >
                            <span>Link</span>
                            <ExternalLink className="w-2.5 h-2.5" />
                          </a>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeProof(proof.id)}
                      className="p-0.5 hover:text-[var(--danger)] cursor-pointer shrink-0"
                      style={{ color: "var(--text-muted)" }}
                      aria-label="Remove proof of work"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => onMirrorProofOfWork(skill.id, proof.id)}
                    className="h-6 px-2 rounded-md border text-[11px] inline-flex items-center gap-1 cursor-pointer transition-colors"
                    style={{
                      borderColor: mirrored ? "var(--evergreen)" : "var(--border-subtle)",
                      color: mirrored ? "var(--evergreen)" : "var(--text-secondary)",
                      backgroundColor: mirrored ? "var(--bg-surface)" : "transparent",
                    }}
                  >
                    <Trophy className="w-3 h-3" />
                    <span>{mirrored ? "Mirrored in Achievements" : "Mirror to Achievements"}</span>
                  </button>
                </div>
              );
            })}
          </div>

          <div className="space-y-1.5">
            <input
              type="text"
              value={proofTitle}
              onChange={(e) => setProofTitle(e.target.value)}
              placeholder="Shipped feature, PR, or milestone..."
              className="w-full h-8 px-2.5 rounded-lg border text-xs bg-transparent focus:outline-none focus:border-[var(--accent)]"
              style={{ borderColor: "var(--border-subtle)", color: "var(--text-primary)" }}
            />
            <div className="flex gap-1.5">
              <input
                type="url"
                value={proofUrl}
                onChange={(e) => setProofUrl(e.target.value)}
                placeholder="Proof URL (optional)"
                className="flex-1 h-8 px-2.5 rounded-lg border text-xs bg-transparent focus:outline-none focus:border-[var(--accent)]"
                style={{ borderColor: "var(--border-subtle)", color: "var(--text-primary)" }}
              />
              <button
                type="button"
                onClick={addProof}
                disabled={!proofTitle.trim()}
                className="h-8 px-3 rounded-lg border text-xs font-medium cursor-pointer disabled:opacity-45"
                style={{ borderColor: "var(--border-strong)", color: "var(--text-primary)" }}
              >
                Add
              </button>
            </div>
          </div>
        </div>

        {/* Linked Habits (One-way from Level-Up to Habits) */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium" style={{ color: "var(--text-primary)" }}>
              Contributing Habits
            </span>
            <button
              type="button"
              onClick={() => setShowHabitPicker((v) => !v)}
              className="text-[11px] hover:underline cursor-pointer"
              style={{ color: "var(--accent)" }}
            >
              {showHabitPicker ? "Done" : "Link habit"}
            </button>
          </div>
          {linkedHabits.length > 0 && (
            <div className="space-y-1">
              {linkedHabits.map((h) => (
                <div
                  key={h.id}
                  className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md border text-xs"
                  style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-canvas)" }}
                >
                  <button
                    type="button"
                    onClick={() => onJumpToHabit(h.id)}
                    className="inline-flex items-center gap-1.5 truncate cursor-pointer hover:underline"
                    style={{ color: "var(--text-primary)" }}
                  >
                    <Link2 className="w-3 h-3 shrink-0" style={{ color: "var(--accent)" }} />
                    <span className="truncate">{h.title}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleHabit(h.id)}
                    className="p-0.5 hover:text-[var(--danger)] cursor-pointer shrink-0"
                    style={{ color: "var(--text-muted)" }}
                    aria-label="Unlink habit"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
          {showHabitPicker && (
            <div
              className="max-h-32 overflow-y-auto rounded-lg border p-1.5 space-y-0.5"
              style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-canvas)" }}
            >
              {habits.length === 0 ? (
                <div className="text-[11px] px-2 py-1" style={{ color: "var(--text-muted)" }}>
                  No habits created yet.
                </div>
              ) : (
                habits.map((h) => {
                  const selected = (skill.linkedHabitIds ?? []).includes(h.id);
                  return (
                    <button
                      key={h.id}
                      type="button"
                      onClick={() => toggleHabit(h.id)}
                      className="w-full text-left px-2 py-1 rounded text-xs flex items-center justify-between hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                    >
                      <span className="truncate" style={{ color: "var(--text-primary)" }}>{h.title}</span>
                      {selected && <Check className="w-3 h-3 shrink-0" style={{ color: "var(--accent)" }} />}
                    </button>
                  );
                })
              )}
            </div>
          )}
        </div>

        {/* Linked Resources */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium" style={{ color: "var(--text-primary)" }}>
              Linked Resources
            </span>
            <button
              type="button"
              onClick={() => onAddResourceForSkill(skill.id)}
              className="text-[11px] inline-flex items-center gap-0.5 hover:underline cursor-pointer"
              style={{ color: "var(--accent)" }}
            >
              <Plus className="w-3 h-3" />
              <span>Add</span>
            </button>
          </div>
          {linkedResources.length === 0 ? (
            <p className="text-xs" style={{ color: "var(--text-muted)" }}>
              No resources linked yet.
            </p>
          ) : (
            <div className="space-y-1">
              {linkedResources.map((res) => (
                <button
                  key={res.id}
                  type="button"
                  onClick={() => onSelectResource(res.id)}
                  className="w-full text-left px-2.5 py-1.5 rounded-md border text-xs flex items-center justify-between gap-2 cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                  style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-canvas)" }}
                >
                  <span className="truncate" style={{ color: "var(--text-primary)" }}>{res.title}</span>
                  <span className="text-[10px] shrink-0 tabular-nums" style={{ color: "var(--text-muted)" }}>
                    {res.status === "active" ? `Slot ${res.slotIndex}` : res.status} · {res.progressPercent}%
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Notes */}
        <label className="block space-y-1">
          <span className="text-xs font-medium" style={{ color: "var(--text-primary)" }}>Notes</span>
          <textarea
            rows={3}
            value={skill.notes ?? ""}
            onChange={(e) => onUpdate({ notes: e.target.value || null })}
            placeholder="Mental models, blind spots, next milestone..."
            className="w-full px-3 py-2 rounded-lg border text-xs bg-transparent focus:outline-none focus:border-[var(--accent)] resize-y"
            style={{ borderColor: "var(--border-subtle)", color: "var(--text-primary)" }}
          />
        </label>
          </>
        ) : (
          /* Dedicated Prerequisite Chain Drawer Tab */
          <div className="space-y-4">
            <div className="space-y-2">
              <div
                className="text-[11px] font-medium flex items-center gap-1.5"
                style={{ color: "var(--text-muted)" }}
              >
                <ArrowUp className="w-3 h-3" />
                <span>Upstream Prerequisites ({upstreamNodes.length})</span>
              </div>

              {upstreamNodes.length === 0 ? (
                <div
                  className="px-3 py-2.5 rounded-lg border border-dashed text-xs"
                  style={{
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-muted)",
                  }}
                >
                  Foundation node — no prerequisite skills linked.
                </div>
              ) : (
                <div className="relative pl-3 space-y-1.5">
                  <div
                    className="absolute left-[5px] top-2 bottom-2 w-px"
                    style={{ backgroundColor: "var(--border-strong)" }}
                    aria-hidden="true"
                  />
                  {upstreamNodes.map(({ skill: parent, depth }) => (
                    <button
                      key={parent.id}
                      type="button"
                      onClick={() => onSelectSkill?.(parent.id)}
                      className="relative w-full text-left px-2.5 py-2 rounded-lg border flex items-center gap-2 cursor-pointer hover:bg-[var(--bg-surface-hover)] transition-colors"
                      style={{
                        borderColor: "var(--border-subtle)",
                        backgroundColor: "var(--bg-canvas)",
                      }}
                    >
                      <SkillRankEmblem
                        level={parent.level}
                        status={parent.status}
                        size={16}
                      />
                      <div className="min-w-0 flex-1">
                        <div
                          className="text-xs font-medium truncate"
                          style={{ color: "var(--text-primary)" }}
                        >
                          {parent.name}
                        </div>
                        <div
                          className="text-[10px] truncate"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {parent.domain} · {SKILL_LEVEL_SHORT[parent.level]}
                          {depth > 1 ? ` · step -${depth}` : ""}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Anchored Current Skill */}
            <div
              className="px-3 py-2.5 rounded-lg border flex items-center gap-2.5"
              style={{
                borderColor: "var(--accent)",
                backgroundColor: "var(--accent-soft)",
              }}
            >
              <SkillRankEmblem level={skill.level} status={skill.status} size={20} />
              <div className="min-w-0 flex-1">
                <div
                  className="text-xs font-semibold truncate"
                  style={{ color: "var(--text-primary)" }}
                >
                  {skill.name}
                </div>
                <div
                  className="text-[10px]"
                  style={{ color: "var(--text-secondary)" }}
                >
                  Current · {SKILL_LEVEL_LABELS[skill.level]} · {skill.domain}
                </div>
              </div>
            </div>

            {/* Downstream Dependents */}
            <div className="space-y-2">
              <div
                className="text-[11px] font-medium flex items-center gap-1.5"
                style={{ color: "var(--text-muted)" }}
              >
                <ArrowDown className="w-3 h-3" />
                <span>Downstream Skills ({downstreamNodes.length})</span>
              </div>

              {downstreamNodes.length === 0 ? (
                <div
                  className="px-3 py-2.5 rounded-lg border border-dashed text-xs"
                  style={{
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-muted)",
                  }}
                >
                  No skills list this node as a prerequisite yet.
                </div>
              ) : (
                <div className="relative pl-3 space-y-1.5">
                  <div
                    className="absolute left-[5px] top-2 bottom-2 w-px"
                    style={{ backgroundColor: "var(--border-strong)" }}
                    aria-hidden="true"
                  />
                  {downstreamNodes.map(({ skill: child, depth }) => (
                    <button
                      key={child.id}
                      type="button"
                      onClick={() => onSelectSkill?.(child.id)}
                      className="relative w-full text-left px-2.5 py-2 rounded-lg border flex items-center gap-2 cursor-pointer hover:bg-[var(--bg-surface-hover)] transition-colors"
                      style={{
                        borderColor: "var(--border-subtle)",
                        backgroundColor: "var(--bg-canvas)",
                      }}
                    >
                      <SkillRankEmblem
                        level={child.level}
                        status={child.status}
                        size={16}
                      />
                      <div className="min-w-0 flex-1">
                        <div
                          className="text-xs font-medium truncate"
                          style={{ color: "var(--text-primary)" }}
                        >
                          {child.name}
                        </div>
                        <div
                          className="text-[10px] truncate"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {child.domain} · {SKILL_LEVEL_SHORT[child.level]}
                          {depth > 1 ? ` · step +${depth}` : ""}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Edit Direct Prerequisites (Visual reference only) */}
            {otherSkills.length > 0 && (
              <div
                className="pt-3 border-t space-y-2"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <div className="text-xs font-medium" style={{ color: "var(--text-primary)" }}>
                  Edit Direct Prerequisites
                </div>
                <div className="relative">
                  <Search
                    className="w-3 h-3 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    style={{ color: "var(--text-muted)" }}
                  />
                  <input
                    type="text"
                    value={chainSearch}
                    onChange={(e) => setChainSearch(e.target.value)}
                    placeholder="Search skills..."
                    className="w-full h-7.5 pl-7 pr-2.5 rounded-lg border text-xs bg-transparent focus:outline-none focus:border-[var(--accent)]"
                    style={{
                      borderColor: "var(--border-subtle)",
                      backgroundColor: "var(--bg-canvas)",
                      color: "var(--text-primary)",
                    }}
                  />
                </div>
                <div
                  className="max-h-48 overflow-y-auto rounded-lg border p-1 space-y-0.5"
                  style={{
                    borderColor: "var(--border-subtle)",
                    backgroundColor: "var(--bg-canvas)",
                  }}
                >
                  {filteredOtherSkills.map((other) => {
                    const checked = skill.prerequisiteIds.includes(other.id);
                    return (
                      <button
                        key={other.id}
                        type="button"
                        onClick={() => togglePrereq(other.id)}
                        className="w-full text-left px-2 py-1.5 rounded-md text-xs flex items-center justify-between gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <SkillRankEmblem
                            level={other.level}
                            status={other.status}
                            size={14}
                          />
                          <div className="min-w-0">
                            <div
                              className="truncate font-medium"
                              style={{ color: "var(--text-primary)" }}
                            >
                              {other.name}
                            </div>
                            <div
                              className="text-[10px] truncate"
                              style={{ color: "var(--text-muted)" }}
                            >
                              {other.domain}
                            </div>
                          </div>
                        </div>
                        {checked && (
                          <Check
                            className="w-3.5 h-3.5 shrink-0"
                            style={{ color: "var(--accent)" }}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      <div
        className="px-4 py-2.5 border-t flex items-center justify-between shrink-0"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        <button
          type="button"
          onClick={() => onDelete(skill.id)}
          className="text-xs inline-flex items-center gap-1 hover:underline cursor-pointer"
          style={{ color: "var(--danger)" }}
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span>Delete skill</span>
        </button>
        <span className="text-[11px]" style={{ color: "var(--text-muted)" }}>
          {skill.domain}
        </span>
      </div>
    </div>
  );
};
