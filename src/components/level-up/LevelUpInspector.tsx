import React, { useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  ExternalLink,
  GitBranch,
  Link2,
  ListChecks,
  Minus,
  Plus,
  Repeat,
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
  ensureRichHtml,
  formatResourceKindLabel,
  getAllLevelUpFamilies,
  getAllResourceFormats,
  getDirectSubSkills,
  getSkillDescendants,
  getSkillLevelIndex,
  isRichHtmlEmpty,
  levelUpUid,
  resolveSkillParentId,
  wouldCreateSkillCycle,
} from "../../lib/levelUpUtils";
import { TiptapEditor } from "../TiptapEditor";
import { LinkedRefIcon, ResourceFormatIcon } from "./LevelUpResourceCard";

// Shared subtle underline tab button
interface InspectorTabButtonProps {
  active: boolean;
  label: string;
  count?: string | number;
  icon?: React.ReactNode;
  onClick: () => void;
}

const InspectorTabButton: React.FC<InspectorTabButtonProps> = ({
  active,
  label,
  count,
  icon,
  onClick,
}) => (
  <button
    type="button"
    onClick={onClick}
    className="relative py-2.5 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
    style={{
      color: active ? "var(--text-primary)" : "var(--text-muted)",
    }}
  >
    {icon}
    <span>{label}</span>
    {count !== undefined && (
      <span
        className="text-[10px] font-semibold tabular-nums px-1.5 py-0.5 rounded-full"
        style={{
          backgroundColor: active ? "var(--accent-soft)" : "var(--bg-canvas)",
          color: active ? "var(--accent)" : "var(--text-muted)",
        }}
      >
        {count}
      </span>
    )}
    {active && (
      <span
        className="absolute inset-x-0 bottom-0 h-[2px] rounded-t-full"
        style={{ backgroundColor: "var(--accent)" }}
      />
    )}
  </button>
);

// ============================================================================
// Resource Inspector
// ============================================================================

