import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Copy,
  Eye,
  FileEdit,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
} from "lucide-react";
import type {
  BioCustomSection,
  BioHeaderProfile,
  BioProjectItem,
  BioSkillGroup,
  BioSkillToken,
  BioSummaryItem,
  BioTimelineEntry,
  DossierBio,
  DossierResume,
  ResumeCustomItem,
  ResumeExperienceItem,
  ResumeProjectItem,
  ResumeSection,
  ResumeSectionItem,
  ResumeSkillItem,
  ResumeSummaryItem,
  ResumeV2Metadata,
  ResumeV2TemplateId,
} from "../../../types/dossier";
import {
  cloneDossierSafe,
  dossierUid,
  ensureResumeV2Metadata,
  normalizeResumeV2Layout,
  propagateBioHeaderToResumes,
  propagateBioItemToResumes,
  saveManualResumeItemToBio,
  slotCustomEntryFromBio,
  slotHeaderFromBio,
  slotProjectFromBio,
  slotSkillFromBio,
  slotSummaryFromBio,
  slotTimelineFromBio,
  syncResumeItemBackToBio,
  syncSectionColumnsFromLayout,
} from "../../../lib/dossierUtils";
import {
  createBlankCustomItemForStructure,
  type CoreSectionCatalogItem,
  type CustomSectionPresetMeta,
} from "../../../lib/dossierCustomPresets";
import { triggerDownloadText } from "../../../lib/dossierExport";
import {
  BioSlotPicker,
  type BioSlotAnchorRect,
  type BioSlotTarget,
} from "../BioSlotPicker";
import { AddSectionPopover } from "../AddSectionPopover";
import {
  ResumePanZoomViewport,
  type ResumePanZoomHandle,
} from "../ResumePanZoomViewport";
import { DossierToolbarBtn } from "../DossierUi";
import { ResumeV2LeftSidebar } from "./ResumeV2LeftSidebar";
import { ResumeV2RightSidebar } from "./ResumeV2RightSidebar";
import { ResumeV2BottomDock } from "./ResumeV2BottomDock";
import {
  RESUME_V2_TEMPLATES,
  ResumeV2Artboard,
} from "./ResumeV2Templates";
import { ResumeV2TipTapModal } from "./ResumeV2TipTapModal";

interface ResumeV2WorkspaceProps {
  resume: DossierResume;
  bio: DossierBio;
  allResumes: DossierResume[];
  onBack: () => void;
  onUpdateResume: (
    id: string,
    updater: Partial<DossierResume> | ((prev: DossierResume) => DossierResume),
  ) => void;
  onUpdateDossierState: (
    updater: (prev: { bio: DossierBio; resumes: DossierResume[] }) => {
      bio?: DossierBio;
      resumes?: DossierResume[];
    },
  ) => void;
  onDuplicateResume: (id: string) => void;
  onExportPdf: (resume: DossierResume) => void;
  onToast: (text: string, tone?: "neutral" | "success" | "error") => void;
}

interface UndoEntry {
  past: DossierResume[];
  future: DossierResume[];
}

const MAX_UNDO_STEPS = 50;

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  if (target.isContentEditable) return true;
  return Boolean(target.closest('[contenteditable="true"], .ProseMirror'));
}

