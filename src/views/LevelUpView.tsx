import React, { useCallback, useEffect, useMemo, useState } from "react";
import { MobileNavDrawerTrigger } from "../components/MobileNavContext";
import {
  Archive,
  ArrowRight,
  CheckCircle2,
  Compass as CompassIcon,
  GitBranch,
  Inbox,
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
  getAllLevelUpFamilies,
  getAllResourceFormats,
  getFamilySlotLimit,
  getResourceStaleness,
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
  type LevelUpSkillStatus,
} from "../types/levelUp";
import {
  ActiveSlotCard,
  BacklogResourceRow,
  ResourceFormatIcon,
} from "../components/level-up/LevelUpResourceCard";
import { DraggableFamilyTabStrip } from "../components/level-up/DraggableFamilyTabStrip";
import { DropActionPill } from "../components/level-up/DragDockBar";
import {
  LevelUpSkillInspector,
} from "../components/level-up/LevelUpInspector";
import { LevelUpResourceModal } from "../components/level-up/LevelUpResourceModal";
import { CreateSkillFullModal } from "../components/level-up/LevelUpSkillCreateModal";
import {
  CreateFamilyModal,
  DropResourceModal,
  LevelUpOptionsModal,
  LogSessionModal,
  SwapSlotModal,
} from "../components/level-up/LevelUpModals";
import { SkillTreeView } from "../components/level-up/SkillTreeView";
import { LevelUpCellDrawer } from "../components/level-up/LevelUpCellDrawer";
import {
  createDefaultCompass,
  normalizeLevelUpCompass,
} from "../lib/compassUtils";
import { CompassView } from "../components/level-up/compass/CompassView";
import { CompassInspector } from "../components/level-up/compass/CompassInspector";
import type { CompassSelection } from "../components/level-up/compass/CompassTypes";

type FamilyTab = "all" | "unassigned" | LevelUpFamily;

const DRAWER_WIDTH_STORAGE_KEY = "kanso_levelup_drawer_width_v1";
const SUBVIEW_STORAGE_KEY = "kanso_levelup_subview_v1";
const FAMILY_TAB_STORAGE_KEY = "kanso_levelup_family_tab_v1";
const DEFAULT_DRAWER_WIDTH = 480;
const MIN_DRAWER_WIDTH = 360;
const MAX_DRAWER_WIDTH = 760;

function clampDrawerWidth(width: number): number {
  return Math.max(MIN_DRAWER_WIDTH, Math.min(MAX_DRAWER_WIDTH, Math.round(width)));
}

function readStoredDrawerWidth(): number {
  try {
    const raw = window.localStorage.getItem(DRAWER_WIDTH_STORAGE_KEY);
    if (!raw) return DEFAULT_DRAWER_WIDTH;
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? clampDrawerWidth(parsed) : DEFAULT_DRAWER_WIDTH;
  } catch {
    return DEFAULT_DRAWER_WIDTH;
  }
}

function readStoredSubView(): LevelUpSubView {
  try {
    const raw = window.localStorage.getItem(SUBVIEW_STORAGE_KEY);
    if (
      raw === "compass" ||
      raw === "cockpit" ||
      raw === "skill-tree" ||
      raw === "archive"
    ) {
      return raw;
    }
    return "cockpit";
  } catch {
    return "cockpit";
  }
}

function readStoredFamilyTab(): FamilyTab {
  try {
    const raw = window.localStorage.getItem(FAMILY_TAB_STORAGE_KEY);
    return raw && raw.trim() ? raw : "all";
  } catch {
    return "all";
  }
}

