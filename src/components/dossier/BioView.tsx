import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUpDown,
  Check,
  ChevronDown,
  ChevronUp,
  Code2,
  Copy,
  Download,
  ExternalLink,
  FileUp,
  Globe,
  GripVertical,
  Link2,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Plus,
  Search,
  Sparkles,
  Star,
  Trash2,
  TrendingUp,
  X,
} from "lucide-react";
import type {
  BioCustomEntryItem,
  BioCustomKvItem,
  BioCustomProseItem,
  BioCustomSection,
  BioCustomStructure,
  BioCustomTagItem,
  BioHeaderProfile,
  BioProjectItem,
  BioSkillGroup,
  BioSummaryItem,
  BioTimelineEntry,
  BioTimelineEntryKind,
  DossierBio,
  DossierResume,
} from "../../types/dossier";
import {
  cloneDossierSafe,
  DEFAULT_SKILL_TRACKS,
  dossierUid,
  getBioItemResumeUsage,
  getTracksForTimelineKind,
  mergeSkillGroupsIntoBio,
  parseTimelineDateScore,
  propagateBioHeaderToResumes,
  propagateBioItemToResumes,
  SKILL_PRESET_CATALOG,
  sortTimelineEntriesChronologically,
} from "../../lib/dossierUtils";
import {
  bioToMarkdown,
  parseBioImportPayload,
  triggerDownloadText,
} from "../../lib/dossierExport";
import { BACK_PRIORITY, useBackHandler } from "../../utils/androidBackNav";
import {
  useDossierDnd,
  type DossierDragItemMeta,
  type DossierDropTarget,
} from "./useDossierDnd";
import { LevelUpSkillsImportModal } from "./LevelUpSkillsImportModal";
import {
  DossierDragFloatingPill,
  DossierInsertionLine,
} from "./DossierUi";
import { getCustomFieldLabels } from "../../lib/dossierCustomPresets";
import { focusAndPulseSearchTarget } from "../../lib/searchDomHighlight";
import { CustomItemEditor } from "./CustomItemEditor";
import { HeaderPhotoControl } from "./HeaderPhotoControl";

type BioSubTabId =
  | "headers"
  | "summaries"
  | "experience"
  | "projects"
  | "education"
  | "skills"
  | "custom";

type ProjectSortMode =
  | "manual"
  | "timeframe-desc"
  | "name-asc"
  | "updated-desc";

interface BioViewProps {
  bio: DossierBio;
  resumes: DossierResume[];
  jumpItemRequest?: { id: string; nonce: number } | null;
  onCommit: (nextBio: DossierBio, nextResumes?: DossierResume[]) => void;
  onOpenResume: (resumeId: string) => void;
  onToast: (text: string, tone?: "neutral" | "success" | "error") => void;
}

function reorderByTarget<T extends { id: string }>(
  arr: T[],
  draggedId: string,
  targetId: string,
  position: "before" | "after",
): T[] {
  const fromIdx = arr.findIndex((x) => x.id === draggedId);
  const targetIdx = arr.findIndex((x) => x.id === targetId);
  if (fromIdx < 0 || targetIdx < 0 || draggedId === targetId) return arr;
  const next = [...arr];
  const [picked] = next.splice(fromIdx, 1);
  const adjustedTarget = next.findIndex((x) => x.id === targetId);
  if (adjustedTarget < 0) return arr;
  const insertIdx = position === "before" ? adjustedTarget : adjustedTarget + 1;
  next.splice(insertIdx, 0, picked);
  return next;
}

function moveArrayItem<T>(arr: T[], from: number, to: number): T[] {
  if (from < 0 || from >= arr.length || to < 0 || to >= arr.length || from === to) {
    return arr;
  }
  const next = [...arr];
  const [picked] = next.splice(from, 1);
  next.splice(to, 0, picked);
  return next;
}

function getProjectTimeframeScore(timeframe: string): number {
  const raw = (timeframe || "").trim();
  if (!raw) return 0;
  const fullScore = parseTimelineDateScore(raw);
  const parts = raw
    .split(/[-–—,/]|(?:\bto\b)/i)
    .map((part) => part.trim())
    .filter(Boolean);
  let best = fullScore;
  for (const part of parts) {
    const score = parseTimelineDateScore(part);
    if (score > best) best = score;
  }
  return best;
}

/**
 * Seamlessly auto-sizes height to its exact text content with zero jump on focus/click.
 */
