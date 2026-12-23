import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  BookOpen,
  ChevronDown,
  ChevronRight,
  GitBranch,
  GripVertical,
  Plus,
  Trophy,
  X,
} from "lucide-react";
import {
  SKILL_LEVELS,
  SKILL_LEVEL_LABELS,
  SKILL_STATUS_LABELS,
  type LevelUpSkillLevel,
  type LevelUpSkillNode,
  type LevelUpSkillStatus,
} from "../../types/levelUp";
import {
  arrayMoveItem,
  compareSkillsByManualOrder,
  getSkillLevelIndex,
  wouldCreateSkillCycle,
} from "../../lib/levelUpUtils";
import { getSkillAccentColor, SkillRankEmblem } from "./SkillRankEmblem";
import type { SkillDensity, SkillGroupBy } from "./SkillTreeConstellationMap";
import {
  buildSubSkillCountMap,
  computeSkillReorderUpdates,
  getSkillDropIntent,
  type SkillDropIntent,
} from "./levelUpDnd";
import { useDragAutoScroll } from "./useDragAutoScroll";
import { DragDockBar, DropActionPill } from "./DragDockBar";

export type SkillThenBy = "none" | SkillGroupBy | "level";

const STATUS_SORT_ORDER: Record<LevelUpSkillStatus, number> = {
  "leveling-up": 0,
  "self-identity": 1,
  locked: 2,
};

interface SkillTreeDocumentModeProps {
  skills: LevelUpSkillNode[];
  allSkills?: LevelUpSkillNode[];
  groupBy: SkillGroupBy;
  thenBy: SkillThenBy;
  density: SkillDensity;
  showBadges: boolean;
  selectedSkillId: string | null;
  proofCountBySkill: Map<string, number>;
  resourceCountBySkill: Map<string, number>;
  families?: string[];
  domainsByFamily?: Record<string, string[]>;
  activeFamilyFilter?: string;
  isFiltering?: boolean;
  onSelectSkill: (id: string) => void;
  onAddSkill?: (
    family?: string,
    domain?: string,
    level?: LevelUpSkillLevel,
    status?: LevelUpSkillStatus,
  ) => void;
  onAddDomain?: (family: string, domainName: string) => void;
  onReorderFamilies?: (orderedFamilies: string[]) => void;
  onReorderDomains?: (family: string, orderedDomains: string[]) => void;
  onMoveDomain?: (
    fromFamily: string,
    domainName: string,
    toFamily: string,
    targetIndex?: number,
  ) => void;
  onBatchUpdateSkills?: (
    updates: Array<{ id: string; patch: Partial<LevelUpSkillNode> }>,
  ) => void;
  onNotify?: (message: string, tone?: "neutral" | "success" | "warning") => void;
}

function getGroupMeta(
  sk: LevelUpSkillNode,
  by: SkillGroupBy | "level",
): { rawKey: string; label: string } {
  if (by === "family") return { rawKey: sk.family, label: sk.family };
  if (by === "status") {
    return { rawKey: sk.status, label: SKILL_STATUS_LABELS[sk.status] };
  }
  if (by === "level") {
    return { rawKey: sk.level, label: SKILL_LEVEL_LABELS[sk.level] };
  }
  return { rawKey: sk.domain, label: sk.domain };
}

function sortSkillBucket(items: LevelUpSkillNode[]): LevelUpSkillNode[] {
  return items.slice().sort(compareSkillsByManualOrder);
}

function compareGroupEntries(
  by: SkillGroupBy | "level",
  a: { rawKey: string; label: string },
  b: { rawKey: string; label: string },
  orderHint?: string[],
): number {
  if (by === "status") {
    return (
      (STATUS_SORT_ORDER[a.rawKey as LevelUpSkillStatus] ?? 99) -
      (STATUS_SORT_ORDER[b.rawKey as LevelUpSkillStatus] ?? 99)
    );
  }
  if (by === "level") {
    return (
      SKILL_LEVELS.indexOf(a.rawKey as LevelUpSkillLevel) -
      SKILL_LEVELS.indexOf(b.rawKey as LevelUpSkillLevel)
    );
  }
  if (orderHint && orderHint.length > 0) {
    const idxA = orderHint.indexOf(a.rawKey);
    const idxB = orderHint.indexOf(b.rawKey);
    const rankA = idxA === -1 ? 9999 : idxA;
    const rankB = idxB === -1 ? 9999 : idxB;
    if (rankA !== rankB) return rankA - rankB;
  }
  return a.label.localeCompare(b.label);
}

interface SkillTreeBucket {
  roots: LevelUpSkillNode[];
  childrenByParent: Map<string, LevelUpSkillNode[]>;
}

function buildContainerSkillTree(items: LevelUpSkillNode[]): SkillTreeBucket {
  const sorted = sortSkillBucket(items);
  const localIds = new Set(sorted.map((s) => s.id));
  const childrenByParent = new Map<string, LevelUpSkillNode[]>();
  const roots: LevelUpSkillNode[] = [];

  for (const sk of sorted) {
    const pid = sk.parentSkillId;
    if (pid && pid !== sk.id && localIds.has(pid)) {
      const list = childrenByParent.get(pid);
      if (list) list.push(sk);
      else childrenByParent.set(pid, [sk]);
    } else {
      roots.push(sk);
    }
  }
  return { roots, childrenByParent };
}

