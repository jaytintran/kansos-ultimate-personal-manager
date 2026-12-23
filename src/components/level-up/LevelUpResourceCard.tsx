import React, { useRef, useState } from "react";
import {
  BookOpen,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  FolderKanban,
  GraduationCap,
  Link2,
  MonitorPlay,
  Plus,
  Target,
  Trash2,
  Undo2,
  BookMarked,
  Brain,
  ListTodo,
} from "lucide-react";
import type {
  LevelUpResource,
  LevelUpResourceLinkedRef,
  LevelUpSkillNode,
} from "../../types/levelUp";
import {
  formatResourceKindLabel,
  getResourceStaleness,
  stripHtmlPlain,
} from "../../lib/levelUpUtils";

export function ResourceFormatIcon({
  format,
  className = "w-3.5 h-3.5",
}: {
  format: string;
  className?: string;
}) {
  switch ((format || "").toLowerCase()) {
    case "course":
      return <GraduationCap className={className} />;
    case "article":
    case "docs":
      return <FileText className={className} />;
    case "video":
      return <MonitorPlay className={className} />;
    case "book":
      return <BookOpen className={className} />;
    case "project":
      return <FolderKanban className={className} />;
    default:
      return <Link2 className={className} />;
  }
}

export function LinkedRefIcon({
  kind,
  className = "w-3 h-3",
}: {
  kind: LevelUpResourceLinkedRef["kind"];
  className?: string;
}) {
  switch (kind) {
    case "library":
      return <BookMarked className={className} />;
    case "note":
      return <FileText className={className} />;
    case "ai-vault":
      return <Brain className={className} />;
    case "list":
      return <ListTodo className={className} />;
  }
}

// ============================================================================
// Slim Interactive Progress Bar (Shared between Cockpit Modal & Slot Cards)
// ============================================================================

export interface SlimProgressBarProps {
  percent: number;
  label?: string;
  checklistBadge?: string;
  manualMode: boolean;
  completed?: boolean;
  onChange?: (nextPercent: number) => void;
}

