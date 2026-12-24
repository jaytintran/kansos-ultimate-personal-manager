import React, { memo, useMemo, useState } from "react";
import {
  ArrowRight,
  ArrowUpDown,
  GripVertical,
  Plus,
  Search,
  Star,
  Trash2,
  X,
} from "lucide-react";
import type {
  BioSkillGroup,
  BioSkillToken,
  BioSkillTrack,
} from "../../../types/dossier";
import {
  SkillUsagePopover,
  type SkillResumeUsageEntry,
} from "./skillsUsageIndex";
import type { SkillsDragItem, SkillsDropTarget } from "./useSkillsDnd";

interface SkillChipItemProps {
  groupId: string;
  token: BioSkillToken;
  usageEntries: SkillResumeUsageEntry[] | undefined;
  isDraggingThis: boolean;
  insertPos: "before" | "after" | null;
  onRenameCommit: (groupId: string, skillId: string, nextName: string) => void;
  onRemove: (groupId: string, skillId: string) => void;
  onOpenResume: (resumeId: string) => void;
  registerChipRef: (groupId: string, skillId: string, el: HTMLElement | null) => void;
  onGripPointerDown: (item: SkillsDragItem, e: React.PointerEvent) => void;
  onTouchLongPress: (item: SkillsDragItem, e: React.PointerEvent) => void;
}

/**
 * Isolated memoized skill chip:
 * - Rename edits live strictly in local draft state and commit ONLY on Enter / blur
 * - Escape cancels cleanly without touching Bio or resumes
 */
