import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Copy,
  Download,
  Eye,
  FileEdit,
  FileJson,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  Redo2,
  Undo2,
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
import { DraftInput } from "../workspace/bioWorkspaceShared";
import { ResumeV2ContentEditor } from "./ResumeV2ContentEditor";
import { ResumeV2DesignPanel } from "./ResumeV2DesignPanel";
import { ResumeV2BioSkillsDrawer } from "./ResumeV2BioSkillsDrawer";
import { ResumeV2BottomDock } from "./ResumeV2BottomDock";
import {
  RESUME_V2_TEMPLATES,
  ResumeV2Artboard,
} from "./ResumeV2Templates";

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
const SIDEBAR_WIDTH_KEY = "kanso_resume_v2_width_v1";
const SIDEBAR_OPEN_KEY = "kanso_resume_v2_sidebar_open_v1";
const DEFAULT_SIDEBAR_WIDTH = 420;
const MIN_SIDEBAR_WIDTH = 340;
const MAX_SIDEBAR_WIDTH = 600;

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  if (target.isContentEditable) return true;
  return Boolean(target.closest('[contenteditable="true"], .ProseMirror'));
}

function clampWidth(w: number): number {
  return Math.max(MIN_SIDEBAR_WIDTH, Math.min(MAX_SIDEBAR_WIDTH, Math.round(w)));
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
  const [sidebarTab, setSidebarTab] = useState<"content" | "design">("content");
  const [mobileTab, setMobileTab] = useState<"content" | "canvas" | "design">(
    "canvas",
  );
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(() => {
    try {
      const raw = localStorage.getItem(SIDEBAR_OPEN_KEY);
      if (raw === null) return true;
      return raw !== "false";
    } catch {
      return true;
    }
  });
  const [sidebarWidth, setSidebarWidth] = useState<number>(() => {
    try {
      const raw = localStorage.getItem(SIDEBAR_WIDTH_KEY);
      if (!raw) return DEFAULT_SIDEBAR_WIDTH;
      const num = Number(raw);
      return Number.isFinite(num) ? clampWidth(num) : DEFAULT_SIDEBAR_WIDTH;
    } catch {
      return DEFAULT_SIDEBAR_WIDTH;
    }
  });
  const [isResizing, setIsResizing] = useState(false);

  const [spreadMode, setSpreadMode] = useState<"vertical" | "spread">(
    "vertical",
  );
  const [showGuides, setShowGuides] = useState(false);
  const [canvasScale, setCanvasScale] = useState(1);
  const [focusedSectionId, setFocusedSectionId] = useState<string | null>(null);

  // Full-height Bio Skills Import drawer state
  const [bioSkillsDrawerSectionId, setBioSkillsDrawerSectionId] = useState<
    string | null
  >(null);

  // Bio Slot Picker state (Header / Summary / Experience / Education / Projects / Custom)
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

  useEffect(() => {
    try {
      localStorage.setItem(SIDEBAR_OPEN_KEY, String(sidebarOpen));
    } catch {
      // Ignore storage quota errors
    }
  }, [sidebarOpen]);

  useEffect(() => {
    try {
      localStorage.setItem(SIDEBAR_WIDTH_KEY, String(sidebarWidth));
    } catch {
      // Ignore storage quota errors
    }
  }, [sidebarWidth]);

  // Per-resume 50-step Undo / Redo stack
  const historyMapRef = useRef<Map<string, UndoEntry>>(new Map());
  const [, setHistoryTick] = useState(0);

  const canvasContainerRef = useRef<HTMLElement | null>(null);
  const desktopPanZoomRef = useRef<ResumePanZoomHandle | null>(null);
  const mobilePanZoomRef = useRef<ResumePanZoomHandle | null>(null);

  const v2 = useMemo(() => ensureResumeV2Metadata(resume), [resume]);
  const pageCount = Math.max(1, v2.layout.length);

  // Auto-fit paper width whenever the desktop canvas container resizes (sidebar drag or toggle)
  useEffect(() => {
    const el = canvasContainerRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;

    let lastWidth = Math.round(el.getBoundingClientRect().width);
    let timer: number | null = null;

    const ro = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const nextWidth = Math.round(entry.contentRect.width);
      if (nextWidth <= 0 || Math.abs(nextWidth - lastWidth) < 4) return;
      lastWidth = nextWidth;
      if (timer !== null) window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        timer = null;
        desktopPanZoomRef.current?.fitToScreen();
      }, 120);
    });

    ro.observe(el);
    return () => {
      ro.disconnect();
      if (timer !== null) window.clearTimeout(timer);
    };
  }, []);

  // Pointer-draggable vertical resize handle for the unified left sidebar
  const handleResizePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.button !== 0) return;
      e.preventDefault();
      const startX = e.clientX;
      const startWidth = sidebarWidth;
      setIsResizing(true);
      document.body.style.userSelect = "none";
      document.body.style.cursor = "col-resize";

      const onMove = (ev: PointerEvent) => {
        setSidebarWidth(clampWidth(startWidth + (ev.clientX - startX)));
      };

      const onUp = () => {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        window.removeEventListener("pointercancel", onUp);
        setIsResizing(false);
        document.body.style.userSelect = "";
        document.body.style.cursor = "";
      };

      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
      window.addEventListener("pointercancel", onUp);
    },
    [sidebarWidth],
  );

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
    if (focusedSectionId === sectionId) setFocusedSectionId(null);
    if (bioSkillsDrawerSectionId === sectionId) setBioSkillsDrawerSectionId(null);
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

  const handleAddBlankItem = (sec: ResumeSection): string => {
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
    return blank.id;
  };

  const handleSaveItem = (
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
                  ? ({
                      ...it,
                      hidden: !("hidden" in it && it.hidden),
                    } as ResumeSectionItem)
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

  const handleToggleItemBioLink = (sectionId: string, itemId: string) => {
    commitResumeMutation((prev) => ({
      ...prev,
      sections: prev.sections.map((s) =>
        s.id === sectionId
          ? {
              ...s,
              items: s.items.map((it) =>
                it.id === itemId && "linkWithBio" in it
                  ? ({ ...it, linkWithBio: !it.linkWithBio } as ResumeSectionItem)
                  : it,
              ),
            }
          : s,
      ),
    }));
  };

  const handleSaveItemToBio = (sectionId: string, itemId: string) => {
    const sec = resume.sections.find((s) => s.id === sectionId);
    const targetIt = sec?.items.find((i) => i.id === itemId);
    if (!sec || !targetIt) return;

    onUpdateDossierState(({ bio: prevBio, resumes: prevResumes }) => {
      const {
        nextBio,
        newBioSourceId,
        extraBioGroupId,
        extraBioCustomSectionId,
      } = saveManualResumeItemToBio(
        prevBio,
        sec,
        targetIt as ResumeSummaryItem,
      );
      const now = new Date().toISOString();
      const nextResumes = prevResumes.map((r) =>
        r.id === resume.id
          ? {
              ...r,
              sections: r.sections.map((s) =>
                s.id === sec.id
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
    onToast("Saved item into Dossier Bio & linked", "success");
  };

  // Add Section Handlers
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
    setSidebarTab("content");
    setMobileTab("content");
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
        layout:
          structure === "tags"
            ? "chips"
            : structure === "prose"
              ? "prose"
              : "list",
        columns: 1,
        showDates: true,
        showSubtitles: true,
        showBullets: true,
      },
      items: [],
    });
  };

  // V2 Design & Layout Handlers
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

  // Bio Slot Picker target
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

  // Shared Skill Import Helpers (for both BioSkillsDrawer and BioSlotPicker fallback)
  const makeSkillHandlers = (sectionId: string | null) => {
    const targetSec = sectionId
      ? resume.sections.find((s) => s.id === sectionId) ?? null
      : null;

    return {
      onToggleSkill: (tok: BioSkillToken, grp: BioSkillGroup) => {
        if (!targetSec) return;
        const exists = targetSec.items.some(
          (x) => "bioSourceId" in x && x.bioSourceId === tok.id,
        );
        if (exists) {
          commitResumeMutation((prev) => ({
            ...prev,
            sections: prev.sections.map((s) =>
              s.id === targetSec.id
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
              if (s.id !== targetSec.id) return s;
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
      },

      onSlotSkillGroup: (grp: BioSkillGroup) => {
        if (!targetSec) return;
        const existingIds = new Set(
          targetSec.items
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
              if (s.id !== targetSec.id) return s;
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
            `Added "${grp.category}" (${additions.length} skills)`,
            "success",
          );
        }
      },

      onUnslotSkillGroup: (grp: BioSkillGroup) => {
        if (!targetSec) return;
        const bioIds = new Set(grp.skills.map((t) => t.id));
        commitResumeMutation((prev) => ({
          ...prev,
          sections: prev.sections.map((s) =>
            s.id === targetSec.id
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
      },

      onSlotSkillGroups: (groups: BioSkillGroup[]) => {
        if (!targetSec || groups.length === 0) return;
        const existingIds = new Set(
          targetSec.items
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
              if (s.id !== targetSec.id) return s;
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
            `Added ${additions.length} skills across ${addedCategories.length} groups`,
            "success",
          );
        }
      },

      onUnslotSkillGroups: (groups: BioSkillGroup[]) => {
        if (!targetSec || groups.length === 0) return;
        const groupIds = new Set(groups.map((g) => g.id));
        const bioIds = new Set<string>();
        for (const g of groups) {
          for (const t of g.skills) bioIds.add(t.id);
        }
        commitResumeMutation((prev) => ({
          ...prev,
          sections: prev.sections.map((s) =>
            s.id === targetSec.id
              ? {
                  ...s,
                  items: s.items.filter((raw) => {
                    const sk = raw as ResumeSkillItem;
                    return !(
                      (sk.bioSourceId && bioIds.has(sk.bioSourceId)) ||
                      (sk.bioGroupId && groupIds.has(sk.bioGroupId))
                    );
                  }),
                }
              : s,
          ),
        }));
        onToast(`Removed ${groups.length} skill group${groups.length === 1 ? "" : "s"}`, "neutral");
      },

      onAddCustomSkill: (name: string, category?: string) => {
        if (!targetSec) return;
        const cleanCat = category || "General";
        commitResumeMutation((prev) => ({
          ...prev,
          sections: prev.sections.map((s) => {
            if (s.id !== targetSec.id) return s;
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
      },
    };
  };

  const drawerSkillHandlers = makeSkillHandlers(bioSkillsDrawerSectionId);
  const slotPickerSkillHandlers = makeSkillHandlers(slotPickerSectionId);
  const bioSkillsDrawerSection = bioSkillsDrawerSectionId
    ? resume.sections.find((s) => s.id === bioSkillsDrawerSectionId) ?? null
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

  const handleArtboardClickSection = (secId: string) => {
    setFocusedSectionId(secId);
    setSidebarTab("content");
    if (!sidebarOpen) setSidebarOpen(true);
    setMobileTab("content");
  };

  const renderSidebarSwitcher = () => (
    <div
      className="shrink-0 h-11 px-3 border-b flex items-center gap-1"
      style={{
        backgroundColor: "var(--bg-surface-subtle)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div
        className="w-full h-8 p-0.5 rounded-lg grid grid-cols-2 gap-0.5"
        style={{ backgroundColor: "var(--bg-surface-hover)" }}
      >
        {(
          [
            { id: "content", label: "Content", icon: FileEdit },
            { id: "design", label: "Design", icon: Palette },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = sidebarTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSidebarTab(tab.id)}
              className="h-full rounded-md text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all"
              style={{
                backgroundColor: active ? "var(--bg-canvas)" : "transparent",
                color: active ? "var(--text-primary)" : "var(--text-muted)",
                boxShadow: active ? "0 1px 2px rgba(0,0,0,0.06)" : "none",
              }}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );

  const renderContentEditor = () => (
    <ResumeV2ContentEditor
      resume={resume}
      focusedSectionId={focusedSectionId}
      onFocusSectionChange={setFocusedSectionId}
      onPatchHeader={handlePatchHeader}
      onUpdateSection={handleUpdateSection}
      onDeleteSection={handleDeleteSection}
      onReorderItems={handleReorderItems}
      onSaveItem={handleSaveItem}
      onAddBlankItem={handleAddBlankItem}
      onToggleItemHidden={handleToggleItemHidden}
      onDuplicateItem={handleDuplicateItem}
      onDeleteItem={handleDeleteItem}
      onToggleItemBioLink={handleToggleItemBioLink}
      onSaveItemToBio={handleSaveItemToBio}
      onOpenSlotPicker={(target, secId, anchor) => {
        if (target.kind === "skills" && secId) {
          setBioSkillsDrawerSectionId(secId);
          return;
        }
        setSlotPickerTarget(target);
        setSlotPickerSectionId(secId);
        setSlotPickerAnchorRect(anchor ?? null);
      }}
      onOpenBioSkillsDrawer={(secId) => setBioSkillsDrawerSectionId(secId)}
      onOpenAddSection={(anchor) => {
        setAddSectionAnchorRect(anchor ?? null);
        setAddSectionOpen(true);
      }}
      onToast={onToast}
    />
  );

  const renderDesignPanel = () => (
    <ResumeV2DesignPanel
      resume={resume}
      onSelectTemplate={handleSelectTemplate}
      onUpdateV2={handleUpdateV2}
      onUpdateLayout={handleUpdateLayout}
      onResetLayout={handleResetLayout}
    />
  );

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
      {/* Clean Slim Top Header */}
      <header
        className="h-12 px-3 lg:px-4 border-b flex items-center justify-between gap-2 shrink-0"
        style={{
          backgroundColor: "var(--bg-canvas)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="flex items-center gap-1.5 min-w-0 flex-1">
          <button
            type="button"
            onClick={onBack}
            className="h-8 px-2.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors hover:bg-[var(--bg-surface-hover)] whitespace-nowrap"
            style={{ color: "var(--text-secondary)" }}
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Resumes</span>
          </button>

          <button
            type="button"
            onClick={() => setSidebarOpen((v) => !v)}
            aria-expanded={sidebarOpen}
            title={sidebarOpen ? "Hide editor pane" : "Show editor pane"}
            className="hidden lg:inline-flex h-8 w-8 items-center justify-center rounded-md cursor-pointer shrink-0 transition-colors hover:bg-[var(--bg-surface-hover)]"
            style={{
              color: sidebarOpen ? "var(--text-secondary)" : "var(--accent)",
              backgroundColor: sidebarOpen
                ? "transparent"
                : "var(--accent-soft)",
            }}
          >
            {sidebarOpen ? (
              <PanelLeftClose className="w-4 h-4" />
            ) : (
              <PanelLeftOpen className="w-4 h-4" />
            )}
          </button>

          <span
            className="hidden lg:inline-block h-4 w-px mx-1 shrink-0"
            style={{ backgroundColor: "var(--border-subtle)" }}
          />

          <div className="min-w-0 max-w-[240px]">
            <DraftInput
              value={resume.title}
              delayMs={260}
              ariaLabel="Resume title"
              placeholder="Untitled Resume"
              onCommit={(title) =>
                commitResumeMutation((prev) => ({ ...prev, title }), false)
              }
              className="h-8 px-2 border-transparent hover:border-[var(--border-subtle)] focus:border-[var(--accent)] text-sm font-semibold bg-transparent"
              style={{ backgroundColor: "transparent" }}
            />
          </div>

          <span
            className="hidden md:inline text-xs shrink-0"
            style={{ color: "var(--text-muted)" }}
          >
            ·
          </span>

          <div className="hidden md:block min-w-[120px] max-w-[240px] flex-1">
            <DraftInput
              value={resume.targetRole}
              delayMs={260}
              ariaLabel="Target role"
              placeholder="Target role..."
              onCommit={(targetRole) =>
                commitResumeMutation(
                  (prev) => ({ ...prev, targetRole }),
                  false,
                )
              }
              className="h-8 px-2 border-transparent hover:border-[var(--border-subtle)] focus:border-[var(--accent)] text-xs bg-transparent"
              style={{
                backgroundColor: "transparent",
                color: "var(--text-secondary)",
              }}
            />
          </div>
        </div>

        {/* Right Header Actions */}
        <div className="flex items-center gap-1 shrink-0">
          <div className="hidden sm:flex items-center gap-0.5 mr-1">
            <button
              type="button"
              disabled={!canUndo}
              onClick={handleUndo}
              title="Undo (Ctrl/Cmd+Z)"
              className="h-8 w-8 rounded-md inline-flex items-center justify-center cursor-pointer hover:bg-[var(--bg-surface-hover)] disabled:opacity-30 disabled:pointer-events-none transition-colors"
              style={{ color: "var(--text-secondary)" }}
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={!canRedo}
              onClick={handleRedo}
              title="Redo (Ctrl/Cmd+Shift+Z)"
              className="h-8 w-8 rounded-md inline-flex items-center justify-center cursor-pointer hover:bg-[var(--bg-surface-hover)] disabled:opacity-30 disabled:pointer-events-none transition-colors"
              style={{ color: "var(--text-secondary)" }}
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => onDuplicateResume(resume.id)}
            title="Duplicate resume"
            className="hidden sm:inline-flex h-8 w-8 items-center justify-center rounded-md cursor-pointer hover:bg-[var(--bg-surface-hover)] transition-colors"
            style={{ color: "var(--text-secondary)" }}
          >
            <Copy className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={handleExportJson}
            title="Export JSON"
            className="hidden sm:inline-flex h-8 px-2.5 items-center justify-center gap-1.5 rounded-md text-xs font-medium cursor-pointer hover:bg-[var(--bg-surface-hover)] transition-colors whitespace-nowrap"
            style={{ color: "var(--text-secondary)" }}
          >
            <FileJson className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">JSON</span>
          </button>

          <button
            type="button"
            onClick={() => onExportPdf(resume)}
            className="h-8 px-3 rounded-md text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-opacity hover:opacity-90 whitespace-nowrap shrink-0"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-fg)",
            }}
          >
            <Download className="w-3.5 h-3.5" />
            <span>PDF</span>
          </button>
        </div>
      </header>

      {/* Desktop 2-Pane Studio (>= 1024px) */}
      <div className="hidden lg:flex flex-1 min-h-0 overflow-hidden">
        {sidebarOpen && (
          <>
            <aside
              style={{
                width: `${sidebarWidth}px`,
                backgroundColor: "var(--bg-canvas)",
                borderColor: "var(--border-subtle)",
              }}
              className="shrink-0 min-h-0 flex flex-col border-r overflow-hidden"
            >
              {renderSidebarSwitcher()}
              <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
                {sidebarTab === "content"
                  ? renderContentEditor()
                  : renderDesignPanel()}
              </div>
            </aside>

            {/* Draggable Vertical Resize Handle */}
            <div
              role="separator"
              aria-orientation="vertical"
              aria-label="Resize editor sidebar"
              onPointerDown={handleResizePointerDown}
              onDoubleClick={() => setSidebarWidth(DEFAULT_SIDEBAR_WIDTH)}
              title="Drag to resize (double-click to reset)"
              className="w-1.5 shrink-0 cursor-col-resize relative group z-20 -ml-[3px] flex items-center justify-center"
            >
              <span
                className={`h-full w-[2px] transition-colors ${
                  isResizing
                    ? "bg-[var(--accent)]"
                    : "bg-transparent group-hover:bg-[var(--accent)]/50"
                }`}
              />
            </div>
          </>
        )}

        {/* Wide Live Paper Canvas */}
        <main
          ref={canvasContainerRef}
          className="flex-1 min-w-0 min-h-0 relative flex flex-col overflow-hidden"
          style={{ backgroundColor: "var(--bg-surface-subtle)" }}
        >
          <ResumePanZoomViewport
            ref={desktopPanZoomRef}
            fitOnInit={true}
            paddingClassName="p-8 pb-24"
            onScaleChange={setCanvasScale}
          >
            <ResumeV2Artboard
              resume={resume}
              showGuides={showGuides}
              spreadMode={spreadMode}
              onClickSection={handleArtboardClickSection}
            />
          </ResumePanZoomViewport>

          <ResumeV2BottomDock
            pageCount={pageCount}
            scale={canvasScale}
            spreadMode={spreadMode}
            showGuides={showGuides}
            onZoomIn={handleZoomIn}
            onZoomOut={handleZoomOut}
            onResetZoom={handleResetZoom}
            onFitToScreen={handleFitToScreen}
            onToggleSpreadMode={() =>
              setSpreadMode((m) => (m === "vertical" ? "spread" : "vertical"))
            }
            onToggleGuides={() => setShowGuides((g) => !g)}
          />
        </main>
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
              { id: "canvas", label: "Preview", icon: Eye },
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
          {mobileTab === "content" && renderContentEditor()}
          {mobileTab === "canvas" && (
            <>
              <div
                className="flex-1 min-h-0 relative"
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
                    onClickSection={handleArtboardClickSection}
                  />
                </ResumePanZoomViewport>
              </div>
              <ResumeV2BottomDock
                pageCount={pageCount}
                scale={canvasScale}
                spreadMode={spreadMode}
                showGuides={showGuides}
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
              />
            </>
          )}
          {mobileTab === "design" && renderDesignPanel()}
        </div>
      </div>

      {/* Dedicated Full-Height Bio Skills Import Drawer */}
      <ResumeV2BioSkillsDrawer
        open={Boolean(bioSkillsDrawerSection)}
        bio={bio}
        skillsSection={bioSkillsDrawerSection}
        onClose={() => setBioSkillsDrawerSectionId(null)}
        onToggleSkill={drawerSkillHandlers.onToggleSkill}
        onSlotSkillGroup={drawerSkillHandlers.onSlotSkillGroup}
        onUnslotSkillGroup={drawerSkillHandlers.onUnslotSkillGroup}
        onSlotSkillGroups={drawerSkillHandlers.onSlotSkillGroups}
        onUnslotSkillGroups={drawerSkillHandlers.onUnslotSkillGroups}
        onAddCustomSkill={drawerSkillHandlers.onAddCustomSkill}
      />

      {/* BioSlotPicker for Header, Summary, Experience, Education, Projects, Custom */}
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
          onToast(`Loaded header "${hdr.label}"`, "success");
        }}
        onSlotSummary={(item: BioSummaryItem) => {
          slotItemIntoSection(slotSummaryFromBio(item, true));
          onToast("Added summary from Bio", "success");
        }}
        onSlotTimeline={(item: BioTimelineEntry) => {
          slotItemIntoSection(slotTimelineFromBio(item, true));
          onToast(`Added "${item.title}"`, "success");
        }}
        onSlotProject={(item: BioProjectItem) => {
          slotItemIntoSection(slotProjectFromBio(item, true));
          onToast(`Added "${item.name}"`, "success");
        }}
        onToggleSkill={slotPickerSkillHandlers.onToggleSkill}
        onSlotSkillGroup={slotPickerSkillHandlers.onSlotSkillGroup}
        onSlotSkillGroups={slotPickerSkillHandlers.onSlotSkillGroups}
        onUnslotSkillGroup={slotPickerSkillHandlers.onUnslotSkillGroup}
        onAddCustomSkill={slotPickerSkillHandlers.onAddCustomSkill}
        onSlotCustom={(cSec: BioCustomSection, item) => {
          slotItemIntoSection(slotCustomEntryFromBio(cSec, item, true));
          onToast(`Added item from "${cSec.title}"`, "success");
        }}
      />

      {/* AddSectionPopover */}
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
