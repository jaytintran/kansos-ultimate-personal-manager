import React, { useEffect, useMemo, useState } from "react";
import {
  Archive,
  CheckCircle2,
  GitBranch,
  Plus,
  Search,
  SlidersHorizontal,
  Target,
  Trash2,
  Undo2,
} from "lucide-react";
import { useWorkspace } from "../context/WorkspaceContext";
import {
  consumePendingDomainJump,
  DOMAIN_JUMP_EVENT,
  emitDomainJump,
  type DomainJumpPayload,
} from "../lib/crossViewBacklinks";
import {
  createDefaultLevelUpConfig,
  formatResourceKindLabel,
  getAllResourceFormats,
} from "../lib/levelUpUtils";
import type {
  LevelUpFamily,
  LevelUpResource,
  LevelUpResourceLinkedRef,
  ViewId,
} from "../types";
import {
  SKILL_LEVEL_LABELS,
  type LevelUpSkillLevel,
} from "../types/levelUp";
import {
  ActiveSlotCard,
  BacklogResourceRow,
  ResourceFormatIcon,
} from "../components/level-up/LevelUpResourceCard";
import {
  LevelUpResourceInspector,
  LevelUpSkillInspector,
} from "../components/level-up/LevelUpInspector";
import {
  CreateResourceModal,
  CreateSkillModal,
  DropResourceModal,
  LevelUpOptionsModal,
  LogSessionModal,
  SwapSlotModal,
} from "../components/level-up/LevelUpModals";
import { SkillTreeView } from "../components/level-up/SkillTreeView";
import { LevelUpCellDrawer } from "../components/level-up/LevelUpCellDrawer";

type LevelUpSubView = "cockpit" | "skill-tree" | "archive";
type CellRef = {
  family: LevelUpFamily;
  domain: string;
  level: LevelUpSkillLevel;
};
type InspectorSelection =
  | { kind: "resource"; id: string }
  | { kind: "skill"; id: string }
  | ({ kind: "cell" } & CellRef)
  | null;

interface LevelUpViewProps {
  onNavigateView?: (viewId: ViewId) => void;
  onJumpToNote?: (noteId: string) => void;
  onJumpToListItem?: (itemId: string) => void;
  onJumpToBook?: (bookId: string) => void;
  onJumpToAiChat?: (chatId: string) => void;
}