const AutoResizeTextarea: React.FC<{
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  style?: React.CSSProperties;
  ariaLabel?: string;
}> = ({ value, onChange, placeholder, className = "", style, ariaLabel }) => {
  const ref = useRef<HTMLTextAreaElement>(null);

  const syncHeight = () => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  };

  useLayoutEffect(() => {
    syncHeight();
  }, [value]);

  useEffect(() => {
    const handleResize = () => syncHeight();
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  return (
    <textarea
      ref={ref}
      rows={1}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      aria-label={ariaLabel}
      className={`w-full overflow-hidden resize-none bg-transparent focus:outline-none ${className}`}
      style={style}
    />
  );
};

/**
 * Compact Link icon + resume usage count badge with jump popover.
 */
const UsageBadgePopover: React.FC<{
  bioId: string;
  resumes: DossierResume[];
  onOpenResume: (id: string) => void;
}> = ({ bioId, resumes, onOpenResume }) => {
  const [open, setOpen] = useState(false);
  const usage = useMemo(
    () => getBioItemResumeUsage(bioId, resumes),
    [bioId, resumes],
  );
  if (usage.length === 0) return null;

  return (
    <div className="relative inline-block">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="h-6 px-1.5 rounded-md inline-flex items-center gap-1 text-xs font-medium hover:opacity-80 cursor-pointer tabular-nums whitespace-nowrap"
        style={{
          color: "var(--accent)",
          backgroundColor: "var(--accent-soft)",
        }}
        title={`Used in ${usage.length} ${usage.length === 1 ? "resume" : "resumes"}`}
        aria-label={`Used in ${usage.length} ${usage.length === 1 ? "resume" : "resumes"}`}
      >
        <Link2 className="w-3 h-3 shrink-0" />
        <span>{usage.length}</span>
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
          <div
            className="absolute right-0 top-full mt-1.5 z-40 w-64 rounded-lg border p-2 shadow-lg space-y-1"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <div
              className="px-2 py-1 text-[11px] font-semibold"
              style={{ color: "var(--text-muted)" }}
            >
              Used in:
            </div>
            {usage.map((u) => (
              <button
                key={u.id}
                type="button"
                onClick={() => {
                  setOpen(false);
                  onOpenResume(u.id);
                }}
                className="w-full text-left px-2 py-1.5 rounded-md flex items-center justify-between gap-2 hover:opacity-85 cursor-pointer"
                style={{ backgroundColor: "var(--bg-canvas)" }}
              >
                <div className="min-w-0">
                  <div className="text-xs font-medium truncate">{u.title}</div>
                  {u.targetRole && (
                    <div
                      className="text-[11px] truncate"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {u.targetRole}
                    </div>
                  )}
                </div>
                <span
                  className="text-[11px] shrink-0"
                  style={{
                    color: u.linked ? "var(--accent)" : "var(--text-muted)",
                  }}
                >
                  {u.linked ? "Linked" : "Local"}
                </span>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
};

export const BioView: React.FC<BioViewProps> = ({
  bio,
  resumes,
  jumpItemRequest,
  onCommit,
  onOpenResume,
  onToast,
}) => {
  const [activeTab, setActiveTab] = useState<BioSubTabId>("headers");
  const [searchQuery, setSearchQuery] = useState("");
  const [pinnedOnly, setPinnedOnly] = useState(false);

  // Split Experience & Education track filter states
  const [activeExpTrackTab, setActiveExpTrackTab] = useState<string>("all");
  const [activeEduTrackTab, setActiveEduTrackTab] = useState<string>("all");
  const [addingTrackFor, setAddingTrackFor] =
    useState<BioTimelineEntryKind | null>(null);
  const [newTrackTitle, setNewTrackTitle] = useState("");

  // Skills role track tabs & Load Preset dropdown states
  const [activeSkillTrackTab, setActiveSkillTrackTab] = useState<string>("all");
  const [addingSkillTrack, setAddingSkillTrack] = useState(false);
  const [newSkillTrackTitle, setNewSkillTrackTitle] = useState("");
  const [presetMenuOpen, setPresetMenuOpen] = useState(false);
  const [levelUpImportOpen, setLevelUpImportOpen] = useState(false);
  const presetMenuRef = useRef<HTMLDivElement | null>(null);

  const lastHandledJumpNonceRef = useRef<number | null>(null);
  useEffect(() => {
    if (!jumpItemRequest) return;
    if (lastHandledJumpNonceRef.current === jumpItemRequest.nonce) return;
    lastHandledJumpNonceRef.current = jumpItemRequest.nonce;
    const id = jumpItemRequest.id;
    setSearchQuery("");
    setPinnedOnly(false);
    if (bio.headers.some((h) => h.id === id)) {
      setActiveTab("headers");
    } else if (bio.summaries.some((s) => s.id === id)) {
      setActiveTab("summaries");
    } else {
      const timelineMatch = bio.timelineEntries.find((t) => t.id === id);
      if (timelineMatch) {
        if (timelineMatch.kind === "education") {
          setActiveTab("education");
          setActiveEduTrackTab("all");
        } else {
          setActiveTab("experience");
          setActiveExpTrackTab("all");
        }
      } else if (bio.projects.some((p) => p.id === id)) {
        setActiveTab("projects");
      } else if (bio.skillGroups.some((g) => g.id === id)) {
        setActiveTab("skills");
        setActiveSkillTrackTab("all");
      }
    }
    focusAndPulseSearchTarget(id);
  }, [jumpItemRequest, bio]);

  useEffect(() => {
    if (!presetMenuOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (
        presetMenuRef.current &&
        !presetMenuRef.current.contains(e.target as Node)
      ) {
        setPresetMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPresetMenuOpen(false);
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [presetMenuOpen]);

  // Projects sort dropdown state
  const [projectSort, setProjectSort] = useState<ProjectSortMode>("manual");

  // Inline click-to-edit state for Skill chips
  const [editingSkillId, setEditingSkillId] = useState<string | null>(null);

  // Quick-add states
  const [qaHeaderLabel, setQaHeaderLabel] = useState("");
  const [qaHeaderName, setQaHeaderName] = useState("");
  const [qaHeaderHeadline, setQaHeaderHeadline] = useState("");

  const [qaSumTag, setQaSumTag] = useState("");
  const [qaSumRole, setQaSumRole] = useState("");
  const [qaSumText, setQaSumText] = useState("");

  const [qaExpTitle, setQaExpTitle] = useState("");
  const [qaExpOrg, setQaExpOrg] = useState("");
  const [qaExpDates, setQaExpDates] = useState("");

  const [qaEduTitle, setQaEduTitle] = useState("");
  const [qaEduOrg, setQaEduOrg] = useState("");
  const [qaEduDates, setQaEduDates] = useState("");

  const [qaProjName, setQaProjName] = useState("");
  const [qaProjTime, setQaProjTime] = useState("");
  const [qaProjSummary, setQaProjSummary] = useState("");

  const [qaSkillCat, setQaSkillCat] = useState("");
  const [qaSkillTokens, setQaSkillTokens] = useState("");
  const [skillInputs, setSkillInputs] = useState<Record<string, string>>({});

  const [qaCustomTitle, setQaCustomTitle] = useState("");
  const [qaCustomStructure, setQaCustomStructure] =
    useState<BioCustomStructure>("entries");
  const [activeCustomSectionId, setActiveCustomSectionId] = useState<string | null>(
    () => bio.customSections[0]?.id ?? null,
  );
  const [editingCustomTabId, setEditingCustomTabId] = useState<string | null>(null);
  const [editingCustomTabTitle, setEditingCustomTabTitle] = useState("");
  const [addingCustomTab, setAddingCustomTab] = useState(false);
  const [newCustomTabTitle, setNewCustomTabTitle] = useState("");
  const [newCustomTabStructure, setNewCustomTabStructure] =
    useState<BioCustomStructure>("entries");

  // Import/Export modal
  const [ioModalOpen, setIoModalOpen] = useState(false);
  const [importText, setImportText] = useState("");
  const [importMode, setImportMode] = useState<"merge" | "replace">("merge");

  useBackHandler(ioModalOpen, BACK_PRIORITY.MODAL, () => setIoModalOpen(false));

  const q = searchQuery.trim().toLowerCase();

  const updateBioAndPropagate = (nextBio: DossierBio, changedBioId?: string) => {
    const nextResumes = changedBioId
      ? propagateBioItemToResumes(nextBio, changedBioId, resumes)
      : undefined;
    onCommit(nextBio, nextResumes);
  };

  const handleDndCommit = (
    dragItem: DossierDragItemMeta,
    target: DossierDropTarget,
  ) => {
    if (
      target.type === "container" &&
      target.containerId.startsWith("track:")
    ) {
      const [, kind, trackId] = target.containerId.split(":");
      if (
        (kind === "experience" || kind === "education") &&
        trackId &&
        dragItem.kind === `timeline-${kind}`
      ) {
        const nextBio: DossierBio = {
          ...bio,
          timelineEntries: bio.timelineEntries.map((x) =>
            x.id === dragItem.id
              ? { ...x, trackId, updatedAt: new Date().toISOString() }
              : x,
          ),
        };
        updateBioAndPropagate(nextBio, dragItem.id);
        onToast("Moved entry to track", "success");
      }
      return;
    }

    if (
      target.type === "container" &&
      target.containerId.startsWith("skilltrack:")
    ) {
      const targetTrackId = target.containerId.slice("skilltrack:".length);
      if (dragItem.kind === "skills") {
        const resolvedTrackId =
          targetTrackId === "all" ? undefined : targetTrackId;
        const tracksList = bio.skillTracks ?? DEFAULT_SKILL_TRACKS;
        const trackLabel = resolvedTrackId
          ? tracksList.find((t) => t.id === resolvedTrackId)?.label
          : undefined;
        const nextBio: DossierBio = {
          ...bio,
          skillGroups: bio.skillGroups.map((g) =>
            g.id === dragItem.id
              ? {
                  ...g,
                  trackId: resolvedTrackId,
                  updatedAt: new Date().toISOString(),
                }
              : g,
          ),
        };
        updateBioAndPropagate(nextBio);
        onToast(
          trackLabel
            ? `Moved skill group to ${trackLabel}`
            : "Unassigned skill group from role track",
          "success",
        );
      }
      return;
    }

    if (target.type !== "item") return;
    if (dragItem.containerId === "headers" && target.containerId === "headers") {
      updateBioAndPropagate({
        ...bio,
        headers: reorderByTarget(
          bio.headers,
          dragItem.id,
          target.targetId,
          target.position,
        ),
      });
    } else if (
      dragItem.containerId === "summaries" &&
      target.containerId === "summaries"
    ) {
      updateBioAndPropagate({
        ...bio,
        summaries: reorderByTarget(
          bio.summaries,
          dragItem.id,
          target.targetId,
          target.position,
        ),
      });
    } else if (
      (dragItem.containerId === "timeline-experience" &&
        target.containerId === "timeline-experience") ||
      (dragItem.containerId === "timeline-education" &&
        target.containerId === "timeline-education")
    ) {
      updateBioAndPropagate({
        ...bio,
        timelineEntries: reorderByTarget(
          bio.timelineEntries,
          dragItem.id,
          target.targetId,
          target.position,
        ),
      });
    } else if (
      dragItem.containerId === "projects" &&
      target.containerId === "projects"
    ) {
      updateBioAndPropagate({
        ...bio,
        projects: reorderByTarget(
          bio.projects,
          dragItem.id,
          target.targetId,
          target.position,
        ),
      });
    } else if (
      dragItem.containerId === "skills" &&
      target.containerId === "skills"
    ) {
      updateBioAndPropagate({
        ...bio,
        skillGroups: reorderByTarget(
          bio.skillGroups,
          dragItem.id,
          target.targetId,
          target.position,
        ),
      });
    } else if (
      dragItem.containerId === "custom-sections" &&
      target.containerId === "custom-sections"
    ) {
      updateBioAndPropagate({
        ...bio,
        customSections: reorderByTarget(
          bio.customSections,
          dragItem.id,
          target.targetId,
          target.position,
        ),
      });
    }
  };

  const dnd = useDossierDnd({
    acceptDrop: (item, targetContainerId) => {
      if (item.containerId === targetContainerId) return true;
      if (
        item.kind === "timeline-experience" &&
        targetContainerId.startsWith("track:experience:")
      ) {
        return true;
      }
      if (
        item.kind === "timeline-education" &&
        targetContainerId.startsWith("track:education:")
      ) {
        return true;
      }
      if (
        item.kind === "skills" &&
        targetContainerId.startsWith("skilltrack:")
      ) {
        return true;
      }
      return false;
    },
    onCommitDrop: handleDndCommit,
  });

  // Filtered Views
  const visibleHeaders = useMemo(() => {
    return bio.headers.filter((h) => {
      if (pinnedOnly && !h.pinned) return false;
      if (!q) return true;
      return (
        h.label.toLowerCase().includes(q) ||
        h.fullName.toLowerCase().includes(q) ||
        h.headline.toLowerCase().includes(q) ||
        h.email.toLowerCase().includes(q) ||
        h.location.toLowerCase().includes(q)
      );
    });
  }, [bio.headers, pinnedOnly, q]);

  const visibleSummaries = useMemo(() => {
    return bio.summaries.filter((s) => {
      if (pinnedOnly && !s.pinned) return false;
      if (!q) return true;
      return (
        s.titleTag.toLowerCase().includes(q) ||
        s.targetRole.toLowerCase().includes(q) ||
        s.text.toLowerCase().includes(q)
      );
    });
  }, [bio.summaries, pinnedOnly, q]);

  const filterTimelineByKind = (
    kind: BioTimelineEntryKind,
    trackTab: string,
  ) => {
    const filtered = bio.timelineEntries.filter((e) => {
      if (e.kind !== kind) return false;
      if (trackTab !== "all" && e.trackId !== trackTab) return false;
      if (pinnedOnly && !e.pinned) return false;
      if (!q) return true;
      return (
        e.title.toLowerCase().includes(q) ||
        e.organization.toLowerCase().includes(q) ||
        (e.summary ?? "").toLowerCase().includes(q) ||
        e.bullets.some((b) => b.text.toLowerCase().includes(q))
      );
    });
    return trackTab === "all"
      ? sortTimelineEntriesChronologically(filtered)
      : filtered;
  };

  const visibleExperience = useMemo(
    () => filterTimelineByKind("experience", activeExpTrackTab),
    [bio.timelineEntries, activeExpTrackTab, pinnedOnly, q],
  );

  const visibleEducation = useMemo(
    () => filterTimelineByKind("education", activeEduTrackTab),
    [bio.timelineEntries, activeEduTrackTab, pinnedOnly, q],
  );

  const visibleProjects = useMemo(() => {
    const filtered = bio.projects.filter((p) => {
      if (pinnedOnly && !p.pinned) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.roleOrContext.toLowerCase().includes(q) ||
        p.summary.toLowerCase().includes(q) ||
        p.techStack.some((t) => t.toLowerCase().includes(q)) ||
        p.bullets.some((b) => b.text.toLowerCase().includes(q))
      );
    });

    if (projectSort === "manual") return filtered;

    return [...filtered].sort((a, b) => {
      if (projectSort === "name-asc") {
        return a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
      }
      if (projectSort === "updated-desc") {
        return (b.updatedAt || "").localeCompare(a.updatedAt || "");
      }
      // timeframe-desc
      const scoreDiff =
        getProjectTimeframeScore(b.timeframe) -
        getProjectTimeframeScore(a.timeframe);
      if (scoreDiff !== 0) return scoreDiff;
      return (b.updatedAt || "").localeCompare(a.updatedAt || "");
    });
  }, [bio.projects, pinnedOnly, q, projectSort]);

  const skillTracks = useMemo(
    () =>
      bio.skillTracks && bio.skillTracks.length > 0
        ? bio.skillTracks
        : DEFAULT_SKILL_TRACKS,
    [bio.skillTracks],
  );

  const visibleSkillGroups = useMemo(() => {
    return bio.skillGroups.filter((g) => {
      if (activeSkillTrackTab !== "all" && g.trackId !== activeSkillTrackTab) {
        return false;
      }
      if (pinnedOnly && !g.pinned) return false;
      if (!q) return true;
      return (
        g.category.toLowerCase().includes(q) ||
        g.skills.some((s) => s.name.toLowerCase().includes(q))
      );
    });
  }, [bio.skillGroups, activeSkillTrackTab, pinnedOnly, q]);

  useEffect(() => {
    dnd.setContainerOrder(
      "headers",
      visibleHeaders.map((h) => h.id),
    );
    dnd.setContainerOrder(
      "summaries",
      visibleSummaries.map((s) => s.id),
    );
    dnd.setContainerOrder(
      "timeline-experience",
      visibleExperience.map((e) => e.id),
    );
    dnd.setContainerOrder(
      "timeline-education",
      visibleEducation.map((e) => e.id),
    );
    dnd.setContainerOrder(
      "projects",
      visibleProjects.map((p) => p.id),
    );
    dnd.setContainerOrder(
      "skills",
      visibleSkillGroups.map((g) => g.id),
    );
  }, [
    dnd,
    visibleHeaders,
    visibleSummaries,
    visibleExperience,
    visibleEducation,
    visibleProjects,
    visibleSkillGroups,
  ]);

  const visibleCustomSections = useMemo(() => {
    if (!q) return bio.customSections;
    return bio.customSections.filter(
      (cs) =>
        cs.title.toLowerCase().includes(q) ||
        cs.entries.some(
          (e) =>
            e.title.toLowerCase().includes(q) ||
            e.subtitle.toLowerCase().includes(q),
        ) ||
        cs.tags.some(
          (t) =>
            t.groupName.toLowerCase().includes(q) ||
            t.items.some((i) => i.name.toLowerCase().includes(q)),
        ) ||
        cs.prose.some(
          (p) =>
            p.heading.toLowerCase().includes(q) ||
            p.body.toLowerCase().includes(q),
        ) ||
        cs.kv.some(
          (k) =>
            k.label.toLowerCase().includes(q) ||
            k.value.toLowerCase().includes(q),
        ),
    );
  }, [bio.customSections, q]);

  const activeCustomSection = useMemo(() => {
    if (visibleCustomSections.length === 0) return null;
    return (
      visibleCustomSections.find((cs) => cs.id === activeCustomSectionId) ??
      visibleCustomSections[0]
    );
  }, [visibleCustomSections, activeCustomSectionId]);

  useEffect(() => {
    dnd.setContainerAxis("custom-sections", "grid");
    dnd.setContainerOrder(
      "custom-sections",
      visibleCustomSections.map((cs) => cs.id),
    );
  }, [dnd, visibleCustomSections]);

  // Pill-button strip in exact requested order:
  // Headers, Summaries, Experience, Projects, Education, Skills, Custom
  const subTabs: { id: BioSubTabId; label: string; count: number }[] = [
    { id: "headers", label: "Personal Headers", count: visibleHeaders.length },
    { id: "summaries", label: "Summaries", count: visibleSummaries.length },
    { id: "experience", label: "Experience", count: visibleExperience.length },
    { id: "projects", label: "Projects", count: visibleProjects.length },
    { id: "education", label: "Education", count: visibleEducation.length },
    {
      id: "skills",
      label: "Skills",
      count: visibleSkillGroups.reduce((acc, g) => acc + g.skills.length, 0),
    },
    { id: "custom", label: "Custom", count: visibleCustomSections.length },
  ];

  /**
   * Shared renderer for the split Experience & Education sub-tabs,
   * retaining identical card structure, fields, labels, track tabs, and chronological spine.
   */
  const renderTimelineSection = (kind: BioTimelineEntryKind) => {
    const isEducation = kind === "education";
    const entries = isEducation ? visibleEducation : visibleExperience;
    const activeTrackTab = isEducation ? activeEduTrackTab : activeExpTrackTab;
    const setActiveTrackTab = isEducation
      ? setActiveEduTrackTab
      : setActiveExpTrackTab;
    const tracksForKind = getTracksForTimelineKind(bio.timelineTracks, kind);
    const isAddingThisTrack = addingTrackFor === kind;
    const qaTitle = isEducation ? qaEduTitle : qaExpTitle;
    const setQaTitle = isEducation ? setQaEduTitle : setQaExpTitle;
    const qaOrg = isEducation ? qaEduOrg : qaExpOrg;
    const setQaOrg = isEducation ? setQaEduOrg : setQaExpOrg;
    const qaDates = isEducation ? qaEduDates : qaExpDates;
    const setQaDates = isEducation ? setQaEduDates : setQaExpDates;
    const dragSectionKey = `timeline-${kind}`;
    const canReorderManually = activeTrackTab !== "all";

    return (
      <section className="space-y-4">
        <div className="flex items-baseline justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold tracking-tight">
              {isEducation ? "Education" : "Experience"}
            </h2>
            <p className="text-xs" style={{ color: "var(--text-muted)" }}>
              {isEducation
                ? "Organize academic tracks or view all education chronologically"
                : "Organize separate career tracks or view all experience chronologically"}
            </p>
          </div>
          <span
            className="text-xs tabular-nums"
            style={{ color: "var(--text-muted)" }}
          >
            {entries.length}
          </span>
        </div>

        {/* Independent Track Filter Tabs for this kind */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setActiveTrackTab("all")}
            className="min-h-[34px] px-3 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer border"
            style={{
              backgroundColor:
                activeTrackTab === "all"
                  ? "var(--accent)"
                  : "var(--bg-surface)",
              borderColor:
                activeTrackTab === "all"
                  ? "var(--accent)"
                  : "var(--border-subtle)",
              color:
                activeTrackTab === "all"
                  ? "var(--accent-fg)"
                  : "var(--text-secondary)",
            }}
          >
            All
          </button>
          {tracksForKind.map((tr) => {
            const trackDropId = `track:${kind}:${tr.id}`;
            const isTrackDropHot = dnd.isContainerDropActive(trackDropId);
            return (
              <button
                key={tr.id}
                ref={(el) => dnd.registerContainerRef(trackDropId, el)}
                type="button"
                onClick={() => setActiveTrackTab(tr.id)}
                className="h-8 px-2.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer border inline-flex items-center gap-1.5 transition-colors"
                style={{
                  backgroundColor: isTrackDropHot
                    ? "var(--accent-soft)"
                    : activeTrackTab === tr.id
                      ? "var(--accent)"
                      : "var(--bg-surface)",
                  borderColor: isTrackDropHot
                    ? "var(--accent)"
                    : activeTrackTab === tr.id
                      ? "var(--accent)"
                      : "var(--border-subtle)",
                  color: isTrackDropHot
                    ? "var(--accent)"
                    : activeTrackTab === tr.id
                      ? "var(--accent-fg)"
                      : "var(--text-secondary)",
                }}
              >
                <span>{tr.label}</span>
              </button>
            );
          })}
          {isAddingThisTrack ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newTrackTitle.trim()) {
                  setAddingTrackFor(null);
                  return;
                }
                const newTrack = {
                  id: dossierUid("trk"),
                  label: newTrackTitle.trim(),
                  kind,
                };
                updateBioAndPropagate({
                  ...bio,
                  timelineTracks: [...bio.timelineTracks, newTrack],
                });
                setActiveTrackTab(newTrack.id);
                setNewTrackTitle("");
                setAddingTrackFor(null);
              }}
              className="inline-flex items-center gap-1 shrink-0"
            >
              <input
                type="text"
                value={newTrackTitle}
                onChange={(e) => setNewTrackTitle(e.target.value)}
                placeholder="Timeline name..."
                autoFocus
                className="w-32 px-2 py-1.5 rounded-lg border text-xs bg-transparent focus:outline-none"
                style={{ borderColor: "var(--border-subtle)" }}
              />
              <button
                type="submit"
                className="min-h-[32px] px-2.5 rounded-lg text-xs font-medium cursor-pointer"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-fg)",
                }}
              >
                Add
              </button>
              <button
                type="button"
                onClick={() => {
                  setAddingTrackFor(null);
                  setNewTrackTitle("");
                }}
                className="p-1 cursor-pointer"
                style={{ color: "var(--text-muted)" }}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => {
                setNewTrackTitle("");
                setAddingTrackFor(kind);
              }}
              className="min-h-[34px] px-2.5 rounded-lg border border-dashed text-xs font-medium whitespace-nowrap shrink-0 inline-flex items-center gap-1 cursor-pointer"
              style={{
                borderColor: "var(--border-subtle)",
                color: "var(--text-muted)",
              }}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Timeline</span>
            </button>
          )}
        </div>

        {/* Quick Add Bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!qaTitle.trim() && !qaOrg.trim()) return;
            const [start = "", end = ""] = qaDates
              .split(/[-–]/)
              .map((s) => s.trim());
            const defaultTrackId =
              activeTrackTab !== "all"
                ? activeTrackTab
                : tracksForKind[0]?.id ??
                  (isEducation ? "track-education" : "track-tech");
            const created: BioTimelineEntry = {
              id: dossierUid("tl"),
              kind,
              trackId: defaultTrackId,
              title: qaTitle.trim() || (isEducation ? "Degree" : "Role Title"),
              organization: qaOrg.trim(),
              location: "",
              startDate: start,
              endDate: end,
              current: end.toLowerCase() === "present",
              summary: "",
              bullets: [],
              tags: [],
              updatedAt: new Date().toISOString(),
            };
            updateBioAndPropagate({
              ...bio,
              timelineEntries: [created, ...bio.timelineEntries],
            });
            setQaTitle("");
            setQaOrg("");
            setQaDates("");
            onToast(
              `Added ${isEducation ? "education" : "experience"} entry to Bio`,
              "success",
            );
          }}
          className="p-2.5 rounded-xl border flex flex-wrap items-center gap-2"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <input
            type="text"
            value={qaTitle}
            onChange={(e) => setQaTitle(e.target.value)}
            placeholder="Title / Degree"
            className="flex-1 min-w-[140px] px-2.5 py-1.5 rounded-lg border text-xs bg-transparent focus:outline-none"
            style={{ borderColor: "var(--border-subtle)" }}
          />
          <input
            type="text"
            value={qaOrg}
            onChange={(e) => setQaOrg(e.target.value)}
            placeholder="Company / School"
            className="flex-1 min-w-[140px] px-2.5 py-1.5 rounded-lg border text-xs bg-transparent focus:outline-none"
            style={{ borderColor: "var(--border-subtle)" }}
          />
          <input
            type="text"
            value={qaDates}
            onChange={(e) => setQaDates(e.target.value)}
            placeholder="2022-04 - Present"
            className="w-36 px-2.5 py-1.5 rounded-lg border text-xs bg-transparent focus:outline-none"
            style={{ borderColor: "var(--border-subtle)" }}
          />
          <button
            type="submit"
            className="min-h-[34px] px-3.5 rounded-lg text-xs font-medium inline-flex items-center gap-1 cursor-pointer shrink-0"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-fg)",
            }}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add</span>
          </button>
        </form>

        {entries.length === 0 ? (
          <EmptyTabState
            label={`No ${isEducation ? "education" : "experience"} entries in this track yet.`}
          />
        ) : (
          <div className="relative pl-5 space-y-3">
            <div
              className="absolute left-1.5 top-2 bottom-2 w-px"
              style={{ backgroundColor: "var(--border-subtle)" }}
              aria-hidden="true"
            />
            {entries.map((entry, idx) => {
              const patchEntry = (patch: Partial<BioTimelineEntry>) => {
                const nextBio: DossierBio = {
                  ...bio,
                  timelineEntries: bio.timelineEntries.map((x) =>
                    x.id === entry.id
                      ? {
                          ...x,
                          ...patch,
                          updatedAt: new Date().toISOString(),
                        }
                      : x,
                  ),
                };
                updateBioAndPropagate(nextBio, entry.id);
              };

              const selectableTracks = bio.timelineTracks.some(
                (t) => t.id === entry.trackId,
              )
                ? tracksForKind.some((t) => t.id === entry.trackId)
                  ? tracksForKind
                  : [
                      ...tracksForKind,
                      ...bio.timelineTracks.filter(
                        (t) => t.id === entry.trackId,
                      ),
                    ]
                : tracksForKind;

              const moveRelativeToSibling = (delta: -1 | 1) => {
                const sibling = entries[idx + delta];
                if (!sibling) return;
                updateBioAndPropagate({
                  ...bio,
                  timelineEntries: reorderByTarget(
                    bio.timelineEntries,
                    entry.id,
                    sibling.id,
                    delta < 0 ? "before" : "after",
                  ),
                });
              };

              const dragMeta: DossierDragItemMeta = {
                id: entry.id,
                containerId: dragSectionKey,
                kind: dragSectionKey,
                label: entry.title || entry.organization || "Timeline entry",
              };
              const isDraggingThis = dnd.activeDrag?.item.id === entry.id;
              const insertPos = dnd.getItemInsertionPosition(
                dragSectionKey,
                entry.id,
              );

              return (
                <div
                  key={entry.id}
                  data-search-target-id={entry.id}
                  ref={(el) => dnd.registerItemRef(dragSectionKey, entry.id, el)}
                  {...dnd.getCardTouchProps(dragMeta)}
                  className="relative p-3.5 rounded-xl border space-y-2.5 transition-opacity"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: isDraggingThis
                      ? "var(--accent)"
                      : "var(--border-subtle)",
                    opacity: isDraggingThis ? 0.5 : 1,
                  }}
                >
                  <DossierInsertionLine position={insertPos} />
                  <span
                    className="absolute -left-[18px] top-5 w-2 h-2 rounded-full border"
                    style={{
                      backgroundColor: "var(--bg-canvas)",
                      borderColor: "var(--text-secondary)",
                    }}
                    aria-hidden="true"
                  />

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs">
                      <span
                        {...dnd.getGripProps(dragMeta)}
                        title={
                          canReorderManually
                            ? "Drag to reorder or drop onto a timeline track"
                            : "Drag onto a timeline track tab to move"
                        }
                        className="inline-flex items-center justify-center p-0.5 rounded hover:bg-[var(--bg-surface-hover)] cursor-grab active:cursor-grabbing"
                      >
                        <GripVertical
                          className="w-3.5 h-3.5 shrink-0"
                          style={{ color: "var(--text-muted)" }}
                        />
                      </span>
                      <select
                        value={entry.kind}
                        onChange={(e) => {
                          const nextKind = e.target
                            .value as BioTimelineEntryKind;
                          const nextKindTracks = getTracksForTimelineKind(
                            bio.timelineTracks,
                            nextKind,
                          );
                          patchEntry({
                            kind: nextKind,
                            trackId: nextKindTracks[0]?.id ?? entry.trackId,
                          });
                        }}
                        className="text-xs font-medium bg-transparent focus:outline-none cursor-pointer"
                        style={{ color: "var(--accent)" }}
                      >
                        <option value="experience">Experience</option>
                        <option value="education">Education</option>
                      </select>
                      <span style={{ color: "var(--text-muted)" }}>·</span>
                      <select
                        value={entry.trackId}
                        onChange={(e) => patchEntry({ trackId: e.target.value })}
                        className="text-xs bg-transparent focus:outline-none cursor-pointer"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {selectableTracks.map((tr) => (
                          <option key={tr.id} value={tr.id}>
                            {tr.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <UsageBadgePopover
                        bioId={entry.id}
                        resumes={resumes}
                        onOpenResume={onOpenResume}
                      />
                      <button
                        type="button"
                        onClick={() => patchEntry({ pinned: !entry.pinned })}
                        className="p-1.5 rounded cursor-pointer"
                        style={{
                          color: entry.pinned
                            ? "var(--accent)"
                            : "var(--text-muted)",
                        }}
                        title={entry.pinned ? "Unstar" : "Star for quick slotting"}
                      >
                        <Star
                          className={`w-3.5 h-3.5 ${entry.pinned ? "fill-current" : ""}`}
                        />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveRelativeToSibling(-1)}
                        disabled={!canReorderManually || idx === 0}
                        className="p-1 rounded disabled:opacity-30 cursor-pointer"
                        style={{ color: "var(--text-muted)" }}
                        title={
                          canReorderManually
                            ? "Move up"
                            : "Select a timeline track to reorder manually"
                        }
                      >
                        <ChevronUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveRelativeToSibling(1)}
                        disabled={
                          !canReorderManually || idx === entries.length - 1
                        }
                        className="p-1 rounded disabled:opacity-30 cursor-pointer"
                        style={{ color: "var(--text-muted)" }}
                        title={
                          canReorderManually
                            ? "Move down"
                            : "Select a timeline track to reorder manually"
                        }
                      >
                        <ChevronDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateBioAndPropagate({
                            ...bio,
                            timelineEntries: bio.timelineEntries.filter(
                              (x) => x.id !== entry.id,
                            ),
                          })
                        }
                        className="p-1.5 rounded cursor-pointer"
                        style={{ color: "var(--text-muted)" }}
                        title="Delete entry"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Identical card fields and labels for both Experience & Education */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-xs">
                    <input
                      type="text"
                      value={entry.title}
                      onChange={(e) => patchEntry({ title: e.target.value })}
                      placeholder="Title / Degree"
                      className="px-2.5 py-1.5 rounded border font-medium bg-transparent focus:outline-none"
                      style={{ borderColor: "var(--border-subtle)" }}
                    />
                    <input
                      type="text"
                      value={entry.organization}
                      onChange={(e) =>
                        patchEntry({ organization: e.target.value })
                      }
                      placeholder="Company / School"
                      className="px-2.5 py-1.5 rounded border bg-transparent focus:outline-none"
                      style={{ borderColor: "var(--border-subtle)" }}
                    />
                    <input
                      type="text"
                      value={entry.location}
                      onChange={(e) => patchEntry({ location: e.target.value })}
                      placeholder="Location"
                      className="px-2.5 py-1.5 rounded border bg-transparent focus:outline-none"
                      style={{ borderColor: "var(--border-subtle)" }}
                    />
                    <div className="flex items-center gap-1">
                      <input
                        type="text"
                        value={entry.startDate}
                        onChange={(e) =>
                          patchEntry({ startDate: e.target.value })
                        }
                        placeholder="Start"
                        className="w-1/2 px-2 py-1.5 rounded border bg-transparent focus:outline-none tabular-nums"
                        style={{ borderColor: "var(--border-subtle)" }}
                      />
                      <input
                        type="text"
                        value={entry.current ? "Present" : entry.endDate}
                        onChange={(e) =>
                          patchEntry({
                            endDate: e.target.value,
                            current: e.target.value.toLowerCase() === "present",
                          })
                        }
                        placeholder="End"
                        className="w-1/2 px-2 py-1.5 rounded border bg-transparent focus:outline-none tabular-nums"
                        style={{ borderColor: "var(--border-subtle)" }}
                      />
                    </div>
                  </div>

                  <input
                    type="text"
                    value={entry.summary ?? ""}
                    onChange={(e) => patchEntry({ summary: e.target.value })}
                    placeholder="Optional 1-line summary or coursework..."
                    className="w-full px-2.5 py-1 rounded border text-xs bg-transparent focus:outline-none"
                    style={{
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-secondary)",
                    }}
                  />

                  <div className="space-y-1.5 pt-1">
                    {entry.bullets.map((bul, bIdx) => (
                      <div key={bul.id} className="flex items-start gap-1.5">
                        <span
                          className="mt-1.5 text-xs"
                          style={{ color: "var(--text-muted)" }}
                        >
                          •
                        </span>
                        <input
                          type="text"
                          value={bul.text}
                          onChange={(e) =>
                            patchEntry({
                              bullets: entry.bullets.map((b) =>
                                b.id === bul.id
                                  ? { ...b, text: e.target.value }
                                  : b,
                              ),
                            })
                          }
                          placeholder="Achievement or responsibility bullet..."
                          className="flex-1 px-2 py-1 rounded border text-xs bg-transparent focus:outline-none"
                          style={{ borderColor: "var(--border-subtle)" }}
                        />
                        <button
                          type="button"
                          onClick={() =>
                            patchEntry({
                              bullets: moveArrayItem(
                                entry.bullets,
                                bIdx,
                                bIdx - 1,
                              ),
                            })
                          }
                          disabled={bIdx === 0}
                          className="p-1 disabled:opacity-30 cursor-pointer"
                          style={{ color: "var(--text-muted)" }}
                        >
                          <ChevronUp className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            patchEntry({
                              bullets: entry.bullets.filter(
                                (b) => b.id !== bul.id,
                              ),
                            })
                          }
                          className="p-1 cursor-pointer"
                          style={{ color: "var(--text-muted)" }}
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() =>
                        patchEntry({
                          bullets: [
                            ...entry.bullets,
                            { id: dossierUid("bb"), text: "" },
                          ],
                        })
                      }
                      className="text-xs font-medium inline-flex items-center gap-1 hover:underline cursor-pointer"
                      style={{ color: "var(--accent)" }}
                    >
                      <Plus className="w-3 h-3" />
                      <span>Add bullet</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    );
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
      {/* Top Toolbar + Notes-Aligned Underline Category Tabs */}
      <div
        className="shrink-0 border-b px-4 sm:px-6 lg:px-8 pt-2.5"
        style={{
          backgroundColor: "var(--bg-canvas)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="max-w-4xl mx-auto space-y-2">
          {/* Search + Starred Only + Import/Export */}
          <div className="flex flex-wrap items-center gap-2">
            <div
              className="flex-1 min-w-[200px] h-8 flex items-center gap-2 px-2.5 rounded-lg border"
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
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search across headers, pitches, roles, projects, and skills..."
                className="w-full bg-transparent text-xs focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="cursor-pointer"
                  style={{ color: "var(--text-muted)" }}
                  aria-label="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setPinnedOnly((v) => !v)}
              className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[var(--bg-surface-hover)] cursor-pointer whitespace-nowrap shrink-0 transition-colors"
              style={{
                backgroundColor: pinnedOnly
                  ? "var(--accent-soft)"
                  : "var(--bg-surface)",
                borderColor: pinnedOnly
                  ? "var(--accent)"
                  : "var(--border-subtle)",
                color: pinnedOnly
                  ? "var(--accent)"
                  : "var(--text-primary)",
              }}
            >
              <Star
                className={`w-3.5 h-3.5 ${pinnedOnly ? "fill-current" : ""}`}
              />
              <span>Starred Only</span>
            </button>

            <button
              type="button"
              onClick={() => setIoModalOpen(true)}
              className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[var(--bg-surface-hover)] cursor-pointer whitespace-nowrap shrink-0 transition-colors"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
            >
              <FileUp className="w-3.5 h-3.5" />
              <span>Import / Export</span>
            </button>
          </div>

          {/* Horizontal Underline Tab Strip matching Notes Workspace */}
          <nav
            className="flex items-center gap-1 overflow-x-auto no-scrollbar -mb-px"
            aria-label="Bio categories"
          >
            {subTabs.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className="h-10 px-3 inline-flex items-center gap-1.5 text-xs font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  style={{
                    borderColor: active ? "var(--accent)" : "transparent",
                    color: active
                      ? "var(--text-primary)"
                      : "var(--text-muted)",
                  }}
                >
                  <span>{tab.label}</span>
                  <span
                    className="tabular-nums text-[11px]"
                    style={{
                      color: active ? "var(--accent)" : "var(--text-muted)",
                    }}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </nav>
        </div>
      </div>

      {/* Main Single-Tab Canvas */}
      <div className="flex-1 min-h-0 overflow-y-auto px-4 py-5 lg:px-8 lg:py-6">
        <div className="max-w-4xl mx-auto pb-16">
          {/* ================================================================
              1. PERSONAL HEADERS (1-column clean card-like rows)
              ================================================================ */}
          {activeTab === "headers" && (
            <section className="space-y-4">
              <div className="flex items-baseline justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold tracking-tight">
                    Personal Headers
                  </h2>
                  <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                    Contact identity profiles ready to slot into any resume
                  </p>
                </div>
                <span
                  className="text-xs tabular-nums"
                  style={{ color: "var(--text-muted)" }}
                >
                  {visibleHeaders.length}
                </span>
              </div>

              {/* Inline Quick-Add Bar */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!qaHeaderName.trim() && !qaHeaderLabel.trim()) return;
                  const now = new Date().toISOString();
                  const created: BioHeaderProfile = {
                    id: dossierUid("hdr"),
                    label: qaHeaderLabel.trim() || "New Header",
                    fullName: qaHeaderName.trim() || "Full Name",
                    headline: qaHeaderHeadline.trim(),
                    email: "",
                    phone: "",
                    location: "",
                    website: "",
                    links: [],
                    updatedAt: now,
                  };
                  updateBioAndPropagate({
                    ...bio,
                    headers: [created, ...bio.headers],
                  });
                  setQaHeaderLabel("");
                  setQaHeaderName("");
                  setQaHeaderHeadline("");
                  onToast("Added personal header to Bio", "success");
                }}
                className="p-2.5 rounded-xl border flex flex-wrap items-center gap-2"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <input
                  type="text"
                  value={qaHeaderLabel}
                  onChange={(e) => setQaHeaderLabel(e.target.value)}
                  placeholder="Profile label (e.g. Tech Lead)"
                  className="w-40 px-2.5 py-1.5 rounded-lg border text-xs bg-transparent focus:outline-none"
                  style={{ borderColor: "var(--border-subtle)" }}
                />
                <input
                  type="text"
                  value={qaHeaderName}
                  onChange={(e) => setQaHeaderName(e.target.value)}
                  placeholder="Full name"
                  className="flex-1 min-w-[140px] px-2.5 py-1.5 rounded-lg border text-xs bg-transparent focus:outline-none"
                  style={{ borderColor: "var(--border-subtle)" }}
                />
                <input
                  type="text"
                  value={qaHeaderHeadline}
                  onChange={(e) => setQaHeaderHeadline(e.target.value)}
                  placeholder="Headline (optional)"
                  className="flex-1 min-w-[160px] px-2.5 py-1.5 rounded-lg border text-xs bg-transparent focus:outline-none"
                  style={{ borderColor: "var(--border-subtle)" }}
                />
                <button
                  type="submit"
                  className="min-h-[34px] px-3.5 rounded-lg text-xs font-medium inline-flex items-center gap-1 cursor-pointer shrink-0"
                  style={{
                    backgroundColor: "var(--accent)",
                    color: "var(--accent-fg)",
                  }}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Header</span>
                </button>
              </form>

              {visibleHeaders.length === 0 ? (
                <EmptyTabState label="No personal headers match your filters yet." />
              ) : (
                <div className="space-y-3.5">
                  {visibleHeaders.map((hdr, idx) => {
                    const patchHeader = (patch: Partial<BioHeaderProfile>) => {
                      const updated: BioHeaderProfile = {
                        ...hdr,
                        ...patch,
                        updatedAt: new Date().toISOString(),
                      };
                      const nextBio: DossierBio = {
                        ...bio,
                        headers: bio.headers.map((x) =>
                          x.id === hdr.id ? updated : x,
                        ),
                      };
                      onCommit(
                        nextBio,
                        propagateBioHeaderToResumes(updated, resumes),
                      );
                    };

                    const moveHeaderSibling = (delta: -1 | 1) => {
                      const sibling = visibleHeaders[idx + delta];
                      if (!sibling) return;
                      updateBioAndPropagate({
                        ...bio,
                        headers: reorderByTarget(
                          bio.headers,
                          hdr.id,
                          sibling.id,
                          delta < 0 ? "before" : "after",
                        ),
                      });
                    };

                    const hdrDragMeta: DossierDragItemMeta = {
                      id: hdr.id,
                      containerId: "headers",
                      kind: "headers",
                      label: hdr.label || hdr.fullName || "Header Profile",
                    };
                    const isDraggingHdr = dnd.activeDrag?.item.id === hdr.id;
                    const hdrInsertPos = dnd.getItemInsertionPosition(
                      "headers",
                      hdr.id,
                    );

                    return (
                      <div
                        key={hdr.id}
                        data-search-target-id={hdr.id}
                        ref={(el) => dnd.registerItemRef("headers", hdr.id, el)}
                        {...dnd.getCardTouchProps(hdrDragMeta)}
                        className="relative rounded-xl border overflow-hidden transition-opacity"
                        style={{
                          backgroundColor: "var(--bg-surface)",
                          borderColor: isDraggingHdr
                            ? "var(--accent)"
                            : "var(--border-subtle)",
                          opacity: isDraggingHdr ? 0.5 : 1,
                        }}
                      >
                        <DossierInsertionLine position={hdrInsertPos} />
                        {/* Card Top Strip: Profile Label & Actions */}
                        <div
                          className="px-4 py-2 border-b flex items-center justify-between gap-2"
                          style={{
                            backgroundColor: "var(--bg-surface-subtle)",
                            borderColor: "var(--border-subtle)",
                          }}
                        >
                          <div className="flex items-center gap-2 min-w-0 flex-1">
                            <span
                              {...dnd.getGripProps(hdrDragMeta)}
                              title="Drag to reorder"
                              className="inline-flex items-center justify-center p-0.5 rounded hover:bg-[var(--bg-surface-hover)] cursor-grab active:cursor-grabbing"
                            >
                              <GripVertical
                                className="w-3.5 h-3.5 shrink-0"
                                style={{ color: "var(--text-muted)" }}
                              />
                            </span>
                            <span
                              className="text-[11px] uppercase tracking-wider font-medium shrink-0"
                              style={{ color: "var(--text-muted)" }}
                            >
                              Profile
                            </span>
                            <input
                              type="text"
                              value={hdr.label}
                              onChange={(e) =>
                                patchHeader({ label: e.target.value })
                              }
                              placeholder="Profile label"
                              className="text-xs font-semibold bg-transparent focus:outline-none min-w-0 flex-1 rounded px-1.5 py-0.5 focus:bg-[var(--bg-surface)]"
                            />
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <UsageBadgePopover
                              bioId={hdr.id}
                              resumes={resumes}
                              onOpenResume={onOpenResume}
                            />
                            <button
                              type="button"
                              onClick={() =>
                                patchHeader({ pinned: !hdr.pinned })
                              }
                              className="p-1.5 rounded hover:opacity-80 cursor-pointer"
                              style={{
                                color: hdr.pinned
                                  ? "var(--accent)"
                                  : "var(--text-muted)",
                              }}
                              title={
                                hdr.pinned
                                  ? "Unstar"
                                  : "Star for quick slotting"
                              }
                            >
                              <Star
                                className={`w-3.5 h-3.5 ${hdr.pinned ? "fill-current" : ""}`}
                              />
                            </button>
                            <button
                              type="button"
                              onClick={() => moveHeaderSibling(-1)}
                              disabled={idx === 0}
                              className="p-1 rounded disabled:opacity-30 cursor-pointer"
                              style={{ color: "var(--text-muted)" }}
                              title="Move up"
                            >
                              <ChevronUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => moveHeaderSibling(1)}
                              disabled={idx === visibleHeaders.length - 1}
                              className="p-1 rounded disabled:opacity-30 cursor-pointer"
                              style={{ color: "var(--text-muted)" }}
                              title="Move down"
                            >
                              <ChevronDown className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                updateBioAndPropagate({
                                  ...bio,
                                  headers: bio.headers.filter(
                                    (x) => x.id !== hdr.id,
                                  ),
                                })
                              }
                              className="p-1.5 rounded hover:opacity-80 cursor-pointer"
                              style={{ color: "var(--text-muted)" }}
                              title="Delete header"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {/* Clean Identity Preview + Seamless Inline Editing */}
                        <div className="px-4 pt-3.5 pb-3 space-y-3">
                          <HeaderPhotoControl
                            mode="bio"
                            photoUrl={hdr.photoUrl}
                            onChange={(patch) => patchHeader(patch)}
                            onToast={onToast}
                          />

                          <div className="space-y-0.5">
                            <input
                              type="text"
                              value={hdr.fullName}
                              onChange={(e) =>
                                patchHeader({ fullName: e.target.value })
                              }
                              placeholder="Full Name"
                              className="w-full text-base font-semibold tracking-tight bg-transparent focus:outline-none rounded-md px-2 -mx-2 py-0.5 hover:bg-[var(--bg-canvas)] focus:bg-[var(--bg-canvas)] transition-colors"
                            />
                            <input
                              type="text"
                              value={hdr.headline}
                              onChange={(e) =>
                                patchHeader({ headline: e.target.value })
                              }
                              placeholder="Role headline or tagline..."
                              className="w-full text-xs font-medium bg-transparent focus:outline-none rounded-md px-2 -mx-2 py-0.5 hover:bg-[var(--bg-canvas)] focus:bg-[var(--bg-canvas)] transition-colors"
                              style={{ color: "var(--text-secondary)" }}
                            />
                          </div>

                          {/* Organized 4-field Icon Contact Bar */}
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                            <label
                              className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-xs"
                              style={{
                                backgroundColor: "var(--bg-canvas)",
                                borderColor: "var(--border-subtle)",
                              }}
                            >
                              <Mail
                                className="w-3.5 h-3.5 shrink-0"
                                style={{ color: "var(--text-muted)" }}
                              />
                              <input
                                type="email"
                                value={hdr.email}
                                onChange={(e) =>
                                  patchHeader({ email: e.target.value })
                                }
                                placeholder="Email"
                                className="w-full bg-transparent focus:outline-none min-w-0"
                              />
                            </label>

                            <label
                              className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-xs"
                              style={{
                                backgroundColor: "var(--bg-canvas)",
                                borderColor: "var(--border-subtle)",
                              }}
                            >
                              <Phone
                                className="w-3.5 h-3.5 shrink-0"
                                style={{ color: "var(--text-muted)" }}
                              />
                              <input
                                type="text"
                                value={hdr.phone}
                                onChange={(e) =>
                                  patchHeader({ phone: e.target.value })
                                }
                                placeholder="Phone"
                                className="w-full bg-transparent focus:outline-none min-w-0 tabular-nums"
                              />
                            </label>

                            <label
                              className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-xs"
                              style={{
                                backgroundColor: "var(--bg-canvas)",
                                borderColor: "var(--border-subtle)",
                              }}
                            >
                              <MapPin
                                className="w-3.5 h-3.5 shrink-0"
                                style={{ color: "var(--text-muted)" }}
                              />
                              <input
                                type="text"
                                value={hdr.location}
                                onChange={(e) =>
                                  patchHeader({ location: e.target.value })
                                }
                                placeholder="Location"
                                className="w-full bg-transparent focus:outline-none min-w-0"
                              />
                            </label>

                            <label
                              className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-xs"
                              style={{
                                backgroundColor: "var(--bg-canvas)",
                                borderColor: "var(--border-subtle)",
                              }}
                            >
                              <Globe
                                className="w-3.5 h-3.5 shrink-0"
                                style={{ color: "var(--text-muted)" }}
                              />
                              <input
                                type="text"
                                value={hdr.website}
                                onChange={(e) =>
                                  patchHeader({ website: e.target.value })
                                }
                                placeholder="Website"
                                className="w-full bg-transparent focus:outline-none min-w-0"
                              />
                            </label>
                          </div>
                        </div>

                        {/* Links Footer Strip */}
                        <div
                          className="px-4 py-2 border-t flex flex-wrap items-center gap-2"
                          style={{
                            backgroundColor: "var(--bg-canvas)",
                            borderColor: "var(--border-subtle)",
                          }}
                        >
                          <span
                            className="text-[11px] font-medium shrink-0"
                            style={{ color: "var(--text-muted)" }}
                          >
                            Links
                          </span>
                          {hdr.links.map((lnk) => (
                            <div
                              key={lnk.id}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-md border text-xs"
                              style={{
                                backgroundColor: "var(--bg-surface)",
                                borderColor: "var(--border-subtle)",
                              }}
                            >
                              <input
                                type="text"
                                value={lnk.label}
                                onChange={(e) =>
                                  patchHeader({
                                    links: hdr.links.map((x) =>
                                      x.id === lnk.id
                                        ? { ...x, label: e.target.value }
                                        : x,
                                    ),
                                  })
                                }
                                placeholder="Label"
                                className="w-20 font-medium bg-transparent focus:outline-none"
                              />
                              <span style={{ color: "var(--border-subtle)" }}>
                                /
                              </span>
                              <input
                                type="text"
                                value={lnk.url}
                                onChange={(e) =>
                                  patchHeader({
                                    links: hdr.links.map((x) =>
                                      x.id === lnk.id
                                        ? { ...x, url: e.target.value }
                                        : x,
                                    ),
                                  })
                                }
                                placeholder="https://..."
                                className="w-36 sm:w-44 bg-transparent focus:outline-none"
                                style={{ color: "var(--text-secondary)" }}
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  patchHeader({
                                    links: hdr.links.filter(
                                      (x) => x.id !== lnk.id,
                                    ),
                                  })
                                }
                                className="p-0.5 cursor-pointer opacity-70 hover:opacity-100"
                                style={{ color: "var(--text-muted)" }}
                                aria-label="Remove link"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </div>
                          ))}
                          <button
                            type="button"
                            onClick={() =>
                              patchHeader({
                                links: [
                                  ...hdr.links,
                                  { id: dossierUid("lnk"), label: "", url: "" },
                                ],
                              })
                            }
                            className="text-xs font-medium inline-flex items-center gap-1 hover:underline cursor-pointer"
                            style={{ color: "var(--accent)" }}
                          >
                            <Plus className="w-3 h-3" />
                            <span>Add link</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* ================================================================
              2. SUMMARIES (Auto-sizing inline editor, zero jump, no word count)
              ================================================================ */}
          {activeTab === "summaries" && (
            <section className="space-y-4">
              <div className="flex items-baseline justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold tracking-tight">
                    Summaries
                  </h2>
                  <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                    Role-tailored career pitches — cards size smoothly to your text
                  </p>
                </div>
                <span
                  className="text-xs tabular-nums"
                  style={{ color: "var(--text-muted)" }}
                >
                  {visibleSummaries.length}
                </span>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!qaSumText.trim() && !qaSumTag.trim()) return;
                  const created: BioSummaryItem = {
                    id: dossierUid("sum"),
                    titleTag: qaSumTag.trim() || "Summary",
                    targetRole: qaSumRole.trim(),
                    text: qaSumText.trim(),
                    updatedAt: new Date().toISOString(),
                  };
                  updateBioAndPropagate({
                    ...bio,
                    summaries: [created, ...bio.summaries],
                  });
                  setQaSumTag("");
                  setQaSumRole("");
                  setQaSumText("");
                  onToast("Added summary to Bio", "success");
                }}
                className="p-3 rounded-xl border space-y-2"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={qaSumTag}
                    onChange={(e) => setQaSumTag(e.target.value)}
                    placeholder="Title tag (e.g. Systems Focus)"
                    className="flex-1 min-w-[150px] px-2.5 py-1.5 rounded-lg border text-xs bg-transparent focus:outline-none"
                    style={{ borderColor: "var(--border-subtle)" }}
                  />
                  <input
                    type="text"
                    value={qaSumRole}
                    onChange={(e) => setQaSumRole(e.target.value)}
                    placeholder="Target role (e.g. Staff Frontend)"
                    className="flex-1 min-w-[150px] px-2.5 py-1.5 rounded-lg border text-xs bg-transparent focus:outline-none"
                    style={{ borderColor: "var(--border-subtle)" }}
                  />
                </div>
                <div className="flex gap-2 items-end">
                  <AutoResizeTextarea
                    value={qaSumText}
                    onChange={setQaSumText}
                    placeholder="Write a concise career summary pitch..."
                    className="flex-1 px-2.5 py-1.5 rounded-lg border text-xs"
                    style={{ borderColor: "var(--border-subtle)" }}
                  />
                  <button
                    type="submit"
                    className="min-h-[34px] px-3.5 rounded-lg text-xs font-medium inline-flex items-center gap-1 cursor-pointer shrink-0"
                    style={{
                      backgroundColor: "var(--accent)",
                      color: "var(--accent-fg)",
                    }}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Pitch</span>
                  </button>
                </div>
              </form>

              {visibleSummaries.length === 0 ? (
                <EmptyTabState label="No summaries match your filters yet." />
              ) : (
                <div className="space-y-3">
                  {visibleSummaries.map((sum, idx) => {
                    const patchSum = (patch: Partial<BioSummaryItem>) => {
                      const nextBio: DossierBio = {
                        ...bio,
                        summaries: bio.summaries.map((x) =>
                          x.id === sum.id
                            ? {
                                ...x,
                                ...patch,
                                updatedAt: new Date().toISOString(),
                              }
                            : x,
                        ),
                      };
                      updateBioAndPropagate(nextBio, sum.id);
                    };

                    const moveSumSibling = (delta: -1 | 1) => {
                      const sibling = visibleSummaries[idx + delta];
                      if (!sibling) return;
                      updateBioAndPropagate({
                        ...bio,
                        summaries: reorderByTarget(
                          bio.summaries,
                          sum.id,
                          sibling.id,
                          delta < 0 ? "before" : "after",
                        ),
                      });
                    };

                    const sumDragMeta: DossierDragItemMeta = {
                      id: sum.id,
                      containerId: "summaries",
                      kind: "summaries",
                      label: sum.titleTag || sum.targetRole || "Summary",
                    };
                    const isDraggingSum = dnd.activeDrag?.item.id === sum.id;
                    const sumInsertPos = dnd.getItemInsertionPosition(
                      "summaries",
                      sum.id,
                    );

                    return (
                      <article
                        key={sum.id}
                        data-search-target-id={sum.id}
                        ref={(el) => dnd.registerItemRef("summaries", sum.id, el)}
                        {...dnd.getCardTouchProps(sumDragMeta)}
                        className="relative rounded-xl border overflow-hidden transition-opacity"
                        style={{
                          backgroundColor: "var(--bg-surface)",
                          borderColor: isDraggingSum
                            ? "var(--accent)"
                            : "var(--border-subtle)",
                          opacity: isDraggingSum ? 0.5 : 1,
                        }}
                      >
                        <DossierInsertionLine position={sumInsertPos} />
                        {/* Editorial Header Bar */}
                        <div
                          className="px-4 py-2.5 border-b flex flex-wrap items-center justify-between gap-2"
                          style={{
                            borderColor: "var(--border-subtle)",
                            backgroundColor: "var(--bg-surface-subtle)",
                          }}
                        >
                          <div className="flex items-center gap-2 flex-1 min-w-[200px]">
                            <span
                              {...dnd.getGripProps(sumDragMeta)}
                              title="Drag to reorder"
                              className="inline-flex items-center justify-center p-0.5 rounded hover:bg-[var(--bg-surface-hover)] cursor-grab active:cursor-grabbing"
                            >
                              <GripVertical
                                className="w-3.5 h-3.5 shrink-0"
                                style={{ color: "var(--text-muted)" }}
                              />
                            </span>
                            <input
                              type="text"
                              value={sum.titleTag}
                              onChange={(e) =>
                                patchSum({ titleTag: e.target.value })
                              }
                              placeholder="Title tag"
                              className="text-xs font-semibold bg-transparent focus:outline-none min-w-[90px] max-w-[180px] rounded px-1.5 py-0.5 focus:bg-[var(--bg-surface)]"
                            />
                            <span style={{ color: "var(--text-muted)" }}>·</span>
                            <input
                              type="text"
                              value={sum.targetRole}
                              onChange={(e) =>
                                patchSum({ targetRole: e.target.value })
                              }
                              placeholder="Target role"
                              className="text-xs bg-transparent focus:outline-none flex-1 min-w-[120px] rounded px-1.5 py-0.5 focus:bg-[var(--bg-surface)]"
                              style={{ color: "var(--text-secondary)" }}
                            />
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <UsageBadgePopover
                              bioId={sum.id}
                              resumes={resumes}
                              onOpenResume={onOpenResume}
                            />
                            <button
                              type="button"
                              onClick={() => patchSum({ pinned: !sum.pinned })}
                              className="p-1.5 rounded cursor-pointer"
                              style={{
                                color: sum.pinned
                                  ? "var(--accent)"
                                  : "var(--text-muted)",
                              }}
                              title="Star"
                            >
                              <Star
                                className={`w-3.5 h-3.5 ${sum.pinned ? "fill-current" : ""}`}
                              />
                            </button>
                            <button
                              type="button"
                              onClick={() => moveSumSibling(-1)}
                              disabled={idx === 0}
                              className="p-1 rounded disabled:opacity-30 cursor-pointer"
                              style={{ color: "var(--text-muted)" }}
                            >
                              <ChevronUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => moveSumSibling(1)}
                              disabled={idx === visibleSummaries.length - 1}
                              className="p-1 rounded disabled:opacity-30 cursor-pointer"
                              style={{ color: "var(--text-muted)" }}
                            >
                              <ChevronDown className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                updateBioAndPropagate({
                                  ...bio,
                                  summaries: bio.summaries.filter(
                                    (x) => x.id !== sum.id,
                                  ),
                                })
                              }
                              className="p-1.5 rounded cursor-pointer"
                              style={{ color: "var(--text-muted)" }}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {/* Zero-jump content-sized Editorial Pitch Editor (no word count) */}
                        <div className="px-4 py-3">
                          <AutoResizeTextarea
                            value={sum.text}
                            onChange={(nextText) =>
                              patchSum({ text: nextText })
                            }
                            placeholder="Write your role-tailored pitch..."
                            className="text-sm leading-relaxed rounded-lg px-2 -mx-2 py-1 hover:bg-[var(--bg-canvas)] focus:bg-[var(--bg-canvas)] transition-colors"
                            style={{ color: "var(--text-primary)" }}
                          />
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* ================================================================
              3. EXPERIENCE (Dedicated split timeline tab)
              ================================================================ */}
          {activeTab === "experience" && renderTimelineSection("experience")}

          {/* ================================================================
              4. PROJECTS (Redesigned header-band cards + Sort dropdown)
              ================================================================ */}
          {activeTab === "projects" && (
            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold tracking-tight">
                    Projects
                  </h2>
                  <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                    Links, tech stack tags, and impact bullets
                  </p>
                </div>

                <div className="flex items-center gap-2.5 shrink-0">
                  <label
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    <ArrowUpDown
                      className="w-3.5 h-3.5 shrink-0"
                      style={{ color: "var(--text-muted)" }}
                    />
                    <span
                      className="text-[11px] font-medium"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Sort:
                    </span>
                    <select
                      value={projectSort}
                      onChange={(e) =>
                        setProjectSort(e.target.value as ProjectSortMode)
                      }
                      className="text-xs font-medium bg-transparent focus:outline-none cursor-pointer"
                      aria-label="Sort projects"
                    >
                      <option value="manual">Manual Order</option>
                      <option value="timeframe-desc">Timeframe Newest</option>
                      <option value="name-asc">Name A–Z</option>
                      <option value="updated-desc">Recently Updated</option>
                    </select>
                  </label>
                  <span
                    className="text-xs tabular-nums"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {visibleProjects.length}
                  </span>
                </div>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!qaProjName.trim()) return;
                  const created: BioProjectItem = {
                    id: dossierUid("prj"),
                    name: qaProjName.trim(),
                    roleOrContext: "",
                    timeframe: qaProjTime.trim(),
                    summary: qaProjSummary.trim(),
                    links: [],
                    techStack: [],
                    bullets: [],
                    updatedAt: new Date().toISOString(),
                  };
                  updateBioAndPropagate({
                    ...bio,
                    projects: [created, ...bio.projects],
                  });
                  setQaProjName("");
                  setQaProjTime("");
                  setQaProjSummary("");
                  onToast("Added project to Bio", "success");
                }}
                className="p-2.5 rounded-xl border flex flex-wrap items-center gap-2"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <input
                  type="text"
                  value={qaProjName}
                  onChange={(e) => setQaProjName(e.target.value)}
                  placeholder="Project name"
                  className="w-44 px-2.5 py-1.5 rounded-lg border text-xs bg-transparent focus:outline-none"
                  style={{ borderColor: "var(--border-subtle)" }}
                />
                <input
                  type="text"
                  value={qaProjTime}
                  onChange={(e) => setQaProjTime(e.target.value)}
                  placeholder="Year / Dates"
                  className="w-28 px-2.5 py-1.5 rounded-lg border text-xs bg-transparent focus:outline-none"
                  style={{ borderColor: "var(--border-subtle)" }}
                />
                <input
                  type="text"
                  value={qaProjSummary}
                  onChange={(e) => setQaProjSummary(e.target.value)}
                  placeholder="1-line summary..."
                  className="flex-1 min-w-[160px] px-2.5 py-1.5 rounded-lg border text-xs bg-transparent focus:outline-none"
                  style={{ borderColor: "var(--border-subtle)" }}
                />
                <button
                  type="submit"
                  className="min-h-[34px] px-3.5 rounded-lg text-xs font-medium inline-flex items-center gap-1 cursor-pointer shrink-0"
                  style={{
                    backgroundColor: "var(--accent)",
                    color: "var(--accent-fg)",
                  }}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Project</span>
                </button>
              </form>

              {visibleProjects.length === 0 ? (
                <EmptyTabState label="No projects match your filters yet." />
              ) : (
                <div className="space-y-3.5">
                  {visibleProjects.map((proj, idx) => {
                    const patchProj = (patch: Partial<BioProjectItem>) => {
                      const nextBio: DossierBio = {
                        ...bio,
                        projects: bio.projects.map((x) =>
                          x.id === proj.id
                            ? {
                                ...x,
                                ...patch,
                                updatedAt: new Date().toISOString(),
                              }
                            : x,
                        ),
                      };
                      updateBioAndPropagate(nextBio, proj.id);
                    };

                    const isManualSort = projectSort === "manual";
                    const moveProjSibling = (delta: -1 | 1) => {
                      const sibling = visibleProjects[idx + delta];
                      if (!sibling) return;
                      updateBioAndPropagate({
                        ...bio,
                        projects: reorderByTarget(
                          bio.projects,
                          proj.id,
                          sibling.id,
                          delta < 0 ? "before" : "after",
                        ),
                      });
                    };

                    const projDragMeta: DossierDragItemMeta = {
                      id: proj.id,
                      containerId: "projects",
                      kind: "projects",
                      label: proj.name || "Project",
                    };
                    const isDraggingProj = dnd.activeDrag?.item.id === proj.id;
                    const projInsertPos = isManualSort
                      ? dnd.getItemInsertionPosition("projects", proj.id)
                      : null;

                    return (
                      <article
                        key={proj.id}
                        data-search-target-id={proj.id}
                        ref={(el) => dnd.registerItemRef("projects", proj.id, el)}
                        {...(isManualSort ? dnd.getCardTouchProps(projDragMeta) : {})}
                        className="relative rounded-xl border overflow-hidden transition-opacity"
                        style={{
                          backgroundColor: "var(--bg-surface)",
                          borderColor: isDraggingProj
                            ? "var(--accent)"
                            : "var(--border-subtle)",
                          opacity: isDraggingProj ? 0.5 : 1,
                        }}
                      >
                        <DossierInsertionLine position={projInsertPos} />
                        {/* Clean Header Band: Project Name · Role/Context · Timeframe + Actions */}
                        <div
                          className="px-4 py-2.5 border-b flex flex-wrap items-center justify-between gap-2"
                          style={{
                            backgroundColor: "var(--bg-surface-subtle)",
                            borderColor: "var(--border-subtle)",
                          }}
                        >
                          <div className="flex flex-wrap items-center gap-1.5 flex-1 min-w-[220px]">
                            <span
                              {...(isManualSort ? dnd.getGripProps(projDragMeta) : {})}
                              title={
                                isManualSort
                                  ? "Drag to reorder"
                                  : "Switch to Manual Order to drag"
                              }
                              className={`inline-flex items-center justify-center p-0.5 rounded ${
                                isManualSort
                                  ? "hover:bg-[var(--bg-surface-hover)] cursor-grab active:cursor-grabbing"
                                  : "opacity-35 cursor-default"
                              }`}
                            >
                              <GripVertical
                                className="w-3.5 h-3.5 shrink-0"
                                style={{ color: "var(--text-muted)" }}
                              />
                            </span>
                            <input
                              type="text"
                              value={proj.name}
                              onChange={(e) =>
                                patchProj({ name: e.target.value })
                              }
                              placeholder="Project Name"
                              className="text-sm font-semibold bg-transparent focus:outline-none min-w-[110px] max-w-[220px] rounded px-1.5 py-0.5 focus:bg-[var(--bg-surface)]"
                            />
                            <span style={{ color: "var(--text-muted)" }}>·</span>
                            <input
                              type="text"
                              value={proj.roleOrContext}
                              onChange={(e) =>
                                patchProj({ roleOrContext: e.target.value })
                              }
                              placeholder="Role / context"
                              className="text-xs bg-transparent focus:outline-none flex-1 min-w-[110px] rounded px-1.5 py-0.5 focus:bg-[var(--bg-surface)]"
                              style={{ color: "var(--text-secondary)" }}
                            />
                            <span style={{ color: "var(--text-muted)" }}>·</span>
                            <input
                              type="text"
                              value={proj.timeframe}
                              onChange={(e) =>
                                patchProj({ timeframe: e.target.value })
                              }
                              placeholder="Year / Dates"
                              className="w-28 text-xs tabular-nums bg-transparent focus:outline-none rounded px-1.5 py-0.5 focus:bg-[var(--bg-surface)]"
                              style={{ color: "var(--text-muted)" }}
                            />
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <UsageBadgePopover
                              bioId={proj.id}
                              resumes={resumes}
                              onOpenResume={onOpenResume}
                            />
                            <button
                              type="button"
                              onClick={() =>
                                patchProj({ pinned: !proj.pinned })
                              }
                              className="p-1.5 rounded cursor-pointer"
                              style={{
                                color: proj.pinned
                                  ? "var(--accent)"
                                  : "var(--text-muted)",
                              }}
                              title={
                                proj.pinned
                                  ? "Unstar"
                                  : "Star for quick slotting"
                              }
                            >
                              <Star
                                className={`w-3.5 h-3.5 ${proj.pinned ? "fill-current" : ""}`}
                              />
                            </button>
                            <button
                              type="button"
                              onClick={() => moveProjSibling(-1)}
                              disabled={!isManualSort || idx === 0}
                              className="p-1 rounded disabled:opacity-30 cursor-pointer"
                              style={{ color: "var(--text-muted)" }}
                              title={
                                isManualSort
                                  ? "Move up"
                                  : "Switch sort to Manual Order to reorder"
                              }
                            >
                              <ChevronUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => moveProjSibling(1)}
                              disabled={
                                !isManualSort ||
                                idx === visibleProjects.length - 1
                              }
                              className="p-1 rounded disabled:opacity-30 cursor-pointer"
                              style={{ color: "var(--text-muted)" }}
                              title={
                                isManualSort
                                  ? "Move down"
                                  : "Switch sort to Manual Order to reorder"
                              }
                            >
                              <ChevronDown className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                updateBioAndPropagate({
                                  ...bio,
                                  projects: bio.projects.filter(
                                    (x) => x.id !== proj.id,
                                  ),
                                })
                              }
                              className="p-1.5 rounded cursor-pointer"
                              style={{ color: "var(--text-muted)" }}
                              title="Delete project"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {/* Card Body: Auto-sized Summary + Icon-Labeled Links + Tech Tags + Bullets */}
                        <div className="px-4 py-3.5 space-y-3">
                          <AutoResizeTextarea
                            value={proj.summary}
                            onChange={(val) => patchProj({ summary: val })}
                            placeholder="Write concise project summary..."
                            className="text-xs leading-relaxed rounded-lg px-2 -mx-2 py-1 hover:bg-[var(--bg-canvas)] focus:bg-[var(--bg-canvas)] transition-colors"
                            style={{ color: "var(--text-primary)" }}
                          />

                          {/* Icon-labeled Links */}
                          <div className="flex flex-wrap items-center gap-1.5 text-xs">
                            <span
                              className="inline-flex items-center gap-1 text-[11px] font-medium mr-1 shrink-0"
                              style={{ color: "var(--text-muted)" }}
                            >
                              <Link2 className="w-3 h-3" />
                              <span>Links</span>
                            </span>
                            {proj.links.map((lnk) => (
                              <div
                                key={lnk.id}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-md border"
                                style={{
                                  backgroundColor: "var(--bg-canvas)",
                                  borderColor: "var(--border-subtle)",
                                }}
                              >
                                <Globe
                                  className="w-3 h-3 shrink-0"
                                  style={{ color: "var(--text-muted)" }}
                                />
                                <input
                                  type="text"
                                  value={lnk.label}
                                  onChange={(e) =>
                                    patchProj({
                                      links: proj.links.map((l) =>
                                        l.id === lnk.id
                                          ? { ...l, label: e.target.value }
                                          : l,
                                      ),
                                    })
                                  }
                                  placeholder="Label"
                                  className="w-16 text-[11px] font-medium bg-transparent focus:outline-none"
                                />
                                <span style={{ color: "var(--border-subtle)" }}>
                                  /
                                </span>
                                <input
                                  type="text"
                                  value={lnk.url}
                                  onChange={(e) =>
                                    patchProj({
                                      links: proj.links.map((l) =>
                                        l.id === lnk.id
                                          ? { ...l, url: e.target.value }
                                          : l,
                                      ),
                                    })
                                  }
                                  placeholder="https://..."
                                  className="w-36 text-[11px] bg-transparent focus:outline-none"
                                  style={{ color: "var(--text-secondary)" }}
                                />
                                {lnk.url && (
                                  <a
                                    href={lnk.url}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="p-0.5 hover:opacity-80"
                                    style={{ color: "var(--accent)" }}
                                    title="Open link"
                                  >
                                    <ExternalLink className="w-3 h-3" />
                                  </a>
                                )}
                                <button
                                  type="button"
                                  onClick={() =>
                                    patchProj({
                                      links: proj.links.filter(
                                        (l) => l.id !== lnk.id,
                                      ),
                                    })
                                  }
                                  className="p-0.5 cursor-pointer opacity-70 hover:opacity-100"
                                  style={{ color: "var(--text-muted)" }}
                                  aria-label="Remove link"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              </div>
                            ))}
                            <button
                              type="button"
                              onClick={() =>
                                patchProj({
                                  links: [
                                    ...proj.links,
                                    {
                                      id: dossierUid("pl"),
                                      label: "Repo",
                                      url: "",
                                    },
                                  ],
                                })
                              }
                              className="text-[11px] font-medium inline-flex items-center gap-1 hover:underline cursor-pointer"
                              style={{ color: "var(--accent)" }}
                            >
                              <Plus className="w-3 h-3" />
                              <span>Add link</span>
                            </button>
                          </div>

                          {/* Tech Stack Tags */}
                          <div className="flex flex-wrap items-center gap-1.5 text-xs">
                            <span
                              className="inline-flex items-center gap-1 text-[11px] font-medium mr-1 shrink-0"
                              style={{ color: "var(--text-muted)" }}
                            >
                              <Code2 className="w-3 h-3" />
                              <span>Tech</span>
                            </span>
                            {proj.techStack.map((tag, tIdx) => (
                              <button
                                key={`${tag}-${tIdx}`}
                                type="button"
                                onClick={() =>
                                  patchProj({
                                    techStack: proj.techStack.filter(
                                      (_, i) => i !== tIdx,
                                    ),
                                  })
                                }
                                className="px-2 py-0.5 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer hover:opacity-75"
                                style={{
                                  backgroundColor: "var(--bg-canvas)",
                                  borderColor: "var(--border-subtle)",
                                }}
                                title="Remove tag"
                              >
                                <span>{tag}</span>
                                <X className="w-2.5 h-2.5 opacity-60" />
                              </button>
                            ))}
                            <input
                              type="text"
                              placeholder="+ Add tech (Enter)"
                              className="px-2 py-0.5 rounded-md border text-[11px] bg-transparent focus:outline-none w-32"
                              style={{ borderColor: "var(--border-subtle)" }}
                              onKeyDown={(e) => {
                                if (e.key === "Enter" || e.key === ",") {
                                  e.preventDefault();
                                  const val = e.currentTarget.value
                                    .trim()
                                    .replace(/,$/, "");
                                  if (val && !proj.techStack.includes(val)) {
                                    patchProj({
                                      techStack: [...proj.techStack, val],
                                    });
                                  }
                                  e.currentTarget.value = "";
                                }
                              }}
                            />
                          </div>

                          {/* Impact Bullets */}
                          <div
                            className="space-y-1.5 pt-2 border-t"
                            style={{ borderColor: "var(--border-subtle)" }}
                          >
                            {proj.bullets.map((bul) => (
                              <div
                                key={bul.id}
                                className="flex items-center gap-1.5"
                              >
                                <span
                                  className="text-xs"
                                  style={{ color: "var(--text-muted)" }}
                                >
                                  •
                                </span>
                                <input
                                  type="text"
                                  value={bul.text}
                                  onChange={(e) =>
                                    patchProj({
                                      bullets: proj.bullets.map((b) =>
                                        b.id === bul.id
                                          ? { ...b, text: e.target.value }
                                          : b,
                                      ),
                                    })
                                  }
                                  placeholder="Impact bullet..."
                                  className="flex-1 px-2 py-1 rounded border text-xs bg-transparent focus:outline-none"
                                  style={{ borderColor: "var(--border-subtle)" }}
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    patchProj({
                                      bullets: proj.bullets.filter(
                                        (b) => b.id !== bul.id,
                                      ),
                                    })
                                  }
                                  className="p-1 cursor-pointer"
                                  style={{ color: "var(--text-muted)" }}
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              </div>
                            ))}
                            <button
                              type="button"
                              onClick={() =>
                                patchProj({
                                  bullets: [
                                    ...proj.bullets,
                                    { id: dossierUid("pb"), text: "" },
                                  ],
                                })
                              }
                              className="text-xs font-medium inline-flex items-center gap-1 hover:underline cursor-pointer"
                              style={{ color: "var(--accent)" }}
                            >
                              <Plus className="w-3 h-3" />
                              <span>Add bullet</span>
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* ================================================================
              5. EDUCATION (Dedicated split timeline tab)
              ================================================================ */}
          {activeTab === "education" && renderTimelineSection("education")}

          {/* ================================================================
              6. SKILLS (Role track tabs, 2-col cards, exact-fit chips, pinned footer)
              ================================================================ */}
          {activeTab === "skills" && (() => {
            const activeTrackObj =
              activeSkillTrackTab === "all"
                ? null
                : skillTracks.find((t) => t.id === activeSkillTrackTab) ?? null;
            const activeSkillTrackLabel = activeTrackObj
              ? activeTrackObj.label
              : "All Skills";

            return (
            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold tracking-tight">
                    Skills
                  </h2>
                  <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                    Organize skill groups across career tracks or click any skill name to rename inline
                  </p>
                </div>
                <div className="flex items-center gap-2.5 shrink-0">
                  <div className="relative" ref={presetMenuRef}>
                    <button
                      type="button"
                      onClick={() => setPresetMenuOpen((o) => !o)}
                      className="h-7 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer hover:bg-[var(--bg-surface-hover)] transition-colors whitespace-nowrap"
                      style={{
                        backgroundColor: presetMenuOpen
                          ? "var(--bg-surface-hover)"
                          : "var(--bg-surface)",
                        borderColor: presetMenuOpen
                          ? "var(--accent)"
                          : "var(--border-subtle)",
                        color: "var(--text-primary)",
                      }}
                      title="Load ready-to-use career skill groups into the currently active role tab"
                    >
                      <Sparkles
                        className="w-3.5 h-3.5"
                        style={{ color: "var(--accent)" }}
                      />
                      <span>Load Preset</span>
                      <ChevronDown className="w-3 h-3 opacity-70" />
                    </button>

                    {presetMenuOpen && (
                      <div
                        className="absolute right-0 mt-1.5 w-72 sm:w-80 rounded-xl border shadow-xl p-1.5 z-40"
                        style={{
                          backgroundColor: "var(--bg-surface)",
                          borderColor: "var(--border-subtle)",
                        }}
                      >
                        <div
                          className="px-2.5 py-1.5 border-b mb-1 flex items-center justify-between gap-2 text-[11px]"
                          style={{
                            borderColor: "var(--border-subtle)",
                            color: "var(--text-muted)",
                          }}
                        >
                          <span>Load career skills into:</span>
                          <span
                            className="font-medium truncate max-w-[140px]"
                            style={{ color: "var(--accent)" }}
                          >
                            {activeSkillTrackLabel}
                          </span>
                        </div>
                        <div className="space-y-0.5 max-h-[320px] overflow-y-auto">
                          {SKILL_PRESET_CATALOG.map((preset) => (
                            <button
                              key={preset.id}
                              type="button"
                              onClick={() => {
                                const targetTrackId =
                                  activeSkillTrackTab !== "all"
                                    ? activeSkillTrackTab
                                    : undefined;
                                const presetGroups = preset.buildGroups();
                                const { nextBio, addedGroups, addedSkills } =
                                  mergeSkillGroupsIntoBio(
                                    bio,
                                    presetGroups,
                                    targetTrackId,
                                  );
                                setPresetMenuOpen(false);
                                if (addedGroups === 0 && addedSkills === 0) {
                                  onToast(
                                    `${preset.label} preset is already loaded${targetTrackId ? ` in ${activeSkillTrackLabel}` : ""}`,
                                    "neutral",
                                  );
                                  return;
                                }
                                onCommit(nextBio);
                                onToast(
                                  `Loaded ${addedSkills} skills${addedGroups > 0 ? ` across ${addedGroups} new groups` : ""}${targetTrackId ? ` into ${activeSkillTrackLabel}` : ""}`,
                                  "success",
                                );
                              }}
                              className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer flex flex-col gap-0.5"
                            >
                              <span
                                className="text-xs font-medium"
                                style={{ color: "var(--text-primary)" }}
                              >
                                {preset.label}
                              </span>
                              <span
                                className="text-[11px] leading-snug"
                                style={{ color: "var(--text-muted)" }}
                              >
                                {preset.subtitle}
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setLevelUpImportOpen(true)}
                    className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-primary)",
                    }}
                    title="Import Level-Up families as roles, domains as skill groups, and skill nodes as skills"
                  >
                    <TrendingUp
                      className="w-3.5 h-3.5"
                      style={{ color: "var(--accent)" }}
                    />
                    <span>Import Level-Up</span>
                  </button>
                  <span
                    className="text-xs tabular-nums"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {visibleSkillGroups.reduce(
                      (acc, g) => acc + g.skills.length,
                      0,
                    )}{" "}
                    skills
                  </span>
                </div>
              </div>

              {/* Horizontal Role Track Tabs Strip (matches Experience tab) */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                {(() => {
                  const isAllHot = dnd.isContainerDropActive("skilltrack:all");
                  return (
                    <button
                      ref={(el) => dnd.registerContainerRef("skilltrack:all", el)}
                      type="button"
                      onClick={() => setActiveSkillTrackTab("all")}
                      className="min-h-[34px] px-3 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer border transition-colors"
                      style={{
                        backgroundColor: isAllHot
                          ? "var(--accent-soft)"
                          : activeSkillTrackTab === "all"
                            ? "var(--accent)"
                            : "var(--bg-surface)",
                        borderColor: isAllHot
                          ? "var(--accent)"
                          : activeSkillTrackTab === "all"
                            ? "var(--accent)"
                            : "var(--border-subtle)",
                        color: isAllHot
                          ? "var(--accent)"
                          : activeSkillTrackTab === "all"
                            ? "var(--accent-fg)"
                            : "var(--text-secondary)",
                      }}
                    >
                      All
                    </button>
                  );
                })()}

                {skillTracks.map((tr) => {
                  const trackDropId = `skilltrack:${tr.id}`;
                  const isTrackDropHot = dnd.isContainerDropActive(trackDropId);
                  const isSelected = activeSkillTrackTab === tr.id;
                  return (
                    <div
                      key={tr.id}
                      ref={(el) => dnd.registerContainerRef(trackDropId, el)}
                      className="h-8 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 border inline-flex items-center transition-colors"
                      style={{
                        backgroundColor: isTrackDropHot
                          ? "var(--accent-soft)"
                          : isSelected
                            ? "var(--accent)"
                            : "var(--bg-surface)",
                        borderColor: isTrackDropHot
                          ? "var(--accent)"
                          : isSelected
                            ? "var(--accent)"
                            : "var(--border-subtle)",
                        color: isTrackDropHot
                          ? "var(--accent)"
                          : isSelected
                            ? "var(--accent-fg)"
                            : "var(--text-secondary)",
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => setActiveSkillTrackTab(tr.id)}
                        className="h-full px-2.5 cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <span>{tr.label}</span>
                      </button>
                      {isSelected && skillTracks.length > 1 && (
                        <button
                          type="button"
                          onClick={() => {
                            const nextTracks = skillTracks.filter(
                              (t) => t.id !== tr.id,
                            );
                            const nextGroups = bio.skillGroups.map((g) =>
                              g.trackId === tr.id
                                ? { ...g, trackId: undefined }
                                : g,
                            );
                            updateBioAndPropagate({
                              ...bio,
                              skillTracks: nextTracks,
                              skillGroups: nextGroups,
                            });
                            setActiveSkillTrackTab("all");
                            onToast(
                              `Removed "${tr.label}" tab (groups kept in All)`,
                              "neutral",
                            );
                          }}
                          className="pr-2 pl-0.5 h-full inline-flex items-center opacity-75 hover:opacity-100 cursor-pointer"
                          title={`Remove ${tr.label} role track`}
                          aria-label={`Remove ${tr.label} role track`}
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  );
                })}

                {addingSkillTrack ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!newSkillTrackTitle.trim()) {
                        setAddingSkillTrack(false);
                        return;
                      }
                      const newTrack = {
                        id: dossierUid("sktrk"),
                        label: newSkillTrackTitle.trim(),
                      };
                      updateBioAndPropagate({
                        ...bio,
                        skillTracks: [...skillTracks, newTrack],
                      });
                      setActiveSkillTrackTab(newTrack.id);
                      setNewSkillTrackTitle("");
                      setAddingSkillTrack(false);
                    }}
                    className="inline-flex items-center gap-1 shrink-0"
                  >
                    <input
                      type="text"
                      value={newSkillTrackTitle}
                      onChange={(e) => setNewSkillTrackTitle(e.target.value)}
                      placeholder="Role track name..."
                      autoFocus
                      className="w-36 px-2 py-1.5 rounded-lg border text-xs bg-transparent focus:outline-none"
                      style={{ borderColor: "var(--border-subtle)" }}
                    />
                    <button
                      type="submit"
                      className="min-h-[32px] px-2.5 rounded-lg text-xs font-medium cursor-pointer"
                      style={{
                        backgroundColor: "var(--accent)",
                        color: "var(--accent-fg)",
                      }}
                    >
                      Add
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAddingSkillTrack(false);
                        setNewSkillTrackTitle("");
                      }}
                      className="p-1 cursor-pointer"
                      style={{ color: "var(--text-muted)" }}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </form>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setNewSkillTrackTitle("");
                      setAddingSkillTrack(true);
                    }}
                    className="min-h-[34px] px-2.5 rounded-lg border border-dashed text-xs font-medium whitespace-nowrap shrink-0 inline-flex items-center gap-1 cursor-pointer"
                    style={{
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-muted)",
                    }}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>New Role Track</span>
                  </button>
                )}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!qaSkillCat.trim()) return;
                  const tokens = qaSkillTokens
                    .split(/[,;]+/)
                    .map((s) => s.trim())
                    .filter(Boolean)
                    .map((name) => ({ id: dossierUid("sk"), name }));
                  const created: BioSkillGroup = {
                    id: dossierUid("skg"),
                    ...(activeSkillTrackTab !== "all"
                      ? { trackId: activeSkillTrackTab }
                      : {}),
                    category: qaSkillCat.trim(),
                    skills: tokens,
                    updatedAt: new Date().toISOString(),
                  };
                  updateBioAndPropagate({
                    ...bio,
                    skillGroups: [...bio.skillGroups, created],
                  });
                  setQaSkillCat("");
                  setQaSkillTokens("");
                  onToast("Added skill group to Bio", "success");
                }}
                className="p-2.5 rounded-xl border flex flex-wrap items-center gap-2"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <input
                  type="text"
                  value={qaSkillCat}
                  onChange={(e) => setQaSkillCat(e.target.value)}
                  placeholder="Category (e.g. Cloud & DevOps)"
                  className="w-48 px-2.5 py-1.5 rounded-lg border text-xs bg-transparent focus:outline-none"
                  style={{ borderColor: "var(--border-subtle)" }}
                />
                <input
                  type="text"
                  value={qaSkillTokens}
                  onChange={(e) => setQaSkillTokens(e.target.value)}
                  placeholder="Comma-separated skills (e.g. Docker, AWS, Terraform)"
                  className="flex-1 min-w-[180px] px-2.5 py-1.5 rounded-lg border text-xs bg-transparent focus:outline-none"
                  style={{ borderColor: "var(--border-subtle)" }}
                />
                <button
                  type="submit"
                  className="min-h-[34px] px-3.5 rounded-lg text-xs font-medium inline-flex items-center gap-1 cursor-pointer shrink-0"
                  style={{
                    backgroundColor: "var(--accent)",
                    color: "var(--accent-fg)",
                  }}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Group</span>
                </button>
              </form>

              {visibleSkillGroups.length === 0 ? (
                <EmptyTabState label="No skill groups in this role track yet — add one above, drag a card onto this tab, or use Load Preset." />
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {visibleSkillGroups.map((grp) => {
                    const addSkillToGroup = () => {
                      const raw = (skillInputs[grp.id] || "").trim();
                      if (!raw) return;
                      const newTokens = raw
                        .split(/[,;]+/)
                        .map((s) => s.trim())
                        .filter(Boolean)
                        .map((name) => ({ id: dossierUid("sk"), name }));
                      const nextBio: DossierBio = {
                        ...bio,
                        skillGroups: bio.skillGroups.map((g) =>
                          g.id === grp.id
                            ? {
                                ...g,
                                skills: [...g.skills, ...newTokens],
                                updatedAt: new Date().toISOString(),
                              }
                            : g,
                        ),
                      };
                      updateBioAndPropagate(nextBio);
                      setSkillInputs((p) => ({ ...p, [grp.id]: "" }));
                    };

                    const skillDragMeta: DossierDragItemMeta = {
                      id: grp.id,
                      containerId: "skills",
                      kind: "skills",
                      label: grp.category || "Skill group",
                    };
                    const isDraggingSkill = dnd.activeDrag?.item.id === grp.id;
                    const skillInsertPos = dnd.getItemInsertionPosition(
                      "skills",
                      grp.id,
                    );

                    return (
                      <div
                        key={grp.id}
                        data-search-target-id={grp.id}
                        ref={(el) => dnd.registerItemRef("skills", grp.id, el)}
                        {...dnd.getCardTouchProps(skillDragMeta)}
                        className="relative h-[280px] rounded-xl border flex flex-col overflow-hidden transition-opacity"
                        style={{
                          backgroundColor: "var(--bg-surface)",
                          borderColor: isDraggingSkill
                            ? "var(--accent)"
                            : "var(--border-subtle)",
                          opacity: isDraggingSkill ? 0.5 : 1,
                        }}
                      >
                        <DossierInsertionLine position={skillInsertPos} />
                        {/* Card Header */}
                        <div
                          className="px-3.5 py-2.5 border-b flex items-center justify-between gap-2 shrink-0"
                          style={{
                            borderColor: "var(--border-subtle)",
                            backgroundColor: "var(--bg-surface-subtle)",
                          }}
                        >
                          <div className="flex items-center gap-1.5 flex-1 min-w-0">
                            <span
                              {...dnd.getGripProps(skillDragMeta)}
                              title="Drag to reorder or drop onto a role track tab"
                              className="inline-flex items-center justify-center p-0.5 rounded hover:bg-[var(--bg-surface-hover)] cursor-grab active:cursor-grabbing"
                            >
                              <GripVertical
                                className="w-3.5 h-3.5 shrink-0"
                                style={{ color: "var(--text-muted)" }}
                              />
                            </span>
                            <input
                              type="text"
                              value={grp.category}
                              onChange={(e) => {
                                const nextBio: DossierBio = {
                                  ...bio,
                                  skillGroups: bio.skillGroups.map((g) =>
                                    g.id === grp.id
                                      ? {
                                          ...g,
                                          category: e.target.value,
                                          updatedAt: new Date().toISOString(),
                                        }
                                      : g,
                                  ),
                                };
                                onCommit(nextBio);
                              }}
                              className="text-xs font-semibold bg-transparent focus:outline-none min-w-0 flex-1"
                            />
                            <span
                              className="text-[11px] tabular-nums shrink-0"
                              style={{ color: "var(--text-muted)" }}
                            >
                              {grp.skills.length}
                            </span>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <select
                              value={grp.trackId ?? ""}
                              onChange={(e) => {
                                const nextTrackId =
                                  e.target.value.trim() || undefined;
                                updateBioAndPropagate({
                                  ...bio,
                                  skillGroups: bio.skillGroups.map((g) =>
                                    g.id === grp.id
                                      ? {
                                          ...g,
                                          trackId: nextTrackId,
                                          updatedAt: new Date().toISOString(),
                                        }
                                      : g,
                                  ),
                                });
                              }}
                              title="Assign role track"
                              aria-label={`Assign role track for ${grp.category}`}
                              className="max-w-[125px] px-1.5 py-0.5 rounded border text-[11px] bg-transparent focus:outline-none cursor-pointer truncate"
                              style={{
                                borderColor: "var(--border-subtle)",
                                color: grp.trackId
                                  ? "var(--accent)"
                                  : "var(--text-muted)",
                              }}
                            >
                              <option value="">All / Unassigned</option>
                              {skillTracks.map((tr) => (
                                <option key={tr.id} value={tr.id}>
                                  {tr.label}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              onClick={() =>
                                updateBioAndPropagate({
                                  ...bio,
                                  skillGroups: bio.skillGroups.map((g) =>
                                    g.id === grp.id
                                      ? { ...g, pinned: !g.pinned }
                                      : g,
                                  ),
                                })
                              }
                              className="p-1 cursor-pointer"
                              style={{
                                color: grp.pinned
                                  ? "var(--accent)"
                                  : "var(--text-muted)",
                              }}
                            >
                              <Star
                                className={`w-3.5 h-3.5 ${grp.pinned ? "fill-current" : ""}`}
                              />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                updateBioAndPropagate({
                                  ...bio,
                                  skillGroups: bio.skillGroups.filter(
                                    (g) => g.id !== grp.id,
                                  ),
                                })
                              }
                              className="p-1 cursor-pointer"
                              style={{ color: "var(--text-muted)" }}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {/* Scrollable Skill Chips Area */}
                        <div className="flex-1 min-h-0 overflow-y-auto p-3.5">
                          {grp.skills.length === 0 ? (
                            <div
                              className="h-full flex items-center justify-center text-xs"
                              style={{ color: "var(--text-muted)" }}
                            >
                              No skills yet — add one below
                            </div>
                          ) : (
                            <div className="flex flex-wrap content-start gap-1.5">
                              {grp.skills.map((tok) => {
                                const isEditingChip = editingSkillId === tok.id;
                                return (
                                  <div
                                    key={tok.id}
                                    className="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-md border text-xs"
                                    style={{
                                      backgroundColor: "var(--bg-canvas)",
                                      borderColor: isEditingChip
                                        ? "var(--accent)"
                                        : "var(--border-subtle)",
                                    }}
                                  >
                                    {isEditingChip ? (
                                      <input
                                        type="text"
                                        autoFocus
                                        value={tok.name}
                                        onChange={(e) => {
                                          const nextBio: DossierBio = {
                                            ...bio,
                                            skillGroups: bio.skillGroups.map(
                                              (g) =>
                                                g.id === grp.id
                                                  ? {
                                                      ...g,
                                                      skills: g.skills.map(
                                                        (s) =>
                                                          s.id === tok.id
                                                            ? {
                                                                ...s,
                                                                name: e.target
                                                                  .value,
                                                              }
                                                            : s,
                                                      ),
                                                    }
                                                  : g,
                                            ),
                                          };
                                          updateBioAndPropagate(
                                            nextBio,
                                            tok.id,
                                          );
                                        }}
                                        onBlur={() => setEditingSkillId(null)}
                                        onKeyDown={(e) => {
                                          if (
                                            e.key === "Enter" ||
                                            e.key === "Escape"
                                          ) {
                                            setEditingSkillId(null);
                                          }
                                        }}
                                        size={Math.max(1, tok.name.length)}
                                        className="bg-transparent text-xs font-medium focus:outline-none max-w-[180px]"
                                      />
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setEditingSkillId(tok.id)
                                        }
                                        className="text-xs font-medium whitespace-nowrap cursor-text text-left leading-tight"
                                        title="Click to rename"
                                      >
                                        {tok.name || "Untitled"}
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() =>
                                        updateBioAndPropagate({
                                          ...bio,
                                          skillGroups: bio.skillGroups.map(
                                            (g) =>
                                              g.id === grp.id
                                                ? {
                                                    ...g,
                                                    skills: g.skills.filter(
                                                      (s) => s.id !== tok.id,
                                                    ),
                                                  }
                                                : g,
                                          ),
                                        })
                                      }
                                      className="opacity-55 hover:opacity-100 cursor-pointer shrink-0"
                                      aria-label={`Remove ${tok.name}`}
                                    >
                                      <X className="w-3 h-3" />
                                    </button>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>

                        {/* Pinned Footer Add-Skill Bar */}
                        <div
                          className="shrink-0 px-3 py-2 border-t flex items-center gap-1.5"
                          style={{
                            backgroundColor: "var(--bg-canvas)",
                            borderColor: "var(--border-subtle)",
                          }}
                        >
                          <input
                            type="text"
                            value={skillInputs[grp.id] || ""}
                            onChange={(e) =>
                              setSkillInputs((p) => ({
                                ...p,
                                [grp.id]: e.target.value,
                              }))
                            }
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                addSkillToGroup();
                              }
                            }}
                            placeholder="Add skill + Enter..."
                            className="flex-1 min-w-0 px-2.5 py-1 rounded-md border text-xs focus:outline-none"
                            style={{
                              backgroundColor: "var(--bg-surface)",
                              borderColor: "var(--border-subtle)",
                            }}
                          />
                          <button
                            type="button"
                            onClick={addSkillToGroup}
                            className="min-h-[28px] px-2.5 rounded-md text-xs font-medium cursor-pointer shrink-0"
                            style={{
                              backgroundColor: "var(--accent)",
                              color: "var(--accent-fg)",
                            }}
                          >
                            Add
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
            );
          })()}

          {/* ================================================================
              7. CUSTOM SECTIONS (Horizontal tab strip per custom section)
              ================================================================ */}
          {activeTab === "custom" && (
            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold tracking-tight">
                    Custom Sections
                  </h2>
                  <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                    Create and switch between custom sections formatted as Entries, Tag Groups, Prose, or Key-Value Pairs
                  </p>
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!qaCustomTitle.trim()) return;
                    const created: BioCustomSection = {
                      id: dossierUid("csec"),
                      title: qaCustomTitle.trim(),
                      structure: qaCustomStructure,
                      entries: [],
                      tags: [],
                      prose: [],
                      kv: [],
                      updatedAt: new Date().toISOString(),
                    };
                    updateBioAndPropagate({
                      ...bio,
                      customSections: [...bio.customSections, created],
                    });
                    setActiveCustomSectionId(created.id);
                    setQaCustomTitle("");
                    onToast("Created custom Bio section", "success");
                  }}
                  className="flex flex-wrap items-center gap-1.5"
                >
                  <input
                    type="text"
                    value={qaCustomTitle}
                    onChange={(e) => setQaCustomTitle(e.target.value)}
                    placeholder="New section title..."
                    className="w-40 px-2.5 py-1.5 rounded-lg border text-xs bg-transparent focus:outline-none"
                    style={{ borderColor: "var(--border-subtle)" }}
                  />
                  <select
                    value={qaCustomStructure}
                    onChange={(e) =>
                      setQaCustomStructure(e.target.value as BioCustomStructure)
                    }
                    className="px-2 py-1.5 rounded-lg border text-xs bg-transparent focus:outline-none cursor-pointer"
                    style={{ borderColor: "var(--border-subtle)" }}
                  >
                    <option value="entries">Entry Cards</option>
                    <option value="tags">Tag Groups</option>
                    <option value="prose">Freeform Text</option>
                    <option value="kv">Key-Value Pairs</option>
                  </select>
                  <button
                    type="submit"
                    className="min-h-[32px] px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                    style={{
                      backgroundColor: "var(--accent)",
                      color: "var(--accent-fg)",
                    }}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Section</span>
                  </button>
                </form>
              </div>

              {/* Horizontal Custom Section Tabs Strip (drag-to-reorder, inline rename & delete) */}
              <div
                ref={(el) => dnd.registerContainerRef("custom-sections", el)}
                className="flex items-center gap-1.5 overflow-x-auto pb-1"
              >
                {visibleCustomSections.map((cs) => {
                  const isSelected = activeCustomSection?.id === cs.id;
                  const isEditingThis = editingCustomTabId === cs.id;
                  const itemCount =
                    cs.structure === "entries"
                      ? cs.entries.length
                      : cs.structure === "tags"
                        ? cs.tags.length
                        : cs.structure === "prose"
                          ? cs.prose.length
                          : cs.kv.length;
                  const csDragMeta: DossierDragItemMeta = {
                    id: cs.id,
                    containerId: "custom-sections",
                    kind: "custom-section",
                    label: cs.title || "Custom Section",
                  };
                  const isDraggingCs = dnd.activeDrag?.item.id === cs.id;
                  const csInsertPos = dnd.getItemInsertionPosition(
                    "custom-sections",
                    cs.id,
                  );

                  const commitTabRename = () => {
                    const trimmed = editingCustomTabTitle.trim();
                    if (trimmed && trimmed !== cs.title) {
                      updateBioAndPropagate({
                        ...bio,
                        customSections: bio.customSections.map((x) =>
                          x.id === cs.id
                            ? {
                                ...x,
                                title: trimmed,
                                updatedAt: new Date().toISOString(),
                              }
                            : x,
                        ),
                      });
                    }
                    setEditingCustomTabId(null);
                    setEditingCustomTabTitle("");
                  };

                  const deleteThisCustomSection = () => {
                    const remaining = bio.customSections.filter(
                      (x) => x.id !== cs.id,
                    );
                    updateBioAndPropagate({
                      ...bio,
                      customSections: remaining,
                    });
                    if (activeCustomSection?.id === cs.id) {
                      setActiveCustomSectionId(remaining[0]?.id ?? null);
                    }
                    onToast(
                      `Deleted "${cs.title || "Custom Section"}"`,
                      "neutral",
                    );
                  };

                  return (
                    <div
                      key={cs.id}
                      ref={(el) =>
                        dnd.registerItemRef("custom-sections", cs.id, el)
                      }
                      {...dnd.getCardTouchProps(csDragMeta)}
                      className="group relative h-8 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 border inline-flex items-center transition-colors"
                      style={{
                        backgroundColor: isSelected
                          ? "var(--accent)"
                          : "var(--bg-surface)",
                        borderColor: isDraggingCs || isSelected
                          ? "var(--accent)"
                          : "var(--border-subtle)",
                        color: isSelected
                          ? "var(--accent-fg)"
                          : "var(--text-secondary)",
                        opacity: isDraggingCs ? 0.5 : 1,
                      }}
                    >
                      <DossierInsertionLine
                        position={csInsertPos}
                        orientation="vertical"
                      />
                      <span
                        {...dnd.getGripProps(csDragMeta)}
                        title="Drag to reorder custom section"
                        className="pl-2 pr-1 h-full inline-flex items-center cursor-grab active:cursor-grabbing opacity-60 hover:opacity-100"
                      >
                        <GripVertical className="w-3 h-3 shrink-0" />
                      </span>

                      {isEditingThis ? (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            commitTabRename();
                          }}
                          className="inline-flex items-center gap-1 pr-1.5"
                        >
                          <input
                            type="text"
                            value={editingCustomTabTitle}
                            onChange={(e) =>
                              setEditingCustomTabTitle(e.target.value)
                            }
                            onBlur={commitTabRename}
                            onKeyDown={(e) => {
                              if (e.key === "Escape") {
                                setEditingCustomTabId(null);
                                setEditingCustomTabTitle("");
                              }
                            }}
                            autoFocus
                            className="w-28 h-6 px-1.5 rounded text-xs font-medium focus:outline-none"
                            style={{
                              backgroundColor: "var(--bg-canvas)",
                              color: "var(--text-primary)",
                            }}
                          />
                          <button
                            type="submit"
                            onMouseDown={(e) => e.preventDefault()}
                            className="p-0.5 rounded cursor-pointer opacity-90 hover:opacity-100"
                            title="Save name"
                          >
                            <Check className="w-3 h-3" />
                          </button>
                        </form>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => setActiveCustomSectionId(cs.id)}
                            onDoubleClick={() => {
                              setActiveCustomSectionId(cs.id);
                              setEditingCustomTabId(cs.id);
                              setEditingCustomTabTitle(cs.title);
                            }}
                            className="h-full pl-0.5 pr-2 cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap"
                          >
                            <span>{cs.title || "Untitled Section"}</span>
                            <span className="text-[11px] tabular-nums opacity-70">
                              {itemCount}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setActiveCustomSectionId(cs.id);
                              setEditingCustomTabId(cs.id);
                              setEditingCustomTabTitle(cs.title);
                            }}
                            className={`p-1 h-full inline-flex items-center cursor-pointer transition-opacity ${
                              isSelected
                                ? "opacity-75 hover:opacity-100"
                                : "opacity-0 group-hover:opacity-75 hover:!opacity-100"
                            }`}
                            title={`Rename ${cs.title || "section"}`}
                            aria-label={`Rename ${cs.title || "section"}`}
                          >
                            <Pencil className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              deleteThisCustomSection();
                            }}
                            className={`pr-2 pl-0.5 h-full inline-flex items-center cursor-pointer transition-opacity ${
                              isSelected
                                ? "opacity-75 hover:opacity-100"
                                : "opacity-0 group-hover:opacity-75 hover:!opacity-100"
                            }`}
                            title={`Delete ${cs.title || "section"}`}
                            aria-label={`Delete ${cs.title || "section"}`}
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </>
                      )}
                    </div>
                  );
                })}

                {addingCustomTab ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!newCustomTabTitle.trim()) {
                        setAddingCustomTab(false);
                        return;
                      }
                      const created: BioCustomSection = {
                        id: dossierUid("csec"),
                        title: newCustomTabTitle.trim(),
                        structure: newCustomTabStructure,
                        entries: [],
                        tags: [],
                        prose: [],
                        kv: [],
                        updatedAt: new Date().toISOString(),
                      };
                      updateBioAndPropagate({
                        ...bio,
                        customSections: [...bio.customSections, created],
                      });
                      setActiveCustomSectionId(created.id);
                      setNewCustomTabTitle("");
                      setAddingCustomTab(false);
                      onToast("Created custom Bio section", "success");
                    }}
                    className="inline-flex items-center gap-1 shrink-0"
                  >
                    <input
                      type="text"
                      value={newCustomTabTitle}
                      onChange={(e) => setNewCustomTabTitle(e.target.value)}
                      placeholder="Section title..."
                      autoFocus
                      className="w-32 px-2 py-1.5 rounded-lg border text-xs bg-transparent focus:outline-none"
                      style={{ borderColor: "var(--border-subtle)" }}
                    />
                    <select
                      value={newCustomTabStructure}
                      onChange={(e) =>
                        setNewCustomTabStructure(
                          e.target.value as BioCustomStructure,
                        )
                      }
                      className="px-2 py-1.5 rounded-lg border text-xs bg-transparent focus:outline-none cursor-pointer"
                      style={{ borderColor: "var(--border-subtle)" }}
                    >
                      <option value="entries">Entries</option>
                      <option value="tags">Tags</option>
                      <option value="prose">Prose</option>
                      <option value="kv">Key-Value</option>
                    </select>
                    <button
                      type="submit"
                      className="min-h-[32px] px-2.5 rounded-lg text-xs font-medium cursor-pointer"
                      style={{
                        backgroundColor: "var(--accent)",
                        color: "var(--accent-fg)",
                      }}
                    >
                      Add
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAddingCustomTab(false);
                        setNewCustomTabTitle("");
                      }}
                      className="p-1 cursor-pointer"
                      style={{ color: "var(--text-muted)" }}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </form>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setNewCustomTabTitle("");
                      setAddingCustomTab(true);
                    }}
                    className="min-h-[32px] px-2.5 rounded-lg border border-dashed text-xs font-medium whitespace-nowrap shrink-0 inline-flex items-center gap-1 cursor-pointer"
                    style={{
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-muted)",
                    }}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>New Section</span>
                  </button>
                )}
              </div>

              {!activeCustomSection ? (
                <EmptyTabState label="No custom sections created yet." />
              ) : (
                <CustomBioSectionBlock
                  key={activeCustomSection.id}
                  section={activeCustomSection}
                  resumes={resumes}
                  pinnedOnly={pinnedOnly}
                  onOpenResume={onOpenResume}
                  onUpdateSection={(nextSec, changedBioId) => {
                    const nextBio: DossierBio = {
                      ...bio,
                      customSections: bio.customSections.map((x) =>
                        x.id === activeCustomSection.id ? nextSec : x,
                      ),
                    };
                    updateBioAndPropagate(nextBio, changedBioId);
                  }}
                  onDeleteSection={() => {
                    const remaining = bio.customSections.filter(
                      (x) => x.id !== activeCustomSection.id,
                    );
                    updateBioAndPropagate({
                      ...bio,
                      customSections: remaining,
                    });
                    setActiveCustomSectionId(remaining[0]?.id ?? null);
                  }}
                />
              )}
            </section>
          )}
        </div>
      </div>

      {/* Import / Export Modal */}
      {ioModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: "rgba(0,0,0,0.4)" }}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setIoModalOpen(false);
          }}
        >
          <div
            className="w-full max-w-lg rounded-xl border p-5 space-y-4 shadow-xl"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold">Import / Export Career Bio</h3>
              <button
                type="button"
                onClick={() => setIoModalOpen(false)}
                className="p-1 cursor-pointer"
                style={{ color: "var(--text-muted)" }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  triggerDownloadText(
                    "kanso-bio.json",
                    JSON.stringify({ dossierBio: bio }, null, 2),
                    "application/json",
                  );
                  onToast("Exported Bio JSON", "success");
                }}
                className="min-h-[36px] px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                style={{
                  backgroundColor: "var(--bg-canvas)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download Bio JSON</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  triggerDownloadText(
                    "kanso-bio.md",
                    bioToMarkdown(bio),
                    "text/markdown",
                  );
                  onToast("Exported Bio Markdown", "success");
                }}
                className="min-h-[36px] px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                style={{
                  backgroundColor: "var(--bg-canvas)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download Markdown</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard.writeText(bioToMarkdown(bio));
                  onToast("Copied Bio Markdown", "success");
                }}
                className="min-h-[36px] px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                style={{
                  backgroundColor: "var(--bg-canvas)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Copy Markdown</span>
              </button>
            </div>

            <div
              className="space-y-2 border-t pt-3"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium">
                  Paste Bio JSON or Markdown to Import
                </span>
                <label
                  className="text-xs font-medium cursor-pointer hover:underline"
                  style={{ color: "var(--accent)" }}
                >
                  Choose file
                  <input
                    type="file"
                    accept=".json,.md,.txt"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      void file.text().then((txt) => setImportText(txt));
                    }}
                  />
                </label>
              </div>
              <textarea
                rows={6}
                value={importText}
                onChange={(e) => setImportText(e.target.value)}
                placeholder="Paste JSON or Markdown headings (## Summaries, ## Experience, ## Projects, ## Skills)..."
                className="w-full px-3 py-2 rounded-lg border text-xs bg-transparent focus:outline-none font-mono"
                style={{ borderColor: "var(--border-subtle)" }}
              />
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setImportMode("merge")}
                    className="px-2.5 py-1 rounded border cursor-pointer"
                    style={{
                      backgroundColor:
                        importMode === "merge" ? "var(--accent)" : "transparent",
                      borderColor:
                        importMode === "merge"
                          ? "var(--accent)"
                          : "var(--border-subtle)",
                      color:
                        importMode === "merge"
                          ? "var(--accent-fg)"
                          : "var(--text-secondary)",
                    }}
                  >
                    Merge with Bio
                  </button>
                  <button
                    type="button"
                    onClick={() => setImportMode("replace")}
                    className="px-2.5 py-1 rounded border cursor-pointer"
                    style={{
                      backgroundColor:
                        importMode === "replace"
                          ? "var(--accent)"
                          : "transparent",
                      borderColor:
                        importMode === "replace"
                          ? "var(--accent)"
                          : "var(--border-subtle)",
                      color:
                        importMode === "replace"
                          ? "var(--accent-fg)"
                          : "var(--text-secondary)",
                    }}
                  >
                    Replace Bio
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const parsed = parseBioImportPayload(importText);
                    if (!parsed) {
                      onToast("Could not parse Bio payload", "error");
                      return;
                    }
                    if (importMode === "replace") {
                      onCommit(parsed);
                    } else {
                      onCommit({
                        headers: [...parsed.headers, ...bio.headers],
                        summaries: [...parsed.summaries, ...bio.summaries],
                        timelineTracks: bio.timelineTracks,
                        timelineEntries: [
                          ...parsed.timelineEntries,
                          ...bio.timelineEntries,
                        ],
                        projects: [...parsed.projects, ...bio.projects],
                        skillTracks: skillTracks,
                        skillGroups: [...bio.skillGroups, ...parsed.skillGroups],
                        customSections: [
                          ...bio.customSections,
                          ...parsed.customSections,
                        ],
                      });
                    }
                    setImportText("");
                    setIoModalOpen(false);
                    onToast("Imported Bio items", "success");
                  }}
                  className="min-h-[36px] px-4 rounded-lg text-xs font-medium cursor-pointer"
                  style={{
                    backgroundColor: "var(--accent)",
                    color: "var(--accent-fg)",
                  }}
                >
                  Import
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {levelUpImportOpen && (
        <LevelUpSkillsImportModal
          existingSkillNames={bio.skillGroups.flatMap((g) =>
            g.skills.map((s) => s.name),
          )}
          onClose={() => setLevelUpImportOpen(false)}
          onImport={({ selectedNodes }) => {
            const nodes = selectedNodes ?? [];
            if (nodes.length === 0) {
              setLevelUpImportOpen(false);
              return;
            }
            const nextTracks = [...skillTracks];
            const trackIdByLower = new Map(
              nextTracks.map((t) => [t.label.trim().toLowerCase(), t.id]),
            );
            const nextGroups = bio.skillGroups.map((g) => ({
              ...g,
              skills: [...g.skills],
            }));
            const now = new Date().toISOString();
            let addedSkills = 0;

            for (const node of nodes) {
              const famKey = node.family.trim().toLowerCase();
              let trackId = trackIdByLower.get(famKey);
              if (!trackId) {
                trackId = dossierUid("sktrk");
                nextTracks.push({ id: trackId, label: node.family.trim() });
                trackIdByLower.set(famKey, trackId);
              }

              const domLabel = node.domain.trim() || "General";
              const domKey = domLabel.toLowerCase();
              let group = nextGroups.find(
                (g) =>
                  g.trackId === trackId &&
                  g.category.trim().toLowerCase() === domKey,
              );
              if (!group) {
                group = {
                  id: dossierUid("skg"),
                  trackId,
                  category: domLabel,
                  skills: [],
                  updatedAt: now,
                };
                nextGroups.push(group);
              }

              const skKey = node.name.trim().toLowerCase();
              if (!group.skills.some((s) => s.name.trim().toLowerCase() === skKey)) {
                group.skills.push({
                  id: dossierUid("sk"),
                  name: node.name.trim(),
                });
                group.updatedAt = now;
                addedSkills += 1;
              }
            }

            updateBioAndPropagate({
              ...bio,
              skillTracks: nextTracks,
              skillGroups: nextGroups,
            });
            setLevelUpImportOpen(false);
            onToast(
              `Imported ${addedSkills} skill${addedSkills === 1 ? "" : "s"} from Level-Up`,
              "success",
            );
          }}
        />
      )}
      <DossierDragFloatingPill activeDrag={dnd.activeDrag} />
    </div>
  );
};

