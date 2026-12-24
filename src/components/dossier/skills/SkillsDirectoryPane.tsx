import React, { memo, useState } from "react";
import {
  ArrowRight,
  Check,
  GripVertical,
  LayoutList,
  Pencil,
  Plus,
  Search,
  Star,
  Trash2,
  X,
} from "lucide-react";
import type { BioSkillGroup, BioSkillTrack } from "../../../types/dossier";
import type { SkillResumeUsageEntry } from "./skillsUsageIndex";
import type { SkillsDragItem, SkillsDropTarget } from "./useSkillsDnd";

export type SkillsTrackFilter = "all" | "unassigned" | string;

interface SkillsDirectoryPaneProps {
  tracks: BioSkillTrack[];
  activeTrackId: SkillsTrackFilter;
  onSelectTrack: (trackId: SkillsTrackFilter) => void;
  allSkillCount: number;
  unassignedGroupCount: number;
  unassignedSkillCount: number;
  trackSkillCounts: Map<string, number>;
  visibleGroups: BioSkillGroup[];
  selectedGroupId: string | null; // null = Track Overview
  onSelectGroup: (groupId: string | null) => void;
  usageByGroupId: Map<string, SkillResumeUsageEntry[]>;
  filterQuery: string;
  onFilterChange: (q: string) => void;
  onCreateTrack: (label: string) => void;
  onRenameTrack: (trackId: string, label: string) => void;
  onDeleteTrack: (trackId: string) => void;
  onCreateGroup: (category: string) => void;
  activeDrag: SkillsDragItem | null;
  dropTarget: SkillsDropTarget | null;
  registerTrackRef: (trackId: string, el: HTMLElement | null) => void;
  registerGroupRowRef: (groupId: string, el: HTMLElement | null) => void;
  startGripPointerDown: (item: SkillsDragItem, e: React.PointerEvent) => void;
  startTouchLongPress: (item: SkillsDragItem, e: React.PointerEvent) => void;
  onCloseMobile?: () => void;
  className?: string;
}

const TrackRow = memo<{
  trackKey: string;
  label: string;
  count: number;
  selected: boolean;
  canEdit: boolean;
  isDragGroupActive: boolean;
  isDropHot: boolean;
  onSelect: () => void;
  onRename?: (nextLabel: string) => void;
  onDelete?: () => void;
  registerRef?: (key: string, el: HTMLElement | null) => void;
}>(({
  trackKey,
  label,
  count,
  selected,
  canEdit,
  isDragGroupActive,
  isDropHot,
  onSelect,
  onRename,
  onDelete,
  registerRef,
}) => {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(label);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const commitRename = () => {
    const clean = draft.trim();
    setEditing(false);
    if (clean && clean !== label && onRename) {
      onRename(clean);
    }
  };

  if (confirmDelete) {
    return (
      <div
        className="px-2 py-1.5 rounded-lg border flex items-center justify-between gap-1.5 text-xs"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--danger)",
        }}
      >
        <span
          className="truncate text-[11px]"
          style={{ color: "var(--text-primary)" }}
        >
          Remove track? Groups stay.
        </span>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => {
              setConfirmDelete(false);
              onDelete?.();
            }}
            className="px-1.5 py-0.5 rounded text-[11px] font-medium cursor-pointer"
            style={{
              backgroundColor: "var(--danger)",
              color: "#fff",
            }}
          >
            Yes
          </button>
          <button
            type="button"
            onClick={() => setConfirmDelete(false)}
            className="px-1.5 py-0.5 rounded text-[11px] cursor-pointer hover:bg-[var(--bg-surface-hover)]"
            style={{ color: "var(--text-muted)" }}
          >
            No
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={registerRef ? (el) => registerRef(trackKey, el) : undefined}
      className={`group relative h-8 px-2.5 rounded-lg flex items-center justify-between gap-2 transition-colors border ${
        isDropHot ? "border-dashed" : ""
      }`}
      style={{
        backgroundColor: isDropHot
          ? "var(--accent-soft)"
          : selected
            ? "var(--bg-surface)"
            : "transparent",
        borderColor: isDropHot
          ? "var(--accent)"
          : selected
            ? "var(--border-strong)"
            : isDragGroupActive && registerRef
              ? "var(--border-subtle)"
              : "transparent",
      }}
    >
      {editing ? (
        <input
          type="text"
          autoFocus
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commitRename}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              commitRename();
            } else if (e.key === "Escape") {
              setDraft(label);
              setEditing(false);
            }
          }}
          className="flex-1 min-w-0 h-6 px-1.5 rounded border text-xs font-medium bg-transparent focus:outline-none"
          style={{
            backgroundColor: "var(--bg-canvas)",
            borderColor: "var(--accent)",
            color: "var(--text-primary)",
          }}
        />
      ) : (
        <button
          type="button"
          onClick={onSelect}
          onDoubleClick={() => {
            if (!canEdit) return;
            setDraft(label);
            setEditing(true);
          }}
          className="flex-1 min-w-0 h-full flex items-center gap-2 text-left cursor-pointer"
          title={canEdit ? `${label} (double-click to rename)` : label}
        >
          <span
            className="text-xs truncate"
            style={{
              fontWeight: selected ? 600 : 500,
              color: isDropHot
                ? "var(--accent)"
                : selected
                  ? "var(--text-primary)"
                  : "var(--text-secondary)",
            }}
          >
            {label}
          </span>
        </button>
      )}

      {!editing && isDropHot && (
        <span
          className="text-[11px] font-medium shrink-0 whitespace-nowrap inline-flex items-center gap-0.5"
          style={{ color: "var(--accent)" }}
        >
          <Check className="w-3 h-3" />
          <span>Assign</span>
        </span>
      )}

      {!editing && !isDropHot && (
        <div className="flex items-center gap-1 shrink-0">
          {canEdit && (
            <div className="hidden group-hover:flex items-center gap-0.5 mr-0.5">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setDraft(label);
                  setEditing(true);
                }}
                className="p-0.5 rounded hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                style={{ color: "var(--text-muted)" }}
                title="Rename track"
                aria-label={`Rename ${label}`}
              >
                <Pencil className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setConfirmDelete(true);
                }}
                className="p-0.5 rounded hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                style={{ color: "var(--text-muted)" }}
                title="Remove track"
                aria-label={`Remove ${label}`}
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          )}
          <span
            className="text-[11px] tabular-nums"
            style={{
              color: selected ? "var(--accent)" : "var(--text-muted)",
            }}
          >
            {count}
          </span>
        </div>
      )}
    </div>
  );
});
TrackRow.displayName = "TrackRow";