const SkillChipItem = memo<SkillChipItemProps>(
  ({
    groupId,
    token,
    usageEntries,
    isDraggingThis,
    insertPos,
    onRenameCommit,
    onRemove,
    onOpenResume,
    registerChipRef,
    onGripPointerDown,
    onTouchLongPress,
  }) => {
    const [editing, setEditing] = useState(false);
    const [draft, setDraft] = useState(token.name);

    const commit = () => {
      const clean = draft.trim();
      setEditing(false);
      if (clean && clean !== token.name) {
        onRenameCommit(groupId, token.id, clean);
      } else {
        setDraft(token.name);
      }
    };

    const dragMeta: SkillsDragItem = {
      kind: "skill",
      skillId: token.id,
      sourceGroupId: groupId,
      label: token.name || "Untitled Skill",
    };

    return (
      <div
        ref={(el) => registerChipRef(groupId, token.id, el)}
        onPointerDown={(e) => {
          if (editing) return;
          onTouchLongPress(dragMeta, e);
        }}
        className="group relative inline-flex items-center gap-1 pl-1 pr-1.5 h-8 rounded-lg border transition-colors"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: editing ? "var(--accent)" : "var(--border-subtle)",
          opacity: isDraggingThis ? 0.35 : 1,
        }}
      >
        {insertPos && (
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute top-0.5 bottom-0.5 w-[2px] rounded-full z-20 ${
              insertPos === "before" ? "-left-[5px]" : "-right-[5px]"
            }`}
            style={{ backgroundColor: "var(--accent)" }}
          />
        )}

        <span
          onPointerDown={(e) => onGripPointerDown(dragMeta, e)}
          className="p-0.5 rounded cursor-grab active:cursor-grabbing opacity-35 group-hover:opacity-90 shrink-0 touch-none"
          style={{ color: "var(--text-muted)" }}
          title="Drag to reorder or drop onto a group in the left pane"
        >
          <GripVertical className="w-3 h-3" />
        </span>

        {editing ? (
          <input
            type="text"
            autoFocus
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                commit();
              } else if (e.key === "Escape") {
                setDraft(token.name);
                setEditing(false);
              }
            }}
            size={Math.max(3, draft.length)}
            className="bg-transparent text-xs font-medium focus:outline-none max-w-[200px]"
            style={{ color: "var(--text-primary)" }}
          />
        ) : (
          <button
            type="button"
            onClick={() => {
              setDraft(token.name);
              setEditing(true);
            }}
            className="text-xs font-medium whitespace-nowrap cursor-text text-left px-0.5"
            style={{ color: "var(--text-primary)" }}
            title="Click to rename (Enter/blur to save)"
          >
            {token.name || "Untitled"}
          </button>
        )}

        <SkillUsagePopover
          entries={usageEntries}
          onOpenResume={onOpenResume}
          compact
        />

        <button
          type="button"
          onClick={() => onRemove(groupId, token.id)}
          className="p-0.5 rounded opacity-40 hover:opacity-100 hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0 transition-opacity"
          style={{ color: "var(--text-muted)" }}
          aria-label={`Remove ${token.name}`}
          title="Remove skill"
        >
          <X className="w-3 h-3" />
        </button>
      </div>
    );
  },
);
SkillChipItem.displayName = "SkillChipItem";

interface GroupTitleDraftProps {
  groupId: string;
  initialTitle: string;
  onCommit: (groupId: string, nextTitle: string) => void;
  className?: string;
}

const GroupTitleDraft = memo<GroupTitleDraftProps>(
  ({ groupId, initialTitle, onCommit, className = "" }) => {
    const [editing, setEditing] = useState(false);
    const [draft, setDraft] = useState(initialTitle);

    const commit = () => {
      const clean = draft.trim();
      setEditing(false);
      if (clean && clean !== initialTitle) {
        onCommit(groupId, clean);
      } else {
        setDraft(initialTitle);
      }
    };

    if (editing) {
      return (
        <input
          type="text"
          autoFocus
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              commit();
            } else if (e.key === "Escape") {
              setDraft(initialTitle);
              setEditing(false);
            }
          }}
          className={`px-2 py-0.5 rounded-md border bg-transparent focus:outline-none min-w-[140px] max-w-[360px] ${className}`}
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--accent)",
            color: "var(--text-primary)",
          }}
        />
      );
    }

    return (
      <button
        type="button"
        onClick={() => {
          setDraft(initialTitle);
          setEditing(true);
        }}
        className={`text-left truncate cursor-text rounded hover:bg-[var(--bg-surface-hover)] px-1 -mx-1 transition-colors ${className}`}
        style={{ color: "var(--text-primary)" }}
        title="Click to rename group (Enter/blur to save)"
      >
        {initialTitle || "Untitled Group"}
      </button>
    );
  },
);
GroupTitleDraft.displayName = "GroupTitleDraft";

interface QuickAddSkillBarProps {
  groupId: string;
  placeholder?: string;
  compact?: boolean;
  onAddSkills: (groupId: string, rawText: string) => void;
}

const QuickAddSkillBar = memo<QuickAddSkillBarProps>(
  ({ groupId, placeholder = "Add skills (comma-separated) + Enter...", compact = false, onAddSkills }) => {
    const [draft, setDraft] = useState("");

    const submit = (e: React.FormEvent) => {
      e.preventDefault();
      if (!draft.trim()) return;
      onAddSkills(groupId, draft);
      setDraft("");
    };

    return (
      <form onSubmit={submit} className="flex items-center gap-2">
        <div
          className={`flex-1 min-w-0 flex items-center gap-2 px-2.5 rounded-lg border ${
            compact ? "h-8" : "h-9"
          }`}
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <Plus
            className="w-3.5 h-3.5 shrink-0"
            style={{ color: "var(--text-muted)" }}
          />
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={placeholder}
            className="w-full min-w-0 bg-transparent text-xs focus:outline-none"
            style={{ color: "var(--text-primary)" }}
          />
        </div>
        <button
          type="submit"
          disabled={!draft.trim()}
          className={`${
            compact ? "h-8 px-3" : "h-9 px-4"
          } rounded-lg text-xs font-medium cursor-pointer shrink-0 whitespace-nowrap disabled:opacity-45`}
          style={{
            backgroundColor: "var(--accent)",
            color: "var(--accent-fg)",
          }}
        >
          Add
        </button>
      </form>
    );
  },
);
QuickAddSkillBar.displayName = "QuickAddSkillBar";

interface SkillsDetailCanvasProps {
  tracks: BioSkillTrack[];
  trackLabelById: Map<string, string>;
  activeTrackLabel: string;
  visibleGroups: BioSkillGroup[];
  selectedGroup: BioSkillGroup | null;
  onSelectGroup: (groupId: string) => void;
  usageBySkillId: Map<string, SkillResumeUsageEntry[]>;
  usageByGroupId: Map<string, SkillResumeUsageEntry[]>;
  globalFilterQuery: string;
  onRenameGroup: (groupId: string, nextTitle: string) => void;
  onAssignGroupTrack: (groupId: string, nextTrackId: string | undefined) => void;
  onTogglePinGroup: (groupId: string) => void;
  onDeleteGroup: (groupId: string) => void;
  onSortGroupSkills: (groupId: string, mode: "az" | "used") => void;
  onAddSkills: (groupId: string, rawText: string) => void;
  onRenameSkill: (groupId: string, skillId: string, nextName: string) => void;
  onRemoveSkill: (groupId: string, skillId: string) => void;
  onOpenResume: (resumeId: string) => void;
  onOpenPresetMenu: () => void;
  onOpenLevelUpImport: () => void;
  activeDrag: SkillsDragItem | null;
  dropTarget: SkillsDropTarget | null;
  registerGroupOverviewRef: (groupId: string, el: HTMLElement | null) => void;
  registerSkillChipRef: (groupId: string, skillId: string, el: HTMLElement | null) => void;
  startGripPointerDown: (item: SkillsDragItem, e: React.PointerEvent) => void;
  startTouchLongPress: (item: SkillsDragItem, e: React.PointerEvent) => void;
}

export const SkillsDetailCanvas = memo<SkillsDetailCanvasProps>(
  ({
    tracks,
    trackLabelById,
    activeTrackLabel,
    visibleGroups,
    selectedGroup,
    onSelectGroup,
    usageBySkillId,
    usageByGroupId,
    globalFilterQuery,
    onRenameGroup,
    onAssignGroupTrack,
    onTogglePinGroup,
    onDeleteGroup,
    onSortGroupSkills,
    onAddSkills,
    onRenameSkill,
    onRemoveSkill,
    onOpenResume,
    onOpenPresetMenu,
    onOpenLevelUpImport,
    activeDrag,
    dropTarget,
    registerGroupOverviewRef,
    registerSkillChipRef,
    startGripPointerDown,
    startTouchLongPress,
  }) => {
    const [inGroupQuery, setInGroupQuery] = useState("");
    const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

    const activeQuery = (inGroupQuery || globalFilterQuery).trim().toLowerCase();

    const focusedSkills = useMemo(() => {
      if (!selectedGroup) return [];
      if (!activeQuery) return selectedGroup.skills;
      const matchesGroupName = selectedGroup.category
        .toLowerCase()
        .includes(activeQuery);
      if (matchesGroupName && !inGroupQuery.trim()) return selectedGroup.skills;
      return selectedGroup.skills.filter((s) =>
        s.name.toLowerCase().includes(activeQuery),
      );
    }, [selectedGroup, activeQuery, inGroupQuery]);

    // Empty state when no groups match active track / workspace is fresh
    if (!selectedGroup && visibleGroups.length === 0) {
      return (
        <main className="flex-1 min-w-0 min-h-0 flex flex-col items-center justify-center p-8 text-center">
          <div className="max-w-sm space-y-3">
            <h3
              className="text-sm font-semibold"
              style={{ color: "var(--text-primary)" }}
            >
              No skill groups in {activeTrackLabel}
            </h3>
            <p className="text-xs leading-relaxed" style={{ color: "var(--text-muted)" }}>
              Create a new group in the left directory, load a ready-made career
              preset, or import directly from your Level-Up Skill Tree.
            </p>
            <div className="flex items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={onOpenPresetMenu}
                className="h-8 px-3.5 rounded-lg text-xs font-medium cursor-pointer whitespace-nowrap"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-fg)",
                }}
              >
                Load Preset
              </button>
              <button
                type="button"
                onClick={onOpenLevelUpImport}
                className="h-8 px-3.5 rounded-lg border text-xs font-medium cursor-pointer hover:bg-[var(--bg-surface-hover)] whitespace-nowrap"
                style={{
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              >
                Import Level-Up
              </button>
            </div>
          </div>
        </main>
      );
    }

    // ------------------------------------------------------------------
    // Mode A: Single Group Focus View (zero nested scrollboxes)
    // ------------------------------------------------------------------
    if (selectedGroup) {
      const groupUsage = usageByGroupId.get(selectedGroup.id);
      const usedInGroupCount = selectedGroup.skills.reduce(
        (acc, sk) => acc + ((usageBySkillId.get(sk.id)?.length ?? 0) > 0 ? 1 : 0),
        0,
      );
      const trackLabel = selectedGroup.trackId
        ? trackLabelById.get(selectedGroup.trackId) ?? "Unassigned"
        : "Unassigned";
      const isConfirmingDelete = confirmDeleteId === selectedGroup.id;

      return (
        <main className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden">
          {/* Group Header */}
          <div
            className="shrink-0 px-5 sm:px-6 pt-4 pb-3 border-b space-y-3"
            style={{
              borderColor: "var(--border-subtle)",
              backgroundColor: "var(--bg-canvas)",
            }}
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center gap-2 min-w-0">
                  <GroupTitleDraft
                    key={selectedGroup.id}
                    groupId={selectedGroup.id}
                    initialTitle={selectedGroup.category}
                    onCommit={onRenameGroup}
                    className="text-base font-semibold tracking-tight"
                  />
                  <SkillUsagePopover
                    entries={groupUsage}
                    onOpenResume={onOpenResume}
                  />
                </div>
                <div
                  className="flex flex-wrap items-center gap-1.5 text-xs tabular-nums"
                  style={{ color: "var(--text-muted)" }}
                >
                  <span>
                    {selectedGroup.skills.length}{" "}
                    {selectedGroup.skills.length === 1 ? "skill" : "skills"}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{usedInGroupCount} used in resumes</span>
                  <span aria-hidden="true">·</span>
                  <span>{trackLabel}</span>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <select
                  value={selectedGroup.trackId ?? ""}
                  onChange={(e) =>
                    onAssignGroupTrack(
                      selectedGroup.id,
                      e.target.value.trim() || undefined,
                    )
                  }
                  aria-label="Assign role track"
                  className="h-7 px-2 rounded-lg border text-xs bg-transparent focus:outline-none cursor-pointer max-w-[160px]"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-secondary)",
                  }}
                >
                  <option value="">Unassigned</option>
                  {tracks.map((tr) => (
                    <option key={tr.id} value={tr.id}>
                      {tr.label}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={() => onTogglePinGroup(selectedGroup.id)}
                  className="h-7 w-7 rounded-lg border inline-flex items-center justify-center cursor-pointer hover:bg-[var(--bg-surface-hover)] transition-colors"
                  style={{
                    backgroundColor: selectedGroup.pinned
                      ? "var(--accent-soft)"
                      : "var(--bg-surface)",
                    borderColor: selectedGroup.pinned
                      ? "var(--accent)"
                      : "var(--border-subtle)",
                    color: selectedGroup.pinned
                      ? "var(--accent)"
                      : "var(--text-muted)",
                  }}
                  title={selectedGroup.pinned ? "Unstar group" : "Star group"}
                >
                  <Star
                    className={`w-3.5 h-3.5 ${
                      selectedGroup.pinned ? "fill-current" : ""
                    }`}
                  />
                </button>

                {isConfirmingDelete ? (
                  <div
                    className="h-7 px-2 rounded-lg border inline-flex items-center gap-1.5 text-xs"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--danger)",
                    }}
                  >
                    <span style={{ color: "var(--danger)" }}>Delete?</span>
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmDeleteId(null);
                        onDeleteGroup(selectedGroup.id);
                      }}
                      className="px-1.5 py-0.5 rounded text-[11px] font-medium cursor-pointer"
                      style={{ backgroundColor: "var(--danger)", color: "#fff" }}
                    >
                      Yes
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="text-[11px] cursor-pointer"
                      style={{ color: "var(--text-muted)" }}
                    >
                      No
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(selectedGroup.id)}
                    className="h-7 w-7 rounded-lg border inline-flex items-center justify-center cursor-pointer hover:bg-[var(--bg-surface-hover)] transition-colors"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-muted)",
                    }}
                    title="Delete group"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            <QuickAddSkillBar
              groupId={selectedGroup.id}
              onAddSkills={onAddSkills}
            />
          </div>

          {/* Skills Body */}
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 sm:px-6 py-4 space-y-4">
            {/* Search & Sort strip */}
            {selectedGroup.skills.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div
                  className="w-full sm:w-64 h-8 px-2.5 rounded-lg border flex items-center gap-2"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <Search
                    className="w-3.5 h-3.5 shrink-0"
                    style={{ color: "var(--text-muted)" }}
                  />
                  <input
                    type="text"
                    value={inGroupQuery}
                    onChange={(e) => setInGroupQuery(e.target.value)}
                    placeholder="Filter skills in group..."
                    className="w-full min-w-0 bg-transparent text-xs focus:outline-none"
                    style={{ color: "var(--text-primary)" }}
                  />
                  {inGroupQuery && (
                    <button
                      type="button"
                      onClick={() => setInGroupQuery("")}
                      className="cursor-pointer shrink-0"
                      style={{ color: "var(--text-muted)" }}
                      aria-label="Clear group filter"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  <label className="relative inline-flex items-center">
                    <ArrowUpDown
                      className="w-3 h-3 absolute left-2 pointer-events-none"
                      style={{ color: "var(--text-muted)" }}
                    />
                    <select
                      value=""
                      onChange={(e) => {
                        const mode = e.target.value as "az" | "used";
                        if (mode) onSortGroupSkills(selectedGroup.id, mode);
                      }}
                      aria-label="Sort skills in group"
                      className="h-8 pl-6 pr-2.5 rounded-lg border text-xs font-medium bg-transparent focus:outline-none cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-secondary)",
                      }}
                    >
                      <option value="" disabled>
                        Sort...
                      </option>
                      <option value="az">Sort A–Z</option>
                      <option value="used">Most used in resumes</option>
                    </select>
                  </label>
                </div>
              </div>
            )}

            {focusedSkills.length === 0 ? (
              <div
                className="py-12 px-4 text-center text-xs rounded-lg border border-dashed"
                style={{
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-muted)",
                }}
              >
                {selectedGroup.skills.length === 0
                  ? "No skills in this group yet — add comma-separated skills above."
                  : "No skills match your filter."}
              </div>
            ) : (
              <>
                <div className="flex flex-wrap content-start gap-2">
                  {focusedSkills.map((tok) => {
                    const isDraggingThis =
                      activeDrag?.kind === "skill" &&
                      activeDrag.skillId === tok.id;
                    const insertPos =
                      dropTarget?.kind === "skill-reorder" &&
                      dropTarget.groupId === selectedGroup.id &&
                      dropTarget.targetSkillId === tok.id
                        ? dropTarget.position
                        : null;
                    return (
                      <SkillChipItem
                        key={tok.id}
                        groupId={selectedGroup.id}
                        token={tok}
                        usageEntries={usageBySkillId.get(tok.id)}
                        isDraggingThis={isDraggingThis}
                        insertPos={insertPos}
                        onRenameCommit={onRenameSkill}
                        onRemove={onRemoveSkill}
                        onOpenResume={onOpenResume}
                        registerChipRef={registerSkillChipRef}
                        onGripPointerDown={startGripPointerDown}
                        onTouchLongPress={startTouchLongPress}
                      />
                    );
                  })}
                </div>
                <p
                  className="text-[11px] pt-2"
                  style={{ color: "var(--text-muted)" }}
                >
                  Click any skill to rename (Enter or blur to save). Drag the grip
                  handle to reorder here or drop onto a group in the left pane.
                </p>
              </>
            )}
          </div>
        </main>
      );
    }

    // ------------------------------------------------------------------
    // Mode B: All-in-Track Overview (hairline dividers, single smooth scroll)
    // ------------------------------------------------------------------
    return (
      <main className="flex-1 min-w-0 min-h-0 overflow-y-auto overscroll-contain px-5 sm:px-6 py-4 divide-y"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        {visibleGroups.map((grp) => {
          const groupUsage = usageByGroupId.get(grp.id);
          const isDropTarget =
            dropTarget?.kind === "group-move-skill" &&
            dropTarget.targetGroupId === grp.id;
          const q = globalFilterQuery.trim().toLowerCase();
          const showSkills =
            !q || grp.category.toLowerCase().includes(q)
              ? grp.skills
              : grp.skills.filter((s) => s.name.toLowerCase().includes(q));

          return (
            <section
              key={grp.id}
              ref={(el) => registerGroupOverviewRef(grp.id, el)}
              className={`py-5 first:pt-1 last:pb-12 space-y-3 rounded-lg transition-colors ${
                isDropTarget ? "px-3 -mx-3 border border-dashed" : ""
              }`}
              style={{
                borderColor: isDropTarget
                  ? "var(--accent)"
                  : "var(--border-subtle)",
                backgroundColor: isDropTarget
                  ? "var(--accent-soft)"
                  : "transparent",
              }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <button
                    type="button"
                    onClick={() => onSelectGroup(grp.id)}
                    className="text-sm font-semibold truncate cursor-pointer hover:opacity-80 inline-flex items-center gap-1.5"
                    style={{ color: "var(--text-primary)" }}
                  >
                    <span className="truncate">{grp.category || "Untitled Group"}</span>
                    <ArrowRight
                      className="w-3.5 h-3.5 opacity-50 shrink-0"
                      style={{ color: "var(--text-muted)" }}
                    />
                  </button>
                  <span
                    className="text-xs tabular-nums shrink-0"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {grp.skills.length}
                  </span>
                  <SkillUsagePopover
                    entries={groupUsage}
                    onOpenResume={onOpenResume}
                    compact
                    label={`${groupUsage?.length ?? 0}r`}
                  />
                </div>

                {isDropTarget && (
                  <span
                    className="text-xs font-medium inline-flex items-center gap-1"
                    style={{ color: "var(--accent)" }}
                  >
                    <ArrowRight className="w-3 h-3" />
                    <span>Move skill here</span>
                  </span>
                )}
              </div>

              {showSkills.length === 0 ? (
                <div className="text-xs" style={{ color: "var(--text-muted)" }}>
                  No skills yet
                </div>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {showSkills.map((tok) => {
                    const isDraggingThis =
                      activeDrag?.kind === "skill" &&
                      activeDrag.skillId === tok.id;
                    const insertPos =
                      dropTarget?.kind === "skill-reorder" &&
                      dropTarget.groupId === grp.id &&
                      dropTarget.targetSkillId === tok.id
                        ? dropTarget.position
                        : null;
                    return (
                      <SkillChipItem
                        key={tok.id}
                        groupId={grp.id}
                        token={tok}
                        usageEntries={usageBySkillId.get(tok.id)}
                        isDraggingThis={isDraggingThis}
                        insertPos={insertPos}
                        onRenameCommit={onRenameSkill}
                        onRemove={onRemoveSkill}
                        onOpenResume={onOpenResume}
                        registerChipRef={registerSkillChipRef}
                        onGripPointerDown={startGripPointerDown}
                        onTouchLongPress={startTouchLongPress}
                      />
                    );
                  })}
                </div>
              )}

              <div className="max-w-md pt-0.5">
                <QuickAddSkillBar
                  groupId={grp.id}
                  compact
                  placeholder={`Add to ${grp.category}...`}
                  onAddSkills={onAddSkills}
                />
              </div>
            </section>
          );
        })}
      </main>
    );
  },
);
SkillsDetailCanvas.displayName = "SkillsDetailCanvas";