export const ResumeV2Workspace: React.FC<ResumeV2WorkspaceProps> = ({
  resume,
  bio,
  onBack,
  onUpdateResume,
  onUpdateDossierState,
  onDuplicateResume,
  onExportPdf,
  onToast,
}) => {
  const [mobileTab, setMobileTab] = useState<"content" | "canvas" | "design">(
    "canvas",
  );
  const [leftSidebarOpen, setLeftSidebarOpen] = useState<boolean>(() => {
    try {
      const raw = localStorage.getItem("kanso_resume_v2_panes_v1");
      if (!raw) return true;
      const parsed = JSON.parse(raw) as { left?: boolean };
      return parsed.left !== false;
    } catch {
      return true;
    }
  });
  const [rightSidebarOpen, setRightSidebarOpen] = useState<boolean>(() => {
    try {
      const raw = localStorage.getItem("kanso_resume_v2_panes_v1");
      if (!raw) return true;
      const parsed = JSON.parse(raw) as { right?: boolean };
      return parsed.right !== false;
    } catch {
      return true;
    }
  });
  const [spreadMode, setSpreadMode] = useState<"vertical" | "spread">(
    "vertical",
  );
  const [showGuides, setShowGuides] = useState(false);
  const [canvasScale, setCanvasScale] = useState(1);
  const [focusedSectionId, setFocusedSectionId] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(
        "kanso_resume_v2_panes_v1",
        JSON.stringify({ left: leftSidebarOpen, right: rightSidebarOpen }),
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [leftSidebarOpen, rightSidebarOpen]);

  // Item Modal state
  const [modalTarget, setModalTarget] = useState<{
    sectionId: string;
    itemId: string;
  } | null>(null);

  // Bio Slot Picker state
  const [slotPickerTarget, setSlotPickerTarget] =
    useState<BioSlotTarget | null>(null);
  const [slotPickerSectionId, setSlotPickerSectionId] = useState<string | null>(
    null,
  );
  const [slotPickerAnchorRect, setSlotPickerAnchorRect] =
    useState<BioSlotAnchorRect | null>(null);

  // Add Section Popover state
  const [addSectionOpen, setAddSectionOpen] = useState(false);
  const [addSectionAnchorRect, setAddSectionAnchorRect] =
    useState<BioSlotAnchorRect | null>(null);

  // Per-resume 50-step Undo / Redo stack
  const historyMapRef = useRef<Map<string, UndoEntry>>(new Map());
  const [, setHistoryTick] = useState(0);

  const desktopPanZoomRef = useRef<ResumePanZoomHandle | null>(null);
  const mobilePanZoomRef = useRef<ResumePanZoomHandle | null>(null);

  const getHistory = (id: string): UndoEntry => {
    let entry = historyMapRef.current.get(id);
    if (!entry) {
      entry = { past: [], future: [] };
      historyMapRef.current.set(id, entry);
    }
    return entry;
  };

  const currentHistory = getHistory(resume.id);
  const canUndo = currentHistory.past.length > 0;
  const canRedo = currentHistory.future.length > 0;

  const commitResumeMutation = useCallback(
    (
      updater: (prev: DossierResume) => DossierResume,
      recordUndo = true,
    ) => {
      if (recordUndo) {
        const entry = getHistory(resume.id);
        entry.past = [
          ...entry.past.slice(-(MAX_UNDO_STEPS - 1)),
          cloneDossierSafe(resume),
        ];
        entry.future = [];
        setHistoryTick((t) => t + 1);
      }
      onUpdateResume(resume.id, (prev) => {
        const next = updater(prev);
        return {
          ...next,
          v2: ensureResumeV2Metadata(next),
          updatedAt: new Date().toISOString(),
        };
      });
    },
    [resume, onUpdateResume],
  );

  const handleUndo = useCallback(() => {
    const entry = getHistory(resume.id);
    if (entry.past.length === 0) return;
    const prevSnapshot = entry.past[entry.past.length - 1];
    entry.past = entry.past.slice(0, -1);
    entry.future = [
      cloneDossierSafe(resume),
      ...entry.future.slice(0, MAX_UNDO_STEPS - 1),
    ];
    setHistoryTick((t) => t + 1);
    onUpdateResume(resume.id, () => ({
      ...prevSnapshot,
      updatedAt: new Date().toISOString(),
    }));
  }, [resume, onUpdateResume]);

  const handleRedo = useCallback(() => {
    const entry = getHistory(resume.id);
    if (entry.future.length === 0) return;
    const nextSnapshot = entry.future[0];
    entry.future = entry.future.slice(1);
    entry.past = [
      ...entry.past.slice(-(MAX_UNDO_STEPS - 1)),
      cloneDossierSafe(resume),
    ];
    setHistoryTick((t) => t + 1);
    onUpdateResume(resume.id, () => ({
      ...nextSnapshot,
      updatedAt: new Date().toISOString(),
    }));
  }, [resume, onUpdateResume]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== "z") return;
      if (isEditableElement(e.target)) return;
      e.preventDefault();
      if (e.shiftKey) handleRedo();
      else handleUndo();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleUndo, handleRedo]);

  const alreadySlottedIds = useMemo(() => {
    const set = new Set<string>();
    if (resume.header.bioHeaderId) set.add(resume.header.bioHeaderId);
    for (const sec of resume.sections) {
      for (const item of sec.items) {
        if ("bioSourceId" in item && item.bioSourceId) {
          set.add(item.bioSourceId);
        }
      }
    }
    return set;
  }, [resume]);

  const handlePatchHeader = (patch: Partial<DossierResume["header"]>) => {
    const merged = { ...resume.header, ...patch };
    commitResumeMutation((prev) => ({ ...prev, header: merged }), false);
    if (merged.linkWithBio && merged.bioHeaderId) {
      onUpdateDossierState((prev) => {
        const nextHeaders = prev.bio.headers.map((h) =>
          h.id === merged.bioHeaderId
            ? {
                ...h,
                fullName: merged.fullName,
                headline: merged.headline,
                email: merged.email,
                phone: merged.phone,
                location: merged.location,
                website: merged.website,
                photoUrl: merged.photoUrl,
                links: cloneDossierSafe(merged.links),
                updatedAt: new Date().toISOString(),
              }
            : h,
        );
        const updatedHdr = nextHeaders.find(
          (h) => h.id === merged.bioHeaderId,
        );
        const nextResumes = updatedHdr
          ? propagateBioHeaderToResumes(updatedHdr, prev.resumes)
          : prev.resumes;
        return {
          bio: { ...prev.bio, headers: nextHeaders },
          resumes: nextResumes,
        };
      });
    }
  };

  const handleUpdateSection = (
    sectionId: string,
    updater: (sec: ResumeSection) => ResumeSection,
  ) => {
    commitResumeMutation((prev) => ({
      ...prev,
      sections: prev.sections.map((s) => (s.id === sectionId ? updater(s) : s)),
    }));
  };

  const handleDeleteSection = (sectionId: string) => {
    commitResumeMutation((prev) => {
      const nextSections = prev.sections.filter((s) => s.id !== sectionId);
      const currentV2 = ensureResumeV2Metadata(prev);
      const nextLayout = normalizeResumeV2Layout(currentV2.layout, nextSections);
      return {
        ...prev,
        sections: nextSections,
        v2: { ...currentV2, layout: nextLayout },
      };
    });
    onToast("Section removed", "neutral");
  };

  const handleReorderItems = (
    sectionId: string,
    draggedId: string,
    targetId: string,
    position: "before" | "after",
  ) => {
    if (draggedId === targetId) return;
    commitResumeMutation((prev) => ({
      ...prev,
      sections: prev.sections.map((sec) => {
        if (sec.id !== sectionId) return sec;
        const fromIdx = sec.items.findIndex((x) => x.id === draggedId);
        const targetIdx = sec.items.findIndex((x) => x.id === targetId);
        if (fromIdx < 0 || targetIdx < 0) return sec;
        const next = [...sec.items];
        const [picked] = next.splice(fromIdx, 1);
        const adj = next.findIndex((x) => x.id === targetId);
        if (adj < 0) return sec;
        next.splice(position === "before" ? adj : adj + 1, 0, picked);
        return { ...sec, items: next };
      }),
    }));
  };

  const handleAddBlankItem = (sec: ResumeSection) => {
    let blank: ResumeSectionItem;
    if (sec.kind === "summary") {
      blank = {
        id: dossierUid("rit"),
        linkWithBio: false,
        titleTag: "Career Summary",
        targetRole: resume.targetRole,
        text: "",
      } satisfies ResumeSummaryItem;
    } else if (sec.kind === "experience" || sec.kind === "education") {
      blank = {
        id: dossierUid("rit"),
        linkWithBio: false,
        title: "",
        organization: "",
        location: "",
        startDate: "",
        endDate: "",
        bullets: [],
      } satisfies ResumeExperienceItem;
    } else if (sec.kind === "projects") {
      blank = {
        id: dossierUid("rit"),
        linkWithBio: false,
        name: "",
        roleOrContext: "",
        timeframe: "",
        summary: "",
        links: [],
        techStack: [],
        bullets: [],
      } satisfies ResumeProjectItem;
    } else if (sec.kind === "skills") {
      blank = {
        id: dossierUid("rit"),
        linkWithBio: false,
        name: "New Skill",
        category: "Core",
      } satisfies ResumeSkillItem;
    } else {
      blank = createBlankCustomItemForStructure(
        sec.customStructure ?? "entries",
        sec.customPresetId,
      );
    }

    commitResumeMutation((prev) => ({
      ...prev,
      sections: prev.sections.map((s) =>
        s.id === sec.id ? { ...s, items: [...s.items, blank] } : s,
      ),
    }));
    setModalTarget({ sectionId: sec.id, itemId: blank.id });
  };

  const handleSaveModalItem = (
    sectionId: string,
    updatedItem: ResumeSectionItem,
  ) => {
    const sec = resume.sections.find((s) => s.id === sectionId);
    if (!sec) return;

    commitResumeMutation((prev) => ({
      ...prev,
      sections: prev.sections.map((s) =>
        s.id === sectionId
          ? {
              ...s,
              items: s.items.map((x) =>
                x.id === updatedItem.id ? updatedItem : x,
              ),
            }
          : s,
      ),
    }));

    if (
      "linkWithBio" in updatedItem &&
      updatedItem.linkWithBio &&
      "bioSourceId" in updatedItem &&
      updatedItem.bioSourceId
    ) {
      onUpdateDossierState((prev) => {
        const nextBio = syncResumeItemBackToBio(
          prev.bio,
          sec.kind,
          updatedItem,
        );
        const nextResumes = propagateBioItemToResumes(
          nextBio,
          updatedItem.bioSourceId!,
          prev.resumes,
        );
        return { bio: nextBio, resumes: nextResumes };
      });
    }
  };

  const handleToggleItemHidden = (sectionId: string, itemId: string) => {
    commitResumeMutation((prev) => ({
      ...prev,
      sections: prev.sections.map((s) =>
        s.id === sectionId
          ? {
              ...s,
              items: s.items.map((it) =>
                it.id === itemId
                  ? ({ ...it, hidden: !("hidden" in it && it.hidden) } as ResumeSectionItem)
                  : it,
              ),
            }
          : s,
      ),
    }));
  };

  const handleDuplicateItem = (sectionId: string, itemId: string) => {
    commitResumeMutation((prev) => ({
      ...prev,
      sections: prev.sections.map((s) => {
        if (s.id !== sectionId) return s;
        const idx = s.items.findIndex((it) => it.id === itemId);
        if (idx < 0) return s;
        const copy = cloneDossierSafe(s.items[idx]);
        copy.id = dossierUid("rit");
        if ("linkWithBio" in copy) copy.linkWithBio = false;
        const next = [...s.items];
        next.splice(idx + 1, 0, copy);
        return { ...s, items: next };
      }),
    }));
  };

  const handleDeleteItem = (sectionId: string, itemId: string) => {
    commitResumeMutation((prev) => ({
      ...prev,
      sections: prev.sections.map((s) =>
        s.id === sectionId
          ? { ...s, items: s.items.filter((it) => it.id !== itemId) }
          : s,
      ),
    }));
  };

  // Add Section Handlers (reusing AddSectionPopover)
  const appendNewSection = (newSec: ResumeSection) => {
    commitResumeMutation((prev) => {
      const currentV2 = ensureResumeV2Metadata(prev);
      const nextLayout = currentV2.layout.map((p) => [[...p[0]], [...p[1]]]);
      const colIdx = newSec.column === "side" ? 1 : 0;
      nextLayout[0][colIdx].push(newSec.id);
      return {
        ...prev,
        sections: [...prev.sections, newSec],
        v2: { ...currentV2, layout: nextLayout },
      };
    });
    setFocusedSectionId(newSec.id);
  };

  const handleSelectPresetSection = (preset: CustomSectionPresetMeta) => {
    appendNewSection({
      id: dossierUid("sec"),
      kind: "custom",
      title: preset.title,
      column: preset.defaultColumn,
      hidden: false,
      customStructure: preset.structure,
      customPresetId: preset.id,
      customConfig: cloneDossierSafe(preset.defaultConfig),
      items: [],
    });
  };

  const handleSelectCoreSection = (core: CoreSectionCatalogItem) => {
    appendNewSection({
      id: dossierUid("sec"),
      kind: core.kind,
      title: core.title,
      column: core.defaultColumn,
      hidden: false,
      items: [],
    });
  };

  const handleCreateBlankCustomSection = (
    title: string,
    structure: BioCustomSection["structure"],
  ) => {
    appendNewSection({
      id: dossierUid("sec"),
      kind: "custom",
      title,
      column: "main",
      hidden: false,
      customStructure: structure,
      customPresetId: "custom",
      customConfig: {
        layout: structure === "tags" ? "chips" : structure === "prose" ? "prose" : "list",
        columns: 1,
        showDates: true,
        showSubtitles: true,
        showBullets: true,
      },
      items: [],
    });
  };

  // V2 Design & Layout Handlers (synced to display/format)
  const handleSelectTemplate = (templateId: ResumeV2TemplateId) => {
    const meta = RESUME_V2_TEMPLATES.find((t) => t.id === templateId);
    commitResumeMutation((prev) => {
      const currentV2 = ensureResumeV2Metadata(prev);
      const nextPrimary = meta?.defaultPrimary ?? currentV2.theme.primary;
      return {
        ...prev,
        v2: {
          ...currentV2,
          template: templateId,
          theme: { ...currentV2.theme, primary: nextPrimary },
        },
        display: {
          ...prev.display,
          accentColor: nextPrimary,
        },
      };
    });
  };

  const handleUpdateV2 = (
    updater: (prev: ResumeV2Metadata) => ResumeV2Metadata,
  ) => {
    commitResumeMutation((prev) => {
      const currentV2 = ensureResumeV2Metadata(prev);
      const nextV2 = updater(currentV2);
      return {
        ...prev,
        v2: nextV2,
        display: {
          ...prev.display,
          accentColor: nextV2.theme.primary,
          baseFontSizePt: nextV2.typography.fontSizePt,
          lineHeight: nextV2.typography.lineHeight,
        },
        format: {
          ...prev.format,
          paperSize: nextV2.pageFormat,
          marginPreset: "custom",
          marginTopMm: nextV2.marginMm,
          marginRightMm: nextV2.marginMm,
          marginBottomMm: nextV2.marginMm,
          marginLeftMm: nextV2.marginMm,
        },
      };
    });
  };

  const handleUpdateLayout = (nextLayout: string[][][]) => {
    commitResumeMutation((prev) => {
      const currentV2 = ensureResumeV2Metadata(prev);
      const nextSections = syncSectionColumnsFromLayout(
        prev.sections,
        nextLayout,
      );
      return {
        ...prev,
        sections: nextSections,
        v2: { ...currentV2, layout: nextLayout },
      };
    });
  };

  const handleResetLayout = () => {
    const mainIds = resume.sections
      .filter((s) => s.column !== "side")
      .map((s) => s.id);
    const sideIds = resume.sections
      .filter((s) => s.column === "side")
      .map((s) => s.id);
    handleUpdateLayout([[mainIds, sideIds]]);
    onToast("Layout reset to Page 1", "neutral");
  };

  // Bio Slot Picker Handlers
  const targetSectionForSlot = slotPickerSectionId
    ? resume.sections.find((s) => s.id === slotPickerSectionId) ?? null
    : null;

  const slotItemIntoSection = (newItem: ResumeSectionItem) => {
    if (!slotPickerSectionId) return;
    commitResumeMutation((prev) => ({
      ...prev,
      sections: prev.sections.map((s) =>
        s.id === slotPickerSectionId
          ? { ...s, items: [...s.items, newItem] }
          : s,
      ),
    }));
  };

  const modalSection = modalTarget
    ? resume.sections.find((s) => s.id === modalTarget.sectionId) ?? null
    : null;
  const modalItem =
    modalSection && modalTarget
      ? modalSection.items.find((i) => i.id === modalTarget.itemId) ?? null
      : null;

  const handleExportJson = () => {
    const slug = (resume.title || "resume")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    triggerDownloadText(
      `${slug || "resume"}-v2.json`,
      JSON.stringify(resume, null, 2),
      "application/json;charset=utf-8",
    );
    onToast("Exported resume JSON", "success");
  };

  const handleZoomIn = () => {
    desktopPanZoomRef.current?.zoomIn();
    mobilePanZoomRef.current?.zoomIn();
  };
  const handleZoomOut = () => {
    desktopPanZoomRef.current?.zoomOut();
    mobilePanZoomRef.current?.zoomOut();
  };
  const handleResetZoom = () => {
    desktopPanZoomRef.current?.resetZoom();
    mobilePanZoomRef.current?.resetZoom();
  };
  const handleFitToScreen = () => {
    desktopPanZoomRef.current?.fitToScreen();
    mobilePanZoomRef.current?.fitToScreen();
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
      {/* Compact Top Workspace Bar */}
      <header
        className="h-12 px-3 lg:px-4 border-b flex items-center justify-between gap-2.5 shrink-0"
        style={{
          backgroundColor: "var(--bg-canvas)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <button
            type="button"
            onClick={onBack}
            className="h-8 px-2.5 rounded-md border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors hover:bg-[var(--bg-surface-hover)] whitespace-nowrap"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Resumes V2</span>
          </button>

          <button
            type="button"
            onClick={() => setLeftSidebarOpen((v) => !v)}
            aria-expanded={leftSidebarOpen}
            title={leftSidebarOpen ? "Collapse content sidebar" : "Expand content sidebar"}
            className="hidden lg:inline-flex h-8 w-8 items-center justify-center rounded-md border cursor-pointer shrink-0 transition-colors hover:bg-[var(--bg-surface-hover)]"
            style={{
              backgroundColor: leftSidebarOpen
                ? "var(--bg-surface)"
                : "var(--accent-soft)",
              borderColor: leftSidebarOpen
                ? "var(--border-subtle)"
                : "var(--accent)",
              color: leftSidebarOpen
                ? "var(--text-secondary)"
                : "var(--accent)",
            }}
          >
            {leftSidebarOpen ? (
              <PanelLeftClose className="w-4 h-4" />
            ) : (
              <PanelLeftOpen className="w-4 h-4" />
            )}
          </button>

          <input
            type="text"
            value={resume.title}
            onChange={(e) =>
              commitResumeMutation(
                (prev) => ({ ...prev, title: e.target.value }),
                false,
              )
            }
            placeholder="Resume Title"
            className="bg-transparent text-sm font-semibold focus:outline-none truncate min-w-[100px] max-w-[240px]"
          />
          <span
            className="hidden sm:inline text-xs shrink-0"
            style={{ color: "var(--text-muted)" }}
          >
            ·
          </span>
          <input
            type="text"
            value={resume.targetRole}
            onChange={(e) =>
              commitResumeMutation(
                (prev) => ({ ...prev, targetRole: e.target.value }),
                false,
              )
            }
            placeholder="Target Role..."
            className="hidden sm:block bg-transparent text-xs focus:outline-none truncate flex-1 min-w-[100px]"
            style={{ color: "var(--text-muted)" }}
          />
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <DossierToolbarBtn onClick={() => onDuplicateResume(resume.id)}>
            <Copy className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Duplicate</span>
          </DossierToolbarBtn>

          <button
            type="button"
            onClick={() => setRightSidebarOpen((v) => !v)}
            aria-expanded={rightSidebarOpen}
            title={rightSidebarOpen ? "Collapse design sidebar" : "Expand design sidebar"}
            className="hidden lg:inline-flex h-8 w-8 items-center justify-center rounded-md border cursor-pointer shrink-0 transition-colors hover:bg-[var(--bg-surface-hover)]"
            style={{
              backgroundColor: rightSidebarOpen
                ? "var(--bg-surface)"
                : "var(--accent-soft)",
              borderColor: rightSidebarOpen
                ? "var(--border-subtle)"
                : "var(--accent)",
              color: rightSidebarOpen
                ? "var(--text-secondary)"
                : "var(--accent)",
            }}
          >
            {rightSidebarOpen ? (
              <PanelRightClose className="w-4 h-4" />
            ) : (
              <PanelRightOpen className="w-4 h-4" />
            )}
          </button>
        </div>
      </header>

      {/* Desktop 3-Pane Full-Viewport Studio (>= 1024px) */}
      <div className="hidden lg:flex flex-1 min-h-0 overflow-hidden">
        {leftSidebarOpen && (
          <ResumeV2LeftSidebar
            resume={resume}
            focusedSectionId={focusedSectionId}
            onPatchHeader={handlePatchHeader}
            onToast={onToast}
            onOpenSlotPicker={(target, secId, anchor) => {
              setSlotPickerTarget(target);
              setSlotPickerSectionId(secId);
              setSlotPickerAnchorRect(anchor ?? null);
            }}
            onOpenAddSection={(anchor) => {
              setAddSectionAnchorRect(anchor ?? null);
              setAddSectionOpen(true);
            }}
            onUpdateSection={handleUpdateSection}
            onDeleteSection={handleDeleteSection}
            onReorderItems={handleReorderItems}
            onOpenItemModal={(secId, itemId) =>
              setModalTarget({ sectionId: secId, itemId })
            }
            onAddBlankItem={handleAddBlankItem}
            onToggleItemHidden={handleToggleItemHidden}
            onDuplicateItem={handleDuplicateItem}
            onDeleteItem={handleDeleteItem}
          />
        )}

        {/* Center Viewport: Interactive Artboard Canvas + Edge Expand Tabs + Floating Bottom Dock */}
        <main
          className="flex-1 min-w-0 relative flex flex-col min-h-0 overflow-hidden"
          style={{ backgroundColor: "var(--bg-surface-subtle)" }}
        >
          {!leftSidebarOpen && (
            <button
              type="button"
              onClick={() => setLeftSidebarOpen(true)}
              title="Expand content sidebar"
              className="absolute left-2.5 top-3 z-20 h-8 px-2.5 rounded-lg border shadow-md inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)] whitespace-nowrap"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
            >
              <PanelLeftOpen className="w-3.5 h-3.5" style={{ color: "var(--accent)" }} />
              <span>Content</span>
            </button>
          )}

          {!rightSidebarOpen && (
            <button
              type="button"
              onClick={() => setRightSidebarOpen(true)}
              title="Expand design sidebar"
              className="absolute right-2.5 top-3 z-20 h-8 px-2.5 rounded-lg border shadow-md inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)] whitespace-nowrap"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
            >
              <PanelRightOpen className="w-3.5 h-3.5" style={{ color: "var(--accent)" }} />
              <span>Design</span>
            </button>
          )}

          <ResumePanZoomViewport
            ref={desktopPanZoomRef}
            fitOnInit={true}
            paddingClassName="p-10 pb-24"
            onScaleChange={setCanvasScale}
          >
            <ResumeV2Artboard
              resume={resume}
              showGuides={showGuides}
              spreadMode={spreadMode}
              onClickSection={(secId) => setFocusedSectionId(secId)}
            />
          </ResumePanZoomViewport>

          <ResumeV2BottomDock
            canUndo={canUndo}
            canRedo={canRedo}
            scale={canvasScale}
            spreadMode={spreadMode}
            showGuides={showGuides}
            onUndo={handleUndo}
            onRedo={handleRedo}
            onZoomIn={handleZoomIn}
            onZoomOut={handleZoomOut}
            onResetZoom={handleResetZoom}
            onFitToScreen={handleFitToScreen}
            onToggleSpreadMode={() =>
              setSpreadMode((m) => (m === "vertical" ? "spread" : "vertical"))
            }
            onToggleGuides={() => setShowGuides((g) => !g)}
            onExportJson={handleExportJson}
            onExportPdf={() => onExportPdf(resume)}
          />
        </main>

        {rightSidebarOpen && (
          <ResumeV2RightSidebar
            resume={resume}
            onSelectTemplate={handleSelectTemplate}
            onUpdateV2={handleUpdateV2}
            onUpdateLayout={handleUpdateLayout}
            onResetLayout={handleResetLayout}
          />
        )}
      </div>

      {/* Mobile 3-Tab Switcher (< 1024px) */}
      <div className="flex lg:hidden flex-1 min-h-0 flex-col overflow-hidden">
        <div
          className="h-10 px-3 border-b flex items-center gap-1 shrink-0"
          style={{
            backgroundColor: "var(--bg-canvas)",
            borderColor: "var(--border-subtle)",
          }}
        >
          {(
            [
              { id: "content", label: "Content", icon: FileEdit },
              { id: "canvas", label: "Canvas", icon: Eye },
              { id: "design", label: "Design", icon: Palette },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = mobileTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setMobileTab(tab.id)}
                className="flex-1 h-full text-xs font-medium border-b-2 inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                style={{
                  borderColor: active ? "var(--accent)" : "transparent",
                  color: active ? "var(--text-primary)" : "var(--text-muted)",
                }}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex-1 min-h-0 flex flex-col overflow-hidden relative">
          {mobileTab === "content" && (
            <ResumeV2LeftSidebar
              resume={resume}
              focusedSectionId={focusedSectionId}
              onPatchHeader={handlePatchHeader}
              onToast={onToast}
              onOpenSlotPicker={(target, secId, anchor) => {
                setSlotPickerTarget(target);
                setSlotPickerSectionId(secId);
                setSlotPickerAnchorRect(anchor ?? null);
              }}
              onOpenAddSection={(anchor) => {
                setAddSectionAnchorRect(anchor ?? null);
                setAddSectionOpen(true);
              }}
              onUpdateSection={handleUpdateSection}
              onDeleteSection={handleDeleteSection}
              onReorderItems={handleReorderItems}
              onOpenItemModal={(secId, itemId) =>
                setModalTarget({ sectionId: secId, itemId })
              }
              onAddBlankItem={handleAddBlankItem}
              onToggleItemHidden={handleToggleItemHidden}
              onDuplicateItem={handleDuplicateItem}
              onDeleteItem={handleDeleteItem}
            />
          )}

          {mobileTab === "canvas" && (
            <div
              className="flex-1 min-h-0 relative flex flex-col overflow-hidden"
              style={{ backgroundColor: "var(--bg-surface-subtle)" }}
            >
              <ResumePanZoomViewport
                ref={mobilePanZoomRef}
                fitOnInit={true}
                paddingClassName="p-4 pb-20"
                onScaleChange={setCanvasScale}
              >
                <ResumeV2Artboard
                  resume={resume}
                  showGuides={showGuides}
                  spreadMode="vertical"
                />
              </ResumePanZoomViewport>
              <ResumeV2BottomDock
                canUndo={canUndo}
                canRedo={canRedo}
                scale={canvasScale}
                spreadMode={spreadMode}
                showGuides={showGuides}
                onUndo={handleUndo}
                onRedo={handleRedo}
                onZoomIn={handleZoomIn}
                onZoomOut={handleZoomOut}
                onResetZoom={handleResetZoom}
                onFitToScreen={handleFitToScreen}
                onToggleSpreadMode={() =>
                  setSpreadMode((m) =>
                    m === "vertical" ? "spread" : "vertical",
                  )
                }
                onToggleGuides={() => setShowGuides((g) => !g)}
                onExportJson={handleExportJson}
                onExportPdf={() => onExportPdf(resume)}
              />
            </div>
          )}

          {mobileTab === "design" && (
            <ResumeV2RightSidebar
              resume={resume}
              onSelectTemplate={handleSelectTemplate}
              onUpdateV2={handleUpdateV2}
              onUpdateLayout={handleUpdateLayout}
              onResetLayout={handleResetLayout}
            />
          )}
        </div>
      </div>

      {/* Item Editor Modal with TipTap */}
      <ResumeV2TipTapModal
        open={Boolean(modalSection && modalItem)}
        section={modalSection}
        item={modalItem}
        onClose={() => setModalTarget(null)}
        onSaveItem={(updated) => {
          if (modalSection) handleSaveModalItem(modalSection.id, updated);
        }}
        onToggleLinkWithBio={(itemId) => {
          if (!modalSection) return;
          commitResumeMutation((prev) => ({
            ...prev,
            sections: prev.sections.map((s) =>
              s.id === modalSection.id
                ? {
                    ...s,
                    items: s.items.map((it) =>
                      it.id === itemId && "linkWithBio" in it
                        ? ({
                            ...it,
                            linkWithBio: !it.linkWithBio,
                          } as ResumeSectionItem)
                        : it,
                    ),
                  }
                : s,
            ),
          }));
        }}
        onSaveToBio={(itemId) => {
          if (!modalSection) return;
          const targetIt = modalSection.items.find((i) => i.id === itemId);
          if (!targetIt) return;
          onUpdateDossierState(({ bio: prevBio, resumes: prevResumes }) => {
            const {
              nextBio,
              newBioSourceId,
              extraBioGroupId,
              extraBioCustomSectionId,
            } = saveManualResumeItemToBio(
              prevBio,
              modalSection,
              targetIt as ResumeSummaryItem,
            );
            const now = new Date().toISOString();
            const nextResumes = prevResumes.map((r) =>
              r.id === resume.id
                ? {
                    ...r,
                    sections: r.sections.map((s) =>
                      s.id === modalSection.id
                        ? {
                            ...s,
                            bioCustomSectionId:
                              extraBioCustomSectionId ?? s.bioCustomSectionId,
                            items: s.items.map((it) =>
                              it.id === targetIt.id
                                ? ({
                                    ...it,
                                    bioSourceId: newBioSourceId,
                                    linkWithBio: true,
                                    ...(extraBioGroupId
                                      ? { bioGroupId: extraBioGroupId }
                                      : {}),
                                    ...(extraBioCustomSectionId
                                      ? {
                                          bioCustomSectionId:
                                            extraBioCustomSectionId,
                                        }
                                      : {}),
                                  } as ResumeSectionItem)
                                : it,
                            ),
                          }
                        : s,
                    ),
                    updatedAt: now,
                  }
                : r,
            );
            return { bio: nextBio, resumes: nextResumes };
          });
          onToast("Saved item into Bio View & linked", "success");
        }}
        onDuplicateItem={(itemId) => {
          if (modalSection) handleDuplicateItem(modalSection.id, itemId);
        }}
        onDeleteItem={(itemId) => {
          if (modalSection) handleDeleteItem(modalSection.id, itemId);
        }}
      />

      {/* Reused BioSlotPicker */}
      <BioSlotPicker
        open={slotPickerTarget !== null}
        target={slotPickerTarget}
        anchorRect={slotPickerAnchorRect}
        bio={bio}
        alreadySlottedIds={alreadySlottedIds}
        onClose={() => {
          setSlotPickerTarget(null);
          setSlotPickerSectionId(null);
          setSlotPickerAnchorRect(null);
        }}
        onSelectHeader={(hdr: BioHeaderProfile) => {
          commitResumeMutation((prev) => ({
            ...prev,
            header: slotHeaderFromBio(hdr, true, prev.header),
          }));
          onToast(`Slotted header "${hdr.label}"`, "success");
        }}
        onSlotSummary={(item: BioSummaryItem) => {
          slotItemIntoSection(slotSummaryFromBio(item, true));
          onToast("Slotted summary", "success");
        }}
        onSlotTimeline={(item: BioTimelineEntry) => {
          slotItemIntoSection(slotTimelineFromBio(item, true));
          onToast(`Slotted "${item.title}"`, "success");
        }}
        onSlotProject={(item: BioProjectItem) => {
          slotItemIntoSection(slotProjectFromBio(item, true));
          onToast(`Slotted "${item.name}"`, "success");
        }}
        onToggleSkill={(tok: BioSkillToken, grp: BioSkillGroup) => {
          if (!targetSectionForSlot) return;
          const exists = targetSectionForSlot.items.some(
            (x) => "bioSourceId" in x && x.bioSourceId === tok.id,
          );
          if (exists) {
            commitResumeMutation((prev) => ({
              ...prev,
              sections: prev.sections.map((s) =>
                s.id === targetSectionForSlot.id
                  ? {
                      ...s,
                      items: s.items.filter(
                        (x) => !("bioSourceId" in x && x.bioSourceId === tok.id),
                      ),
                    }
                  : s,
              ),
            }));
          } else {
            commitResumeMutation((prev) => ({
              ...prev,
              sections: prev.sections.map((s) => {
                if (s.id !== targetSectionForSlot.id) return s;
                const prevOrder = s.skillsConfig?.categoryOrder ?? [];
                const nextOrder = prevOrder.some(
                  (c) => c.toLowerCase() === grp.category.toLowerCase(),
                )
                  ? prevOrder
                  : [...prevOrder, grp.category];
                return {
                  ...s,
                  skillsConfig: {
                    ...(s.skillsConfig ?? {}),
                    categoryOrder: nextOrder,
                  },
                  items: [...s.items, slotSkillFromBio(tok, grp, true)],
                };
              }),
            }));
          }
        }}
        onSlotSkillGroup={(grp: BioSkillGroup) => {
          if (!targetSectionForSlot) return;
          const existingIds = new Set(
            targetSectionForSlot.items
              .map((x) => ("bioSourceId" in x ? x.bioSourceId : undefined))
              .filter(Boolean),
          );
          const additions = grp.skills
            .filter((t) => !existingIds.has(t.id))
            .map((t) => slotSkillFromBio(t, grp, true));
          if (additions.length > 0) {
            commitResumeMutation((prev) => ({
              ...prev,
              sections: prev.sections.map((s) => {
                if (s.id !== targetSectionForSlot.id) return s;
                const prevOrder = s.skillsConfig?.categoryOrder ?? [];
                const nextOrder = prevOrder.some(
                  (c) => c.toLowerCase() === grp.category.toLowerCase(),
                )
                  ? prevOrder
                  : [...prevOrder, grp.category];
                return {
                  ...s,
                  skillsConfig: {
                    ...(s.skillsConfig ?? {}),
                    categoryOrder: nextOrder,
                  },
                  items: [...s.items, ...additions],
                };
              }),
            }));
            onToast(
              `Slotted "${grp.category}" (${additions.length} skills)`,
              "success",
            );
          }
        }}
        onSlotSkillGroups={(groups: BioSkillGroup[]) => {
          if (!targetSectionForSlot || groups.length === 0) return;
          const existingIds = new Set(
            targetSectionForSlot.items
              .map((x) => ("bioSourceId" in x ? x.bioSourceId : undefined))
              .filter(Boolean),
          );
          const additions: ResumeSkillItem[] = [];
          const addedCategories: string[] = [];
          for (const grp of groups) {
            const catAdd = grp.skills
              .filter((t) => !existingIds.has(t.id))
              .map((t) => {
                existingIds.add(t.id);
                return slotSkillFromBio(t, grp, true);
              });
            if (catAdd.length > 0) {
              additions.push(...catAdd);
              addedCategories.push(grp.category);
            }
          }
          if (additions.length > 0) {
            commitResumeMutation((prev) => ({
              ...prev,
              sections: prev.sections.map((s) => {
                if (s.id !== targetSectionForSlot.id) return s;
                const nextOrder = [...(s.skillsConfig?.categoryOrder ?? [])];
                for (const grp of groups) {
                  if (
                    !nextOrder.some(
                      (c) => c.toLowerCase() === grp.category.toLowerCase(),
                    )
                  ) {
                    nextOrder.push(grp.category);
                  }
                }
                return {
                  ...s,
                  skillsConfig: {
                    ...(s.skillsConfig ?? {}),
                    categoryOrder: nextOrder,
                  },
                  items: [...s.items, ...additions],
                };
              }),
            }));
            onToast(
              `Slotted ${additions.length} skills across ${addedCategories.length} categories`,
              "success",
            );
          }
        }}
        onUnslotSkillGroup={(grp: BioSkillGroup) => {
          if (!targetSectionForSlot) return;
          const bioIds = new Set(grp.skills.map((t) => t.id));
          commitResumeMutation((prev) => ({
            ...prev,
            sections: prev.sections.map((s) =>
              s.id === targetSectionForSlot.id
                ? {
                    ...s,
                    items: s.items.filter((raw) => {
                      const sk = raw as ResumeSkillItem;
                      return !(
                        (sk.bioSourceId && bioIds.has(sk.bioSourceId)) ||
                        sk.bioGroupId === grp.id
                      );
                    }),
                  }
                : s,
            ),
          }));
          onToast(`Removed "${grp.category}" skills`, "neutral");
        }}
        onAddCustomSkill={(name, category) => {
          if (!targetSectionForSlot) return;
          const cleanCat = category || "General";
          commitResumeMutation((prev) => ({
            ...prev,
            sections: prev.sections.map((s) => {
              if (s.id !== targetSectionForSlot.id) return s;
              const prevOrder = s.skillsConfig?.categoryOrder ?? [];
              const nextOrder = prevOrder.some(
                (c) => c.toLowerCase() === cleanCat.toLowerCase(),
              )
                ? prevOrder
                : [...prevOrder, cleanCat];
              return {
                ...s,
                skillsConfig: {
                  ...(s.skillsConfig ?? {}),
                  categoryOrder: nextOrder,
                },
                items: [
                  ...s.items,
                  {
                    id: dossierUid("rit"),
                    linkWithBio: false,
                    name,
                    category: cleanCat,
                  },
                ],
              };
            }),
          }));
        }}
        onSlotCustom={(cSec: BioCustomSection, item) => {
          slotItemIntoSection(slotCustomEntryFromBio(cSec, item, true));
          onToast(`Slotted item from "${cSec.title}"`, "success");
        }}
      />

      {/* Reused Upgraded AddSectionPopover */}
      <AddSectionPopover
        open={addSectionOpen}
        anchorRect={addSectionAnchorRect}
        twoColumn={true}
        onClose={() => {
          setAddSectionOpen(false);
          setAddSectionAnchorRect(null);
        }}
        onSelectPreset={handleSelectPresetSection}
        onSelectCoreSection={handleSelectCoreSection}
        onCreateBlankCustom={handleCreateBlankCustomSection}
      />
    </div>
  );
};