export const LevelUpView: React.FC<LevelUpViewProps> = ({
  onNavigateView,
  onJumpToNote,
  onJumpToListItem,
  onJumpToBook,
  onJumpToAiChat,
}) => {
  const {
    workspace,
    pushToast,
    upsertLevelUpResource,
    deleteLevelUpResource,
    activateLevelUpResource,
    logLevelUpSession,
    completeLevelUpResource,
    dropLevelUpResource,
    moveLevelUpResourceToBacklog,
    upsertLevelUpSkill,
    deleteLevelUpSkill,
    updateLevelUpConfig,
    loadLevelUpStarterData,
    mirrorProofOfWorkToAchievement,
    sendLevelUpNextStepToFocus,
  } = useWorkspace();

  const resources = workspace.levelUpResources ?? [];
  const skills = workspace.levelUpSkills ?? [];
  const config = workspace.levelUpConfig ?? createDefaultLevelUpConfig();

  const [subView, setSubView] = useState<LevelUpSubView>("cockpit");
  const [selection, setSelection] = useState<InspectorSelection>(null);
  const [returnCell, setReturnCell] = useState<CellRef | null>(null);
  const [familyFilter, setFamilyFilter] = useState<"all" | LevelUpFamily>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [backlogFormatFilter, setBacklogFormatFilter] = useState<string>("all");
  const [backlogTimingTab, setBacklogTimingTab] = useState<"all" | "just-in-time" | "just-in-case">("all");
  const [archiveTab, setArchiveTab] = useState<"completed" | "dropped">("completed");

  const [optionsOpen, setOptionsOpen] = useState(false);
  const [createResourceState, setCreateResourceState] = useState<{
    open: boolean;
    targetSlot?: 1 | 2 | 3 | null;
    defaultSkillId?: string | null;
  }>({ open: false });
  const [createSkillState, setCreateSkillState] = useState<{
    open: boolean;
    defaultFamily?: LevelUpFamily;
  }>({ open: false });
  const [swapIncoming, setSwapIncoming] = useState<LevelUpResource | null>(null);
  const [logSessionTarget, setLogSessionTarget] = useState<LevelUpResource | null>(null);
  const [dropTarget, setDropTarget] = useState<LevelUpResource | null>(null);

  const skillsById = useMemo(
    () => new Map(skills.map((s) => [s.id, s])),
    [skills],
  );

  const activeResourceCountBySkill = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of resources) {
      if (r.status !== "active") continue;
      for (const sid of r.skillIds) {
        map.set(sid, (map.get(sid) ?? 0) + 1);
      }
    }
    return map;
  }, [resources]);

  const closeDrawer = () => {
    setSelection(null);
    setReturnCell(null);
  };

  // Consume deep links from Global Search and Notes [[wikilinks]]
  useEffect(() => {
    const applyJump = (payload: DomainJumpPayload | null) => {
      if (!payload || payload.viewId !== "level-up") return;
      if (payload.subView === "skill-tree") {
        setSubView("skill-tree");
      } else if (payload.subView === "archive") {
        setSubView("archive");
      } else if (payload.subView === "cockpit") {
        setSubView("cockpit");
      }
      if (payload.sourceKind === "level_up_skill") {
        const hit = skills.find((s) => s.id === payload.sourceId);
        if (hit) {
          setFamilyFilter(hit.family);
          setSubView("skill-tree");
          setSelection({ kind: "skill", id: hit.id });
        }
      } else if (payload.sourceKind === "level_up_resource") {
        const hit = resources.find((r) => r.id === payload.sourceId);
        if (hit) {
          if (hit.status === "completed") {
            setSubView("archive");
            setArchiveTab("completed");
          } else if (hit.status === "dropped") {
            setSubView("archive");
            setArchiveTab("dropped");
          } else {
            setSubView("cockpit");
          }
          setSelection({ kind: "resource", id: hit.id });
        }
      }
    };

    applyJump(consumePendingDomainJump("level-up"));
    const listener = (e: Event) => {
      const detail = (e as CustomEvent<DomainJumpPayload>).detail;
      applyJump(detail);
    };
    window.addEventListener(DOMAIN_JUMP_EVENT, listener);
    return () => window.removeEventListener(DOMAIN_JUMP_EVENT, listener);
  }, [skills, resources]);

  const activeResources = useMemo(
    () => resources.filter((r) => r.status === "active"),
    [resources],
  );

  const slotResources: Array<LevelUpResource | null> = useMemo(() => {
    const slots: Array<LevelUpResource | null> = [null, null, null];
    const unassigned: LevelUpResource[] = [];
    for (const r of activeResources) {
      if (r.slotIndex && slots[r.slotIndex - 1] === null) {
        slots[r.slotIndex - 1] = r;
      } else {
        unassigned.push(r);
      }
    }
    for (const r of unassigned) {
      const freeIdx = slots.findIndex((s) => s === null);
      if (freeIdx !== -1) slots[freeIdx] = r;
    }
    return slots;
  }, [activeResources]);

  const matchesSearch = (r: LevelUpResource) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    const skillNames = r.skillIds
      .map((id) => skillsById.get(id)?.name ?? "")
      .join(" ");
    return (
      r.title.toLowerCase().includes(q) ||
      r.platformOrAuthor.toLowerCase().includes(q) ||
      r.format.toLowerCase().includes(q) ||
      skillNames.toLowerCase().includes(q) ||
      (r.reason ?? "").toLowerCase().includes(q)
    );
  };

  const backlogAll = useMemo(
    () =>
      resources
        .filter((r) => r.status === "backlog")
        .filter(matchesSearch)
        .filter((r) => backlogFormatFilter === "all" || r.format === backlogFormatFilter),
    [resources, searchQuery, backlogFormatFilter, skillsById],
  );

  const backlogJit = useMemo(
    () => backlogAll.filter((r) => r.type === "just-in-time"),
    [backlogAll],
  );
  const backlogJic = useMemo(
    () => backlogAll.filter((r) => r.type === "just-in-case"),
    [backlogAll],
  );

  const completedResources = useMemo(
    () =>
      resources
        .filter((r) => r.status === "completed")
        .filter(matchesSearch)
        .sort((a, b) => (b.completedAt ?? b.updatedAt).localeCompare(a.completedAt ?? a.updatedAt)),
    [resources, searchQuery, skillsById],
  );

  const droppedResources = useMemo(
    () =>
      resources
        .filter((r) => r.status === "dropped")
        .filter(matchesSearch)
        .sort((a, b) => (b.droppedAt ?? b.updatedAt).localeCompare(a.droppedAt ?? a.updatedAt)),
    [resources, searchQuery, skillsById],
  );

  const selectedResource = useMemo(
    () =>
      selection?.kind === "resource"
        ? resources.find((r) => r.id === selection.id) ?? null
        : null,
    [selection, resources],
  );

  const selectedSkill = useMemo(
    () =>
      selection?.kind === "skill"
        ? skills.find((s) => s.id === selection.id) ?? null
        : null,
    [selection, skills],
  );

  const handleActivate = (resource: LevelUpResource) => {
    const activeCount = activeResources.length;
    if (activeCount >= 3 && resource.status !== "active") {
      setSwapIncoming(resource);
      return;
    }
    const ok = activateLevelUpResource(resource.id);
    if (ok) {
      pushToast(`Activated "${resource.title}"`, "success");
    } else {
      setSwapIncoming(resource);
    }
  };

  const handleJumpToSkill = (skillId: string) => {
    const target = skillsById.get(skillId);
    if (!target) return;
    setFamilyFilter(target.family);
    if (!config.splitView || subView === "archive") {
      setSubView("skill-tree");
    }
    setSelection({ kind: "skill", id: target.id });
  };

  const handleSendToFocus = (resource: LevelUpResource) => {
    const created = sendLevelUpNextStepToFocus(resource.id);
    if (created) {
      pushToast(`Sent to Focus: "${created.title}"`, "success");
    }
  };

  const handleOpenLinkedRef = (ref: LevelUpResourceLinkedRef) => {
    if (ref.kind === "note") {
      onJumpToNote?.(ref.id);
      return;
    }
    if (ref.kind === "list") {
      onJumpToListItem?.(ref.id);
      return;
    }
    if (ref.kind === "library") {
      onJumpToBook?.(ref.id);
      return;
    }
    if (ref.kind === "ai-vault") {
      onJumpToAiChat?.(ref.id);
      return;
    }
  };

  const handleJumpToHabit = (habitId: string) => {
    emitDomainJump({
      sourceKind: "habit",
      sourceId: habitId,
      viewId: "habits",
    });
    onNavigateView?.("habits");
  };

  const formats = getAllResourceFormats(config);
  const allNotes = useMemo(
    () => workspace.entries.filter((e) => e.type === "note"),
    [workspace.entries],
  );

  const isSplitActive = config.splitView && subView === "cockpit";

  const renderCockpit = () => (
    <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-6">
      {/* Empty state if totally blank */}
      {resources.length === 0 && skills.length === 0 ? (
        <div
          className="max-w-lg mx-auto my-12 rounded-xl border p-6 text-center space-y-3"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <h2 className="text-base font-semibold" style={{ color: "var(--text-primary)" }}>
            Start your Level-Up Cockpit
          </h2>
          <p className="text-xs leading-relaxed" style={{ color: "var(--text-secondary)" }}>
            Keep at most 3 active resources at a time, separate just-in-time needs from just-in-case saves, and map real skills in your Skill Tree.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => setCreateResourceState({ open: true, targetSlot: 1 })}
              className="h-8 px-3.5 rounded-lg text-xs font-medium cursor-pointer"
              style={{ backgroundColor: "var(--accent)", color: "var(--accent-fg)" }}
            >
              Add First Resource
            </button>
            <button
              type="button"
              onClick={loadLevelUpStarterData}
              className="h-8 px-3.5 rounded-lg border text-xs font-medium cursor-pointer hover:bg-[var(--bg-surface-hover)]"
              style={{ borderColor: "var(--border-strong)", color: "var(--text-primary)" }}
            >
              Load Starter Examples
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* Hero 3-Slot Active Section */}
          <section className="space-y-3">
            <div className="flex items-baseline justify-between gap-2">
              <div className="flex items-baseline gap-2.5">
                <h2
                  className="text-sm font-semibold"
                  style={{ color: "var(--text-primary)" }}
                >
                  Active Rotation
                </h2>
                <span
                  className="text-xs tabular-nums"
                  style={{ color: "var(--text-muted)" }}
                >
                  {activeResources.length}/3 slots filled
                </span>
              </div>
              <span
                className="text-[11px] hidden sm:inline"
                style={{ color: "var(--text-muted)" }}
              >
                One in, one out · Quiet {config.quietDays}d · Stale {config.staleDays}d
              </span>
            </div>

            <div className={`grid gap-3.5 ${isSplitActive ? "grid-cols-1 xl:grid-cols-3" : "grid-cols-1 md:grid-cols-3"}`}>
              {([1, 2, 3] as const).map((slotIndex, idx) => (
                <ActiveSlotCard
                  key={slotIndex}
                  slotIndex={slotIndex}
                  resource={slotResources[idx]}
                  skillsById={skillsById}
                  quietDays={config.quietDays}
                  staleDays={config.staleDays}
                  selected={
                    selection?.kind === "resource" &&
                    selection.id === slotResources[idx]?.id
                  }
                  onSelect={(id) => setSelection({ kind: "resource", id })}
                  onAddIntoSlot={(slot) =>
                    setCreateResourceState({ open: true, targetSlot: slot })
                  }
                  onToggleMode={(res) =>
                    upsertLevelUpResource({
                      ...res,
                      mode: res.mode === "build" ? "learn" : "build",
                    })
                  }
                  onOpenLogSession={(res) => setLogSessionTarget(res)}
                  onToggleChecklistItem={(resourceId, itemId) =>
                    logLevelUpSession(resourceId, { checkItemId: itemId })
                  }
                  onChangeManualProgress={(resourceId, val) => {
                    const target = resources.find((r) => r.id === resourceId);
                    if (!target) return;
                    upsertLevelUpResource({
                      ...target,
                      manualProgressPercent: val,
                    });
                  }}
                  onSendToFocus={handleSendToFocus}
                  onComplete={(id) => {
                    completeLevelUpResource(id);
                    pushToast("Marked completed — moved to Archive", "success");
                  }}
                  onMoveToBacklog={(id) => {
                    moveLevelUpResourceToBacklog(id);
                    pushToast("Returned to Backlog");
                  }}
                  onRequestDrop={(res) => setDropTarget(res)}
                  onJumpToSkill={handleJumpToSkill}
                  onOpenLinkedRef={handleOpenLinkedRef}
                />
              ))}
            </div>
          </section>

          {/* Backlog Section */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-baseline gap-2.5">
                <h2
                  className="text-sm font-semibold"
                  style={{ color: "var(--text-primary)" }}
                >
                  Backlog
                </h2>
                <span
                  className="text-xs tabular-nums"
                  style={{ color: "var(--text-muted)" }}
                >
                  {backlogJit.length} just-in-time · {backlogJic.length} just-in-case
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search
                    className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    style={{ color: "var(--text-muted)" }}
                  />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Filter backlog..."
                    className="h-7 pl-8 pr-2.5 w-40 sm:w-48 rounded-lg border text-xs bg-transparent focus:outline-none focus:border-[var(--accent)]"
                    style={{
                      borderColor: "var(--border-subtle)",
                      backgroundColor: "var(--bg-surface)",
                      color: "var(--text-primary)",
                    }}
                  />
                </div>

                <select
                  value={backlogFormatFilter}
                  onChange={(e) => setBacklogFormatFilter(e.target.value)}
                  className="h-7 px-2 rounded-lg border text-xs bg-transparent focus:outline-none cursor-pointer"
                  style={{
                    borderColor: "var(--border-subtle)",
                    backgroundColor: "var(--bg-surface)",
                    color: "var(--text-secondary)",
                  }}
                  aria-label="Filter by format"
                >
                  <option value="all">All formats</option>
                  {formats.map((f) => (
                    <option key={f} value={f}>
                      {formatResourceKindLabel(f)}
                    </option>
                  ))}
                </select>

                <div
                  className="flex items-center p-0.5 rounded-lg border"
                  style={{
                    borderColor: "var(--border-subtle)",
                    backgroundColor: "var(--bg-surface)",
                  }}
                >
                  {(
                    [
                      { id: "all", label: "All" },
                      { id: "just-in-time", label: "JIT" },
                      { id: "just-in-case", label: "JIC" },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setBacklogTimingTab(opt.id)}
                      className="h-6 px-2 rounded-md text-[11px] font-medium cursor-pointer"
                      style={{
                        backgroundColor:
                          backlogTimingTab === opt.id
                            ? "var(--bg-elevated)"
                            : "transparent",
                        color:
                          backlogTimingTab === opt.id
                            ? "var(--text-primary)"
                            : "var(--text-muted)",
                      }}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Just-in-Time Lane */}
            {(backlogTimingTab === "all" || backlogTimingTab === "just-in-time") && (
              <div className="space-y-1.5">
                <div
                  className="text-xs font-medium"
                  style={{ color: "var(--text-secondary)" }}
                >
                  Just-in-Time Queue
                </div>
                <div
                  className="rounded-xl border overflow-hidden"
                  style={{
                    borderColor: "var(--border-subtle)",
                    backgroundColor: "var(--bg-surface)",
                  }}
                >
                  {backlogJit.length === 0 ? (
                    <div
                      className="px-4 py-5 text-xs text-center"
                      style={{ color: "var(--text-muted)" }}
                    >
                      No just-in-time resources queued.
                    </div>
                  ) : (
                    backlogJit.map((res) => (
                      <BacklogResourceRow
                        key={res.id}
                        resource={res}
                        skillsById={skillsById}
                        selected={
                          selection?.kind === "resource" && selection.id === res.id
                        }
                        onSelect={(id) => setSelection({ kind: "resource", id })}
                        onActivate={handleActivate}
                        onRequestDrop={(r) => setDropTarget(r)}
                        onJumpToSkill={handleJumpToSkill}
                      />
                    ))
                  )}
                </div>
              </div>
            )}

            {/* Just-in-Case Quarantine Lane (visually muted) */}
            {(backlogTimingTab === "all" || backlogTimingTab === "just-in-case") && (
              <div className="space-y-1.5">
                <div
                  className="text-xs font-medium"
                  style={{ color: "var(--text-muted)" }}
                >
                  Just-in-Case / Someday
                </div>
                <div
                  className="rounded-xl border overflow-hidden"
                  style={{
                    borderColor: "var(--border-subtle)",
                    backgroundColor: "var(--bg-surface)",
                  }}
                >
                  {backlogJic.length === 0 ? (
                    <div
                      className="px-4 py-5 text-xs text-center"
                      style={{ color: "var(--text-muted)" }}
                    >
                      No just-in-case resources parked.
                    </div>
                  ) : (
                    backlogJic.map((res) => (
                      <BacklogResourceRow
                        key={res.id}
                        resource={res}
                        skillsById={skillsById}
                        muted
                        selected={
                          selection?.kind === "resource" && selection.id === res.id
                        }
                        onSelect={(id) => setSelection({ kind: "resource", id })}
                        onActivate={handleActivate}
                        onRequestDrop={(r) => setDropTarget(r)}
                        onJumpToSkill={handleJumpToSkill}
                      />
                    ))
                  )}
                </div>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );

  const renderArchive = () => {
    const items = archiveTab === "completed" ? completedResources : droppedResources;
    return (
      <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div
            className="flex items-center p-0.5 rounded-lg border"
            style={{
              borderColor: "var(--border-subtle)",
              backgroundColor: "var(--bg-surface)",
            }}
          >
            <button
              type="button"
              onClick={() => setArchiveTab("completed")}
              className="h-7 px-3 rounded-md text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
              style={{
                backgroundColor:
                  archiveTab === "completed" ? "var(--bg-elevated)" : "transparent",
                color:
                  archiveTab === "completed" ? "var(--success)" : "var(--text-muted)",
              }}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Completed ({completedResources.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setArchiveTab("dropped")}
              className="h-7 px-3 rounded-md text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
              style={{
                backgroundColor:
                  archiveTab === "dropped" ? "var(--bg-elevated)" : "transparent",
                color:
                  archiveTab === "dropped" ? "var(--text-primary)" : "var(--text-muted)",
              }}
            >
              <Archive className="w-3.5 h-3.5" />
              <span>Conscious Drops ({droppedResources.length})</span>
            </button>
          </div>
        </div>

        <div
          className="rounded-xl border overflow-hidden"
          style={{
            borderColor: "var(--border-subtle)",
            backgroundColor: "var(--bg-surface)",
          }}
        >
          {items.length === 0 ? (
            <div
              className="px-4 py-10 text-center text-xs"
              style={{ color: "var(--text-muted)" }}
            >
              {archiveTab === "completed"
                ? "Completed resources will appear here."
                : "Dropped resources and their optional reasons are recorded here."}
            </div>
          ) : (
            items.map((res) => {
              const dateIso =
                archiveTab === "completed" ? res.completedAt : res.droppedAt;
              return (
                <div
                  key={res.id}
                  onClick={() => setSelection({ kind: "resource", id: res.id })}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-4 py-3 border-b last:border-b-0 cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2">
                      <ResourceFormatIcon
                        format={res.format}
                        className="w-3.5 h-3.5 shrink-0 text-[var(--text-muted)]"
                      />
                      <span
                        className="text-sm font-medium truncate"
                        style={{ color: "var(--text-primary)" }}
                      >
                        {res.title}
                      </span>
                    </div>
                    <div
                      className="text-[11px] pl-5 flex flex-wrap items-center gap-x-2"
                      style={{ color: "var(--text-muted)" }}
                    >
                      <span>{formatResourceKindLabel(res.format)}</span>
                      {res.platformOrAuthor && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{res.platformOrAuthor}</span>
                        </>
                      )}
                      {dateIso && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{dateIso.slice(0, 10)}</span>
                        </>
                      )}
                    </div>
                    {archiveTab === "dropped" && res.dropReason && (
                      <p
                        className="text-xs italic pl-5 pt-0.5"
                        style={{ color: "var(--text-secondary)" }}
                      >
                        “{res.dropReason}”
                      </p>
                    )}
                  </div>

                  <div
                    className="flex items-center gap-1.5 pl-5 sm:pl-0 shrink-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        moveLevelUpResourceToBacklog(res.id);
                        pushToast("Restored to Backlog");
                      }}
                      className="h-7 px-2.5 rounded-md border text-xs font-medium inline-flex items-center gap-1 cursor-pointer hover:bg-[var(--bg-canvas)]"
                      style={{
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-secondary)",
                      }}
                    >
                      <Undo2 className="w-3 h-3" />
                      <span>Restore</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteLevelUpResource(res.id)}
                      className="h-7 w-7 rounded-md flex items-center justify-center cursor-pointer hover:bg-[var(--bg-canvas)]"
                      style={{ color: "var(--text-muted)" }}
                      aria-label="Delete permanently"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    );
  };

  return (
    <div
      className="h-full flex-1 min-h-0 lg:h-dvh flex flex-col overflow-hidden overscroll-none"
      style={{ backgroundColor: "var(--bg-canvas)", color: "var(--text-primary)" }}
    >
      {/* Top Studio Header */}
      <header
        className="px-4 sm:px-5 py-3 border-b flex flex-wrap items-center justify-between gap-2.5 shrink-0"
        style={{
          borderColor: "var(--border-subtle)",
          backgroundColor: "var(--bg-surface)",
        }}
      >
        <div className="flex items-center gap-3 min-w-0">
          <h1
            className="text-base font-semibold tracking-tight shrink-0"
            style={{ color: "var(--text-primary)" }}
          >
            Level-Up
          </h1>

          {/* Segmented Sub-View Switcher */}
          <div
            className="flex items-center p-0.5 rounded-lg border"
            style={{
              borderColor: "var(--border-subtle)",
              backgroundColor: "var(--bg-canvas)",
            }}
          >
            <button
              type="button"
              onClick={() => setSubView("cockpit")}
              className="h-7 px-2.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              style={{
                backgroundColor:
                  subView === "cockpit" ? "var(--bg-elevated)" : "transparent",
                color:
                  subView === "cockpit" ? "var(--text-primary)" : "var(--text-muted)",
                boxShadow: subView === "cockpit" ? "var(--shadow-card)" : "none",
              }}
            >
              <Target className="w-3.5 h-3.5" />
              <span>Cockpit</span>
            </button>
            <button
              type="button"
              onClick={() => setSubView("skill-tree")}
              className="h-7 px-2.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              style={{
                backgroundColor:
                  subView === "skill-tree" ? "var(--bg-elevated)" : "transparent",
                color:
                  subView === "skill-tree" ? "var(--text-primary)" : "var(--text-muted)",
                boxShadow: subView === "skill-tree" ? "var(--shadow-card)" : "none",
              }}
            >
              <GitBranch className="w-3.5 h-3.5" />
              <span>Skill Tree</span>
            </button>
            <button
              type="button"
              onClick={() => setSubView("archive")}
              className="h-7 px-2.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              style={{
                backgroundColor:
                  subView === "archive" ? "var(--bg-elevated)" : "transparent",
                color:
                  subView === "archive" ? "var(--text-primary)" : "var(--text-muted)",
                boxShadow: subView === "archive" ? "var(--shadow-card)" : "none",
              }}
            >
              <Archive className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Archive</span>
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {subView === "skill-tree" ? (
            <button
              type="button"
              onClick={() =>
                setCreateSkillState({
                  open: true,
                  defaultFamily:
                    familyFilter === "all" ? "AI & Technology" : familyFilter,
                })
              }
              className="h-8 px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
              style={{ backgroundColor: "var(--accent)", color: "var(--accent-fg)" }}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Skill</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setCreateResourceState({ open: true })}
              className="h-8 px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
              style={{ backgroundColor: "var(--accent)", color: "var(--accent-fg)" }}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Resource</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setOptionsOpen(true)}
            className="h-8 w-8 rounded-lg border flex items-center justify-center cursor-pointer hover:bg-[var(--bg-surface-hover)]"
            style={{
              borderColor: config.splitView
                ? "var(--accent)"
                : "var(--border-subtle)",
              color: config.splitView
                ? "var(--accent)"
                : "var(--text-secondary)",
              backgroundColor: "var(--bg-canvas)",
            }}
            title="Level-Up settings (Split View, quiet/stale days, formats, domains)"
            aria-label="Level-Up settings"
          >
            <SlidersHorizontal className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Content + Optional Split View + Right Inspector Drawer */}
      <div className="flex-1 flex min-h-0 overflow-hidden relative">
        <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
          {subView === "cockpit" && !isSplitActive && renderCockpit()}

          {isSplitActive && (
            <div className="flex-1 flex flex-col lg:flex-row min-w-0 min-h-0 overflow-hidden">
              <div
                className="flex-1 min-w-0 min-h-0 overflow-hidden flex flex-col lg:border-r"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                {renderCockpit()}
              </div>
              <div className="hidden lg:flex lg:flex-col lg:w-[46%] min-w-[360px] min-h-0 overflow-hidden">
                <SkillTreeView
                  skills={skills}
                  resources={resources}
                  config={config}
                  selectedSkillId={
                    selection?.kind === "skill" ? selection.id : null
                  }
                  activeFamilyFilter={familyFilter}
                  onFamilyFilterChange={setFamilyFilter}
                  onSelectSkill={(id) => {
                    setReturnCell(null);
                    setSelection({ kind: "skill", id });
                  }}
                  onOpenCell={(cell) => {
                    setReturnCell(null);
                    setSelection({ kind: "cell", ...cell });
                  }}
                  onMoveSkill={(skillId, patch) => {
                    const target = skills.find((s) => s.id === skillId);
                    if (!target) return;
                    upsertLevelUpSkill({ ...target, ...patch });
                    pushToast(
                      `Moved "${target.name}" to ${patch.domain} · ${SKILL_LEVEL_LABELS[patch.level]}`,
                      "neutral",
                    );
                  }}
                  onAddSkill={(fam) =>
                    setCreateSkillState({ open: true, defaultFamily: fam })
                  }
                />
              </div>
            </div>
          )}

          {subView === "skill-tree" && (
            <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
              <SkillTreeView
                skills={skills}
                resources={resources}
                config={config}
                selectedSkillId={
                  selection?.kind === "skill" ? selection.id : null
                }
                activeFamilyFilter={familyFilter}
                onFamilyFilterChange={setFamilyFilter}
                onSelectSkill={(id) => {
                  setReturnCell(null);
                  setSelection({ kind: "skill", id });
                }}
                onOpenCell={(cell) => {
                  setReturnCell(null);
                  setSelection({ kind: "cell", ...cell });
                }}
                onMoveSkill={(skillId, patch) => {
                  const target = skills.find((s) => s.id === skillId);
                  if (!target) return;
                  upsertLevelUpSkill({ ...target, ...patch });
                  pushToast(
                    `Moved "${target.name}" to ${patch.domain} · ${SKILL_LEVEL_LABELS[patch.level]}`,
                    "neutral",
                  );
                }}
                onAddSkill={(fam) =>
                  setCreateSkillState({ open: true, defaultFamily: fam })
                }
              />
            </div>
          )}

          {subView === "archive" && renderArchive()}
        </div>

        {/* Right Overlay Drawer (Desktop hovers over canvas; Mobile full-screen modal) */}
        {(selectedResource || selectedSkill || selection?.kind === "cell") && (
          <aside
            className="fixed inset-0 z-50 w-full h-full lg:inset-y-0 lg:left-auto lg:right-0 lg:z-30 lg:w-[360px] lg:max-w-[92vw] lg:absolute lg:border-l flex flex-col min-h-0 overflow-hidden"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
              boxShadow: "var(--shadow-popover)",
            }}
          >
            {selection?.kind === "cell" ? (
              <LevelUpCellDrawer
                family={selection.family}
                domain={selection.domain}
                level={selection.level}
                skills={skills}
                activeResourceCountBySkill={activeResourceCountBySkill}
                onSelectSkill={(id) => {
                  setReturnCell({
                    family: selection.family,
                    domain: selection.domain,
                    level: selection.level,
                  });
                  setSelection({ kind: "skill", id });
                }}
                onClose={closeDrawer}
              />
            ) : selectedResource ? (
              <LevelUpResourceInspector
                resource={selectedResource}
                config={config}
                allSkills={skills}
                books={workspace.books}
                notes={allNotes}
                aiChats={workspace.aiChats ?? []}
                lists={workspace.lists}
                listItems={workspace.listItems}
                onClose={closeDrawer}
                onUpdate={(patch) =>
                  upsertLevelUpResource({ ...selectedResource, ...patch })
                }
                onDelete={(id) => {
                  deleteLevelUpResource(id);
                  closeDrawer();
                  pushToast("Resource deleted");
                }}
                onActivate={handleActivate}
                onOpenLogSession={(res) => setLogSessionTarget(res)}
                onSendToFocus={handleSendToFocus}
                onComplete={(id) => {
                  completeLevelUpResource(id);
                  pushToast("Marked completed — moved to Archive", "success");
                }}
                onMoveToBacklog={(id) => {
                  moveLevelUpResourceToBacklog(id);
                  pushToast("Returned to Backlog");
                }}
                onRequestDrop={(res) => setDropTarget(res)}
                onJumpToSkill={handleJumpToSkill}
                onOpenLinkedRef={handleOpenLinkedRef}
              />
            ) : selectedSkill ? (
              <LevelUpSkillInspector
                skill={selectedSkill}
                config={config}
                allSkills={skills}
                allResources={resources}
                habits={workspace.habits}
                backLabel={returnCell ? "Cell" : undefined}
                onBack={
                  returnCell
                    ? () => setSelection({ kind: "cell", ...returnCell })
                    : undefined
                }
                onClose={closeDrawer}
                onUpdate={(patch) =>
                  upsertLevelUpSkill({ ...selectedSkill, ...patch })
                }
                onDelete={(id) => {
                  deleteLevelUpSkill(id);
                  closeDrawer();
                  pushToast("Skill deleted");
                }}
                onMirrorProofOfWork={(skillId, proofId) => {
                  const result = mirrorProofOfWorkToAchievement(skillId, proofId);
                  pushToast(
                    result.mirrored
                      ? "Mirrored Proof of Work into Achievements"
                      : "Removed mirrored Achievement entry",
                    result.mirrored ? "success" : "neutral",
                  );
                }}
                onSelectSkill={(skillId) =>
                  setSelection({ kind: "skill", id: skillId })
                }
                onSelectResource={(resourceId) => {
                  const target = resources.find((r) => r.id === resourceId);
                  if (target && !config.splitView && subView === "skill-tree") {
                    setSubView(
                      target.status === "completed" || target.status === "dropped"
                        ? "archive"
                        : "cockpit",
                    );
                  }
                  setReturnCell(null);
                  setSelection({ kind: "resource", id: resourceId });
                }}
                onAddResourceForSkill={(skillId) =>
                  setCreateResourceState({
                    open: true,
                    defaultSkillId: skillId,
                  })
                }
                onJumpToHabit={handleJumpToHabit}
              />
            ) : null}
          </aside>
        )}
      </div>

      {/* Modals */}
      {swapIncoming && (
        <SwapSlotModal
          incoming={swapIncoming}
          activeResources={activeResources}
          onClose={() => setSwapIncoming(null)}
          onConfirmSwap={(swapOutId, swapAction, dropReason) => {
            activateLevelUpResource(swapIncoming.id, {
              swapOutId,
              swapAction,
              dropReason,
            });
            setSwapIncoming(null);
            pushToast(
              swapAction === "dropped"
                ? `Swapped in "${swapIncoming.title}" (previous dropped)`
                : `Swapped in "${swapIncoming.title}"`,
              "success",
            );
          }}
        />
      )}

      {logSessionTarget && (
        <LogSessionModal
          resource={logSessionTarget}
          onClose={() => setLogSessionTarget(null)}
          onSubmit={(opts) => {
            logLevelUpSession(logSessionTarget.id, opts);
            setLogSessionTarget(null);
            pushToast(
              opts.logToTimeline
                ? "Session logged & added to Timeline"
                : "Session logged",
              "success",
            );
          }}
        />
      )}

      {dropTarget && (
        <DropResourceModal
          resource={dropTarget}
          onClose={() => setDropTarget(null)}
          onConfirm={(dropReason) => {
            dropLevelUpResource(dropTarget.id, dropReason);
            setDropTarget(null);
            pushToast("Moved to Conscious Drops");
          }}
        />
      )}

      {createResourceState.open && (
        <CreateResourceModal
          config={config}
          skills={skills}
          targetSlot={createResourceState.targetSlot}
          defaultSkillId={createResourceState.defaultSkillId}
          onClose={() => setCreateResourceState({ open: false })}
          onCreate={(draft) => {
            const created = upsertLevelUpResource(draft);
            setCreateResourceState({ open: false });
            setSelection({ kind: "resource", id: created.id });
            pushToast(
              created.status === "active"
                ? `Added to Slot ${created.slotIndex}`
                : "Saved to Backlog",
              "success",
            );
          }}
        />
      )}

      {createSkillState.open && (
        <CreateSkillModal
          config={config}
          defaultFamily={createSkillState.defaultFamily}
          onClose={() => setCreateSkillState({ open: false })}
          onCreate={(draft) => {
            const created = upsertLevelUpSkill(draft);
            setCreateSkillState({ open: false });
            setSelection({ kind: "skill", id: created.id });
            pushToast(`Created skill "${created.name}"`, "success");
          }}
        />
      )}

      {optionsOpen && (
        <LevelUpOptionsModal
          config={config}
          onUpdateConfig={updateLevelUpConfig}
          onLoadStarters={() => {
            loadLevelUpStarterData();
            pushToast("Starter examples loaded", "success");
          }}
          onClose={() => setOptionsOpen(false)}
        />
      )}
    </div>
  );
};