type LevelUpSubView = "compass" | "cockpit" | "skill-tree" | "archive";
type CellRef = {
  family: LevelUpFamily;
  domain: string;
  level: LevelUpSkillLevel;
};
type InspectorSelection =
  | { kind: "skill"; id: string }
  | ({ kind: "cell" } & CellRef)
  | { kind: "compass"; selection: CompassSelection }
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
    createLevelUpFamily,
    reorderLevelUpFamilies,
    reorderLevelUpDomains,
    moveLevelUpDomain,
    batchUpdateLevelUpSkills,
    updateLevelUpConfig,
    updateLevelUpCompass,
    loadLevelUpStarterData,
    loadArchitectAiSkillPack,
    loadFamilySkillPack,
    mirrorProofOfWorkToAchievement,
    sendLevelUpNextStepToFocus,
  } = useWorkspace();

  const resources = workspace.levelUpResources ?? [];
  const skills = workspace.levelUpSkills ?? [];
  const config = workspace.levelUpConfig ?? createDefaultLevelUpConfig();
  const compass = useMemo(
    () =>
      workspace.levelUpCompass
        ? normalizeLevelUpCompass(workspace.levelUpCompass)
        : createDefaultCompass(),
    [workspace.levelUpCompass],
  );

  const families = useMemo(
    () => getAllLevelUpFamilies(config, skills, resources),
    [config, skills, resources],
  );

  const [subView, setSubView] = useState<LevelUpSubView>(readStoredSubView);
  const [selection, setSelection] = useState<InspectorSelection>(null);
  const [returnCell, setReturnCell] = useState<CellRef | null>(null);
  const [familyTab, setFamilyTab] = useState<FamilyTab>(readStoredFamilyTab);
  const [dragResourceId, setDragResourceId] = useState<string | null>(null);
  const [unassignedDropHot, setUnassignedDropHot] = useState(false);

  useEffect(() => {
    try {
      window.localStorage.setItem(SUBVIEW_STORAGE_KEY, subView);
    } catch {
      // Ignore storage quota errors
    }
  }, [subView]);

  useEffect(() => {
    try {
      window.localStorage.setItem(FAMILY_TAB_STORAGE_KEY, familyTab);
    } catch {
      // Ignore storage quota errors
    }
  }, [familyTab]);

  useEffect(() => {
    if (
      familyTab !== "all" &&
      familyTab !== "unassigned" &&
      families.length > 0 &&
      !families.includes(familyTab)
    ) {
      setFamilyTab("all");
    }
  }, [familyTab, families]);
  const [searchQuery, setSearchQuery] = useState("");
  const [backlogFormatFilter, setBacklogFormatFilter] = useState<string>("all");
  const [backlogTimingTab, setBacklogTimingTab] = useState<"all" | "just-in-time" | "just-in-case">("all");
  const [archiveTab, setArchiveTab] = useState<"completed" | "dropped">("completed");

  const [optionsOpen, setOptionsOpen] = useState(false);
  const [createFamilyOpen, setCreateFamilyOpen] = useState(false);
  const [resourceModal, setResourceModal] = useState<{
    id: string;
    autoFocusTitle: boolean;
  } | null>(null);
  const [createSkillState, setCreateSkillState] = useState<{
    open: boolean;
    defaultFamily?: LevelUpFamily;
    defaultDomain?: string;
    defaultLevel?: LevelUpSkillLevel;
    defaultStatus?: LevelUpSkillStatus;
  }>({ open: false });
  const [swapIncoming, setSwapIncoming] = useState<LevelUpResource | null>(null);
  const [logSessionTarget, setLogSessionTarget] = useState<LevelUpResource | null>(null);
  const [dropTarget, setDropTarget] = useState<LevelUpResource | null>(null);

  const openCreateResourceModal = useCallback(
    (opts?: {
      targetSlot?: number | null;
      defaultFamily?: LevelUpFamily | null;
      defaultSkillId?: string | null;
    }) => {
      const initialSkill = opts?.defaultSkillId
        ? skills.find((s) => s.id === opts.defaultSkillId)
        : undefined;
      const resolvedFamily: LevelUpFamily | null =
        opts?.defaultFamily !== undefined
          ? opts.defaultFamily
          : initialSkill
            ? initialSkill.family
            : families[0] ?? null;
      const created = upsertLevelUpResource({
        title: "Untitled",
        platformOrAuthor: "",
        url: null,
        family: resolvedFamily,
        format: getAllResourceFormats(config)[0] ?? "course",
        type: "just-in-time",
        mode: "learn",
        status: opts?.targetSlot ? "active" : "backlog",
        slotIndex: opts?.targetSlot ?? null,
        skillIds: opts?.defaultSkillId ? [opts.defaultSkillId] : [],
      });
      setResourceModal({ id: created.id, autoFocusTitle: true });
    },
    [skills, families, config, upsertLevelUpResource],
  );

  const openResourceModal = useCallback((id: string) => {
    setResourceModal({ id, autoFocusTitle: false });
  }, []);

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

  const [drawerWidth, setDrawerWidth] = useState<number>(readStoredDrawerWidth);
  const [isResizingDrawer, setIsResizingDrawer] = useState(false);

  useEffect(() => {
    try {
      window.localStorage.setItem(DRAWER_WIDTH_STORAGE_KEY, String(drawerWidth));
    } catch {
      // Ignore storage quota errors
    }
  }, [drawerWidth]);

  const startDrawerResize = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.button !== 0) return;
      e.preventDefault();
      const startX = e.clientX;
      const startWidth = drawerWidth;
      const prevCursor = document.body.style.cursor;
      const prevUserSelect = document.body.style.userSelect;
      document.body.style.cursor = "col-resize";
      document.body.style.userSelect = "none";
      setIsResizingDrawer(true);

      const handleMove = (ev: PointerEvent) => {
        setDrawerWidth(clampDrawerWidth(startWidth + (startX - ev.clientX)));
      };

      const handleUp = () => {
        window.removeEventListener("pointermove", handleMove);
        window.removeEventListener("pointerup", handleUp);
        window.removeEventListener("pointercancel", handleUp);
        document.body.style.cursor = prevCursor;
        document.body.style.userSelect = prevUserSelect;
        setIsResizingDrawer(false);
      };

      window.addEventListener("pointermove", handleMove);
      window.addEventListener("pointerup", handleUp);
      window.addEventListener("pointercancel", handleUp);
    },
    [drawerWidth],
  );

  const handleDrawerResizeKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        setDrawerWidth((w) => clampDrawerWidth(w + 24));
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        setDrawerWidth((w) => clampDrawerWidth(w - 24));
      } else if (e.key === "Home") {
        e.preventDefault();
        setDrawerWidth(DEFAULT_DRAWER_WIDTH);
      }
    },
    [],
  );

  const closeDrawer = () => {
    setSelection(null);
    setReturnCell(null);
  };

  // Consume deep links from Global Search and Notes [[wikilinks]]
  useEffect(() => {
    const applyJump = (payload: DomainJumpPayload | null) => {
      if (!payload || payload.viewId !== "level-up") return;
      if (payload.subView === "compass") {
        setSubView("compass");
      } else if (payload.subView === "skill-tree") {
        setSubView("skill-tree");
      } else if (payload.subView === "archive") {
        setSubView("archive");
      } else if (payload.subView === "cockpit") {
        setSubView("cockpit");
      }
      if (payload.sourceKind === "level_up_skill") {
        const hit = skills.find((s) => s.id === payload.sourceId);
        if (hit) {
          setFamilyTab(hit.family);
          setSubView("skill-tree");
          setSelection({ kind: "skill", id: hit.id });
        }
      } else if (payload.sourceKind === "level_up_resource") {
        const hit = resources.find((r) => r.id === payload.sourceId);
        if (hit) {
          setFamilyTab(hit.family ? hit.family : "unassigned");
          if (hit.status === "completed") {
            setSubView("archive");
            setArchiveTab("completed");
          } else if (hit.status === "dropped") {
            setSubView("archive");
            setArchiveTab("dropped");
          } else {
            setSubView("cockpit");
          }
          openResourceModal(hit.id);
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

  const resourceBelongsToTab = (r: LevelUpResource, tab: FamilyTab): boolean => {
    if (tab === "all") return true;
    if (tab === "unassigned") return !r.family;
    return r.family === tab;
  };

  const unassignedResources = useMemo(
    () => resources.filter((r) => !r.family),
    [resources],
  );
  const unassignedOpenCount = useMemo(
    () =>
      unassignedResources.filter(
        (r) => r.status === "active" || r.status === "backlog",
      ).length,
    [unassignedResources],
  );

  const familyStats = useMemo(() => {
    const stats = new Map<
      LevelUpFamily,
      {
        active: LevelUpResource[];
        backlogJit: number;
        backlogJic: number;
        backlogTotal: number;
        skillCount: number;
        slotLimit: number;
      }
    >();
    for (const fam of families) {
      stats.set(fam, {
        active: [],
        backlogJit: 0,
        backlogJic: 0,
        backlogTotal: 0,
        skillCount: 0,
        slotLimit: getFamilySlotLimit(config, fam),
      });
    }
    for (const sk of skills) {
      const bucket = stats.get(sk.family);
      if (bucket) bucket.skillCount += 1;
    }
    for (const r of resources) {
      if (!r.family) continue;
      const bucket = stats.get(r.family);
      if (!bucket) continue;
      if (r.status === "active") {
        bucket.active.push(r);
      } else if (r.status === "backlog") {
        bucket.backlogTotal += 1;
        if (r.type === "just-in-time") bucket.backlogJit += 1;
        else bucket.backlogJic += 1;
      }
    }
    for (const bucket of stats.values()) {
      bucket.active.sort((a, b) => (a.slotIndex ?? 99) - (b.slotIndex ?? 99));
    }
    return stats;
  }, [families, skills, resources, config]);

  const totalActiveCount = useMemo(
    () => resources.filter((r) => r.status === "active").length,
    [resources],
  );
  const totalBacklogCount = useMemo(
    () => resources.filter((r) => r.status === "backlog").length,
    [resources],
  );
  const totalSlotCapacity = useMemo(
    () => families.reduce((acc, fam) => acc + getFamilySlotLimit(config, fam), 0),
    [families, config],
  );

  // Scoped active resources & slots for the currently selected cockpit tab
  const currentScopeFamily: LevelUpFamily | null =
    familyTab === "all" || familyTab === "unassigned" ? null : familyTab;
  const currentScopeSlotLimit = getFamilySlotLimit(config, currentScopeFamily);

  const scopedActiveResources = useMemo(
    () =>
      resources.filter(
        (r) => r.status === "active" && resourceBelongsToTab(r, familyTab),
      ),
    [resources, familyTab],
  );

  const slotResources: Array<LevelUpResource | null> = useMemo(() => {
    const slots: Array<LevelUpResource | null> = Array.from(
      { length: currentScopeSlotLimit },
      () => null,
    );
    const overflow: LevelUpResource[] = [];
    for (const r of scopedActiveResources) {
      if (
        r.slotIndex &&
        r.slotIndex >= 1 &&
        r.slotIndex <= currentScopeSlotLimit &&
        slots[r.slotIndex - 1] === null
      ) {
        slots[r.slotIndex - 1] = r;
      } else {
        overflow.push(r);
      }
    }
    for (const r of overflow) {
      const freeIdx = slots.findIndex((s) => s === null);
      if (freeIdx !== -1) slots[freeIdx] = r;
    }
    return slots;
  }, [scopedActiveResources, currentScopeSlotLimit]);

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
      (r.family ?? "").toLowerCase().includes(q) ||
      skillNames.toLowerCase().includes(q) ||
      (r.reason ?? "").toLowerCase().includes(q)
    );
  };

  const backlogAll = useMemo(
    () =>
      resources
        .filter((r) => r.status === "backlog")
        .filter((r) => resourceBelongsToTab(r, familyTab))
        .filter(matchesSearch)
        .filter((r) => backlogFormatFilter === "all" || r.format === backlogFormatFilter),
    [resources, familyTab, searchQuery, backlogFormatFilter, skillsById],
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
        .filter((r) => resourceBelongsToTab(r, familyTab))
        .filter(matchesSearch)
        .sort((a, b) => (b.completedAt ?? b.updatedAt).localeCompare(a.completedAt ?? a.updatedAt)),
    [resources, familyTab, searchQuery, skillsById],
  );

  const droppedResources = useMemo(
    () =>
      resources
        .filter((r) => r.status === "dropped")
        .filter((r) => resourceBelongsToTab(r, familyTab))
        .filter(matchesSearch)
        .sort((a, b) => (b.droppedAt ?? b.updatedAt).localeCompare(a.droppedAt ?? a.updatedAt)),
    [resources, familyTab, searchQuery, skillsById],
  );

  const selectedModalResource = useMemo(
    () =>
      resourceModal
        ? resources.find((r) => r.id === resourceModal.id) ?? null
        : null,
    [resourceModal, resources],
  );

  const selectedSkill = useMemo(
    () =>
      selection?.kind === "skill"
        ? skills.find((s) => s.id === selection.id) ?? null
        : null,
    [selection, skills],
  );

  const skillTreeFamilyFilter: "all" | LevelUpFamily =
    familyTab === "all" || familyTab === "unassigned" ? "all" : familyTab;

  const swapScopeActiveResources = useMemo(() => {
    if (!swapIncoming) return [];
    const fam = swapIncoming.family ?? null;
    return resources.filter(
      (r) => r.status === "active" && (r.family ?? null) === fam,
    );
  }, [swapIncoming, resources]);

  const swapScopeLimit = swapIncoming
    ? getFamilySlotLimit(config, swapIncoming.family ?? null)
    : 3;

  const handleActivate = (resource: LevelUpResource) => {
    const fam = resource.family ?? null;
    const famLimit = getFamilySlotLimit(config, fam);
    const famActiveCount = resources.filter(
      (r) => r.status === "active" && (r.family ?? null) === fam,
    ).length;
    if (famActiveCount >= famLimit && resource.status !== "active") {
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

  const handleAssignResourceFamily = (resourceId: string, nextFamily: LevelUpFamily | null) => {
    const target = resources.find((r) => r.id === resourceId);
    if (!target) return;
    const prevFamily = target.family ?? null;
    if (prevFamily === nextFamily) return;

    const destLimit = getFamilySlotLimit(config, nextFamily);
    const destActiveCount = resources.filter(
      (r) =>
        r.id !== target.id &&
        r.status === "active" &&
        (r.family ?? null) === nextFamily,
    ).length;

    upsertLevelUpResource({
      ...target,
      family: nextFamily,
    });

    const destLabel = nextFamily ?? "Unassigned";
    if (target.status === "active" && destActiveCount >= destLimit) {
      pushToast(`Moved "${target.title}" to ${destLabel} Backlog (slots full)`);
    } else {
      pushToast(`Moved "${target.title}" to ${destLabel}`, "success");
    }
  };

  const handleJumpToSkill = (skillId: string) => {
    const target = skillsById.get(skillId);
    if (!target) return;
    setFamilyTab(target.family);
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

  const compassSnapshotCounts = useMemo(() => {
    let focusCount = 0;
    let recentLogsCount = 0;
    let achievementsCount = 0;
    for (const entry of workspace.entries) {
      if (entry.isAchievement) {
        achievementsCount += 1;
      }
      if (entry.archived) continue;
      if (entry.type === "task" && !entry.completed && entry.focusBucket) {
        focusCount += 1;
      } else if (
        entry.type === "log" ||
        entry.type === "event" ||
        entry.type === "timeblock"
      ) {
        recentLogsCount += 1;
      }
    }
    return { focusCount, recentLogsCount, achievementsCount };
  }, [workspace.entries]);

  const handleJumpToFamily = useCallback(
    (family: string, target: "skill-tree" | "cockpit") => {
      setFamilyTab(family);
      setSubView(target);
      setSelection(null);
      setReturnCell(null);
    },
    [],
  );

  const handleJumpToList = useCallback(
    (listId: string) => {
      const firstItem = workspace.listItems.find((it) => it.listId === listId);
      if (firstItem && onJumpToListItem) {
        onJumpToListItem(firstItem.id);
        return;
      }
      emitDomainJump({
        sourceKind: "list_item",
        sourceId: firstItem?.id ?? listId,
        viewId: "lists",
        listId,
      });
      onNavigateView?.("lists");
    },
    [workspace.listItems, onJumpToListItem, onNavigateView],
  );

  const handleJumpToCompassView = useCallback(
    (view: "focus" | "timeline" | "achievements" | "lists") => {
      onNavigateView?.(view);
    },
    [onNavigateView],
  );

  const handleJumpToCompassNote = useCallback(
    (noteId: string) => {
      onJumpToNote?.(noteId);
    },
    [onJumpToNote],
  );

  const isSplitActive = config.splitView && subView === "cockpit";

  const renderFamilyTabsBar = () => (
    <DraggableFamilyTabStrip
      pinnedStart={
        <button
          type="button"
          onClick={() => setFamilyTab("all")}
          className="relative h-10 px-3 text-xs font-medium whitespace-nowrap cursor-pointer transition-colors inline-flex items-center gap-1.5 shrink-0"
          style={{
            color: familyTab === "all" ? "var(--text-primary)" : "var(--text-muted)",
          }}
        >
          <span>All</span>
          <span
            className="text-[10px] tabular-nums"
            style={{ color: familyTab === "all" ? "var(--accent)" : "var(--text-muted)" }}
          >
            {totalActiveCount}/{totalSlotCapacity} · {totalBacklogCount}
          </span>
          {familyTab === "all" && (
            <span
              className="absolute inset-x-2 bottom-0 h-[2px] rounded-t-full"
              style={{ backgroundColor: "var(--accent)" }}
            />
          )}
        </button>
      }
      items={families.map((fam) => {
        const stat = familyStats.get(fam);
        const activeCount = stat?.active.length ?? 0;
        const limit = stat?.slotLimit ?? 3;
        const backlogCount = stat?.backlogTotal ?? 0;
        return {
          id: fam,
          label: fam,
          meta: `${activeCount}/${limit} · ${backlogCount}`,
          active: familyTab === fam,
        };
      })}
      pinnedAfterFamilies={
        (unassignedResources.length > 0 ||
          familyTab === "unassigned" ||
          Boolean(dragResourceId)) ? (
          <button
            type="button"
            onClick={() => setFamilyTab("unassigned")}
            onDragOver={(e) => {
              if (!dragResourceId) return;
              e.preventDefault();
              e.dataTransfer.dropEffect = "move";
              if (!unassignedDropHot) setUnassignedDropHot(true);
            }}
            onDragLeave={() => {
              if (unassignedDropHot) setUnassignedDropHot(false);
            }}
            onDrop={(e) => {
              e.preventDefault();
              const rid =
                dragResourceId || e.dataTransfer.getData("text/kanso-resource");
              setUnassignedDropHot(false);
              setDragResourceId(null);
              if (rid) handleAssignResourceFamily(rid, null);
            }}
            className="relative h-10 px-3 text-xs font-medium whitespace-nowrap cursor-pointer transition-colors inline-flex items-center gap-1.5 shrink-0 rounded-t-md"
            style={{
              color: unassignedDropHot
                ? "var(--accent)"
                : familyTab === "unassigned"
                  ? "var(--text-primary)"
                  : "var(--text-muted)",
              backgroundColor: unassignedDropHot
                ? "var(--accent-soft)"
                : undefined,
              outline: unassignedDropHot
                ? "1.5px dashed var(--accent)"
                : undefined,
            }}
          >
            <Inbox className="w-3 h-3 shrink-0" />
            <span>Unassigned</span>
            {unassignedDropHot ? (
              <DropActionPill label="Unassign" tone="accent" />
            ) : (
              <span
                className="text-[10px] tabular-nums"
                style={{
                  color:
                    familyTab === "unassigned" ? "var(--accent)" : "var(--warning)",
                }}
              >
                {unassignedOpenCount}
              </span>
            )}
            {familyTab === "unassigned" && (
              <span
                className="absolute inset-x-2 bottom-0 h-[2px] rounded-t-full"
                style={{ backgroundColor: "var(--accent)" }}
              />
            )}
          </button>
        ) : undefined
      }
      onSelect={(fam) => setFamilyTab(fam)}
      onReorder={(nextOrder) => reorderLevelUpFamilies(nextOrder)}
      onCreateFamily={() => setCreateFamilyOpen(true)}
      externalDragActive={Boolean(dragResourceId)}
      externalDragLabel="Move here"
      onExternalDropOnFamily={(fam, e) => {
        const rid =
          dragResourceId || e.dataTransfer.getData("text/kanso-resource");
        setDragResourceId(null);
        setUnassignedDropHot(false);
        if (rid) handleAssignResourceFamily(rid, fam);
      }}
    />
  );

  const renderAllFamiliesOverview = () => (
    <div className="space-y-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2
            className="text-sm font-semibold"
            style={{ color: "var(--text-primary)" }}
          >
            Family Cockpits
          </h2>
          <p className="text-xs mt-0.5" style={{ color: "var(--text-muted)" }}>
            Each skill family keeps its own active rotation, slot limit, and backlog.
          </p>
        </div>
        <span
          className="text-[11px] tabular-nums"
          style={{ color: "var(--text-muted)" }}
        >
          {totalActiveCount}/{totalSlotCapacity} active · {totalBacklogCount} queued
        </span>
      </div>

      <div
        className={`grid gap-3.5 ${
          isSplitActive
            ? "grid-cols-1 xl:grid-cols-2"
            : "grid-cols-1 md:grid-cols-2"
        }`}
      >
        {families.map((fam) => {
          const stat = familyStats.get(fam);
          const activeList = stat?.active ?? [];
          const limit = stat?.slotLimit ?? 3;
          const backlogJitCount = stat?.backlogJit ?? 0;
          const backlogJicCount = stat?.backlogJic ?? 0;
          const skillCount = stat?.skillCount ?? 0;

          return (
            <div
              key={fam}
              onClick={() => setFamilyTab(fam)}
              className="rounded-xl border p-4 flex flex-col gap-3 cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
              style={{
                borderColor: "var(--border-subtle)",
                backgroundColor: "var(--bg-surface)",
              }}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3
                    className="text-sm font-semibold truncate"
                    style={{ color: "var(--text-primary)" }}
                  >
                    {fam}
                  </h3>
                  <div
                    className="text-[11px] mt-0.5 tabular-nums flex flex-wrap items-center gap-x-2"
                    style={{ color: "var(--text-muted)" }}
                  >
                    <span>
                      {activeList.length}/{limit} active
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {backlogJitCount} JIT · {backlogJicCount} JIC
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{skillCount} skills</span>
                  </div>
                </div>
                <span
                  className="inline-flex items-center gap-1 text-[11px] font-medium shrink-0"
                  style={{ color: "var(--accent)" }}
                >
                  <span>Open</span>
                  <ArrowRight className="w-3 h-3" />
                </span>
              </div>

              {/* Compact slot fill bar */}
              <div className="flex items-center gap-1">
                {Array.from({ length: limit }, (_, idx) => {
                  const filled = idx < activeList.length;
                  return (
                    <span
                      key={idx}
                      className="h-1.5 flex-1 rounded-full"
                      style={{
                        backgroundColor: filled
                          ? "var(--accent)"
                          : "var(--bg-surface-subtle)",
                      }}
                    />
                  );
                })}
              </div>

              {/* Active resource previews */}
              {activeList.length === 0 ? (
                <p
                  className="text-xs py-1"
                  style={{ color: "var(--text-muted)" }}
                >
                  No active resources yet — open cockpit to pull from backlog.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {activeList.slice(0, 4).map((res) => {
                    const staleness = getResourceStaleness(
                      res,
                      config.quietDays,
                      config.staleDays,
                    ).state;
                    const dotColor =
                      staleness === "stale"
                        ? "var(--danger)"
                        : staleness === "quiet"
                          ? "var(--warning)"
                          : "var(--success)";
                    return (
                      <div
                        key={res.id}
                        onClick={(e) => {
                          e.stopPropagation();
                          setFamilyTab(fam);
                          openResourceModal(res.id);
                        }}
                        className="flex items-center justify-between gap-2 text-xs px-2 py-1.5 rounded-lg border hover:border-[var(--border-strong)] transition-colors"
                        style={{
                          borderColor: "var(--border-subtle)",
                          backgroundColor: "var(--bg-canvas)",
                        }}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-1.5 h-1.5 rounded-full shrink-0"
                            style={{ backgroundColor: dotColor }}
                          />
                          <span
                            className="truncate font-medium"
                            style={{ color: "var(--text-primary)" }}
                          >
                            {res.title}
                          </span>
                        </div>
                        <span
                          className="text-[11px] tabular-nums shrink-0"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {res.progressPercent}%
                        </span>
                      </div>
                    );
                  })}
                  {activeList.length > 4 && (
                    <div
                      className="text-[11px] pl-2"
                      style={{ color: "var(--text-muted)" }}
                    >
                      +{activeList.length - 4} more active
                    </div>
                  )}
                </div>
              )}

              <div className="pt-1 flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  onClick={() =>
                    openCreateResourceModal({
                      defaultFamily: fam,
                    })
                  }
                  className="h-7 px-2.5 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer hover:bg-[var(--bg-canvas)]"
                  style={{
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-secondary)",
                    backgroundColor: "var(--bg-canvas)",
                  }}
                >
                  <Plus className="w-3 h-3" />
                  <span>Add Resource</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {unassignedResources.length > 0 && (
        <div
          onClick={() => setFamilyTab("unassigned")}
          className="rounded-xl border border-dashed px-4 py-3 flex items-center justify-between gap-3 cursor-pointer hover:bg-[var(--bg-surface-hover)]"
          style={{
            borderColor: "var(--warning)",
            backgroundColor: "var(--bg-surface)",
          }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <Inbox className="w-4 h-4 shrink-0" style={{ color: "var(--warning)" }} />
            <div className="min-w-0">
              <div
                className="text-xs font-semibold"
                style={{ color: "var(--text-primary)" }}
              >
                {unassignedOpenCount} unassigned resource
                {unassignedOpenCount === 1 ? "" : "s"}
              </div>
              <div className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                Review and assign items without a skill family cockpit.
              </div>
            </div>
          </div>
          <span
            className="text-xs font-medium inline-flex items-center gap-1 shrink-0"
            style={{ color: "var(--accent)" }}
          >
            <span>Open bucket</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </span>
        </div>
      )}
    </div>
  );

  const renderCockpit = () => {
    const slotGridClass = isSplitActive
      ? currentScopeSlotLimit === 1
        ? "grid-cols-1"
        : currentScopeSlotLimit === 2
          ? "grid-cols-1 xl:grid-cols-2"
          : "grid-cols-1 xl:grid-cols-2 2xl:grid-cols-3"
      : currentScopeSlotLimit === 1
        ? "grid-cols-1 max-w-md"
        : currentScopeSlotLimit === 2
          ? "grid-cols-1 md:grid-cols-2"
          : currentScopeSlotLimit === 4
            ? "grid-cols-1 md:grid-cols-2 xl:grid-cols-4"
            : "grid-cols-1 md:grid-cols-3";

    return (
      <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
        {renderFamilyTabsBar()}

        <div className="flex-1 min-h-0 overflow-y-auto p-4 pb-20 sm:p-5 space-y-6">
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
                Each skill family gets its own active rotation and backlog. Separate just-in-time needs from just-in-case saves, and map real skills in your Skill Tree.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() =>
                    openCreateResourceModal({
                      targetSlot: 1,
                      defaultFamily: families[0] ?? null,
                    })
                  }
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
          ) : familyTab === "all" ? (
            renderAllFamiliesOverview()
          ) : (
            <>
              {familyTab === "unassigned" && (
                <div
                  className="rounded-xl border border-dashed px-4 py-3 text-xs flex flex-wrap items-center justify-between gap-2"
                  style={{
                    borderColor: "var(--border-strong)",
                    backgroundColor: "var(--bg-surface)",
                    color: "var(--text-secondary)",
                  }}
                >
                  <span>
                    Resources here aren&apos;t assigned to a family cockpit yet. Use{" "}
                    <strong style={{ color: "var(--text-primary)" }}>Assign family…</strong>{" "}
                    or open a resource to move it.
                  </span>
                </div>
              )}

              {/* Hero Active Rotation Section (scoped to selected family or unassigned) */}
              <section className="space-y-3">
                <div className="flex items-baseline justify-between gap-2">
                  <div className="flex items-baseline gap-2.5">
                    <h2
                      className="text-sm font-semibold"
                      style={{ color: "var(--text-primary)" }}
                    >
                      {familyTab === "unassigned"
                        ? "Unassigned Active Rotation"
                        : `${familyTab} · Active Rotation`}
                    </h2>
                    <span
                      className="text-xs tabular-nums"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {scopedActiveResources.length}/{currentScopeSlotLimit} slots filled
                    </span>
                  </div>
                  <span
                    className="text-[11px] hidden sm:inline"
                    style={{ color: "var(--text-muted)" }}
                  >
                    One in, one out · Quiet {config.quietDays}d · Stale {config.staleDays}d
                  </span>
                </div>

                <div className={`grid gap-3.5 ${slotGridClass}`}>
                  {Array.from({ length: currentScopeSlotLimit }, (_, idx) => {
                    const slotIndex = idx + 1;
                    const slotRes = slotResources[idx];
                    return (
                      <div
                        key={slotIndex}
                        draggable={Boolean(slotRes)}
                        onDragStart={(e) => {
                          if (!slotRes) return;
                          setDragResourceId(slotRes.id);
                          e.dataTransfer.setData("text/kanso-resource", slotRes.id);
                          e.dataTransfer.effectAllowed = "move";
                        }}
                        onDragEnd={() => {
                          setDragResourceId(null);
                          setUnassignedDropHot(false);
                        }}
                        className={slotRes && dragResourceId === slotRes.id ? "opacity-45" : ""}
                      >
                        <ActiveSlotCard
                          slotIndex={slotIndex}
                          resource={slotRes}
                          skillsById={skillsById}
                          quietDays={config.quietDays}
                          staleDays={config.staleDays}
                          selected={resourceModal?.id === slotRes?.id}
                          onSelect={(id) => openResourceModal(id)}
                          onAddIntoSlot={(slot) =>
                            openCreateResourceModal({
                              targetSlot: slot,
                              defaultFamily: currentScopeFamily,
                            })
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
                      </div>
                    );
                  })}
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
                          <div
                            key={res.id}
                            draggable
                            onDragStart={(e) => {
                              setDragResourceId(res.id);
                              e.dataTransfer.setData("text/kanso-resource", res.id);
                              e.dataTransfer.effectAllowed = "move";
                            }}
                            onDragEnd={() => {
                              setDragResourceId(null);
                              setUnassignedDropHot(false);
                            }}
                            className={dragResourceId === res.id ? "opacity-45" : ""}
                          >
                            <BacklogResourceRow
                              resource={res}
                              skillsById={skillsById}
                              selected={resourceModal?.id === res.id}
                              onSelect={(id) => openResourceModal(id)}
                              onActivate={handleActivate}
                              onRequestDrop={(r) => setDropTarget(r)}
                              onJumpToSkill={handleJumpToSkill}
                              assignableFamilies={
                                familyTab === "unassigned" ? families : undefined
                              }
                              onAssignFamily={
                                familyTab === "unassigned"
                                  ? handleAssignResourceFamily
                                  : undefined
                              }
                            />
                          </div>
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
                          <div
                            key={res.id}
                            draggable
                            onDragStart={(e) => {
                              setDragResourceId(res.id);
                              e.dataTransfer.setData("text/kanso-resource", res.id);
                              e.dataTransfer.effectAllowed = "move";
                            }}
                            onDragEnd={() => {
                              setDragResourceId(null);
                              setUnassignedDropHot(false);
                            }}
                            className={dragResourceId === res.id ? "opacity-45" : ""}
                          >
                            <BacklogResourceRow
                              resource={res}
                              skillsById={skillsById}
                              muted
                              selected={resourceModal?.id === res.id}
                              onSelect={(id) => openResourceModal(id)}
                              onActivate={handleActivate}
                              onRequestDrop={(r) => setDropTarget(r)}
                              onJumpToSkill={handleJumpToSkill}
                              assignableFamilies={
                                familyTab === "unassigned" ? families : undefined
                              }
                              onAssignFamily={
                                familyTab === "unassigned"
                                  ? handleAssignResourceFamily
                                  : undefined
                              }
                            />
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      </div>
    );
  };

  const renderArchive = () => {
    const items = archiveTab === "completed" ? completedResources : droppedResources;
    return (
      <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
        {renderFamilyTabsBar()}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 pb-20 sm:p-5 space-y-4">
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
                  onClick={() => openResourceModal(res.id)}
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
        className="px-2.5 sm:px-5 py-2 sm:py-2.5 border-b flex items-center justify-between gap-2 shrink-0"
        style={{
          borderColor: "var(--border-subtle)",
          backgroundColor: "var(--bg-surface)",
        }}
      >
        <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
          <MobileNavDrawerTrigger />
          <h1
            className="hidden sm:block text-base font-semibold tracking-tight shrink-0"
            style={{ color: "var(--text-primary)" }}
          >
            Level-Up
          </h1>

          {/* Segmented Sub-View Switcher (single scrollable bar on mobile) */}
          <div
            className="flex items-center p-0.5 rounded-lg border min-w-0 max-w-full overflow-x-auto no-scrollbar"
            style={{
              borderColor: "var(--border-subtle)",
              backgroundColor: "var(--bg-canvas)",
            }}
          >
            <button
              type="button"
              onClick={() => setSubView("compass")}
              className="h-7 px-2 sm:px-2.5 rounded-md text-[11px] sm:text-xs font-medium inline-flex items-center gap-1 sm:gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
              style={{
                backgroundColor:
                  subView === "compass" ? "var(--bg-elevated)" : "transparent",
                color:
                  subView === "compass" ? "var(--text-primary)" : "var(--text-muted)",
                boxShadow: subView === "compass" ? "var(--shadow-card)" : "none",
              }}
            >
              <CompassIcon className="w-3.5 h-3.5 shrink-0" />
              <span>Compass</span>
            </button>
            <button
              type="button"
              onClick={() => setSubView("cockpit")}
              className="h-7 px-2 sm:px-2.5 rounded-md text-[11px] sm:text-xs font-medium inline-flex items-center gap-1 sm:gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
              style={{
                backgroundColor:
                  subView === "cockpit" ? "var(--bg-elevated)" : "transparent",
                color:
                  subView === "cockpit" ? "var(--text-primary)" : "var(--text-muted)",
                boxShadow: subView === "cockpit" ? "var(--shadow-card)" : "none",
              }}
            >
              <Target className="w-3.5 h-3.5 shrink-0" />
              <span>Cockpit</span>
            </button>
            <button
              type="button"
              onClick={() => setSubView("skill-tree")}
              className="h-7 px-2 sm:px-2.5 rounded-md text-[11px] sm:text-xs font-medium inline-flex items-center gap-1 sm:gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
              style={{
                backgroundColor:
                  subView === "skill-tree" ? "var(--bg-elevated)" : "transparent",
                color:
                  subView === "skill-tree" ? "var(--text-primary)" : "var(--text-muted)",
                boxShadow: subView === "skill-tree" ? "var(--shadow-card)" : "none",
              }}
            >
              <GitBranch className="w-3.5 h-3.5 shrink-0" />
              <span className="sm:hidden">Tree</span>
              <span className="hidden sm:inline">Skill Tree</span>
            </button>
            <button
              type="button"
              onClick={() => setSubView("archive")}
              className="h-7 px-2 sm:px-2.5 rounded-md text-[11px] sm:text-xs font-medium inline-flex items-center gap-1 sm:gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
              style={{
                backgroundColor:
                  subView === "archive" ? "var(--bg-elevated)" : "transparent",
                color:
                  subView === "archive" ? "var(--text-primary)" : "var(--text-muted)",
                boxShadow: subView === "archive" ? "var(--shadow-card)" : "none",
              }}
            >
              <Archive className="w-3.5 h-3.5 shrink-0" />
              <span>Archive</span>
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {subView === "compass" ? null : subView === "skill-tree" ? (
            <button
              type="button"
              onClick={() =>
                setCreateSkillState({
                  open: true,
                  defaultFamily:
                    skillTreeFamilyFilter === "all"
                      ? families[0] ?? "AI & Technology"
                      : skillTreeFamilyFilter,
                })
              }
              className="hidden sm:inline-flex h-8 px-3 rounded-lg text-xs font-medium items-center justify-center gap-1.5 cursor-pointer"
              style={{ backgroundColor: "var(--accent)", color: "var(--accent-fg)" }}
              aria-label="New Skill"
              title="New Skill"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              <span>New Skill</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() =>
                openCreateResourceModal({
                  defaultFamily:
                    familyTab === "unassigned"
                      ? null
                      : familyTab === "all"
                        ? families[0] ?? null
                        : familyTab,
                })
              }
              className="hidden sm:inline-flex h-8 px-3 rounded-lg text-xs font-medium items-center justify-center gap-1.5 cursor-pointer"
              style={{ backgroundColor: "var(--accent)", color: "var(--accent-fg)" }}
              aria-label="Add Resource"
              title="Add Resource"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              <span>Add Resource</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setOptionsOpen(true)}
            className="h-8 w-8 rounded-lg border flex items-center justify-center cursor-pointer hover:bg-[var(--bg-surface-hover)] shrink-0"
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
          {subView === "compass" && (
            <CompassView
              compass={compass}
              selection={selection?.kind === "compass" ? selection.selection : null}
              families={families}
              skills={skills}
              resources={resources}
              lists={workspace.lists}
              listItems={workspace.listItems}
              notes={allNotes}
              focusCount={compassSnapshotCounts.focusCount}
              recentLogsCount={compassSnapshotCounts.recentLogsCount}
              achievementsCount={compassSnapshotCounts.achievementsCount}
              onSelect={(sel) => {
                setReturnCell(null);
                setSelection(sel ? { kind: "compass", selection: sel } : null);
              }}
              onUpdateCompass={updateLevelUpCompass}
              onJumpToFamily={handleJumpToFamily}
              onJumpToList={handleJumpToList}
              onJumpToNote={handleJumpToCompassNote}
              onJumpToView={handleJumpToCompassView}
              onToast={pushToast}
            />
          )}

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
                  families={families}
                  selectedSkillId={
                    selection?.kind === "skill" ? selection.id : null
                  }
                  activeFamilyFilter={skillTreeFamilyFilter}
                  onFamilyFilterChange={(next) => setFamilyTab(next)}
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
                  onAddSkill={(fam, dom, lvl, status) =>
                    setCreateSkillState({
                      open: true,
                      defaultFamily: fam,
                      defaultDomain: dom,
                      defaultLevel: lvl,
                      defaultStatus: status,
                    })
                  }
                  onAddDomain={(fam, domainName) => {
                    const clean = domainName.trim();
                    if (!clean) return;
                    const current = config.domainsByFamily[fam] ?? [];
                    if (current.some((d) => d.toLowerCase() === clean.toLowerCase())) {
                      pushToast(`Domain "${clean}" already exists in ${fam}`, "neutral");
                      return;
                    }
                    updateLevelUpConfig({
                      domainsByFamily: {
                        ...config.domainsByFamily,
                        [fam]: [...current, clean],
                      },
                    });
                    pushToast(`Added domain "${clean}" to ${fam}`, "success");
                  }}
                  onReorderFamilies={(nextOrder) => reorderLevelUpFamilies(nextOrder)}
                  onReorderDomains={(fam, nextDomains) =>
                    reorderLevelUpDomains(fam, nextDomains)
                  }
                  onMoveDomain={(fromFam, domainName, toFam, targetIdx) => {
                    const res = moveLevelUpDomain(fromFam, domainName, toFam, targetIdx);
                    if (res.moved) {
                      pushToast(
                        res.reason === "merged"
                          ? `Merged "${domainName}" into "${res.domain}" under ${toFam}`
                          : `Moved "${domainName}" to ${toFam}`,
                        "success",
                      );
                    }
                  }}
                  onBatchUpdateSkills={(updates) => batchUpdateLevelUpSkills(updates)}
                  onNotify={(msg, tone) => pushToast(msg, tone ?? "neutral")}
                  onCreateFamily={() => setCreateFamilyOpen(true)}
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
                families={families}
                selectedSkillId={
                  selection?.kind === "skill" ? selection.id : null
                }
                activeFamilyFilter={skillTreeFamilyFilter}
                onFamilyFilterChange={(next) => setFamilyTab(next)}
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
                onAddSkill={(fam, dom, lvl, status) =>
                  setCreateSkillState({
                    open: true,
                    defaultFamily: fam,
                    defaultDomain: dom,
                    defaultLevel: lvl,
                    defaultStatus: status,
                  })
                }
                onAddDomain={(fam, domainName) => {
                  const clean = domainName.trim();
                  if (!clean) return;
                  const current = config.domainsByFamily[fam] ?? [];
                  if (current.some((d) => d.toLowerCase() === clean.toLowerCase())) {
                    pushToast(`Domain "${clean}" already exists in ${fam}`, "neutral");
                    return;
                  }
                  updateLevelUpConfig({
                    domainsByFamily: {
                      ...config.domainsByFamily,
                      [fam]: [...current, clean],
                    },
                  });
                  pushToast(`Added domain "${clean}" to ${fam}`, "success");
                }}
                onReorderFamilies={(nextOrder) => reorderLevelUpFamilies(nextOrder)}
                onReorderDomains={(fam, nextDomains) =>
                  reorderLevelUpDomains(fam, nextDomains)
                }
                onMoveDomain={(fromFam, domainName, toFam, targetIdx) => {
                  const res = moveLevelUpDomain(fromFam, domainName, toFam, targetIdx);
                  if (res.moved) {
                    pushToast(
                      res.reason === "merged"
                        ? `Merged "${domainName}" into "${res.domain}" under ${toFam}`
                        : `Moved "${domainName}" to ${toFam}`,
                      "success",
                    );
                  }
                }}
                onBatchUpdateSkills={(updates) => batchUpdateLevelUpSkills(updates)}
                onNotify={(msg, tone) => pushToast(msg, tone ?? "neutral")}
                onCreateFamily={() => setCreateFamilyOpen(true)}
              />
            </div>
          )}

          {subView === "archive" && renderArchive()}
        </div>

        {/* Mobile Floating + Circle Button (replaces header + button on small screens) */}
        {subView !== "compass" &&
          !(
            selectedSkill ||
            selection?.kind === "cell" ||
            selection?.kind === "compass"
          ) && (
            <button
              type="button"
              onClick={() => {
                if (subView === "skill-tree") {
                  setCreateSkillState({
                    open: true,
                    defaultFamily:
                      skillTreeFamilyFilter === "all"
                        ? families[0] ?? "AI & Technology"
                        : skillTreeFamilyFilter,
                  });
                } else {
                  openCreateResourceModal({
                    defaultFamily:
                      familyTab === "unassigned"
                        ? null
                        : familyTab === "all"
                          ? families[0] ?? null
                          : familyTab,
                  });
                }
              }}
              className="sm:hidden absolute right-4 bottom-4 z-20 h-11 w-11 rounded-full inline-flex items-center justify-center cursor-pointer transition-transform active:scale-95"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-fg)",
                boxShadow: "var(--shadow-popover)",
              }}
              aria-label={subView === "skill-tree" ? "New Skill" : "Add Resource"}
              title={subView === "skill-tree" ? "New Skill" : "Add Resource"}
            >
              <Plus className="w-5 h-5" />
            </button>
          )}

        {/* Right Overlay Drawer (Skills, Cell Drawer, Compass; Resources use the wide modal) */}
        {(selectedSkill ||
          selection?.kind === "cell" ||
          selection?.kind === "compass") && (
          <aside
            className="fixed inset-0 z-50 w-full h-full lg:inset-y-0 lg:left-auto lg:right-0 lg:z-30 lg:w-[var(--lu-drawer-w)] lg:max-w-[92vw] lg:absolute lg:border-l flex flex-col min-h-0 overflow-hidden"
            style={
              {
                "--lu-drawer-w": `${drawerWidth}px`,
                backgroundColor: "var(--bg-surface)",
                borderColor: isResizingDrawer
                  ? "var(--accent)"
                  : "var(--border-subtle)",
                boxShadow: "var(--shadow-popover)",
              } as React.CSSProperties
            }
          >
            {/* Desktop Left-Edge Resize Handle (double-click resets to 480px) */}
            <div
              role="separator"
              aria-orientation="vertical"
              aria-label="Resize inspector drawer"
              aria-valuemin={MIN_DRAWER_WIDTH}
              aria-valuemax={MAX_DRAWER_WIDTH}
              aria-valuenow={drawerWidth}
              tabIndex={0}
              onPointerDown={startDrawerResize}
              onDoubleClick={() => setDrawerWidth(DEFAULT_DRAWER_WIDTH)}
              onKeyDown={handleDrawerResizeKeyDown}
              title="Drag to resize · Double-click to reset (480px)"
              className="hidden lg:flex absolute inset-y-0 left-0 w-2 z-40 cursor-col-resize items-stretch justify-start group focus:outline-none"
            >
              <div
                className="w-[2px] h-full transition-colors duration-150 group-hover:bg-[var(--accent)] group-focus-visible:bg-[var(--accent)]"
                style={{
                  backgroundColor: isResizingDrawer
                    ? "var(--accent)"
                    : "transparent",
                }}
              />
            </div>

            {selection?.kind === "compass" ? (
              <CompassInspector
                compass={compass}
                selection={selection.selection}
                families={families}
                lists={workspace.lists}
                listItems={workspace.listItems}
                notes={allNotes}
                onClose={closeDrawer}
                onUpdateCompass={updateLevelUpCompass}
                onJumpToNote={handleJumpToCompassNote}
                onJumpToList={handleJumpToList}
                onJumpToFamily={handleJumpToFamily}
                onJumpToView={handleJumpToCompassView}
              />
            ) : selection?.kind === "cell" ? (
              <LevelUpCellDrawer
                key={`${selection.family}::${selection.domain}::${selection.level}`}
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
                onAddSkill={() =>
                  setCreateSkillState({
                    open: true,
                    defaultFamily: selection.family,
                    defaultDomain: selection.domain,
                    defaultLevel: selection.level,
                  })
                }
                onClose={closeDrawer}
              />
            ) : selectedSkill ? (
              <LevelUpSkillInspector
                key={selectedSkill.id}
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
                onBatchUpdateSkills={(updates) => batchUpdateLevelUpSkills(updates)}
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
                  openResourceModal(resourceId);
                }}
                onAddResourceForSkill={(skillId) =>
                  openCreateResourceModal({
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
          activeResources={swapScopeActiveResources}
          slotLimit={swapScopeLimit}
          familyLabel={swapIncoming.family ?? "Unassigned"}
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

      {selectedModalResource && (
        <LevelUpResourceModal
          key={selectedModalResource.id}
          resource={selectedModalResource}
          config={config}
          allSkills={skills}
          books={workspace.books}
          notes={allNotes}
          aiChats={workspace.aiChats ?? []}
          lists={workspace.lists}
          listItems={workspace.listItems}
          autoFocusTitle={resourceModal?.autoFocusTitle}
          onClose={() => setResourceModal(null)}
          onUpdate={(patch) => {
            if (
              "family" in patch &&
              (patch.family ?? null) !== (selectedModalResource.family ?? null)
            ) {
              handleAssignResourceFamily(
                selectedModalResource.id,
                patch.family ?? null,
              );
              const rest = { ...patch };
              delete rest.family;
              if (Object.keys(rest).length > 0) {
                upsertLevelUpResource({
                  ...selectedModalResource,
                  ...rest,
                  family: patch.family ?? null,
                });
              }
              return;
            }
            upsertLevelUpResource({ ...selectedModalResource, ...patch });
          }}
          onDelete={(id) => {
            deleteLevelUpResource(id);
            setResourceModal(null);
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
          onJumpToNote={onJumpToNote}
        />
      )}

      {createSkillState.open && (
        <CreateSkillFullModal
          config={config}
          families={families}
          allSkills={skills}
          allResources={resources}
          habits={workspace.habits}
          defaultFamily={createSkillState.defaultFamily}
          defaultDomain={createSkillState.defaultDomain}
          defaultLevel={createSkillState.defaultLevel}
          defaultStatus={createSkillState.defaultStatus}
          onClose={() => setCreateSkillState({ open: false })}
          onCreate={(draft, linkedResourceIds, subSkillIds) => {
            const created = upsertLevelUpSkill(draft);
            if (subSkillIds && subSkillIds.length > 0) {
              batchUpdateLevelUpSkills(
                subSkillIds
                  .filter((id) => id !== created.id)
                  .map((id) => ({ id, patch: { parentSkillId: created.id } })),
              );
            }
            if (linkedResourceIds.length > 0) {
              for (const rid of linkedResourceIds) {
                const res = resources.find((r) => r.id === rid);
                if (!res || res.skillIds.includes(created.id)) continue;
                upsertLevelUpResource({
                  ...res,
                  skillIds: [...res.skillIds, created.id],
                });
              }
            }
            pushToast(`Created skill "${created.name || "Untitled Skill"}"`, "success");
          }}
        />
      )}

      {createFamilyOpen && (
        <CreateFamilyModal
          existingFamilies={families}
          onClose={() => setCreateFamilyOpen(false)}
          onCreate={(name, initialDomain) => {
            const result = createLevelUpFamily(name, initialDomain);
            setCreateFamilyOpen(false);
            if (result.created) {
              setFamilyTab(result.family);
              pushToast(
                `Created "${result.family}" with 3 starter empty skills`,
                "success",
              );
            } else if (result.family) {
              setFamilyTab(result.family);
              pushToast(`"${result.family}" already exists`);
            }
          }}
        />
      )}

      {optionsOpen && (
        <LevelUpOptionsModal
          config={config}
          families={families}
          onUpdateConfig={updateLevelUpConfig}
          onLoadArchitectPack={() => {
            const res = loadArchitectAiSkillPack();
            pushToast(
              `Loaded ${res.addedSkillsCount} skills across ${res.addedDomainsCount} domains into AI & Technology`,
              "success",
            );
          }}
          onLoadFamilyPack={(packId) => {
            const res = loadFamilySkillPack(packId);
            if (res.addedSkillsCount > 0) {
              pushToast(
                `Loaded ${res.addedSkillsCount} skills across ${res.addedDomainsCount} domains into ${res.family}`,
                "success",
              );
            }
          }}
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
