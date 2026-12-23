import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  ExternalLink,
  Link2,
  ListChecks,
  Plus,
  Search,
  Target,
  Trash2,
  Undo2,
  X,
} from "lucide-react";
import type {
  AiChatRecord,
  BookRecord,
  Entry,
  ListCollection,
  ListItem,
} from "../../types";
import {
  SKILL_LEVEL_LABELS,
  type LevelUpConfig,
  type LevelUpLinkedRefKind,
  type LevelUpResource,
  type LevelUpResourceLinkedRef,
  type LevelUpResourceMode,
  type LevelUpResourceType,
  type LevelUpSkillNode,
} from "../../types/levelUp";
import {
  ensureRichHtml,
  formatResourceKindLabel,
  getAllLevelUpFamilies,
  getAllResourceFormats,
  isRichHtmlEmpty,
  levelUpUid,
} from "../../lib/levelUpUtils";
import { TiptapEditor } from "../TiptapEditor";
import {
  LinkedRefIcon,
  ResourceFormatIcon,
  SlimProgressBar,
} from "./LevelUpResourceCard";
import { SKILL_LEVEL_SHORT, SkillRankEmblem } from "./SkillRankEmblem";

// ============================================================================
// Wide Two-Column Autosave Resource Modal
// ============================================================================

interface LevelUpResourceModalProps {
  resource: LevelUpResource;
  config: LevelUpConfig;
  allSkills: LevelUpSkillNode[];
  books: BookRecord[];
  notes: Entry[];
  aiChats: AiChatRecord[];
  lists: ListCollection[];
  listItems: ListItem[];
  autoFocusTitle?: boolean;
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
  onJumpToNote?: (noteId: string) => void;
}

