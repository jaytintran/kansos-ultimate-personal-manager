import React from "react";
import {
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  FolderKanban,
  GraduationCap,
  Link2,
  Minus,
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
  onToggleChecklistItem,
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
        className="rounded-xl border border-dashed p-5 flex flex-col items-center justify-center text-center min-h-[250px] transition-colors"
        style={{
          borderColor: "var(--border-strong)",
          backgroundColor: "var(--bg-surface)",
        }}
      >
        <div
          className="text-xs font-medium tracking-wide uppercase mb-2 tabular-nums"
          style={{ color: "var(--text-muted)" }}
        >
          Slot {slotIndex} · Open
        </div>
        <p
          className="text-xs max-w-[200px] leading-relaxed mb-4"
          style={{ color: "var(--text-secondary)" }}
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
  const nextChecklistItems = resource.checklist
    .filter((c) => !c.completed)
    .slice(0, 2);
  const linkedSkills = resource.skillIds
    .map((id) => skillsById.get(id))
    .filter((s): s is LevelUpSkillNode => Boolean(s));

  const stalenessColor =
    staleness.state === "stale"
      ? "var(--danger)"
      : staleness.state === "quiet"
        ? "var(--warning)"
        : "var(--text-muted)";

  return (
    <article
      onClick={() => onSelect(resource.id)}
      className="rounded-xl border p-4 flex flex-col min-h-[250px] transition-all cursor-pointer"
      style={{
        backgroundColor: "var(--bg-surface)",
        borderColor: selected ? "var(--accent)" : "var(--border-subtle)",
        boxShadow: selected ? "var(--shadow-popover)" : "var(--shadow-card)",
      }}
    >
      {/* Quiet Top Kicker */}
      <div className="flex items-center justify-between gap-2 mb-2.5">
        <div
          className="flex items-center gap-1.5 text-[11px] min-w-0 truncate"
          style={{ color: "var(--text-muted)" }}
        >
          <span className="font-semibold tabular-nums" style={{ color: "var(--text-secondary)" }}>
            Slot {slotIndex}
          </span>
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1">
            <ResourceFormatIcon format={resource.format} className="w-3 h-3" />
            <span>{formatResourceKindLabel(resource.format)}</span>
          </span>
          <span aria-hidden="true">·</span>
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

        {/* Learn / Build segmented toggle */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleMode(resource);
          }}
          className="h-6 px-2 rounded-md border text-[11px] font-medium shrink-0 cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
          style={{
            borderColor:
              resource.mode === "build"
                ? "var(--evergreen)"
                : "var(--border-subtle)",
            color:
              resource.mode === "build"
                ? "var(--evergreen)"
                : "var(--text-secondary)",
            backgroundColor: "var(--bg-canvas)",
          }}
          title="Toggle Learn / Build mode"
        >
          {resource.mode === "build" ? "Build" : "Learn"}
        </button>
      </div>

      {/* Title & Source */}
      <h3
        className="text-[15px] font-semibold leading-snug line-clamp-2 mb-0.5"
        style={{ color: "var(--text-primary)" }}
      >
        {resource.title}
      </h3>
      {resource.platformOrAuthor && (
        <p
          className="text-xs truncate mb-3"
          style={{ color: "var(--text-muted)" }}
        >
          {resource.platformOrAuthor}
        </p>
      )}

      {/* Progress Bar + Manual Slider/Stepper if checklist empty */}
      <div className="mb-3" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between text-[11px] mb-1.5">
          <span style={{ color: "var(--text-secondary)" }}>
            {hasChecklist
              ? `${doneCount}/${resource.checklist.length} steps`
              : "Progress"}
          </span>
          <span
            className="font-semibold tabular-nums"
            style={{ color: "var(--text-primary)" }}
          >
            {resource.progressPercent}%
          </span>
        </div>
        <div
          className="h-1.5 w-full rounded-full overflow-hidden"
          style={{ backgroundColor: "var(--bg-surface-subtle)" }}
        >
          <div
            className="h-full rounded-full transition-all duration-200"
            style={{
              width: `${resource.progressPercent}%`,
              backgroundColor:
                resource.progressPercent >= 100
                  ? "var(--success)"
                  : "var(--accent)",
            }}
          />
        </div>
        {!hasChecklist && (
          <div className="flex items-center gap-2 mt-2">
            <button
              type="button"
              onClick={() =>
                onChangeManualProgress(
                  resource.id,
                  Math.max(0, resource.manualProgressPercent - 5),
                )
              }
              className="w-6 h-6 rounded border flex items-center justify-center cursor-pointer hover:bg-[var(--bg-surface-hover)] shrink-0"
              style={{
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
              aria-label="Decrease progress by 5%"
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
                onChangeManualProgress(resource.id, Number(e.target.value))
              }
              className="flex-1 h-1.5 accent-[var(--accent)] cursor-pointer"
              aria-label="Manual progress percent"
            />
            <button
              type="button"
              onClick={() =>
                onChangeManualProgress(
                  resource.id,
                  Math.min(100, resource.manualProgressPercent + 5),
                )
              }
              className="w-6 h-6 rounded border flex items-center justify-center cursor-pointer hover:bg-[var(--bg-surface-hover)] shrink-0"
              style={{
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
              aria-label="Increase progress by 5%"
            >
              <Plus className="w-3 h-3" />
            </button>
          </div>
        )}
      </div>

      {/* Next Step or Checklist Preview */}
      {hasChecklist && nextChecklistItems.length > 0 ? (
        <div className="space-y-1.5 mb-3" onClick={(e) => e.stopPropagation()}>
          {nextChecklistItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onToggleChecklistItem(resource.id, item.id)}
              className="w-full text-left flex items-start gap-2 text-xs py-0.5 cursor-pointer group"
              style={{ color: "var(--text-secondary)" }}
            >
              <span
                className="w-3.5 h-3.5 mt-0.5 rounded-[4px] border shrink-0 flex items-center justify-center group-hover:border-[var(--accent)]"
                style={{ borderColor: "var(--border-strong)" }}
              >
                {item.completed && <Check className="w-2.5 h-2.5" />}
              </span>
              <span className="line-clamp-1 group-hover:text-[var(--text-primary)]">
                {item.label}
              </span>
            </button>
          ))}
        </div>
      ) : resource.nextStep ? (
        <div
          className="text-xs mb-3 flex items-start gap-1.5 line-clamp-2"
          style={{ color: "var(--text-secondary)" }}
        >
          <ArrowRight
            className="w-3.5 h-3.5 mt-0.5 shrink-0"
            style={{ color: "var(--accent)" }}
          />
          <span>{resource.nextStep}</span>
        </div>
      ) : null}

      {/* Linked Skills (clean unboxed text links) */}
      {linkedSkills.length > 0 && (
        <div
          className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] mb-3"
          style={{ color: "var(--text-muted)" }}
          onClick={(e) => e.stopPropagation()}
        >
          {linkedSkills.map((sk, idx) => (
            <React.Fragment key={sk.id}>
              {idx > 0 && <span aria-hidden="true">·</span>}
              <button
                type="button"
                onClick={() => onJumpToSkill(sk.id)}
                className="hover:underline cursor-pointer truncate max-w-[140px]"
                style={{ color: "var(--accent)" }}
                title={`Jump to ${sk.name} in Skill Tree`}
              >
                {sk.name}
              </button>
            </React.Fragment>
          ))}
        </div>
      )}

      {/* Spacer */}
      <div className="mt-auto" />

      {/* Action Footer */}
      <div
        className="pt-3 border-t flex items-center justify-between gap-1.5"
        style={{ borderColor: "var(--border-subtle)" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onOpenLogSession(resource)}
            className="h-7 px-2.5 rounded-md text-xs font-medium cursor-pointer transition-opacity hover:opacity-90"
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
            className="h-7 w-7 rounded-md border flex items-center justify-center cursor-pointer hover:bg-[var(--bg-surface-hover)]"
            style={{
              borderColor: "var(--border-subtle)",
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
              className="h-7 w-7 rounded-md border flex items-center justify-center cursor-pointer hover:bg-[var(--bg-surface-hover)]"
              style={{
                borderColor: "var(--border-subtle)",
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
              className="h-7 w-7 rounded-md border flex items-center justify-center hover:bg-[var(--bg-surface-hover)]"
              style={{
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
              title="Open URL"
              aria-label="Open URL"
            >
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onComplete(resource.id)}
            className="h-7 w-7 rounded-md flex items-center justify-center cursor-pointer hover:bg-[var(--bg-surface-hover)]"
            style={{ color: "var(--success)" }}
            title="Mark completed"
            aria-label="Mark completed"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onMoveToBacklog(resource.id)}
            className="h-7 w-7 rounded-md flex items-center justify-center cursor-pointer hover:bg-[var(--bg-surface-hover)]"
            style={{ color: "var(--text-muted)" }}
            title="Move back to Backlog"
            aria-label="Move back to Backlog"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onRequestDrop(resource)}
            className="h-7 w-7 rounded-md flex items-center justify-center cursor-pointer hover:bg-[var(--bg-surface-hover)]"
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