const GroupRow = memo<{
  group: BioSkillGroup;
  selected: boolean;
  resumeCount: number;
  isDraggingThis: boolean;
  isDropMoveSkill: boolean;
  isSkillDragActive: boolean;
  insertPos: "before" | "after" | null;
  onSelect: () => void;
  registerRowRef: (groupId: string, el: HTMLElement | null) => void;
  onGripPointerDown: (item: SkillsDragItem, e: React.PointerEvent) => void;
  onTouchLongPress: (item: SkillsDragItem, e: React.PointerEvent) => void;
}>(({
  group,
  selected,
  resumeCount,
  isDraggingThis,
  isDropMoveSkill,
  isSkillDragActive,
  insertPos,
  onSelect,
  registerRowRef,
  onGripPointerDown,
  onTouchLongPress,
}) => {
  const dragMeta: SkillsDragItem = {
    kind: "group",
    groupId: group.id,
    label: group.category || "Untitled Group",
    count: group.skills.length,
  };

  return (
    <div className="relative">
      {insertPos && (
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute left-1 right-1 z-20 flex items-center ${
            insertPos === "before" ? "-top-[3px]" : "-bottom-[3px]"
          }`}
        >
          <span
            className="w-1.5 h-1.5 rounded-full shrink-0"
            style={{ backgroundColor: "var(--accent)" }}
          />
          <span
            className="flex-1 h-[2px] rounded-full"
            style={{ backgroundColor: "var(--accent)" }}
          />
        </div>
      )}

      <div
        ref={(el) => registerRowRef(group.id, el)}
        data-search-target-id={group.id}
        onPointerDown={(e) => onTouchLongPress(dragMeta, e)}
        className={`group h-9 px-1.5 rounded-lg border flex items-center gap-1 transition-colors ${
          isDropMoveSkill ? "border-dashed" : ""
        }`}
        style={{
          backgroundColor: isDropMoveSkill
            ? "var(--accent-soft)"
            : selected
              ? "var(--accent-soft)"
              : "transparent",
          borderColor: isDropMoveSkill
            ? "var(--accent)"
            : selected
              ? "var(--accent)"
              : isSkillDragActive && !selected
                ? "var(--border-subtle)"
                : "transparent",
          opacity: isDraggingThis ? 0.4 : 1,
        }}
      >
        <span
          onPointerDown={(e) => onGripPointerDown(dragMeta, e)}
          className="p-1 rounded cursor-grab active:cursor-grabbing opacity-40 group-hover:opacity-90 shrink-0 touch-none"
          style={{ color: "var(--text-muted)" }}
          title="Drag group to reorder or drop onto a role track"
        >
          <GripVertical className="w-3.5 h-3.5" />
        </span>

        <button
          type="button"
          onClick={onSelect}
          className="flex-1 min-w-0 h-full flex items-center justify-between gap-2 text-left cursor-pointer pr-1.5"
        >
          <div className="flex items-center gap-1.5 min-w-0">
            <span
              className="text-xs truncate"
              style={{
                fontWeight: selected || isDropMoveSkill ? 600 : 500,
                color: isDropMoveSkill
                  ? "var(--accent)"
                  : selected
                    ? "var(--text-primary)"
                    : "var(--text-secondary)",
              }}
            >
              {group.category || "Untitled Group"}
            </span>
            {group.pinned && !isDropMoveSkill && (
              <Star
                className="w-3 h-3 shrink-0 fill-current"
                style={{ color: "var(--accent)" }}
                aria-label="Starred"
              />
            )}
          </div>

          {isDropMoveSkill ? (
            <span
              className="text-[11px] font-medium shrink-0 whitespace-nowrap inline-flex items-center gap-0.5"
              style={{ color: "var(--accent)" }}
            >
              <ArrowRight className="w-3 h-3" />
              <span>Move here</span>
            </span>
          ) : (
            <span
              className="text-[11px] tabular-nums shrink-0 whitespace-nowrap"
              style={{ color: "var(--text-muted)" }}
            >
              {group.skills.length}
              {resumeCount > 0 && (
                <>
                  <span className="mx-1 opacity-50">·</span>
                  <span style={{ color: "var(--accent)" }}>
                    {resumeCount}r
                  </span>
                </>
              )}
            </span>
          )}
        </button>
      </div>
    </div>
  );
});
GroupRow.displayName = "GroupRow";

export const SkillsDirectoryPane = memo<SkillsDirectoryPaneProps>(
  ({
    tracks,
    activeTrackId,
    onSelectTrack,
    allSkillCount,
    unassignedGroupCount,
    unassignedSkillCount,
    trackSkillCounts,
    visibleGroups,
    selectedGroupId,
    onSelectGroup,
    usageByGroupId,
    filterQuery,
    onFilterChange,
    onCreateTrack,
    onRenameTrack,
    onDeleteTrack,
    onCreateGroup,
    activeDrag,
    dropTarget,
    registerTrackRef,
    registerGroupRowRef,
    startGripPointerDown,
    startTouchLongPress,
    onCloseMobile,
    className = "",
  }) => {
    const [addingTrack, setAddingTrack] = useState(false);
    const [newTrackDraft, setNewTrackDraft] = useState("");
    const [newGroupDraft, setNewGroupDraft] = useState("");

    const isDraggingGroup = activeDrag?.kind === "group";
    const isDraggingSkill = activeDrag?.kind === "skill";

    const handleAddTrack = (e: React.FormEvent) => {
      e.preventDefault();
      const clean = newTrackDraft.trim();
      if (!clean) {
        setAddingTrack(false);
        return;
      }
      onCreateTrack(clean);
      setNewTrackDraft("");
      setAddingTrack(false);
    };

    const handleAddGroup = (e: React.FormEvent) => {
      e.preventDefault();
      const clean = newGroupDraft.trim();
      if (!clean) return;
      onCreateGroup(clean);
      setNewGroupDraft("");
    };

    return (
      <aside
        aria-label="Skill tracks and groups"
        className={`flex flex-col min-h-0 border-r ${className}`}
        style={{
          backgroundColor: "var(--bg-canvas)",
          borderColor: "var(--border-subtle)",
        }}
      >
        {/* Top Filter Box */}
        <div
          className="px-3 pt-3 pb-2 shrink-0 flex items-center gap-1.5"
        >
          <div
            className="flex-1 h-8 px-2.5 rounded-lg border flex items-center gap-2"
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
              value={filterQuery}
              onChange={(e) => onFilterChange(e.target.value)}
              placeholder="Filter tracks, groups, skills..."
              className="w-full min-w-0 bg-transparent text-xs focus:outline-none"
              style={{ color: "var(--text-primary)" }}
            />
            {filterQuery && (
              <button
                type="button"
                onClick={() => onFilterChange("")}
                className="cursor-pointer shrink-0"
                style={{ color: "var(--text-muted)" }}
                aria-label="Clear filter"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
          {onCloseMobile && (
            <button
              type="button"
              onClick={onCloseMobile}
              className="lg:hidden h-8 w-8 rounded-lg border inline-flex items-center justify-center shrink-0 cursor-pointer"
              style={{
                borderColor: "var(--border-subtle)",
                color: "var(--text-muted)",
              }}
              aria-label="Close directory"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Independently Scrollable Directory Body */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-2.5 pb-4 space-y-4">
          {/* Role Tracks */}
          <div className="space-y-1">
            <div className="px-2 pt-1 flex items-center justify-between">
              <span
                className="text-[11px] font-semibold tracking-wide"
                style={{ color: "var(--text-muted)" }}
              >
                Role Tracks
              </span>
              {isDraggingGroup && (
                <span
                  className="text-[11px] font-medium"
                  style={{ color: "var(--accent)" }}
                >
                  Drop to assign
                </span>
              )}
            </div>

            <div className="space-y-0.5">
              <TrackRow
                trackKey="all"
                label="All Skills"
                count={allSkillCount}
                selected={activeTrackId === "all"}
                canEdit={false}
                isDragGroupActive={false}
                isDropHot={false}
                onSelect={() => onSelectTrack("all")}
              />

              {tracks.map((tr) => (
                <TrackRow
                  key={tr.id}
                  trackKey={tr.id}
                  label={tr.label}
                  count={trackSkillCounts.get(tr.id) ?? 0}
                  selected={activeTrackId === tr.id}
                  canEdit={true}
                  isDragGroupActive={isDraggingGroup}
                  isDropHot={
                    dropTarget?.kind === "track-assign" &&
                    dropTarget.trackId === tr.id
                  }
                  onSelect={() => onSelectTrack(tr.id)}
                  onRename={(next) => onRenameTrack(tr.id, next)}
                  onDelete={() => onDeleteTrack(tr.id)}
                  registerRef={registerTrackRef}
                />
              ))}

              {(unassignedGroupCount > 0 ||
                activeTrackId === "unassigned" ||
                isDraggingGroup) && (
                <TrackRow
                  trackKey="unassigned"
                  label="Unassigned"
                  count={unassignedSkillCount}
                  selected={activeTrackId === "unassigned"}
                  canEdit={false}
                  isDragGroupActive={isDraggingGroup}
                  isDropHot={
                    dropTarget?.kind === "track-assign" &&
                    dropTarget.trackId === "unassigned"
                  }
                  onSelect={() => onSelectTrack("unassigned")}
                  registerRef={registerTrackRef}
                />
              )}

              {addingTrack ? (
                <form
                  onSubmit={handleAddTrack}
                  className="pt-1 flex items-center gap-1"
                >
                  <input
                    type="text"
                    autoFocus
                    value={newTrackDraft}
                    onChange={(e) => setNewTrackDraft(e.target.value)}
                    placeholder="Track name..."
                    onKeyDown={(e) => {
                      if (e.key === "Escape") {
                        setAddingTrack(false);
                        setNewTrackDraft("");
                      }
                    }}
                    className="flex-1 min-w-0 h-7 px-2 rounded-md border text-xs bg-transparent focus:outline-none"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--accent)",
                      color: "var(--text-primary)",
                    }}
                  />
                  <button
                    type="submit"
                    className="h-7 px-2 rounded-md text-[11px] font-medium cursor-pointer shrink-0"
                    style={{
                      backgroundColor: "var(--accent)",
                      color: "var(--accent-fg)",
                    }}
                  >
                    Add
                  </button>
                </form>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setNewTrackDraft("");
                    setAddingTrack(true);
                  }}
                  className="w-full h-8 px-2.5 rounded-lg inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer hover:bg-[var(--bg-surface-hover)] transition-colors"
                  style={{ color: "var(--text-muted)" }}
                >
                  <Plus className="w-3.5 h-3.5 shrink-0" />
                  <span>New Role Track</span>
                </button>
              )}
            </div>
          </div>

          {/* Skill Groups */}
          <div
            className="space-y-1 pt-3 border-t"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <div className="px-2 flex items-center justify-between gap-2">
              <span
                className="text-[11px] font-semibold tracking-wide"
                style={{ color: "var(--text-muted)" }}
              >
                Groups
              </span>
              {isDraggingSkill ? (
                <span
                  className="text-[11px] font-medium"
                  style={{ color: "var(--accent)" }}
                >
                  Drop skill to move
                </span>
              ) : (
                <span
                  className="text-[11px] tabular-nums"
                  style={{ color: "var(--text-muted)" }}
                >
                  {visibleGroups.length}
                </span>
              )}
            </div>

            {visibleGroups.length > 1 && (
              <button
                type="button"
                onClick={() => onSelectGroup(null)}
                className="w-full h-8 px-2.5 rounded-lg border flex items-center justify-between gap-2 text-xs transition-colors cursor-pointer"
                style={{
                  backgroundColor:
                    selectedGroupId === null
                      ? "var(--accent-soft)"
                      : "transparent",
                  borderColor:
                    selectedGroupId === null
                      ? "var(--accent)"
                      : "transparent",
                  color:
                    selectedGroupId === null
                      ? "var(--text-primary)"
                      : "var(--text-secondary)",
                  fontWeight: selectedGroupId === null ? 600 : 500,
                }}
              >
                <span className="inline-flex items-center gap-2 truncate">
                  <LayoutList
                    className="w-3.5 h-3.5 shrink-0"
                    style={{
                      color:
                        selectedGroupId === null
                          ? "var(--accent)"
                          : "var(--text-muted)",
                    }}
                  />
                  <span className="truncate">All in Track</span>
                </span>
                <span
                  className="text-[11px] tabular-nums shrink-0"
                  style={{ color: "var(--text-muted)" }}
                >
                  {visibleGroups.reduce((acc, g) => acc + g.skills.length, 0)}
                </span>
              </button>
            )}

            <div className="space-y-0.5">
              {visibleGroups.length === 0 ? (
                <div
                  className="px-2.5 py-4 text-xs text-center"
                  style={{ color: "var(--text-muted)" }}
                >
                  No matching groups
                </div>
              ) : (
                visibleGroups.map((grp) => {
                  const resumeCount = usageByGroupId.get(grp.id)?.length ?? 0;
                  const isDraggingThis =
                    activeDrag?.kind === "group" &&
                    activeDrag.groupId === grp.id;
                  const isDropMoveSkill =
                    dropTarget?.kind === "group-move-skill" &&
                    dropTarget.targetGroupId === grp.id;
                  const insertPos =
                    dropTarget?.kind === "group-reorder" &&
                    dropTarget.targetGroupId === grp.id
                      ? dropTarget.position
                      : null;

                  return (
                    <GroupRow
                      key={grp.id}
                      group={grp}
                      selected={selectedGroupId === grp.id}
                      resumeCount={resumeCount}
                      isDraggingThis={isDraggingThis}
                      isDropMoveSkill={isDropMoveSkill}
                      isSkillDragActive={
                        isDraggingSkill &&
                        activeDrag?.sourceGroupId !== grp.id
                      }
                      insertPos={insertPos}
                      onSelect={() => onSelectGroup(grp.id)}
                      registerRowRef={registerGroupRowRef}
                      onGripPointerDown={startGripPointerDown}
                      onTouchLongPress={startTouchLongPress}
                    />
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* Pinned Bottom Quick-Create Group */}
        <form
          onSubmit={handleAddGroup}
          className="shrink-0 p-2.5 border-t flex items-center gap-1.5"
          style={{
            borderColor: "var(--border-subtle)",
            backgroundColor: "var(--bg-surface-subtle)",
          }}
        >
          <input
            type="text"
            value={newGroupDraft}
            onChange={(e) => setNewGroupDraft(e.target.value)}
            placeholder="New skill group..."
            className="flex-1 min-w-0 h-8 px-2.5 rounded-lg border text-xs focus:outline-none"
            style={{
              backgroundColor: "var(--bg-canvas)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
            }}
          />
          <button
            type="submit"
            disabled={!newGroupDraft.trim()}
            className="h-8 px-2.5 rounded-lg text-xs font-medium cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-45"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-fg)",
            }}
          >
            Add
          </button>
        </form>
      </aside>
    );
  },
);
SkillsDirectoryPane.displayName = "SkillsDirectoryPane";