export const LevelUpResourceModal: React.FC<LevelUpResourceModalProps> = ({
  resource,
  config,
  allSkills,
  books,
  notes,
  aiChats,
  lists,
  listItems,
  autoFocusTitle = false,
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
  onJumpToNote,
}) => {
  const titleInputRef = useRef<HTMLInputElement>(null);
  const [newCheckLabel, setNewCheckLabel] = useState("");
  const [linkPickerKind, setLinkPickerKind] = useState<LevelUpLinkedRefKind>(
    resource.linkedRef?.kind ?? "note",
  );
  const [linkSearch, setLinkSearch] = useState("");
  const [showLinkPicker, setShowLinkPicker] = useState(false);
  const [skillSearch, setSkillSearch] = useState("");
  const [showSkillPicker, setShowSkillPicker] = useState(false);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const initialMountRef = useRef(true);

  const formats = getAllResourceFormats(config);
  const families = useMemo(
    () => getAllLevelUpFamilies(config, allSkills),
    [config, allSkills],
  );

  // Focus & select "Untitled" when creating a brand-new resource
  useEffect(() => {
    if (!autoFocusTitle) return;
    const raf = requestAnimationFrame(() => {
      const el = titleInputRef.current;
      if (!el) return;
      el.focus();
      if (el.value === "Untitled") {
        el.select();
      }
    });
    return () => cancelAnimationFrame(raf);
  }, [autoFocusTitle, resource.id]);

  // Brief subtle "Saved" pulse on edits
  useEffect(() => {
    if (initialMountRef.current) {
      initialMountRef.current = false;
      return;
    }
    setSavedAt(Date.now());
  }, [resource.updatedAt]);

  // Escape closes cleanly
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const completedChecks = resource.checklist.filter((c) => c.completed).length;
  const totalChecks = resource.checklist.length;
  const linkedSkills = useMemo(
    () =>
      resource.skillIds
        .map((id) => allSkills.find((s) => s.id === id))
        .filter((s): s is LevelUpSkillNode => Boolean(s)),
    [resource.skillIds, allSkills],
  );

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

  const statusText =
    resource.status === "active" && resource.slotIndex
      ? `Active · Slot ${resource.slotIndex}`
      : resource.status.charAt(0).toUpperCase() + resource.status.slice(1);

  const statusColor =
    resource.status === "active"
      ? "var(--accent)"
      : resource.status === "completed"
        ? "var(--evergreen)"
        : resource.status === "dropped"
          ? "var(--danger)"
          : "var(--text-secondary)";

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 md:p-6 bg-black/50 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={resource.title || "Untitled resource"}
    >
      <div
        className="w-full sm:max-w-5xl h-[94dvh] sm:h-auto sm:max-h-[90vh] rounded-t-2xl sm:rounded-2xl border flex flex-col overflow-hidden"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-strong)",
          boxShadow: "var(--shadow-popover)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile grab hint */}
        <div className="sm:hidden flex justify-center pt-2 pb-0.5 shrink-0">
          <span
            className="w-10 h-1 rounded-full opacity-35"
            style={{ backgroundColor: "var(--text-muted)" }}
          />
        </div>

        {/* Sticky Top Header */}
        <header
          className="shrink-0 border-b px-4 sm:px-6 pt-3 pb-3.5 space-y-2.5"
          style={{
            borderColor: "var(--border-subtle)",
            backgroundColor: "var(--bg-surface)",
          }}
        >
          {/* Quiet unboxed metadata + Actions */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0 text-[11.5px]">
              <span className="font-semibold shrink-0" style={{ color: statusColor }}>
                {statusText}
              </span>
              <span aria-hidden="true" style={{ color: "var(--border-strong)" }}>
                ·
              </span>
              <span
                className="inline-flex items-center gap-1 truncate"
                style={{ color: "var(--text-muted)" }}
              >
                <ResourceFormatIcon format={resource.format} className="w-3.5 h-3.5 shrink-0" />
                <span>{formatResourceKindLabel(resource.format)}</span>
              </span>
              {resource.lastSessionAt && (
                <>
                  <span aria-hidden="true" className="hidden sm:inline" style={{ color: "var(--border-strong)" }}>
                    ·
                  </span>
                  <span
                    className="hidden sm:inline-flex items-center gap-1 tabular-nums"
                    style={{ color: "var(--text-muted)" }}
                    title="Last logged session"
                  >
                    <Clock className="w-3 h-3" />
                    {resource.lastSessionAt.slice(0, 10)}
                  </span>
                </>
              )}
              {savedAt && (
                <>
                  <span aria-hidden="true" className="hidden md:inline" style={{ color: "var(--border-strong)" }}>
                    ·
                  </span>
                  <span
                    className="hidden md:inline text-[11px]"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Autosaved
                  </span>
                </>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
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
                    className="hidden sm:inline-flex h-8 px-2.5 rounded-lg border text-xs font-medium items-center gap-1.5 cursor-pointer hover:bg-[var(--bg-surface-hover)] transition-colors"
                    style={{
                      borderColor: "var(--border-subtle)",
                      backgroundColor: "var(--bg-canvas)",
                      color: "var(--text-primary)",
                    }}
                    title="Send next step to Focus"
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
                      backgroundColor: "var(--bg-canvas)",
                      color: "var(--evergreen)",
                    }}
                    title="Mark completed"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span className="hidden md:inline">Complete</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onMoveToBacklog(resource.id)}
                    className="w-8 h-8 rounded-lg border flex items-center justify-center cursor-pointer hover:bg-[var(--bg-surface-hover)] transition-colors"
                    style={{
                      borderColor: "var(--border-subtle)",
                      backgroundColor: "var(--bg-canvas)",
                      color: "var(--text-secondary)",
                    }}
                    title="Return to Backlog"
                    aria-label="Return to Backlog"
                  >
                    <Undo2 className="w-3.5 h-3.5" />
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
                        backgroundColor: "var(--bg-canvas)",
                        color: "var(--text-secondary)",
                      }}
                    >
                      <Undo2 className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Restore</span>
                    </button>
                  )}
                </>
              )}

              {resource.status !== "dropped" && (
                <button
                  type="button"
                  onClick={() => onRequestDrop(resource)}
                  className="hidden sm:inline-flex h-8 px-2.5 rounded-lg border text-[11.5px] font-medium items-center cursor-pointer hover:bg-[var(--bg-surface-hover)] transition-colors"
                  style={{
                    borderColor: "var(--border-subtle)",
                    backgroundColor: "var(--bg-canvas)",
                    color: "var(--text-muted)",
                  }}
                >
                  Drop
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  onDelete(resource.id);
                  onClose();
                }}
                className="w-8 h-8 rounded-lg border flex items-center justify-center cursor-pointer hover:bg-[var(--bg-surface-hover)] hover:text-[var(--danger)] transition-colors"
                style={{
                  borderColor: "var(--border-subtle)",
                  backgroundColor: "var(--bg-canvas)",
                  color: "var(--text-muted)",
                }}
                title="Delete resource"
                aria-label="Delete resource"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={onClose}
                className="w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer hover:bg-[var(--bg-surface-hover)] transition-colors ml-0.5"
                style={{ color: "var(--text-muted)" }}
                aria-label="Close"
                title="Close (Esc)"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Borderless Title & Platform Inputs */}
          <div className="space-y-1">
            <input
              ref={titleInputRef}
              type="text"
              value={resource.title}
              onChange={(e) => onUpdate({ title: e.target.value })}
              placeholder="Untitled"
              className="w-full text-xl sm:text-[22px] font-semibold tracking-tight bg-transparent border-0 outline-none focus:outline-none focus:ring-0 p-0"
              style={{ color: "var(--text-primary)" }}
              aria-label="Resource title"
            />
            <input
              type="text"
              value={resource.platformOrAuthor}
              onChange={(e) => onUpdate({ platformOrAuthor: e.target.value })}
              placeholder="Add platform, course provider, or author…"
              className="w-full text-xs sm:text-[13px] bg-transparent border-0 outline-none focus:outline-none focus:ring-0 p-0"
              style={{ color: "var(--text-secondary)" }}
              aria-label="Platform or author"
            />
          </div>
        </header>

        {/* Scrollable Two-Column Body (Stacks cleanly to 1-column on mobile) */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.45fr)_minmax(310px,0.9fr)] divide-y lg:divide-y-0 lg:divide-x" style={{ borderColor: "var(--border-subtle)" }}>
            {/* LEFT PRIMARY COLUMN */}
            <div className="p-4 sm:p-6 space-y-5 min-w-0">
              {/* Slim Progress Bar */}
              <div>
                <SlimProgressBar
                  percent={resource.progressPercent}
                  label={
                    totalChecks > 0
                      ? `Progress · ${completedChecks}/${totalChecks} steps`
                      : "Progress"
                  }
                  manualMode={totalChecks === 0}
                  completed={resource.status === "completed"}
                  onChange={
                    totalChecks === 0
                      ? (val) => onUpdate({ manualProgressPercent: val })
                      : undefined
                  }
                />
              </div>

              {/* Next Step + Intent */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <label className="block space-y-1.5">
                  <span className="text-[11px] font-semibold tracking-wide" style={{ color: "var(--text-muted)" }}>
                    Next Step
                  </span>
                  <input
                    type="text"
                    value={resource.nextStep ?? ""}
                    onChange={(e) => onUpdate({ nextStep: e.target.value || null })}
                    placeholder="One concrete action to resume…"
                    className="w-full h-10 px-3 rounded-xl border text-xs sm:text-[13px] bg-transparent focus:outline-none focus:border-[var(--accent)]"
                    style={{
                      borderColor: "var(--border-subtle)",
                      backgroundColor: "var(--bg-canvas)",
                      color: "var(--text-primary)",
                    }}
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-[11px] font-semibold tracking-wide" style={{ color: "var(--text-muted)" }}>
                    {resource.type === "just-in-case"
                      ? "When Is This Relevant?"
                      : "Why This Resource?"}
                  </span>
                  <input
                    type="text"
                    value={resource.reason ?? ""}
                    onChange={(e) => onUpdate({ reason: e.target.value || null })}
                    placeholder="Stay intentional about why it’s here…"
                    className="w-full h-10 px-3 rounded-xl border text-xs sm:text-[13px] bg-transparent focus:outline-none focus:border-[var(--accent)]"
                    style={{
                      borderColor: "var(--border-subtle)",
                      backgroundColor: "var(--bg-canvas)",
                      color: "var(--text-primary)",
                    }}
                  />
                </label>
              </div>

              {resource.status === "dropped" && (
                <label className="block space-y-1.5">
                  <span className="text-[11px] font-semibold" style={{ color: "var(--danger)" }}>
                    Drop Reason
                  </span>
                  <input
                    type="text"
                    value={resource.dropReason ?? ""}
                    onChange={(e) => onUpdate({ dropReason: e.target.value || null })}
                    placeholder="Why did you consciously let this go?"
                    className="w-full h-10 px-3 rounded-xl border text-xs sm:text-[13px] bg-transparent focus:outline-none focus:border-[var(--danger)]"
                    style={{
                      borderColor: "var(--border-subtle)",
                      backgroundColor: "var(--bg-canvas)",
                      color: "var(--text-primary)",
                    }}
                  />
                </label>
              )}

              {/* Borderless Rich-Text Markdown Notes Editor */}
              <div className="pt-2 border-t space-y-2" style={{ borderColor: "var(--border-subtle)" }}>
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold tracking-wide" style={{ color: "var(--text-muted)" }}>
                    Notes
                  </span>
                  <span className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                    Markdown &amp; [[links]]
                  </span>
                </div>
                <div
                  className="rounded-xl border px-4 py-3"
                  style={{
                    borderColor: "var(--border-subtle)",
                    backgroundColor: "var(--bg-surface)",
                  }}
                >
                  <TiptapEditor
                    key={`modal-lur-notes-${resource.id}`}
                    docId={`levelup-resource-${resource.id}`}
                    content={ensureRichHtml(resource.description)}
                    variant="borderless"
                    minHeight={230}
                    allNotes={notes}
                    onOpenNote={onJumpToNote}
                    placeholder="Capture scope, goals, mental models, key takeaways, or paste links…"
                    onChange={(html) =>
                      onUpdate({ description: isRichHtmlEmpty(html) ? null : html })
                    }
                  />
                </div>
              </div>
            </div>

            {/* RIGHT SIDE COLUMN: Properties, Checklist, Links */}
            <div
              className="p-4 sm:p-6 space-y-6 min-w-0"
              style={{
                borderColor: "var(--border-subtle)",
                backgroundColor: "var(--bg-surface-subtle)",
              }}
            >
              {/* Properties */}
              <section className="space-y-3">
                <h3 className="text-[11px] font-semibold tracking-wide" style={{ color: "var(--text-muted)" }}>
                  Details
                </h3>
                <div className="grid grid-cols-2 gap-2.5">
                  <label className="space-y-1">
                    <span className="text-[11px]" style={{ color: "var(--text-secondary)" }}>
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
                        backgroundColor: "var(--bg-surface)",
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
                    <span className="text-[11px]" style={{ color: "var(--text-secondary)" }}>
                      Format
                    </span>
                    <select
                      value={resource.format}
                      onChange={(e) => onUpdate({ format: e.target.value })}
                      className="w-full h-9 px-2.5 rounded-lg border text-xs focus:outline-none focus:border-[var(--accent)]"
                      style={{
                        borderColor: "var(--border-subtle)",
                        backgroundColor: "var(--bg-surface)",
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
                    <span className="text-[11px]" style={{ color: "var(--text-secondary)" }}>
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
                        backgroundColor: "var(--bg-surface)",
                        color: "var(--text-primary)",
                      }}
                    >
                      <option value="just-in-time">Just-in-Time</option>
                      <option value="just-in-case">Just-in-Case</option>
                    </select>
                  </label>

                  <label className="space-y-1">
                    <span className="text-[11px]" style={{ color: "var(--text-secondary)" }}>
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
                        backgroundColor: "var(--bg-surface)",
                        color: "var(--text-primary)",
                      }}
                    >
                      <option value="learn">Learn</option>
                      <option value="build">Build</option>
                    </select>
                  </label>
                </div>

                {/* URL */}
                <label className="block space-y-1">
                  <span className="text-[11px]" style={{ color: "var(--text-secondary)" }}>
                    Resource URL
                  </span>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="url"
                      value={resource.url ?? ""}
                      onChange={(e) => onUpdate({ url: e.target.value || null })}
                      placeholder="https://…"
                      className="flex-1 min-w-0 h-9 px-3 rounded-lg border text-xs focus:outline-none focus:border-[var(--accent)]"
                      style={{
                        borderColor: "var(--border-subtle)",
                        backgroundColor: "var(--bg-surface)",
                        color: "var(--text-primary)",
                      }}
                    />
                    {resource.url?.trim() && (
                      <a
                        href={resource.url.trim()}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="h-9 w-9 rounded-lg border flex items-center justify-center shrink-0 hover:bg-[var(--bg-surface-hover)]"
                        style={{
                          borderColor: "var(--border-subtle)",
                          backgroundColor: "var(--bg-surface)",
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
              </section>

              {/* Checklist / Milestones */}
              <section className="pt-4 border-t space-y-2.5" style={{ borderColor: "var(--border-subtle)" }}>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-[11px] font-semibold tracking-wide inline-flex items-center gap-1.5" style={{ color: "var(--text-muted)" }}>
                    <ListChecks className="w-3.5 h-3.5" />
                    <span>Checklist</span>
                  </h3>
                  <span className="text-[11px] tabular-nums" style={{ color: "var(--text-muted)" }}>
                    {totalChecks > 0 ? `${completedChecks}/${totalChecks}` : "Optional"}
                  </span>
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
                    placeholder="Add chapter or milestone…"
                    className="flex-1 min-w-0 h-8.5 px-2.5 rounded-lg border text-xs focus:outline-none focus:border-[var(--accent)]"
                    style={{
                      borderColor: "var(--border-subtle)",
                      backgroundColor: "var(--bg-surface)",
                      color: "var(--text-primary)",
                    }}
                  />
                  <button
                    type="button"
                    onClick={addChecklistItem}
                    disabled={!newCheckLabel.trim()}
                    className="h-8.5 px-3 rounded-lg text-xs font-medium cursor-pointer disabled:opacity-40 shrink-0"
                    style={{
                      backgroundColor: "var(--accent)",
                      color: "var(--accent-fg)",
                    }}
                  >
                    Add
                  </button>
                </div>

                {totalChecks > 0 && (
                  <div className="space-y-1 max-h-48 overflow-y-auto pr-0.5">
                    {resource.checklist.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center gap-2.5 px-2.5 py-2 rounded-lg border group transition-colors hover:bg-[var(--bg-surface)]"
                        style={{
                          borderColor: "var(--border-subtle)",
                          backgroundColor: "var(--bg-canvas)",
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => toggleChecklist(item.id)}
                          className="w-4 h-4 rounded-[4px] border shrink-0 flex items-center justify-center cursor-pointer"
                          style={{
                            borderColor: item.completed
                              ? "var(--accent)"
                              : "var(--border-strong)",
                            backgroundColor: item.completed
                              ? "var(--accent)"
                              : "transparent",
                            color: "var(--accent-fg)",
                          }}
                          aria-label={item.completed ? "Mark incomplete" : "Mark complete"}
                        >
                          {item.completed && <Check className="w-2.5 h-2.5" />}
                        </button>
                        <span
                          className={`flex-1 text-xs leading-snug min-w-0 break-words ${
                            item.completed ? "line-through opacity-55" : ""
                          }`}
                          style={{ color: "var(--text-primary)" }}
                        >
                          {item.label}
                        </span>
                        <button
                          type="button"
                          onClick={() => removeChecklist(item.id)}
                          className="opacity-60 sm:opacity-0 sm:group-hover:opacity-100 p-1 rounded hover:text-[var(--danger)] cursor-pointer"
                          style={{ color: "var(--text-muted)" }}
                          aria-label="Remove step"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Linked Kanso Item */}
              <section className="pt-4 border-t space-y-2.5" style={{ borderColor: "var(--border-subtle)" }}>
                <div className="flex items-center justify-between">
                  <h3 className="text-[11px] font-semibold tracking-wide inline-flex items-center gap-1.5" style={{ color: "var(--text-muted)" }}>
                    <Link2 className="w-3.5 h-3.5" />
                    <span>Linked Item</span>
                  </h3>
                  <button
                    type="button"
                    onClick={() => setShowLinkPicker((v) => !v)}
                    className="text-[11.5px] font-medium hover:underline cursor-pointer"
                    style={{ color: "var(--accent)" }}
                  >
                    {showLinkPicker
                      ? "Close"
                      : resource.linkedRef
                        ? "Change"
                        : "+ Link"}
                  </button>
                </div>

                {resource.linkedRef && (
                  <div
                    className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border"
                    style={{
                      borderColor: "var(--border-subtle)",
                      backgroundColor: "var(--bg-surface)",
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onOpenLinkedRef(resource.linkedRef!);
                        onClose();
                      }}
                      className="inline-flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer group"
                    >
                      <LinkedRefIcon kind={resource.linkedRef.kind} className="w-3.5 h-3.5 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-xs font-medium truncate group-hover:underline" style={{ color: "var(--text-primary)" }}>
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
                      className="p-1 rounded hover:text-[var(--danger)] cursor-pointer"
                      style={{ color: "var(--text-muted)" }}
                      aria-label="Remove linked item"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                )}

                {showLinkPicker && (
                  <div
                    className="rounded-xl border p-2.5 space-y-2"
                    style={{
                      borderColor: "var(--border-subtle)",
                      backgroundColor: "var(--bg-surface)",
                    }}
                  >
                    <div className="grid grid-cols-4 gap-0.5 p-0.5 rounded-lg border" style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-canvas)" }}>
                      {(
                        [
                          { id: "library", label: "Books" },
                          { id: "note", label: "Notes" },
                          { id: "ai-vault", label: "Vault" },
                          { id: "list", label: "Lists" },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setLinkPickerKind(opt.id)}
                          className="h-6.5 rounded-md text-[10.5px] font-medium cursor-pointer"
                          style={{
                            backgroundColor: linkPickerKind === opt.id ? "var(--accent-soft)" : "transparent",
                            color: linkPickerKind === opt.id ? "var(--accent)" : "var(--text-muted)",
                          }}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                    <div className="relative">
                      <Search className="w-3 h-3 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" style={{ color: "var(--text-muted)" }} />
                      <input
                        type="text"
                        value={linkSearch}
                        onChange={(e) => setLinkSearch(e.target.value)}
                        placeholder="Search…"
                        className="w-full h-8 pl-7 pr-2.5 rounded-lg border text-xs focus:outline-none focus:border-[var(--accent)]"
                        style={{
                          borderColor: "var(--border-subtle)",
                          backgroundColor: "var(--bg-canvas)",
                          color: "var(--text-primary)",
                        }}
                      />
                    </div>
                    <div className="max-h-36 overflow-y-auto space-y-0.5">
                      {linkCandidates.length === 0 ? (
                        <div className="text-[11px] py-3 text-center" style={{ color: "var(--text-muted)" }}>
                          No matches.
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
                              setLinkSearch("");
                            }}
                            className="w-full text-left px-2 py-1.5 rounded-lg text-xs flex items-center justify-between gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                          >
                            <span className="truncate font-medium" style={{ color: "var(--text-primary)" }}>
                              {cand.label}
                            </span>
                            <span className="text-[10px] shrink-0" style={{ color: "var(--text-muted)" }}>
                              {cand.sub}
                            </span>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </section>

              {/* Linked Skill Nodes */}
              <section className="pt-4 border-t space-y-2.5" style={{ borderColor: "var(--border-subtle)" }}>
                <div className="flex items-center justify-between">
                  <h3 className="text-[11px] font-semibold tracking-wide" style={{ color: "var(--text-muted)" }}>
                    Skill Nodes ({linkedSkills.length})
                  </h3>
                  <button
                    type="button"
                    onClick={() => setShowSkillPicker((v) => !v)}
                    className="text-[11.5px] font-medium hover:underline cursor-pointer"
                    style={{ color: "var(--accent)" }}
                  >
                    {showSkillPicker ? "Done" : "+ Link skill"}
                  </button>
                </div>

                {linkedSkills.length > 0 && (
                  <div className="space-y-1">
                    {linkedSkills.map((sk) => (
                      <div
                        key={sk.id}
                        className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border"
                        style={{
                          borderColor: "var(--border-subtle)",
                          backgroundColor: "var(--bg-surface)",
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            onJumpToSkill(sk.id);
                            onClose();
                          }}
                          className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer group"
                          title={`Jump to ${sk.name} (${SKILL_LEVEL_LABELS[sk.level]})`}
                        >
                          <SkillRankEmblem level={sk.level} status={sk.status} size={15} />
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-medium truncate group-hover:underline" style={{ color: "var(--text-primary)" }}>
                              {sk.name}
                            </div>
                            <div className="text-[10px] truncate" style={{ color: "var(--text-muted)" }}>
                              {sk.domain} · {SKILL_LEVEL_SHORT[sk.level]}
                            </div>
                          </div>
                          <ChevronRight className="w-3 h-3 shrink-0" style={{ color: "var(--text-muted)" }} />
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleSkill(sk.id)}
                          className="p-1 rounded hover:text-[var(--danger)] cursor-pointer shrink-0"
                          style={{ color: "var(--text-muted)" }}
                          aria-label="Unlink skill"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {showSkillPicker && (
                  <div
                    className="rounded-xl border p-2.5 space-y-2"
                    style={{
                      borderColor: "var(--border-subtle)",
                      backgroundColor: "var(--bg-surface)",
                    }}
                  >
                    <div className="relative">
                      <Search className="w-3 h-3 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" style={{ color: "var(--text-muted)" }} />
                      <input
                        type="text"
                        value={skillSearch}
                        onChange={(e) => setSkillSearch(e.target.value)}
                        placeholder="Filter skills…"
                        className="w-full h-8 pl-7 pr-2.5 rounded-lg border text-xs focus:outline-none focus:border-[var(--accent)]"
                        style={{
                          borderColor: "var(--border-subtle)",
                          backgroundColor: "var(--bg-canvas)",
                          color: "var(--text-primary)",
                        }}
                      />
                    </div>
                    <div className="max-h-40 overflow-y-auto space-y-0.5">
                      {filteredSkills.map((sk) => {
                        const active = resource.skillIds.includes(sk.id);
                        return (
                          <button
                            key={sk.id}
                            type="button"
                            onClick={() => toggleSkill(sk.id)}
                            className="w-full text-left px-2 py-1.5 rounded-lg text-xs flex items-center justify-between gap-2 cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
                            style={{
                              backgroundColor: active ? "var(--accent-soft)" : "transparent",
                            }}
                          >
                            <span className="flex items-center gap-2 min-w-0">
                              <SkillRankEmblem level={sk.level} status={sk.status} size={14} />
                              <span
                                className="truncate font-medium"
                                style={{ color: active ? "var(--accent)" : "var(--text-primary)" }}
                              >
                                {sk.name}
                              </span>
                            </span>
                            {active && <Check className="w-3.5 h-3.5 shrink-0" style={{ color: "var(--accent)" }} />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </section>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