export const SkillTreeDocumentMode: React.FC<SkillTreeDocumentModeProps> = ({
  skills,
  allSkills,
  groupBy,
  thenBy,
  density,
  showBadges,
  selectedSkillId,
  proofCountBySkill,
  resourceCountBySkill,
  families = [],
  domainsByFamily = {},
  activeFamilyFilter = "all",
  isFiltering = false,
  onSelectSkill,
  onAddSkill,
  onAddDomain,
  onReorderFamilies,
  onReorderDomains,
  onMoveDomain,
  onBatchUpdateSkills,
  onNotify,
}) => {
  const fullSkills = allSkills ?? skills;
  const subSkillCounts = useMemo(
    () => buildSubSkillCountMap(fullSkills),
    [fullSkills],
  );
  const effectiveThenBy: SkillThenBy = thenBy === groupBy ? "none" : thenBy;

  const groups = useMemo(() => {
    const map = new Map<
      string,
      { rawKey: string; label: string; items: LevelUpSkillNode[] }
    >();
    if (!isFiltering && groupBy === "family") {
      const scopeFamilies =
        activeFamilyFilter === "all" ? families : [activeFamilyFilter];
      for (const fam of scopeFamilies) {
        map.set(fam, { rawKey: fam, label: fam, items: [] });
      }
    }
    for (const sk of skills) {
      const meta = getGroupMeta(sk, groupBy);
      const bucket = map.get(meta.rawKey);
      if (bucket) bucket.items.push(sk);
      else map.set(meta.rawKey, { ...meta, items: [sk] });
    }
    if (!isFiltering && groupBy === "domain") {
      const scopeFamilies =
        activeFamilyFilter === "all" ? families : [activeFamilyFilter];
      for (const fam of scopeFamilies) {
        for (const dom of domainsByFamily[fam] ?? []) {
          if (!map.has(dom)) {
            map.set(dom, { rawKey: dom, label: dom, items: [] });
          }
        }
      }
    }
    const orderHint =
      groupBy === "family"
        ? families
        : groupBy === "domain" && activeFamilyFilter !== "all"
          ? domainsByFamily[activeFamilyFilter] ?? []
          : undefined;
    return Array.from(map.values())
      .map((entry) => ({
        rawKey: entry.rawKey,
        key: entry.label,
        items: sortSkillBucket(entry.items),
      }))
      .sort((a, b) =>
        compareGroupEntries(
          groupBy,
          { rawKey: a.rawKey, label: a.key },
          { rawKey: b.rawKey, label: b.key },
          orderHint,
        ),
      );
  }, [
    skills,
    groupBy,
    isFiltering,
    activeFamilyFilter,
    families,
    domainsByFamily,
  ]);

  const [activeGroupKey, setActiveGroupKey] = useState<string>("all");
  const [collapsedSubgroups, setCollapsedSubgroups] = useState<Set<string>>(
    () => new Set(),
  );
  const [collapsedParents, setCollapsedParents] = useState<Set<string>>(
    () => new Set(),
  );
  const [addingDomainChapterKey, setAddingDomainChapterKey] = useState<
    string | null
  >(null);
  const [newDomainName, setNewDomainName] = useState("");
  const [newDomainFamily, setNewDomainFamily] = useState("");

  // Drag state — Skills
  const [dragSkillId, setDragSkillId] = useState<string | null>(null);
  const [skillDropTarget, setSkillDropTarget] = useState<{
    id: string;
    intent: SkillDropIntent;
  } | null>(null);

  // Drag state — Sidebar Chapters (Families or single-family Domains)
  const [dragChapterKey, setDragChapterKey] = useState<string | null>(null);
  const [chapterDropTarget, setChapterDropTarget] = useState<{
    key: string;
    side: "before" | "after";
  } | null>(null);

  // Drag state — Domain Sub-sections (reorder within family or move across families)
  const [dragDomainInfo, setDragDomainInfo] = useState<{
    family: string;
    domain: string;
  } | null>(null);
  const [domainDropTarget, setDomainDropTarget] = useState<{
    family: string;
    domain: string;
    side: "before" | "after";
  } | null>(null);
  const [familyDropHot, setFamilyDropHot] = useState<string | null>(null);
  const [sidebarSkillDropHot, setSidebarSkillDropHot] = useState<string | null>(
    null,
  );
  const [containerDropHot, setContainerDropHot] = useState<string | null>(null);

  // Touch drag ghost pill
  const [touchGhost, setTouchGhost] = useState<{
    label: string;
    x: number;
    y: number;
  } | null>(null);

  const sidebarScrollRef = useRef<HTMLElement | null>(null);
  const canvasScrollRef = useRef<HTMLDivElement | null>(null);
  const chapterRefs = useRef(new Map<string, HTMLDivElement>());
  const domainRefs = useRef(new Map<string, HTMLDivElement>());
  const chapterDropRef = useRef(chapterDropTarget);
  chapterDropRef.current = chapterDropTarget;
  const domainDropRef = useRef(domainDropTarget);
  domainDropRef.current = domainDropTarget;
  const familyDropRef = useRef(familyDropHot);
  familyDropRef.current = familyDropHot;
  const groupsRef = useRef(groups);
  groupsRef.current = groups;
  const canDragSidebarChapters =
    (groupBy === "family" && Boolean(onReorderFamilies)) ||
    (groupBy === "domain" &&
      activeFamilyFilter !== "all" &&
      Boolean(onReorderDomains));

  // Smooth edge auto-scroll across both left sidebar and right canvas
  const anyDocDragActive = Boolean(
    dragSkillId || dragChapterKey || dragDomainInfo,
  );
  useDragAutoScroll(anyDocDragActive, () => {
    const out: Array<{ element: HTMLElement; axis: "x" | "y" | "both" }> = [];
    if (sidebarScrollRef.current) {
      out.push({ element: sidebarScrollRef.current, axis: "both" });
    }
    if (canvasScrollRef.current) {
      out.push({ element: canvasScrollRef.current, axis: "y" });
    }
    return out;
  });

  const activeDraggedSkill = useMemo(
    () => (dragSkillId ? fullSkills.find((s) => s.id === dragSkillId) ?? null : null),
    [dragSkillId, fullSkills],
  );

  const resolveDomainFamily = (domainName: string): string | undefined => {
    if (activeFamilyFilter !== "all") return activeFamilyFilter;
    for (const fam of families) {
      if ((domainsByFamily[fam] ?? []).includes(domainName)) return fam;
    }
    const existing = fullSkills.find((s) => s.domain === domainName);
    return existing?.family;
  };

  const getSidebarChapterPatch = (
    chapterRawKey: string,
  ): Partial<LevelUpSkillNode> => {
    if (groupBy === "family") return { family: chapterRawKey };
    if (groupBy === "status") {
      return { status: chapterRawKey as LevelUpSkillStatus };
    }
    const domFam = resolveDomainFamily(chapterRawKey);
    return domFam
      ? { domain: chapterRawKey, family: domFam }
      : { domain: chapterRawKey };
  };

  const isSkillInChapter = (
    sk: LevelUpSkillNode | null,
    chapterRawKey: string,
  ): boolean => {
    if (!sk) return false;
    if (groupBy === "family") return sk.family === chapterRawKey;
    if (groupBy === "status") return sk.status === chapterRawKey;
    return sk.domain === chapterRawKey;
  };

  useEffect(() => {
    const clearAll = () => {
      setDragSkillId(null);
      setSkillDropTarget(null);
      setDragChapterKey(null);
      setChapterDropTarget(null);
      setDragDomainInfo(null);
      setDomainDropTarget(null);
      setFamilyDropHot(null);
      setSidebarSkillDropHot(null);
      setContainerDropHot(null);
      setTouchGhost(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") clearAll();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const openAddDomain = (chapterKey: string, defaultFamily: string) => {
    setAddingDomainChapterKey(chapterKey);
    setNewDomainName("");
    setNewDomainFamily(defaultFamily);
  };

  const cancelAddDomain = () => {
    setAddingDomainChapterKey(null);
    setNewDomainName("");
  };

  const submitAddDomain = (e: React.FormEvent, fallbackFamily: string) => {
    e.preventDefault();
    const clean = newDomainName.trim();
    const targetFam = newDomainFamily || fallbackFamily;
    if (!clean || !targetFam || !onAddDomain) return;
    onAddDomain(targetFam, clean);
    cancelAddDomain();
  };

  const toggleSubgroup = (subId: string) => {
    setCollapsedSubgroups((prev) => {
      const next = new Set(prev);
      if (next.has(subId)) next.delete(subId);
      else next.add(subId);
      return next;
    });
  };

  const toggleParent = (e: React.MouseEvent, parentId: string) => {
    e.stopPropagation();
    setCollapsedParents((prev) => {
      const next = new Set(prev);
      if (next.has(parentId)) next.delete(parentId);
      else next.add(parentId);
      return next;
    });
  };

  const resolvedActiveKey =
    activeGroupKey !== "all" && groups.some((g) => g.rawKey === activeGroupKey)
      ? activeGroupKey
      : "all";

  const visibleGroups =
    resolvedActiveKey === "all"
      ? groups
      : groups.filter((g) => g.rawKey === resolvedActiveKey);

  // Commit sidebar chapter reorder
  const commitChapterReorder = (
    srcKey: string,
    target: { key: string; side: "before" | "after" } | null,
  ) => {
    if (!target || srcKey === target.key) return;
    const keys = groupsRef.current.map((g) => g.rawKey);
    const fromIdx = keys.indexOf(srcKey);
    let toIdx = keys.indexOf(target.key);
    if (fromIdx === -1 || toIdx === -1) return;
    if (target.side === "after") toIdx += 1;
    if (fromIdx < toIdx) toIdx -= 1;
    if (fromIdx === toIdx) return;
    const nextKeys = arrayMoveItem(keys, fromIdx, toIdx);
    if (groupBy === "family") {
      onReorderFamilies?.(nextKeys);
    } else if (groupBy === "domain" && activeFamilyFilter !== "all") {
      onReorderDomains?.(activeFamilyFilter, nextKeys);
    }
  };

  // Commit domain sub-group reorder or cross-family move
  const commitDomainDrop = (
    src: { family: string; domain: string },
    target: { family: string; domain: string; side: "before" | "after" } | null,
    targetFamilyFallback?: string | null,
  ) => {
    if (target) {
      if (src.family === target.family) {
        if (src.domain === target.domain || !onReorderDomains) return;
        const baseList = Array.from(
          new Set([
            ...(domainsByFamily[src.family] ?? []),
            ...fullSkills
              .filter((s) => s.family === src.family)
              .map((s) => s.domain),
          ]),
        );
        const fromIdx = baseList.indexOf(src.domain);
        let toIdx = baseList.indexOf(target.domain);
        if (fromIdx === -1 || toIdx === -1) return;
        if (target.side === "after") toIdx += 1;
        if (fromIdx < toIdx) toIdx -= 1;
        if (fromIdx === toIdx) return;
        onReorderDomains(src.family, arrayMoveItem(baseList, fromIdx, toIdx));
      } else if (onMoveDomain) {
        const toList = domainsByFamily[target.family] ?? [];
        const baseIdx = toList.indexOf(target.domain);
        const insertIdx =
          baseIdx === -1
            ? undefined
            : target.side === "after"
              ? baseIdx + 1
              : baseIdx;
        onMoveDomain(src.family, src.domain, target.family, insertIdx);
      }
      return;
    }

    if (
      targetFamilyFallback &&
      targetFamilyFallback !== src.family &&
      onMoveDomain
    ) {
      onMoveDomain(src.family, src.domain, targetFamilyFallback);
    }
  };

  // Touch drag handler for Sidebar Chapters
  const handleChapterGripPointerDown = (
    e: React.PointerEvent<HTMLSpanElement>,
    key: string,
    label: string,
  ) => {
    if (!canDragSidebarChapters || e.pointerType === "mouse") return;
    e.stopPropagation();
    e.preventDefault();
    setDragChapterKey(key);
    setTouchGhost({ label, x: e.clientX, y: e.clientY });

    const onMove = (ev: PointerEvent) => {
      ev.preventDefault();
      setTouchGhost({ label, x: ev.clientX, y: ev.clientY });
      let hit: { key: string; side: "before" | "after" } | null = null;
      for (const grp of groupsRef.current) {
        if (grp.rawKey === key) continue;
        const el = chapterRefs.current.get(grp.rawKey);
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        if (
          ev.clientY >= rect.top - 4 &&
          ev.clientY <= rect.bottom + 4 &&
          ev.clientX >= rect.left - 8 &&
          ev.clientX <= rect.right + 8
        ) {
          hit = {
            key: grp.rawKey,
            side: ev.clientY < rect.top + rect.height / 2 ? "before" : "after",
          };
          break;
        }
      }
      setChapterDropTarget(hit);
    };

    const finish = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", finish);
      window.removeEventListener("pointercancel", finish);
      commitChapterReorder(key, chapterDropRef.current);
      setDragChapterKey(null);
      setChapterDropTarget(null);
      setTouchGhost(null);
    };

    window.addEventListener("pointermove", onMove, { passive: false });
    window.addEventListener("pointerup", finish);
    window.addEventListener("pointercancel", finish);
  };

  // Touch drag handler for Domain Sub-section Headers
  const handleDomainGripPointerDown = (
    e: React.PointerEvent<HTMLSpanElement>,
    family: string,
    domain: string,
  ) => {
    if ((!onReorderDomains && !onMoveDomain) || e.pointerType === "mouse") {
      return;
    }
    e.stopPropagation();
    e.preventDefault();
    const src = { family, domain };
    setDragDomainInfo(src);
    setTouchGhost({ label: domain, x: e.clientX, y: e.clientY });

    const onMove = (ev: PointerEvent) => {
      ev.preventDefault();
      setTouchGhost({ label: domain, x: ev.clientX, y: ev.clientY });
      let hit: {
        family: string;
        domain: string;
        side: "before" | "after";
      } | null = null;
      for (const [refKey, el] of domainRefs.current.entries()) {
        const [f, d] = refKey.split("::");
        if (f === family && d === domain) continue;
        const rect = el.getBoundingClientRect();
        if (ev.clientY >= rect.top - 4 && ev.clientY <= rect.bottom + 4) {
          hit = {
            family: f,
            domain: d,
            side: ev.clientY < rect.top + rect.height / 2 ? "before" : "after",
          };
          break;
        }
      }
      setDomainDropTarget(hit);
    };

    const finish = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", finish);
      window.removeEventListener("pointercancel", finish);
      commitDomainDrop(src, domainDropRef.current, familyDropRef.current);
      setDragDomainInfo(null);
      setDomainDropTarget(null);
      setFamilyDropHot(null);
      setTouchGhost(null);
    };

    window.addEventListener("pointermove", onMove, { passive: false });
    window.addEventListener("pointerup", finish);
    window.addEventListener("pointercancel", finish);
  };

  // Commit skill drop onto another skill card (before / after / nest)
  const handleSkillDropOnSkill = (
    e: React.DragEvent,
    targetSkill: LevelUpSkillNode,
    siblings: LevelUpSkillNode[],
    intent: SkillDropIntent,
    targetContainerPatch: Partial<LevelUpSkillNode>,
  ) => {
    e.preventDefault();
    e.stopPropagation();
    const srcId = dragSkillId || e.dataTransfer.getData("text/kanso-skill");
    setDragSkillId(null);
    setSkillDropTarget(null);
    if (!srcId || srcId === targetSkill.id || !onBatchUpdateSkills) return;
    const draggedSkill = fullSkills.find((s) => s.id === srcId);
    if (!draggedSkill) return;

    if (intent === "nest") {
      if (wouldCreateSkillCycle(fullSkills, draggedSkill.id, targetSkill.id)) {
        onNotify?.("Cannot nest a skill inside its own sub-skill.", "warning");
        return;
      }
      const nextPatch: Partial<LevelUpSkillNode> = {
        parentSkillId: targetSkill.id,
        family: targetSkill.family,
        domain: targetSkill.domain,
        ...(groupBy === "status" || effectiveThenBy === "status"
          ? { status: targetSkill.status }
          : {}),
        ...(effectiveThenBy === "level" ? { level: targetSkill.level } : {}),
      };
      onBatchUpdateSkills([{ id: draggedSkill.id, patch: nextPatch }]);
      // Ensure target parent is expanded so the newly nested sub-skill is visible
      setCollapsedParents((prev) => {
        if (!prev.has(targetSkill.id)) return prev;
        const next = new Set(prev);
        next.delete(targetSkill.id);
        return next;
      });
      onNotify?.(`Nested "${draggedSkill.name}" under "${targetSkill.name}"`, "success");
      return;
    }

    const nextParentId = targetSkill.parentSkillId ?? null;
    if (
      nextParentId &&
      wouldCreateSkillCycle(fullSkills, draggedSkill.id, nextParentId)
    ) {
      onNotify?.("Cannot move a parent skill inside its own sub-skill.", "warning");
      return;
    }

    const movedPatch: Partial<LevelUpSkillNode> = {
      ...targetContainerPatch,
      parentSkillId: nextParentId,
    };
    const updates = computeSkillReorderUpdates(
      siblings,
      draggedSkill,
      targetSkill.id,
      intent,
      movedPatch,
    );
    onBatchUpdateSkills(updates);
  };

  // Commit skill drop onto a section header or empty zone (moves + promotes to top level)
  const handleSkillDropOnContainer = (
    e: React.DragEvent,
    containerPatch: Partial<LevelUpSkillNode>,
  ) => {
    e.preventDefault();
    const srcId = dragSkillId || e.dataTransfer.getData("text/kanso-skill");
    setDragSkillId(null);
    setSkillDropTarget(null);
    setContainerDropHot(null);
    if (!srcId || !onBatchUpdateSkills) return;
    const draggedSkill = fullSkills.find((s) => s.id === srcId);
    if (!draggedSkill) return;

    onBatchUpdateSkills([
      {
        id: draggedSkill.id,
        patch: {
          ...containerPatch,
          parentSkillId: null,
        },
      },
    ]);
  };

  const renderSkillCardNode = (
    sk: LevelUpSkillNode,
    siblings: LevelUpSkillNode[],
    childrenByParent: Map<string, LevelUpSkillNode[]>,
    containerPatch: Partial<LevelUpSkillNode>,
    depth: number,
  ) => {
    const isSelected = selectedSkillId === sk.id;
    const isDragging = dragSkillId === sk.id;
    const accent = getSkillAccentColor(sk.status);
    const proof = proofCountBySkill.get(sk.id) ?? 0;
    const resCount = resourceCountBySkill.get(sk.id) ?? 0;
    const childList = childrenByParent.get(sk.id) ?? [];
    const totalSubSkills = subSkillCounts.get(sk.id) ?? 0;
    const hasVisibleChildren = childList.length > 0;
    const isParentCollapsed = collapsedParents.has(sk.id);
    const hasBadges =
      showBadges && (proof > 0 || resCount > 0 || totalSubSkills > 0);
    const showFamilyMeta =
      groupBy !== "family" && effectiveThenBy !== "family";
    const showDomainMeta =
      groupBy !== "domain" && effectiveThenBy !== "domain";
    const showStatusMeta =
      groupBy !== "status" && effectiveThenBy !== "status";
    const showLevelMeta = effectiveThenBy !== "level";

    const dropState =
      skillDropTarget?.id === sk.id ? skillDropTarget.intent : null;
    const isInvalidCycle =
      dropState === "nest" &&
      dragSkillId !== null &&
      wouldCreateSkillCycle(fullSkills, dragSkillId, sk.id);
    const layoutMode: "vertical" | "wrapped" =
      depth > 0 ? "vertical" : "wrapped";

    return (
      <div
        key={sk.id}
        className={`relative ${
          depth > 0
            ? "w-full"
            : density === "compact"
              ? hasVisibleChildren
                ? "w-full sm:w-fit max-w-full"
                : "w-fit max-w-full"
              : "w-full"
        }`}
      >
        {/* Insertion line indicators */}
        {dropState === "before" &&
          (layoutMode === "wrapped" ? (
            <span
              aria-hidden="true"
              className="absolute -left-1.5 top-0.5 bottom-0.5 w-[2.5px] rounded-full z-20 pointer-events-none"
              style={{ backgroundColor: "var(--accent)" }}
            />
          ) : (
            <span
              aria-hidden="true"
              className="absolute left-0 right-0 -top-1 h-[2.5px] rounded-full z-20 pointer-events-none"
              style={{ backgroundColor: "var(--accent)" }}
            />
          ))}
        {dropState === "after" &&
          (layoutMode === "wrapped" ? (
            <span
              aria-hidden="true"
              className="absolute -right-1.5 top-0.5 bottom-0.5 w-[2.5px] rounded-full z-20 pointer-events-none"
              style={{ backgroundColor: "var(--accent)" }}
            />
          ) : (
            <span
              aria-hidden="true"
              className="absolute left-0 right-0 -bottom-1 h-[2.5px] rounded-full z-20 pointer-events-none"
              style={{ backgroundColor: "var(--accent)" }}
            />
          ))}

        <article
          draggable={Boolean(onBatchUpdateSkills)}
          onDragStart={(e) => {
            if (!onBatchUpdateSkills) return;
            e.stopPropagation();
            setDragSkillId(sk.id);
            e.dataTransfer.setData("text/kanso-skill", sk.id);
            e.dataTransfer.setData("text/plain", sk.id);
            e.dataTransfer.effectAllowed = "move";
          }}
            onDragEnd={() => {
            setDragSkillId(null);
            setSkillDropTarget(null);
            setSidebarSkillDropHot(null);
            setContainerDropHot(null);
          }}
          onDragOver={(e) => {
            if (!onBatchUpdateSkills || !dragSkillId || dragSkillId === sk.id) {
              return;
            }
            e.preventDefault();
            e.stopPropagation();
            const rect = e.currentTarget.getBoundingClientRect();
            const intent = getSkillDropIntent(
              e.clientX,
              e.clientY,
              rect,
              layoutMode,
            );
            const invalid =
              intent === "nest" &&
              wouldCreateSkillCycle(fullSkills, dragSkillId, sk.id);
            e.dataTransfer.dropEffect = invalid ? "none" : "move";
            if (
              skillDropTarget?.id !== sk.id ||
              skillDropTarget.intent !== intent
            ) {
              setSkillDropTarget({ id: sk.id, intent });
            }
          }}
          onDragLeave={(e) => {
            if (
              e.currentTarget.contains(e.relatedTarget as Node | null)
            ) {
              return;
            }
            if (skillDropTarget?.id === sk.id) setSkillDropTarget(null);
          }}
          onDrop={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const intent = getSkillDropIntent(
              e.clientX,
              e.clientY,
              rect,
              layoutMode,
            );
            handleSkillDropOnSkill(
              e,
              sk,
              siblings,
              intent,
              containerPatch,
            );
          }}
          onClick={() => onSelectSkill(sk.id)}
          className={`rounded-xl border cursor-pointer transition-all hover:bg-[var(--bg-surface-hover)] ${
            isDragging ? "opacity-35 scale-[0.98]" : "opacity-100"
          } ${
            density === "compact"
              ? depth > 0
                ? "w-full px-3 py-1.5"
                : "w-fit max-w-full px-3 py-2"
              : "px-4 py-3 flex flex-col justify-center"
          }`}
          style={{
            borderTopColor: isInvalidCycle
              ? "var(--danger)"
              : dropState === "nest" || isSelected
                ? "var(--accent)"
                : "var(--border-subtle)",
            borderRightColor: isInvalidCycle
              ? "var(--danger)"
              : dropState === "nest" || isSelected
                ? "var(--accent)"
                : "var(--border-subtle)",
            borderBottomColor: isInvalidCycle
              ? "var(--danger)"
              : dropState === "nest" || isSelected
                ? "var(--accent)"
                : "var(--border-subtle)",
            borderLeftWidth: 3,
            borderLeftColor: isInvalidCycle
              ? "var(--danger)"
              : dropState === "nest"
                ? "var(--accent)"
                : accent,
            backgroundColor: isInvalidCycle
              ? "color-mix(in srgb, var(--danger) 12%, transparent)"
              : dropState === "nest"
                ? "var(--accent-soft)"
                : isSelected
                  ? "var(--bg-elevated)"
                  : "var(--bg-surface)",
            boxShadow:
              isInvalidCycle
                ? "0 0 0 2px color-mix(in srgb, var(--danger) 30%, transparent)"
                : dropState === "nest"
                  ? "0 0 0 2px color-mix(in srgb, var(--accent) 28%, transparent)"
                  : undefined,
          }}
          title={
            onBatchUpdateSkills
              ? "Drag edge to reorder · Drag center onto another skill to nest"
              : undefined
          }
        >
          <div className="flex items-start justify-between gap-2.5">
            <div
              className={`flex items-start gap-2 min-w-0 ${
                density === "compact" && depth === 0 ? "" : "flex-1"
              }`}
            >
              {hasVisibleChildren && (
                <button
                  type="button"
                  onClick={(e) => toggleParent(e, sk.id)}
                  className="mt-0.5 -ml-1 w-4 h-4 rounded flex items-center justify-center shrink-0 cursor-pointer hover:bg-[var(--bg-canvas)]"
                  style={{ color: "var(--text-muted)" }}
                  title={
                    isParentCollapsed
                      ? "Expand sub-skills"
                      : "Collapse sub-skills"
                  }
                  aria-expanded={!isParentCollapsed}
                >
                  {isParentCollapsed ? (
                    <ChevronRight className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </button>
              )}
              <div className="mt-0.5 shrink-0">
                <SkillRankEmblem
                  level={sk.level}
                  status={sk.status}
                  size={density === "compact" ? 16 : 18}
                />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 min-w-0">
                  <h4
                    className={`${
                      density === "compact" ? "text-xs" : "text-sm"
                    } font-semibold leading-snug`}
                    style={{ color: "var(--text-primary)" }}
                  >
                    {sk.name}
                  </h4>
                  {dropState === "nest" && (
                    <DropActionPill
                      label={isInvalidCycle ? "Invalid: cycle" : "Sub-skill"}
                      tone={isInvalidCycle ? "danger" : "accent"}
                      className="shrink-0"
                    />
                  )}
                </div>
                {(showStatusMeta ||
                  showLevelMeta ||
                  showFamilyMeta ||
                  showDomainMeta) && (
                  <div
                    className={`${
                      density === "compact" ? "text-[10.5px]" : "text-[11px]"
                    } mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5`}
                    style={{ color: "var(--text-muted)" }}
                  >
                    {showStatusMeta && (
                      <span style={{ color: accent }}>
                        {SKILL_STATUS_LABELS[sk.status]}
                      </span>
                    )}
                    {showLevelMeta && (
                      <>
                        {showStatusMeta && <span aria-hidden="true">·</span>}
                        <span>{SKILL_LEVEL_LABELS[sk.level]}</span>
                      </>
                    )}
                    {showFamilyMeta && (
                      <>
                        {(showStatusMeta || showLevelMeta) && (
                          <span aria-hidden="true">·</span>
                        )}
                        <span>{sk.family}</span>
                      </>
                    )}
                    {showDomainMeta && (
                      <>
                        {(showStatusMeta || showLevelMeta || showFamilyMeta) && (
                          <span aria-hidden="true">·</span>
                        )}
                        <span>{sk.domain}</span>
                      </>
                    )}
                  </div>
                )}
              </div>
            </div>

            {hasBadges && (
              <div
                className="flex items-center gap-2 text-[11px] tabular-nums shrink-0 pl-1"
                style={{ color: "var(--text-muted)" }}
              >
                {proof > 0 && (
                  <span
                    className="inline-flex items-center gap-1"
                    title="Proof of Work"
                  >
                    <Trophy className="w-3 h-3" />
                    {proof}
                  </span>
                )}
                {resCount > 0 && (
                  <span
                    className="inline-flex items-center gap-1"
                    title="Linked resources"
                  >
                    <BookOpen className="w-3 h-3" />
                    {resCount}
                  </span>
                )}
                {totalSubSkills > 0 && (
                  <span
                    className="inline-flex items-center gap-1"
                    title="Sub-skills"
                  >
                    <GitBranch className="w-3 h-3" />
                    {totalSubSkills}
                  </span>
                )}
              </div>
            )}
          </div>
        </article>

        {/* Visually nested Sub-Skills */}
        {hasVisibleChildren && !isParentCollapsed && (
          <div
            className="mt-1.5 ml-4 pl-3 border-l-2 space-y-1.5"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            {childList.map((child) =>
              renderSkillCardNode(
                child,
                childList,
                childrenByParent,
                containerPatch,
                depth + 1,
              ),
            )}
          </div>
        )}
      </div>
    );
  };

  const renderSkillCards = (
    items: LevelUpSkillNode[],
    containerPatch: Partial<LevelUpSkillNode>,
  ) => {
    const { roots, childrenByParent } = buildContainerSkillTree(items);
    return (
      <div
        className={
          density === "compact"
            ? "flex flex-wrap items-start gap-2"
            : "grid grid-cols-[repeat(auto-fill,minmax(min(100%,260px),1fr))] gap-3 items-start"
        }
      >
        {roots.map((sk) =>
          renderSkillCardNode(sk, roots, childrenByParent, containerPatch, 0),
        )}
      </div>
    );
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
      {/* Left Chapter Sidebar */}
      <aside
        ref={sidebarScrollRef}
        className="md:w-60 shrink-0 border-b md:border-b-0 md:border-r overflow-x-auto md:overflow-y-auto px-3 py-2.5 md:py-4 flex md:flex-col gap-1"
        style={{
          borderColor: "var(--border-subtle)",
          backgroundColor: "var(--bg-surface)",
        }}
      >
        <div
          className="hidden md:block px-2 pb-1.5 text-[10px] font-semibold uppercase tracking-wider"
          style={{ color: "var(--text-muted)" }}
        >
          Chapters · {groupBy}
        </div>
        <button
          type="button"
          onClick={() => setActiveGroupKey("all")}
          className="px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center justify-between gap-2 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          style={{
            backgroundColor:
              resolvedActiveKey === "all" ? "var(--accent-soft)" : "transparent",
            color:
              resolvedActiveKey === "all"
                ? "var(--accent)"
                : "var(--text-secondary)",
          }}
        >
          <span>All Sections</span>
          <span className="text-[10.5px] tabular-nums opacity-75">
            {skills.length}
          </span>
        </button>

        {groups.map((grp) => {
          const active = resolvedActiveKey === grp.rawKey;
          const isDragging = dragChapterKey === grp.rawKey;
          const showBefore =
            chapterDropTarget?.key === grp.rawKey &&
            chapterDropTarget.side === "before";
          const showAfter =
            chapterDropTarget?.key === grp.rawKey &&
            chapterDropTarget.side === "after";
          const isFamDropHot =
            groupBy === "family" && familyDropHot === grp.rawKey;
          const isDomSameFamily =
            Boolean(dragDomainInfo) &&
            groupBy === "family" &&
            dragDomainInfo?.family === grp.rawKey;
          const isSkillDropHot = sidebarSkillDropHot === grp.rawKey;
          const isSkillAlreadyInChapter = isSkillInChapter(
            activeDraggedSkill,
            grp.rawKey,
          );
          const isInvalidSidebarDrop =
            (isFamDropHot && isDomSameFamily) ||
            (isSkillDropHot && isSkillAlreadyInChapter);

          return (
            <div
              key={grp.rawKey}
              ref={(node) => {
                if (node) chapterRefs.current.set(grp.rawKey, node);
                else chapterRefs.current.delete(grp.rawKey);
              }}
              draggable={canDragSidebarChapters}
              onDragStart={(e) => {
                if (!canDragSidebarChapters) return;
                setDragChapterKey(grp.rawKey);
                e.dataTransfer.setData("text/kanso-chapter", grp.rawKey);
                e.dataTransfer.effectAllowed = "move";
              }}
              onDragEnd={() => {
                setDragChapterKey(null);
                setChapterDropTarget(null);
              }}
              onDragOver={(e) => {
                // Canvas skill -> left sidebar chapter move
                if (dragSkillId && onBatchUpdateSkills) {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = isSkillAlreadyInChapter
                    ? "none"
                    : "move";
                  if (sidebarSkillDropHot !== grp.rawKey) {
                    setSidebarSkillDropHot(grp.rawKey);
                  }
                  return;
                }
                // Domain -> left sidebar family chapter move
                if (dragDomainInfo && groupBy === "family" && onMoveDomain) {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = isDomSameFamily ? "none" : "move";
                  if (familyDropHot !== grp.rawKey) {
                    setFamilyDropHot(grp.rawKey);
                  }
                  return;
                }
                if (
                  !canDragSidebarChapters ||
                  !dragChapterKey ||
                  dragChapterKey === grp.rawKey
                ) {
                  return;
                }
                e.preventDefault();
                e.dataTransfer.dropEffect = "move";
                const rect = e.currentTarget.getBoundingClientRect();
                const side: "before" | "after" =
                  e.clientY < rect.top + rect.height / 2 ? "before" : "after";
                if (
                  chapterDropTarget?.key !== grp.rawKey ||
                  chapterDropTarget.side !== side
                ) {
                  setChapterDropTarget({ key: grp.rawKey, side });
                }
              }}
              onDragLeave={(e) => {
                if (e.currentTarget.contains(e.relatedTarget as Node | null)) {
                  return;
                }
                if (familyDropHot === grp.rawKey) setFamilyDropHot(null);
                if (sidebarSkillDropHot === grp.rawKey) {
                  setSidebarSkillDropHot(null);
                }
              }}
              onDrop={(e) => {
                // Handle skill dropped from right canvas onto sidebar chapter
                if (dragSkillId && onBatchUpdateSkills) {
                  e.preventDefault();
                  const srcId =
                    dragSkillId || e.dataTransfer.getData("text/kanso-skill");
                  const dragged = fullSkills.find((s) => s.id === srcId);
                  setDragSkillId(null);
                  setSkillDropTarget(null);
                  setSidebarSkillDropHot(null);
                  if (dragged && !isSkillInChapter(dragged, grp.rawKey)) {
                    const patch = getSidebarChapterPatch(grp.rawKey);
                    onBatchUpdateSkills([
                      {
                        id: dragged.id,
                        patch: { ...patch, parentSkillId: null },
                      },
                    ]);
                    onNotify?.(
                      `Moved "${dragged.name}" to ${grp.key}`,
                      "success",
                    );
                  }
                  return;
                }
                // Handle domain dropped from right canvas onto sidebar family chapter
                if (dragDomainInfo && groupBy === "family" && onMoveDomain) {
                  e.preventDefault();
                  if (dragDomainInfo.family !== grp.rawKey) {
                    commitDomainDrop(dragDomainInfo, null, grp.rawKey);
                  }
                  setDragDomainInfo(null);
                  setDomainDropTarget(null);
                  setFamilyDropHot(null);
                  return;
                }
                if (!canDragSidebarChapters) return;
                e.preventDefault();
                const src =
                  dragChapterKey || e.dataTransfer.getData("text/kanso-chapter");
                if (src && src !== grp.rawKey) {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const side: "before" | "after" =
                    e.clientY < rect.top + rect.height / 2 ? "before" : "after";
                  commitChapterReorder(src, { key: grp.rawKey, side });
                }
                setDragChapterKey(null);
                setChapterDropTarget(null);
              }}
              className={`group/chap relative flex items-center gap-0.5 rounded-lg shrink-0 transition-all ${
                isDragging ? "opacity-40" : "opacity-100"
              }`}
              style={{
                backgroundColor: isInvalidSidebarDrop
                  ? "color-mix(in srgb, var(--danger) 12%, transparent)"
                  : isFamDropHot || isSkillDropHot
                    ? "var(--accent-soft)"
                    : undefined,
                outline: isInvalidSidebarDrop
                  ? "1.5px solid var(--danger)"
                  : isFamDropHot || isSkillDropHot
                    ? "1.5px dashed var(--accent)"
                    : undefined,
              }}
            >
              {showBefore && (
                <span
                  aria-hidden="true"
                  className="absolute left-1 right-1 -top-0.5 h-[2px] rounded-full z-10 pointer-events-none"
                  style={{ backgroundColor: "var(--accent)" }}
                />
              )}
              {showAfter && (
                <span
                  aria-hidden="true"
                  className="absolute left-1 right-1 -bottom-0.5 h-[2px] rounded-full z-10 pointer-events-none"
                  style={{ backgroundColor: "var(--accent)" }}
                />
              )}
              {canDragSidebarChapters && (
                <span
                  onPointerDown={(e) =>
                    handleChapterGripPointerDown(e, grp.rawKey, grp.key)
                  }
                  className="hidden md:inline-flex items-center justify-center w-4 h-6 cursor-grab active:cursor-grabbing touch-none opacity-35 group-hover/chap:opacity-80 hover:!opacity-100 shrink-0"
                  style={{ color: "var(--text-muted)" }}
                  title="Drag to reorder chapter"
                  aria-hidden="true"
                >
                  <GripVertical className="w-3 h-3" />
                </span>
              )}
              <button
                type="button"
                onClick={() => setActiveGroupKey(grp.rawKey)}
                className="flex-1 min-w-0 px-2 py-1.5 rounded-lg text-xs font-medium flex items-center justify-between gap-2 whitespace-nowrap cursor-pointer transition-colors"
                style={{
                  backgroundColor:
                    isInvalidSidebarDrop || isFamDropHot || isSkillDropHot
                      ? "transparent"
                      : active
                        ? "var(--accent-soft)"
                        : "transparent",
                  color: isInvalidSidebarDrop
                    ? "var(--danger)"
                    : active || isFamDropHot || isSkillDropHot
                      ? "var(--accent)"
                      : "var(--text-secondary)",
                }}
              >
                <span className="truncate">{grp.key}</span>
                {isSkillDropHot ? (
                  <DropActionPill
                    label={isSkillAlreadyInChapter ? "Current" : "Move here"}
                    tone={isSkillAlreadyInChapter ? "danger" : "accent"}
                  />
                ) : isFamDropHot ? (
                  <DropActionPill
                    label={isDomSameFamily ? "Current" : "Move domain"}
                    tone={isDomSameFamily ? "danger" : "accent"}
                  />
                ) : (
                  <span className="text-[10.5px] tabular-nums opacity-75">
                    {grp.items.length}
                  </span>
                )}
              </button>
            </div>
          );
        })}
      </aside>

      {/* Right Full-Width Document Canvas */}
      <div
        ref={canvasScrollRef}
        className={`flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 py-5 ${
          anyDocDragActive ? "pb-44" : "pb-24"
        }`}
      >
        <div className="w-full space-y-8">
          {visibleGroups.map((grp) => {
            const first = grp.items[0];
            const avg =
              grp.items.length > 0
                ? (
                    grp.items.reduce(
                      (acc, sk) => acc + getSkillLevelIndex(sk.level) + 1,
                      0,
                    ) / grp.items.length
                  ).toFixed(1)
                : "—";

            const subGroups =
              effectiveThenBy === "none"
                ? null
                : (() => {
                    const subMap = new Map<
                      string,
                      {
                        rawKey: string;
                        label: string;
                        items: LevelUpSkillNode[];
                      }
                    >();
                    for (const sk of grp.items) {
                      const meta = getGroupMeta(sk, effectiveThenBy);
                      const bucket = subMap.get(meta.rawKey);
                      if (bucket) bucket.items.push(sk);
                      else subMap.set(meta.rawKey, { ...meta, items: [sk] });
                    }
                    if (
                      !isFiltering &&
                      groupBy === "family" &&
                      effectiveThenBy === "domain"
                    ) {
                      for (const dom of domainsByFamily[grp.rawKey] ?? []) {
                        if (!subMap.has(dom)) {
                          subMap.set(dom, { rawKey: dom, label: dom, items: [] });
                        }
                      }
                    }
                    const subOrderHint =
                      groupBy === "family" && effectiveThenBy === "domain"
                        ? domainsByFamily[grp.rawKey] ?? []
                        : effectiveThenBy === "family"
                          ? families
                          : undefined;
                    return Array.from(subMap.values())
                      .map((entry) => ({
                        rawKey: entry.rawKey,
                        label: entry.label,
                        items: sortSkillBucket(entry.items),
                      }))
                      .sort((a, b) =>
                        compareGroupEntries(
                          effectiveThenBy,
                          a,
                          b,
                          subOrderHint,
                        ),
                      );
                  })();

            const defaultChapterFamily =
              groupBy === "family"
                ? grp.rawKey
                : first?.family ??
                  (activeFamilyFilter !== "all"
                    ? activeFamilyFilter
                    : families[0] ?? "");
            const isAddingDomainHere = addingDomainChapterKey === grp.rawKey;

            const chapterContainerPatch: Partial<LevelUpSkillNode> = {
              ...(groupBy === "family" ? { family: grp.rawKey } : {}),
              ...(groupBy === "domain" ? { domain: grp.rawKey } : {}),
              ...(groupBy === "status"
                ? { status: grp.rawKey as LevelUpSkillStatus }
                : {}),
            };
            const isChapterFamDropHot =
              groupBy === "family" && familyDropHot === grp.rawKey;
            const isChapterSkillDropHot =
              containerDropHot === `chap::${grp.rawKey}`;

            return (
              <section
                key={grp.rawKey}
                className="space-y-3"
                onDragOver={(e) => {
                  if (
                    dragDomainInfo &&
                    groupBy === "family" &&
                    dragDomainInfo.family !== grp.rawKey &&
                    onMoveDomain
                  ) {
                    e.preventDefault();
                    e.dataTransfer.dropEffect = "move";
                    if (familyDropHot !== grp.rawKey) {
                      setFamilyDropHot(grp.rawKey);
                    }
                  }
                }}
                onDragLeave={(e) => {
                  if (
                    e.currentTarget.contains(e.relatedTarget as Node | null)
                  ) {
                    return;
                  }
                  if (familyDropHot === grp.rawKey) setFamilyDropHot(null);
                }}
                onDrop={(e) => {
                  if (
                    dragDomainInfo &&
                    groupBy === "family" &&
                    dragDomainInfo.family !== grp.rawKey &&
                    onMoveDomain
                  ) {
                    e.preventDefault();
                    commitDomainDrop(dragDomainInfo, null, grp.rawKey);
                    setDragDomainInfo(null);
                    setDomainDropTarget(null);
                    setFamilyDropHot(null);
                  }
                }}
              >
                <div
                  className="pb-2 border-b space-y-2 rounded-t-lg transition-colors"
                  style={{
                    borderColor:
                      isChapterFamDropHot || isChapterSkillDropHot
                        ? "var(--accent)"
                        : "var(--border-subtle)",
                    backgroundColor:
                      isChapterFamDropHot || isChapterSkillDropHot
                        ? "var(--accent-soft)"
                        : undefined,
                  }}
                  onDragOver={(e) => {
                    if (dragSkillId && onBatchUpdateSkills && !subGroups) {
                      e.preventDefault();
                      e.dataTransfer.dropEffect = "move";
                      const cid = `chap::${grp.rawKey}`;
                      if (containerDropHot !== cid) setContainerDropHot(cid);
                    }
                  }}
                  onDragLeave={() => {
                    if (containerDropHot === `chap::${grp.rawKey}`) {
                      setContainerDropHot(null);
                    }
                  }}
                  onDrop={(e) => {
                    if (dragSkillId && onBatchUpdateSkills && !subGroups) {
                      handleSkillDropOnContainer(e, chapterContainerPatch);
                    }
                  }}
                >
                  <div className="flex items-baseline justify-between gap-3">
                    <div className="min-w-0">
                      <h3
                        className="font-display text-lg font-semibold tracking-tight truncate"
                        style={{ color: "var(--text-primary)" }}
                      >
                        {grp.key}
                      </h3>
                      <div
                        className="text-[11.5px] mt-0.5 flex items-center gap-2 tabular-nums"
                        style={{ color: "var(--text-muted)" }}
                      >
                        <span>{grp.items.length} skills</span>
                        <span aria-hidden="true">·</span>
                        <span>Avg rank {avg}/5</span>
                      </div>
                    </div>
                    {onAddDomain && (
                      <button
                        type="button"
                        onClick={() =>
                          isAddingDomainHere
                            ? cancelAddDomain()
                            : openAddDomain(grp.rawKey, defaultChapterFamily)
                        }
                        className="h-7 px-2.5 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer hover:bg-[var(--bg-surface-hover)] shrink-0"
                        style={{
                          borderColor: isAddingDomainHere
                            ? "var(--accent)"
                            : "var(--border-subtle)",
                          color: isAddingDomainHere
                            ? "var(--accent)"
                            : "var(--text-secondary)",
                          backgroundColor: isAddingDomainHere
                            ? "var(--accent-soft)"
                            : "var(--bg-surface)",
                        }}
                      >
                        <Plus className="w-3 h-3" />
                        <span>Add Domain</span>
                      </button>
                    )}
                  </div>

                  {isAddingDomainHere && (
                    <form
                      onSubmit={(e) => submitAddDomain(e, defaultChapterFamily)}
                      className="flex flex-wrap items-center gap-2 pt-1"
                    >
                      <input
                        type="text"
                        autoFocus
                        value={newDomainName}
                        onChange={(e) => setNewDomainName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Escape") cancelAddDomain();
                        }}
                        placeholder="New domain name..."
                        className="h-7.5 flex-1 min-w-[180px] max-w-xs px-2.5 rounded-md border text-xs focus:outline-none focus:border-[var(--accent)]"
                        style={{
                          borderColor: "var(--border-strong)",
                          backgroundColor: "var(--bg-canvas)",
                          color: "var(--text-primary)",
                        }}
                      />
                      {groupBy !== "family" && families.length > 1 && (
                        <select
                          value={newDomainFamily || defaultChapterFamily}
                          onChange={(e) => setNewDomainFamily(e.target.value)}
                          className="h-7.5 px-2 rounded-md border text-xs focus:outline-none focus:border-[var(--accent)] cursor-pointer"
                          style={{
                            borderColor: "var(--border-subtle)",
                            backgroundColor: "var(--bg-surface)",
                            color: "var(--text-secondary)",
                          }}
                          aria-label="Target family for new domain"
                        >
                          {families.map((fam) => (
                            <option key={fam} value={fam}>
                              {fam}
                            </option>
                          ))}
                        </select>
                      )}
                      <button
                        type="submit"
                        disabled={!newDomainName.trim()}
                        className="h-7.5 px-3 rounded-md text-xs font-medium cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                        style={{
                          backgroundColor: "var(--accent)",
                          color: "var(--accent-fg)",
                        }}
                      >
                        Add
                      </button>
                      <button
                        type="button"
                        onClick={cancelAddDomain}
                        className="h-7.5 w-7.5 rounded-md border flex items-center justify-center cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                        style={{
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-muted)",
                          backgroundColor: "var(--bg-surface)",
                        }}
                        aria-label="Cancel add domain"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </form>
                  )}
                </div>

                {subGroups ? (
                  <div className="space-y-3">
                    {subGroups.map((sub) => {
                      const subId = `${groupBy}:${grp.rawKey}::${effectiveThenBy}:${sub.rawKey}`;
                      const isCollapsed = collapsedSubgroups.has(subId);
                      const subFirst = sub.items[0];
                      const statusAccent =
                        effectiveThenBy === "status"
                          ? getSkillAccentColor(
                              sub.rawKey as LevelUpSkillStatus,
                            )
                          : null;
                      const isDomainSubgroup =
                        groupBy === "family" && effectiveThenBy === "domain";
                      const canDragDomainHere =
                        isDomainSubgroup &&
                        Boolean(onReorderDomains || onMoveDomain);
                      const domainRefKey = `${grp.rawKey}::${sub.rawKey}`;
                      const isDraggingDomain =
                        dragDomainInfo?.family === grp.rawKey &&
                        dragDomainInfo.domain === sub.rawKey;
                      const domDropBefore =
                        domainDropTarget?.family === grp.rawKey &&
                        domainDropTarget.domain === sub.rawKey &&
                        domainDropTarget.side === "before";
                      const domDropAfter =
                        domainDropTarget?.family === grp.rawKey &&
                        domainDropTarget.domain === sub.rawKey &&
                        domainDropTarget.side === "after";
                      const isSubSkillDropHot =
                        containerDropHot === `sub::${subId}`;

                      const subContainerPatch: Partial<LevelUpSkillNode> = {
                        ...chapterContainerPatch,
                        ...(effectiveThenBy === "family"
                          ? { family: sub.rawKey }
                          : {}),
                        ...(effectiveThenBy === "domain"
                          ? { domain: sub.rawKey }
                          : {}),
                        ...(effectiveThenBy === "status"
                          ? { status: sub.rawKey as LevelUpSkillStatus }
                          : {}),
                        ...(effectiveThenBy === "level"
                          ? { level: sub.rawKey as LevelUpSkillLevel }
                          : {}),
                      };

                      return (
                        <div
                          key={subId}
                          ref={
                            isDomainSubgroup
                              ? (node) => {
                                  if (node) {
                                    domainRefs.current.set(domainRefKey, node);
                                  } else {
                                    domainRefs.current.delete(domainRefKey);
                                  }
                                }
                              : undefined
                          }
                          onDragOver={(e) => {
                            if (dragDomainInfo && isDomainSubgroup) {
                              if (
                                dragDomainInfo.family === grp.rawKey &&
                                dragDomainInfo.domain === sub.rawKey
                              ) {
                                return;
                              }
                              e.preventDefault();
                              e.stopPropagation();
                              e.dataTransfer.dropEffect = "move";
                              const rect =
                                e.currentTarget.getBoundingClientRect();
                              const side: "before" | "after" =
                                e.clientY < rect.top + rect.height / 2
                                  ? "before"
                                  : "after";
                              if (
                                domainDropTarget?.family !== grp.rawKey ||
                                domainDropTarget.domain !== sub.rawKey ||
                                domainDropTarget.side !== side
                              ) {
                                setDomainDropTarget({
                                  family: grp.rawKey,
                                  domain: sub.rawKey,
                                  side,
                                });
                              }
                            }
                          }}
                          onDrop={(e) => {
                            if (dragDomainInfo && isDomainSubgroup) {
                              e.preventDefault();
                              e.stopPropagation();
                              const rect =
                                e.currentTarget.getBoundingClientRect();
                              const side: "before" | "after" =
                                e.clientY < rect.top + rect.height / 2
                                  ? "before"
                                  : "after";
                              commitDomainDrop(dragDomainInfo, {
                                family: grp.rawKey,
                                domain: sub.rawKey,
                                side,
                              });
                              setDragDomainInfo(null);
                              setDomainDropTarget(null);
                              setFamilyDropHot(null);
                            }
                          }}
                          className={`relative rounded-xl border transition-opacity ${
                            isDraggingDomain ? "opacity-40" : "opacity-100"
                          }`}
                          style={{
                            borderColor: isSubSkillDropHot
                              ? "var(--accent)"
                              : "var(--border-subtle)",
                            backgroundColor: isSubSkillDropHot
                              ? "var(--accent-soft)"
                              : "color-mix(in srgb, var(--bg-surface) 45%, transparent)",
                          }}
                        >
                          {domDropBefore && (
                            <span
                              aria-hidden="true"
                              className="absolute left-2 right-2 -top-1.5 h-[2.5px] rounded-full z-20 pointer-events-none"
                              style={{ backgroundColor: "var(--accent)" }}
                            />
                          )}
                          {domDropAfter && (
                            <span
                              aria-hidden="true"
                              className="absolute left-2 right-2 -bottom-1.5 h-[2.5px] rounded-full z-20 pointer-events-none"
                              style={{ backgroundColor: "var(--accent)" }}
                            />
                          )}

                          <div
                            className="flex items-center justify-between gap-2 px-3 py-2 transition-colors hover:bg-[var(--bg-surface-hover)] rounded-t-xl"
                            style={{
                              borderBottomWidth: isCollapsed ? 0 : 1,
                              borderColor: "var(--border-subtle)",
                            }}
                            onDragOver={(e) => {
                              if (dragSkillId && onBatchUpdateSkills) {
                                e.preventDefault();
                                e.stopPropagation();
                                e.dataTransfer.dropEffect = "move";
                                const cid = `sub::${subId}`;
                                if (containerDropHot !== cid) {
                                  setContainerDropHot(cid);
                                }
                              }
                            }}
                            onDragLeave={() => {
                              if (containerDropHot === `sub::${subId}`) {
                                setContainerDropHot(null);
                              }
                            }}
                            onDrop={(e) => {
                              if (dragSkillId && onBatchUpdateSkills) {
                                handleSkillDropOnContainer(e, subContainerPatch);
                              }
                            }}
                          >
                            <div className="flex items-center gap-1.5 min-w-0 flex-1">
                              {canDragDomainHere && (
                                <span
                                  draggable
                                  onDragStart={(e) => {
                                    e.stopPropagation();
                                    setDragDomainInfo({
                                      family: grp.rawKey,
                                      domain: sub.rawKey,
                                    });
                                    e.dataTransfer.setData(
                                      "text/kanso-domain",
                                      JSON.stringify({
                                        family: grp.rawKey,
                                        domain: sub.rawKey,
                                      }),
                                    );
                                    e.dataTransfer.effectAllowed = "move";
                                  }}
                                  onDragEnd={() => {
                                    setDragDomainInfo(null);
                                    setDomainDropTarget(null);
                                    setFamilyDropHot(null);
                                  }}
                                  onPointerDown={(e) =>
                                    handleDomainGripPointerDown(
                                      e,
                                      grp.rawKey,
                                      sub.rawKey,
                                    )
                                  }
                                  className="inline-flex items-center justify-center w-4 h-5 cursor-grab active:cursor-grabbing touch-none opacity-45 hover:opacity-100 shrink-0"
                                  style={{ color: "var(--text-muted)" }}
                                  title="Drag to reorder or move domain to another family"
                                  aria-hidden="true"
                                >
                                  <GripVertical className="w-3.5 h-3.5" />
                                </span>
                              )}

                              <button
                                type="button"
                                onClick={() => toggleSubgroup(subId)}
                                className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
                                aria-expanded={!isCollapsed}
                              >
                                {isCollapsed ? (
                                  <ChevronRight
                                    className="w-3.5 h-3.5 shrink-0"
                                    style={{ color: "var(--text-muted)" }}
                                  />
                                ) : (
                                  <ChevronDown
                                    className="w-3.5 h-3.5 shrink-0"
                                    style={{ color: "var(--text-muted)" }}
                                  />
                                )}
                                {statusAccent && (
                                  <span
                                    className="w-2 h-2 rounded-full shrink-0"
                                    style={{ backgroundColor: statusAccent }}
                                  />
                                )}
                                <span
                                  className="text-xs font-semibold truncate"
                                  style={{ color: "var(--text-primary)" }}
                                >
                                  {sub.label}
                                </span>
                                <span
                                  className="text-[11px] tabular-nums shrink-0"
                                  style={{ color: "var(--text-muted)" }}
                                >
                                  {sub.items.length}
                                </span>
                              </button>
                            </div>

                            {onAddSkill && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onAddSkill(
                                    groupBy === "family"
                                      ? grp.rawKey
                                      : effectiveThenBy === "family"
                                        ? sub.rawKey
                                        : subFirst?.family ?? first?.family,
                                    groupBy === "domain"
                                      ? grp.rawKey
                                      : effectiveThenBy === "domain"
                                        ? sub.rawKey
                                        : subFirst?.domain ?? first?.domain,
                                    effectiveThenBy === "level"
                                      ? (sub.rawKey as LevelUpSkillLevel)
                                      : undefined,
                                    groupBy === "status"
                                      ? (grp.rawKey as LevelUpSkillStatus)
                                      : effectiveThenBy === "status"
                                        ? (sub.rawKey as LevelUpSkillStatus)
                                        : undefined,
                                  );
                                }}
                                className="h-6.5 px-2 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer hover:bg-[var(--bg-surface)] shrink-0"
                                style={{
                                  borderColor: "var(--border-subtle)",
                                  color: "var(--text-secondary)",
                                  backgroundColor: "var(--bg-canvas)",
                                }}
                              >
                                <Plus className="w-3 h-3" />
                                <span>Add Skill</span>
                              </button>
                            )}
                          </div>

                          {!isCollapsed && (
                            <div
                              className="p-3"
                              onDragOver={(e) => {
                                if (dragSkillId && onBatchUpdateSkills) {
                                  e.preventDefault();
                                  e.dataTransfer.dropEffect = "move";
                                }
                              }}
                              onDrop={(e) => {
                                if (dragSkillId && onBatchUpdateSkills) {
                                  handleSkillDropOnContainer(
                                    e,
                                    subContainerPatch,
                                  );
                                }
                              }}
                            >
                              {sub.items.length > 0 ? (
                                renderSkillCards(sub.items, subContainerPatch)
                              ) : (
                                <p
                                  className="text-xs italic py-1"
                                  style={{ color: "var(--text-muted)" }}
                                >
                                  No skills yet — drag a skill here or add one.
                                </p>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : grp.items.length > 0 ? (
                  renderSkillCards(grp.items, chapterContainerPatch)
                ) : (
                  <div className="flex items-center gap-3 py-1">
                    <p
                      className="text-xs italic"
                      style={{ color: "var(--text-muted)" }}
                    >
                      No skills yet.
                    </p>
                    {onAddSkill && (
                      <button
                        type="button"
                        onClick={() =>
                          onAddSkill(
                            groupBy === "family"
                              ? grp.rawKey
                              : first?.family ??
                                  (defaultChapterFamily || undefined),
                            groupBy === "domain" ? grp.rawKey : first?.domain,
                            undefined,
                            groupBy === "status"
                              ? (grp.rawKey as LevelUpSkillStatus)
                              : undefined,
                          )
                        }
                        className="h-6.5 px-2 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                        style={{
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-secondary)",
                          backgroundColor: "var(--bg-surface)",
                        }}
                      >
                        <Plus className="w-3 h-3" />
                        <span>Add Skill</span>
                      </button>
                    )}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      </div>

      <DragDockBar
        dragKind={dragSkillId ? "skill" : dragDomainInfo ? "domain" : null}
        dragLabel={
          activeDraggedSkill
            ? activeDraggedSkill.name
            : dragDomainInfo?.domain ?? ""
        }
        currentFamily={
          activeDraggedSkill
            ? activeDraggedSkill.family
            : dragDomainInfo?.family
        }
        currentDomain={activeDraggedSkill?.domain}
        isSubSkill={Boolean(activeDraggedSkill?.parentSkillId)}
        families={families}
        domainsByFamily={domainsByFamily}
        allSkills={fullSkills}
        onDropOnFamily={(fam) => {
          if (dragSkillId && activeDraggedSkill && onBatchUpdateSkills) {
            onBatchUpdateSkills([
              { id: activeDraggedSkill.id, patch: { family: fam, parentSkillId: null } },
            ]);
            onNotify?.(`Moved "${activeDraggedSkill.name}" to ${fam}`, "success");
          } else if (dragDomainInfo && onMoveDomain && dragDomainInfo.family !== fam) {
            commitDomainDrop(dragDomainInfo, null, fam);
          }
          setDragSkillId(null);
          setDragDomainInfo(null);
          setSkillDropTarget(null);
          setDomainDropTarget(null);
          setFamilyDropHot(null);
          setSidebarSkillDropHot(null);
        }}
        onDropOnDomain={(fam, dom) => {
          if (activeDraggedSkill && onBatchUpdateSkills) {
            onBatchUpdateSkills([
              {
                id: activeDraggedSkill.id,
                patch: { family: fam, domain: dom, parentSkillId: null },
              },
            ]);
            onNotify?.(
              `Moved "${activeDraggedSkill.name}" to ${dom}`,
              "success",
            );
          }
          setDragSkillId(null);
          setSkillDropTarget(null);
          setSidebarSkillDropHot(null);
        }}
        onPromoteTopLevel={() => {
          if (activeDraggedSkill && onBatchUpdateSkills) {
            onBatchUpdateSkills([
              { id: activeDraggedSkill.id, patch: { parentSkillId: null } },
            ]);
            onNotify?.(
              `Promoted "${activeDraggedSkill.name}" to top level`,
              "success",
            );
          }
          setDragSkillId(null);
          setSkillDropTarget(null);
          setSidebarSkillDropHot(null);
        }}
      />

      {touchGhost && (
        <div
          className="fixed z-[90] pointer-events-none px-2.5 py-1 rounded-md border text-xs font-medium shadow-lg"
          style={{
            left: touchGhost.x,
            top: touchGhost.y - 36,
            transform: "translateX(-50%)",
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--accent)",
            color: "var(--text-primary)",
          }}
        >
          {touchGhost.label}
        </div>
      )}
    </div>
  );
};