type ResourceTab = "overview" | "checklist" | "links";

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
  const [activeTab, setActiveTab] = useState<ResourceTab>("overview");
  const [newCheckLabel, setNewCheckLabel] = useState("");
  const [linkPickerKind, setLinkPickerKind] = useState<LevelUpLinkedRefKind>(
    resource.linkedRef?.kind ?? "note",
  );
  const [linkSearch, setLinkSearch] = useState("");
  const [showLinkPicker, setShowLinkPicker] = useState(false);
  const [skillSearch, setSkillSearch] = useState("");
  const [showSkillPicker, setShowSkillPicker] = useState(false);

  const formats = getAllResourceFormats(config);
  const families = useMemo(
    () => getAllLevelUpFamilies(config, allSkills),
    [config, allSkills],
  );

  const completedChecks = resource.checklist.filter((c) => c.completed).length;
  const totalChecks = resource.checklist.length;
  const linkedSkills = useMemo(
    () =>
      resource.skillIds
        .map((id) => allSkills.find((s) => s.id === id))
        .filter((s): s is LevelUpSkillNode => Boolean(s)),
    [resource.skillIds, allSkills],
  );
  const linksCount = linkedSkills.length + (resource.linkedRef ? 1 : 0);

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

  const linkCandidates = useMemo(() => {
    const q = linkSearch.trim().toLowerCase();
    let raw: Array<{ id: string; label: string; sub: string; listId?: string }>;
    if (linkPickerKind === "library") {
      raw = books.map((b) => ({
        id: b.id,
        label: b.title,
        sub: b.author || "Book",
      }));
    } else if (linkPickerKind === "note") {
      raw = notes
        .filter((n) => !n.archived)
        .map((n) => ({
          id: n.id,
          label: n.title || "Untitled Note",
          sub: "Note",
        }));
    } else if (linkPickerKind === "ai-vault") {
      raw = aiChats.map((c) => ({
        id: c.id,
        label: c.title || "AI Chat",
        sub: c.platform || "AI Vault",
      }));
    } else {
      const listMap = new Map(lists.map((l) => [l.id, l.title]));
      raw = listItems.map((it) => ({
        id: it.id,
        label: it.title || "Untitled Item",
        sub: listMap.get(it.listId) || "List",
        listId: it.listId,
      }));
    }
    if (!q) return raw;
    return raw.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.sub.toLowerCase().includes(q),
    );
  }, [linkPickerKind, linkSearch, books, notes, aiChats, lists, listItems]);

  const filteredSkills = useMemo(() => {
    const q = skillSearch.trim().toLowerCase();
    return allSkills.filter((sk) => {
      if (!q) return true;
      return (
        sk.name.toLowerCase().includes(q) ||
        sk.domain.toLowerCase().includes(q) ||
        sk.family.toLowerCase().includes(q)
      );
    });
  }, [allSkills, skillSearch]);

  const statusTone =
    resource.status === "active"
      ? { bg: "var(--accent-soft)", fg: "var(--accent)" }
      : resource.status === "completed"
        ? { bg: "var(--bg-canvas)", fg: "var(--evergreen)" }
        : resource.status === "dropped"
          ? { bg: "var(--bg-canvas)", fg: "var(--danger)" }
          : { bg: "var(--bg-canvas)", fg: "var(--text-secondary)" };

  const statusLabel =
    resource.status === "active" && resource.slotIndex
      ? `Active · Slot ${resource.slotIndex}`
      : resource.status.charAt(0).toUpperCase() + resource.status.slice(1);

  return (
    <div className="flex flex-col h-full min-h-0 overflow-hidden">
      {/* Sticky Top Header + Action Bar + Tabs */}
      <div
        className="shrink-0 border-b"
        style={{
          borderColor: "var(--border-subtle)",
          backgroundColor: "var(--bg-surface)",
        }}
      >
        {/* Top Meta Bar */}
        <div className="px-5 pt-3.5 pb-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="inline-flex items-center gap-1.5 text-[11px] font-semibold px-2 py-0.5 rounded-md border shrink-0"
              style={{
                backgroundColor: statusTone.bg,
                color: statusTone.fg,
                borderColor: "var(--border-subtle)",
              }}
            >
              {statusLabel}
            </span>
            <span
              className="inline-flex items-center gap-1 text-[11px] truncate"
              style={{ color: "var(--text-muted)" }}
            >
              <ResourceFormatIcon format={resource.format} className="w-3 h-3 shrink-0" />
              <span className="truncate">{formatResourceKindLabel(resource.format)}</span>
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {resource.lastSessionAt && (
              <span
                className="hidden sm:inline-flex items-center gap-1 text-[11px] tabular-nums"
                style={{ color: "var(--text-muted)" }}
                title="Last logged session"
              >
                <Clock className="w-3 h-3" />
                {resource.lastSessionAt.slice(0, 10)}
              </span>
            )}
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer transition-colors"
              style={{ color: "var(--text-muted)" }}
              aria-label="Close inspector"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Editable Title & Platform */}
        <div className="px-5 pb-3 space-y-1">
          <input
            type="text"
            value={resource.title}
            onChange={(e) => onUpdate({ title: e.target.value })}
            className="w-full text-[17px] font-semibold tracking-tight bg-transparent focus:outline-none border-b border-transparent focus:border-[var(--accent)] pb-0.5 transition-colors"
            style={{ color: "var(--text-primary)" }}
            placeholder="Resource title"
          />
          <input
            type="text"
            value={resource.platformOrAuthor}
            onChange={(e) => onUpdate({ platformOrAuthor: e.target.value })}
            className="w-full text-xs bg-transparent focus:outline-none border-b border-transparent focus:border-[var(--border-strong)] pb-0.5 transition-colors"
            style={{ color: "var(--text-secondary)" }}
            placeholder="Add platform or author..."
          />
        </div>

        {/* Compact Sticky Action Bar */}
        <div
          className="px-5 py-2.5 border-t flex items-center justify-between gap-2"
          style={{
            borderColor: "var(--border-subtle)",
            backgroundColor: "var(--bg-surface-subtle)",
          }}
        >
          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
            {resource.status === "active" ? (
              <>
                <button
                  type="button"
                  onClick={() => onOpenLogSession(resource)}
                  className="h-8 px-3 rounded-lg text-xs font-medium cursor-pointer transition-opacity hover:opacity-90"
                  style={{
                    backgroundColor: "var(--accent)",
                    color: "var(--accent-fg)",
                  }}
                >
                  Log Session
                </button>
                <button
                  type="button"
                  onClick={() => onSendToFocus(resource)}
                  className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer hover:bg-[var(--bg-surface-hover)] transition-colors"
                  style={{
                    borderColor: "var(--border-subtle)",
                    backgroundColor: "var(--bg-surface)",
                    color: "var(--text-primary)",
                  }}
                >
                  <Target className="w-3.5 h-3.5" />
                  <span>Focus</span>
                </button>
                <button
                  type="button"
                  onClick={() => onComplete(resource.id)}
                  className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer hover:bg-[var(--bg-surface-hover)] transition-colors"
                  style={{
                    borderColor: "var(--border-subtle)",
                    backgroundColor: "var(--bg-surface)",
                    color: "var(--success)",
                  }}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Complete</span>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => onActivate(resource)}
                  className="h-8 px-3 rounded-lg text-xs font-medium cursor-pointer transition-opacity hover:opacity-90"
                  style={{
                    backgroundColor: "var(--accent)",
                    color: "var(--accent-fg)",
                  }}
                >
                  Activate
                </button>
                {resource.status !== "backlog" && (
                  <button
                    type="button"
                    onClick={() => onMoveToBacklog(resource.id)}
                    className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer hover:bg-[var(--bg-surface-hover)] transition-colors"
                    style={{
                      borderColor: "var(--border-subtle)",
                      backgroundColor: "var(--bg-surface)",
                      color: "var(--text-secondary)",
                    }}
                  >
                    <Undo2 className="w-3.5 h-3.5" />
                    <span>Restore</span>
                  </button>
                )}
              </>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {resource.status === "active" && (
              <button
                type="button"
                onClick={() => onMoveToBacklog(resource.id)}
                className="w-8 h-8 rounded-lg border flex items-center justify-center cursor-pointer hover:bg-[var(--bg-surface-hover)] transition-colors"
                style={{
                  borderColor: "var(--border-subtle)",
                  backgroundColor: "var(--bg-surface)",
                  color: "var(--text-secondary)",
                }}
                title="Move to Backlog"
                aria-label="Move to Backlog"
              >
                <Undo2 className="w-3.5 h-3.5" />
              </button>
            )}
            {resource.status !== "dropped" && (
              <button
                type="button"
                onClick={() => onRequestDrop(resource)}
                className="h-8 px-2 rounded-lg border text-[11px] font-medium cursor-pointer hover:bg-[var(--bg-surface-hover)] transition-colors"
                style={{
                  borderColor: "var(--border-subtle)",
                  backgroundColor: "var(--bg-surface)",
                  color: "var(--text-muted)",
                }}
                title="Drop resource"
              >
                Drop
              </button>
            )}
            <button
              type="button"
              onClick={() => onDelete(resource.id)}
              className="w-8 h-8 rounded-lg border flex items-center justify-center cursor-pointer hover:bg-[var(--bg-surface-hover)] hover:text-[var(--danger)] transition-colors"
              style={{
                borderColor: "var(--border-subtle)",
                backgroundColor: "var(--bg-surface)",
                color: "var(--text-muted)",
              }}
              title="Delete resource"
              aria-label="Delete resource"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Clean Tab Bar */}
        <div
          className="px-5 border-t flex items-center gap-5 overflow-x-auto"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <InspectorTabButton
            active={activeTab === "overview"}
            label="Overview"
            onClick={() => setActiveTab("overview")}
          />
          <InspectorTabButton
            active={activeTab === "checklist"}
            label="Checklist"
            icon={<ListChecks className="w-3.5 h-3.5" />}
            count={totalChecks > 0 ? `${completedChecks}/${totalChecks}` : undefined}
            onClick={() => setActiveTab("checklist")}
          />
          <InspectorTabButton
            active={activeTab === "links"}
            label="Links"
            icon={<Link2 className="w-3.5 h-3.5" />}
            count={linksCount > 0 ? linksCount : undefined}
            onClick={() => setActiveTab("links")}
          />
        </div>
      </div>

      {/* Scrollable Tab Body */}
      <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-5">
        {activeTab === "overview" && (
          <>
            {/* Progress Summary Block */}
            <div
              className="rounded-xl border p-3.5 space-y-2.5"
              style={{
                borderColor: "var(--border-subtle)",
                backgroundColor: "var(--bg-canvas)",
              }}
            >
              <div className="flex items-baseline justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className="text-xs font-medium"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    Progress
                  </span>
                  {totalChecks > 0 && (
                    <button
                      type="button"
                      onClick={() => setActiveTab("checklist")}
                      className="text-[11px] hover:underline cursor-pointer tabular-nums"
                      style={{ color: "var(--accent)" }}
                    >
                      {completedChecks} of {totalChecks} steps →
                    </button>
                  )}
                </div>
                <span
                  className="text-lg font-semibold tabular-nums leading-none"
                  style={{ color: "var(--accent)" }}
                >
                  {resource.progressPercent}%
                </span>
              </div>

              <div
                className="w-full h-2 rounded-full overflow-hidden"
                style={{ backgroundColor: "var(--bg-surface-hover)" }}
              >
                <div
                  className="h-full rounded-full transition-all duration-200"
                  style={{
                    width: `${Math.max(0, Math.min(100, resource.progressPercent))}%`,
                    backgroundColor:
                      resource.status === "completed"
                        ? "var(--evergreen)"
                        : "var(--accent)",
                  }}
                />
              </div>

              {totalChecks === 0 && (
                <div className="flex items-center gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdate({
                        manualProgressPercent: Math.max(
                          0,
                          resource.manualProgressPercent - 5,
                        ),
                      })
                    }
                    className="w-7 h-7 rounded-lg border flex items-center justify-center cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                    style={{
                      borderColor: "var(--border-subtle)",
                      backgroundColor: "var(--bg-surface)",
                      color: "var(--text-secondary)",
                    }}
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
                        manualProgressPercent: Math.min(
                          100,
                          resource.manualProgressPercent + 5,
                        ),
                      })
                    }
                    className="w-7 h-7 rounded-lg border flex items-center justify-center cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                    style={{
                      borderColor: "var(--border-subtle)",
                      backgroundColor: "var(--bg-surface)",
                      color: "var(--text-secondary)",
                    }}
                    aria-label="Increase progress"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                </div>
              )}
            </div>

            {/* 2-Column Property Grid */}
            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="text-[11px] font-medium" style={{ color: "var(--text-muted)" }}>
                  Family Cockpit
                </span>
                <select
                  value={resource.family ?? ""}
                  onChange={(e) =>
                    onUpdate({ family: e.target.value ? e.target.value : null })
                  }
                  className="w-full h-9 px-2.5 rounded-lg border text-xs focus:outline-none focus:border-[var(--accent)]"
                  style={{
                    borderColor: "var(--border-subtle)",
                    backgroundColor: "var(--bg-canvas)",
                    color: "var(--text-primary)",
                  }}
                >
                  <option value="">Unassigned</option>
                  {families.map((fam) => (
                    <option key={fam} value={fam}>
                      {fam}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-[11px] font-medium" style={{ color: "var(--text-muted)" }}>
                  Format
                </span>
                <select
                  value={resource.format}
                  onChange={(e) => onUpdate({ format: e.target.value })}
                  className="w-full h-9 px-2.5 rounded-lg border text-xs focus:outline-none focus:border-[var(--accent)]"
                  style={{
                    borderColor: "var(--border-subtle)",
                    backgroundColor: "var(--bg-canvas)",
                    color: "var(--text-primary)",
                  }}
                >
                  {!formats.includes(resource.format) && (
                    <option value={resource.format}>
                      {formatResourceKindLabel(resource.format)}
                    </option>
                  )}
                  {formats.map((f) => (
                    <option key={f} value={f}>
                      {formatResourceKindLabel(f)}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-[11px] font-medium" style={{ color: "var(--text-muted)" }}>
                  Timing
                </span>
                <select
                  value={resource.type}
                  onChange={(e) =>
                    onUpdate({ type: e.target.value as LevelUpResourceType })
                  }
                  className="w-full h-9 px-2.5 rounded-lg border text-xs focus:outline-none focus:border-[var(--accent)]"
                  style={{
                    borderColor: "var(--border-subtle)",
                    backgroundColor: "var(--bg-canvas)",
                    color: "var(--text-primary)",
                  }}
                >
                  <option value="just-in-time">Just-in-Time</option>
                  <option value="just-in-case">Just-in-Case</option>
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-[11px] font-medium" style={{ color: "var(--text-muted)" }}>
                  Mode
                </span>
                <select
                  value={resource.mode}
                  onChange={(e) =>
                    onUpdate({ mode: e.target.value as LevelUpResourceMode })
                  }
                  className="w-full h-9 px-2.5 rounded-lg border text-xs focus:outline-none focus:border-[var(--accent)]"
                  style={{
                    borderColor: "var(--border-subtle)",
                    backgroundColor: "var(--bg-canvas)",
                    color: "var(--text-primary)",
                  }}
                >
                  <option value="learn">Learn</option>
                  <option value="build">Build</option>
                </select>
              </label>
            </div>

            {/* External URL */}
            <label className="block space-y-1">
              <span className="text-[11px] font-medium" style={{ color: "var(--text-muted)" }}>
                URL
              </span>
              <div className="flex items-center gap-2">
                <input
                  type="url"
                  value={resource.url ?? ""}
                  onChange={(e) => onUpdate({ url: e.target.value || null })}
                  placeholder="https://... (optional)"
                  className="flex-1 h-9 px-3 rounded-lg border text-xs bg-transparent focus:outline-none focus:border-[var(--accent)]"
                  style={{
                    borderColor: "var(--border-subtle)",
                    backgroundColor: "var(--bg-canvas)",
                    color: "var(--text-primary)",
                  }}
                />
                {resource.url && (
                  <a
                    href={resource.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="h-9 w-9 rounded-lg border flex items-center justify-center shrink-0 hover:bg-[var(--bg-surface-hover)]"
                    style={{
                      borderColor: "var(--border-subtle)",
                      backgroundColor: "var(--bg-canvas)",
                      color: "var(--text-secondary)",
                    }}
                    aria-label="Open URL"
                    title="Open URL"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
            </label>

            {/* Next Step & Intent */}
            <div
              className="pt-4 border-t space-y-3"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <label className="block space-y-1">
                <span className="text-[11px] font-medium" style={{ color: "var(--text-muted)" }}>
                  Next Step
                </span>
                <input
                  type="text"
                  value={resource.nextStep ?? ""}
                  onChange={(e) => onUpdate({ nextStep: e.target.value || null })}
                  placeholder="Single concrete action to resume effortlessly"
                  className="w-full h-9 px-3 rounded-lg border text-xs bg-transparent focus:outline-none focus:border-[var(--accent)]"
                  style={{
                    borderColor: "var(--border-subtle)",
                    backgroundColor: "var(--bg-canvas)",
                    color: "var(--text-primary)",
                  }}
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
                  className="w-full h-9 px-3 rounded-lg border text-xs bg-transparent focus:outline-none focus:border-[var(--accent)]"
                  style={{
                    borderColor: "var(--border-subtle)",
                    backgroundColor: "var(--bg-canvas)",
                    color: "var(--text-primary)",
                  }}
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
                    onChange={(e) =>
                      onUpdate({ dropReason: e.target.value || null })
                    }
                    placeholder="Why did you let this go?"
                    className="w-full h-9 px-3 rounded-lg border text-xs bg-transparent focus:outline-none focus:border-[var(--danger)]"
                    style={{
                      borderColor: "var(--border-subtle)",
                      backgroundColor: "var(--bg-canvas)",
                      color: "var(--text-primary)",
                    }}
                  />
                </label>
              )}
            </div>

            {/* Notes */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-medium" style={{ color: "var(--text-muted)" }}>
                Notes
              </div>
              <div
                className="rounded-lg border px-3 py-2"
                style={{
                  borderColor: "var(--border-subtle)",
                  backgroundColor: "var(--bg-canvas)",
                }}
              >
                <TiptapEditor
                  key={`lur-notes-${resource.id}`}
                  docId={`levelup-resource-${resource.id}`}
                  content={ensureRichHtml(resource.description)}
                  variant="borderless"
                  minHeight={130}
                  allNotes={notes}
                  placeholder="Scope, goals, takeaways — supports Markdown shortcuts, lists, links, and [[wikilinks]]…"
                  onChange={(html) =>
                    onUpdate({ description: isRichHtmlEmpty(html) ? null : html })
                  }
                />
              </div>
            </div>
          </>
        )}

        {activeTab === "checklist" && (
          <div className="space-y-4">
            {/* Progress Header */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium" style={{ color: "var(--text-primary)" }}>
                  {totalChecks === 0
                    ? "Manual progress mode"
                    : `${completedChecks} of ${totalChecks} completed`}
                </span>
                <span className="font-semibold tabular-nums" style={{ color: "var(--accent)" }}>
                  {resource.progressPercent}%
                </span>
              </div>
              <div
                className="w-full h-2 rounded-full overflow-hidden"
                style={{ backgroundColor: "var(--bg-canvas)" }}
              >
                <div
                  className="h-full rounded-full transition-all duration-200"
                  style={{
                    width: `${Math.max(0, Math.min(100, resource.progressPercent))}%`,
                    backgroundColor: "var(--accent)",
                  }}
                />
              </div>
            </div>

            {/* Add Step Input */}
            <div className="flex gap-2">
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
                placeholder="Add a milestone or chapter..."
                className="flex-1 h-9 px-3 rounded-lg border text-xs bg-transparent focus:outline-none focus:border-[var(--accent)]"
                style={{
                  borderColor: "var(--border-subtle)",
                  backgroundColor: "var(--bg-canvas)",
                  color: "var(--text-primary)",
                }}
              />
              <button
                type="button"
                onClick={addChecklistItem}
                disabled={!newCheckLabel.trim()}
                className="h-9 px-3.5 rounded-lg text-xs font-medium cursor-pointer disabled:opacity-40"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-fg)",
                }}
              >
                Add
              </button>
            </div>

            {/* Checklist Rows */}
            {totalChecks === 0 ? (
              <div
                className="rounded-xl border border-dashed px-4 py-8 text-center space-y-1.5"
                style={{
                  borderColor: "var(--border-subtle)",
                  backgroundColor: "var(--bg-canvas)",
                }}
              >
                <p className="text-xs font-medium" style={{ color: "var(--text-secondary)" }}>
                  No checklist steps yet
                </p>
                <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                  Add chapters, modules, or deliverables to track progress automatically.
                </p>
              </div>
            ) : (
              <div className="space-y-1.5">
                {resource.checklist.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center gap-3 px-3 py-2.5 rounded-xl border group hover:bg-[var(--bg-surface-hover)] transition-colors"
                    style={{
                      borderColor: "var(--border-subtle)",
                      backgroundColor: "var(--bg-canvas)",
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => toggleChecklist(item.id)}
                      className="w-4.5 h-4.5 rounded-[5px] border shrink-0 flex items-center justify-center cursor-pointer transition-colors"
                      style={{
                        borderColor: item.completed
                          ? "var(--accent)"
                          : "var(--border-strong)",
                        backgroundColor: item.completed
                          ? "var(--accent)"
                          : "transparent",
                        color: "var(--accent-fg)",
                      }}
                      aria-label={
                        item.completed ? "Mark step incomplete" : "Mark step complete"
                      }
                    >
                      {item.completed && <Check className="w-3 h-3" />}
                    </button>
                    <span
                      className={`flex-1 text-xs leading-snug ${item.completed ? "line-through opacity-55" : ""}`}
                      style={{ color: "var(--text-primary)" }}
                    >
                      {item.label}
                    </span>
                    <button
                      type="button"
                      onClick={() => removeChecklist(item.id)}
                      className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-1 rounded hover:text-[var(--danger)] cursor-pointer transition-opacity"
                      style={{ color: "var(--text-muted)" }}
                      aria-label="Remove step"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === "links" && (
          <div className="space-y-6">
            {/* Linked Kanso Item */}
            <section className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold" style={{ color: "var(--text-primary)" }}>
                  Linked Kanso Item
                </h3>
                <button
                  type="button"
                  onClick={() => setShowLinkPicker((v) => !v)}
                  className="text-xs font-medium hover:underline cursor-pointer"
                  style={{ color: "var(--accent)" }}
                >
                  {showLinkPicker
                    ? "Close"
                    : resource.linkedRef
                      ? "Change"
                      : "+ Link item"}
                </button>
              </div>

              {resource.linkedRef ? (
                <div
                  className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border"
                  style={{
                    borderColor: "var(--border-subtle)",
                    backgroundColor: "var(--bg-canvas)",
                  }}
                >
                  <button
                    type="button"
                    onClick={() => onOpenLinkedRef(resource.linkedRef!)}
                    className="inline-flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer group"
                  >
                    <LinkedRefIcon
                      kind={resource.linkedRef.kind}
                      className="w-4 h-4 shrink-0"
                    />
                    <div className="min-w-0">
                      <div
                        className="text-xs font-medium truncate group-hover:underline"
                        style={{ color: "var(--text-primary)" }}
                      >
                        {resource.linkedRef.label || resource.linkedRef.id}
                      </div>
                      <div className="text-[10.5px] capitalize" style={{ color: "var(--text-muted)" }}>
                        {resource.linkedRef.kind.replace("-", " ")}
                      </div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdate({ linkedRef: null })}
                    className="p-1.5 rounded-md hover:bg-[var(--bg-surface-hover)] hover:text-[var(--danger)] cursor-pointer shrink-0"
                    style={{ color: "var(--text-muted)" }}
                    aria-label="Remove linked item"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                !showLinkPicker && (
                  <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                    Connect this resource to a Book, Note, AI Vault chat, or List item.
                  </p>
                )
              )}

              {showLinkPicker && (
                <div
                  className="rounded-xl border p-3 space-y-2.5"
                  style={{
                    borderColor: "var(--border-subtle)",
                    backgroundColor: "var(--bg-canvas)",
                  }}
                >
                  <div className="grid grid-cols-4 gap-1 p-1 rounded-lg border" style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-surface)" }}>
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
                        className="h-7 px-1 rounded-md text-[11px] font-medium cursor-pointer transition-colors truncate"
                        style={{
                          backgroundColor:
                            linkPickerKind === opt.id
                              ? "var(--accent-soft)"
                              : "transparent",
                          color:
                            linkPickerKind === opt.id
                              ? "var(--accent)"
                              : "var(--text-muted)",
                        }}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  <div className="relative">
                    <Search
                      className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      style={{ color: "var(--text-muted)" }}
                    />
                    <input
                      type="text"
                      value={linkSearch}
                      onChange={(e) => setLinkSearch(e.target.value)}
                      placeholder="Filter items..."
                      className="w-full h-8 pl-8 pr-3 rounded-lg border text-xs bg-transparent focus:outline-none focus:border-[var(--accent)]"
                      style={{
                        borderColor: "var(--border-subtle)",
                        backgroundColor: "var(--bg-surface)",
                        color: "var(--text-primary)",
                      }}
                    />
                  </div>

                  <div className="max-h-48 overflow-y-auto space-y-0.5">
                    {linkCandidates.length === 0 ? (
                      <div className="text-xs px-2 py-4 text-center" style={{ color: "var(--text-muted)" }}>
                        No matching items.
                      </div>
                    ) : (
                      linkCandidates.slice(0, 50).map((cand) => (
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
                            setLinkSearch("");
                          }}
                          className="w-full text-left px-2.5 py-2 rounded-lg text-xs flex items-center justify-between gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                        >
                          <span className="truncate font-medium" style={{ color: "var(--text-primary)" }}>
                            {cand.label}
                          </span>
                          <span className="text-[10.5px] shrink-0" style={{ color: "var(--text-muted)" }}>
                            {cand.sub}
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </section>

            {/* Linked Skills */}
            <section
              className="pt-5 border-t space-y-2.5"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold" style={{ color: "var(--text-primary)" }}>
                  Linked Skills
                </h3>
                <button
                  type="button"
                  onClick={() => setShowSkillPicker((v) => !v)}
                  className="text-xs font-medium hover:underline cursor-pointer"
                  style={{ color: "var(--accent)" }}
                >
                  {showSkillPicker ? "Done" : "+ Link skill"}
                </button>
              </div>

              {linkedSkills.length === 0 ? (
                !showSkillPicker && (
                  <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                    Link skills this resource helps level up.
                  </p>
                )
              ) : (
                <div className="space-y-1.5">
                  {linkedSkills.map((sk) => (
                    <div
                      key={sk.id}
                      className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border"
                      style={{
                        borderColor: "var(--border-subtle)",
                        backgroundColor: "var(--bg-canvas)",
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => onJumpToSkill(sk.id)}
                        className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer group"
                      >
                        <SkillRankEmblem level={sk.level} status={sk.status} size={18} />
                        <div className="min-w-0">
                          <div
                            className="text-xs font-medium truncate group-hover:underline"
                            style={{ color: "var(--text-primary)" }}
                          >
                            {sk.name}
                          </div>
                          <div className="text-[10.5px] truncate" style={{ color: "var(--text-muted)" }}>
                            {sk.family} · {sk.domain} · {SKILL_LEVEL_SHORT[sk.level]}
                          </div>
                        </div>
                      </button>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => onJumpToSkill(sk.id)}
                          className="p-1.5 rounded-md hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                          style={{ color: "var(--text-muted)" }}
                          title={`Jump to ${sk.name} in Skill Tree`}
                        >
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleSkill(sk.id)}
                          className="p-1.5 rounded-md hover:bg-[var(--bg-surface-hover)] hover:text-[var(--danger)] cursor-pointer"
                          style={{ color: "var(--text-muted)" }}
                          aria-label={`Unlink ${sk.name}`}
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {showSkillPicker && (
                <div
                  className="rounded-xl border p-3 space-y-2.5"
                  style={{
                    borderColor: "var(--border-subtle)",
                    backgroundColor: "var(--bg-canvas)",
                  }}
                >
                  <div className="relative">
                    <Search
                      className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      style={{ color: "var(--text-muted)" }}
                    />
                    <input
                      type="text"
                      value={skillSearch}
                      onChange={(e) => setSkillSearch(e.target.value)}
                      placeholder="Search skills..."
                      className="w-full h-8 pl-8 pr-3 rounded-lg border text-xs bg-transparent focus:outline-none focus:border-[var(--accent)]"
                      style={{
                        borderColor: "var(--border-subtle)",
                        backgroundColor: "var(--bg-surface)",
                        color: "var(--text-primary)",
                      }}
                    />
                  </div>
                  <div className="max-h-56 overflow-y-auto space-y-0.5">
                    {filteredSkills.length === 0 ? (
                      <div className="text-xs px-2 py-4 text-center" style={{ color: "var(--text-muted)" }}>
                        No skills match "{skillSearch}".
                      </div>
                    ) : (
                      filteredSkills.map((sk) => {
                        const checked = resource.skillIds.includes(sk.id);
                        return (
                          <button
                            key={sk.id}
                            type="button"
                            onClick={() => toggleSkill(sk.id)}
                            className="w-full text-left px-2.5 py-2 rounded-lg text-xs flex items-center justify-between gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <SkillRankEmblem level={sk.level} status={sk.status} size={15} />
                              <div className="min-w-0">
                                <div className="truncate font-medium" style={{ color: "var(--text-primary)" }}>
                                  {sk.name}
                                </div>
                                <div className="text-[10.5px] truncate" style={{ color: "var(--text-muted)" }}>
                                  {sk.family} · {sk.domain}
                                </div>
                              </div>
                            </div>
                            {checked && (
                              <Check className="w-3.5 h-3.5 shrink-0" style={{ color: "var(--accent)" }} />
                            )}
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              )}
            </section>
          </div>
        )}
      </div>
    </div>
  );
};

// ============================================================================
// Skill Node Inspector
// ============================================================================

type SkillTab = "overview" | "chain" | "proof" | "links";

interface SkillInspectorProps {
  skill: LevelUpSkillNode;
  config: LevelUpConfig;
  allSkills: LevelUpSkillNode[];
  allResources: LevelUpResource[];
  habits: Habit[];
  onClose: () => void;
  onUpdate: (patch: Partial<LevelUpSkillNode>) => void;
  onBatchUpdateSkills?: (
    updates: Array<{ id: string; patch: Partial<LevelUpSkillNode> }>,
  ) => void;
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
  onBatchUpdateSkills,
  onDelete,
  onMirrorProofOfWork,
  onSelectResource,
  onSelectSkill,
  onAddResourceForSkill,
  onJumpToHabit,
  backLabel,
  onBack,
}) => {
  const [inspectorTab, setInspectorTab] = useState<SkillTab>("overview");
  const [parentSearch, setParentSearch] = useState("");
  const [showParentPicker, setShowParentPicker] = useState(false);
  const [subSkillSearch, setSubSkillSearch] = useState("");
  const [showSubSkillPicker, setShowSubSkillPicker] = useState(false);
  const [proofTitle, setProofTitle] = useState("");
  const [proofUrl, setProofUrl] = useState("");
  const [showHabitPicker, setShowHabitPicker] = useState(false);

  const families = useMemo(
    () => getAllLevelUpFamilies(config, allSkills, allResources),
    [config, allSkills, allResources],
  );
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

  const setParentSkill = (nextParentId: string | null) => {
    if (nextParentId && wouldCreateSkillCycle(allSkills, skill.id, nextParentId)) {
      return;
    }
    onUpdate({ parentSkillId: nextParentId });
    setShowParentPicker(false);
    setParentSearch("");
  };

  const attachSubSkill = (childId: string) => {
    if (!onBatchUpdateSkills) return;
    if (wouldCreateSkillCycle(allSkills, childId, skill.id)) return;
    onBatchUpdateSkills([{ id: childId, patch: { parentSkillId: skill.id } }]);
  };

  const detachSubSkill = (childId: string) => {
    if (!onBatchUpdateSkills) return;
    onBatchUpdateSkills([{ id: childId, patch: { parentSkillId: null } }]);
  };

  const toggleHabit = (habitId: string) => {
    const current = skill.linkedHabitIds ?? [];
    onUpdate({
      linkedHabitIds: current.includes(habitId)
        ? current.filter((id) => id !== habitId)
        : [...current, habitId],
    });
  };

  // Cycle-safe Parent Skill, ancestor path, and direct Sub-Skills
  const {
    parentSkill,
    ancestorNodes,
    directSubSkills,
    eligibleParents,
    eligibleSubSkillCandidates,
  } = useMemo(() => {
    const byId = new Map(allSkills.map((s) => [s.id, s]));
    const validIds = new Set(byId.keys());
    const resolvedParentId = resolveSkillParentId(skill, validIds);
    const parent = resolvedParentId ? byId.get(resolvedParentId) ?? null : null;

    const ancestors: LevelUpSkillNode[] = [];
    const seenUp = new Set<string>([skill.id]);
    let cursorId = resolvedParentId;
    while (cursorId && !seenUp.has(cursorId)) {
      const node = byId.get(cursorId);
      if (!node) break;
      seenUp.add(cursorId);
      ancestors.unshift(node);
      cursorId = resolveSkillParentId(node, validIds);
    }

    const descendants = getSkillDescendants(allSkills, skill.id);
    const directChildren = getDirectSubSkills(allSkills, skill.id);
    const directChildIds = new Set(directChildren.map((c) => c.id));
    const ancestorIds = new Set(ancestors.map((a) => a.id));

    const parentPool = allSkills.filter(
      (o) => o.id !== skill.id && !descendants.has(o.id),
    );
    const subPool = allSkills.filter(
      (o) =>
        o.id !== skill.id &&
        !directChildIds.has(o.id) &&
        !ancestorIds.has(o.id) &&
        !wouldCreateSkillCycle(allSkills, o.id, skill.id),
    );

    return {
      parentSkill: parent,
      ancestorNodes: ancestors,
      directSubSkills: directChildren,
      eligibleParents: parentPool,
      eligibleSubSkillCandidates: subPool,
    };
  }, [allSkills, skill]);

  const filteredParentCandidates = useMemo(() => {
    const q = parentSearch.trim().toLowerCase();
    return eligibleParents.filter((o) => {
      if (!q) return true;
      return (
        o.name.toLowerCase().includes(q) ||
        o.domain.toLowerCase().includes(q) ||
        o.family.toLowerCase().includes(q)
      );
    });
  }, [eligibleParents, parentSearch]);

  const filteredSubSkillCandidates = useMemo(() => {
    const q = subSkillSearch.trim().toLowerCase();
    return eligibleSubSkillCandidates.filter((o) => {
      if (!q) return true;
      return (
        o.name.toLowerCase().includes(q) ||
        o.domain.toLowerCase().includes(q) ||
        o.family.toLowerCase().includes(q)
      );
    });
  }, [eligibleSubSkillCandidates, subSkillSearch]);

  const chainTotalCount = (parentSkill ? 1 : 0) + directSubSkills.length;
  const linksTotalCount = linkedResources.length + linkedHabits.length;

  return (
    <div className="flex flex-col h-full min-h-0 overflow-hidden">
      {/* Sticky Top Header + Action Bar + Tabs */}
      <div
        className="shrink-0 border-b"
        style={{
          borderColor: "var(--border-subtle)",
          backgroundColor: "var(--bg-surface)",
        }}
      >
        <div className="px-5 pt-3.5 pb-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {backLabel && onBack && (
              <button
                type="button"
                onClick={onBack}
                className="text-xs font-medium hover:underline cursor-pointer shrink-0 pr-2 border-r"
                style={{
                  color: "var(--accent)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                ← {backLabel}
              </button>
            )}
            <SkillRankEmblem level={skill.level} status={skill.status} size={18} />
            <span className="text-xs font-medium truncate" style={{ color: "var(--text-muted)" }}>
              {skill.domain} · Rank {SKILL_LEVEL_ROMAN[skill.level]}
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
            style={{ color: "var(--text-muted)" }}
            aria-label="Close inspector"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Editable Skill Name */}
        <div className="px-5 pb-3">
          <input
            type="text"
            value={skill.name}
            onChange={(e) => onUpdate({ name: e.target.value })}
            className="w-full text-[17px] font-semibold tracking-tight bg-transparent focus:outline-none border-b border-transparent focus:border-[var(--accent)] pb-0.5 transition-colors"
            style={{ color: "var(--text-primary)" }}
            placeholder="Skill name"
          />
        </div>

        {/* Compact Sticky Action Bar: Status Segmented Control + Add Resource + Delete */}
        <div
          className="px-5 py-2.5 border-t flex items-center gap-2"
          style={{
            borderColor: "var(--border-subtle)",
            backgroundColor: "var(--bg-surface-subtle)",
          }}
        >
          <div
            className="flex-1 grid grid-cols-3 gap-1 p-0.5 rounded-lg border min-w-0"
            style={{
              borderColor: "var(--border-subtle)",
              backgroundColor: "var(--bg-canvas)",
            }}
          >
            {(["locked", "leveling-up", "self-identity"] as LevelUpSkillStatus[]).map(
              (st) => {
                const active = skill.status === st;
                return (
                  <button
                    key={st}
                    type="button"
                    onClick={() => onUpdate({ status: st })}
                    className="h-7 px-1 rounded-md text-[11px] font-medium cursor-pointer transition-colors whitespace-nowrap truncate"
                    style={{
                      backgroundColor: active ? "var(--bg-elevated)" : "transparent",
                      color: active
                        ? st === "self-identity"
                          ? "var(--evergreen)"
                          : st === "leveling-up"
                            ? "var(--accent)"
                            : "var(--text-primary)"
                        : "var(--text-muted)",
                      boxShadow: active ? "var(--shadow-card)" : "none",
                    }}
                  >
                    {st === "self-identity"
                      ? "Identity"
                      : st === "leveling-up"
                        ? "Leveling"
                        : SKILL_STATUS_LABELS[st]}
                  </button>
                );
              },
            )}
          </div>

          <button
            type="button"
            onClick={() => onAddResourceForSkill(skill.id)}
            className="h-8 px-2.5 rounded-lg text-xs font-medium inline-flex items-center gap-1 cursor-pointer shrink-0 transition-opacity hover:opacity-90"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-fg)",
            }}
            title="Add resource linked to this skill"
          >
            <Plus className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Resource</span>
          </button>

          <button
            type="button"
            onClick={() => onDelete(skill.id)}
            className="w-8 h-8 rounded-lg border flex items-center justify-center cursor-pointer shrink-0 hover:bg-[var(--bg-surface-hover)] hover:text-[var(--danger)] transition-colors"
            style={{
              borderColor: "var(--border-subtle)",
              backgroundColor: "var(--bg-surface)",
              color: "var(--text-muted)",
            }}
            title="Delete skill"
            aria-label="Delete skill"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Dedicated 4-Tab Bar */}
        <div
          className="px-5 border-t flex items-center gap-5 overflow-x-auto"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <InspectorTabButton
            active={inspectorTab === "overview"}
            label="Overview"
            onClick={() => setInspectorTab("overview")}
          />
          <InspectorTabButton
            active={inspectorTab === "chain"}
            label="Sub-Skills"
            icon={<GitBranch className="w-3.5 h-3.5" />}
            count={chainTotalCount > 0 ? chainTotalCount : undefined}
            onClick={() => setInspectorTab("chain")}
          />
          <InspectorTabButton
            active={inspectorTab === "proof"}
            label="Proof"
            icon={<Trophy className="w-3.5 h-3.5" />}
            count={skill.proofOfWork.length > 0 ? skill.proofOfWork.length : undefined}
            onClick={() => setInspectorTab("proof")}
          />
          <InspectorTabButton
            active={inspectorTab === "links"}
            label="Links"
            icon={<Link2 className="w-3.5 h-3.5" />}
            count={linksTotalCount > 0 ? linksTotalCount : undefined}
            onClick={() => setInspectorTab("links")}
          />
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-5">
        {inspectorTab === "overview" && (
          <>
            {/* 5-Step Mastery Ladder (Five Equal Tiles in One Row) */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold" style={{ color: "var(--text-primary)" }}>
                  Mastery Rank
                </span>
                <span className="font-medium tabular-nums" style={{ color: "var(--accent)" }}>
                  {SKILL_LEVEL_LABELS[skill.level]} ({levelIdx + 1}/5)
                </span>
              </div>
              <div className="grid grid-cols-5 gap-1.5">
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
                      className="px-1 py-2.5 rounded-xl border flex flex-col items-center gap-1.5 cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)] min-w-0"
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
                        size={18}
                      />
                      <span
                        className="text-[10px] font-medium truncate max-w-full"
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

            {/* 2-Column Family & Domain */}
            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="text-[11px] font-medium" style={{ color: "var(--text-muted)" }}>
                  Family
                </span>
                <select
                  value={skill.family}
                  onChange={(e) => {
                    const fam = e.target.value as LevelUpFamily;
                    const nextDomains = config.domainsByFamily[fam] ?? ["General"];
                    onUpdate({ family: fam, domain: nextDomains[0] ?? "General" });
                  }}
                  className="w-full h-9 px-2.5 rounded-lg border text-xs focus:outline-none focus:border-[var(--accent)]"
                  style={{
                    borderColor: "var(--border-subtle)",
                    backgroundColor: "var(--bg-canvas)",
                    color: "var(--text-primary)",
                  }}
                >
                  {families.map((f) => (
                    <option key={f} value={f}>
                      {f}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-[11px] font-medium" style={{ color: "var(--text-muted)" }}>
                  Domain
                </span>
                <select
                  value={skill.domain}
                  onChange={(e) => onUpdate({ domain: e.target.value })}
                  className="w-full h-9 px-2.5 rounded-lg border text-xs focus:outline-none focus:border-[var(--accent)]"
                  style={{
                    borderColor: "var(--border-subtle)",
                    backgroundColor: "var(--bg-canvas)",
                    color: "var(--text-primary)",
                  }}
                >
                  {!domains.includes(skill.domain) && (
                    <option value={skill.domain}>{skill.domain}</option>
                  )}
                  {domains.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {/* Quick Summary Strip (jumps straight to dedicated tabs) */}
            <div className="grid grid-cols-4 gap-2">
              {[
                {
                  label: "Resources",
                  value: linkedResources.length,
                  tab: "links" as SkillTab,
                },
                {
                  label: "Proof",
                  value: skill.proofOfWork.length,
                  tab: "proof" as SkillTab,
                },
                {
                  label: "Habits",
                  value: linkedHabits.length,
                  tab: "links" as SkillTab,
                },
                {
                  label: "Chain",
                  value: chainTotalCount,
                  tab: "chain" as SkillTab,
                },
              ].map((stat) => (
                <button
                  key={stat.label}
                  type="button"
                  onClick={() => setInspectorTab(stat.tab)}
                  className="rounded-xl border px-2 py-2.5 text-center cursor-pointer hover:bg-[var(--bg-surface-hover)] hover:border-[var(--border-strong)] transition-colors"
                  style={{
                    borderColor: "var(--border-subtle)",
                    backgroundColor: "var(--bg-canvas)",
                  }}
                >
                  <div
                    className="text-base font-semibold tabular-nums leading-tight"
                    style={{ color: "var(--text-primary)" }}
                  >
                    {stat.value}
                  </div>
                  <div
                    className="text-[10px] mt-0.5 truncate"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {stat.label}
                  </div>
                </button>
              ))}
            </div>

            {/* Notes */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-medium" style={{ color: "var(--text-muted)" }}>
                Notes
              </div>
              <div
                className="rounded-lg border px-3 py-2"
                style={{
                  borderColor: "var(--border-subtle)",
                  backgroundColor: "var(--bg-canvas)",
                }}
              >
                <TiptapEditor
                  key={`skn-notes-${skill.id}`}
                  docId={`levelup-skill-${skill.id}`}
                  content={ensureRichHtml(skill.notes)}
                  variant="borderless"
                  minHeight={160}
                  placeholder="Mental models, blind spots, next milestone — supports Markdown shortcuts, lists, and quotes…"
                  onChange={(html) =>
                    onUpdate({ notes: isRichHtmlEmpty(html) ? null : html })
                  }
                />
              </div>
            </div>
          </>
        )}

        {inspectorTab === "chain" && (
          <div className="space-y-5">
            {/* Parent Skill */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div
                  className="text-[11px] font-semibold flex items-center gap-1.5"
                  style={{ color: "var(--text-muted)" }}
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                  <span>Parent Skill</span>
                </div>
                {eligibleParents.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowParentPicker((v) => !v)}
                    className="text-[11px] font-medium hover:underline cursor-pointer"
                    style={{ color: "var(--accent)" }}
                  >
                    {showParentPicker ? "Done" : parentSkill ? "Change" : "+ Set Parent"}
                  </button>
                )}
              </div>

              {parentSkill ? (
                <div
                  className="px-3 py-2.5 rounded-xl border flex items-center gap-2"
                  style={{
                    borderColor: "var(--border-subtle)",
                    backgroundColor: "var(--bg-canvas)",
                  }}
                >
                  <button
                    type="button"
                    onClick={() => onSelectSkill?.(parentSkill.id)}
                    className="flex-1 min-w-0 flex items-center gap-2.5 text-left cursor-pointer hover:opacity-85 transition-opacity"
                  >
                    <SkillRankEmblem
                      level={parentSkill.level}
                      status={parentSkill.status}
                      size={17}
                    />
                    <div className="min-w-0 flex-1">
                      <div
                        className="text-xs font-medium truncate"
                        style={{ color: "var(--text-primary)" }}
                      >
                        {parentSkill.name}
                      </div>
                      <div
                        className="text-[10.5px] truncate"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {parentSkill.domain} · {SKILL_LEVEL_SHORT[parentSkill.level]}
                      </div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setParentSkill(null)}
                    className="p-1 rounded-md hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
                    style={{ color: "var(--text-muted)" }}
                    title="Promote to top-level skill"
                    aria-label="Remove parent skill"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <div
                  className="px-3.5 py-3 rounded-xl border border-dashed text-xs"
                  style={{
                    borderColor: "var(--border-subtle)",
                    backgroundColor: "var(--bg-canvas)",
                    color: "var(--text-muted)",
                  }}
                >
                  Top-level skill — no parent assigned.
                </div>
              )}

              {showParentPicker && eligibleParents.length > 0 && (
                <div
                  className="rounded-xl border p-2 space-y-1.5"
                  style={{
                    borderColor: "var(--border-subtle)",
                    backgroundColor: "var(--bg-canvas)",
                  }}
                >
                  <div className="relative">
                    <Search
                      className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      style={{ color: "var(--text-muted)" }}
                    />
                    <input
                      type="text"
                      value={parentSearch}
                      onChange={(e) => setParentSearch(e.target.value)}
                      placeholder="Search parent skill..."
                      className="w-full h-8 pl-8 pr-3 rounded-lg border text-xs bg-transparent focus:outline-none focus:border-[var(--accent)]"
                      style={{
                        borderColor: "var(--border-subtle)",
                        backgroundColor: "var(--bg-surface)",
                        color: "var(--text-primary)",
                      }}
                    />
                  </div>
                  <div className="max-h-48 overflow-y-auto space-y-0.5">
                    {parentSkill && (
                      <button
                        type="button"
                        onClick={() => setParentSkill(null)}
                        className="w-full text-left px-2.5 py-2 rounded-lg text-xs hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                        style={{ color: "var(--text-secondary)" }}
                      >
                        None (Top-level skill)
                      </button>
                    )}
                    {filteredParentCandidates.map((other) => {
                      const isCurrent = parentSkill?.id === other.id;
                      return (
                        <button
                          key={other.id}
                          type="button"
                          onClick={() => setParentSkill(other.id)}
                          className="w-full text-left px-2.5 py-2 rounded-lg text-xs flex items-center justify-between gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <SkillRankEmblem
                              level={other.level}
                              status={other.status}
                              size={15}
                            />
                            <div className="min-w-0">
                              <div
                                className="truncate font-medium"
                                style={{ color: "var(--text-primary)" }}
                              >
                                {other.name}
                              </div>
                              <div
                                className="text-[10.5px] truncate"
                                style={{ color: "var(--text-muted)" }}
                              >
                                {other.family} · {other.domain}
                              </div>
                            </div>
                          </div>
                          {isCurrent && (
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

              {ancestorNodes.length > 1 && (
                <div
                  className="text-[10.5px] flex flex-wrap items-center gap-1 px-1"
                  style={{ color: "var(--text-muted)" }}
                >
                  <span>Path:</span>
                  {ancestorNodes.map((anc, idx) => (
                    <React.Fragment key={anc.id}>
                      {idx > 0 && <span>/</span>}
                      <button
                        type="button"
                        onClick={() => onSelectSkill?.(anc.id)}
                        className="hover:underline cursor-pointer"
                        style={{ color: "var(--text-secondary)" }}
                      >
                        {anc.name}
                      </button>
                    </React.Fragment>
                  ))}
                </div>
              )}
            </div>

            {/* Anchored Current Skill */}
            <div
              className="px-3.5 py-3 rounded-xl border flex items-center gap-3"
              style={{
                borderColor: "var(--accent)",
                backgroundColor: "var(--accent-soft)",
              }}
            >
              <SkillRankEmblem level={skill.level} status={skill.status} size={22} />
              <div className="min-w-0 flex-1">
                <div
                  className="text-[13px] font-semibold truncate"
                  style={{ color: "var(--text-primary)" }}
                >
                  {skill.name}
                </div>
                <div className="text-[11px]" style={{ color: "var(--text-secondary)" }}>
                  Current · {SKILL_LEVEL_LABELS[skill.level]} · {skill.domain}
                </div>
              </div>
            </div>

            {/* Direct Sub-Skills */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div
                  className="text-[11px] font-semibold flex items-center gap-1.5"
                  style={{ color: "var(--text-muted)" }}
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                  <span>Sub-Skills ({directSubSkills.length})</span>
                </div>
                {onBatchUpdateSkills && eligibleSubSkillCandidates.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowSubSkillPicker((v) => !v)}
                    className="text-[11px] font-medium hover:underline cursor-pointer"
                    style={{ color: "var(--accent)" }}
                  >
                    {showSubSkillPicker ? "Done" : "+ Attach Skill"}
                  </button>
                )}
              </div>

              {directSubSkills.length === 0 ? (
                <div
                  className="px-3.5 py-3 rounded-xl border border-dashed text-xs"
                  style={{
                    borderColor: "var(--border-subtle)",
                    backgroundColor: "var(--bg-canvas)",
                    color: "var(--text-muted)",
                  }}
                >
                  No sub-skills nested under this skill yet. Drag another skill onto it or use Attach Skill.
                </div>
              ) : (
                <div className="relative pl-3.5 space-y-1.5">
                  <div
                    className="absolute left-[6px] top-2 bottom-2 w-px"
                    style={{ backgroundColor: "var(--border-strong)" }}
                    aria-hidden="true"
                  />
                  {directSubSkills.map((child) => (
                    <div
                      key={child.id}
                      className="relative px-3 py-2.5 rounded-xl border flex items-center gap-2"
                      style={{
                        borderColor: "var(--border-subtle)",
                        backgroundColor: "var(--bg-canvas)",
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => onSelectSkill?.(child.id)}
                        className="flex-1 min-w-0 flex items-center gap-2.5 text-left cursor-pointer hover:opacity-85 transition-opacity"
                      >
                        <SkillRankEmblem
                          level={child.level}
                          status={child.status}
                          size={17}
                        />
                        <div className="min-w-0 flex-1">
                          <div
                            className="text-xs font-medium truncate"
                            style={{ color: "var(--text-primary)" }}
                          >
                            {child.name}
                          </div>
                          <div
                            className="text-[10.5px] truncate"
                            style={{ color: "var(--text-muted)" }}
                          >
                            {child.domain} · {SKILL_LEVEL_SHORT[child.level]}
                          </div>
                        </div>
                      </button>
                      {onBatchUpdateSkills && (
                        <button
                          type="button"
                          onClick={() => detachSubSkill(child.id)}
                          className="p-1 rounded-md hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
                          style={{ color: "var(--text-muted)" }}
                          title="Un-nest sub-skill to top level"
                          aria-label={`Un-nest ${child.name}`}
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <ChevronRight
                        className="w-3.5 h-3.5 shrink-0 pointer-events-none"
                        style={{ color: "var(--text-muted)" }}
                      />
                    </div>
                  ))}
                </div>
              )}

              {showSubSkillPicker && onBatchUpdateSkills && eligibleSubSkillCandidates.length > 0 && (
                <div
                  className="rounded-xl border p-2 space-y-1.5"
                  style={{
                    borderColor: "var(--border-subtle)",
                    backgroundColor: "var(--bg-canvas)",
                  }}
                >
                  <div className="relative">
                    <Search
                      className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      style={{ color: "var(--text-muted)" }}
                    />
                    <input
                      type="text"
                      value={subSkillSearch}
                      onChange={(e) => setSubSkillSearch(e.target.value)}
                      placeholder="Search skills to nest..."
                      className="w-full h-8 pl-8 pr-3 rounded-lg border text-xs bg-transparent focus:outline-none focus:border-[var(--accent)]"
                      style={{
                        borderColor: "var(--border-subtle)",
                        backgroundColor: "var(--bg-surface)",
                        color: "var(--text-primary)",
                      }}
                    />
                  </div>
                  <div className="max-h-52 overflow-y-auto space-y-0.5">
                    {filteredSubSkillCandidates.map((other) => (
                      <button
                        key={other.id}
                        type="button"
                        onClick={() => attachSubSkill(other.id)}
                        className="w-full text-left px-2.5 py-2 rounded-lg text-xs flex items-center justify-between gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <SkillRankEmblem
                            level={other.level}
                            status={other.status}
                            size={15}
                          />
                          <div className="min-w-0">
                            <div
                              className="truncate font-medium"
                              style={{ color: "var(--text-primary)" }}
                            >
                              {other.name}
                            </div>
                            <div
                              className="text-[10.5px] truncate"
                              style={{ color: "var(--text-muted)" }}
                            >
                              {other.family} · {other.domain}
                            </div>
                          </div>
                        </div>
                        <Plus
                          className="w-3.5 h-3.5 shrink-0"
                          style={{ color: "var(--accent)" }}
                        />
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {inspectorTab === "proof" && (
          <div className="space-y-4">
            {/* Add Proof Form */}
            <div
              className="rounded-xl border p-3.5 space-y-2.5"
              style={{
                borderColor: "var(--border-subtle)",
                backgroundColor: "var(--bg-canvas)",
              }}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold" style={{ color: "var(--text-primary)" }}>
                  Log Proof of Work
                </span>
                <span className="text-[11px] tabular-nums" style={{ color: "var(--text-muted)" }}>
                  {skill.proofOfWork.length} shipped
                </span>
              </div>
              <input
                type="text"
                value={proofTitle}
                onChange={(e) => setProofTitle(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addProof();
                  }
                }}
                placeholder="Shipped feature, PR, article, or milestone..."
                className="w-full h-9 px-3 rounded-lg border text-xs bg-transparent focus:outline-none focus:border-[var(--accent)]"
                style={{
                  borderColor: "var(--border-subtle)",
                  backgroundColor: "var(--bg-surface)",
                  color: "var(--text-primary)",
                }}
              />
              <div className="flex gap-2">
                <input
                  type="url"
                  value={proofUrl}
                  onChange={(e) => setProofUrl(e.target.value)}
                  placeholder="Proof URL (optional)"
                  className="flex-1 h-9 px-3 rounded-lg border text-xs bg-transparent focus:outline-none focus:border-[var(--accent)]"
                  style={{
                    borderColor: "var(--border-subtle)",
                    backgroundColor: "var(--bg-surface)",
                    color: "var(--text-primary)",
                  }}
                />
                <button
                  type="button"
                  onClick={addProof}
                  disabled={!proofTitle.trim()}
                  className="h-9 px-3.5 rounded-lg text-xs font-medium cursor-pointer disabled:opacity-40"
                  style={{
                    backgroundColor: "var(--accent)",
                    color: "var(--accent-fg)",
                  }}
                >
                  Add
                </button>
              </div>
            </div>

            {/* Proof List */}
            {skill.proofOfWork.length === 0 ? (
              <div
                className="rounded-xl border border-dashed px-4 py-8 text-center space-y-1"
                style={{
                  borderColor: "var(--border-subtle)",
                  backgroundColor: "var(--bg-canvas)",
                }}
              >
                <p className="text-xs font-medium" style={{ color: "var(--text-secondary)" }}>
                  No proof shipped yet
                </p>
                <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                  Record tangible artifacts and mirror highlights straight to Achievements.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {skill.proofOfWork.map((proof) => {
                  const mirrored = Boolean(proof.achievementEntryId);
                  return (
                    <div
                      key={proof.id}
                      className="rounded-xl border p-3.5 space-y-2.5"
                      style={{
                        borderColor: "var(--border-subtle)",
                        backgroundColor: "var(--bg-canvas)",
                      }}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div
                            className="text-[13px] font-medium leading-snug"
                            style={{ color: "var(--text-primary)" }}
                          >
                            {proof.title}
                          </div>
                          <div
                            className="text-[11px] mt-1 flex items-center gap-2.5 tabular-nums"
                            style={{ color: "var(--text-muted)" }}
                          >
                            <span>{proof.completedAt.slice(0, 10)}</span>
                            {proof.url && (
                              <a
                                href={proof.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 hover:underline"
                                style={{ color: "var(--accent)" }}
                              >
                                <span>View link</span>
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeProof(proof.id)}
                          className="p-1 rounded-md hover:bg-[var(--bg-surface-hover)] hover:text-[var(--danger)] cursor-pointer shrink-0"
                          style={{ color: "var(--text-muted)" }}
                          aria-label="Remove proof of work"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => onMirrorProofOfWork(skill.id, proof.id)}
                        className="h-7 px-2.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
                        style={{
                          borderColor: mirrored
                            ? "var(--evergreen)"
                            : "var(--border-subtle)",
                          color: mirrored
                            ? "var(--evergreen)"
                            : "var(--text-secondary)",
                          backgroundColor: mirrored
                            ? "var(--bg-surface)"
                            : "transparent",
                        }}
                      >
                        <Trophy className="w-3 h-3" />
                        <span>
                          {mirrored
                            ? "Mirrored in Achievements"
                            : "Mirror to Achievements"}
                        </span>
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {inspectorTab === "links" && (
          <div className="space-y-6">
            {/* Linked Resources */}
            <section className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h3
                  className="text-xs font-semibold inline-flex items-center gap-1.5"
                  style={{ color: "var(--text-primary)" }}
                >
                  <BookOpen className="w-3.5 h-3.5" style={{ color: "var(--text-muted)" }} />
                  <span>Linked Resources</span>
                </h3>
                <button
                  type="button"
                  onClick={() => onAddResourceForSkill(skill.id)}
                  className="text-xs font-medium inline-flex items-center gap-0.5 hover:underline cursor-pointer"
                  style={{ color: "var(--accent)" }}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add</span>
                </button>
              </div>

              {linkedResources.length === 0 ? (
                <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                  No resources linked to this skill yet.
                </p>
              ) : (
                <div className="space-y-2">
                  {linkedResources.map((res) => (
                    <button
                      key={res.id}
                      type="button"
                      onClick={() => onSelectResource(res.id)}
                      className="w-full text-left px-3.5 py-2.5 rounded-xl border space-y-2 cursor-pointer hover:bg-[var(--bg-surface-hover)] hover:border-[var(--border-strong)] transition-colors group"
                      style={{
                        borderColor: "var(--border-subtle)",
                        backgroundColor: "var(--bg-canvas)",
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <ResourceFormatIcon
                            format={res.format}
                            className="w-3.5 h-3.5 shrink-0"
                          />
                          <span
                            className="text-xs font-semibold truncate"
                            style={{ color: "var(--text-primary)" }}
                          >
                            {res.title}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span
                            className="text-[10.5px] tabular-nums"
                            style={{
                              color:
                                res.status === "active"
                                  ? "var(--accent)"
                                  : res.status === "completed"
                                    ? "var(--evergreen)"
                                    : "var(--text-muted)",
                            }}
                          >
                            {res.status === "active"
                              ? `Slot ${res.slotIndex}`
                              : res.status}{" "}
                            · {res.progressPercent}%
                          </span>
                          <ChevronRight
                            className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5"
                            style={{ color: "var(--text-muted)" }}
                          />
                        </div>
                      </div>
                      <div
                        className="w-full h-1 rounded-full overflow-hidden"
                        style={{ backgroundColor: "var(--bg-surface-hover)" }}
                      >
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${Math.max(0, Math.min(100, res.progressPercent))}%`,
                            backgroundColor:
                              res.status === "completed"
                                ? "var(--evergreen)"
                                : "var(--accent)",
                          }}
                        />
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </section>

            {/* Contributing Habits (One-way from Level-Up to Habits) */}
            <section
              className="pt-5 border-t space-y-2.5"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <div className="flex items-center justify-between">
                <h3
                  className="text-xs font-semibold inline-flex items-center gap-1.5"
                  style={{ color: "var(--text-primary)" }}
                >
                  <Repeat className="w-3.5 h-3.5" style={{ color: "var(--text-muted)" }} />
                  <span>Contributing Habits</span>
                </h3>
                <button
                  type="button"
                  onClick={() => setShowHabitPicker((v) => !v)}
                  className="text-xs font-medium hover:underline cursor-pointer"
                  style={{ color: "var(--accent)" }}
                >
                  {showHabitPicker ? "Done" : "+ Link habit"}
                </button>
              </div>

              {linkedHabits.length === 0 && !showHabitPicker && (
                <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                  Link daily or weekly habits that compound this skill.
                </p>
              )}

              {linkedHabits.length > 0 && (
                <div className="space-y-1.5">
                  {linkedHabits.map((h) => (
                    <div
                      key={h.id}
                      className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border"
                      style={{
                        borderColor: "var(--border-subtle)",
                        backgroundColor: "var(--bg-canvas)",
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => onJumpToHabit(h.id)}
                        className="inline-flex items-center gap-2 truncate cursor-pointer hover:underline text-xs font-medium"
                        style={{ color: "var(--text-primary)" }}
                      >
                        <Link2 className="w-3.5 h-3.5 shrink-0" style={{ color: "var(--accent)" }} />
                        <span className="truncate">{h.title}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleHabit(h.id)}
                        className="p-1 rounded-md hover:bg-[var(--bg-surface-hover)] hover:text-[var(--danger)] cursor-pointer shrink-0"
                        style={{ color: "var(--text-muted)" }}
                        aria-label="Unlink habit"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {showHabitPicker && (
                <div
                  className="max-h-48 overflow-y-auto rounded-xl border p-1.5 space-y-0.5"
                  style={{
                    borderColor: "var(--border-subtle)",
                    backgroundColor: "var(--bg-canvas)",
                  }}
                >
                  {habits.length === 0 ? (
                    <div className="text-xs px-2.5 py-3 text-center" style={{ color: "var(--text-muted)" }}>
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
                          className="w-full text-left px-2.5 py-2 rounded-lg text-xs flex items-center justify-between hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                        >
                          <span className="truncate font-medium" style={{ color: "var(--text-primary)" }}>
                            {h.title}
                          </span>
                          {selected && (
                            <Check className="w-3.5 h-3.5 shrink-0" style={{ color: "var(--accent)" }} />
                          )}
                        </button>
                      );
                    })
                  )}
                </div>
              )}
            </section>
          </div>
        )}
      </div>
    </div>
  );
};