export const SlimProgressBar: React.FC<SlimProgressBarProps> = ({
  percent,
  label = "Progress",
  checklistBadge,
  manualMode,
  completed = false,
  onChange,
}) => {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);
  const [isDragging, setIsDragging] = useState(false);

  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  const isComplete = completed || clamped >= 100;
  const fillColor = isComplete ? "var(--evergreen)" : "var(--accent)";

  const computeFromClientX = (clientX: number): number => {
    const el = trackRef.current;
    if (!el) return clamped;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return clamped;
    const raw = ((clientX - rect.left) / rect.width) * 100;
    return Math.max(0, Math.min(100, Math.round(raw)));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!manualMode || !onChange) return;
    if (e.button !== 0 && e.pointerType === "mouse") return;
    e.preventDefault();
    e.stopPropagation();
    draggingRef.current = true;
    setIsDragging(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic capture failures
    }
    onChange(computeFromClientX(e.clientX));
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current || !manualMode || !onChange) return;
    e.stopPropagation();
    onChange(computeFromClientX(e.clientX));
  };

  const finishDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    e.stopPropagation();
    draggingRef.current = false;
    setIsDragging(false);
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!manualMode || !onChange) return;
    const step = e.shiftKey ? 10 : 5;
    if (e.key === "ArrowRight" || e.key === "ArrowUp") {
      e.preventDefault();
      onChange(Math.min(100, clamped + step));
    } else if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
      e.preventDefault();
      onChange(Math.max(0, clamped - step));
    } else if (e.key === "Home") {
      e.preventDefault();
      onChange(0);
    } else if (e.key === "End") {
      e.preventDefault();
      onChange(100);
    }
  };

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <span
          className="text-[11px] font-semibold tracking-wide"
          style={{ color: "var(--text-muted)" }}
        >
          {label}
        </span>
        <div className="flex items-center gap-1.5 shrink-0">
          {checklistBadge && (
            <span
              className="inline-flex items-center h-5 px-1.5 rounded-md border text-[10.5px] font-semibold tabular-nums leading-none"
              style={{
                borderColor: "var(--border-subtle)",
                backgroundColor: "var(--bg-canvas)",
                color: "var(--text-secondary)",
              }}
              title="Checklist items completed"
            >
              {checklistBadge}
            </span>
          )}
          <span
            className="inline-flex items-center h-5 px-1.5 rounded-md border text-[10.5px] font-semibold tabular-nums leading-none"
            style={{
              borderColor: isComplete
                ? "color-mix(in srgb, var(--evergreen) 35%, var(--border-subtle))"
                : "var(--border-subtle)",
              backgroundColor: isComplete
                ? "color-mix(in srgb, var(--evergreen) 12%, transparent)"
                : "var(--bg-canvas)",
              color: isComplete ? "var(--evergreen)" : "var(--text-primary)",
            }}
          >
            {clamped}%
          </span>
        </div>
      </div>

      <div
        ref={trackRef}
        role={manualMode ? "slider" : "progressbar"}
        tabIndex={manualMode ? 0 : undefined}
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={clamped}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        onLostPointerCapture={finishDrag}
        onKeyDown={handleKeyDown}
        className={`group/bar relative h-5 -my-1.5 flex items-center select-none focus:outline-none ${
          manualMode ? "cursor-ew-resize touch-none" : "cursor-default"
        }`}
      >
        <div
          className="relative w-full h-1.5 rounded-full overflow-hidden"
          style={{ backgroundColor: "var(--bg-surface-subtle)" }}
        >
          <div
            className="h-full rounded-full"
            style={{
              width: `${clamped}%`,
              backgroundColor: fillColor,
              transition: isDragging ? "none" : "width 140ms ease-out",
            }}
          />
        </div>

        {manualMode && onChange && (
          <span
            aria-hidden="true"
            className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full border-2 pointer-events-none transition-transform duration-100 ${
              isDragging
                ? "scale-115"
                : "scale-95 group-hover/bar:scale-110 group-focus-visible/bar:scale-115"
            }`}
            style={{
              left: `${clamped}%`,
              backgroundColor: "var(--bg-elevated)",
              borderColor: fillColor,
              boxShadow: "0 1px 3px rgba(0, 0, 0, 0.18)",
            }}
          />
        )}
      </div>
    </div>
  );
};

interface ActiveSlotCardProps {
  slotIndex: number;
  resource: LevelUpResource | null;
  skillsById: Map<string, LevelUpSkillNode>;
  quietDays: number;
  staleDays: number;
  selected: boolean;
  onSelect: (resourceId: string) => void;
  onAddIntoSlot: (slotIndex: number) => void;
  onToggleMode: (resource: LevelUpResource) => void;
  onOpenLogSession: (resource: LevelUpResource) => void;
  onToggleChecklistItem: (resourceId: string, itemId: string) => void;
  onChangeManualProgress: (resourceId: string, nextValue: number) => void;
  onSendToFocus: (resource: LevelUpResource) => void;
  onComplete: (resourceId: string) => void;
  onMoveToBacklog: (resourceId: string) => void;
  onRequestDrop: (resource: LevelUpResource) => void;
  onJumpToSkill: (skillId: string) => void;
  onOpenLinkedRef: (ref: LevelUpResourceLinkedRef) => void;
}

export const ActiveSlotCard: React.FC<ActiveSlotCardProps> = ({
  slotIndex,
  resource,
  skillsById,
  quietDays,
  staleDays,
  selected,
  onSelect,
  onAddIntoSlot,
  onToggleMode,
  onOpenLogSession,
  onChangeManualProgress,
  onSendToFocus,
  onComplete,
  onMoveToBacklog,
  onRequestDrop,
  onJumpToSkill,
  onOpenLinkedRef,
}) => {
  if (!resource) {
    return (
      <div
        className="rounded-2xl border border-dashed p-5 flex flex-col items-center justify-center text-center min-h-[200px] transition-colors"
        style={{
          borderColor: "var(--border-strong)",
          backgroundColor: "color-mix(in srgb, var(--bg-surface) 72%, transparent)",
        }}
      >
        <span
          className="inline-flex items-center justify-center w-8 h-8 rounded-lg border text-[11px] font-semibold tabular-nums mb-3"
          style={{
            borderColor: "var(--border-subtle)",
            backgroundColor: "var(--bg-canvas)",
            color: "var(--text-muted)",
          }}
        >
          {String(slotIndex).padStart(2, "0")}
        </span>
        <div
          className="text-xs font-semibold mb-1"
          style={{ color: "var(--text-secondary)" }}
        >
          Open Slot
        </div>
        <p
          className="text-[11.5px] max-w-[210px] leading-relaxed mb-4"
          style={{ color: "var(--text-muted)" }}
        >
          Intentional breathing room. Pull one resource from the backlog when ready.
        </p>
        <button
          type="button"
          onClick={() => onAddIntoSlot(slotIndex)}
          className="h-8 px-3.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
          style={{
            borderColor: "var(--border-strong)",
            color: "var(--text-primary)",
            backgroundColor: "var(--bg-canvas)",
          }}
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add to Slot {slotIndex}</span>
        </button>
      </div>
    );
  }

  const staleness = getResourceStaleness(resource, quietDays, staleDays);
  const hasChecklist = resource.checklist.length > 0;
  const doneCount = resource.checklist.filter((c) => c.completed).length;
  const linkedSkills = resource.skillIds
    .map((id) => skillsById.get(id))
    .filter((s): s is LevelUpSkillNode => Boolean(s));
  const visibleSkills = linkedSkills.slice(0, 3);
  const extraSkills = linkedSkills.slice(3);
  const hasContent = Boolean(
    stripHtmlPlain(resource.description).trim() ||
      stripHtmlPlain(resource.nextStep).trim(),
  );

  const stalenessColor =
    staleness.state === "stale"
      ? "var(--danger)"
      : staleness.state === "quiet"
        ? "var(--warning)"
        : "var(--text-muted)";

  return (
    <article
      onClick={() => onSelect(resource.id)}
      className="group/card rounded-2xl border p-4 sm:p-[18px] flex flex-col min-h-[200px] transition-all cursor-pointer hover:border-[var(--border-strong)]"
      style={{
        backgroundColor: "var(--bg-surface)",
        borderColor: selected ? "var(--accent)" : "var(--border-subtle)",
        boxShadow: selected ? "var(--shadow-popover)" : "var(--shadow-card)",
      }}
    >
      {/* Top Meta Row */}
      <div className="flex items-center justify-between gap-2 mb-3">
        <div
          className="flex items-center gap-2 text-[11px] min-w-0"
          style={{ color: "var(--text-muted)" }}
        >
          <span
            className="inline-flex items-center justify-center h-5 px-1.5 rounded-md border text-[10.5px] font-semibold tabular-nums shrink-0"
            style={{
              borderColor: "var(--border-subtle)",
              backgroundColor: "var(--bg-canvas)",
              color: "var(--text-secondary)",
            }}
          >
            {String(slotIndex).padStart(2, "0")}
          </span>
          <span className="inline-flex items-center gap-1 min-w-0 truncate">
            <ResourceFormatIcon format={resource.format} className="w-3 h-3 shrink-0" />
            <span className="truncate">{formatResourceKindLabel(resource.format)}</span>
          </span>
          <span aria-hidden="true" style={{ color: "var(--border-strong)" }}>
            ·
          </span>
          <span
            className="inline-flex items-center gap-1 shrink-0"
            style={{ color: stalenessColor }}
            title={
              staleness.state === "stale"
                ? `No session for ${staleness.daysSince} days (stale threshold: ${staleDays}d)`
                : staleness.state === "quiet"
                  ? `Quiet for ${staleness.daysSince} days (quiet threshold: ${quietDays}d)`
                  : "Recently active"
            }
          >
            <Clock className="w-3 h-3" />
            <span>{staleness.label}</span>
          </span>
        </div>

        {/* Content indicator + Learn / Build toggle */}
        <div className="flex items-center gap-1.5 shrink-0">
          {hasContent && (
            <span
              className="inline-flex items-center justify-center h-6 w-6 rounded-md border"
              style={{
                borderColor: "var(--border-subtle)",
                backgroundColor: "var(--bg-canvas)",
                color: "var(--text-muted)",
              }}
              title="Has notes or next step"
              aria-label="Has notes or next step"
            >
              <FileText className="w-3 h-3" />
            </span>
          )}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleMode(resource);
            }}
            className="h-6 px-2 rounded-md border text-[10.5px] font-semibold tracking-wide shrink-0 cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
            style={{
              borderColor:
                resource.mode === "build"
                  ? "color-mix(in srgb, var(--evergreen) 40%, var(--border-subtle))"
                  : "var(--border-subtle)",
              color:
                resource.mode === "build"
                  ? "var(--evergreen)"
                  : "var(--text-secondary)",
              backgroundColor:
                resource.mode === "build"
                  ? "color-mix(in srgb, var(--evergreen) 10%, transparent)"
                  : "var(--bg-canvas)",
            }}
            title="Toggle Learn / Build mode"
          >
            {resource.mode === "build" ? "Build" : "Learn"}
          </button>
        </div>
      </div>

      {/* Title & Source */}
      <div className="mb-3">
        <h3
          className="text-[15.5px] font-semibold leading-snug tracking-[-0.01em] line-clamp-2"
          style={{ color: "var(--text-primary)" }}
        >
          {resource.title}
        </h3>
        {resource.platformOrAuthor && (
          <p
            className="text-xs truncate mt-0.5"
            style={{ color: "var(--text-muted)" }}
          >
            {resource.platformOrAuthor}
          </p>
        )}
      </div>

      {/* Linked Skills (single row, max 3 visible + overflow count) */}
      {linkedSkills.length > 0 && (
        <div
          className="flex items-center gap-x-2 text-[11px] mb-3 min-w-0 overflow-hidden whitespace-nowrap"
          style={{ color: "var(--text-muted)" }}
          onClick={(e) => e.stopPropagation()}
        >
          {visibleSkills.map((sk, idx) => (
            <React.Fragment key={sk.id}>
              {idx > 0 && (
                <span aria-hidden="true" className="shrink-0">
                  ·
                </span>
              )}
              <button
                type="button"
                onClick={() => onJumpToSkill(sk.id)}
                className="hover:underline cursor-pointer truncate min-w-0 font-medium"
                style={{ color: "var(--accent)" }}
                title={`Jump to ${sk.name} in Skill Tree`}
              >
                {sk.name}
              </button>
            </React.Fragment>
          ))}
          {extraSkills.length > 0 && (
            <span
              className="shrink-0 font-medium tabular-nums"
              style={{ color: "var(--text-muted)" }}
              title={extraSkills.map((s) => s.name).join(", ")}
            >
              ... +{extraSkills.length} {extraSkills.length === 1 ? "Skill" : "Skills"}
            </span>
          )}
        </div>
      )}

      {/* Spacer keeps progress bar + action row aligned across cards */}
      <div className="mt-auto" />

      {/* Simplified one-row slim progress bar right above the actions row */}
      <div className="mb-3.5 pt-1" onClick={(e) => e.stopPropagation()}>
        <SlimProgressBar
          percent={resource.progressPercent}
          label="Progress"
          checklistBadge={hasChecklist ? `${doneCount}/${resource.checklist.length}` : undefined}
          manualMode={!hasChecklist}
          completed={resource.status === "completed"}
          onChange={
            !hasChecklist
              ? (nextVal) => onChangeManualProgress(resource.id, nextVal)
              : undefined
          }
        />
      </div>

      {/* Action Footer */}
      <div
        className="pt-3 border-t flex items-center justify-between gap-2"
        style={{ borderColor: "var(--border-subtle)" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onOpenLogSession(resource)}
            className="h-8 px-3 rounded-lg text-xs font-medium cursor-pointer transition-opacity hover:opacity-90 shrink-0"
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
            className="h-8 w-8 rounded-lg border flex items-center justify-center cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
            style={{
              borderColor: "var(--border-subtle)",
              backgroundColor: "var(--bg-canvas)",
              color: "var(--text-secondary)",
            }}
            title="Send next step to Focus"
            aria-label="Send next step to Focus"
          >
            <Target className="w-3.5 h-3.5" />
          </button>
          {resource.linkedRef && (
            <button
              type="button"
              onClick={() => onOpenLinkedRef(resource.linkedRef!)}
              className="h-8 w-8 rounded-lg border flex items-center justify-center cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
              style={{
                borderColor: "var(--border-subtle)",
                backgroundColor: "var(--bg-canvas)",
                color: "var(--text-secondary)",
              }}
              title={`Open linked ${resource.linkedRef.kind}`}
              aria-label={`Open linked ${resource.linkedRef.kind}`}
            >
              <LinkedRefIcon kind={resource.linkedRef.kind} className="w-3.5 h-3.5" />
            </button>
          )}
          {resource.url && (
            <a
              href={resource.url}
              target="_blank"
              rel="noopener noreferrer"
              className="h-8 w-8 rounded-lg border flex items-center justify-center transition-colors hover:bg-[var(--bg-surface-hover)]"
              style={{
                borderColor: "var(--border-subtle)",
                backgroundColor: "var(--bg-canvas)",
                color: "var(--text-secondary)",
              }}
              title="Open URL"
              aria-label="Open URL"
            >
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
        </div>

        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => onComplete(resource.id)}
            className="h-7 w-7 rounded-md flex items-center justify-center cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
            style={{ color: "var(--evergreen)" }}
            title="Mark completed"
            aria-label="Mark completed"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onMoveToBacklog(resource.id)}
            className="h-7 w-7 rounded-md flex items-center justify-center cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
            style={{ color: "var(--text-muted)" }}
            title="Move back to Backlog"
            aria-label="Move back to Backlog"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onRequestDrop(resource)}
            className="h-7 w-7 rounded-md flex items-center justify-center cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)] hover:text-[var(--danger)]"
            style={{ color: "var(--text-muted)" }}
            title="Drop resource"
            aria-label="Drop resource"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </article>
  );
};

interface BacklogRowProps {
  resource: LevelUpResource;
  skillsById: Map<string, LevelUpSkillNode>;
  selected: boolean;
  muted?: boolean;
  onSelect: (id: string) => void;
  onActivate: (resource: LevelUpResource) => void;
  onRequestDrop: (resource: LevelUpResource) => void;
  onJumpToSkill: (skillId: string) => void;
  assignableFamilies?: string[];
  onAssignFamily?: (resourceId: string, family: string) => void;
}

export const BacklogResourceRow: React.FC<BacklogRowProps> = ({
  resource,
  skillsById,
  selected,
  muted = false,
  onSelect,
  onActivate,
  onRequestDrop,
  onJumpToSkill,
  assignableFamilies,
  onAssignFamily,
}) => {
  const linkedSkills = resource.skillIds
    .map((id) => skillsById.get(id))
    .filter((s): s is LevelUpSkillNode => Boolean(s));

  return (
    <div
      onClick={() => onSelect(resource.id)}
      className="group flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-3.5 py-2.5 border-b last:border-b-0 cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
      style={{
        borderColor: "var(--border-subtle)",
        backgroundColor: selected ? "var(--bg-surface-subtle)" : "transparent",
        opacity: muted ? 0.72 : 1,
      }}
    >
      <div className="min-w-0 flex-1 space-y-0.5">
        <div className="flex items-center gap-2 min-w-0">
          <span style={{ color: "var(--text-muted)" }} className="shrink-0">
            <ResourceFormatIcon format={resource.format} className="w-3.5 h-3.5" />
          </span>
          <span
            className="text-sm font-medium truncate"
            style={{ color: "var(--text-primary)" }}
          >
            {resource.title}
          </span>
          {resource.progressPercent > 0 && (
            <span
              className="text-[11px] tabular-nums shrink-0"
              style={{ color: "var(--text-muted)" }}
            >
              {resource.progressPercent}%
            </span>
          )}
        </div>

        <div
          className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] pl-5"
          style={{ color: "var(--text-muted)" }}
        >
          <span>{formatResourceKindLabel(resource.format)}</span>
          {resource.platformOrAuthor && (
            <>
              <span aria-hidden="true">·</span>
              <span>{resource.platformOrAuthor}</span>
            </>
          )}
          <span aria-hidden="true">·</span>
          <span>{resource.mode === "build" ? "Build" : "Learn"}</span>
          {linkedSkills.length > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                {linkedSkills.map((sk, idx) => (
                  <React.Fragment key={sk.id}>
                    {idx > 0 && <span aria-hidden="true">/</span>}
                    <button
                      type="button"
                      onClick={() => onJumpToSkill(sk.id)}
                      className="hover:underline cursor-pointer"
                      style={{ color: "var(--accent)" }}
                    >
                      {sk.name}
                    </button>
                  </React.Fragment>
                ))}
              </span>
            </>
          )}
        </div>

        {muted && resource.reason && (
          <p
            className="text-[11px] italic pl-5 line-clamp-1"
            style={{ color: "var(--text-muted)" }}
          >
            Trigger: {resource.reason}
          </p>
        )}
      </div>

      <div
        className="flex items-center gap-1.5 pl-5 sm:pl-0 shrink-0"
        onClick={(e) => e.stopPropagation()}
      >
        {assignableFamilies && assignableFamilies.length > 0 && onAssignFamily && (
          <select
            value=""
            onChange={(e) => {
              if (!e.target.value) return;
              onAssignFamily(resource.id, e.target.value);
            }}
            className="h-7 px-2 rounded-md border text-xs bg-transparent focus:outline-none cursor-pointer"
            style={{
              borderColor: "var(--border-subtle)",
              backgroundColor: "var(--bg-surface)",
              color: "var(--text-secondary)",
            }}
            aria-label={`Assign ${resource.title} to a family`}
          >
            <option value="">Assign family…</option>
            {assignableFamilies.map((fam) => (
              <option key={fam} value={fam}>
                {fam}
              </option>
            ))}
          </select>
        )}
        <button
          type="button"
          onClick={() => onActivate(resource)}
          className="h-7 px-2.5 rounded-md border text-xs font-medium cursor-pointer transition-colors hover:bg-[var(--bg-canvas)]"
          style={{
            borderColor: "var(--border-strong)",
            color: "var(--text-primary)",
            backgroundColor: "var(--bg-surface)",
          }}
        >
          Activate
        </button>
        <button
          type="button"
          onClick={() => onRequestDrop(resource)}
          className="h-7 w-7 rounded-md flex items-center justify-center cursor-pointer opacity-70 hover:opacity-100 hover:bg-[var(--bg-canvas)]"
          style={{ color: "var(--text-muted)" }}
          title="Drop resource"
          aria-label="Drop resource"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