const EmptyTabState: React.FC<{ label: string }> = ({ label }) => (
  <div
    className="py-12 px-4 rounded-xl border border-dashed text-center text-xs"
    style={{
      borderColor: "var(--border-subtle)",
      color: "var(--text-muted)",
    }}
  >
    {label}
  </div>
);

const CustomBioSectionBlock: React.FC<{
  section: BioCustomSection;
  resumes: DossierResume[];
  pinnedOnly: boolean;
  onOpenResume: (id: string) => void;
  onUpdateSection: (next: BioCustomSection, changedId?: string) => void;
  onDeleteSection: () => void;
}> = ({
  section,
  resumes,
  pinnedOnly,
  onOpenResume,
  onUpdateSection,
  onDeleteSection,
}) => {
  const [f1, setF1] = useState("");
  const [f2, setF2] = useState("");
  const [f3, setF3] = useState("");

  const fields = getCustomFieldLabels(undefined, section.title);

  const addQuickItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!f1.trim() && !f2.trim() && !f3.trim()) return;
    const now = new Date().toISOString();
    const copy = cloneDossierSafe(section);
    copy.updatedAt = now;

    if (copy.structure === "entries") {
      copy.entries.unshift({
        id: dossierUid("ce"),
        title: f1.trim() || "Untitled",
        subtitle: f2.trim(),
        dates: f3.trim(),
        bullets: [],
        updatedAt: now,
      });
    } else if (copy.structure === "tags") {
      copy.tags.unshift({
        id: dossierUid("ct"),
        groupName: f1.trim() || "Group",
        items: f2
          .split(/[,;]+/)
          .map((s) => s.trim())
          .filter(Boolean)
          .map((name) => ({ id: dossierUid("tag"), name })),
        updatedAt: now,
      });
    } else if (copy.structure === "prose") {
      copy.prose.unshift({
        id: dossierUid("cp"),
        heading: f1.trim(),
        body: f2.trim(),
        updatedAt: now,
      });
    } else {
      copy.kv.unshift({
        id: dossierUid("ck"),
        label: f1.trim(),
        value: f2.trim(),
        detail: f3.trim(),
        updatedAt: now,
      });
    }

    onUpdateSection(copy);
    setF1("");
    setF2("");
    setF3("");
  };

  const renderCardHeader = (
    itemId: string,
    titleLabel: string,
    pinned: boolean | undefined,
    onTogglePin: () => void,
    onDelete: () => void,
  ) => (
    <div
      className="flex items-center justify-between gap-2 pb-2 mb-2.5 border-b"
      style={{ borderColor: "var(--border-subtle)" }}
    >
      <span
        className="text-xs font-semibold truncate"
        style={{ color: "var(--text-primary)" }}
      >
        {titleLabel || "New Entry"}
      </span>
      <div className="flex items-center gap-1 shrink-0">
        <UsageBadgePopover
          bioId={itemId}
          resumes={resumes}
          onOpenResume={onOpenResume}
        />
        <button
          type="button"
          onClick={onTogglePin}
          className="h-7 w-7 rounded-md flex items-center justify-center cursor-pointer hover:bg-[var(--bg-surface-hover)]"
          style={{
            color: pinned ? "var(--accent)" : "var(--text-muted)",
          }}
          title={pinned ? "Unpin entry" : "Pin entry"}
        >
          <Star className={`w-3.5 h-3.5 ${pinned ? "fill-current" : ""}`} />
        </button>
        <button
          type="button"
          onClick={onDelete}
          className="h-7 w-7 rounded-md flex items-center justify-center cursor-pointer hover:bg-[var(--bg-surface-hover)]"
          style={{ color: "var(--text-muted)" }}
          title="Delete entry"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );

  return (
    <div
      className="p-4 rounded-xl border space-y-4"
      style={{
        backgroundColor: "var(--bg-surface)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <input
            type="text"
            value={section.title}
            onChange={(e) =>
              onUpdateSection({ ...section, title: e.target.value })
            }
            className="text-sm font-semibold bg-transparent focus:outline-none min-w-0 flex-1 rounded-md px-2 -mx-2 py-1 hover:bg-[var(--bg-canvas)] focus:bg-[var(--bg-canvas)]"
          />
          <span
            className="text-xs shrink-0"
            style={{ color: "var(--text-muted)" }}
          >
            {section.structure === "entries"
              ? "Timeline Entries"
              : section.structure === "tags"
                ? "Tag Chips"
                : section.structure === "prose"
                  ? "Freeform Note"
                  : "Key-Value Pairs"}
          </span>
        </div>
        <button
          type="button"
          onClick={onDeleteSection}
          className="h-7 w-7 rounded-md flex items-center justify-center cursor-pointer hover:bg-[var(--bg-surface-hover)]"
          style={{ color: "var(--text-muted)" }}
          title="Delete custom section"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Guided Labeled Quick-Add Card */}
      <form
        onSubmit={addQuickItem}
        className="rounded-lg border p-3 space-y-2.5"
        style={{
          backgroundColor: "var(--bg-canvas)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div className="space-y-1">
            <label
              className="block text-[11px] font-medium"
              style={{ color: "var(--text-muted)" }}
            >
              {section.structure === "entries"
                ? fields.primaryLabel
                : section.structure === "tags"
                  ? "Group Name"
                  : section.structure === "prose"
                    ? "Heading (optional)"
                    : "Label"}
            </label>
            <input
              type="text"
              value={f1}
              onChange={(e) => setF1(e.target.value)}
              placeholder={fields.quickAddPrimaryPlaceholder}
              className="w-full h-9 px-3 rounded-lg border text-xs focus:outline-none focus:border-[var(--accent)]"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
            />
          </div>

          <div className="space-y-1">
            <label
              className="block text-[11px] font-medium"
              style={{ color: "var(--text-muted)" }}
            >
              {section.structure === "entries"
                ? fields.secondaryLabel
                : section.structure === "tags"
                  ? "Tags (comma-separated)"
                  : section.structure === "prose"
                    ? "Body Text"
                    : "Value"}
            </label>
            <input
              type="text"
              value={f2}
              onChange={(e) => setF2(e.target.value)}
              placeholder={
                section.structure === "tags"
                  ? "e.g. Figma, Linear, Notion"
                  : fields.quickAddSecondaryPlaceholder || "Value or context..."
              }
              className="w-full h-9 px-3 rounded-lg border text-xs focus:outline-none focus:border-[var(--accent)]"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
            />
          </div>
        </div>

        {(section.structure === "entries" || section.structure === "kv") && (
          <div className="space-y-1">
            <label
              className="block text-[11px] font-medium"
              style={{ color: "var(--text-muted)" }}
            >
              {section.structure === "entries"
                ? fields.tertiaryLabel
                : "Detail (optional)"}
            </label>
            <input
              type="text"
              value={f3}
              onChange={(e) => setF3(e.target.value)}
              placeholder={
                section.structure === "entries"
                  ? fields.tertiaryPlaceholder
                  : "Extra detail..."
              }
              className="w-full h-9 px-3 rounded-lg border text-xs focus:outline-none focus:border-[var(--accent)]"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
            />
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            className="h-8 px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-fg)",
            }}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Entry</span>
          </button>
        </div>
      </form>

      {/* Spacious Guided Labeled Item Cards */}
      <div className="space-y-3">
        {section.structure === "entries" &&
          section.entries
            .filter((e) => !pinnedOnly || e.pinned)
            .map((e: BioCustomEntryItem) => {
              const patchItem = (patch: Partial<BioCustomEntryItem>) => {
                onUpdateSection(
                  {
                    ...section,
                    entries: section.entries.map((x) =>
                      x.id === e.id
                        ? { ...x, ...patch, updatedAt: new Date().toISOString() }
                        : x,
                    ),
                  },
                  e.id,
                );
              };
              return (
                <div
                  key={e.id}
                  className="p-3.5 rounded-xl border"
                  style={{
                    backgroundColor: "var(--bg-surface-subtle)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  {renderCardHeader(
                    e.id,
                    e.title || e.subtitle || "Timeline Entry",
                    e.pinned,
                    () => patchItem({ pinned: !e.pinned }),
                    () =>
                      onUpdateSection({
                        ...section,
                        entries: section.entries.filter((x) => x.id !== e.id),
                      }),
                  )}
                  <CustomItemEditor
                    value={{
                      structure: "entries",
                      title: e.title,
                      subtitle: e.subtitle,
                      dates: e.dates,
                      bullets: e.bullets.map((b) => ({ id: b.id, text: b.text })),
                    }}
                    fields={fields}
                    onChange={(patch) => {
                      const nextPatch: Partial<BioCustomEntryItem> = {};
                      if (patch.title !== undefined) nextPatch.title = patch.title;
                      if (patch.subtitle !== undefined)
                        nextPatch.subtitle = patch.subtitle;
                      if (patch.dates !== undefined) nextPatch.dates = patch.dates;
                      if (patch.bullets !== undefined) {
                        nextPatch.bullets = patch.bullets.map((b) => ({
                          id: b.id,
                          text: b.text,
                        }));
                      }
                      patchItem(nextPatch);
                    }}
                  />
                </div>
              );
            })}

        {section.structure === "tags" &&
          section.tags
            .filter((t) => !pinnedOnly || t.pinned)
            .map((t: BioCustomTagItem) => {
              const patchItem = (patch: Partial<BioCustomTagItem>) => {
                onUpdateSection(
                  {
                    ...section,
                    tags: section.tags.map((x) =>
                      x.id === t.id
                        ? { ...x, ...patch, updatedAt: new Date().toISOString() }
                        : x,
                    ),
                  },
                  t.id,
                );
              };
              return (
                <div
                  key={t.id}
                  className="p-3.5 rounded-xl border"
                  style={{
                    backgroundColor: "var(--bg-surface-subtle)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  {renderCardHeader(
                    t.id,
                    t.groupName || "Tag Group",
                    t.pinned,
                    () => patchItem({ pinned: !t.pinned }),
                    () =>
                      onUpdateSection({
                        ...section,
                        tags: section.tags.filter((x) => x.id !== t.id),
                      }),
                  )}
                  <CustomItemEditor
                    value={{
                      structure: "tags",
                      groupName: t.groupName,
                      tagNames: t.items.map((x) => x.name),
                    }}
                    fields={fields}
                    onChange={(patch) => {
                      const nextPatch: Partial<BioCustomTagItem> = {};
                      if (patch.groupName !== undefined)
                        nextPatch.groupName = patch.groupName;
                      if (patch.tagNames !== undefined) {
                        nextPatch.items = patch.tagNames.map((name) => {
                          const existing = t.items.find(
                            (prev) => prev.name === name,
                          );
                          return existing ?? { id: dossierUid("tag"), name };
                        });
                      }
                      patchItem(nextPatch);
                    }}
                  />
                </div>
              );
            })}

        {section.structure === "prose" &&
          section.prose
            .filter((p) => !pinnedOnly || p.pinned)
            .map((p: BioCustomProseItem) => {
              const patchItem = (patch: Partial<BioCustomProseItem>) => {
                onUpdateSection(
                  {
                    ...section,
                    prose: section.prose.map((x) =>
                      x.id === p.id
                        ? { ...x, ...patch, updatedAt: new Date().toISOString() }
                        : x,
                    ),
                  },
                  p.id,
                );
              };
              return (
                <div
                  key={p.id}
                  className="p-3.5 rounded-xl border"
                  style={{
                    backgroundColor: "var(--bg-surface-subtle)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  {renderCardHeader(
                    p.id,
                    p.heading || "Freeform Note",
                    p.pinned,
                    () => patchItem({ pinned: !p.pinned }),
                    () =>
                      onUpdateSection({
                        ...section,
                        prose: section.prose.filter((x) => x.id !== p.id),
                      }),
                  )}
                  <CustomItemEditor
                    value={{
                      structure: "prose",
                      heading: p.heading,
                      body: p.body,
                    }}
                    fields={fields}
                    onChange={(patch) => {
                      const nextPatch: Partial<BioCustomProseItem> = {};
                      if (patch.heading !== undefined)
                        nextPatch.heading = patch.heading;
                      if (patch.body !== undefined) nextPatch.body = patch.body;
                      patchItem(nextPatch);
                    }}
                  />
                </div>
              );
            })}

        {section.structure === "kv" &&
          section.kv
            .filter((k) => !pinnedOnly || k.pinned)
            .map((k: BioCustomKvItem) => {
              const patchItem = (patch: Partial<BioCustomKvItem>) => {
                onUpdateSection(
                  {
                    ...section,
                    kv: section.kv.map((x) =>
                      x.id === k.id
                        ? { ...x, ...patch, updatedAt: new Date().toISOString() }
                        : x,
                    ),
                  },
                  k.id,
                );
              };
              return (
                <div
                  key={k.id}
                  className="p-3.5 rounded-xl border"
                  style={{
                    backgroundColor: "var(--bg-surface-subtle)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  {renderCardHeader(
                    k.id,
                    k.label || "Key-Value Entry",
                    k.pinned,
                    () => patchItem({ pinned: !k.pinned }),
                    () =>
                      onUpdateSection({
                        ...section,
                        kv: section.kv.filter((x) => x.id !== k.id),
                      }),
                  )}
                  <CustomItemEditor
                    value={{
                      structure: "kv",
                      label: k.label,
                      value: k.value,
                      detail: k.detail,
                    }}
                    fields={fields}
                    onChange={(patch) => {
                      const nextPatch: Partial<BioCustomKvItem> = {};
                      if (patch.label !== undefined) nextPatch.label = patch.label;
                      if (patch.value !== undefined) nextPatch.value = patch.value;
                      if (patch.detail !== undefined) nextPatch.detail = patch.detail;
                      patchItem(nextPatch);
                    }}
                  />
                </div>
              );
            })}
      </div>
    </div>
  );
};
